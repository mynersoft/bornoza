import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import robots from "../src/app/robots.js";
import sitemap from "../src/app/sitemap.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("Next.js root layout includes Bornoza BD & global SEO meta tags, OG, JSON-LD, and delegates canonical/hreflang to routes", () => {
  const layoutSrc = fs.readFileSync(path.join(rootDir, "src/app/layout.js"), "utf8");
  const pageSrc = fs.readFileSync(path.join(rootDir, "src/app/page.js"), "utf8");
  const seoMetaSrc = fs.readFileSync(path.join(rootDir, "src/lib/seoMetadata.js"), "utf8");
  assert.match(layoutSrc, /Plus_Jakarta_Sans/);
  assert.match(layoutSrc, /Hind_Siliguri/);
  assert.match(layoutSrc, /metadataBase/);
  assert.doesNotMatch(layoutSrc, /\balternates\s*:/);
  assert.match(layoutSrc, /serializeJsonLd\(/);
  assert.match(pageSrc, /buildPublicMetadata\("\/"\)/);
  assert.match(seoMetaSrc, /"en-BD"/);
  assert.match(seoMetaSrc, /"bn-BD"/);
  assert.match(seoMetaSrc, /"x-default"/);
  assert.match(layoutSrc, /openGraph/);
  assert.match(layoutSrc, /twitter/);
  assert.match(layoutSrc, /"EducationalOrganization"/);
  assert.match(layoutSrc, /"FAQPage"/);
});

test("public SEO assets, dynamic robots.js, sitemap.js, and manifest exist and are valid", async () => {
  const publicDir = path.join(rootDir, "public");
  for (const file of [
    "site.webmanifest",
    "favicon.svg",
    "icon-192.png",
    "icon-512.png",
    "apple-touch-icon.png",
    "og-cover.png",
  ]) {
    const fullPath = path.join(publicDir, file);
    assert.ok(fs.existsSync(fullPath), `Missing public SEO asset: ${file}`);
    assert.ok(fs.statSync(fullPath).size > 0, `Empty public SEO asset: ${file}`);
  }

  const robotsRes = robots();
  assert.match(robotsRes.sitemap, /https?:\/\/.+\/sitemap\.xml/i);
  assert.ok(robotsRes.rules[0].disallow.includes("/api/"));

  const prevMongoUri = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;
  try {
    const sitemapEntries = await sitemap();
    const urls = sitemapEntries.map((item) => item.url);
    assert.ok(urls.some((u) => u.endsWith("/english-learning-bangladesh")));
    assert.ok(urls.some((u) => u.endsWith("/vocabulary-builder")));
    assert.ok(urls.some((u) => u.endsWith("/sentence-patterns")));
  } finally {
    if (prevMongoUri !== undefined) process.env.MONGODB_URI = prevMongoUri;
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, "site.webmanifest"), "utf8"));
  assert.equal(manifest.short_name, "Bornoza");
});
