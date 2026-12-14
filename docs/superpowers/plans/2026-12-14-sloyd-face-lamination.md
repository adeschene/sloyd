# Face lamination (fu 559) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In by-the-piece Buying, a part too thick for every listed thickness is laminated from equal layers of one thickness instead of refused.

**Architecture:** A private `laminatePlan` beside `gluePlan` in `src/document/purchase.ts` returns the same `GluePlan` shape (default + `others`), so `byThePiece`'s existing glued-part slots, the fu 558 price loop and the note splicing take a laminated part unchanged but for its note text. Nothing stored; no schema change.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-face-lamination-design.md`

## Global Constraints

- No schema change; nothing stored; the cut list, Plans, Labels and viewport untouched.
- A part that gets a board today gets exactly the same board (the identity fixture `src/document/bandFreeIdentity.test.ts` must stay green UNCHANGED; if it goes red, stop and investigate — do not re-capture).
- Candidates: today's reason is `too thick`, not an edging strip (`edging.has(part.id)`), not a thin piece (`thinPiece(part.id)`).
- Layer: `L + glueLength` long, `W + glueWidth` wide (`L`, `W` from `grainFootprint`), thickness `t` exactly; id `${part.id}#glue:${k}`; name `${part.name} layer ${k} of ${N}`; `grain: 'length'`, the part's material, no features (as `stripsOf`).
- `N` = fewest layers with `thickEnough(N·t, part.thickness, units)`, at most `GLUE_MAX_STRIPS` (24).
- Default: least excess `N·t − T` (compared at `EPS`), a tie to fewer layers; thicknesses ascend. `others` = every other qualifying thickness, thinner first.
- Copy (exact):
  - `${name} (${partDims}): laminate from ${N} layers, ${formatSize([t, w, l])} — no ${label lower} stock is ${formatLength(T)} thick`
  - `${name}: plane the ${formatLength(N·t)} stack to ${formatLength(T)}` — only when `formatLengthBare` of the two differ.
  - refusals, after `fits no ${label lower} stock — `: `too thick, and too long to laminate (layers need ${formatLength(glueLength)} to trim)`; `too thick, and too wide to laminate`; `too thick, and it would take more than ${GLUE_MAX_STRIPS} layers to laminate`.
- `laminatePlan` is NOT exported (`src/exports.test.ts`: the allowlist only shrinks); test through `buildPurchase`.

## Review Focus

1. A metric project: the stack is thick enough at whole mm (`thickEnough`), and a stack that reads the same as the part prints no planing note — pinned in Task 1.
2. The refusal precedence when thicknesses disagree (one too wide, one over the cap): `too long` only when NO size at any thickness is long enough; `too wide` only when no thickness has a size holding the layer; otherwise `too many`.
3. A laminated and a glued part in one material: notes stay in parts order through the price loop's last-first splice — pinned in Task 2.
4. An edging strip or thin piece that is too thick stays refused with plain `too thick` (the gate mirrors the strip gate; no test builds one cheaply — reviewer checks the gate by reading).
5. The fu 558 cache key (`${t}|ids`) stays sound: a part is either glued or laminated, never both, so equal keys are still equal groups.

---

### Task 1: Laminate by default (no prices)

**Files:**
- Modify: `src/document/purchase.ts` (beside `gluePlan` ~line 310; `byThePiece` ~lines 436–500)
- Modify: `src/document/purchase.test.ts:204-225` (two existing tests whose `fat` part now laminates)
- Create: `src/document/purchase.laminate.test.ts`

**Interfaces:**
- Produces: `function laminatePlan(part: Board, stock: readonly StockBoard[], units: Units, allow: GlueAllowances): GluePlan | LaminateRefusal` (private), `type LaminateRefusal = 'too long' | 'too wide' | 'too many'`. `GluePlan.across` is set to `W` (unused by lamination text). `GluePlan.strips` holds the layers.
- `byThePiece`'s `glued` entries gain `texts: (pick: { thickness: number; strips: Board[] }) => string[]`; the splice loop and the initial push call `g.texts(g.pick)` instead of `glueTexts(...)` directly (strips pass a closure over `glueTexts`).

