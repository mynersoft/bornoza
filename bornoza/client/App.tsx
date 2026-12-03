import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import {
  AuthPortal,
  DeactivatedAccountScreen,
  EmailVerificationScreen,
} from "./components/auth/AuthScreens";
import { AppShell } from "./components/layout/AppShell";
import { SeoManager } from "./components/seo/SeoManager";
import { useAuth } from "./context/AuthContext";
import { ProfilePage, SecurityPage, SessionsPage } from "./pages/AccountPages";
import { CallsPage } from "./pages/CallsPage";
import { ChatPage } from "./pages/ChatPage";
import { CoursesPage } from "./pages/CoursesPage";
import { DownloadPage } from "./pages/DownloadPage";
import { HomePage } from "./pages/HomePage";
import { PatternsPage } from "./pages/PatternsPage";
import { ProgressPage } from "./pages/ProgressPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { PublicHomePage, PublicTopicPage } from "./pages/PublicSeoPages";
import {
  PublicAboutPage,
  PublicContactPage,
  PublicCourseDetailPage,
  PublicCoursesCatalogPage,
  PublicPricingPage,
  PublicPrivacyPage,
  PublicReadingPage,
  PublicTermsPage,
} from "./pages/PublicWebsitePages";
import { ReadingPage } from "./pages/ReadingPage";
import { SpeakingPage } from "./pages/SpeakingPage";
import { VocabularyPage } from "./pages/VocabularyPage";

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
      </>
    );
  }

  if (requiresVerification) {
    return (
      <>
        <SeoManager isAuthenticated={true} />
        <EmailVerificationScreen />
      </>
    );
  }

  if (isDeactivated) {
    return (
      <>
        <SeoManager isAuthenticated={true} />
        <DeactivatedAccountScreen />
      </>
    );
  }

  return (
    <>
      <SeoManager isAuthenticated={true} />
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
            </AppShell>
          }
        />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}
