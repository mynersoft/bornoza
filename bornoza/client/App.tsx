import React, { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { GlobalCallOverlay } from "./components/calls/ActiveCallStage";
import { LoadingSkeleton } from "./components/common/UiPrimitives";
import { AppShell } from "./components/layout/AppShell";
import { SeoManager } from "./components/seo/SeoManager";
import { useAuth } from "./context/AuthContext";
import { CallSessionProvider } from "./context/CallSessionContext";

const AuthPortal = lazy(() =>
  import("./components/auth/AuthScreens").then((m) => ({ default: m.AuthPortal }))
);
const DeactivatedAccountScreen = lazy(() =>
  import("./components/auth/AuthScreens").then((m) => ({ default: m.DeactivatedAccountScreen }))
);
const EmailVerificationScreen = lazy(() =>
  import("./components/auth/AuthScreens").then((m) => ({ default: m.EmailVerificationScreen }))
);
const ProfilePage = lazy(() =>
  import("./pages/AccountPages").then((m) => ({ default: m.ProfilePage }))
);
const SecurityPage = lazy(() =>
  import("./pages/AccountPages").then((m) => ({ default: m.SecurityPage }))
);
const SessionsPage = lazy(() =>
  import("./pages/AccountPages").then((m) => ({ default: m.SessionsPage }))
);
const CallsPage = lazy(() =>
  import("./pages/CallsPage").then((m) => ({ default: m.CallsPage }))
);
const ChatPage = lazy(() =>
  import("./pages/ChatPage").then((m) => ({ default: m.ChatPage }))
);
const CoursesPage = lazy(() =>
  import("./pages/CoursesPage").then((m) => ({ default: m.CoursesPage }))
);
const DownloadPage = lazy(() =>
  import("./pages/DownloadPage").then((m) => ({ default: m.DownloadPage }))
);
const HomePage = lazy(() =>
  import("./pages/HomePage").then((m) => ({ default: m.HomePage }))
);
const PatternsPage = lazy(() =>
  import("./pages/PatternsPage").then((m) => ({ default: m.PatternsPage }))
);
const ProgressPage = lazy(() =>
  import("./pages/ProgressPage").then((m) => ({ default: m.ProgressPage }))
);
const AdminDashboardPage = lazy(() =>
  import("./pages/admin/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage }))
);
const PublicHomePage = lazy(() =>
  import("./pages/PublicSeoPages").then((m) => ({ default: m.PublicHomePage }))
);
const PublicTopicPage = lazy(() =>
  import("./pages/PublicSeoPages").then((m) => ({ default: m.PublicTopicPage }))
);
const PublicAboutPage = lazy(() =>
  import("./pages/PublicWebsitePages").then((m) => ({ default: m.PublicAboutPage }))
);
const PublicContactPage = lazy(() =>
  import("./pages/PublicWebsitePages").then((m) => ({ default: m.PublicContactPage }))
);
const PublicCourseDetailPage = lazy(() =>
  import("./pages/PublicWebsitePages").then((m) => ({ default: m.PublicCourseDetailPage }))
);
const PublicCoursesCatalogPage = lazy(() =>
  import("./pages/PublicWebsitePages").then((m) => ({ default: m.PublicCoursesCatalogPage }))
);
const PublicPricingPage = lazy(() =>
  import("./pages/PublicWebsitePages").then((m) => ({ default: m.PublicPricingPage }))
);
const PublicPrivacyPage = lazy(() =>
  import("./pages/PublicWebsitePages").then((m) => ({ default: m.PublicPrivacyPage }))
);
const PublicReadingPage = lazy(() =>
  import("./pages/PublicWebsitePages").then((m) => ({ default: m.PublicReadingPage }))
);
const PublicTermsPage = lazy(() =>
  import("./pages/PublicWebsitePages").then((m) => ({ default: m.PublicTermsPage }))
);
const ReadingPage = lazy(() =>
  import("./pages/ReadingPage").then((m) => ({ default: m.ReadingPage }))
);
const SpeakingPage = lazy(() =>
  import("./pages/SpeakingPage").then((m) => ({ default: m.SpeakingPage }))
);
const VocabularyPage = lazy(() =>
  import("./pages/VocabularyPage").then((m) => ({ default: m.VocabularyPage }))
);

function RouteSuspenseFallback() {
  return (
    <div className="mx-auto max-w-5xl p-6">
      <LoadingSkeleton rows={4} />
    </div>
  );
}

function AppContent() {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();

  if (initializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAF9] dark:bg-[#0B1120]">
        <SeoManager isAuthenticated={false} />
        <img
          src="/icon-192.png"
          alt="Bornoza"
          width={56}
          height={56}
          className="h-14 w-14 animate-pulse rounded-2xl shadow-lg"
        />
        <p className="mt-3 text-xs font-bold tracking-wider text-slate-500">
          LOADING BORNOZA...
        </p>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <SeoManager isAuthenticated={false} />
        <Suspense fallback={<RouteSuspenseFallback />}>
          <Routes>
            <Route path="/" element={<PublicHomePage />} />
            <Route path="/courses" element={<PublicCoursesCatalogPage />} />
            <Route path="/courses/:slug" element={<PublicCourseDetailPage />} />
            <Route path="/reading-practice" element={<PublicReadingPage />} />
            <Route path="/pricing" element={<PublicPricingPage />} />
            <Route path="/about" element={<PublicAboutPage />} />
            <Route path="/contact" element={<PublicContactPage />} />
            <Route path="/download" element={<DownloadPage />} />
            <Route path="/privacy-policy" element={<PublicPrivacyPage />} />
            <Route path="/terms" element={<PublicTermsPage />} />
            <Route
              path="/english-learning-bangladesh"
              element={<PublicTopicPage path="/english-learning-bangladesh" />}
            />
            <Route
              path="/ai-speaking-practice"
              element={<PublicTopicPage path="/ai-speaking-practice" />}
            />
            <Route
              path="/vocabulary-builder"
              element={<PublicTopicPage path="/vocabulary-builder" />}
            />
            <Route
              path="/sentence-patterns"
              element={<PublicTopicPage path="/sentence-patterns" />}
            />
            <Route path="/login" element={<AuthPortal initialView="login" />} />
            <Route path="/register" element={<AuthPortal initialView="register" />} />
            <Route path="/forgot-password" element={<AuthPortal initialView="forgot" />} />
            <Route path="/admin" element={<AuthPortal initialView="login" />} />
            <Route path="*" element={<PublicHomePage />} />
          </Routes>
        </Suspense>
      </>
    );
  }

  if (requiresVerification) {
    return (
      <>
        <SeoManager isAuthenticated={true} />
        <Suspense fallback={<RouteSuspenseFallback />}>
          <EmailVerificationScreen />
        </Suspense>
      </>
    );
  }

  if (isDeactivated) {
    return (
      <>
        <SeoManager isAuthenticated={true} />
        <Suspense fallback={<RouteSuspenseFallback />}>
          <DeactivatedAccountScreen />
        </Suspense>
      </>
    );
  }

  return (
    <CallSessionProvider>
      <SeoManager isAuthenticated={true} />
      <GlobalCallOverlay />
      <Suspense fallback={<RouteSuspenseFallback />}>
        <Routes>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/courses/:slug" element={<PublicCourseDetailPage />} />
          <Route path="/pricing" element={<PublicPricingPage />} />
          <Route path="/about" element={<PublicAboutPage />} />
          <Route path="/contact" element={<PublicContactPage />} />
          <Route path="/download" element={<DownloadPage />} />
          <Route path="/privacy-policy" element={<PublicPrivacyPage />} />
          <Route path="/terms" element={<PublicTermsPage />} />
          <Route
            path="*"
            element={
              <AppShell>
                <Suspense fallback={<RouteSuspenseFallback />}>
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/vocabulary" element={<VocabularyPage />} />
                    <Route path="/patterns" element={<PatternsPage />} />
                    <Route path="/speaking" element={<SpeakingPage />} />
                    <Route path="/reading" element={<ReadingPage />} />
                    <Route path="/courses" element={<CoursesPage />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route path="/calls" element={<CallsPage />} />
                    <Route path="/progress" element={<ProgressPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/sessions" element={<SessionsPage />} />
                    <Route path="/security" element={<SecurityPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </AppShell>
            }
          />
        </Routes>
      </Suspense>
    </CallSessionProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}
