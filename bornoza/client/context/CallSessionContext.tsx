import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ApiError, apiRequest } from "../lib/apiClient";
import { queryClient, queryKeys } from "../lib/queryClient";
import { useDocumentVisible } from "../lib/useDocumentVisible";
import { CallIceServer, CallRoomSummary, CallSignalMessage } from "../types/api";
import { useAuth } from "./AuthContext";

const DEFAULT_ICE_SERVERS: CallIceServer[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun2.l.google.com:19302",
    ],
  },
  { urls: ["stun:stun.cloudflare.com:3478"] },
];

export interface CallTransportInfo {
  provider?: string;
  providerLabel?: string;
  iceServers?: CallIceServer[];
}

interface JoinCallResponse {
  room: CallRoomSummary;
  transport?: CallTransportInfo;
}

interface CallSessionContextValue {
  activeRoom: CallRoomSummary | null;
  isMinimized: boolean;
  isRandomSession: boolean;
  isSearchingRandom: boolean;
  randomAttemptCount: number;
  randomStatusText: string | null;
  providerLabel: string;
  audioMuted: boolean;
  videoEnabled: boolean;
  connectionState: string;
  canSwitchCamera: boolean;
  skipBusy: boolean;
  elapsedSeconds: number;
  banner: string | null;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  incomingCall: CallRoomSummary | null;
  setBanner: (msg: string | null) => void;
  setIceServersConfig: (servers?: CallIceServer[]) => void;
  startDirectCall: (targetUserId: string, withVideo: boolean) => Promise<boolean>;
  startRandomCall: (withVideo: boolean) => Promise<boolean>;
  createGroupRoom: (params: {
    mode: "group_public" | "group_private";
    title: string;
    topic: string;
    learningLevel: "all" | "beginner" | "intermediate" | "advanced";
    withVideo: boolean;
  }) => Promise<boolean>;
  joinRoom: (roomId: string, withVideo: boolean, roomCode?: string) => Promise<boolean>;
  joinPrivateByCode: (roomCode: string, withVideo: boolean) => Promise<boolean>;
  acceptIncomingInvite: (roomId: string, withVideo: boolean) => Promise<boolean>;
  declineIncomingInvite: (roomId: string) => Promise<void>;
  skipRandomPartner: () => Promise<void>;
  toggleMic: () => void;
  toggleVideo: () => Promise<void>;
  switchCamera: () => Promise<void>;
  leaveCall: (endForAll?: boolean) => Promise<void>;
  minimizeCall: () => void;
  restoreCall: () => void;
}

const CallSessionContext = createContext<CallSessionContextValue | null>(null);

function playSoftRingTone() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // ignore browser autoplay restriction
  }
}

async function tunePeerSenders(pc: RTCPeerConnection) {
  for (const sender of pc.getSenders()) {
    const kind = sender.track?.kind;
    if (!kind) continue;
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      if (kind === "video") {
        params.encodings[0].maxBitrate = 850_000;
        params.encodings[0].maxFramerate = 30;
        if ("degradationPreference" in params) {
          params.degradationPreference = "maintain-framerate";
        }
      } else if (kind === "audio") {
        params.encodings[0].maxBitrate = 64_000;
      }
      await sender.setParameters(params);
    } catch {
      // Some browsers restrict setParameters before negotiation completes
    }
  }
}

