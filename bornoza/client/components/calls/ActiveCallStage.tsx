import React, { useEffect, useState } from "react";
import {
  Copy,
  Mic,
  MicOff,
  PhoneOff,
  Power,
  RefreshCw,
  SkipForward,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { StudentAvatar } from "../common/UiPrimitives";
import { CallRoomSummary } from "../../types/api";

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ActiveCallStage({
  room,
  audioMuted,
  videoEnabled,
  connectionState,
  remoteStreams,
  localVideoRef,
  canSwitchCamera,
  skipBusy,
  onToggleMic,
  onToggleVideo,
  onSwitchCamera,
  onSkipRandomPartner,
  onLeaveCall,
}: {
  room: CallRoomSummary;
  audioMuted: boolean;
  videoEnabled: boolean;
  connectionState: string;
  remoteStreams: Record<string, MediaStream>;
  localVideoRef: React.RefObject<HTMLVideoElement | null>;
  canSwitchCamera: boolean;
  skipBusy: boolean;
  onToggleMic: () => void;
  onToggleVideo: () => void;
  onSwitchCamera: () => void;
  onSkipRandomPartner: () => void;
  onLeaveCall: (endForAll?: boolean) => void;
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);

  const remoteParticipants = room.participants.filter((p) => !p.isSelf);
  const isOneToOne = room.mode === "direct" || room.mode === "random";
  const canHostEndAll =
    room.isHost && (room.mode === "group_public" || room.mode === "group_private");

  useEffect(() => {
    if (room.status !== "active" && remoteParticipants.length === 0) {
      setElapsedSeconds(0);
      return;
    }
    const startMs = room.startedAt ? Date.parse(room.startedAt) : Date.now();
    const update = () => {
      const diff = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      setElapsedSeconds(diff);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [room.id, room.status, room.startedAt, remoteParticipants.length]);

  const handleCopyCode = async () => {
    if (!room.roomCode) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="flex h-[calc(100vh-11rem)] flex-col gap-4 rounded-3xl bg-slate-950 p-4 text-white shadow-2xl sm:p-5 lg:h-[calc(100vh-7.5rem)]">
      {/* Top Call Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate font-display text-lg font-extrabold">{room.title}</h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                connectionState === "connected"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : room.status === "ringing"
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-blue-500/20 text-blue-300"
              }`}
            >
              {room.status === "ringing"
                ? "Ringing"
                : connectionState === "connected"
                  ? `Live • ${formatDuration(elapsedSeconds)}`
                  : room.participants.length > 1
                    ? `${connectionState} • ${formatDuration(elapsedSeconds)}`
                    : "Waiting"}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-400">
            {room.topic || room.mode.replace("_", " ")} • {room.participants.length}/
            {room.maxParticipants} in call
          </p>
        </div>

        <div className="flex items-center gap-2">
          {room.roomCode && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              <span>{copiedCode ? "Copied!" : `Code: ${room.roomCode}`}</span>
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Adaptive Video Stage: PiP overlay for 1-on-1 when partner present, Grid otherwise */}
      {isOneToOne ? (
        <div className="relative flex-1 overflow-hidden rounded-3xl border border-slate-800 bg-slate-900">
          {remoteParticipants.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <StudentAvatar
                name={room.isHost ? room.targetName || room.title : room.hostName}
                size="xl"
              />
              <p className="mt-4 font-display text-lg font-extrabold">
                {room.status === "ringing" ? "Ringing partner..." : "Connecting to partner..."}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Stay on this screen while your practice partner joins.
              </p>
            </div>
          ) : (
            (() => {
              const partner = remoteParticipants[0];
              const stream = remoteStreams[partner.userId];
              const hasRemoteVideo = Boolean(stream && partner.videoEnabled);
              return (
                <div className="relative flex h-full w-full items-center justify-center">
                  {hasRemoteVideo ? (
                    <video
                      autoPlay
                      playsInline
                      ref={(el) => {
                        if (el && el.srcObject !== stream) el.srcObject = stream;
                      }}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <>
                      {/* Keep hidden audio stream mounted so remote voice plays even in audio-only mode */}
                      {stream && (
                        <video
                          autoPlay
                          playsInline
                          ref={(el) => {
                            if (el && el.srcObject !== stream) el.srcObject = stream;
                          }}
                          className="hidden"
                        />
                      )}
                      <div className="flex flex-col items-center">
                        <StudentAvatar name={partner.name} size="xl" />
                        <p className="mt-3 font-display text-lg font-bold">{partner.name}</p>
                        <p className="text-xs text-slate-400">
                          {partner.videoEnabled ? "Audio Connected" : "Audio-Only Mode"}
                        </p>
                      </div>
                    </>
                  )}
                  <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold">
                    {partner.name} {partner.audioMuted ? "(Muted)" : ""}
                  </span>
                </div>
              );
            })()
          )}

          {/* Local PiP Window */}
          <div className="absolute bottom-3 right-3 h-32 w-24 overflow-hidden rounded-2xl border-2 border-white/25 bg-slate-800 shadow-xl sm:h-40 sm:w-32">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full object-cover ${videoEnabled ? "block" : "hidden"}`}
            />
            {!videoEnabled && (
              <div className="flex h-full flex-col items-center justify-center">
                <StudentAvatar name="You" size="sm" />
                <span className="mt-1 text-[10px] text-slate-300">Cam Off</span>
              </div>
            )}
            <span className="absolute bottom-1 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-bold">
              You {audioMuted ? "🔇" : ""}
            </span>
          </div>
        </div>
      ) : (
        /* Group Call Grid */
        <div
          className={`grid flex-1 gap-3 overflow-y-auto ${
            remoteParticipants.length >= 2 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"
          }`}
        >
          {/* Self Tile */}
          <div className="relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-3xl border border-slate-800 bg-slate-900">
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

          {remoteParticipants.length === 0 ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-slate-900/50 p-6 text-center">
              <Users className="h-10 w-10 text-slate-500" />
              <p className="mt-2 font-display text-base font-bold">Waiting for learners...</p>
              <p className="mt-1 text-xs text-slate-400">
                {room.roomCode
                  ? `Share code ${room.roomCode} to invite friends.`
                  : "Other students can join from Public Rooms."}
              </p>
            </div>
          ) : (
            remoteParticipants.map((p) => {
              const stream = remoteStreams[p.userId];
              const showVideo = Boolean(stream && p.videoEnabled);
              return (
                <div
                  key={p.userId}
                  className="relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-3xl border border-slate-800 bg-slate-900"
                >
                  {stream && (
                    <video
                      autoPlay
                      playsInline
                      ref={(el) => {
                        if (el && el.srcObject !== stream) el.srcObject = stream;
                      }}
                      className={showVideo ? "h-full w-full object-cover" : "hidden"}
                    />
                  )}
                  {!showVideo && (
                    <div className="flex flex-col items-center">
                      <StudentAvatar name={p.name} size="xl" />
                      <p className="mt-2 text-xs text-slate-400">
                        {p.videoEnabled ? "Connecting video..." : "Audio Only"}
                      </p>
                    </div>
                  )}
                  <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold">
                    {p.name} {p.audioMuted ? "(Muted)" : ""}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Bottom Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={onToggleMic}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            audioMuted ? "bg-rose-600 text-white" : "bg-slate-800 hover:bg-slate-700"
          }`}
          aria-label={audioMuted ? "Unmute microphone" : "Mute microphone"}
          title={audioMuted ? "Unmute" : "Mute"}
        >
          {audioMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={onToggleVideo}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            !videoEnabled ? "bg-rose-600 text-white" : "bg-slate-800 hover:bg-slate-700"
          }`}
          aria-label={videoEnabled ? "Turn camera off" : "Turn camera on"}
          title={videoEnabled ? "Turn Camera Off" : "Turn Camera On"}
        >
          {videoEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>

        {canSwitchCamera && videoEnabled && (
          <button
            type="button"
            onClick={onSwitchCamera}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 transition hover:bg-slate-700"
            aria-label="Switch camera"
            title="Switch Camera"
          >
            <RefreshCw className="h-5 w-5" />
          </button>
        )}

        {room.isRandom && (
          <button
            type="button"
            disabled={skipBusy}
            onClick={onSkipRandomPartner}
            className="flex h-12 items-center gap-2 rounded-full bg-indigo-600 px-5 text-xs font-extrabold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <SkipForward className="h-4 w-4" />
            {skipBusy ? "Finding..." : "Next Partner"}
          </button>
        )}

        <button
          type="button"
          onClick={() => onLeaveCall(false)}
          className="flex h-12 items-center gap-2 rounded-full bg-rose-600 px-6 text-xs font-extrabold text-white transition hover:bg-rose-700"
        >
          <PhoneOff className="h-4 w-4" />
          {isOneToOne ? "End Call" : "Leave"}
        </button>

        {canHostEndAll && (
          <button
            type="button"
            onClick={() => onLeaveCall(true)}
            className="flex h-12 items-center gap-2 rounded-full border border-rose-500/50 bg-rose-950/70 px-4 text-xs font-extrabold text-rose-200 transition hover:bg-rose-900"
            title="Close room for everyone"
          >
            <Power className="h-4 w-4" />
            End All
          </button>
        )}
      </div>
    </div>
  );
}
