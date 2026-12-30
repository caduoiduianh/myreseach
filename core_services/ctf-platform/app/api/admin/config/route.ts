import { currentAccount } from "@/lib/session"
import { CONFIG, getCurrentConfig, updateConfig, validateConfig } from "@/lib/config"
import { currentMatch, matches, transition } from "@/lib/match"
import { rules } from "@/lib/rules"
import { restartPassivePointsWithNewInterval } from "@/lib/passive-points"

const unauthorized = () => Response.json({ message: "Not authenticated" }, { status: 401 })

export async function GET() {
  if (!await currentAccount("admin")) return unauthorized()
  const state = await currentMatch()
  return Response.json({ success: true, config: state.settings ?? getCurrentConfig(), rules })
}

async function save(input: Partial<typeof CONFIG>) {
  const validation = validateConfig(input)
  if (!validation.valid) return Response.json({ message: "Invalid configuration", errors: validation.errors }, { status: 400 })
  return transition(async state => {
    if (state.phase !== "waiting") return Response.json({ message: "Rules are locked for this match" }, { status: 409 })
    const previous = state.settings ?? getCurrentConfig()
    state.settings = { ...previous, ...input }
    await (await matches()).replaceOne({ _id: "current" }, state, { upsert: true })
    const config = updateConfig(state.settings)
    const intervalRestarted = config.PASSIVE_POINTS_INTERVAL !== previous.PASSIVE_POINTS_INTERVAL &&
      restartPassivePointsWithNewInterval()
    return Response.json({ success: true, config, intervalRestarted })
  })
}

export async function PUT(request: Request) {
  if (!await currentAccount("admin")) return unauthorized()
  return save((await request.json().catch(() => null))?.config)
}

export async function DELETE() {
  if (!await currentAccount("admin")) return unauthorized()
  return save(CONFIG)
}
