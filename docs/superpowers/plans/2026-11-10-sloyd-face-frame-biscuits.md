# Face-frame biscuits (FF, H9) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the FF and H9 biscuit sizes (each with its own blade and kerf) so 1 1/2"–2 1/4" face-frame rails can be biscuited, at schema 44.

**Architecture:** The ONE size table (`biscuitModel.ts`) gains a blade radius and kerf per row and two rows; Auto keeps walking the three standard sizes; both planners read a per-size stop allowance from one helper; every size label in the words goes through one helper. Schema 44 is a no-op step that exists for the refusal gate.

**Tech Stack:** TypeScript, Vitest, React (panels). `npm test` (no typecheck), `npm run build` (the typecheck gate).

**Spec:** `docs/superpowers/specs/2026-11-10-sloyd-face-frame-biscuits-design.md` — read it whole first, then `CLAUDE.md` invariants 55, 68, 70.

## Global Constraints

- New sizes: `BiscuitSize = '0' | '10' | '20' | 'H9' | 'FF'`. Rows (mm): H9 L 38, W 12, T 3, r 39, kerf 3, depth 6.5; FF L 30, W 13, T 4, r 25.4, kerf 4, depth 6.75. Standard rows gain r 50, kerf 4 and keep L/W/T/depth.
- `BISCUIT_SIZES = ['20', '10', '0', 'H9', 'FF']` (every valid size); `AUTO_BISCUIT_SIZES = ['20', '10', '0']` (Auto's order).
- Small-size stop allowance: imperial 1/16" (`AUTO_IMPERIAL.wall`), metric 1 mm; standard sizes keep `rules.allowance` exactly.
- Labels: `#0`, `#10`, `#20`, `FF`, `H9`; with article `a #0`, `a #10`, `a #20`, `an FF`, `an H9`.
- `CURRENT_VERSION` 44; the v43→v44 step adds nothing.
- G5: a project with no FF/H9 slot or marker is byte for byte as before (only `version`); every existing snapshot, identity pin and test passes UNEDITED except the ones this plan names.
- Tests first, a real RED shown; mutate every test that is justified by an ordering, a refusal or a "cannot exceed" (CLAUDE.md).
- A measured number that differs from the spec's expectation is reported as a finding, never silently changed in the test (CLAUDE.md working agreements).

## Review Focus

1. A 43 file with standard biscuits loads at 44 unchanged (only `version` moves on save) — Task 1's v44 test.
2. A typed FF on a mitered frame (Biscuit the miters) plans, and its slots pass the decider — Task 3.
3. A metric project: FF on a 38.1 mm rail fits; H9 on 50.8 mm fits — Task 3's metric case.
4. A project mixing #0 and FF slots: Hardware shows two lines (`#0 biscuits`, `FF biscuits`), each counting only its pairs, and a picked FF never pairs with a #0 slot — Task 3.
5. Auto on a mixed selection never puts FF or H9 anywhere — Task 3.

---

### Task 1: The size table and schema 44

**Files:**
- Modify: `src/document/types.ts` (`BiscuitSize`), `src/document/biscuitModel.ts`, `src/document/document.ts` (`CURRENT_VERSION`, the v44 doc comment beside v43's ~342–353), `docs/versioning.md` (the 43→44 row)
- Test: `src/document/biscuitModel.test.ts`, create `src/document/document.v44.test.ts`; `src/document/document.v43.test.ts` line `this build writes 43` becomes a check that a 43 file still loads (CURRENT_VERSION moves to the v44 file)

**Interfaces:**
- Produces: `BiscuitSize` with `'H9' | 'FF'`; `BISCUIT_SIZES`, `AUTO_BISCUIT_SIZES: readonly BiscuitSize[]`; `biscuitSpec(size)` (same return shape) using the row's `r` and kerf; `BLADE_RADIUS` unchanged (50 mm, for `BISCUIT_ARC_STEP` only; add the comment the spec §3 asks for).

- [ ] **Step 1: Write the failing tests** in `biscuitModel.test.ts`:
  - `the three standard rows, bit for bit` — `biscuitSpec('0')` `toEqual` `{ L: 1.8503937007874016, W: 0.5905511811023623, T: 0.15748031496062992, depth: 0.31496062992125984, long: 2.136166923818982, short: 0.15748031496062992 }`; `'10'` long `2.362204724409449`, depth `0.3937007874015748`, W `0.7480314960629921`, L `2.0866141732283467`; `'20'` long `2.586119752840296`, depth `0.48425196850393704`, W `0.9055118110236221`, L `2.204724409448819` (both with T and short `0.15748031496062992`). Recorded on the pre-change tree (2026-11-10); use `toBe` per field.
  - `H9 and FF rows` — H9: long `toBeCloseTo(43.116122274620196 / 25.4, 12)`, depth `6.5 / 25.4`, short `3 / 25.4`, L `38/25.4`; FF: long `toBeCloseTo(34.48695405512061 / 25.4, 12)`, depth `6.75/25.4`, short `4/25.4`.
  - Each new row: `biscuitMisfits({ biscuit, depth, short }, long)` is `false`, and `biscuitArcRadius(long, depth) * 25.4` is close to its r (39, 25.4) at 1e-9.
  - Replace `largest first` with: `BISCUIT_SIZES` equals `['20','10','0','H9','FF']`; `AUTO_BISCUIT_SIZES` equals `['20','10','0']`.
- In `document.v44.test.ts`: `this build writes 44`; a v43 doc with a `'0'` miter slot and a `'20'` face slot migrates to EXACTLY the same boards (`toEqual` and `JSON.stringify` of `boards`); FF and H9 miter slots, face slots and hardware markers (`biscuit: 'FF'`) round-trip at 44; `biscuit: 'ff'`, `'H 9'` still drop (copy `document.v43.test.ts`'s drop table style).

- [ ] **Step 2: Run** `npx vitest run src/document/biscuitModel.test.ts src/document/document.v44.test.ts` — FAIL (no H9/FF rows, version 43).

- [ ] **Step 3: Implement.** Table rows gain `r` and `k`; `long` computes `2 * Math.sqrt(2 * t.r * t.depth - t.depth * t.depth)` — for `r = 50` this is the same expression with the literal replaced by a field holding 50, so the doubles are identical (Step 1's pins prove it); `short = t.k / MM`. Bump `CURRENT_VERSION` to 44 and add the v44 doc comment (spec §4's harm, verbatim in substance). No migration code.

- [ ] **Step 4: Run** the two files plus `npx vitest run src/document` — PASS. Every existing snapshot unchanged. Then `npm run build` — clean (the `Record<BiscuitSize, …>` maps that fail to compile are Task 2's `BISCUIT_SIZE_LABEL`; if the build fails only there, add the two entries `'H9': 'H9', 'FF': 'FF'` in this task).

- [ ] **Step 5: Mutate**: change FF's `r` to 50 — the FF row test goes RED; revert. Commit `feat(fu 848): FF and H9 in the size table, schema 44`.

### Task 2: The labels

**Files:**
- Modify: `src/document/biscuitText.ts` (lines ~22, 98, 165, 192, 195, 234, 281, 285, 289, 297, 329; grep `#${` again after)
- Test: create `src/document/biscuitText.sizes.test.ts`

**Interfaces:**
- Consumes: Task 1's `BiscuitSize`.
- Produces: `biscuitSizeLabel(size: BiscuitSize): string` and `biscuitSizeWithArticle(size: BiscuitSize): string`, both exported from `biscuitText.ts`; `BISCUIT_SIZE_LABEL` extended (the panels read it).

- [ ] **Step 1: Write the failing test**: for each of the eleven sites, the FF form — e.g. `biscuitSlotNoun('FF')` → `FF biscuit slot`; `biscuitSlotKeyText('H9')` → `Biscuit slot H9`; `biscuitTypeName('FF')` → `FF biscuits`; `biscuitTooSmall('A','B','FF')` → `The miter between A and B is too small for an FF biscuit.`; `buttTooNarrow('H9', 2, 2.25, IMPERIAL)` → `the joint is 2" long, and an H9 biscuit needs 2-1/4"`; `buttPartTooThin`, `buttTooThin` with `an FF`; `biscuitTooShort(…, 2, 'FF')` → `… too short for 2 FF biscuits.`; `buttTooShortFor(1, 'H9')` → `too short for 1 H9 biscuit`; `buttBiscuitedNote` with sizes `['FF']`. Plus one assertion per site that the `'0'` form is byte for byte today's string (copy today's expected strings from the existing tests).
- [ ] **Step 2: Run** it — FAIL.
- [ ] **Step 3: Implement** the two helpers and route every site through them. `grep -n '#\${' src/document/biscuitText.ts src/panels/*.tsx` must return nothing that prints a size afterwards.
- [ ] **Step 4: Run** `npx vitest run src/document src/panels` — PASS with every existing test unedited.
- [ ] **Step 5: Commit** `feat(fu 848): one size label (FF, H9 without #)`.

### Task 3: The planners

**Files:**
- Modify: `src/document/splines.ts` (beside `AUTO_IMPERIAL` ~518: `allowanceFor`), `src/document/biscuits.ts` (Auto loops ~213 and ~531 → `AUTO_BISCUIT_SIZES`; the used-sizes ordering ~579 keeps `BISCUIT_SIZES`; stop sites ~173 and ~443; `ButtLayout`'s failure gains `narrow?: true`; the Auto tail)
- Modify: `src/document/biscuitText.ts` (`BUTT_PICK_SMALL` tail constant: ` — pick FF or H9 in Size`)
- Test: create `src/document/biscuits.faceFrame.test.ts`; edit ONLY `biscuits.butt.test.ts`'s `2": skipped, too narrow for a #0` expectations (lines ~158, ~160) to add the tail

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `allowanceFor(rules: AutoRules, size: BiscuitSize): number` — `rules.allowance` for `'0' | '10' | '20'`; for `'FF' | 'H9'`, `rules.wall` in an imperial rule set and `1 / 25.4` in a metric one (decide metric by `rules === AUTO_METRIC`, or add an explicit `small` field to `AutoRules` — builder's choice, one place).

- [ ] **Step 1: MEASURE first** (a scratch test, deleted after): with `butt.test.ts`'s `pair(w)` fixture (stile 1 1/2" × 3/4", rail on edge), run `buttBiscuitPlan` at `{ size: 'FF' }` and `{ size: 'H9' }` for w = 1.5, 2, 2.5, imperial and metric, on Task 2's tree (the
  allowance still 1/8", 3 mm), and record each joint's skip or `stops` and run; the expected results with the new allowance are
  those stops less (1/8 − 1/16)" each, or (3 − 1) mm each, re-rounded UP to the grid. Record the results in the task report. Expected per spec §5.2: FF fits all three (1.5" one biscuit), H9 fits 2 and 2.5, too narrow at 1.5. A difference is a finding: stop and report it.
- [ ] **Step 2: Write the failing tests** in `biscuits.faceFrame.test.ts`:
  - `FF on 1 1/2", 2", 2 1/2" rails: one FF each, slots fault-free, the pair recognised` (`biscuitJoints` returns a face pair of size `'FF'`; `biscuitSlotFaults` empty on both parts) — imperial and metric (`units: { display: 'metric-mm', … }` as `biscuits.butt.test.ts` does).
  - `H9 on 1 1/2": skipped too narrow, the need printed` (`the joint is 1-1/2" long, and an H9 biscuit needs …` — the number from Step 1), and NO tail (a typed size).
  - `Auto on 1 1/2" and 2": skipped with the tail; Auto never plans FF or H9` — reason ends with ` — pick FF or H9 in Size`; and on a 2 1/2" rail Auto picks `'0'`.
  - `the tail only for too narrow`: Auto on a part too thin for #0 (a 1/4" stile) → `buttPartTooThin` reason without the tail.
  - `the marked type`: a plan at FF makes one hardware type named `FF biscuits`, `biscuit: 'FF'`, pack 100; `hardwareTotals` has a `Biscuit joints` line counting FF pairs; with an existing #0 joint in the same document, two lines, each its own count (Review Focus 4).
  - `Biscuit the miters at FF`: a 45° frame of 1 1/2" × 3/4" members (`splineFixtures` `stile`/`rail` with `width: 1.5`): `biscuitPlan(doc, ids, { size: 'FF', count: null })` plans 4 corners, every slot fault-free, `biscuitJoints` finds 4 miter pairs of `'FF'`.
  - `allowanceFor`: the five sizes × both rule sets.
  - Edit `biscuits.butt.test.ts` ~158/160: the two expected strings gain the tail.
- [ ] **Step 3: Run** — FAIL.
- [ ] **Step 4: Implement**: `allowanceFor` at both stop sites; Auto loops over `AUTO_BISCUIT_SIZES`; `buttLayout`'s too-narrow return carries `narrow: true`; in the Auto loop, when `f.size === null` and the LAST layout failure had `narrow`, append `BUTT_PICK_SMALL` to `why`.
- [ ] **Step 5: Run** `npx vitest run src/document` — PASS; every other existing test unedited.
- [ ] **Step 6: Mutate**: (a) give FF the 1/8" allowance — the 1 1/2" FF test goes RED; (b) loop Auto over `BISCUIT_SIZES` — the Auto-never test goes RED; (c) drop the `narrow` check (tail on every reason) — the too-thin test goes RED. Revert each.
- [ ] **Step 7: Commit** `feat(fu 848): FF and H9 in Biscuit the joints and the miters; Auto names them`.

### Task 4: Panels, records, browser check doc

**Files:**
- Modify: `src/panels/BiscuitJoints.tsx`, `src/panels/BiscuitMiters.tsx` only if their option order is not already `FF, H9, #0, #10, #20` from reversing `BISCUIT_SIZES` (it is: verify, change nothing)
- Test: the two panels' existing tests gain one assertion each: the Size select's options read `Auto, FF, H9, #0, #10, #20`
- Docs: `docs/invariants.md` and `CLAUDE.md` invs 55, 68, 70 (the size lists `'0'|'10'|'20'` → five; inv 68's `biscuit?:` type), `docs/module-map.md` (`biscuitModel.ts`, `biscuitText.ts`, `splines.ts` entries), `docs/versioning.md` (done in Task 1; check), `docs/follow-ups.md` (848 closed pending deploy; 834 narrowed to S6, Duplex, P-System; new fu: "a my-joiner shop setting for Auto", spec §8), CLAUDE.md `CURRENT_VERSION` mention (43 → 44) and the module homes table's biscuits row
- Create: `docs/browser-verification-face-frame-biscuits.md` from spec §7's browser list, every row `| |` (NOT RUN)

- [ ] **Step 1: Write the failing panel assertions; run — FAIL only if the order is wrong** (if they pass at once, mutate: reverse the list order in the test's expectation, see RED, restore).
- [ ] **Step 2: Records** as listed; every PROHIBITION in invs 68/70 kept verbatim.
- [ ] **Step 3: Run** `npm run build` (clean) and `npm test` (full; timing guards: re-run quiet). Update CLAUDE.md's test count.
- [ ] **Step 4: Commit** `docs(fu 848): records, browser check doc`.
