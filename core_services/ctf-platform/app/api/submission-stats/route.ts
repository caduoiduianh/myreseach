import { withMatch } from "@/lib/match"
import { stats } from "@/lib/standings"

export async function GET() {
  return withMatch(async state => Response.json({ stats: state.snapshot?.stats ?? await stats() }))
}
