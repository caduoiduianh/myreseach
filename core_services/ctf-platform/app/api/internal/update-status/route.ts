import { clock, closed, withMatch } from "@/lib/match"
import { assignedTeam } from "@/lib/roster"
import Team from "@/models/Team"

const servicesList = ["web", "crypto", "reverse"]

export async function POST(request: Request) {
  const secret = process.env.ADMIN_SECRET_KEY
  if (!secret || request.headers.get("x-admin-token") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const { teamId, infraId, services, tick } = await request.json().catch(() => null) ?? {}
  const identity = assignedTeam(teamId, infraId)
  if (!identity || !services || Object.keys(services).length !== 3 ||
      servicesList.some(key => typeof services[key] !== "boolean") ||
      !Number.isSafeInteger(tick) || tick < 0) {
    return Response.json({ error: "Invalid status report" }, { status: 400 })
  }

  return withMatch(async state => {
    if (state.phase !== "running") return closed()
    if (tick !== clock(state).tick) {
      return Response.json({ error: "Stale SLA tick" }, { status: 409 })
    }
    const change = servicesList.reduce((sum, key) => sum + (services[key] ? 10 : -50), 0)
    // Accept a team's latest check only once, including retries after a bot restart.
    const updated = await Team.findOneAndUpdate({
      ...identity, $or: [{ lastSlaTick: { $exists: false } }, { lastSlaTick: { $lt: tick } }],
    }, {
      $set: { serviceStatus: services, lastChecked: new Date(), lastSlaTick: tick },
      $inc: { score: change },
    }, { new: true }).select("score")
    const team = updated ?? await Team.findOne(identity).select("score")
    if (!team) return Response.json({ error: "Unknown team" }, { status: 404 })
    return Response.json({
      success: true, team: teamId, tick, applied: Boolean(updated),
      scoreChange: updated ? change : 0, newScore: team.score,
    })
  })
}
