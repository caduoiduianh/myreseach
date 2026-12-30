import connect from "@/lib/mongodb"
import { machineId, teamCount, validFlags } from "@/lib/roster"
import Team from "@/models/Team"
import Flag from "@/models/Flag"

export async function lineup(checkFlags = true) {
  await connect()
  const teams = await Team.find().select("name username flags")
  const flags = checkFlags ? await Flag.find({ value: { $in: teams.flatMap(t => t.flags) } }).select("owner value") : []
  const owners = new Map(flags.map(f => [f.value, f.owner]))
  const roster = teams.map(team => ({
    teamId: String(team._id), infraId: machineId(team.username), name: team.name,
  })).sort((a, b) => a.infraId - b.infraId)

  if (!teamCount() || roster.length !== teamCount() || roster.some((t, i) => t.infraId !== i + 1) ||
      checkFlags && (flags.length !== 3 * teams.length || teams.some(t => !validFlags(t.flags) ||
        t.flags.some((v: string) => owners.get(v) !== t.name)))) {
    return null
  }
  return roster
}
