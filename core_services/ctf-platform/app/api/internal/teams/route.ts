import { NextResponse } from "next/server";
import { headers } from "next/headers";
import Team from "../../../../models/Team"; 
import connectDB from "../../../../lib/mongodb"; 


export async function GET() {
  try {
    await connectDB();
    const headersList = await headers();
    const token = headersList.get("x-admin-token");
    
    if (!process.env.ADMIN_SECRET_KEY || token !== process.env.ADMIN_SECRET_KEY) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const teams = await Team.find({}).select("name username");
    return NextResponse.json(teams, { status: 200 });

  } catch (error) {
    console.error("Error fetching teams:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
