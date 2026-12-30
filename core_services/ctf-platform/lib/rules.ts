export const rules = {
  version: "ad-1",
  slaUp: 10,
  slaDown: -50,
  tickMs: 30000,
  flagMs: 60000,
  ties: "shared",
} as const

export function rankTeams<T extends { score: number }>(rows: T[]) {
  let rank = 0
  return rows.sort((a, b) => b.score - a.score).map((row, index, sorted) => {
    if (!index || row.score !== sorted[index - 1].score) rank = index + 1
    return { ...row, rank }
  })
}
