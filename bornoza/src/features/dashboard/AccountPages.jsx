"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { updatePassword } from "firebase/auth";
import {
  AtSign,
  Camera,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Laptop,
  LogOut,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  ModalWrapper,
  StatusBanner,
  StudentAvatar,
} from "@/components/common/UiPrimitives";
import { DataSyncSettingsCard } from "@/components/common/DataSyncSettingsCard";
import { auth } from "@/lib/firebase/client";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { buildStudentProfilePath, normalizeUsernameInput } from "@/lib/communityUtils";
import { CEFR_CHOICES, deriveLearningLevelFromCefrs } from "@/lib/fourStrandsUtils";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";

function formatTitleCaseLevel(raw = "beginner") {
  const clean = String(raw || "beginner").trim().toLowerCase();
  if (clean === "advanced") return "Advanced";
  if (clean === "intermediate") return "Intermediate";
  return "Beginner";
}

export function ProfilePage() {
  const { backendUser, profileDoc, firebaseUser, updatePreferences, refreshProfile } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [displayName, setDisplayName] = useState(
    backendUser?.name || profileDoc?.displayName || firebaseUser?.displayName || ""
  );
  const [username, setUsername] = useState(backendUser?.username || "");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [vocabularyLevel, setVocabularyLevel] = useState("A1");
  const [patternsLevel, setPatternsLevel] = useState("A1");
  const [readingLevel, setReadingLevel] = useState("A1");
  const [dailyGoal, setDailyGoal] = useState(profileDoc?.dailyGoalMinutes || 20);
  const [banglaNotes, setBanglaNotes] = useState(profileDoc?.banglaExplanations ?? true);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [banner, setBanner] = useState(null);
  const fileRef = useRef(null);
  const cefrInitializedRef = useRef(false);
  const identityInitializedRef = useRef(false);

  useEffect(() => {
    if (backendUser && !identityInitializedRef.current) {
      identityInitializedRef.current = true;
      if (backendUser.name) setDisplayName(backendUser.name);
      if (backendUser.username) setUsername(backendUser.username);
    }
  }, [backendUser]);

  const cefrQuery = useQuery({
    queryKey: queryKeys.studentCefr(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/cefr", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (cefrQuery.data && !cefrInitializedRef.current) {
      cefrInitializedRef.current = true;
      setVocabularyLevel(cefrQuery.data.vocabularyLevel || "A1");
      setPatternsLevel(cefrQuery.data.patternsLevel || "A1");
      setReadingLevel(cefrQuery.data.readingLevel || "A1");
    }
  }, [cefrQuery.data]);

  const derivedLearningLabel = formatTitleCaseLevel(
    deriveLearningLevelFromCefrs([vocabularyLevel, patternsLevel, readingLevel])
  );
  const cleanPreviewUsername = normalizeUsernameInput(username || backendUser?.username || "");
  const savedProfilePath = buildStudentProfilePath(backendUser?.username || cleanPreviewUsername);

  const handleCopyProfileUrl = async () => {
    const pathToCopy = buildStudentProfilePath(backendUser?.username || cleanPreviewUsername);
    if (!pathToCopy || typeof window === "undefined") return;
    const fullUrl = `${window.location.origin}${pathToCopy}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setBanner({ tone: "info", text: `Your profile URL: ${fullUrl}` });
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const cleanName = displayName.trim().replace(/\s+/g, " ");
    const cleanUsername = normalizeUsernameInput(username);
    if (!cleanName) {
      setBanner({ tone: "error", text: "Display name cannot be empty." });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      const updatedUser = await updatePreferences({
        displayName: cleanName,
        ...(cleanUsername ? { username: cleanUsername } : {}),
        dailyGoalMinutes: dailyGoal,
        banglaExplanations: banglaNotes,
      });
      const cefrRes = await apiRequest("/api/v1/student/cefr", {
        method: "PUT",
        body: {
          vocabularyLevel,
          patternsLevel,
          readingLevel,
        },
      });
      const derivedLevelTitle = formatTitleCaseLevel(cefrRes?.learningLevel || derivedLearningLabel);
      await updatePreferences({
        learningLevel: derivedLevelTitle,
      });
      if (updatedUser?.name) setDisplayName(updatedUser.name);
      if (updatedUser?.username) setUsername(updatedUser.username);
      await refreshProfile();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.studentCefr(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.studentDailyPlan(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) }),
        queryClient.invalidateQueries({ queryKey: ["user", uid, "community"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vocabSettings(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) }),
        queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "words"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.readingDashboard(uid) }),
        queryClient.invalidateQueries({ queryKey: ["user", uid, "reading", "passages"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.patternsList(uid) }),
      ]);
      setBanner({
        tone: "success",
        text: "Profile name, username, CEFR levels & study goals updated!",
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save profile.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiRequest("/api/v1/student/avatar", { method: "POST", body: fd });
      await refreshProfile();
      setBanner({ tone: "success", text: "Profile photo updated!" });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Avatar upload failed.",
      });
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    try {
      await apiRequest("/api/v1/student/avatar", { method: "DELETE" });
      await refreshProfile();
      setBanner({ tone: "success", text: "Profile photo removed." });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not remove photo.",
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const cefrGroups = [
    {
      id: "vocabulary",
      label: "Vocabulary CEFR",
      value: vocabularyLevel,
      onChange: setVocabularyLevel,
    },
    {
      id: "patterns",
      label: "Spoken Patterns CEFR",
      value: patternsLevel,
      onChange: setPatternsLevel,
    },
    {
      id: "reading",
      label: "Reading Passages CEFR",
      value: readingLevel,
      onChange: setReadingLevel,
    },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="font-display text-2xl font-extrabold">Profile & Study Goal</h1>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.text}
          onDismiss={() => setBanner(null)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex items-center gap-4">
          <StudentAvatar
            name={displayName}
            photoUrl={backendUser?.photoUrl || firebaseUser?.photoURL}
            size="xl"
          />
          <div>
            <p className="font-display text-lg font-extrabold">{displayName || "Learner"}</p>
            {cleanPreviewUsername && (
              <p className="text-xs font-bold text-[#0E6B3B] dark:text-emerald-400">
                @{cleanPreviewUsername}
              </p>
            )}
            <p className="text-xs text-slate-500">{firebaseUser?.email}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleAvatarUpload}
          />
          <button
            type="button"
            disabled={avatarBusy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white"
          >
            <Camera className="h-4 w-4" />
            {avatarBusy ? "Uploading..." : "Change Photo"}
          </button>
          {backendUser?.photoUrl && (
            <button
              type="button"
              disabled={avatarBusy}
              onClick={handleRemoveAvatar}
              className="rounded-2xl border border-slate-200 px-3 py-2 text-xs font-bold text-rose-600 dark:border-slate-700"
            >
              Remove
            </button>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]"
      >
        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500">
            Display Name
          </label>
          <input
            type="text"
            value={displayName}
            maxLength={80}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your full name"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500">
            Username &amp; Unique Profile URL
          </label>
          <div className="flex items-center rounded-2xl border border-slate-200 bg-slate-50 px-3.5 focus-within:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900">
            <AtSign className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={username}
              maxLength={24}
              onChange={(e) =>
                setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
              }
              placeholder="your_username"
              className="w-full bg-transparent px-2 py-2.5 text-sm outline-none"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              URL:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {savedProfilePath || "/u/your_username"}
              </strong>
            </span>
            {backendUser?.username && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyProfileUrl}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Copy className="h-3 w-3" />
                  {copiedUrl ? "Copied!" : "Copy URL"}
                </button>
                <Link
                  href={buildStudentProfilePath(backendUser.username)}
                  prefetch={false}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#E6F4EC] px-2.5 py-1 text-[11px] font-bold text-[#0E6B3B] hover:brightness-95 dark:bg-[#133A29] dark:text-emerald-300"
                >
                  <ExternalLink className="h-3 w-3" />
                  View Profile
                </Link>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0E6B3B] dark:text-emerald-400">
                CEFR Study Levels
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Set your permanent CEFR level per skill. Your 10 min Goal revision session and default study pages load from here.
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
              Coach Track: {derivedLearningLabel}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {cefrGroups.map((grp) => (
              <div key={grp.id}>
                <label
                  htmlFor={`profile-cefr-${grp.id}`}
                  className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  {grp.label}
                </label>
                <select
                  id={`profile-cefr-${grp.id}`}
                  value={grp.value}
                  onChange={(e) => grp.onChange(e.target.value)}
                  aria-label={grp.label}
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100"
                >
                  {CEFR_CHOICES.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      Level: {lvl}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold uppercase text-slate-500">
            Daily Goal (Minutes)
          </label>
          <div className="grid grid-cols-4 gap-2">
            {[10, 20, 30, 45].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDailyGoal(m)}
                className={`rounded-xl border py-2.5 text-xs font-bold ${
                  dailyGoal === m
                    ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-slate-200 dark:border-slate-700"
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
          <div>
            <p className="text-sm font-bold">Bangla Grammar Explanations</p>
            <p className="text-xs text-slate-500">
              Show Bangla guidance across AI Speaking & Reading
            </p>
          </div>
          <input
            type="checkbox"
            checked={banglaNotes}
            onChange={(e) => setBanglaNotes(e.target.checked)}
            className="h-5 w-5 accent-[#0E6B3B]"
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl bg-[#0E6B3B] py-3.5 text-sm font-bold text-white hover:bg-[#0B552F] disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>

      <DataSyncSettingsCard onStatusMessage={setBanner} />
    </div>
  );
}

export function SessionsPage() {
  const { firebaseUser, backendUser, logout } = useAuth();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="font-display text-2xl font-extrabold">Devices & Active Session</h1>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
              <Laptop className="h-6 w-6" />
            </div>
            <div>
              <p className="font-display text-base font-extrabold">Current Web Browser Session</p>
              <p className="text-xs text-slate-500">
                Signed in as {firebaseUser?.email} ({backendUser?.role || "student"})
              </p>
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" /> Active & Synced
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 text-xs dark:bg-slate-900">
          <div className="flex justify-between">
            <span className="text-slate-500">Provider</span>
            <span className="font-bold">
              {firebaseUser?.providerData?.[0]?.providerId || "firebase"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Email Verified</span>
            <span className="font-bold">{firebaseUser?.emailVerified ? "Yes" : "Pending"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Last Sign-In</span>
            <span className="font-bold">
              {firebaseUser?.metadata?.lastSignInTime || "Just now"}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-700"
        >
          <LogOut className="h-4 w-4" /> Sign Out of This Browser
        </button>
      </div>
    </div>
  );
}

export function SecurityPage() {
  const { firebaseUser, sendResetEmail, deleteAccount } = useAuth();
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState("");

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!auth?.currentUser) return;
    if (newPassword.length < 8) {
      setBanner({ tone: "error", text: "New password must be at least 8 characters." });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      await updatePassword(auth.currentUser, newPassword);
      setNewPassword("");
      setBanner({ tone: "success", text: "Password updated successfully!" });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof Error
            ? err.message
            : "Please send a password reset email or re-login to change password.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSendReset = async () => {
    if (!firebaseUser?.email) return;
    setBusy(true);
    try {
      await sendResetEmail(firebaseUser.email);
      setBanner({ tone: "success", text: `Password reset email sent to ${firebaseUser.email}.` });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not send reset email.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (confirmWord !== "DELETE") return;
    setBusy(true);
    try {
      await deleteAccount();
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not delete account.",
      });
      setDeleteOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="font-display text-2xl font-extrabold">Security & Account Safety</h1>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.text}
          onDismiss={() => setBanner(null)}
        />
      )}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-[#0E6B3B]" />
          <h2 className="font-display text-base font-extrabold">Password Management</h2>
        </div>

        <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 8 characters)"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-900"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white"
            >
              Update Password
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleSendReset}
              className="rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-bold dark:border-slate-700"
            >
              Send Password Reset Email
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-3xl border border-rose-200 bg-rose-50/50 p-6 dark:border-rose-900/50 dark:bg-rose-950/20">
        <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-400">
          <ShieldAlert className="h-5 w-5" />
          <h2 className="font-display text-base font-extrabold">Danger Zone</h2>
        </div>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          Permanently remove your learner account and study history. This action cannot be undone.
        </p>
        <button
          type="button"
          onClick={() => setDeleteOpen(true)}
          className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-700"
        >
          <Trash2 className="h-4 w-4" /> Delete Account
        </button>
      </div>

      <ModalWrapper
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Confirm Account Deletion"
        maxWidth="max-w-sm"
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Type <strong>DELETE</strong> below to permanently delete your account.
        </p>
        <input
          type="text"
          value={confirmWord}
          onChange={(e) => setConfirmWord(e.target.value)}
          placeholder="DELETE"
          className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
        <button
          type="button"
          disabled={confirmWord !== "DELETE" || busy}
          onClick={handleDelete}
          className="mt-4 w-full rounded-2xl bg-rose-600 py-2.5 text-xs font-bold text-white disabled:opacity-40"
        >
          Permanently Delete Account
        </button>
      </ModalWrapper>
    </div>
  );
}
