type Change = { atMs: number, owner: string | null, online: boolean, actor: string }
export type Hill = { name: string, changes: Change[], proof?: { digest: string, expiresMs: number } }

export function intervals(hills: Hill[], elapsedMs: number) {
  return hills.flatMap(hill => hill.changes.map((change, index) => {
    const endMs = hill.changes[index + 1]?.atMs ?? elapsedMs
    return { ...change, hill: hill.name, endMs, heldMs: change.online && change.owner ? Math.max(0, endMs - change.atMs) : 0 }
  }))
}
