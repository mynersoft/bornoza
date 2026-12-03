import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Headphones,
  Menu,
  Mic,
  Puzzle,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { APP_DOWNLOAD_CONFIG } from "../config/appDownload";

interface FeatureItem {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  badge: string;
}

const FEATURES: FeatureItem[] = [
  {
    title: "English Speaking Practice",
    description:
      "Practice spoken English conversations and receive clear grammar and phrasing guidance to build everyday speaking confidence.",
    icon: Mic,
    badge: "Speaking",
  },
  {
    title: "Vocabulary Learning",
    description:
      "Build lasting vocabulary with flashcards, Word of the Day, Bangla meanings, quizzes, and spaced-repetition review.",
    icon: BookOpen,
    badge: "Flashcards & Quizzes",
  },
  {
    title: "Reading Practice",
    description:
      "Read graded English passages sentence by sentence with instant Bangla translations and comprehension checks.",
    icon: FileText,
    badge: "Passages",
  },
  {
    title: "Listening Practice",
    description:
      "Listen to words and full passages with adjustable playback speeds and voice accent options for clearer comprehension.",
    icon: Headphones,
    badge: "Audio Drills",
  },
  {
    title: "Sentence Patterns",
    description:
      "Master practical daily English sentence structures with Bangla explanations and spoken voice practice.",
    icon: Puzzle,
    badge: "Patterns",
  },
  {
    title: "Daily Learning",
    description:
      "Stay consistent with daily study goals, streak tracking, and clear progress summaries across your learning modules.",
    icon: CalendarCheck,
    badge: "Daily Streak",
  },
];

const INSTALL_STEPS = [
  "Tap Download APK.",
  "Wait for the download to complete.",
  "Open the downloaded APK file.",
  "Allow installation from this source if Android asks.",
  "Tap Install.",
  "Open Bornoza.",
];

const FAQ_ITEMS = [
  {
    question: "Is Bornoza free?",
    answer:
      "Yes, you can download the Bornoza Android APK for free and start practicing daily vocabulary, reading passages, sentence patterns, and speaking exercises.",
  },
  {
    question: "How can I download Bornoza?",
    answer:
      "Tap the Download APK button on this page to get the latest release directly from the official Bornoza GitHub Releases page.",
  },
  {
    question: "How do I install the APK?",
    answer:
      "After the download finishes, open the APK file from your browser or Downloads folder, allow installation from your browser or file manager if Android prompts you, and tap Install.",
  },
  {
    question: "Is Bornoza available on Google Play?",
    answer:
      "Bornoza for Android is currently distributed directly as an official APK through GitHub Releases rather than Google Play.",
  },
  {
    question: "How do I get the latest version?",
    answer:
      "Return to this download page or check the All Releases page on GitHub to download the newest Bornoza APK whenever an update is published.",
  },
];

