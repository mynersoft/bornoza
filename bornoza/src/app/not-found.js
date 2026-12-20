import React from "react";
import Link from "next/link";

export const metadata = {
  title: "Page Not Found | Bornoza",
  description:
    "The page you requested could not be found. Continue learning English with Bornoza courses, vocabulary, patterns, reading, and listening.",
  robots: {
    index: false,
    follow: true,
  },
};

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAF9] px-4 py-16 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-[#131C31]">
        <p className="font-display text-sm font-extrabold uppercase tracking-widest text-[#0E6B3B] dark:text-emerald-400">
          404 · Not Found
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold">
          This page doesn&apos;t exist
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          The lesson, word, or page may have been removed or unpublished. Explore our public learning hubs below.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/"
            prefetch={false}
            className="inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#0B552F]"
          >
            Go Home
          </Link>
          <Link
            href="/courses"
            prefetch={false}
            className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            Courses
          </Link>
          <Link
            href="/vocabulary"
            prefetch={false}
            className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            Vocabulary
          </Link>
          <Link
            href="/reading"
            prefetch={false}
            className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            Reading
          </Link>
          <Link
            href="/patterns"
            prefetch={false}
            className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            Patterns
          </Link>
        </div>
      </div>
    </main>
  );
}
