"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCheck,
  Clock,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Reply,
  RotateCcw,
  SendHorizontal,
  Video,
  X,
} from "lucide-react";
import { StudentAvatar } from "@/components/common/UiPrimitives";
import {
  ClickableWordsText,
  WordLookupModal,
  useWordLookup,
} from "@/components/common/WordLookupModal";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import {
  containsBlockedLink,
  formatCallDurationShort,
  validateDirectTextMessage,
} from "@/lib/chatTextValidation";

// Subtle WhatsApp-inspired doodle wallpaper encoded inline (zero network fetches)
const WALLPAPER_DARK_STYLE = {
  backgroundColor: "#0B141A",
  backgroundImage:
    'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'120\' height=\'120\' viewBox=\'0 0 120 120\' fill=\'none\' stroke=\'%23ffffff\' stroke-opacity=\'0.045\' stroke-width=\'1.4\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M18 22h18a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H26l-6 5v-5h-2a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4z\'/%3E%3Ccircle cx=\'84\' cy=\'28\' r=\'10\'/%3E%3Cpath d=\'M79 30s2 3 5 3 5-3 5-3\'/%3E%3Cpath d=\'M22 86l8-16 8 16H22z\'/%3E%3Cpath d=\'M68 78h22v16H68z\'/%3E%3Cpath d=\'M68 82l11 7 11-7\'/%3E%3Cpath d=\'M48 56c3-4 9-4 12 0 3-4 9-4 12 0 0 6-12 12-12 12S48 62 48 56z\'/%3E%3Ccircle cx=\'20\' cy=\'58\' r=\'4\'/%3E%3Ccircle cx=\'104\' cy=\'62\' r=\'3\'/%3E%3Ccircle cx=\'102\' cy=\'104\' r=\'5\'/%3E%3Cpath d=\'M46 102l6 6 10-10\'/%3E%3C/svg%3E")',
  backgroundSize: "140px 140px",
};

const WALLPAPER_LIGHT_STYLE = {
  backgroundColor: "#EFEAE2",
  backgroundImage:
    'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'120\' height=\'120\' viewBox=\'0 0 120 120\' fill=\'none\' stroke=\'%23111827\' stroke-opacity=\'0.045\' stroke-width=\'1.4\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M18 22h18a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H26l-6 5v-5h-2a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4z\'/%3E%3Ccircle cx=\'84\' cy=\'28\' r=\'10\'/%3E%3Cpath d=\'M79 30s2 3 5 3 5-3 5-3\'/%3E%3Cpath d=\'M22 86l8-16 8 16H22z\'/%3E%3Cpath d=\'M68 78h22v16H68z\'/%3E%3Cpath d=\'M68 82l11 7 11-7\'/%3E%3Cpath d=\'M48 56c3-4 9-4 12 0 3-4 9-4 12 0 0 6-12 12-12 12S48 62 48 56z\'/%3E%3Ccircle cx=\'20\' cy=\'58\' r=\'4\'/%3E%3Ccircle cx=\'104\' cy=\'62\' r=\'3\'/%3E%3Ccircle cx=\'102\' cy=\'104\' r=\'5\'/%3E%3Cpath d=\'M46 102l6 6 10-10\'/%3E%3C/svg%3E")',
  backgroundSize: "140px 140px",
};

