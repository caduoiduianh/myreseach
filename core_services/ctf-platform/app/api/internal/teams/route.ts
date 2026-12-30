import { lineup } from "@/lib/lineup"

export async function GET(request: Request) {
  const secret = process.env.ADMIN_SECRET_KEY
  if (!secret || request.headers.get("x-admin-token") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const roster = await lineup()
  return roster ? Response.json(roster) :
    Response.json({ error: "Incomplete machine or service assignments" }, { status: 409 })
}
