"use client";

import React, { memo, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  BookOpen,
  Crown,
  FileText,
  Flame,
  GraduationCap,
  Headphones,
  Home,
  Laptop,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PenSquare,
  Puzzle,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCircle2,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthContext";
import { useTheme } from "@/components/providers/ThemeContext";
import { apiRequest } from "@/lib/apiClient";
import { SESSION_CACHE_QUERY_OPTIONS, queryClient, queryKeys } from "@/lib/queryClient";
import { speakText } from "@/lib/speech";
import { useUiStore } from "@/stores/uiStore";
import { ModalWrapper, StatusBanner, StudentAvatar } from "@/components/common/UiPrimitives";
import { NotificationBellButton } from "@/components/notifications/NotificationBellButton";

const NAV_LEARNING_ITEMS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/vocabulary", label: "Vocabulary", icon: BookOpen },
  { to: "/patterns", label: "Spoken Patterns", icon: Puzzle },
  { to: "/reading", label: "Reading Practice", icon: FileText },
  { to: "/listening", label: "Listening Practice", icon: Headphones },
  { to: "/courses", label: "Structured Courses", icon: GraduationCap },
  { to: "/bornoza-talk", label: "Bornoza Talk", icon: Video },
  { to: "/community", label: "Community Feed", icon: PenSquare },
];

const NAV_ACCOUNT_ITEMS = [
  { to: "/profile", label: "Profile & Progress", icon: UserCircle2 },
  { to: "/subscription", label: "Subscription", icon: Crown },
  { to: "/sessions", label: "Devices & Sessions", icon: Laptop },
  { to: "/security", label: "Security & Password", icon: ShieldCheck },
];

