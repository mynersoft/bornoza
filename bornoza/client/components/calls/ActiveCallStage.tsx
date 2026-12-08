import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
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
import { useCallSession } from "../../context/CallSessionContext";
import { CallParticipantSummary, CallRoomSummary } from "../../types/api";

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getInitials(name: string): string {
  const clean = name.trim();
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
}: {
  stream: MediaStream | null | undefined;
  muted?: boolean;
  mirror?: boolean;
  visible?: boolean;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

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

function RemoteParticipantTile({
  participant,
  stream,
}: {
  participant: CallParticipantSummary;
  stream?: MediaStream;
}) {
  const hasLiveVideoTrack = Boolean(
    stream &&
      participant.videoEnabled &&
      stream.getVideoTracks().some((t) => t.readyState !== "ended")
  );

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[20px] border border-white/10 bg-[#111C2D]">
      <MediaVideoElement
        stream={stream}
        visible={hasLiveVideoTrack}
        className="h-full w-full object-cover"
      />

      {!hasLiveVideoTrack && (
        <div className="flex flex-col items-center gap-2 px-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-xl font-extrabold text-emerald-300">
            {getInitials(participant.name)}
          </div>
          <p className="text-sm font-bold text-white">{participant.name}</p>
          <p className="text-xs text-white/65">
            {participant.videoEnabled ? "Connecting video..." : "Camera off"}
          </p>
        </div>
      )}

      <div className="absolute bottom-2.5 left-2.5 inline-flex max-w-[85%] items-center gap-1.5 rounded-xl bg-black/55 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
        <span className="truncate">{participant.name}</span>
        {participant.audioMuted && <MicOff className="h-3.5 w-3.5 shrink-0 text-rose-300" />}
      </div>
    </div>
  );
}

function RandomSearchingStageCard({
  attemptCount,
  statusText,
  onCancel,
}: {
  attemptCount: number;
  statusText: string | null;
  onCancel: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-[#111C2D] p-6 text-center shadow-2xl">
      <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15">
        <div className="absolute inset-1 animate-spin rounded-full border-[3px] border-emerald-500/25 border-t-emerald-400" />
        <Shuffle className="h-8 w-8 text-emerald-400" />
      </div>
      <h2 className="mt-4 font-display text-xl font-extrabold text-white">
        {attemptCount > 1 ? `Finding Next Free Student (#${attemptCount})` : "Finding Free Student..."}
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-white/75">
        {statusText ||
          "Matching you with an available student who is not in another call."}
      </p>
      <button
        type="button"
        onClick={onCancel}
        className="mt-5 inline-flex items-center gap-2 rounded-2xl border border-rose-300/60 px-5 py-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/15"
      >
        <PhoneOff className="h-4 w-4" />
        Stop Searching
      </button>
    </div>
  );
}

function WaitingStageCard({
  room,
  isRandomCall,
  randomStatusText,
  connectionState,
  skipBusy,
  copiedCode,
  onSkipNext,
  onCopyCode,
}: {
  room: CallRoomSummary;
  isRandomCall: boolean;
  randomStatusText: string | null;
  connectionState: string;
  skipBusy: boolean;
  copiedCode: boolean;
  onSkipNext: () => void;
  onCopyCode: () => void;
}) {
  const isRingingOrConnecting =
    room.status === "ringing" || connectionState === "connecting" || connectionState === "reconnecting";

  const ModeIcon =
    isRandomCall || room.mode === "random"
      ? Shuffle
      : room.mode === "direct"
        ? Phone
        : Users;

  const headline =
    isRandomCall || room.mode === "random"
      ? `Calling ${room.targetName || "Free Student"}...`
      : room.mode === "direct"
        ? `Calling ${room.targetName || room.title}...`
        : room.mode === "group_private"
          ? "Private Room Ready"
          : "Waiting for Learners to Join";

  const body =
    isRandomCall || room.mode === "random"
      ? randomStatusText ||
        "Matched with a free student. If they decline or cancel, we'll automatically connect you to the next free student."
      : room.mode === "direct"
        ? "Waiting for your classmate to accept the 1-on-1 call."
        : room.mode === "group_private"
          ? "Share the private room code below so friends can join your English video session."
          : "Your public room is visible in the lobby. Anyone practicing English can join.";

  return (
    <div className="mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-[#111C2D] p-6 text-center shadow-2xl">
      <div className="relative mx-auto flex h-[74px] w-[74px] items-center justify-center rounded-full bg-emerald-500/15">
        {isRingingOrConnecting && (
          <div className="absolute inset-1 animate-spin rounded-full border-[3px] border-emerald-500/25 border-t-emerald-400" />
        )}
        <ModeIcon className="h-8 w-8 text-emerald-400" />
      </div>

      <h2 className="mt-4 font-display text-xl font-extrabold text-white">{headline}</h2>
      <p className="mt-2 text-xs leading-relaxed text-white/75">{body}</p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        {isRandomCall && (
          <button
            type="button"
            disabled={skipBusy}
            onClick={onSkipNext}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-emerald-400/70 px-4 py-2.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/15 disabled:opacity-50"
          >
            <SkipForward className="h-4 w-4" />
            {skipBusy ? "Finding..." : "Next Student"}
          </button>
        )}

        {room.mode === "group_private" && room.roomCode && (
          <button
            type="button"
            onClick={onCopyCode}
            className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:bg-emerald-600"
          >
            <Copy className="h-4 w-4" />
            {copiedCode ? "Copied!" : `Copy Room Code: ${room.roomCode}`}
          </button>
        )}
      </div>
    </div>
  );
}

function CallRoundControlButton({
  icon: Icon,
  label,
  active,
  disabled = false,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex flex-col items-center gap-1 text-center disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span
        className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
          active ? "bg-white/15 text-white hover:bg-white/25" : "bg-[#334155] text-white hover:bg-slate-600"
        }`}
      >
        <Icon className="h-5 w-5" />
      </span>
      <span className="text-[10px] font-medium text-white/80">{label}</span>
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
      <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#070C14] p-4 text-white">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={minimizeCall}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            aria-label="Minimize call search"
            title="Minimize"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            Random Speaking Match
          </span>
          <span className="w-11" />
        </div>
        <div className="flex flex-1 items-center justify-center">
          <RandomSearchingStageCard
            attemptCount={randomAttemptCount}
            statusText={randomStatusText}
            onCancel={() => void leaveCall(false)}
          />
        </div>
        <div className="h-6" />
      </div>
    );
  }

  const room = activeRoom!;
  const remoteParticipants = room.participants.filter((p) => !p.isSelf);
  const isRandomCall = isRandomSession || Boolean(room.isRandom) || room.mode === "random";
  const isGroupMode = room.mode === "group_public" || room.mode === "group_private";
  const canHostEndAll = room.isHost && isGroupMode;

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
        : remoteParticipants.length === 0 && connectionState !== "connected"
          ? "Connecting..."
          : formatDuration(elapsedSeconds);

  const hasLocalVideo = Boolean(
    videoEnabled && localStream && localStream.getVideoTracks().some((t) => t.readyState !== "ended")
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#070C14] text-white">
      {/* Top Call Header matching ActiveCallScreen.kt */}
      <header className="flex items-center justify-between gap-2 rounded-b-2xl bg-black/50 px-3 py-2.5 backdrop-blur-md sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={minimizeCall}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            aria-label="Minimize call"
            title="Minimize call"
          >
            <ChevronDown className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <ModeHeaderIcon className="h-4 w-4 shrink-0 text-[#34D399]" />
              <h1 className="truncate font-display text-sm font-bold text-white sm:text-base">
                {room.title}
              </h1>
              {isRandomCall && (
                <span className="shrink-0 rounded-lg bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-emerald-300">
                  RANDOM
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-[#34D399]">{statusLabel}</span>
              <span className="text-white/50">·</span>
              <span className="text-white/85">
                {room.participantCount}/{room.maxParticipants}
              </span>
              <span className="text-white/50">·</span>
              <span className="truncate text-white/70">{providerLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {room.mode === "group_private" && room.roomCode && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/30"
            >
              <span>{copiedCode ? "Copied" : room.roomCode}</span>
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Main Stage */}
      <main className="relative flex flex-1 items-center justify-center overflow-hidden p-3">
        {remoteParticipants.length === 0 ? (
          <WaitingStageCard
            room={room}
            isRandomCall={isRandomCall}
            randomStatusText={randomStatusText}
            connectionState={connectionState}
            skipBusy={skipBusy}
            copiedCode={copiedCode}
            onSkipNext={() => void skipRandomPartner()}
            onCopyCode={handleCopyCode}
          />
        ) : remoteParticipants.length === 1 ? (
          <div className="h-full w-full">
            <RemoteParticipantTile
              participant={remoteParticipants[0]}
              stream={remoteStreams[remoteParticipants[0].userId]}
            />
          </div>
        ) : (
          <div
            className={`grid h-full w-full gap-2.5 overflow-y-auto ${
              remoteParticipants.length >= 5
                ? "grid-cols-2 lg:grid-cols-3"
                : remoteParticipants.length >= 2
                  ? "grid-cols-2"
                  : "grid-cols-1"
            }`}
          >
            {remoteParticipants.map((peer) => (
              <div key={peer.userId} className="min-h-[200px] sm:min-h-[240px]">
                <RemoteParticipantTile
                  participant={peer}
                  stream={remoteStreams[peer.userId]}
                />
              </div>
            ))}
          </div>
        )}

        {/* Local Picture-in-Picture Preview matching ActiveCallScreen.kt */}
        {hasLocalVideo && (
          <div
            onClick={() => {
              if (canSwitchCamera) void switchCamera();
            }}
            className={`absolute bottom-4 right-4 h-[148px] w-[104px] overflow-hidden rounded-2xl border-[1.5px] border-white/30 bg-[#111C2D] shadow-2xl sm:h-44 sm:w-32 ${
              canSwitchCamera ? "cursor-pointer" : ""
            }`}
            title={canSwitchCamera ? "Tap to flip camera" : "Your camera"}
          >
            <MediaVideoElement
              stream={localStream}
              muted
              mirror
              visible
              className="h-full w-full object-cover"
            />
            <span className="absolute bottom-1.5 left-1.5 rounded-lg bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-white">
              You
            </span>
          </div>
        )}
      </main>

      {/* Bottom Controls Dock matching ActiveCallScreen.kt */}
      <footer className="rounded-t-3xl bg-[#111827]/95 px-3 py-3.5 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-xl flex-wrap items-center justify-evenly gap-2">
          <CallRoundControlButton
            icon={audioMuted ? MicOff : Mic}
            label={audioMuted ? "Unmute" : "Mute"}
            active={!audioMuted}
            onClick={toggleMic}
          />

          <CallRoundControlButton
            icon={videoEnabled ? Video : VideoOff}
            label={videoEnabled ? "Video On" : "Video Off"}
            active={videoEnabled}
            onClick={() => void toggleVideo()}
          />

          <CallRoundControlButton
            icon={RefreshCw}
            label="Flip"
            active={canSwitchCamera && videoEnabled}
            disabled={!canSwitchCamera || !videoEnabled}
            onClick={() => void switchCamera()}
          />

          <CallRoundControlButton
            icon={PictureInPicture2}
            label="Minimize"
            active
            onClick={minimizeCall}
          />

          {isRandomCall && (
            <CallRoundControlButton
              icon={SkipForward}
              label={skipBusy ? "Finding" : "Next"}
              active
              disabled={skipBusy}
              onClick={() => void skipRandomPartner()}
            />
          )}

          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() =>
                void leaveCall(canHostEndAll && room.participantCount <= 1)
              }
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[#DC2626] text-white shadow-lg transition hover:bg-red-700"
              aria-label="End call"
              title="End call"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
            <span className="text-[10px] font-medium text-white/80">End</span>
          </div>

          {canHostEndAll && room.participantCount > 1 && (
            <button
              type="button"
              onClick={() => void leaveCall(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-rose-500/50 bg-rose-950/70 px-3 text-[11px] font-extrabold text-rose-200 transition hover:bg-rose-900"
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

  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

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
  const displayTitle = primaryPeer?.name || activeRoom?.targetName || activeRoom?.title || "Finding partner...";

  const statusText = isSearchingRandom
    ? "Searching..."
    : activeRoom?.status === "ringing"
      ? "Ringing..."
      : connectionState === "connected" || remoteParticipants.length > 0
        ? formatDuration(elapsedSeconds)
        : "Connecting...";

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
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

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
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
      className="fixed z-[60] w-[158px] cursor-grab select-none touch-none overflow-hidden rounded-2xl border border-emerald-400/50 bg-[#0B1220] text-white shadow-2xl active:cursor-grabbing"
      role="region"
      aria-label="Minimized active call"
    >
      {/* Keep hidden remote audio streams active even for extra peers while minimized */}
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

      {/* Video / Avatar Surface (Tap to restore) */}
      <div className="relative flex h-40 w-full items-center justify-center bg-[#111C2D]">
        <MediaVideoElement
          stream={primaryStream}
          visible={hasRemoteVideo}
          className="h-full w-full object-cover"
        />

        {!hasRemoteVideo && (
          <div className="flex flex-col items-center gap-1.5 px-2 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-sm font-extrabold text-emerald-300">
              {getInitials(displayTitle)}
            </div>
            <p className="max-w-full truncate text-[11px] font-bold text-white">
              {displayTitle}
            </p>
          </div>
        )}

        {/* Tiny self camera preview if enabled */}
        {localStream && localStream.getVideoTracks().some((t) => t.enabled) && (
          <div className="absolute bottom-1.5 right-1.5 h-12 w-9 overflow-hidden rounded-lg border border-white/30 bg-slate-900 shadow-md">
            <MediaVideoElement
              stream={localStream}
              muted
              mirror
              visible
              className="h-full w-full object-cover"
            />
          </div>
        )}

        {/* Top Live Status Pill */}
        <div className="absolute left-1.5 top-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-[#34D399]">
          {statusText}
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="flex items-center justify-between gap-1 bg-[#111827] px-2.5 py-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleMic();
          }}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
            audioMuted ? "bg-rose-600 text-white" : "bg-white/15 text-white hover:bg-white/25"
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
          className="flex-1 truncate px-1 text-center text-[10px] font-bold text-emerald-300 hover:underline"
        >
          Open
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void leaveCall(false);
          }}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DC2626] text-white transition hover:bg-red-700"
          aria-label="End call"
        >
          <PhoneOff className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function GlobalCallOverlay() {
  const location = useLocation();
  const {
    activeRoom,
    isMinimized,
    isSearchingRandom,
    incomingCall,
    acceptIncomingInvite,
    declineIncomingInvite,
  } = useCallSession();

  const onCallsRoute = location.pathname.startsWith("/calls");
  const showMinimizedWindow =
    Boolean(activeRoom || isSearchingRandom) && (isMinimized || !onCallsRoute);

  return (
    <>
      {incomingCall && !activeRoom && !isSearchingRandom && (
        <div className="fixed left-1/2 top-3 z-[65] w-[calc(100vw-1.5rem)] max-w-2xl -translate-x-1/2 rounded-3xl border border-emerald-400/60 bg-gradient-to-r from-[#064E3B] via-[#0E6B3B] to-[#15803D] px-4 py-3.5 text-white shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 animate-pulse items-center justify-center rounded-full bg-white/20">
                <PhoneIncoming className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  {incomingCall.isRandom ? "Random Speaking Match" : "Incoming Call"}
                </span>
                <p className="font-display text-sm font-extrabold sm:text-base">
                  {incomingCall.hostName}
                </p>
                <p className="text-xs text-emerald-100">
                  {incomingCall.topic || incomingCall.title || "English Speaking Practice"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void declineIncomingInvite(incomingCall.id)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-rose-700"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                Decline
              </button>
              <button
                type="button"
                onClick={() => void acceptIncomingInvite(incomingCall.id, false)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/25"
              >
                <Phone className="h-3.5 w-3.5" />
                Audio
              </button>
              <button
                type="button"
                onClick={() => void acceptIncomingInvite(incomingCall.id, true)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2 text-xs font-extrabold text-[#0E6B3B] transition hover:bg-emerald-50"
              >
                <Video className="h-3.5 w-3.5" />
                Accept Video
              </button>
            </div>
          </div>
        </div>
      )}

      {showMinimizedWindow && <MinimizedCallFloatingWindow />}
    </>
  );
}
