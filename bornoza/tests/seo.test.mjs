import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("index.html includes Bornoza BD & global SEO meta tags, hreflang, OG, and JSON-LD", () => {
  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  assert.match(html, /<title>Bornoza/i);
  assert.match(html, /meta\s+name="description"/i);
  assert.match(html, /rel="canonical"/i);
  assert.match(html, /hreflang="en-BD"/i);
  assert.match(html, /hreflang="bn-BD"/i);
  assert.match(html, /hreflang="x-default"/i);
  assert.match(html, /property="og:image"/i);
  assert.match(html, /name="twitter:card"/i);
  assert.match(html, /"@type":\s*"EducationalOrganization"/);
  assert.match(html, /"@type":\s*"FAQPage"/);
});

test("public SEO assets, robots.txt, sitemap.xml, and manifest exist and are valid", () => {
  const publicDir = path.join(rootDir, "public");
  for (const file of [
    "robots.txt",
    "sitemap.xml",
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

  const robots = fs.readFileSync(path.join(publicDir, "robots.txt"), "utf8");
  assert.match(robots, /Sitemap:\s*https?:\/\/.+\/sitemap\.xml/i);
  assert.match(robots, /Disallow:\s*\/api\//i);

  const sitemap = fs.readFileSync(path.join(publicDir, "sitemap.xml"), "utf8");
  assert.match(sitemap, /\/english-learning-bangladesh/);
  assert.match(sitemap, /\/ai-speaking-practice/);
  assert.match(sitemap, /\/vocabulary-builder/);
  assert.match(sitemap, /\/sentence-patterns/);

  const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, "site.webmanifest"), "utf8"));
  assert.equal(manifest.short_name, "Bornoza");
});
