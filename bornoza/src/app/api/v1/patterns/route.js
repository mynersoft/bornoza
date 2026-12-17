import { connectDB } from "@/lib/connectDB";
import { normalizeCefrLevel } from "@/lib/levelProgressUtils";
import { isAdmin, normalizeApiError } from "@/lib/routeAuth";
import Pattern from "@/models/Pattern";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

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

export async function GET() {
  try {
    await connectDB();
    const patterns = await Pattern.find()
      .select("title meaning categoryName level explanation isPremium order examples")
      .sort({ order: 1, createdAt: 1 })
      .lean();

    return Response.json(
      patterns.map((p) => {
        const examples = Array.isArray(p.examples)
          ? p.examples.map((e) => ({
              id: e._id,
              en: e.en,
              bn: e.bn,
            }))
          : [];
        return {
          id: p._id,
          title: p.title,
          meaning: p.meaning,
          categoryName:
            typeof p.categoryName === "string" && p.categoryName.trim()
              ? p.categoryName.trim()
              : "All",
          level: normalizeCefrLevel(p.level, "A1"),
          explanation: p.explanation ?? "",
          isPremium: p.isPremium,
          order: p.order ?? 0,
          sentenceCount: examples.length,
          examples,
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
}

export async function POST(req) {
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
    const level = normalizeCefrLevel(body.level, "A1");
    const explanation = cleanPatternString(body.explanation, 2000);
    const orderNum = Number(body.order);
    const pattern = await Pattern.create({
      title,
      meaning,
      categoryName,
      level,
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
}
