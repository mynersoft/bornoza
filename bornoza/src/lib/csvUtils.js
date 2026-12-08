export function stripCsvBom(raw = "") {
  return String(raw || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}

/**
 * Parses CSV text cleanly (handles UTF-8 BOM, quoted commas, newlines inside quotes,
 * and escaped double quotes) into an array of trimmed string arrays.
 */
function detectCsvDelimiter(text) {
  let inQuotes = false;
  let hasComma = false;
  let hasTab = false;
  let hasSemicolon = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') i++;
      else if (ch === '"') inQuotes = false;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === "\n") {
      break;
    } else if (ch === ",") {
      hasComma = true;
    } else if (ch === "\t") {
      hasTab = true;
    } else if (ch === ";") {
      hasSemicolon = true;
    }
  }
  if (hasComma) return ",";
  if (hasTab) return "\t";
  if (hasSemicolon) return ";";
  return ",";
}

export function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  const text = stripCsvBom(csvText);
  const delimiter = detectCsvDelimiter(text);

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);

  return rows;
}

export function canonicalCsvHeaderKey(rawHeader = "") {
  return String(rawHeader || "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function parseCsvWithAliases(csvText, canonicalHeaderFn) {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return { headers: rows[0] || [], records: [] };
  }

  const headers = rows[0].map((h) => canonicalHeaderFn(h));
  const records = rows.slice(1).map((cols, idx) => {
    const obj = { _rowNumber: idx + 2 };
    headers.forEach((h, colIdx) => {
      if (h) obj[h] = cols[colIdx] ?? "";
    });
    return obj;
  });

  return { headers, records };
}

export function parseCsvBoolean(value, defaultValue = true) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return defaultValue;
  }
  const normalized = String(value).trim().toLowerCase();
  if (["false", "0", "no", "n", "draft", "unpublished"].includes(normalized)) return false;
  if (["true", "1", "yes", "y", "published"].includes(normalized)) return true;
  return defaultValue;
}

export function parseCsvInteger(value, defaultValue = 0) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return defaultValue;
  }
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : defaultValue;
}
