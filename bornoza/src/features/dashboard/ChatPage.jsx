"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  Info,
  MessageSquare,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  Sparkles,
  Users,
  Video,
  X,
} from "lucide-react";
import { ChatRoomInfoModal } from "@/components/chat/ChatRoomInfoModal";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
  StudentAvatar,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { useCallSession } from "@/components/providers/CallSessionContext";
import { useDocumentVisible } from "@/hooks/useDocumentVisible";
import { apiRequest } from "@/lib/apiClient";
import { queryClient, queryKeys } from "@/lib/queryClient";

export function ChatPage() {
  const { backendUser, firebaseUser } = useAuth();
  const { startDirectCall: launchDirectCall } = useCallSession();
  const uid = firebaseUser?.uid || "anon";
  const isVisible = useDocumentVisible();

  const [urlReady, setUrlReady] = useState(false);
  const [initialRoomParam, setInitialRoomParam] = useState(null);
  const [banner, setBanner] = useState(null); // { tone: "error" | "success" | "warning" | "info", message: string }
  const [aiConfigured, setAiConfigured] = useState(true);
  const [correctingIds, setCorrectingIds] = useState(() => new Set());

  const [lobbyTab, setLobbyTab] = useState("group");
  const [activeRoom, setActiveRoom] = useState(null);
  const [roomMembers, setRoomMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  // Mobile responsive view: show lobby OR thread on <lg screens
  const [mobileView, setMobileView] = useState("lobby");

  const [text, setText] = useState("");
  const [autoCorrect, setAutoCorrect] = useState(true);
  const [replyTo, setReplyTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrDraft, setOcrDraft] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomDesc, setNewRoomDesc] = useState("");
  const [newRoomEmoji, setNewRoomEmoji] = useState("🦁");

  const [findOpen, setFindOpen] = useState(false);
  const [studentQuery, setStudentQuery] = useState("");
  const [students, setStudents] = useState([]);
  const [infoOpen, setInfoOpen] = useState(false);

  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const lastMessageIsoRef = useRef(undefined);
  const openRoomAbortRef = useRef(null);
  const handledRoomParamRef = useRef(null);
  const pollInFlightRef = useRef(false);
  const wasHiddenRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get("room");
      setInitialRoomParam(roomParam);
      if (roomParam) setMobileView("thread");
    }
    setUrlReady(true);
  }, []);

  useEffect(() => {
    return () => {
      openRoomAbortRef.current?.abort();
    };
  }, []);

  const roomsQuery = useQuery({
    queryKey: queryKeys.chatRooms(uid),
    queryFn: ({ signal }) => apiRequest("/api/chat/rooms", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    staleTime: 45_000,
  });

  const groupRooms = roomsQuery.data?.groupRooms ?? [];
  const directRooms = roomsQuery.data?.directRooms ?? [];
  const starterChips = roomsQuery.data?.starterChips ?? [];
  const loadingRooms = roomsQuery.isLoading;
  const error = roomsQuery.isError
    ? roomsQuery.error instanceof Error
      ? roomsQuery.error.message
      : "Could not load chat rooms."
    : null;

  const loadLobby = async (preserveActive = true) => {
    const res = await roomsQuery.refetch();
    const groups = res.data?.groupRooms || [];
    if (!preserveActive && groups[0]) {
      await openRoom(groups[0], false);
    }
  };

  const openRoom = async (room, focusMobile = true) => {
    openRoomAbortRef.current?.abort();
    const controller = new AbortController();
    openRoomAbortRef.current = controller;

    setActiveRoom(room);
    if (focusMobile) setMobileView("thread");
    setLoadingMsgs(true);
    setReplyTo(null);
    lastMessageIsoRef.current = undefined;
    try {
      if (!room.isMember && room.roomType === "group") {
        await apiRequest(`/api/chat/rooms/${room.id}/join`, {
          method: "POST",
          body: { action: "join" },
          signal: controller.signal,
        }).catch(() => {});
      }
      const res = await apiRequest(`/api/chat/rooms/${room.id}/messages?limit=60`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setActiveRoom(res.room);
      setRoomMembers(res.members || []);
      if (typeof res.aiConfigured === "boolean") setAiConfigured(res.aiConfigured);
      const loaded = res.messages || [];
      setMessages(loaded);
      lastMessageIsoRef.current = loaded[loaded.length - 1]?.createdAt;
      if (typeof window !== "undefined") {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set("room", res.room.id);
        window.history.replaceState(null, "", `${nextUrl.pathname}${nextUrl.search}`);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not load messages.",
      });
    } finally {
      if (openRoomAbortRef.current === controller) {
        setLoadingMsgs(false);
      }
    }
  };

  useEffect(() => {
    if (!urlReady || !roomsQuery.data) return;
    if (initialRoomParam && handledRoomParamRef.current !== initialRoomParam) {
      const target =
        groupRooms.find((r) => r.id === initialRoomParam) ||
        directRooms.find((r) => r.id === initialRoomParam);
      if (target) {
        handledRoomParamRef.current = initialRoomParam;
        setLobbyTab(target.roomType === "direct" ? "direct" : "group");
        void openRoom(target);
        return;
      }
    }
    if (!initialRoomParam && !activeRoom && groupRooms[0]) {
      void openRoom(groupRooms[0], false);
    }
  }, [urlReady, roomsQuery.data, initialRoomParam]);

  useEffect(() => {
    if (!activeRoom?.id) return;
    if (!isVisible) {
      wasHiddenRef.current = true;
      return;
    }

    const id = activeRoom.id;
    let cancelled = false;
    const controller = new AbortController();

    const pollOnce = () => {
      if (cancelled || pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      const lastIso = lastMessageIsoRef.current;
      const qs = lastIso ? `?after=${encodeURIComponent(lastIso)}&limit=50` : "?limit=50";
      apiRequest(`/api/chat/rooms/${id}/messages${qs}`, { signal: controller.signal })
        .then((res) => {
          if (cancelled) return;
          if (res.members) setRoomMembers(res.members);
          if (res.room) setActiveRoom(res.room);
          if (typeof res.aiConfigured === "boolean") setAiConfigured(res.aiConfigured);
          if (res.messages?.length) {
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              const fresh = res.messages.filter((m) => !seen.has(m.id));
              if (!fresh.length) return prev;
              const combined = [...prev, ...fresh];
              lastMessageIsoRef.current = combined[combined.length - 1]?.createdAt;
              return combined;
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          pollInFlightRef.current = false;
        });
    };

    if (wasHiddenRef.current) {
      wasHiddenRef.current = false;
      pollOnce();
    }

    const timer = window.setInterval(pollOnce, 4000);
    return () => {
      cancelled = true;
      pollInFlightRef.current = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [activeRoom?.id, isVisible]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeRoom || !text.trim() || sending) return;
    setSending(true);
    try {
      const res = await apiRequest(`/api/chat/rooms/${activeRoom.id}/messages`, {
        method: "POST",
        body: {
          text: text.trim(),
          replyToMessageId: replyTo?.id,
          autoCorrect,
        },
      });
      if (res.message) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === res.message.id)) return prev;
          lastMessageIsoRef.current = res.message.createdAt;
          return [...prev, res.message];
        });
      }
      setText("");
      setReplyTo(null);
      if (res.message?.aiCorrection?.status === "unavailable" && autoCorrect) {
        setBanner({
          tone: "warning",
          message:
            res.message.aiCorrection.explanationBn ||
            "Message sent, but AI grammar check was unavailable.",
        });
      }
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not send message.",
      });
    } finally {
      setSending(false);
    }
  };

  const handleCorrectMessage = async (msgId) => {
    if (correctingIds.has(msgId)) return;
    setCorrectingIds((prev) => new Set(prev).add(msgId));
    try {
      const res = await apiRequest(`/api/chat/messages/${msgId}/correct`, { method: "POST" });
      if (res.message) {
        setMessages((prev) => prev.map((m) => (m.id === msgId ? res.message : m)));
        const aiStatus = res.message.aiCorrection?.status;
        if (aiStatus === "corrected") {
          setBanner({ tone: "success", message: "AI grammar correction added!" });
        } else if (aiStatus === "correct") {
          setBanner({ tone: "success", message: "Natural English — no grammar mistakes found!" });
        } else if (aiStatus === "unavailable") {
          setBanner({
            tone: "error",
            message:
              res.message.aiCorrection?.explanationBn ||
              "AI grammar check is currently unavailable.",
          });
        } else {
          setBanner({
            tone: "warning",
            message: "AI grammar check is currently paused by the admin.",
          });
        }
      }
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "AI correction failed.",
      });
    } finally {
      setCorrectingIds((prev) => {
        const next = new Set(prev);
        next.delete(msgId);
        return next;
      });
    }
  };

  const processHandwritingFile = async (file) => {
    setOcrBusy(true);
    setBanner(null);
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          resolve(result.includes(",") ? result.split(",")[1] : result);
        };
        reader.onerror = () => reject(new Error("Could not read image."));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest("/api/chat/ocr", {
        method: "POST",
        body: { imageBase64: base64, mimeType: file.type || "image/jpeg" },
      });
      if (res.text?.trim()) {
        setOcrDraft(res.text.trim());
        setBanner({
          tone: "success",
          message: "Handwriting scanned! Review and insert it into chat below.",
        });
      } else {
        setBanner({
          tone: "warning",
          message: "No English handwriting text detected in image.",
        });
      }
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not scan handwriting.",
      });
    } finally {
      setOcrBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleOcrUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) processHandwritingFile(file);
  };

  const handleInputPaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          processHandwritingFile(blob);
          break;
        }
      }
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    try {
      const res = await apiRequest("/api/chat/rooms", {
        method: "POST",
        body: {
          name: newRoomName.trim(),
          description: newRoomDesc.trim(),
          avatarEmoji: newRoomEmoji,
        },
      });
      setCreateOpen(false);
      setNewRoomName("");
      setNewRoomDesc("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.chatRooms(uid) });
      await loadLobby();
      if (res.room) openRoom(res.room);
      setBanner({ tone: "success", message: "Study room created!" });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not create room.",
      });
    }
  };

  const handleLeaveGroupRoom = async () => {
    if (!activeRoom || activeRoom.roomType !== "group") return;
    try {
      await apiRequest(`/api/chat/rooms/${activeRoom.id}/join`, {
        method: "POST",
        body: { action: "leave" },
      });
      setInfoOpen(false);
      setActiveRoom(null);
      setMessages([]);
      setMobileView("lobby");
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", window.location.pathname);
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.chatRooms(uid) });
      await loadLobby(false);
      setBanner({ tone: "info", message: "Left study room." });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not leave room.",
      });
    }
  };

  useEffect(() => {
    if (!findOpen) return;
    const controller = new AbortController();
    const trimmed = studentQuery.trim();
    const delay = trimmed ? 250 : 0;
    const timer = window.setTimeout(() => {
      apiRequest(`/api/chat/students?search=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      })
        .then((res) => {
          if (!controller.signal.aborted) {
            setStudents(res.students || []);
          }
        })
        .catch(() => {});
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [findOpen, studentQuery]);

  const startDirectChat = async (peerUserId) => {
    try {
      const res = await apiRequest("/api/chat/rooms", {
        method: "POST",
        body: { roomType: "direct", peerUserId },
      });
      setFindOpen(false);
      setLobbyTab("direct");
      void queryClient.invalidateQueries({ queryKey: queryKeys.chatRooms(uid) });
      await loadLobby();
      if (res.room) openRoom(res.room);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not start direct chat.",
      });
    }
  };

  const startDirectCall = async (peerUserId, withVideo = true) => {
    setFindOpen(false);
    await launchDirectCall(peerUserId, withVideo);
  };

  const copyMessageText = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const shownRooms = lobbyTab === "group" ? groupRooms : directRooms;
  const directPeer =
    activeRoom?.roomType === "direct"
      ? roomMembers.find((m) => !backendUser?.id || m.id !== backendUser.id)
      : null;

  return (
    <div className="flex h-[calc(100vh-11rem)] flex-col gap-4 lg:h-[calc(100vh-7.5rem)] lg:flex-row">
      {/* Left Room Lobby */}
      <div
        className={`${
          mobileView === "thread" ? "hidden lg:flex" : "flex"
        } h-full w-full shrink-0 flex-col rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31] lg:w-80`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-4 dark:border-slate-800">
          <h1 className="font-display text-lg font-extrabold">Student Chat</h1>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setFindOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              title="Find Student"
              aria-label="Find Student"
            >
              <Users className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0E6B3B] text-white hover:bg-[#0B552F]"
              title="New Group Room"
              aria-label="New Group Room"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-2">
          <button
            type="button"
            onClick={() => setLobbyTab("group")}
            className={`rounded-xl py-2 text-xs font-bold ${
              lobbyTab === "group"
                ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                : "text-slate-500"
            }`}
          >
            Study Rooms ({groupRooms.length})
          </button>
          <button
            type="button"
            onClick={() => setLobbyTab("direct")}
            className={`rounded-xl py-2 text-xs font-bold ${
              lobbyTab === "direct"
                ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                : "text-slate-500"
            }`}
          >
            Direct ({directRooms.length})
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {loadingRooms ? (
            <LoadingSkeleton rows={3} />
          ) : error ? (
            <ErrorCard message={error} onRetry={() => loadLobby()} />
          ) : shownRooms.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500">
              No rooms yet. Tap + or Find Student!
            </p>
          ) : (
            shownRooms.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openRoom(r)}
                className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                  activeRoom?.id === r.id
                    ? "bg-[#E6F4EC] dark:bg-[#133A29]"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-lg dark:bg-slate-800">
                  {r.avatarEmoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {r.name}
                    </p>
                    <span className="shrink-0 text-[10px] font-bold text-emerald-600">
                      {r.onlineCount} online
                    </span>
                  </div>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {r.lastMessageText || r.description}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right Chat Thread */}
      <div
        className={`${
          mobileView === "lobby" ? "hidden lg:flex" : "flex"
        } h-full min-w-0 flex-1 flex-col rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]`}
      >
        {banner && (
          <div className="p-3 pb-0">
            <StatusBanner
              tone={banner.tone || "info"}
              message={banner.message}
              onDismiss={() => setBanner(null)}
            />
          </div>
        )}

        {!aiConfigured && activeRoom && (
          <div className="mx-3 mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            AI grammar &amp; handwriting tools are currently paused or unconfigured on the server. Chat messaging still works normally.
          </div>
        )}

        {activeRoom ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileView("lobby")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 lg:hidden dark:bg-slate-800 dark:text-slate-200"
                  aria-label="Back to rooms"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <span className="text-2xl">{activeRoom.avatarEmoji}</span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-extrabold">
                    {activeRoom.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {activeRoom.memberCount} members • {activeRoom.onlineCount} online now
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {directPeer && (
                  <>
                    <button
                      type="button"
                      onClick={() => startDirectCall(directPeer.id, false)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                      title="Audio Call"
                      aria-label="Audio Call"
                    >
                      <Phone className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startDirectCall(directPeer.id, true)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C3AED] text-white hover:bg-purple-700"
                      title="Video Call"
                      aria-label="Video Call"
                    >
                      <Video className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setInfoOpen(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                  title="Room Info & Members"
                  aria-label="Room Info"
                >
                  <Info className="h-4 w-4" />
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoCorrect}
                    onChange={(e) => setAutoCorrect(e.target.checked)}
                    className="accent-[#0E6B3B]"
                  />
                  AI Fix
                </label>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
              {loadingMsgs ? (
                <LoadingSkeleton rows={3} />
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
                  No messages yet. Say hello or tap a starter phrase below!
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.isMine ? "items-end" : "items-start"}`}
                  >
                    <span className="mb-1 text-[11px] font-bold text-slate-400">
                      {m.senderName} {m.senderBadge ? `• ${m.senderBadge}` : ""} •{" "}
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <div
                      className={`max-w-lg rounded-2xl px-4 py-2.5 text-sm ${
                        m.isMine
                          ? "rounded-br-sm bg-[#0E6B3B] text-white"
                          : "rounded-bl-sm bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                      }`}
                    >
                      {m.replyTo && (
                        <div className="mb-1.5 rounded-xl bg-black/10 px-2.5 py-1 text-[11px] opacity-85">
                          <span className="font-bold">{m.replyTo.senderName}: </span>
                          {m.replyTo.textPreview}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap">{m.text}</p>
                      {m.aiCorrection?.hasMistake && (
                        <div className="mt-2 rounded-xl bg-amber-50/95 p-2.5 text-[11px] text-slate-800">
                          {m.aiCorrection.tokens?.length ? (
                            <p className="flex flex-wrap gap-1 font-semibold leading-relaxed">
                              <span className="mr-0.5 font-bold text-emerald-700">✓</span>
                              {m.aiCorrection.tokens.map((tok, i) => (
                                <span
                                  key={i}
                                  className={
                                    tok.changed
                                      ? "rounded bg-emerald-200/80 px-1 font-extrabold text-emerald-950"
                                      : "text-slate-700"
                                  }
                                >
                                  {tok.text}
                                </span>
                              ))}
                            </p>
                          ) : (
                            <p className="font-bold text-emerald-700">
                              ✓ {m.aiCorrection.correctedText}
                            </p>
                          )}
                          {m.aiCorrection.explanationBn && (
                            <p className="mt-1 text-slate-600">{m.aiCorrection.explanationBn}</p>
                          )}
                        </div>
                      )}
                      {m.aiCorrection?.status === "correct" && (
                        <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-emerald-50/90 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                          <Check className="h-3 w-3" /> Natural English
                        </div>
                      )}
                      {m.aiCorrection?.status === "unavailable" && (
                        <div className="mt-2 rounded-xl bg-rose-50/95 px-2.5 py-1.5 text-[11px] font-medium text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                          {m.aiCorrection.explanationBn || "AI grammar check unavailable."}
                        </div>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-400">
                      <button
                        type="button"
                        onClick={() => setReplyTo(m)}
                        className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Reply className="h-3 w-3" /> Reply
                      </button>
                      <button
                        type="button"
                        onClick={() => copyMessageText(m)}
                        className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy
                          </>
                        )}
                      </button>
                      {(m.aiCorrection?.status === "none" || m.aiCorrection?.status === "unavailable") && (
                        <button
                          type="button"
                          disabled={correctingIds.has(m.id)}
                          onClick={() => handleCorrectMessage(m.id)}
                          className="inline-flex items-center gap-1 text-emerald-600 hover:underline disabled:opacity-50"
                        >
                          <Sparkles className="h-3 w-3" />
                          {correctingIds.has(m.id)
                            ? "Checking AI..."
                            : m.aiCorrection?.status === "unavailable"
                              ? "Retry AI Check"
                              : "Check Grammar"}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>

            {/* Starter Chips, OCR Review Bar & Reply Preview */}
            <div className="border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
              {ocrDraft !== null && (
                <div className="mb-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/30">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0E6B3B] dark:text-emerald-300">
                    <span>Scanned Handwriting Text (Edit before inserting):</span>
                    <button type="button" onClick={() => setOcrDraft(null)}>
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={ocrDraft}
                    onChange={(e) => setOcrDraft(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-emerald-200 bg-white p-2 text-xs dark:border-emerald-800 dark:bg-slate-900"
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOcrDraft(null)}
                      className="rounded-lg px-3 py-1 text-xs font-semibold text-slate-500"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setText((prev) => (prev ? `${prev} ${ocrDraft}` : ocrDraft));
                        setOcrDraft(null);
                      }}
                      className="rounded-lg bg-[#0E6B3B] px-3 py-1 text-xs font-bold text-white"
                    >
                      Insert into Chat
                    </button>
                  </div>
                </div>
              )}

              {replyTo && (
                <div className="mb-2 flex items-center justify-between rounded-xl bg-slate-100 px-3 py-1.5 text-xs dark:bg-slate-800">
                  <span className="truncate">
                    Replying to <strong>{replyTo.senderName}</strong>: {replyTo.text}
                  </span>
                  <button type="button" onClick={() => setReplyTo(null)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {starterChips.length > 0 && (
                <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
                  {starterChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setText((prev) => (prev ? `${prev} ${chip}` : `${chip} `))}
                      className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-emerald-50 hover:text-[#0E6B3B] dark:bg-slate-800 dark:text-slate-300"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSend} className="flex items-center gap-2 pb-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleOcrUpload}
                />
                <button
                  type="button"
                  disabled={ocrBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  title="Scan handwritten English notebook photo (OCR)"
                  aria-label="Scan handwriting image"
                >
                  <Camera className={`h-4 w-4 ${ocrBusy ? "animate-pulse" : ""}`} />
                </button>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onPaste={handleInputPaste}
                  placeholder="Write in English or paste notebook image..."
                  className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={!text.trim() || sending}
                  className="flex h-10 items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 text-xs font-bold text-white disabled:opacity-40"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <MessageSquare className="h-12 w-12 text-slate-300" />
            <p className="mt-2 font-display text-lg font-bold">Select a Study Room</p>
            <p className="text-xs text-slate-500">
              Join a group chat or find a student to practice daily English.
            </p>
          </div>
        )}
      </div>

      {/* Room Info Modal */}
      <ChatRoomInfoModal
        open={infoOpen}
        room={activeRoom}
        members={roomMembers}
        currentUserId={backendUser?.id}
        onClose={() => setInfoOpen(false)}
        onLeaveGroup={handleLeaveGroupRoom}
        onVideoCallMember={(memberUid) => startDirectCall(memberUid, true)}
      />

      {/* Create Room Modal */}
      <ModalWrapper
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Study Room"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateRoom} className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={newRoomEmoji}
              onChange={(e) => setNewRoomEmoji(e.target.value)}
              maxLength={4}
              className="w-16 rounded-xl border border-slate-200 px-3 py-2 text-center text-lg dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="text"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="Room name (e.g. IELTS Speaking Club)"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <textarea
            value={newRoomDesc}
            onChange={(e) => setNewRoomDesc(e.target.value)}
            placeholder="Topic or description..."
            rows={3}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            className="w-full rounded-2xl bg-[#0E6B3B] py-3 text-sm font-bold text-white"
          >
            Create Room
          </button>
        </form>
      </ModalWrapper>

      {/* Find Student Modal */}
      <ModalWrapper
        open={findOpen}
        onClose={() => setFindOpen(false)}
        title="Find Practice Partner"
        maxWidth="max-w-md"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={studentQuery}
              onChange={(e) => setStudentQuery(e.target.value)}
              placeholder="Search students by name..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto">
            {students.map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between rounded-2xl border border-slate-100 p-3 dark:border-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  <StudentAvatar name={st.name} size="sm" />
                  <div>
                    <p className="text-sm font-bold">{st.name}</p>
                    <p className="text-[11px] text-slate-500">{st.badge}</p>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => startDirectChat(st.id)}
                    className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => startDirectCall(st.id, false)}
                    className="rounded-xl bg-slate-100 p-1.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    title="Audio Call"
                  >
                    <Phone className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startDirectCall(st.id, true)}
                    className="rounded-xl bg-purple-50 p-1.5 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                    title="Video Call"
                  >
                    <Video className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </ModalWrapper>
    </div>
  );
}
