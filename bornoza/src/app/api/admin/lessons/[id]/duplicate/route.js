import { connectDB } from "@/lib/connectDB";
import { assertCourseObjectId, formatLessonDoc, recalculateCourseCounts } from "@/lib/courseHelpers";
import { generateBlockId } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import Lesson from "@/models/Lesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminDuplicateLesson({ lessonId, adminUid }) {
  const oid = assertCourseObjectId(lessonId, "lessonId");
  const source = await Lesson.findById(oid).lean();
  if (!source) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }

  const lastLesson = await Lesson.findOne({ moduleId: source.moduleId })
    .sort({ order: -1 })
    .select("order")
    .lean();
  const nextOrder = (lastLesson?.order || 0) + 1;

  const clonedBlocks = (source.content || [])
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    .map((b, idx) => ({
      id: generateBlockId(),
      type: b.type,
      title: b.title || "",
      description: b.description || "",
      url: b.url || "",
      publicId: b.publicId || "",
      text: b.text || "",
      alt: b.alt || "",
      durationSeconds: Number(b.durationSeconds || 0),
      order: idx + 1,
      isDownloadable: Boolean(b.isDownloadable),
    }));

  const duplicated = await Lesson.create({
    courseId: source.courseId,
    moduleId: source.moduleId,
    title: `${source.title} (Copy)`.slice(0, 160),
    subtitle: source.subtitle || "",
    description: source.description || "",
    order: nextOrder,
    estimatedDurationMinutes: Number(source.estimatedDurationMinutes || 10),
    isPremium: Boolean(source.isPremium),
    isPublished: false,
    content: clonedBlocks,
    createdByUid: adminUid || null,
  });

  const counts = await recalculateCourseCounts(source.courseId);

  return {
    lesson: formatLessonDoc(duplicated, { includeContent: true }),
    counts,
  };
}

export async function POST(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params, adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminDuplicateLesson({ lessonId: id, adminUid });
    return ok(data, 201);
  } catch (error) {
    return handleRouteError("POST /api/admin/lessons/[id]/duplicate ERROR:", error, "Request failed.");
  }
}
