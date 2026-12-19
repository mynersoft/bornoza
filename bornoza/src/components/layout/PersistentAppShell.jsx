"use client";

import React from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Crown, LogIn } from "lucide-react";
import { useAuth } from "@/components/providers/AuthContext";

const GlobalCallOverlay = dynamic(
  () => import("@/components/calls/ActiveCallStage").then((m) => m.GlobalCallOverlay),
  { ssr: false }
);
const AppShell = dynamic(
  () => import("@/components/layout/AppShell").then((m) => m.AppShell),
  {
    ssr: false,
    loading: () => <div className="min-h-screen bg-[#F8FAF9] dark:bg-[#0B1120]" />,
  }
);

const SHELL_PATH_PREFIXES = [
  "/vocabulary",
  "/patterns",
  "/reading",
  "/listening",
  "/community",
  "/bornoza-talk",
  "/random-video-call",
  "/progress",
  "/profile",
  "/sessions",
  "/security",
  "/u",
];

const PUBLIC_WORKSPACE_PREFIXES = [
  "/vocabulary",
  "/patterns",
  "/reading",
  "/community",
  "/random-video-call",
  "/u",
];

export function isPersistentShellPath(pathname) {
  if (!pathname) return false;
  if (pathname === "/" || pathname === "/courses") return true;
  return SHELL_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isPublicWorkspacePath(pathname) {
  if (!pathname) return false;
  return PUBLIC_WORKSPACE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function PublicWorkspaceShell({ pathname, children }) {
  const navItems = [
    { href: "/", label: "Home" },
    { href: "/vocabulary", label: "Vocabulary" },
    { href: "/patterns", label: "Patterns" },
    { href: "/reading", label: "Reading" },
    { href: "/listening", label: "Listening" },
    { href: "/courses", label: "Courses" },
    { href: "/bornoza-talk", label: "Talk" },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0F172A]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" prefetch={false} className="flex shrink-0 items-center gap-2">
            <Image
              src="/icon-192.png"
              alt="Bornoza"
              width={32}
              height={32}
              className="h-8 w-8 rounded-xl"
            />
            <span className="font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
              Bornoza
            </span>
          </Link>

          <nav className="hidden items-center gap-1 overflow-x-auto md:flex">
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/subscription"
              prefetch={false}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Plans</span>
            </Link>
            <Link
              href={`/login?next=${encodeURIComponent(pathname)}`}
              prefetch={false}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#0B552F]"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign In</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

export function PersistentAppShell({ children }) {
  const pathname = usePathname() || "/";
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();

  const isAuthenticatedActive = Boolean(
    !initializing && firebaseUser && !requiresVerification && !isDeactivated
  );

  if (isAuthenticatedActive && isPersistentShellPath(pathname)) {
    return (
      <>
        <GlobalCallOverlay />
        <AppShell>{children}</AppShell>
      </>
    );
  }

  if (isAuthenticatedActive && pathname.startsWith("/admin")) {
    return (
      <>
        <GlobalCallOverlay />
        {children}
      </>
    );
  }

  if (!isAuthenticatedActive && isPublicWorkspacePath(pathname)) {
    return <PublicWorkspaceShell pathname={pathname}>{children}</PublicWorkspaceShell>;
  }

  return children;
}
