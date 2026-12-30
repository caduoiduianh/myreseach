"use client"

import { useEffect, useState } from "react"

type Board = {
  targets: { name: string, online: boolean, owner: string | null }[]
  scores: { team: string, score: number, rank: number }[]
}

export function HillPanel({ admin, running, player }: { admin: boolean, running: boolean, player: boolean }) {
  const url = admin ? "/api/admin/hill" : "/api/hill"
  const [board, setBoard] = useState<Board>()
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [version, refresh] = useState(0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    async function sync() {
      try {
        const res = await fetch(url, { cache: "no-store" })
        if (!res.ok) throw new Error()
        const result = await res.json()
        if (!stopped) setBoard(result)
      } catch {
        if (!stopped) setBoard(undefined)
      }
      if (!stopped) timer = setTimeout(sync, 2000)
    }
    void sync()
    return () => { stopped = true; clearTimeout(timer) }
  }, [url, version])

  async function act(target: string, action: string, code?: string) {
    setBusy(true)
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, action, code }) })
      const data = await res.json()
      setMessage(res.ok ? (data.code ? target + " · " + data.code : "Updated " + target) : data.message)
      refresh(v => v + 1)
    } catch {
      setMessage("Check the standings before retrying.")
    } finally { setBusy(false) }
  }

  if (!board) return <p>Loading hills…</p>
  return <section className="mb-6 rounded-xl border border-teal-800 bg-gray-900 p-5 text-gray-100">
    <h2 className="text-2xl font-bold text-teal-300">King of the Hill</h2>
    <p className="my-3 text-sm text-gray-300">Earn one point per second on each hill. Paused and offline time do not count.
      The first valid claim wins. Ties share a rank.</p>
    {admin && <p className="mb-3">Give a single-use code to a team after verifying control. It expires after 60 seconds of play or when replaced.</p>}
    {message && <p role="status" className="mb-3 break-all rounded bg-gray-800 p-3 font-mono text-amber-200">{message}</p>}
    <div className="grid gap-3 md:grid-cols-3">
      {board.targets.map(h => <article key={h.name} className="rounded-lg bg-gray-800 p-4">
        <h3 className="text-sm uppercase tracking-wide text-gray-300">{h.name}</h3>
        <p className="my-3 text-xl font-semibold">{h.online ? h.owner ?? "Neutral" : "Offline"}</p>
        {admin && running && <div className="flex flex-wrap gap-2">
          {(h.online ? ["issue", ...(h.owner ? ["neutral"] : []), "offline"] : ["online"]).map(action =>
            <button key={action} className="rounded bg-teal-800 px-3 py-2 capitalize" disabled={busy}
              onClick={() => act(h.name, action)}>{action === "issue" ? "Issue code" : action}</button>)}
        </div>}
        {player && h.online && running && <form onSubmit={e => {
          e.preventDefault()
          void act(h.name, "claim", String(new FormData(e.currentTarget).get("code")))
          e.currentTarget.reset()
        }}><input className="mb-2 w-full rounded bg-gray-950 p-2" name="code" required autoComplete="off"
          aria-label={h.name + " claim code"} placeholder="Referee code" />
          <button disabled={busy} className="rounded bg-teal-700 px-4 py-2">Claim</button></form>}
      </article>)}
    </div>
    <table className="mt-5 w-full text-left"><thead><tr><th>Rank</th><th>Team</th><th className="text-right">Hold time (s)</th></tr></thead>
      <tbody>{board.scores.map(row => <tr key={row.team} className="border-t border-gray-700">
        <td className="py-2">{row.rank}</td><td>{row.team}</td><td className="text-right font-mono">{row.score.toFixed(3)}</td>
      </tr>)}</tbody>
    </table>
  </section>
}
