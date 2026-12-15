# Bolt hardware from the Bolt and nut preset (fu 1090) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** adding the Bolt and nut preset also adds (or reuses) a bolt, a nut and a washer hardware type and links each to the new row, one per hole, in the same edit.

**Architecture:** a pure document-layer planner (`boltHardwarePlan`, new file `src/document/boltHardware.ts`) picks the bolt length and returns new types + links; the names live in `holeText.ts`; the store's `addHoleRows` gains `opts.bolt` and writes the plan in its one `edit()`; the panel's preset passes `{ bolt: true }`.

**Tech Stack:** TypeScript, Zustand store, React, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-15-sloyd-bolt-hardware-design.md` (read it; §3 and §4 carry every value).

## Global Constraints

- No schema change; nothing counted is stored (inv 55): links store `count: 1` per hole only.
- Names exactly: `5/16" × <L> hex bolts`, `5/16" nuts`, `5/16" washers`; metric `M8 × <L> hex bolts`, `M8 nuts`, `M8 washers`; `<L>` through `formatLength(L, units)` (inv 52). The `×` is U+00D7.
- New types: `packSize: 1`, `pricePerPack: null`, no marker, no weight; ids from `nextId()`; order bolt, nut, washer.
- Reuse an existing UNMARKED type (`!isCountedType(t)`) whose `name` equals exactly; never a marked one (a new type then goes through `uniqueName`).
- Length rule (spec §3): `g = T − hd − ed`, `Lmin = g + w + n`, `Lmax = T − hd`; the LONGEST stock length in `[Lmin − 1e-9, Lmax + 1e-9]`, else the SHORTEST `≥ Lmin − 1e-9`. Imperial n = 17/64, w = 1/16; metric n = mm(6.5), w = mm(1.6) (use `mm()` from `document`).
- Stock lists: imperial `[1/2, 3/4, 1, …, 3 by 1/4] ∪ [3.5 … 6 by 1/2] ∪ [7, 8, 9, 10, 12]`, past 12 the next whole inch `≥ Lmin`; metric `[10, 12, 16, 20, 25, 30 … 80 by 5, 90 … 200 by 10]` mm, past 200 the next multiple of 10 mm `≥ Lmin`. Build metric values as `mm(k)` (exact-match discipline, as `exitDefault`).
- `src/exports.test.ts`: every new export must be imported by a production module; `src/exports.allow.json` only shrinks. Keep helpers unexported; test through the exported function.
- `npm test` does not typecheck: run `npm run build` before claiming done.
- Never `git stash`; stage explicit paths.

## Review Focus

1. A row added with `count > 1` (Copy in a row later, or count typed): `hardwareTotals` counts bolts = row count × placements (linkedCount), no stored product.
2. The preset used twice on one part: three types total, six links (two rows), no `(2)` names.
3. A project where `5/16" nuts` exists as an unmarked type the user made: reused, not duplicated; its price kept.
4. A refused add (tilt bound, dovetail zone, slot refusal): no type added, nothing written.
5. A Shape user (linked parts, inv 45): the links land on the Shape and every user shows them.

---

### Task 1: the planner and the words

**Files:**
- Create: `src/document/boltHardware.ts`
- Modify: `src/document/holeText.ts` (three name builders)
- Test: `src/document/boltHardware.test.ts`

**Interfaces:**
- Produces: `export function boltHardwarePlan(doc: SloydDocument, row: Omit<HoleRow, 'id'>, faceDim: number, metric: boolean): { types: HardwareType[]; links: { type: string; count: 1 }[] } | null` — null unless `row.depth === 'through'`, `row.head === 'counterbore'` with `headDepth`, and `row.exitHead === 'counterbore'` with `exitHeadDepth`. `links` always 3 (bolt, nut, washer type ids, existing or new).
- Produces (holeText.ts): `boltTypeName(length: number, units: Units, metric: boolean): string`, `nutTypeName(metric: boolean): string`, `washerTypeName(metric: boolean): string` — exported only if `boltHardware.ts` imports them (it does).

- [ ] **Step 1: failing tests** in `boltHardware.test.ts`, using `createDocument('T')` and `defaultBoltAndNut(createBoard({ thickness: 1.5, … }), false)`:
  - 1-1/2" imperial → types' names `['5/16" × 1" hex bolts', '5/16" nuts', '5/16" washers']`, each `packSize 1`, `pricePerPack null`, no `biscuit/domino/dowel/cam/weight` keys; links `[{type: types[0].id, count: 1}, …]` in that order.
  - Lengths by thickness (imperial, row from `defaultBoltAndNut`, `faceDim = T`): T = 1.75 → `1-1/4"`; T = 2 → `1-1/2"`; T = 4 → `3-1/2"`; T = 14 (past the table: g = 13.125, Lmin ≈ 13.453, Lmax = 13.625; no table entry; next whole inch ≥ Lmin = 14 > Lmax) → `14"` (proud).
  - An empty window inside the table: pick the row by hand so `[Lmin, Lmax]` straddles no stock length, e.g. T = 3.25 with `exitHeadDepth = 0.375`, `headDepth = 0.375` (g = 2.5, Lmin ≈ 2.828, Lmax = 2.875; 2-3/4 < Lmin, 3 > Lmax) → `3"`. Verify the arithmetic in the test's comment; if it does not straddle, choose values that do and say so.
  - Metric: a 38 mm part, `defaultBoltAndNut(b, true)` → `['M8 × 25 mm hex bolts', 'M8 nuts', 'M8 washers']` (check the exact `formatLength` metric output first and use it verbatim).
  - Reuse: a doc whose `hardwareTypes` already holds an unmarked `5/16" nuts` (id `n1`, price 2) → types has 2 entries (bolt, washer), links[1].type === 'n1'.
  - Not reused when marked: an existing type named `5/16" nuts` with `cam: true` → a new nut type named by `uniqueName` (not equal to `5/16" nuts`).
  - Null for a row with no `exitHead`, and for a blind row.
