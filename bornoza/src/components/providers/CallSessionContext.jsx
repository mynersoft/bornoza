"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, apiRequest } from "@/lib/apiClient";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { useDocumentVisible } from "@/hooks/useDocumentVisible";
import { useAuth } from "./AuthContext";

const DEFAULT_ICE_SERVERS = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun2.l.google.com:19302",
    ],
  },
  { urls: ["stun:stun.cloudflare.com:3478"] },
];

const CallSessionContext = createContext(null);
const LISTEN_CALLS_ANYWHERE_KEY = "bornoza_listen_calls_anywhere_v1";
const CALL_SYNC_CHANNEL = "bornoza_call_sync";

function getBrowserSearch() {
  if (typeof window === "undefined") return "";
  return window.location.search || "";
}

function getRoomParamFromBrowser() {
  return new URLSearchParams(getBrowserSearch()).get("room");
}

function playSoftRingTone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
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

async function tunePeerSenders(pc) {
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

export function CallSessionProvider({ children }) {
  const { firebaseUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || "/";
  const isVisible = useDocumentVisible();
  const uid = firebaseUser?.uid || "anon";

  const [activeRoom, setActiveRoom] = useState(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isRandomSession, setIsRandomSession] = useState(false);
  const [isSearchingRandom, setIsSearchingRandom] = useState(false);
  const [randomAttemptCount, setRandomAttemptCount] = useState(0);
  const [randomStatusText, setRandomStatusText] = useState(null);
  const [providerLabel, setProviderLabel] = useState("Free P2P ($0)");
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [connectionState, setConnectionState] = useState("connecting");
  const [facingMode, setFacingMode] = useState("user");
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [skipBusy, setSkipBusy] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [banner, setBanner] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [incomingCall, setIncomingCall] = useState(null);
  const [listenCallsAnywhere, setListenCallsAnywhere] = useState(true);
  const [randomQueueWaiting, setRandomQueueWaiting] = useState(false);

  const activeRoomRef = useRef(null);
  const isMinimizedRef = useRef(false);
  const iceServersRef = useRef(DEFAULT_ICE_SERVERS);
  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map());
  const dataChannelsRef = useRef(new Map());
  const remoteStreamsRef = useRef(new Map());
  const pendingIceRef = useRef(new Map());
  const seenSignalsRef = useRef(new Set());
  const lastSignalIsoRef = useRef(undefined);
  const audioMutedRef = useRef(false);
  const videoEnabledRef = useRef(true);
  const facingModeRef = useRef("user");
  const isRandomSessionRef = useRef(false);
  const randomQueueWaitingRef = useRef(false);
  const excludedRandomIdsRef = useRef(new Set());
  const randomAttemptCounterRef = useRef(0);
  const peerEverJoinedRef = useRef(false);
  const ringStartedAtRef = useRef(0);
  const connectedAccumMsRef = useRef(0);
  const connectedSpanStartMsRef = useRef(null);
  const lastSyncedConnectedSecRef = useRef(0);
  const pendingExpandRoomIdRef = useRef(null);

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
    randomQueueWaitingRef.current = randomQueueWaiting;
  }, [randomQueueWaiting]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(LISTEN_CALLS_ANYWHERE_KEY);
      setListenCallsAnywhere(saved !== "0");
    } catch {
      // ignore storage restriction
    }
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(CALL_SYNC_CHANNEL);
    ch.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.uid && uid && msg.uid !== uid) return;
      if (msg.type === "incoming_call") {
        if (!activeRoomRef.current) {
          setIncomingCall(msg.invite || null);
        }
      } else if (msg.type === "clear_incoming") {
        setIncomingCall((prev) =>
          !msg.roomId || prev?.id === msg.roomId ? null : prev
        );
      }
    };
    return () => {
      ch.close();
    };
  }, [uid]);

  const onCallsRoute = pathname.startsWith("/bornoza-talk") || pathname.startsWith("/random-video-call");
  const onChatRoute = pathname.startsWith("/chat");

  useEffect(() => {
    if (!onCallsRoute && !activeRoom?.id && !incomingCall?.id) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const videoInputs = devices.filter((d) => d.kind === "videoinput");
        setCanSwitchCamera(videoInputs.length > 1);
      })
      .catch(() => {});
  }, [onCallsRoute, activeRoom?.id, incomingCall?.id]);

  const broadcastIncomingSync = useCallback(
    (payload) => {
      if (typeof BroadcastChannel === "undefined") return;
      try {
        const ch = new BroadcastChannel(CALL_SYNC_CHANNEL);
        ch.postMessage({ ...payload, uid });
        ch.close();
      } catch {
        // ignore BroadcastChannel failures
      }
    },
    [uid]
  );

  const toggleListenCallsAnywhere = useCallback((nextVal) => {
    setListenCallsAnywhere((prev) => {
      const resolved = typeof nextVal === "boolean" ? nextVal : !prev;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(LISTEN_CALLS_ANYWHERE_KEY, resolved ? "1" : "0");
        } catch {
          // ignore
        }
      }
      return resolved;
    });
  }, []);

  const syncIncomingInvites = useCallback(
    (invites) => {
      if (activeRoomRef.current) return;
      const first = Array.isArray(invites)
        ? invites.find((r) => r.status === "ringing") || null
        : null;
      setIncomingCall((prev) => {
        if (prev?.id === first?.id) return prev;
        if (first) {
          broadcastIncomingSync({ type: "incoming_call", invite: first });
        } else if (prev?.id) {
          broadcastIncomingSync({ type: "clear_incoming", roomId: prev.id });
        }
        return first;
      });
    },
    [broadcastIncomingSync]
  );

  const setIceServersConfig = useCallback((servers) => {
    if (servers && servers.length > 0) {
      iceServersRef.current = servers;
    }
  }, []);

  const broadcastDataControl = useCallback((payloadObj) => {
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

  const getConnectedSeconds = useCallback(() => {
    const liveMs = connectedSpanStartMsRef.current !== null
      ? Math.max(0, Date.now() - connectedSpanStartMsRef.current)
      : 0;
    return Math.max(0, Math.floor((connectedAccumMsRef.current + liveMs) / 1000));
  }, []);

  const recomputeConnectionState = useCallback(() => {
    let anyConnected = false;
    let anyReconnecting = false;
    peersRef.current.forEach((peer) => {
      const st = peer.connectionState;
      if (st === "connected") anyConnected = true;
      else if (st === "disconnected" || st === "failed") anyReconnecting = true;
    });
    if (anyConnected) setConnectionState("connected");
    else if (anyReconnecting) setConnectionState("reconnecting");
    else setConnectionState("connecting");
  }, []);

  const closeSinglePeer = useCallback((peerUserId) => {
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
    recomputeConnectionState();
  }, [recomputeConnectionState]);

  const closePeersOnly = useCallback(() => {
    Array.from(peersRef.current.keys()).forEach((peerId) => closeSinglePeer(peerId));
    dataChannelsRef.current.clear();
    peersRef.current.clear();
    pendingIceRef.current.clear();
    remoteStreamsRef.current.clear();
    setRemoteStreams({});
    seenSignalsRef.current.clear();
    lastSignalIsoRef.current = undefined;
    connectedAccumMsRef.current = 0;
    connectedSpanStartMsRef.current = null;
    lastSyncedConnectedSecRef.current = 0;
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
    (notice, { skipFlush = false } = {}) => {
      const room = activeRoomRef.current;
      const connectedSec = getConnectedSeconds();
      const shouldFlush =
        !skipFlush &&
        room &&
        connectedSec > lastSyncedConnectedSecRef.current &&
        !((room.mode === "direct" || room.mode === "random") && room.status === "ringing");

      isRandomSessionRef.current = false;
      randomQueueWaitingRef.current = false;
      setRandomQueueWaiting(false);
      setIsRandomSession(false);
      setIsSearchingRandom(false);
      setRandomStatusText(null);
      cleanupMediaAndPeers();
      activeRoomRef.current = null;
      setActiveRoom(null);
      setIsMinimized(false);
      setElapsedSeconds(0);
      if (notice) setBanner(notice);

      if (shouldFlush) {
        void apiRequest(`/api/calls/rooms/${room.id}/leave`, {
          method: "POST",
          body: { connectedSeconds: connectedSec },
          keepalive: true,
        })
          .catch(() => {})
          .finally(() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
          });
      } else if (connectedSec > 0) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
      if (pathname.startsWith("/random-video-call") && getRoomParamFromBrowser()) {
        router.replace("/random-video-call");
      } else if (pathname.startsWith("/bornoza-talk") && getRoomParamFromBrowser()) {
        router.replace("/bornoza-talk");
      }
    },
    [cleanupMediaAndPeers, getConnectedSeconds, pathname, router, uid]
  );

  const hasRemoteParticipant = Boolean(activeRoom?.participants?.some((p) => !p.isSelf));
  const isActivelyConnected = Boolean(activeRoom && hasRemoteParticipant && connectionState === "connected");

  useEffect(() => {
    if (!activeRoom) {
      connectedAccumMsRef.current = 0;
      connectedSpanStartMsRef.current = null;
      setElapsedSeconds(0);
      return undefined;
    }
    if (!isActivelyConnected) {
      if (connectedSpanStartMsRef.current !== null) {
        connectedAccumMsRef.current += Math.max(0, Date.now() - connectedSpanStartMsRef.current);
        connectedSpanStartMsRef.current = null;
      }
      setElapsedSeconds(Math.floor(connectedAccumMsRef.current / 1000));
      return undefined;
    }
    if (connectedSpanStartMsRef.current === null) {
      connectedSpanStartMsRef.current = Date.now();
    }
    const update = () => {
      setElapsedSeconds(getConnectedSeconds());
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => {
      window.clearInterval(timer);
      if (connectedSpanStartMsRef.current !== null) {
        connectedAccumMsRef.current += Math.max(0, Date.now() - connectedSpanStartMsRef.current);
        connectedSpanStartMsRef.current = null;
      }
    };
  }, [activeRoom?.id, isActivelyConnected, getConnectedSeconds]);

  const ensureLocalMedia = useCallback(async (wantVideo) => {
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

  const flushPendingIce = useCallback(async (peerUserId, pc) => {
    const queue = pendingIceRef.current.get(peerUserId);
    if (!queue?.length || !pc.remoteDescription) return;
    pendingIceRef.current.delete(peerUserId);
    for (const candidateInit of queue) {
      await pc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
    }
  }, []);

  const wireDataChannel = useCallback(
    (peerUserId, dc) => {
      dataChannelsRef.current.set(peerUserId, dc);
      dc.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data || "{}"));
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
    (roomId, peerUserId, selfId) => {
      const existing = peersRef.current.get(peerUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current.length ? iceServersRef.current : DEFAULT_ICE_SERVERS,
        iceCandidatePoolSize: 4,
      });

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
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
            if (!stream.getTracks().some((existingTrack) => existingTrack.id === t.id)) {
              stream.addTrack(t);
            }
          });
        }
        if (
          incomingTrack &&
          !stream.getTracks().some((existingTrack) => existingTrack.id === incomingTrack.id)
        ) {
          stream
            .getTracks()
            .filter((t) => t.kind === incomingTrack.kind && t.id !== incomingTrack.id)
            .forEach((old) => stream.removeTrack(old));
          stream.addTrack(incomingTrack);
        }
        const updated = new MediaStream(stream.getTracks());
        remoteStreamsRef.current.set(peerUserId, updated);
        setRemoteStreams((prev) => ({ ...prev, [peerUserId]: updated }));
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        recomputeConnectionState();
        if (st === "connected") {
          void tunePeerSenders(pc);
        } else if (st === "failed") {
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
    [recomputeConnectionState, wireDataChannel]
  );

  const enterCallRoom = useCallback(
    async (joined, withVideo, options = {}) => {
      if (joined.transport?.iceServers?.length) {
        iceServersRef.current = joined.transport.iceServers;
      }
      if (joined.transport?.providerLabel) {
        setProviderLabel(joined.transport.providerLabel);
      }
      closePeersOnly();
      const randomFlag = Boolean(options.isRandom || joined.room.isRandom || joined.room.mode === "random");
      isRandomSessionRef.current = randomFlag;
      randomQueueWaitingRef.current = false;
      setRandomQueueWaiting(false);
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

      setAudioMuted(Boolean(options.audioMuted));
      audioMutedRef.current = Boolean(options.audioMuted);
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

      const baseRoute =
        pathname.startsWith("/random-video-call") || randomFlag
          ? "/random-video-call"
          : "/bornoza-talk";
      const targetUrl = `${baseRoute}?room=${encodeURIComponent(joined.room.id)}${withVideo ? "" : "&audioOnly=1"}`;
      if (`${pathname}${getBrowserSearch()}` !== targetUrl) {
        router.push(targetUrl);
      } else {
        pendingExpandRoomIdRef.current = null;
      }
    },
    [closePeersOnly, ensureLocalMedia, pathname, router]
  );

  useEffect(() => {
    if (!activeRoom && !isSearchingRandom) {
      pendingExpandRoomIdRef.current = null;
      return;
    }
    const onCallsPath = pathname.startsWith("/bornoza-talk") || pathname.startsWith("/random-video-call");
    const urlRoom = getRoomParamFromBrowser();
    if (activeRoom && pendingExpandRoomIdRef.current === activeRoom.id) {
      if (onCallsPath && urlRoom === activeRoom.id) {
        pendingExpandRoomIdRef.current = null;
      }
      return;
    }
    if (!onCallsPath || (activeRoom && !urlRoom && !pathname.startsWith("/random-video-call"))) {
      setIsMinimized(true);
    }
  }, [pathname, activeRoom?.id, isSearchingRandom]);

  const minimizeCall = useCallback(() => {
    if (!activeRoomRef.current && !isSearchingRandom) return;
    pendingExpandRoomIdRef.current = null;
    setIsMinimized(true);
    if (pathname.startsWith("/random-video-call") && getRoomParamFromBrowser()) {
      router.replace("/random-video-call");
    } else if (pathname.startsWith("/bornoza-talk") && getRoomParamFromBrowser()) {
      if (typeof window !== "undefined" && window.history.length > 1) {
        router.back();
      } else {
        router.replace("/bornoza-talk");
      }
    }
  }, [isSearchingRandom, pathname, router]);

  const restoreCall = useCallback(() => {
    const room = activeRoomRef.current;
    if (!room && !isSearchingRandom) return;
    setIsMinimized(false);
    const isRandom = isRandomSessionRef.current || room?.isRandom || room?.mode === "random";
    const baseRoute = isRandom ? "/random-video-call" : "/bornoza-talk";
    if (room) {
      const targetUrl = `${baseRoute}?room=${encodeURIComponent(room.id)}${videoEnabledRef.current ? "" : "&audioOnly=1"}`;
      if (`${pathname}${getBrowserSearch()}` !== targetUrl) {
        router.push(targetUrl);
      }
    } else if (!pathname.startsWith("/bornoza-talk") && !pathname.startsWith("/random-video-call")) {
      router.push(baseRoute);
    }
  }, [isSearchingRandom, pathname, router]);

  const leaveCall = useCallback(
    async (endForAll = false) => {
      const room = activeRoomRef.current;
      const connectedSec = getConnectedSeconds();
      isRandomSessionRef.current = false;
      randomQueueWaitingRef.current = false;
      setRandomQueueWaiting(false);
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

      if (pathname.startsWith("/random-video-call") && getRoomParamFromBrowser()) {
        router.replace("/random-video-call");
      } else if (pathname.startsWith("/bornoza-talk") && getRoomParamFromBrowser()) {
        router.replace("/bornoza-talk");
      }

      if (!room) {
        void apiRequest("/api/calls/random?searching=0").catch(() => {});
        return;
      }
      const isOneOnOne = room.mode === "direct" || room.mode === "random";
      if (isOneOnOne && room.status === "ringing") {
        const action = room.isHost ? "cancel" : "decline";
        await apiRequest(`/api/calls/rooms/${room.id}/respond`, {
          method: "POST",
          body: { action },
          keepalive: true,
        }).catch(() => {});
      } else {
        const leaveBody = {
          ...(endForAll ? { endRoom: true } : {}),
          ...(connectedSec > 0 ? { connectedSeconds: connectedSec } : {}),
        };
        await apiRequest(`/api/calls/rooms/${room.id}/leave`, {
          method: "POST",
          body: leaveBody,
          keepalive: true,
        }).catch(() => {});
      }
      if (connectedSec > 0) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
    },
    [cleanupMediaAndPeers, getConnectedSeconds, pathname, router, uid]
  );

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handleUnload = () => {
      const room = activeRoomRef.current;
      if (!room) return;
      const connectedSec = getConnectedSeconds();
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
          body: connectedSec > 0 ? { connectedSeconds: connectedSec } : {},
          keepalive: true,
        }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, [getConnectedSeconds]);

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

    const previousConnectedSec = getConnectedSeconds();
    try {
      const res = await apiRequest("/api/calls/random", {
        method: "POST",
        body: {
          previousRoomId: room.id,
          ...(previousConnectedSec > 0 ? { previousConnectedSeconds: previousConnectedSec } : {}),
          excludeUserIds: Array.from(excludedRandomIdsRef.current),
          topic: "Random 1-on-1 English Practice",
          audioMuted: audioMutedRef.current,
          videoEnabled: videoEnabledRef.current,
        },
      });
      if (previousConnectedSec > 0) {
        lastSyncedConnectedSecRef.current = Math.max(
          lastSyncedConnectedSecRef.current,
          previousConnectedSec
        );
        void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      }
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
  }, [enterCallRoom, finishCallLocally, getConnectedSeconds, skipBusy, uid]);

  useEffect(() => {
    if (!activeRoom) return;
    const roomId = activeRoom.id;
    let cancelled = false;
    let inFlight = false;
    let timerId;
    const controller = new AbortController();

    const scheduleNext = (ms) => {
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
        const connectedSec = getConnectedSeconds();
        const connectedQs = connectedSec > 0 ? `&connectedSeconds=${connectedSec}` : "";
        const res = await apiRequest(
          `/api/calls/rooms/${roomId}?audioMuted=${audioMutedRef.current ? "1" : "0"}&videoEnabled=${
            videoEnabledRef.current ? "1" : "0"
          }${afterQs}${connectedQs}`,
          { signal: controller.signal }
        );
        if (cancelled) return;
        if (connectedSec > lastSyncedConnectedSecRef.current) {
          lastSyncedConnectedSecRef.current = connectedSec;
        }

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

        Array.from(peersRef.current.keys()).forEach((peerId) => {
          if (!activePeerIds.has(peerId)) {
            closeSinglePeer(peerId);
          }
        });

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
          const parsed = JSON.parse(sig.payload);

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
    getConnectedSeconds,
    getOrCreatePeer,
    skipRandomPartner,
  ]);

  const isIncomingPollEligible =
    Boolean(firebaseUser?.uid) &&
    !activeRoom &&
    !pathname.startsWith("/admin") &&
    isVisible &&
    (onCallsRoute || onChatRoute || listenCallsAnywhere);

  useEffect(() => {
    if (!isIncomingPollEligible) {
      if (!firebaseUser?.uid || activeRoom) {
        setIncomingCall(null);
      }
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let errorStreak = 0;
    let timerId;
    const controller = new AbortController();
    const idleIntervalMs = onCallsRoute ? 15_000 : onChatRoute ? 20_000 : 45_000;

    const pollInvites = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      let nextDelay = idleIntervalMs;
      try {
        const res = await apiRequest("/api/calls/invites", {
          signal: controller.signal,
        });
        if (cancelled) return;
        errorStreak = 0;
        const first = res.invites?.find((r) => r.status === "ringing") || null;
        setIncomingCall(first);
        broadcastIncomingSync(
          first
            ? { type: "incoming_call", invite: first }
            : { type: "clear_incoming" }
        );
        nextDelay = first ? 3_000 : idleIntervalMs;
      } catch {
        errorStreak = Math.min(errorStreak + 1, 3);
        nextDelay = Math.min(60_000, idleIntervalMs * (errorStreak + 1));
      } finally {
        inFlight = false;
        if (!cancelled) {
          timerId = window.setTimeout(() => {
            void pollInvites();
          }, nextDelay);
        }
      }
    };

    const initialDelay = onCallsRoute ? 12_000 : onChatRoute ? 8_000 : 15_000;
    timerId = window.setTimeout(() => {
      void pollInvites();
    }, initialDelay);

    return () => {
      cancelled = true;
      controller.abort();
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [
    isIncomingPollEligible,
    onCallsRoute,
    firebaseUser?.uid,
    activeRoom?.id,
    broadcastIncomingSync,
  ]);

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
    async (targetUserId, withVideo) => {
      try {
        const res = await apiRequest("/api/calls/rooms", {
          method: "POST",
          body: {
            mode: "direct",
            targetUserId,
            videoEnabled: withVideo,
            topic: withVideo ? "1-on-1 Video Practice" : "1-on-1 Audio Practice",
          },
        });
        if (res.missedCall || res.room?.status === "missed") {
          setBanner("Missed call");
          return false;
        }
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
    async (withVideo, options = {}) => {
      const keepWaiting = Boolean(options.keepWaiting);
      const initialMuted = Boolean(options.audioMuted);
      excludedRandomIdsRef.current.clear();
      randomAttemptCounterRef.current = 1;
      setRandomAttemptCount(1);
      setIsSearchingRandom(true);
      setRandomQueueWaiting(keepWaiting);
      randomQueueWaitingRef.current = keepWaiting;
      setRandomStatusText("Searching online students not in another call...");
      try {
        const res = await apiRequest("/api/calls/random", {
          method: "POST",
          body: {
            topic: "Random 1-on-1 English Practice",
            videoEnabled: withVideo,
            audioMuted: initialMuted,
            keepWaiting,
          },
        });
        if (res.room) {
          await enterCallRoom(res, withVideo, {
            isRandom: true,
            attemptCount: 1,
            audioMuted: initialMuted,
          });
          return true;
        }
        setIsSearchingRandom(false);
        return false;
      } catch (err) {
        if (keepWaiting && err instanceof ApiError && err.code === "NO_FREE_PARTNER") {
          setRandomStatusText(
            "Waiting for an online free student... We'll connect automatically as soon as someone joins!"
          );
          return false;
        }
        setIsSearchingRandom(false);
        setRandomQueueWaiting(false);
        randomQueueWaitingRef.current = false;
        setRandomStatusText(null);
        setBanner(
          err instanceof Error
            ? err.message
            : "No online free students available right now. Try again shortly!"
        );
        return false;
      }
    },
    [enterCallRoom]
  );

  // When user is actively waiting in random matchmaking queue (no room yet), poll & connect automatically
  useEffect(() => {
    if (!randomQueueWaiting || !isSearchingRandom || activeRoom || !firebaseUser?.uid || !isVisible) {
      return undefined;
    }
    let cancelled = false;
    let inFlight = false;
    const tick = async () => {
      if (cancelled || inFlight || activeRoomRef.current || !randomQueueWaitingRef.current) return;
      inFlight = true;
      try {
        const statusRes = await apiRequest("/api/calls/random?searching=1");
        if (cancelled || activeRoomRef.current) return;
        const incomingInvite = statusRes?.incomingInvites?.find((r) => r.status === "ringing");
        if (incomingInvite) {
          const accepted = await apiRequest(`/api/calls/rooms/${incomingInvite.id}/respond`, {
            method: "POST",
            body: {
              action: "accept",
              videoEnabled: videoEnabledRef.current,
              audioMuted: audioMutedRef.current,
            },
          });
          if (accepted?.room) {
            await enterCallRoom(accepted, videoEnabledRef.current, {
              isRandom: true,
              attemptCount: randomAttemptCounterRef.current,
              audioMuted: audioMutedRef.current,
            });
            return;
          }
        }
        if ((statusRes?.onlineFreeCount || 0) > 0) {
          const matched = await apiRequest("/api/calls/random", {
            method: "POST",
            body: {
              topic: "Random 1-on-1 English Practice",
              videoEnabled: videoEnabledRef.current,
              audioMuted: audioMutedRef.current,
              keepWaiting: true,
            },
          }).catch(() => null);
          if (matched?.room && !cancelled) {
            await enterCallRoom(matched, videoEnabledRef.current, {
              isRandom: true,
              attemptCount: randomAttemptCounterRef.current,
              audioMuted: audioMutedRef.current,
            });
          }
        }
      } catch {
        // ignore transient poll errors while waiting in queue
      } finally {
        inFlight = false;
      }
    };
    const interval = window.setInterval(() => {
      void tick();
    }, 4_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [randomQueueWaiting, isSearchingRandom, activeRoom?.id, firebaseUser?.uid, isVisible, enterCallRoom]);

  const createGroupRoom = useCallback(
    async (params) => {
      try {
        const res = await apiRequest("/api/calls/rooms", {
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
    async (roomId, withVideo, roomCode) => {
      try {
        const res = await apiRequest(`/api/calls/rooms/${roomId}/join`, {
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
    async (roomCode, withVideo) => {
      try {
        const res = await apiRequest("/api/calls/rooms/join-by-code", {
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
    async (roomId, withVideo) => {
      try {
        setIncomingCall(null);
        broadcastIncomingSync({ type: "clear_incoming", roomId });
        const res = await apiRequest(`/api/calls/rooms/${roomId}/respond`, {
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
    [enterCallRoom, uid, broadcastIncomingSync]
  );

  const declineIncomingInvite = useCallback(
    async (roomId) => {
      setIncomingCall((prev) => (prev?.id === roomId ? null : prev));
      broadcastIncomingSync({ type: "clear_incoming", roomId });
      await apiRequest(`/api/calls/rooms/${roomId}/respond`, {
        method: "POST",
        body: { action: "decline" },
      }).catch(() => {});
      void queryClient.invalidateQueries({ queryKey: queryKeys.callLobby(uid) });
    },
    [uid, broadcastIncomingSync]
  );

  useEffect(() => {
    return () => {
      cleanupMediaAndPeers();
    };
  }, [cleanupMediaAndPeers]);

  const value = useMemo(
    () => ({
      activeRoom,
      isMinimized,
      isRandomSession,
      isSearchingRandom,
      randomQueueWaiting,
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
      randomQueueWaiting,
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
      listenCallsAnywhere,
      toggleListenCallsAnywhere,
      syncIncomingInvites,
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
