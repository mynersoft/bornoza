"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/providers/AuthContext";
import { GlobalCallOverlay } from "@/components/calls/ActiveCallStage";
import { AppShell } from "@/components/layout/AppShell";

const SHELL_PATH_PREFIXES = [
  "/vocabulary",
  "/patterns",
  "/reading",
  "/community",
  "/chat",
  "/calls",
  "/random-video-call",
  "/progress",
  "/profile",
  "/sessions",
  "/security",
  "/u",
];

export function isPersistentShellPath(pathname) {
  if (!pathname) return false;
  if (pathname === "/" || pathname === "/courses") return true;
  return SHELL_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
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

  return children;
}
