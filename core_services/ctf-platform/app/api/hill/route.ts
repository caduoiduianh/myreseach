import { changeHill, hillBoard } from "@/lib/hill"
import { currentAccount } from "@/lib/session"
import { withMatch } from "@/lib/match"

export async function GET() {
  return withMatch(async state => Response.json(state.hills ? state.snapshot ?? await hillBoard(state) : null))
}

export async function POST(request: Request) {
  const team = await currentAccount("team")
  if (!team) return Response.json({ message: "Unauthorized" }, { status: 401 })
  return changeHill(request, team.id, false)
}
