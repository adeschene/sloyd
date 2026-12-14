# A glue-up's thickness chosen by price — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** when every board in play has a price, a glued part's stock thickness is the one whose whole material purchase is strictly cheapest; the strip count at each thickness stays the fewest that fit.

**Architecture:** `gluePlan` keeps choosing today's default and additionally reports the other qualifying thicknesses' fewest-strip plans. `byThePiece` factors its packing into a function, prices the material's purchase once per alternative for each glued part (one part at a time, in parts order), and swaps in an alternative only when both totals are priced and it is strictly cheaper.

**Tech Stack:** TypeScript, Vitest. All in `src/document/purchase.ts`.

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-glue-thickness-by-price-design.md` (approved 2026-12-14). Background: `docs/superpowers/specs/2026-10-29-sloyd-glue-ups-design.md` §4 (amended by fu 564).

## Global Constraints

- No schema change, no stored field, no shop setting, no UI, no new words (the glue note and planing note texts are unchanged).
- Strip count per thickness: the fewest that fit, ≤ `GLUE_MAX_STRIPS` (24), exactly as `gluePlan` counts today.
- An alternative wins only if its material total AND the default's are non-null and `alt < default - EPS`; among several, the cheapest; a tie keeps the earlier (the default first, then thinner).
- Unpriced anywhere in a compared purchase ⇒ today's output byte for byte. A project with no glue-up ⇒ byte for byte.
- Expected values in tests are hand-derived in the test (never read back from `purchase.ts`); each new test is mutated once and must go red.
- If `packOnto` disagrees with a hand-derived board count below, STOP and report; do not change the expectation to match.

## Review Focus

1. A glued part's notes keep their position among the other notes when its thickness changes, and the planing note appears or disappears with the chosen thickness (Task 2, test "notes follow the choice").
2. A material with a glue-up and an unpriced size that the default plan does not use: the default total is priced, so price may decide; the alternative's purchase must still be priced to win (Task 2, test "an unpriced size in either purchase keeps the default").
3. Two glued parts in one material are decided one at a time, not jointly (Task 2, test "one at a time").
4. The fu 273 swap-down note and the layouts come from the CHOSEN plan's packing, not the default's (Task 2, test "layouts and swap note follow the choice").
5. A metric project: thickness candidates use the same `thickEnough`/`fitsStock` rules (covered by keeping `gluePlan`'s loop unchanged; Task 1's existing metric tests stay green).

---

### Task 1: `gluePlan` reports the other thicknesses

**Files:**
- Modify: `src/document/purchase.ts` (`GluePlan`, `gluePlan`, ~lines 292–338)
- Test: `src/document/purchase.test.ts` (`describe('gluePlan (glue-ups spec §4)')`)

**Interfaces:**
- Produces: `export interface GluePlan { thickness: number; across: number; strips: Board[]; others: readonly { thickness: number; strips: Board[] }[] }` — `thickness`/`strips` are today's default; `others` are every OTHER thickness whose fewest count is ≤ the cap, in ascending thickness, each with its own strips (same ids, names, length, grain; width `across / n + glueWidth` for its own n).

- [ ] **Step 1: Write the failing tests** (in the gluePlan describe)

```ts
it('reports every other qualifying thickness with its own fewest strips, thinner first (fu 558)', () => {
  // Strips need 37". At 3/4": only W (11-1/4) → 20/2 + 1/8 = 10.125 → 2. At 1": N (7-1/4) → 20/3 + 1/8 = 6.7917 → 3.
  // At 1-1/2": only a 72" size → not long enough? no: 72 ≥ 37 → 1-1/2 × 3-1/2 → 20/n + 1/8 ≤ 3.5 → n = 6.
  const g = gluePlan(pine('Top', 36, 20), [size('W', 0.75, 11.25, 96, 45), size('N', 1, 7.25, 96, 20), size('H', 1.5, 3.5, 72, 5)], IMPERIAL, ALLOW) as GluePlan;
  expect([g.thickness, g.strips.length]).toEqual([0.75, 2]);
  expect(g.others.map((o) => [o.thickness, o.strips.length])).toEqual([[1, 3], [1.5, 6]]);
  expect(g.others[0]!.strips.map((s) => [s.id, s.name, s.length, s.thickness])).toEqual([
    ['Top#glue:1', 'Top strip 1 of 3', 37, 0.75], ['Top#glue:2', 'Top strip 2 of 3', 37, 0.75], ['Top#glue:3', 'Top strip 3 of 3', 37, 0.75]]);
  expect(g.others[0]!.strips[0]!.width).toBeCloseTo(20 / 3 + 0.125, 12);
});
it('a thickness over the cap, or with nothing long enough, is not among the others', () => {
  // 3/4": X (1-1/2 wide) → 33.1/24 + 1/8 > 1.5 → over the cap; 1": Y 11-1/4 × 96 → 33.1/2 + 1/8 = 16.675 > 11.25, 33.1/3 + 1/8 = 11.158 → 3;
  // 1-1/2": Z is 36" long, shorter than the 41" strips → not a candidate.
  const g = gluePlan(pine('B', 40, 33.1), [size('X', 0.75, 1.5, 96, null), size('Y', 1, 11.25, 96, null), size('Z', 1.5, 11.25, 36, null)], IMPERIAL, ALLOW) as GluePlan;
  expect([g.thickness, g.strips.length]).toEqual([1, 3]);
  expect(g.others).toEqual([]);
});
```

Every existing `gluePlan` test stays as written (they read fields, not whole objects); any test elsewhere comparing a whole `GluePlan` with `toEqual` gains `others`.

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run src/document/purchase.test.ts -t gluePlan` (`others` undefined).
- [ ] **Step 3: Implement.** Keep the loop and the default choice unchanged; record each thickness's `{ t, n }` with `n ≤ GLUE_MAX_STRIPS`; build strips with one local helper used for the default and every other; `others` = the recorded list minus the default, ascending.
- [ ] **Step 4: Run, expect PASS** — same command, then `npx vitest run src/document/purchase.test.ts src/document/glueAllowances.test.ts`.
- [ ] **Step 5: Mutate** — drop the cap check for `others` (second test red); emit `others` thick-first (first test red). Restore.
- [ ] **Step 6: Commit** `fu 558: gluePlan reports the other thicknesses' fewest-strip plans`.

