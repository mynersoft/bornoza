import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  KeyRound,
  Lock,
  Phone,
  PhoneIncoming,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Users,
  Video,
} from "lucide-react";
import { ActiveCallStage } from "../components/calls/ActiveCallStage";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
  StudentAvatar,
} from "../components/common/UiPrimitives";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/apiClient";
import { queryClient, queryKeys } from "../lib/queryClient";
import {
  CallIceServer,
  CallRoomSummary,
  CallSignalMessage,
  ChatStudentSummary,
} from "../types/api";

type LobbyTab = "public" | "private" | "direct";

export function CallsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";
  const initialRoomParam = searchParams.get("room");
  const initialAudioOnlyParam = searchParams.get("audioOnly") === "1";

  const [lobbyTab, setLobbyTab] = useState<LobbyTab>("public");
  const [iceServers, setIceServers] = useState<CallIceServer[]>([
    { urls: ["stun:stun.l.google.com:19302"] },
  ]);

  const [students, setStudents] = useState<ChatStudentSummary[]>([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [banner, setBanner] = useState<string | null>(null);
  const [callPreferenceVideo, setCallPreferenceVideo] = useState(true);

  // Create / Join Code Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [roomTitle, setRoomTitle] = useState("English Speaking Practice");
  const [roomTopic, setRoomTopic] = useState("Daily Conversation");
  const [roomLevel, setRoomLevel] = useState<"all" | "beginner" | "intermediate" | "advanced">("all");
  const [roomMode, setRoomMode] = useState<"group_public" | "group_private">("group_public");
  const [codeInput, setCodeInput] = useState("");
  const [joinCodeOpen, setJoinCodeOpen] = useState(false);

  // Active Call & WebRTC State
  const [activeRoom, setActiveRoom] = useState<CallRoomSummary | null>(null);
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [connectionState, setConnectionState] = useState("connecting");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [skipBusy, setSkipBusy] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const lastSignalIsoRef = useRef<string | undefined>(undefined);
  const audioMutedRef = useRef(false);
  const videoEnabledRef = useRef(true);
  const excludedRandomIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    audioMutedRef.current = audioMuted;
  }, [audioMuted]);

  useEffect(() => {
    videoEnabledRef.current = videoEnabled;
  }, [videoEnabled]);

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((devices) => {
        const videoInputs = devices.filter((d) => d.kind === "videoinput");
        setCanSwitchCamera(videoInputs.length > 1);
      })
      .catch(() => {});
  }, []);

  const lobbyQuery = useQuery({
    queryKey: queryKeys.callLobby(uid),
    queryFn: ({ signal }) =>
      apiRequest<{
        config?: { iceServers?: CallIceServer[] };
        publicRooms: CallRoomSummary[];
        privateRooms: CallRoomSummary[];
        directCalls?: CallRoomSummary[];
        incomingInvites?: CallRoomSummary[];
      }>("/api/calls/rooms", { signal }),
    enabled: Boolean(firebaseUser?.uid && !activeRoom),
    staleTime: 20_000,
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
      setIceServers(lobbyQuery.data.config.iceServers);
    }
  }, [lobbyQuery.data]);

  const loadLobby = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
    void lobbyQuery.refetch();
  };

  const searchStudents = async (query = studentQuery, signal?: AbortSignal) => {
    setLoadingStudents(true);
    try {
      const res = await apiRequest<{ students: ChatStudentSummary[] }>(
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

  const closePeersOnly = () => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    pendingIceRef.current.clear();
    setRemoteStreams({});
    seenSignalsRef.current.clear();
    lastSignalIsoRef.current = undefined;
    setConnectionState("connecting");
  };

  const cleanupMediaAndPeers = () => {
    closePeersOnly();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
  };

  const ensureLocalMedia = async (wantVideo: boolean) => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !audioMutedRef.current;
      });
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = wantVideo;
      });
      if (wantVideo && localStreamRef.current.getVideoTracks().length === 0) {
        // Need to upgrade audio-only stream to include video
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      } else {
        return localStreamRef.current;
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: wantVideo ? { facingMode } : false,
      });
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !audioMutedRef.current;
      });
      stream.getVideoTracks().forEach((t) => {
        t.enabled = wantVideo;
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      return stream;
    } catch {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        localStreamRef.current = audioOnly;
        setVideoEnabled(false);
        videoEnabledRef.current = false;
        if (wantVideo) {
          setBanner("Camera unavailable — joined in Audio-Only mode.");
        }
        return audioOnly;
      } catch {
        setBanner("Camera/Microphone permission denied. Media tracks are muted.");
        return null;
      }
    }
  };

  const flushPendingIce = async (peerUserId: string, pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current.get(peerUserId);
    if (!queue?.length || !pc.remoteDescription) return;
    pendingIceRef.current.delete(peerUserId);
    for (const candidateInit of queue) {
      await pc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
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

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "connected") {
        setConnectionState("connected");
      } else if (st === "connecting" || st === "new") {
        setConnectionState("connecting");
      } else if (st === "disconnected") {
        setConnectionState("reconnecting");
      }
    };

    peersRef.current.set(peerUserId, pc);
    return pc;
  };

  const enterCallRoom = async (room: CallRoomSummary, withVideo = callPreferenceVideo) => {
    closePeersOnly();
    setAudioMuted(false);
    audioMutedRef.current = false;
    setVideoEnabled(withVideo);
    videoEnabledRef.current = withVideo;
    await ensureLocalMedia(withVideo);
    setActiveRoom(room);
    setSearchParams({ room: room.id });
  };

  useEffect(() => {
    return () => {
      cleanupMediaAndPeers();
    };
  }, []);

  // Defer student directory fetch until 1-on-1 tab is active, debounced with AbortController
  useEffect(() => {
    if (lobbyTab !== "direct" || activeRoom || !firebaseUser?.uid) return;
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
  }, [lobbyTab, studentQuery, activeRoom?.id, firebaseUser?.uid]);

  useEffect(() => {
    if (initialRoomParam && !activeRoom) {
      const wantVideo = !initialAudioOnlyParam;
      setCallPreferenceVideo(wantVideo);
      apiRequest<{ room: CallRoomSummary }>(`/api/calls/rooms/${initialRoomParam}/join`, {
        method: "POST",
        body: { audioMuted: false, videoEnabled: wantVideo },
      })
        .then((res) => {
          if (res.room) enterCallRoom(res.room, wantVideo);
        })
        .catch(() => {});
    }
  }, [initialRoomParam]);

  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [activeRoom?.id]);

  // Stable active call heartbeat + WebRTC signal polling (kept active in background tabs for heartbeat TTL)
  useEffect(() => {
    if (!activeRoom) return;
    const roomId = activeRoom.id;
    let cancelled = false;
    let inFlight = false;
    const controller = new AbortController();

    const poll = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const afterQs = lastSignalIsoRef.current
          ? `&after=${encodeURIComponent(lastSignalIsoRef.current)}`
          : "";
        const res = await apiRequest<{
          serverTime: string;
          room: CallRoomSummary;
          signals: CallSignalMessage[];
        }>(
          `/api/calls/rooms/${roomId}?audioMuted=${audioMutedRef.current ? "1" : "0"}&videoEnabled=${
            videoEnabledRef.current ? "1" : "0"
          }${afterQs}`,
          { signal: controller.signal }
        );
        if (cancelled) return;
        lastSignalIsoRef.current = res.serverTime;
        setActiveRoom(res.room);

        if (["ended", "declined", "missed"].includes(res.room.status)) {
          const reasonLabel =
            res.room.status === "declined"
              ? "Call was declined."
              : res.room.status === "missed"
                ? "Partner did not answer."
                : "Call has ended.";
          setBanner(reasonLabel);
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
            pendingIceRef.current.delete(sig.fromUserId);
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
            await flushPendingIce(sig.fromUserId, pc);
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
              await flushPendingIce(sig.fromUserId, pc);
            }
          } else if (sig.type === "ice") {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => {});
            } else {
              const queue = pendingIceRef.current.get(sig.fromUserId) || [];
              queue.push(parsed);
              pendingIceRef.current.set(sig.fromUserId, queue);
            }
          }
        }
      } catch {
        // transient poll error
      } finally {
        inFlight = false;
      }
    };

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 2200);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [activeRoom?.id]);

  const handleToggleMic = () => {
    const next = !audioMuted;
    setAudioMuted(next);
    audioMutedRef.current = next;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const handleToggleVideo = async () => {
    const next = !videoEnabled;
    setVideoEnabled(next);
    videoEnabledRef.current = next;
    if (next && localStreamRef.current && localStreamRef.current.getVideoTracks().length === 0) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
        const track = camStream.getVideoTracks()[0];
        if (track && localStreamRef.current) {
          localStreamRef.current.addTrack(track);
          peersRef.current.forEach((pc) => {
            pc.addTrack(track, localStreamRef.current!);
          });
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
        }
      } catch {
        setVideoEnabled(false);
        videoEnabledRef.current = false;
        setBanner("Could not access camera.");
      }
      return;
    }
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const handleSwitchCamera = async () => {
    if (!localStreamRef.current) return;
    const nextFacing = facingMode === "user" ? "environment" : "user";
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
      });
      const newTrack = nextStream.getVideoTracks()[0];
      if (!newTrack) return;
      const oldTrack = localStreamRef.current.getVideoTracks()[0];
      if (oldTrack) {
        oldTrack.stop();
        localStreamRef.current.removeTrack(oldTrack);
      }
      localStreamRef.current.addTrack(newTrack);
      newTrack.enabled = videoEnabledRef.current;

      peersRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) sender.replaceTrack(newTrack).catch(() => {});
      });

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setFacingMode(nextFacing);
    } catch {
      setBanner("Could not switch camera.");
    }
  };

  const handleLeaveCall = async (endForAll = false) => {
    if (!activeRoom) return;
    const roomId = activeRoom.id;
    cleanupMediaAndPeers();
    setActiveRoom(null);
    setSearchParams({});
    await apiRequest(`/api/calls/rooms/${roomId}/leave`, {
      method: "POST",
      body: endForAll ? { endRoom: true } : {},
    }).catch(() => {});
    loadLobby();
  };

  const handleSkipRandomPartner = async () => {
    if (!activeRoom || skipBusy) return;
    setSkipBusy(true);
    const partner = activeRoom.participants.find((p) => !p.isSelf);
    if (partner?.userId) excludedRandomIdsRef.current.add(partner.userId);
    if (activeRoom.targetUserId) excludedRandomIdsRef.current.add(activeRoom.targetUserId);

    try {
      const res = await apiRequest<{ room: CallRoomSummary }>("/api/calls/random", {
        method: "POST",
        body: {
          previousRoomId: activeRoom.id,
          excludeUserIds: Array.from(excludedRandomIdsRef.current),
          topic: "Random 1-on-1 English Practice",
          audioMuted: audioMutedRef.current,
          videoEnabled: videoEnabledRef.current,
        },
      });
      if (res.room) {
        await enterCallRoom(res.room, videoEnabledRef.current);
      }
    } catch (err) {
      setBanner(
        err instanceof Error
          ? err.message
          : "No other free students right now. Try again shortly."
      );
    } finally {
      setSkipBusy(false);
    }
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
          learningLevel: roomLevel,
          videoEnabled: callPreferenceVideo,
        },
      });
      setCreateOpen(false);
      if (res.room) enterCallRoom(res.room, callPreferenceVideo);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not create room.");
    }
  };

  const handleJoinRoom = async (roomId: string, withVideo = callPreferenceVideo) => {
    try {
      const res = await apiRequest<{ room: CallRoomSummary }>(`/api/calls/rooms/${roomId}/join`, {
        method: "POST",
        body: { audioMuted: false, videoEnabled: withVideo },
      });
      if (res.room) enterCallRoom(res.room, withVideo);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not join call room.");
    }
  };

  const handleDirectStudentCall = async (targetUserId: string, withVideo: boolean) => {
    try {
      setCallPreferenceVideo(withVideo);
      const res = await apiRequest<{ room: CallRoomSummary }>("/api/calls/rooms", {
        method: "POST",
        body: {
          mode: "direct",
          targetUserId,
          videoEnabled: withVideo,
          topic: withVideo ? "1-on-1 Video Practice" : "1-on-1 Audio Practice",
        },
      });
      if (res.room) enterCallRoom(res.room, withVideo);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not place call.");
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    try {
      const res = await apiRequest<{ room: CallRoomSummary }>("/api/calls/rooms/join-by-code", {
        method: "POST",
        body: {
          roomCode: codeInput.trim().toUpperCase(),
          videoEnabled: callPreferenceVideo,
        },
      });
      setJoinCodeOpen(false);
      setCodeInput("");
      if (res.room) enterCallRoom(res.room, callPreferenceVideo);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Invalid room code.");
    }
  };

  const handleRandomCall = async (withVideo = callPreferenceVideo) => {
    excludedRandomIdsRef.current.clear();
    setCallPreferenceVideo(withVideo);
    try {
      const res = await apiRequest<{ room: CallRoomSummary }>("/api/calls/random", {
        method: "POST",
        body: {
          topic: "Random 1-on-1 English Practice",
          videoEnabled: withVideo,
        },
      });
      if (res.room) enterCallRoom(res.room, withVideo);
    } catch (err) {
      setBanner(
        err instanceof Error
          ? err.message
          : "No free students available right now. Try creating a public room!"
      );
    }
  };

  const handleRespondInvite = async (roomId: string, action: "accept" | "decline", withVideo = true) => {
    try {
      if (action === "decline") {
        await apiRequest(`/api/calls/rooms/${roomId}/respond`, {
          method: "POST",
          body: { action: "decline" },
        });
        loadLobby();
        return;
      }
      const res = await apiRequest<{ room: CallRoomSummary }>(`/api/calls/rooms/${roomId}/respond`, {
        method: "POST",
        body: { action: "accept", videoEnabled: withVideo },
      });
      if (res.room) enterCallRoom(res.room, withVideo);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not respond to call invite.");
    }
  };

  // ACTIVE CALL VIEW
  if (activeRoom) {
    return (
      <ActiveCallStage
        room={activeRoom}
        audioMuted={audioMuted}
        videoEnabled={videoEnabled}
        connectionState={connectionState}
        remoteStreams={remoteStreams}
        localVideoRef={localVideoRef}
        canSwitchCamera={canSwitchCamera}
        skipBusy={skipBusy}
        onToggleMic={handleToggleMic}
        onToggleVideo={handleToggleVideo}
        onSwitchCamera={handleSwitchCamera}
        onSkipRandomPartner={handleSkipRandomPartner}
        onLeaveCall={handleLeaveCall}
      />
    );
  }

  // CALL LOBBY VIEW
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#7C3AED] to-[#DB2777] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <Video className="h-3.5 w-3.5" /> Live Video & Audio Speaking Practice
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
            Practice Real Conversations
          </h1>
          <p className="mt-1 text-sm text-pink-100/90">
            Call students 1-on-1, match randomly, or join group English speaking rooms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-2xl bg-white/15 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setCallPreferenceVideo(true)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 transition ${
                callPreferenceVideo ? "bg-white text-[#7C3AED]" : "text-white"
              }`}
            >
              <Video className="h-3.5 w-3.5" /> Video
            </button>
            <button
              type="button"
              onClick={() => setCallPreferenceVideo(false)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 transition ${
                !callPreferenceVideo ? "bg-white text-[#7C3AED]" : "text-white"
              }`}
            >
              <Phone className="h-3.5 w-3.5" /> Audio
            </button>
          </div>
          <button
            type="button"
            onClick={() => handleRandomCall(callPreferenceVideo)}
            className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#7C3AED] shadow-md hover:bg-pink-50"
          >
            <Shuffle className="h-4 w-4" /> Random 1-on-1
          </button>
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

      {/* Ringing invites directly inside Call Lobby */}
      {incomingInvites.map((inv) => (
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
              <p className="text-xs text-slate-500 dark:text-slate-300">{inv.topic || inv.title}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleRespondInvite(inv.id, "decline")}
              className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => handleRespondInvite(inv.id, "accept", false)}
              className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0E6B3B] dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300"
            >
              Audio Only
            </button>
            <button
              type="button"
              onClick={() => handleRespondInvite(inv.id, "accept", true)}
              className="rounded-xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white"
            >
              Accept Video
            </button>
          </div>
        </div>
      ))}

      {banner && <StatusBanner tone="warning" message={banner} onDismiss={() => setBanner(null)} />}

      {/* 3-Tab Switcher + Refresh matching CallLobbyScreen.kt */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(
            [
              { id: "public", label: `Public Rooms (${publicRooms.length})`, icon: Users },
              { id: "private", label: `Private Rooms (${privateRooms.length})`, icon: Lock },
              { id: "direct", label: "1-on-1 Students", icon: Phone },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setLobbyTab(id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                lobbyTab === id
                  ? "bg-[#7C3AED] text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            loadLobby();
            if (lobbyTab === "direct") searchStudents(studentQuery);
          }}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadLobby} />
      ) : (
        <>
          {/* TAB 1: PUBLIC ROOMS */}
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
                          <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-bold text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                            {r.participantCount}/{r.maxParticipants} active
                          </span>
                          <span className="text-[11px] font-bold uppercase text-slate-400">
                            {r.learningLevel}
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-base font-extrabold">{r.title}</h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Host: {r.hostName} • {r.topic}
                        </p>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleJoinRoom(r.id, true)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#7C3AED] py-2.5 text-xs font-bold text-white hover:bg-purple-700"
                        >
                          <Video className="h-3.5 w-3.5" /> Video
                        </button>
                        <button
                          type="button"
                          onClick={() => handleJoinRoom(r.id, false)}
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

          {/* TAB 2: PRIVATE ROOMS */}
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
                    className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#7C3AED] px-5 py-2.5 text-xs font-bold text-white"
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
                        <span className="rounded-full bg-pink-50 px-2.5 py-0.5 font-mono text-xs font-bold text-pink-700 dark:bg-pink-950/60 dark:text-pink-300">
                          Code: {r.roomCode}
                        </span>
                        <h3 className="mt-2 font-display text-base font-extrabold">{r.title}</h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {r.participantCount}/{r.maxParticipants} active • {r.topic}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJoinRoom(r.id, callPreferenceVideo)}
                        className="mt-4 w-full rounded-2xl bg-slate-900 py-2.5 text-xs font-bold text-white dark:bg-slate-700"
                      >
                        Rejoin Room
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 3: 1-ON-1 DIRECT STUDENTS & RECENT CALLS */}
          {lobbyTab === "direct" && (
            <section className="space-y-6">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Search students by name to start a 1-on-1 call..."
                    className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#7C3AED] dark:border-slate-700 dark:bg-[#131C31]"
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
                        <StudentAvatar name={st.name} size="md" />
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                            {st.name}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500">{st.badge}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDirectStudentCall(st.id, false)}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                          title="Audio Call"
                          aria-label={`Audio call ${st.name}`}
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDirectStudentCall(st.id, true)}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C3AED] text-white hover:bg-purple-700"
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
                      const canRejoin = dc.status === "active" || dc.status === "ringing";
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
                              {dc.isRandom ? "Random Match" : "Direct"} • Status: {dc.status} •{" "}
                              {new Date(dc.createdAt).toLocaleString()}
                            </p>
                          </div>
                          {canRejoin && (
                            <button
                              type="button"
                              onClick={() => handleJoinRoom(dc.id, callPreferenceVideo)}
                              className="rounded-xl bg-[#7C3AED] px-3.5 py-1.5 text-xs font-bold text-white"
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

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">Target Level</label>
            <select
              value={roomLevel}
              onChange={(e) => setRoomLevel(e.target.value as typeof roomLevel)}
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
            className="w-full rounded-2xl bg-[#7C3AED] py-3 text-sm font-bold text-white"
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
            className="w-full rounded-2xl bg-[#7C3AED] py-3 text-sm font-bold text-white"
          >
            Join Private Room
          </button>
        </form>
      </ModalWrapper>
    </div>
  );
}
