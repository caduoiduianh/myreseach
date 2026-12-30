import { logout } from "@/lib/session"

export async function POST() {
  return logout("admin")
}
