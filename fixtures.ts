import type { JsonObject, State } from './types.ts'

export const start: State = {
  'Flow:F': { _id: 'F', name: 'Picking', itemIds: ['I1', 'I2', 'I3'] },
  'FlowItem:I1': { _id: 'I1', label: 'Start', next: ['I2'] },
  'FlowItem:I2': { _id: 'I2', label: 'Scan', next: ['I3'] },
  'FlowItem:I3': { _id: 'I3', label: 'End', next: [] },
}

export function edit(state: State, change: (draft: State) => void): State {
  const draft = structuredClone(state)
  change(draft)
  return draft
}

export const get = (state: State, key: string): JsonObject => {
  const doc = state[key]
  if (!doc) throw new Error(`missing ${key}`)
  return doc
}

export const rename = (key: string, label: string) => (s: State) =>
  edit(s, (d) => {
    get(d, key).label = label
  })

/** One user action touching three documents: the flow, the predecessor and the deleted item. */
export const deleteI2 = (s: State) =>
  edit(s, (d) => {
    get(d, 'Flow:F').itemIds = ['I1', 'I3']
    get(d, 'FlowItem:I1').next = ['I3']
    delete d['FlowItem:I2']
  })
