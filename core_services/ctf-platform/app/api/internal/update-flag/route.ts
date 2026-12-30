import connect from "@/lib/mongodb"
import { assignedTeam, validFlags } from "@/lib/roster"
import Team from "@/models/Team"
import Flag from "@/models/Flag"

export async function POST(request: Request) {
  const secret = process.env.ADMIN_SECRET_KEY
  if (!secret || request.headers.get("x-admin-token") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const { teamId, infraId, flags } = await request.json().catch(() => null) ?? {}
  const identity = assignedTeam(teamId, infraId)
  if (!identity || !validFlags(flags)) {
    return Response.json({ error: "Invalid assignment or flags" }, { status: 400 })
  }

  await connect()
  const team = await Team.findOne(identity).select("name flags")
  if (!team) return Response.json({ error: "Unknown assignment" }, { status: 404 })
  const conflict = () => Response.json({ error: "Service assignments changed" }, { status: 409 })
  if (!validFlags(team.flags) || await Flag.countDocuments({ owner: team.name, value: { $in: team.flags } }) !== 3 ||
      await Flag.exists({ value: { $in: flags } })) return conflict()

  // Match each service by its previous value, independent of MongoDB query order.
  const result = await Flag.bulkWrite(flags.map((value, i) => ({
    updateOne: {
      filter: { owner: team.name, value: team.flags[i] },
      update: { $set: { value, submissions: [] } },
    },
  })))
  if (result.matchedCount !== 3) return conflict()
  const updated = await Team.updateOne({ ...identity, name: team.name, flags: team.flags }, { $set: { flags } })
  if (!updated.matchedCount) return conflict()
  return Response.json({ success: true, updated: result.matchedCount })
}
