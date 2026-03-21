import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import Team from "@/models/Team"; // Make sure this path matches your project structure

// Helper function to ensure DB is connected
const connectDB = async () => {
  if (mongoose.connection.readyState >= 1) return;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not defined in .env");
  await mongoose.connect(uri);
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const teamName = searchParams.get("team"); // e.g., "MEmBER"
  const type = searchParams.get("type");     

  if (!teamName || !type) {
    return NextResponse.json({ error: "Missing Parameter" }, { status: 400 });
  }

  try {
    // 1. Connect to Database
    await connectDB();

    // 2. Query the database to find the team by their custom name
    const teamData = await Team.findOne({ name: teamName });

    if (!teamData) {
      return NextResponse.json({ error: `Team not found in database: ${teamName}` }, { status: 404 });
    }

    // 3. Extract the physical ID from their 'username' (e.g., "team1" -> "1")
    const match = teamData.username.match(/\d+/);
    if (!match) {
      return NextResponse.json({ error: `Cannot extract Folder ID from Username: ${teamData.username}` }, { status: 500 });
    }

    // 4. Construct the exact physical folder name (e.g., "team_1")
    const folderName = `team_${match[0]}`;

    // 5. Determine the file path based on the challenge type
    let subPath = "";
    if (type === "web") subPath = "web/app.py";
    else if (type === "rev") subPath = "reverse/vuln.c";
    else if (type === "crypto") subPath = "crypto/server.py";
    else return NextResponse.json({ error: "Invalid Exam Type" }, { status: 400 });

    const filePath = path.join(process.cwd(), "team_data_mount", folderName, subPath);

    // 6. Check if file exists and serve it
    if (fs.existsSync(filePath)) {
        const fileBuffer = fs.readFileSync(filePath);
        return new NextResponse(fileBuffer, {
            headers: {
                "Content-Disposition": `attachment; filename="${folderName}_${type}_latest.${type === 'rev' ? 'c' : 'py'}"`,
                "Content-Type": "text/plain",
                "Cache-Control": "no-cache, no-store, must-revalidate", 
            },
        });
    }

    return NextResponse.json({ error: "File Not Found on Server" }, { status: 404 });

  } catch (error) {
    console.error("API Download Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}