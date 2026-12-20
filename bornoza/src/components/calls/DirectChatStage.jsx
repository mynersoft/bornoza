"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCheck,
  Loader2,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Reply,
  Send,
  Video,
  X,
} from "lucide-react";
import { StudentAvatar } from "@/components/common/UiPrimitives";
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
  const [roomId, setRoomId] = useState(null);
  const [peer, setPeer] = useState(initialPeer);
  const [messages, setMessages] = useState([]);
  const [callEvents, setCallEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState(null);
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState(null);

  const listEndRef = useRef(null);
  const inputRef = useRef(null);
  const lastMsgIsoRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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

  const draftHasLink = useMemo(() => containsBlockedLink(draft), [draft]);

  const timelineItems = useMemo(() => {
    const combined = [
      ...messages.map((m) => ({
        kind: "message",
        key: `msg-${m.id}`,
        createdAt: m.createdAt,
        data: m,
      })),
      ...callEvents.map((c) => ({
        kind: "call",
        key: `call-${c.id}`,
        createdAt: c.createdAt,
        data: c,
      })),
    ];
    combined.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const rows = [];
    let lastDay = "";
    for (const item of combined) {
      const dayLabel = formatDayLabel(item.createdAt);
      if (dayLabel && dayLabel !== lastDay) {
        rows.push({ kind: "date", key: `date-${dayLabel}-${item.key}`, label: dayLabel });
        lastDay = dayLabel;
      }
      rows.push(item);
    }
    return rows;
  }, [messages, callEvents]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!roomId || sending) return;
    setSendError(null);

    const validation = validateDirectTextMessage(draft);
    if (!validation.ok) {
      setSendError(validation.message);
      return;
    }

    setSending(true);
    try {
      const res = await apiRequest(`/api/chat/rooms/${roomId}/messages`, {
        method: "POST",
        body: {
          text: validation.text,
          ...(replyTo?.id ? { replyToMessageId: replyTo.id } : {}),
        },
      });
      const created = res?.message;
      if (created) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === created.id)) return prev;
          lastMsgIsoRef.current = created.createdAt;
          return [...prev, created];
        });
      }
      setDraft("");
      setReplyTo(null);
      scrollToBottom("smooth");
      inputRef.current?.focus();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl pb-20 lg:pb-4">
      <div className="flex h-[calc(100dvh-10rem)] min-h-[480px] max-h-[820px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#0B141A]">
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
              onClick={() => onStartVideoCall?.(peer?.id)}
              className="flex h-12 w-12 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10"
              aria-label={`Video call ${peer?.name || "student"}`}
              title="Video call"
            >
              <Video className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onStartAudioCall?.(peer?.id)}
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
          className="flex-1 space-y-2 overflow-y-auto px-3 py-4 sm:px-4"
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
                  <div key={row.key} className="my-2 flex justify-center">
                    <span className="rounded-xl bg-white/90 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-2xs dark:bg-[#182229] dark:text-[#8696A0]">
                      {row.label}
                    </span>
                  </div>
                );
              }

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
                    className={`flex ${call.isOutgoing ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`flex min-w-[200px] max-w-[82%] items-center gap-3 rounded-2xl px-3.5 py-2.5 shadow-2xs ${
                        call.isOutgoing
                          ? "rounded-tr-sm bg-[#D9FDD3] text-slate-900 dark:bg-[#005C4B] dark:text-white"
                          : "rounded-tl-sm bg-white text-slate-900 dark:bg-[#202C33] dark:text-white"
                      }`}
                    >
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
              return (
                <div
                  key={row.key}
                  className={`group flex items-end gap-1.5 ${
                    msg.isMine ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.isMine && (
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
                  )}

                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-2xs ${
                      msg.isMine
                        ? "rounded-tr-sm bg-[#D9FDD3] text-slate-900 dark:bg-[#005C4B] dark:text-[#E9EDEF]"
                        : "rounded-tl-sm bg-white text-slate-900 dark:bg-[#202C33] dark:text-[#E9EDEF]"
                    }`}
                  >
                    {msg.replyTo?.messageId && (
                      <div className="mb-1.5 rounded-lg border-l-4 border-[#00A884] bg-black/5 px-2.5 py-1.5 text-xs dark:bg-black/25">
                        <p className="font-bold text-[#0E6B3B] dark:text-[#25D366]">
                          {msg.replyTo.senderName}
                        </p>
                        <p className="line-clamp-1 text-slate-600 dark:text-white/75">
                          {msg.replyTo.textPreview}
                        </p>
                      </div>
                    )}

                    <p className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed">
                      {msg.text}
                    </p>

                    <div className="mt-0.5 flex items-center justify-end gap-1">
                      <span className="text-[10px] text-slate-500 dark:text-white/65">
                        {formatMessageTime(msg.createdAt)}
                      </span>
                      {msg.isMine && (
                        <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB]" aria-hidden="true" />
                      )}
                    </div>
                  </div>

                  {!msg.isMine && (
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
                  )}
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Bottom Text-Only Composer Bar (No links, no files, no camera, no mic) */}
        <div className="shrink-0 border-t border-slate-200/80 bg-[#F0F2F5] px-2.5 py-2 dark:border-white/10 dark:bg-[#111B21]">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border-l-4 border-[#00A884] bg-white px-3 py-2 text-xs shadow-2xs dark:bg-[#202C33]">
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
              className="mb-2 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {draftHasLink
                  ? "Links, URLs, and emails are not allowed. Send plain text only."
                  : sendError}
              </span>
            </div>
          )}

          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (sendError) setSendError(null);
              }}
              maxLength={1000}
              placeholder="Message"
              aria-label="Type a text message (links not allowed)"
              autoComplete="off"
              className="min-h-[48px] flex-1 rounded-full bg-white px-4 py-2.5 text-sm text-slate-900 placeholder-slate-500 outline-none ring-1 ring-slate-200 transition focus:ring-[#00A884] dark:bg-[#2A3942] dark:text-white dark:placeholder-[#8696A0] dark:ring-transparent"
            />
            <button
              type="submit"
              disabled={!roomId || sending || !draft.trim() || draftHasLink}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-[#0B141A] shadow-sm transition hover:bg-[#25D366] disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Send message"
            >
              {sending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
