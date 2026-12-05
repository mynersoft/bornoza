"use client";

import React, { useEffect } from "react";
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

export function HomeDualView() {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();

  if (initializing) {
    return <BornozaLoadingScreen />;
  }

  if (!firebaseUser) {
    return <PublicHomePage initialAuthView="login" />;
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

export function CoursesDualView() {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();

  if (initializing) {
    return <BornozaLoadingScreen />;
  }

  if (!firebaseUser) {
    return <PublicCoursesCatalogPage />;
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
  const isAuthenticatedActive = Boolean(
    firebaseUser && !requiresVerification && !isDeactivated
  );

  useEffect(() => {
    if (!initializing && isAuthenticatedActive) {
      router.replace("/");
    }
  }, [initializing, isAuthenticatedActive, router]);

  if (initializing) {
    return <BornozaLoadingScreen />;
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
