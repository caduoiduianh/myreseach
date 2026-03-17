import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Team from "@/models/Team";
import Flag from "@/models/Flag"; 

export async function POST(req: Request) {
  try {
    // 1. Checking security key (Token)
    const token = req.headers.get("x-admin-token");
    const validToken = process.env.ADMIN_SECRET_KEY || "secret_key";
    if (token !== validToken) {
      return NextResponse.json({ error: "Unauthorized Your Team" }, { status: 401 });
    }

    // 2. Get the data sent by the bot
    const body = await req.json();
    const { teamId, flags } = body; 
    const exactTeamName = teamId;

    if (!flags || !Array.isArray(flags)) {
        return NextResponse.json({ error: "Missing or invalid 'flags' array" }, { status: 400 });
    }

    // 3. Connecting to database
    await connectToDatabase();

    // 4. Update Team Collection 
    if (flags.length > 0) {
        await Team.findOneAndUpdate(
          { name: exactTeamName }, 
          { $set: { "flags": flags } }, 
          { new: true }
        );
    }

    // 5. Update flag collection
    const teamFlags = await Flag.find({ owner: exactTeamName });

    let updatedCount = 0;
    // Loop through existing flags in DB and update with new flags from Bot
    for (let i = 0; i < teamFlags.length; i++) {
        if (flags[i]) {
            // Use updateOne to force overwrite
            await Flag.updateOne(
                { _id: teamFlags[i]._id }, // Find the exactly flag
                { 
                    $set: { 
                        value: flags[i],    // Change new flag
                        submissions: []     // Delete all previous submission and return back to protected
                    } 
                }
            );
            updatedCount++;
        }
    }

    return NextResponse.json({ 
        success: true, 
        message: `Updated Flags for ${exactTeamName}. Modified: ${updatedCount}`
    });

  } catch (error: any) {
    console.error("Error of updated flag:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}