const SidebarContent = memo(function SidebarContent({
  pathname,
  isGuest,
  loginHref,
  displayName,
  photoUrl,
  levelLabel,
  currentDay,
  streakDays,
  dailyGoalMinutes,
  activeChatRooms,
  isAdmin,
  mode,
  navigatingTo,
  onStartNav,
  onSetMode,
  onNavigateProfile,
  onOpenWordOfTheDay,
  onRequestLogout,
}) {
  const isRouteActive = (to, exact = false) =>
    exact ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
  const accountItems = isGuest
    ? NAV_ACCOUNT_ITEMS.filter((item) => item.to === "/profile" || item.to === "/subscription")
    : NAV_ACCOUNT_ITEMS;

  return (
    <div className="flex h-full flex-col justify-between overflow-y-auto px-4 py-5">
      <div>
        <div
          onClick={onNavigateProfile}
          className="cursor-pointer rounded-3xl bg-gradient-to-br from-[#ECFDF5] via-[#D1FAE5] to-[#A7F3D0] p-4 shadow-xs transition hover:brightness-95 dark:from-[#064E3B] dark:via-[#065F46] dark:to-[#047857]"
        >
          <div className="flex items-center gap-3">
            <StudentAvatar
              name={isGuest ? "Bornoza" : displayName}
              photoUrl={isGuest ? null : photoUrl}
              size="md"
              online={!isGuest}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {isGuest ? "Bornoza" : displayName}
              </p>
              <p className="truncate text-[11px] font-medium text-emerald-900/75 dark:text-emerald-100/80">
                {isGuest
                  ? "Public Mode • Learn freely"
                  : `${levelLabel} • Day ${currentDay}/60`}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-2xl bg-white/75 px-3 py-1.5 text-xs font-bold text-[#0E6B3B] dark:bg-slate-950/35 dark:text-emerald-200">
            {isGuest ? (
              <>
                <span>Free Access</span>
                <span className="inline-flex items-center gap-1">
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign In
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-orange-500" />
                  {streakDays}d Streak
                </span>
                <span>Goal {dailyGoalMinutes}m</span>
              </>
            )}
          </div>
        </div>

        <div className="mt-5">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Learning Hub
          </p>
          <nav className="mt-2 space-y-1">
            {NAV_LEARNING_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = isRouteActive(to, to === "/");
              const isNavigating = navigatingTo === to && pathname !== to;
              return (
                <Link
                  key={to}
                  href={to}
                  prefetch={false}
                  onClick={() => onStartNav?.(to)}
                  className={`flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]"
                      : isNavigating
                        ? "bg-slate-100 text-[#0E6B3B] dark:bg-slate-800/80 dark:text-emerald-300"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {isNavigating ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    ) : (
                      <Icon className="h-4 w-4 shrink-0" />
                    )}
                    <span>{isNavigating ? `Opening ${label}...` : label}</span>
                  </span>
                  {to === "/bornoza-talk" && activeChatRooms > 0 && (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {activeChatRooms}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-4">
          <button
            type="button"
            onClick={onOpenWordOfTheDay}
            className="flex w-full items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-left text-xs font-bold text-amber-900 transition hover:bg-amber-100/70 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
            <span>Word of the Day</span>
          </button>
        </div>

        <div className="mt-5">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Account & Settings
          </p>
          <nav className="mt-2 space-y-1">
            {accountItems.map(({ to, label, icon: Icon }) => {
              const active = isRouteActive(to);
              const isNavigating = navigatingTo === to && pathname !== to;
              return (
                <Link
                  key={to}
                  href={to}
                  prefetch={false}
                  onClick={() => onStartNav?.(to)}
                  className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]"
                      : isNavigating
                        ? "bg-slate-100 text-[#0E6B3B] dark:bg-slate-800/80 dark:text-emerald-300"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                  }`}
                >
                  {isNavigating ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <Icon className="h-4 w-4 shrink-0" />
                  )}
                  <span>{isNavigating ? `Opening ${label}...` : label}</span>
                </Link>
              );
            })}
            {isAdmin && (
              <Link
                href="/admin"
                prefetch={false}
                onClick={() => onStartNav?.("/admin")}
                className="flex items-center gap-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/70 px-3.5 py-2.5 text-sm font-bold text-indigo-700 transition hover:bg-indigo-100/80 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
              >
                {navigatingTo === "/admin" && pathname !== "/admin" ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <LayoutDashboard className="h-4 w-4 shrink-0" />
                )}
                <span>{navigatingTo === "/admin" && pathname !== "/admin" ? "Opening Admin..." : "Admin Console"}</span>
              </Link>
            )}
          </nav>
        </div>
      </div>

      <div className="mt-6 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div>
          <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Appearance
          </p>
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-900">
            {[
              { id: "system", label: "Auto" },
              { id: "light", label: "Light" },
              { id: "dark", label: "Dark" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetMode(opt.id)}
                className={`rounded-xl py-1.5 text-xs font-bold transition ${
                  mode === opt.id
                    ? "bg-white text-[#0E6B3B] shadow-xs dark:bg-slate-800 dark:text-emerald-300"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {isGuest ? (
          <Link
            href={loginHref}
            prefetch={false}
            onClick={() => onStartNav?.("/login")}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-3.5 py-2.5 text-sm font-bold text-white transition hover:bg-[#0B552F]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign In</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={onRequestLogout}
            className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </div>
  );
});

export function AppShell({ children }) {
  const {
    backendUser,
    profileDoc,
    firebaseUser,
    isAdmin,
    isEmailUnverified,
    syncError,
    refreshProfile,
    resendVerification,
    checkVerification,
    logout,
  } = useAuth();
  const { mode, isDark, setMode, toggleLightDark } = useTheme();
  const router = useRouter();
  const pathname = usePathname() || "/";
  const hideHeader = pathname === "/bornoza-talk" || pathname.startsWith("/bornoza-talk/");
  const isGuest = !firebaseUser;
  const uid = firebaseUser?.uid || "anon";
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;

  const drawerOpen = useUiStore((s) => s.drawerOpen);
  const setDrawerOpen = useUiStore((s) => s.setDrawerOpen);
  const logoutConfirmOpen = useUiStore((s) => s.logoutConfirmOpen);
  const setLogoutConfirmOpen = useUiStore((s) => s.setLogoutConfirmOpen);
  const wotdOpen = useUiStore((s) => s.wotdOpen);
  const setWotdOpen = useUiStore((s) => s.setWotdOpen);

  const [wotd, setWotd] = useState(null);
  const [navigatingTo, setNavigatingTo] = useState(null);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNote, setVerifyNote] = useState(null);

  const displayName =
    backendUser?.name || profileDoc?.displayName || firebaseUser?.displayName || "Learner";
  const photoUrl = backendUser?.photoUrl || firebaseUser?.photoURL || null;
  const levelLabel = backendUser?.learningLevel || profileDoc?.learningLevel || "Beginner";
  const currentDay = profileDoc?.currentDay || 1;

  // Read cached studentDashboard without triggering extra fetches on non-dashboard routes
  const { data: dashboardData } = useQuery({
    queryKey: queryKeys.studentDashboard(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/dashboard", { signal }),
    enabled: false,
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const streakDays = dashboardData?.stats?.streakDays ?? profileDoc?.streakDays ?? 1;
  const activeChatRooms = dashboardData?.stats?.activeChatRooms ?? 0;

  useEffect(() => {
    setDrawerOpen(false);
    setNavigatingTo(null);
  }, [pathname, setDrawerOpen]);

  useEffect(() => {
    if (!navigatingTo) return undefined;
    const t = window.setTimeout(() => setNavigatingTo(null), 8000);
    return () => window.clearTimeout(t);
  }, [navigatingTo]);

  const handleStartNav = useCallback(
    (to) => {
      if (to && pathname !== to) {
        setNavigatingTo(to);
      }
    },
    [pathname]
  );

  const todayKey = new Date().toISOString().slice(0, 10);

  const { data: wotdData } = useQuery({
    queryKey: queryKeys.wordOfTheDay(uid, todayKey),
    queryFn: async ({ signal }) => {
      const res = await apiRequest("/api/vocabulary/word-of-the-day", { signal });
      return res?.wordOfTheDay ?? (res?.word ? res : null);
    },
    enabled: Boolean(firebaseUser?.uid && wotdOpen),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (wotdData?.word) {
      setWotd(wotdData);
    }
  }, [wotdData]);

  const handleOpenWordOfTheDay = useCallback(async () => {
    setWotdOpen(true);
    setDrawerOpen(false);
    if (isGuest) return;
    if (!wotd) {
      const wordData = await queryClient
        .fetchQuery({
          queryKey: queryKeys.wordOfTheDay(uid, todayKey),
          queryFn: async ({ signal }) => {
            const res = await apiRequest("/api/vocabulary/word-of-the-day", { signal });
            return res?.wordOfTheDay ?? (res?.word ? res : null);
          },
          staleTime: Infinity,
        })
        .catch(() => null);
      if (wordData) setWotd(wordData);
    }
  }, [isGuest, wotd, uid, todayKey, setWotdOpen, setDrawerOpen]);

  const handleNavigateProfile = useCallback(() => {
    if (isGuest) {
      setDrawerOpen(false);
      setNavigatingTo("/login");
      router.push(loginHref);
      return;
    }
    if (pathname !== "/profile") {
      setNavigatingTo("/profile");
      router.push("/profile");
    }
  }, [isGuest, loginHref, pathname, router, setDrawerOpen]);
  const handleRequestLogout = useCallback(() => setLogoutConfirmOpen(true), [setLogoutConfirmOpen]);

  return (
    <div className="flex min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {navigatingTo && (
        <div className="fixed left-0 right-0 top-0 z-50 h-1 overflow-hidden bg-emerald-100 dark:bg-emerald-950">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-[#0E6B3B] via-[#1D4ED8] to-cyan-500" />
        </div>
      )}
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827] lg:block">
        <SidebarContent
          pathname={pathname}
          isGuest={isGuest}
          loginHref={loginHref}
          displayName={displayName}
          photoUrl={photoUrl}
          levelLabel={levelLabel}
          currentDay={currentDay}
          streakDays={streakDays}
          dailyGoalMinutes={profileDoc?.dailyGoalMinutes || 20}
          activeChatRooms={isGuest ? 0 : activeChatRooms}
          isAdmin={isAdmin}
          mode={mode}
          navigatingTo={navigatingTo}
          onStartNav={handleStartNav}
          onSetMode={setMode}
          onNavigateProfile={handleNavigateProfile}
          onOpenWordOfTheDay={handleOpenWordOfTheDay}
          onRequestLogout={handleRequestLogout}
        />
      </aside>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs" />
          <div
            className="relative z-10 h-full w-72 bg-white shadow-2xl dark:bg-[#111827]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent
              pathname={pathname}
              isGuest={isGuest}
              loginHref={loginHref}
              displayName={displayName}
              photoUrl={photoUrl}
              levelLabel={levelLabel}
              currentDay={currentDay}
              streakDays={streakDays}
              dailyGoalMinutes={profileDoc?.dailyGoalMinutes || 20}
              activeChatRooms={isGuest ? 0 : activeChatRooms}
              isAdmin={isAdmin}
              mode={mode}
              navigatingTo={navigatingTo}
              onStartNav={handleStartNav}
              onSetMode={setMode}
              onNavigateProfile={handleNavigateProfile}
              onOpenWordOfTheDay={handleOpenWordOfTheDay}
              onRequestLogout={handleRequestLogout}
            />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {!hideHeader && (
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-[#111827]/90 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5">
              <Image
                src="/icon-192.png"
                alt="Bornoza logo"
                width={36}
                height={36}
                priority
                className="h-9 w-9 rounded-xl shadow-xs"
              />
              <div>
                <p className="font-display text-base font-extrabold leading-none text-slate-900 dark:text-white">
                  Bornoza
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  60-Day Guided Mastery
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleLightDark}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {!isGuest && <NotificationBellButton />}

            {isGuest ? (
              <Link
                href={loginHref}
                prefetch={false}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#0B552F]"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign In</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleNavigateProfile}
                className="rounded-full"
                aria-label="Open profile"
              >
                <StudentAvatar name={displayName} photoUrl={photoUrl} size="sm" />
              </button>
            )}
          </div>
        </header>
        )}

        <main
          className={
            hideHeader
              ? "mx-auto w-full max-w-6xl flex-1 px-0 pb-16 pt-0 sm:px-4 sm:pb-20 sm:pt-3 lg:px-6 lg:pb-6"
              : "mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 lg:pb-10"
          }
        >
          {!isGuest && isEmailUnverified && !verifyBannerDismissed && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Email verification pending ({firebaseUser?.email})
                </p>
                <p className="mt-0.5 text-amber-800/80 dark:text-amber-300/80">
                  {verifyNote ||
                    "You can keep learning now and verify your email anytime via the link in your inbox."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={async () => {
                    setVerifyBusy(true);
                    setVerifyNote(null);
                    try {
                      const ok = await checkVerification();
                      if (!ok) {
                        setVerifyNote("Still unverified — check your inbox or spam folder.");
                      }
                    } finally {
                      setVerifyBusy(false);
                    }
                  }}
                  className="rounded-xl bg-[#0E6B3B] px-3 py-1.5 font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-60"
                >
                  I Verified
                </button>
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={async () => {
                    setVerifyBusy(true);
                    try {
                      await resendVerification();
                      setVerifyNote("Verification email sent again.");
                    } catch (err) {
                      setVerifyNote(
                        err instanceof Error ? err.message : "Could not resend right now."
                      );
                    } finally {
                      setVerifyBusy(false);
                    }
                  }}
                  className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900 transition hover:bg-amber-100/60 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
                >
                  Resend
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyBannerDismissed(true)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-200/50 dark:text-amber-300"
                  aria-label="Dismiss email verification reminder"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
          {!isGuest && syncError && (
            <div className="mb-4 flex flex-col gap-2">
              <StatusBanner tone="error" message={syncError} />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => logout()}
                  className="rounded-xl border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-50 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-300"
                >
                  Sign Out
                </button>
                <button
                  type="button"
                  onClick={() => refreshProfile()}
                  className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700"
                >
                  Retry Server Sync
                </button>
              </div>
            </div>
          )}
          {children}
        </main>

        <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-1 py-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#111827]/95 lg:hidden">
          {[
            { to: "/", label: "Home", icon: Home, exact: true },
            { to: "/vocabulary", label: "Vocab", icon: BookOpen },
            { to: "/patterns", label: "Patterns", icon: Puzzle },
            { to: "/bornoza-talk", label: "Talk", icon: Video, badge: activeChatRooms },
            { to: "/profile", label: "Profile", icon: UserCircle2 },
          ].map(({ to, label, icon: Icon, badge, exact }) => {
            const active = exact ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
            const isNavigating = navigatingTo === to && pathname !== to;
            return (
              <Link
                key={to}
                href={to}
                prefetch={false}
                onClick={() => handleStartNav(to)}
                className={`relative flex flex-col items-center justify-center rounded-xl py-1 text-[10px] font-bold transition ${
                  active
                    ? "text-[#0E6B3B] dark:text-[#34D399]"
                    : isNavigating
                      ? "text-[#1D4ED8] dark:text-blue-400"
                      : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <div className="relative">
                  {isNavigating ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                  {badge && badge > 0 ? (
                    <span className="absolute -right-2 -top-1 rounded-full bg-emerald-600 px-1 text-[9px] font-extrabold text-white">
                      {badge}
                    </span>
                  ) : null}
                </div>
                <span className="mt-0.5">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <ModalWrapper
        open={wotdOpen}
        onClose={() => setWotdOpen(false)}
        title="Word of the Day"
        maxWidth="max-w-md"
      >
        {isGuest ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Sign in to unlock your daily Word of the Day
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Save progress, practice flashcards, and get personalized daily vocabulary.
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                href={loginHref}
                prefetch={false}
                onClick={() => setWotdOpen(false)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0E6B3B] py-2.5 text-sm font-bold text-white transition hover:bg-[#0B552F]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Sign In
              </Link>
              <button
                type="button"
                onClick={() => setWotdOpen(false)}
                className="rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        ) : wotd ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] to-[#0E6B3B] p-5 text-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    {wotd.level || "Daily Word"} {wotd.partOfSpeech ? `• ${wotd.partOfSpeech}` : ""}
                  </span>
                  <h4 className="mt-2 font-display text-2xl font-extrabold">{wotd.word}</h4>
                  {wotd.pronunciation && (
                    <p className="text-xs text-emerald-100/90">/{wotd.pronunciation}/</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => speakText(wotd.word)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white transition hover:bg-white/30"
                  aria-label="Pronounce word"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-3 text-base font-bold text-emerald-100">{wotd.meaning}</p>
            </div>

            {wotd.exampleEn && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Example</p>
                <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  "{wotd.exampleEn}"
                </p>
                {wotd.exampleBn && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {wotd.exampleBn}
                  </p>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setWotdOpen(false);
                  router.push("/vocabulary");
                }}
                className="flex-1 rounded-2xl bg-[#0E6B3B] py-2.5 text-sm font-bold text-white hover:bg-[#0B552F]"
              >
                Practice Vocabulary
              </button>
              <button
                type="button"
                onClick={() => setWotdOpen(false)}
                className="rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2.5 py-6 text-sm font-semibold text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#0E6B3B]" />
            <span>Loading today&apos;s word...</span>
          </div>
        )}
      </ModalWrapper>

      <ModalWrapper
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        title="Sign Out"
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Are you sure you want to sign out from this device?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(false)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setLogoutConfirmOpen(false);
              logout();
            }}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700"
          >
            Sign Out
          </button>
        </div>
      </ModalWrapper>
    </div>
  );
}
