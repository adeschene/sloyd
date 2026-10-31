# Live dimensions (fu 258) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Selecting parts or assemblies draws their overall world width, height and depth as three live dimension lines in the viewport.

**Architecture:** A pure helper (`viewport/liveDims.ts`) turns the selection's world box, the camera's octant and the view direction into line geometry and values. An r3f component (`viewport/LiveDims.tsx`) reads the store, recomputes the box in a memo, tracks the octant in `useFrame` (setting state only when it changes), and draws with PlacedDims' shared constants. A **Sizes** toggle is App state.

**Tech Stack:** TypeScript, React, react-three-fiber, drei `Line`/`Html`, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-10-31-sloyd-live-dimensions-design.md`

## Global Constraints

- No schema change, no document field, no store state (spec §2).
- Text only through `formatLength(value, doc.units)` (inv 52). `liveDims.ts` is numbers-only (no `units` import).
- Box only through `partsBounds` over `worldParts(doc)` filtered by `isCovered` (inv 57 R2). Hidden parts are NOT filtered (spec §3).
- Selector returns raw store arrays only. Derive in `useMemo` (inv 43).
- Drawing contract: `depthTest: false`, `renderOrder` 9, no raycast, label `pointer-events: none`, `zIndexRange` `LABEL_Z = [1, 0]`.
- Mount: `showSizes && tool === 'select' && explode === 0 && !clean`.
- Values: `g = clamp(0.06 · diagonal, 0.5, 3)`, `EXT_OVER = 0.25`, edge-on when `|viewDir_k| > cos 15°`, line width 1.2, `--dim-live: #7fb2c8`.
- Button copy: **Sizes**, title `Show the selection's overall width, height and depth`.

## Review Focus

- A selected assembly with a hidden child: the box counts the child, the same as `itemExtents` (Task 1 test).
- A zero-size selection (only guides selected, or every part covered by nothing): no lines and no crash (Task 1 test: `liveBox` returns null).
- A camera exactly level with the box centre on an axis (a tie): side +1, so lines never flicker between faces (Task 1 test).
- The Front/Side/Top views: the edge-on axis is dropped, the other two are kept (Task 1 `edgeOn` test).
- A Gizmo drag stays smooth: one memo per doc change, no per-frame `setState` (Task 2 code rule, browser check 3).

