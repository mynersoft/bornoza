"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, ImagePlus, Loader2, RotateCcw, ScanText } from "lucide-react";
import { ModalWrapper } from "@/components/common/UiPrimitives";
import { apiRequest } from "@/lib/apiClient";

const ALLOWED_EXTENSIONS = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_CLIENT_BYTES = 6 * 1024 * 1024;

export function HandwritingScannerModal({ open, onClose, onExtractedText }) {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const abortRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");

  // Clean up object URL whenever file changes or modal closes
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resetScanner = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl("");
    setScanning(false);
    setError("");
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  };

  useEffect(() => {
    if (!open) {
      resetScanner();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleFileChosen = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const mime = String(file.type || "").toLowerCase();
    if (mime && !ALLOWED_EXTENSIONS.includes(mime)) {
      setError("Please select a JPEG, PNG, or WebP image of your handwritten English text.");
      return;
    }

    if (file.size > MAX_CLIENT_BYTES) {
      setError("Photo is too large (max 6 MB). Please take a closer photo of the text.");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextUrl);
    setError("");
  };

  const handleProcessOcr = async () => {
    if (!selectedFile || scanning) return;
    setScanning(true);
    setError("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const formData = new FormData();
      formData.append("image", selectedFile);

      const res = await apiRequest("/api/v1/community/ocr", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      const extracted = String(res?.text || "").trim();
      if (!extracted) {
        setError("No readable English handwriting was found. Please retake the photo clearly.");
        return;
      }

      onExtractedText?.(extracted);
      resetScanner();
      onClose?.();
    } catch (err) {
      if (err?.name === "AbortError") return;
      setError(
        err instanceof Error
          ? err.message
          : "Could not scan handwriting. Please check lighting and try again."
      );
    } finally {
      if (!controller.signal.aborted) {
        setScanning(false);
      }
      abortRef.current = null;
    }
  };

  return (
    <ModalWrapper
      open={open}
      onClose={() => {
        resetScanner();
        onClose?.();
      }}
      title="Scan Handwriting (English)"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Take a clear photo of your handwritten English notebook. Extracted text will open in the
          Writing Assistant so you can review and edit before posting. Photos are never saved.
        </p>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileChosen}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={handleFileChosen}
        />

        {!previewUrl ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0E6B3B] px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0B552F]"
            >
              <Camera className="h-5 w-5" />
              Open Camera & Capture
            </button>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ImagePlus className="h-4 w-4" />
              Choose Existing Photo
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950/5 dark:border-slate-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Handwriting photo preview"
                className="max-h-72 w-full object-contain"
              />
            </div>

            {scanning && (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-[#0E6B3B] dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span>Recognizing English handwriting... Please wait.</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={scanning}
                onClick={() => {
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setSelectedFile(null);
                  setPreviewUrl("");
                  setError("");
                  if (cameraInputRef.current) cameraInputRef.current.value = "";
                  if (galleryInputRef.current) galleryInputRef.current.value = "";
                }}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
                Retake Photo
              </button>

              <button
                type="button"
                disabled={scanning}
                onClick={handleProcessOcr}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#0E6B3B] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-60"
              >
                {scanning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Scanning...
                  </>
                ) : (
                  <>
                    <ScanText className="h-4 w-4" />
                    Scan Text
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <p>{error}</p>
              {previewUrl && !scanning && (
                <button
                  type="button"
                  onClick={handleProcessOcr}
                  className="mt-1.5 font-bold underline"
                >
                  Retry Scan
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </ModalWrapper>
  );
}
