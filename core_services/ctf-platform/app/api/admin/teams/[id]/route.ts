import { balances, record } from "@/lib/ledger"
import { currentMatch } from "@/lib/match"
import { transition } from "@/lib/match"
import bcrypt from "bcrypt"
import { NextResponse } from "next/server"
import { currentAccount, validPassword } from "@/lib/session"
import connectToDatabase from "@/lib/mongodb"
import Team from "@/models/Team"
import Flag from "@/models/Flag"

// Get a specific team
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Check if admin is authenticated
    const account = await currentAccount("admin")
    if (!account) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 })
    }

    const { id } = await params

    // Connect to database
    await connectToDatabase()

    // Get the team
    const team = await Team.findById(id)

    if (!team) {
      return NextResponse.json({ message: "Team not found", success: false }, { status: 404 })
    }

    // Get the team's flags
    const flags = await Flag.find({ owner: team.name })

    return NextResponse.json({
      success: true,
      team: {
        id: team._id,
        name: team.name,
        username: team.username,
        score: (await balances()).get(String(team._id))?.score ?? 0,
        flags: team.flags,
      },
      flagDetails: flags,
    })
  } catch (error) {
    console.error("Get team error:", error)
    return NextResponse.json({ message: "An error occurred fetching the team", success: false }, { status: 500 })
  }
}

// Update a team
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Check if admin is authenticated
    const account = await currentAccount("admin")
    if (!account) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 })
    }

    const { id } = await params
    const { name, username, password, score, reason, previousScore } = await request.json()

    // Connect to database
    await connectToDatabase()

    return await transition(async state => {
      if (score !== undefined && (state.hills || state.phase !== "running" || !Number.isSafeInteger(score))) {
        return Response.json({ message: "Score changes require a running match and integer points" }, { status: 409 })
      }
      // Find the team
      const team = await Team.findById(id)

      if (!team) {
        return NextResponse.json({ message: "Team not found", success: false }, { status: 404 })
      }

      const oldName = team.name
      if ((username !== undefined && username !== team.username) ||
          (name !== undefined && (typeof name !== "string" || !name.trim()))) {
        return NextResponse.json({ message: "Machine login is fixed. Provide a valid display name." }, { status: 400 })
      }
      if (name !== undefined) team.name = name

      if (password !== undefined && password !== "") {
        if (!validPassword(password)) {
          return NextResponse.json({ message: "Use at least 12 characters and at most 72 bytes" }, { status: 400 })
        }
        team.password = await bcrypt.hash(password, 12)
        team.sessionVersion = (team.sessionVersion ?? 0) + 1
      }
      if (score !== undefined) {
        if (!state.matchId || typeof reason !== "string" || !reason.trim() || reason.length > 300 ||
            Math.abs(score) > 1e9) return Response.json({ message: "Supply an adjustment reason" }, { status: 400 })
        const old = (await balances(state.matchId)).get(id)?.score ?? 0
        if (previousScore !== old) return Response.json({ message: "Score changed. Refresh first." }, { status: 409 })
        if (old !== score) await record({ _id: crypto.randomUUID(), kind: "adjustment", matchId: state.matchId,
          at: new Date(), admin: account.username, teamId: id, points: score - old, reason: reason.trim() })
      }

      await team.save()

      // If name was changed, update flag ownership
      if (name !== undefined && name !== oldName) {
        await Flag.updateMany({ owner: oldName }, { owner: name })
        await Flag.updateMany({ "submissions.team": oldName },
          { $set: { "submissions.$[entry].team": name } }, { arrayFilters: [{ "entry.team": oldName }] })
      }

      return NextResponse.json({
        success: true,
        message: "Team updated successfully",
        team: {
          id: team._id,
          name: team.name,
          username: team.username,
          score: (await balances()).get(String(team._id))?.score ?? 0,
        },
      })
    })
  } catch (error) {
    console.error("Update team error:", error)
    return NextResponse.json({ message: "An error occurred updating the team", success: false }, { status: 500 })
  }
}

// Delete a team
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Check if admin is authenticated
    const account = await currentAccount("admin")
    if (!account) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 })
    }
    if ((await currentMatch()).matchId) {
      return NextResponse.json({ message: "Roster and flag records are locked after provisioning" }, { status: 409 })
    }

    const { id } = await params

    // Connect to database
    await connectToDatabase()

    // Find the team
    const team = await Team.findById(id)

    if (!team) {
      return NextResponse.json({ message: "Team not found", success: false }, { status: 404 })
    }

    // Delete the team's flags
    await Flag.deleteMany({ owner: team.name })

    // Delete the team
    await Team.findByIdAndDelete(id)

    return NextResponse.json({
      success: true,
      message: "Team and associated flags deleted successfully",
    })
  } catch (error) {
    console.error("Delete team error:", error)
    return NextResponse.json({ message: "An error occurred deleting the team", success: false }, { status: 500 })
  }
}
