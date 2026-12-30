import { changeHill, hillBoard } from "@/lib/hill"
import { currentAccount } from "@/lib/session"
import { withMatch } from "@/lib/match"

export async function GET() {
  if (!await currentAccount("admin")) return Response.json({ message: "Unauthorized" }, { status: 401 })
  return withMatch(async state => Response.json(state.hills ? await hillBoard(state) : null))
}

export async function POST(request: Request) {
  const admin = await currentAccount("admin")
  if (!admin) return Response.json({ message: "Unauthorized" }, { status: 401 })
  return changeHill(request, admin.username, true)
}
