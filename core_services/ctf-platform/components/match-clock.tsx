"use client"

import { HillPanel } from "./hill-panel"
import { useEffect, useState } from "react"
import type { Phase } from "@/lib/match"

type Reading = {
  mode: "ad" | "koth"
  round?: number
  errors?: { infraId: number, services: string[] }[] | null
  ready: boolean, phase: Phase, frozen: boolean, elapsedMs: number, received: number }

export function MatchClock({ admin = false, player = false, onMode }: { admin?: boolean, player?: boolean, onMode?: (value: boolean) => void }) {
  const [reading, setReading] = useState<Reading>()
  const [now, setNow] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (busy) return
    let stopped = false
    let timeout: ReturnType<typeof setTimeout>
    async function sync() {
      try {
        const res = await fetch(admin ? "/api/admin/match" : "/api/match", { cache: "no-store" })
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (!stopped) {
          setReading({ ...data, received: performance.now() })
          onMode?.(data.mode === "koth")
        }
      } catch {
        if (!stopped) setReading(undefined)
      }
      if (!stopped) timeout = setTimeout(sync, 3000)
    }
    void sync()
    const timer = setInterval(() => setNow(performance.now()), 500)
    return () => { stopped = true; clearTimeout(timeout); clearInterval(timer) }
  }, [admin, busy, onMode])

  async function change(action: string) {
    if (action === "end" && !confirm("End the match and publish final scores? This cannot be resumed.")) return
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/admin/match", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (res.ok) setReading({ ...data, received: performance.now() })
      else setError(data.message || "Transition rejected")
    } catch {
      setError("Could not confirm the change. Check the match status.")
    } finally {
      setBusy(false)
    }
  }

  if (!reading) return <p className="mb-4 text-gray-400">Waiting for server clock…</p>
  const { phase, frozen, elapsedMs, received } = reading
  const seconds = Math.floor((elapsedMs + (phase === "running" ? Math.max(0, now - received) : 0)) / 1000)
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":")
  const actions = {
    waiting: ["start"], running: ["pause", frozen ? "unfreeze" : "freeze", "end"],
    paused: ["resume", ...(frozen ? ["unfreeze"] : []), "end"], ended: [],
  }[phase]
  return (
    <><section aria-label="Match clock" className="mb-6 flex flex-wrap items-center gap-4 rounded-lg border border-gray-700 bg-gray-800 p-4">
      <strong className="capitalize text-white">{phase}</strong>
      <span className="font-mono text-xl text-blue-300">{time}</span>
      {frozen && <span className="text-amber-300">Public standings frozen</span>}
      {admin && phase === "waiting" && !reading.ready && (
        <span className="text-amber-300">Run game-start and wait for controller checks.</span>
      )}
      {admin && phase !== "ended" && reading.round !== undefined && (
        <span className={reading.errors?.length === 0 ? "text-green-300" : "text-amber-300"}>
          Round {reading.round + 1} · {reading.errors == null ? "Awaiting flag verification" :
            reading.errors.length === 0 ? "Flags verified" :
            reading.errors.map(e => "Machine " + e.infraId + " (" + e.services.join(", ") + ")").join(" · ")}
        </span>
      )}
      {admin && actions.map(action => (
        <button key={action} disabled={busy || (action === "start" && !reading.ready)} onClick={() => change(action)}
          className={`rounded px-4 py-2 capitalize text-white disabled:opacity-50 ${action === "end" ? "bg-red-800" : "bg-blue-700"}`}>
          {action}
        </button>
      ))}
      {error && <span role="alert" className="text-red-300">{error}</span>}
    </section>
    {reading.mode === "koth" && <HillPanel running={phase === "running"} admin={admin} player={player} />}</>
  )
}
