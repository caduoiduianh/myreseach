import { balances } from "@/lib/ledger"
import { currentMatch } from "@/lib/match"
import { machineId } from "@/lib/roster"
import bcrypt from "bcrypt"
import { NextResponse } from "next/server"
import { currentAccount, validPassword } from "@/lib/session"
import connectToDatabase from "@/lib/mongodb"
import Team from "@/models/Team"
import Flag from "@/models/Flag"
// Import the UUID generator
import { generateUUID } from "@/lib/uuid-generator"

// Helper function to generate random flags (hashes)
function generateFlags(count: number): string[] {
  const flags: string[] = []
  for (let i = 0; i < count; i++) {
    // Generate UUID v4 format flags
    const uuid = generateUUID()
    flags.push(uuid)
  }
  return flags
}

// Get all teams
export async function GET() {
  try {
    // Check if admin is authenticated
    const account = await currentAccount("admin")
    if (!account) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 })
    }

    // Connect to database
    await connectToDatabase()

    // Get all teams
    const teams = await Team.aggregate([
      { $project: { name: 1, username: 1, score: 1, createdAt: 1, serviceStatus: 1, lastPatched: 1,
        flagCount: { $size: { $ifNull: ["$flags", []] } } } },
      { $sort: { name: 1 } },
    ])

    const board = await balances()
    for (const t of teams) {
      const row = board.get(String(t._id))
      t.score = row?.score ?? 0
      t.serviceStatus = row?.serviceStatus ?? {}
    }
    return NextResponse.json({ success: true, teams, mode: (await currentMatch()).hills ? "koth" : "ad" })
  } catch (error) {
    console.error("Get teams error:", error)
    return NextResponse.json({ message: "An error occurred fetching teams", success: false }, { status: 500 })
  }
}

// Create a new team
export async function POST(request: Request) {
  try {
    // Check if admin is authenticated
    const account = await currentAccount("admin")
    if (!account) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 })
    }
    if ((await currentMatch()).matchId) {
      return NextResponse.json({ message: "Roster and flag records are locked after provisioning" }, { status: 409 })
    }

    const { name, username, password, flagsCount = 3 } = await request.json()

    // Validate input
    if (typeof name !== "string" || !name.trim() || !machineId(username) || !validPassword(password) || flagsCount !== 3) {
      return NextResponse.json(
        { message: "Use a team name, assigned teamN login, password (12 characters to 72 bytes) and 3 flags", success: false },
        { status: 400 },
      )
    }

    // Connect to database
    await connectToDatabase()

    // Check if team with this name or username already exists
    const existingTeam = await Team.findOne({ $or: [{ name }, { username }] })
    if (existingTeam) {
      return NextResponse.json(
        { message: "A team with this name or username already exists", success: false },
        { status: 400 },
      )
    }

    // Generate flags
    const flags = generateFlags(flagsCount)

    // Create team
    const team = await Team.create({
      name,
      username,
      password: await bcrypt.hash(password, 12),
      score: 0,
      flags,
    })

    // Create flag documents
    const flagDocs = flags.map((flag: string) => ({
      value: flag,
      owner: team.name,
      submissions: [], // Initialize with empty submissions array
    }))

    await Flag.insertMany(flagDocs)

    return NextResponse.json({
      success: true,
      message: "Team created successfully",
      team: {
        name: team.name,
        username: team.username,
        score: (await balances()).get(String(team._id))?.score ?? 0,
        flags: team.flags,
      },
    })
  } catch (error) {
    console.error("Create team error:", error)
    return NextResponse.json({ message: "An error occurred creating the team", success: false }, { status: 500 })
  }
}
