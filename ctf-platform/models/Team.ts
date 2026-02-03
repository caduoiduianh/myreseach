import mongoose, { Schema } from "mongoose"

const TeamSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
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

    // 3. Last checking time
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