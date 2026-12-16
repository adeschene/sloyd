# A plugged counterbore drawn plugged (fu 1085) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the finished views (viewport, X-ray, section, Plans, snaps), a plugged counterbore end is drawn filled flush; the part diagram stays open.

**Architecture:** One document-level decider `pluggedEnds` / `openPieces` in `src/document/plugs.ts`; each finished-view reader opts in by calling it. `holePieces`, `Hole`, faults, hardware, joinery and the cut list are untouched.

**Tech Stack:** TypeScript, Vitest, Three.js (react-three-fiber).

**Spec:** `docs/superpowers/specs/2026-12-15-sloyd-plug-drawn-design.md`

## Global Constraints

- No schema change; `CURRENT_VERSION` stays 70. No new user-facing words.
- `holePieces`, `Hole`, `holeFaults`, `plugsOf`, `diagram.ts`, `PartDiagram.tsx` are NOT edited.
- A document with no plugged row draws byte for byte as today (meshes, caps, lines, snaps).
- A plugged row on a hole that is not `holeInStock` draws open, as today (a plug never hides a fault).
- `plugs.ts` imports nothing from `viewport` or `units` values (layer order; the `→ units` edge rule).
- The `units`/layers guards (`src/layers.test.ts`, `src/exports.test.ts`) stay green: every new export has a production importer.
- `npm run build` is the typecheck gate; `npm test` does not typecheck.
- Mutate each new test (break the code it pins, see it fail) before committing (CLAUDE.md working agreements).

## Review Focus

1. **A through hole plugged at BOTH ends** (`plug` + `exitPlug`): the bore is closed at both steps, no head or exit wall anywhere; the X-ray bore piece has two caps. Pinned in Tasks 2 and 6.
2. **A plugged countersink is impossible but a countersunk MOUTH with a plugged EXIT is legal** (fu 1087): only the exit closes; the countersink cone still draws. Pinned in Tasks 1, 2, 6.
3. **Toggling `Plugged` while the tape holds the counterbore's floor snap**: the held point is dropped (inv 24), not left floating inside wood. Pinned in Task 5.
4. **A Definition copy / linked part with a plugged row**: draws plugged (readers take the resolved board's rows by `h.row`). Pinned in Task 1 (a `resolveBoard`'d copy).
5. **A section plane through the plug itself** (between the face and the step): the cap is solid, no hole outline at the head radius; one just below the step shows the bore's circle. Pinned in Task 3.

---

### Task 1: The decider

**Files:**
- Modify: `src/document/plugs.ts`
- Test: `src/document/plugDrawn.test.ts` (new)

**Interfaces:**
- Produces: `export interface PluggedEnds { head: boolean; exit: boolean }`;
  `export function pluggedEnds(board: Board, h: Hole, checks?: StockChecks): PluggedEnds`;
  `export function openPieces(board: Board, h: Hole, checks?: StockChecks): readonly Hole[]` (from `holeFaults.ts`: `holeInStock`, `stockChecks`, type `StockChecks`; from `holes.ts`: `holePieces`, `pieceRole`).

- [ ] **Step 1: Write failing tests.** Fixture: `plugs.test.ts`'s `ROW` / `side` (30 × 12 × 3/4, 3/16 through, 3/8 × 3/8 counterbore); an exit row `{ ...ROW, exitHead: 'counterbore', exitHeadDiameter: 3/8, exitHeadDepth: 1/8 }` (copy exact keys from `exitPlug.test.ts`). Holes via `partGeometry(b).holes`.
  - `pluggedEnds` on `{...ROW, plug: true}` → `{ head: true, exit: false }`; on `ROW` → both false.
  - exit row with `exitPlug: true` only → `{ head: false, exit: true }`; with both → both true.
  - countersunk mouth + plugged exit counterbore → `{ head: false, exit: true }`.
  - a hole whose row id matches nothing (`{ ...h, row: 'pin:x' }`, `{ ...h, row: '' }`) → both false.
  - a plugged row moved so a hole leaves the stock (e.g. `inset: -1`; assert `holeInStock` is false for it first) → both false.
  - `openPieces`: plugged head → no piece with role `'head'`, the bore kept; unplugged → `toEqual(holePieces(h))` (same identity per element).
  - a Definition copy (`resolveBoard` of a linked copy, as `links.test.ts` builds one) of a plugged part → head true.
- [ ] **Step 2:** `npx vitest run src/document/plugDrawn.test.ts` → FAIL (not exported).
- [ ] **Step 3: Implement** in `plugs.ts`: row by `board.holes.find((r) => r.id === h.row)`; `head` = `row.plug === true && row.head === 'counterbore'`; `exit` = `row.exitPlug === true && row.exitHead === 'counterbore'`; both false unless `holeInStock(board, h, checks)`. Doc comment names the spec and inv 50.
- [ ] **Step 4:** run → PASS; mutate (drop the `holeInStock` gate; swap the roles) → FAIL; restore.
- [ ] **Step 5: Commit** `fu 1085: pluggedEnds and openPieces, the one decider`.

