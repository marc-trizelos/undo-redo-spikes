/** Cases where the two formats are expected to differ: prints outcomes instead of asserting them. */
import { fieldLevel } from './field-level/engine.ts'
import { objectLevel } from './object-level/engine.ts'
import { deleteI2, edit, get, rename, start } from './fixtures.ts'
import type { Engine, State } from './types.ts'

function attempt<D>(engine: Engine<D>, state: State, diff: D) {
  try {
    return engine.apply(state, diff)
  } catch {
    return 'refused'
  }
}

function probe<D>(engine: Engine<D>) {
  const deleted = deleteI2(start)
  const deleteDiff = engine.diff(start, deleted)
  const renamed = rename('FlowItem:I1', 'Begin')(start)
  const renameDiff = engine.diff(start, renamed)

  const otherFieldMeanwhile = edit(renamed, (d) => (get(d, 'FlowItem:I1').next = ['I3']))
  const appendedMeanwhile = edit(deleted, (d) => (get(d, 'Flow:F').itemIds = ['I1', 'I3', 'I4']))
  const createThenDelete = engine.combine([
    engine.diff(start, edit(start, (d) => (d['FlowItem:I9'] = { _id: 'I9', label: 'Tmp', next: [] }))),
    engine.diff(edit(start, (d) => (d['FlowItem:I9'] = { _id: 'I9', label: 'Tmp', next: [] })), start),
  ])

  return {
    'undo rename, other field of same doc changed': JSON.stringify(
      attempt(engine, otherFieldMeanwhile, engine.invert(renameDiff)),
    ),
    'undo delete, array appended meanwhile': JSON.stringify(
      attempt(engine, appendedMeanwhile, engine.invert(deleteDiff)),
    ),
    'undo delete, array prepended meanwhile': JSON.stringify(
      attempt(engine, edit(deleted, (d) => (get(d, 'Flow:F').itemIds = ['I0', 'I1', 'I3'])), engine.invert(deleteDiff)),
    ),
    'size of delete diff (JSON chars)': JSON.stringify(deleteDiff).length,
    'size of rename diff (JSON chars)': JSON.stringify(renameDiff).length,
    'create+delete combined': JSON.stringify(createThenDelete),
  }
}

function print<D>(engine: Engine<D>) {
  console.log(`\n## ${engine.name}`)
  for (const [k, v] of Object.entries(probe(engine))) console.log(`- ${k}: ${v}`)
}

print(fieldLevel)
print(objectLevel)
