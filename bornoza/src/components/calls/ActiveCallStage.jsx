"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Copy,
  Globe,
  Lock,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  PictureInPicture2,
  Power,
  RefreshCw,
  Shuffle,
  SkipForward,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { useCallSession } from "@/components/providers/CallSessionContext";

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getInitials(name) {
  const clean = (name || "").trim();
  if (!clean) return "ST";
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function MediaVideoElement({
  stream,
  muted = false,
  mirror = false,
  visible = true,
  className = "",
}) {
  const videoRef = useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (!stream) {
      if (el.srcObject) el.srcObject = null;
      return;
    }
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  }, [stream, visible]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={
        visible
          ? `${className} ${mirror ? "-scale-x-100" : ""}`
          : "pointer-events-none absolute h-px w-px opacity-0"
      }
    />
  );
}

function RemoteParticipantTile({ participant, stream, fullBleed = false }) {
  const hasLiveVideoTrack = Boolean(
    stream &&
      participant.videoEnabled &&
      stream.getVideoTracks().some((t) => t.readyState !== "ended")
  );

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0B141A] ${
        fullBleed ? "" : "rounded-[22px] border border-white/10 bg-[#111B21]"
      }`}
    >
      <MediaVideoElement
        stream={stream}
        visible={hasLiveVideoTrack}
        className="h-full w-full object-cover"
      />

      {!hasLiveVideoTrack && (
        <div className="flex flex-col items-center gap-3 px-4 text-center">
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-[#00A884]/20 text-2xl font-extrabold text-[#25D366] ring-2 ring-[#00A884]/40">
            {getInitials(participant.name)}
          </div>
          <div>
            <p className="font-display text-lg font-bold text-white">{participant.name}</p>
            <p className="mt-0.5 text-xs text-white/70">
              {participant.videoEnabled ? "Connecting video..." : "Camera is off"}
            </p>
          </div>
        </div>
      )}

      {!fullBleed && (
        <div className="absolute bottom-3 left-3 inline-flex max-w-[85%] items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
          <span className="truncate">{participant.name}</span>
          {participant.audioMuted && <MicOff className="h-3.5 w-3.5 shrink-0 text-[#EA0038]" />}
        </div>
      )}
      {fullBleed && participant.audioMuted && (
        <div className="absolute bottom-28 left-4 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
          <MicOff className="h-3.5 w-3.5 text-[#EA0038]" />
          <span>{participant.name} muted</span>
        </div>
      )}
    </div>
  );
}

function WhatsAppPulsingStage({
  icon: Icon,
  avatarLabel,
  headline,
  subline,
  badgeText,
  showCancel = false,
  cancelLabel = "Stop Searching",
  onCancel,
  isRandomCall = false,
  skipBusy = false,
  onSkipNext,
  roomCode,
  copiedCode,
  onCopyCode,
}) {
  return (
    <div className="relative z-10 mx-auto flex w-full max-w-md flex-col items-center px-6 text-center">
      <div className="relative flex h-32 w-32 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-[#00A884]/25" />
        <span className="absolute inset-2.5 animate-pulse rounded-full bg-[#00A884]/20" />
        <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#00A884]/70 bg-[#1F2C34] shadow-2xl">
          {avatarLabel ? (
            <span className="font-display text-2xl font-extrabold text-[#25D366]">
              {avatarLabel}
            </span>
          ) : (
            <Icon className="h-10 w-10 text-[#25D366]" />
          )}
        </div>
      </div>

      {badgeText && (
        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#00A884]/40 bg-[#00A884]/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#25D366]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#25D366]" />
          {badgeText}
        </span>
      )}

      <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-white">
        {headline}
      </h2>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-white/75">{subline}</p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        {isRandomCall && onSkipNext && (
          <button
            type="button"
            disabled={skipBusy}
            onClick={onSkipNext}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#00A884]/70 bg-[#1F2C34]/90 px-5 py-2 text-xs font-extrabold text-[#25D366] shadow-lg transition hover:bg-[#00A884]/20 disabled:opacity-50"
          >
            <SkipForward className="h-4 w-4" />
            {skipBusy ? "Finding Next..." : "Next Online Student"}
          </button>
        )}

        {roomCode && onCopyCode && (
          <button
            type="button"
            onClick={onCopyCode}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#00A884] px-5 py-2 text-xs font-extrabold text-[#0B141A] shadow-lg transition hover:bg-[#25D366]"
          >
            <Copy className="h-4 w-4" />
            {copiedCode ? "Code Copied!" : `Copy Room Code: ${roomCode}`}
          </button>
        )}

        {showCancel && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#EA0038] px-5 py-2 text-xs font-extrabold text-white shadow-lg transition hover:brightness-110"
          >
            <PhoneOff className="h-4 w-4" />
            {cancelLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function WhatsAppDockButton({
  icon: Icon,
  label,
  active = false,
  toggledOffHighlight = false,
  disabled = false,
  onClick,
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:h-12 sm:w-12 ${
        toggledOffHighlight
          ? "bg-white text-[#0B141A] shadow-md hover:bg-white/90"
          : active
            ? "bg-white/15 text-white hover:bg-white/25"
            : "bg-[#2A3942] text-white/80 hover:bg-[#364752]"
      }`}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

