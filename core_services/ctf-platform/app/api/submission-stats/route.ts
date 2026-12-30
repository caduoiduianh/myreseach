import { withMatch } from "@/lib/match"
import { stats } from "@/lib/standings"

export async function GET() {
  return withMatch(async state => Response.json({ stats: state.hills ? [] : state.snapshot?.stats ?? await stats() }))
}
