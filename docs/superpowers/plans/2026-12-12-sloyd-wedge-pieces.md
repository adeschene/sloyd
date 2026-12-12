# Wedges as cut-list pieces (fu 751) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a derived **Wedges** block in the cut list (a row per exact blank), its pieces packed by Buying, the wedges' wood counted in weight.

**Architecture:** copy the Keys / Loose tenons pattern. A new `document/wedges.ts` computes each wedge's blank and each part's
wedge fills (numbers only); a new `document/wedgeText.ts` holds every string (→ units). `cutlist.ts` builds `CutList.wedges`
after the Loose tenons block; `purchase.ts` treats wedge pieces as a fourth thin kind; `weight.ts`' `jointFills` adds an empty fill of NEGATIVE
volume (wood the bodies carve away, put back); `panels/CutList.tsx` renders the block. No schema change.

**Tech Stack:** TypeScript, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-sloyd-wedge-pieces-design.md`

## Global Constraints

- No schema change; `CURRENT_VERSION` stays 55. Nothing about a wedge is stored.
- A document with no BUILT wedged rect tenon: cut list, Buying and weight byte for byte as before; `CutList.wedges` ABSENT (never `undefined` or `[]`).
- Which tenons: `builtRectTenons(b)` of every board of the FLAT document (hidden parts and Definition copies count, inv 43), `t.wedges !== undefined`. Seated or not.
- Blank per wedge: length `ceilToGrid(t.wedgeDepth + WEDGE_DRIVE, units)`, `WEDGE_DRIVE = 0.5`; width `t.thickness` exact; thickness `Math.max(WEDGE_FAT_FACTOR * t.wedgeKerf, WEDGE_FAT_MIN)`, `WEDGE_FAT_FACTOR = 3`, `WEDGE_FAT_MIN = 3 / 16`; `grain: 'length'`; material the part's.
- Row line (draft words): `${qty} × ${L} × ${W} × ${T}, ${Material}, cut to a wedge, trim flush`, L and W through `ceilToTick` then `formatLength`, T `formatLength`. Heading `Wedges`. Piece name `Wedges, row ${n}`. Stock label `${material} — ${T} wedges`. Folded part `the ${T} wedges`. Planing note `${name}: resaw or plane ${stock} stock to ${thickness}, then cut the wedges with the grain along their length`.
- Layer and `→ units` rules (CLAUDE.md): `wedges.ts` imports no `units` (except type-only `Units`); `wedgeText.ts` imports `formatLength`/`ceilToTick` from `units/length.ts`. New exports must be imported by production code (`src/exports.test.ts`).
- `npm run build` before claiming anything compiles; mutate tests resting on an ordering, a floor or a rounding.

## Review Focus

1. A FAULTED wedged tenon (e.g. `wedgeDepth >= length`): no wedges, no fill (its kerfs are not drawn). Pinned in Task 1 and Task 3.
2. Metric units: the blank's length rounds UP on the metric grid, the line prints mm. Pinned in Task 1.
3. A Definition with two placements: twice the wedges (flat walk), one row. Pinned in Task 1.
4. Rough lumber (fu 271, `isRough`): the wedges fold into the thinnest quarter-class line of their material, never dropped from Buying. Pinned in Task 2.
5. A part with no density: the restoring fill adds nothing and names nothing (as `fillDelta` treats the part). Pinned in Task 3.

---

### Task 0: Branch

- [ ] `git checkout -b wedge-pieces` from master (implementation never on master; merge `--no-ff` later).

### Task 1: The blank and the Wedges block

**Files:**
- Create: `src/document/wedges.ts`, `src/document/wedgeText.ts`, `src/document/cutlist.wedges.test.ts`
- Modify: `src/document/cutlist.ts` (interface `CutList` ~l.270, `buildCutList` tail ~l.796, tags ~l.975)

**Interfaces:**
- Produces (`wedges.ts`): `export interface Wedge { length: number; width: number; thickness: number; material: string }`;
  `export function wedgesOf(flat: FlatDocument): Wedge[]` (every wedge, board order then tenon order, one entry per wedge,
  `length` already `ceilToGrid`-ed); `export const hasWedges = (b: Board) => builtRectTenons(b).some((t) => t.wedges !== undefined)`.
- Produces (`wedgeText.ts`): `WEDGES_HEADING`, `wedgeRowLine(qty, w: Wedge, materialLabel, units)`, `wedgePieceName(n)`,
  `wedgeStockLabel(material, thickness, units)`, `wedgePlaneNote(name, stock, thickness)`.
- Produces (`cutlist.ts`): `CutList.wedges?: { rows: WedgeRow[]; pieces: Board[] }` with
  `WedgeRow = { key; number; qty; length; width; thickness; material; line; pieceIds }` (module-private types, as
  `LooseTenonRow`); `export const isWedgePiece = (id: string) => id.startsWith('#wedge:')`.

- [ ] **Step 1: Write the failing tests** in `cutlist.wedges.test.ts`. Fixture: weight.test.ts' apron —
  `createBoard({ material: 'oak', length: 20, width: 5, thickness: 1, rectTenons: [{ id: 't', end: 'max', length: 2, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25, wedges: 2, wedgeDepth: 1.5, wedgeKerf: 1/16 }] })`.
  - `one wedged tenon: one row, qty 2, '2 × 2" × 1/2" × 3/16", Oak, cut to a wedge, trim flush'`; row `{ length: 2, width: 0.5, thickness: 0.1875, material: 'oak' }`.
  - `the fat end: 3 × kerf (1/8" → 3/8"), floored at 3/16" (1/32" → 3/16")`.
  - `length never short: wedgeDepth 1.53 → ceilToGrid(2.03) and ≥ 2.03`; same in a metric document (line in mm).
  - `pieces: one Board per wedge, grain 'length', ids '#wedge:N.i' unique, row.pieceIds === piece ids, isWedgePiece true`.
  - `two parts with equal tenons → one row qty 4; different kerf → two rows, sorted by material label then size descending`.
  - `numbered after the Loose tenons block` (and after the parts when no other block): first wedge row = last other number + 1.
  - `a Definition placed twice (flatDocument) → twice the wedges`.
  - `a faulted wedged tenon (wedgeDepth 2.5 ≥ length 2) → no wedges key`; `no wedged tenon → 'wedges' in list === false`.
