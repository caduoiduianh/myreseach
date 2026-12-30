import { rules } from "@/lib/rules"
import { balances, record } from "@/lib/ledger"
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
    if (state.hills || state.phase !== "running") return closed()
    if (tick !== clock(state).tick) {
      return Response.json({ error: "Stale SLA tick" }, { status: 409 })
    }
    const change = servicesList.reduce((sum, key) => sum + (services[key] ? rules.slaUp : rules.slaDown), 0)
    if (!state.matchId || !await Team.exists(identity)) return Response.json({ error: "Unknown team" }, { status: 404 })
    const updated = await record({ _id: state.matchId + ":sla:" + teamId + ":" + tick,
      matchId: state.matchId, teamId, tick, services, points: change, at: new Date(), kind: "sla" })
    return Response.json({
      success: true, team: teamId, tick, applied: Boolean(updated),
      scoreChange: updated ? change : 0, newScore: (await balances(state.matchId)).get(teamId)?.score,
    })
  })
}
