# undo-redo-spikes

Two spikes for an undo/redo history built on JSON diffs. Every document a change touches is keyed `Type:id`
(like Apollo's normalized cache), so one change across several documents is one diff. Forward and backward
diffs are generated when the change is made: Redo applies forward, Undo applies backward.

- [`field-level/`](field-level/engine.ts) — RFC 6902 JSON Patch via fast-json-patch.
- [`object-level/`](object-level/engine.ts) — the whole object `before` / `after` per `Type:id`.

Research and results: [RESEARCH.md](RESEARCH.md).

## Examples

All start from [start-state.json](examples/start-state.json): a flow `F` with items `I1 → I2 → I3`.

| Change | field-level | object-level |
|---|---|---|
| Rename item `I1` | [rename](examples/field-level/rename.json) | [rename](examples/object-level/rename.json) |
| Create item `I4` | [create](examples/field-level/create.json) | [create](examples/object-level/create.json) |
| Delete `I2` — also changes the flow's `itemIds` and `I1.next` | [delete](examples/field-level/delete-across-three-documents.json) | [delete](examples/object-level/delete-across-three-documents.json) |
| Rename, delete, rename combined into one diff | [combined](examples/field-level/combined-rename-delete-rename.json) | [combined](examples/object-level/combined-rename-delete-rename.json) |

## Real data

[`real-data/`](real-data/actions.ts) runs both engines on a real 57-node draft workflow: delete a screen,
add a screen, rename a screen's input field. The dump is customer data and not in git; create your own with
udo-tools `dump-flow-items.ts --flow=<draft id> --out=real-data/data/flow-items.json`. Sizes and findings:
[RESEARCH.md → Real data](RESEARCH.md#real-data).

## Run

```sh
nub install
nub scenarios.test.ts   # shared tests, both engines
nub probe.ts            # where the two differ
nub examples.ts         # regenerate examples/
nub real-data/real-data.test.ts   # needs real-data/data/flow-items.json
nub real-data/examples.ts         # writes real-data/data/examples/, prints sizes
```
