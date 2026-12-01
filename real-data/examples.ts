/** Writes each engine's diffs for the real-data actions to real-data/data/examples (customer data, not in git). */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fieldLevel } from '../field-level/engine.ts'
import { objectLevel } from '../object-level/engine.ts'
import type { Engine } from '../types.ts'
import { actions, start } from './actions.ts'

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function write<D>(engine: Engine<D>) {
  const dir = new URL(`./data/examples/${engine.name}/`, import.meta.url)
  mkdirSync(dir, { recursive: true })
  for (const [name, action] of Object.entries(actions)) {
    const diff = engine.diff(start, action(start))
    const json = JSON.stringify(diff, null, 2)
    writeFileSync(new URL(`${slug(name)}.json`, dir), `${json}\n`)
    console.log(`${engine.name.padEnd(12)} ${name.padEnd(34)} ${JSON.stringify(diff).length} chars`)
  }
}

console.log(`whole draft: ${JSON.stringify(start).length} chars`)
write(fieldLevel)
write(objectLevel)