- [ ] **Step 1: Write the failing tests** in `src/document/purchase.laminate.test.ts`, reusing the helper shapes of `purchase.glueByPrice.test.ts` (`size`, `shopWith`, `docOf` with kerf 1/8, `purchase`, `pine`, `piece`, `boards`). Stock: `A = size('A', 0.75, 5.5, 96, null)`, `B = size('B', 1.5, 5.5, 96, null)`, `C = size('C', 3.5, 5.5, 96, null)`. Leg = `pine('Leg', 30, 4, 4)`.

```ts
it('least to plane wins, a tie to fewer layers: 3 × 1-1/2" (4-1/2") over 6 × 3/4" (4-1/2") and 2 × 3-1/2" (7")', () => {
  const e = purchase([pine('Leg', 30, 4, 4)], piece(A, B, C)).entries[0]!;
  expect(e.notes).toEqual([
    'Leg (4" × 4" × 30"): laminate from 3 layers, 1-1/2" × 4-1/8" × 31" — no pine stock is 4" thick',
    'Leg: plane the 4-1/2" stack to 4"',
  ]);
  // 31 + 1/8 + 31 + 1/8 + 31 = 93.25 ≤ 96, one shelf (4-1/8 high on 5-1/2): one B.
  expect(boards(e)).toEqual([['B', 1]]);
  expect(e.unplaceable).toBe(0);
});
it('an exact stack prints no planing note: 3" from 2 × 1-1/2"', () => {
  const e = purchase([pine('Leg', 30, 4, 3)], piece(A, B)).entries[0]!;
  expect(e.notes).toEqual(['Leg (3" × 4" × 30"): laminate from 2 layers, 1-1/2" × 4-1/8" × 31" — no pine stock is 3" thick']);
});
it('refuses with its reason: too long, too wide, too many', () => {
  const one = (b: Board, ...s: StockBoard[]) => purchase([b], piece(...s)).entries[0]!;
  expect(one(pine('Leg', 100, 4, 4), A, B).notes).toEqual(['Leg (4" × 4" × 100") fits no pine stock — too thick, and too long to laminate (layers need 1" to trim)']);
  expect(one(pine('Leg', 30, 6, 4), A, B).notes).toEqual(['Leg (4" × 6" × 30") fits no pine stock — too thick, and too wide to laminate']);
  expect(one(pine('Leg', 30, 4, 20), A).notes).toEqual(['Leg (20" × 4" × 30") fits no pine stock — too thick, and it would take more than 24 layers to laminate']);
  for (const b of [one(pine('Leg', 100, 4, 4), A, B), one(pine('Leg', 30, 4, 20), A)]) expect(b.unplaceable).toBe(1);
});
it('a metric project: 38 mm from 2 × 3/4" (38.1 mm reads 38), no planing note', () => {
  // Build as purchase.test.ts:440's `metric` helper does (units { display: 'metric-mm', precision: 16 }).
  // Expect exactly one note, starting 'Leg (' and containing 'laminate from 2 layers'.
});
```

- [ ] **Step 2: Run** `npx vitest run src/document/purchase.laminate.test.ts` — Expected: FAIL (notes read `fits no pine stock — too thick`).

- [ ] **Step 3: Implement** `laminatePlan` and wire it into `byThePiece`'s `too thick` branch, under the same gate as strips (`!edging.has(part.id) && !thinPiece(part.id)`), pushing a `glued` slot with a `texts` closure producing the lamination note and, per the copy rule, the stack planing note. Refusal text per Global Constraints. Note the layer's footprint is `{ w: L + glueLength, h: W + glueWidth }` tested with `fitsIn`; `too long` is decided with `fitsStock(L + glueLength, s.length, units)` over every size.

- [ ] **Step 4: Update `purchase.test.ts:204-225`.** In both tests change `fat` to `pine('fat', 100, 3, 2)` so it stays refused (it is too long for A), and its expected note to `'fat (2" × 3" × 100") fits no pine stock — too thick, and too long to laminate (layers need 1" to trim)'`. Every other expectation in them stands.

