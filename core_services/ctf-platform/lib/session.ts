import { createHash, randomBytes } from "node:crypto"
import bcrypt from "bcrypt"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import connect from "@/lib/mongodb"
import Session from "@/models/Session"
import Team from "@/models/Team"
import Admin from "@/models/Admin"

type Role = "team" | "admin"
const lifetime = 12 * 60 * 60
const digest = (token: string) => createHash("sha256").update(token).digest("hex")
const name = (role: Role) => `ctf_${role}`
const options = () => ({
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.COOKIE_SECURE === "true",
  path: "/api",
})
const model = (role: Role) => role === "admin" ? Admin : Team

export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 12 && Buffer.byteLength(value) <= 72
}

export async function login(request: Request, role: Role) {
  const body = await request.json().catch(() => null)
  const reject = () => NextResponse.json({ success: false, message: "Invalid username or password" }, { status: 401 })
  if (typeof body?.username !== "string" || !body.username.trim() ||
      typeof body.password !== "string" || !body.password || Buffer.byteLength(body.password) > 72) return reject()
  await connect()
  const account = await model(role).findOne({ username: body.username }).select("+password")
  if (!account || !await bcrypt.compare(body.password, account.password)) return reject()

  const jar = await cookies()
  const previous = jar.get(name(role))?.value
  if (previous) await Session.deleteOne({ _id: digest(previous), role })
  const token = randomBytes(32).toString("hex")
  await Session.create({
    _id: digest(token), role, subject: account._id, version: account.sessionVersion ?? 0,
    expiresAt: new Date(Date.now() + lifetime * 1000),
  })
  jar.set(name(role), token, { ...options(), maxAge: lifetime })
  return NextResponse.json({ success: true, [role]: role === "admin" ? account.username : account.name })
}

export async function currentAccount(role: Role) {
  const token = (await cookies()).get(name(role))?.value
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
  await connect()
  // MongoDB's TTL cleanup is asynchronous. Reject expired records immediately.
  const session = await Session.findOne({ _id: digest(token), role, expiresAt: { $gt: new Date() } })
  if (!session) return null
  const account = await model(role).findById(session.subject).select("_id name username sessionVersion")
  if (!account || (account.sessionVersion ?? 0) !== session.version) return null
  return { id: account._id.toString() as string, username: account.username as string,
    name: (role === "admin" ? account.username : account.name) as string, sessionId: session.id as string }
}

export async function logout(role: Role) {
  const jar = await cookies()
  const token = jar.get(name(role))?.value
  if (token) {
    await connect()
    await Session.deleteOne({ _id: digest(token), role })
  }
  jar.set(name(role), "", { ...options(), maxAge: 0 })
  return NextResponse.json({ success: true })
}
