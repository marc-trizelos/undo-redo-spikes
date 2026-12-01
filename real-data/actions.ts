import { readFileSync } from 'node:fs'
import { edit } from '../fixtures.ts'
import type { Json, JsonObject, State } from '../types.ts'

/** A draft flow's nodes dumped from the local stack (udo-tools dump-flow-items.ts); customer data, not in git. */
const items = JSON.parse(readFileSync(new URL('./data/flow-items.json', import.meta.url), 'utf8')) as JsonObject[]

const oid = (value: Json | undefined) => (value as { $oid: string }).$oid
const keyOf = (id: string) => `FlowItem:${id}`

export const start: State = Object.fromEntries(items.map((item) => [keyOf(oid(item._id)), item]))

export const byCode = (state: State, code: number) => {
  const found = Object.entries(state).find(([, item]) => item.code === code)
  if (!found) throw new Error(`no node #${code}`)
  return found
}

const AT = { $date: '2026-12-01T12:00:00.000Z' }

/** What the builder writes: the node's delete, and every source rewritten without its transitions to it. */
export const deleteNode = (code: number) => (state: State) =>
  edit(state, (draft) => {
    const [key, node] = byCode(draft, code)
    delete draft[key]
    for (const item of Object.values(draft)) {
      const transitions = item.configTransitions as JsonObject[] | null
      if (!transitions) continue
      const kept = transitions.filter((t) => (t.targetFlowItemId as { $oid?: string } | null)?.$oid !== oid(node._id))
      if (kept.length === transitions.length) continue
      item.configTransitions = kept
      item.modified_at = AT
    }
  })

/** A freshly placed screen, as createFlowItem stores it. */
export const addScreen = (id: string, x: number, y: number) => (state: State) =>
  edit(state, (draft) => {
    const any = Object.values(draft)[0]!
    const codes = new Set(Object.values(draft).map((item) => item.code))
    let code = 1
    while (codes.has(code)) code++
    draft[keyOf(id)] = {
      _id: { $oid: id },
      created: any.modified ?? null,
      modified: any.modified ?? null,
      created_at: AT,
      modified_at: AT,
      flowId: any.flowId ?? null,
      code,
      displayX: x,
      displayY: y,
      componentId: 'StandardFlowScreen',
      organizations: any.organizations ?? [],
      configTransitions: [],
      emits: [],
      props: [{ property: 'title', value: '', __typename: 'FlowItemInputData' }],
    }
  })

type Prop = { property: string; value: Json }
type Child = { _id: string; componentId: string; props: Prop[] }

/** Renames a screen's input field: the `placeholder` of its n-th DefaultInput inside the `components` slot. */
export const renameInput = (code: number, nth: number) => (state: State) =>
  edit(state, (draft) => {
    const [, screen] = byCode(draft, code)
    const components = (screen.props as Prop[]).find((p) => p.property === 'components')!.value as Child[]
    const input = components.filter((c) => c.componentId === 'DefaultInput')[nth]
    const placeholder = input?.props.find((p) => p.property === 'placeholder')
    if (!placeholder) throw new Error(`no input ${nth} on #${code}`)
    placeholder.value = `${String(placeholder.value)} (renamed)`
    screen.modified_at = AT
  })

export const actions = {
  'delete screen #10': deleteNode(10),
  'add a screen': addScreen('6b0000000000000000000001', 600, 900),
  'rename the first input on screen #3': renameInput(3, 0),
}
