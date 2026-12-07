import mongoose from "mongoose";

const callSignalSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CallRoom",
      required: true,
      index: true,
    },
    fromUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    toUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["offer", "answer", "ice", "renegotiate", "bye"],
      required: true,
    },
    payload: {
      type: String,
      required: true,
      trim: true,
      maxlength: 24000,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

callSignalSchema.index({ createdAt: 1 }, { expireAfterSeconds: 300 });
callSignalSchema.index({ roomId: 1, toUserId: 1, createdAt: 1 });

export default mongoose.models.CallSignal || mongoose.model("CallSignal", callSignalSchema);