export function CallSessionProvider({ children }: { children: React.ReactNode }) {
  const { firebaseUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isVisible = useDocumentVisible();
  const uid = firebaseUser?.uid || "anon";

  const [activeRoom, setActiveRoom] = useState<CallRoomSummary | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isRandomSession, setIsRandomSession] = useState(false);
  const [isSearchingRandom, setIsSearchingRandom] = useState(false);
  const [randomAttemptCount, setRandomAttemptCount] = useState(0);
  const [randomStatusText, setRandomStatusText] = useState<string | null>(null);
  const [providerLabel, setProviderLabel] = useState("Free P2P ($0)");
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [connectionState, setConnectionState] = useState("connecting");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [skipBusy, setSkipBusy] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [incomingCall, setIncomingCall] = useState<CallRoomSummary | null>(null);

  const activeRoomRef = useRef<CallRoomSummary | null>(null);
  const isMinimizedRef = useRef(false);
  const iceServersRef = useRef<CallIceServer[]>(DEFAULT_ICE_SERVERS);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const dataChannelsRef = useRef<Map<string, RTCDataChannel>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const lastSignalIsoRef = useRef<string | undefined>(undefined);
  const audioMutedRef = useRef(false);
  const videoEnabledRef = useRef(true);
  const facingModeRef = useRef<"user" | "environment">("user");
  const isRandomSessionRef = useRef(false);
  const excludedRandomIdsRef = useRef<Set<string>>(new Set());
  const randomAttemptCounterRef = useRef(0);
  const peerEverJoinedRef = useRef(false);
  const ringStartedAtRef = useRef(0);
  const connectedSinceMsRef = useRef<number | null>(null);
  const pendingExpandRoomIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  useEffect(() => {
    isMinimizedRef.current = isMinimized;
  }, [isMinimized]);

  useEffect(() => {
    audioMutedRef.current = audioMuted;
  }, [audioMuted]);

  useEffect(() => {
    videoEnabledRef.current = videoEnabled;
  }, [videoEnabled]);

  useEffect(() => {
    facingModeRef.current = facingMode;
  }, [facingMode]);

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((devices) => {
        const videoInputs = devices.filter((d) => d.kind === "videoinput");
        setCanSwitchCamera(videoInputs.length > 1);
      })
      .catch(() => {});
  }, []);

  const setIceServersConfig = useCallback((servers?: CallIceServer[]) => {
    if (servers && servers.length > 0) {
      iceServersRef.current = servers;
    }
  }, []);

  const broadcastDataControl = useCallback((payloadObj: Record<string, unknown>) => {
    const raw = JSON.stringify(payloadObj);
    dataChannelsRef.current.forEach((dc) => {
      if (dc.readyState === "open") {
        try {
          dc.send(raw);
        } catch {
          // ignore transient channel send errors
        }
      }
    });
  }, []);

  const closeSinglePeer = useCallback((peerUserId: string) => {
    const dc = dataChannelsRef.current.get(peerUserId);
    if (dc) {
      try {
        dc.close();
      } catch {
        // ignore
      }
      dataChannelsRef.current.delete(peerUserId);
    }
    const pc = peersRef.current.get(peerUserId);
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.ondatachannel = null;
        pc.close();
      } catch {
        // ignore
      }
      peersRef.current.delete(peerUserId);
    }
    pendingIceRef.current.delete(peerUserId);
    remoteStreamsRef.current.delete(peerUserId);
    setRemoteStreams((prev) => {
      if (!(peerUserId in prev)) return prev;
      const copy = { ...prev };
      delete copy[peerUserId];
      return copy;
    });
  }, []);

  const closePeersOnly = useCallback(() => {
    Array.from(peersRef.current.keys()).forEach((peerId) => closeSinglePeer(peerId));
    dataChannelsRef.current.clear();
    peersRef.current.clear();
    pendingIceRef.current.clear();
    remoteStreamsRef.current.clear();
    setRemoteStreams({});
    seenSignalsRef.current.clear();
    lastSignalIsoRef.current = undefined;
    connectedSinceMsRef.current = null;
    setElapsedSeconds(0);
    setConnectionState("connecting");
  }, [closeSinglePeer]);

  const cleanupMediaAndPeers = useCallback(() => {
    broadcastDataControl({ type: "bye" });
    closePeersOnly();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
  }, [broadcastDataControl, closePeersOnly]);

  const finishCallLocally = useCallback(
    (notice: string | null) => {
      isRandomSessionRef.current = false;
      setIsRandomSession(false);
      setIsSearchingRandom(false);
      setRandomStatusText(null);
      cleanupMediaAndPeers();
      activeRoomRef.current = null;
      setActiveRoom(null);
      setIsMinimized(false);
      setElapsedSeconds(0);
      if (notice) setBanner(notice);
      void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
      if (location.pathname.startsWith("/calls") && new URLSearchParams(location.search).get("room")) {
        navigate("/calls", { replace: true });
      }
    },
    [cleanupMediaAndPeers, location.pathname, location.search, navigate, uid]
  );

  // Elapsed live timer while connected or in multi-party room
  useEffect(() => {
    if (!activeRoom) {
      setElapsedSeconds(0);
      return;
    }
    const hasPeer = activeRoom.participants.some((p) => !p.isSelf);
    const isGroup = activeRoom.mode === "group_public" || activeRoom.mode === "group_private";
    if (!isGroup && !hasPeer && connectionState !== "connected") {
      setElapsedSeconds(0);
      return;
    }
    if (!connectedSinceMsRef.current) {
      connectedSinceMsRef.current = activeRoom.startedAt
        ? Date.parse(activeRoom.startedAt) || Date.now()
        : Date.now();
    }
    const update = () => {
      const base = connectedSinceMsRef.current || Date.now();
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [activeRoom?.id, activeRoom?.mode, activeRoom?.startedAt, activeRoom?.participants.length, connectionState]);

  const ensureLocalMedia = useCallback(async (wantVideo: boolean): Promise<MediaStream | null> => {
    const existing = localStreamRef.current;
    if (existing) {
      existing.getAudioTracks().forEach((t) => {
        t.enabled = !audioMutedRef.current;
      });
      existing.getVideoTracks().forEach((t) => {
        t.enabled = wantVideo;
      });
      if (!wantVideo || existing.getVideoTracks().length > 0) {
        setLocalStream(existing);
        return existing;
      }
      existing.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: wantVideo
          ? {
              facingMode: facingModeRef.current,
              width: { ideal: 640, max: 1280 },
              height: { ideal: 480, max: 720 },
              frameRate: { ideal: 24, max: 30 },
            }
          : false,
      });
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !audioMutedRef.current;
      });
      stream.getVideoTracks().forEach((t) => {
        t.enabled = wantVideo;
      });
      localStreamRef.current = stream;
      setLocalStream(stream);
      return stream;
    } catch {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        audioOnly.getAudioTracks().forEach((t) => {
          t.enabled = !audioMutedRef.current;
        });
        localStreamRef.current = audioOnly;
        setLocalStream(audioOnly);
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
  }, []);

  const flushPendingIce = useCallback(async (peerUserId: string, pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current.get(peerUserId);
    if (!queue?.length || !pc.remoteDescription) return;
    pendingIceRef.current.delete(peerUserId);
    for (const candidateInit of queue) {
      await pc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
    }
  }, []);

  const wireDataChannel = useCallback(
    (peerUserId: string, dc: RTCDataChannel) => {
      dataChannelsRef.current.set(peerUserId, dc);
      dc.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data || "{}")) as {
            type?: string;
            audioMuted?: boolean;
            videoEnabled?: boolean;
          };
          if (msg.type === "bye") {
            const roomNow = activeRoomRef.current;
            if (roomNow && (roomNow.mode === "direct" || roomNow.mode === "random")) {
              finishCallLocally("Call ended.");
            } else {
              closeSinglePeer(peerUserId);
            }
          } else if (msg.type === "media") {
            setActiveRoom((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                participants: prev.participants.map((p) =>
                  p.userId === peerUserId
                    ? {
                        ...p,
                        audioMuted:
                          typeof msg.audioMuted === "boolean" ? msg.audioMuted : p.audioMuted,
                        videoEnabled:
                          typeof msg.videoEnabled === "boolean" ? msg.videoEnabled : p.videoEnabled,
                      }
                    : p
                ),
              };
            });
          }
        } catch {
          // ignore malformed control message
        }
      };
      dc.onopen = () => {
        try {
          dc.send(
            JSON.stringify({
              type: "media",
              audioMuted: audioMutedRef.current,
              videoEnabled: videoEnabledRef.current,
            })
          );
        } catch {
          // ignore
        }
      };
      dc.onclose = () => {
        if (dataChannelsRef.current.get(peerUserId) === dc) {
          dataChannelsRef.current.delete(peerUserId);
        }
      };
    },
    [closeSinglePeer, finishCallLocally]
  );

  const getOrCreatePeer = useCallback(
    (roomId: string, peerUserId: string, selfId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current.length ? iceServersRef.current : DEFAULT_ICE_SERVERS,
        iceCandidatePoolSize: 4,
      });

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      if (selfId && selfId < peerUserId) {
        try {
          const dc = pc.createDataChannel("control", { ordered: true });
          wireDataChannel(peerUserId, dc);
        } catch {
          // ignore if unsupported
        }
      }

      pc.ondatachannel = (ev) => {
        if (ev.channel) {
          wireDataChannel(peerUserId, ev.channel);
        }
      };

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
        const incomingTrack = ev.track;
        const evStream = ev.streams?.[0];
        let stream = remoteStreamsRef.current.get(peerUserId);
        if (!stream) {
          stream = evStream ? new MediaStream(evStream.getTracks()) : new MediaStream();
        } else if (evStream) {
          evStream.getTracks().forEach((t) => {
            if (!stream!.getTracks().some((existingTrack) => existingTrack.id === t.id)) {
              stream!.addTrack(t);
            }
          });
        }
        if (
          incomingTrack &&
          !stream.getTracks().some((existingTrack) => existingTrack.id === incomingTrack.id)
        ) {
          stream.getTracks()
            .filter((t) => t.kind === incomingTrack.kind && t.id !== incomingTrack.id)
            .forEach((old) => stream!.removeTrack(old));
          stream.addTrack(incomingTrack);
        }
        const updated = new MediaStream(stream.getTracks());
        remoteStreamsRef.current.set(peerUserId, updated);
        setRemoteStreams((prev) => ({ ...prev, [peerUserId]: updated }));
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === "connected") {
          setConnectionState("connected");
          void tunePeerSenders(pc);
        } else if (st === "connecting" || st === "new") {
          setConnectionState("connecting");
        } else if (st === "disconnected") {
          setConnectionState("reconnecting");
        } else if (st === "failed") {
          setConnectionState("reconnecting");
          if (selfId && selfId < peerUserId) {
            pc.restartIce();
            pc.createOffer({ iceRestart: true })
              .then(async (offer) => {
                await pc.setLocalDescription(offer);
                await apiRequest(`/api/calls/rooms/${roomId}/signal`, {
                  method: "POST",
                  body: {
                    toUserId: peerUserId,
                    type: "renegotiate",
                    payload: JSON.stringify(offer),
                  },
                });
              })
              .catch(() => {});
          }
        }
      };

      peersRef.current.set(peerUserId, pc);
      return pc;
    },
    [wireDataChannel]
  );

  const enterCallRoom = useCallback(
    async (
      joined: JoinCallResponse,
      withVideo: boolean,
      options: { isRandom?: boolean; attemptCount?: number } = {}
    ) => {
      if (joined.transport?.iceServers?.length) {
        iceServersRef.current = joined.transport.iceServers;
      }
      if (joined.transport?.providerLabel) {
        setProviderLabel(joined.transport.providerLabel);
      }
      closePeersOnly();
      const randomFlag = Boolean(options.isRandom || joined.room.isRandom || joined.room.mode === "random");
      isRandomSessionRef.current = randomFlag;
      setIsRandomSession(randomFlag);
      setIsSearchingRandom(false);
      setRandomStatusText(
        randomFlag && joined.room.participantCount <= 1
          ? `Ringing ${joined.room.targetName || "free student"}...`
          : null
      );
      if (typeof options.attemptCount === "number") {
        setRandomAttemptCount(options.attemptCount);
      }

      setAudioMuted(false);
      audioMutedRef.current = false;
      setVideoEnabled(withVideo);
      videoEnabledRef.current = withVideo;
      peerEverJoinedRef.current = joined.room.participantCount > 1;
      ringStartedAtRef.current = Date.now();
      setIncomingCall(null);
      setIsMinimized(false);
      pendingExpandRoomIdRef.current = joined.room.id;
      await ensureLocalMedia(withVideo);
      activeRoomRef.current = joined.room;
      setActiveRoom(joined.room);

      const targetUrl = `/calls?room=${encodeURIComponent(joined.room.id)}${withVideo ? "" : "&audioOnly=1"}`;
      if (`${location.pathname}${location.search}` !== targetUrl) {
        navigate(targetUrl);
      } else {
        pendingExpandRoomIdRef.current = null;
      }
    },
    [closePeersOnly, ensureLocalMedia, location.pathname, location.search, navigate]
  );

  // Sync minimize state cleanly whenever user navigates away from /calls?room=... (e.g. Browser Back press or bottom nav)
  useEffect(() => {
    if (!activeRoom && !isSearchingRandom) {
      pendingExpandRoomIdRef.current = null;
      return;
    }
    const onCallsPath = location.pathname.startsWith("/calls");
    const urlRoom = new URLSearchParams(location.search).get("room");
    if (activeRoom && pendingExpandRoomIdRef.current === activeRoom.id) {
      if (onCallsPath && urlRoom === activeRoom.id) {
        pendingExpandRoomIdRef.current = null;
      }
      return;
    }
    if (!onCallsPath || (activeRoom && !urlRoom)) {
      setIsMinimized(true);
    }
  }, [location.pathname, location.search, activeRoom?.id, isSearchingRandom]);

  const minimizeCall = useCallback(() => {
    if (!activeRoomRef.current && !isSearchingRandom) return;
    pendingExpandRoomIdRef.current = null;
    setIsMinimized(true);
    if (location.pathname.startsWith("/calls") && new URLSearchParams(location.search).get("room")) {
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
      if (idx > 0) {
        navigate(-1);
      } else {
        navigate("/calls", { replace: true });
      }
    }
  }, [isSearchingRandom, location.pathname, location.search, navigate]);

  const restoreCall = useCallback(() => {
    const room = activeRoomRef.current;
    if (!room && !isSearchingRandom) return;
    setIsMinimized(false);
    if (room) {
      const targetUrl = `/calls?room=${encodeURIComponent(room.id)}${videoEnabledRef.current ? "" : "&audioOnly=1"}`;
      if (`${location.pathname}${location.search}` !== targetUrl) {
        navigate(targetUrl);
      }
    } else if (!location.pathname.startsWith("/calls")) {
      navigate("/calls");
    }
  }, [isSearchingRandom, location.pathname, location.search, navigate]);

  const leaveCall = useCallback(
    async (endForAll = false) => {
      const room = activeRoomRef.current;
      isRandomSessionRef.current = false;
      setIsRandomSession(false);
      setIsSearchingRandom(false);
      setRandomStatusText(null);
      excludedRandomIdsRef.current.clear();
      randomAttemptCounterRef.current = 0;

      cleanupMediaAndPeers();
      activeRoomRef.current = null;
      setActiveRoom(null);
      setIsMinimized(false);
      setElapsedSeconds(0);

      if (location.pathname.startsWith("/calls") && new URLSearchParams(location.search).get("room")) {
        navigate("/calls", { replace: true });
      }

      if (!room) return;
      const isOneOnOne = room.mode === "direct" || room.mode === "random";
      if (isOneOnOne && room.status === "ringing") {
        const action = room.isHost ? "cancel" : "decline";
        await apiRequest(`/api/calls/rooms/${room.id}/respond`, {
          method: "POST",
          body: { action },
          keepalive: true,
        }).catch(() => {});
      } else {
        await apiRequest(`/api/calls/rooms/${room.id}/leave`, {
          method: "POST",
          body: endForAll ? { endRoom: true } : {},
          keepalive: true,
        }).catch(() => {});
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
    },
    [cleanupMediaAndPeers, location.pathname, location.search, navigate, uid]
  );

  // Best-effort cancel/leave if browser tab closes mid-call
  useEffect(() => {
    const handleUnload = () => {
      const room = activeRoomRef.current;
      if (!room) return;
      const isOneOnOne = room.mode === "direct" || room.mode === "random";
      if (isOneOnOne && room.status === "ringing") {
        void apiRequest(`/api/calls/rooms/${room.id}/respond`, {
          method: "POST",
          body: { action: room.isHost ? "cancel" : "decline" },
          keepalive: true,
        }).catch(() => {});
      } else {
        void apiRequest(`/api/calls/rooms/${room.id}/leave`, {
          method: "POST",
          body: {},
          keepalive: true,
        }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, []);

  // Clean up call if user signs out
  useEffect(() => {
    if (!firebaseUser?.uid && (activeRoomRef.current || isSearchingRandom)) {
      finishCallLocally(null);
    }
  }, [firebaseUser?.uid, finishCallLocally, isSearchingRandom]);

  const skipRandomPartner = useCallback(async () => {
    const room = activeRoomRef.current;
    if (!room || skipBusy) return;
    setSkipBusy(true);
    setIsSearchingRandom(true);
    randomAttemptCounterRef.current += 1;
    setRandomAttemptCount(randomAttemptCounterRef.current);
    setRandomStatusText("Connecting you to the next free student...");

    const partner = room.participants.find((p) => !p.isSelf);
    if (partner?.userId) excludedRandomIdsRef.current.add(partner.userId);
    if (room.targetUserId) excludedRandomIdsRef.current.add(room.targetUserId);

    try {
      const res = await apiRequest<JoinCallResponse>("/api/calls/random", {
        method: "POST",
        body: {
          previousRoomId: room.id,
          excludeUserIds: Array.from(excludedRandomIdsRef.current),
          topic: "Random 1-on-1 English Practice",
          audioMuted: audioMutedRef.current,
          videoEnabled: videoEnabledRef.current,
        },
      });
      if (res.room) {
        await enterCallRoom(res, videoEnabledRef.current, {
          isRandom: true,
          attemptCount: randomAttemptCounterRef.current,
        });
      }
    } catch (err) {
      finishCallLocally(
        err instanceof Error
          ? err.message
          : "No other free students right now. Try again shortly."
      );
    } finally {
      setSkipBusy(false);
    }
  }, [enterCallRoom, finishCallLocally, skipBusy]);

  // Active call heartbeat & fast WebRTC signaling loop
  useEffect(() => {
    if (!activeRoom) return;
    const roomId = activeRoom.id;
    let cancelled = false;
    let inFlight = false;
    let timerId: number | undefined;
    const controller = new AbortController();

    const scheduleNext = (ms: number) => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        void poll();
      }, ms);
    };

    const poll = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      let nextDelay = 1800;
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

        // Overlap cursor by 350ms (deduplicated via seenSignalsRef) so simultaneous signals are never skipped
        const serverMs = Date.parse(res.serverTime);
        if (!Number.isNaN(serverMs)) {
          lastSignalIsoRef.current = new Date(Math.max(0, serverMs - 350)).toISOString();
        } else {
          lastSignalIsoRef.current = res.serverTime;
        }

        if (res.room.participantCount > 1) {
          peerEverJoinedRef.current = true;
        }
        activeRoomRef.current = res.room;
        setActiveRoom(res.room);

        if (["ended", "declined", "missed"].includes(res.room.status)) {
          if (isRandomSessionRef.current && !peerEverJoinedRef.current) {
            const partnerId = res.room.isHost ? res.room.targetUserId : res.room.hostUserId;
            if (partnerId) excludedRandomIdsRef.current.add(partnerId);
            void skipRandomPartner();
            return;
          }
          const reasonLabel =
            res.room.status === "declined"
              ? "Call was declined."
              : res.room.status === "missed"
                ? "Partner did not answer."
                : "Call ended.";
          finishCallLocally(reasonLabel);
          return;
        }

        const selfParticipant = res.room.participants.find((p) => p.isSelf);
        const selfId = selfParticipant?.userId || "";
        const isOneOnOne = res.room.mode === "direct" || res.room.mode === "random";
        const activePeerIds = new Set(
          res.room.participants.filter((p) => !p.isSelf).map((p) => p.userId)
        );

        // Close stale peer connections if participant left
        Array.from(peersRef.current.keys()).forEach((peerId) => {
          if (!activePeerIds.has(peerId)) {
            closeSinglePeer(peerId);
          }
        });

        // Deterministic polite offer creation when selfId < peerId
        for (const peer of res.room.participants) {
          if (peer.isSelf || !selfId) continue;
          if (!peersRef.current.has(peer.userId) && selfId < peer.userId) {
            const pc = getOrCreatePeer(roomId, peer.userId, selfId);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await tunePeerSenders(pc);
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

        for (const sig of res.signals || []) {
          if (seenSignalsRef.current.has(sig.id)) continue;
          seenSignalsRef.current.add(sig.id);

          if (sig.type === "bye") {
            if (isOneOnOne) {
              finishCallLocally("Call ended.");
              return;
            }
            closeSinglePeer(sig.fromUserId);
            continue;
          }

          const pc = getOrCreatePeer(roomId, sig.fromUserId, selfId);
          const parsed = JSON.parse(sig.payload) as RTCSessionDescriptionInit & RTCIceCandidateInit;

          if (sig.type === "offer" || sig.type === "renegotiate") {
            if (pc.signalingState !== "stable") {
              const polite = selfId > sig.fromUserId;
              if (!polite) continue;
              await pc.setLocalDescription({ type: "rollback" }).catch(() => {});
            }
            await pc.setRemoteDescription(new RTCSessionDescription(parsed));
            await flushPendingIce(sig.fromUserId, pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await tunePeerSenders(pc);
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

        // Fast 950ms polling while ringing or connecting so cancel/SDP arrives near-instantly
        const allConnected =
          res.room.status === "active" &&
          Array.from(peersRef.current.values()).every((p) => p.connectionState === "connected") &&
          peersRef.current.size > 0;
        nextDelay = allConnected ? 1800 : 950;
      } catch (err) {
        if (err instanceof ApiError && (err.status === 404 || err.code === "CALL_ENDED")) {
          finishCallLocally("Call ended.");
          return;
        }
      } finally {
        inFlight = false;
        scheduleNext(nextDelay);
      }
    };

    void poll();
    return () => {
      cancelled = true;
      controller.abort();
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [
    activeRoom?.id,
    closeSinglePeer,
    finishCallLocally,
    flushPendingIce,
    getOrCreatePeer,
    skipRandomPartner,
  ]);

  // Global incoming call invite polling on authenticated student routes (faster 2s check while banner is open so cancel closes it immediately)
  const isIncomingPollEligible =
    Boolean(firebaseUser?.uid) &&
    !activeRoom &&
    !isSearchingRandom &&
    !location.pathname.startsWith("/admin") &&
    isVisible;

  useEffect(() => {
    if (!isIncomingPollEligible) {
      if (!firebaseUser?.uid || activeRoom) {
        setIncomingCall(null);
      }
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let timerId: number | undefined;
    const controller = new AbortController();

    const pollInvites = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      let nextDelay = 4500;
      try {
        const res = await apiRequest<{ invites: CallRoomSummary[] }>("/api/calls/invites", {
          signal: controller.signal,
        });
        if (cancelled) return;
        const first = res.invites?.find((r) => r.status === "ringing") || null;
        setIncomingCall(first);
        nextDelay = first ? 2000 : 5000;
      } catch {
        // ignore aborted / transient error
      } finally {
        inFlight = false;
        if (!cancelled) {
          timerId = window.setTimeout(() => {
            void pollInvites();
          }, nextDelay);
        }
      }
    };

    void pollInvites();
    return () => {
      cancelled = true;
      controller.abort();
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [isIncomingPollEligible, firebaseUser?.uid, activeRoom?.id]);

  // Soft ringtone while an incoming invite is ringing
  useEffect(() => {
    if (!incomingCall || activeRoom) return;
    playSoftRingTone();
    const chime = window.setInterval(playSoftRingTone, 3200);
    return () => window.clearInterval(chime);
  }, [incomingCall?.id, activeRoom?.id]);

  const toggleMic = useCallback(() => {
    const next = !audioMutedRef.current;
    audioMutedRef.current = next;
    setAudioMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    broadcastDataControl({
      type: "media",
      audioMuted: next,
      videoEnabled: videoEnabledRef.current,
    });
  }, [broadcastDataControl]);

  const toggleVideo = useCallback(async () => {
    const next = !videoEnabledRef.current;
    videoEnabledRef.current = next;
    setVideoEnabled(next);

    if (next) {
      const stream = localStreamRef.current;
      if (!stream || stream.getVideoTracks().length === 0) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: facingModeRef.current,
              width: { ideal: 640, max: 1280 },
              height: { ideal: 480, max: 720 },
              frameRate: { ideal: 24, max: 30 },
            },
          });
          const track = camStream.getVideoTracks()[0];
          if (track) {
            const targetStream = stream || new MediaStream();
            targetStream.addTrack(track);
            localStreamRef.current = targetStream;
            setLocalStream(new MediaStream(targetStream.getTracks()));

            const roomId = activeRoomRef.current?.id;
            for (const [peerId, pc] of peersRef.current.entries()) {
              const videoSender = pc.getSenders().find((s) => s.track?.kind === "video");
              if (videoSender) {
                await videoSender.replaceTrack(track).catch(() => {});
              } else {
                pc.addTrack(track, targetStream);
                if (roomId) {
                  try {
                    const offer = await pc.createOffer();
                    await pc.setLocalDescription(offer);
                    await apiRequest(`/api/calls/rooms/${roomId}/signal`, {
                      method: "POST",
                      body: {
                        toUserId: peerId,
                        type: "renegotiate",
                        payload: JSON.stringify(offer),
                      },
                    });
                  } catch {
                    // ignore renegotiation failure
                  }
                }
              }
            }
          }
        } catch {
          videoEnabledRef.current = false;
          setVideoEnabled(false);
          setBanner("Could not access camera.");
          return;
        }
      } else {
        stream.getVideoTracks().forEach((t) => {
          t.enabled = true;
        });
      }
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
    }

    broadcastDataControl({
      type: "media",
      audioMuted: audioMutedRef.current,
      videoEnabled: videoEnabledRef.current,
    });
  }, [broadcastDataControl]);

  const switchCamera = useCallback(async () => {
    if (!localStreamRef.current) return;
    const nextFacing = facingModeRef.current === "user" ? "environment" : "user";
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: nextFacing,
          width: { ideal: 640, max: 1280 },
          height: { ideal: 480, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        },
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
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

      peersRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) sender.replaceTrack(newTrack).catch(() => {});
      });

      facingModeRef.current = nextFacing;
      setFacingMode(nextFacing);
    } catch {
      setBanner("Could not switch camera.");
    }
  }, []);

  const startDirectCall = useCallback(
    async (targetUserId: string, withVideo: boolean): Promise<boolean> => {
      try {
        const res = await apiRequest<JoinCallResponse>("/api/calls/rooms", {
          method: "POST",
          body: {
            mode: "direct",
            targetUserId,
            videoEnabled: withVideo,
            topic: withVideo ? "1-on-1 Video Practice" : "1-on-1 Audio Practice",
          },
        });
        if (res.room) {
          await enterCallRoom(res, withVideo);
          return true;
        }
        return false;
      } catch (err) {
        setBanner(err instanceof Error ? err.message : "Could not place call.");
        return false;
      }
    },
    [enterCallRoom]
  );

  const startRandomCall = useCallback(
    async (withVideo: boolean): Promise<boolean> => {
      excludedRandomIdsRef.current.clear();
      randomAttemptCounterRef.current = 1;
      setRandomAttemptCount(1);
      setIsSearchingRandom(true);
      setRandomStatusText("Finding a free student not in another call...");
      try {
        const res = await apiRequest<JoinCallResponse>("/api/calls/random", {
          method: "POST",
          body: {
            topic: "Random 1-on-1 English Practice",
            videoEnabled: withVideo,
          },
        });
        if (res.room) {
          await enterCallRoom(res, withVideo, { isRandom: true, attemptCount: 1 });
          return true;
        }
        setIsSearchingRandom(false);
        return false;
      } catch (err) {
        setIsSearchingRandom(false);
        setRandomStatusText(null);
        setBanner(
          err instanceof Error
            ? err.message
            : "No free students available right now. Try creating a public room!"
        );
        return false;
      }
    },
    [enterCallRoom]
  );

  const createGroupRoom = useCallback(
    async (params: {
      mode: "group_public" | "group_private";
      title: string;
      topic: string;
      learningLevel: "all" | "beginner" | "intermediate" | "advanced";
      withVideo: boolean;
    }): Promise<boolean> => {
      try {
        const res = await apiRequest<JoinCallResponse>("/api/calls/rooms", {
          method: "POST",
          body: {
            mode: params.mode,
            title: params.title.trim() || "English Speaking Practice",
            topic: params.topic.trim(),
            learningLevel: params.learningLevel,
            videoEnabled: params.withVideo,
          },
        });
        if (res.room) {
          await enterCallRoom(res, params.withVideo);
          return true;
        }
        return false;
      } catch (err) {
        setBanner(err instanceof Error ? err.message : "Could not create room.");
        return false;
      }
    },
    [enterCallRoom]
  );

  const joinRoom = useCallback(
    async (roomId: string, withVideo: boolean, roomCode?: string): Promise<boolean> => {
      try {
        const res = await apiRequest<JoinCallResponse>(`/api/calls/rooms/${roomId}/join`, {
          method: "POST",
          body: { audioMuted: false, videoEnabled: withVideo, ...(roomCode ? { roomCode } : {}) },
        });
        if (res.room) {
          await enterCallRoom(res, withVideo);
          return true;
        }
        return false;
      } catch (err) {
        setBanner(err instanceof Error ? err.message : "Could not join call room.");
        return false;
      }
    },
    [enterCallRoom]
  );

  const joinPrivateByCode = useCallback(
    async (roomCode: string, withVideo: boolean): Promise<boolean> => {
      try {
        const res = await apiRequest<JoinCallResponse>("/api/calls/rooms/join-by-code", {
          method: "POST",
          body: {
            roomCode: roomCode.trim().toUpperCase(),
            videoEnabled: withVideo,
          },
        });
        if (res.room) {
          await enterCallRoom(res, withVideo);
          return true;
        }
        return false;
      } catch (err) {
        setBanner(err instanceof Error ? err.message : "Invalid room code.");
        return false;
      }
    },
    [enterCallRoom]
  );

  const acceptIncomingInvite = useCallback(
    async (roomId: string, withVideo: boolean): Promise<boolean> => {
      try {
        setIncomingCall(null);
        const res = await apiRequest<JoinCallResponse>(`/api/calls/rooms/${roomId}/respond`, {
          method: "POST",
          body: { action: "accept", videoEnabled: withVideo },
        });
        if (res.room) {
          await enterCallRoom(res, withVideo);
          return true;
        }
        return false;
      } catch (err) {
        setBanner(err instanceof Error ? err.message : "Could not answer incoming call.");
        void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
        return false;
      }
    },
    [enterCallRoom, uid]
  );

  const declineIncomingInvite = useCallback(
    async (roomId: string) => {
      setIncomingCall((prev) => (prev?.id === roomId ? null : prev));
      await apiRequest(`/api/calls/rooms/${roomId}/respond`, {
        method: "POST",
        body: { action: "decline" },
      }).catch(() => {});
      void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
    },
    [uid]
  );

  useEffect(() => {
    return () => {
      cleanupMediaAndPeers();
    };
  }, [cleanupMediaAndPeers]);

  const value = useMemo<CallSessionContextValue>(
    () => ({
      activeRoom,
      isMinimized,
      isRandomSession,
      isSearchingRandom,
      randomAttemptCount,
      randomStatusText,
      providerLabel,
      audioMuted,
      videoEnabled,
      connectionState,
      canSwitchCamera,
      skipBusy,
      elapsedSeconds,
      banner,
      localStream,
      remoteStreams,
      incomingCall,
      setBanner,
      setIceServersConfig,
      startDirectCall,
      startRandomCall,
      createGroupRoom,
      joinRoom,
      joinPrivateByCode,
      acceptIncomingInvite,
      declineIncomingInvite,
      skipRandomPartner,
      toggleMic,
      toggleVideo,
      switchCamera,
      leaveCall,
      minimizeCall,
      restoreCall,
    }),
    [
      activeRoom,
      isMinimized,
      isRandomSession,
      isSearchingRandom,
      randomAttemptCount,
      randomStatusText,
      providerLabel,
      audioMuted,
      videoEnabled,
      connectionState,
      canSwitchCamera,
      skipBusy,
      elapsedSeconds,
      banner,
      localStream,
      remoteStreams,
      incomingCall,
      setIceServersConfig,
      startDirectCall,
      startRandomCall,
      createGroupRoom,
      joinRoom,
      joinPrivateByCode,
      acceptIncomingInvite,
      declineIncomingInvite,
      skipRandomPartner,
      toggleMic,
      toggleVideo,
      switchCamera,
      leaveCall,
      minimizeCall,
      restoreCall,
    ]
  );

  return <CallSessionContext.Provider value={value}>{children}</CallSessionContext.Provider>;
}

export function useCallSession() {
  const ctx = useContext(CallSessionContext);
  if (!ctx) {
    throw new Error("useCallSession must be used inside CallSessionProvider");
  }
  return ctx;
}
