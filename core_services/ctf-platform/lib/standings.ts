import { rankTeams } from "./rules"
import { currentMatch } from "./match"
import { balances } from "./ledger"
import Team from "@/models/Team"
import Flag from "@/models/Flag"

export async function scores() {
  const board = await balances()
  const teams = await Team.find({}).select("name").lean()

  return rankTeams(teams.map((team: any) => ({
    team: team.name,
    score: board.get(String(team._id))?.score ?? 0,
    serviceStatus: board.get(String(team._id))?.serviceStatus ?? { web: false, crypto: false, reverse: false }
  })))
}

export async function stats() {
  const teams = await Team.find({}, "name")

  const { matchId } = await currentMatch()
  const counts = new Map(teams.map(team => [String(team._id), { submitted: 0, owned: 0, captured: 0 }]))
  let total = 0
  if (matchId) {
    const flags = Flag.find({ matchId }).select("teamId submissions.teamId -_id").lean().cursor()
    for await (const flag of flags) {
      total++
      const owner = counts.get(flag.teamId)
      const players = new Set<string>(flag.submissions.map((s: { teamId: string }) => s.teamId))
      if (owner) {
        owner.owned++
        if (players.size > Number(players.has(flag.teamId))) owner.captured++
      }
      for (const id of players) {
        const player = counts.get(id)
        if (player) player.submitted++
      }
    }
  }
  return teams.map(team => {
    const { submitted, owned, captured } = counts.get(String(team._id))!
    const uncaptured = owned - captured
    return {
      team: team.name, submitted, owned, captured, uncaptured,
      successRate: total ? Math.round(submitted / total * 100) : 0,
      defenseRate: owned ? Math.round(uncaptured / owned * 100) : 0,
    }
  })
}
