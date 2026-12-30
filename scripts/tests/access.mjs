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
const settings = (await api("config", 200)).data
assert.equal(settings.rules.version, "ad-1")
assert.deepEqual((await api("scoreboard", 200)).data.scores.map(t => t.rank), [1, 1])
await api("admin/config", 400, { ...admin, method: "PUT", body: { config: { ATTACK_POINTS: "100" } } })
await api("admin/config", 200, { ...admin, method: "PUT", body: { config: { SELF_FLAG_POINTS: 11 } } })
assert.equal((await api("config", 200)).data.config.SELF_FLAG_POINTS, 11)
const first = await api("login", 200, { body: teams[0] })
assert.deepEqual((await api("check-auth?presence=1", 200)).data, { authenticated: false })
assert.deepEqual((await api("check-auth?presence=1", 200, first)).data, { authenticated: true })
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
for (const [path, count] of [["admin/chat?count=1", 0], ["admin/flags?count=1", 6]]) {
  await api(path, 401, team)
  assert.deepEqual((await api(path, 200, admin)).data, { success: true, count })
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
const teamIds = lineup.map(t => t.teamId)
const rotate = async (round, status = 200) => (await api("internal/update-flag", status, {
  headers: bot, body: { action: "prepare", teamIds, round },
})).data.rows
const verify = async (round, files) => (await api("internal/update-flag", 200, {
  headers: bot, body: { action: "verify", teamIds, round, files },
})).data
await api("internal/update-flag", 409, { headers: bot, body: { action: "prepare", round: 0, teamIds: [...teamIds].reverse() } })
await api("internal/update-flag", 400, { headers: bot, body: { teamIds } })
await rotate(1, 409)
const rows = await rotate(0)
assert.deepEqual(await rotate(0), rows)
const files = rows.map(t => t.flags)
const flags = files[1]
assert.equal(new Set(files.flat()).size, 6)
const wrong = structuredClone(files)
wrong[1][1] = randomUUID()
assert.deepEqual((await verify(0, wrong)).errors, [{ infraId: 2, services: ["crypto"] }])
await api("admin/match", 401, team)
assert.equal((await api("admin/match", 200, admin)).data.errors[0].infraId, 2)
await api("internal/ready", 409, { headers: bot, body: { teamIds } })
assert.equal((await verify(0, files)).success, true)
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
await api("internal/ready", 401, { ...team, body: { teamIds } })
await api("internal/ready", 409, { headers: bot, body: { teamIds: [...teamIds].reverse() } })
await api("internal/ready", 200, { headers: bot, body: { teamIds } })
assert.equal((await match()).ready, true)
assert.equal((await control("start")).phase, "running")
await control("start", 409)
await api("admin/config", 409, { ...admin, method: "DELETE" })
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
await verify(0, wrong)
await api("submit-flag", 409, { ...team, body: { flag: flags[1] } })
await verify(0, files)
const before = (await api("scoreboard", 200)).data
const stats = (await api("submission-stats", 200)).data
assert.equal((await control("freeze")).frozen, true)
// Force a real write failure for the second capture in this disposable DB.
function mongo(command) {
  execFileSync("mongosh", ["--quiet", "--nodb", "--eval",
    "const lab = connect(process.env.MONGODB_URI); " + command], { stdio: "ignore" })
}
mongo(`
if (!lab.chatmessages.getIndexes().some(i => i.key.createdAt === -1 && i.key._id === -1)) quit(1)
if (!lab.flags.getIndexes().some(i => i.key.matchId === 1 && i.key["submissions.teamId"] === 1)) quit(1)
`)
mongo('lab.flags.createIndex({teamId:1},{name:"rejectSecond",unique:true,partialFilterExpression:{"submissions.0":{$exists:true}}})')
await api("submit-flag", 200, { ...team, body: { flag: flags[0] } })
await api("submit-flag", 500, { ...team, body: { flag: flags[1] } })
const afterFailure = (await api("admin/ledger", 200, admin)).data
assert.deepEqual(afterFailure.teams.map(t => t.score).sort((a,b) => a-b), [-20, 200])
assert.ok(afterFailure.teams.every(t => t.replayed === t.score))
mongo('lab.flags.dropIndex("rejectSecond")')
await Promise.all(flags.slice(1).map(flag => api("submit-flag", 200, { ...team, body: { flag } })))
await api("submit-flag", 400, { ...team, body: { flag: flags[0] } })
assert.deepEqual((await api("scoreboard", 200)).data, before)
assert.deepEqual((await api("submission-stats", 200)).data, stats)
assert.equal((await api("check-auth", 200, team)).data.score, 600)
assert.equal((await control("unfreeze")).frozen, false)
assert.notDeepEqual((await api("submission-stats", 200)).data, stats)
// Advance only the disposable database clock to the next round.
execFileSync("mongosh", ["--quiet", "--nodb", "--eval", `
connect(process.env.MONGODB_URI).matches.updateOne({_id:"current"}, {$inc:{elapsedMs:60000}})
`], { stdio: "ignore" })
await rotate(0, 409)
await api("submit-flag", 400, { ...team, body: { flag: files[0][0] } })
const next = await rotate(1)
await api("submit-flag", 409, { ...team, body: { flag: next[1].flags[0] } })
assert.equal((await verify(1, next.map(t => t.flags))).success, true)
assert.deepEqual(await rotate(1), next)
assert.equal((await api("check-auth", 200, team)).data.submittedFlags.length, 3)
await api("submit-flag", 200, { ...team, body: { flag: next[1].flags[0] } })
assert.deepEqual(await rotate(1), next)
await api("submit-flag", 400, { ...team, body: { flag: next[1].flags[0] } })
const submitted = (await api("check-auth", 200, team)).data.submittedFlags
assert.deepEqual(submitted.map(f => f.round).sort(), [0, 0, 0, 1])
assert.equal((await api("submission-stats", 200)).data.stats.find(t => t.team === teams[0].name).submitted, 4)
const history = (await api("admin/flags", 200, admin)).data.flags
assert.equal(history.length, 12)
assert.equal(new Set(history.map(f => f.matchId)).size, 1)
assert.equal(new Set(history.map(f => [f.teamId, f.service, f.round].join("/"))).size, 12)
assert.ok(history.every(f => f.expiresAtMs === (f.round + 1) * 60000))
await api("admin/flags/" + history[0]._id, 409, { ...admin, method: "DELETE" })
await api("admin/ledger", 401, team)
await api("admin/ledger?format=csv", 401, team)
await api("admin/ledger?format=json", 401)
await api("admin/ledger?format=html", 400, admin)
async function exportCheck(mode) {
  const csv = await fetch(origin + "/api/admin/ledger?format=csv", { headers: { cookie: admin.cookie } })
  assert.equal(csv.status, 200)
  assert.match(csv.headers.get("content-disposition"), /attachment/)
  const contents = await csv.text()
  assert.equal(contents.trim().split("\r\n").length, 3)
  assert.ok(contents.includes('"' + mode + '"'))
  const result = (await api("admin/ledger?format=json", 200, admin)).data
  assert.equal(result.mode, mode)
  assert.ok(result.entries.length)
  for (const secret of [...teams.map(t => t.password), ...flags, process.env.ADMIN_SECRET_KEY]) {
    assert.ok(!contents.includes(secret) && !JSON.stringify(result).includes(secret))
  }
}
await exportCheck("ad")
const adjust = (score, previousScore, reason, status) =>
  api(target, status, { ...admin, method: "PUT", body: { score, previousScore, reason } })
await adjust(803, 800, "", 400)
await adjust(803, 800, "Jury review", 200)
await adjust(803, 800, "Jury review", 409)
await adjust(800, 803, "Review reversed", 200)
const ledger = (await api("admin/ledger", 200, admin)).data
assert.equal(ledger.entries.filter(e => e.kind === "capture").length, 4)
assert.equal(ledger.entries.filter(e => e.kind === "sla").length, 1)
assert.deepEqual(ledger.entries.filter(e => e.kind === "adjustment").map(e => e.points), [3, -3])
assert.ok(ledger.teams.every(t => t.score === t.replayed))
await control("freeze")
await control("pause")
const ended = await control("end")
assert.equal(ended.phase, "ended")
assert.equal(ended.frozen, false)
await blocked()
await control("resume", 409)
await control("start", 409)
const scores = (await api("scoreboard", 200)).data.scores
assert.equal(scores.find(t => t.team === teams[0].name).score, 800)
assert.equal(scores.find(t => t.team === teams[1].name).score, -170)
await api("logout", 200, { ...team, method: "POST" })
await api("check-auth", 401, team)
await api("check-auth", 200, other)
await api(target, 200, { cookie: admin.cookie, method: "PUT", body: { password: randomUUID() } })
await api("check-auth", 401, other)
await api("login", 401, { body: teams[0] })
await api("login", 200, { body: teams[1] })
await api(target, 409, { ...admin, method: "DELETE" })
// Independent match, no service controller or A&D scores.
await api("admin/initialize", 200, { ...admin, body: { teams, mode: "koth" } })
assert.equal((await match()).mode, "koth")
const players = await Promise.all(teams.map(async credentials => (await api("login", 200, { body: credentials }))))
const hill = async (action, status = 200) =>
  (await api("admin/hill", status, { ...admin, body: { target: "North", action } })).data
const claim = (who, code, status) => api("hill", status, {
  ...who, body: { target: "North", action: "claim", code, teamId: "ignored" },
})
await hill("issue", 409)
await api("admin/hill", 401, players[0])
await control("start")
await api("internal/update-status", 409, { headers: bot, body: statusBody })
await api("submit-flag", 409, { ...players[0], body: { flag: flags[0] } })
const proof = (await hill("issue")).code
assert.ok(!JSON.stringify((await api("hill", 200)).data).includes(proof))
await claim(players[0], "not-a-proof", 409)
const simultaneous = await Promise.all(players.map(async player => (await fetch(origin + "/api/hill", {
  method: "POST", headers: { cookie: player.cookie, origin, "Content-Type": "application/json" },
  body: JSON.stringify({ action: "claim", target: "North", code: proof }),
})).status))
assert.deepEqual([...simultaneous].sort(), [200, 409])
const second = players[simultaneous.indexOf(409)]
await claim(second, proof, 409)
await control("freeze")
const frozen = (await api("hill", 200)).data
const code = (await hill("issue")).code
await control("pause")
await claim(second, code, 409)
await control("resume")
await claim(second, code, 200)
assert.deepEqual((await api("hill", 200)).data, frozen)
await control("unfreeze")
await hill("offline")
await hill("issue", 409)
await hill("online")
assert.equal((await api("hill", 200)).data.targets[0].owner, null)
await control("end")
const finalBoard = (await api("scoreboard", 200)).data
await claim(second, proof, 409)
assert.deepEqual((await api("scoreboard", 200)).data, finalBoard)
const review = (await api("admin/ledger", 200, admin)).data
assert.equal(review.entries.length, 4)
await exportCheck("koth")
assert.ok(review.teams.every(t => t.score === t.replayed))
await api("admin/initialize", 200, { ...admin, body: { teams } })
const newLineup = await roster()
await api("admin/teams/" + newLineup[0].teamId, 200, { ...admin, method: "DELETE" })
await api("internal/teams", 409, { headers: bot })
execFileSync("mongosh", ["--quiet", "--nodb", "--eval", `
const lab = connect(process.env.MONGODB_URI)
if (!lab.teams.find().toArray().every(t=>t.password.startsWith("$2"))) quit(1)
lab.sessions.updateMany({role:"admin"},{$set:{expiresAt:new Date(0)}})
`], { stdio: "ignore" })
await api("admin/check-auth", 401, admin)
console.log(checks, "HTTP access checks passed")
