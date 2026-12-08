# X-ray hole voids (fu 830) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In X-ray, the selected part's holes show as faint voids through its own wood; visible bores look as today; hole rims stop drawing on top.

**Architecture:** A document-side reader `holeVoid` (beside `cutHoleRims`, inv 50) gives each hole's void as convex pieces of index-aligned rings and caps, from the same ring helpers the rims and the real bore walls use. A viewport builder `holeVoidGeometry` triangulates them (outward winding, board-local). BoardMesh draws it only for the selected, unfaded part in X-ray with `GreaterDepth`, no depth write, a `-1/-4` polygon offset, `BackSide`, renderOrder before the faded parts.

**Tech Stack:** TypeScript, three.js, react-three-fiber, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-sloyd-xray-hole-voids-design.md` (read its "Amended at planning" section: it governs over the body above it).

## Global Constraints

- Branch `xray-hole-voids` off master; no PR; stage explicit paths; never `git stash`. Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- View only: no document, store, schema or autosave change (invs 43, 47). Outside X-ray, on a faded or unselected part, on Plans drawings: unchanged.
- Rings at `HOLE_SEGMENTS` only (never finer than the real walls), from `holeRing` / `holeBottom` / `camLoop` / `slideToCut`: never re-derived.
- A hole with `holeInStock(board, h)` false draws no void and keeps its rims in the on-top feature set.
- Mortise, miter slot, key kerf and biscuit slot lines keep SM-R16 unchanged.
- The ghost: `raycast={() => null}`, not tagged `PART_MESH_DATA`, no shadows, `clippingPlanes={clip}` (inv 51).
- Material values (starting point, the user's eye tunes them): colour `#2b2b2b`, opacity `0.35`, `side: THREE.BackSide`, `depthFunc: THREE.GreaterDepth`, `depthWrite: false`, `transparent`, `polygonOffset` factor `-1` units `-4`. `XRAY_VOID_RENDER_ORDER = -2` (before `FADED_RENDER_ORDER = -1`).
- `npm test` does not typecheck: `npm run build` before claiming anything compiles. The r3f viewport has no unit tests: BoardMesh is verified in the browser (Task 4).

## Review Focus

1. A bore the camera looks straight into gets a tint (ghost coplanar with the real wall passing the depth test): expected none. Pinned by the ring-identity test in Task 1 (same arrays as the rims/walls use) and browser row 2.
2. A counterbore showing a faint disc across the bore at its step: expected an annulus only. Pinned by Task 1's cap test and Task 2's volume test (a full disc breaks watertightness).
3. A click or tape snap into a visible bore landing on the ghost: expected the part / the real rim, as before. Browser row 6.
4. A drilled assembly selected in X-ray (every part `selected`) slowing a drag: expected no visible change. Task 3's measurement and browser row 7.
5. A breakout (faulted) hole drawing a void into air: expected no void, rims on top. Task 2's null test and browser row 5.

---

### Task 1: `holeVoid`, the document-side reader

**Files:**
- Modify: `src/document/holeFaults.ts` (beside `cutHoleRims`, ~line 350)
- Modify: `src/document/document.ts:58` (re-export `holeVoid` and the types)
- Test: `src/document/holeVoid.test.ts` (new)

**Interfaces:**
- Produces:
  ```ts
  export interface VoidCap { outer: readonly V3[]; inner?: readonly V3[] }   // planar; inner index-aligned with outer (an annulus)
  export interface VoidPiece { walls: readonly [readonly V3[], readonly V3[]]; caps: readonly VoidCap[] }  // one convex piece
  export function holeVoid(board: Board, h: Hole): readonly VoidPiece[]
  ```
  Rings are the helpers' own arrays (board-local `[length, width, thickness]` points, as `cutHoleRims`), never copies.

Rules (mirror `cutHoleRims` / `holeRims` exactly):
- Entering bore (`cutEntry(board, h)` non-null): one piece, walls `[holeRing(h,0) slid by slideToCut, tiltedHole(h) ? holeBottom(h) : holeRing(h, h.depth)]`, caps mouth + far.
- Cam bolt (`h.mate?.role === 'cam'`): walls `[holeRing(h,0), camLoop(h)]`, caps mouth ONLY.
- Headless: walls `[holeRing(h,0), far]` with `far` as `holeRims` picks it; caps mouth + far.
- Counterbore (`holePieces` → `[head, bore]`, `head.tip === undefined`): head piece walls `[holeRing(head,0), holeRing(head,head.depth)]`, caps mouth + (bored ? annulus `{outer: holeRing(head,head.depth), inner: holeRing(bore,0)}` : full disc `holeRing(head,head.depth)`); bore piece (only when `bore.depth > HOLE_EPS`) walls `[holeRing(bore,0), holeRing(bore,bore.depth)]`, caps far only.
- Countersink: head piece walls `[holeRing(head,0), holeRing(head,head.depth)]`, caps mouth (+ far disc only when unbored); bore piece walls `[holeRing(bore,0), holeRing(bore,bore.depth)]`, caps far only.

