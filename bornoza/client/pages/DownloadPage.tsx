import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  Flame,
  GraduationCap,
  Headphones,
  Menu,
  Mic,
  Puzzle,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Volume2,
  Wifi,
  X,
} from "lucide-react";
import { APP_DOWNLOAD_CONFIG } from "../config/appDownload";
import { apiRequest, getBackendBaseUrl } from "../lib/apiClient";
import { queryKeys } from "../lib/queryClient";
import type { PublicAppReleaseInfo } from "../types/admin";

type PreviewTabId = "home" | "vocab" | "speaking";

interface FeatureItem {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tag: string;
  accent: "green" | "amber";
}

const FEATURES: FeatureItem[] = [
  {
    title: "AI Speaking Partner",
    description:
      "Speak naturally on daily life, IELTS, or job interviews and get real-time grammar & phrasing feedback explained in simple Bangla.",
    icon: Mic,
    tag: "Voice & Chat",
    accent: "green",
  },
  {
    title: "SM-2 Vocabulary Builder",
    description:
      "Master high-frequency words permanently with spaced-repetition flashcards, Word of the Day, US/UK audio, and 5 interactive quiz modes.",
    icon: BookOpen,
    tag: "Daily 5–500 Words",
    accent: "amber",
  },
  {
    title: "Reading with Bangla Support",
    description:
      "Read CEFR A1–C2 passages sentence by sentence with adjustable audio narration, tap-to-translate Bangla meanings, and comprehension checks.",
    icon: FileText,
    tag: "CEFR A1–C2",
    accent: "green",
  },
  {
    title: "Spoken Sentence Patterns",
    description:
      "Stop translating word-for-word from Bengali. Learn ready-to-use spoken structures with voice drills and practical examples.",
    icon: Puzzle,
    tag: "Voice Drills",
    accent: "amber",
  },
  {
    title: "Live 1-on-1 Practice Calls",
    description:
      "Join low-bandwidth audio or video practice rooms with fellow learners and study buddies whenever you want real conversation practice.",
    icon: Headphones,
    tag: "Audio & Video",
    accent: "green",
  },
  {
    title: "Guided 60-Day Courses",
    description:
      "Follow day-by-day lessons with video, downloadable PDFs, and automatic progress sync across Android and your Bornoza web account.",
    icon: GraduationCap,
    tag: "Synced Progress",
    accent: "amber",
  },
];

const INSTALL_PHASES = [
  {
    phase: "01",
    title: "Download bornoza.apk",
    summary:
      "Tap Download bornoza.apk below. Your browser downloads the official signed Android package directly.",
  },
  {
    phase: "02",
    title: "Allow Browser Install",
    summary:
      "Open the file from Downloads or your notification shade and tap Settings → Allow from this source when Android asks.",
  },
  {
    phase: "03",
    title: "Install & Sign In",
    summary:
      "Tap Install, open Bornoza, and sign in with Google or Email to sync your vocabulary, courses, and daily streak.",
  },
];

const QUICK_STEPS = [
  "Tap Download bornoza.apk.",
  "Wait for bornoza.apk to finish downloading.",
  "Tap the downloaded file in Notifications or Files.",
  "Allow installation from this source if prompted.",
  "Tap Install and wait a few seconds.",
  "Open Bornoza and start practicing.",
];

const FAQ_ITEMS = [
  {
    question: "Is Bornoza free to download and use?",
    answer:
      "Yes. Downloading bornoza.apk is completely free, and you get daily vocabulary flashcards, Word of the Day, sentence patterns, reading practice, and AI speaking sessions right away.",
  },
  {
    question: "Where does bornoza.apk download from?",
    answer:
      "The download button always serves the latest official bornoza.apk published by Bornoza (either directly from our fast Vercel release server or our official GitHub Releases mirror).",
  },
  {
    question: "Why does Android show an Unknown Sources prompt?",
    answer:
      "Android shows this standard security dialog whenever you install an official APK directly outside Google Play. Allow permission for Chrome or your File Manager for that one install, then tap Install.",
  },
  {
    question: "Will my Web progress sync with the Android app?",
    answer:
      "Yes. Sign in with the same Google or email account in both the Android app and bornoza.vercel.app—your vocabulary reviews, streaks, courses, and reading progress stay in sync.",
  },
  {
    question: "How do I update Bornoza when a new version comes out?",
    answer:
      "Visit bornoza.vercel.app/download anytime, tap Download bornoza.apk, and install the updated APK right over your existing app—your data and login remain intact.",
  },
];

