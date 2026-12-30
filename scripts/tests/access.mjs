// Only runs with the throwaway MongoDB fixture in access.sh.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { existsSync, readdirSync } from "node:fs"
import { networkInterfaces } from "node:os"
import { execFileSync } from "node:child_process"

assert.ok(existsSync("/.dockerenv") && process.env.TEST_PW && process.env.ADMIN_SECRET_KEY)
assert.ok(Object.keys(networkInterfaces()).every(iface => iface === "lo"))
const origin = "http://127.0.0.1:3000"
let checks = 0
async function api(path, status, { cookie = "", body, method = body ? "POST" : "GET", headers = {} } = {}) {
  const res = await fetch(origin + "/api/" + path, {
    method, body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json", origin, cookie, ...headers },
  })
  assert.equal(res.status, status, method + " " + path)
  checks++
  const value = res.headers.get("set-cookie") ?? ""
  const text = await res.text()
  return { cookie: value.split(";")[0], value, data: (text.startsWith("{") || text.startsWith("[")) ? JSON.parse(text) : null }
}
const bot = { "x-admin-token": process.env.ADMIN_SECRET_KEY }
const admin = await api("admin/login", 200, { body: { username: "admin", password: process.env.TEST_PW } })
assert.match(admin.value, /HttpOnly/i)
assert.match(admin.value, /SameSite=Strict/i)
const teams = [1, 2].map(i => ({ username: "team" + i, name: "Squad" + i, password: randomUUID() }))
await api("admin/initialize", 200, { cookie: admin.cookie, body: { teams: [...teams].reverse() } })
const first = await api("login", 200, { body: teams[0] })
const other = await api("login", 200, { body: teams[0] })
assert.ok(first.cookie !== other.cookie)
const team = { cookie: first.cookie }
const list = (await api("admin/teams", 200, admin)).data.teams
assert.equal(list.length, 2)
assert.ok(list.every(t => !("password" in t) && !("flags" in t)))
const target = "admin/teams/" + list[0]._id
for (const path of ["admin/config", "admin/teams", target, "admin/chat", "admin/check-auth", "admin/flags", "admin/passive-points"]) {
  await api(path, 401)
  await api(path, 401, team)
  await api(path, 401, { headers: bot })
  await api(path, 200, admin)
}
for (const path of ["check-auth", "chat", "passive-points", "download?type=web"]) {
  await api(path, 401)
  await api(path, 200, team)
}
for (const path of ["internal/teams", "internal/update-flag", "internal/update-status"]) {
  const method = path.endsWith("teams") ? "GET" : "POST"
  for (const cookie of ["", first.cookie, admin.cookie]) await api(path, 401, { cookie, method })
}
const roster = async () => (await api("internal/teams", 200, { headers: bot })).data
const lineup = await roster()
assert.deepEqual(lineup.map(t => [t.infraId, t.name]), [[1, "Squad1"], [2, "Squad2"]])
assert.equal(lineup[1].teamId, list[1]._id)
for (const bad of [[teams[0]], [teams[0], { ...teams[1], username: "team3" }],
                   [teams[0], { ...teams[1], flags: [randomUUID()] }]]) {
  await api("admin/initialize", 400, { cookie: admin.cookie, body: { teams: bad } })
}
assert.deepEqual(await roster(), lineup)
await api(target, 400, { ...admin, method: "PUT", body: { username: "team3" } })
teams[1].name = "Alpha"
await api("admin/teams/" + lineup[1].teamId, 200, { ...admin, method: "PUT", body: { name: teams[1].name } })
assert.deepEqual(await roster(), [lineup[0], { ...lineup[1], name: "Alpha" }])
await api("admin/create-admin", 410, { method: "POST" })
await api("admin/initialize", 401, { ...team, body: { teams } })
await api("admin/initialize", 400, { cookie: admin.cookie, body: { teams: [teams[0], teams[0]] } })
await api("check-auth", 401, { cookie: "team=Squad1" })
await api("check-auth", 401, { cookie: admin.cookie })
await api("download?type=web&team=Squad2", 400, team)
const body = { service: "web" }
await api("restart", 401, { body })
await api("restart", 401, { body, cookie: admin.cookie })
await api("restart", 403, { ...team, body, headers: { origin: "http://localhost:3001" } })
await api("restart", 403, { ...team, body: { ...body, username: "team2" } })
await api("restart", 400, { ...team, body: { service: "other" } })
await api("restart", 202, { ...team, body })
await api("restart", 429, { ...team, body })
assert.deepEqual(readdirSync("/app/signals"), ["team1_web"])
const flags = [randomUUID(), randomUUID(), randomUUID()]
await api("internal/update-flag", 404, { headers: bot, body: { ...lineup[1], infraId: 1, flags } })
await api("internal/update-flag", 400, { headers: bot, body: { ...lineup[1], flags: flags.slice(1) } })
await api("internal/update-flag", 200, { headers: bot, body: { ...lineup[1], flags } })
const statusBody = { ...lineup[1], tick: 0,
  services: { web: true, crypto: true, reverse: true } }