- [ ] **Step 2:** run `npx vitest run src/document/boltHardware.test.ts` — FAIL (module missing).
- [ ] **Step 3:** implement per the spec and Global Constraints. The length pick is an unexported `boltLength(T, hd, ed, metric)`.
- [ ] **Step 4:** the test passes; mutate the window rule (swap LONGEST for SHORTEST) and see the T = 1.75 / T = 4 cases fail; restore.
- [ ] **Step 5:** commit `fu 1090: boltHardwarePlan and the bolt, nut and washer names`.

### Task 2: the store and the preset

**Files:**
- Modify: `src/store/store.ts` (`addHoleRows`: `opts?: { cam?: boolean; bolt?: boolean }`, its doc comment)
- Modify: `src/panels/Holes.tsx` (the Bolt and nut preset's `run`)
- Test: `src/store/store.boltHardware.test.ts` (new; `store.hingeLink.test.ts` is the pattern), `src/panels/Holes.exit.test.tsx`

**Interfaces:**
- Consumes: `boltHardwarePlan` (Task 1).
- Produces: `addHoleRows(boardId, rows, link?, opts?: { cam?: boolean; bolt?: boolean })`. With `opts.bolt` and exactly one added row, after every existing refusal and before `edit()`: `plan = boltHardwarePlan(get().doc, added[0], board[added[0].face], get().doc.units === 'mm')` — check how `metric` is derived in `Holes.tsx` and use the same rule; new types appended after any hinge/cam types; the links added with `withHardwareLink(hw, l.type, added[0].id, 1)` for each, in the same `mapWorld` edit as the rows. A null plan writes the rows only.

- [ ] **Step 1: failing store tests:** on a 1-1/2" part, `addHoleRows(id, [defaultBoltAndNut(b,false)], undefined, { bolt: true })` → three types, the part's `hardware` holds three links to the new row with `count 1`; ONE `undo()` restores the doc to before (types and links gone); a second call adds no type and three more links; `hardwareTotals(doc)` gives each type a total of 2 (two rows of count 1); set the first row's `count` to 3 via `updateHoleRow` → the bolt total 4; a tilted row (past `HOLE_TILT_PAST_BOUND`) is refused and `hardwareTypes` unchanged; a Shape user (see how `store.hingeLink.test.ts` builds a linked pair, if it does; else `linkByRole`/the existing link helpers) gets the links on its Shape and both users' resolved boards show them.
- [ ] **Step 2:** run them — FAIL.
- [ ] **Step 3:** implement in `addHoleRows`; update its doc comment in the store's interface block (beside `opts.cam`'s).
- [ ] **Step 4:** panel test in `Holes.exit.test.tsx`'s Bolt and nut describe: after clicking `Bolt and nut`, the doc's `hardwareTypes` names equal the three imperial names and the board's `hardware` has three links to the new row; the existing `toEqual(defaultBoltAndNut(b, false))` still passes.
- [ ] **Step 5:** `Holes.tsx`: the preset's `run` calls `addHoleRows(board.id, [bolted], undefined, { bolt: true })` through `show(...)` like the Cam lock line.
- [ ] **Step 6:** run the store, panel and `src/exports.test.ts`, `src/layers.test.ts` — PASS; `npm run build` clean.
- [ ] **Step 7:** commit `fu 1090: the Bolt and nut preset links its bolt, nut and washer`.

### Task 3: records and the browser check doc

**Files:**
- Modify: `docs/module-map.md` (the new `boltHardware.ts` entry, in `document`'s tree; the three name builders under `holeText.ts`'s line if it lists exports)
- Modify: `docs/follow-ups.md`: fu 1090 a new LAST `**Status:**` line in ITS entry (locate `^\*\*1090\. ` first): `BUILT 2026-12-15 on branch \`bolt-hardware-1090\` (no schema change; …)`; new entries after 1092: **1093** (the bolt's stored length goes stale when the thickness or a counterbore depth changes; a fit note needs a marker, a schema bump; record-only) and **1094** (a new bolt/nut/washer type takes no price from the library of hardware types, fu 405; record-only); the "Owed to the user (index)" gets a fu 1090 bullet (BUILT, owed: the browser check, merge and deploy on the user's word); CLAUDE.md's range `1–1092` → `1–1094`.
- Create: `docs/browser-verification-bolt-hardware.md` — checks PENDING: (1) Add Bolt and nut on 12 × 6 × 1-1/2: the row's Takes shows three links, the Hardware section lists `5/16" × 1" hex bolts`, `5/16" nuts`, `5/16" washers`, 1 each; (2) the cut list's hardware list shows them; (3) a second Bolt and nut: no new types, 2 each; (4) Undo once: the second row and its links gone, the types kept; Undo again: all gone; (5) metric project (mm): `M8 × 25 mm hex bolts` on a 38 mm part; (6) remove a link in Takes: the count drops, the type stays.
- [ ] Commit `fu 1090: records`.
