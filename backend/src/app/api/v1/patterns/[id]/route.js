import { NextResponse } from "next/server";
import Pattern from "@/models/Pattern";
import { connectDB } from "@/lib/db";
import { isAdmin } from "@/lib/adminGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/v1/patterns/:id -> full pattern for the sentence screen
export async function GET(req, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const p = await Pattern.findById(id).lean();
    if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });

    return NextResponse.json(
      {
        id: p._id,
        title: p.title,
        meaning: p.meaning,
        categoryName: (typeof p.categoryName === "string" && p.categoryName.trim()) ? p.categoryName.trim() : "All",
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
    console.error("GET /api/v1/patterns/[id] failed:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load pattern" },
      { status: err?.status || 500 }
    );
  }
}

// PUT /api/v1/patterns/:id -> edit text (admin)
export async function PUT(req, { params }) {
  try {
    const [{ id }, adminOk, body] = await Promise.all([
      params,
      isAdmin(req),
      req.json().catch(() => null),
    ]);
    if (!adminOk) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

    await connectDB();
    const p = await Pattern.findById(id);
    if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (body.title !== undefined && body.title !== p.title) {
      p.title = body.title;
    }
    if (body.meaning !== undefined && body.meaning !== p.meaning) {
      p.meaning = body.meaning;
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

    if (Array.isArray(body.examples)) {
      const oldById = new Map(p.examples.map((e) => [String(e._id), e]));
      p.examples = body.examples.map((inc) => {
        const old = inc.id ? oldById.get(String(inc.id)) : null;
        if (!old) return { en: inc.en, bn: inc.bn };
        return {
          _id: old._id,
          en: inc.en !== undefined ? inc.en : old.en,
          bn: inc.bn !== undefined ? inc.bn : old.bn,
        };
      });
    }

    await p.save();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PUT /api/v1/patterns/[id] failed:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to update pattern" },
      { status: err?.status || 500 }
    );
  }
}

// DELETE /api/v1/patterns/:id -> remove pattern (admin)
export async function DELETE(req, { params }) {
  try {
    const [{ id }, adminOk] = await Promise.all([params, isAdmin(req)]);
    if (!adminOk) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const p = await Pattern.findById(id);
    if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });

    await p.deleteOne();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/v1/patterns/[id] failed:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to delete pattern" },
      { status: err?.status || 500 }
    );
  }
}
