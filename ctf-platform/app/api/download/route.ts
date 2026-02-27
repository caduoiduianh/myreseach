import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const teamName = searchParams.get("team");
  const type = searchParams.get("type");     

  if (!teamName || !type) {
    return NextResponse.json({ error: "Missing Parameter" }, { status: 400 });
  }

  const match = teamName.match(/\d+/);
  if (!match) {
    return NextResponse.json({ error: `Cannot Find Folder ID From Name: ${teamName}` }, { status: 400 });
  }
  const folderName = `team_${match[0]}`;

  let subPath = "";
  if (type === "web") subPath = "web/app.py";
  else if (type === "rev") subPath = "reverse/vuln.c";
  else if (type === "crypto") subPath = "crypto/server.py";
  else return NextResponse.json({ error: "Invalid Exam Type" }, { status: 400 });

  const filePath = path.join(process.cwd(), "team_data_mount", folderName, subPath);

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

  return NextResponse.json({ error: "File Not Found" }, { status: 404 });
}