export function ActiveCallStage() {
  const {
    activeRoom,
    isSearchingRandom,
    isRandomSession,
    randomAttemptCount,
    randomStatusText,
    providerLabel,
    audioMuted,
    videoEnabled,
    connectionState,
    canSwitchCamera,
    skipBusy,
    elapsedSeconds,
    localStream,
    remoteStreams,
    toggleMic,
    toggleVideo,
    switchCamera,
    skipRandomPartner,
    leaveCall,
    minimizeCall,
  } = useCallSession();

  const [copiedCode, setCopiedCode] = useState(false);
  const [isSwapped, setIsSwapped] = useState(false);
  const [pipPos, setPipPos] = useState(null);
  const pipDragRef = useRef(null);

  useEffect(() => {
    setIsSwapped(false);
    setPipPos(null);
  }, [activeRoom?.id]);

  if (!activeRoom && !isSearchingRandom) return null;

  const handleCopyCode = async () => {
    if (!activeRoom?.roomCode) return;
    try {
      await navigator.clipboard.writeText(activeRoom.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!activeRoom && isSearchingRandom) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#0B141A] text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(0,168,132,0.16),_rgba(11,20,26,0.96)_70%)]" />
        <header className="relative z-10 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/35 to-transparent px-4 py-4">
          <button
            type="button"
            onClick={minimizeCall}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
            aria-label="Minimize call search"
            title="Minimize"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
          <div className="text-center">
            <p className="font-display text-sm font-extrabold text-white">Random Video Match</p>
            <p className="inline-flex items-center gap-1 text-[11px] font-medium text-white/70">
              <Lock className="h-3 w-3 text-[#25D366]" />
              Online &amp; Free Students Only
            </p>
          </div>
          <span className="w-11" />
        </header>

        <div className="relative z-10 flex flex-1 items-center justify-center pb-12">
          <WhatsAppPulsingStage
            icon={Shuffle}
            badgeText={
              randomAttemptCount > 1
                ? `Searching Online #${randomAttemptCount}`
                : "Searching Online"
            }
            headline={
              randomAttemptCount > 1
                ? "Finding Next Free Student..."
                : "Connecting Free Student..."
            }
            subline={
              randomStatusText ||
              "Scanning students who are currently online and not in another call."
            }
            showCancel
            cancelLabel="End Search"
            onCancel={() => void leaveCall(false)}
          />
        </div>

        <footer className="relative z-10 flex justify-center pb-7">
          <div className="flex items-center gap-3 rounded-full border border-white/10 bg-[#1F2C34]/95 px-4 py-2.5 shadow-2xl backdrop-blur-xl">
            <WhatsAppDockButton
              icon={videoEnabled ? Video : VideoOff}
              label={videoEnabled ? "Turn camera off" : "Turn camera on"}
              active={videoEnabled}
              toggledOffHighlight={!videoEnabled}
              onClick={() => void toggleVideo()}
            />
            <WhatsAppDockButton
              icon={audioMuted ? MicOff : Mic}
              label={audioMuted ? "Unmute mic" : "Mute mic"}
              active={!audioMuted}
              toggledOffHighlight={audioMuted}
              onClick={toggleMic}
            />
            <button
              type="button"
              onClick={() => void leaveCall(false)}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EA0038] text-white shadow-lg transition hover:brightness-110 active:scale-95"
              aria-label="Cancel random search"
            >
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </footer>
      </div>
    );
  }

  const room = activeRoom;
  const remoteParticipants = room.participants.filter((p) => !p.isSelf);
  const isRandomCall = isRandomSession || Boolean(room.isRandom) || room.mode === "random";
  const isGroupMode = room.mode === "group_public" || room.mode === "group_private";
  const canHostEndAll = room.isHost && isGroupMode;
  const isSingleRemote = remoteParticipants.length === 1;
  const singlePeer = isSingleRemote ? remoteParticipants[0] : null;
  const singlePeerStream = singlePeer ? remoteStreams[singlePeer.userId] : undefined;

  const ModeHeaderIcon = isRandomCall
    ? Shuffle
    : room.mode === "direct"
      ? Phone
      : room.mode === "group_public"
        ? Globe
        : Lock;

  const statusLabel =
    room.status === "ringing"
      ? "Ringing..."
      : connectionState === "reconnecting"
        ? `Reconnecting · ${formatDuration(elapsedSeconds)}`
        : connectionState === "connected"
          ? formatDuration(elapsedSeconds)
          : remoteParticipants.length > 0
            ? elapsedSeconds > 0
              ? `Connecting · ${formatDuration(elapsedSeconds)}`
              : "Connecting..."
            : room.mode === "direct" || room.mode === "random"
              ? "Calling..."
              : "Waiting...";

  const hasLocalVideo = Boolean(
    videoEnabled && localStream && localStream.getVideoTracks().some((t) => t.readyState !== "ended")
  );

  const singlePeerHasVideo = Boolean(
    singlePeer &&
      singlePeerStream &&
      singlePeer.videoEnabled &&
      singlePeerStream.getVideoTracks().some((t) => t.readyState !== "ended")
  );

  const effectiveSwapped = Boolean(isSingleRemote && isSwapped && hasLocalVideo);

  const handlePipPointerDown = (e) => {
    if (e.target.closest("button[data-pip-flip='1']")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    pipDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pipPos?.x ?? rect.left,
      origY: pipPos?.y ?? rect.top,
      moved: false,
    };
  };

  const handlePipPointerMove = (e) => {
    const drag = pipDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      drag.moved = true;
    }
    const maxX = Math.max(12, window.innerWidth - 132);
    const maxY = Math.max(76, window.innerHeight - 250);
    setPipPos({
      x: Math.min(maxX, Math.max(12, drag.origX + dx)),
      y: Math.min(maxY, Math.max(76, drag.origY + dy)),
    });
  };

  const handlePipPointerUp = (e) => {
    const drag = pipDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    pipDragRef.current = null;
    if (!drag.moved) {
      if (isSingleRemote && hasLocalVideo) {
        setIsSwapped((prev) => !prev);
      } else if (canSwitchCamera) {
        void switchCamera();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0B141A] text-white">
      {/* Full-bleed background video / WhatsApp stage */}
      <main className="relative flex flex-1 items-center justify-center overflow-hidden">
        {remoteParticipants.length === 0 ? (
          <>
            {hasLocalVideo ? (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <MediaVideoElement
                  stream={localStream}
                  muted
                  mirror
                  visible
                  className="h-full w-full scale-105 object-cover opacity-55 blur-xl brightness-50"
                />
                <div className="absolute inset-0 bg-[#0B141A]/55" />
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(0,168,132,0.16),_rgba(11,20,26,0.98)_72%)]" />
            )}

            <WhatsAppPulsingStage
              icon={ModeHeaderIcon}
              avatarLabel={room.targetName ? getInitials(room.targetName) : null}
              badgeText={
                isRandomCall
                  ? "Online Random Match"
                  : room.mode === "direct"
                    ? "1-on-1 Call"
                    : room.mode === "group_private"
                      ? "Private Room"
                      : "Public Practice Room"
              }
              headline={
                isRandomCall || room.mode === "direct"
                  ? room.targetName || room.title || "Calling Student..."
                  : room.title
              }
              subline={
                isRandomCall
                  ? randomStatusText ||
                    "Ringing online free student... If busy or declined, we auto-connect to the next student."
                  : room.mode === "direct"
                    ? "Ringing classmate... Waiting for answer."
                    : room.mode === "group_private"
                      ? "Share your room code so classmates can join face-to-face."
                      : "Your room is live in the lobby. Learners can join anytime."
              }
              isRandomCall={isRandomCall}
              skipBusy={skipBusy}
              onSkipNext={() => void skipRandomPartner()}
              roomCode={room.mode === "group_private" ? room.roomCode : null}
              copiedCode={copiedCode}
              onCopyCode={handleCopyCode}
            />
          </>
        ) : isSingleRemote && singlePeer ? (
          <div className="h-full w-full">
            {effectiveSwapped ? (
              <div className="relative h-full w-full bg-[#0B141A]">
                <MediaVideoElement
                  stream={localStream}
                  muted
                  mirror
                  visible
                  className="h-full w-full object-cover"
                />
                {/* Keep remote audio active when remote video is shown in PiP */}
                <MediaVideoElement stream={singlePeerStream} visible={false} />
              </div>
            ) : (
              <RemoteParticipantTile
                participant={singlePeer}
                stream={singlePeerStream}
                fullBleed
              />
            )}
          </div>
        ) : (
          <div
            className={`grid h-full w-full gap-2.5 overflow-y-auto px-3 pb-28 pt-20 ${
              remoteParticipants.length >= 5
                ? "grid-cols-2 lg:grid-cols-3"
                : remoteParticipants.length >= 2
                  ? "grid-cols-2"
                  : "grid-cols-1"
            }`}
          >
            {remoteParticipants.map((peer) => (
              <div key={peer.userId} className="min-h-[210px] sm:min-h-[260px]">
                <RemoteParticipantTile
                  participant={peer}
                  stream={remoteStreams[peer.userId]}
                />
              </div>
            ))}
          </div>
        )}

        {/* Draggable / Tap-to-Swap WhatsApp PiP Tile */}
        {((hasLocalVideo && !effectiveSwapped) || (effectiveSwapped && singlePeer)) && (
          <div
            style={
              pipPos
                ? { left: `${pipPos.x}px`, top: `${pipPos.y}px` }
                : { right: "16px", bottom: "106px" }
            }
            onPointerDown={handlePipPointerDown}
            onPointerMove={handlePipPointerMove}
            onPointerUp={handlePipPointerUp}
            className="fixed z-20 h-[168px] w-[114px] cursor-grab select-none touch-none overflow-hidden rounded-2xl border border-white/25 bg-[#111B21] shadow-2xl active:cursor-grabbing sm:h-48 sm:w-32"
            title={
              isSingleRemote
                ? "Tap to swap view or drag to move"
                : canSwitchCamera
                  ? "Tap to flip camera"
                  : "Your camera"
            }
          >
            {effectiveSwapped && singlePeer ? (
              <>
                <MediaVideoElement
                  stream={singlePeerStream}
                  muted
                  visible={singlePeerHasVideo}
                  className="h-full w-full object-cover"
                />
                {!singlePeerHasVideo && (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[#1F2C34] p-2 text-center">
                    <span className="font-display text-lg font-extrabold text-[#25D366]">
                      {getInitials(singlePeer.name)}
                    </span>
                  </div>
                )}
                <span className="absolute bottom-1.5 left-1.5 max-w-[85%] truncate rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {singlePeer.name}
                </span>
              </>
            ) : (
              <>
                <MediaVideoElement
                  stream={localStream}
                  muted
                  mirror
                  visible
                  className="h-full w-full object-cover"
                />
                <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  You
                </span>
                {canSwitchCamera && (
                  <button
                    type="button"
                    data-pip-flip="1"
                    onClick={(e) => {
                      e.stopPropagation();
                      void switchCamera();
                    }}
                    className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/80"
                    aria-label="Flip camera"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* Top Translucent Gradient Header (WhatsApp style) */}
      <header className="pointer-events-none absolute left-0 right-0 top-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-3 pb-6 pt-3.5 sm:px-5">
        <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={minimizeCall}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition hover:bg-white/20"
            aria-label="Minimize call"
            title="Minimize call"
          >
            <ChevronDown className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <ModeHeaderIcon className="h-4 w-4 shrink-0 text-[#25D366]" />
              <h1 className="truncate font-display text-sm font-bold text-white sm:text-base">
                {isSingleRemote && singlePeer ? singlePeer.name : room.title}
              </h1>
              {isRandomCall && (
                <span className="shrink-0 rounded-full bg-[#00A884]/25 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-[#25D366]">
                  RANDOM
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <Lock className="h-3 w-3 text-[#25D366]" />
              <span className="font-semibold text-[#25D366]">{statusLabel}</span>
              <span className="text-white/45">·</span>
              <span className="text-white/80">
                {room.participantCount}/{room.maxParticipants}
              </span>
              <span className="hidden text-white/45 sm:inline">·</span>
              <span className="hidden truncate text-white/65 sm:inline">{providerLabel}</span>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {room.mode === "group_private" && room.roomCode && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#00A884]/60 bg-[#00A884]/20 px-3 py-1.5 text-xs font-bold text-[#25D366] backdrop-blur-md transition hover:bg-[#00A884]/30"
            >
              <span>{copiedCode ? "Copied" : room.roomCode}</span>
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
          {canSwitchCamera && videoEnabled && (
            <button
              type="button"
              onClick={() => void switchCamera()}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition hover:bg-white/20"
              aria-label="Flip camera"
              title="Flip camera"
            >
              <RefreshCw className="h-5 w-5" />
            </button>
          )}
        </div>
      </header>

      {/* Bottom Floating WhatsApp Pill Dock */}
      <footer className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 flex justify-center bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 pb-5 pt-6">
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2.5 rounded-[32px] border border-white/10 bg-[#1F2C34]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl sm:gap-3 sm:px-4">
          <WhatsAppDockButton
            icon={RefreshCw}
            label="Flip camera"
            active={canSwitchCamera && videoEnabled}
            disabled={!canSwitchCamera || !videoEnabled}
            onClick={() => void switchCamera()}
          />

          <WhatsAppDockButton
            icon={videoEnabled ? Video : VideoOff}
            label={videoEnabled ? "Turn camera off" : "Turn camera on"}
            active={videoEnabled}
            toggledOffHighlight={!videoEnabled}
            onClick={() => void toggleVideo()}
          />

          <WhatsAppDockButton
            icon={audioMuted ? MicOff : Mic}
            label={audioMuted ? "Unmute mic" : "Mute mic"}
            active={!audioMuted}
            toggledOffHighlight={audioMuted}
            onClick={toggleMic}
          />

          <WhatsAppDockButton
            icon={PictureInPicture2}
            label="Minimize call"
            active
            onClick={minimizeCall}
          />

          {isRandomCall && (
            <WhatsAppDockButton
              icon={SkipForward}
              label={skipBusy ? "Finding next student" : "Next online student"}
              active
              disabled={skipBusy}
              onClick={() => void skipRandomPartner()}
            />
          )}

          <button
            type="button"
            onClick={() =>
              void leaveCall(canHostEndAll && room.participantCount <= 1)
            }
            className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EA0038] text-white shadow-lg transition hover:brightness-110 active:scale-95 sm:h-13 sm:w-13"
            aria-label="End call"
            title="End call"
          >
            <PhoneOff className="h-5 w-5" />
          </button>

          {canHostEndAll && room.participantCount > 1 && (
            <button
              type="button"
              onClick={() => void leaveCall(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#EA0038]/50 bg-[#EA0038]/20 px-3 text-[11px] font-extrabold text-rose-100 transition hover:bg-[#EA0038]/35"
              title="Close room for everyone"
            >
              <Power className="h-3.5 w-3.5" />
              End All
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

export function MinimizedCallFloatingWindow() {
  const {
    activeRoom,
    isSearchingRandom,
    audioMuted,
    elapsedSeconds,
    connectionState,
    localStream,
    remoteStreams,
    toggleMic,
    leaveCall,
    restoreCall,
  } = useCallSession();

  const [pos, setPos] = useState(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!pos) {
      setPos({
        x: Math.max(12, window.innerWidth - 178),
        y: Math.max(72, window.innerHeight - 280),
      });
    }
  }, [pos]);

  if (!activeRoom && !isSearchingRandom) return null;

  const remoteParticipants = activeRoom?.participants.filter((p) => !p.isSelf) || [];
  const primaryPeer = remoteParticipants[0];
  const primaryStream = primaryPeer ? remoteStreams[primaryPeer.userId] : undefined;
  const hasRemoteVideo = Boolean(
    primaryPeer &&
      primaryStream &&
      primaryPeer.videoEnabled &&
      primaryStream.getVideoTracks().some((t) => t.readyState !== "ended")
  );
  const displayTitle =
    primaryPeer?.name || activeRoom?.targetName || activeRoom?.title || "Finding student...";

  const statusText = isSearchingRandom
    ? "Searching..."
    : activeRoom?.status === "ringing"
      ? "Ringing..."
      : connectionState === "connected"
        ? formatDuration(elapsedSeconds)
        : connectionState === "reconnecting"
          ? "Reconnecting..."
          : remoteParticipants.length > 0
            ? "Connecting..."
            : "Calling...";

  const handlePointerDown = (e) => {
    if (e.target.closest("button")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos?.x ?? rect.left,
      origY: pos?.y ?? rect.top,
      moved: false,
    };
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      drag.moved = true;
    }
    const maxX = Math.max(12, window.innerWidth - 172);
    const maxY = Math.max(12, window.innerHeight - 220);
    setPos({
      x: Math.min(maxX, Math.max(12, drag.origX + dx)),
      y: Math.min(maxY, Math.max(12, drag.origY + dy)),
    });
  };

  const handlePointerUp = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) {
      restoreCall();
    }
  };

  return (
    <div
      style={
        pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : { right: "16px", bottom: "84px" }
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="fixed z-[60] w-[160px] cursor-grab select-none touch-none overflow-hidden rounded-2xl border border-[#00A884]/55 bg-[#0B141A] text-white shadow-2xl active:cursor-grabbing"
      role="region"
      aria-label="Minimized active call"
    >
      {remoteParticipants.map((peer) => {
        if (peer.userId === primaryPeer?.userId) return null;
        return (
          <MediaVideoElement
            key={peer.userId}
            stream={remoteStreams[peer.userId]}
            visible={false}
          />
        );
      })}

      <div className="relative flex h-40 w-full items-center justify-center bg-[#111B21]">
        <MediaVideoElement
          stream={primaryStream}
          visible={hasRemoteVideo}
          className="h-full w-full object-cover"
        />

        {!hasRemoteVideo && (
          <div className="flex flex-col items-center gap-1.5 px-2 text-center">
            <div className="relative flex h-14 w-14 items-center justify-center">
              {(isSearchingRandom || activeRoom?.status === "ringing") && (
                <span className="absolute inset-0 animate-ping rounded-full bg-[#00A884]/40" />
              )}
              <div className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#00A884]/20 text-sm font-extrabold text-[#25D366] ring-2 ring-[#00A884]/50">
                {getInitials(displayTitle)}
              </div>
            </div>
            <p className="max-w-full truncate text-[11px] font-bold text-white">
              {displayTitle}
            </p>
          </div>
        )}

        {localStream && localStream.getVideoTracks().some((t) => t.enabled) && (
          <div className="absolute bottom-1.5 right-1.5 h-12 w-9 overflow-hidden rounded-lg border border-white/30 bg-[#0B141A] shadow-md">
            <MediaVideoElement
              stream={localStream}
              muted
              mirror
              visible
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-[#25D366]">
          {(isSearchingRandom || activeRoom?.status === "ringing") && (
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#25D366]" />
          )}
          {statusText}
        </div>
      </div>

      <div className="flex items-center justify-between gap-1 bg-[#1F2C34] px-2.5 py-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleMic();
          }}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
            audioMuted ? "bg-white text-[#0B141A]" : "bg-white/15 text-white hover:bg-white/25"
          }`}
          aria-label={audioMuted ? "Unmute" : "Mute"}
        >
          {audioMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            restoreCall();
          }}
          className="flex-1 truncate px-1 text-center text-[10px] font-bold text-[#25D366] hover:underline"
        >
          Open
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void leaveCall(false);
          }}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EA0038] text-white transition hover:brightness-110"
          aria-label="End call"
        >
          <PhoneOff className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function GlobalCallOverlay() {
  const pathname = usePathname() || "/";
  const {
    activeRoom,
    isMinimized,
    isSearchingRandom,
    incomingCall,
    acceptIncomingInvite,
    declineIncomingInvite,
  } = useCallSession();

  const onCallsRoute =
    pathname.startsWith("/bornoza-talk") || pathname.startsWith("/random-video-call");
  const showMinimizedWindow =
    Boolean(activeRoom || isSearchingRandom) && (isMinimized || !onCallsRoute);

  return (
    <>
      {incomingCall && !activeRoom && !isSearchingRandom && (
        <div
          role="region"
          aria-label="Incoming call ring"
          className="fixed bottom-20 right-4 z-[65] w-[300px] overflow-hidden rounded-[26px] border border-[#00A884]/45 bg-[#111B21]/95 p-4 text-white shadow-2xl backdrop-blur-xl sm:w-[320px] lg:bottom-6"
        >
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-13 w-13 shrink-0 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#00A884]/40" />
              <div className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#00A884]/20 ring-2 ring-[#00A884]">
                <PhoneIncoming className="h-5 w-5 text-[#25D366]" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#00A884]/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#25D366]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#25D366]" />
                {incomingCall.isRandom || incomingCall.mode === "random"
                  ? "Random Video Match"
                  : "Incoming Call"}
              </span>
              <p className="mt-1 truncate font-display text-base font-extrabold text-white">
                {incomingCall.hostName}
              </p>
              <p className="inline-flex max-w-full items-center gap-1 truncate text-[11px] text-white/70">
                <Lock className="h-3 w-3 shrink-0 text-[#25D366]" />
                <span className="truncate">
                  {incomingCall.topic || incomingCall.title || "English Speaking Practice"}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void declineIncomingInvite(incomingCall.id)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#EA0038] px-3 py-2 text-xs font-extrabold text-white shadow-md transition hover:brightness-110"
              aria-label="Decline incoming call"
            >
              <PhoneOff className="h-4 w-4" />
              Decline
            </button>
            <button
              type="button"
              onClick={() => void acceptIncomingInvite(incomingCall.id, false)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full bg-[#1F2C34] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#2A3942]"
              aria-label="Answer with audio"
              title="Audio Only"
            >
              <Phone className="h-4 w-4" />
              Audio
            </button>
            <button
              type="button"
              onClick={() => void acceptIncomingInvite(incomingCall.id, true)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#00A884] px-3 py-2 text-xs font-extrabold text-[#0B141A] shadow-md transition hover:bg-[#25D366]"
              aria-label="Answer with video"
            >
              <Video className="h-4 w-4" />
              Video
            </button>
          </div>
        </div>
      )}

      {showMinimizedWindow && <MinimizedCallFloatingWindow />}
    </>
  );
}
