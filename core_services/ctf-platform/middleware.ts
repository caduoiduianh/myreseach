import { NextResponse, type NextRequest } from "next/server"

// Browser writes must originate from this application, including the port.
// CLI clients and the controller authenticate separately without an Origin.
export function middleware(request: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return NextResponse.next()
  const origin = request.headers.get("origin")
  const scheme = process.env.COOKIE_SECURE === "true" ? "https:" : request.nextUrl.protocol
  const expected = process.env.APP_ORIGIN || `${scheme}//${request.headers.get("host")}`
  const site = request.headers.get("sec-fetch-site")
  if ((origin && origin !== expected) || (site && site !== "same-origin" && site !== "none")) {
    return NextResponse.json({ message: "Forbidden origin" }, { status: 403 })
  }
  return NextResponse.next()
}

export const config = { matcher: ["/api/:path*"] }
