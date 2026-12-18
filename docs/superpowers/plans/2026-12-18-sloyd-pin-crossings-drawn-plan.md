# Pin crossings drawn in Plans and the part diagram — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Plans and the cut-list part diagram stop drawing a pin's bore across the socket or mortise it crosses, and stop drawing the cavity's wall across the pin's bore (fu 1122 D6, with fu 1105's diagram pin bores).

**Architecture:** `withCrossings` (`pinCrossings.ts`) already attaches `crossing` to a crossed pin and `windows` to its cavity in `partGeometry`. It gains a cavity reference and three solvers (a line against the cavity's air, a line against the pin's bore, the loops at any segment count), built on the same per-generator solves the loops are made from. Plans (`holeDrawing.ts`) and the diagram (`diagram.ts` → `PartDiagram.tsx`) cut their existing lines with those solvers; nothing else decides.

**Tech Stack:** TypeScript, Vitest, React (SVG diagram).

**Spec:** `docs/superpowers/specs/2026-12-18-sloyd-pin-crossings-drawn-design.md` (APPROVED 2026-12-18).

## Global Constraints

- Only a pin carrying `crossing` from `partGeometry` is drawn crossed; no second "does it cross" judgement (inv 50).
- A part with no crossing pin: Plans and the diagram byte for byte as master (`drawingIdentity`, `diagramIdentity`, the cam pair's diagram tests unchanged).
- `withCrossings`' guard (which pins cross) is unchanged; the viewport mesh is unchanged (`pinCrossingMesh.test.ts`' byte hashes stay green).
- Every point through the part's one composition (`toWorld` / `fromWorld`), inv 44.
- Per printed line: a root past the cavity's span or the pin's length is clamped; a line with no real root is drawn whole (design E1, Claude's call 6).
- Plans' loops at `DRAWING_HOLE_SEGMENTS` (96); the mesh keeps `HOLE_SEGMENTS` (48). A 96-loop whose any vertex fails the solve falls back to the pin's own 48-vertex `crossing` loops.
- No schema change, no new words.

## Review Focus

- A tilted (staked) socket seen in a view not containing its bit (compound case): breaks still land on the drawn wall, never off it — test in Task 3 (break endpoints within the wall's axial span).
- A pin pair or a staggered pair through one mortise: each pin's breaks only its own; the mortise lines cut by both — Task 2.
- A through pin AND a stopped pin (the far piece ends at the pin's bottom, not the face) — Tasks 2 and 3.
- `visibleOnly` (Plans' exploded isometric) with a clean crossing pin: exactly master's lines — Task 2.
- A socket crossed by a pin whose `crossing` was refused (r/R ≈ 0.987, past WINDOW_HALF): drawn whole, as master — Tasks 2 and 3.

---

### Task 1: The solvers in the one home

**Files:**
- Modify: `src/document/pinCrossings.ts`, `src/document/holes.ts` (the `crossing` key's type, ~l.380)
- Test: `src/document/pinCrossings.test.ts`

**Interfaces:**
- Produces:
  - `export type Cavity = { socket: Hole } | { mortise: MortiseShape }` (the cavity BEFORE its `windows` key; a reference, not a copy).
  - `Hole.crossing` becomes `{ entry: readonly V3[]; exit: readonly V3[]; cavity: Cavity }`.
  - `export function cavitySpan(pin: Hole, a: V3, e: V3): [number, number] | null` — board-local segment a→e (parallel to the pin's bit); the fractions f0 < f1 in [0, 1] inside the cavity's air of `pin.crossing!.cavity`. Socket: `socketLoops`' quadratic, roots clamped to the wall's span (mouth plane, far end / blind bottom) and to [0, 1]; mortise: the two cheek-plane hits, null if either lies outside its wall rectangle (`mortiseLoops`' test). Null when no real root or f1 − f0 ≤ 1e-12.
  - `export function boreSpan(pin: Hole, a: V3, e: V3): [number, number] | null` — the fractions of a→e inside the pin's cylinder (radius `pin.radius` about its axis), clamped to the pin's length (0 … `pinLength` along the unit bit) and [0, 1]; null when none.
  - `export function crossingLoops(pin: Hole, n: number): { entry: V3[]; exit: V3[] }` — the loops through `holeRing(pin, 0, n)`, same solve per generator; any vertex failing → `pin.crossing`'s own loops.

- [ ] **Step 1: Write failing tests** (`describe('the printed-line solvers (fu 1122 D6, E1)')`):
  - `crossingLoops(pin, 48)` equals `pin.crossing.entry/exit` vertex for vertex within 1e-12 (square, staked, reamed socket; plain mortise).
  - `crossingLoops(pin, 96)`: 96 vertices each loop, each on both surfaces within 1e-9 (`onBoth`'s predicate).
  - `cavitySpan` on the pin's generator through ring vertex k (a = ring[k], e = ring[k] + pinLength·û): its endpoints equal entry[k] / exit[k] within 1e-9.
  - `cavitySpan` worked value: square leg fixture, the generator at offset x = 0 along the length → f0·L = 0.75 − 0.375 within 1e-9 (the existing comment's number).
  - `boreSpan` on the square socket's generator through the pin's axis plane (the socket wall line at the pin's side): endpoints on the pin's cylinder within 1e-9, span length 2·0.125 = 0.25 within 1e-9.
  - `boreSpan` on a line missing the pin → null; `cavitySpan` on a line beside the socket → null.
  - `pin.crossing.cavity` is the socket / mortise (`'socket' in` / `'mortise' in`, its `row` / `id`).
- [ ] **Step 2:** `npx vitest run src/document/pinCrossings.test.ts` — the new tests FAIL (not exported).
- [ ] **Step 3:** Implement: extract the per-generator socket solve (returns the raw roots t1, t2) and mortise solve from `socketLoops` / `mortiseLoops`; the loop builders keep their strict guard on top of them; the three exports reuse them. Record the cavity in `withCrossings`.
- [ ] **Step 4:** `npx vitest run src/document/pinCrossings.test.ts src/viewport/pinCrossingMesh.test.ts` — PASS (mesh byte hashes unchanged).
- [ ] **Step 5:** Mutate (clamp removed; 96 fallback removed; boreSpan without the pin-length clamp) and see a test red each; restore. Commit.

### Task 2: Plans

**Files:**
- Modify: `src/document/holeDrawing.ts` (`holeDrawingTagged`, `mortiseDrawingSegments`)
- Create: `src/document/pinCrossingDrawing.test.ts`

**Interfaces:**
- Consumes: `cavitySpan`, `boreSpan`, `crossingLoops`, `Hole.crossing.cavity` (Task 1).

- [ ] **Step 1: Write failing tests** — fixtures copied from `pinCrossings.test.ts` (leg, seat, reamed leg `taper`, mortised: plain, round, stepped, pair, staggered; stopped `pinDepth`). Views: FRONT/SIDE/TOP `toward` of `drawing.ts` plus one oblique `[1, 1, 1]`. Helper `lengthInside(lines, inAir)`: sample each segment at 200 points (board-local via `fromWorld`), sum length where the predicate holds.
  - `pin's lines inside the cavity's air → 0` (< 1e-6) for every fixture × view; on master the leg's square view reads ≈ 1.41 and the mortise's ≈ 0.50 (assert the fixtures are crossed: `pin.crossing` defined).
  - `socket's and mortise's lines inside the pin's bore → 0` (< 1e-6, the predicate shrunk by 1e-6 radially).
  - `each loop is drawn`: 96 closed segments tagged with the pin's row (a planar mortise loop seen edge-on: ONE segment, R2).
  - `visibleOnly`, a clean crossing pin: `holeDrawingTagged(b, toward, true)` deep-equals master's (no loops) — master output snapshotted before the change (`toMatchSnapshot` taken on master first).
  - r/R ≈ 0.987 (pinCrossings' WINDOW_HALF fixture): lines equal master's.
- [ ] **Step 2:** `npx vitest run src/document/pinCrossingDrawing.test.ts` — FAIL on the measurements (snapshot tests pass on master; commit the snapshot first).
- [ ] **Step 3:** In `holeDrawingTagged`, after the per-hole lines: a hole with `crossing` and not `inside(h)` has each wall line cut by `cavitySpan` (endpoints `fromWorld` to local) and gets `crossingLoops(h, DRAWING_HOLE_SEGMENTS)` as closed rims (edge-on planar loop → the one segment, as `arcOutline`'s rule); a hole with `windows` has each wall line cut by `boreSpan` of every pin whose `crossing.cavity.socket` row and index are its own. In `mortiseDrawingSegments`, after `onceOnSheet`, each line of a mortise with `windows` cut by `boreSpan` of each pin whose cavity is that mortise (by id).
- [ ] **Step 4:** `npx vitest run src/document/pinCrossingDrawing.test.ts src/document/drawingIdentity.test.ts src/document/holeDrawing*.test.ts` — PASS.
- [ ] **Step 5:** Mutate (no wall cut; no loops; socket cut skipped; mortise cut skipped; loops at 48) — each red; restore. Commit.

### Task 3: The part diagram

**Files:**
- Modify: `src/document/diagram.ts` (`DiagramHoleSide`, `buildDiagrams` side pass ~l.979–1150), `src/panels/PartDiagram.tsx` (wall rendering ~l.541–647)
- Test: `src/document/diagramPins.test.ts`

**Interfaces:**
- Consumes: Task 1's solvers.
- Produces: `DiagramHoleSide.breaks?: { wall: 0 | 1; from: number; to: number }[]` — axial coordinates (the hole's face dimension, as the cam `gap`'s `from`/`to`); wall 0 the min-lateral wall (a `quad`'s `m1→f1`), wall 1 the other. Absent when empty.

- [ ] **Step 1: Write failing tests** (`describe('pin crossings on the part diagram (fu 1122 D6)')`):
  - square leg: the pin's side box in the view across both axes has breaks on both walls over the socket's ±R (0.375 each side of the socket axis, within 1e-9); in the socket's entry view over ±√(R² − r²) (√(0.375² − 0.125²)); the socket's box in the across view has breaks on both walls over the pin's ±r (0.125); in the other view no break on the socket.
  - mortise: the pin's box breaks on both walls exactly between the two cheek planes; no mortise side box exists.
  - staked seat (`quad`): every break's from/to within the quad wall's axial span; the pin's breaks present.
  - stopped pin: breaks present, `bottomAt` unchanged.
  - a cam pair's sides deep-equal master's (`gap` only, no `breaks`); r/R ≈ 0.987: no `breaks` anywhere.
- [ ] **Step 2:** `npx vitest run src/document/diagramPins.test.ts` — FAIL.
- [ ] **Step 3:** In `buildDiagrams`: when `pinRows` is non-empty, read `partGeometry(stored).holes` once, map crossed pins by `row:index`. For a crossed pin's side in a view: its two walls' 3D lines (centre ± r along the view's lateral dimension, along the bit to `pinLength`) → `cavitySpan` → axial from/to. For a socket row with crossing pins: its two silhouettes from `coneSilhouettes(sock, toward)` (k = 0 for a cylinder; toward = the view's normal axis), each assigned to the wall whose mouth corner is nearer laterally, `boreSpan` of each crossing pin → axial from/to. In `PartDiagram.tsx`: a wall with breaks is drawn as its pieces outside every break (straight walls split on the axial coordinate; a `quad` wall split at the points where its axial coordinate equals from/to, interpolated); a break of zero length draws nothing.
- [ ] **Step 4:** `npx vitest run src/document/diagramPins.test.ts src/document/diagramIdentity.test.ts src/document/diagram*.test.ts src/panels` — PASS.
- [ ] **Step 5:** Mutate (pin breaks off; socket breaks off; wrong wall assignment; renderer ignores breaks — via a PartDiagram render test asserting the split line count) — each red; restore. Commit.

### Task 4: Records, verification, review

**Files:** `docs/invariants.md` (inv 50), `docs/invariants-condensed.md`, `CLAUDE.md` (inv 50 line), `docs/module-map.md` (`pinCrossings.ts`, `holeDrawing.ts`, `diagram.ts`), `docs/follow-ups.md` (fu 1122's Status), `docs/browser-verification-pin-crossings-drawn.md`.

- [ ] **Step 1:** Inv 50: "Plans and the part diagram read a pin's crossing only through `cavitySpan`, `boreSpan`, `crossingLoops`" — full, condensed, CLAUDE.md line (keep CLAUDE.md under ~30KB).
- [ ] **Step 2:** `npm run build` — clean.
- [ ] **Step 3:** Full suite in a detached worktree (symlinked node_modules): `npm test` — green; record the count.
- [ ] **Step 4:** Browser (dev :5199, the user's Chrome): Plans with hidden lines on the "fu 1120 check: stale turn pins" stool; the seat's part diagram; a new dev project with a drawbore mortise (Plans and diagram). Record rows; no localStorage cleared.
- [ ] **Step 5:** Final review by a fresh subagent on the most capable model; fix what it finds; commit; status BUILT in fu 1122. Merge and deploy only on the user's word.