- [ ] **Step 1: Write the failing tests** in `src/document/holeVoid.test.ts`, fixtures built with `createBoard` and the `default*` row helpers (`defaultCounterboredScrew`, `defaultCountersunkScrew`, a tilted row via `tiltAlong`, a dowelled miter's entering bore as in `dowelledMiters.test.ts`, a cam pair via `defaultCamLock`/`defaultCamBoltBore` as in the cam tests):
  - `every rim loop of a hole is a ring of its void` — for each fixture hole, split `cutHoleRims(board, h)` into closed loops (consecutive segments) and assert each loop's point sequence `toEqual` some ring among the pieces' walls and caps' `outer`/`inner`. Cases: blind square, through, tilted blind, counterbore, countersink, entering, cam bolt.
  - `the void's rings are the helpers' own arrays` — `expect(holeVoid(b,h)[0]!.walls[0]).toBe(holeRing(h,0))` for a frozen square hole from `partGeometry(b).holes` (identity: the ghost cannot drift from the real walls).
  - `a counterbore's step is an annulus` — the head piece has a cap with `inner` `toBe(holeRing(bore,0))`; no cap of either piece has `outer` equal to the bore's mouth ring alone.
  - `a cam bolt's far end is open` — the bolt's single piece has exactly one cap, its mouth.
  - `a countersink draws no cap where the cone meets the bore` — total caps across pieces is 2.
- [ ] **Step 2: Run** `npx vitest run src/document/holeVoid.test.ts` — FAIL (`holeVoid` not exported).
- [ ] **Step 3: Implement `holeVoid`** in `holeFaults.ts` per the rules above; export it and the two types from `document.ts`.
- [ ] **Step 4: Run** the test file — PASS. Mutate: drop the annulus `inner` (annulus test red); give the bolt a far cap (bolt test red); restore.
- [ ] **Step 5: Commit** `feat(holes): holeVoid, a hole's void as convex pieces from the rim rings (fu 830)`.

### Task 2: `holeVoidGeometry`, the viewport builder

**Files:**
- Create: `src/viewport/holeVoids.ts`
- Test: `src/viewport/holeVoids.test.ts`

**Interfaces:**
- Consumes: `holeVoid`, `VoidPiece` (Task 1); `holeInStock`, `stockChecks`, `pointToLocalXYZ`.
- Produces: `export function holeVoidGeometry(board: Board, holes: readonly Hole[]): THREE.BufferGeometry | null` — non-indexed `position` only, then `computeVertexNormals()` (flat); positions mapped exactly as BoardMesh maps rims (`pointToLocalXYZ(board, {length:p[0], width:p[1], thickness:p[2]})`), so it sits in the same group as `lines`. Skips holes with `holeInStock(board, h, checks)` false (`checks = stockChecks(board)` once). Null when nothing is drawn.

Triangulation: walls, quad k between ring vertices k, k+1 of both rings, two triangles; a cap fanned from vertex 0 (`outer` only) or, for an annulus, quads between `outer` and `inner` by index. Every triangle wound so its normal points AWAY from its piece's centroid (the mean of the piece's two wall rings' vertices); the material is `BackSide`, so the inside shows.

- [ ] **Step 1: Write the failing tests** (bounds independent of the code under test, inv 23):
  - `watertight` — quantise positions to 1e-6, count each undirected edge; every count is exactly 2 for: blind square, through, tilted blind, counterbore, countersink, entering bore. (Catches a missing cap, a full disc at the step, a mismatched ring.)
  - `a cam bolt is the one open void` — the bolt's geometry has exactly `HOLE_SEGMENTS` edges counted once (its far loop), all others twice.
  - `signed volume is the prism's` — `V = Σ (a·(b×c))/6` over triangles, positive, equal to `(n/2)·r²·sin(2π/n)·depth` (n = `HOLE_SEGMENTS`) to 1e-9 for a blind square bore; counterbore: head prism `(R, headDepth)` + bore prism `(r, depth − headDepth)`; countersink: `(n/2)·sin(2π/n)·(h/3)·(R² + R·r + r²)` + bore prism. (A flipped winding goes negative.)
  - `a faulted hole draws no void` — a blind row deeper than the stock (a kept `too-deep` / breaks-out row set directly on `board.holes`): `holeVoidGeometry` returns null; with one clean row beside it, the volume is that row's alone.
  - `in the board's own frame` — every vertex lies within `±extents/2 + 1e-9` (`boardExtents(board)`) for a clean blind row on an off-origin, turned board (catches a missing centring).
- [ ] **Step 2: Run** `npx vitest run src/viewport/holeVoids.test.ts` — FAIL (module missing).
- [ ] **Step 3: Implement** `holeVoidGeometry`.
- [ ] **Step 4: Run** — PASS. Mutate: reverse the winding rule (volume red); drop the far cap (watertight red); skip the `holeInStock` filter (faulted red); restore.
- [ ] **Step 5: Commit** `feat(viewport): holeVoidGeometry, the X-ray ghost of a part's holes (fu 830)`.

### Task 3: BoardMesh wiring, the rim split, docs

**Files:**
- Modify: `src/viewport/BoardMesh.tsx` (constants ~98–104; `lines` memo ~296–361; render ~631–660)
- Modify: `docs/module-map.md` (holeFaults entry, new `holeVoids.ts` entry, the SM-R16 sentence ~1852), `docs/invariants.md` (~3870), `docs/superpowers/specs/2026-11-03-sloyd-splined-miters-design.md` (SM-R16: append "Amended by fu 830: hole rims leave the on-top set; a faulted hole's stay"), `docs/follow-ups.md` (fu 830 Status line in its own entry)

**Interfaces:**
- Consumes: `holeVoidGeometry` (Task 2); `holeInStock`, `stockChecks`.

- [ ] **Step 1: Split the rims.** In the `lines` memo, a clean hole's (`holeInStock`) rims go to a new `holeLines` geometry; a faulted hole's stay in `featureLines` with the other features. Return `{ edges, holeLines, featureLines }`; dispose all three. Render `holeLines` with exactly the non-X-ray feature material (depth-tested) in every mode.
- [ ] **Step 2: Add the voids.** `const showVoids = xray && selected && !faded && !geometries.placeholder;` a `useMemo` of `holeVoidGeometry(board, partGeometry(board).holes)` when `showVoids`, else null, keyed on `[showVoids, extents[0], extents[1], extents[2], boardUVSignature(board)]` (inv 15; the `lines` memo's own keys minus band/slot ones), disposed in an effect. Render beside the lines: `<mesh key="xray-voids" geometry={voids} renderOrder={XRAY_VOID_RENDER_ORDER} raycast={NO_RAYCAST} castShadow={false} receiveShadow={false}>` with the Global Constraints material values. Comment the constant: why `-2` (the depth buffer holds only opaque wood when it draws), why `GreaterDepth` + the offset (coincident with the real walls, fails; behind wood, passes).
- [ ] **Step 3: Rewrite the `XRAY_FEATURE_RENDER_ORDER` comment** to say hole rims left the set (fu 830).
- [ ] **Step 4: Measure.** A scratch probe (in the scratchpad, never in `src`): `holeVoidGeometry` on a 3/4" × 11-1/4" × 30" side with `defaultShelfPinRow` doubled to 42 holes, median of 50 runs; and the sum over every drilled part of the largest dev fixture with holes (`stoolFixture` legs or the cabinet the shelf-pin tests use). Record the numbers in fu 830's Status line. If one part costs more than 2 ms, stop and report before going on.
- [ ] **Step 5: Docs.** The module-map, invariants and splined-miters spec edits listed above; fu 830's Status line (`In progress on branch xray-hole-voids: …`, inside its entry).
- [ ] **Step 6: Verify.** `npm run build` clean; `npm test` all green (timing guards: re-run quiet). Update CLAUDE.md's test count.
- [ ] **Step 7: Commit** `feat(viewport): X-ray draws a selected part's holes as faint voids; hole rims leave the on-top set (fu 830)`.

### Task 4: Browser check (dev server, the user's Chrome)

**Files:**
- Create: `docs/browser-verification-xray-hole-voids.md`

- [ ] **Step 1:** Dev server `--port 5199 --strictPort`; a NEW project per row set (never touch existing projects).
- [ ] **Step 2: Rows** (record each PASS/FAIL with what was seen):
  1. Dowelled miter, X-ray, one mitered part selected, miter face turned away: bores as faint voids through the wood; no rims on top.
  2. Turned so a bore faces the camera: the opening as before, no tint, no flicker while orbiting.
  3. Counterbored screw row and blind shelf-pin row: the stepped void, no disc at the step; bottoms read; a section plane clips the voids.
  4. Leave X-ray / select another part / select nothing: no voids; lines as before.
  5. A breakout (kept-fault) hole: no void; its rims on top as before.
  6. Click inside a visible bore: selects the part as before; tape tool snaps to its rim.
  7. The drilled assembly selected, X-ray, drag-resize a part: no visible slowdown.
  8. A guide line crossing a hidden bore; a cam lock pair (the cam wall over the bolt's window): note what shows.
  9. By the user's eye: tone and opacity (adjust the constants on their word, re-check row 2).
- [ ] **Step 3: Commit** the record; add fu 830's owed/closed state and the "Owed to the user" index line.
