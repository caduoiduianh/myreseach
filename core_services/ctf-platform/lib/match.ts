import type { Hill } from "./hill"
import type { CONFIG } from "./config"
import { rules } from "./rules"
import mongoose from "mongoose"
import connect from "./mongodb"

export type Phase = "waiting" | "running" | "paused" | "ended"
export type State = {
  _id: string
  phase: Phase
  elapsedMs: number
  since: number
  hills?: Hill[]
  matchId?: string
  settings?: typeof CONFIG
  flagSync?: { round: number, checkedAt: number, errors: { infraId: number, services: string[] }[] }
  ready?: { ids: string[], at: number }
  snapshot?: { scores: unknown[], stats: unknown[], targets?: unknown[] }
}

export async function matches() {
  await connect()
  return mongoose.connection.db!.collection<State>("matches")
}

export async function currentMatch(): Promise<State> {
  return await (await matches()).findOne({ _id: "current" }) ??
    { _id: "current", phase: "waiting", elapsedMs: 0, since: 0 }
}

export function clock(state: State, now = Date.now()) {
  const elapsedMs = state.elapsedMs + (state.phase === "running" ? Math.max(0, now - state.since) : 0)
  const ready = state.phase === "waiting" && Boolean(state.ready && now - state.ready.at < 30000)
  return { mode: state.hills ? "koth" : "ad", phase: state.phase, ready: Boolean(state.hills || ready), frozen: Boolean(state.snapshot), elapsedMs, serverTime: now,
    tick: Math.floor(elapsedMs / rules.tickMs) }
}

// One Next.js process in the lab. Admit concurrent scoring requests, but drain
// them before a transition or snapshot and queue later requests behind it.
const shared = globalThis as typeof globalThis & {
  matchGate?: { barrier: Promise<void>, active: Set<Promise<void>> }
}
const gate = shared.matchGate ??= { barrier: Promise.resolve(), active: new Set<Promise<void>>() }

export async function withMatch<T>(work: (state: State) => Promise<T>): Promise<T> {
  const barrier = gate.barrier
  let release!: () => void
  const done = new Promise<void>(resolve => { release = resolve })
  gate.active.add(done)
  try {
    await barrier
    return await work(await currentMatch())
  } finally {
    gate.active.delete(done)
    release()
  }
}

export async function transition<T>(work: (state: State) => Promise<T>): Promise<T> {
  const pending = Promise.all([gate.barrier, ...gate.active])
  let release!: () => void
  gate.barrier = new Promise<void>(resolve => { release = resolve })
  try {
    await pending
    return await work(await currentMatch())
  } finally {
    release()
  }
}

export function closed() {
  return Response.json({ success: false, message: "Match is not running" }, { status: 409 })
}
