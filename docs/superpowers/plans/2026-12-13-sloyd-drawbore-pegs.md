# Drawbore pegs as cut-list pieces (fu 1057) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a derived **Pegs** block in the cut list (a row per exact peg blank, one peg per bore of every drawbored joint), its pieces packed by Buying; weight unchanged.

**Architecture:** copy the Wedges pattern (fu 751, plan `2026-12-12-sloyd-wedge-pieces.md`). A new `document/pegs.ts` derives each peg's blank from `mortiseJoints` + `drawbore` (numbers only, no `units` edge); a new `document/pegText.ts` holds every string (→ units). `cutlist.ts` builds `CutList.pegs` after the Wedges block; `purchase.ts` treats peg pieces as a fifth thin kind; `panels/CutList.tsx` renders the block. No schema change; `weight.ts` untouched.

**Tech Stack:** TypeScript, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-sloyd-drawbore-pegs-design.md`

## Global Constraints

- No schema change; `CURRENT_VERSION` stays 59. Nothing about a peg is stored. `weight.ts` is not modified.
- A document with no drawbored joint: cut list and Buying byte for byte as before; `CutList.pegs` ABSENT (never `undefined` or `[]`).
- Gate: run `mortiseJoints`/`drawbore` only when `flat.boards.some((b) => mortisesOf(b).some((m) => m.pinDiameter !== undefined))`.
- Which joints: `mortiseJoints(flat)` (world order; Definition copies and hidden parts count, inv 43) whose `drawbore(a, t, b, m)?.state === 'drawbored'`. `misaligned`, `half` and `null` give nothing.
- Pegs per joint: one per entry of `mortisePinHoles(b, m)` (a pair gives two), each with that hole's own `depth`.
- Blank per peg: length `ceilToGrid(hole.depth + PEG_DRIVE, units)`, `PEG_DRIVE = 1`; section (square, width = thickness) `m.pinDiameter + PEG_OVER`, `PEG_OVER = 1 / 16`; `diameter` `m.pinDiameter`; `grain: 'length'`; material the MORTISED part's (`b.material`).
- Rows: exact key `[material, length, section, diameter].join('|')`; sorted by material label, then length desc, section desc, diameter desc, then key; numbered from `last + 1` where `last = n + splines + keys + looseTenons + wedges rows`; piece ids `#peg:<row>.<i>`; piece length and section `ceilToTick`-ed (the row keeps exact sizes).
- Words (drafts, copy review): heading `Pegs`. Row line `${qty} × ${L} × ${S} × ${S}, ${Material}, plated to a ${D} peg, point one end` (L and S through `ceilToTick` then `formatLength`; D `formatLength` exact). Piece name `Pegs, row ${n}`. Stock label `${material} — ${T} pegs`. Folded part `the ${T} pegs`. Planing note `${name}: resaw or plane ${stock} stock to ${thickness}, then rip the pegs square with the grain along their length`.
- Layer and `→ units` rules (CLAUDE.md): `pegs.ts` imports no `units` value (type-only `Units` allowed); `pegText.ts` imports `formatLength`/`ceilToTick` from `units/length.ts`. Every new export must be imported by production code (`src/exports.test.ts`). Tests never import another test file; fixtures come from `apronTenonsFixture.ts` / `apronLooseFixture.ts` (production-importable fixture modules already used by tests).
- `npm run build` before claiming anything compiles; mutate tests resting on a count, an ordering or a rounding.
- Branch `drawbore-pegs` from master; stage explicit paths (never `git add -A`, never `git stash`).

## Review Focus

