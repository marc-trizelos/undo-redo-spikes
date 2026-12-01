import { isDeepStrictEqual } from 'node:util'
import type { Engine, JsonObject, State } from '../types.ts'

/** `null` = the object does not exist on that side (created or deleted). */
type Change = { before: JsonObject | null; after: JsonObject | null }
export type ObjectDiff = Record<string, Change>

export const objectLevel: Engine<ObjectDiff> = {
  name: 'object-level',
  diff(before, after) {
    const diff: ObjectDiff = {}
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const change = { before: before[key] ?? null, after: after[key] ?? null }
      if (!isDeepStrictEqual(change.before, change.after)) diff[key] = change
    }
    return diff
  },
  invert: (diff) =>
    Object.fromEntries(Object.entries(diff).map(([key, c]) => [key, { before: c.after, after: c.before }])),
  combine(diffs) {
    const combined: ObjectDiff = {}
    for (const diff of diffs) {
      for (const [key, change] of Object.entries(diff)) {
        const first = combined[key] ?? change
        combined[key] = { before: first.before, after: change.after }
      }
    }
    for (const [key, change] of Object.entries(combined)) {
      if (isDeepStrictEqual(change.before, change.after)) delete combined[key]
    }
    return combined
  },
  apply(state, diff) {
    const next = { ...state }
    for (const [key, change] of Object.entries(diff)) {
      if (change.after === null) delete next[key]
      else next[key] = structuredClone(change.after)
    }
    return next
  },
}
