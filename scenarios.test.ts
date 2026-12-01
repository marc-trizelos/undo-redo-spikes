import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { fieldLevel } from './field-level/engine.ts'
import { objectLevel } from './object-level/engine.ts'
import { deleteI2, edit, get, rename, start } from './fixtures.ts'
import type { Engine } from './types.ts'

function contract<D>(engine: Engine<D>) {
  describe(engine.name, () => {
    test('apply reaches the target, the inverse returns', () => {
      const after = rename('FlowItem:I1', 'Begin')(start)
      const diff = engine.diff(start, after)
      assert.deepEqual(engine.apply(start, diff), after)
      assert.deepEqual(engine.apply(after, engine.invert(diff)), start)
    })

    test('a delete spanning three documents undoes as one unit, same _id', () => {
      const after = deleteI2(start)
      const undone = engine.apply(after, engine.invert(engine.diff(start, after)))
      assert.deepEqual(undone, start)
      assert.equal(get(undone, 'FlowItem:I2')._id, 'I2')
    })

    test('combined steps jump forward and back in one apply', () => {
      const s1 = rename('FlowItem:I1', 'Begin')(start)
      const s2 = deleteI2(s1)
      const s3 = rename('FlowItem:I1', 'Go')(s2)
      const jump = engine.combine([engine.diff(start, s1), engine.diff(s1, s2), engine.diff(s2, s3)])
      assert.deepEqual(engine.apply(start, jump), s3)
      assert.deepEqual(engine.apply(s3, engine.invert(jump)), start)
    })

    test('create then delete combines into a diff that leaves the state as it was', () => {
      const created = edit(start, (d) => (d['FlowItem:I9'] = { _id: 'I9', label: 'Tmp', next: [] }))
      const jump = engine.combine([engine.diff(start, created), engine.diff(created, start)])
      assert.deepEqual(engine.apply(start, jump), start)
      assert.deepEqual(engine.apply(start, engine.invert(jump)), start)
    })

    test('a change to an untouched document does not block undo', () => {
      const after = deleteI2(start)
      const diff = engine.diff(start, after)
      const meanwhile = rename('FlowItem:I3', 'Done')(after)
      const undone = engine.apply(meanwhile, engine.invert(diff))
      assert.deepEqual(undone, edit(start, (d) => (get(d, 'FlowItem:I3').label = 'Done')))
    })
  })
}

contract(fieldLevel)
contract(objectLevel)
