# A Labels-sheet sticker per glue-up piece — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the Labels sheet prints, after each glued part's own sticker, one sticker per piece of its glue-up, taken from the same Buying result the Cut List shows.

**Architecture:** `buildPurchase` reports each glued entry's final pieces through an optional OUT array (`glueUps`, the same pattern as its `bought` map, fu 995), so `Purchase` itself is byte for byte unchanged (the identity hashes cover its whole JSON). `labelsOf` takes them as an optional third argument and inserts a sticker per piece after its part's sticker. `LabelsSheet` takes the App's `shop` (as `CutList` does) and builds the purchase in its labels memo.

**Tech Stack:** TypeScript, React, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-glue-strip-labels-design.md` (approved 2026-12-14).

## Global Constraints

- No new words, nothing stored, no schema change. A piece sticker's name is Buying's piece name verbatim (`Top strip 1 of 2`, `Leg layer 1 of 2`, `Rail piece 1 of 2`, `Board panel strip 1 of 2`).
- A piece sticker: `number` = its part's row number; `name` = the piece's name; `size` = `formatSize([piece.length, piece.width, piece.thickness], units)` (the part sticker's order: length × width × thickness); `material` = the part's (the group's label); `grain` = `'grain along length'` (null on a plain sheet, as the part's); `project` = the document name; `copy` = null; no `finished`. `key` = `${part sticker key}#${piece.id}`.
- `Purchase` stays byte for byte (identity hashes): the pieces leave `buildPurchase` only through the out array.
- Stickers follow Buying exactly: no second glue-up rule anywhere; a planed part's BOARD pick (fu 558, `pick.strips[0] === part`) is not a glue-up and reports nothing. End-grain blocks and panels that are not themselves glued report nothing.
- A project with no glue-up: `labelsOf` output byte for byte as before (the third argument absent or empty).
- Hand-derived expectations, derivation in a comment; each new test mutated once and seen red.

## Review Focus

1. A glued row with two copies: each copy's piece stickers follow THAT copy, not all after the last (Task 2, "two copies").
2. An end-grain panel glued from strips: its strips' stickers follow the end-grain part's sticker, found by walking `glueStripPart` back from the panel id (Task 2, "end-grain panel strips").
3. The sheet before the stored shop arrives: it shows the default shop's glue-ups, then the stored shop's when App passes it (Task 2, "the sheet follows the shop prop": a rerender with a different shop changes the stickers).
4. A sheet-good or board-foot material: no glue-ups, no extra stickers (Task 1, "only by the piece").
5. Page count and Start at with piece stickers included (Task 2, "the sheet counts piece stickers").

---

### Task 1: Buying reports its glue-ups

**Files:**
- Modify: `src/document/purchase.ts` (`buildPurchase`'s signature, `byThePiece`'s parameters and its end ~:796)
- Test: create `src/document/purchase.glueUps.test.ts` (helpers as `purchase.glueInPlace.test.ts`: `size`, `shopWith`, `docOf` with kerf 0.125, `purchaseOf`, `piece`)

**Interfaces:**
- Produces: `export interface GlueUp { partId: string; pieces: Board[] }`; `buildPurchase(doc, list, shop, hardwareList = [], bought = new Map(), glueUps: GlueUp[] = []): Purchase` — `glueUps` is filled (pushed), one item per `glued` entry whose final pick is a glue-up, materials in Buying's order, then `glued` order (parts order); `partId` is `glued`'s part id (the panel id for an end-grain panel), `pieces` the pick's `strips`. `Purchase` and `PurchaseEntry` unchanged.

- [ ] **Step 1: Write the failing tests** — `describe('Buying reports its glue-ups (fu 563)')`:
  - `'a too-wide Top on the default list: 2 strips'`: `Top` 3/4 × 22 × 40, `defaultShop()` → `glueUps` (the out array) toEqual one item, `partId 'Top'`, pieces' `[name, length, width, thickness]` = `[['Top strip 1 of 2', 41, 11.125, 0.75], ['Top strip 2 of 2', 41, 11.125, 0.75]]` (22/2 + 1/8; 40 + 1; default pine's widest 3/4" is 11-1/4").
  - `'a planed part's board is not a glue-up'`: fu 558's Shelf with `S(30), B(20)` (board wins) → `glueUps` `[]`; with `S(20), B(30)` → one item, 2 strips.
  - `'a lamination and a scarf'`: stock `size('A', 0.75, 5.5, 96, null)`; `Leg` 1.5 × 4 × 30 (too thick) → item names start `Leg layer 1 of`; `Rail` 0.75 × 3 × 150 (too long) → names start `Rail piece 1 of`; each item's piece count equals the N in that part's Buying note (`laminate from N layers`, `scarf from N pieces`) — the stickers agree with Buying.
  - `'end grain: a glued panel reports its strips; a block reports nothing'`: `endGrain('Board', 1.5, 16, 12)` with `A 0.75×11.25×96, B 1.5×11.25×96, Q 3.5×3.5×96` (all null) → one item, `partId 'Board#glue:p1'`, names `['Board panel strip 1 of 2', 'Board panel strip 2 of 2']`; `endGrain('Mallet head', 5, 3, 3)` → `[]`.
  - `'only by the piece'`: a too-big plywood (sheet) part and a wide oak (board-foot) part → `glueUps` `[]`.
  - `'Purchase is unchanged'`: for the Top case, `buildPurchase` with and without the out array → toEqual (the result never carries it).
