# End-grain parts by the piece (fu 561, fu 274) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In by-the-piece Buying an end-grain part is bought as one block crosscut from a board when one holds it, otherwise by the two-glue-up method (a long-grain panel, crosscut into strips, turned end grain up).

**Architecture:** In `byThePiece` the per-part placement body becomes a local `place(part)` (unchanged behaviour). The end-grain branch builds long-grain STAND-IN parts and calls `place` on them: first a block stand-in (taken only if it finds a board directly), else 1..K panel stand-ins, which `place` buys like any long-grain part (a board, or the existing strip glue-up). A side-effect-free `buyable(standIn)` decides feasibility. `CutList.tsx` walks `glueStripPart` until it reaches a numbered id (a panel's strips carry two tags). Nothing stored.

**Tech Stack:** TypeScript, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-end-grain-design.md`

## Global Constraints

- No schema change. The identity fixture `src/document/bandFreeIdentity.test.ts` stays green UNCHANGED (nothing in it is end grain; if red, stop).
- Only `grain === 'thickness'` parts change; an edging strip or thin piece with end grain keeps today's refusal note verbatim.
- `const END_GRAIN_ALLOWANCE = 1 / 4` (private). `T` = part.thickness; face sides `part.length`, `part.width`; `F` = the longer, `S` = the shorter (equal: either).
- Block stand-in: `{ ...plain solid board, id: `${part.id}#glue:1`, name: `${part.name} block`, thickness: min(face), width: max(face), length: T + E, grain: 'length', material }`; taken only when it places on a board without a glue-up / lamination / scarf (the plain `thick.find(... fitsIn ...)` succeeds).
- Panel: strips `N = ⌈(S + glueWidth) / t⌉` (compare at EPS: a whole multiple is not rounded up), each `T + E` wide; for `K` panels (`K` from 1 up to `min(N, GLUE_MAX_STRIPS)`), `n = ⌈N / K⌉` strips each, panel `t` thick, `F + glueWidth` wide, `n·(T + E) + (n − 1)·kerf + glueLength` long; the fewest `K` whose stand-in is `buyable`. Panel stand-in ids `${part.id}#glue:p${k}`, names `${part.name} panel` (K = 1) or `${part.name} panel ${k} of ${K}`.
- Thickness: among listed thicknesses with a buyable `K`, the thickest `≤ T + E` (at EPS), else the thinnest.
- `buyable(standIn)`: the plain placement finds a board, OR its reason is `too wide` and `gluePlan` returns a plan. Never lamination or scarf.
- Copy (exact):
  - block: `${name} (${partDims}): end grain — cut one block ${formatSize([min, max, T + E])} across a board, grain up`, then the stand-in's own planing note from `place`.
  - panel: `${name} (${partDims}): end grain — glue ${K === 1 ? 'a long-grain panel' : `${K} long-grain panels`} ${formatSize([t, F + gw, panelLength])}, crosscut ${N} strips ${formatLength(T + E)} wide, turn them end grain up and glue them side by side`, then each panel's own notes from `place`.
  - refusal: `${name} (${partDims}) fits no ${label lower} stock — end grain, and no panel can be glued up for it` (unplaceable += 1).
- Nothing new exported.

## Review Focus

1. `place` refactor is behaviour-preserving for every long-grain part (the whole purchase suite and the identity fixture pin it).
2. A panel's strips' ids carry two tags; CutList numbers them with the end-grain part's row (Task 2's test).
3. Notes order: the end-grain note, then its panels' notes, all in the part's place, through fu 558's splice (a panel glued from strips is a `glued` slot whose `noteAt` is after the end-grain note).
4. Metric: `⌈…/t⌉` and `≤ T + E` at EPS on inches; printed sizes through `formatSize`.
5. Equal face sides; a block stand-in that would need planing from a thicker board (allowed: it is a board).

---

### Task 1: Blocks and panels in Buying

**Files:** Modify `src/document/purchase.ts` (`byThePiece`); modify `src/document/purchase.test.ts` (two end-grain tests); create `src/document/purchase.endGrain.test.ts` (helpers as `purchase.scarf.test.ts`; `endGrain(name, T, width, length) = createBoard({ id: name, name, material: 'pine', length, width, thickness: T, grain: 'thickness' })`).

