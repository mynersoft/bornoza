import { Router } from "express";
import mongoose from "mongoose";
import { isAdmin, withAdmin } from "../lib/adminGuard.js";
import { normalizeApiError } from "../lib/apiHandler.js";
import { connectDB } from "../lib/db.js";
import { AppError } from "../lib/errors.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import {
  PATTERN_CSV_MAX_BYTES,
  PATTERN_CSV_MAX_ROWS,
  normalizePatternCsvPayload,
  normalizePatternTitleKey,
  parsePatternCsv,
} from "../lib/patternCsvUtils.js";
import { ok } from "../lib/response.js";
import { withAuth } from "../middleware/auth.js";
import Pattern from "../models/Pattern.js";
import UserPatternProgress from "../models/UserPatternProgress.js";
import { recordStudentActivity } from "../modules/student/student.service.js";

const router = Router();

function parseOptionalBoolean(val, fallback) {
  if (typeof val === "boolean") return val;
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "n", "free"].includes(normalized)) return false;
  if (["true", "1", "yes", "y", "premium"].includes(normalized)) return true;
  return fallback;
}

// GET /api/v1/patterns
router.get(
  "/",
  toExpressHandler(async () => {
    try {
      await connectDB();
      const patterns = await Pattern.find()
        .select("title meaning categoryName isPremium order examples._id")
        .sort({ order: 1, createdAt: 1 })
        .lean();

      return Response.json(
        patterns.map((p) => ({
          id: p._id,
          title: p.title,
          meaning: p.meaning,
          categoryName:
            typeof p.categoryName === "string" && p.categoryName.trim()
              ? p.categoryName.trim()
              : "All",
          isPremium: p.isPremium,
          order: p.order ?? 0,
          sentenceCount: (p.examples || []).length,
        })),
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch (err) {
      console.error("GET /api/v1/patterns failed:", err);
      const mapped = normalizeApiError(err, "Failed to load patterns");
      return Response.json(
        { error: mapped.message, code: mapped.code },
        mapped.headers ? { status: mapped.status, headers: mapped.headers } : { status: mapped.status }
      );
    }
  })
);

function cleanPatternString(val, maxLen) {
  if (val === undefined || val === null) return "";
  if (typeof val === "object") return "";
  return String(val).trim().slice(0, maxLen);
}

function sanitizePatternExamples(rawExamples) {
  if (!Array.isArray(rawExamples)) return [];
  return rawExamples
    .filter((e) => e && typeof e === "object")
    .map((e) => ({
      en: cleanPatternString(e.en, 400),
      bn: cleanPatternString(e.bn, 400),
    }))
    .filter((e) => e.en && e.bn)
    .slice(0, 40);
}

// POST /api/v1/patterns
router.post(
  "/",
  toExpressHandler(async (req) => {
    try {
      const [adminOk, body] = await Promise.all([isAdmin(req), req.json().catch(() => null)]);
      if (!adminOk) return Response.json({ error: "Unauthorized" }, { status: 401 });
      const title = cleanPatternString(body?.title, 200);
      const meaning = cleanPatternString(body?.meaning, 300);
      if (!body || typeof body !== "object" || !title || !meaning) {
        return Response.json({ error: "title and meaning are required" }, { status: 400 });
      }
      await connectDB();
      const categoryName = cleanPatternString(body.categoryName, 80) || "All";
      const explanation = cleanPatternString(body.explanation, 2000);
      const orderNum = Number(body.order);
      const pattern = await Pattern.create({
        title,
        meaning,
        categoryName,
        explanation,
        isPremium: Boolean(body.isPremium),
        order: Number.isFinite(orderNum) ? Math.round(orderNum) : 0,
        examples: sanitizePatternExamples(body.examples),
      });
      return Response.json(pattern, { status: 201 });
    } catch (err) {
      console.error("POST /api/v1/patterns failed:", err);
      const mapped = normalizeApiError(err, "Failed to create pattern");
      return Response.json(
        { error: mapped.message, code: mapped.code },
        mapped.headers ? { status: mapped.status, headers: mapped.headers } : { status: mapped.status }
      );
    }
  })
);

// POST /api/v1/patterns/import (registered BEFORE /:id)
router.post(
  "/import",
  toExpressHandler(
    withAdmin(async (req) => {
      const contentType = String(req.headers.get("content-type") || "").toLowerCase();
      let csvText = "";
      let defaultCategoryName = "All";
      let defaultIsPremium = false;

      if (contentType.includes("multipart/form-data")) {
        const formData = await req.formData();
        const file = formData.get("file");
        const rawText = formData.get("csv") ?? formData.get("csvText");
        defaultCategoryName = String(formData.get("defaultCategoryName") || "").trim() || "All";
        defaultIsPremium = parseOptionalBoolean(formData.get("defaultIsPremium"), false);

        if (file && typeof file === "object" && typeof file.text === "function") {
          const fileName = String(file.name || "").toLowerCase();
          if (fileName && !fileName.endsWith(".csv") && !fileName.endsWith(".txt")) {
            throw new AppError(400, "INVALID_FILE_TYPE", "Please upload a .csv file.");
          }
          if (typeof file.size === "number" && file.size > PATTERN_CSV_MAX_BYTES) {
            throw new AppError(400, "CSV_TOO_LARGE", "CSV file is too large (max 2.5 MB).");
          }
          csvText = await file.text();
        } else if (typeof rawText === "string") {
          csvText = rawText;
        }
      } else {
        let body;
        try {
          body = await req.json();
        } catch {
          throw new AppError(400, "INVALID_JSON", "Request body must be valid JSON.");
        }
        csvText = String(body?.csv ?? body?.csvText ?? "");
        defaultCategoryName = String(body?.defaultCategoryName || "").trim() || "All";
        defaultIsPremium = parseOptionalBoolean(body?.defaultIsPremium, false);
      }

      const cleanCsv = String(csvText || "").trim();
      if (!cleanCsv) {
        throw new AppError(400, "CSV_REQUIRED", "CSV content is required.");
      }
      if (Buffer.byteLength(cleanCsv, "utf8") > PATTERN_CSV_MAX_BYTES) {
        throw new AppError(400, "CSV_TOO_LARGE", "CSV content exceeds the 2.5 MB limit.");
      }

      const { records } = parsePatternCsv(cleanCsv);
      if (records.length === 0) {
        throw new AppError(400, "EMPTY_CSV", "No sentence pattern rows found in CSV.");
      }
      if (records.length > PATTERN_CSV_MAX_ROWS) {
        throw new AppError(
          400,
          "CSV_TOO_MANY_ROWS",
          `Maximum ${PATTERN_CSV_MAX_ROWS} pattern rows per import.`
        );
      }

      const existingPatterns = await Pattern.find().select("title").lean();
      const existingTitles = new Set(
        existingPatterns.map((p) => normalizePatternTitleKey(p.title)).filter(Boolean)
      );
      const batchTitles = new Set();

      const toInsert = [];
      const errors = [];
      let duplicates = 0;

      for (const rec of records) {
        const rowNum = rec._rowNumber;
        const norm = normalizePatternCsvPayload(rec, {
          defaultCategoryName,
          defaultIsPremium,
        });

        if (!norm.title || !norm.meaning) {
          errors.push(
            `Row ${rowNum}${norm.title ? ` (${norm.title})` : ""}: title and meaning are required.`
          );
          continue;
        }

        const titleKey = normalizePatternTitleKey(norm.title);
        if (existingTitles.has(titleKey) || batchTitles.has(titleKey)) {
          duplicates += 1;
          continue;
        }

        batchTitles.add(titleKey);
        toInsert.push({
          title: norm.title,
          meaning: norm.meaning,
          categoryName: norm.categoryName,
          explanation: norm.explanation || undefined,
          isPremium: norm.isPremium,
          order: norm.order,
          examples: norm.examples,
        });
      }

      let inserted = 0;
      if (toInsert.length > 0) {
        const docs = await Pattern.insertMany(toInsert, { ordered: false });
        inserted = docs.length;
      }

      return ok({
        totalRows: records.length,
        inserted,
        duplicates,
        errors,
      });
    }, { limit: 15 })
  )
);

// GET /api/v1/patterns/:id
router.get(
  "/:id",
  toExpressHandler(async (_req, { params }) => {
    try {
      const { id } = await params;
      if (!mongoose.Types.ObjectId.isValid(String(id))) {
        return Response.json({ error: "Invalid pattern ID.", code: "INVALID_ID" }, { status: 400 });
      }
      await connectDB();
      const p = await Pattern.findById(id).lean();
      if (!p) return Response.json({ error: "Not found" }, { status: 404 });

      return Response.json(
        {
          id: p._id,
          title: p.title,
          meaning: p.meaning,
          categoryName:
            typeof p.categoryName === "string" && p.categoryName.trim()
              ? p.categoryName.trim()
              : "All",
          explanation: p.explanation ?? "",
          isPremium: p.isPremium,
          order: p.order ?? 0,
          examples: (p.examples || []).map((e) => ({
            id: e._id,
            en: e.en,
            bn: e.bn,
          })),
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch (err) {
      console.error("GET /api/v1/patterns/:id failed:", err);
      const mapped = normalizeApiError(err, "Failed to load pattern");
      return Response.json(
        { error: mapped.message, code: mapped.code },
        mapped.headers ? { status: mapped.status, headers: mapped.headers } : { status: mapped.status }
      );
    }
  })
);

// PUT /api/v1/patterns/:id
router.put(
  "/:id",
  toExpressHandler(async (req, { params }) => {
    try {
      const [{ id }, adminOk, body] = await Promise.all([
        params,
        isAdmin(req),
        req.json().catch(() => null),
      ]);
      if (!adminOk) return Response.json({ error: "Unauthorized" }, { status: 401 });
      if (!mongoose.Types.ObjectId.isValid(String(id))) {
        return Response.json({ error: "Invalid pattern ID.", code: "INVALID_ID" }, { status: 400 });
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return Response.json({ error: "Invalid JSON body" }, { status: 400 });
      }

      await connectDB();
      const p = await Pattern.findById(id);
      if (!p) return Response.json({ error: "Not found" }, { status: 404 });

      if (body.title !== undefined) {
        const nextTitle = cleanPatternString(body.title, 200);
        if (!nextTitle) {
          return Response.json({ error: "title cannot be empty" }, { status: 400 });
        }
        p.title = nextTitle;
      }
      if (body.meaning !== undefined) {
        const nextMeaning = cleanPatternString(body.meaning, 300);
        if (!nextMeaning) {
          return Response.json({ error: "meaning cannot be empty" }, { status: 400 });
        }
        p.meaning = nextMeaning;
      }
      if (body.categoryName !== undefined) {
        p.categoryName = cleanPatternString(body.categoryName, 80) || "All";
      }
      if (body.explanation !== undefined) {
        p.explanation = cleanPatternString(body.explanation, 2000);
      }
      if (body.isPremium !== undefined) p.isPremium = Boolean(body.isPremium);
      if (body.order !== undefined) {
        const orderNum = Number(body.order);
        if (Number.isFinite(orderNum)) p.order = Math.round(orderNum);
      }

      if (Array.isArray(body.examples)) {
        const oldById = new Map(p.examples.map((e) => [String(e._id), e]));
        p.examples = body.examples
          .filter((inc) => inc && typeof inc === "object")
          .map((inc) => {
            const old = inc.id ? oldById.get(String(inc.id)) : null;
            const en = inc.en !== undefined ? cleanPatternString(inc.en, 400) : old?.en || "";
            const bn = inc.bn !== undefined ? cleanPatternString(inc.bn, 400) : old?.bn || "";
            if (!en || !bn) return null;
            return old ? { _id: old._id, en, bn } : { en, bn };
          })
          .filter(Boolean)
          .slice(0, 40);
      }

      await p.save();
      return Response.json({ ok: true });
    } catch (err) {
      console.error("PUT /api/v1/patterns/:id failed:", err);
      const mapped = normalizeApiError(err, "Failed to update pattern");
      return Response.json(
        { error: mapped.message, code: mapped.code },
        mapped.headers ? { status: mapped.status, headers: mapped.headers } : { status: mapped.status }
      );
    }
  })
);

// DELETE /api/v1/patterns/:id
router.delete(
  "/:id",
  toExpressHandler(async (req, { params }) => {
    try {
      const [{ id }, adminOk] = await Promise.all([params, isAdmin(req)]);
      if (!adminOk) return Response.json({ error: "Unauthorized" }, { status: 401 });
      if (!mongoose.Types.ObjectId.isValid(String(id))) {
        return Response.json({ error: "Invalid pattern ID.", code: "INVALID_ID" }, { status: 400 });
      }

      await connectDB();
      const p = await Pattern.findById(id);
      if (!p) return Response.json({ error: "Not found" }, { status: 404 });

      await Promise.all([
        p.deleteOne(),
        UserPatternProgress.deleteMany({ patternId: id }),
      ]);
      return Response.json({ ok: true });
    } catch (err) {
      console.error("DELETE /api/v1/patterns/:id failed:", err);
      const mapped = normalizeApiError(err, "Failed to delete pattern");
      return Response.json(
        { error: mapped.message, code: mapped.code },
        mapped.headers ? { status: mapped.status, headers: mapped.headers } : { status: mapped.status }
      );
    }
  })
);

// POST /api/v1/patterns/:id/progress
router.post(
  "/:id/progress",
  toExpressHandler(
    withAuth(async (req, { params, user }) => {
      const { id } = await params;
      if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(400, "INVALID_PATTERN_ID", "Invalid pattern ID.");
      }

      const body = await req.json().catch(() => ({}));
      const completed = body?.completed === undefined ? true : Boolean(body.completed);

      const exists = await Pattern.exists({ _id: id });
      if (!exists) {
        throw new AppError(404, "PATTERN_NOT_FOUND", "Sentence pattern not found.");
      }

      const userId = user.firebaseUid;
      const now = new Date();

      await UserPatternProgress.findOneAndUpdate(
        { userId, patternId: id },
        {
          $set: {
            isCompleted: completed,
            completedAt: completed ? now : null,
          },
        },
        { upsert: true, new: true }
      );

      if (completed) {
        await recordStudentActivity({ userDoc: user, type: "pattern", patternId: id, now });
      }

      const completedCount = await UserPatternProgress.countDocuments({
        userId,
        isCompleted: true,
      });

      return Response.json({
        ok: true,
        patternId: id,
        isCompleted: completed,
        completedCount,
      });
    })
  )
);

export default router;
