import { login } from "@/lib/session"

export async function POST(request: Request) {
  return login(request, "admin")
}
