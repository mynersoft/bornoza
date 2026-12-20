export function slugifySeoText(value, fallback = "item") {
  const raw = String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96)
    .replace(/-+$/g, "");

  if (raw) return raw;
  const cleanFallback = String(fallback || "item")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "")
    .slice(0, 48);
  return cleanFallback || "item";
}

export function buildPatternSeoSlug(pattern) {
  if (!pattern) return "";
  if (typeof pattern.slug === "string" && pattern.slug.trim()) {
    return slugifySeoText(pattern.slug, pattern.id || pattern._id);
  }
  return slugifySeoText(pattern.title, pattern.id || pattern._id);
}

export function buildLessonSeoSlug(lesson) {
  if (!lesson) return "";
  if (typeof lesson.slug === "string" && lesson.slug.trim()) {
    return slugifySeoText(lesson.slug, lesson.id || lesson._id);
  }
  return slugifySeoText(lesson.title, lesson.id || lesson._id);
}

export function buildWordSeoPath(word) {
  const slug =
    (typeof word?.slug === "string" && word.slug.trim()) ||
    slugifySeoText(word?.word, word?.id || word?._id);
  return slug ? `/vocabulary/${encodeURIComponent(slug)}` : "/vocabulary";
}

export function buildPassageSeoPath(passage) {
  const slug =
    (typeof passage?.slug === "string" && passage.slug.trim()) ||
    slugifySeoText(passage?.title, passage?.id || passage?._id);
  return slug ? `/reading/${encodeURIComponent(slug)}` : "/reading";
}

export function buildPatternSeoPath(pattern) {
  const slug = buildPatternSeoSlug(pattern);
  return slug ? `/patterns/${encodeURIComponent(slug)}` : "/patterns";
}

export function buildCourseSeoPath(course) {
  const slug =
    (typeof course?.slug === "string" && course.slug.trim()) ||
    slugifySeoText(course?.title, course?.id || course?._id);
  return slug ? `/courses/${encodeURIComponent(slug)}` : "/courses";
}

export function buildLessonSeoPath(course, lesson) {
  const courseSlug =
    (typeof course === "string" ? course.trim() : course?.slug?.trim()) ||
    slugifySeoText(course?.title, course?.id || course?._id);
  const lessonSlug = buildLessonSeoSlug(lesson);
  if (!courseSlug) return "/courses";
  if (!lessonSlug) return `/courses/${encodeURIComponent(courseSlug)}`;
  return `/courses/${encodeURIComponent(courseSlug)}/${encodeURIComponent(lessonSlug)}`;
}

export function serializeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
