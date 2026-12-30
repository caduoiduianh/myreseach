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

  // Get all flags with submissions
  const { matchId } = await currentMatch()
  const flags = matchId ? await Flag.find({ matchId }).select("teamId submissions.teamId") : []

  // Calculate stats
  return teams.map((team) => {
    // Count flags submitted by this team
    const submittedCount = flags.reduce((count, flag) => {
      const hasSubmitted = flag.submissions.some((sub: { teamId: string }) => sub.teamId === String(team._id))
      return hasSubmitted ? count + 1 : count
    }, 0)

    // Count flags owned by this team
    const ownedCount = flags.filter((flag) => flag.teamId === String(team._id)).length

    // Count flags owned by this team that were captured by others
    const capturedCount = flags.reduce((count, flag) => {
      if (flag.teamId === String(team._id) && flag.submissions.some((sub: { teamId: string }) => sub.teamId !== String(team._id))) {
        return count + 1
      }
      return count
    }, 0)

    // Calculate success rate (submitted flags / total flags)
    const totalFlags = flags.length
    const successRate = totalFlags > 0 ? Math.round((submittedCount / totalFlags) * 100) : 0

    // Calculate defense rate (uncaptured flags / owned flags)
    const uncapturedCount = ownedCount - capturedCount
    const defenseRate = ownedCount > 0 ? Math.round((uncapturedCount / ownedCount) * 100) : 0

    return {
      team: team.name,
      submitted: submittedCount,
      owned: ownedCount,
      captured: capturedCount,
      uncaptured: uncapturedCount,
      successRate,
      defenseRate,
    }
  })
}
