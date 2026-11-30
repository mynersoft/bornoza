import React, { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  BookOpen,
  FileText,
  Flame,
  GraduationCap,
  Home,
  Laptop,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  PhoneIncoming,
  PhoneOff,
  Puzzle,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCircle2,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { ThemeMode, useTheme } from "../../context/ThemeContext";
import { apiRequest } from "../../lib/apiClient";
import { speakText } from "../../lib/speech";
import { CallRoomSummary, StudentDashboardData, WordOfTheDayData } from "../../types/api";
import { ModalWrapper, StudentAvatar } from "../common/UiPrimitives";

const NAV_LEARNING_ITEMS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/vocabulary", label: "Vocabulary", icon: BookOpen },
  { to: "/patterns", label: "Spoken Patterns", icon: Puzzle },
  { to: "/reading", label: "Reading Practice", icon: FileText },
  { to: "/courses", label: "Structured Courses", icon: GraduationCap },
  { to: "/speaking", label: "AI Speaking", icon: Mic },
  { to: "/chat", label: "Student Chat", icon: MessageSquare },
  { to: "/calls", label: "Video Calls", icon: Video },
  { to: "/progress", label: "All Activity", icon: BarChart3 },
];

const NAV_ACCOUNT_ITEMS = [
  { to: "/profile", label: "Profile & Goal", icon: UserCircle2 },
  { to: "/sessions", label: "Devices & Sessions", icon: Laptop },
  { to: "/security", label: "Security & Password", icon: ShieldCheck },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { backendUser, profileDoc, firebaseUser, logout } = useAuth();
  const { mode, isDark, setMode, toggleLightDark } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  // Header summary stats
  const [streakDays, setStreakDays] = useState<number>(profileDoc?.streakDays || 1);
  const [activeChatRooms, setActiveChatRooms] = useState<number>(0);

  // Word of the Day Modal
  const [wotdOpen, setWotdOpen] = useState(false);
  const [wotd, setWotd] = useState<WordOfTheDayData | null>(null);

  // Incoming video call invite banner
  const [incomingCall, setIncomingCall] = useState<CallRoomSummary | null>(null);

  const displayName =
    backendUser?.name || profileDoc?.displayName || firebaseUser?.displayName || "Learner";
  const photoUrl = backendUser?.photoUrl || firebaseUser?.photoURL || null;
  const levelLabel = backendUser?.learningLevel || profileDoc?.learningLevel || "Beginner";
  const currentDay = profileDoc?.currentDay || 1;

  // Close mobile drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Fetch lightweight student summary & Word of the Day
  useEffect(() => {
    let active = true;
    apiRequest<StudentDashboardData>("/api/v1/student/dashboard")
      .then((data) => {
        if (!active) return;
        setStreakDays(data.stats?.streakDays ?? 1);
        setActiveChatRooms(data.stats?.activeChatRooms ?? 0);
      })
      .catch(() => {});

    const todayKey = new Date().toISOString().slice(0, 10);
    const seenKey = `english_ai_wotd_seen_${todayKey}`;
    apiRequest<WordOfTheDayData>("/api/vocabulary/word-of-the-day")
      .then((wordData) => {
        if (!active || !wordData?.word) return;
        setWotd(wordData);
        if (!localStorage.getItem(seenKey)) {
          localStorage.setItem(seenKey, "1");
          setWotdOpen(true);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Poll incoming call invites
  useEffect(() => {
    let active = true;
    const poll = () => {
      apiRequest<{ invites: CallRoomSummary[] }>("/api/calls/invites")
        .then((res) => {
          if (!active) return;
          const first = res.invites?.find((r) => r.status === "ringing") || null;
          setIncomingCall(first);
        })
        .catch(() => {});
    };
    poll();
    const timer = window.setInterval(poll, 7000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleOpenWordOfTheDay = async () => {
    if (!wotd) {
      const data = await apiRequest<WordOfTheDayData>("/api/vocabulary/word-of-the-day").catch(
        () => null
      );
      if (data) setWotd(data);
    }
    setWotdOpen(true);
    setDrawerOpen(false);
  };

  const handleAcceptCall = async () => {
    if (!incomingCall) return;
    const roomId = incomingCall.id;
    try {
      await apiRequest(`/api/calls/rooms/${roomId}/respond`, {
        method: "POST",
        body: { action: "accept" },
      });
    } catch {
      // Ignore if already accepted
    }
    setIncomingCall(null);
    navigate(`/calls?room=${encodeURIComponent(roomId)}`);
  };

  const handleDeclineCall = async () => {
    if (!incomingCall) return;
    const roomId = incomingCall.id;
    setIncomingCall(null);
    await apiRequest(`/api/calls/rooms/${roomId}/respond`, {
      method: "POST",
      body: { action: "decline" },
    }).catch(() => {});
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between overflow-y-auto px-4 py-5">
      <div>
        {/* Mint-Emerald Profile Card matching StudentSidebarDrawer.kt */}
        <div
          onClick={() => navigate("/profile")}
          className="cursor-pointer rounded-3xl bg-gradient-to-br from-[#ECFDF5] via-[#D1FAE5] to-[#A7F3D0] p-4 shadow-xs transition hover:brightness-95 dark:from-[#064E3B] dark:via-[#065F46] dark:to-[#047857]"
        >
          <div className="flex items-center gap-3">
            <StudentAvatar name={displayName} photoUrl={photoUrl} size="md" online />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {displayName}
              </p>
              <p className="truncate text-[11px] font-medium text-emerald-900/75 dark:text-emerald-100/80">
                {levelLabel} • Day {currentDay}/60
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-2xl bg-white/75 px-3 py-1.5 text-xs font-bold text-[#0E6B3B] dark:bg-slate-950/35 dark:text-emerald-200">
            <span className="inline-flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              {streakDays}d Streak
            </span>
            <span>Goal {profileDoc?.dailyGoalMinutes || 20}m</span>
          </div>
        </div>

        {/* Learning Navigation */}
        <div className="mt-5">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Learning Hub
          </p>
          <nav className="mt-2 space-y-1">
            {NAV_LEARNING_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {to === "/chat" && activeChatRooms > 0 && (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    {activeChatRooms}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Word of the Day quick trigger */}
        <div className="mt-4">
          <button
            type="button"
            onClick={handleOpenWordOfTheDay}
            className="flex w-full items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-left text-xs font-bold text-amber-900 transition hover:bg-amber-100/70 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
            <span>Word of the Day</span>
          </button>
        </div>

        {/* Account & Settings */}
        <div className="mt-5">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Account & Settings
          </p>
          <nav className="mt-2 space-y-1">
            {NAV_ACCOUNT_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </div>

      {/* Bottom Appearance 3-way Switcher + Sign Out */}
      <div className="mt-6 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div>
          <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Appearance
          </p>
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-900">
            {(
              [
                { id: "system", label: "Auto" },
                { id: "light", label: "Light" },
                { id: "dark", label: "Dark" },
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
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

        <button
          type="button"
          onClick={() => setLogoutConfirmOpen(true)}
          className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Desktop Permanent Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827] lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile Slide-Over Drawer */}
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
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar matching DashboardScreen.kt TopBar */}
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
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0E6B3B] to-[#15803D] font-display text-sm font-extrabold text-white shadow-xs">
                EA
              </div>
              <div>
                <p className="font-display text-base font-extrabold leading-none text-slate-900 dark:text-white">
                  English AI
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

            <button
              type="button"
              onClick={() => navigate("/progress")}
              className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-extrabold text-orange-600 transition hover:bg-orange-100 dark:bg-orange-950/40 dark:text-orange-300"
            >
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              {streakDays}d
            </button>

            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="rounded-full"
              aria-label="Open profile"
            >
              <StudentAvatar name={displayName} photoUrl={photoUrl} size="sm" />
            </button>
          </div>
        </header>

        {/* Incoming Video Call Floating Invite Banner */}
        {incomingCall && !location.pathname.startsWith("/calls") && (
          <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-gradient-to-r from-[#064E3B] to-[#0E6B3B] px-4 py-3 text-white shadow-lg sm:mx-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 animate-pulse items-center justify-center rounded-full bg-white/20">
                <PhoneIncoming className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">
                  Incoming Video Call from {incomingCall.hostName}
                </p>
                <p className="text-xs text-emerald-100">
                  {incomingCall.topic || incomingCall.title || "English Speaking Practice"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDeclineCall}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                Decline
              </button>
              <button
                type="button"
                onClick={handleAcceptCall}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-[#0E6B3B] hover:bg-emerald-50"
              >
                <PhoneIncoming className="h-3.5 w-3.5" />
                Join Call
              </button>
            </div>
          </div>
        )}

        {/* Routed Page Body */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 lg:pb-10">
          {children}
        </main>

        {/* Mobile 6-tab Bottom Navigation matching MainBottomNavBar.kt */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-6 border-t border-slate-200 bg-white/95 px-1 py-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#111827]/95 lg:hidden">
          {[
            { to: "/", label: "Home", icon: Home },
            { to: "/vocabulary", label: "Vocab", icon: BookOpen },
            { to: "/patterns", label: "Patterns", icon: Puzzle },
            { to: "/speaking", label: "Speak", icon: Mic },
            { to: "/chat", label: "Chat", icon: MessageSquare, badge: activeChatRooms },
            { to: "/progress", label: "Progress", icon: Activity },
          ].map(({ to, label, icon: Icon, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center rounded-xl py-1 text-[10px] font-bold transition ${
                  isActive
                    ? "text-[#0E6B3B] dark:text-[#34D399]"
                    : "text-slate-500 dark:text-slate-400"
                }`
              }
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {badge && badge > 0 ? (
                  <span className="absolute -right-2 -top-1 rounded-full bg-emerald-600 px-1 text-[9px] font-extrabold text-white">
                    {badge}
                  </span>
                ) : null}
              </div>
              <span className="mt-0.5">{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Word of the Day Modal */}
      <ModalWrapper
        open={wotdOpen}
        onClose={() => setWotdOpen(false)}
        title="Word of the Day"
        maxWidth="max-w-md"
      >
        {wotd ? (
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
                  navigate("/vocabulary");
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
          <p className="text-sm text-slate-500">Loading today's word...</p>
        )}
      </ModalWrapper>

      {/* Sign Out Confirmation Modal */}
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
