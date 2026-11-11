# Doubled Biscuits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Biscuit the miters and Biscuit the joints can cut two rows of biscuits side by side across thick stock (a `Rows` field: Auto / 1 / 2), Biscuit again keeps a joint's rows, the planners' pairing assertions check partners rather than counts, and the fu 861 copy is applied.

**Architecture:** No schema change: a doubled joint is ordinary biscuit slots at two insets. The across step of both planners (`biscuits.ts` `across`/`layoutOf` for miters, `buttLayout` for butt joints) gains a two-row branch that chooses ONE fence distance `c` from each edge of the shared span, from an interval of linear constraints, on the grid; the run, stations and count are shared by both rows. Pure helpers for the row rule live in a new `biscuitRows.ts`.

**Tech Stack:** TypeScript, React, Zustand, Vitest. `npm test` (Vitest), `npm run build` (the typecheck gate).

**Spec:** `docs/superpowers/specs/2026-11-11-sloyd-doubled-biscuits-design.md` (approved 2026-11-11). Read it whole, then `CLAUDE.md` invs 68 and 70 and their full text in `docs/invariants.md`.

## Global Constraints

- Branch `doubled-biscuits` off `master`; merge locally with `git merge --no-ff`, no pull request (CLAUDE.md working agreements).
- No schema change: `CURRENT_VERSION` stays 44; nothing new is stored on a slot, a part or the document.
- A document with no doubled joint is byte for byte as before; typed Rows `1` is today's planner byte for byte (the single row's `across`, slide R9/R13, exact butt centring BB C4).
- Constants (spec §3, §4, C1, C3): `ROW_WEB` = 1/8" imperial, 3 mm metric; `THICK_ROWS` = 1 1/2" imperial, 38 mm metric; the grid is `rules.per` (1/16", 1 mm); the wall is `rules.wall` (`AUTO_IMPERIAL` / `AUTO_METRIC`).
- Two rows share one size, one run, one set of stations and one count `N` per row (`2N` slots per side per joint).
- Every slot is confirmed by the ONE decider (`miterSlotFaults` via `confirmSlots`; `biscuitSlotFaults` in the butt loop). No fault rule, exemption or PROHIBITION is widened (invs 68, 70).
- Planners stay numbers-only; every sentence lives in `biscuitText.ts` (no `→ units` edge in `biscuits.ts` or `biscuitRows.ts`).
- Every test that a bound or ordering justifies is MUTATED once (CLAUDE.md: "Mutate the test"); expected numbers are worked by hand in the test, never read off the planner (inv 23).
- Copy strings are exactly as in spec §8 (drafts the user approved with the spec).

## Review Focus

1. **Stock exactly 1 1/2" (38 mm) thick on Rows Auto** — doubled (the threshold is inclusive, within 1e-9). Test in Task 3 and Task 4.
2. **A doubled joint through a mirrored instance, a Shape's users or a definition's copies** — the stored slots are `'min'`-flagged and equal to the unmirrored plan's, one storage target per group. Test in Task 3 and Task 4.
3. **A rectangular cut (a rabbet) near one row's run end only** — both rows take the larger stop, so their stations stay equal. Test in Task 3.
4. **Biscuit again on Rows Auto after the stock was made too thin for two rows** — the miter selection refuses whole; the butt joint is skipped and keeps its old slots, named. Test in Task 5.
5. **A metric document** — `c` on whole mm, `THICK_ROWS` 38 mm, `ROW_WEB` 3 mm, and the too-thin need is 15 mm for #20. Test in Task 2 and Task 3.

---

### Task 1: Pairing assertions check partners, not counts (C9)

**Files:**
- Modify: `src/document/splines.ts` (`confirmSlots`, `finishSlotPlan`, `PlannedEnd`)
- Modify: `src/document/biscuits.ts` (`buttBiscuitPlan`'s assertion block)
- Test: `src/document/biscuits.pairAssert.test.ts` (new)

**Interfaces:**
- Produces: `PlannedEnd` gains `rows?: number[]` — parallel to `slots`, each slot's row index (absent = every slot row 0). `finishSlotPlan`'s signature is unchanged. Later tasks set `rows` when they plan two rows.
- Produces: the butt planner's per-slot entry `{ s, p, size, k, joint }` gains `row: 0 | 1`.

The rule both assertions now enforce: every planned slot on side A (index `k` along the run, row `r`) is in a recognised pair whose OTHER slot is the slot planned on side B at the same `k` and `r`. Resolve "which recognised slot is which planned slot" by WORLD MOUTH CENTRE within `TOUCH` (not by position in a list): `oneTargetPerGroup` rewrites a group member's slots into canonical stored order with the first member's ids, so list positions do not survive it. A mismatch throws the existing message (`<who>: <a> and <b> are not a <what>` / `buttBiscuitPlan: … are not a biscuit joint`). Keep the existing count check (it is also the BB-R29 face-pair guard).

- [ ] **Step 1: Write the failing tests** — mock `biscuitJoints` (the `biscuits.finishAssert.test.ts` pattern, `vi.mock('./splines', …)`) to ROTATE the partners within each joint's pairs (`sb` of pair `i` becomes `sb` of pair `(i + 1) % n`), so totals are unchanged:
  - `'miter: a recogniser that pairs slot k with its neighbour's partner (same total) makes biscuitPlan throw'` — `biscuitPlan(docOf(frame(4)), ['L','R','T','B'], { size: null, count: 2 })` → `toThrow(/biscuitPlan: .* are not a biscuit joint/)`.
  - `'butt: the same rotation makes buttBiscuitPlan throw'` — the 36" carcase of `biscuits.butt.test.ts` with Count 3 → `toThrow(/buttBiscuitPlan: .* are not a biscuit joint/)`.
  - In a second file section without the mock (a separate test file is fine: `biscuits.pairAssert.ok.test.ts`): Spline the miters, Key the miters and Biscuit the miters on `frame(4)` still plan (the shared assertion did not get stricter than the truth).
- [ ] **Step 2: Run** `npx vitest run src/document/biscuits.pairAssert` — expected: the two mocked tests FAIL (no throw).
- [ ] **Step 3: Implement** the partner check in `finishSlotPlan` (from `planned`'s `PlannedEnd`s of each corner: A's end and B's end, slot `k` ↔ slot `k`, row from `rows`) and in `buttBiscuitPlan`'s assertion (entries of the same `joint`, `k` and `row`). World mouth centres: `worldSlot` / `faceWorldSlots` already compute mouths in `splines.ts`; reuse their helpers rather than a new world transform.
- [ ] **Step 4: Run** `npx vitest run src/document/biscuits src/document/splines src/document/keyedMiters src/document/dowelledMiters` — expected: all PASS. Mutate: replace the partner check with `true` → the two mocked tests fail; restore.
- [ ] **Step 5: Commit** `feat(fu 833, 851): slot planners assert each slot's partner, not a count (C9)`.

### Task 2: The row rule (`biscuitRows.ts`)

**Files:**
- Create: `src/document/biscuitRows.ts`
- Test: `src/document/biscuitRows.test.ts`

**Interfaces:**
- Produces:
  - `export type RowsField = 1 | 2 | null` (`null` is Auto).
  - `export function rowConsts(units: SloydDocument['units']): { web: number; thick: number }` — `{ web: 1/8, thick: 1.5 }` imperial; `{ web: 3/25.4, thick: 38/25.4 }` metric.
  - `export function rowDistance(lo: number, hi: number, w: number, per: number): number | null` — the grid step `m/per` inside `[lo − 1e-9, hi + 1e-9]` nearest `w/3`, the LOWER on a tie; `null` when no step lies in the interval.
  - `export function webBound(w: number, short: number, web: number): number` — `(w − short − web) / 2` (the upper bound on `c`, spec §3 constraint 2).
  - `export function twoRowNeed(short: number, wall: number, web: number, per: number): number` — the least width that fits (spec §8.5): `c* = ceil((short/2 + wall)·per − 1e-9)/per`, then `2c* + short + web`, NOT rounded (the sentence rounds).
  - `export function rowsKept(acrossPlaces: readonly number[]): 1 | 2` — `2` when the values hold two or more distinct places (to 1e-9), else `1` (spec C5).

- [ ] **Step 1: Write the failing tests** (every number worked by hand in a comment):
  - `rowDistance(0.141, 0.734, 1.75, 16)` → `9/16` (`w/3` = 0.5833; 9/16 is 0.0208 away, 10/16 is 0.0417).
  - `rowDistance(0.651, 0.743, 1.768, 16)` → `11/16` (the case-miter interval; the nearest step to `w/3` = 0.589 is 9/16, outside it).
  - `rowDistance(0.141, 0.234, 0.75, 16)` → `3/16` (the 3/4" joint, web-bound).
  - `rowDistance(0.2, 0.24, 1, 16)` → `null` (no step in [0.2, 0.24]: 3/16 = 0.1875, 4/16 = 0.25).
  - A tie: `rowDistance(0, 1, 3 * (1.5/16), 16)` → `1/16` (w/3 = 1.5/16, steps 1/16 and 2/16 equally near: the lower).
  - `twoRowNeed(4/25.4, 1/16, 1/8, 16)` → `0.65748…` (`toBeCloseTo(0.6575, 4)`), and metric `twoRowNeed(4/25.4, 2/25.4, 3/25.4, 25.4) * 25.4` → `15` (`toBeCloseTo(15, 9)`).
  - `webBound(1.75, 4/25.4, 1/8)` → `0.73376…` (`toBeCloseTo(0.7338, 4)`).
  - `rowsKept([0.3, 0.3, 0.3])` → `1`; `rowsKept([0.3, 1.2, 0.3, 1.2])` → `2`; `rowsKept([0.3, 0.3 + 1e-12])` → `1`.
- [ ] **Step 2: Run** `npx vitest run src/document/biscuitRows` — expected: FAIL (module not found).
- [ ] **Step 3: Implement** the five exports. Imports: `SloydDocument` type only (no `units`, no document code).
- [ ] **Step 4: Run** — expected PASS. Mutate the tie rule (upper on a tie) and the `1e-9` widening → a test fails each time; restore.
- [ ] **Step 5: Commit** `feat(fu 833, 851): the two-row rule (biscuitRows.ts)`.

### Task 3: Two rows in Biscuit the joints (fu 851)

**Files:**
- Modify: `src/document/biscuits.ts` (`BiscuitFields`, `ButtPlan`, `buttLayout`, `buttBiscuitPlan`)
- Modify: `src/document/biscuitText.ts` (`buttTooThinRows`, `buttBiscuitedNote`)
- Modify: `src/store/store.ts` (`biscuitButts`, `biscuitButtsAgain`: pass `plan.doubled` to the note)
- Test: `src/document/biscuits.buttRows.test.ts` (new)

**Interfaces:**
- Consumes: Task 2's `RowsField`, `rowConsts`, `rowDistance`, `webBound`, `twoRowNeed`; Task 1's `row` on the butt entry.
- Produces:
  - `BiscuitFields` becomes `{ size: BiscuitSize | null; count: number | null; rows?: RowsField }` (absent ≡ `null`, Auto).
  - `ButtPlan` gains `doubled: number` (how many of `joints` got two rows).
  - `buttTooThinRows(size: BiscuitSize, need: number, units: Units): string` → `` `the joint is too thin for 2 rows of ${biscuitSizeLabel(size)} biscuits (needs ${formatLength(ceilToTick(need, units), units)})` ``; the planner passes `ceilToGrid(twoRowNeed(...), doc.units)`.
  - `buttBiscuitedNote(joints, sizes, skipped, doubled = 0)`: the head gains ` in 2 rows` when `doubled === joints > 0`, or `, ${doubled} in 2 rows` when `0 < doubled < joints`, before the full stop: `Biscuited 6 joints in 2 rows.`, `Biscuited 6 joints, 2 in 2 rows.`; with sizes: `Biscuited 6 joints with #20 and #10 biscuits, 2 in 2 rows.`

The layout: `buttLayout(doc, j, size, rows: 1 | 2)`. `rows === 1`: today's body, untouched. `rows === 2`: `w = q1 − q0` of side 0; `lo = short/2 + wall`, `hi = webBound(w, short, web)`; `c = rowDistance(lo, hi, w, per)`; null → `{ why: buttTooThinRows(...) }`. Each side's two insets: `q0 + c − short/2` and `q1 − c − short/2` (side 1 by the same rule on its own `q`; the contact rectangle is shared, so the two sides agree in the world). Stops: run `cutStops` + `autoStopNeed` per row, take the larger at each end. `y0` becomes per side per row; the slot loop writes both rows at every station (`row` 0 then 1). The thin-part check (`buttPartTooThin`) runs first, as now.

Rows in the size loop (`buttBiscuitPlan` step 3): `rowsWanted = f.rows ?? null`; for each size `z` (typed, or `AUTO_BISCUIT_SIZES`):
- typed `2`: try two rows; a miss records the reason and the loop goes to the next size on Size Auto (C10);
- Auto: if `w ≥ thick − 1e-9` try two rows, keep them if they fit, else one row; else one row (C4: never move to a smaller size for two rows);
- typed `1`: one row.

- [ ] **Step 1: Write the failing tests** (the glue-up fixture: two boards 36" × 6" × 1 3/4", flat, edge to edge along Z; build it beside the carcase fixture in the new file):
  - `'Auto on a 1 3/4" glue-up: two rows of #20 at c = 9/16" from each face, the same stations, 2N pairs, 2N biscuits'` — per side, the fresh slots' across centres are `{9/16, 1 3/4 − 9/16}` exactly; stations per row equal; `sound(doc, p)` (copy the helper); `hardwareTotals` `Biscuit joints` = `2 * N` where `N` = the slots on one side / 2; `p.doubled === 1`.
  - `'Rows 1 on the same glue-up is byte for byte today's plan'` — `JSON.stringify` of `applyButtBiscuits(doc, plan({...AUTO, rows: 1}))` equals the same with `rows` omitted on a 1 1/4" glue-up (not thick), and equals today's single-row expectation on the 1 3/4" one (one row, centred exactly at 7/8").
  - `'exactly 1 1/2" doubles on Auto; 1 7/16" does not'` (Review Focus 1).
  - `'a 1" joint: Auto one row; typed 2 fits, c = 5/16"'` (`w/3` = 0.333; 5/16 and 6/16 → 5/16 nearer); `'a 3/4" joint typed 2: c = 3/16" (web-bound, webBound = 0.2338)'`; `'a 5/8" joint typed 2: skipped, the joint is too thin for 2 rows of #20 biscuits (needs 11/16")'`.
  - `'typed 2 with Size Auto on a 5/8" joint: skipped, naming #0, the smallest tried'` — every standard size has the same 4 mm kerf,
    so the two-row width need is the same for all three and stepping down cannot help a butt joint (C10 bites only on miters, Task 4).
  - `'a rabbet near one row's end only: both rows take the larger stop'` (Review Focus 3) — the stations of both rows equal, and the first station clears the rabbet for both.
  - `'a mirrored instance / a Shape's two users'` (Review Focus 2) — the `biscuits.butt.test.ts` C13 pattern with the 1 3/4" glue-up: stored slots `'min'`-flagged and equal to the unmirrored plan's.
  - `'metric: a 45 mm glue-up: c = 15 mm (nearest 1 mm to 15 inside [4, 19]); a 14 mm joint typed 2 skips needing 15 mm'` (Review Focus 5).
  - `'the note'` — `buttBiscuitedNote(6, ['20'], [], 6)` → `'Biscuited 6 joints in 2 rows.'`; `(6, ['20'], [], 2)` → `'Biscuited 6 joints, 2 in 2 rows.'`; `(6, ['20','10'], [], 2)` → `'Biscuited 6 joints with #20 and #10 biscuits, 2 in 2 rows.'`; `(6, ['20'], [])` unchanged.
  - Cut list (spec §5.2): the glue-up's cut list prints two face-slot lines per side, each `…, 9/16" from the thickness min side` / `… max side` (read `faceBiscuitCutLine`'s output through `cutlist.ts` as `cutlist.faceBiscuits.test.ts` does).
- [ ] **Step 2: Run** `npx vitest run src/document/biscuits.buttRows` — expected FAIL.
- [ ] **Step 3: Implement** per the Interfaces above, and pass `plan.doubled` in the two store actions' notes.
- [ ] **Step 4: Run** `npx vitest run src/document src/store` — expected: the new file PASSES. Any EXISTING test on butt stock ≥ 1 1/2" that now sees two rows on Auto: if the test is about something else, add `rows: 1` to its fields; if it asserts Auto's choice, update the expectation and name it in the commit body (spec §7). Never loosen an assertion. Mutate: `thick` → `thick + 1/16` (Review Focus 1 test fails), drop the larger-stop rule (Review Focus 3 test fails), `ROW_WEB` → 0 (the 3/4" test fails); restore each.
- [ ] **Step 5: Run** `npm run build` — expected: success.
- [ ] **Step 6: Commit** `feat(fu 851): two rows of face biscuits across thick stock`.

### Task 4: Two rows in Biscuit the miters (fu 833), and the miter note names its size

**Files:**
- Modify: `src/document/biscuits.ts` (`across` → factor its `band` and `y0At`; `layoutOf`; `biscuitPlan`; `BiscuitPlan`)
- Modify: `src/document/biscuitText.ts` (`biscuitNoRoomRows`, `biscuitedNote`)
- Modify: `src/store/store.ts` (`biscuitMiters`, `biscuitMitersAgain` return `size` and `rows`)
- Modify: `src/panels/BiscuitMiters.tsx` (the note call only; the field comes in Task 6)
- Test: `src/document/biscuits.miterRows.test.ts` (new)

**Interfaces:**
- Consumes: Tasks 1–2; `RowsField` on `BiscuitFields` (Task 3).
- Produces:
  - `BiscuitPlan` gains `rows: 1 | 2 | null` (`null` when the corners differ) and keeps `size`.
  - The store's `biscuitMiters` / `biscuitMitersAgain` return `{ corners, perCorner, size, rows }`.
  - `biscuitNoRoomRows(a: string, b: string, size: BiscuitSize): string` → `` `The miter between ${a} and ${b} has no room for 2 rows of ${biscuitSizeLabel(size)} biscuits.` ``
  - `biscuitedNote(corners: number, perCorner: number | null, size: BiscuitSize, rows: 1 | 2 | null): string` → `Biscuited 4 corners, 3 #20 biscuits each` (rows 1), `Biscuited 4 corners, 2 rows of 3 #20 biscuits each` (rows 2), `Biscuited 4 corners with #20 biscuits` (perCorner or rows null); singulars as today (`1 corner`, `1 #20 biscuit each`, `2 rows of 1 #20 biscuit each`).

The across rule for two rows (spec §3): factor `across`'s inner `band(depthWall)` and `y0At(k, δ)` into module functions `acrossBand(doc, c, size): [number, number]` (the interval of slides δ a SINGLE slot may take) and `acrossY0(c, size, k, δ)`. `across` (one row) then calls them, its result unchanged byte for byte. Two rows: `w = A.q[1] − A.q[0]`, row offsets `δ = ∓(w/2 − c)`; the row-"−" slot needs `−(w/2 − c) ∈ [lo, hi]`, the row-"+" slot `(w/2 − c) ∈ [lo, hi]`, so `c ∈ [w/2 + lo, w/2 + hi] ∩ [w/2 − hi, w/2 − lo]`, intersected with `c ≤ webBound(w, short, web)`; `c = rowDistance(...)`. No slide. Stops per row, the larger at each end (as Task 3). `PlannedEnd.rows` set (Task 1).

Thick (spec §4): on each side, the part's extent along its OTHER cross dimension — the one of `width`/`thickness` that the run axis `u` does not lie along — read through `axisDimensions`/the side's frame. Both sides ≥ `thick − 1e-9`.

Rows per corner, size one per action: for each size `z` (typed or Auto), lay out every corner at `z` with its rows (typed 2: two rows, else that size fails → next size on Size Auto, C10; Auto: two rows when thick and they fit, else one; typed 1: one). The first size that every corner fits is used. A typed-2 miss at the last size refuses with `biscuitNoRoomRows` for the first failing corner.

- [ ] **Step 1: Write the failing tests** (`splineFixtures.ts`' `stile`/`rail` for a flat frame and `boxParts` for a case miter; read how `biscuits.plan.test.ts` builds them):
  - `'a 1 1/2" thick flat frame on Auto: two rows, c from each thickness face = rowDistance on that span; every slot fault-free and paired (joinedFaultFree); 2N biscuits'` — work `c` by hand in the test from the frame's miter face span.
  - `'a 1 1/4" case miter typed 2, #20: c = 11/16" from each edge of the slope span (the long-point depth bound, interval [0.651, 0.743])'`.
  - `'a 3/4" case miter typed 2: refused, The miter between … has no room for 2 rows of #20 biscuits.'` — if #10/#0 would double it on Size Auto, use typed Size #20.
  - `'exactly 1 1/2" doubles on Auto; 1 7/16" does not'` (Review Focus 1).
  - `'typed 2 with Size Auto steps down sizes (C10)'` — a 1 1/8" case miter: #20's interval is empty (its long-point bound,
    about 0.651", above its web bound, about 0.654", with no 1/16" step between), #10's holds 9/16"; expect two rows of #10. Work both
    intervals by hand in the test from `depthLimit`'s formula; if the hand numbers land within 1e-3 of a grid step, move the thickness
    by 1/32" so the test does not ride a rounding edge.
  - `'a thick and a thin corner on Auto: one size, rows 2 and 1, plan.rows === null, the note says with #20 biscuits'`.
  - `'Rows 1 is byte for byte the single-row plan'` on the 1 1/2" frame (compare with a fixture copy of today's expected insets: centred, as `biscuits.plan.test.ts` expects).
  - `'a mirrored instance'` (Review Focus 2), the `biscuits.plan.test.ts` C13 pattern with two rows.
  - `'the note'` — the four `biscuitedNote` forms above exactly, including `with #20 biscuits`.
  - Cut list: two miter-slot lines per end, one per row, each with its across setting (`cutlist.biscuits.test.ts` pattern).
- [ ] **Step 2: Run** `npx vitest run src/document/biscuits.miterRows` — expected FAIL.
- [ ] **Step 3: Implement** per Interfaces; update the store returns and `BiscuitMiters.tsx`'s two `biscuitedNote` calls (`r.size`, `r.rows`).
- [ ] **Step 4: Run** `npx vitest run src/document src/store src/panels` — expected PASS; existing thick-stock tests handled as in Task 3 Step 4. Existing `biscuitedNote` expectations in panel tests change to name the size: update them (this is the approved copy change, fu 861 item 2). Mutate the long-point bound (drop `acrossBand`'s depth term for rows) → the case-miter test fails; restore.
- [ ] **Step 5: Run** `npm run build` — expected success.
- [ ] **Step 6: Commit** `feat(fu 833): two rows of biscuits across a thick miter; the note names the size (fu 861)`.

### Task 5: Biscuit again keeps rows

**Files:**
- Modify: `src/document/biscuits.ts` (`PlanScope`, `biscuitAgainPlan`, `buttAgainPlan`, and the two planners' rows read)
- Test: `src/document/biscuits.againRows.test.ts` (new)

**Interfaces:**
- Consumes: Task 2's `rowsKept`; Tasks 3–4's rows in the planners.
- Produces: `PlanScope` gains `rowsFor?: (sides: readonly string[]) => 1 | 2 | null`, taking precedence over `f.rows` (BA-R1's rule); Again passes it only when `f.rows` is `null`/absent.

Old rows (spec §4, C5): on a miter corner, side 0's biscuit slots at that end, their across place `dMin = insetFrom === 'max' ? V − inset − short : inset` (`V` = `slotFace(b, end)!.V`); on a butt joint, side 0's `faceSlotsInContact` slots, `dMin` from `acrossFrom`/`inset` with `V = b[acrossDim(slot)]`; `rowsKept` over those.

- [ ] **Step 1: Write the failing tests:**
  - butt: a 1 3/4" glue-up biscuited on Auto (two rows), then one board's length changed by 4"; Again on Auto: two rows, re-centred stations on the new run, `c` still 9/16".
  - butt: the same doubled joint, Again with `rows: 1`: one row, centred exactly.
  - butt: a single-row joint on 1 3/4" stock made by `rows: 1`; Again on Auto keeps ONE row (kept, not re-decided).
  - butt (Review Focus 4): the doubled glue-up whose boards are then made 5/8" thick; Again on Auto: skipped, reason ends ` — its old biscuits are kept`, the old slots still stored.
  - miter: a doubled 1 1/2" frame, a rail's width changed so the corner is still found (or, if none keeps the corner, a typed Count change, as the Again spec's §7 allowed); Again on Auto: two rows.
  - miter (Review Focus 4): a doubled corner whose parts are made too thin for two rows: Again on Auto refuses whole with `biscuitNoRoomRows`.
- [ ] **Step 2: Run** `npx vitest run src/document/biscuits.againRows` — expected FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/document` — expected PASS (`biscuits.again.test.ts` unchanged). Mutate `rowsKept` to always return 1 → the keep tests fail; restore.
- [ ] **Step 5: Commit** `feat(fu 833, 851): Biscuit again keeps a joint's rows`.

### Task 6: The panels (Rows field, the count that matches Remove)

**Files:**
- Modify: `src/panels/BiscuitMiters.tsx`, `src/panels/BiscuitJoints.tsx`
- Modify: `src/document/biscuitText.ts` (`BISCUIT_FIELD_ROWS`, `BISCUIT_ROWS_LABEL`)
- Test: `src/panels/BiscuitMiters.test.tsx`, `src/panels/BiscuitJoints.test.tsx`, `src/panels/BiscuitAgain.test.tsx`

**Interfaces:**
- Consumes: `RowsField`; the store actions (unchanged signatures; `f` carries `rows`).
- Produces: `BISCUIT_FIELD_ROWS = 'Rows'`; `BISCUIT_ROWS_LABEL: Record<'auto' | '1' | '2', string> = { auto: 'Auto', '1': '1', '2': '2' }`.

Each panel: a `Rows` select beside Size and Count (`field-grid-3`; if the class does not exist in the stylesheet, use a second row of the existing `field-grid-2` — the browser check judges it, spec §8.10), its state passed in `f` to the main button and to Biscuit again; a change clears notes (as Size). The count beside Biscuit again / Remove biscuits (fu 861 item 9) reads `removeBiscuitsPlan(doc, ids, kind)` (memoised on `doc` and `ids`): its `slots` when it is a plan, else today's selection-only count.

- [ ] **Step 1: Write the failing tests:**
  - Each panel renders a `Rows` select with options `Auto`, `1`, `2`; choosing `2` and pressing the main button calls the store with `rows: 2` (spy) — follow the existing Size select test.
  - `BiscuitAgain.test.tsx`: one part of a biscuited carcase selected (partner not selected): the count reads the slots Remove would take (both sides), and pressing Remove gives `Removed N biscuit slots.` with the SAME `N`.
- [ ] **Step 2: Run** `npx vitest run src/panels/Biscuit` — expected FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/panels` and `npm run build` — expected PASS / success.
- [ ] **Step 5: Commit** `feat(fu 833, 851, 861): the Rows field; the slot count matches Remove`.

### Task 7: The rest of the copy review (fu 861 items 6 and 8)

**Files:**
- Modify: `src/document/biscuits.ts` (`buttBiscuitPlan`'s Auto too-narrow tail)
- Modify: `src/document/biscuitText.ts` (`BUTT_PICK_SMALL` → `buttPickSmall`; doc-comment examples)
- Test: `src/document/biscuits.faceFrame.test.ts`

**Interfaces:**
- Produces: `buttPickSmall(fits: readonly BiscuitSize[]): string` — `[]` → `''`; `['FF']` → `' — an FF biscuit fits; pick it in Size'`; `['H9']` → `' — an H9 biscuit fits; pick it in Size'`; `['H9', 'FF']` → `' — H9 and FF biscuits fit; pick one in Size'`. `BUTT_PICK_SMALL` is removed.

On Auto, when a joint's last reason is too-narrow (`narrow`), the planner lays out `H9` then `FF` for that joint (`buttLayout` with one row, and the Auto Count fits once: `countFits(1, …)`), and appends `buttPickSmall(fitting)`.

- [ ] **Step 1: Write the failing tests** — update the `biscuits.faceFrame.test.ts` cases that expect ` — pick FF or H9 in Size`: a 2" face-frame rail on Auto (FF fits, H9 fits? work both by hand from the size table's chords) gets the matching tail; a carcase joint too narrow for #0 and for FF and H9 gets no tail; the four `buttPickSmall` forms exactly.
- [ ] **Step 2: Run** `npx vitest run src/document/biscuits.faceFrame` — expected FAIL.
- [ ] **Step 3: Implement**; add FF and H9 examples to `biscuitText.ts`'s doc comments that show only `#<size>` forms (comments only).
- [ ] **Step 4: Run** `npx vitest run src/document src/panels` and `npm run build` — expected PASS / success.
- [ ] **Step 5: Commit** `feat(fu 861): the too-narrow tail names only the sizes that fit`.

### Task 8: Docs, full suite, browser check, merge

**Files:**
- Modify: `docs/invariants.md` (invs 68, 70: the doubled-rows rule in FULL, spec §6), `CLAUDE.md` (the same, CONDENSED; the biscuits row of "Where things live" gains `biscuitRows.ts`; the test count), `docs/module-map.md` (`biscuitRows.ts`; `biscuits.ts`' entry), `docs/follow-ups.md` (833 and 851 closed; 861 closed: items applied; new entries per spec §10: a doubled cut-list line, three or staggered rows, Plans callouts for doubled biscuits, joined to 837/853; and anything the reviews defer), `docs/feature-gaps.md` (the miters row's biscuit residue), `docs/history.md` (the narrative)
- Create: `docs/browser-verification-doubled-biscuits.md`

- [ ] **Step 1: Run** `npm test` (twice if a timing guard fails, CLAUDE.md) and `npm run build` — expected: all pass; record the new test and file counts in CLAUDE.md's Commands line.
- [ ] **Step 2: Write the docs** above; commit `docs(fu 833, 851, 861): doubled biscuits`.
- [ ] **Step 3: Browser check** on the dev server in the user's Chrome (`localhost:5199`, claude-in-chrome; leave test projects in place; never clear the profile). Checks, each written into the verification doc with PASS/FAIL: (1) a 1 3/4" two-board glue-up, Biscuit the joints on Auto: two rows, by eye; (2) a 1 1/2" thick mitered frame on Auto: two rows; (3) Rows 1 and Rows 2 typed on a 1" glue-up; (4) the cut list's two lines per side; (5) the hardware count `2N`; (6) Biscuit again on a resized doubled joint; (7) Remove biscuits, the count beside it equals `Removed N`; (8) undo after each action restores one step; (9) the Rows field's place in each panel, by eye (the user's call).
- [ ] **Step 4: Merge** `git checkout master && git merge --no-ff doubled-biscuits`, run `npm test` and `npm run build` on the merged tree, delete the branch. Deploy waits for the user (`DEPLOYMENT.local.md`).