export function DownloadPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [previewTab, setPreviewTab] = useState<PreviewTabId>("home");

  const { data: liveRelease } = useQuery({
    queryKey: queryKeys.publicAppRelease(),
    queryFn: ({ signal }) =>
      apiRequest<PublicAppReleaseInfo>("/api/v1/public/app-release", {
        skipAuth: true,
        signal,
      }),
    staleTime: 30_000,
    gcTime: 10 * 60_000,
  });

  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, []);

  const releaseInfo = useMemo(() => {
    const baseUrl = getBackendBaseUrl();
    const versionName = liveRelease?.versionName || "1.0.0";
    const versionCode = liveRelease?.versionCode || 1;
    const fileSizeLabel =
      liveRelease?.hasVercelBlobApk && liveRelease?.fileSizeLabel
        ? liveRelease.fileSizeLabel
        : APP_DOWNLOAD_CONFIG.approximateFileSize;
    const hasVercelApk = Boolean(liveRelease?.hasVercelBlobApk);
    const primaryDownloadUrl = hasVercelApk
      ? `${baseUrl}${liveRelease?.downloadUrl || APP_DOWNLOAD_CONFIG.publicApkDownloadPath}`
      : APP_DOWNLOAD_CONFIG.apkDownloadUrl;

    return {
      fileName: APP_DOWNLOAD_CONFIG.fileName,
      versionName,
      versionCode,
      fileSizeLabel,
      hasVercelApk,
      primaryDownloadUrl,
      releaseNotes: liveRelease?.releaseNotes || "",
      uploadedAt: liveRelease?.uploadedAt || null,
      releasesUrl: liveRelease?.releasesUrl || APP_DOWNLOAD_CONFIG.releasesUrl,
    };
  }, [liveRelease]);

  const formattedUpdateDate = useMemo(() => {
    if (!releaseInfo.uploadedAt) return "Latest Official Build";
    try {
      return new Date(releaseInfo.uploadedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return "Latest Official Build";
    }
  }, [releaseInfo.uploadedAt]);

  return (
    <div className="min-h-screen bg-[#F6FAF6] text-slate-900 selection:bg-[#1F5D3B]/15 selection:text-[#1F5D3B]">
      {/* Sticky Navigation Header */}
      <header className="sticky top-0 z-40 border-b border-[#1F5D3B]/10 bg-white/90 backdrop-blur-lg">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5D3B]"
          >
            <img
              src={APP_DOWNLOAD_CONFIG.iconUrl}
              alt="Bornoza logo"
              width={40}
              height={40}
              className="h-10 w-10 rounded-xl border border-[#1F5D3B]/15 shadow-xs"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-extrabold leading-none text-[#1F5D3B]">
                  {APP_DOWNLOAD_CONFIG.appName}
                </span>
                <span className="rounded-full bg-[#1F5D3B]/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1F5D3B]">
                  Android
                </span>
              </div>
              <span className="mt-0.5 block text-[11px] font-medium text-slate-500">
                Learn English • Speak Confidently
              </span>
            </div>
          </Link>

          <nav
            aria-label="Download page navigation"
            className="hidden items-center gap-6 text-sm font-semibold text-slate-700 md:flex"
          >
            <Link to="/" className="transition-colors hover:text-[#1F5D3B]">
              Web App
            </Link>
            <a href="#features" className="transition-colors hover:text-[#1F5D3B]">
              Features
            </a>
            <a href="#download" className="text-[#1F5D3B] transition-colors hover:text-[#16452B]">
              Release
            </a>
            <a href="#install-guide" className="transition-colors hover:text-[#1F5D3B]">
              Install Guide
            </a>
            <a href="#faq" className="transition-colors hover:text-[#1F5D3B]">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href={releaseInfo.primaryDownloadUrl}
              download={releaseInfo.fileName}
              rel="noopener noreferrer"
              className="hidden items-center gap-2 rounded-full bg-[#1F5D3B] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-[#1F5D3B]/20 transition hover:bg-[#16452B] sm:inline-flex"
            >
              <Download className="h-3.5 w-3.5" />
              Download {releaseInfo.fileName}
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 md:hidden"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-slate-100 bg-white px-4 py-4 md:hidden"
          >
            <div className="flex flex-col gap-2 text-sm font-semibold text-slate-700">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 transition hover:bg-[#F6FAF6] hover:text-[#1F5D3B]"
              >
                Web App
              </Link>
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 transition hover:bg-[#F6FAF6] hover:text-[#1F5D3B]"
              >
                Features
              </a>
              <a
                href="#download"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-[#1F5D3B] transition hover:bg-[#F6FAF6]"
              >
                Release &amp; Download
              </a>
              <a
                href="#install-guide"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 transition hover:bg-[#F6FAF6] hover:text-[#1F5D3B]"
              >
                Install Guide
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 transition hover:bg-[#F6FAF6] hover:text-[#1F5D3B]"
              >
                FAQ
              </a>
              <a
                href={releaseInfo.primaryDownloadUrl}
                download={releaseInfo.fileName}
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1F5D3B] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#16452B]"
              >
                <Download className="h-4 w-4" />
                Download {releaseInfo.fileName}
              </a>
            </div>
          </nav>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#1F5D3B]/10 bg-gradient-to-b from-white via-[#F6FAF6] to-[#F0F7F1]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 right-8 h-96 w-96 rounded-full bg-[#1F5D3B]/8 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-[#C88214]/10 blur-3xl"
          />

          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-20">
            {/* Hero Copy */}
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#1F5D3B]/15 bg-white px-3.5 py-1.5 text-xs font-bold text-[#1F5D3B] shadow-2xs">
                <span className="inline-flex items-center gap-1 text-[#C88214]">
                  <Smartphone className="h-3.5 w-3.5" />
                  Android {APP_DOWNLOAD_CONFIG.minAndroidVersion}
                </span>
                <span className="text-slate-300">•</span>
                <span className="font-mono">{releaseInfo.fileName}</span>
                <span className="text-slate-300">•</span>
                <span>v{releaseInfo.versionName}</span>
                {releaseInfo.hasVercelApk && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <Cloud className="h-3 w-3" /> Fast Direct Server
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
                Your Pocket English Coach.{" "}
                <span className="bg-gradient-to-r from-[#1F5D3B] to-[#2E8555] bg-clip-text text-transparent">
                  Speak Confidently.
                </span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Practice spoken English daily with Bangla-guided AI coaching, smart SM-2 flashcards,
                graded reading audio, and live peer speaking rooms — built for fast mobile learning.
              </p>

              {/* Primary CTA Group */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <a
                  href={releaseInfo.primaryDownloadUrl}
                  download={releaseInfo.fileName}
                  rel="noopener noreferrer"
                  aria-label="Download Bornoza APK"
                  className="group inline-flex items-center justify-center gap-3 rounded-2xl bg-[#1F5D3B] px-6 py-4 text-sm font-extrabold text-white shadow-lg shadow-[#1F5D3B]/25 transition hover:-translate-y-0.5 hover:bg-[#16452B]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 transition group-hover:bg-white/25">
                    <Download className="h-4 w-4" />
                  </span>
                  <span className="text-left">
                    <span className="block leading-none">Download {releaseInfo.fileName}</span>
                    <span className="mt-1 block text-[11px] font-semibold text-emerald-100">
                      v{releaseInfo.versionName} • {releaseInfo.fileSizeLabel} • Free Official APK
                    </span>
                  </span>
                </a>

                <a
                  href="#install-guide"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#1F5D3B]/20 bg-white px-5 py-4 text-sm font-bold text-[#1F5D3B] shadow-2xs transition hover:border-[#1F5D3B]/40 hover:bg-[#F6FAF6]"
                >
                  Install Guide
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>

              {/* Trust Badges */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#1F5D3B]" />
                  Official Signed Package
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Wifi className="h-4 w-4 text-[#C88214]" />
                  Low-Data Mobile Friendly
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#1F5D3B]" />
                  Syncs With Web Account
                </span>
              </div>

              {/* Compact Spec Strip */}
              <div className="grid max-w-xl grid-cols-2 gap-2.5 pt-2 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 shadow-2xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    File Name
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-extrabold text-[#1F5D3B]">
                    {releaseInfo.fileName}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 shadow-2xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Version
                  </p>
                  <p className="mt-0.5 text-xs font-extrabold text-slate-900">
                    v{releaseInfo.versionName} (#{releaseInfo.versionCode})
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 shadow-2xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Size
                  </p>
                  <p className="mt-0.5 text-xs font-extrabold text-slate-900">
                    {releaseInfo.fileSizeLabel}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 shadow-2xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Requirement
                  </p>
                  <p className="mt-0.5 text-xs font-extrabold text-slate-900">
                    {APP_DOWNLOAD_CONFIG.minAndroidVersion}
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Android App Preview */}
            <div className="flex flex-col items-center lg:col-span-5 lg:items-end">
              <div className="w-full max-w-[330px]">
                {/* Interactive Screen Switcher */}
                <div
                  role="tablist"
                  aria-label="Preview Bornoza Android app screens"
                  className="mb-3.5 grid grid-cols-3 gap-1 rounded-2xl border border-[#1F5D3B]/15 bg-white p-1 shadow-xs"
                >
                  {(
                    [
                      { id: "home", label: "Today" },
                      { id: "vocab", label: "Vocab SRS" },
                      { id: "speaking", label: "AI Coach" },
                    ] as Array<{ id: PreviewTabId; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={previewTab === tab.id}
                      onClick={() => setPreviewTab(tab.id)}
                      className={`rounded-xl py-2 text-xs font-bold transition ${
                        previewTab === tab.id
                          ? "bg-[#1F5D3B] text-white shadow-xs"
                          : "text-slate-600 hover:text-[#1F5D3B]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Android Phone Device Frame */}
                <div className="rounded-[2.6rem] border-[8px] border-slate-900 bg-slate-900 p-2 shadow-2xl shadow-[#1F5D3B]/25">
                  <div className="overflow-hidden rounded-[2rem] bg-[#F6FAF6]">
                    {/* Status Bar */}
                    <div className="flex items-center justify-between bg-white px-5 pb-2 pt-3 text-[10px] font-bold text-slate-500">
                      <span>9:41</span>
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-900" aria-hidden="true" />
                      <span>5G • 100%</span>
                    </div>

                    {/* Screen Content */}
                    <div className="min-h-[372px] space-y-3 p-4">
                      {/* Shared Mini App Header */}
                      <div className="flex items-center justify-between rounded-2xl bg-white p-3 shadow-2xs ring-1 ring-slate-100">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={APP_DOWNLOAD_CONFIG.iconUrl}
                            alt="Bornoza app header icon"
                            width={30}
                            height={30}
                            className="h-7.5 w-7.5 rounded-xl"
                          />
                          <div>
                            <p className="font-display text-xs font-extrabold text-slate-900">
                              Bornoza
                            </p>
                            <p className="text-[10px] font-medium text-slate-500">
                              Day 14 • Intermediate
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#C88214]/15 px-2.5 py-1 text-[10px] font-extrabold text-[#C88214]">
                          <Flame className="h-3 w-3" />
                          14d
                        </span>
                      </div>

                      {previewTab === "home" && (
                        <>
                          <div className="rounded-2xl bg-gradient-to-br from-[#1F5D3B] to-[#144329] p-4 text-white shadow-sm">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                                <Sparkles className="h-2.5 w-2.5 text-[#FDE68A]" />
                                Word of the Day
                              </span>
                              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
                                <Volume2 className="h-3.5 w-3.5" />
                              </span>
                            </div>
                            <p className="mt-2.5 font-display text-lg font-extrabold">
                              Articulate
                            </p>
                            <p className="text-[11px] font-medium text-emerald-100">
                              স্পষ্টভাষী • Speaking fluently &amp; clearly
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#1F5D3B]/10 text-[#1F5D3B]">
                                <Mic className="h-3.5 w-3.5" />
                              </div>
                              <p className="mt-2 text-xs font-bold text-slate-900">AI Speaking</p>
                              <p className="text-[10px] text-slate-500">Bangla tips</p>
                            </div>
                            <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#C88214]/15 text-[#C88214]">
                                <FileText className="h-3.5 w-3.5" />
                              </div>
                              <p className="mt-2 text-xs font-bold text-slate-900">Reading</p>
                              <p className="text-[10px] text-slate-500">Audio &amp; Quiz</p>
                            </div>
                            <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#1F5D3B]/10 text-[#1F5D3B]">
                                <Puzzle className="h-3.5 w-3.5" />
                              </div>
                              <p className="mt-2 text-xs font-bold text-slate-900">Patterns</p>
                              <p className="text-[10px] text-slate-500">Voice drills</p>
                            </div>
                            <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#C88214]/15 text-[#C88214]">
                                <BookOpen className="h-3.5 w-3.5" />
                              </div>
                              <p className="mt-2 text-xs font-bold text-slate-900">Vocabulary</p>
                              <p className="text-[10px] text-slate-500">SM-2 review</p>
                            </div>
                          </div>
                        </>
                      )}

                      {previewTab === "vocab" && (
                        <div className="space-y-3">
                          <div className="rounded-2xl border border-[#1F5D3B]/15 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                              <span>DAILY GOAL • 4 / 5</span>
                              <span className="rounded-full bg-[#1F5D3B]/10 px-2 py-0.5 text-[#1F5D3B]">
                                B1
                              </span>
                            </div>
                            <p className="mt-3 font-display text-xl font-extrabold text-slate-900">
                              Resilient
                            </p>
                            <p className="text-xs font-semibold text-[#1F5D3B]">
                              দৃঢ়চেতা / ঘুরে দাঁড়াতে সক্ষম
                            </p>
                            <p className="mt-2 rounded-xl bg-[#F6FAF6] p-2.5 text-[11px] leading-relaxed text-slate-600">
                              “Stay resilient even when speaking feels difficult.”
                            </p>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-extrabold">
                            <span className="rounded-xl bg-rose-50 py-2 text-rose-700">Hard</span>
                            <span className="rounded-xl bg-amber-50 py-2 text-amber-700">Good</span>
                            <span className="rounded-xl bg-emerald-100 py-2 text-[#1F5D3B]">
                              Easy
                            </span>
                          </div>
                        </div>
                      )}

                      {previewTab === "speaking" && (
                        <div className="space-y-2.5">
                          <div className="rounded-2xl bg-white p-3 text-[11px] text-slate-700 shadow-2xs ring-1 ring-slate-100">
                            <p className="text-[10px] font-bold text-[#1F5D3B]">AI Partner</p>
                            <p className="mt-0.5">
                              Tell me about your career goals in English!
                            </p>
                          </div>
                          <div className="ml-6 rounded-2xl bg-[#1F5D3B] p-3 text-[11px] text-white shadow-2xs">
                            <p className="text-[10px] font-bold text-emerald-200">You (Voice)</p>
                            <p className="mt-0.5">I am prepare for software engineer job.</p>
                          </div>
                          <div className="rounded-2xl border border-[#C88214]/30 bg-[#C88214]/10 p-3 text-[10px] text-slate-800">
                            <p className="font-extrabold text-[#C88214]">Bangla Grammar Tip</p>
                            <p className="mt-1">
                              “I am <strong>preparing</strong> for a software engineer job.” — চলমান
                              কাজের জন্য verb+ing ব্যবহার করুন।
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Bottom Android Nav */}
                      <div className="grid grid-cols-4 rounded-2xl border border-slate-100 bg-white px-2 py-2 text-center text-[9px] font-bold text-slate-500">
                        <span className={previewTab === "home" ? "text-[#1F5D3B]" : ""}>Home</span>
                        <span className={previewTab === "vocab" ? "text-[#1F5D3B]" : ""}>
                          Vocab
                        </span>
                        <span>Patterns</span>
                        <span className={previewTab === "speaking" ? "text-[#1F5D3B]" : ""}>
                          Speak
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Bento Grid */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5D3B]/10 px-3.5 py-1 text-xs font-bold text-[#1F5D3B]">
              <Sparkles className="h-3.5 w-3.5 text-[#C88214]" />
              Designed for Daily Fluency
            </span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Six Learning Tools in One Lightweight APK
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Built specifically for Bengali and global English learners—practice speaking,
              memorize vocabulary with SM-2 intervals, and join live audio calls from anywhere.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              const isAmber = feature.accent === "amber";
              return (
                <article
                  key={feature.title}
                  className="group rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs transition duration-200 hover:-translate-y-1 hover:border-[#1F5D3B]/35 hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl transition ${
                        isAmber
                          ? "bg-[#C88214]/15 text-[#C88214] group-hover:bg-[#C88214] group-hover:text-white"
                          : "bg-[#1F5D3B]/10 text-[#1F5D3B] group-hover:bg-[#1F5D3B] group-hover:text-white"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        isAmber
                          ? "bg-[#C88214]/12 text-[#C88214]"
                          : "bg-[#1F5D3B]/10 text-[#1F5D3B]"
                      }`}
                    >
                      {feature.tag}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-lg font-extrabold text-slate-900">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Official Release & Download Spotlight Card */}
        <section id="download" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-20">
          <div className="overflow-hidden rounded-[2.25rem] border border-[#1F5D3B]/15 bg-gradient-to-br from-[#16452B] via-[#1F5D3B] to-[#133A24] text-white shadow-2xl shadow-[#1F5D3B]/15">
            <div className="grid items-center gap-8 p-7 sm:p-10 lg:grid-cols-12 lg:p-12">
              <div className="space-y-5 lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-bold text-emerald-100">
                  <Download className="h-3.5 w-3.5 text-[#FDE68A]" />
                  <span>
                    {releaseInfo.hasVercelApk
                      ? "Direct Vercel Edge Release"
                      : "Official Android Release"}
                  </span>
                </div>

                <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
                  Download <span className="font-mono text-[#FDE68A]">{releaseInfo.fileName}</span>
                </h2>

                <p className="max-w-xl text-sm leading-relaxed text-emerald-100 sm:text-base">
                  Install {APP_DOWNLOAD_CONFIG.appName} directly on your Android device and sync
                  every completed lesson, flashcard streak, and reading score with your account.
                </p>

                {releaseInfo.releaseNotes && (
                  <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-xs leading-relaxed text-emerald-50">
                    <p className="font-bold uppercase tracking-wider text-[#FDE68A]">
                      What&apos;s New in v{releaseInfo.versionName}
                    </p>
                    <p className="mt-1 whitespace-pre-line">{releaseInfo.releaseNotes}</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <a
                    href={releaseInfo.primaryDownloadUrl}
                    download={releaseInfo.fileName}
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-white px-6 py-3.5 text-sm font-extrabold text-[#1F5D3B] shadow-lg transition hover:bg-emerald-50"
                  >
                    <Download className="h-4 w-4" />
                    Download {releaseInfo.fileName}
                  </a>

                  <a
                    href={releaseInfo.releasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-white/20"
                  >
                    View All Releases
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>

              {/* Verification Metadata Card */}
              <div className="rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-md lg:col-span-5">
                <div className="flex items-center gap-3.5 border-b border-white/15 pb-4">
                  <img
                    src={APP_DOWNLOAD_CONFIG.largeIconUrl}
                    alt="Bornoza Android App icon"
                    width={52}
                    height={52}
                    loading="lazy"
                    decoding="async"
                    className="h-13 w-13 rounded-2xl border border-white/20 shadow-xs"
                  />
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-white">
                      {APP_DOWNLOAD_CONFIG.appName} Android
                    </h3>
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
                      <Clock className="h-3.5 w-3.5" />
                      {formattedUpdateDate}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 space-y-2.5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-black/20 px-4 py-2.5">
                    <dt className="text-emerald-100/80">APK File Name</dt>
                    <dd className="font-mono font-bold text-[#FDE68A]">{releaseInfo.fileName}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-black/20 px-4 py-2.5">
                    <dt className="text-emerald-100/80">Version</dt>
                    <dd className="font-bold text-white">
                      v{releaseInfo.versionName} (Build #{releaseInfo.versionCode})
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-black/20 px-4 py-2.5">
                    <dt className="text-emerald-100/80">File Size</dt>
                    <dd className="font-bold text-white">{releaseInfo.fileSizeLabel}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-black/20 px-4 py-2.5">
                    <dt className="text-emerald-100/80">Package ID</dt>
                    <dd className="font-mono text-xs font-bold text-emerald-100">
                      {APP_DOWNLOAD_CONFIG.packageName}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* Guided Installation Section */}
        <section
          id="install-guide"
          className="border-y border-[#1F5D3B]/10 bg-white py-16 lg:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5D3B]/10 px-3.5 py-1 text-xs font-bold text-[#1F5D3B]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#1F5D3B]" />
                60-Second Setup
              </span>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                How to Install bornoza.apk
              </h2>
              <p className="mt-2 text-sm text-slate-600 sm:text-base">
                Three simple phases to get Bornoza running on any Android phone.
              </p>
            </div>

            {/* 3-Phase Highlights */}
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {INSTALL_PHASES.map((item) => (
                <div
                  key={item.phase}
                  className="rounded-3xl border border-[#1F5D3B]/15 bg-[#F6FAF6] p-6"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-[#1F5D3B] font-display text-sm font-extrabold text-white">
                    {item.phase}
                  </span>
                  <h3 className="mt-4 font-display text-lg font-extrabold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.summary}</p>
                </div>
              ))}
            </div>

            {/* 6-Step Checklist */}
            <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {QUICK_STEPS.map((step, index) => (
                <li
                  key={step}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs font-bold text-slate-800 shadow-2xs"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#1F5D3B]/10 font-display text-xs font-extrabold text-[#1F5D3B]">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            <div className="mt-6 flex items-start gap-3.5 rounded-3xl border border-[#C88214]/30 bg-[#C88214]/10 p-5 text-sm text-slate-800">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#C88214]" />
              <div>
                <p className="font-bold text-slate-900">Android Security Prompt Notice</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-700 sm:text-sm">
                  Because <span className="font-mono font-bold">bornoza.apk</span> is installed
                  directly outside Google Play, Android displays a routine prompt asking if you
                  trust your browser or Files app to install apps. Enable that permission once and
                  tap Install.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="text-center">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Frequently Asked Questions
            </h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Everything you need to know about downloading and updating Bornoza on Android.
            </p>
          </div>

          <div className="mt-8 space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={item.question}
                  className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xs transition"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 px-6 py-4.5 text-left transition hover:bg-[#F6FAF6]"
                  >
                    <span className="font-display text-sm font-extrabold text-slate-900 sm:text-base">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#1F5D3B] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-100 px-6 py-4 text-sm leading-relaxed text-slate-600">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#1F5D3B]/10 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <img
              src={APP_DOWNLOAD_CONFIG.iconUrl}
              alt="Bornoza emblem"
              width={36}
              height={36}
              loading="lazy"
              decoding="async"
              className="h-9 w-9 rounded-xl border border-[#1F5D3B]/15"
            />
            <div>
              <p className="font-display text-base font-extrabold text-[#1F5D3B]">
                {APP_DOWNLOAD_CONFIG.appName}
              </p>
              <p className="text-xs text-slate-500">
                Learn English. Speak Confidently.
              </p>
            </div>
          </div>

          <nav
            aria-label="Footer links"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-bold text-slate-700"
          >
            <a
              href={releaseInfo.primaryDownloadUrl}
              download={releaseInfo.fileName}
              rel="noopener noreferrer"
              className="text-[#1F5D3B] hover:underline"
            >
              Download {releaseInfo.fileName}
            </a>
            <a
              href={APP_DOWNLOAD_CONFIG.githubRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1F5D3B] hover:underline"
            >
              GitHub Repository
            </a>
            <a
              href={releaseInfo.releasesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1F5D3B] hover:underline"
            >
              All Releases
            </a>
            <Link to="/privacy-policy" className="hover:text-[#1F5D3B] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[#1F5D3B] hover:underline">
              Terms
            </Link>
          </nav>
        </div>

        <div className="border-t border-slate-100 py-5 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} {APP_DOWNLOAD_CONFIG.appName}. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
