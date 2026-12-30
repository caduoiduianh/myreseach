import { currentAccount } from "@/lib/session"
import { subscribe } from "@/lib/notifications"

export async function GET(request: Request) {
  const account = await currentAccount("team")
  if (!account) return new Response(null, { status: 401 })
  return new Response(subscribe(account.id, account.sessionId, request.signal), {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" },
  })
}
