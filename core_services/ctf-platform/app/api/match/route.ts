import { clock, currentMatch } from "@/lib/match"

export async function GET() {
  return Response.json(clock(await currentMatch()), { headers: { "Cache-Control": "no-store" } })
}
