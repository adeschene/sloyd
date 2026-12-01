# Doubled Loose Tenons (fu 902) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Loose tenon the joints can cut two symmetric rows of mortise pairs across a thick butt joint (a Rows field: Auto, 1, 2), with Again, the Plans key and the success note following.

**Architecture:** `looseTenonPlan` lays out one or two rows per joint (biscuits' `biscuitRows.ts` rule with an equal-wall-and-web target), falls back to one row on Auto, keeps one depth per doubled side, and orders each part's stored mortises canonically. Nothing new is stored; readers see more ordinary mortises.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-sloyd-doubled-loose-tenons-design.md` (approved 2026-12-01). Read it, and `CLAUDE.md` invs 67, 68, 71, before any task.

## Global Constraints

- No schema change; `CURRENT_VERSION` stays 47. A project with no doubled joint, and Rows `1`, are byte for byte today's output.
- `LooseFields.rows?: RowsField` is OPTIONAL (absent or `null` = Auto), so every existing `LooseFields` literal still compiles and plans as before on thin joints.
- Thick: contact short side `w ≥ rowConsts(units).thick` (1 1/2", 38 mm) to EPS. Web `rowConsts(units).web` (1/8", 3 mm). Wall `rules.wall` (1/8", 3 mm). Grid `rules.per` (16 / inch; 25.4 / inch metric).
- Sound: `T ≤ 2w/7 + EPS`. Auto two-row thickness: the largest of `rules.thicknesses` that is sound, else the smallest.
- Row distance `c`: `rowDistance(T/2 + wall, webBound(w, T, web), w, per, w/3 − T/6)`; row centres at `q0 + c` and `q1 − c`; rows labelled by WORLD place, `buttLayout`'s rule (`dot(s.v, A.v) < 0` flips).
- A Domino's thickness wins over a typed Thickness and `thicknessFor` (today's order).
- Typed Rows 2 (or Again's kept 2) never falls back: it skips. Auto never skips because it doubled.
- Expected numbers in tests are computed by hand from the spec's formulas (in a comment beside each), never read back from the planner (fu 155). Mutate each new test once to see it fail.
- Copy is exact as written in each task. `npm run build` (typecheck + lint) and `npm test` green at the end of every task.

## Review Focus

1. A contact exactly 1 1/2" (thick to EPS) doubles; 1 7/16" does not (Task 2 tests both).
2. A Domino picked while a stale typed Thickness sits in the fields: the Domino's thickness is used (Task 2).
3. A typed Count with two rows: Count is PER ROW, so `2N` mortises per side (Task 2).
4. Again on a single-row joint on THICK stock with Rows Auto keeps ONE row (kept rows, not re-decided) (Task 6).
5. One undo entry for a doubled plan, and Undo restores the part exactly (Task 5's store test).

---

### Task 1: `rowDistance` target argument

**Files:**
- Modify: `src/document/biscuitRows.ts` (`rowDistance`)
- Test: `src/document/biscuitRows.test.ts`

**Interfaces:**
- Produces: `rowDistance(lo: number, hi: number, w: number, per: number, target: number = w / 3): number | null` — the grid step in `[lo, hi]` nearest `target`, lower on a tie.

- [ ] **Step 1: Failing test** `rowDistance honours a target`: `rowDistance(5/16, 1/2, 1.5, 16, 1.5/3 - 0.375/6)` → `7/16`; `rowDistance(5/16, 1/2, 1.5, 16)` → `1/2` (default `w/3`, unchanged); `rowDistance(0.25, 0.1875, 0.75, 16, 0.2)` → `null`.
- [ ] **Step 2:** `npx vitest run src/document/biscuitRows.test.ts` — FAIL (target ignored: first case gives 1/2).
- [ ] **Step 3:** Add the parameter; update the doc comment (target default `w/3`, doubled biscuits; loose tenons pass equal wall and web).
- [ ] **Step 4:** Run the file and every biscuit suite (`npx vitest run src/document/biscuit`) — PASS unchanged.
- [ ] **Step 5:** Commit `feat(fu 902): rowDistance takes a target`.

### Task 2: Two rows in the planner (steps 2–6, inline Auto fallback, assertion)

**Files:**
- Modify: `src/document/looseTenonPlan.ts`, `src/document/looseTenonText.ts`, `src/document/mortises.ts`
- Modify (test-only): `src/document/looseTenonFixtures.ts`
- Test: create `src/document/looseTenons.doubled.test.ts`

**Interfaces:**
- Consumes: Task 1's `rowDistance` target; `rowConsts`, `webBound`, `twoRowNeed`, `RowsField` from `biscuitRows.ts`.
- Produces:
  - `LooseFields.rows?: RowsField`.
  - `looseTenonPlan(doc, ids, f, opts?)` with `opts.rowsFor?: (j: ButtJoint) => 1 | 2 | null` (null or absent = the field). A `rowsFor` answer of 1 or 2 behaves as TYPED (no fallback).
  - `LoosePlan.doubled: number` — live joints planned with two rows (0 for every plan today).
  - `Entry.row: 0 | 1` (internal).
  - `mortiseAcrossPlace(b: Board, m: Mortise): number` in `mortises.ts` — the mortise centre's across place from the min side of `positionAxisOf(m.face, m.along)`: `m.acrossFrom === 'max' ? b[dim] − m.inset : m.inset`.
  - `looseTooThinRows(t: number, need: number, units: Units): string` → `` `the joint is too thin for 2 rows of ${formatLength(t, units)} loose tenons (needs ${formatLength(ceilToTick(need, units), units)})` ``.
  - `dominoTooThinRows(size: DominoSize, need: number, units: Units): string` → `` `the joint is too thin for 2 rows of ${dominoName(size)} (needs ${…same need text…})` ``. `need` is `twoRowNeed(T, wall, web, per)` ceiled to the grid (the planner's `ceilGrid`), as `buttTooThinRows`.
  - Fixture `thickRail(o: { t: number; units?: Units; legFace?: 'x' | 'z' }): Board[]` — a 3" × 3" × 28" upright leg and a rail `t` thick, 4" wide, 20" long, its END butted square to the leg's face, contact `t` × 4" (across `t`, run 4"); metric callers pass mm via `mm()`.

- [ ] **Step 1: Failing tests** in `looseTenons.doubled.test.ts` (each with its hand derivation in a comment):
  - `Auto on a 1 1/2" rail: two rows of 3/8"` — `p.doubled === 1`; the rail's new mortises: 2 per station, all `short === 3/8`, across places (`mortiseAcrossPlace`) `{7/16, 1 1/16}` (c* = 0.5 − 0.0625); same `station` set in both rows; same depth on all; the leg's likewise, paired (`looseTenonJoints` returns 2N pairs).
  - `Auto on 1 3/4": two rows of 1/2" at 1/2"`.
  - `Auto on 1 1/2" exactly doubles; 1 7/16" plans one centred row of 3/8"` (`doubled === 0`, across place `1.4375/2`).
  - `a typed 1/2" Thickness on 1 1/2" stays one row` (2w/7 = 0.4286 < 0.5).
  - `Rows 2 on a 3/4" rail skips` with reason `looseTooThinRows(1/4, 7/8, IMPERIAL)` text `the joint is too thin for 2 rows of 1/4" loose tenons (needs 7/8")` (c = 1/4 → 2·1/4 + 1/4 + 1/8).
  - `Rows 2 with a typed 3/8" on 1" skips needing 1-1/8"`.
  - `Rows 1 on 1 1/2" is today's single row` — one row of 1/2" (`autoThickness`: largest ≤ w/3 = 0.5) centred at 3/4", `doubled === 0`; and every existing loose suite passes with `rows` absent (byte for byte).
  - `metric 38 mm: two rows of 10 mm at 11 mm` (2·38/7 = 10.86; c* = 12.667 − 1.667).
  - `Domino 8x40 on 38 mm doubles at 11 mm`; `Domino 10x50 on a 1 1/2" rail doubles at 7/16"`; `a stale typed Thickness 1/2" with Domino 8x40: thickness is 8 mm`.
  - `a typed Count 2 with two rows writes 4 mortises per side`.
  - `stops are shared`: a fixture cut that raises only one row's stop at one end raises BOTH rows' first station equally (the stations are identical sets).
  - `Auto falls back inline`: a rectangular cut on the rail's end that leaves row 0 no run (`looseInTheWay` or too short) but clears the centre: Auto → one centred row, `doubled === 0`; Rows 2 → the joint skipped with that reason.
  - `rowsFor 2 does not fall back` (same fixture, `opts.rowsFor = () => 2` → skipped).
- [ ] **Step 2:** `npx vitest run src/document/looseTenons.doubled.test.ts` — FAIL (`rows` ignored / `doubled` undefined).
- [ ] **Step 3: Implement.** Refactor steps 2–5 of the per-joint loop into a local `layoutJoint(j, rows: 1 | 2): Layout | { why: string }` (the single-row branch is today's code verbatim). Decide per joint: `typed = rowsFor(j) ?? f.rows ?? null`; Rows 1 → `layoutJoint(j, 1)`; typed 2 → `layoutJoint(j, 2)` (a `why` skips); Auto → when thick and the two-row `T` is sound, try 2, and on any `why` (or no `c`) use `layoutJoint(j, 1)`; else 1. The two-row branch: `T` per the Global Constraints, depth as today, each row's `cutStops`/`autoStopNeed` at its own `y0`, the LARGER at each end; Count/Width/stations once; push entries for both rows (`row` by world place). Step 10 matches B's entry by `k` AND `row`. `LoosePlan.doubled` counts live doubled joints (every return path, `0` where none). Add `mortiseAcrossPlace` and the two copy functions.
- [ ] **Step 4:** Run the new file, then `npx vitest run src/document/looseTenon src/document/looseAgain src/store/store.looseTenons` — all PASS (existing suites unchanged; update any `toEqual` on a whole `LoosePlan` to include `doubled: 0`).
- [ ] **Step 5:** `npm run build` clean. Commit `feat(fu 902): two rows of loose tenons in the planner`.

### Task 3: One depth per doubled side (C9) and the Auto re-run fallback for steps 7–8 (C10)

**Files:**
- Modify: `src/document/looseTenonPlan.ts`
- Modify (test-only): `src/document/looseTenonFixtures.ts`
- Test: `src/document/looseTenons.doubled.test.ts`

**Interfaces:**
- Consumes: Task 2's `layoutJoint`, `Entry.row`, the Auto/typed decision.
- Produces: no new exports. Internally the planner body becomes `planOnce(doc, ids, f, opts, single: ReadonlySet<string>)` (`single`: joint keys forced to one row) returning the plan plus the keys of AUTO-doubled joints skipped at step 7 or 8; `looseTenonPlan` loops, adding them to `single`, until none (each pass adds at least one key, so it terminates).
- Fixture `twoThickRails(t: number): Board[]` — `thickRail`'s leg with two `t`-thick rails into ADJACENT faces at the same height, their mortises meeting inside the leg.

- [ ] **Step 1: Failing tests:**
  - `corner: both rows of a side take one depth` — `twoThickRails(1.5)`, Auto: both joints doubled; on the leg, each joint's mortises share ONE `depth`, below the unshortened 1" + clearance; no `meets` fault (`mortiseFaults`).
  - `a step-8 fault on the outer row only falls back to one row` — a hand-placed mortise (or the fixture's existing feature) in the leg that row 0's planned mortise meets and the centred one clears: Auto → that joint one centred row, `doubled === 0`, no skip; Rows 2 → skipped with `looseFaultReason(...)`'s text.
  - `a doubled Auto joint the corner rule would skip falls back` — if the corner rule skips the later doubled joint in `twoThickRails` at some `t` the builder finds, that joint plans one row instead (record the `t` and why in the test's comment; if no `t` reaches it, say so in the comment and test the re-run with the step-8 fixture only).
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3: Implement.** In `corners()`, after the per-mortise `short` map: for each (joint, side) with any shortened entry, set every entry of that (joint, side) to the least shortened depth (C9); the `hMin`/still-meets checks read it. Then the `planOnce` loop (C10).
- [ ] **Step 4:** Run the doubled file and every loose-tenon suite — PASS.
- [ ] **Step 5:** Build; commit `feat(fu 902): one depth per doubled side; Auto falls back to one row`.

### Task 4: Stored order for mirrored copies (C11)

**Files:**
- Modify: `src/document/looseTenonPlan.ts`
- Test: `src/document/looseTenons.doubled.test.ts`

**Interfaces:**
- Consumes: `mortiseAcrossPlace` (Task 2), `storedMortiseForm`.
- Produces: none exported. Each part's fresh mortise list is ordered by (joint, `k`, then the STORED form's `mortiseAcrossPlace`, ascending) before `oneTargetPerGroup`, and written in that order. A single-row list keeps today's order exactly.

- [ ] **Step 1: Failing test** `a definition copy mirrored across, doubled, plans` — the existing mirrored-definition fixture from `looseTenons.plan.test.ts` rebuilt with a 1 1/2" rail and a copy mirrored across the across axis: plan is not a string (today it returns `looseLinkedDisagree`); both copies' written mortises agree. Plus `single-row mirrored copy unchanged` (the existing test's expectation, untouched).
- [ ] **Step 2:** Run — FAIL with the `looseLinkedDisagree` sentence.
- [ ] **Step 3:** Implement the ordering.
- [ ] **Step 4:** Run — PASS; loose suites PASS.
- [ ] **Step 5:** Build; commit `feat(fu 902): doubled rows store in each part's own across order`.

### Task 5: Success notes and the store

**Files:**
- Modify: `src/document/looseTenonText.ts`, `src/store/store.ts` (~3562, ~3577)
- Test: `src/document/looseTenonText.test.ts` (create if absent, else the file that tests `looseTenonedNote`), `src/store/store.looseTenons.test.ts`

**Interfaces:**
- Produces: `looseTenonedNote(joints, skipped, doubled = 0)`, `looseAgainNote(joints, skipped, doubled = 0)`.

- [ ] **Step 1: Failing tests (exact copy):**
  - `looseTenonedNote(4, [], 4)` → `Loose-tenoned 4 joints in 2 rows.`; `(4, [], 2)` → `Loose-tenoned 4 joints, 2 in 2 rows.`; `(1, [], 1)` → `Loose-tenoned 1 joint in 2 rows.`; `(4, [])` → today's `Loose-tenoned 4 joints.`
  - `looseAgainNote(4, [], 4)` → `Loose-tenoned 4 joints again in 2 rows.`; `(4, [], 2)` → `Loose-tenoned 4 joints again, 2 in 2 rows.`
  - Store: `looseTenonButts` on `thickRail(1.5)` returns `{ note: 'Loose-tenoned 1 joint in 2 rows.' }`, ONE undo entry, and `undo()` restores the boards exactly (`toEqual` the before document).
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement; the store passes `plan.doubled`.
- [ ] **Step 4:** Run — PASS.
- [ ] **Step 5:** Build; commit `feat(fu 902): the notes say 2 rows`.

### Task 6: Loose tenon again keeps rows (C4)

**Files:**
- Modify: `src/document/looseAgain.ts`
- Test: `src/document/looseAgain.test.ts`

**Interfaces:**
- Consumes: `rowsKept` (`biscuitRows.ts`), `mortiseAcrossPlace`, `opts.rowsFor`.
- Produces: `Job.rows: 1 | 2` = `rowsKept` over side A's old mortises' `mortiseAcrossPlace` (1 when side A has none). Passed as `rowsFor` only when `f.rows` is Auto (`null`/absent); a typed Rows goes through the field.

- [ ] **Step 1: Failing tests:** doubled `thickRail(1.5)` then Again (Auto) → still two rows, `doubled === 1`; Again with `rows: 1` → one centred row; a SINGLE-row joint on `thickRail(1.5)` (planned with `rows: 1`) then Again Auto → stays one row; a doubled joint whose rail is then made 1" thick → Again Auto skips with `looseTooThinRows` + `LOOSE_AGAIN_KEPT` and keeps the old mortises.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run looseAgain and loose suites — PASS.
- [ ] **Step 5:** Build; commit `feat(fu 902): Loose tenon again keeps a joint's rows`.

### Task 7: The Plans key names two rows (C5)

**Files:**
- Modify: `src/document/looseTenonText.ts` (`looseTenonKeyText`, `dominoKeyText`), `src/document/featureKeys.ts` (~285)
- Test: `src/document/featureKeys.test.ts`

**Interfaces:**
- Produces: `looseTenonKeyText(mortises, units, rows: 1 | 2 = 1)`, `dominoKeyText(mortises, rows: 1 | 2 = 1)`. With `rows === 2` and `n` members, per row `p = n/2`: `` `Loose tenon, 2 rows of ${p} ${p === 1 ? 'mortise' : 'mortises'} ${T} × ${W}, ${d} deep` `` and `` `${dominoName(size)}, 2 rows of ${p} ${p === 1 ? 'mortise' : 'mortises'}` ``. `featureKeys` passes `printedRows(m.map((x) => mortiseAcrossPlace(b, x.mortise!)))`.

- [ ] **Step 1: Failing tests:** the doubled `thickRail(1.5)` (count 2 per row) prints `Loose tenon, 2 rows of 2 mortises 3/8" × <W>, <d> deep` for the rail (W, d read from the stored mortise, the format under test is the words); a doubled Domino 8x40 prints `Domino 8 × 40, 2 rows of 2 mortises`; every existing single-row key test unchanged.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run featureKeys, slotJointKeys and Plans suites — PASS.
- [ ] **Step 5:** Build; commit `feat(fu 902): the Plans key names two rows`.

### Task 8: The Rows select in the panel

**Files:**
- Modify: `src/panels/LooseTenons.tsx`, `src/document/looseTenonText.ts`
- Test: `src/panels/LooseTenons.test.tsx`

**Interfaces:**
- Produces: `LOOSE_FIELD_ROWS` and `LOOSE_ROWS_LABEL` in `looseTenonText.ts`, re-exported from `biscuitText.ts`'s `BISCUIT_FIELD_ROWS` / `BISCUIT_ROWS_LABEL` (one home for the words). Initial `f` gains `rows: null`.

- [ ] **Step 1: Failing test:** the select labelled `Rows` sits after Count with options `Auto`, `1`, `2` (default Auto), shown for shop-made AND with a Domino picked; choosing `2` then pressing the button calls `looseTenonButts` with `rows: 2`; changing it clears a note.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement (biscuits' select markup, `BiscuitMiters.tsx` ~90).
- [ ] **Step 4:** Run — PASS.
- [ ] **Step 5:** Build; commit `feat(fu 902): the Rows field`.

### Task 9: Docs, full gate and the browser check

**Files:**
- Modify: `docs/invariants.md` (inv 71, FULL), `CLAUDE.md` (inv 71, CONDENSED: the spec §7 sentence), `docs/module-map.md` (`rowDistance`'s target; `mortiseAcrossPlace`), `docs/follow-ups.md` (fu 902 status BUILT; new residue entries numbered from 922 for anything found), `exports.allow.json` only if it must SHRINK
- Create: `docs/browser-verification-doubled-loose-tenons.md`

- [ ] **Step 1:** Write the doc changes. CLAUDE.md stays under ~60KB (`wc -c CLAUDE.md`).
- [ ] **Step 2:** `npm run build` clean; `npm test` all green (re-run timing guards quietly if they flake); record the counts.
- [ ] **Step 3:** Commit `docs(fu 902): inv 71's doubled rows, module map, follow-ups`.
- [ ] **Step 4:** Browser check on the dev server in the user's Chrome (port 5199 tunnel), on a NEW test project left in place: (1) 1 1/2" rail into a leg, Auto: two rows drawn as wood, Properties lists 2N mortises, the note says `in 2 rows`; (2) Rows 1: one centred row; (3) Rows 2 on a 3/4" rail: the skip names `needs 7/8"`; (4) Loose tenon again keeps two rows; (5) a Domino 8 × 40 joint on 1 1/2" doubles and Hardware counts 2N; (6) Plans key line `2 rows of`. Record PASS/FAIL per check in the verification file; no paid runs. Commit it.
