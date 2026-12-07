"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthContext";
import { BornozaLoadingScreen } from "@/components/common/AuthGate";
import {
  AuthPortal,
  DeactivatedAccountScreen,
  EmailVerificationScreen,
} from "@/components/auth/AuthScreens";
import { GlobalCallOverlay } from "@/components/calls/ActiveCallStage";
import { AppShell } from "@/components/layout/AppShell";
import { PublicHomePage } from "@/features/website/PublicSeoPages";
import { PublicCoursesCatalogPage } from "@/features/website/PublicWebsitePages";
import { HomePage } from "@/features/dashboard/HomePage";
import { CoursesPage } from "@/features/dashboard/CoursesPage";
import { AdminDashboardPage } from "@/features/admin/AdminDashboardPage";

function useHasSessionHint() {
  const [hasHint, setHasHint] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("bornoza_has_session") === "1") {
        setHasHint(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  return hasHint;
}

export function HomeDualView({ initialCatalog = null }) {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();
  const hasSessionHint = useHasSessionHint();

  if (initializing) {
    return hasSessionHint ? (
      <BornozaLoadingScreen />
    ) : (
      <PublicHomePage initialAuthView="login" initialCatalog={initialCatalog} />
    );
  }

  if (!firebaseUser) {
    return <PublicHomePage initialAuthView="login" initialCatalog={initialCatalog} />;
  }

  if (requiresVerification) {
    return <EmailVerificationScreen />;
  }

  if (isDeactivated) {
    return <DeactivatedAccountScreen />;
  }

  return (
    <>
      <GlobalCallOverlay />
      <AppShell>
        <HomePage />
      </AppShell>
    </>
  );
}

export function CoursesDualView({ initialCatalog = null }) {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();
  const hasSessionHint = useHasSessionHint();

  if (initializing) {
    return hasSessionHint ? (
      <BornozaLoadingScreen />
    ) : (
      <PublicCoursesCatalogPage initialCatalog={initialCatalog} />
    );
  }

  if (!firebaseUser) {
    return <PublicCoursesCatalogPage initialCatalog={initialCatalog} />;
  }

  if (requiresVerification) {
    return <EmailVerificationScreen />;
  }

  if (isDeactivated) {
    return <DeactivatedAccountScreen />;
  }

  return (
    <>
      <GlobalCallOverlay />
      <AppShell>
        <CoursesPage />
      </AppShell>
    </>
  );
}

export function AuthRouteView({ initialView = "login" }) {
  const router = useRouter();
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();
  const hasSessionHint = useHasSessionHint();
  const isAuthenticatedActive = Boolean(
    firebaseUser && !requiresVerification && !isDeactivated
  );

  useEffect(() => {
    if (!initializing && isAuthenticatedActive) {
      router.replace("/");
    }
  }, [initializing, isAuthenticatedActive, router]);

  if (initializing) {
    return hasSessionHint ? <BornozaLoadingScreen /> : <AuthPortal initialView={initialView} />;
  }

  if (requiresVerification) {
    return <EmailVerificationScreen />;
  }

  if (isDeactivated) {
    return <DeactivatedAccountScreen />;
  }

  if (isAuthenticatedActive) {
    return <BornozaLoadingScreen />;
  }

  return <AuthPortal initialView={initialView} />;
}

export function AdminRouteView() {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();

  if (initializing) {
    return <BornozaLoadingScreen />;
  }

  if (!firebaseUser) {
    return <AuthPortal initialView="login" />;
  }

  if (requiresVerification) {
    return <EmailVerificationScreen />;
  }

  if (isDeactivated) {
    return <DeactivatedAccountScreen />;
  }

  return (
    <>
      <GlobalCallOverlay />
      <AdminDashboardPage />
    </>
  );
}
