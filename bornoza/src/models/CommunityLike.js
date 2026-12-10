import mongoose from "mongoose";

const communityLikeSchema = new mongoose.Schema(
  {
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CommunityPost",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

communityLikeSchema.index({ postId: 1, userId: 1 }, { unique: true });
communityLikeSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.models.CommunityLike ||
  mongoose.model("CommunityLike", communityLikeSchema);
