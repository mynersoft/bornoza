import React from "react";
import { LogOut, Users, Video } from "lucide-react";
import { ModalWrapper, StudentAvatar } from "../common/UiPrimitives";
import { ChatMemberSummary, ChatRoomSummary } from "../../types/api";

export function ChatRoomInfoModal({
  open,
  room,
  members,
  currentUserId,
  onClose,
  onLeaveGroup,
  onVideoCallMember,
}: {
  open: boolean;
  room: ChatRoomSummary | null;
  members: ChatMemberSummary[];
  currentUserId?: string;
  onClose: () => void;
  onLeaveGroup: () => void;
  onVideoCallMember: (userId: string) => void;
}) {
  if (!room) return null;

  return (
    <ModalWrapper
      open={open}
      onClose={onClose}
      title={`${room.avatarEmoji} ${room.name}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {room.roomType === "direct" ? "Direct Conversation" : "Study Room"}
          </p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
            {room.description || "Practice everyday English together with instant AI grammar feedback."}
          </p>
          <div className="mt-3 flex items-center gap-4 text-xs font-bold text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#0E6B3B]" />
              {room.memberCount}/{room.maxMembers} members
            </span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {room.onlineCount} online now
            </span>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            Participants ({members.length})
          </p>
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {members.map((m) => {
              const isSelf = currentUserId && m.id === currentUserId;
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-100 p-2.5 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2.5">
                    <StudentAvatar name={m.name} size="sm" />
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {m.name} {isSelf ? "(You)" : ""}
                      </p>
                      <p className="text-[11px] text-slate-500">{m.badge}</p>
                    </div>
                  </div>
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onVideoCallMember(m.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-purple-50 px-2.5 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-100 dark:bg-purple-950/60 dark:text-purple-300"
                      title="Start video call"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Call
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {room.roomType === "group" && room.isMember && (
          <button
            type="button"
            onClick={onLeaveGroup}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
            Leave Group Room
          </button>
        )}
      </div>
    </ModalWrapper>
  );
}
