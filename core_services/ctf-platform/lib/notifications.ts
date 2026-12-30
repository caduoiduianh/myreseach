import Session from "@/models/Session"
import Team from "@/models/Team"

type Client = { sessionId: string; stream: ReadableStreamDefaultController<Uint8Array>; close: () => void }
const clients = new Map<string, Set<Client>>()

export function subscribe(teamId: string, sessionId: string, signal: AbortSignal) {
  let dispose: () => void
  return new ReadableStream<Uint8Array>({
    start(stream) {
      const listeners = clients.get(teamId) ?? new Set<Client>()
      clients.set(teamId, listeners)
      const timer = setInterval(() => {
        if (stream.desiredSize === null) return dispose()
        if ((stream.desiredSize ?? 0) > 0) stream.enqueue(new TextEncoder().encode(": keep-alive\n\n"))
      }, 15000)
      const client: Client = { sessionId, stream, close: () => dispose() }
      dispose = () => {
        clearInterval(timer)
        signal.removeEventListener("abort", dispose)
        listeners.delete(client)
        if (listeners.size === 0) clients.delete(teamId)
        if (stream.desiredSize !== null) stream.close()
      }
      listeners.add(client)
      signal.addEventListener("abort", dispose, { once: true })
      stream.enqueue(new TextEncoder().encode(": connected\n\n"))
    },
    cancel() { dispose() },
  })
}

export async function notify(teamId: string, data: object) {
  const listeners = clients.get(teamId)
  if (!listeners?.size) return
  const account = await Team.findById(teamId).select("sessionVersion")
  const live = account ? await Session.find({
    _id: { $in: Array.from(listeners, c => c.sessionId) }, role: "team", subject: teamId,
    version: account.sessionVersion ?? 0, expiresAt: { $gt: new Date() },
  }).distinct("_id") : []
  const bytes = new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`)
  for (const client of listeners) {
    if (!live.includes(client.sessionId) || (client.stream.desiredSize ?? 0) < -10) client.close()
    else client.stream.enqueue(bytes)
  }
}
