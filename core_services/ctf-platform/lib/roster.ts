// Provisioning already assigns one unique teamN login per machine.
// Keep this key immutable so existing installations need no data migration.
export function teamCount() {
  const raw = process.env.NUM_TEAMS ?? ""
  return /^([1-9]|1\d|2[0-5])$/.test(raw) ? Number(raw) : 0
}

export function machineId(username: unknown) {
  const match = typeof username === "string" && /^team([1-9]\d?)$/.exec(username)
  return match && Number(match[1]) <= teamCount() ? Number(match[1]) : 0
}

export function assignedTeam(teamId: unknown, infraId: unknown) {
  if (typeof teamId !== "string" || !/^[a-f0-9]{24}$/.test(teamId) ||
      typeof infraId !== "number" || !Number.isInteger(infraId) || infraId < 1 || infraId > teamCount()) return null
  return { _id: teamId, username: `team${infraId}` }
}

export function validFlags(flags: unknown): flags is string[] {
  return Array.isArray(flags) && flags.length === 3 && new Set(flags).size === 3 &&
    flags.every(value => typeof value === "string" && value.trim().length > 0)
}
