import { currentAccount } from "@/lib/session"
import { hillBoard, intervals } from "@/lib/hill"
import { clock, transition } from "@/lib/match"
import { balances, history, replay } from "@/lib/ledger"
import Team from "@/models/Team"

export async function GET() {
  if (!await currentAccount("admin")) return Response.json({ message: "Unauthorized" }, { status: 401 })
  return transition(async state => {
    if (!state.matchId) return Response.json({ entries: [], teams: [] })
    if (state.hills) {
      const elapsed = clock(state).elapsedMs
      const entries = intervals(state.hills, elapsed)
      const board = await hillBoard(state, elapsed)
      const teams = (await Team.find().select("name")).map(t => ({
        id: String(t._id), name: t.name, score: board.scores.find(s => s.team === t.name)?.score ?? 0,
        replayed: entries.filter(e => e.owner === String(t._id)).reduce((sum, e) => sum + e.heldMs, 0) / 1000,
      }))
      return Response.json({ mode: "koth", teams, entries })
    }
    const live = await balances(state.matchId)
    const rebuilt = await replay(state.matchId)
    const teams = (await Team.find().select("name")).map(t => ({
      id: String(t._id), name: t.name, score: live.get(String(t._id))?.score ?? 0,
      replayed: rebuilt.get(String(t._id))?.score ?? 0,
    }))
    return Response.json({ teams, entries: await history(state.matchId) })
  })
}
