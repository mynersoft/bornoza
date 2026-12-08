"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import { ModalWrapper } from "@/components/common/UiPrimitives";

const MAX_CSV_BYTES = 2_500_000;
const MAX_INLINE_TEXT_CHARS = 120_000;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function countCsvDataRows(rawText) {
  const text = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  let rowCount = 0;
  let hasCellContent = false;
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else if (ch.trim().length > 0) {
        hasCellContent = true;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === "\n") {
      if (hasCellContent) rowCount += 1;
      hasCellContent = false;
    } else if (ch !== "," && ch.trim().length > 0) {
      hasCellContent = true;
    }
  }
  if (hasCellContent) rowCount += 1;
  return Math.max(0, rowCount - 1);
}

export function CsvImportModal({
  open,
  onClose,
  title,
  entityLabel,
  maxRows,
  requiredHeaders,
  optionalHeaders,
  headerHint,
  sampleFileName,
  sampleCsv,
  extraOptions,
  onImport,
}) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileStats, setFileStats] = useState(null);
  const [csvText, setCsvText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (open) {
      setSelectedFile(null);
      setFileStats(null);
      setCsvText("");
      setIsDragging(false);
      setFileError(null);
      setSubmitError(null);
      setImporting(false);
      setResult(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }, [open]);

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setFileStats(null);
    setFileError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFilePicked = async (file) => {
    if (!file) return;
    setFileError(null);
    setSubmitError(null);
    setResult(null);

    const lowerName = file.name.toLowerCase();
    const mime = (file.type || "").toLowerCase();
    const isAllowedExt = lowerName.endsWith(".csv") || lowerName.endsWith(".txt");
    const isAllowedMime =
      mime === "" ||
      mime.includes("csv") ||
      mime.includes("excel") ||
      mime.startsWith("text/");

    if (!isAllowedExt && !isAllowedMime) {
      setFileError("Please select a valid .csv file.");
      return;
    }

    if (file.size === 0) {
      setFileError("The selected CSV file is empty.");
      return;
    }

    if (file.size > MAX_CSV_BYTES) {
      setFileError("CSV file exceeds the 2.5 MB limit.");
      return;
    }

    try {
      const rawText = await file.text();
      const cleaned = rawText.replace(/^\uFEFF/, "");
      const rowCount = countCsvDataRows(cleaned);
      if (rowCount === 0) {
        setFileError("No data rows found in this CSV file. Include a header row and at least 1 data row.");
        return;
      }

      const previewOnly = cleaned.length > MAX_INLINE_TEXT_CHARS;
      setSelectedFile(file);
      setFileStats({
        name: file.name,
        sizeLabel: formatBytes(file.size),
        rowCount,
        previewOnly,
      });
      setCsvText(
        previewOnly
          ? cleaned.split(/\r?\n/).slice(0, 15).join("\n")
          : cleaned
      );

      if (rowCount > maxRows) {
        setFileError(
          `Detected ~${rowCount} rows. Maximum ${maxRows} rows are allowed per import.`
        );
      }
    } catch {
      setFileError("Could not read the selected file. Ensure it is UTF-8 encoded CSV.");
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([`\uFEFF${sampleCsv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = sampleFileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async () => {
    if (importing) return;
    setSubmitError(null);
    setResult(null);

    if (!selectedFile && !csvText.trim()) {
      setSubmitError("Upload a .csv file or paste CSV rows first.");
      return;
    }

    setImporting(true);
    try {
      const res = await onImport({
        file: selectedFile,
        csvText: csvText.trim(),
      });
      setResult(res);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "CSV import failed.");
    } finally {
      setImporting(false);
    }
  };

  const canSubmit = !importing && Boolean(selectedFile || csvText.trim()) && (!fileStats || fileStats.rowCount <= maxRows);

  return (
    <ModalWrapper open={open} onClose={onClose} title={title} maxWidth="max-w-2xl">
      <div className="space-y-4 text-xs">
        {/* Toolbar: Header summary + Sample download */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/60">
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            Upload a <code className="rounded bg-white px-1 py-0.5 dark:bg-slate-800">.csv</code> file or paste up to {maxRows} rows (max 2.5 MB).
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                clearSelectedFile();
                setCsvText(sampleCsv);
                setSubmitError(null);
                setResult(null);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Load Sample
            </button>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-[#0E6B3B] hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5" /> Sample .csv
            </button>
          </div>
        </div>

        {/* Column Pills */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-500 dark:text-slate-400">Required:</span>
            {requiredHeaders.map((h) => (
              <code
                key={h}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                {h}
              </code>
            ))}
          </div>
          {optionalHeaders.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-500 dark:text-slate-400">Optional:</span>
              {optionalHeaders.map((h) => (
                <code
                  key={h}
                  className="rounded-lg border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {h}
                </code>
              ))}
            </div>
          )}
          {headerHint && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{headerHint}</p>
          )}
        </div>

        {/* File Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            void handleFilePicked(dropped);
          }}
          className={`rounded-2xl border-2 border-dashed p-4 transition ${
            isDragging
              ? "border-[#0E6B3B] bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/30"
              : "border-slate-300 bg-slate-50/60 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900/40"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv,application/vnd.ms-excel,text/plain"
            onChange={(e) => void handleFilePicked(e.target.files?.[0])}
            className="hidden"
          />

          {fileStats ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#0E6B3B] dark:bg-emerald-950/70 dark:text-emerald-300">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900 dark:text-white">
                    {fileStats.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {fileStats.sizeLabel} • ~{fileStats.rowCount} data row{fileStats.rowCount === 1 ? "" : "s"}
                    {fileStats.previewOnly ? " (showing preview below)" : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Change File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearSelectedFile();
                    setCsvText("");
                  }}
                  aria-label="Remove selected CSV file"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 py-2 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-[#0E6B3B] dark:bg-emerald-950/70 dark:text-emerald-300">
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  Drop your <code className="font-mono">.csv</code> file here
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Supports UTF-8 CSV with Bangla &amp; English text
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0B552F]"
              >
                <Upload className="h-3.5 w-3.5" /> Choose .csv File
              </button>
            </div>
          )}
        </div>

        {fileError && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{fileError}</span>
          </div>
        )}

        {/* Section-specific defaults (category / publish / premium) */}
        {extraOptions}

        {/* CSV Preview / Paste Box */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="font-bold text-slate-700 dark:text-slate-200">
              {selectedFile
                ? fileStats?.previewOnly
                  ? "CSV File Preview (first 15 lines — full file will be uploaded)"
                  : "CSV File Preview (editable)"
                : "Or Paste CSV Text"}
            </label>
            {csvText && (
              <button
                type="button"
                onClick={() => {
                  clearSelectedFile();
                  setCsvText("");
                  setSubmitError(null);
                  setResult(null);
                }}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </div>
          <textarea
            rows={6}
            value={csvText}
            readOnly={Boolean(fileStats?.previewOnly)}
            placeholder={sampleCsv}
            onChange={(e) => {
              if (selectedFile) {
                clearSelectedFile();
              }
              setCsvText(e.target.value);
              setSubmitError(null);
            }}
            className="w-full rounded-2xl border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-[#0E6B3B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        {submitError && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {result && (
          <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Processed{" "}
                {typeof result.updated === "number"
                  ? result.inserted + result.updated
                  : result.inserted}{" "}
                of {result.totalRows} {entityLabel} (
                {typeof result.updated === "number"
                  ? `${result.inserted} new, ${result.updated} updated`
                  : `${result.duplicates} duplicate${result.duplicates === 1 ? "" : "s"} skipped`}
                {result.createdCategories ? `, ${result.createdCategories} new categories created` : ""}
                {result.createdCourses ? `, ${result.createdCourses} new course${result.createdCourses === 1 ? "" : "s"}` : ""}
                {result.updatedCourses ? `, ${result.updatedCourses} course${result.updatedCourses === 1 ? "" : "s"} updated (same ID)` : ""}
                {result.createdModules ? `, ${result.createdModules} new module${result.createdModules === 1 ? "" : "s"}` : ""}
                {result.updatedModules ? `, ${result.updatedModules} module${result.updatedModules === 1 ? "" : "s"} updated` : ""}
                {result.deletedModules ? `, ${result.deletedModules} module${result.deletedModules === 1 ? "" : "s"} removed` : ""}
                {result.createdLessons ? `, ${result.createdLessons} new lesson${result.createdLessons === 1 ? "" : "s"}` : ""}
                {result.updatedLessons ? `, ${result.updatedLessons} lesson${result.updatedLessons === 1 ? "" : "s"} updated` : ""}
                {result.deletedLessons ? `, ${result.deletedLessons} lesson${result.deletedLessons === 1 ? "" : "s"} removed` : ""}).
              </span>
            </div>
            {result.errors.length > 0 && (
              <div className="max-h-36 overflow-y-auto rounded-xl border border-rose-200/80 bg-white/80 p-2 text-rose-700 dark:border-rose-900/50 dark:bg-slate-900/70 dark:text-rose-300">
                <p className="mb-1 font-bold">
                  {result.errors.length} row issue{result.errors.length === 1 ? "" : "s"}:
                </p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {result.errors.slice(0, 50).map((er, i) => (
                    <li key={i}>{er}</li>
                  ))}
                </ul>
                {result.errors.length > 50 && (
                  <p className="mt-1 font-semibold">
                    + {result.errors.length - 50} more errors
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white transition hover:bg-[#0B552F] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {importing
              ? "Importing..."
              : selectedFile
                ? "Upload & Import"
                : "Run Import"}
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}
