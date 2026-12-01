import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { fieldLevel } from '../field-level/engine.ts'
import { objectLevel } from '../object-level/engine.ts'
import type { Engine, State } from '../types.ts'
import { actions, byCode, deleteNode, start } from './actions.ts'

function realData<D>(engine: Engine<D>) {
  describe(`${engine.name} on a real draft (57 nodes)`, () => {
    for (const [name, action] of Object.entries(actions)) {
      test(`${name}: redo applies forward, undo goes back`, () => {
        const after = action(start)
        const diff = engine.diff(start, after)
        assert.deepEqual(engine.apply(start, diff), after)
        assert.deepEqual(engine.apply(after, engine.invert(diff)), start)
      })
    }

    test('all three combined jump forward and back', () => {
      const states: State[] = [start]
      for (const action of Object.values(actions)) states.push(action(states.at(-1)!))
      const jump = engine.combine(states.slice(1).map((s, i) => engine.diff(states[i]!, s)))
      assert.deepEqual(engine.apply(start, jump), states.at(-1))
      assert.deepEqual(engine.apply(states.at(-1)!, engine.invert(jump)), start)
    })

    test('undoing the delete brings the node back with its _id and every transition to it', () => {
      const after = deleteNode(10)(start)
      const undone = engine.apply(after, engine.invert(engine.diff(start, after)))
      assert.deepEqual(byCode(undone, 10), byCode(start, 10))
      assert.deepEqual(byCode(undone, 1), byCode(start, 1))
      assert.deepEqual(byCode(undone, 2), byCode(start, 2))
    })
  })
}

realData(fieldLevel)
realData(objectLevel)
