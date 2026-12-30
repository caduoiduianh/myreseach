import { currentMatch } from "@/lib/match"
import { rules } from "@/lib/rules"
import { NextResponse } from "next/server"
import { getCurrentConfig } from "@/lib/config"

// Get current configuration (public endpoint for rules page)
export async function GET() {
  try {
    const config = (await currentMatch()).settings ?? getCurrentConfig()

    return NextResponse.json({
      success: true,
      config, rules,
    })
  } catch (error) {
    console.error("Error getting configuration:", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to get configuration",
      },
      { status: 500 },
    )
  }
}
