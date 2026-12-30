import connect from "@/lib/mongodb"
import { machineId, teamCount, validFlags } from "@/lib/roster"
import Team from "@/models/Team"
import Flag from "@/models/Flag"

export async function GET(request: Request) {
  const secret = process.env.ADMIN_SECRET_KEY
  if (!secret || request.headers.get("x-admin-token") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  await connect()
  const teams = await Team.find().select("name username flags")
  const flags = await Flag.find().select("owner value")
  const owners = new Map(flags.map(f => [f.value, f.owner]))
  const roster = teams.map(team => ({
    teamId: String(team._id), infraId: machineId(team.username), name: team.name,
  })).sort((a, b) => a.infraId - b.infraId)

  if (!teamCount() || roster.length !== teamCount() || roster.some((t, i) => t.infraId !== i + 1) ||
      flags.length !== 3 * teams.length || teams.some(t => !validFlags(t.flags) ||
        t.flags.some((v: string) => owners.get(v) !== t.name))) {
    return Response.json({ error: "Incomplete machine or service assignments" }, { status: 409 })
  }
  return Response.json(roster)
}
