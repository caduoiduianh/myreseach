import { withMatch, closed } from "@/lib/match"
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
      if (state.phase !== "running") return closed()
      // Check rate limit
      const rateLimit = checkRateLimit(teamName)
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
      const flagDoc = await Flag.findOne({ value: flag })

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

      const self = flagDoc.owner === teamName
      const owner = self ? null : await Team.findOne({ name: flagDoc.owner }).select("_id")
      if (!self && !owner) {
        return NextResponse.json({ success: false, message: "Owner unavailable" }, { status: 409 })
      }
      // Claim once per team. Include the value and owner so a rotation cannot
      // attach this submission to the next flag occupying the same document.
      const claim = await Flag.updateOne({
        _id: flagDoc._id, value: flag, owner: flagDoc.owner,
        "submissions.team": { $ne: teamName },
      }, { $push: { submissions: { team: teamName, submittedAt: new Date() } } })
      if (!claim.modifiedCount) {
        return NextResponse.json({
          message: "Flag expired or already submitted by your team.",
          success: false, remaining: rateLimit.remaining,
        }, { status: 400 })
      }

      const config = getCurrentConfig()
      const reward = self ? config.SELF_FLAG_POINTS : config.ATTACK_POINTS
      const submittingTeam = await Team.findByIdAndUpdate(
        account.id, { $inc: { score: reward } }, { new: true },
      ).select("score")
      if (!submittingTeam) throw new Error("Submitting team no longer exists")
      let message = `You submitted your own flag! +${reward} points`
      if (!self) {
        const debit = await Team.updateOne({ _id: owner._id }, { $inc: { score: -config.DEFENSE_PENALTY } })
        if (!debit.matchedCount) throw new Error("Owner no longer exists")
        message = `You submitted ${flagDoc.owner}'s flag! +${reward} points for you, -${config.DEFENSE_PENALTY} points for them`
        void notify(owner._id.toString(), {
          type: "flag-submission", team: teamName, flagOwner: flagDoc.owner,
          timestamp: new Date().toISOString(),
        }).catch(() => console.error("Notification delivery failed"))
      }

      return NextResponse.json({
        message, success: true, newScore: submittingTeam.score, remaining: rateLimit.remaining,
      })
    })
  } catch (error) {
    console.error("Flag submission error:", error)
    return NextResponse.json({ message: "An error occurred during flag submission", success: false }, { status: 500 })
  }
}