1. A `half` or `misaligned` joint (a pin on one side, or diameters differing): no pegs, and no `pegs` key when it is the only pinned joint. Pinned in Task 1.
2. A stopped pin: the peg is the stopped bore's length plus the drive, not the part's thickness. Pinned in Task 1 (1.3125 → 2-5/16").
3. A Definition placed twice: two pegs in one row (qty 2), never one. Pinned in Task 1.
4. Rough lumber (fu 271) and a sheet-good mortised part: pegs fold into the material's thin-piece lines / get a `pegs` layout, never dropped from Buying. Pinned in Task 2.
5. Weight: a pinned document's cut-list `pounds` equals the same document unpinned. Pinned in Task 1.

---

### Fixture (used by Task 1 and Task 2; copy into each test file)

Probed 2026-12-13. `frontTable()` = `addApron(linkedTableDocument(false), 'Front left', 'Front right')` with `addApron` exactly as `src/store/store.drawbore.test.ts` lines 34–40 define it (imports: `applyApronPlan, linkedTableDocument, pairNamed` from `./apronTenonsFixture`; `apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop` from `./aprons`). `pinFirst(d, spec)` = take `mortiseJoints(flatDocument(d))[0]`, its tenon part's id and `j.tenon`, return `drawborePlan(d, partId, j.tenon, spec)` (throw if a string or null). `SPEC = { diameter: 1/4, at: 5/16, draw: 1/16, from: 'min', offset: 0 }`. All parts are `pine`; the Front left leg is 1-1/2" through the bore. Measured results:

| variant | drawbored joints | bore depths | expected rows |
|---|---|---|---|
| `SPEC` | 1 (Apron → Front left) | [1.5] | `1 × 2-1/2" × 5/16" × 5/16", Pine, plated to a 1/4" peg, point one end` |
| `{ ...SPEC, spacing: 1 }` | 1 | [1.5, 1.5] | one row, qty 2 |
| `{ ...SPEC, depth: 1.3125 }` | 1 | [1.3125] | length `ceilToGrid(2.3125)` = 2-5/16" |
| `{ ...SPEC, spacing: 1, stagger: 1/8, at: 3/8 }` | 1 | [1.5, 1.5] | one row, qty 2 |
| `placedTwiceTableDocument()` (`./apronLooseFixture`) + `addApron(d0, '', '', [ids('Front left'), ids('Front right')])` with `ids(n)` = `worldParts(d0).find((b) => b.name === n && b.id.startsWith('i1/'))!.id`, then `pinFirst(…, SPEC)` | 2 (one per placement) | [1.5] each | one row, qty 2 |

`pine`'s catalog label is `Pine` (`types.ts` l.826).

### Task 0: Branch

- [ ] `git checkout -b drawbore-pegs` from master.

### Task 1: The peg blank and the Pegs block

**Files:**
- Create: `src/document/pegs.ts`, `src/document/pegText.ts`, `src/document/cutlist.pegs.test.ts`
- Modify: `src/document/cutlist.ts` (`CutList` interface after `wedges?` ~l.299; `buildCutList` tail ~l.824–832; tags beside `WEDGE_TAG` ~l.988)

**Interfaces:**
- Produces (`pegs.ts`): `export interface Peg { length: number; section: number; diameter: number; material: string }`; `export function pegsOf(flat: FlatDocument): Peg[]` (joint order, then bore order; `length` already `ceilToGrid`-ed; empty when the gate fails); `export const hasPins = (b: Board) => mortisesOf(b).some((m) => m.pinDiameter !== undefined)`.
- Produces (`pegText.ts`): `PEGS_HEADING`, `pegRowLine(qty: number, p: Peg, materialLabel: string, units: Units): string`, `pegPieceName(n: number): string`, `pegStockLabel(material: string, thickness: number, units: Units): string`, `pegPlaneNote(name: string, stock: string, thickness: string): string`.
- Produces (`cutlist.ts`): `CutList.pegs?: { rows: PegRow[]; pieces: Board[] }`, `PegRow = { key; number; qty; length; section; diameter; material; line; pieceIds }` (module-private, as `WedgeRow`); `export const isPegPiece = (id: string) => id.startsWith('#peg:')`.

- [ ] **Step 1: Write the failing tests** in `cutlist.pegs.test.ts` (Fixture above; `buildCutList(flatDocument(d))`):
  - `one drawbored joint: one row, qty 1, the line`; row `toMatchObject({ qty: 1, length: 2.5, section: 0.3125, diameter: 0.25, material: 'pine' })`.
  - `the peg is the MORTISED part's wood`: set Front left's stored `material` to `'oak'` before pinning → row material `'oak'`, line names Oak (the apron stays pine).
  - `a pair gives two pegs`; `a staggered pair: two pegs, one row`; `a stopped pin: length ceilToGrid(1.3125 + 1) = 2.3125`.
  - `never short`: for every piece `p.length >= hole depth + 1` and `p.width >= 0.3125` and `p.thickness === p.width`; same in a metric document (`units: { display: 'metric-mm', precision: 16 }` on the doc): length `ceilToGrid(2.5, METRIC)` ≥ 2.5, line in mm.
  - `pieces`: one Board per peg, `grain: 'length'`, ids `#peg:N.i` unique, `row.pieceIds` equals the pieces' ids, `isPegPiece` true for them and false for `#wedge:1.1`.
  - `a Definition placed twice → one row, qty 2`.
  - `numbered after the Wedges block`: give the Apron's pinned tenon no wedges but add a second part with a wedged through tenon (cutlist.wedges.test.ts' `apron()` board, appended to `flat.boards`) → first Pegs row number = last Wedges row number + 1; without wedges, = last part row + 1 (and after loose tenons / keys / splines by the same sum).
  - `half`: strip the mortise's pin keys (`pinDiameter`, `pinAt`, `pinFrom`, `pinOffset`) from Front left's stored mortise after pinning → `'pegs' in list === false`. `misaligned`: set the tenon's `pinDiameter` to 5/16 → `'pegs' in list === false`.
  - `no pins → 'pegs' in list === false`, and `buildCutList` of `frontTable()` deep-equals itself built before this change (compare against the list with `pegs` absent: `expect(list).not.toHaveProperty('pegs')`).
  - `weight unchanged`: `buildCutList(pinned).pounds` equals `buildCutList(unpinned).pounds` to 1e-12 (pins never enter bodies, inv 50).