const match = async () => (await api("match", 200)).data
const control = async (action, status = 200) =>
  (await api("admin/match", status, { ...admin, body: { action } })).data
async function blocked() {
  await api("submit-flag", 409, { ...team, body: { flag: flags[0] } })
  await api("internal/update-status", 409, { headers: bot, body: statusBody })
  await api(target, 409, { ...admin, method: "PUT", body: { score: 10 } })
}
assert.equal((await match()).phase, "waiting")
await blocked()
for (const credentials of [{}, team, { headers: bot }]) {
  await api("admin/match", 401, { ...credentials, body: { action: "start" } })
}
await control("resume", 409)
await control("start", 409)
const teamIds = lineup.map(t => t.teamId)
await api("internal/ready", 401, { ...team, body: { teamIds } })
await api("internal/ready", 409, { headers: bot, body: { teamIds: [...teamIds].reverse() } })
await api("internal/ready", 200, { headers: bot, body: { teamIds } })
assert.equal((await match()).ready, true)
assert.equal((await control("start")).phase, "running")
await control("start", 409)
await api("internal/update-status", 409, { headers: bot, body: { ...statusBody, tick: 1 } })
const paused = await control("pause")
await blocked()
assert.equal((await match()).elapsedMs, paused.elapsedMs)
assert.equal((await control("resume")).elapsedMs >= paused.elapsedMs, true)
const retries = await Promise.all(Array.from({ length: 4 }, () =>
  api("internal/update-status", 200, { headers: bot, body: statusBody })))
assert.equal(retries.filter(r => r.data.applied).length, 1)
assert.equal(retries.reduce((sum, r) => sum + r.data.scoreChange, 0), 30)
await api("internal/update-status", 404, { headers: bot, body: { ...statusBody, infraId: 1 } })
await api("internal/update-status", 404, { headers: bot, body: { ...statusBody, teamId: "0".repeat(24) } })
await api("internal/update-status", 400, { headers: bot, body: { ...statusBody, services: {} } })
const before = (await api("scoreboard", 200)).data
const stats = (await api("submission-stats", 200)).data
assert.equal((await control("freeze")).frozen, true)
await Promise.all(flags.map(flag => api("submit-flag", 200, { ...team, body: { flag } })))
await api("submit-flag", 400, { ...team, body: { flag: flags[0] } })
assert.deepEqual((await api("scoreboard", 200)).data, before)
assert.deepEqual((await api("submission-stats", 200)).data, stats)
assert.equal((await api("check-auth", 200, team)).data.score, 600)
assert.equal((await control("unfreeze")).frozen, false)
assert.notDeepEqual((await api("submission-stats", 200)).data, stats)
await control("freeze")
await control("pause")
const ended = await control("end")
assert.equal(ended.phase, "ended")
assert.equal(ended.frozen, false)
await blocked()
await control("resume", 409)
await control("start", 409)
const scores = (await api("scoreboard", 200)).data.scores
assert.equal(scores.find(t => t.team === teams[0].name).score, 600)
assert.equal(scores.find(t => t.team === teams[1].name).score, -120)
await api("logout", 200, { ...team, method: "POST" })
await api("check-auth", 401, team)
await api("check-auth", 200, other)
await api(target, 200, { cookie: admin.cookie, method: "PUT", body: { password: randomUUID() } })
await api("check-auth", 401, other)
await api("login", 401, { body: teams[0] })
await api("login", 200, { body: teams[1] })
await api(target, 200, { ...admin, method: "DELETE" })
await api("internal/teams", 409, { headers: bot })
execFileSync("mongosh", ["--quiet", "--nodb", "--eval", `
const lab = connect(process.env.MONGODB_URI)
if (!lab.teams.find().toArray().every(t=>t.password.startsWith("$2"))) quit(1)
lab.sessions.updateMany({role:"admin"},{$set:{expiresAt:new Date(0)}})
`], { stdio: "ignore" })
await api("admin/check-auth", 401, admin)
console.log(checks, "HTTP access checks passed")
