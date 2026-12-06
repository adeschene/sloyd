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

## Results

Production `af1e4e25` against the branch tip `1c285eef` (fu 949, 950), 2026-12-06. Trees were `git archive` copies outside the repo. Pass rule: 0 `FEWER`, 0 `JOINED-ALL-TODAY-CHANGED`, 0 planned → refused, 0 faults, 0 strays, 0 throws. It holds in every run below.

**953 harness** (`scan.sh`, typed 2 rows unless noted; the probe counts joints and skips, so it can see a join-count change but not skip wording). Every run: 0 fewer, 0 planned → refused, 0 BAD (faults or strays), 0 throws.

| run | rows | equal | more | word-only | fewer | planned → refused |
|---|---|---|---|---|---|---|
| four | 4320 | 4320 | 0 | 0 | 0 | 0 |
| fb | 4320 | 4320 | 0 | 0 | 0 | 0 |
| sides | 7056 | 7056 | 0 | 0 | 0 | 0 |
| again | 4320 | 4320 | 0 | 0 | 0 | 0 |
| sidesr1 (Rows 1) | 7056 | 7056 | 0 | 0 | 0 | 0 |
| defs | 3200 | 2996 (+204 both refused) | 0 | 0 | 0 | 0 |
| part | 1792 | 1792 | 0 | 0 | 0 | 0 |
| defsr1 (Rows 1) | 3200 | 2912 (+288 both refused) | 0 | 0 | 0 | 0 |
| mixed | 8640 | 8640 | 0 | 0 | 0 | 0 |
| four, `PROBE_ROWS=1` | 4320 | 4320 | 0 | 0 | 0 | 0 |
| four, `PROBE_ROWS=auto` | 4320 | 4320 | 0 | 0 | 0 | 0 |
| again, `PROBE_ROWS=1` | 4320 | 4320 | 0 | 0 | 0 | 0 |
| again, `PROBE_ROWS=auto` | 4320 | 4320 | 0 | 0 | 0 | 0 |

These layouts are typed-2-row or mixed-thickness tables whose single-row corners the branch does not change, so equal is expected.

**949 matrix** (`matrix.probe.ts.txt`, Rows 1 and Auto, T 1/4" and Auto, 1260 layouts; the probe records skip text). 0 fewer, 0 planned → refused, 0 faults, 0 strays, 0 throws.

| run | rows | equal | more | word-only | fewer | planned → refused |
|---|---|---|---|---|---|---|
| matrix | 1260 | 960 | 236 | 64 | 0 | 0 |
| matrix, `AGAIN=1` | 1260 | 960 | 236 | 64 | 0 | 0 |

- The 236 "more" rows are skip → join and split into 4 classes: tables Rows 1 and Auto, 4 → 8 joints, 46 each; posts Rows 1 and Auto, 1 → 2 joints, 72 each. With `AGAIN=1` every one of them has an Again count at or above production's (236 `ag-more`, 0 changed otherwise).
- Examples: `table r1 T0.25 leg1 ap0.5 w2.5 c` (4 → 8; production skipped all four "would meet the Front apron – Front left leg joint's mortise" and so on; the branch skips none); `table r1 T0.25 leg1 ap0.5 w3 c` and `w4 c` (4 → 8); the posts class, 1 → 2.
- The 64 word-only rows have the same joint count, the same number of skips, and the same set of mortise `long`s and `depth`s. They fall into 2 wording classes, and both were read: tables (28 rows) and posts (36 rows). Production says "would meet the X joint's mortise"; the branch says "its loose tenons would meet the X joint's mortise ..." (the no-room wording). A script confirmed each row's `long` and `depth` sets are equal (0 `WORDONLY-GEOM-DIFF`).

**949 table-diff** (`table-diff.probe.ts.txt`, production's planner as `looseTenonPlan0.ts` in the branch tree; legs 1"–3", independent front/back and side thicknesses, aprons 2"–6", Rows Auto, 1, 2; 4008 layouts): 130 layouts differ (4008 − 130 equal); 0 `FEWER`, 0 `JOINED-ALL-TODAY-CHANGED`, 0 throws.
- 84 are 4 → 8 (skip → join).
- 46 are 4 → 4. A variant of the probe compared the mortises alone: all 46 are identical, so they are a skip-word change (production "would meet the Front – FL joint's mortise"; branch "its loose tenons would meet ... and the joint isn't long enough to offset them clear (try a thinner tenon)").
- A second check on the 84 "more" rows: the mortise sets differ in all 84 (4 skipped joints now planned).

### Head-on, widened (final review)

`posts.probe.ts.txt` (a vitest file; production's planner as `looseTenonPlan0.ts` beside `looseTenonPlan.ts`; run with `OUT=<path> npx vitest run <the probe>`). Posts 5/8"–2", the left and right shelves independently 1/2"–2", widths 2"–11-1/4", Rows Auto, 1 and 2, each as one action and in sequence (clause (b)): 4,500 layouts against production's planner. 0 FEWER, 0 JOINED-ALL-TODAY-CHANGED, 0 throws, 0 faults.
- 942 layouts differ in the full record (`OUT` of the probe as written); 3,558 are equal. 572 gain joints by the mortise-only signature (the second run, which ignores skip text): 216 are 0 → 1, 42 are 0 → 1 with doubling, 252 are 1 → 2, 62 are 1 → 2 with doubling. The other 370 differing layouts (230 0 → 0, 112 1 → 1, 28 1 → 1 with doubling) are skip-word only.
- The counts were re-derived from the two saved outputs (942 and 572 rows) by a script and agree with the reviewer's.