- [ ] **Step 5: Run** `npx vitest run src/document/purchase src/document/bandFreeIdentity src/document/glueAllowances src/panels/CutList` — Expected: all PASS, the identity fixture unchanged.

- [ ] **Step 6: Mutate** (each must turn a Task 1 test red, then revert): default by fewest layers instead of least excess; tie to the thinner; `N·t > T` strict where `thickEnough` belongs; the planing note unconditional; `too wide` and `too many` swapped.

- [ ] **Step 7: Commit**
```bash
git add src/document/purchase.ts src/document/purchase.test.ts src/document/purchase.laminate.test.ts
git commit -m "fu 559: a part too thick for every stock is laminated from equal layers"
```

### Task 2: By price, and alongside strips

**Files:**
- Modify: `src/document/purchase.laminate.test.ts`
- Modify (only if a test fails): `src/document/purchase.ts`

**Interfaces:**
- Consumes: Task 1's `laminatePlan` `others` and the `glued.texts` closure; fu 558's choice loop as it stands.

- [ ] **Step 1: Write the tests** (expected to pass at once if Task 1 wired `others` into `glued`; if one passes before Task 1's wiring is reverted, it is still a valid pin — prove it with Step 3's mutations).

```ts
it('a cheaper thickness wins: 2 × $8 at 3/4" beats $30 at 1-1/2"', () => {
  // A: 6 layers 4-1/8 × 31, three per board (93.25 ≤ 96), one shelf each → 2 A = $16 < 1 B = $30.
  const e = purchase([pine('Leg', 30, 4, 4)], piece(size('A', 0.75, 5.5, 96, 8), size('B', 1.5, 5.5, 96, 30))).entries[0]!;
  expect(e.cost).toBeCloseTo(16, 12);
  expect(e.notes[0]).toContain('laminate from 6 layers, 3/4" × 4-1/8" × 31"');
  expect(e.notes[1]).toBe('Leg: plane the 4-1/2" stack to 4"');
  expect(boards(e)).toEqual([['A', 2]]);
});
it('a tie keeps the default: 2 × $15 = $30', () => {
  const e = purchase([pine('Leg', 30, 4, 4)], piece(size('A', 0.75, 5.5, 96, 15), size('B', 1.5, 5.5, 96, 30))).entries[0]!;
  expect(e.notes[0]).toContain('laminate from 3 layers');
  expect(boards(e)).toEqual([['B', 1]]);
});
it('a glued and a laminated part keep their notes in parts order', () => {
  // Top 3/4 × 20 × 36 glues from 2 strips at W; Leg laminates from 3 at B. Unpriced.
  const W = size('W', 0.75, 11.25, 96, null);
  const e = purchase([pine('Top', 36, 20), pine('Leg', 30, 4, 4)], piece(W, size('B', 1.5, 5.5, 96, null))).entries[0]!;
  expect(e.notes.map((n) => n.split(' ')[0])).toEqual(['Top', 'Leg', 'Leg:']);
  expect(e.notes[0]).toContain('glue up from 2 strips');
  expect(e.notes[1]).toContain('laminate from 3 layers');
});
```

- [ ] **Step 2: Run** `npx vitest run src/document/purchase.laminate.test.ts` — Expected: PASS.

- [ ] **Step 3: Mutate:** `others` emptied in `laminatePlan` (the $16 test goes red); the splice loop front-first (the order test goes red only with a priced switch — if it survives, make both parts switch by price, as fu 558's two-tops test does, and record the ruling).

- [ ] **Step 4: Docs and commit.** `docs/module-map.md`'s `purchase.ts` line (lamination beside glue-ups); `docs/superpowers/specs/2026-10-29-sloyd-glue-ups-design.md` §9's lamination bullet amended `(fu 559, built 2026-12-14)`; fu 559's Status line (BUILT, the branch, the counts). Then `npm run build` — Expected: exit 0.
```bash
git add src/document/purchase.laminate.test.ts src/document/purchase.ts docs/module-map.md docs/superpowers/specs/2026-10-29-sloyd-glue-ups-design.md docs/follow-ups.md
git commit -m "fu 559: lamination by price and beside strips; docs"
```
