import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Copy,
  KeyRound,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Shuffle,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
  StudentAvatar,
} from "../components/common/UiPrimitives";
import { apiRequest } from "../lib/apiClient";
import { CallIceServer, CallRoomSummary, CallSignalMessage } from "../types/api";

export function CallsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialRoomParam = searchParams.get("room");

  const [publicRooms, setPublicRooms] = useState<CallRoomSummary[]>([]);
  const [privateRooms, setPrivateRooms] = useState<CallRoomSummary[]>([]);
  const [iceServers, setIceServers] = useState<CallIceServer[]>([
    { urls: ["stun:stun.l.google.com:19302"] },
  ]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Create / Join Code Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [roomTitle, setRoomTitle] = useState("English Speaking Practice");
  const [roomTopic, setRoomTopic] = useState("Daily Conversation");
  const [roomMode, setRoomMode] = useState<"group_public" | "group_private">("group_public");
  const [codeInput, setCodeInput] = useState("");
  const [joinCodeOpen, setJoinCodeOpen] = useState(false);

  // Active Call & WebRTC State
  const [activeRoom, setActiveRoom] = useState<CallRoomSummary | null>(null);
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const lastSignalIsoRef = useRef<string | undefined>(undefined);

  const loadLobby = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        config?: { iceServers?: CallIceServer[] };
        publicRooms: CallRoomSummary[];
        privateRooms: CallRoomSummary[];
      }>("/api/calls/rooms");
      setPublicRooms(res.publicRooms || []);
      setPrivateRooms(res.privateRooms || []);
      if (res.config?.iceServers?.length) {
        setIceServers(res.config.iceServers);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load video call lobby.");
    } finally {
      setLoading(false);
    }
  };

  const cleanupMediaAndPeers = () => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    setRemoteStreams({});
    seenSignalsRef.current.clear();
    lastSignalIsoRef.current = undefined;
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  };

  const ensureLocalMedia = async () => {
    if (localStreamRef.current) return localStreamRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      return stream;
    } catch {
      // Fallback to audio-only if camera unavailable
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        localStreamRef.current = audioOnly;
        setVideoEnabled(false);
        return audioOnly;
      } catch {
        setBanner("Camera/Microphone permission denied. Audio/video tracks are disabled.");
        return null;
      }
    }
  };

  const getOrCreatePeer = (roomId: string, peerUserId: string): RTCPeerConnection => {
    const existing = peersRef.current.get(peerUserId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers });
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        apiRequest(`/api/calls/rooms/${roomId}/signal`, {
          method: "POST",
          body: {
            toUserId: peerUserId,
            type: "ice",
            payload: JSON.stringify(ev.candidate.toJSON()),
          },
        }).catch(() => {});
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0];
      if (stream) {
        setRemoteStreams((prev) => ({ ...prev, [peerUserId]: stream }));
      }
    };

    peersRef.current.set(peerUserId, pc);
    return pc;
  };

  const enterCallRoom = async (room: CallRoomSummary) => {
    await ensureLocalMedia();
    seenSignalsRef.current.clear();
    lastSignalIsoRef.current = undefined;
    setActiveRoom(room);
    setSearchParams({ room: room.id });
  };

  useEffect(() => {
    loadLobby();
    return () => {
      cleanupMediaAndPeers();
    };
  }, []);

  useEffect(() => {
    if (initialRoomParam && !activeRoom) {
      apiRequest<{ room: CallRoomSummary }>(`/api/calls/rooms/${initialRoomParam}/join`, {
        method: "POST",
        body: { audioMuted: false, videoEnabled: true },
      })
        .then((res) => {
          if (res.room) enterCallRoom(res.room);
        })
        .catch(() => {});
    }
  }, [initialRoomParam]);

  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [activeRoom?.id]);

  // Active call heartbeat + WebRTC signal polling
  useEffect(() => {
    if (!activeRoom) return;
    const roomId = activeRoom.id;

    const poll = async () => {
      try {
        const afterQs = lastSignalIsoRef.current
          ? `&after=${encodeURIComponent(lastSignalIsoRef.current)}`
          : "";
        const res = await apiRequest<{
          serverTime: string;
          room: CallRoomSummary;
          signals: CallSignalMessage[];
        }>(
          `/api/calls/rooms/${roomId}?audioMuted=${audioMuted ? "1" : "0"}&videoEnabled=${
            videoEnabled ? "1" : "0"
          }${afterQs}`
        );
        lastSignalIsoRef.current = res.serverTime;
        setActiveRoom(res.room);

        if (["ended", "declined", "missed"].includes(res.room.status)) {
          setBanner("Call has ended.");
          cleanupMediaAndPeers();
          setActiveRoom(null);
          setSearchParams({});
          loadLobby();
          return;
        }

        const selfParticipant = res.room.participants.find((p) => p.isSelf);
        const selfId = selfParticipant?.userId || "";

        // Initiate WebRTC offer deterministically when selfId < peerId
        for (const peer of res.room.participants) {
          if (peer.isSelf || !selfId) continue;
          if (!peersRef.current.has(peer.userId) && selfId < peer.userId) {
            const pc = getOrCreatePeer(roomId, peer.userId);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await apiRequest(`/api/calls/rooms/${roomId}/signal`, {
              method: "POST",
              body: {
                toUserId: peer.userId,
                type: "offer",
                payload: JSON.stringify(offer),
              },
            });
          }
        }

        // Process incoming signaling messages
        for (const sig of res.signals || []) {
          if (seenSignalsRef.current.has(sig.id)) continue;
          seenSignalsRef.current.add(sig.id);

          if (sig.type === "bye") {
            const pc = peersRef.current.get(sig.fromUserId);
            pc?.close();
            peersRef.current.delete(sig.fromUserId);
            setRemoteStreams((prev) => {
              const copy = { ...prev };
              delete copy[sig.fromUserId];
              return copy;
            });
            continue;
          }

          const pc = getOrCreatePeer(roomId, sig.fromUserId);
          const parsed = JSON.parse(sig.payload);

          if (sig.type === "offer" || sig.type === "renegotiate") {
            await pc.setRemoteDescription(new RTCSessionDescription(parsed));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await apiRequest(`/api/calls/rooms/${roomId}/signal`, {
              method: "POST",
              body: {
                toUserId: sig.fromUserId,
                type: "answer",
                payload: JSON.stringify(answer),
              },
            });
          } else if (sig.type === "answer") {
            if (pc.signalingState !== "stable") {
              await pc.setRemoteDescription(new RTCSessionDescription(parsed));
            }
          } else if (sig.type === "ice") {
            await pc.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => {});
          }
        }
      } catch {
        // transient poll error
      }
    };

    poll();
    const timer = window.setInterval(poll, 2200);
    return () => window.clearInterval(timer);
  }, [activeRoom?.id, audioMuted, videoEnabled]);

  const handleToggleMic = () => {
    const next = !audioMuted;
    setAudioMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const handleToggleVideo = () => {
    const next = !videoEnabled;
    setVideoEnabled(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const handleLeaveCall = async () => {
    if (!activeRoom) return;
    const roomId = activeRoom.id;
    cleanupMediaAndPeers();
    setActiveRoom(null);
    setSearchParams({});
    await apiRequest(`/api/calls/rooms/${roomId}/leave`, { method: "POST" }).catch(() => {});
    loadLobby();
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ room: CallRoomSummary }>("/api/calls/rooms", {
        method: "POST",
        body: {
          mode: roomMode,
          title: roomTitle.trim() || "English Speaking Practice",
          topic: roomTopic.trim(),
        },
      });
      setCreateOpen(false);
      if (res.room) enterCallRoom(res.room);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not create room.");
    }
  };

  const handleJoinRoom = async (roomId: string) => {
    try {
      const res = await apiRequest<{ room: CallRoomSummary }>(`/api/calls/rooms/${roomId}/join`, {
        method: "POST",
        body: { audioMuted: false, videoEnabled: true },
      });
      if (res.room) enterCallRoom(res.room);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not join call room.");
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    try {
      const res = await apiRequest<{ room: CallRoomSummary }>("/api/calls/rooms/join-by-code", {
        method: "POST",
        body: { roomCode: codeInput.trim().toUpperCase() },
      });
      setJoinCodeOpen(false);
      setCodeInput("");
      if (res.room) enterCallRoom(res.room);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Invalid room code.");
    }
  };

  const handleRandomCall = async () => {
    try {
      const res = await apiRequest<{ room: CallRoomSummary }>("/api/calls/random", {
        method: "POST",
        body: { topic: "Random 1-on-1 English Practice" },
      });
      if (res.room) enterCallRoom(res.room);
    } catch (err) {
      setBanner(
        err instanceof Error
          ? err.message
          : "No free students available right now. Try creating a public room!"
      );
    }
  };

  // ACTIVE CALL VIEW
  if (activeRoom) {
    const remoteParticipants = activeRoom.participants.filter((p) => !p.isSelf);

    return (
      <div className="flex h-[calc(100vh-11rem)] flex-col gap-4 rounded-3xl bg-slate-950 p-5 text-white lg:h-[calc(100vh-7.5rem)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-extrabold">{activeRoom.title}</h1>
            <p className="text-xs text-slate-400">
              {activeRoom.topic || activeRoom.mode} • {activeRoom.participants.length} in call
            </p>
          </div>
          {activeRoom.roomCode && (
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(activeRoom.roomCode)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              Code: {activeRoom.roomCode}
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Video Grid */}
        <div className="grid flex-1 gap-4 sm:grid-cols-2">
          {/* Self Tile */}
          <div className="relative flex items-center justify-center overflow-hidden rounded-3xl border border-slate-800 bg-slate-900">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full object-cover ${videoEnabled ? "block" : "hidden"}`}
            />
            {!videoEnabled && (
              <div className="flex flex-col items-center">
                <StudentAvatar name="You" size="xl" />
                <p className="mt-2 text-xs text-slate-400">Camera Off</p>
              </div>
            )}
            <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold">
              You {audioMuted ? "(Muted)" : ""}
            </span>
          </div>

          {/* Remote Participants */}
          {remoteParticipants.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-slate-900/50 p-6 text-center">
              <Users className="h-10 w-10 text-slate-500" />
              <p className="mt-2 font-display text-base font-bold">Waiting for partner...</p>
              <p className="mt-1 text-xs text-slate-400">
                {activeRoom.status === "ringing"
                  ? "Ringing partner..."
                  : "Share the room code or wait for peers to join."}
              </p>
            </div>
          ) : (
            remoteParticipants.map((p) => {
              const stream = remoteStreams[p.userId];
              return (
                <div
                  key={p.userId}
                  className="relative flex items-center justify-center overflow-hidden rounded-3xl border border-slate-800 bg-slate-900"
                >
                  {stream ? (
                    <video
                      autoPlay
                      playsInline
                      ref={(el) => {
                        if (el && el.srcObject !== stream) el.srcObject = stream;
                      }}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <StudentAvatar name={p.name} size="xl" />
                  )}
                  <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold">
                    {p.name} {p.audioMuted ? "(Muted)" : ""}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Controls */}
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            type="button"
            onClick={handleToggleMic}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              audioMuted ? "bg-rose-600" : "bg-slate-800 hover:bg-slate-700"
            }`}
            aria-label="Toggle microphone"
          >
            {audioMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={handleToggleVideo}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              !videoEnabled ? "bg-rose-600" : "bg-slate-800 hover:bg-slate-700"
            }`}
            aria-label="Toggle camera"
          >
            {videoEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={handleLeaveCall}
            className="flex h-12 items-center gap-2 rounded-full bg-rose-600 px-6 text-xs font-extrabold text-white hover:bg-rose-700"
          >
            <PhoneOff className="h-4 w-4" /> Leave Call
          </button>
        </div>
      </div>
    );
  }

  // CALL LOBBY VIEW
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#7C3AED] to-[#DB2777] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <Video className="h-3.5 w-3.5" /> Live Video Speaking Practice
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
            Practice Real Conversations
          </h1>
          <p className="mt-1 text-sm text-pink-100/90">
            Join open study rooms, enter a private code, or match randomly with another learner.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleRandomCall}
            className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#7C3AED] shadow-md hover:bg-pink-50"
          >
            <Shuffle className="h-4 w-4" /> Random 1-on-1
          </button>
          <button
            type="button"
            onClick={() => setJoinCodeOpen(true)}
            className="inline-flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/25"
          >
            <KeyRound className="h-4 w-4" /> Join by Code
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

      {banner && <StatusBanner tone="warning" message={banner} onDismiss={() => setBanner(null)} />}

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadLobby} />
      ) : (
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 font-display text-lg font-extrabold">
              Public Practice Rooms ({publicRooms.length})
            </h2>
            {publicRooms.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31]">
                No public rooms active right now. Host a room to invite learners!
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {publicRooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]"
                  >
                    <div>
                      <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-bold text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                        {r.participantCount}/{r.maxParticipants} active
                      </span>
                      <h3 className="mt-2 font-display text-base font-extrabold">{r.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Host: {r.hostName} • {r.topic}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinRoom(r.id)}
                      className="mt-4 w-full rounded-2xl bg-[#7C3AED] py-2.5 text-xs font-bold text-white hover:bg-purple-700"
                    >
                      Join Room
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {privateRooms.length > 0 && (
            <section>
              <h2 className="mb-3 font-display text-lg font-extrabold">Your Private Rooms</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {privateRooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]"
                  >
                    <div>
                      <span className="text-xs font-bold text-pink-600">Code: {r.roomCode}</span>
                      <h3 className="mt-1 font-display text-base font-extrabold">{r.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinRoom(r.id)}
                      className="mt-4 w-full rounded-2xl bg-slate-900 py-2.5 text-xs font-bold text-white dark:bg-slate-700"
                    >
                      Rejoin
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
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
            {(
              [
                { id: "group_public", label: "Public Room" },
                { id: "group_private", label: "Private (Code)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRoomMode(opt.id)}
                className={`rounded-xl border py-2 text-xs font-bold ${
                  roomMode === opt.id
                    ? "border-purple-500 bg-purple-50 text-purple-800 dark:bg-purple-950/60 dark:text-purple-200"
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
          <button
            type="submit"
            className="w-full rounded-2xl bg-[#7C3AED] py-3 text-sm font-bold text-white"
          >
            Start Video Room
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
            className="w-full rounded-2xl bg-[#7C3AED] py-3 text-sm font-bold text-white"
          >
            Join Private Room
          </button>
        </form>
      </ModalWrapper>
    </div>
  );
}
