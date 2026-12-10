import mongoose from "mongoose";

const communityPostSchema = new mongoose.Schema(
  {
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
      maxlength: 1000,
    },
    likeCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    commentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["active", "deleted"],
      default: "active",
      index: true,
    },
  },
  { timestamps: true }
);

communityPostSchema.index({ status: 1, createdAt: -1, _id: -1 });
communityPostSchema.index({ authorId: 1, status: 1, createdAt: -1 });

export default mongoose.models.CommunityPost ||
  mongoose.model("CommunityPost", communityPostSchema);
