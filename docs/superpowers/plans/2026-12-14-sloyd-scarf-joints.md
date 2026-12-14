# Scarf joints (fu 560) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In by-the-piece Buying, a part too long for every board it could come from is scarfed from equal pieces at 1:8 instead of refused.

**Architecture:** A private `scarfPlan` beside `gluePlan` and `laminatePlan` in `src/document/purchase.ts`, returning the `GluePlan` shape (default + `others`), pushed through `byThePiece`'s `pushGlued` with a `scarfTexts` closure, so fu 558's price loop and the note splicing take it unchanged. Nothing stored; no schema change.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-scarf-joints-design.md`

## Global Constraints

- No schema change; nothing stored. The identity fixture `src/document/bandFreeIdentity.test.ts` must stay green UNCHANGED (if red: stop and investigate, do not re-capture).
- Candidates: today's reason is `too long`, not `edging.has(part.id)`, not `thinPiece(part.id)`.
- `const SCARF_SLOPE = 8` (private). `lap = SCARF_SLOPE · T` (the PART's thickness).
- Per thickness `t` with `thickEnough(t, T, units)`: sizes at `t` with `fitsStock(W + glueWidth, s.width, units)`; `longest` = their max length; `N` from 2 up to `GLUE_MAX_STRIPS`, the first with `fitsStock(piece(N), longest, units)` where `piece(N) = (L + glueLength + (N − 1)·lap) / N`; when that `N ≥ 3` and `piece(N) < 2·lap − EPS` the thickness has no plan.
- Default: fewest pieces, a tie to the thinner (thicknesses ascend: strictly fewer replaces). `others` = every other planned thickness, thinner first.
- Piece: id `${part.id}#glue:${k}`, name `${part.name} piece ${k} of ${N}`, `length = piece(N)`, `width = W + glueWidth`, `thickness = T`, `grain: 'length'`, the part's material, no features.
- Copy (exact): `${name} (${partDims}): scarf from ${N} pieces, ${formatSize([T, w, l])}, 1:8 scarfs (${formatLength(lap)} laps) — no ${label lower} stock is ${formatLength(L)} long`, then `planeText(part, t)` when non-null. Refusals after `fits no ${label lower} stock — `: `too long, and too wide to scarf` (no thick-enough size is wide enough for a piece); else `too long, and it would take more than ${GLUE_MAX_STRIPS} pieces to scarf`.
- `scarfPlan` and `SCARF_SLOPE` are NOT exported (`src/exports.test.ts`).

## Review Focus

1. A part with `grain: 'width'`: `L`, `W` come from `grainFootprint`, so the scarf runs along the grain.
2. Metric: `thickEnough` / `fitsStock` at whole mm; the lap printed by `formatLength` in mm.
3. The anti-goal: a long part that today comes from thicker, longer stock keeps it (pinned in Task 1).
4. A scarfed, a laminated and a glued part in one material keep their notes in parts order (the splice is shared; two existing tests pin it).
5. The fu 558 cache key: a part is glued, laminated or scarfed, never two (each gated on a distinct reason).

---

### Task 1: Scarf by default

**Files:**
- Modify: `src/document/purchase.ts` (beside `laminatePlan`; `byThePiece`'s refusal branch)
- Modify: `src/document/purchase.test.ts` (three tests whose `too long` part now scarfs; see Step 4)
- Create: `src/document/purchase.scarf.test.ts` (helpers as `purchase.laminate.test.ts`)

**Interfaces:**
- Produces: `function scarfPlan(part: Board, stock: readonly StockBoard[], units: Units, allow: GlueAllowances): GluePlan | 'too wide' | 'too many'` (private; `across` = `W`).

- [ ] **Step 1: Write the failing tests.** Stock `S = size('S', 0.75, 3.5, 96, null)`, `T = size('T', 1.5, 3.5, 144, null)`.

```ts
it('fewest pieces, a tie to the thinner: 180" from 2 × 93-1/2" at 3/4"', () => {
  // 3/4": lap 6, (180 + 1 + 6)/2 = 93.5 ≤ 96. 1-1/2": also 2 (the lap is the part's). Tie → 3/4". One piece per S.
  const e = purchase([pine('Rail', 180, 3)], piece(S, T)).entries[0]!;
  expect(e.notes).toEqual(['Rail (3/4" × 3" × 180"): scarf from 2 pieces, 3/4" × 3-1/8" × 93-1/2", 1:8 scarfs (6" laps) — no pine stock is 180" long']);
  expect(boards(e)).toEqual([['S', 2]]);
  expect(e.unplaceable).toBe(0);
});
it('fewest pieces beats thinner: 250" from 2 at 1-1/2" (planed) over 3 at 3/4"', () => {
  // 3/4": N=2 → 128.5 > 96; N=3 → (251 + 12)/3 = 87.67. 1-1/2": N=2 → (251 + 6)/2 = 128.5 ≤ 144.
  const e = purchase([pine('Rail', 250, 3)], piece(S, T)).entries[0]!;
  expect(e.notes).toEqual([
    'Rail (3/4" × 3" × 250"): scarf from 2 pieces, 3/4" × 3-1/8" × 128-1/2", 1:8 scarfs (6" laps) — no pine stock is 250" long',
    'Rail: plane 1-1/2" stock to 3/4"',
  ]);
  expect(boards(e)).toEqual([['T', 2]]);
});
it('the lap is 8 × the part\'s thickness: a 1-1/2" beam laps 12"', () => {
  // (250 + 1 + 12)/2 = 131.5 ≤ 144.
  const e = purchase([pine('Beam', 250, 3, 1.5)], piece(T)).entries[0]!;
  expect(e.notes).toEqual(['Beam (1-1/2" × 3" × 250"): scarf from 2 pieces, 1-1/2" × 3-1/8" × 131-1/2", 1:8 scarfs (12" laps) — no pine stock is 250" long']);
});
it('a long part that longer, thicker stock holds keeps it (the anti-goal)', () => {
  const e = purchase([pine('Shelf', 100, 3)], piece(S, T)).entries[0]!;
  expect(e.notes).toEqual(['Shelf: plane 1-1/2" stock to 3/4"']);
  expect(boards(e)).toEqual([['T', 1]]);
});
it('refuses with its reason: too wide to scarf, too many pieces, too short for two laps', () => {
  const one = (b: Board, ...s: StockBoard[]) => purchase([b], piece(...s)).entries[0]!;
  // a 3-1/2" part's piece is 3-5/8" wide, wider than every 3-1/2" size.
  expect(one(pine('Rail', 180, 3.5), S, T).notes).toEqual(['Rail (3/4" × 3-1/2" × 180") fits no pine stock — too long, and too wide to scarf']);
  // (3001 + 6(N − 1))/N ≤ 96 needs N ≥ 34.
  expect(one(pine('Rail', 3000, 3), S).notes).toEqual(['Rail (3/4" × 3" × 3000") fits no pine stock — too long, and it would take more than 24 pieces to scarf']);
  // 20" stock, 12" laps: N = 7 → (61 + 72)/7 = 19 < 24, a middle piece cannot hold two laps.
  expect(one(pine('Beam', 60, 3, 1.5), size('U', 1.5, 3.5, 20, null)).notes).toEqual(['Beam (1-1/2" × 3" × 60") fits no pine stock — too long, and it would take more than 24 pieces to scarf']);
});
```

Plus, in `purchase.test.ts` beside the lamination gate test, `never scarfs an edging strip (fu 560)`: the same band and 10"-wide Top as `never laminates an edging strip`, but `length: 100`, and walnut stock `size('W', 1, 5.5, 96, null)` (thick enough, too short for the 100-1/2" strip): the walnut note matches `/fits no walnut stock — too long$/`.

