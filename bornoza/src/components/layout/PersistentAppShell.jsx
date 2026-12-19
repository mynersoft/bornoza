"use client";

import React from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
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

export function PersistentAppShell({ children }) {
  const pathname = usePathname() || "/";
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();

  const isAuthenticatedActive = Boolean(
    !initializing && firebaseUser && !requiresVerification && !isDeactivated
  );

  const shouldShowAppShell =
    (isAuthenticatedActive && isPersistentShellPath(pathname)) ||
    (!isAuthenticatedActive && (pathname === "/" || isPublicWorkspacePath(pathname)));

  if (shouldShowAppShell) {
    return (
      <>
        {isAuthenticatedActive ? <GlobalCallOverlay /> : null}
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

  return children;
}
