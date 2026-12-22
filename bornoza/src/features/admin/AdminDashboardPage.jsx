"use client";

import React, { lazy, Suspense, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  CreditCard,
  DatabaseBackup,
  FileText,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  Moon,
  Puzzle,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { useTheme } from "@/components/providers/ThemeContext";
import { AdminOverviewSection } from "./AdminOverviewSection";

class AdminSectionErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error) {
    return { errorMessage: error?.message || "Failed to render admin section." };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.sectionKey !== this.props.sectionKey && this.state.errorMessage) {
      this.setState({ errorMessage: null });
    }
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <ErrorCard
          message={this.state.errorMessage}
          onRetry={() => this.setState({ errorMessage: null })}
        />
      );
    }
    return this.props.children;
  }
}

const AdminAnalyticsSection = lazy(() =>
  import("./AdminAnalyticsSection").then((m) => ({ default: m.AdminAnalyticsSection }))
);
const AdminCoursesSection = lazy(() =>
  import("./AdminCoursesSection").then((m) => ({ default: m.AdminCoursesSection }))
);
const AdminPatternsSection = lazy(() =>
  import("./AdminPatternsSection").then((m) => ({ default: m.AdminPatternsSection }))
);
const AdminPaymentsSection = lazy(() =>
  import("./AdminPaymentsSection").then((m) => ({ default: m.AdminPaymentsSection }))
);
const AdminReadingSection = lazy(() =>
  import("./AdminReadingSection").then((m) => ({ default: m.AdminReadingSection }))
);
const AdminListeningSection = lazy(() =>
  import("./AdminListeningSection").then((m) => ({ default: m.AdminListeningSection }))
);
const AdminSettingsSection = lazy(() =>
  import("./AdminSettingsSection").then((m) => ({ default: m.AdminSettingsSection }))
);
const AdminUsersSection = lazy(() =>
  import("./AdminUsersSection").then((m) => ({ default: m.AdminUsersSection }))
);
const AdminVocabularySection = lazy(() =>
  import("./AdminVocabularySection").then((m) => ({ default: m.AdminVocabularySection }))
);
const AdminApkSection = lazy(() =>
  import("./AdminApkSection").then((m) => ({ default: m.AdminApkSection }))
);
const AdminNotificationsSection = lazy(() =>
  import("./AdminNotificationsSection").then((m) => ({ default: m.AdminNotificationsSection }))
);
const AdminBackupSection = lazy(() =>
  import("./AdminBackupSection").then((m) => ({ default: m.AdminBackupSection }))
);
const AdminWordOfTheDaySection = lazy(() =>
  import("./AdminWordOfTheDaySection").then((m) => ({ default: m.AdminWordOfTheDaySection }))
);

const ADMIN_NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "courses", label: "Course Management", icon: GraduationCap },
  { id: "vocabulary", label: "Vocabulary Management", icon: BookOpen },
  { id: "reading", label: "Reading Management", icon: FileText },
  { id: "listening", label: "Listening (YouTube)", icon: Headphones },
  { id: "patterns", label: "Sentence Patterns", icon: Puzzle },
  { id: "users", label: "User Management", icon: Users },
  { id: "payments", label: "Payments & Subscriptions", icon: CreditCard },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "word_of_the_day", label: "Word of the Day", icon: Sparkles },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "apk", label: "Android App (APK)", icon: Smartphone },
  { id: "backups", label: "Backup & Restore", icon: DatabaseBackup },
  { id: "settings", label: "Settings", icon: Settings },
];

export function AdminDashboardPage() {
  const { isAdmin, backendUser, firebaseUser } = useAuth();
  const { isDark, toggleLightDark } = useTheme();
  const [section, setSection] = useState("overview");

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAF9] px-4 dark:bg-[#0B1120]">
        <div className="max-w-md rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-lg dark:border-rose-900/50 dark:bg-[#111827]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Only authorized administrators can access this area. Please return to the Student Hub or sign in with an administrator account.
          </p>
          <Link
            href="/"
            prefetch={false}
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0B552F]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Student Hub
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-[#111827]/95 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image
              src="/icon-192.png"
              alt="Bornoza"
              width={36}
              height={36}
              priority
              className="h-9 w-9 rounded-xl shadow-xs"
            />
            <div>
              <div className="flex items-center gap-2">
                <p className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Bornoza Admin Console
                </p>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  <ShieldCheck className="h-3 w-3" /> Admin
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Signed in as {backendUser?.email || firebaseUser?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleLightDark}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Student Hub
            </Link>
          </div>
        </div>

        {/* Mobile Horizontal Tabs */}
        <div className="mx-auto mt-3 flex max-w-7xl gap-1.5 overflow-x-auto pb-1 lg:hidden">
          {ADMIN_NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                section === id
                  ? "bg-[#0E6B3B] text-white"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 sm:px-6">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-24 space-y-1 rounded-3xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]">
            {ADMIN_NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                  section === id
                    ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Panel */}
        <main className="min-w-0 flex-1">
          <AdminSectionErrorBoundary sectionKey={section}>
            <Suspense fallback={<LoadingSkeleton rows={4} />}>
              {section === "overview" && (
                <AdminOverviewSection onNavigateSection={(target) => setSection(target)} />
              )}
              {section === "courses" && <AdminCoursesSection />}
              {section === "vocabulary" && <AdminVocabularySection />}
              {section === "reading" && <AdminReadingSection />}
              {section === "listening" && <AdminListeningSection />}
              {section === "patterns" && <AdminPatternsSection />}
              {section === "users" && <AdminUsersSection />}
              {section === "payments" && <AdminPaymentsSection />}
              {section === "notifications" && <AdminNotificationsSection />}
              {section === "word_of_the_day" && <AdminWordOfTheDaySection />}
              {section === "analytics" && <AdminAnalyticsSection />}
              {section === "apk" && <AdminApkSection />}
              {section === "backups" && <AdminBackupSection />}
              {section === "settings" && <AdminSettingsSection />}
            </Suspense>
          </AdminSectionErrorBoundary>
        </main>
      </div>
    </div>
  );
}
