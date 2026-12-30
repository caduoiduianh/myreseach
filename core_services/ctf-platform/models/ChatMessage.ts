import mongoose, { Schema } from "mongoose"

const ChatMessageSchema = new Schema(
  {
    nickname: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    teamName: {
      type: String,
      required: true,
      ref: "Team",
    },
  },
  {
    timestamps: true,
  },
)

ChatMessageSchema.index({ createdAt: -1, _id: -1 })

export default mongoose.models.ChatMessage || mongoose.model("ChatMessage", ChatMessageSchema)
