"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthContext";
import { BornozaLoadingScreen } from "@/components/common/AuthGate";
import { sanitizeSafeNextPath } from "@/lib/safeNav";
import {
  AuthPortal,
  DeactivatedAccountScreen,
  EmailVerificationScreen,
} from "@/components/auth/AuthScreens";

const PublicHomePage = dynamic(
  () => import("@/features/website/PublicSeoPages").then((m) => m.PublicHomePage),
  { loading: () => <BornozaLoadingScreen /> }
);
const PublicCoursesCatalogPage = dynamic(
  () => import("@/features/website/PublicWebsitePages").then((m) => m.PublicCoursesCatalogPage),
  { loading: () => <BornozaLoadingScreen /> }
);
const HomePage = dynamic(
  () => import("@/features/dashboard/HomePage").then((m) => m.HomePage),
  { ssr: false, loading: () => <BornozaLoadingScreen /> }
);
const CoursesPage = dynamic(
  () => import("@/features/dashboard/CoursesPage").then((m) => m.CoursesPage),
  { ssr: false, loading: () => <BornozaLoadingScreen /> }
);
const AdminDashboardPage = dynamic(
  () => import("@/features/admin/AdminDashboardPage").then((m) => m.AdminDashboardPage),
  { ssr: false, loading: () => <BornozaLoadingScreen /> }
);
const PublicBornozaTalkPage = dynamic(
  () => import("@/features/website/PublicSeoPages").then((m) => m.PublicBornozaTalkPage),
  { loading: () => <BornozaLoadingScreen /> }
);
const CallsPage = dynamic(
  () => import("@/features/dashboard/CallsPage").then((m) => m.CallsPage),
  { ssr: false, loading: () => <BornozaLoadingScreen /> }
);
const PublicListeningPage = dynamic(
  () => import("@/features/website/PublicSeoPages").then((m) => m.PublicListeningPage),
  { loading: () => <BornozaLoadingScreen /> }
);
const ListeningPage = dynamic(
  () => import("@/features/dashboard/ListeningPage").then((m) => m.ListeningPage),
  { ssr: false, loading: () => <BornozaLoadingScreen /> }
);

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

  return <HomePage />;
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

  return <CoursesPage />;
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
      let target = "/";
      if (typeof window !== "undefined") {
        const sp = new URLSearchParams(window.location.search);
        target = sanitizeSafeNextPath(sp.get("next"), "/");
      }
      router.replace(target);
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

  return <AdminDashboardPage />;
}

export function BornozaTalkDualView() {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();
  const hasSessionHint = useHasSessionHint();

  if (initializing) {
    return hasSessionHint ? <BornozaLoadingScreen /> : <PublicBornozaTalkPage />;
  }

  if (!firebaseUser) {
    return <PublicBornozaTalkPage />;
  }

  if (requiresVerification) {
    return <EmailVerificationScreen />;
  }

  if (isDeactivated) {
    return <DeactivatedAccountScreen />;
  }

  return <CallsPage />;
}

export function ListeningDualView() {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();
  const hasSessionHint = useHasSessionHint();

  if (initializing) {
    return hasSessionHint ? <BornozaLoadingScreen /> : <PublicListeningPage />;
  }

  if (!firebaseUser) {
    return <PublicListeningPage />;
  }

  if (requiresVerification) {
    return <EmailVerificationScreen />;
  }

  if (isDeactivated) {
    return <DeactivatedAccountScreen />;
  }

  return <ListeningPage />;
}