- [ ] **Step 2:** `npx vitest run src/document/cutlist.wedges.test.ts` — FAIL (module not found).
- [ ] **Step 3: Implement** `wedges.ts`, `wedgeText.ts` (Global Constraints' words), and `wedgesOf`-backed `wedgeBlockOf(doc, last)` in
  `cutlist.ts`, a copy of `keysOf`'s shape (exact key `[material, length, width, thickness].join('|')`; piece length and width
  `ceilToTick`-ed). Call it after `looseTenons`, `last = n + splines + keys + looseTenons rows`, gated on `doc.boards.some(hasWedges)`; spread `...(wedges ? { wedges } : {})` into the return.
- [ ] **Step 4:** the test file PASSES; mutate the floor (`Math.max` → first argument) and the gate ordering (number from `n`) and see red.
- [ ] **Step 5:** commit `fu 751: the Wedges block in the cut list` (explicit paths).

### Task 2: Buying packs the wedges

**Files:** Modify `src/document/purchase.ts` (`thinPiece` l.326, `planeNote` l.341, `buildPurchase` l.543–605 and l.700–706, `foldedPart` kind union); Test: `src/document/purchase.wedges.test.ts`.

**Interfaces:** Consumes `CutList.wedges`, `isWedgePiece`, `wedgeStockLabel`, `wedgePlaneNote`, `wedgePieceName` (Task 1).

