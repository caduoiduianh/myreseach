import mongoose, { Schema } from "mongoose"

const TeamSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
    },
    username: {
      immutable: true,
      type: String,
      required: true,
      unique: true,
    },
    sessionVersion: { type: Number, default: 0 },
    password: {
      select: false,
      type: String,
      required: true,
    },
    score: {
      type: Number,
      default: 0,
    },
    flags: [
      {
        type: String,
      },
    ],
    // 1. Flag defense right now ( host_bot overwritted here 60 seconds/once (5 minutes/once) )
    flag: {
      type: String, 
      default: "" 
    },

    // 2. Service status
    // Form was: { "web": true, "crypto": false }
    serviceStatus: { 
      type: Object, 
      default: {} 
    },

    // 3. Last patching
    // Form was: { "web": "2026-03-04T10:45:00.000Z", "crypto": "2026-03-04T11:00:00.000Z" }
    lastPatched: {
      type: Object,
      default: {}
    },

    // 4. Last checking time
    lastSlaTick: Number,
    lastChecked: {
      type: Date,
      default: Date.now
    },
  },
  {
    timestamps: true,
  },
)

export default mongoose.models.Team || mongoose.model("Team", TeamSchema)