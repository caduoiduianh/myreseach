import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Team from "@/models/Team";

export async function POST(req: Request) {
  try {
    const token = req.headers.get("x-admin-token");
    if (token !== process.env.ADMIN_SECRET_KEY) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { teamId, services } = body; 
    // services is an object: { web: true, crypto: false }

    await connectToDatabase();

    // Update service status
    await Team.findOneAndUpdate(
      { name: `Team ${teamId}` },
      { 
        $set: { 
          "serviceStatus": services, // Save the whole thing {web: true...}
          "lastChecked": new Date()
        } 
      }
    );

    return NextResponse.json({ success: true });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}