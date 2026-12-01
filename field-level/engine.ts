import jsonpatch, { type Operation } from 'fast-json-patch'
import type { Engine, State } from '../types.ts'

/** Both directions are stored: RFC 6902 has no inverse, and computing it later needs the old state. */
export type FieldDiff = { forward: Operation[]; backward: Operation[] }

export const fieldLevel: Engine<FieldDiff> = {
  name: 'field-level',
  diff: (before, after) => ({
    forward: jsonpatch.compare(before, after),
    backward: jsonpatch.compare(after, before),
  }),
  invert: ({ forward, backward }) => ({ forward: backward, backward: forward }),
  combine: (diffs) => ({
    forward: diffs.flatMap((d) => d.forward),
    backward: diffs.toReversed().flatMap((d) => d.backward),
  }),
  apply: (state, diff) => jsonpatch.applyPatch<State>(state, diff.forward, true, false).newDocument,
}
