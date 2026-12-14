# A stored glue-up on the part (fu 556) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `Board.glueUp?: { strips: number }`, set in Properties, governs that part's edge glue-up in the cut list, both Buying modes and
the Labels sheet; parts without it are byte for byte as today.

**Architecture:** One stored integer, SHARED (inv 45). One new home, `src/document/glueStrips.ts`, owns an edge glue-up's strip
geometry and the "does it apply" rule; `gluePlan` (derived), the cut list, Buying and Properties all read it. Schema 61 for the
refusal gate.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-stored-glue-up-design.md` (approved 2026-12-14; its "Builder check" section binds).

## Global Constraints

- `glueUp` is ABSENT when unset: never `undefined`/`null` as a stored value; every output for a part without it is byte for byte as
  today (the identity-hash suites, e.g. `bandFreeIdentity.test.ts`, must stay green UNCHANGED).
- Strips: an integer `2 ≤ N ≤ GLUE_MAX_STRIPS` (24). Malformed → key DROPPED on load; well-formed on a part where it does not apply
  (grain `'thickness'`, a sheet-good material) → KEPT and ignored by every output.
- Strip i of N (1-based): id `${part.id}#glue:${i}`, name `${part.name} strip ${i} of ${N}`, thickness = part thickness, width =
  `grainFootprint(part).h / N + glueWidth`, length = `grainFootprint(part).w + glueLength`, from the CORE-sized part for a banded part.
- `CURRENT_VERSION = 61`; the 60→61 step adds nothing.
- New words (copy review owed, verbatim):
  - cut list setup line: `Glue up from ${N} strips, each ${formatSize([t, w, l], units)}`
  - Buying note: `${name} (${partDims}): glue up from ${N} strips, ${formatSize([t, w, l], units)} — as set on the part`
  - Buying refusal: `${name} (${partDims}) fits no ${label.toLowerCase()} stock — its ${N} glue-up strips are ${formatSize([w, l], units)}`
  - Properties: heading `Glue-up`; button `Glue up from strips`; field label `Strips`; button `Remove glue-up`; line
    `${N} strips, each ${formatSize([t, w, l], units)}`; ignored sentence (end grain) `End grain is not glued up from strips: this setting is ignored.`
    / (sheet good) `A sheet good is not glued up from strips: this setting is ignored.`; out-of-range refusal `Enter a whole number of strips from 2 to 24`.
- Generate's `DESIGN_SCHEMA` is NOT changed (fu 322).
- Layer rule: `glueStrips.ts` produces no string a person reads, so it does NOT import `units`.

## Review Focus

1. A LINKED part (Shape): set on one user, the partner and a save/load round trip keep it (validation lives in `validateSharedFields`).
2. A BANDED part: strips from the core, identical in cut list, Buying and Properties.
3. A stored N whose strips no listed size holds: Buying refuses with its own note; never a derived fallback.
4. ROUGH board-foot mode: strip area counted per class (and in `tooThick`), and the Labels sheet still gets the stickers.
5. Material changed to a sheet good (or grain to end grain) with a glue-up stored: ignored everywhere, Properties says why.

---

### Task 1: The field, its load rules, link plumbing, schema 61

**Files:**
- Modify: `src/document/types.ts` (`Board`, `Shape`: `glueUp?: BoardGlueUp`; export `interface BoardGlueUp { strips: number }`)
- Modify: `src/document/links.ts` (`LINK_FIELDS.glueUp = 'shared'`; `_sharedPrimitives` exclusion; `sharedOf`, `sharedPatch`
  (present-`undefined` = removal, as `lean`), `sameShared` (by value; absent equals absent only); the doc comment above `_sharedPrimitives`)
- Modify: `src/document/treeEdit.ts` `groupSignature`: `k === 'glueUp' ? (b.glueUp ? String(b.glueUp.strips) : '')`
- Modify: `src/document/document.ts` (`validateSharedFields`: `validateGlueUp`; `CURRENT_VERSION = 61`, a `v61` paragraph above it)
- Modify: `docs/versioning.md` (60→61 row)
- Test: `src/document/storedGlueUp.load.test.ts` (new), `src/document/links.glueUp.test.ts` (new)