- [ ] **Step 1: Failing tests** (Task 1's fixture, default shop): board-foot mode — the oak 1" line reads `… with the 3/16" wedges`
  (folded, fu 786); rough lumber mode — the wedges' volume appears in the oak class line's net (fold, fu 271); by-the-piece mode — one planing note `Wedges, row N: resaw or plane … stock to 3/16", then cut the wedges with the grain along their length`, said once for 4 pieces;
  a sheet material (plywood part with a wedged tenon) gets a `wedges` layout; the wedged fixture's Purchase built from its list with `wedges` removed deep-equals its UNWEDGED twin's Purchase (kerfs change no part size), so wedges are the only difference.
- [ ] **Step 2:** run, FAIL.
- [ ] **Step 3:** add `wedgePieces = list.wedges?.pieces ?? []` everywhere `loosePieces` appears (materials set, `piecesIn`, the `thin` tables of both board-foot and sheet branches, the by-the-piece parts list), `foldedPart(t, 'wedges', …)`, `isWedgePiece` in `thinPiece` and `planeNote`. Order: after loose tenons.
- [ ] **Step 4:** PASS; `npx vitest run src/document/purchase` all green.
- [ ] **Step 5:** commit `fu 751: Buying packs the wedges`.

### Task 3: Weight counts the wedges' wood

**Files:** Modify `src/document/weight.ts` (`SplineFill` l.82, `fillDelta` l.92, `jointFills` l.150, header comment), `src/document/wedges.ts`; Test: `src/document/weight.test.ts` (the `wedge kerfs` describe, l.168).

**Interfaces:** Produces `wedgeFills(flat: FlatDocument): Map<string, SplineFill[]>` in `wedges.ts`: per built wedged tenon of a
part, one fill `{ volume: -(t.wedges * t.wedgeKerf * t.wedgeDepth * t.thickness), material: null }`. NO new field on
`SplineFill`: every fills reader (`fillDelta`, `weightByMaterial`; grep confirmed these are the only two that branch on
`material === null`) computes `-pounds(volume, own)` for an empty fill, which is linear, so a negative volume ADDS the kerf's
wood at the part's density in both, and a part with no density takes nothing. Document the sign on `SplineFill` (a negative
volume is wood restored: a wedge, fu 751). A `restore` flag was rejected: `weightByMaterial` reads fills without `fillDelta` and
would subtract it a second time.

- [ ] **Step 1: Tests.** CHANGE the existing test (the spec supersedes through-tenons §10 item 9): `woodVolume(plain) - woodVolume(wedged)` still equals the kerf volume (the model keeps the kerfs), but `weightOf(flat([wedged])).pounds` now equals `weightOf(flat([plain])).pounds` to 1e-12. New: `selectionWeight` agrees; the cut list's oak group pounds agree with `weightOf`; a faulted wedged tenon weighs as the kerf-free body (no fill); a material with no density → `pounds` 0 contribution and `unweighed` unchanged from before; `weightByMaterial(flat).get('oak')` equals `weightOf(flat).pounds` on the wedged fixture (and on a two-material fixture, sums agree).
- [ ] **Step 2:** run, FAIL on the equality.
- [ ] **Step 3:** implement; gate in `jointFills` on `flat.boards.some(hasWedges)`; update the header bullet (inv 63's fills list).
- [ ] **Step 4:** PASS; mutate the sign (positive volume) and see red in BOTH `weightOf` and `weightByMaterial` tests.
- [ ] **Step 5:** commit `fu 751: the wedges' wood back in the weight`.

### Task 4: The panel, docs and the whole gate

**Files:** Modify `src/panels/CutList.tsx` (import, `boardNumbers` loop l.79, a `<section className="cutlist-wedges">` after Loose tenons), `src/styles.css` l.1522–1532 (add `.cutlist-wedges` to each selector list); Test: the CutList panel test that covers Keys (find with `grep -ln KEYS_HEADING src/panels/*.test.tsx`), add a Wedges case. Docs: `docs/module-map.md` (the two new files; `wedgeText.ts` in "The `→ units` edge, file by file"; the ONE-homes table: wedge blank and fills → `wedges.ts`), `docs/follow-ups.md` (751 Status BUILT on its branch; new **1053** picked wedge wood and typed fat end, ask first; new **1054** copy review of the Global Constraints' words), `docs/invariants.md` / condensed / CLAUDE.md inv 63's fills list if it names the fill sources (read first).

- [ ] **Step 1:** failing panel test: the `Wedges` section renders one row `N` + the line; a wedge-free document has no `Wedges` region; a Buying layout piece of a wedge is labelled with its row number.
- [ ] **Step 2–4:** implement, PASS, then `npm test` (all green; re-run timing guards quietly) and `npm run build` (tsc, eslint, vite) clean, including `src/exports.test.ts` and `src/layers.test.ts`.
- [ ] **Step 5:** commit `fu 751: the Wedges block on the page; docs`.

### After the tasks (controller)

- Whole-branch review; then the browser check in the user's Chrome on the dev server (`docs/browser-verification-wedge-pieces.md`): a trestle with two through-wedged stretchers — the Wedges block, a Buying line naming the wedges, the weight unchanged vs the same trestle unwedged. Merge and deploy only on the user's "merge and deploy".
