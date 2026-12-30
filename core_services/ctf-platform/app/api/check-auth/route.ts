import { balances } from "@/lib/ledger"
import { currentMatch } from "@/lib/match"
import { roundAt, syncIssues } from "@/lib/flag-round"
import { NextResponse } from "next/server"
import { currentAccount } from "@/lib/session"
import connectToDatabase from "@/lib/mongodb"
import Team from "@/models/Team"
import Flag from "@/models/Flag"

export async function GET(request: Request) {
  try {
    // Check if user is authenticated
    const account = await currentAccount("team")

    if (new URL(request.url).searchParams.get("presence") === "1") {
      return NextResponse.json({ authenticated: Boolean(account) }, { headers: { "Cache-Control": "private, no-store" } })
    }
    if (!account) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 })
    }

    const state = await currentMatch()
    const errors = syncIssues(state, roundAt(state))

    // Connect to database
    await connectToDatabase()

    // Get team data
    const team = await Team.findById(account.id)

    if (!team) {
      return NextResponse.json({ message: "Team not found" }, { status: 401 })
    }

    // Get submitted flags
    const submittedFlags = await Flag.find(
      {
        matchId: state.matchId, "submissions.teamId": account.id,
      },
      "value owner service round expiresAtMs -_id",
    ).lean()

    return NextResponse.json({
      authenticated: true,
      team: team.name,
      score: (await balances()).get(String(team._id))?.score ?? 0,
      flags: state.phase === "running" && errors && !errors.some(e => "team" + e.infraId === account.username) ? team.flags : [],
      submittedFlags: submittedFlags.map((flag) => ({
        value: flag.value,
        owner: flag.owner,
        service: flag.service, round: flag.round, expiresAtMs: flag.expiresAtMs,
      })),
    })
  } catch (error) {
    console.error("Auth check error:", error)
    return NextResponse.json({ message: "An error occurred checking authentication" }, { status: 500 })
  }
}
