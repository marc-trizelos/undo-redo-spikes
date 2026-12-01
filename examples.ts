import { mkdirSync, writeFileSync } from 'node:fs'
import { fieldLevel } from './field-level/engine.ts'
import { objectLevel } from './object-level/engine.ts'
import { deleteI2, edit, rename, start } from './fixtures.ts'
import type { Engine, State } from './types.ts'

const create = (s: State) => edit(s, (d) => (d['FlowItem:I4'] = { _id: 'I4', label: 'Print', next: [] }))
const s1 = rename('FlowItem:I1', 'Begin')(start)
const s2 = deleteI2(s1)
const s3 = rename('FlowItem:I1', 'Go')(s2)

function write<D>(engine: Engine<D>) {
  const examples = {
    rename: engine.diff(start, s1),
    create: engine.diff(start, create(start)),
    'delete-across-three-documents': engine.diff(start, deleteI2(start)),
    'combined-rename-delete-rename': engine.combine([engine.diff(start, s1), engine.diff(s1, s2), engine.diff(s2, s3)]),
  }
  const dir = `examples/${engine.name}`
  mkdirSync(dir, { recursive: true })
  for (const [name, diff] of Object.entries(examples)) {
    writeFileSync(`${dir}/${name}.json`, `${JSON.stringify(diff, null, 2)}\n`)
  }
}

writeFileSync('examples/start-state.json', `${JSON.stringify(start, null, 2)}\n`)
write(fieldLevel)
write(objectLevel)