*Amendment to spec §4 (plan, Claude's call):* there are no separate ticks. Each extension line runs `EXT_OVER` past the dimension line, so it already marks the end. `ticks` is dropped from the helper's return type.

---

### Task 1: The pure helper

**Files:**
- Create: `src/viewport/liveDims.ts`
- Test: `src/viewport/liveDims.test.ts`

**Interfaces:**
- Produces:
  - `type Axis = 'x' | 'y' | 'z'`
  - `type P = [number, number, number]`
  - `type Side = [1 | -1, 1 | -1, 1 | -1]`
  - `interface LiveDimLine { axis: Axis; value: number; line: [P, P]; ext: [[P, P], [P, P]]; mid: P }`
  - `liveBox(doc: SloydDocument, selectedIds: readonly string[]): Bounds | null`
  - `octantOf(box: Bounds, camera: readonly number[]): Side`: `+1` when `camera_k >= centre_k`.
  - `edgeOn(axis: Axis, viewDir: readonly number[]): boolean`: normalises `viewDir`.
  - `liveGap(box: Bounds): number`
  - `liveDimLines(box: Bounds, side: Side, viewDir: readonly number[]): LiveDimLine[]`, in the order x, y, z, skipping each `edgeOn` axis.
  - Exports `EXT_OVER = 0.25`.

Geometry (spec §4). `zN`/`xN` are the near faces (`max` when the side is +1). `zF` is the far Z face. `g = liveGap(box)`.
- x: `y = min.y`, `z = zN + s_z·g`, from `[min.x, y, z]` to `[max.x, y, z]`. Extension lines at `x = min.x` and `x = max.x`, from `zN` to `zN + s_z·(g + EXT_OVER)`.
- z: `y = min.y`, `x = xN + s_x·g`, from `min.z` to `max.z`. Extension lines along X from `xN`.
- y: `x = xN + s_x·g`, `z = zF`, from `min.y` to `max.y`. Extension lines along X from `xN`.
- `mid` is the midpoint of `line`. `value = max_k − min_k`.

- [ ] **Step 1: Write the failing tests.** Use the box `{ min: [1.25, 0.5, -3.125], max: [24.75, 30.375, 15.5] }`.
  - `value`: x 23.5, y 29.875, z 18.625, with `toBe` (exact).
  - Push clears the box: for every `side` in the 8 octants, x's line points have `s_z > 0 ? z − 15.5 : −3.125 − z` `≥ liveGap(box) − 1e-9`, and z's and y's line points clear along X against `24.75`/`1.25` the same way. Every number is the test's own box. Mutate (drop `s·g`, flip a sign) and confirm it fails.
  - Octant: `octantOf(box, [100, 100, 100])` is `[1,1,1]`. `octantOf(box, [-100, 100, 100])` is `[-1,1,1]`. Flipping `s_x` changes only the x coordinates of the z and y lines, and leaves the x line `toEqual` unchanged.
  - Tie: `octantOf(box, [13, 15.4375, 6.1875])` (the exact centre) is `[1,1,1]`.
  - `edgeOn('z', [0, sin 10°, -cos 10°])` is true. With 20° it is false. `liveDimLines(box, [1,1,1], [0,0,-1])` has axes `['x','y']`.
  - `liveGap`: a 100-inch diagonal box gives 3, a tiny box gives 0.5, and a 20-inch diagonal box gives 1.2.
  - `liveBox`: a lone part matches `partBounds`. A leaning leg (copy the fixture from `src/document/align.test.ts:62`) gives a y extent that is not `length`. An assembly with a child id in `hiddenIds` equals the union of `itemExtents(doc, ids)` (from `src/document/align.ts`). `liveBox(doc, [])` and `liveBox(doc, ['no-such-id'])` are null.
- [ ] **Step 2:** `npx vitest run src/viewport/liveDims.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** per the Interfaces above. `liveBox` is `partsBounds(worldParts(doc).filter((p) => isCovered(p.id, set)))`, with the set built once. Import from `../document/document` (`worldParts`, `partsBounds`, `isCovered` are re-exported there; check, else `../document/tree`).
- [ ] **Step 4:** Run again. Expected: PASS. Then run the mutations named in Step 1. Each must FAIL; revert.
- [ ] **Step 5: Commit** `feat(dims): live dimension geometry (fu 258)`.

### Task 2: Draw it, and the Sizes toggle

**Files:**
- Create: `src/viewport/dimDraw.ts`: move `TICK`, `noRaycast`, `COMMON`, `LABEL_Z` (with their comments) out of `PlacedDims.tsx`, then import them back there. PlacedDims is byte-identical in behaviour.
- Create: `src/viewport/LiveDims.tsx`
- Modify: `src/viewport/Viewport.tsx` (a prop `showSizes?: boolean`, default `true`, and the mount beside `<PlacedDims />` around line 637)
- Modify: `src/App.tsx` (`const [showSizes, setShowSizes] = useState(true)` next to `showGuides`, line 83; pass it to both the Viewport and the ViewportControls)
- Modify: `src/panels/ViewportControls.tsx` (props `showSizes: boolean; onToggleSizes: () => void`, and a button after Guides at line 146)
- Modify: `src/styles.css` (`--dim-live: #7fb2c8;` under `--dim-placed`, with the same "the user picks it by eye" comment, and `.dim-label-live { color: var(--dim-live); border-color: var(--dim-live); }` after `.dim-label-hover`)
- Test: `src/panels/ViewportControls.test.tsx`

**Interfaces:**
- Consumes: Task 1's `liveBox`, `octantOf`, `edgeOn`, `liveDimLines`, `LiveDimLine`, `Side`.
- Produces: `export function LiveDims()` (no props).

LiveDims:
- Store reads: `doc`, `selectedIds`.
- `box = useMemo(() => liveBox(doc, selectedIds), [doc, selectedIds])`.
- `useFrame` reads `camera.position` and `camera.getWorldDirection(scratch)`, with `scratch` a hoisted `THREE.Vector3`. It computes `octantOf` and the edge-on set into a key string, and calls `setView({ side, dir })` only when the key differs from a ref.
- `lines = useMemo(() => box && view ? liveDimLines(box, view.side, view.dir) : [], [box, view])`.
- Each line is drawn as a `Line` (width 1.2) plus two extension `Line`s (width 1), coloured from `--dim-live`. Read the colour once, as `placedColor` does, with fallback `#7fb2c8`. Each label is `<Html position={mid} center zIndexRange={LABEL_Z} className="dim-label dim-label-live" style={{ pointerEvents: 'none' }}>{formatLength(value, doc.units)}</Html>`.
- Points arrays come from the memo only (drei rebuilds geometry on a new `points`).

- [ ] **Step 1: Failing test:** add `['Sizes', 'showSizes', 'onToggleSizes']` to the `it.each` at `ViewportControls.test.tsx:101`. Add `showSizes onToggleSizes={noop}` to both default renders (lines 15 and 267), and add a title assertion for `Show the selection's overall width, height and depth`.
- [ ] **Step 2:** `npx vitest run src/panels/ViewportControls.test.tsx`. Expected: FAIL (no Sizes button).
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4:** `npx vitest run src/panels src/viewport`, then `npm run build`. Expected: PASS and a clean typecheck.
- [ ] **Step 5: Commit** `feat(dims): live sizes in the viewport, Sizes toggle (fu 258)`.

### Task 3: Docs and the browser check

**Files:**
- Modify: `docs/module-map.md`: add `liveDims.ts` (tested pure helper) and `LiveDims` beside PlacedDims (line ~701), and `dimDraw.ts`. In "→ units edge", add `viewport/LiveDims.tsx` and `viewport/PlacedDims.tsx` (`formatLength`, labels) to **Take it**, and `viewport/liveDims.ts` to **Deliberately do not**.
- Modify: `CLAUDE.md`: in the "Where things live" table, extend the placed-dimensions row with `live sizes liveDims.ts, LiveDims.tsx (fu 258)`. Leave the Status block alone until deploy.
- Modify: `docs/follow-ups.md`: add a fu 258 status line (merged, awaiting deploy).
- Create: `docs/browser-verification-live-dimensions.md` with spec §8's checks 1–8, each with a PASS/FAIL line.

- [ ] **Step 1:** Write the docs. Commit `docs: live dimensions — module map, units edge, check doc (fu 258)`.
- [ ] **Step 2:** Full `npm test` (re-run quietly if a timing guard trips) and `npm run build`. Expected: all pass.
- [ ] **Step 3:** Run the browser checks on the dev server (port 5199) in the user's Chrome. Record the results in the check doc. Test projects stay in place. Commit.