### Task 2: `byThePiece` lets price pick the thickness

**Files:**
- Modify: `src/document/purchase.ts` (`byThePiece`, ~lines 347–482)
- Create: `src/document/purchase.glueByPrice.test.ts`
- Modify: `src/document/bandFreeIdentity.test.ts` (the `by the piece` Buying hash and its comment)
- Docs: `docs/module-map.md` (`purchase.ts` line), `docs/superpowers/specs/2026-10-29-sloyd-glue-ups-design.md` (§4: one line after the fu 564 amended block: "Amended 2026-12-14 (fu 558, first half): when both purchases are priced, the thickness whose material purchase is strictly cheapest wins; the count per thickness stays the fewest."), `docs/follow-ups.md` (fu 558 Status: BUILT on `glue-price-558`; second half not taken, the user's "first half only")

**Interfaces:**
- Consumes: `GluePlan.others` (Task 1).
- Produces: nothing exported. Inside `purchase.ts`: a module-private `packMaterial(groups: Map<number, Board[]>, thicknesses: number[], stock: StockBoard[], kerf: number, units: Units)` returning the packing `byThePiece` uses today (`chosen`, `count`, `cheaperUnknown`) and `cost: number | null` (the same rule as today's `cost`: null when any used size is unpriced). `byThePiece` calls it once for the final purchase; the result must equal today's for a project with no alternative chosen.

Choice algorithm (spec §Design 2): after the parts loop, `glued` holds each glued part with its `GluePlan` and its current option (the default). For each glued part in parts order with `others.length > 0`: `base = packMaterial(groups with every glued part at its current option).cost`; if `base === null` skip; for each other option, cost with only this part's strips swapped; keep the cheapest with `cost !== null && cost < best - EPS` (best starts at `base`); set the part's current option. Then build the glued parts' glue note and planing note from the current option, in the positions today's would print (the part's own place among the notes), and pack the final groups once.

- [ ] **Step 1: Write the failing tests** (`purchase.glueByPrice.test.ts`; copy the `size`, `shopWith`, `docOf`, `purchase`, `pine` helpers from `purchase.test.ts:12-30`). Stock used below: `W = size('W', 0.75, 11.25, 96, 45)`, `N(p) = size('N', 1, 7.25, 96, p)`. Part `Top = pine('Top', 36, 20)`: at 3/4", 2 strips 10.125 × 37 → both on one W (37 + 1/8 + 37 = 74.125 ≤ 96) → $45; at 1", 3 strips 6.7917 × 37 → two per N → 2 boards → 2p.

```ts
it('a cheaper thickness wins though it needs more strips and planing: $20 at 1" beats $45 at 3/4"', () => {
  const e = purchase([pine('Top', 36, 20)], shopWith({ pine: { mode: 'piece', stock: [W, N(10)] } })).entries[0]!;
  expect(e.cost).toBeCloseTo(20, 12);
  expect(e.notes[0]).toContain('glue up from 3 strips');
  expect(e.notes[1]).toContain('plane');
  expect(e.layouts.map((l) => l.key)).toEqual(['N']);
});
it('a tie keeps the default (fewest strips): 2 × $22.50 = $45', () => {
  const e = purchase([pine('Top', 36, 20)], shopWith({ pine: { mode: 'piece', stock: [W, N(22.5)] } })).entries[0]!;
  expect(e.notes[0]).toContain('glue up from 2 strips');
  expect(e.layouts.map((l) => l.key)).toEqual(['W']);
});
it('a dearer alternative loses: 2 × $25 = $50 > $45', () => { /* glue up from 2 strips; cost 45 */ });
it('an unpriced size in either purchase keeps the default', () => {
  // N unpriced: the alternative's total is null. W unpriced, N $10: the default's total is null.
  // Both: notes[0] contains 'glue up from 2 strips' and layouts are ['W'].
});
it('judged by the whole purchase, not the part alone', () => {
  // N at $25. Alone, 1" costs $50 > $45. With Rail = pine('Rail', 50, 7, 1) (one N either way):
  // default: W $45 + N $25 = $70; 1": Rail and strip 1 share an N (50 + 1/8 + 37 = 87.125 ≤ 96, strip 6.79 ≤ 7 high),
  // strips 2 and 3 on a second N → $50 < $70.
  // expect cost 50, notes contain 'glue up from 3 strips', layouts ['N'] with 2 boards.
});
it('one at a time: two equal tops at N $25 stay at 3/4" ($90), though both at 1" would be $75', () => {
  // Top1 with Top2 at default: 3/4" both → 2 W = $90; Top1 at 1" → 2 N + 1 W = $95 → keeps. Top2 likewise.
  // expect cost 90; both glue notes say 2 strips.
});
it('notes follow the choice: the glued part\'s notes keep their place among the others', () => {
  // [Top, Thin = pine('Thin', 10, 5, 0.875)] with [W, N(10)]. Thin needs 1" stock either way (N).
  // Default: W $45 + N $10 = $55. 1": 3 strips + Thin on N → 2 boards (74.125 on one; 37 + 1/8 + 10 = 47.125 on the other) = $20.
  // expect notes: [0] contains 'Top' and 'glue up from 3 strips', [1] matches /^Top: plane/, [2] matches /^Thin: plane/; length 3.
});
it('layouts and the fu 273 swap note follow the chosen packing', () => {
  // [Top] with [W, N(10), N2 = size('N2', 1, 7.25, 80, null)]. Default $45 is priced (N2 unused). 1": largest-first opens N,
  // the swap-down's priced pick stays N ($20 total, priced) → 1" chosen; N2 (74.125 ≤ 80) would hold each board's strips,
  // so the fu 273 note reads `2 boards priced as … — a … would hold each one's parts (no price set)`.
  // expect cost 20, layouts ['N'], a note containing '2 boards priced as' (and no such note under the default shop [W, N(25), N2]).
});
it('no glue-up, or unpriced stock: Buying is unchanged', () => {
  // default pine shop (unpriced) with the 22" Top: 'glue up from 2 strips', 3/4" (as the glue-ups spec's worked example).
});
```

Fill each commented body with its stated assertions (values as given). The last three must be hand-checked against `packOnto` before trusting them (Global Constraints).

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run src/document/purchase.glueByPrice.test.ts` (the first and the whole-purchase tests red; the default ones green — that is expected, they guard the anti-goal).
- [ ] **Step 3: Factor `packMaterial` out of `byThePiece`** with no behaviour change; run `npx vitest run src/document/purchase.test.ts src/document/bandFreeIdentity.test.ts src/document/purchaseBands.test.ts` — all green, identity hashes unchanged.
- [ ] **Step 4: Implement the choice** (algorithm above) and the notes in place.
- [ ] **Step 5: Run** the new file — PASS. Run `bandFreeIdentity.test.ts`: only `by the piece`'s Buying hash fails. Diff it before re-capturing (print the old and new `Purchase` for that case): only the Top's glue note (3 strips of 3/4"), its planing note (gone), its strips' boards, the buy line and the total ($48 → $45) may differ, and the fu 273 note as the packing changes. Re-capture that one hash; extend the comment block with a "fu 558" sentence saying so.
- [ ] **Step 6: Mutate** — (a) `<=` for `< best - EPS` (tie test red); (b) drop the `base === null` skip / the candidate-null check (unpriced test red); (c) price the glued part's strips alone (whole-purchase test red); (d) iterate `others` thick-first with no ordering of ties — confirm a tie test exists that goes red, else add one. Restore each.
- [ ] **Step 7: Run** `npx vitest run src/document src/panels/CutList` and `npm run build`. Both clean.
- [ ] **Step 8: Docs** — module-map, the glue-ups spec line, fu 558 Status (listed under Files).
- [ ] **Step 9: Commit** `fu 558 (first half): a glue-up's thickness chosen by price`.

### Task 3: Whole-branch checks

- [ ] Full suite in a detached worktree with `node_modules` symlinked (per the project's practice); record files/tests counts.
- [ ] Measure: time `buildPurchase` on the identity fixture's `by the piece` case before and after (10 runs each); record in fu 558's Status.
- [ ] Browser: read (never write) the user's stored shop on the dev server. If it prices by-the-piece stock at two thicknesses, open a NEW dev project with a part too wide for it and read Buying; otherwise record that the change is not reachable on the dev profile without editing the user's prices, and ask the user before changing anything. Record in `docs/browser-verification-glue-by-price.md`.
- [ ] Commit the records. Merge and deploy only on the user's explicit "merge and deploy".
