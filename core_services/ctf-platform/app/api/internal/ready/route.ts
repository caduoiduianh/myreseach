import { inSync } from "@/lib/flag-round"
import { lineup } from "@/lib/lineup"
import { matches, transition } from "@/lib/match"

export async function POST(request: Request) {
  const secret = process.env.ADMIN_SECRET_KEY
  if (!secret || request.headers.get("x-admin-token") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const ids = (await request.json().catch(() => null))?.teamIds
  if (!Array.isArray(ids) || !ids.length) return Response.json({ error: "Invalid roster" }, { status: 400 })
  return transition(async state => {
    if (state.hills) return Response.json({ message: "Not an A&D match" }, { status: 409 })
    if (state.phase !== "waiting") return Response.json({ waiting: false })
    const teams = await lineup()
    if (!inSync(state, 0) || !teams || teams.length !== ids.length || teams.some((team, i) => team.teamId !== ids[i])) {
      return Response.json({ error: "Roster changed" }, { status: 409 })
    }
    state.ready = { ids, at: Date.now() }
    await (await matches()).replaceOne({ _id: "current" }, state, { upsert: true })
    return Response.json({ waiting: true })
  })
}
