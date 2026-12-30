import { randomUUID } from "node:crypto"
import { rename, writeFile } from "node:fs/promises"
import { NextResponse } from "next/server"
import { currentAccount } from "@/lib/session"
import { machineId } from "@/lib/roster"
import { currentMatch } from "@/lib/match"
import Team from "@/models/Team"

const error = (status: number, message: string) => NextResponse.json({ error: message }, { status })

export async function POST(request: Request) {
  const account = await currentAccount("team")
  if (!account) return error(401, "Sign in as a team")
  if ((await currentMatch()).hills) return error(409, "Not an A&D match")
  const body = await request.json().catch(() => null)
  if (!body || typeof body.service !== "string" || !["web", "crypto", "reverse"].includes(body.service)) {
    return error(400, "Invalid service")
  }
  if (Object.keys(body).some(k => k !== "service")) return error(403, "Target is assigned by the server")
  if (!machineId(account.username)) return error(403, "Unassigned team")
  const service = body.service
  const field = `lastPatched.${service}`
  const now = new Date()
  const team = await Team.findOneAndUpdate({
    _id: account.id, username: account.username,
    $or: [{ [field]: { $exists: false } }, { [field]: { $lte: new Date(now.getTime() - 30000) } }],
  }, { $set: { [field]: now } })
  if (!team) return error(429, "Wait 30 seconds before requesting another restart")
  const target = `${account.username}_${service}`
  const marker = `/app/signals/${target}`
  const requestId = randomUUID()
  try {
    const temp = marker + "." + requestId
    await writeFile(temp, requestId + "\n", { flag: "wx", mode: 0o644 })
    await rename(temp, marker)
    console.info("restart requested", { target, requestId })
    return NextResponse.json({ success: true, message: "Restart requested. Check service status on the scoreboard." }, { status: 202 })
  } catch {
    await Team.updateOne({ _id: account.id, [field]: now }, { $unset: { [field]: 1 } })
    return error(503, "Restart signal unavailable")
  }
}
