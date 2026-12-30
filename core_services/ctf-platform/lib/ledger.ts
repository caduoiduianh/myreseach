import mongoose from "mongoose"
import Flag from "@/models/Flag"
import { intervals } from "./hill"
import { clock, currentMatch } from "./match"

export type Entry = {
  _id: string
  matchId: string
  at: Date
  kind: "sla" | "passive" | "adjustment" | "capture"
  teamId: string
  points: number
  ownerId?: string
  penalty?: number
  reason?: string
  admin?: string
  tick?: number
  services?: Record<string, boolean>
}
type Balance = { score: number, tick: number, serviceStatus?: Record<string, boolean> }
type Board = Map<string, Balance>
const shared = globalThis as typeof globalThis & { writeTail?: Promise<void>, projection?: { id: string, data: Promise<Board> } }
export const events = () => mongoose.connection.db!.collection<Entry>("scoreEvents")

function apply(board: Board, event: Entry) {
  const row = board.get(event.teamId) ?? { score: 0, tick: -1 }
  row.score += event.points
  if (event.tick !== undefined && event.tick > row.tick) {
    row.tick = event.tick
    row.serviceStatus = event.services
  }
  board.set(event.teamId, row)
  if (event.ownerId && event.penalty) {
    const owner = board.get(event.ownerId) ?? { score: 0, tick: -1 }
    owner.score -= event.penalty
    board.set(event.ownerId, owner)
  }
}

export async function history(matchId: string) {
  const rows = await events().find({ matchId }).toArray()
  const flags = Flag.find({ matchId, "submissions.0": { $exists: true } }).select("teamId submissions").lean().cursor()
  for await (const flag of flags) {
    for (const sub of flag.submissions) {
      if (!Number.isSafeInteger(sub.points) || !Number.isSafeInteger(sub.penalty)) {
        throw new Error("Legacy match requires a fresh competition")
      }
      rows.push({ _id: String(sub._id), matchId, at: sub.submittedAt, kind: "capture",
        teamId: sub.teamId, ownerId: flag.teamId, points: sub.points, penalty: sub.penalty })
    }
  }
  return rows.sort((a, b) => a.at.getTime() - b.at.getTime())
}

export async function replay(matchId: string) {
  const board: Board = new Map()
  for (const row of await history(matchId)) apply(board, row)
  return board
}

// All writers load the same projection before committing. A process restart
// rebuilds it from MongoDB. It is never a second durable source of scores.
export async function balances(id?: string): Promise<Board> {
  const state = id ? undefined : await currentMatch()
  if (state?.hills) {
    const board: Board = new Map()
    for (const row of intervals(state.hills, clock(state).elapsedMs)) {
      if (!row.owner) continue
      const balance = board.get(row.owner) ?? { score: 0, tick: -1 }
      balance.score += row.heldMs
      board.set(row.owner, balance)
    }
    for (const balance of board.values()) balance.score /= 1000
    return board
  }
  const matchId = id ?? state?.matchId
  if (!matchId) return new Map()
  if (shared.projection?.id !== matchId) shared.projection = { id: matchId, data: replay(matchId) }
  const projection = shared.projection
  try {
    return await projection.data
  } catch (error) {
    if (shared.projection === projection) delete shared.projection
    throw error
  }
}

export async function record(event: Entry, claim?: () => Promise<boolean>) {
  const previous = shared.writeTail
  let release!: () => void
  shared.writeTail = new Promise(resolve => { release = resolve })
  try {
    await previous
    const board = await balances(event.matchId)
    if (claim) {
      if (!await claim()) return false
    } else {
      const result = await events().updateOne({ _id: event._id }, { $setOnInsert: event }, { upsert: true })
      if (!result.upsertedCount) return false
    }
    apply(board, event)
    return true
  } catch (error) {
    // An interrupted acknowledgement can hide a successful write.
    delete shared.projection
    throw error
  } finally {
    release()
  }
}
