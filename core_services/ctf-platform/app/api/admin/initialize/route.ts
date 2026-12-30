import { randomUUID } from "node:crypto"
import { newHills } from "@/lib/hill"
import { stopPassivePoints } from "@/lib/passive-points"
import { events } from "@/lib/ledger"
import { matches, transition } from "@/lib/match"
import { machineId, teamCount, validFlags } from "@/lib/roster"
import bcrypt from "bcrypt"
import { NextResponse } from "next/server"
import { generateUUID } from "@/lib/uuid-generator"
import connectToDatabase from "@/lib/mongodb"
import Team from "@/models/Team"
import Flag from "@/models/Flag"
import ChatMessage from "@/models/ChatMessage"
import { currentAccount, validPassword } from "@/lib/session"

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

export async function POST(request: Request) {
  try {
    // Check if admin is authenticated
    const account = await currentAccount("admin")
    if (!account) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 })
    }

    // Parse the request body
    const body = await request.json()
    const { teams, mode = "ad", flagsPerTeam = 3 } = body

    // Validate teams data
    if (!["ad", "koth"].includes(mode) || !teams || !Array.isArray(teams) || teams.length === 0 || teams.length !== teamCount() || flagsPerTeam !== 3) {
      return NextResponse.json(
        { success: false, message: "Provide exactly NUM_TEAMS teams with three flags each." },
        { status: 400 },
      )
    }

    const validTeams = teams.every((t) => t && machineId(t.username) && validPassword(t.password) && [t.name, t.username].every(
      (field) => typeof field === "string" && field.trim().length > 0
    ))
    if (!validTeams || new Set(teams.map(t => t.name)).size !== teams.length ||
        new Set(teams.map(t => t.username)).size !== teams.length) {
      return NextResponse.json({ success: false, message: "Use each login from team1 through teamN exactly once and unique team names." }, { status: 400 })
    }

    // Connect to the database
    await connectToDatabase()

    // Finish validation and expensive password hashing before touching current data.
    const values = new Set<string>()
    const prepared: { name: string, username: string, flags: string[], password: string, score: number }[] = []
    for (const team of teams) {
      const flags = team.flags ?? generateFlags(flagsPerTeam)
      if (!validFlags(flags)) {
        return NextResponse.json({ success: false, message: "Invalid flag count" }, { status: 400 })
      }
      for (const flag of flags) {
        if (typeof flag !== "string" || !flag.trim() || values.has(flag)) {
          return NextResponse.json({ success: false, message: "Invalid or duplicate flag" }, { status: 400 })
        }
        values.add(flag)
      }
      prepared.push({ name: team.name, username: team.username, flags,
        password: await bcrypt.hash(team.password, 12), score: 0 })
    }

    return await transition(async state => {
      if (state.phase === "running" || state.phase === "paused") {
        return Response.json({ message: "End the current match first" }, { status: 409 })
      }
      stopPassivePoints()
      const db = await matches()
      await db.replaceOne({ _id: "current" }, { phase: "waiting", since: 0, elapsedMs: 0,
        ...(mode === "koth" ? { hills: newHills(), matchId: randomUUID() } : {}),
        ...(state.settings ? { settings: state.settings } : {}) }, { upsert: true })
      // First, clear any existing data
      await Team.deleteMany({})
      await Flag.deleteMany({})
      await events().deleteMany({})
      await ChatMessage.deleteMany({}) // Clear all chat messages

      // Create teams with the provided data
      const createdTeams = []

      for (const row of prepared) {
        const team = await Team.create(mode === "koth" ? { ...row, flags: [] } : row)
        const flags = row.flags

        createdTeams.push({
          name: team.name,
          username: team.username,
        })

        if (mode === "koth") continue
        // Create flag documents
        const flagDocs = flags.map((flag: string) => ({
          value: flag,
          owner: team.name,
          submissions: [], // Initialize with empty submissions array
        }))

        await Flag.insertMany(flagDocs)
      }

      return NextResponse.json({
        success: true,
        message: "Competition initialized successfully",
        teams: createdTeams,
      })
    })
  } catch (error) {
    console.error("Initialization error:", error)
    return NextResponse.json({ message: "An error occurred during initialization", success: false }, { status: 500 })
  }
}