function formatMessageTime(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatDayLabel(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const now = new Date();
  const todayKey = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dt.toDateString() === todayKey) return "Today";
  if (dt.toDateString() === yesterday.toDateString()) return "Yesterday";
  return dt.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

function formatPeerPresence(peer) {
  if (!peer) return "";
  if (peer.inCall) return "In a call";
  if (peer.isOnline) return "Online";
  if (peer.lastActiveAt) {
    const dt = new Date(peer.lastActiveAt);
    if (!Number.isNaN(dt.getTime())) {
      const now = new Date();
      const timeStr = dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      if (dt.toDateString() === now.toDateString()) {
        return `last seen today at ${timeStr}`;
      }
      const dateStr = dt.toLocaleDateString([], { day: "numeric", month: "short" });
      return `last seen ${dateStr} at ${timeStr}`;
    }
  }
  return peer.badge || "Offline";
}

function useIsDarkMode() {
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const sync = () => setIsDark(document.documentElement.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return isDark;
}

export function DirectChatStage({
  peer: initialPeer,
  onBack,
  onStartAudioCall,
  onStartVideoCall,
}) {
  const isDark = useIsDarkMode();
  const { firebaseUser } = useAuth();
  const [roomId, setRoomId] = useState(null);
  const [peer, setPeer] = useState(initialPeer);
  const [messages, setMessages] = useState([]);
  const [callEvents, setCallEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [translations, setTranslations] = useState({});
  const {
    lookupWord,
    lookupLoading,
    savingWord,
    saveFeedback,
    handleWordClick,
    closeLookup,
    handleSaveWordToBookmark,
  } = useWordLookup({ uid: firebaseUser?.uid || "anon" });

  const listEndRef = useRef(null);
  const inputRef = useRef(null);
  const lastMsgIsoRef = useRef(null);
  const localSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const recognitionRef = useRef(null);
  const speechBaseDraftRef = useRef("");

  useEffect(() => {
    mountedRef.current = true;
    if (typeof window !== "undefined") {
      setSpeechSupported(Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
    }
    return () => {
      mountedRef.current = false;
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // ignore cleanup abort errors
      }
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    setPeer(initialPeer);
  }, [initialPeer]);

  const scrollToBottom = useCallback((behavior = "smooth") => {
    requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior, block: "end" });
    });
  }, []);

  // Open or create the 1-on-1 direct room and load initial messages + call history
  useEffect(() => {
    if (!initialPeer?.id) return undefined;
    let cancelled = false;

    async function initRoom() {
      setLoading(true);
      setError(null);
      setMessages([]);
      setCallEvents([]);
      lastMsgIsoRef.current = null;
      try {
        const roomRes = await apiRequest("/api/chat/rooms", {
          method: "POST",
          body: { roomType: "direct", peerUserId: initialPeer.id },
        });
        const nextRoomId = roomRes?.room?.id;
        if (!nextRoomId) throw new Error("Could not open chat room.");
        if (cancelled || !mountedRef.current) return;
        setRoomId(nextRoomId);

        const data = await apiRequest(`/api/chat/rooms/${nextRoomId}/messages?limit=60`);
        if (cancelled || !mountedRef.current) return;
        const msgs = Array.isArray(data?.messages) ? data.messages : [];
        setMessages(msgs);
        setCallEvents(Array.isArray(data?.callEvents) ? data.callEvents : []);
        if (data?.peer) setPeer((prev) => ({ ...prev, ...data.peer }));
        if (msgs.length > 0) {
          lastMsgIsoRef.current = msgs[msgs.length - 1].createdAt;
        }
        scrollToBottom("auto");
      } catch (err) {
        if (!cancelled && mountedRef.current) {
          setError(err instanceof Error ? err.message : "Could not load conversation.");
        }
      } finally {
        if (!cancelled && mountedRef.current) {
          setLoading(false);
        }
      }
    }

    void initRoom();
    return () => {
      cancelled = true;
    };
  }, [initialPeer?.id, scrollToBottom]);

  // Lightweight incremental polling while the chat screen is open and tab is visible
  useEffect(() => {
    if (!roomId) return undefined;
    let stopped = false;

    const poll = async () => {
      if (stopped || typeof document === "undefined" || document.visibilityState !== "visible") {
        return;
      }
      try {
        const qs = lastMsgIsoRef.current
          ? `?after=${encodeURIComponent(lastMsgIsoRef.current)}&limit=50`
          : "?limit=60";
        const data = await apiRequest(`/api/chat/rooms/${roomId}/messages${qs}`);
        if (stopped || !mountedRef.current) return;
        if (data?.peer) {
          setPeer((prev) => ({ ...prev, ...data.peer }));
        }
        const incoming = Array.isArray(data?.messages) ? data.messages : [];
        if (incoming.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const fresh = incoming.filter((m) => !seen.has(m.id));
            if (fresh.length === 0) return prev;
            lastMsgIsoRef.current = fresh[fresh.length - 1].createdAt;
            return [...prev, ...fresh];
          });
          scrollToBottom("smooth");
        }
      } catch {
        // Silent retry on next poll interval
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 4000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [roomId, scrollToBottom]);

  const refreshCallEvents = useCallback(async () => {
    if (!roomId) return;
    try {
      const data = await apiRequest(`/api/chat/rooms/${roomId}/messages?limit=60`);
      if (!mountedRef.current) return;
      if (Array.isArray(data?.callEvents)) {
        setCallEvents(data.callEvents);
        scrollToBottom("smooth");
      }
      if (data?.peer) setPeer((prev) => ({ ...prev, ...data.peer }));
    } catch {
      // silent retry on next poll/load
    }
  }, [roomId, scrollToBottom]);

  const handleToggleTranslate = useCallback(
    async (msg) => {
      if (!msg?.id || !msg?.text) return;
      const existing = translations[msg.id];
      if (existing?.loading) return;
      if (existing?.text) {
        setTranslations((prev) => ({
          ...prev,
          [msg.id]: { ...prev[msg.id], open: !prev[msg.id].open, error: null },
        }));
        return;
      }
      setTranslations((prev) => ({
        ...prev,
        [msg.id]: { text: "", open: true, loading: true, error: null },
      }));
      try {
        const res = await apiRequest("/api/chat/translate", {
          method: "POST",
          body: { text: msg.text },
        });
        if (!mountedRef.current) return;
        const translatedText = String(res?.translatedText || "").trim();
        if (!translatedText) {
          throw new Error("Translation unavailable.");
        }
        setTranslations((prev) => ({
          ...prev,
          [msg.id]: {
            text: translatedText,
            open: true,
            loading: false,
            error: null,
          },
        }));
      } catch (err) {
        if (!mountedRef.current) return;
        setTranslations((prev) => ({
          ...prev,
          [msg.id]: {
            text: "",
            open: true,
            loading: false,
            error: err instanceof Error ? err.message : "Could not translate.",
          },
        }));
      }
    },
    [translations]
  );

  const handleCallTrigger = useCallback(
    async (starter) => {
      if (!starter || !peer?.id) return;
      const started = await starter(peer.id);
      if (started === false) {
        window.setTimeout(() => {
          void refreshCallEvents();
        }, 300);
      }
    },
    [peer?.id, refreshCallEvents]
  );

  const draftHasLink = useMemo(() => containsBlockedLink(draft), [draft]);

  const resizeComposer = useCallback((el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, []);

  const timelineItems = useMemo(() => {
    const combined = [
      ...messages.map((m) => ({
        kind: "message",
        key: `msg-${m.id}`,
        createdAt: m.createdAt,
        groupKey: m.isMine ? "me" : `peer-${m.senderId || "other"}`,
        data: m,
      })),
      ...callEvents.map((c) => ({
        kind: "call",
        key: `call-${c.id}`,
        createdAt: c.createdAt,
        groupKey: c.isOutgoing ? "me-call" : "peer-call",
        data: c,
      })),
    ];
    combined.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const rows = [];
    let lastDay = "";
    let prevGroupKey = "";
    for (const item of combined) {
      const dayLabel = formatDayLabel(item.createdAt);
      if (dayLabel && dayLabel !== lastDay) {
        rows.push({ kind: "date", key: `date-${dayLabel}-${item.key}`, label: dayLabel });
        lastDay = dayLabel;
        prevGroupKey = "";
      }
      const isFirstInGroup = item.groupKey !== prevGroupKey;
      rows.push({ ...item, isFirstInGroup });
      prevGroupKey = item.groupKey;
    }
    return rows;
  }, [messages, callEvents]);

  const dispatchMessage = useCallback(
    async ({ localId, text, replySnapshot }) => {
      if (!roomId) return;
      try {
        const res = await apiRequest(`/api/chat/rooms/${roomId}/messages`, {
          method: "POST",
          body: {
            text,
            ...(replySnapshot?.messageId ? { replyToMessageId: replySnapshot.messageId } : {}),
          },
        });
        const created = res?.message;
        if (!mountedRef.current) return;
        if (created) {
          lastMsgIsoRef.current = created.createdAt;
          setMessages((prev) => {
            const withoutDup = prev.filter((m) => m.id !== created.id);
            const idx = withoutDup.findIndex((m) => m.id === localId);
            if (idx >= 0) {
              const next = [...withoutDup];
              next[idx] = { ...created, deliveryStatus: "sent" };
              return next;
            }
            return [...withoutDup, { ...created, deliveryStatus: "sent" }];
          });
        } else {
          setMessages((prev) =>
            prev.map((m) => (m.id === localId ? { ...m, deliveryStatus: "sent" } : m))
          );
        }
      } catch (err) {
        if (!mountedRef.current) return;
        const msg = err instanceof Error ? err.message : "Could not send message.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === localId ? { ...m, deliveryStatus: "failed", sendError: msg } : m
          )
        );
      }
    },
    [roomId]
  );

  const stopVoiceInput = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mountedRef.current) {
      setIsListening(false);
    }
  }, []);

  const hideSoftKeyboard = useCallback(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.blur();
    }
    if (typeof document !== "undefined") {
      const active = document.activeElement;
      if (active && typeof active.blur === "function" && active !== document.body) {
        active.blur();
      }
    }
  }, []);

  const toggleVoiceInput = useCallback(() => {
    if (isListening) {
      stopVoiceInput();
      return;
    }
    if (typeof window === "undefined") return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSendError("Voice typing is not supported in this browser. Try Chrome or Edge.");
      return;
    }
    setSendError(null);
    speechBaseDraftRef.current = draft.trim();
    try {
      const recognition = new SpeechRec();
      recognition.lang = "en-US";
      recognition.interimResults = true;
      recognition.continuous = true;
      recognition.maxAlternatives = 1;

      let accumulatedFinal = "";

      recognition.onstart = () => {
        if (mountedRef.current) setIsListening(true);
      };
      recognition.onresult = (event) => {
        if (!mountedRef.current) return;
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = String(result?.[0]?.transcript || "").trim();
          if (!text) continue;
          if (result.isFinal) {
            accumulatedFinal = `${accumulatedFinal} ${text}`.trim();
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }
        const combined = [speechBaseDraftRef.current, accumulatedFinal, interim]
          .filter(Boolean)
          .join(" ")
          .slice(0, 1000);
        setDraft(combined);
        requestAnimationFrame(() => resizeComposer(inputRef.current));
      };
      recognition.onerror = (event) => {
        if (!mountedRef.current) return;
        const code = event?.error;
        if (code === "not-allowed" || code === "service-not-allowed") {
          setSendError("Microphone permission denied. Allow mic access to use voice typing.");
        } else if (code === "no-speech") {
          setSendError("No speech detected. Tap the mic and try again.");
        } else if (code && code !== "aborted") {
          setSendError("Could not capture speech. Please try again.");
        }
        setIsListening(false);
        recognitionRef.current = null;
      };
      recognition.onend = () => {
        if (mountedRef.current) {
          setIsListening(false);
        }
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
      setSendError("Could not start voice typing on this device.");
    }
  }, [draft, isListening, resizeComposer, stopVoiceInput]);

  const handleSend = (e) => {
    if (e) e.preventDefault();
    if (!roomId) return;
    setSendError(null);
    stopVoiceInput();

    const validation = validateDirectTextMessage(draft);
    if (!validation.ok) {
      setSendError(validation.message);
      return;
    }

    const localId = `tmp-${Date.now()}-${++localSeqRef.current}`;
    const replySnapshot = replyTo?.id
      ? {
          messageId: replyTo.id,
          senderName: replyTo.isMine ? "You" : replyTo.senderName,
          textPreview: String(replyTo.text || "").slice(0, 140),
        }
      : null;

    const optimisticMessage = {
      id: localId,
      roomId,
      senderId: "me",
      senderName: "You",
      isMine: true,
      text: validation.text,
      replyTo: replySnapshot,
      createdAt: new Date().toISOString(),
      deliveryStatus: "sending",
      sendError: null,
    };

    // Immediately show message in chat, reset composer & dismiss mobile keyboard
    setMessages((prev) => [...prev, optimisticMessage]);
    setDraft("");
    setReplyTo(null);
    hideSoftKeyboard();
    scrollToBottom("smooth");

    void dispatchMessage({
      localId,
      text: validation.text,
      replySnapshot,
    });
  };

  const handleRetryMessage = (failedMsg) => {
    if (!roomId || !failedMsg?.id) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === failedMsg.id ? { ...m, deliveryStatus: "sending", sendError: null } : m
      )
    );
    void dispatchMessage({
      localId: failedMsg.id,
      text: failedMsg.text,
      replySnapshot: failedMsg.replyTo,
    });
  };

  const handleRemoveFailed = (failedId) => {
    setMessages((prev) => prev.filter((m) => m.id !== failedId));
  };

  const handleComposerKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent?.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const canSend = Boolean(roomId && draft.trim() && !draftHasLink);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex h-[calc(100dvh-4.1rem)] min-h-[420px] flex-col overflow-hidden rounded-none border-0 bg-white shadow-none sm:h-[calc(100dvh-6.25rem)] sm:max-h-[860px] sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-sm lg:h-[calc(100dvh-2.25rem)] dark:border-white/10 dark:bg-[#0B141A]">
        {/* WhatsApp-style Top Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-2.5 py-2.5 dark:border-white/10 dark:bg-[#1F2C34]">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <button
              type="button"
              onClick={onBack}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10"
              aria-label="Back to Bornoza Talk"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <StudentAvatar
              name={peer?.name || "Student"}
              photoUrl={peer?.photoUrl}
              size="sm"
              online={Boolean(peer?.isOnline)}
            />

            <div className="ml-1.5 min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold leading-tight text-slate-900 dark:text-white">
                {peer?.name || "Student"}
              </p>
              <p
                className={`truncate text-xs leading-tight ${
                  peer?.isOnline
                    ? "font-medium text-[#0E6B3B] dark:text-[#25D366]"
                    : "text-slate-500 dark:text-[#8696A0]"
                }`}
              >
                {formatPeerPresence(peer)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => void handleCallTrigger(onStartVideoCall)}
              className="flex h-12 w-12 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10"
              aria-label={`Video call ${peer?.name || "student"}`}
              title="Video call"
            >
              <Video className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => void handleCallTrigger(onStartAudioCall)}
              className="flex h-12 w-12 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10"
              aria-label={`Voice call ${peer?.name || "student"}`}
              title="Voice call"
            >
              <Phone className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Scrollable WhatsApp Doodle Chat Area */}
        <div
          style={isDark ? WALLPAPER_DARK_STYLE : WALLPAPER_LIGHT_STYLE}
          className="flex-1 overflow-y-auto px-3 py-3 sm:px-4"
        >
          {loading ? (
            <div className="flex h-full items-center justify-center">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs dark:bg-[#1F2C34] dark:text-slate-200">
                <Loader2 className="h-4 w-4 animate-spin text-[#00A884]" />
                Loading messages...
              </div>
            </div>
          ) : error ? (
            <div className="flex h-full items-center justify-center px-4">
              <div className="rounded-2xl bg-white/95 px-5 py-4 text-center shadow-sm dark:bg-[#1F2C34]">
                <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
                <button
                  type="button"
                  onClick={onBack}
                  className="mt-3 rounded-full bg-[#00A884] px-4 py-2 text-xs font-bold text-[#0B141A]"
                >
                  Back to Bornoza Talk
                </button>
              </div>
            </div>
          ) : timelineItems.length === 0 ? (
            <div className="flex h-full items-center justify-center px-4">
              <div className="max-w-xs rounded-2xl bg-white/90 px-4 py-3 text-center text-xs leading-relaxed text-slate-600 shadow-xs dark:bg-[#1F2C34]/95 dark:text-[#A9B8C2]">
                Start chatting with <span className="font-bold text-slate-900 dark:text-white">{peer?.name}</span> in English.
                <br />
                Plain text only — links are not allowed.
              </div>
            </div>
          ) : (
            timelineItems.map((row) => {
              if (row.kind === "date") {
                return (
                  <div key={row.key} className="my-2.5 flex justify-center">
                    <span className="rounded-xl bg-white/90 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-2xs dark:bg-[#182229] dark:text-[#8696A0]">
                      {row.label}
                    </span>
                  </div>
                );
              }

              const spacingClass = row.isFirstInGroup ? "mt-2.5" : "mt-1";

              if (row.kind === "call") {
                const call = row.data;
                const isMissed =
                  call.status === "missed" || call.status === "declined" || (!call.everConnected && call.status === "ended");
                const durationLabel = formatCallDurationShort(call.connectedSeconds);
                const callTitle = call.isVideo ? "Video call" : "Voice call";
                const callSubtitle = isMissed
                  ? call.status === "declined"
                    ? "Declined"
                    : call.isOutgoing
                      ? "No answer"
                      : "Missed"
                  : call.status === "active" || call.status === "ringing"
                    ? "In progress"
                    : durationLabel || "Connected";

                return (
                  <div
                    key={row.key}
                    className={`flex ${spacingClass} ${call.isOutgoing ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`relative flex min-w-[200px] max-w-[82%] items-center gap-3 rounded-2xl px-3.5 py-2.5 shadow-2xs ${
                        call.isOutgoing
                          ? `${row.isFirstInGroup ? "rounded-tr-none" : ""} bg-[#D9FDD3] text-slate-900 dark:bg-[#005C4B] dark:text-white`
                          : `${row.isFirstInGroup ? "rounded-tl-none" : ""} bg-white text-slate-900 dark:bg-[#202C33] dark:text-white`
                      }`}
                    >
                      {row.isFirstInGroup && (
                        <svg
                          viewBox="0 0 8 13"
                          width="8"
                          height="13"
                          aria-hidden="true"
                          className={`pointer-events-none absolute top-0 ${
                            call.isOutgoing
                              ? "-right-[7px] text-[#D9FDD3] dark:text-[#005C4B]"
                              : "-left-[7px] scale-x-[-1] text-white dark:text-[#202C33]"
                          }`}
                        >
                          <path
                            fill="currentColor"
                            d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z"
                          />
                        </svg>
                      )}
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                          isMissed
                            ? "bg-rose-500/15 text-rose-500 dark:bg-rose-400/20 dark:text-rose-300"
                            : "bg-black/10 text-[#0E6B3B] dark:bg-white/10 dark:text-emerald-200"
                        }`}
                      >
                        {isMissed ? (
                          <PhoneMissed className="h-4.5 w-4.5" />
                        ) : call.isOutgoing ? (
                          <PhoneOutgoing className="h-4.5 w-4.5" />
                        ) : (
                          <PhoneIncoming className="h-4.5 w-4.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold leading-tight">{callTitle}</p>
                        <div className="mt-0.5 flex items-center justify-between gap-3">
                          <span
                            className={`text-xs ${
                              isMissed
                                ? "text-rose-600 dark:text-rose-300"
                                : "text-slate-600 dark:text-emerald-100/80"
                            }`}
                          >
                            {callSubtitle}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-white/65">
                            {formatMessageTime(call.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              const msg = row.data;
              const isSending = msg.deliveryStatus === "sending";
              const isFailed = msg.deliveryStatus === "failed";
              const tr = translations[msg.id];
              const isTrOpen = Boolean(tr?.open);
              const isTrLoading = Boolean(tr?.loading);
              return (
                <div key={row.key} className={spacingClass}>
                  <div
                    className={`group flex items-end gap-1 ${
                      msg.isMine ? "justify-end" : "justify-start"
                    }`}
                  >
                    {msg.isMine && !isSending && !isFailed && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo(msg);
                            inputRef.current?.focus();
                          }}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 opacity-0 transition hover:bg-black/10 group-hover:opacity-100 focus:opacity-100 dark:text-slate-300 dark:hover:bg-white/10"
                          aria-label="Reply to message"
                        >
                          <Reply className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleTranslate(msg)}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition hover:bg-black/10 dark:hover:bg-white/10 ${
                            isTrOpen
                              ? "bg-[#00A884]/15 text-[#0E6B3B] dark:text-[#25D366]"
                              : "text-slate-500 dark:text-[#8696A0]"
                          }`}
                          aria-label={isTrOpen ? "Hide Bangla translation" : "Translate to Bangla"}
                          aria-pressed={isTrOpen}
                          title={isTrOpen ? "Hide Bangla translation" : "Translate to Bangla"}
                        >
                          {isTrLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00A884]" />
                          ) : (
                            <Languages className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    )}

                    <div
                      className={`relative max-w-[80%] rounded-2xl px-3 py-1.5 shadow-2xs ${
                        msg.isMine
                          ? `${row.isFirstInGroup ? "rounded-tr-none" : ""} bg-[#D9FDD3] text-slate-900 dark:bg-[#005C4B] dark:text-[#E9EDEF]`
                          : `${row.isFirstInGroup ? "rounded-tl-none" : ""} bg-white text-slate-900 dark:bg-[#202C33] dark:text-[#E9EDEF]`
                      } ${isFailed ? "ring-1 ring-rose-400/70" : ""}`}
                    >
                      {row.isFirstInGroup && (
                        <svg
                          viewBox="0 0 8 13"
                          width="8"
                          height="13"
                          aria-hidden="true"
                          className={`pointer-events-none absolute top-0 ${
                            msg.isMine
                              ? "-right-[7px] text-[#D9FDD3] dark:text-[#005C4B]"
                              : "-left-[7px] scale-x-[-1] text-white dark:text-[#202C33]"
                          }`}
                        >
                          <path
                            fill="currentColor"
                            d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z"
                          />
                        </svg>
                      )}

                      {msg.replyTo?.messageId && (
                        <div className="mb-1 rounded-lg border-l-4 border-[#00A884] bg-black/5 px-2.5 py-1 text-xs dark:bg-black/25">
                          <p className="font-bold text-[#0E6B3B] dark:text-[#25D366]">
                            {msg.replyTo.senderName}
                          </p>
                          <p className="line-clamp-1 text-slate-600 dark:text-white/75">
                            {msg.replyTo.textPreview}
                          </p>
                        </div>
                      )}

                      <div className="flow-root whitespace-pre-wrap break-words text-[14.5px] leading-[1.38]">
                        <span>
                          <ClickableWordsText text={msg.text} onWordClick={handleWordClick} />
                        </span>
                        <span
                          className="float-right ml-2.5 mt-1.5 inline-flex items-center gap-1 whitespace-nowrap text-[10px] leading-none text-slate-500 dark:text-white/65"
                          aria-label={
                            isSending
                              ? "Sending"
                              : isFailed
                                ? "Failed to send"
                                : "Sent"
                          }
                        >
                          <span>{formatMessageTime(msg.createdAt)}</span>
                          {msg.isMine && (
                            <span className="inline-flex items-center">
                              {isSending ? (
                                <Clock
                                  className="h-3 w-3 text-slate-500 dark:text-white/60"
                                  aria-hidden="true"
                                />
                              ) : isFailed ? (
                                <AlertCircle
                                  className="h-3.5 w-3.5 text-rose-500 dark:text-rose-300"
                                  aria-hidden="true"
                                />
                              ) : (
                                <CheckCheck
                                  className="h-3.5 w-3.5 text-[#53BDEB]"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                          )}
                        </span>
                      </div>

                      {isTrOpen && (
                        <div
                          className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-[13px] leading-snug ${
                            msg.isMine
                              ? "bg-black/10 text-slate-900 dark:bg-black/25 dark:text-emerald-50"
                              : "bg-teal-50 text-teal-950 dark:bg-[#102A22] dark:text-emerald-100"
                          }`}
                        >
                          <p
                            className={`text-[10px] font-bold uppercase tracking-wide ${
                              msg.isMine
                                ? "text-[#0E6B3B] dark:text-emerald-300"
                                : "text-[#0F766E] dark:text-[#34D399]"
                            }`}
                          >
                            বাংলা
                          </p>
                          {isTrLoading ? (
                            <p className="opacity-80">অনুবাদ হচ্ছে...</p>
                          ) : tr?.error ? (
                            <p className="text-rose-600 dark:text-rose-300">{tr.error}</p>
                          ) : (
                            <p>{tr?.text}</p>
                          )}
                        </div>
                      )}
                    </div>

                    {!msg.isMine && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleTranslate(msg)}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition hover:bg-black/10 dark:hover:bg-white/10 ${
                            isTrOpen
                              ? "bg-[#00A884]/15 text-[#0E6B3B] dark:text-[#25D366]"
                              : "text-slate-500 dark:text-[#8696A0]"
                          }`}
                          aria-label={isTrOpen ? "Hide Bangla translation" : "Translate to Bangla"}
                          aria-pressed={isTrOpen}
                          title={isTrOpen ? "Hide Bangla translation" : "Translate to Bangla"}
                        >
                          {isTrLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00A884]" />
                          ) : (
                            <Languages className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo(msg);
                            inputRef.current?.focus();
                          }}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 opacity-0 transition hover:bg-black/10 group-hover:opacity-100 focus:opacity-100 dark:text-slate-300 dark:hover:bg-white/10"
                          aria-label="Reply to message"
                        >
                          <Reply className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isFailed && (
                    <div className="mt-1 flex items-center justify-end gap-2 pr-1 text-[11px] font-medium text-rose-600 dark:text-rose-300">
                      <span className="truncate">{msg.sendError || "Not sent"}</span>
                      <button
                        type="button"
                        onClick={() => handleRetryMessage(msg)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 font-bold text-rose-700 hover:bg-rose-500/25 dark:text-rose-200"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveFailed(msg.id)}
                        className="shrink-0 text-slate-500 hover:underline dark:text-slate-400"
                        aria-label="Delete failed message"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Bottom WhatsApp-Style Text-Only Composer Bar (No links, no files, no camera, no mic) */}
        <div
          style={isDark ? WALLPAPER_DARK_STYLE : WALLPAPER_LIGHT_STYLE}
          className="shrink-0 px-2 pb-2 pt-1.5"
        >
          {replyTo && (
            <div className="mb-1.5 flex items-center justify-between gap-2 rounded-2xl border-l-4 border-[#00A884] bg-white px-3 py-2 text-xs shadow-sm dark:bg-[#202C33]">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-[#0E6B3B] dark:text-[#25D366]">
                  {replyTo.isMine ? "You" : replyTo.senderName}
                </p>
                <p className="truncate text-slate-600 dark:text-slate-300">{replyTo.text}</p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
                aria-label="Cancel reply"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {(draftHasLink || sendError) && (
            <div
              role="alert"
              className="mb-1.5 flex items-center gap-2 rounded-2xl bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 shadow-xs dark:bg-rose-950/85 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {draftHasLink
                  ? "Links, URLs, and emails are not allowed. Send plain text only."
                  : sendError}
              </span>
            </div>
          )}

          <form onSubmit={handleSend} className="flex items-end gap-1.5">
            <div className="flex min-h-[48px] flex-1 items-center gap-1 rounded-[26px] bg-white pl-4 pr-1.5 py-1.5 shadow-sm ring-1 ring-slate-200/80 transition focus-within:ring-[#00A884] dark:bg-[#2A3942] dark:ring-transparent">
              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  resizeComposer(e.target);
                  if (sendError) setSendError(null);
                }}
                onKeyDown={handleComposerKeyDown}
                maxLength={1000}
                placeholder={isListening ? "Listening..." : "Message"}
                aria-label="Type a text message (links not allowed)"
                autoComplete="off"
                className="max-h-32 w-full resize-none bg-transparent py-1.5 text-[15px] leading-[1.35] text-slate-900 placeholder-slate-500 outline-none dark:text-white dark:placeholder-[#8696A0]"
              />
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  aria-label={isListening ? "Stop voice typing" : "Voice to text"}
                  aria-pressed={isListening}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                    isListening
                      ? "animate-pulse bg-rose-500 text-white shadow-sm"
                      : "text-slate-500 hover:bg-slate-100 dark:text-[#AEBAC1] dark:hover:bg-white/10"
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={!canSend}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-[#0B141A] shadow-md transition hover:bg-[#25D366] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Send message"
            >
              <SendHorizontal className="h-5 w-5" />
            </button>
          </form>
        </div>
      </div>

      <WordLookupModal
        lookupWord={lookupWord}
        lookupLoading={lookupLoading}
        savingWord={savingWord}
        saveFeedback={saveFeedback}
        onClose={closeLookup}
        onSaveToBookmark={handleSaveWordToBookmark}
      />
    </div>
  );
}
