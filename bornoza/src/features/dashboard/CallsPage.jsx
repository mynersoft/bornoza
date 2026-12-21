"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BellRing,
  CheckCheck,
  KeyRound,
  Lock,
  Maximize2,
  MoreVertical,
  Phone,
  PhoneIncoming,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Users,
  Video,
  X,
} from "lucide-react";
import { ActiveCallStage } from "@/components/calls/ActiveCallStage";
import { DirectChatStage } from "@/components/calls/DirectChatStage";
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

  // Filter chips matching WhatsApp-style layout: All -> Random Call -> Groups -> +
  const [activeFilter, setActiveFilter] = useState("all"); // "all" | "random" | "groups"
  const [students, setStudents] = useState([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [callPreferenceVideo, setCallPreferenceVideo] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeDirectPeer, setActiveDirectPeer] = useState(null);

  // Create / Join Code Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [roomTitle, setRoomTitle] = useState("English Speaking Practice");
  const [roomTopic, setRoomTopic] = useState("Daily Conversation");
  const [roomLevel, setRoomLevel] = useState("all");
  const [roomMode, setRoomMode] = useState("group_public");
  const [codeInput, setCodeInput] = useState("");
  const [joinCodeOpen, setJoinCodeOpen] = useState(false);

  const joinedUrlRoomRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setInitialRoomParam(params.get("room"));
      setInitialAudioOnlyParam(params.get("audioOnly") === "1");
    }
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  useEffect(() => {
    if (!activeDirectPeer) return undefined;
    const handlePopState = () => {
      setActiveDirectPeer(null);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [activeDirectPeer]);

  const openDirectChat = (student) => {
    if (!student?.id) return;
    if (typeof window !== "undefined") {
      window.history.pushState({ bornozaDirectChat: student.id }, "", window.location.href);
    }
    setActiveDirectPeer(student);
  };

  const closeDirectChat = () => {
    if (typeof window !== "undefined" && window.history.state?.bornozaDirectChat) {
      window.history.back();
      return;
    }
    setActiveDirectPeer(null);
  };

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
      const res = await apiRequest(
        `/api/chat/students?search=${encodeURIComponent(query.trim())}`,
        { signal }
      );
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

  // Always keep student list synced while on /bornoza-talk (default All & Random Call views need it)
  useEffect(() => {
    if ((activeRoom && !isMinimized) || !firebaseUser?.uid) return undefined;
    const controller = new AbortController();
    const trimmed = studentQuery.trim();
    const delay = trimmed ? 220 : 0;
    const timer = window.setTimeout(() => {
      void searchStudents(trimmed, controller.signal);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [studentQuery, activeRoom?.id, isMinimized, firebaseUser?.uid]);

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

  const allGroupRooms = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    const combined = [
      ...publicRooms.map((r) => ({ ...r, isPrivateRoom: false })),
      ...privateRooms.map((r) => ({ ...r, isPrivateRoom: true })),
    ];
    if (!q) return combined;
    return combined.filter(
      (r) =>
        String(r.title || "").toLowerCase().includes(q) ||
        String(r.hostName || "").toLowerCase().includes(q) ||
        String(r.topic || "").toLowerCase().includes(q)
    );
  }, [publicRooms, privateRooms, studentQuery]);

  const onlineFreeStudents = useMemo(
    () => students.filter((st) => st.isOnline && !st.inCall),
    [students]
  );

  if ((activeRoom || isSearchingRandom) && !isMinimized) {
    return <ActiveCallStage />;
  }

  if (activeDirectPeer) {
    return (
      <DirectChatStage
        peer={activeDirectPeer}
        onBack={closeDirectChat}
        onStartAudioCall={(peerId) => {
          if (peerId) void startDirectCall(peerId, false);
        }}
        onStartVideoCall={(peerId) => {
          if (peerId) void startDirectCall(peerId, true);
        }}
      />
    );
  }

  const effectiveInvites =
    incomingInvites.length > 0
      ? incomingInvites
      : incomingCall
        ? [incomingCall]
        : [];

  return (
    <div className="mx-auto max-w-2xl pb-6 sm:pb-20">
      <div className="overflow-hidden rounded-none border-x-0 border-t-0 border-b border-slate-200 bg-white shadow-none sm:rounded-3xl sm:border sm:shadow-sm dark:border-white/10 dark:bg-[#0B141A]">
        {/* WhatsApp-Style Top Header */}
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Bornoza Talk
            </h1>
            {onlineFreeStudents.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#0E6B3B] dark:bg-[#103529] dark:text-[#25D366]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#25D366]" />
                {onlineFreeStudents.length} free
              </span>
            )}
          </div>

          <div className="relative flex items-center gap-1" ref={menuRef}>
            <button
              type="button"
              onClick={() => {
                loadLobby();
                void searchStudents(studentQuery);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
              aria-label="Refresh calls"
              title="Refresh"
            >
              <RefreshCw className={`h-4.5 w-4.5 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
              aria-label="Call options"
            >
              <MoreVertical className="h-5 w-5" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-11 z-40 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-[#1F2C34]">
                <button
                  type="button"
                  onClick={() => {
                    setCallPreferenceVideo((prev) => !prev);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <span className="inline-flex items-center gap-2">
                    {callPreferenceVideo ? (
                      <Video className="h-4 w-4 text-[#00A884]" />
                    ) : (
                      <Phone className="h-4 w-4 text-[#00A884]" />
                    )}
                    Default Mode
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#0E6B3B] dark:bg-[#103529] dark:text-[#25D366]">
                    {callPreferenceVideo ? "Video" : "Audio"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleListenCallsAnywhere();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <span className="inline-flex items-center gap-2">
                    <BellRing className="h-4 w-4 text-[#00A884]" />
                    Ring Alerts
                  </span>
                  <span className="text-[10px] font-bold text-[#25D366]">
                    {listenCallsAnywhere ? "All Pages" : "Calls Only"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setJoinCodeOpen(true);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <KeyRound className="h-4 w-4 text-[#00A884]" />
                  Join with Room Code
                </button>
              </div>
            )}
          </div>
        </div>

        {/* WhatsApp-Style Rounded Search Pill */}
        <div className="px-4 py-2">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-slate-400 dark:text-[#8696A0]" />
            <input
              type="text"
              value={studentQuery}
              onChange={(e) => setStudentQuery(e.target.value)}
              placeholder="Search students..."
              aria-label="Search students"
              className="w-full rounded-full bg-slate-100 py-2.5 pl-11 pr-10 text-sm text-slate-900 placeholder-slate-500 outline-none ring-1 ring-transparent transition focus:bg-white focus:ring-[#00A884] dark:bg-[#202C33] dark:text-white dark:placeholder-[#8696A0] dark:focus:bg-[#202C33]"
            />
            {studentQuery && (
              <button
                type="button"
                onClick={() => setStudentQuery("")}
                className="absolute right-3 flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Chips: All | Random Call | Groups N | + (No Unread, No Favorites, No AI icon) */}
        <div className="flex items-center gap-2 overflow-x-auto px-4 pb-3 pt-1 no-scrollbar">
          {[
            { id: "all", label: "All" },
            { id: "random", label: "Random Call" },
            { id: "groups", label: `Groups ${allGroupRooms.length}` },
          ].map((chip) => {
            const active = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveFilter(chip.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#D1FAE5] text-[#0E6B3B] dark:bg-[#103529] dark:text-[#25D366]"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#202C33] dark:text-[#8696A0] dark:hover:bg-[#2A3942]"
                }`}
              >
                {chip.id === "random" && <Shuffle className="h-3.5 w-3.5" />}
                {chip.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setRoomMode("group_public");
              setCreateOpen(true);
            }}
            className="inline-flex h-7.5 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-[#202C33] dark:text-[#8696A0] dark:hover:bg-[#2A3942]"
            aria-label="Create group video room"
            title="New Group Call"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Minimized Call Banner */}
        {(activeRoom || isSearchingRandom) && isMinimized && (
          <div className="px-4 pb-3">
            <div
              onClick={restoreCall}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#00A884]/50 bg-[#111B21] px-4 py-3 text-white transition hover:brightness-110"
            >
              <div className="flex items-center gap-3">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#25D366]" />
                <div>
                  <p className="text-xs font-extrabold">
                    Call in progress: {activeRoom?.title || "Finding partner..."}
                  </p>
                  <p className="text-[11px] text-[#25D366]">Tap to return to call</p>
                </div>
              </div>
              <Maximize2 className="h-4 w-4 text-[#25D366]" />
            </div>
          </div>
        )}

        {/* Ringing Invites */}
        {effectiveInvites.map((inv) => (
          <div key={inv.id} className="px-4 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#00A884]/50 bg-[#111B21] p-3.5 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 animate-pulse items-center justify-center rounded-full bg-[#00A884]/25 text-[#25D366]">
                  <PhoneIncoming className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-extrabold">{inv.hostName}</p>
                  <p className="text-xs text-[#8696A0]">{inv.topic || inv.title}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void declineIncomingInvite(inv.id)}
                  className="rounded-full bg-[#EA0038] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() => void acceptIncomingInvite(inv.id, true)}
                  className="rounded-full bg-[#00A884] px-3.5 py-1.5 text-xs font-extrabold text-[#0B141A]"
                >
                  Answer
                </button>
              </div>
            </div>
          </div>
        ))}

        {banner && (
          <div className="px-4 pb-3">
            <StatusBanner
              tone="warning"
              message={banner}
              onDismiss={() => setBanner(null)}
            />
          </div>
        )}

        {/* Content List */}
        {loading && !students.length && !allGroupRooms.length ? (
          <div className="p-4">
            <LoadingSkeleton rows={5} />
          </div>
        ) : error ? (
          <div className="p-4">
            <ErrorCard message={error} onRetry={loadLobby} />
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/5">
            {/* Random Call Tab View (or quick highlight at top when Random Call chip selected) */}
            {activeFilter === "random" && (
              <div className="space-y-3 bg-emerald-50/60 p-4 dark:bg-[#111B21]">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00A884]/20 text-[#0E6B3B] dark:text-[#25D366]">
                      <Shuffle className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                        Random Video Match
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-[#8696A0]">
                        Matches you with an online student who is not in another call.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void startRandomCall(callPreferenceVideo, { keepWaiting: true })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-4 py-2 text-xs font-extrabold text-[#0B141A] shadow-sm transition hover:brightness-105"
                    >
                      <Shuffle className="h-3.5 w-3.5" /> Start Match
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Students List (Shown in All and Random Call chips) */}
            {(activeFilter === "all" || activeFilter === "random") && (
              <>
                {loadingStudents && students.length === 0 ? (
                  <div className="p-4">
                    <LoadingSkeleton rows={4} />
                  </div>
                ) : (activeFilter === "random" ? onlineFreeStudents : students).length ===
                  0 ? (
                  <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-[#8696A0]">
                    {activeFilter === "random"
                      ? "No free online students right now. Tap Start Match above to enter the waiting queue."
                      : "No students found."}
                  </div>
                ) : (
                  (activeFilter === "random" ? onlineFreeStudents : students).map(
                    (st) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-[#111B21]"
                      >
                        <button
                          type="button"
                          onClick={() => openDirectChat(st)}
                          className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                          aria-label={`Open chat with ${st.name}`}
                        >
                          <StudentAvatar
                            name={st.name}
                            photoUrl={st.photoUrl}
                            size="md"
                            online={st.isOnline}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-[15px] font-bold text-slate-900 dark:text-white">
                                {st.name}
                              </p>
                              <span
                                className={`shrink-0 text-[11px] font-semibold ${
                                  st.inCall
                                    ? "text-amber-500"
                                    : st.isOnline
                                      ? "text-[#0E6B3B] dark:text-[#25D366]"
                                      : "text-slate-400 dark:text-[#8696A0]"
                                }`}
                              >
                                {st.inCall ? "Busy" : st.isOnline ? "Online" : "Offline"}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#8696A0]">
                              <CheckCheck
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  st.isOnline ? "text-[#53BDEB]" : "text-slate-400"
                                }`}
                              />
                              <span className="truncate">
                                {st.badge || "Learner"} ·{" "}
                                {st.inCall
                                  ? "In another call"
                                  : st.isOnline
                                    ? "Free for speaking call"
                                    : "Tap to ring"}
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void startDirectCall(st.id, false)}
                            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
                            title={`Audio call ${st.name}`}
                            aria-label={`Audio call ${st.name}`}
                          >
                            <Phone className="h-4.5 w-4.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void startDirectCall(st.id, true)}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00A884]/15 text-[#0E6B3B] transition hover:bg-[#25D366] hover:text-[#0B141A] dark:bg-[#103529] dark:text-[#25D366]"
                            title={`Video call ${st.name}`}
                            aria-label={`Video call ${st.name}`}
                          >
                            <Video className="h-4.5 w-4.5" />
                          </button>
                        </div>
                      </div>
                    )
                  )
                )}
              </>
            )}

            {/* Group Rooms List (Shown in All and Groups chips) */}
            {(activeFilter === "all" || activeFilter === "groups") && (
              <>
                {allGroupRooms.length === 0 ? (
                  activeFilter === "groups" && (
                    <div className="space-y-3 px-4 py-12 text-center">
                      <p className="text-sm text-slate-500 dark:text-[#8696A0]">
                        No active group rooms right now.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRoomMode("group_public");
                            setCreateOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-4 py-2 text-xs font-extrabold text-[#0B141A]"
                        >
                          <Plus className="h-4 w-4" /> Host Group Room
                        </button>
                        <button
                          type="button"
                          onClick={() => setJoinCodeOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-200"
                        >
                          <KeyRound className="h-4 w-4" /> Join by Code
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  allGroupRooms.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-[#111B21]"
                    >
                      <button
                        type="button"
                        onClick={() => void joinRoom(r.id, callPreferenceVideo)}
                        className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#0E6B3B] dark:bg-[#103529] dark:text-[#25D366]">
                          {r.isPrivateRoom ? (
                            <Lock className="h-5 w-5" />
                          ) : (
                            <Users className="h-5 w-5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-[15px] font-bold text-slate-900 dark:text-white">
                              {r.title}
                            </p>
                            <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#25D366] px-1.5 text-[11px] font-extrabold text-[#0B141A]">
                              {r.participantCount}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-[#8696A0]">
                            Host: {r.hostName}
                            {r.isPrivateRoom && r.roomCode ? ` · Code ${r.roomCode}` : ""} ·{" "}
                            {r.topic}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void joinRoom(r.id, callPreferenceVideo)}
                        className="shrink-0 rounded-full bg-[#00A884] px-3.5 py-1.5 text-xs font-extrabold text-[#0B141A] transition hover:bg-[#25D366]"
                      >
                        Join
                      </button>
                    </div>
                  ))
                )}
              </>
            )}

            {/* Recent Direct & Random History inside All */}
            {activeFilter === "all" && directCalls.length > 0 && (
              <div className="px-4 py-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#8696A0]">
                  Recent Calls
                </p>
                <div className="space-y-1">
                  {directCalls.slice(0, 6).map((dc) => {
                    const canRejoin = dc.status === "active" || dc.status === "ringing";
                    return (
                      <div
                        key={dc.id}
                        className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-[#111B21]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {dc.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-[#8696A0]">
                            {dc.isRandom ? "Random Match" : "Direct"} · {dc.status} ·{" "}
                            {new Date(dc.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                        {canRejoin && (
                          <button
                            type="button"
                            onClick={() => void joinRoom(dc.id, callPreferenceVideo)}
                            className="shrink-0 rounded-full bg-[#25D366] px-3 py-1 text-xs font-extrabold text-[#0B141A]"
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
          </div>
        )}
      </div>

      {/* Single WhatsApp-style Green FAB ONLY (no AI floating icon above it) */}
      <button
        type="button"
        onClick={() => {
          setRoomMode("group_public");
          setCreateOpen(true);
        }}
        className="fixed bottom-24 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#25D366] text-[#0B141A] shadow-xl transition hover:scale-105 hover:brightness-105 lg:bottom-8 lg:right-8"
        aria-label="New video call"
        title="New Group Video Call"
      >
        <Plus className="h-6 w-6 stroke-[2.5]" />
      </button>

      {/* Create Room Modal */}
      <ModalWrapper
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Group Video Call"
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
                    ? "border-emerald-500 bg-emerald-50 text-[#0E6B3B] dark:bg-[#103529] dark:text-[#25D366]"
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
            className="w-full rounded-2xl bg-[#00A884] py-3 text-sm font-extrabold text-[#0B141A] hover:bg-[#25D366]"
          >
            Start {callPreferenceVideo ? "Video" : "Audio"} Room
          </button>

          <button
            type="button"
            onClick={() => {
              setCreateOpen(false);
              setJoinCodeOpen(true);
            }}
            className="w-full rounded-xl py-2 text-xs font-bold text-[#0E6B3B] hover:underline dark:text-[#25D366]"
          >
            Or join a private room with a code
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
            className="w-full rounded-2xl bg-[#00A884] py-3 text-sm font-extrabold text-[#0B141A] hover:bg-[#25D366]"
          >
            Join Private Room
          </button>
        </form>
      </ModalWrapper>
    </div>
  );
}
