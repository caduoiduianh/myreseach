import { currentAccount } from "@/lib/session"
import { getPassivePointsStatus } from "@/lib/passive-points"

export async function GET() {
  if (!await currentAccount("team")) return new Response(null, { status: 401 })
  return Response.json({ success: true, status: getPassivePointsStatus() })
}
