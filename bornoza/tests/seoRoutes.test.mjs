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
    assert.ok(
      urls.some((u) => u.endsWith("/vocabulary")) &&
        urls.some((u) => u.endsWith("/patterns")) &&
        urls.some((u) => u.endsWith("/reading")),
      "sitemap must include indexable /vocabulary, /patterns, and /reading hubs"
    );
    assert.equal(new Set(urls).size, urls.length, "sitemap URLs must be deduplicated");
    for (const entry of entries) {
      assert.match(entry.url, /^https:\/\/bornoza\.vercel\.app\//, "sitemap URLs must use canonical HTTPS host");
      assert.equal(
        entry.lastModified,
        undefined,
        `static/starter sitemap entry ${entry.url} must not emit a fake lastModified timestamp`
      );
    }
  } finally {
    if (prevMongoUri !== undefined) process.env.MONGODB_URI = prevMongoUri;
  }
});

test("technical SEO fixes preserve SSR, real 404s, accurate Course JSON-LD, indexable hubs, and crawlable links", async () => {
  const notFoundSrc = fs.readFileSync(path.join(rootDir, "src/app/not-found.js"), "utf8");
  assert.doesNotMatch(notFoundSrc, /redirect\(/);
  assert.match(notFoundSrc, /index:\s*false/);

  const persistentShellSrc = fs.readFileSync(
    path.join(rootDir, "src/components/layout/PersistentAppShell.jsx"),
    "utf8"
  );
  const appShellDynamicMatch = persistentShellSrc.match(/const AppShell = dynamic\(([\s\S]*?)\);/);
  assert.ok(appShellDynamicMatch, "PersistentAppShell must keep dynamic AppShell import");
  assert.doesNotMatch(appShellDynamicMatch[1], /ssr:\s*false/);

  const dualViewsSrc = fs.readFileSync(
    path.join(rootDir, "src/features/website/DualRouteViews.jsx"),
    "utf8"
  );
  const homeDynamicMatch = dualViewsSrc.match(/const HomePage = dynamic\(([\s\S]*?)\);/);
  assert.ok(homeDynamicMatch, "DualRouteViews must keep dynamic HomePage import");
  assert.doesNotMatch(homeDynamicMatch[1], /ssr:\s*false/);

  const coursePageSrc = fs.readFileSync(
    path.join(rootDir, "src/app/(website)/courses/[slug]/page.js"),
    "utf8"
  );
  assert.match(coursePageSrc, /getPublicCourseWithLessonsBySlug/);
  assert.match(coursePageSrc, /notFound\(\)/);
  assert.match(coursePageSrc, /generateStaticParams/);
  assert.match(coursePageSrc, /serializeJsonLd\(/);

  for (const hubRel of [
    "src/app/(dashboard)/vocabulary/page.js",
    "src/app/(dashboard)/reading/page.js",
    "src/app/(dashboard)/patterns/page.js",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, hubRel), "utf8");
    assert.match(src, /buildPublicMetadata\(/, `${hubRel} must be indexable`);
    assert.doesNotMatch(src, /buildPrivateMetadata\(/, `${hubRel} must not be noindex`);
    assert.match(src, /serializeJsonLd\(/, `${hubRel} must escape JSON-LD safely`);
  }

  const homeSrc = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/HomePage.jsx"),
    "utf8"
  );
  assert.match(homeSrc, /<h1\b/);
  const homeLinks = homeSrc.match(/<Link\b[^>]*>/gs) || [];
  assert.ok(homeLinks.length >= 10, "HomePage must use crawlable <Link> tags for discovery");
  for (const tag of homeLinks) {
    assert.match(tag, /prefetch=\{false\}/, "Every <Link> in HomePage.jsx must set prefetch={false}");
  }

  const { buildCourseJsonLd } = await import("../src/lib/seoMetadata.js");
  const paidLd = buildCourseJsonLd(
    { title: "Pro Spoken Course", isPremium: true, price: 1499, level: "Intermediate" },
    "pro-spoken-course"
  );
  assert.equal(paidLd.offers.category, "Paid");
  assert.equal(paidLd.offers.price, "1499");
  assert.equal(paidLd.offers.priceCurrency, "BDT");

  const freeLd = buildCourseJsonLd(
    { title: "Free Starter Course", isPremium: false, price: 0, level: "Beginner" },
    "free-starter-course"
  );
  assert.equal(freeLd.offers.category, "Free");
  assert.equal(freeLd.offers.price, "0");
});

