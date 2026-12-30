import Team from "@/models/Team"
import { teamCount } from "@/lib/roster"
import { hillBoard } from "@/lib/hill"
import { getCurrentConfig } from "@/lib/config"
import { currentAccount } from "@/lib/session"
import { clock, currentMatch, matches, transition } from "@/lib/match"
import { scores, stats } from "@/lib/standings"
import { inSync, roundAt, syncIssues } from "@/lib/flag-round"
import { lineup } from "@/lib/lineup"

export async function POST(request: Request) {
  if (!await currentAccount("admin")) return Response.json({ message: "Unauthorized" }, { status: 401 })
  const action = (await request.json().catch(() => null))?.action
  return transition(async state => {
    const now = Date.now()
    const { elapsedMs, phase, frozen, ready } = clock(state, now)
    if (action === "start" && phase === "waiting") {
      if (state.hills) {
        if (teamCount() < 2 || await Team.countDocuments() !== teamCount()) {
          return Response.json({ message: "Incomplete roster" }, { status: 409 })
        }
      } else {
        const teams = await lineup()
        const ids = state.ready?.ids
        if (!inSync(state, 0) || !ready || !teams || teams.length !== ids?.length || teams.some((t, i) => t.teamId !== ids[i])) {
          return Response.json({ message: "Run game-start and wait for the controller to verify all teams" }, { status: 409 })
        }
      }
      state.settings ??= getCurrentConfig()
      delete state.ready
      state.phase = "running"
    } else if (action === "pause" && phase === "running") {
      state.phase = "paused"
    } else if (action === "resume" && phase === "paused") {
      state.phase = "running"
    } else if (action === "freeze" && phase === "running" && !frozen) {
      state.snapshot = state.hills ? { ...await hillBoard(state, elapsedMs), stats: [] } : { scores: await scores(), stats: await stats() }
    } else if (action === "unfreeze" && frozen) {
      delete state.snapshot
    } else if (action === "end" && (phase === "running" || phase === "paused")) {
      state.phase = "ended"
      delete state.snapshot
    } else {
      return Response.json({ message: "Invalid match transition" }, { status: 409 })
    }

    state.elapsedMs = elapsedMs
    state.since = now
    await (await matches()).replaceOne({ _id: "current" }, state, { upsert: true })
    return Response.json(clock(state, now))
  })
}

export async function GET() {
  if (!await currentAccount("admin")) return Response.json({ message: "Unauthorized" }, { status: 401 })
  const state = await currentMatch()
  if (state.hills) return Response.json(clock(state))
  const round = roundAt(state)
  const errors = syncIssues(state, round)
  return Response.json({ ...clock(state), round, errors, ready: clock(state).ready && inSync(state, round) })
}
