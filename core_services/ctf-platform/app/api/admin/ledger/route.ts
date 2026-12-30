import { currentAccount } from "@/lib/session"
import { hillBoard, intervals } from "@/lib/hill"
import { clock, transition } from "@/lib/match"
import { balances, history, rebuild } from "@/lib/ledger"
import Team from "@/models/Team"

type Summary = { id: string, name: string, score: number, replayed: number }

function cell(value: string | number) {
  if (typeof value === "number") return String(value)
  const plain = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + plain.replaceAll('"', '""') + '"'
}

export async function GET(request: Request) {
  if (!await currentAccount("admin")) return Response.json({ message: "Unauthorized" }, { status: 401 })
  const format = new URL(request.url).searchParams.get("format")
  if (format && !["csv", "json"].includes(format)) return new Response(null, { status: 400 })
  return transition(async state => {
    const elapsed = clock(state).elapsedMs
    const mode = state.hills ? "koth" : "ad"
    function report(teams: Summary[], entries: unknown[]) {
      const headers = new Headers({ "Cache-Control": "private, no-store" })
      if (format) headers.set("Content-Disposition", `attachment; filename="ctf-${mode}.${format}"`)
      if (format === "csv") {
        headers.set("Content-Type", "text/csv; charset=utf-8")
        const rows = [
          ["matchId", "mode", "elapsedMs", "teamId", "name", "score", "replayed"],
          ...teams.map(t => [state.matchId ?? "", mode, elapsed, t.id, t.name, t.score, t.replayed]),
        ]
        return new Response(rows.map(row => row.map(cell).join(",")).join("\r\n") + "\r\n", { headers })
      }
      return Response.json({ matchId: state.matchId, mode, elapsedMs: elapsed, phase: state.phase, teams, entries }, { headers })
    }
    if (!state.matchId) return report([], [])
    if (state.hills) {
      const entries = intervals(state.hills, elapsed)
      const board = await hillBoard(state, elapsed)
      const teams = (await Team.find().select("name")).map(t => ({
        id: String(t._id), name: t.name, score: board.scores.find(s => s.team === t.name)?.score ?? 0,
        replayed: entries.filter(e => e.owner === String(t._id)).reduce((sum, e) => sum + e.heldMs, 0) / 1000,
      }))
      return report(teams, entries)
    }
    const live = await balances(state.matchId)
    const entries = await history(state.matchId)
    const rebuilt = rebuild(entries)
    const teams = (await Team.find().select("name")).map(t => ({
      id: String(t._id), name: t.name, score: live.get(String(t._id))?.score ?? 0,
      replayed: rebuilt.get(String(t._id))?.score ?? 0,
    }))
    return report(teams, entries)
  })
}
