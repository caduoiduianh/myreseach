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
      const teams = await lineup()
      const ids = state.ready?.ids
      if (!inSync(state, 0) || !ready || !teams || teams.length !== ids?.length || teams.some((t, i) => t.teamId !== ids[i])) {
        return Response.json({ message: "Run game-start and wait for the controller to verify all teams" }, { status: 409 })
      }
      state.settings ??= getCurrentConfig()
      delete state.ready
      state.phase = "running"
    } else if (action === "pause" && phase === "running") {
      state.phase = "paused"
    } else if (action === "resume" && phase === "paused") {
      state.phase = "running"
    } else if (action === "freeze" && phase === "running" && !frozen) {
      state.snapshot = { scores: await scores(), stats: await stats() }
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
    return Response.json(clock(state))
  })
}

export async function GET() {
  if (!await currentAccount("admin")) return Response.json({ message: "Unauthorized" }, { status: 401 })
  const state = await currentMatch()
  const round = roundAt(state)
  const errors = syncIssues(state, round)
  return Response.json({ ...clock(state), round, errors, ready: clock(state).ready && inSync(state, round) })
}
