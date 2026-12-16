"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { ActiveCallStage } from "@/components/calls/ActiveCallStage";
import { StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { useCallSession } from "@/components/providers/CallSessionContext";
import { apiRequest } from "@/lib/apiClient";
import { useDocumentVisible } from "@/hooks/useDocumentVisible";

export function RandomVideoCallPage() {
  const { firebaseUser } = useAuth();
  const {
    activeRoom,
    isMinimized,
    isSearchingRandom,
    banner,
    incomingCall,
    setBanner,
    startRandomCall,
    joinRoom,
    acceptIncomingInvite,
    declineIncomingInvite,
    restoreCall,
  } = useCallSession();

  const [urlReady, setUrlReady] = useState(false);
  const [initialRoomParam, setInitialRoomParam] = useState(null);
  const [initialAudioOnlyParam, setInitialAudioOnlyParam] = useState(false);

  const [withVideo, setWithVideo] = useState(true);
  const [preMute, setPreMute] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const previewVideoRef = useRef(null);
  const previewStreamRef = useRef(null);
  const joinedUrlRoomRef = useRef(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setInitialRoomParam(params.get("room"));
      setInitialAudioOnlyParam(params.get("audioOnly") === "1");
    }
    setUrlReady(true);
  }, []);

  // Join room if navigated directly with ?room=...
  useEffect(() => {
    if (!urlReady) return;
    if (!initialRoomParam) {
      joinedUrlRoomRef.current = null;
      return;
    }
    if (activeRoom?.id === initialRoomParam) {
      if (isMinimized) restoreCall();
      return;
    }
    if (activeRoom || isSearchingRandom || joinedUrlRoomRef.current === initialRoomParam) {
      return;
    }
    joinedUrlRoomRef.current = initialRoomParam;
    const wantVideo = !initialAudioOnlyParam;
    setWithVideo(wantVideo);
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

  const isVisible = useDocumentVisible();

  // Live availability count of online students NOT in another call
  const statusQuery = useQuery({
    queryKey: ["random-video-call-status", firebaseUser?.uid || "anon"],
    queryFn: ({ signal }) => apiRequest("/api/calls/random?searching=0", { signal }),
    enabled: Boolean(firebaseUser?.uid && !activeRoom && !isSearchingRandom && isVisible),
    staleTime: 8_000,
    refetchInterval: isVisible ? 10_000 : false,
    refetchOnWindowFocus: false,
  });

  const onlineFreeCount = statusQuery.data?.onlineFreeCount ?? 0;
  const onlineWaitingCount = statusQuery.data?.onlineWaitingCount ?? 0;
  const busyInCallCount = statusQuery.data?.busyInCallCount ?? 0;

  // Local WhatsApp-style self-camera preview when idle on this page
  useEffect(() => {
    const stopPreview = () => {
      if (previewStreamRef.current) {
        previewStreamRef.current.getTracks().forEach((t) => t.stop());
        previewStreamRef.current = null;
      }
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = null;
      }
    };

    if ((activeRoom || isSearchingRandom) && !isMinimized) {
      stopPreview();
      return stopPreview;
    }
    if (!withVideo) {
      stopPreview();
      setPreviewError(null);
      return stopPreview;
    }

    let cancelled = false;
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640, max: 1280 },
            height: { ideal: 480, max: 720 },
          },
          audio: false,
        })
        .then((stream) => {
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          previewStreamRef.current = stream;
          setPreviewError(null);
          if (previewVideoRef.current) {
            previewVideoRef.current.srcObject = stream;
            previewVideoRef.current.play().catch(() => {});
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPreviewError("Camera preview blocked or unavailable. You can still join with Audio.");
          }
        });
    }

    return () => {
      cancelled = true;
      stopPreview();
    };
  }, [withVideo, activeRoom?.id, isSearchingRandom, isMinimized]);

  const handleStartMatch = () => {
    if (previewStreamRef.current) {
      previewStreamRef.current.getTracks().forEach((t) => t.stop());
      previewStreamRef.current = null;
    }
    void startRandomCall(withVideo, { keepWaiting: true, audioMuted: preMute });
  };

  if ((activeRoom || isSearchingRandom) && !isMinimized) {
    return <ActiveCallStage />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {(activeRoom || isSearchingRandom) && isMinimized && (
        <div
          onClick={restoreCall}
          className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#00A884]/50 bg-[#0B141A] px-5 py-3.5 text-white shadow-lg transition hover:brightness-110"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-3 w-3 animate-pulse rounded-full bg-[#25D366]" />
            <div>
              <p className="font-display text-sm font-extrabold">
                Call in progress: {activeRoom?.title || "Finding online student..."}
              </p>
              <p className="text-xs text-[#25D366]">Tap to expand WhatsApp call view</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00A884] px-4 py-2 text-xs font-extrabold text-[#0B141A]">
            <Maximize2 className="h-3.5 w-3.5" /> Return to Call
          </span>
        </div>
      )}

      {incomingCall && !activeRoom && !isSearchingRandom && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#00A884]/50 bg-[#111B21] p-4 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 animate-pulse items-center justify-center rounded-full bg-[#00A884]/20 text-[#25D366]">
              <PhoneIncoming className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-extrabold">
                Incoming Call from {incomingCall.hostName}
              </p>
              <p className="text-xs text-white/70">{incomingCall.topic || incomingCall.title}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void declineIncomingInvite(incomingCall.id)}
              className="rounded-full bg-[#EA0038] px-4 py-2 text-xs font-bold text-white"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => void acceptIncomingInvite(incomingCall.id, true)}
              className="rounded-full bg-[#00A884] px-4 py-2 text-xs font-extrabold text-[#0B141A]"
            >
              Accept Video
            </button>
          </div>
        </div>
      )}

      {banner && (
        <StatusBanner tone="warning" message={banner} onDismiss={() => setBanner(null)} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/bornoza-talk"
          prefetch={false}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Video Rooms
        </Link>

        <button
          type="button"
          onClick={() => void statusQuery.refetch()}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-300"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${statusQuery.isFetching ? "animate-spin" : ""}`} />
          Live Availability
        </button>
      </div>

      {/* Main WhatsApp Dark Random Video Stage Card */}
      <div className="overflow-hidden rounded-[32px] border border-[#00A884]/30 bg-[#0B141A] text-white shadow-2xl">
        <div className="grid lg:grid-cols-12">
          {/* Left: Live Camera Self-Preview */}
          <div className="relative flex min-h-[340px] flex-col items-center justify-center overflow-hidden bg-[#111B21] lg:col-span-6">
            {withVideo && !previewError ? (
              <video
                ref={previewVideoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full -scale-x-100 object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-[#00A884]/15 ring-2 ring-[#00A884]/40">
                  {withVideo ? (
                    <VideoOff className="h-9 w-9 text-[#25D366]" />
                  ) : (
                    <Phone className="h-9 w-9 text-[#25D366]" />
                  )}
                </div>
                <p className="mt-4 font-display text-base font-bold text-white">
                  {withVideo ? "Camera Preview Unavailable" : "Audio-Only Match Selected"}
                </p>
                <p className="mt-1 max-w-xs text-xs text-white/65">
                  {previewError ||
                    "Switch camera back on anytime inside the WhatsApp call stage."}
                </p>
              </div>
            )}

            <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-bold text-[#25D366] backdrop-blur-md">
              <Lock className="h-3 w-3" />
              End-to-End Encrypted P2P
            </div>

            {/* Bottom Pre-Call Toggle Pill */}
            <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-white/10 bg-[#1F2C34]/95 px-3.5 py-2 shadow-xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => setWithVideo((prev) => !prev)}
                className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
                  withVideo
                    ? "bg-white/15 text-white hover:bg-white/25"
                    : "bg-white text-[#0B141A]"
                }`}
                aria-label={withVideo ? "Switch to audio only" : "Enable video"}
                title={withVideo ? "Camera On" : "Camera Off"}
              >
                {withVideo ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
              </button>

              <button
                type="button"
                onClick={() => setPreMute((prev) => !prev)}
                className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
                  !preMute
                    ? "bg-white/15 text-white hover:bg-white/25"
                    : "bg-white text-[#0B141A]"
                }`}
                aria-label={preMute ? "Unmute mic before joining" : "Mute mic before joining"}
                title={preMute ? "Mic Muted" : "Mic Ready"}
              >
                {preMute ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Right: Live Online + Free Matchmaking Control */}
          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00A884]/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#25D366]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#25D366]" />
                /random-video-call
              </span>

              <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Random Video Call
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-white/75">
                Connect instantly face-to-face with another online Bornoza student who is{" "}
                <strong className="text-[#25D366]">free right now and not in any other call</strong>
                .
              </p>

              {/* Live Stats Pills */}
              <div className="mt-5 grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-[#00A884]/35 bg-[#1F2C34]/75 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#25D366]">
                    Online Free
                  </p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-white">
                    {onlineFreeCount}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#1F2C34]/75 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Searching
                  </p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-white">
                    {onlineWaitingCount}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#1F2C34]/75 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    In Other Calls
                  </p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-white">
                    {busyInCallCount}
                  </p>
                </div>
              </div>

              <ul className="mt-5 space-y-2 text-xs text-white/75">
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#25D366]" />
                  <span>Only pairs online students who are not busy in any 1-on-1 or group call.</span>
                </li>
                <li className="flex items-center gap-2">
                  <Users className="h-4 w-4 shrink-0 text-[#25D366]" />
                  <span>
                    If nobody is free right now, stay on the queue screen and you connect automatically as soon as a student comes online.
                  </span>
                </li>
              </ul>
            </div>

            <div className="mt-7 space-y-2.5">
              <button
                type="button"
                onClick={handleStartMatch}
                className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#00A884] px-6 py-3.5 text-sm font-extrabold text-[#0B141A] shadow-lg shadow-[#00A884]/25 transition hover:bg-[#25D366] active:scale-[0.99]"
              >
                <Shuffle className="h-5 w-5" />
                {onlineFreeCount > 0
                  ? `Search & Connect Online Student (${onlineFreeCount} ready)`
                  : "Search & Wait for Next Online Student"}
              </button>
              <p className="text-center text-[11px] text-white/55">
                You can swap views, mute, flip camera, or press Next Student anytime during the call.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
