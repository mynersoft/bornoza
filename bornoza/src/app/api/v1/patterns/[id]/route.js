import mongoose from "mongoose";
import { connectDB } from "@/lib/connectDB";
import { normalizeCefrLevel } from "@/lib/levelProgressUtils";
import { isAdmin, normalizeApiError, resolveOptionalStudent } from "@/lib/routeAuth";
import { hasActivePremiumSubscription } from "@/lib/subscriptionUtils";
import Pattern from "@/models/Pattern";
import UserPatternProgress from "@/models/UserPatternProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function cleanPatternString(val, maxLen) {
  if (val === undefined || val === null) return "";
  if (typeof val === "object") return "";
  return String(val).trim().slice(0, maxLen);
}

export async function GET(req, { params }) {
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return Response.json({ error: "Invalid pattern ID.", code: "INVALID_ID" }, { status: 400 });
    }
    await connectDB();
    const [p, optionalAuth, adminCaller] = await Promise.all([
      Pattern.findById(id).lean(),
      resolveOptionalStudent(req),
      isAdmin(req),
    ]);
    if (!p) return Response.json({ error: "Not found" }, { status: 404 });

    const isPremium = Boolean(p.isPremium);
    if (isPremium && !adminCaller) {
      if (!optionalAuth.user) {
        return Response.json(
          {
            error: "Please sign in to access this premium pattern.",
            code: "LOGIN_REQUIRED",
            locked: true,
            isPremium: true,
          },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (!hasActivePremiumSubscription(optionalAuth.user)) {
        return Response.json(
          {
            error: "Active subscription required to unlock this premium pattern.",
            code: "SUBSCRIPTION_REQUIRED",
            locked: true,
            isPremium: true,
          },
          { status: 402, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    return Response.json(
      {
        id: p._id,
        title: p.title,
        meaning: p.meaning,
        categoryName:
          typeof p.categoryName === "string" && p.categoryName.trim()
            ? p.categoryName.trim()
            : "All",
        level: normalizeCefrLevel(p.level, "A1"),
        explanation: p.explanation ?? "",
        isPremium,
        locked: false,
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
}

export async function PUT(req, { params }) {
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
    if (body.level !== undefined) {
      p.level = normalizeCefrLevel(body.level, p.level || "A1");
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
}

export async function DELETE(req, { params }) {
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
}
