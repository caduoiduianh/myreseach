import { currentAccount } from "@/lib/session"

export async function GET() {
  const account = await currentAccount("admin")
  return account ? Response.json({ authenticated: true, admin: account.username })
    : Response.json({ authenticated: false }, { status: 401 })
}
