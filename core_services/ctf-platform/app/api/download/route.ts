import { readFile } from "node:fs/promises"
import { currentAccount } from "@/lib/session"

const sources = new Map([["web", "app.py"], ["rev", "vuln.c"], ["crypto", "server.py"]])

export async function GET(request: Request) {
  if (!await currentAccount("team") && !await currentAccount("admin")) return new Response(null, { status: 401 })
  const query = new URL(request.url).searchParams
  const file = sources.get(query.get("type") ?? "")
  if (!file || query.has("team")) return new Response(null, { status: 400 })
  try {
    const data = await readFile(`/app/templates/${file}`)
    return new Response(new Uint8Array(data), { headers: {
      "Content-Disposition": `attachment; filename="${file}"`,
      "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store",
    } })
  } catch {
    return new Response(null, { status: 404 })
  }
}
