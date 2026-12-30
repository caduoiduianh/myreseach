import mongoose, { Schema } from "mongoose"

const FlagSchema = new Schema(
  {
    matchId: String,
    teamId: String,
    service: { type: String, enum: ["web", "crypto", "reverse"] },
    round: Number,
    expiresAtMs: Number,
    value: {
      type: String,
      required: true,
      unique: true,
    },
    owner: {
      type: String,
      required: true,
      ref: "Team",
    },
    // Instead of a simple boolean, track which teams have submitted this flag
    submissions: [
      {
        teamId: String,
        points: Number,
        penalty: Number,
        team: {
          type: String,
          ref: "Team",
        },
        submittedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
  },
)

FlagSchema.index({ matchId: 1, round: 1, teamId: 1, service: 1 },
  { unique: true, partialFilterExpression: { matchId: { $exists: true } } })

FlagSchema.index({ matchId: 1, "submissions.teamId": 1 })

export default mongoose.models.Flag || mongoose.model("Flag", FlagSchema)
