import mongoose from "mongoose";

const communityCommentSchema = new mongoose.Schema(
  {
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CommunityPost",
      required: true,
      index: true,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true }
);

communityCommentSchema.index({ postId: 1, createdAt: 1, _id: 1 });
communityCommentSchema.index({ authorId: 1, createdAt: -1 });

export default mongoose.models.CommunityComment ||
  mongoose.model("CommunityComment", communityCommentSchema);
