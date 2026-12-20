import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { DISALLOWED_CRAWL_ROUTES } from "../src/constants/seo.js";
import sitemap from "../src/app/sitemap.js";
import {
  buildCourseSeoPath,
  buildLessonSeoPath,
  buildLessonSeoSlug,
  buildPassageSeoPath,
  buildPatternSeoPath,
  buildPatternSeoSlug,
  buildWordSeoPath,
  serializeJsonLd,
  slugifySeoText,
} from "../src/lib/seoSlugs.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("seoSlugs builds clean canonical paths and escapes JSON-LD against script breakout", () => {
  assert.equal(slugifySeoText("I'd like to + Verb"), "id-like-to-verb");
  assert.equal(slugifySeoText("Day 1: Introducing Yourself Naturally"), "day-1-introducing-yourself-naturally");
  assert.equal(buildWordSeoPath({ word: "Abandon", slug: "abandon" }), "/vocabulary/abandon");
  assert.equal(buildPassageSeoPath({ title: "Morning Walk", slug: "morning-walk" }), "/reading/morning-walk");
  assert.equal(buildPatternSeoSlug({ title: "Used to + Verb" }), "used-to-verb");
  assert.equal(buildPatternSeoPath({ title: "Used to + Verb" }), "/patterns/used-to-verb");
  assert.equal(buildCourseSeoPath({ slug: "60-day-spoken-english-mastery" }), "/courses/60-day-spoken-english-mastery");
  assert.equal(
    buildLessonSeoSlug({ title: "Day 1: Introducing Yourself Naturally" }),
    "day-1-introducing-yourself-naturally"
  );
  assert.equal(
    buildLessonSeoPath(
      { slug: "60-day-spoken-english-mastery" },
      { title: "Day 1: Introducing Yourself Naturally" }
    ),
    "/courses/60-day-spoken-english-mastery/day-1-introducing-yourself-naturally"
  );

  const safeJson = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
  assert.doesNotMatch(safeJson, /<\/script>/i);
  assert.match(safeJson, /\\u003c\/script>/);
});

test("SEO detail routes exist with metadata, JSON-LD, and crawlable robots config", async () => {
  assert.equal(DISALLOWED_CRAWL_ROUTES.includes("/vocabulary"), false);
  assert.equal(DISALLOWED_CRAWL_ROUTES.includes("/reading"), false);
  assert.equal(DISALLOWED_CRAWL_ROUTES.includes("/patterns"), false);

  for (const rel of [
    "src/app/(dashboard)/vocabulary/[slug]/page.js",
    "src/app/(dashboard)/reading/[slug]/page.js",
    "src/app/(dashboard)/patterns/[slug]/page.js",
    "src/app/(website)/courses/[slug]/[lessonSlug]/page.js",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.match(src, /export async function generateMetadata/, `${rel} must export generateMetadata`);
    assert.match(src, /application\/ld\+json/, `${rel} must include JSON-LD`);
    assert.match(src, /serializeJsonLd\(/, `${rel} must escape JSON-LD safely`);
    assert.match(src, /notFound\(\)/, `${rel} must return 404 when missing`);
  }

  const seoContentSrc = fs.readFileSync(path.join(rootDir, "src/lib/seoContent.js"), "utf8");
  assert.match(seoContentSrc, /explanation:\s*isPremium \? "" :/);
  assert.match(seoContentSrc, /isLocked \? \[\] :/);

  const seoViewsSrc = fs.readFileSync(path.join(rootDir, "src/features/seo/SeoDetailViews.jsx"), "utf8");
  const links = seoViewsSrc.match(/<Link\b[^>]*>/gs) || [];
  assert.ok(links.length > 0);
  for (const tag of links) {
    assert.match(tag, /prefetch=\{false\}/, `Every <Link> in SeoDetailViews.jsx must set prefetch={false}`);
  }

  const prevMongoUri = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;
  try {
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    assert.ok(
      urls.some((u) =>
        u.includes("/courses/60-day-spoken-english-mastery/day-1-introducing-yourself-naturally")
      ),
      "sitemap must include starter course lesson SEO routes"
    );
    assert.ok(
      urls.some((u) => u.includes("/reading/")),
      "sitemap must include reading passage SEO routes"
    );
  } finally {
    if (prevMongoUri !== undefined) process.env.MONGODB_URI = prevMongoUri;
  }
});
