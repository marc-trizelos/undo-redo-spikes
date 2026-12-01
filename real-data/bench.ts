/**
 * Times a simulated `moveTo` on the real draft: DB round trips are a fixed sleep, the diff work is real.
 * Budget: 300 ms for the whole operation.
 */
import { setTimeout as sleep } from 'node:timers/promises'
import jsonpatch, { type Operation } from 'fast-json-patch'
import { fieldLevel } from '../field-level/engine.ts'
import type { State } from '../types.ts'
import { addScreen, deleteNode, renameInput, start } from './actions.ts'

const STEPS = [1, 5, 20, 50]
const LATENCY_MS = [2, 10, 30] // local / same-region Atlas / cross-region
const deletable = Object.values(start).map((item) => item.code as number).filter((code) => code !== 1)

/** A history of `n` mixed builder actions, as stored entries (forward + backward per step). */
function history(n: number) {
  const states: State[] = [start]
  for (let i = 0; i < n; i++) {
    const action =
      i % 3 === 0 ? renameInput(3, i % 2)
      : i % 3 === 1 ? addScreen(`6b${i.toString(16).padStart(22, '0')}`, i * 10, i * 10)
      : deleteNode(deletable[i]!)
    states.push(action(states.at(-1)!))
  }
  return { entries: states.slice(1).map((s, i) => fieldLevel.diff(states[i]!, s)), end: states.at(-1)! }
}

const keysOf = (ops: Operation[]) => new Set(ops.map((op) => op.path.split('/')[1]!.replace(/~1/g, '/').replace(/~0/g, '~')))
const pick = (state: State, keys: Set<string>) => Object.fromEntries([...keys].flatMap((k) => (state[k] ? [[k, state[k]]] : [])))

/** Undo from the newest entry back to the start: the worst case, every entry walked. */
async function moveTo(entries: ReturnType<typeof history>['entries'], current: State, latency: number, walkOneByOne: boolean) {
  const roundTrip = () => sleep(latency)
  const t0 = performance.now()

  await roundTrip() // start transaction + read flow pointer
  if (walkOneByOne) for (const _ of entries) await roundTrip() // follow prev, one entry per read
  else await roundTrip() // all entries of the flow in one query, linked up in memory

  const cpu0 = performance.now()
  const ops = entries.toReversed().flatMap((e) => e.backward)
  const keys = keysOf(ops)
  const cpu1 = performance.now()

  await roundTrip() // read the touched documents ($in)

  const cpu2 = performance.now()
  const before = pick(current, keys)
  const after = jsonpatch.applyPatch(before, ops, true, false).newDocument
  const diff = jsonpatch.compare(before, after)
  const cpu3 = performance.now()

  await roundTrip() // bulkWrite the touched documents
  await roundTrip() // move the flow pointer
  await roundTrip() // commit

  return { total: performance.now() - t0, cpu: cpu1 - cpu0 + (cpu3 - cpu2), ops: ops.length, net: diff.length, keys: keys.size }
}

console.log('steps  latency  walk        total ms  cpu ms  ops→net  docs')
for (const n of STEPS) {
  const { entries, end } = history(n)
  for (const latency of LATENCY_MS) {
    for (const walkOneByOne of [true, false]) {
      const r = await moveTo(entries, end, latency, walkOneByOne)
      const flag = r.total > 300 ? '  ✖ over 300' : ''
      console.log(
        `${String(n).padStart(5)}  ${String(latency).padStart(5)}ms  ${(walkOneByOne ? 'one by one' : 'one query').padEnd(10)}` +
          `  ${r.total.toFixed(1).padStart(8)}  ${r.cpu.toFixed(2).padStart(6)}  ${`${r.ops}→${r.net}`.padStart(7)}  ${String(r.keys).padStart(4)}${flag}`,
      )
    }
  }
}
