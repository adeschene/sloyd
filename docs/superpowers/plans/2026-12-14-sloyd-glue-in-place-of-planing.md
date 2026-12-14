# Gluing in place of planing, by price — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a part bought as a board at a thicker thickness and planed down is glued up from thinner strips instead, when every board in play is priced and the material's whole purchase is strictly cheaper.

**Architecture:** `gluePlan` gains an optional upper bound (`below`) so it can plan only at thicknesses thinner than the board's. In `byThePiece`'s `place`, a planed part with at least one such plan joins the first half's `glued` list with the BOARD as its default pick and the glue-ups as its `others`; the first half's price loop then decides it unchanged.

**Tech Stack:** TypeScript, Vitest. All code in `src/document/purchase.ts`.

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-glue-in-place-of-planing-design.md` (approved 2026-12-14). Background: the first half's spec `2026-12-14-sloyd-glue-thickness-by-price-design.md`; the glue-ups spec `2026-10-29-sloyd-glue-ups-design.md` §3–§4.

## Global Constraints

- No schema change, no stored field, no shop setting, no UI. ONE new sentence form (approved), exactly:
  `${part.name} (${partDims(part, units)}): glue up from ${n} strips, ${formatSize([strip.thickness, strip.width, strip.length], units)} — cheaper than planing ${tradeLength(t, units)} stock`
  where `t` is the board's thickness (the default pick's). After it, `planeText(part, pick.thickness)` when non-null, as `glueTexts` does.
- Options ONLY at thick-enough thicknesses strictly below the board's `t` (approach A). Never at `t` or thicker.
- An option wins only by the first half's rule: both totals non-null and `cost < best.cost - EPS`; a tie keeps the earlier. `others` is ordered THINNER FIRST, so ties go board → thinner.
- Never for: edging strips (`edging.has(part.id)`), thin pieces (`thinPiece(part.id)`), end-grain stand-ins (the block and panels `placeEndGrain` places). Lamination and scarfs are untouched.
- Unpriced anywhere in a compared purchase ⇒ today's output byte for byte. Every identity hash stays unless a diff shows a priced planed part strictly cheaper glued; STOP and report such a diff before re-capturing.
- Expected values are hand-derived in the test, with the derivation in a comment; each new test is mutated once and must go red. If the code disagrees with a hand-derived count, STOP and report; do not change the expectation.

## Review Focus

1. A planed part whose strips still read thicker than the part (5/8" part, 3/4" strips): the glue note, then `Shelf: plane 3/4" stock to 5/8"` (Task 2, "strips that still need planing").
2. A planed part and an existing too-wide glue-up in the same material: each decided in parts order with the other held, each part's notes in its own place (Task 2, "with a too-wide glue-up").
3. A planed part sharing its board with another part at `t`: judged by the whole purchase (Task 2, "whole purchase").
4. A metric project: `tradeLength` adds the mm bracket, so the note reads `… cheaper than planing 1" (25 mm) stock` (Task 2, "metric").
5. An end-grain part whose block lands on a planed board: never offered a glue-up (Task 2, "end-grain stand-ins").

---

### Task 1: `gluePlan` plans only below a bound

**Files:**
- Modify: `src/document/purchase.ts:305-345` (`gluePlan` and its doc comment)
- Test: `src/document/purchase.test.ts` (beside the existing `gluePlan` tests)

**Interfaces:**
- Produces: `gluePlan(part: Board, stock: readonly StockBoard[], units: Units, allow: GlueAllowances, below?: number): GluePlan | GlueRefusal`. With `below`, only thicknesses `t < below - EPS` (and thick enough) are tried; everything else (count, allowances, cap, default choice, `others`) as today. Without it, byte-identical to today.

