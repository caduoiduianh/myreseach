import mongoose, { Schema } from "mongoose"

const sessionSchema = new Schema({
  _id: { type: String, required: true },
  role: { type: String, enum: ["team", "admin"], required: true },
  subject: { type: Schema.Types.ObjectId, required: true, index: true },
  version: { type: Number, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
})

export default mongoose.models.Session || mongoose.model("Session", sessionSchema)
