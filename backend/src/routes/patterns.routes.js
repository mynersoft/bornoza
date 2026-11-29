import { Router } from "express";
import mongoose from "mongoose";
import { isAdmin, withAdmin } from "../lib/adminGuard.js";
import { normalizeApiError } from "../lib/apiHandler.js";
import {
  connectDB as connectAudioDB,
  deleteAudio,
  isAdmin as isAudioAdmin,
  pickSlots,
  publicIdFor,
  synthesize,
  uploadAudio,
} from "../lib/audio.js";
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
import { listSlots } from "../lib/patternSlots.js";
import { ok } from "../lib/response.js";
import { withAuth } from "../middleware/auth.js";
import Pattern from "../models/Pattern.js";
import UserPatternProgress from "../models/UserPatternProgress.js";
import { recordStudentActivity } from "../modules/student/student.service.js";

const router = Router();

const audioInfo = (a) => ({
  url: a?.url ?? null,
  source: a?.source ?? null,
  stale: a?.stale ?? false,
});

const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });

function parseOptionalBoolean(val, fallback) {
  if (typeof val === "boolean") return val;
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "n", "free"].includes(normalized)) return false;
  if (["true", "1", "yes", "y", "premium"].includes(normalized)) return true;
  return fallback;
}

async function runWithConcurrency(items, concurrency, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
}

