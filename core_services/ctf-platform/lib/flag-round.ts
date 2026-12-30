import { rules } from "./rules"
import { clock, type State } from "./match"

export const services = ["web", "crypto", "reverse"] as const
export const lifetime = rules.flagMs

export function roundAt(state: State) {
  return Math.floor(clock(state).elapsedMs / lifetime)
}

export function syncIssues(state: State, round: number) {
  const sync = state.flagSync
  if (!sync || sync.round !== round || Date.now() - sync.checkedAt >= 30000) return null
  return sync.errors
}

export function inSync(state: State, round: number) {
  const errors = syncIssues(state, round)
  return Boolean(state.matchId && errors && !errors.length)
}
