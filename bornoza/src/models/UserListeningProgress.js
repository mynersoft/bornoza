import mongoose from "mongoose";

const userListeningProgressSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true }, // Firebase UID from verified token
    videoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ListeningVideo",
      required: true,
    },
    completed: { type: Boolean, default: true },
    completedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

userListeningProgressSchema.index({ userId: 1, videoId: 1 }, { unique: true });
userListeningProgressSchema.index({ userId: 1, completed: 1 });

export default mongoose.models.UserListeningProgress ||
  mongoose.model("UserListeningProgress", userListeningProgressSchema);
