import { randomUUID } from "node:crypto"
import { matches, transition } from "@/lib/match"
import { lifetime, roundAt, services } from "@/lib/flag-round"
import { lineup } from "@/lib/lineup"
import Team from "@/models/Team"
import Flag from "@/models/Flag"

const conflict = (message: string) => Response.json({ message }, { status: 409 })

export async function POST(request: Request) {
  const secret = process.env.ADMIN_SECRET_KEY
  if (!secret || request.headers.get("x-admin-token") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const { action, round, teamIds, files } = await request.json().catch(() => null) ?? {}
  if (!["prepare", "verify"].includes(action) || !Number.isSafeInteger(round) ||
      !Array.isArray(teamIds) || (action === "verify" && !Array.isArray(files))) {
    return Response.json({ error: "Invalid round request" }, { status: 400 })
  }

  return transition(async state => {
    if (state.hills) return Response.json({ message: "Not an A&D match" }, { status: 409 })
    if (state.phase === "ended" || round !== roundAt(state)) return conflict("Round changed")
    const teams = await lineup(action !== "verify")
    if (!teams || teams.length !== teamIds.length || teams.some((t, i) => teamIds[i] !== t.teamId)) {
      return conflict("Roster changed")
    }
    const db = await matches()
    if (!state.matchId) {
      if (state.phase !== "waiting" || action !== "prepare") return conflict("Match not initialized")
      state.matchId = randomUUID()
      await db.replaceOne({ _id: "current" }, state, { upsert: true })
    }
    const matchId = state.matchId
    if (action === "prepare") {
      // A retry after a lost response or partial write reuses the same service values.
      await Flag.bulkWrite(teams.flatMap(({ teamId, name }) => services.map(service => ({
        updateOne: {
          filter: { matchId, round, teamId, service },
          update: { $setOnInsert: { value: randomUUID(), owner: name, submissions: [],
            expiresAtMs: (round + 1) * lifetime } },
          upsert: true,
        },
      }))))
    }

    const docs = await Flag.find({ matchId, round }).select("teamId service value owner")
    const values = new Map(docs.map(f => [f.teamId + ":" + f.service, f]))
    const rows = teams.map(t => ({
      teamId: t.teamId, infraId: t.infraId,
      flags: services.map(service => {
        const doc = values.get(t.teamId + ":" + service)
        return doc?.owner === t.name ? doc.value : null
      }),
    }))
    if (action === "prepare") {
      if (rows.some(t => t.flags.some(v => !v))) return conflict("Incomplete service records")
      await Team.bulkWrite(rows.map(t => ({
        updateOne: { filter: { _id: t.teamId }, update: { $set: { flags: t.flags } } },
      })))
      return Response.json({ round, rows }, { headers: { "Cache-Control": "no-store" } })
    }

    const pointers = await Team.find().select("flags")
    const current = new Map(pointers.map(t => [String(t._id), t.flags]))
    const errors = rows.map((t, i) => ({
      infraId: t.infraId,
      services: services.filter((_, j) => !t.flags[j] || current.get(t.teamId)?.[j] !== t.flags[j] ||
        !Array.isArray(files[i]) || files[i].length !== 3 || files[i][j] !== t.flags[j]),
    })).filter(e => e.services.length)
    state.flagSync = { round, checkedAt: Date.now(), errors }
    if (errors.length) delete state.ready
    await db.replaceOne({ _id: "current" }, state)
    return Response.json({ success: !errors.length, errors })
  })
}