- [ ] **Step 1: Write the failing tests** — `describe('gluePlan below a bound (fu 558 second half)')`:
  - `'plans only thinner than the bound'`: stock `S` 0.75 × 7.25 × 96 and `B` 1 × 11.25 × 96; part pine 36 × 10 × 0.75; allowances 1/8 width, 1 length. `gluePlan(part, [S, B], units, allow, 1)` → `{ thickness: 0.75, strips.length: 2, others: [] }`, strip width `5.125`, length `37`.
  - `'the bound excludes its own thickness'`: stock only `B`; `gluePlan(..., 1)` → `'too long'` (no thickness below 1" has a size). Note: the refusal word is not used by the caller; assert it only to pin "no plan".
  - `'no bound is today'`: part 36 × 20 × 0.75 with `[S, B]`, no `below` → default `{ thickness: 1, strips: 2 }`, `others` one entry at 0.75 with 3 strips (the existing behaviour, pinned).
- [ ] **Step 2: Run** `npx vitest run src/document/purchase.test.ts -t "below a bound"` — expect the first test FAIL (bound ignored: `others` holds the 1" plan or the default is 1").
- [ ] **Step 3: Implement** the `below` parameter: filter `thicknesses` by `below === undefined || t < below - EPS`. Update the doc comment (one sentence: fu 558 second half, the caller passes the board's thickness).
- [ ] **Step 4: Run** the same command — PASS; then `npx vitest run src/document/purchase` — all green.
- [ ] **Step 5: Mutate** `t < below - EPS` → `t <= below + EPS`: `'plans only thinner'` must go red. Restore.
- [ ] **Step 6: Commit** `git add src/document/purchase.ts src/document/purchase.test.ts && git commit -m "fu 558: gluePlan plans below a bound"`.

### Task 2: a planed part may be glued, by price

**Files:**
- Modify: `src/document/purchase.ts` (`byThePiece`: `place`, `placeEndGrain`'s two `place` calls, a new `inPlaceTexts` beside `glueTexts`)
- Create: `src/document/purchase.glueInPlace.test.ts` (helpers copied from `purchase.glueByPrice.test.ts`: `size`, `shopWith`, `docOf` with kerf 0.125, `purchase`, `pine`, `piece`, `boards`)
- Docs: `docs/module-map.md` (`purchase.ts` line), `docs/superpowers/specs/2026-10-29-sloyd-glue-ups-design.md` (§3 amendment line, as the first half added to §4), `docs/follow-ups.md` fu 558 (a `**Status:**` line in its entry: second half BUILT on branch)

**Interfaces:**
- Consumes: `gluePlan(..., below)` from Task 1; the first half's `glued`, `pushGlued`-style entry `{ plan, pick, texts, noteAt, noteCount }` and its price loop (unchanged).
- Produces: `place(part: Board, standIn = false)`; `placeEndGrain` passes `true` for its block and panels.

Fixture for the tests (derivation in the file's top comment): `S = size('S', 0.75, 7.25, 96, p)`, `B = size('B', 1, 11.25, 96, q)`, `shelf = pine('Shelf', 36, 10)` (3/4"). The board: Shelf fits only `B` (10 ≤ 11.25; 10 > 7.25) → 1 B, `$q`, note `Shelf: plane 1" stock to 3/4"`. The glue-up at 3/4": 2 strips 3/4 × 5-1/8 × 37 (10/2 + 1/8; 36 + 1), end to end on one S (37 + 1/8 + 37 = 74.125 ≤ 96) → 1 S, `$p`.

- [ ] **Step 1: Write the failing tests** — `describe('gluing in place of planing, by price (fu 558 second half)')`:
  - `'cheaper glued: S $20 beats B $30'`: `cost` 20; `notes` toEqual `['Shelf (3/4" × 10" × 36"): glue up from 2 strips, 3/4" × 5-1/8" × 37" — cheaper than planing 1" stock']`; `boards(e)` `[['S', 1]]`.
  - `'dearer glued keeps the board: S $30, B $20'`: cost 20, notes `['Shelf: plane 1" stock to 3/4"']`, `[['B', 1]]`.
  - `'a tie keeps the board: $25 each'`: as above at 25.
  - `'unpriced either side keeps the board'`: `[S(null), B(30)]` and `[S(20), B(null)]` → notes `['Shelf: plane 1" stock to 3/4"']`, `[['B', 1]]`.
  - `'never at the board's own thickness'`: stock `B` $30 and `N = size('N', 1, 5.5, 96, 5)` (no 3/4"): stays `[['B', 1]]`, cost 30 (two N strips would be $10; approach B is out).
  - `'a part needing no planing never changes'`: `pine('Rail', 36, 10, 1)` with `[S(20), B(30)]` → notes `[]`, `[['B', 1]]`.
  - `'whole purchase'`: Shelf + `pine('Rail', 50, 10, 1)`, `[S(20), B(30)]`. Board: both on one B end to end (36 + 1/8 + 50 = 86.125 ≤ 96) → $30. Glued: Rail's B $30 + S $20 = $50 → keeps the board; cost 30, `[['B', 1]]`.
  - `'strips that still need planing'`: `pine('Shelf', 36, 10, 0.625)`, `[S(20), B(30)]` → notes `['Shelf (5/8" × 10" × 36"): glue up from 2 strips, 5/8" × 5-1/8" × 37" — cheaper than planing 1" stock', 'Shelf: plane 3/4" stock to 5/8"']`.
  - `'with a too-wide glue-up'`: `[shelf, pine('Top', 36, 20)]`, `[S(20), B(30)]`: hand-derive both decisions in the comment (Shelf decided first with Top at its default, then Top with Shelf's pick held); assert the total, the layouts, and that Shelf's note(s) come before Top's.
  - `'end-grain stand-ins'`: an end-grain part whose block lands on `B` with `[S(1), B(30)]` (block width > 7.25): its notes and layouts equal those with `S` unpriced (no glue note appears).
  - `'edging strips'`: a banded part whose edging strip is planed from `B` (copy the banded setup from `purchase.test.ts`'s glue-up edging test) gains no glue note.
  - `'metric'`: the first case in a metric document: the note ends `cheaper than planing 1" (25 mm) stock` (take the exact bracket from `tradeLength`'s existing tests; hand-check it).
  - `'the default pine list is unchanged'`: a 3/4" × 10" × 36" Shelf and a 3/4" × 14" × 36" Panel with `defaultShop()` (unpriced): no note contains `cheaper than planing`, and the notes and layouts equal literal values hand-derived from today's default list (write them down from `master` once, by reading the default stock, not by running the new code).
- [ ] **Step 2: Run** `npx vitest run src/document/purchase.glueInPlace.test.ts` — the cheaper-glued, metric and needs-planing tests FAIL (no option exists); the keep-the-board tests pass already (they pin today).
- [ ] **Step 3: Implement** in `place`, after `t` is found and before `planeNote`: unless `standIn`, `edging.has(part.id)` or `thinPiece(part.id)`, call `gluePlan(part, stock, units, shopStock, t)`. If it returns a plan, push a glued entry (as `pushGlued` does) whose `plan` is `{ thickness: t, across: grainFootprint(part).h, strips: [part], others: [glue default, ...glue.others] sorted by thickness ascending }` and whose `texts` returns `planeText(part, t)` as a 0- or 1-line list for the board pick, else `inPlaceTexts(part, t, pick)` (the Global Constraints sentence, then the strips' planing note); return. Otherwise today's `planeNote` + slot. Identify the board pick by `pick.strips[0] === part`. `placeEndGrain` calls `place(…, true)`.
- [ ] **Step 4: Run** the new file — PASS. Then `npx vitest run src/document/purchase src/document/glue src/document/bandFreeIdentity src/document/hardwareFreeIdentity src/document/mirrorFreeIdentity` — all green, no hash changed (if one changed: STOP, diff, report).
- [ ] **Step 5: Mutate**, each red, each restored: drop the `standIn` exclusion → `'end-grain stand-ins'` red; call `gluePlan` without `below` → `'never at the board's own thickness'` red; give the board pick `glueTexts` wording → the note tests red; price the part alone (pack only its own group) → `'whole purchase'` red; order `others` thick-first with a second thinner thickness tied in price → add that tie case if none exists and see it red.
- [ ] **Step 6: Speed.** Time `buildPurchase` on the identity fixture's `by the piece` case, 10 runs, before (master) and after; and on 20 priced planed shelves. Record min/median in fu 558's status line. If the 20-shelf case exceeds 120 ms (the first half's guard bound), add a guard beside `purchase.glueByPricePerf.test.ts` and report.
- [ ] **Step 7: Docs**: module-map's `purchase.ts` line (one clause: a planed part's glue-ups below its board, fu 558); the glue-ups spec §3 amendment (`**Amended 2026-12-14 (fu 558, second half; spec …):** a part that fits only a thicker board may be glued from thinner strips when both purchases are priced and the whole purchase is strictly cheaper.`); fu 558 status line IN its entry (locate with `grep -n '^\*\*558\. '`).
- [ ] **Step 8: Build and commit**: `npm run build` clean; `git add` the explicit paths; `git commit -m "fu 558 second half: glue in place of planing, by price"`.

### Task 3: whole-branch check

- [ ] **Step 1:** full suite in a detached worktree with symlinked `node_modules` (memory: run-full-suite-in-a-worktree); report counts; timing guards re-run alone if red under load.
- [ ] **Step 2:** fresh whole-branch review (opus) with the spec and this plan; record minors in fu 558.
- [ ] **Step 3:** browser check owed only if the user supplies prices on dev (their profile prices nothing by the piece); write `docs/browser-verification-glue-in-place.md` with the one priced case to try, and offer it.
- [ ] Merge and deploy only on the user's explicit "merge and deploy".
