"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  BellRing,
  KeyRound,
  Lock,
  Maximize2,
  Phone,
  PhoneIncoming,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Users,
  Video,
} from "lucide-react";
import { ActiveCallStage } from "@/components/calls/ActiveCallStage";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
  StudentAvatar,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { useCallSession } from "@/components/providers/CallSessionContext";
import { apiRequest } from "@/lib/apiClient";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";

export function CallsPage() {
  const { firebaseUser } = useAuth();
  const {
    activeRoom,
    isMinimized,
    isSearchingRandom,
    banner,
    incomingCall,
    listenCallsAnywhere,
    toggleListenCallsAnywhere,
    syncIncomingInvites,
    setBanner,
    setIceServersConfig,
    startDirectCall,
    startRandomCall,
    createGroupRoom,
    joinRoom,
    joinPrivateByCode,
    acceptIncomingInvite,
    declineIncomingInvite,
    restoreCall,
  } = useCallSession();

  const uid = firebaseUser?.uid || "anon";
  const [urlReady, setUrlReady] = useState(false);
  const [initialRoomParam, setInitialRoomParam] = useState(null);
  const [initialAudioOnlyParam, setInitialAudioOnlyParam] = useState(false);

  const [lobbyTab, setLobbyTab] = useState("public");
  const [students, setStudents] = useState([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [callPreferenceVideo, setCallPreferenceVideo] = useState(true);

  // Create / Join Code Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [roomTitle, setRoomTitle] = useState("English Speaking Practice");
  const [roomTopic, setRoomTopic] = useState("Daily Conversation");
  const [roomLevel, setRoomLevel] = useState("all");
  const [roomMode, setRoomMode] = useState("group_public");
  const [codeInput, setCodeInput] = useState("");
  const [joinCodeOpen, setJoinCodeOpen] = useState(false);

  const joinedUrlRoomRef = useRef(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setInitialRoomParam(params.get("room"));
      setInitialAudioOnlyParam(params.get("audioOnly") === "1");
    }
    setUrlReady(true);
  }, []);

  const lobbyQuery = useQuery({
    queryKey: queryKeys.callLobby(uid),
    queryFn: ({ signal }) => apiRequest("/api/calls/rooms", { signal }),
    enabled: Boolean(firebaseUser?.uid && (!activeRoom || isMinimized)),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const publicRooms = lobbyQuery.data?.publicRooms ?? [];
  const privateRooms = lobbyQuery.data?.privateRooms ?? [];
  const directCalls = lobbyQuery.data?.directCalls ?? [];
  const incomingInvites = lobbyQuery.data?.incomingInvites ?? [];
  const loading = lobbyQuery.isLoading;
  const error = lobbyQuery.isError
    ? lobbyQuery.error instanceof Error
      ? lobbyQuery.error.message
      : "Could not load video call lobby."
    : null;

  useEffect(() => {
    if (lobbyQuery.data?.config?.iceServers?.length) {
      setIceServersConfig(lobbyQuery.data.config.iceServers);
    }
    if (lobbyQuery.data?.incomingInvites) {
      syncIncomingInvites(lobbyQuery.data.incomingInvites);
    }
  }, [lobbyQuery.data, setIceServersConfig, syncIncomingInvites]);

  const loadLobby = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
    void lobbyQuery.refetch();
  };

  const searchStudents = async (query = studentQuery, signal) => {
    setLoadingStudents(true);
    try {
      const res = await apiRequest(`/api/chat/students?search=${encodeURIComponent(query.trim())}`, {
        signal,
      });
      if (!signal?.aborted) {
        setStudents(res.students || []);
      }
    } catch {
      // ignore aborted or transient errors
    } finally {
      if (!signal?.aborted) {
        setLoadingStudents(false);
      }
    }
  };

  useEffect(() => {
    if (lobbyTab !== "direct" || (activeRoom && !isMinimized) || !firebaseUser?.uid) return;
    const controller = new AbortController();
    const trimmed = studentQuery.trim();
    const delay = trimmed ? 250 : 0;
    const timer = window.setTimeout(() => {
      void searchStudents(trimmed, controller.signal);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [lobbyTab, studentQuery, activeRoom?.id, isMinimized, firebaseUser?.uid]);

  useEffect(() => {
    if (!urlReady) return;
    if (!initialRoomParam) {
      joinedUrlRoomRef.current = null;
      return;
    }
    if (activeRoom?.id === initialRoomParam) {
      if (isMinimized) {
        restoreCall();
      }
      return;
    }
    if (activeRoom || isSearchingRandom || joinedUrlRoomRef.current === initialRoomParam) {
      return;
    }
    joinedUrlRoomRef.current = initialRoomParam;
    const wantVideo = !initialAudioOnlyParam;
    setCallPreferenceVideo(wantVideo);
    void joinRoom(initialRoomParam, wantVideo).then((ok) => {
      if (!ok && typeof window !== "undefined") {
        window.history.replaceState(null, "", window.location.pathname);
      }
    });
  }, [
    urlReady,
    initialRoomParam,
    initialAudioOnlyParam,
    activeRoom?.id,
    isMinimized,
    isSearchingRandom,
    joinRoom,
    restoreCall,
  ]);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    const ok = await createGroupRoom({
      mode: roomMode,
      title: roomTitle,
      topic: roomTopic,
      learningLevel: roomLevel,
      withVideo: callPreferenceVideo,
    });
    if (ok) {
      setCreateOpen(false);
    }
  };

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    const ok = await joinPrivateByCode(codeInput, callPreferenceVideo);
    if (ok) {
      setJoinCodeOpen(false);
      setCodeInput("");
    }
  };

  if ((activeRoom || isSearchingRandom) && !isMinimized) {
    return <ActiveCallStage />;
  }

  const effectiveInvites =
    incomingInvites.length > 0
      ? incomingInvites
      : incomingCall
        ? [incomingCall]
        : [];

  return (
    <div className="space-y-6">
      {(activeRoom || isSearchingRandom) && isMinimized && (
        <div
          onClick={restoreCall}
          className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-400/60 bg-[#0B1220] px-5 py-3.5 text-white shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-3 w-3 animate-pulse rounded-full bg-emerald-400" />
            <div>
              <p className="font-display text-sm font-extrabold">
                Call in progress: {activeRoom?.title || "Finding partner..."}
              </p>
              <p className="text-xs text-emerald-300">
                Tap to return to full call screen
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-white">
            <Maximize2 className="h-3.5 w-3.5" /> Return to Call
          </span>
        </div>
      )}

      {/* Hero Header */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#0E6B3B] to-[#10B981] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <Video className="h-3.5 w-3.5" /> Live Video & Audio Speaking Practice
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
            Practice Real Conversations
          </h1>
          <p className="mt-1 text-sm text-emerald-100/95">
            Call students 1-on-1, match randomly, or join group English speaking rooms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-2xl bg-white/15 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setCallPreferenceVideo(true)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 transition ${
                callPreferenceVideo ? "bg-white text-[#0E6B3B]" : "text-white"
              }`}
            >
              <Video className="h-3.5 w-3.5" /> Video
            </button>
            <button
              type="button"
              onClick={() => setCallPreferenceVideo(false)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 transition ${
                !callPreferenceVideo ? "bg-white text-[#0E6B3B]" : "text-white"
              }`}
            >
              <Phone className="h-3.5 w-3.5" /> Audio
            </button>
          </div>
          <Link
            href="/random-video-call"
            prefetch={false}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#00A884] px-4 py-2.5 text-xs font-extrabold text-[#0B141A] shadow-md transition hover:bg-[#25D366]"
          >
            <Shuffle className="h-4 w-4" /> Random Video Call
          </Link>
          <button
            type="button"
            onClick={() => setJoinCodeOpen(true)}
            className="inline-flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/25"
          >
            <KeyRound className="h-4 w-4" /> Join Code
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/25"
          >
            <Plus className="h-4 w-4" /> Host Room
          </button>
        </div>
      </div>

      {/* Ringing invites */}
      {effectiveInvites.map((inv) => (
        <div
          key={inv.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/40"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 animate-pulse items-center justify-center rounded-full bg-emerald-600 text-white">
              <PhoneIncoming className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Incoming Call from {inv.hostName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-300">
                {inv.topic || inv.title}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void declineIncomingInvite(inv.id)}
              className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => void acceptIncomingInvite(inv.id, false)}
              className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0E6B3B] dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300"
            >
              Audio Only
            </button>
            <button
              type="button"
              onClick={() => void acceptIncomingInvite(inv.id, true)}
              className="rounded-xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white"
            >
              Accept Video
            </button>
          </div>
        </div>
      ))}

      {banner && (
        <StatusBanner
          tone="warning"
          message={banner}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* 3-Tab Switcher + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[
            {
              id: "public",
              label: `Public Rooms (${publicRooms.length})`,
              icon: Users,
            },
            {
              id: "private",
              label: `Private Rooms (${privateRooms.length})`,
              icon: Lock,
            },
            { id: "direct", label: "1-on-1 Students", icon: Phone },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setLobbyTab(id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                lobbyTab === id
                  ? "bg-[#0E6B3B] text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleListenCallsAnywhere()}
            aria-pressed={listenCallsAnywhere}
            title="Keep checking for incoming call rings while browsing other sections"
            className={`inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
              listenCallsAnywhere
                ? "border-emerald-300 bg-emerald-50 text-[#0E6B3B] dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300"
            }`}
          >
            <BellRing className="h-3.5 w-3.5" />
            {listenCallsAnywhere ? "Ring Alerts: All Pages" : "Ring Alerts: Calls Only"}
          </button>

          <button
            type="button"
            onClick={() => {
              loadLobby();
              if (lobbyTab === "direct") void searchStudents(studentQuery);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadLobby} />
      ) : (
        <>
          {lobbyTab === "public" && (
            <section>
              {publicRooms.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31]">
                  No public rooms active right now. Tap "Host Room" to start one!
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {publicRooms.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                            {r.participantCount}/{r.maxParticipants} active
                          </span>
                          <span className="text-[11px] font-bold uppercase text-slate-400">
                            {r.learningLevel}
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-base font-extrabold">
                          {r.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Host: {r.hostName} • {r.topic}
                        </p>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void joinRoom(r.id, true)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0E6B3B] py-2.5 text-xs font-bold text-white hover:bg-[#0B552F]"
                        >
                          <Video className="h-3.5 w-3.5" /> Video
                        </button>
                        <button
                          type="button"
                          onClick={() => void joinRoom(r.id, false)}
                          className="inline-flex items-center justify-center gap-1 rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                          title="Join Audio Only"
                        >
                          <Phone className="h-3.5 w-3.5" /> Audio
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {lobbyTab === "private" && (
            <section className="space-y-4">
              {privateRooms.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#131C31]">
                  <p className="text-sm text-slate-500">
                    No active private rooms yet. Host a private room or join with a friend's code.
                  </p>
                  <button
                    type="button"
                    onClick={() => setJoinCodeOpen(true)}
                    className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white"
                  >
                    <KeyRound className="h-4 w-4" /> Enter Private Code
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {privateRooms.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]"
                    >
                      <div>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-bold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                          Code: {r.roomCode}
                        </span>
                        <h3 className="mt-2 font-display text-base font-extrabold">
                          {r.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {r.participantCount}/{r.maxParticipants} active • {r.topic}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void joinRoom(r.id, callPreferenceVideo)}
                        className="mt-4 w-full rounded-2xl bg-[#0E6B3B] py-2.5 text-xs font-bold text-white hover:bg-[#0B552F]"
                      >
                        Rejoin Room
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {lobbyTab === "direct" && (
            <section className="space-y-6">
              <div className="flex flex-col justify-between gap-4 rounded-3xl border border-emerald-200 bg-white p-5 shadow-xs dark:border-emerald-800/60 dark:bg-[#131C31] sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                    <Shuffle className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                      Random 1-on-1 Call
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-300">
                      Auto-matches with a free student not in another call. If declined or cancelled, connects to the next student.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/random-video-call"
                    prefetch={false}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl border border-[#00A884]/50 px-4 py-2.5 text-xs font-extrabold text-[#0E6B3B] transition hover:bg-emerald-50 dark:text-[#25D366] dark:hover:bg-emerald-950/50"
                  >
                    Open /random-video-call
                  </Link>
                  <button
                    type="button"
                    onClick={() => void startRandomCall(callPreferenceVideo, { keepWaiting: true })}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#00A884] px-5 py-2.5 text-xs font-extrabold text-[#0B141A] transition hover:bg-[#25D366]"
                  >
                    <Shuffle className="h-4 w-4" /> Start Random Call
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Search students by name to start a 1-on-1 call..."
                    className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-[#131C31]"
                  />
                </div>
              </div>

              {loadingStudents ? (
                <LoadingSkeleton rows={2} />
              ) : students.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31]">
                  No students matched your search.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {students.map((st) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#131C31]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <StudentAvatar name={st.name} photoUrl={st.photoUrl} size="md" online={st.isOnline} />
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                            {st.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                            <span className="text-slate-500 dark:text-slate-400">{st.badge}</span>
                            {st.inCall ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                In another call
                              </span>
                            ) : st.isOnline ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-[#25D366]">
                                Online · Free
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400">Offline</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => void startDirectCall(st.id, false)}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                          title="Audio Call"
                          aria-label={`Audio call ${st.name}`}
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void startDirectCall(st.id, true)}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00A884] text-[#0B141A] hover:bg-[#25D366]"
                          title="Video Call"
                          aria-label={`Video call ${st.name}`}
                        >
                          <Video className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {directCalls.length > 0 && (
                <div>
                  <h3 className="mb-3 font-display text-base font-extrabold text-slate-900 dark:text-white">
                    Recent 1-on-1 & Random Calls
                  </h3>
                  <div className="space-y-2">
                    {directCalls.map((dc) => {
                      const canRejoin =
                        dc.status === "active" || dc.status === "ringing";
                      return (
                        <div
                          key={dc.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#131C31]"
                        >
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {dc.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {dc.isRandom ? "Random Match" : "Direct"} • Status:{" "}
                              {dc.status} •{" "}
                              {new Date(dc.createdAt).toLocaleString()}
                            </p>
                          </div>
                          {canRejoin && (
                            <button
                              type="button"
                              onClick={() =>
                                void joinRoom(dc.id, callPreferenceVideo)
                              }
                              className="rounded-xl bg-[#0E6B3B] px-3.5 py-1.5 text-xs font-bold text-white"
                            >
                              Join
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Create Room Modal */}
      <ModalWrapper
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Host Practice Room"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateRoom} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "group_public", label: "Public Room" },
              { id: "group_private", label: "Private (Code)" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRoomMode(opt.id)}
                className={`rounded-xl border py-2 text-xs font-bold ${
                  roomMode === opt.id
                    ? "border-emerald-500 bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-200"
                    : "border-slate-200 dark:border-slate-700"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={roomTitle}
            onChange={(e) => setRoomTitle(e.target.value)}
            placeholder="Room title"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />

          <input
            type="text"
            value={roomTopic}
            onChange={(e) => setRoomTopic(e.target.value)}
            placeholder="Speaking topic"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">
              Target Level
            </label>
            <select
              value={roomLevel}
              onChange={(e) => setRoomLevel(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">All Levels</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full rounded-2xl bg-[#0E6B3B] py-3 text-sm font-bold text-white hover:bg-[#0B552F]"
          >
            Start {callPreferenceVideo ? "Video" : "Audio"} Room
          </button>
        </form>
      </ModalWrapper>

      {/* Join by Code Modal */}
      <ModalWrapper
        open={joinCodeOpen}
        onClose={() => setJoinCodeOpen(false)}
        title="Join Private Call"
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleJoinByCode} className="space-y-4">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="Enter 6-character code"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-center font-mono text-base font-bold uppercase tracking-widest dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            className="w-full rounded-2xl bg-[#0E6B3B] py-3 text-sm font-bold text-white hover:bg-[#0B552F]"
          >
            Join Private Room
          </button>
        </form>
      </ModalWrapper>
    </div>
  );
}