- [ ] **Step 1: Failing tests.** Stock: `A = size('A', 0.75, 11.25, 96, null)`, `B = size('B', 1.5, 11.25, 96, null)`, `Q = size('Q', 3.5, 3.5, 96, null)`.

```ts
it('a block one board holds: a 3" × 3" × 5" mallet head from a 4x4, planed', () => {
  const e = purchase([endGrain('Mallet head', 5, 3, 3)], piece(A, B, Q)).entries[0]!;
  expect(e.notes).toEqual(['Mallet head (5" × 3" × 3"): end grain — cut one block 3" × 3" × 5-1/4" across a board, grain up', 'Mallet head block: plane 3-1/2" stock to 3"']);
  expect(boards(e)).toEqual([['Q', 1]]);
  expect(e.unplaceable).toBe(0);
});
it('a cutting board: a 1-1/2" panel (thickest ≤ 1-3/4"), 9 strips, the panel itself glued from 2 strips', () => {
  // N = ⌈12.125 / 1.5⌉ = 9; panel 16-1/8 wide, 9 × 1.75 + 8 × 1/8 + 1 = 17.75 long; too wide for B → 2 strips 8-3/16 × 18-3/4, one B.
  const e = purchase([endGrain('Board', 1.5, 16, 12)], piece(A, B, Q)).entries[0]!;
  expect(e.notes).toEqual([
    'Board (1-1/2" × 16" × 12"): end grain — glue a long-grain panel 1-1/2" × 16-1/8" × 17-3/4", crosscut 9 strips 1-3/4" wide, turn them end grain up and glue them side by side',
    'Board panel (1-1/2" × 16-1/8" × 17-3/4"): glue up from 2 strips, 1-1/2" × 8-3/16" × 18-3/4" — no pine stock is 16-1/8" wide',
  ]);
  expect(boards(e)).toEqual([['B', 1]]);
  expect(e.unplaceable).toBe(0);
});
it('no thickness ≤ a strip\'s width: the thinnest; a panel one board holds is not glued', () => {
  // Tile 1/4 × 6 × 6: strip 1/2"; thinnest 3/4": N = ⌈6.125 / 0.75⌉ = 9; 9 × 0.5 + 8 × 1/8 + 1 = 6.5 long, 6-1/8 wide: one A.
  const e = purchase([endGrain('Tile', 0.25, 6, 6)], piece(A, B)).entries[0]!;
  expect(e.notes).toEqual(['Tile (1/4" × 6" × 6"): end grain — glue a long-grain panel 3/4" × 6-1/8" × 6-1/2", crosscut 9 strips 1/2" wide, turn them end grain up and glue them side by side']);
  expect(boards(e)).toEqual([['A', 1]]);
});
it('a panel too long for the stock splits into equal panels: 3 of 3 strips on 10" boards', () => {
  // B10 = 1-1/2 × 11-1/4 × 10. K=1: strips 18.75 > 10. K=2 (5 each): 5 × 1.75 + 4/8 + 1 = 10.25, strips 11.25 > 10. K=3 (3 each): 6.5, strips 7.5 ≤ 10.
  const e = purchase([endGrain('Board', 1.5, 16, 12)], piece(size('B', 1.5, 11.25, 10, null))).entries[0]!;
  expect(e.notes[0]).toBe('Board (1-1/2" × 16" × 12"): end grain — glue 3 long-grain panels 1-1/2" × 16-1/8" × 6-1/2", crosscut 9 strips 1-3/4" wide, turn them end grain up and glue them side by side');
  expect(e.notes.slice(1).map((n) => n.split(' (')[0])).toEqual(['Board panel 1 of 3', 'Board panel 2 of 3', 'Board panel 3 of 3']);
  expect(e.unplaceable).toBe(0);
});
it('refuses when no panel can be bought', () => {
  // 3"-long stock: even one strip a panel (1.75 + 1 = 2.75) needs 3.75" glue strips.
  const e = purchase([endGrain('Board', 1.5, 16, 12)], piece(size('B', 1.5, 11.25, 3, null))).entries[0]!;
  expect(e.notes).toEqual(['Board (1-1/2" × 16" × 12") fits no pine stock — end grain, and no panel can be glued up for it']);
  expect(e.unplaceable).toBe(1);
});
```