**Interfaces:**
- Produces: `Board.glueUp?: BoardGlueUp`, `Shape.glueUp?`, `CURRENT_VERSION === 61`; `GLUE_MAX_STRIPS` stays exported from
  `purchase.ts` until Task 2 moves it (validation imports it from wherever it lives then; if importing `purchase.ts` from `document.ts`
  would cycle, define the 24 bound in `glueStrips.ts` NOW (Task 2's file, created here with only the constant) and re-export it from
  `purchase.ts`).

- [ ] **Step 1: Write the failing tests** (`storedGlueUp.load.test.ts`, raw documents through `migrateDocument`, fixture style of
  `pegWood.load.test.ts`):
  - `CURRENT_VERSION is 61`; `a version 62 file is refused`.
  - `{ strips: 4 } loads` on a plain part AND on a Shape (a shaped part's resolved board has `glueUp.strips === 4`).
  - Each malformed value drops the KEY, keeps the part: `{ strips: 1 }`, `{ strips: 25 }`, `{ strips: 2.5 }`, `{ strips: '4' }`,
    `{}`, `4`, `null` → `'glueUp' in part === false`.
  - `kept on an end-grain part` (grain `'thickness'`, `{ strips: 3 }` stays) and `kept on a sheet good`.
  - `a v60 document without glueUp loads as before but the version` (JSON equal after zeroing `version`).
  - `a stored value is a fresh object with only strips` (`{ strips: 3, extra: 1 }` → `{ strips: 3 }`).
  `links.glueUp.test.ts`: `glueUp is SHARED`; `sameShared` false for 3 vs 4 and for 3 vs absent, true for absent vs absent;
  `sharedOf` copies to a fresh object and omits the key when absent; `sharedPatch({ glueUp: undefined })` keeps a present
  `undefined` (removal) and `sharedPatch({})` has no key.
- [ ] **Step 2: Run** `npx vitest run src/document/storedGlueUp.load.test.ts src/document/links.glueUp.test.ts` — FAIL.
- [ ] **Step 3: Implement.** `validateGlueUp(raw): BoardGlueUp | undefined` returns `{ strips }` only for an object whose `strips` is
  an integer in 2..24; spread into `fields` as `...(glueUp ? { glueUp } : {})` LAST (key order of every existing part unchanged).
  Harm paragraph for v61: a v60 build rebuilds shared fields key by key and drops `glueUp`; the next autosave erases every stored
  glue-up silently, so a v61 file must be refused by a v60 build.
- [ ] **Step 4: Run** the two files, then `npx vitest run src/document src/store` — PASS. A test pinning `60` as CURRENT is updated
  only where it asserts "current"; never one pinning a historical step. `npx tsc -b` clean.
- [ ] **Step 5: Commit** `fu 556 T1: Board.glueUp, its load rules, links, schema 61`.

### Task 2: ONE strip geometry, and the cut list

**Files:**
- Create: `src/document/glueStrips.ts`
- Modify: `src/document/purchase.ts` (`gluePlan`'s `stripsOf` → `glueStrips`; `GLUE_TAG`, `GLUE_MAX_STRIPS`, `GlueAllowances` move
  here and are imported; `glueStripPart` unchanged in behaviour)
- Modify: `src/document/cutlist.ts` (`rowKey`, `stockInchesOf`, the row's `setup`)
- Test: `src/document/glueStrips.test.ts` (new), `src/document/cutlist.storedGlueUp.test.ts` (new)

**Interfaces:**
- Produces (`glueStrips.ts`):
  - `export const GLUE_MAX_STRIPS = 24; export const GLUE_TAG = '#glue:';`
  - `export type GlueAllowances = Pick<SloydDocument['stock'], 'glueWidth' | 'glueLength'>;`
  - `export function glueStrips(part: Board, n: number, allow: GlueAllowances): Board[]` — the exact object literal `gluePlan`'s
    `stripsOf` builds today, same key order (identity hashes).
  - `export function glueUpStrips(part: Board): number | null` — `part.glueUp.strips` when present, the material is not a sheet good
    and the grain is not `'thickness'`; else `null`.
  - `export function stockFace(part: Board, allow: GlueAllowances): number` — the strips' summed `length × width` when
    `glueUpStrips(part) !== null`, else `part.length × part.width`.

- [ ] **Step 1: Write the failing tests.**
  `glueStrips.test.ts`: a 40 × 22 × 3/4 part, N 4, allowances 1/8 and 1 → 4 strips, each `width 5.625`, `length 41`, `thickness 0.75`,
  ids `p#glue:1..4`, names `Top strip 1 of 4`…; grain `'width'` swaps the footprint (a 22 × 40 part across gives the same strips);
  `glueUpStrips` null for absent, end grain, a sheet good (`plywood` built-in id), N otherwise; `stockFace` 4 × 5.625 × 41 vs 40 × 22.
  `cutlist.storedGlueUp.test.ts` (through `buildCutList(flatDocument(doc))`):
  - the row's `setup` ends with `Glue up from 4 strips, each 3/4" × 5-5/8" × 41"`; metric project → the mm form (`19 × 143 × 1041 mm`,
    compute through `formatSize` in the test only if the hand value is checked first by hand).
  - two parts equal but for glue-up (3 vs 4, and 4 vs none) → two rows; two with 4 → one row of qty 2.
  - the row's `stockInches` is 4 × 0.75 × 5.625 × 41 (= 691.875), not 660; the group's equals the sum.
  - a BANDED part: strips from the core (band thickness from an existing banding fixture; expected width `(core width)/N + 1/8`).
  - an end-grain part and a sheet-good part with a stored glue-up: row, key and stock exactly as without it.
- [ ] **Step 2: Run** both files — FAIL.
- [ ] **Step 3: Implement.** `glueStrips.ts` per the Interfaces (imports `grainFootprint` from `nesting.ts`, `isSheetGood`; no `units`).
  `gluePlan` builds via `glueStrips(part, n, allow)`. `cutlist.ts`: `rowKey` appends `glue:${n}` only when `glueUpStrips(board)` is
  not null (after every existing tail); `stockInchesOf(board, allow)` uses `stockFace(board, allow) × thickness` for a solid;
  the row's `setup` appends the line from `glueStrips(cut, n, doc.stock)[0]` (the core-sized `cut`).
- [ ] **Step 4: Run** the two files, then `npx vitest run src/document` — PASS, every identity hash unchanged. `npx tsc -b` clean.
- [ ] **Step 5: Mutate** (each must turn a test red, then restore): `rowKey` without the tail; `stockInchesOf` back to the part's
  volume; the strips from `board` instead of `cut`; `glueUpStrips` ignoring the grain.
- [ ] **Step 6: Commit** `fu 556 T2: glueStrips.ts, the one strip geometry; the cut list prints and counts a stored glue-up`.

### Task 3: Buying

**Files:**
- Modify: `src/document/purchase.ts` (`byThePiece`'s `place`; `buildPurchase`'s board-foot branch and rough sums)
- Test: `src/document/purchase.storedGlueUp.test.ts` (new)

**Interfaces:**
- Consumes: `glueStrips`, `glueUpStrips`, `stockFace` (Task 2).
- Produces: a stored glue-up's `GlueUp` (`{ partId, pieces }`) in `buildPurchase`'s `glueUps` out array in BOTH modes.

- [ ] **Step 1: Write the failing tests** (default pine list `1×N` sizes, project allowances 1/8 and 1, priced where a test needs it):
  - `a stored 4 replaces the derived 2` on a 40 × 22 × 3/4 Top (derived would be 2): note
    `Top (3/4" × 22" × 40"): glue up from 4 strips, 3/4" × 5-5/8" × 41" — as set on the part`; layouts hold 4 strips.
  - `a part that fits a board is still glued when stored` (a 40 × 5 × 3/4 shelf with N 2: two `2-5/8"` strips, no board).
  - `never glued in place of planing`: a stored part with prices where planing would win the fu 558 race → still its N strips.
  - `thickness by price`: two thicknesses hold a strip; the dearer default loses to the cheaper only when strictly cheaper (reuse the
    `purchase.glueByPrice.test.ts` prices); the count stays N.
  - `no size holds a strip → refusal`: an N whose strip is longer than every size → `Top (3/4" × 22" × 40") fits no pine stock — its
    4 glue-up strips are 5-5/8" × 41"`, `unplaceable` 1, no derived glue-up.
  - `glueUps carries the stored strips` (by the piece).
  - `board-foot plain`: the material's net is the strips' volume (691.875 in³ for the Top), and `glueUps` gets its 4 strips.
  - `board-foot rough`: the class area is 4 × 5.625 × 41 (not 880); a too-thick stored part (past the table) counts strips × T;
    `glueUps` gets the strips (pushed before the rough branch returns).
  - `sheet goods never`: a stored glue-up on plywood changes nothing and pushes nothing.
  - every existing purchase suite green unchanged.
- [ ] **Step 2: Run** `npx vitest run src/document/purchase.storedGlueUp.test.ts` — FAIL.
- [ ] **Step 3: Implement.** In `place` (before the `t === undefined` branch), when `glueUpStrips(part) !== null` and the part is no
  edging strip or thin piece: every thickness `thickEnough` for the part with a size where `fitsStock(length, s.length)` and
  `fitsStock(width, s.width)` hold one strip, ascending; none → the refusal note, `unplaceable += 1`; else `pushGlued(part,
  { thickness: first, across: grainFootprint(part).h, strips, others }, storedTexts)` where `storedTexts` gives the note and then
  `planeText`'s note when the picked thickness reads thicker. Board-foot: before `if (isRough(buying))`, push each solid part of `m`
  (`stock.slice(0, doc.boards.length)`) with `glueUpStrips` set to `glueUps`; in the rough loop use `stockFace(b, doc.stock)` for the
  area and `stockFace(b, doc.stock) * b.thickness` for `tooThick`.
- [ ] **Step 4: Run** the file, then `npx vitest run src/document src/panels/CutList* src/panels/Labels*` — PASS.
- [ ] **Step 5: Mutate**: the stored branch after the board branch; the fallback to `gluePlan` on refusal; the push after the rough
  return; the rough area left as `length × width`.
- [ ] **Step 6: Commit** `fu 556 T3: Buying buys a stored glue-up's strips in both modes`.

### Task 4: Properties, and Refine's carry

**Files:**
- Create: `src/panels/GlueUp.tsx`
- Modify: `src/panels/Properties.tsx` (single-part view: `<GlueUp board={board} />` after `<Lean boards={[board]} />`, inside `EditLock`)
- Modify: `src/document/generated.ts` (`GeneratedPart.glueUp?: BoardGlueUp`, TS-only like `grain`; `convertPart` spreads it LAST
  into the board's fields when present), `src/document/featureCarry.ts` `carryFromOriginal` (strip incoming `glueUp`; set
  `...(hit.glueUp ? { glueUp: { ...hit.glueUp } } : {})` beside `grain`)
- Modify: the store's patch apply ONLY if Step 2 shows `updateBoard(id, { glueUp: undefined })` leaves a key (plain or Shape)
- Test: `src/panels/GlueUp.test.tsx` (new), `src/document/featureCarry.glueUp.test.ts` (new)

**Interfaces:**
- Consumes: `glueStrips`, `glueUpStrips`, `coreSize` (banding.ts), the store's `updateBoard`.

- [ ] **Step 1: Write the failing tests.**
  `GlueUp.test.tsx` (render Properties' single-part view with the store, style of `Lean.test.tsx`):
  - a solid long-grain part with none → button `Glue up from strips`; clicking stores `{ strips: 2 }`, ONE undo step.
  - with 4 → field `Strips` shows 4, line `4 strips, each 3/4" × 5-5/8" × 41"`; typing 6 + Enter stores 6; typing 1 or 25 is refused
    with `Enter a whole number of strips from 2 to 24` and the stored 4 stays; `Remove glue-up` removes the KEY (`'glueUp' in part`
    false), one undo step; undo restores 4.
  - a LINKED part: set on one, the partner's resolved board shows it; remove on the partner removes it from both, no key left.
  - end grain with 3 stored → the end-grain sentence and `Remove glue-up`, no field; sheet good likewise its sentence; end grain with
    none → no `Glue-up` heading at all.
  - a banded part's line uses the core width.
  - exploded (read-only) → the controls are inside `EditLock` (disabled), as the rest of the part's edits.
  `featureCarry.glueUp.test.ts`: `carryFromOriginal` gives a design part named as an original with `{ strips: 3 }` the glue-up (a fresh
  object), none to a part whose original has none, drops an incoming `glueUp` on a part with no match; `convertPart` (through the
  existing Refine conversion entry the other carry tests use) stores it; `parseDesign` of model output never yields `glueUp`.
- [ ] **Step 2: Run** both files — FAIL.
- [ ] **Step 3: Implement** `GlueUp({ board })` per the tests; the field is `CountField` with `max={GLUE_MAX_STRIPS}` and a
  commit that refuses `< 2` (its `min` is 1 by design; do not change `CountField` or `DimensionField`).
- [ ] **Step 4: Run** both files, then `npx vitest run src/panels src/document src/generate src/store` — PASS; `npm run build` clean.
- [ ] **Step 5: Mutate**: remove writing `{ glueUp: undefined }` as a present key; the carry without the copy; the refusal at `< 2`.
- [ ] **Step 6: Commit** `fu 556 T4: the Glue-up section in Properties; Refine carries a glue-up`.

### Task 5: Docs and the browser check

**Files:** `docs/module-map.md` (`glueStrips.ts`, its ONE-home row "an edge glue-up's strip geometry", `GlueUp.tsx`, the edited
entries), `docs/versioning.md` (done in T1: check), `docs/follow-ups.md` (556 BUILT line in its entry; a new entry: copy review of
the Global Constraints' new words; 562's entry: unblocked), `docs/browser-verification-stored-glue-up.md` (new).

- [ ] **Step 1:** Docs as listed; commit `fu 556 T5: docs`.
- [ ] **Step 2: Browser check** on the dev server in the user's Chrome (a NEW test project, left in place): a 40 × 22 × 3/4 pine Top;
  Properties → `Glue up from strips`, set 4; the cut list shows the setup line; Buying shows the stored note and 4 strips; Labels prints
  Top + 4 strip stickers; Remove glue-up → everything back to the derived 2; an end-grain switch shows the sentence; reload keeps the
  value (autosave at 61); console clean. Write the results table; commit `fu 556 T5: browser check`.