export function DownloadPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#F7FBF7] text-slate-900 selection:bg-[#1F5D3B]/15 selection:text-[#1F5D3B]">
      {/* A. Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#1F5D3B]/10 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5D3B]"
          >
            <img
              src={APP_DOWNLOAD_CONFIG.iconUrl}
              alt="Bornoza logo"
              width={40}
              height={40}
              className="h-10 w-10 rounded-xl border border-[#1F5D3B]/10 shadow-xs"
            />
            <div>
              <span className="block font-display text-lg font-extrabold leading-none text-[#1F5D3B]">
                {APP_DOWNLOAD_CONFIG.appName}
              </span>
              <span className="mt-0.5 block text-[11px] font-semibold text-slate-500">
                Android App
              </span>
            </div>
          </Link>

          <nav
            aria-label="Download page navigation"
            className="hidden items-center gap-6 text-sm font-semibold text-slate-700 md:flex"
          >
            <Link
              to="/"
              className="transition-colors hover:text-[#1F5D3B]"
            >
              Home
            </Link>
            <a
              href="#features"
              className="transition-colors hover:text-[#1F5D3B]"
            >
              Features
            </a>
            <a
              href="#download"
              className="text-[#1F5D3B] transition-colors hover:text-[#17482D]"
            >
              Download
            </a>
            <Link
              to="/privacy-policy"
              className="transition-colors hover:text-[#1F5D3B]"
            >
              Privacy Policy
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href={APP_DOWNLOAD_CONFIG.apkDownloadUrl}
              rel="noopener noreferrer"
              className="hidden items-center gap-2 rounded-full bg-[#1F5D3B] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#17482D] sm:inline-flex"
            >
              <Download className="h-3.5 w-3.5" />
              Download Bornoza APK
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
            <div className="flex flex-col gap-3 text-sm font-semibold text-slate-700">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 transition hover:bg-[#F7FBF7] hover:text-[#1F5D3B]"
              >
                Home
              </Link>
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 transition hover:bg-[#F7FBF7] hover:text-[#1F5D3B]"
              >
                Features
              </a>
              <a
                href="#download"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-[#1F5D3B] transition hover:bg-[#F7FBF7]"
              >
                Download
              </a>
              <Link
                to="/privacy-policy"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 transition hover:bg-[#F7FBF7] hover:text-[#1F5D3B]"
              >
                Privacy Policy
              </Link>
              <a
                href={APP_DOWNLOAD_CONFIG.apkDownloadUrl}
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1F5D3B] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#17482D]"
              >
                <Download className="h-4 w-4" />
                Download Bornoza APK
              </a>
            </div>
          </nav>
        )}
      </header>

      <main>
        {/* B. Hero Section */}
        <section className="relative overflow-hidden border-b border-[#1F5D3B]/10 bg-gradient-to-b from-white via-[#F7FBF7] to-[#F7FBF7]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-[#C88214]/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-20 top-24 h-72 w-72 rounded-full bg-[#1F5D3B]/10 blur-3xl"
          />

          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
            {/* Hero Copy */}
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C88214]/25 bg-white px-3.5 py-1.5 text-xs font-bold text-[#1F5D3B] shadow-2xs">
                <Smartphone className="h-3.5 w-3.5 text-[#C88214]" />
                <span>Official Bornoza Android App • Direct APK</span>
              </div>

              <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
                Learn English.{" "}
                <span className="text-[#1F5D3B]">Speak Confidently.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Your personal English learning companion. Improve your English through daily practice.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <a
                  href={APP_DOWNLOAD_CONFIG.apkDownloadUrl}
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#1F5D3B] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#1F5D3B]/20 transition hover:-translate-y-0.5 hover:bg-[#17482D]"
                >
                  <Download className="h-4 w-4" />
                  Download for Android
                </a>
                <a
                  href="#features"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#1F5D3B]/20 bg-white px-6 py-3.5 text-sm font-bold text-[#1F5D3B] shadow-2xs transition hover:border-[#1F5D3B]/40 hover:bg-[#F7FBF7]"
                >
                  Explore Features
                  <ArrowDown className="h-4 w-4" />
                </a>
              </div>

              {/* Compact Verified Metadata Strip */}
              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-slate-600">
                <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2 shadow-2xs">
                  <img
                    src={APP_DOWNLOAD_CONFIG.iconUrl}
                    alt="Bornoza Android app icon"
                    width={28}
                    height={28}
                    className="h-7 w-7 rounded-lg"
                  />
                  <div>
                    <span className="block font-bold text-slate-900">
                      {APP_DOWNLOAD_CONFIG.appName} ({APP_DOWNLOAD_CONFIG.formatLabel})
                    </span>
                    <span className="text-[11px] text-slate-500">
                      ~{APP_DOWNLOAD_CONFIG.approximateFileSize} • {APP_DOWNLOAD_CONFIG.packageName}
                    </span>
                  </div>
                </div>
                <a
                  href="#install-guide"
                  className="font-semibold text-[#C88214] underline-offset-4 hover:underline"
                >
                  Read installation steps →
                </a>
              </div>
            </div>

            {/* Hero Visual: App Icon + Android Phone Mockup */}
            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <div className="relative w-full max-w-[310px]">
                {/* Floating App Emblem Badge */}
                <div className="absolute -left-5 top-10 z-20 hidden items-center gap-2.5 rounded-2xl border border-[#1F5D3B]/15 bg-white px-3.5 py-2.5 shadow-lg sm:flex">
                  <img
                    src={APP_DOWNLOAD_CONFIG.largeIconUrl}
                    alt="Bornoza app emblem"
                    width={36}
                    height={36}
                    className="h-9 w-9 rounded-xl"
                  />
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">Bornoza</p>
                    <p className="text-[11px] font-semibold text-[#C88214]">Daily Practice</p>
                  </div>
                </div>

                {/* Android Phone Mockup */}
                <div className="rounded-[2.5rem] border-[7px] border-slate-900 bg-slate-900 p-2 shadow-2xl shadow-[#1F5D3B]/20">
                  <div className="overflow-hidden rounded-[2rem] bg-[#F7FBF7]">
                    {/* Android Status Bar & Camera Punch-Hole */}
                    <div className="flex items-center justify-between bg-white px-5 pb-2 pt-3 text-[10px] font-bold text-slate-500">
                      <span>9:41</span>
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-800" aria-hidden="true" />
                      <span>5G • 100%</span>
                    </div>

                    {/* App Screen Preview (Verified Android Modules) */}
                    <div className="space-y-3 p-4">
                      <div className="flex items-center justify-between rounded-2xl bg-white p-3 shadow-2xs ring-1 ring-slate-100">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={APP_DOWNLOAD_CONFIG.iconUrl}
                            alt="Bornoza in-app header icon"
                            width={32}
                            height={32}
                            className="h-8 w-8 rounded-xl"
                          />
                          <div>
                            <p className="font-display text-xs font-extrabold text-slate-900">
                              Bornoza
                            </p>
                            <p className="text-[10px] font-medium text-slate-500">
                              Daily English Practice
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#C88214]/12 px-2.5 py-1 text-[10px] font-extrabold text-[#C88214]">
                          <Flame className="h-3 w-3" />
                          Streak
                        </span>
                      </div>

                      {/* Word of the Day Preview */}
                      <div className="rounded-2xl bg-[#1F5D3B] p-4 text-white shadow-sm">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                            <Sparkles className="h-2.5 w-2.5 text-[#FDE68A]" />
                            Word of the Day
                          </span>
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
                            <Volume2 className="h-3.5 w-3.5" />
                          </span>
                        </div>
                        <p className="mt-2 font-display text-lg font-extrabold">Confident</p>
                        <p className="text-xs font-medium text-emerald-100">
                          আত্মবিশ্বাসী • Ready for speaking
                        </p>
                      </div>

                      {/* Quick Practice Grid */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#1F5D3B]/10 text-[#1F5D3B]">
                            <Mic className="h-3.5 w-3.5" />
                          </div>
                          <p className="mt-2 text-xs font-bold text-slate-900">Speaking</p>
                          <p className="text-[10px] text-slate-500">Guided practice</p>
                        </div>
                        <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#C88214]/15 text-[#C88214]">
                            <FileText className="h-3.5 w-3.5" />
                          </div>
                          <p className="mt-2 text-xs font-bold text-slate-900">Reading</p>
                          <p className="text-[10px] text-slate-500">Audio &amp; Bangla</p>
                        </div>
                        <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#1F5D3B]/10 text-[#1F5D3B]">
                            <Puzzle className="h-3.5 w-3.5" />
                          </div>
                          <p className="mt-2 text-xs font-bold text-slate-900">Patterns</p>
                          <p className="text-[10px] text-slate-500">Daily sentences</p>
                        </div>
                        <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs">
                          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#C88214]/15 text-[#C88214]">
                            <BookOpen className="h-3.5 w-3.5" />
                          </div>
                          <p className="mt-2 text-xs font-bold text-slate-900">Vocabulary</p>
                          <p className="text-[10px] text-slate-500">Smart review</p>
                        </div>
                      </div>

                      {/* Bottom Android Nav Preview */}
                      <div className="grid grid-cols-4 rounded-2xl border border-slate-100 bg-white px-2 py-2 text-center text-[9px] font-bold text-slate-500">
                        <span className="text-[#1F5D3B]">Home</span>
                        <span>Vocab</span>
                        <span>Patterns</span>
                        <span>Speak</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* C. Features Section */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5D3B]/10 px-3.5 py-1 text-xs font-bold text-[#1F5D3B]">
              <Sparkles className="h-3.5 w-3.5 text-[#C88214]" />
              Core Learning Modules
            </span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Everything You Need for Daily English Practice
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Built for focused mobile learning—combining speaking, vocabulary, reading, listening, sentence patterns, and daily progress tracking in one app.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className="group rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs transition duration-200 hover:-translate-y-1 hover:border-[#1F5D3B]/30 hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1F5D3B]/10 text-[#1F5D3B] transition group-hover:bg-[#1F5D3B] group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-[#C88214]/12 px-3 py-1 text-[11px] font-bold text-[#C88214]">
                      {feature.badge}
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

        {/* D. Download Section */}
        <section id="download" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-20">
          <div className="overflow-hidden rounded-[2rem] border border-[#1F5D3B]/15 bg-white shadow-xl shadow-[#1F5D3B]/5">
            <div className="grid items-center gap-8 p-7 sm:p-10 lg:grid-cols-12 lg:p-12">
              <div className="space-y-5 lg:col-span-7">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C88214]/12 px-3.5 py-1 text-xs font-bold text-[#C88214]">
                  <Download className="h-3.5 w-3.5" />
                  Official Android Release
                </span>

                <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  Start Your English Learning Journey
                </h2>

                <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                  Install {APP_DOWNLOAD_CONFIG.appName} directly on your Android device and practice every day with structured modules.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <a
                    href={APP_DOWNLOAD_CONFIG.apkDownloadUrl}
                    rel="noopener noreferrer"
                    aria-label="Download Bornoza APK"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1F5D3B] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#1F5D3B]/20 transition hover:bg-[#17482D]"
                  >
                    <Download className="h-4 w-4" />
                    Download APK
                  </a>

                  <a
                    href={APP_DOWNLOAD_CONFIG.releasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-[#F7FBF7] px-5 py-3.5 text-sm font-bold text-slate-800 transition hover:border-[#1F5D3B]/35 hover:bg-white"
                  >
                    View All Releases
                    <ExternalLink className="h-4 w-4 text-[#1F5D3B]" />
                  </a>
                </div>

                <p className="text-xs font-medium text-slate-500">
                  Download the latest version of Bornoza from GitHub Releases.
                </p>
              </div>

              <div className="rounded-3xl border border-[#1F5D3B]/15 bg-[#F7FBF7] p-6 lg:col-span-5">
                <div className="flex items-center gap-3.5 border-b border-slate-200/80 pb-4">
                  <img
                    src={APP_DOWNLOAD_CONFIG.largeIconUrl}
                    alt="Bornoza Android App icon"
                    width={52}
                    height={52}
                    loading="lazy"
                    decoding="async"
                    className="h-13 w-13 rounded-2xl shadow-xs"
                  />
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-slate-900">
                      Bornoza Android App
                    </h3>
                    <p className="text-xs font-semibold text-[#1F5D3B]">
                      Official GitHub Release Build
                    </p>
                  </div>
                </div>

                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-white px-4 py-2.5">
                    <dt className="font-medium text-slate-500">Format</dt>
                    <dd className="font-bold text-slate-900">
                      {APP_DOWNLOAD_CONFIG.formatLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-white px-4 py-2.5">
                    <dt className="font-medium text-slate-500">Approximate file size</dt>
                    <dd className="font-bold text-slate-900">
                      {APP_DOWNLOAD_CONFIG.approximateFileSize}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-white px-4 py-2.5">
                    <dt className="font-medium text-slate-500">Package name</dt>
                    <dd className="font-mono text-xs font-bold text-[#1F5D3B]">
                      {APP_DOWNLOAD_CONFIG.packageName}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* E. Installation Guide */}
        <section
          id="install-guide"
          className="border-y border-[#1F5D3B]/10 bg-white py-16 lg:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5D3B]/10 px-3.5 py-1 text-xs font-bold text-[#1F5D3B]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#1F5D3B]" />
                Quick Setup
              </span>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                How to Install Bornoza APK
              </h2>
              <p className="mt-2 text-sm text-slate-600 sm:text-base">
                Follow these six quick steps to install Bornoza on your Android phone.
              </p>
            </div>

            <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {INSTALL_STEPS.map((step, index) => (
                <li
                  key={step}
                  className="flex items-start gap-3.5 rounded-3xl border border-slate-200/80 bg-[#F7FBF7] p-5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#1F5D3B] font-display text-sm font-extrabold text-white">
                    {index + 1}
                  </span>
                  <p className="pt-1.5 text-sm font-bold text-slate-800">{step}</p>
                </li>
              ))}
            </ol>

            <div className="mt-6 flex items-start gap-3.5 rounded-3xl border border-[#C88214]/30 bg-[#C88214]/10 p-5 text-sm text-slate-800">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#C88214]" />
              <div>
                <p className="font-bold text-slate-900">Android Security Prompt Notice</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-700 sm:text-sm">
                  Because Bornoza is installed outside Google Play, Android may display a standard security warning asking if you trust the browser or file manager you used to download the APK. Enable permission for that source to continue installation.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* F. FAQ */}
        <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="text-center">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Frequently Asked Questions
            </h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Answers to common questions about downloading and installing Bornoza for Android.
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
                    className="flex w-full items-center justify-between gap-4 px-6 py-4.5 text-left transition hover:bg-[#F7FBF7]"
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

      {/* G. Footer */}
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
              className="h-9 w-9 rounded-xl border border-[#1F5D3B]/10"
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
              href={APP_DOWNLOAD_CONFIG.apkDownloadUrl}
              rel="noopener noreferrer"
              className="text-[#1F5D3B] hover:underline"
            >
              Download App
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
              href={APP_DOWNLOAD_CONFIG.releasesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1F5D3B] hover:underline"
            >
              All Releases
            </a>
            <Link to="/privacy-policy" className="hover:text-[#1F5D3B] hover:underline">
              Privacy Policy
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
