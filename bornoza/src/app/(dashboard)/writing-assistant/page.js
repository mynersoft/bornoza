"use client";

import React from "react";
import { Check, SpellCheck } from "lucide-react";
import { WritingAssistantEditor } from "@/components/writing/WritingAssistantEditor";

export default function WritingAssistantPage() {
  return (
    <main className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <div className="mx-auto max-w-4xl px-4 py-6 md:py-8">
        {/* Header */}
        <header className="mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E6B3B] text-white shadow-sm">
              <SpellCheck size={26} />
            </div>

            <div>
              <h1 className="font-display text-2xl font-bold">Writing Assistant</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Write better English with Bornoza
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {["Spell Check", "Grammar Check", "Punctuation"].map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#0E6B3B] dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                <Check size={13} />
                {item}
              </span>
            ))}
          </div>
        </header>

        <WritingAssistantEditor
          allowPaste={true}
          showCopyClear={true}
          maxChars={20_000}
          minEditorHeightClass="min-h-[260px]"
        />

        {/* Footer */}
        <footer className="mt-8 pb-8 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Made for English learners by Bornoza.
          </p>
          <a
            href="https://languagetool.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-block text-xs font-semibold text-[#0E6B3B] hover:underline dark:text-emerald-400"
          >
            Grammar checking powered by LanguageTool
          </a>
        </footer>
      </div>
    </main>
  );
}
