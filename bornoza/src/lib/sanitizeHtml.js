const DANGEROUS_CONTAINER_TAGS = [
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "applet",
  "noscript",
  "template",
  "svg",
  "math",
  "form",
  "textarea",
  "select",
  "button",
];

const DANGEROUS_VOID_TAGS = [
  "input",
  "meta",
  "link",
  "base",
];

const SAFE_ALIGN_VALUES = new Set(["left", "center", "right", "justify"]);
const SAFE_COLOR_RE =
  /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(0|1|0?\.\d+)\s*\)|[a-zA-Z]{3,20})$/;

const ENTITY_MAP = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
  rsquo: "\u2019",
  lsquo: "\u2018",
  rdquo: "\u201D",
  ldquo: "\u201C",
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  bull: "\u2022",
  middot: "\u00B7",
  copy: "\u00A9",
  reg: "\u00AE",
  trade: "\u2122",
};

export function decodeHtmlEntities(input) {
  const raw = String(input || "");
  if (!raw || !raw.includes("&")) return raw;
  return raw.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z0-9]+);/g, (full, entity) => {
    const lower = entity.toLowerCase();
    if (ENTITY_MAP[lower]) return ENTITY_MAP[lower];
    if (lower.startsWith("#x")) {
      const code = Number.parseInt(lower.slice(2), 16);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
    } else if (lower.startsWith("#")) {
      const code = Number.parseInt(lower.slice(1), 10);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
    }
    return full;
  });
}

export function isHtmlString(input) {
  const raw = String(input || "").trim();
  if (!raw) return false;
  return /<\s*\/?\s*(p|div|h[1-6]|ul|ol|li|blockquote|pre|code|strong|b|em|i|u|s|del|strike|mark|hr|br|a|span|table|thead|tbody|tr|th|td)\b[^>]*>/i.test(
    raw
  );
}

export function plainTextFromHtml(input) {
  const raw = String(input || "");
  if (!raw) return "";
  const withBreaks = raw
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\/\s*(p|div|h[1-6]|li|blockquote|pre|tr)\s*>/gi, "\n");
  const stripped = withBreaks.replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(stripped)
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function isSafeHref(rawUrl) {
  const cleaned = decodeHtmlEntities(String(rawUrl || ""))
    .replace(/[\u0000-\u0020]+/g, "")
    .trim();
  if (!cleaned) return false;
  if (cleaned.startsWith("/") || cleaned.startsWith("#")) return true;
  return /^(https?:|mailto:|tel:)/i.test(cleaned);
}

function sanitizeInlineStyle(styleValue) {
  const raw = String(styleValue || "").trim();
  if (!raw) return "";
  const safeParts = [];
  for (const decl of raw.split(";")) {
    const idx = decl.indexOf(":");
    if (idx === -1) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!val || /url\s*\(|expression\s*\(|javascript:/i.test(val)) continue;
    if (prop === "text-align" && SAFE_ALIGN_VALUES.has(val.toLowerCase())) {
      safeParts.push(`text-align: ${val.toLowerCase()}`);
    } else if ((prop === "color" || prop === "background-color") && SAFE_COLOR_RE.test(val)) {
      safeParts.push(`${prop}: ${val}`);
    } else if (prop === "font-size") {
      const pxMatch = val.match(/^(\d{1,2}(?:\.\d+)?)px$/i);
      if (pxMatch) {
        const px = Number(pxMatch[1]);
        if (px >= 10 && px <= 48) {
          safeParts.push(`font-size: ${px}px`);
        }
      }
    } else if (prop === "font-weight" && /^(normal|bold|600|700|800)$/i.test(val)) {
      safeParts.push(`font-weight: ${val.toLowerCase()}`);
    }
  }
  return safeParts.join("; ");
}

function sanitizeAttributes(tagName, rawAttrs) {
  if (!rawAttrs) return tagName === "a" ? ' target="_blank" rel="noopener noreferrer"' : "";
  const lowerTag = tagName.toLowerCase();
  const kept = [];
  let hasHref = false;
  let hasRel = false;
  let hasTarget = false;

  const attrRegex = /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const name = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";

    if (name.startsWith("on") || name === "srcdoc" || name === "formaction") {
      continue;
    }

    if (lowerTag === "a") {
      if (name === "href") {
        if (isSafeHref(val)) {
          kept.push(`href="${val.trim().replace(/"/g, "&quot;")}"`);
          hasHref = true;
        }
        continue;
      }
      if (name === "target") {
        hasTarget = true;
        kept.push('target="_blank"');
        continue;
      }
      if (name === "rel") {
        hasRel = true;
        kept.push('rel="noopener noreferrer"');
        continue;
      }
    }

    if (name === "style") {
      const safeStyle = sanitizeInlineStyle(val);
      if (safeStyle) kept.push(`style="${safeStyle}"`);
      continue;
    }

    if (name === "data-color" && SAFE_COLOR_RE.test(val.trim())) {
      kept.push(`data-color="${val.trim()}"`);
      continue;
    }

    if ((lowerTag === "td" || lowerTag === "th") && (name === "colspan" || name === "rowspan")) {
      const n = Number.parseInt(val, 10);
      if (Number.isFinite(n) && n >= 1 && n <= 20) {
        kept.push(`${name}="${n}"`);
      }
      continue;
    }

    if (lowerTag === "ol" && name === "start") {
      const n = Number.parseInt(val, 10);
      if (Number.isFinite(n) && n >= 1 && n <= 9999) {
        kept.push(`start="${n}"`);
      }
      continue;
    }

    if (name === "class") {
      const cleanClasses = val
        .split(/\s+/)
        .filter((c) => /^[a-zA-Z0-9_-]{1,40}$/.test(c))
        .slice(0, 8)
        .join(" ");
      if (cleanClasses) kept.push(`class="${cleanClasses}"`);
    }
  }

  if (lowerTag === "a" && hasHref) {
    if (!hasTarget) kept.push('target="_blank"');
    if (!hasRel) kept.push('rel="noopener noreferrer"');
  }

  return kept.length ? ` ${kept.join(" ")}` : "";
}

export function sanitizeHtmlContent(input) {
  let html = String(input || "");
  if (!html) return "";

  const containerRegex = new RegExp(
    `<\\s*(${DANGEROUS_CONTAINER_TAGS.join("|")})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`,
    "gi"
  );
  const voidRegex = new RegExp(
    `<\\s*\\/?\\s*(${[...DANGEROUS_CONTAINER_TAGS, ...DANGEROUS_VOID_TAGS].join("|")})\\b[^>]*\\/?>`,
    "gi"
  );

  html = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(containerRegex, "")
    .replace(voidRegex, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/vbscript\s*:/gi, "");

  // Normalize attributes on remaining tags
  html = html.replace(/<(\/?)\s*([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (full, slash, tag, attrs) => {
    const cleanTag = tag.toLowerCase();
    if (slash) {
      return `</${cleanTag}>`;
    }
    const selfClosing = /\/\s*$/.test(attrs);
    const attrInput = selfClosing ? attrs.replace(/\/\s*$/, "") : attrs;
    const safeAttrs = sanitizeAttributes(cleanTag, attrInput);
    return selfClosing ? `<${cleanTag}${safeAttrs} />` : `<${cleanTag}${safeAttrs}>`;
  });

  return html.trim();
}
