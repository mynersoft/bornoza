import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatRoom",
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    senderName: { type: String, required: true, trim: true, maxlength: 80 },
    senderBadge: { type: String, default: "", maxlength: 30 },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    replyTo: {
      messageId: { type: mongoose.Schema.Types.ObjectId, ref: "ChatMessage", default: null },
      senderName: { type: String, default: "" },
      textPreview: { type: String, default: "" },
    },
  },
  { timestamps: true }
);

chatMessageSchema.index({ roomId: 1, createdAt: -1 });
chatMessageSchema.index({ senderId: 1, createdAt: -1 });
chatMessageSchema.index({ createdAt: -1, roomId: 1 });

export default mongoose.models.ChatMessage || mongoose.model("ChatMessage", chatMessageSchema);