- [ ] **Step 2: Run** `npx vitest run src/document/purchase.endGrain.test.ts` — Expected: FAIL (the old refusal note).

- [ ] **Step 3: Implement** per Global Constraints: extract the existing loop body after the end-grain check into `place(part)` (no behaviour change), add `buyable`, the block and panel paths, and the refusal. An edging strip or thin piece with end grain keeps today's note.

- [ ] **Step 4: Update the two tests** in `purchase.test.ts` that expect `has end grain — not priced as pine stock`:
  - `refuses an end-grain part rather than pricing it as long grain` (eg 3/4 × 5 × 20, stock A = 3/4 × 5-1/2 × 96): now a panel: strip 1", N = ⌈5.125/0.75⌉ = 7, panel 3/4" × 20-1/8" × 8-3/4" (7 + 6/8 + 1), glued from 4 strips. Rename to `buys an end-grain part as a two-glue-up panel (fu 561), never as long grain`; expect `notes[0]` = `'eg (3/4" × 5" × 20"): end grain — glue a long-grain panel 3/4" × 20-1/8" × 8-3/4", crosscut 7 strips 1" wide, turn them end grain up and glue them side by side'`, `notes[1]` to match `/^eg panel \(.*\): glue up from 4 strips/`, `unplaceable` 0.
  - `never glues up an end-grain part` (eg 3/4 × 8 × 20, A): N = ⌈8.125/0.75⌉ = 11, panel 3/4" × 20-1/8" × 13-1/4" (11 + 10/8 + 1), 4 strips. Rename `an end-grain part is never glued as long-grain strips of ITSELF: only its panel is (fu 561)`; expect `notes[0]` the panel note (`13-1/4"`, `crosscut 11 strips 1" wide`), and no placed id equal to `eg#glue:<digit>` (the panel's strips are `eg#glue:p1#glue:k`).

- [ ] **Step 5: Run** `npx vitest run src/document src/panels/CutList` — Expected: PASS; the identity fixture unchanged.

- [ ] **Step 6: Mutate** (each red, then revert): thickness rule → thickest overall; → thinnest always; `S`/`F` swapped (panel along the shorter side); `K` fixed at 1; block taken even when it needs a glue-up (call `place` unconditionally); `END_GRAIN_ALLOWANCE` 0; `⌈…⌉` → `⌊…⌋ + 1` (the exact-multiple case: add an assertion if this survives — `endGrain('Even', 1.5, 16, 11.875)`: S + gw = 12 = 8 × 1.5 → N = 8).

- [ ] **Step 7: Commit** `fu 561, 274: end-grain parts as single blocks or two-glue-up panels`.

### Task 2: Layout numbers; docs

**Files:** `src/panels/CutList.tsx:88-92`, `src/panels/CutList.test.tsx`; docs.

- [ ] **Step 1: Failing test** in `CutList.test.tsx`, beside `glue strips in a board layout`: an end-grain pine `Board` 1-1/2 × 16 × 12 (grain `thickness`) with stock 1-1/2 × 11-1/4 × 96 only: the panel's two strips in the Buying layout cite the board's row number (`getAllByText(n).length ≥ 2`), the same shape as the existing test (an oak board first so the row is not 1).
- [ ] **Step 2: Run** — Expected: FAIL (the strips' ids resolve to `Board#glue:p1`, unnumbered).
- [ ] **Step 3: Implement**: walk `glueStripPart` from the placed id until an id `boardNumbers` holds, or null.
- [ ] **Step 4: Run** `npx vitest run src/panels/CutList.test.tsx` — PASS.
- [ ] **Step 5: Docs**: `docs/module-map.md` (end grain in `purchase.ts`; the CutList walk); glue-ups spec §9's end-grain bullet `(fu 561, built 2026-12-14)`; fu 561 and fu 274 Status (BUILT). `npm run build` → exit 0. Commit `fu 561, 274: panel strips numbered in layouts; docs`.
