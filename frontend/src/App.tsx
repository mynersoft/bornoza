import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import {
  AuthPortal,
  DeactivatedAccountScreen,
  EmailVerificationScreen,
} from "./components/auth/AuthScreens";
import { AppShell } from "./components/layout/AppShell";
import { useAuth } from "./context/AuthContext";
import { ProfilePage, SecurityPage, SessionsPage } from "./pages/AccountPages";
import { CallsPage } from "./pages/CallsPage";
import { ChatPage } from "./pages/ChatPage";
import { CoursesPage } from "./pages/CoursesPage";
import { HomePage } from "./pages/HomePage";
import { PatternsPage } from "./pages/PatternsPage";
import { ProgressPage } from "./pages/ProgressPage";
import { ReadingPage } from "./pages/ReadingPage";
import { SpeakingPage } from "./pages/SpeakingPage";
import { VocabularyPage } from "./pages/VocabularyPage";

function AppContent() {
  const { firebaseUser, initializing, requiresVerification, isDeactivated } = useAuth();

  if (initializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAF9] dark:bg-[#0B1120]">
        <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-gradient-to-br from-[#0E6B3B] to-[#15803D] font-display text-lg font-extrabold text-white shadow-lg">
          EA
        </div>
        <p className="mt-3 text-xs font-bold tracking-wider text-slate-500">
          LOADING ENGLISH AI...
        </p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthPortal />;
  }

  if (requiresVerification) {
    return <EmailVerificationScreen />;
  }

  if (isDeactivated) {
    return <DeactivatedAccountScreen />;
  }

  return (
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
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}
