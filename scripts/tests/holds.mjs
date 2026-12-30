import assert from "node:assert/strict"
import { intervals } from "../../core_services/ctf-platform/lib/holds.ts"

const hill = { name: "North", changes: [
  { atMs: 0, owner: "A", actor: "A", online: true },
  { atMs: 25000, owner: "B", actor: "B", online: true },
] }
assert.deepEqual(intervals([hill], 60000).map(row => row.heldMs), [25000, 35000])
hill.changes.push({ atMs: 60000, owner: null, actor: "referee", online: false })
assert.deepEqual(intervals([hill], 120000).map(row => row.heldMs), [25000, 35000, 0])
