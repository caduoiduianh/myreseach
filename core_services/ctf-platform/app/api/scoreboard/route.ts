import { NextResponse } from "next/server"
import connectToDatabase from "@/lib/mongodb"
import Team from "@/models/Team"

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    await connectToDatabase()

    const teams = await Team.find({}).lean()

    const scores = teams.map((team: any) => ({
      team: team.name,
      score: team.score,
      serviceStatus: team.serviceStatus || team.services || { web: false, crypto: false, reverse: false } 
    }))

    return NextResponse.json({ scores })
  } catch (error) {
    console.error("Scoreboard Error:", error)
    return NextResponse.json({ message: "An Error Occurred Fetching The Scoreboard" }, { status: 500 })
  }
}