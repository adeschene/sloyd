# Glue seams in the viewport and on Plans (fu 562) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** draw a stored glue-up's strip seams on the part, in the 3D viewport and in every Plans view, cut from the part's own geometry so a seam stops wherever the wood stops.

**Architecture:** one new document module, `glueSeams.ts`, slices the part with each seam plane through the section cut's own slicer (`buildLocalPieces` + `unionOutline` in `section.ts`) and returns the outline as part-local segments (the same `[Point, Point]` form as `banding.ts`' `glueLines`). `drawView` runs those segments through its existing hidden-line pass into a new optional `seams` list (visible spans only); `PlanFigure` draws it as `plan-seam`; `BoardMesh` draws it as a lighter line set beside the edges.

**Tech Stack:** TypeScript, React, react-three-fiber/three, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-glue-seams-design.md`

## Global Constraints

- No schema change. `CURRENT_VERSION` stays 61.
- Seams only where `glueUpStrips(part)` (in `glueStrips.ts`) is non-null; every other part's viewport lines and every `Drawing` are byte for byte as today (the `Drawing` gains `seams` ONLY when non-empty, like `caps`).
- Seams are NOT edges (inv 16): never added to `partGeometry(b).edges`, `visible`, `hidden`, or the viewport's `lines.edges` buffer.
- N strips → N − 1 seams, equal finished strips across the CORE (`coreSize(part, bandTypes)` in `banding.ts`), never into a band.
- Plans: hidden seams are not drawn; never dashed; never on a section cap face.
- Inv 34 PROHIBITION: no component may read `gesturing`/`gestureSnapshotTaken`. Any "hold seams back during a drag" must not read them.
- Layer order: `glueSeams.ts` is `document`; viewport and panels only draw.

## Review Focus

1. A seam plane lying exactly on an internal body boundary (e.g. a rabbet's wall at k·W/N, where `pocketCells` merges cells): the seam is drawn once, not doubled and not missing. Test in Task 1.
2. A feature that removes all the wood at a seam plane over part of its run (a notch or cut across the strip line): no segments in the gap, no crash. Test in Task 1.
3. A turned part (rotation/posture) and a mirrored copy: seams land in each placement's own frame. Test in Task 2.
4. Changing N, or removing the glue-up, after the seams were cached: the result changes (the cache key holds N). Test in Task 1.
5. A part with glue-up stored but end grain or a sheet good: no seams anywhere (viewport and Plans). Tests in Tasks 1 and 2.

---

### Task 1: `glueSeams` — the ONE home of seam geometry

**Files:**
- Modify: `src/document/section.ts` (export two helpers; no behaviour change)
- Create: `src/document/glueSeams.ts`
- Test: `src/document/glueSeams.test.ts`

**Interfaces:**
- Produces (section.ts): `export function sliceOutline(board: Board, li: number, u: number): [V3, V3][]` — the outline of the part cut by the local plane `coordinate[li] = u` (`buildLocalPieces(board, li, u, true)`, then its `outline` or `unionOutline(pieces, li)`), `[]` when the plane misses the part; uncached. `export function sliceGeometryKey(board: Board): string` — today's private `capGeometryKey`, exported (renamed or aliased; `localCap` keeps using it).
- Produces (glueSeams.ts): `export function glueSeams(part: Board, bandTypes: readonly BandType[]): readonly Segment[]` (`Segment` = `[Point, Point]` from `cuts.ts`, `Point` = `Record<Dimension, number>`), part-local, frozen, `[]` when `glueUpStrips(part)` is null.

- [ ] **Step 1: Write the failing tests** in `glueSeams.test.ts`. Hand-derive every value; build parts with `createBoard`. Helpers: group segments by their across-grain coordinate; sum lengths per group.
  - `a plain 40 × 22 × 3/4 top, 4 strips: three seams at width 5.5, 11, 16.5, each a rectangle loop` — per seam: total length `2·40 + 2·0.75 = 81.5`; every point's `width` equals the seam's value.
  - `grain width swaps the axis` — same part, `grain: 'width'`, 4 strips: seams at `length` 10, 20, 30, each loop `2·22 + 2·0.75 = 45.5`.
  - `a face hole on a seam breaks the face lines at its chord and runs down its walls` — a 1"-diameter through hole (thickness axis) centred on width 11, at length 20: seam 11's face lines total `2·(40 − 1)`, plus two wall lines of 0.75 each (`81.5 − 2 + 1.5`).
  - `an edge hole along the width axis, on a seam: its ring, no line across the opening` — a hole bored into the edge along width, deep enough to pass 11: seam 11 has a closed ring (polygon) of the hole's radius around the hole centre, and no face segment inside the ring.
  - `an angle cut end stops the seam at the cut` — hand-derive one bevel/miter end and assert each seam's end lines lie on the cut plane.
  - `a banded part: seams divide the core and stop short of end bands` — bands of thickness t on both long edges and both ends: seams at `t + k·(22 − 2t)/4`; every point's along-grain coordinate within `[t, 40 − t]`.
  - Review Focus 1: `a rabbet wall exactly on a seam draws that seam once` — total length per seam as hand-derived, no duplicate segments (dedupe by endpoints).
  - Review Focus 2: `a notch removing all the wood at a seam over part of its run leaves a gap` — no segment points inside the notch's span.
  - Review Focus 4: `the result follows N` — same part object, `glueUp: {strips: 4}` then `{strips: 3}`: 3 then 2 seams.
  - Review Focus 5: `end grain, a sheet good and no glue-up: empty`.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/document/glueSeams.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement.** In `section.ts`, export `sliceOutline` and `sliceGeometryKey` as above. In `glueSeams.ts`: `n = glueUpStrips(part)`; across dim = `grain === 'width' ? 'length' : 'width'`, along dim the other; the core's across and along ranges from `judge`/`coreSize` (band thickness on each side; the builder reads `judge`'s `t` order: `t[0]`,`t[1]` width sides, `t[2]`,`t[3]` length ends); planes `u_k = c0 + k·(c1 − c0)/n`; `sliceOutline(part, DIMENSION_ORDER.indexOf(across), u_k)`, converted `V3` → `Point`, clipped to the core's along range. Cache: a Map keyed `${sliceGeometryKey(part)}|${n}|${core ranges}` (never position, so a move reuses it), LRU max 64, as `LOCAL_CAPS`.

- [ ] **Step 4: Run the tests and the section suite**

Run: `npx vitest run src/document/glueSeams.test.ts src/document/section`
Expected: PASS (section tests unchanged).

- [ ] **Step 5: Mutation-test** (each must turn a test red, then revert): divide the full width instead of the core; drop the along-range clip; key the cache without `n`; return seams for end grain.

- [ ] **Step 6: Commit**

```bash
git add src/document/section.ts src/document/glueSeams.ts src/document/glueSeams.test.ts
git commit -m "fu 562 T1: glueSeams, a stored glue-up's seams cut from the part"
```

### Task 2: `drawView` returns the visible seams

**Files:**
- Modify: `src/document/drawing.ts` (`Drawing`, `Seg3`, `drawView`)
- Test: `src/document/drawing.glueSeams.test.ts`

**Interfaces:**
- Consumes: `glueSeams(part, bandTypes)` (Task 1).
- Produces: `Drawing.seams?: Seg2[]` — present only when at least one seam span is visible; each `Seg2` has `part` set and no `feature`.

- [ ] **Step 1: Write the failing tests.** A 40 × 22 × 3/4 top, 4 strips, `bandTypes` passed as the Plans callers do.
  - `the view onto its top face draws three seams, each 40 long`.
  - `the view onto its end draws three seams, each 3/4 long`.
  - `the view onto its long edge draws none` (`seams` absent: seams on the top face edge-on are hidden by the grown occluder).
  - `hidden seams are not drawn` — the bottom face's seams never appear (the top view has exactly 3, not 6), and `hidden` contains no seam segment.
  - `a section past the cut keeps only the kept side's seams; caps unchanged` — with a section across the length at 20, the top view's seams are each 20 long; `caps` deep-equal to the same drawing without a glue-up.
  - `exploded offsets move the seams with the part`.
  - Review Focus 3: `a turned part and a mirrored copy` — a quarter-turned part's top-view seams run along its world long axis; a mirrored copy's seams mirror the original's.
  - Review Focus 5 and the identity anti-goal: `a part without a glue-up, and an end-grain part with one: no seams key, visible and hidden deep-equal to today's` (compute both with and without `glueUp`, compare).

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/document/drawing.glueSeams.test.ts`
Expected: FAIL (no `seams`).

- [ ] **Step 3: Implement.** Add `seam?: true` to `Seg3`. In the per-part segment list, append `glueSeams(b, bandTypes ?? [])` mapped through `toWorld(b, ·)` with `seam: true` (when `bandTypes` is absent, pass `[]`). In the span loop, a seam segment's visible spans go to a local `seams: Seg2[]` (no `feature`); its hidden spans are dropped. Return `seams` only when non-empty, alongside `caps` in both return paths.

- [ ] **Step 4: Run the tests and the drawing suites**

Run: `npx vitest run src/document/drawing src/document/drawing.glueSeams.test.ts src/panels/Plan`
Expected: PASS, every existing drawing fixture unchanged.

- [ ] **Step 5: Mutation-test:** push hidden seam spans to `seams`; push visible seams into `visible`; always set `seams: []`. Each must turn a test red.

- [ ] **Step 6: Commit**

```bash
git add src/document/drawing.ts src/document/drawing.glueSeams.test.ts
git commit -m "fu 562 T2: drawView returns a glued part's visible seams"
```

### Task 3: Plans draws `plan-seam`

**Files:**
- Modify: `src/panels/PlanFigure.tsx` (`Lines`), the stylesheet holding `.plan-hidden` (`src/*.css`, line ~1417) and its print block if `.plan-visible` has one
- Test: `src/panels/PlanFigure.glueSeams.test.tsx`

**Interfaces:**
- Consumes: `Drawing.seams` (Task 2).

- [ ] **Step 1: Write the failing tests:** render a Plans sheet (as the existing PlanFigure tests do) for a project with one glued top: a `path.plan-seam` exists in the top view and in the Section A–A block when a section is shown; the same project with the glue-up removed renders no `path.plan-seam` and the same number of `path` elements as with it, less the seam paths (the drawing-level identity is Task 2's test).

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/panels/PlanFigure.glueSeams.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement.** In `Lines`, between the hidden path and the visible path: `{d.seams && <path className="plan-seam" d={pathOf(d.seams, map)} />}` (under visible, so an edge covers a coinciding seam). CSS: `.plan-seam { stroke-width: 0.75; opacity: 0.55; }`, solid (no dasharray); match any print rule `.plan-visible` has. Values are tuning, for the user's eye.

- [ ] **Step 4: Run**

Run: `npx vitest run src/panels/PlanFigure.glueSeams.test.tsx src/panels/Plan`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/panels/PlanFigure.tsx src/panels/PlanFigure.glueSeams.test.tsx <the css file>
git commit -m "fu 562 T3: Plans draws a glued part's seams"
```

### Task 4: the viewport draws seams, and the cost is measured

**Files:**
- Modify: `src/viewport/BoardMesh.tsx` (the `lines` memo, ~line 370; the JSX beside `lines.edges`, ~line 667)
- Test: `src/document/glueSeamsPerf.test.ts`

**Interfaces:**
- Consumes: `glueSeams(board, bandTypes)` (Task 1).

- [ ] **Step 1: Write the perf measurement** `glueSeamsPerf.test.ts`, in the style of `sectionPerf.test.ts`: a 40 × 22 × 3/4 top with a row of 32 shelf-pin holes on each long side, 24 strips; time a cold `glueSeams` (fresh part object each run, varied length so the key misses) median of 5; time a warm call (same geometry, moved position) and assert the warm call returns the identical array (cache hit). Log the cold median. Guard: cold median under 400 ms (a timing guard; re-run quiet under load).

- [ ] **Step 2: Run it**

Run: `npx vitest run src/document/glueSeamsPerf.test.ts`
Expected: PASS; record the cold median in the ledger.

- [ ] **Step 3: Implement the viewport lines.** In the `lines` memo: `seams = glueSeams(board, bandTypes)` → a `BufferGeometry` of `pointToLocalXYZ(board, a)`, `pointToLocalXYZ(board, b)` pairs, or null when empty (dispose with the others). JSX: a `lineSegments` after the edges' with a `lineBasicMaterial` of the edges' colour (selected/faded/edge as the edges choose), `transparent`, opacity half the edges' (`0.4` normally, `0.5` selected, `FADED_EDGE_OPACITY / 2` faded), `clippingPlanes={clip}`. No change to any other line set.
  If Step 2's cold median is over 50 ms: wrap the seam memo's input in React's `useDeferredValue` (never read `gesturing`, inv 34) and ledger it as a ruling.

- [ ] **Step 4: Build**

Run: `npm run build`
Expected: clean (tsc, eslint hooks rules, vite).

- [ ] **Step 5: Commit**

```bash
git add src/viewport/BoardMesh.tsx src/document/glueSeamsPerf.test.ts
git commit -m "fu 562 T4: the viewport draws a glued part's seams; cost measured"
```

### Task 5: docs and the browser check

**Files:**
- Modify: `docs/invariants.md` (inv 16, full), `docs/invariants-condensed.md` (inv 16), `CLAUDE.md` (inv 16's line), `docs/module-map.md` (ONE-homes row "glue seams → `glueSeams.ts`", a tree entry, `section.ts`' two exports, `drawing.ts`' `seams`), `docs/follow-ups.md` (562 status; new follow-ups)
- Create: `docs/browser-verification-glue-seams.md`

- [ ] **Step 1: Inv 16's sentence**, in all three places: "Glue seams (fu 562) are NOT edges: they come only from `glueSeams.ts` (a stored glue-up's strip planes sliced through the part's own bodies), sit only on the part's surface, and are never part of `edges`, `visible` or `hidden`."
- [ ] **Step 2: Follow-ups** (new numbers after the current last): seams as snap points and tape targets; seams inside bores, mortises and slots on Plans (hidden by the hole-free occluders); hidden seams on Plans as an option. fu 562's Status: BUILT on branch `glue-seams-562`.
- [ ] **Step 3: Browser check** on dev in the user's Chrome, a NEW project left in place: a 40 × 22 × 3/4 pine top with 4 strips (3 seams, lighter than edges); add a hole on a seam and a curved front edge (seams stop at both); a banded glued top beside it (the user compares band lines and seams); section cut and explode; Plans views, Section A–A, print preview; console clean. Record each row PASS/FAIL; the look is the user's call.
- [ ] **Step 4: Commit**

```bash
git add docs/invariants.md docs/invariants-condensed.md CLAUDE.md docs/module-map.md docs/follow-ups.md docs/browser-verification-glue-seams.md
git commit -m "fu 562 T5: docs and browser check"
```
