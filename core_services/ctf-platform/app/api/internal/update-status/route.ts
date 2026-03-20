import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Team from "@/models/Team";

// Score configuration
const POINTS_REWARD = 10;
const POINTS_PENALTY = -50;

export async function POST(req: Request) {
  try {
    const token = req.headers.get("x-admin-token");
    const validToken = process.env.ADMIN_SECRET_KEY || "secret_key";
    if (token !== validToken)  {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { teamId, services } = body; 

    if (!teamId || !services) {
        return NextResponse.json({ error: "Missing data" }, { status: 400 });
    }

    await connectToDatabase();

    let scoreChange = 0;
    
    for (const [serviceName, isUp] of Object.entries(services as Record<string, boolean>)) {
      if (isUp) {
        scoreChange += POINTS_REWARD;
      } else {
        scoreChange += POINTS_PENALTY;
      }
    }

    const updatedTeam = await Team.findOneAndUpdate(
      { name: teamId },
      { 
        $set: { 
            "serviceStatus": services, 
            "lastChecked": new Date() 
        },
        $inc: { "score": scoreChange } 
      },
      { new: true }
    );

    return NextResponse.json({ 
        success: true, 
        team: teamId, 
        scoreChange: scoreChange,
        newScore: updatedTeam ? updatedTeam.score : 0
    });

  } catch (error: any) {
    console.error("Update Status Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}