import { balances, record } from "@/lib/ledger"
import { roundAt, syncIssues } from "@/lib/flag-round"
import { clock, withMatch, closed } from "@/lib/match"
import { NextResponse } from "next/server"
import { currentAccount } from "@/lib/session"
import connectToDatabase from "@/lib/mongodb"
import Team from "@/models/Team"
import Flag from "@/models/Flag"
import { notify } from "@/lib/notifications"
import { checkRateLimit, formatTimeRemaining } from "@/lib/rate-limiter"
import { getCurrentConfig } from "@/lib/config"

export async function POST(request: Request) {
  try {
    // Check if user is authenticated
    const account = await currentAccount("team")

    if (!account) {
      return NextResponse.json({ message: "Not authenticated", success: false }, { status: 401 })
    }

    const teamName = account.name
    const { flag } = await request.json()

    if (typeof flag !== "string" || !flag) return NextResponse.json({ success: false }, { status: 400 })

    return await withMatch(async state => {
      if (state.hills || state.phase !== "running") return closed()
      // Check rate limit
      const rateLimit = checkRateLimit(state.matchId + ":" + account.id, state.settings)
      if (rateLimit.isLimited) {
        return NextResponse.json(
          {
            message: `Rate limit exceeded. Please try again in ${formatTimeRemaining(rateLimit.resetIn)}.`,
            success: false,
            rateLimit: true,
            resetIn: rateLimit.resetIn,
          },
          { status: 429 },
        )
      }

      // Connect to database
      await connectToDatabase()

      // Find the flag
      const round = roundAt(state)
      const flagDoc = await Flag.findOne({ value: flag, matchId: state.matchId, round })

      if (!flagDoc) {
        return NextResponse.json(
          {
            message: "Invalid flag. The flag you submitted does not exist.",
            success: false,
            remaining: rateLimit.remaining,
          },
          { status: 400 },
        )
      }

      const self = flagDoc.teamId === account.id
      const owner = await Team.findOne({ _id: flagDoc.teamId, name: flagDoc.owner, flags: flag }).select("username")
      const errors = syncIssues(state, round)
      if (!state.matchId || !owner || !errors || errors.some(e => "team" + e.infraId === owner.username)) {
        return NextResponse.json({ success: false, message: "Owner unavailable" }, { status: 409 })
      }
      const elapsedMs = clock(state).elapsedMs
      const config = state.settings ?? getCurrentConfig()
      const reward = self ? config.SELF_FLAG_POINTS : config.ATTACK_POINTS
      const penalty = self ? 0 : config.DEFENSE_PENALTY
      const at = new Date()
      const accepted = await record({ _id: String(flagDoc._id) + account.id, kind: "capture",
        matchId: state.matchId, at, teamId: account.id, ownerId: flagDoc.teamId, points: reward, penalty },
      async () => {
        const claim = await Flag.updateOne({
          _id: flagDoc._id, value: flag, owner: flagDoc.owner,
          expiresAtMs: { $gt: elapsedMs }, "submissions.teamId": { $ne: account.id },
        }, { $push: { submissions: { teamId: account.id, team: teamName, submittedAt: at, points: reward, penalty } } })
        return claim.modifiedCount === 1
      })
      if (!accepted) {
        return NextResponse.json({
          message: "Flag expired or already submitted by your team.",
          success: false, remaining: rateLimit.remaining,
        }, { status: 400 })
      }

      let message = `You submitted your own flag! +${reward} points`
      if (!self) {
        message = `You submitted ${flagDoc.owner}'s flag! +${reward} points for you, -${config.DEFENSE_PENALTY} points for them`
        void notify(owner._id.toString(), {
          type: "flag-submission", team: teamName, flagOwner: flagDoc.owner,
          timestamp: new Date().toISOString(),
        }).catch(() => console.error("Notification delivery failed"))
      }

      return NextResponse.json({
        message, success: true, newScore: (await balances(state.matchId)).get(account.id)?.score, remaining: rateLimit.remaining,
      })
    })
  } catch (error) {
    console.error("Flag submission error:", error)
    return NextResponse.json({ message: "An error occurred during flag submission", success: false }, { status: 500 })
  }
}