- [ ] **Step 2:** `npx vitest run src/document/cutlist.pegs.test.ts` — FAIL (module not found).
- [ ] **Step 3: Implement** `pegs.ts` (constants `PEG_DRIVE`, `PEG_OVER`; `pegsOf` per Global Constraints, reading `rectTenonsOf`/`mortisesOf` to resolve the joint's features as `drawborePlan.ts` l.326 does), `pegText.ts` (the Global Constraints' words), and `pegBlockOf(doc, last)` in `cutlist.ts`, a copy of `wedgeBlockOf` (piece `length` = `ceilToTick(length)`, `width` = `thickness` = `ceilToTick(section)`). Call it after `wedges`, gated on `doc.boards.some(hasPins)`; spread `...(pegs ? { pegs } : {})` after `wedges` in the return. Header doc comment on `pegs.ts`: the one home of a peg's blank, derived, never stored (inv 55's spirit), the mortised part's wood, weight needs nothing (inv 50).
- [ ] **Step 4:** PASS; mutate (a) the state filter (`!== null` instead of `=== 'drawbored'`) → the half/misaligned tests red; (b) the count (`[holes[0]]` instead of all) → the pair test red; (c) the numbering base (omit the wedges' rows) → the numbering test red; (d) `b.material` → `a.material` → the oak test red. Restore each.
- [ ] **Step 5:** commit `fu 1057: the Pegs block in the cut list` (explicit paths).

### Task 2: Buying packs the pegs

**Files:** Modify `src/document/purchase.ts` (imports l.6 and l.11; `thinPiece` l.327; `planeNote` ~l.347; `buildPurchase` l.550–607 and l.701–718; `foldedPart` kind union l.743); Test: `src/document/purchase.pegs.test.ts`.

**Interfaces:** Consumes `CutList.pegs`, `isPegPiece`, `pegStockLabel`, `pegPlaneNote` (Task 1).

- [ ] **Step 1: Failing tests** (Task 1's fixture, `SPEC`; model each on the matching case in `src/document/purchase.wedges.test.ts`): board-foot mode — the pine line reads `… with the 5/16" pegs` (folded, fu 786); rough lumber mode — the pegs' volume is in the pine class line's net, never dropped; by-the-piece mode — one planing note `Pegs, row N: resaw or plane … stock to 5/16", then rip the pegs square with the grain along their length`, said once for a pair's 2 pieces; a sheet-good mortised part (Front left's material a sheet material from the catalog) gets a `pegs` layout; the pinned fixture's Purchase built from its list with `pegs` deleted deep-equals the unpinned fixture's Purchase (pegs are the only difference).
- [ ] **Step 2:** run, FAIL.
- [ ] **Step 3:** add `pegPieces = list.pegs?.pieces ?? []` everywhere `wedgePieces` appears (the materials set, `pegsIn`, both `thin` tables, the by-the-piece parts list, the sheet layouts with `kind: 'pegs'`), `foldedPart(t, 'pegs', …)`, `isPegPiece` in `thinPiece` and `planeNote`. Order: after wedges. Update the comments that list "splines, keys, loose tenons and wedges".
- [ ] **Step 4:** PASS; `npx vitest run src/document/purchase` all green.
- [ ] **Step 5:** commit `fu 1057: Buying packs the pegs`.

### Task 3: The panel, docs and the whole gate

**Files:** Modify `src/panels/CutList.tsx` (import `PEGS_HEADING`; the `boardNumbers` loop beside l.84; a `<section className="cutlist-pegs" aria-label={PEGS_HEADING}>` after the Wedges section, same shape, line cell `cutlist-pegs-line`), `src/styles.css` (add `.cutlist-pegs` / `.cutlist-pegs-line` to every selector list that names `.cutlist-wedges` / `.cutlist-wedges-line`); Test: `src/panels/CutList.test.tsx` (beside its Wedges case). Docs: `docs/module-map.md` (the two new files; `pegText.ts` in "The `→ units` edge, file by file"; the ONE-homes table: a peg's blank → `pegs.ts`), `docs/follow-ups.md` (1057's Status BUILT on its branch, in its entry; new **1067** a picked peg wood, stored, schema bump, ask first; new **1068** copy review of the Global Constraints' words; 1066 is the last entry today), the drawbore pins spec §4's first bullet marked done by fu 1057.

- [ ] **Step 1:** failing panel test: the `Pegs` region renders one row with its number and line; a peg-free document has no `Pegs` region; a Buying layout piece of a peg is labelled with its row number.
- [ ] **Step 2–4:** implement, PASS, then the full suite in a detached worktree (memory: run the full suite in a worktree) and `npm run build` (tsc, eslint, vite) clean, including `src/exports.test.ts` and `src/layers.test.ts`.
- [ ] **Step 5:** commit `fu 1057: the Pegs block on the page; docs`.

### After the tasks (controller)

- Whole-branch review; then the browser check in the user's Chrome on the dev server (`docs/browser-verification-drawbore-pegs.md`): a table with drawbored aprons (one single pin, one pair, one stopped) — the Pegs block, a Buying line naming the pegs, the weight the same as before pinning. Merge only on the user's say; deploy only on an explicit "merge and deploy".
