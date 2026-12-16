"use client";

import React from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/providers/AuthContext";
import {
  AuthPortal,
  DeactivatedAccountScreen,
  EmailVerificationScreen,
} from "@/components/auth/AuthScreens";
import { isPersistentShellPath } from "@/components/layout/PersistentAppShell";

const GlobalCallOverlay = dynamic(
  () => import("@/components/calls/ActiveCallStage").then((m) => m.GlobalCallOverlay),
  { ssr: false }
);
const AppShell = dynamic(
  () => import("@/components/layout/AppShell").then((m) => m.AppShell),
  {
    ssr: false,
    loading: () => <BornozaLoadingScreen />,
  }
);

export function BornozaLoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAF9] dark:bg-[#0B1120]">
      <Image
        src="/icon-192.png"
        alt="Bornoza"
        width={56}
        height={56}
        priority
        className="h-14 w-14 animate-pulse rounded-2xl shadow-lg"
      />
      <p className="mt-3 text-xs font-bold tracking-wider text-slate-500">
        LOADING BORNOZA...
      </p>
    </div>
  );
}

export function AuthGate({
  children,
  useShell = true,
  fallback = null,
}) {
  const pathname = usePathname() || "/";
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();

  if (initializing) {
    return <BornozaLoadingScreen />;
  }

  if (!firebaseUser) {
    return fallback || <AuthPortal initialView="login" />;
  }

  if (requiresVerification) {
    return <EmailVerificationScreen />;
  }

  if (isDeactivated) {
    return <DeactivatedAccountScreen />;
  }

  if (isPersistentShellPath(pathname)) {
    return children;
  }

  return (
    <>
      <GlobalCallOverlay />
      {useShell ? <AppShell>{children}</AppShell> : children}
    </>
  );
}
