"use client";

import React from "react";

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#F8FAF9] p-6 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-900/50 dark:bg-[#131C31]">
          <h2 className="font-display text-lg font-extrabold text-rose-600 dark:text-rose-400">
            Unexpected Application Error
          </h2>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {error?.message || "A critical error occurred while rendering Bornoza."}
          </p>
          <button
            type="button"
            onClick={() => reset?.()}
            className="mt-4 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
