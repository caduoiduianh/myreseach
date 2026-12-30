import { randomUUID, createHash } from "node:crypto"
import { clock, matches, transition, type State } from "./match"
import { rankTeams } from "./rules"
import Team from "@/models/Team"

import { intervals, type Hill } from "./holds"
export { intervals, type Hill } from "./holds"

export const newHills = (): Hill[] => ["North", "Central", "South"].map(name => ({ name, changes: [] }))
const digest = (code: string) => createHash("sha256").update(code).digest("hex")
const latest = (hill: Hill) => hill.changes.at(-1) ?? { owner: null, online: true, atMs: 0 }

export async function hillBoard(state: State, elapsedMs = clock(state).elapsedMs) {
  const teams = await Team.find().select("name")
  const names = new Map(teams.map(t => [String(t._id), t.name]))
  const hills = state.hills ?? []
  const totals = new Map<string, number>()
  for (const row of intervals(hills, elapsedMs)) {
    if (row.owner) totals.set(row.owner, (totals.get(row.owner) ?? 0) + row.heldMs)
  }
  return {
    scores: rankTeams(teams.map(t => ({
      team: String(t.name), score: (totals.get(String(t._id)) ?? 0) / 1000,
    }))),
    targets: hills.map(h => {
      const { owner, online, atMs } = latest(h)
      return { name: h.name, owner: owner ? names.get(owner) : null, online, atMs }
    }),
  }
}

export async function changeHill(request: Request, actor: string, admin: boolean) {
  const { target, action, code } = await request.json().catch(() => null) ?? {}
  const conflict = () => Response.json({ message: "Action unavailable or proof expired" }, { status: 409 })
  return transition(async state => {
    const hill = state.hills?.find(h => h.name === target)
    if (!hill || state.phase !== "running") return conflict()
    const { owner, online } = latest(hill)
    const atMs = clock(state).elapsedMs
    let issued: string | undefined
    if (admin && action === "issue" && online) {
      issued = randomUUID()
      hill.proof = { digest: digest(issued), expiresMs: atMs + 60000 }
    } else {
      if (admin && ["neutral", "offline", "online"].includes(action)) {
        if (online === (action === "online") || (action === "neutral" && !owner)) return conflict()
        hill.changes.push({ atMs, actor, owner: null, online: action !== "offline" })
      } else if (!admin && action === "claim" && online && owner !== actor &&
          typeof code === "string" && hill.proof && hill.proof.expiresMs > atMs &&
          digest(code.trim()) === hill.proof.digest && await Team.exists({ _id: actor })) {
        hill.changes.push({ atMs, actor, owner: actor, online: true })
      } else return conflict()
      delete hill.proof
    }
    const updated = await (await matches()).replaceOne({ _id: "current", matchId: state.matchId }, state)
    if (!updated.matchedCount) return conflict()
    return Response.json({ success: true, code: issued, atMs }, { headers: { "Cache-Control": "no-store" } })
  })
}