// GET /api/v1/patterns
router.get(
  "/",
  toExpressHandler(async () => {
    try {
      await connectDB();
      const patterns = await Pattern.find()
        .select(
          "title meaning categoryName isPremium order titleAudio.url titleAudio.stale meaningAudio.url meaningAudio.stale examples._id examples.enAudio.url examples.enAudio.stale examples.bnAudio.url examples.bnAudio.stale"
        )
        .sort({ order: 1, createdAt: 1 })
        .lean();

      return Response.json(
        patterns.map((p) => {
          const slots = listSlots(p);
          const audioReady = slots.filter((s) => Boolean(s.holder?.[s.field]?.url)).length;
          const audioStale = slots.filter((s) => Boolean(s.holder?.[s.field]?.stale)).length;
          return {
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
            audioTotal: slots.length,
            audioReady,
            audioStale,
            titleAudioUrl: p.titleAudio?.url ?? null,
            meaningAudioUrl: p.meaningAudio?.url ?? null,
          };
        }),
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

// POST /api/v1/patterns
router.post(
  "/",
  toExpressHandler(async (req) => {
    try {
      const [adminOk, body] = await Promise.all([isAdmin(req), req.json().catch(() => null)]);
      if (!adminOk) return Response.json({ error: "Unauthorized" }, { status: 401 });
      if (!body || !body.title || !body.meaning) {
        return Response.json({ error: "title and meaning are required" }, { status: 400 });
      }
      await connectDB();
      const categoryName =
        typeof body.categoryName === "string" && body.categoryName.trim()
          ? body.categoryName.trim()
          : "All";
      const pattern = await Pattern.create({
        title: body.title,
        meaning: body.meaning,
        categoryName,
        explanation: body.explanation,
        isPremium: !!body.isPremium,
        order: body.order ?? 0,
        examples: (body.examples || []).map((e) => ({ en: e.en, bn: e.bn })),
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
          titleAudio: audioInfo(p.titleAudio),
          meaningAudio: audioInfo(p.meaningAudio),
          examples: (p.examples || []).map((e) => ({
            id: e._id,
            en: e.en,
            bn: e.bn,
            enAudio: audioInfo(e.enAudio),
            bnAudio: audioInfo(e.bnAudio),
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
      if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

      await connectDB();
      const p = await Pattern.findById(id);
      if (!p) return Response.json({ error: "Not found" }, { status: 404 });

      if (body.title !== undefined && body.title !== p.title) {
        p.title = body.title;
        if (p.titleAudio?.url) p.titleAudio.stale = true;
      }
      if (body.meaning !== undefined && body.meaning !== p.meaning) {
        p.meaning = body.meaning;
        if (p.meaningAudio?.url) p.meaningAudio.stale = true;
      }
      if (body.categoryName !== undefined) {
        p.categoryName =
          typeof body.categoryName === "string" && body.categoryName.trim()
            ? body.categoryName.trim()
            : "All";
      }
      if (body.explanation !== undefined) p.explanation = body.explanation;
      if (body.isPremium !== undefined) p.isPremium = !!body.isPremium;
      if (body.order !== undefined) p.order = body.order;

      const publicIdsToDelete = [];
      if (Array.isArray(body.examples)) {
        const oldById = new Map(p.examples.map((e) => [String(e._id), e]));
        const keptIds = new Set();
        const next = body.examples.map((inc) => {
          const old = inc.id ? oldById.get(String(inc.id)) : null;
          if (!old) return { en: inc.en, bn: inc.bn };
          keptIds.add(String(old._id));
          const ex = old.toObject();
          if (inc.en !== old.en) {
            ex.en = inc.en;
            if (ex.enAudio?.url) ex.enAudio.stale = true;
          }
          if (inc.bn !== old.bn) {
            ex.bn = inc.bn;
            if (ex.bnAudio?.url) ex.bnAudio.stale = true;
          }
          return ex;
        });

        for (const old of p.examples) {
          if (!keptIds.has(String(old._id))) {
            if (old.enAudio?.publicId) publicIdsToDelete.push(old.enAudio.publicId);
            if (old.bnAudio?.publicId) publicIdsToDelete.push(old.bnAudio.publicId);
          }
        }
        p.examples = next;
      }

      if (publicIdsToDelete.length > 0) {
        await Promise.all([
          p.save(),
          ...publicIdsToDelete.map((pid) => deleteAudio(pid)),
        ]);
      } else {
        await p.save();
      }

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

      const publicIds = listSlots(p)
        .map((s) => s.holder[s.field]?.publicId)
        .filter(Boolean);

      if (publicIds.length > 0) {
        await Promise.all([
          p.deleteOne(),
          ...publicIds.map((pid) => deleteAudio(pid)),
        ]);
      } else {
        await p.deleteOne();
      }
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

// POST /api/v1/patterns/:id/audio
router.post(
  "/:id/audio",
  toExpressHandler(async (req, { params }) => {
    try {
      const [{ id }, adminOk, body] = await Promise.all([
        params,
        isAudioAdmin(req),
        req.json().catch(() => null),
      ]);
      if (!adminOk) return unauthorized();
      if (!mongoose.Types.ObjectId.isValid(String(id))) {
        return Response.json({ error: "Invalid pattern ID.", code: "INVALID_ID" }, { status: 400 });
      }
      if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

      await connectAudioDB();
      const force = !!body.force;
      const p = await Pattern.findById(id);
      if (!p) return Response.json({ error: "Not found" }, { status: 404 });

      const slots = pickSlots(p, body);
      if (!slots.length) return Response.json({ error: "Invalid target" }, { status: 400 });

      const generated = [];
      const skipped = [];
      const toGenerate = [];

      for (const s of slots) {
        const a = s.holder[s.field];
        const blocked = a?.source === "manual" && !force;
        const should = body.target === "all" ? !a?.url || a.stale || force : true;
        if (blocked || !should) {
          skipped.push(s.key);
        } else {
          toGenerate.push(s);
        }
      }

      await runWithConcurrency(toGenerate, 4, async (s) => {
        const buffer = await synthesize(s.text, s.lang);
        const result = await uploadAudio(buffer, publicIdFor(id, s.key));
        s.holder[s.field] = {
          url: result.secure_url,
          publicId: result.public_id,
          source: "tts",
          stale: false,
        };
        generated.push(s.key);
      });

      if (generated.length > 0) {
        await p.save();
      }
      return Response.json({ generated, skipped });
    } catch (err) {
      console.error("POST /api/v1/patterns/:id/audio failed:", err?.message || err);
      const mapped = normalizeApiError(err, "Failed to generate audio");
      return Response.json(
        { error: mapped.message, code: mapped.code },
        mapped.headers ? { status: mapped.status, headers: mapped.headers } : { status: mapped.status }
      );
    }
  })
);

// PUT /api/v1/patterns/:id/audio
router.put(
  "/:id/audio",
  toExpressHandler(async (req, { params }) => {
    try {
      const [{ id }, adminOk] = await Promise.all([params, isAudioAdmin(req)]);
      if (!adminOk) return unauthorized();
      if (!mongoose.Types.ObjectId.isValid(String(id))) {
        return Response.json({ error: "Invalid pattern ID.", code: "INVALID_ID" }, { status: 400 });
      }

      const [, form] = await Promise.all([connectAudioDB(), req.formData()]);
      const file = form.get("file");
      const target = form.get("target");
      const index = form.get("index") !== null ? Number(form.get("index")) : undefined;
      const lang = form.get("lang") || undefined;
      if (!file || typeof file.arrayBuffer !== "function") {
        return Response.json({ error: "file required" }, { status: 400 });
      }

      const p = await Pattern.findById(id);
      if (!p) return Response.json({ error: "Not found" }, { status: 404 });
      const [s] = pickSlots(p, { target, index, lang });
      if (!s) return Response.json({ error: "Invalid target" }, { status: 400 });

      const buffer = Buffer.from(await file.arrayBuffer());
      const result = await uploadAudio(buffer, publicIdFor(id, s.key));
      s.holder[s.field] = {
        url: result.secure_url,
        publicId: result.public_id,
        source: "manual",
        stale: false,
      };
      await p.save();
      return Response.json({ key: s.key, url: result.secure_url });
    } catch (err) {
      console.error("PUT /api/v1/patterns/:id/audio failed:", err?.message || err);
      const mapped = normalizeApiError(err, "Failed to upload audio");
      return Response.json(
        { error: mapped.message, code: mapped.code },
        mapped.headers ? { status: mapped.status, headers: mapped.headers } : { status: mapped.status }
      );
    }
  })
);

// DELETE /api/v1/patterns/:id/audio
router.delete(
  "/:id/audio",
  toExpressHandler(async (req, { params }) => {
    try {
      const [{ id }, adminOk, body] = await Promise.all([
        params,
        isAudioAdmin(req),
        req.json().catch(() => null),
      ]);
      if (!adminOk) return unauthorized();
      if (!mongoose.Types.ObjectId.isValid(String(id))) {
        return Response.json({ error: "Invalid pattern ID.", code: "INVALID_ID" }, { status: 400 });
      }
      if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

      await connectAudioDB();
      const p = await Pattern.findById(id);
      if (!p) return Response.json({ error: "Not found" }, { status: 404 });
      const [s] = pickSlots(p, body);
      if (!s) return Response.json({ error: "Invalid target" }, { status: 400 });

      const publicId = s.holder[s.field]?.publicId;
      s.holder[s.field] = undefined;
      await Promise.all([deleteAudio(publicId), p.save()]);
      return Response.json({ ok: true });
    } catch (err) {
      console.error("DELETE /api/v1/patterns/:id/audio failed:", err?.message || err);
      const mapped = normalizeApiError(err, "Failed to delete audio");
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
