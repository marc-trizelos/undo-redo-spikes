export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
export type JsonObject = { [key: string]: Json }

/** Every document a change touches, keyed `Type:id` like Apollo's normalized cache. */
export type State = Record<string, JsonObject>

export interface Engine<D> {
  name: string
  diff(before: State, after: State): D
  invert(diff: D): D
  /** Collapses consecutive diffs, oldest first, into one. */
  combine(diffs: D[]): D
  /** Returns a new state; `state` is not mutated. */
  apply(state: State, diff: D): State
}
