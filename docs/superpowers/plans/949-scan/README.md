# fu 949 / 950 scan harness (2026-12-06)

Two probes, each run as `src/document/zz*.test.ts` inside a `git archive <rev>` copy outside the repo (`node_modules` symlinked):

- `matrix.probe.ts.txt` — the spec's matrix (plumb tables: legs 1"–2", aprons 1/2"–1-1/4" × 2"–6", centred/flush; head-on posts
  5/8"–1-1/4", shelves 1/2"–3/4" × 2"–11-1/4"; Rows 1 and Auto; T 1/4" and Auto). Writes JSONL to `$OUT` (`j`, `sk`, `ff`, `rec`,
  `stray`, `longs`, `depths`). Run on two trees and compare by `k`. `AGAIN=1` adds an Again re-plan count (`ag`).
- `table-diff.probe.ts.txt` — the builder check's mixed-thickness tables (legs 1"–3", front/back `tx` and sides `tz` 1/2"–2"
  independently, so Auto DOUBLES; aprons 2"–6"; Rows Auto, 1, 2; 4,008 layouts). Needs master's planner beside the branch's as
  `src/document/looseTenonPlan0.ts` (copy master's `looseTenonPlan.ts` there). Writes to `$OUT` only the layouts whose plan differs,
  flagged `FEWER` or `JOINED-ALL-TODAY-CHANGED`.

Spike results (gates 1 and 2 only, no gate 1b): see the spec's "Why" and "Builder check".
