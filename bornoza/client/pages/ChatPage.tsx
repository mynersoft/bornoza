import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Camera,
  Check,
  MessageSquare,
  Plus,
  Reply,
  Search,
  Send,
  Sparkles,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
  StudentAvatar,
} from "../components/common/UiPrimitives";
import { apiRequest } from "../lib/apiClient";
import { ChatMessageItem, ChatRoomSummary, ChatStudentSummary } from "../types/api";

export function ChatPage() {
  const navigate = useNavigate();

  const [groupRooms, setGroupRooms] = useState<ChatRoomSummary[]>([]);
  const [directRooms, setDirectRooms] = useState<ChatRoomSummary[]>([]);
  const [starterChips, setStarterChips] = useState<string[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [lobbyTab, setLobbyTab] = useState<"group" | "direct">("group");
  const [activeRoom, setActiveRoom] = useState<ChatRoomSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [text, setText] = useState("");
  const [autoCorrect, setAutoCorrect] = useState(true);
  const [replyTo, setReplyTo] = useState<ChatMessageItem | null>(null);
  const [sending, setSending] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);

  // Create Group Room modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomDesc, setNewRoomDesc] = useState("");
  const [newRoomEmoji, setNewRoomEmoji] = useState("🦁");

  // Find Student modal
  const [findOpen, setFindOpen] = useState(false);
  const [studentQuery, setStudentQuery] = useState("");
  const [students, setStudents] = useState<ChatStudentSummary[]>([]);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadLobby = async () => {
    setLoadingRooms(true);
    setError(null);
    try {
      const res = await apiRequest<{
        groupRooms: ChatRoomSummary[];
        directRooms: ChatRoomSummary[];
        starterChips: string[];
      }>("/api/chat/rooms");
      setGroupRooms(res.groupRooms || []);
      setDirectRooms(res.directRooms || []);
      setStarterChips(res.starterChips || []);
      if (!activeRoom && res.groupRooms?.[0]) {
        openRoom(res.groupRooms[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load chat rooms.");
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    loadLobby();
  }, []);

  const openRoom = async (room: ChatRoomSummary) => {
    setActiveRoom(room);
    setLoadingMsgs(true);
    setReplyTo(null);
    try {
      if (!room.isMember && room.roomType === "group") {
        await apiRequest(`/api/chat/rooms/${room.id}/join`, {
          method: "POST",
          body: { action: "join" },
        }).catch(() => {});
      }
      const res = await apiRequest<{ room: ChatRoomSummary; messages: ChatMessageItem[] }>(
        `/api/chat/rooms/${room.id}/messages?limit=60`
      );
      setActiveRoom(res.room);
      setMessages(res.messages || []);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not load messages.");
    } finally {
      setLoadingMsgs(false);
    }
  };

  // Poll active room messages every 4 seconds
  useEffect(() => {
    if (!activeRoom) return;
    const id = activeRoom.id;
    const timer = window.setInterval(() => {
      const lastIso = messages[messages.length - 1]?.createdAt;
      const qs = lastIso ? `?after=${encodeURIComponent(lastIso)}&limit=50` : "?limit=50";
      apiRequest<{ messages: ChatMessageItem[] }>(`/api/chat/rooms/${id}/messages${qs}`)
        .then((res) => {
          if (res.messages?.length) {
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              const fresh = res.messages.filter((m) => !seen.has(m.id));
              return fresh.length ? [...prev, ...fresh] : prev;
            });
          }
        })
        .catch(() => {});
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeRoom?.id, messages.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !text.trim() || sending) return;
    setSending(true);
    try {
      const res = await apiRequest<{ message: ChatMessageItem }>(
        `/api/chat/rooms/${activeRoom.id}/messages`,
        {
          method: "POST",
          body: {
            text: text.trim(),
            replyToMessageId: replyTo?.id,
            autoCorrect,
          },
        }
      );
      if (res.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
      setText("");
      setReplyTo(null);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  const handleCorrectMessage = async (msgId: string) => {
    try {
      const res = await apiRequest<{ message: ChatMessageItem }>(
        `/api/chat/messages/${msgId}/correct`,
        { method: "POST" }
      );
      if (res.message) {
        setMessages((prev) => prev.map((m) => (m.id === msgId ? res.message : m)));
      }
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "AI correction failed.");
    }
  };

  const handleOcrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrBusy(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          resolve(result.includes(",") ? result.split(",")[1] : result);
        };
        reader.onerror = () => reject(new Error("Could not read image."));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ text: string }>("/api/chat/ocr", {
        method: "POST",
        body: { imageBase64: base64, mimeType: file.type || "image/jpeg" },
      });
      if (res.text) {
        setText((prev) => (prev ? `${prev} ${res.text}` : res.text));
      }
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not scan handwriting.");
    } finally {
      setOcrBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    try {
      const res = await apiRequest<{ room: ChatRoomSummary }>("/api/chat/rooms", {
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
      await loadLobby();
      if (res.room) openRoom(res.room);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not create room.");
    }
  };

  const searchStudentsList = async (q = studentQuery) => {
    try {
      const res = await apiRequest<{ students: ChatStudentSummary[] }>(
        `/api/chat/students?search=${encodeURIComponent(q)}`
      );
      setStudents(res.students || []);
    } catch {
      // ignore
    }
  };

  const startDirectChat = async (peerUserId: string) => {
    try {
      const res = await apiRequest<{ room: ChatRoomSummary }>("/api/chat/rooms", {
        method: "POST",
        body: { roomType: "direct", peerUserId },
      });
      setFindOpen(false);
      setLobbyTab("direct");
      await loadLobby();
      if (res.room) openRoom(res.room);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not start direct chat.");
    }
  };

  const startDirectVideoCall = async (peerUserId: string) => {
    try {
      const res = await apiRequest<{ room: { id: string } }>("/api/calls/rooms", {
        method: "POST",
        body: { mode: "direct", targetUserId: peerUserId },
      });
      setFindOpen(false);
      if (res.room?.id) {
        navigate(`/calls?room=${encodeURIComponent(res.room.id)}`);
      }
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not place video call.");
    }
  };

  const shownRooms = lobbyTab === "group" ? groupRooms : directRooms;

  return (
    <div className="flex h-[calc(100vh-11rem)] flex-col gap-4 lg:h-[calc(100vh-7.5rem)] lg:flex-row">
      {/* Left Room Lobby */}
      <div className="flex w-full shrink-0 flex-col rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31] lg:w-80">
        <div className="flex items-center justify-between border-b border-slate-100 p-4 dark:border-slate-800">
          <h1 className="font-display text-lg font-extrabold">Student Chat</h1>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFindOpen(true);
                searchStudentsList("");
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              title="Find Student"
            >
              <Users className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0E6B3B] text-white hover:bg-[#0B552F]"
              title="New Group Room"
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
            <ErrorCard message={error} onRetry={loadLobby} />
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
                    <span className="text-[10px] font-bold text-emerald-600">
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
      <div className="flex min-w-0 flex-1 flex-col rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]">
        {banner && (
          <div className="p-3">
            <StatusBanner tone="warning" message={banner} onDismiss={() => setBanner(null)} />
          </div>
        )}

        {activeRoom ? (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{activeRoom.avatarEmoji}</span>
                <div>
                  <h2 className="font-display text-base font-extrabold">{activeRoom.name}</h2>
                  <p className="text-xs text-slate-500">
                    {activeRoom.memberCount} members • {activeRoom.onlineCount} online now
                  </p>
                </div>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={autoCorrect}
                  onChange={(e) => setAutoCorrect(e.target.checked)}
                  className="accent-[#0E6B3B]"
                />
                AI Auto-Correct
              </label>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
              {loadingMsgs ? (
                <LoadingSkeleton rows={3} />
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.isMine ? "items-end" : "items-start"}`}
                  >
                    <span className="mb-1 text-[11px] font-bold text-slate-400">
                      {m.senderName} {m.senderBadge ? `• ${m.senderBadge}` : ""}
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
                      <p>{m.text}</p>
                      {m.aiCorrection?.hasMistake && m.aiCorrection.explanationBn && (
                        <div className="mt-2 rounded-xl bg-amber-50/95 p-2 text-[11px] text-slate-800">
                          <p className="font-bold text-emerald-700">
                            ✓ {m.aiCorrection.correctedText}
                          </p>
                          <p className="mt-0.5 text-slate-600">{m.aiCorrection.explanationBn}</p>
                        </div>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <button
                        type="button"
                        onClick={() => setReplyTo(m)}
                        className="inline-flex items-center gap-1 hover:text-slate-700"
                      >
                        <Reply className="h-3 w-3" /> Reply
                      </button>
                      {m.aiCorrection?.status === "none" && (
                        <button
                          type="button"
                          onClick={() => handleCorrectMessage(m.id)}
                          className="inline-flex items-center gap-1 text-emerald-600 hover:underline"
                        >
                          <Sparkles className="h-3 w-3" /> Check Grammar
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>

            {/* Starter Chips & Reply Preview */}
            <div className="border-t border-slate-100 px-4 py-2 dark:border-slate-800">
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
                >
                  <Camera className={`h-4 w-4 ${ocrBusy ? "animate-pulse" : ""}`} />
                </button>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write a message in English..."
                  className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={!text.trim() || sending}
                  className="flex h-10 items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 text-xs font-bold text-white disabled:opacity-40"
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
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => {
                  setStudentQuery(e.target.value);
                  searchStudentsList(e.target.value);
                }}
                placeholder="Search students by name..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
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
                    onClick={() => startDirectVideoCall(st.id)}
                    className="rounded-xl bg-purple-50 p-1.5 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                    title="Call"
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