- [ ] **Step 2: Run** `npx vitest run src/document/purchase.glueUps.test.ts` — FAIL (the array stays empty).
- [ ] **Step 3: Implement**: pass the array into `byThePiece`; after its final `packMaterial`, push from `glued` (skip a pick whose `strips[0]` is the entry's own part — the board pick; carry the part id when pushing to `glued`). Doc comment on the parameter: fu 563, the Labels sheet's source.
- [ ] **Step 4: Run** the file — PASS; `npx vitest run src/document/purchase src/document/glue src/document/bandFreeIdentity` — green, every hash unchanged.
- [ ] **Step 5: Mutate** (each red, restore): report the board pick too → `'a planed part's board'` red; report `plan.strips` (the default) instead of the final pick → the priced S(20) case red.
- [ ] **Step 6: Commit** `fu 563: Buying reports its glue-ups`.

### Task 2: the stickers and the sheet

**Files:**
- Modify: `src/document/labels.ts` (`labelsOf`), `src/panels/LabelsSheet.tsx` (prop `shop`, memo), `src/App.tsx:1232` (pass `shop={shop}`)
- Test: `src/document/labels.test.ts` (new describe), `src/panels/LabelsSheet.test.tsx` (new tests)
- Docs: `docs/module-map.md` (`labels.ts`, `purchase.ts`, `LabelsSheet.tsx` lines), fu 563 status line in its entry

**Interfaces:**
- Consumes: `GlueUp` and `buildPurchase`'s out array (Task 1); `glueStripPart` (purchase.ts).
- Produces: `labelsOf(flat: FlatDocument, list: CutList, glueUps: readonly GlueUp[] = []): PartLabel[]`; `LabelsSheet({ onClose, shop = defaultShop() }: { onClose: () => void; shop?: ShopSettings })`.

- [ ] **Step 1: Write the failing tests** — in `labels.test.ts`, `describe('glue-up piece stickers (fu 563)')`, each building `glueUps` by passing an out array to `buildPurchase(flat, list, shop, [], new Map(), glueUps)`:
  - `'a too-wide Top: its sticker, then its two strips'`: `Top` 3/4 × 22 × 40 pine, default shop → labels `[name, number, size, copy]` = `[['Top', 1, '40" × 22" × 3/4"', null], ['Top strip 1 of 2', 1, '41" × 11-1/8" × 3/4"', null], ['Top strip 2 of 2', 1, '41" × 11-1/8" × 3/4"', null]]`; strips' `material` `'Pine'`, `grain` `'grain along length'`, no `finished` key; keys unique.
  - `'two copies'`: `Top A` and `Top B` (same size, one row qty 2) → names in order `Top A`, `Top A strip 1 of 2`, `Top A strip 2 of 2`, `Top B`, `Top B strip 1 of 2`, `Top B strip 2 of 2`; the two part stickers' copy lines `1 of 2`, `2 of 2`.
  - `'end-grain panel strips'`: `endGrain('Board', 1.5, 16, 12)` (Task 1's shop) → names `['Board', 'Board panel strip 1 of 2', 'Board panel strip 2 of 2']`.
  - `'no glue-up: byte for byte'`: the existing `doc` of `labelsOf (part labels spec §2)` → `labelsOf(doc, list, glueUpsOf(doc))` toEqual `labelsOf(doc, list)`.
  In `LabelsSheet.test.tsx`:
  - `'the sheet prints piece stickers after their part'`: replace the document with one `Top` 3/4 × 22 × 40 pine → `count()` `'3 labels on 1 sheet'`; the filled cells' `.labels-name` texts `['Top', 'Top strip 1 of 2', 'Top strip 2 of 2']`.
  - `'the sheet follows the shop prop'`: fu 558's Shelf (3/4 × 10 × 36) with a shop pricing `S(20)`, `B(30)` → 3 labels; rerender with `S(30)`, `B(20)` → 1 label.
- [ ] **Step 2: Run** `npx vitest run src/document/labels.test.ts src/panels/LabelsSheet.test.tsx` — the new tests FAIL (no piece stickers; `labelsOf` ignores the argument).
- [ ] **Step 3: Implement** `labelsOf`'s third argument: index the glue-ups by their ROOT part id (walk `glueStripPart` until it returns null), keep order; after each part sticker pushed for `row.boardIds[k - 1]`, push that board's pieces' stickers per Global Constraints. `LabelsSheet`: optional `shop` prop, `buildPurchase(flat, list, shop, [], new Map(), glueUps)` in the labels memo (deps `doc`, `shop`, `withHardware`), the glue-ups passed to `labelsOf`. `App.tsx`: `<LabelsSheet … shop={shop} />`.
- [ ] **Step 4: Run** the two files — PASS; then `npx vitest run src/document/labels src/panels/LabelsSheet src/panels/sheetEscape src/exports src/layers` — green.
- [ ] **Step 5: Mutate** (each red, restore): push pieces after the ROW's last copy instead of each copy → `'two copies'` red; key the index by `partId` without the walk → `'end-grain panel strips'` red; drop `shop` from the memo deps → `'the sheet follows the shop prop'` red.
- [ ] **Step 6: Docs and build**: module-map lines (one clause each); fu 563 `**Status:**` BUILT line in its entry (`grep -n '^\*\*563\. '`); `npm run build` clean.
- [ ] **Step 7: Commit** `fu 563: a Labels-sheet sticker per glue-up piece`.

### Task 3: whole-branch check

- [ ] Full suite in a detached worktree with symlinked `node_modules`; timing guards re-run alone if red under load.
- [ ] Fresh whole-branch review (opus) with the spec, this plan and its Review Focus.
- [ ] Browser check on the dev server (`localhost:5199`, the user's Chrome, Claude driving): a NEW test project with a too-wide part (3/4" × 22" × 40" pine) → Labels shows the part sticker then two strip stickers on a 5160 sheet; record in `docs/browser-verification-glue-strip-labels.md`. Leave the test project in place.
- [ ] Merge and deploy only on the user's explicit "merge and deploy".
