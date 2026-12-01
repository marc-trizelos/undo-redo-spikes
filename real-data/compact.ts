/** Concatenated vs. recomputed combine on the real draft: delete, add, rename, then rename back. */
import jsonpatch from 'fast-json-patch'
import { fieldLevel } from '../field-level/engine.ts'
import type { State } from '../types.ts'
import { actions, start } from './actions.ts'

const steps = [...Object.values(actions)]
const states: State[] = [start]
for (const step of steps) states.push(step(states.at(-1)!))
states.push(structuredClone(states[2]!)) // the rename undone by a new action

const end = states.at(-1)!
const concatenated = fieldLevel.combine(states.slice(1).map((s, i) => fieldLevel.diff(states[i]!, s)))
const recomputed = jsonpatch.compare(start, end)

const show = (name: string, ops: jsonpatch.Operation[]) =>
  console.log(`${name.padEnd(13)} ${String(ops.length).padStart(3)} ops, ${JSON.stringify(ops).length} chars`)
show('concatenated', concatenated.forward)
show('recomputed', recomputed)
console.log('touched keys, concatenated:', new Set(concatenated.forward.map((op) => op.path.split('/')[1])).size)
console.log('touched keys, recomputed:  ', new Set(recomputed.map((op) => op.path.split('/')[1])).size)