- [ ] **Step 2: Run** `npx vitest run src/document/purchase.scarf.test.ts src/document/purchase.test.ts -t "scarf"` — Expected: FAIL.

- [ ] **Step 3: Implement** `scarfPlan` and the `too long` branch after lamination (`const scarf = reason === 'too long' && …`), a `scarfTexts(part, pick)` closure (the note, then `planeText(part, pick.thickness)` when non-null), and the two refusal `why` cases.

- [ ] **Step 4: Update `purchase.test.ts`.** (a) In the two tests at ~204–225 make `long` `pine('long', 100, 5.5)` and its note `'long (3/4" × 5-1/2" × 100") fits no pine stock — too long, and too wide to scarf'` (still refused; nothing else changes). (b) `never glues up a too-long part…` (~654): the rail now scarfs from X; expect notes `['rail (3/4" × 6" × 80"): scarf from 2 pieces, 3/4" × 6-1/8" × 43-1/2", 1:8 scarfs (6" laps) — no pine stock is 80" long']`, `unplaceable` 0, and every placed id containing `#glue:` with a name `piece` (no strips), 2 X boards; keep its comment's point (never strips) and add a line saying the scarf is fu 560's.

- [ ] **Step 5: Run** `npx vitest run src/document/purchase src/document/bandFreeIdentity src/document/glueAllowances src/panels/CutList` — Expected: PASS, the identity fixture unchanged.

- [ ] **Step 6: Mutate** (each red, then revert): tie to the thicker; lap from the stock thickness `t`; drop the two-laps check; `too wide`/`too many` swapped; the scarf gate without `!edging.has`; `glueLength` per piece instead of once.

- [ ] **Step 7: Commit** `fu 560: a part too long for every stock is scarfed from equal pieces at 1:8`.

### Task 2: By price; docs

**Files:** `src/document/purchase.scarf.test.ts`; docs.

- [ ] **Step 1: Tests.**
```ts
it('a cheaper thickness wins: 2 T at $15 beat 2 S at $20', () => {
  const e = purchase([pine('Rail', 180, 3)], piece(size('S', 0.75, 3.5, 96, 20), size('T', 1.5, 3.5, 144, 15))).entries[0]!;
  expect(e.cost).toBeCloseTo(30, 12);
  expect(e.notes[1]).toBe('Rail: plane 1-1/2" stock to 3/4"');
  expect(boards(e)).toEqual([['T', 2]]);
});
it('a tie keeps the default: 2 × $20 both ways', () => {
  const e = purchase([pine('Rail', 180, 3)], piece(size('S', 0.75, 3.5, 96, 20), size('T', 1.5, 3.5, 144, 20))).entries[0]!;
  expect(e.notes).toHaveLength(1);
  expect(boards(e)).toEqual([['S', 2]]);
});
```
- [ ] **Step 2: Run** — Expected: PASS. **Mutate:** `others` emptied → the $30 test red.
- [ ] **Step 3: Docs** — `docs/module-map.md` (scarf beside lamination), the glue-ups spec §9's scarf bullet `(fu 560, built 2026-12-14)`, fu 560's Status (BUILT). `npm run build` → exit 0. Commit `fu 560: scarfs by price; docs`.
