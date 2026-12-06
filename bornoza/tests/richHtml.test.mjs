import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeHtmlEntities,
  isHtmlString,
  plainTextFromHtml,
  sanitizeHtmlContent,
} from "../src/lib/sanitizeHtml.js";
import { normalizeContentBlocks, sanitizeRichText } from "../src/lib/courseUtils.js";

test("sanitizeHtmlContent preserves Tiptap formatting and strips unsafe vectors", () => {
  const dirty =
    '<h1 style="text-align: center; position: fixed">Lesson 1</h1>' +
    '<p><strong>Bold</strong> <em>Italic</em> <u>Under</u> <s>Strike</s> <mark>Key</mark></p>' +
    '<ul><li><p>Point &amp; item</p></li></ul>' +
    '<blockquote><p>Remember this tip.</p></blockquote>' +
    '<p><a href="https://example.com/notes" onclick="alert(1)">Notes</a> ' +
    '<a href="javascript:alert(1)">BadLink</a></p>' +
    '<script>alert("xss")</script><iframe src="https://evil.test"></iframe>';

  const clean = sanitizeHtmlContent(dirty);

  assert.match(clean, /<h1 style="text-align: center">Lesson 1<\/h1>/);
  assert.match(clean, /<strong>Bold<\/strong>/);
  assert.match(clean, /<mark>Key<\/mark>/);
  assert.match(clean, /<blockquote><p>Remember this tip\.<\/p><\/blockquote>/);
  assert.match(clean, /href="https:\/\/example\.com\/notes"/);
  assert.match(clean, /rel="noopener noreferrer"/);
  assert.doesNotMatch(clean, /<script/i);
  assert.doesNotMatch(clean, /<iframe/i);
  assert.doesNotMatch(clean, /onclick/i);
  assert.doesNotMatch(clean, /javascript:/i);
  assert.doesNotMatch(clean, /position:\s*fixed/i);
});

test("isHtmlString, decodeHtmlEntities, and plainTextFromHtml behave accurately", () => {
  assert.equal(isHtmlString("<p>Hello <strong>world</strong></p>"), true);
  assert.equal(isHtmlString("Plain text lesson\nLine two"), false);
  assert.equal(isHtmlString(""), false);

  assert.equal(decodeHtmlEntities("It&rsquo;s A &amp; B &mdash; ok&nbsp;!"), "It\u2019s A & B \u2014 ok !");
  assert.equal(plainTextFromHtml("<p></p>"), "");
  assert.equal(plainTextFromHtml("<p>&nbsp;  </p>"), "");
  assert.equal(
    plainTextFromHtml("<h2>Title</h2><p>First <strong>word</strong> &amp; second.</p>"),
    "Title\nFirst word & second."
  );
});

test("sanitizeRichText and normalizeContentBlocks handle empty Tiptap HTML safely", () => {
  assert.equal(sanitizeRichText("<p>Hello</p><script>bad()</script>"), "<p>Hello</p>");

  const normalized = normalizeContentBlocks([
    {
      type: "text",
      title: "Grammar Notes",
      text: "<p>Use <strong>am/is/are</strong> properly.</p>",
      order: 1,
    },
  ]);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].text, "<p>Use <strong>am/is/are</strong> properly.</p>");

  assert.throws(
    () => normalizeContentBlocks([{ type: "text", title: "", text: "<p></p>" }]),
    /cannot be empty/i
  );
});

test("sanitizeHtmlContent preserves bounded font-size, font-weight, and safe color styles while blocking oversized values", () => {
  const html =
    '<div class="bornoza-lesson-content"><h2><span style="font-size:28px;color:#16a34a;font-weight:700">I am + noun</span></h2>' +
    '<p><span style="font-size:999px;position:fixed">Oversized</span></p></div>';
  const clean = sanitizeHtmlContent(html);

  assert.match(clean, /font-size:\s*28px/);
  assert.match(clean, /color:\s*#16a34a/);
  assert.match(clean, /font-weight:\s*700/);
  assert.doesNotMatch(clean, /999px/);
  assert.doesNotMatch(clean, /position:\s*fixed/i);
});

