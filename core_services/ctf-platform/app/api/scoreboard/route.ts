import { withMatch } from "@/lib/match"
import { scores } from "@/lib/standings"

export async function GET() {
  return withMatch(async state => Response.json({ scores: state.snapshot?.scores ?? await scores() }))
}