### Task 2: X-ray voids

**Files:** Modify `src/document/holeFaults.ts` (`holeVoid`, ~:425–465). Test: `src/document/plugDrawn.test.ts`.

**Interfaces:** Consumes `pluggedEnds`. `holeVoid(board, h)` keeps its signature.

- [ ] **Step 1: Failing tests:**
  - plugged head (no exit): `holeVoid` returns 1 piece (the bore) whose caps are `[{ outer: boreMouth }, { outer: boreFar }]` (today's bore piece already caps `boreFar`, through or blind; the plug adds the mouth disc).
  - plugged exit only (mouth open): head piece unchanged; the bore piece's far cap is `{ outer: boreFar }` (a disc, no annulus); no exit piece.
  - both plugged: 1 piece, caps at both ends.
  - unplugged rows: `toEqual` today's result (snapshot the current output in the test before the change).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement:** in the headed branch, read `pluggedEnds` once; build the pieces as today, omitting the plugged ones and giving the bore piece a disc cap at each plugged end. Keep the bore piece's rings unchanged (convexity and winding hold).
- [ ] **Step 4:** run → PASS; also `npx vitest run src/viewport/holeVoids.test.ts src/document/holeFaults` → PASS. Mutate.
- [ ] **Step 5: Commit.**

### Task 3: Section caps

**Files:** Modify `src/document/section.ts` (`boredPieces` :330, its uses :268 and :411). Test: `src/document/plugDrawn.test.ts`.

**Interfaces:** `boredPieces` becomes `(board: Board, checks: StockChecks) => (h: Hole) => readonly Hole[]` built on `openPieces(...).filter((p) => p.depth > 0)`; compute `checks` once per build.

- [ ] **Step 1: Failing tests** (use `sectionCaps` as `section.test.ts` does, a plane square to the row's `along` axis through a hole's centre):
  - plugged head, plane cuts at that hole: no cap loop/hole edge at the head radius between the face and `headDepth`; the bore's width (`3/16`) still cut below the step. Measure via the cap polygons' extents at the head's depth band.
  - unplugged: today's caps, `toEqual`.
  - a leaning part (fixture from `section.test.ts`' lean cases) with a plugged row: same rule through `buildLeaningPieces`.
- [ ] **Step 2–4:** fail, implement, pass; mutate (call `holePieces` again) → FAIL.
- [ ] **Step 5: Commit.** Note: `sliceGeometryKey` already covers `plug` (`holeRowValues`); no key change.

### Task 4: Plans lines

**Files:** Modify `src/document/holeDrawing.ts` (`holeDrawingTagged` :45, `headedLines` :375). Test: `src/document/holeDrawing.test.ts` (append a `describe('fu 1085 plugged')`).

**Interfaces:** `headedLines(h, P, toward, clean, plugged: PluggedEnds)`; `holeDrawingTagged` computes `pluggedEnds(b, h, checks)` per hole.

- [ ] **Step 1: Failing tests** (`holeDrawingTagged(b, toward, visibleOnly)` on the fixture, toward the top face and toward the front):
  - plugged head, `visibleOnly` true, toward the face: exactly the mouth ring at `headDiameter / 2` is drawn; no ring at the step; no segment tagged `into`.
  - plugged head, `visibleOnly` false (hidden lines): no head wall segments and no step ring at radius `R`; the bore's rings at radius `3/32` at depth `headDepth` and at the far face are present.
  - plugged exit: the far face shows only the exit mouth ring; no exit wall.
  - unplugged: today's output `toEqual`.
- [ ] **Step 2–4:** fail, implement (skip the plugged pieces' walls and inner rings; keep their mouth ring; never set `into` on a plugged end), pass; also `npx vitest run src/document/drawing` → PASS. Mutate.
- [ ] **Step 5: Commit.**

### Task 5: Rims and snaps

**Files:** Modify `src/document/holeFaults.ts` (`cutHoleRims` :384), `src/document/snapPoints.ts` (floor snaps ~:364–378). Tests: `src/document/plugDrawn.test.ts`; `src/store/store.test.ts` (one case).

**Interfaces:** `cutHoleRims(board, h)` keeps its signature; it drops a plugged end's STEP ring (head far ring / exit step ring), keeping its mouth ring and the bore's rings.

- [ ] **Step 1: Failing tests:**
  - `cutHoleRims` on a plugged head: the ring of radius `R` at depth `headDepth` is absent; the mouth ring (radius `R`, depth 0) and the bore's two rings present. Plugged exit: likewise at the far side. Unplugged: `toEqual` today.
  - `snapPointsFor(b)`: plugged head → no `face-center` at depth `headDepth` on that hole's axis; the mouth centre stays. Plugged exit → no exit floor snap; the far-face centre stays.
  - store: put the tape's `tapeAnchor` on the counterbore floor snap of an unplugged row (as existing `dropHeldIfGone` tests do), then the store's hole-row edit that sets `plug: true` → `tapeAnchor` is `null`.
- [ ] **Step 2–4:** fail, implement (in `snapPointsFor`, `pluggedEnds(board, h)` gates each floor push), pass; mutate.
- [ ] **Step 5: Commit.**

### Task 6: Viewport mesh

**Files:** Modify `src/viewport/grainTiling.ts` (`holeMesh` headed branch :1600–1649; new export), `src/viewport/BoardMesh.tsx` (the `geometries` memo :222–294 and the material JSX :619–660). Test: `src/viewport/plugDrawnMesh.test.ts` (new; pure geometry, as `holeCutMesh.test.ts`).

**Interfaces:**
- `holeMesh` gains `pluggedEnds(board, h, checks)`: a plugged head skips its wall `band` and step `band`, and closes the bore at `boreTop` with a disc facing `+dir` (into the bore, the `toExit` normal); a plugged exit skips the exit wall and exit step and closes the bore with `disc(boreFar, plan)`.
- New `export function plugFacesMesh(board: Board, holes: readonly Hole[], checks?: StockChecks): { material: string; mesh: PartMeshData }[]` — per plugged end a flush disc on the face from the SAME ring vertices `faceTriangles` cuts (`holeRing(head, 0)` / `holeRing(exit, 0)`), normal outward from the face, UVs from that FACE's plan in `facePlans(board)` (so the disc's UVs equal the surrounding face's at the same points), grouped by `row.plugMaterial ?? board.material`.
- `faceTriangles`/`cuttingPieces`/`mergeHoledPlanes` are NOT changed (the face stays cut at `R`).

- [ ] **Step 1: Failing tests:**
  - plugged head: `holeMesh` has no triangle whose vertices all lie at radius `R` with axial depth in `(0, headDepth)`; it has triangles at depth `headDepth` covering radius `≤ r` with normal `+dir`.
  - plugged exit: mirror. Both: neither wall.
  - `plugFacesMesh`: one entry per material; disc triangles on the face plane, outward normal, total area `π R²` within the ring's polygon area; each disc vertex's UV equals the face mesh's UV at the same position (take the face's triangle from `bodyMesh` sharing that vertex).
  - picked `plugMaterial: 'walnut'` (a catalog id; read `materials.ts` for a valid one) → entry material `'walnut'`.
  - watertight: the plugged part's `bodyMesh` + `holesMesh` + `plugFacesMesh` meshes form a closed surface (every edge used twice), as `mortiseWatertight.test.ts` checks.
  - unplugged: `holeMesh` `toEqual` today; `plugFacesMesh` → `[]`.
- [ ] **Step 2–4:** fail, implement, pass; mutate (skip the bore closure → watertight FAIL).
- [ ] **Step 5: BoardMesh:** in the `geometries` memo add the plug faces as items, each drawn with that wood's six grain materials exactly as the part's own (`grainTexture(grainFamily(material), kind)`, `catalog.color(material)` read in JSX as bands do). No new memo key (`boardUVSignature` covers `plug`, `plugMaterial`). Run `npm run build` → PASS.
- [ ] **Step 6: Commit.**

### Task 7: Records and the browser check

**Files:** `docs/invariants.md` (inv 50, full), `docs/invariants-condensed.md`, `CLAUDE.md` (inv 50's line), `docs/module-map.md` (`plugs.ts`, `grainTiling.ts`, `holeDrawing.ts`, `section.ts`, `snapPoints.ts` entries), `docs/follow-ups.md` (fu 1085 Status in its own entry; a new residue entry 1100 with the spec's non-goals, record-only), `docs/browser-verification-plug-drawn.md` (new).

- [ ] **Step 1:** Inv 50 sentence, verbatim in all three: "A plugged counterbore end (`plug`, `exitPlug`) is drawn FILLED in the finished views (viewport, X-ray, section, Plans, snaps) through ONE decider, `pluggedEnds` (`openPieces`), in `holeFaults.ts`; the part diagram draws it open; a hole not in the stock draws open."
- [ ] **Step 2:** Full suite in a worktree (memory: run-full-suite-in-a-worktree) and `npm run build` → green; record the counts.
- [ ] **Step 3:** Browser check on dev (`npm run dev -- --port 5199 --strictPort`, the user's Chrome): rows — (1) a plugged counterbored screw row shows flush discs with a rim circle; (2) a picked contrasting plug wood; (3) X-ray shows the bore, no counterbore; (4) a section through the plug: solid cap, bore below; (5) Plans front/top with hidden lines: plug circle, bore dashed; (6) a plugged far side on a bolt row; (7) a faulted plugged row draws open. Look left to the user's eye. Write the record.
- [ ] **Step 4: Commit** the records; merge with `--no-ff` only after the user's "merge and deploy".
