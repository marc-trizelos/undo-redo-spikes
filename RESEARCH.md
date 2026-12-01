# Research: JSON diffing for undo/redo

Checked 2026-12-01. Two questions: which JSON diff/patch formats and libraries exist, and how Apollo's
InMemoryCache identifies and diffs objects.

## JSON diff/patch formats

| Format | Reversible | Combinable | Arrays | Checks target on apply |
|---|---|---|---|---|
| [RFC 6902 JSON Patch](https://www.rfc-editor.org/rfc/rfc6902) | no — `remove`/`replace` carry no old value | concat the op lists | by index | **yes** — `test` ops, whole patch atomic |
| [RFC 7396 Merge Patch](https://www.rfc-editor.org/rfc/rfc7396) | no | merge two patches | replaced whole | no |
| [jsondiffpatch delta](https://github.com/benjamine/jsondiffpatch/blob/master/docs/deltas.md) | **yes** — `reverse`, `unpatch` | no API | **by id** via `objectHash`, detects moves | no |
| [Immer patches](https://immerjs.github.io/immer/patches) | **yes** — `inversePatches` | concat | by index | explicitly none |

### Libraries (versions from npm, 2026-12-01)

| Library | Format | Reverse | Target check | Latest |
|---|---|---|---|---|
| [fast-json-patch](https://github.com/Starcounter-Jack/JSON-Patch) | RFC 6902 | `compare(a, b, true)` emits a `test` before each change; result returns `removed` | `test` ops + `validateOperation` | 3.1.2, 2026-11-21 |
| [rfc6902](https://github.com/chbrown/rfc6902) | RFC 6902 | no | per-op result | 5.5.0, 2026-11-18 |
| [jsondiffpatch](https://github.com/benjamine/jsondiffpatch) | own delta, can emit RFC 6902 | yes | no | 0.7.7, 2026-10-29, ESM-only |
| [immer](https://immerjs.github.io/immer/patches) / [mutative](https://github.com/unadlib/mutative) | Immer patches (recorded on a draft, no a/b diff) | yes | no | 11.2.14 / 2.0.2 |
| [microdiff](https://github.com/AsyncBanana/microdiff) | `{type, path, value, oldValue}` | by hand (has `oldValue`) | no apply at all | 1.6.0 |
| [json-joy](https://jsonjoy.com/specs) | RFC 6902 + extensions, JSON CRDT | CRDT history | extended predicates (unverified) | 18.30.0 |
| json-merge-patch, deep-diff, just-diff | — | — | — | stale (2021 / 2018 / 2023) |

Takeaways:
- Built-in reversal: only jsondiffpatch and Immer/Mutative. With RFC 6902 the inverse is built yourself — or
  computed as a second diff `compare(after, before)`.
- Refusing a stale target: only RFC 6902 `test` ops.
- Arrays matched by identity: only jsondiffpatch.
- Nobody compacts a history; RFC 6902 and Immer just concatenate.

### One change across several documents

No format covers it — every patch targets one JSON value, and RFC 6902's atomicity stops at that document.
Two workarounds:
1. **Virtual root** — load the touched documents into one tree, `{ "Type:id": doc, … }`, and diff that.
   Creating/deleting a document is `add`/`remove` at its key.
2. **Change envelope** — `{ entries: [{ collection, docId, patch, inverse }] }`, with explicit create/delete
   entries holding the whole old document.

Either way the database transaction makes it one unit, not the format.

## Apollo InMemoryCache

Source: [`src/cache/inmemory/`](https://github.com/apollographql/apollo-client/tree/main/src/cache/inmemory)
(4.3.8; same mechanics since 3.x). Docs: [overview](https://www.apollographql.com/docs/react/caching/overview),
[configuration](https://www.apollographql.com/docs/react/caching/cache-configuration),
[field behaviour](https://www.apollographql.com/docs/react/caching/cache-field-behavior),
[interaction](https://www.apollographql.com/docs/react/caching/cache-interaction),
[optimistic UI](https://www.apollographql.com/docs/react/performance/optimistic-ui).

- **Cache ID** — `defaultDataIdFromObject` (`helpers.ts`): `${__typename}:${id}`, falling back to `_id`;
  non-primitive ids are JSON-stringified. Per type `keyFields` overrides it. Without `__typename` + id the
  object is not normalized and stays embedded in its parent. It is the type plus the **id**, not a value hash.
- **Storage** — `EntityStore`: one flat map `dataId → StoreObject`; a nested entity is replaced by
  `{ __ref: "Type:id" }`. Field keys include serialized args (`posts({"first":10})`). Unreachable entities
  go only via `gc()`.
- **Writes** — `writeToStore` collects one incoming object per id, runs field `merge` policies, then
  `EntityStore.merge` deep-merges field by field and keeps the old reference where the value is deep-equal.
  **Arrays and id-less nested objects are replaced whole** unless a `merge` function says otherwise.
- **`cache.diff`** — not a change list: reads a query against the store and returns
  `{ result, complete, missing }`.
- **Change detection** — every read registers a dependency per `dataId#field`; a merge dirties only fields
  whose value changed; watches re-read only when a dependency is dirty and notify only if the result differs.
- **Optimistic updates** — a stack of `Layer`s over the root store, each holding only its own changed
  fields. `removeOptimistic(id)` drops the layer and replays the layers above it. Rollback by dropping a
  layer, not by applying an inverse.

## What the spikes take from this

Both spikes diff the same **virtual root keyed by `Type:id`** — Apollo's flat map — so a change that
touches a parent and its children is one diff without anything editor-specific.

- `field-level/` — RFC 6902 via fast-json-patch: `compare(a, b)` forward and `compare(b, a)`
  backward, generated at mutation time. Combine = concatenate. No `test` ops.
- `object-level/` — per `Type:id` the whole object `before` / `after` (`null` = absent). Invert = swap;
  combine = first `before` + last `after` per key. Apply writes `after`, no check.

## Spike results

Run: `nub scenarios.test.ts` (shared contract, both engines) and `nub probe.ts` (where they differ).
No refusal check — the concept's rule 9 ("a newer change builds on it") is not a value check, and with one
linear history an Undo always takes back the latest entry.

Both pass the same contract: forward diff = Redo, inverse = Undo, round-trip; a delete spanning three
documents undone as one unit with the same `_id`; three steps combined and jumped both ways; create+delete
combined to a no-op; a change to an untouched document survives the Undo.

What happens when a write outside the history changed a touched document in between:

| Probe | field-level | object-level |
|---|---|---|
| Undo a rename; other field of the same document changed | keeps the other change | **reverts it** (whole object written back) |
| Undo a delete; another item appended to the parent's array | keeps it | **drops it** |
| Undo a delete; another item inserted at the front | **corrupts the array** (`["I0","I2","I3","I3"]`, `I1` gone) | **drops it** |
| Size of the 3-document delete diff (JSON chars) | 477 | 335 |
| Size of a one-field rename diff | 148 | 120 |
| Create + delete combined | 2 ops each way, not compacted | `{}` |

Findings:
- Without a check, neither is safe against writes outside the history: object-level silently loses other
  fields of a touched document, field-level silently corrupts arrays (index paths).
- Both are safe if every write to the draft is a history step — then the state always equals the current
  entry's `after`. That makes open question 2 (automatic builder saves) the deciding one.
- Object-level: smaller, ~40 lines, no dependency, compacts on combine. Field-level: keeps unrelated fields,
  but arrays need id-matching (jsondiffpatch `objectHash`) or whole-array replacement.

## Real data

`real-data/` runs the same two engines on a real 57-node draft workflow, dumped from a local stack with
udo-tools `dump-flow-items.ts` into `real-data/data/` (customer data, git-ignored — dump your own to run it).
The actions simulate what the builder writes:

- **Delete screen #10** — the node is removed and every node with a transition to it is rewritten without
  those transitions (here `Start` #1: one, `DataRead` #2: three of four). Readers of its data keep their link.
- **Add a screen** — one new `StandardFlowScreen` document, next free `code`, `title: ''`.
- **Rename an input** — the `placeholder` of a `DefaultInput` inside screen #3's `components` slot.

Every touched document also gets a new `modified_at`, as a real update does.

Both engines pass: redo/undo per action, all three combined both ways, and the deleted node coming back with
its `_id` and every transition to it.

| Diff size (JSON chars; whole draft 47 526) | field-level | object-level |
|---|---|---|
| Delete screen #10 (3 documents) | 2 743 | 6 192 |
| Add a screen | 672 | 582 |
| Rename an input | 484 | 7 406 |

Findings:
- **On real documents object-level is the bigger one** — a screen with its children is several kB, and the
  rename stores it twice for one changed string (15×). The synthetic result (object-level smaller) was an
  artefact of tiny fixtures.
- **Server metadata ends up in the diff.** `modified_at` is replaced on every write, so an Undo would set it
  back to the old timestamp. `created`/`modified`/`created_at`/`modified_at` must be left out of the diff and
  stamped on apply.
- **Field-level paths are positional all the way down**: `/FlowItem:…/props/1/value/1/props/0/value`.
  `props` is a list of `{ property, value }` and children a list with `_id`s, so the path depends on order.
  Under one linear history that is safe; a path by `property` / child `_id` would read better and survive a
  reorder.
- **A delete rewrites its sources' transition arrays** — field-level stores it as index removals
  (`configTransitions/3`, `/2`, `/1`, highest first), object-level as both sources' whole documents.
- `configTransitions: null` is a valid "no transitions" — anything that rewrites transitions (the delete
  simulation here, a backend delete) must treat it like `[]`.

