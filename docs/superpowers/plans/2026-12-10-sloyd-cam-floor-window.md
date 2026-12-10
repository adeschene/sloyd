# Cam floor window (fu 599) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A cam-and-bolt pair whose bolt touches or dips into the cam's floor (bolt centre line still above it) is recognised and modelled exactly, so Häfele's 13.5 mm catalogue depth pairs on 19 mm and 3/4" board.

**Architecture:** `holes.ts` gains the ONE floor classifier (`camFloorCase`, pure geometry, no recogniser) and the ONE exact-point builder (`camGroove`), memoised per frozen bolt like `camLoop`. `camBolt.ts` `meets` widens clause 4 (and reads clause 6 on the inscribed radius for a dipping pair) through `camFloorCase`. Every drawing reader (mesh, rims, drawings, diagrams, voids) branches on `camGroove(...)` and keeps today's path byte for byte when it is null (a clear pair).

**Tech Stack:** TypeScript, Vitest, Three.js (`ShapeUtils.triangulateShape`), React (Holes panel only through existing text).

**Spec:** `docs/superpowers/specs/2026-12-10-sloyd-cam-floor-window-design.md` (approved 2026-12-10). Base spec: `docs/superpowers/specs/2026-10-30-sloyd-cam-and-bolt-design.md`.

## Global Constraints

- Branch `cam-floor-window` off `master`; commit there; never `git stash`; stage explicit paths. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `DIP_MIN = 1e-4` (inches). Cases by `δ = t + r − D`: clear `δ < −DIP_MIN`; touching `|δ| ≤ DIP_MIN`; dipping `δ > DIP_MIN`; all need `t < D − DIP_MIN` (centre line above the floor). `t` = bolt centre measured from the cam's mouth along the cam's axis.
- A DIPPING pair reads clause 6 on the inscribed radius: `s² + r² ≤ (R·cos(π/HOLE_SEGMENTS))² − HOLE_EPS`. Clear and touching pairs keep `s² + r² ≤ R² − HOLE_EPS`.
- A clear pair is byte for byte as before in every reader: mesh, rims, drawings (`drawingIdentity`), diagrams (`diagramIdentity`), voids. No existing test's expectation changes except the fu 599 refusal tests named in Task 2.
- Every exact point (`P₁`, `P₂`, `Q₁`, `Q₂`, the open loop) is computed ONCE in `camGroove` and read by every face sharing it; `camGroove(mateHole(cam))` is bit for bit `camGroove(bolt)`.
- No schema change; `CURRENT_VERSION` stays 54.
- Perf budgets in `holesPerf.test.ts` are never raised (≤ 40 ms healthy, ≤ 100 ms faulted, the minimum of 9).
- Refusal sentence unchanged: `The bolt bore reaches the cam's floor — make the cam at least X deep.`
- Mutation-test every new test (CLAUDE.md): break the code it guards, see it fail, restore.
- `npm run build` must be clean before any claim that it compiles.

## Review Focus

1. **A cam depth typed near a bolt ring vertex's height** (a generator a rounding off the floor plane): the mesh must stay watertight — pinned by Task 4's sweep over every ring vertex's height ± 1e-7.
2. **A mirrored or curved part with a dipping pair**: the window and notch must close the same way — Task 4's cases.
3. **A bolt run nearly to the cam's far wall with a dip** (clause 6 inscribed): refused, never a mesh hole — Task 1 test `a dipping bolt past the inscribed radius is not a pair` and Task 4's fixture check.
4. **The cam entered from the min face (`from: 'min'`)**: the floor plane is on the other side; every sign through `dir` — Task 3 test `from min mirrors the groove` and Task 4 case.
5. **Editing an existing pair from clear to dipping in the Holes panel** (a shallower cam): accepted, no `separates` refusal — Task 9 test.

---

### Task 1: The floor classifier and the widened recogniser

**Files:**
- Modify: `src/document/holes.ts` (beside `camLoop`)
- Modify: `src/document/camBolt.ts` (`meets`)
- Modify: `src/document/camBoltFixtures.ts` (new fixtures)
- Test: `src/document/camBolt.test.ts`

**Interfaces:**
- Produces (holes.ts): `export const DIP_MIN = 1e-4;` `export type CamFloorCase = 'clear' | 'touching' | 'dipping' | 'past-centre';` `export function camFloorCase(cam: Pick<Hole, 'axis' | 'dir' | 'centre' | 'depth'>, bolt: Pick<Hole, 'centre' | 'radius'>): CamFloorCase` (no mouth-side test, no clause 6: floor only).
- Produces (camBoltFixtures.ts): `export function hafele(thickness: number, camDepth = mm(13.5), boltDepth = mm(24)): Board` — `camPart({ thickness, holes: [{ ...CAM, depth: camDepth }, { ...BOLT, depth: boltDepth, inset: thickness / 2 }] })`.

- [ ] **Step 1: Branch.** `git checkout -b cam-floor-window`.
- [ ] **Step 2: Write the failing tests** in `camBolt.test.ts`, `describe('the cam floor (fu 599 floor window)')`:
  - `camFloorCase classifies`: on `hafele(mm(19))` cam/bolt holes → `'touching'`; `hafele(0.75)` → `'dipping'`; `hafele(0.75, mm(14.5))` → `'clear'`; `hafele(0.75, mm(9.5))` → `'past-centre'`; for a constructed `t, r, D`: `δ = −DIP_MIN` → touching, `δ = −DIP_MIN − 1e-12` → clear, `δ = DIP_MIN` → touching, `δ = DIP_MIN + 1e-12` → dipping, `t = D − DIP_MIN` → past-centre, `t = D − DIP_MIN − 1e-12` → dipping.
  - `Häfele 13.5 mm pairs on 19 mm and on 3/4"`: `camPairRows(hafele(mm(19)))` and `camPairRows(hafele(0.75))` each equal one whole pair (`.length === 1`), `camPartners(...).size === 4`.
  - `past the centre line is not a pair`: `camPartners` on `hafele(0.75, mm(9.5))` has size 0.
  - `a dipping bolt past the inscribed radius is not a pair`: `hafele(0.75, mm(10.5), mm(30.335))` → size 0; `hafele(0.75, mm(14.5), mm(30.335))` (clear) → size 4.
  - The mouth side of clause 4 and every other clause: existing tests stay green unchanged.
- [ ] **Step 3: Run** `npx vitest run src/document/camBolt.test.ts` — the new tests FAIL (no export / not paired).
- [ ] **Step 4: Implement** `DIP_MIN`, `CamFloorCase`, `camFloorCase` in `holes.ts`; in `meets` replace clause 4's floor half by `camFloorCase(f, e) !== 'past-centre'` (keeping the mouth half `t − r > HOLE_EPS` exactly as today) and clause 6's bound by `(dipping ? (R * Math.cos(Math.PI / HOLE_SEGMENTS)) ** 2 : R * R) − HOLE_EPS`. Add `hafele` to the fixtures file.
- [ ] **Step 5: Run** the file — PASS. **Mutate**: `≤ DIP_MIN` → `<` on each side; drop the centre test; use `R*R` for dipping — each fails a test. Restore.
- [ ] **Step 6: Commit** `feat: the cam floor's three cases, clause 4 widened (fu 599)`.

### Task 2: The refusal names the shallowest depth that pairs

**Files:**
- Modify: `src/document/camBolt.ts` (`camFloorReach` → `camFloorPast`), `src/document/holeFaults.ts` (`HoleFault.camFloor`, line ~664), `src/document/holeText.ts` (`camFloorRefusal`)
- Test: `src/document/camBolt.test.ts`, `src/document/holeText.test.ts`, `src/panels/Holes.test.tsx`

**Interfaces:**
- Consumes: `camFloorCase`, `DIP_MIN` (Task 1).
- Produces: `export function camFloorPast(x: Hole, y: Hole): { cam: Hole; past: number } | null` — non-null only when the pair fails ONLY because `camFloorCase === 'past-centre'`; `past` the depth the cam must strictly exceed: `t + DIP_MIN` when the dipping clause 6 holds there, else `t + r − DIP_MIN` (then a touching/clear pair); confirmed by `meets({ ...f, depth: past + 1e-6, reach: past + 1e-6 }, e)` (null if it fails). `HoleFault.camFloor?: { past: number; max: number }` (every depth in `(past, max]` pairs; the set is upward-closed). `camFloorRefusal` unchanged signature; picks the first tick strictly past `past` (`Math.floor(past * k + 1e-9) + 1) / k`), null when it is past `max`.

- [ ] **Step 1: Rewrite the fu 599 tests** (these are the only existing expectations that change; the 13.5 mm case now pairs):
  - holeText `camFloorRefusal`: fault from `hafele(0.75, mm(9.5))` → metric `make the cam at least 9.6 mm deep.`, imperial `make the cam at least 7/16" deep.`; the `max` bound test on the same fault with `max: mm(9.55)` → null, `mm(9.6)` → non-null; a `past` ON a tick (`{ past: 96 / 254, max: 1 }`) → `at least 9.7 mm deep`.
  - camBolt `camFloorPast`: `hafele(0.75, mm(9.5))` → `past` = `0.375 + DIP_MIN` (1e-12); null for a recognised pair (`hafele(0.75)`), for a bolt off the cam's axis (clause 3), and for a third-hole meeting.
  - Holes.test.tsx: the cam-pair typing test types `9.5mm` (not 13.5) and expects the 7/16" sentence; a new test types `13.5mm` on the 3/4" Cam lock and expects NO refusal (the depth is stored).
- [ ] **Step 2: Run** the three files — FAIL.
- [ ] **Step 3: Implement** `camFloorPast` (replacing `camFloorReach`; update its one caller in `holeFaults.ts` and the doc comment on `HoleFault.camFloor`), and `camFloorRefusal`'s tick from `past`.
- [ ] **Step 4: Run** — PASS. **Mutate**: drop the `meets` confirmation; use `t` without `DIP_MIN`; `+1` → `+0` in the tick — each fails. Restore.
- [ ] **Step 5: Commit** `feat: the cam-floor refusal names the first depth past the bolt's centre (fu 599)`.

### Task 3: The exact points (`camGroove`)

**Files:**
- Modify: `src/document/holes.ts`
- Test: create `src/document/holes.camGroove.test.ts`

**Interfaces:**
- Consumes: `camFloorCase` (Task 1), `ringOf`, `loopOf`, `mateHole`, the memo (`memoOf`, `freezeRing`).
- Produces:
```ts
export interface CamGroove {
  case: 'touching' | 'dipping';
  /** E's ring indices (0..n−1, ascending in ring order from the first below the floor, wrapping) whose generators are BELOW
   *  the floor. Touching: []. A vertex within FLOOR_SNAP of the floor plane counts as ON it (never below). */
  below: readonly number[];
  /** On F's TRUE cylinder at the floor plane: dipping, P₁ on the crossing line entering `below`, P₂ leaving it; touching, [P, P]
   *  (the extreme generator's point). */
  P: readonly [V3, V3];
  /** Dipping: on E's bottom plane, the crossing lines' ends Q₁ (with P₁), Q₂ (with P₂). Touching: null. */
  Q: readonly [V3, V3] | null;
  /** E's crossing of the floor plane on its MOUTH plane (M₁ with P₁, M₂ with P₂), the split facets' mouth-side ends. Dipping only. */
  M: readonly [V3, V3] | null;
  /** The loop on F's cylinder. Dipping: OPEN, P₁, then camLoop's vertices of the above-floor generators in ring order, then P₂.
   *  Touching: closed, n points, camLoop's with the extreme generator's vertex replaced by P. */
  loop: readonly V3[];
}
export const FLOOR_SNAP = 1e-9;
export function camGroove(h: Hole, n = HOLE_SEGMENTS): CamGroove | null; // h a bolt OR a cam (through mateHole); null when clear or unpaired
```
  The crossing line `cᵢ` is the facet edge (ring k → k+1) crossing the floor plane, linear interpolation on that edge; the SAME `c` gives M (mouth plane), P (cam cylinder at the floor, the `b` coordinate from `F.centre[b] − dir·√(R² − (c − F.centre[c])²)`, as `loopOf`), Q (bolt bottom plane). Memoised at the default `n` on a frozen bolt; on a cam, computed from `mateHole(cam)` and memoised on the cam.

- [ ] **Step 1: Write the failing tests:**
  - `null for a clear pair and for an unpaired hole` (`camPart()`'s holes from `partGeometry`).
  - `Häfele 3/4": dipping, one generator below, P on the cam cylinder at the floor, Q on the bolt's bottom plane`: `below.length === 1`; `|dist(P, cam axis) − R| < 1e-12` and `P[a] === floor` exactly; `Q[b] === bolt bottom` exactly; `P[c] === Q[c] === M[c]` bit for bit; loop length `n − 1 + 2`.
  - `a deep dip (cam mm(10.5)) puts several generators below`, `below` contiguous.
  - `Häfele 19 mm: touching, P is the extreme generator on the floor, loop closed with n points`.
  - `the cam's camGroove is the bolt's bit for bit` (`camGroove(cam)` deep-equals `camGroove(bolt)` field by field with `Object.is` on every number).
  - `from min mirrors the groove`: `hafele(0.75)` with the cam `from: 'min'` and the bolt mirrored in thickness — `P[a]` equals the min-side floor plane; same `below.length`.
  - `a generator within FLOOR_SNAP of the floor counts as on it`: a cam depth set to a ring vertex's height + 1e-10 → that index not in `below`, and no M/P/Q duplicates a ring vertex by less than 1e-9 except bit-equal.
  - `memoised`: two calls on the same frozen bolt return the same object.
- [ ] **Step 2: Run** `npx vitest run src/document/holes.camGroove.test.ts` — FAIL.
- [ ] **Step 3: Implement** `camGroove` as specified.
- [ ] **Step 4: Run** — PASS; existing `camBolt.test.ts` (which tests `camLoop`) still PASS. **Mutate**: compute `P[c]` independently of `M[c]` (re-derive from the true circle) → the bit-equality test fails; drop `FLOOR_SNAP` → the snap test fails. Restore.
- [ ] **Step 5: Commit** `feat: camGroove, the cam floor's exact points (fu 599)`.

### Task 4: The mesh (watertight)

**Files:**
- Modify: `src/viewport/grainTiling.ts` (`holeMesh`: the `mate.role === 'cam'` branch ~1415 and `camWall` ~1313)
- Test: `src/viewport/curvesWatertight.test.ts`, `src/viewport/holesPerf.test.ts`

**Interfaces:**
- Consumes: `camGroove` (Task 3), `hafele` (Task 1).

- [ ] **Step 1: Write the failing tests** in `curvesWatertight.test.ts`, `describe('a touching or dipping cam pair is watertight (fu 599 floor window)')`, using `unmatchedEdges(...).unmatched === 0` and `triangles > 0`:
  - cases: `hafele(mm(19))` (touching δ = 0); touching at `δ = ±DIP_MIN`; `hafele(0.75)` (Häfele dip); `hafele(0.75, mm(10.5))` (deep dip); a dip just past `DIP_MIN`; the cam centre line `+ 2·DIP_MIN` (deepest dip); `hafele(0.75)` with `curves: [ARCH]`; `mirrorPart(hafele(0.75))`; `hafele(0.75)` plus `camBore` (counterbore); the cam `from: 'min'`.
  - fixture check (as the existing `the fixtures are what they claim`): every case has 4 paired, clean holes; every `camGroove(bolt).loop` point and every `P`, `Q` is a drawn vertex.
  - `sweep`: on `hafele(0.75, D)` for D from `t + 2·DIP_MIN` to `t + r + 0.01` in 120 equal steps, PLUS for each ring vertex height `hₖ` of the bolt the depths `hₖ ± 1e-7` and `hₖ`, PLUS `t + r ± DIP_MIN ± 1e-12`: `unmatched === 0` for every depth that pairs (assert pairing first).
  - holesPerf: `camLocksDipping` (as `camLocks` with every cam `depth: mm(10.5)`) under the 40 ms bound, same harness.
- [ ] **Step 2: Run** — FAIL (unmatched > 0).
- [ ] **Step 3: Implement** in `holeMesh`:
  - bolt branch: when `camGroove(h)` is null, today's band unchanged. Touching: today's band to `groove.loop` (closed). Dipping: band from mouth ring to `loop` for above-floor generators; full-length quads mouth→bottom ring for `below` generators; the two split facets, each as two planar polygons: for a facet from an above-floor generator k to a below-floor generator j, the ABOVE part `[ring_k(mouth), M, P, loop vertex of k]` and the BELOW part `[M, ring_j(mouth), ring_j(bottom), Q]`; the bottom piece: bottom-ring vertices of `below` plus `Q₁`, `Q₂` (convex fan); all through `emit`/`clip` as today.
  - cam branch (`camWall`): touching — the window contour is ONE polygon through `P` (the pinch), no hole; dipping — ONE polygon: top row k0..k1+1, far row back to the column past `P₂`, `P₂`, the loop reversed to `P₁`, far row to k0; then the floor: far ring with `P₁`, `P₂` inserted between their far-ring neighbours, notched `P₁ → Q₁ → Q₂ → P₂` (touching: `P` inserted, no notch), triangulated in the floor plane with `ShapeUtils.triangulateShape`, emitted with `backWorld`. Today's `bow`/`sag` trick stays for the top row; the far row's collinearity hazard is handled by the same reflex bow only on vertices NOT shared with the floor polygon (the builder verifies with the sweep). The `tris.length` fallback stays (draws whole; the watertight test catches it).
- [ ] **Step 4: Run** both files — PASS; all existing `camCases` still PASS. **Mutate**: drop the split facets' below part → unmatched > 0; skip inserting `P₁` into the floor → unmatched > 0. Restore.
- [ ] **Step 5: Commit** `feat: the cam's floor window and the bolt's groove in the mesh (fu 599)`.

### Task 5: Rims (viewport edges)

**Files:**
- Modify: `src/document/holes.ts` (`holeRims` ~849)
- Test: `src/document/holes.camGroove.test.ts`

- [ ] **Step 1: Failing tests**, `describe('rims of a touching or dipping pair')`:
  - dipping bolt (`hafele(0.75)`): rims = mouth ring (n segments) + open loop (`loop.length − 1` segments) + `P₁Q₁`, `P₂Q₂` + bottom ring's below-floor polyline `Q₁ … Q₂` + chord `Q₁Q₂`; every segment endpoint is one of `camGroove`'s points or a ring vertex (`Object.is`).
  - dipping cam: mouth ring + far ring with `P₁`, `P₂` inserted and the run between them absent (no segment has both ends in that run).
  - touching: bolt rims = today's with `groove.loop`; cam's far ring has `P` inserted (n + 1 segments).
  - clear: `holeRims` output deep-equals today's (snapshot of the existing fixture taken before the change, asserted `Object.is` per number).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; mutate (draw the cam's full far ring) → fails. **Step 5: Commit** `feat: rims of the cam's floor window (fu 599)`.

### Task 6: Drawings

**Files:**
- Modify: `src/document/holeDrawing.ts` (`boltLines`, `camLines`)
- Test: `src/document/holeDrawing.test.ts`

- [ ] **Step 1: Failing tests**, `describe('a dipping cam pair in drawings (fu 599)')` on `hafele(0.75, mm(10.5))`:
  - view along `c` (the existing pair tests' front view): the bolt's lower silhouette runs from the mouth to the bolt's bottom (its end point's `b` = bolt bottom, 1e-9); the upper one stops on the cam cylinder as today.
  - the loop rim is the open polyline from `camGroove(h, DRAWING_HOLE_SEGMENTS)` (segments = `loop.length − 1`), plus the slot lines, the bottom ring's below-floor part and `Q₁Q₂`.
  - the cam's floor rim omits the window run; its bolt-side silhouette stops at the floor (`hi ≥ depth` branch: one piece `[0, lo]`) — assert, no code change expected.
  - `drawingIdentity` and the existing pair tests unchanged.
- [ ] **Step 2–4:** run FAIL → implement → PASS; mutate (bolt silhouettes all stop on the cylinder) → fails.
- [ ] **Step 5: Commit** `feat: drawings of the cam's floor window (fu 599)`.

### Task 7: Part diagrams

**Files:**
- Modify: `src/document/diagram.ts` (~572–610), `src/panels/PartDiagram.tsx` only if `DiagramHoleSide` gains a field
- Test: `src/document/diagram.test.ts`

**Interfaces:**
- Produces: in the cam's entry view, a dipping bolt pushes a SECOND `DiagramHoleSide` for the groove: same `row`/`index`, lateral span `[c₁, c₂]` (from `camGroove`), axial span from the cam circle (`√(R² − c²)` at `c₁`... use `P`'s `b`) to the bolt's bottom, `bottomAt` set (its end line). In the view along `c`, the bolt band's axial span runs to the bolt's bottom with `bottomAt` set when the bolt dips (the band's lower edge is below the floor line). No new `DiagramHoleSide` field.

- [ ] **Step 1: Failing tests** in `describe('a cam pair in the part diagrams (cam-and-bolt spec §6.2)')`: `dipping: the cam entry view has a groove band c₁..c₂ to the bolt's bottom`; `dipping: the width view's bolt band runs to its bottom`; `touching and clear: byte for byte as before` (`diagramIdentity`-style equality against today's output for `hafele(mm(19))` and `camPart()`).
- [ ] **Step 2–4:** FAIL → implement → PASS; mutate (no groove band) → fails.
- [ ] **Step 5: Commit** `feat: part diagrams show the cam floor's groove (fu 599)`.

### Task 8: X-ray voids

**Files:**
- Modify: `src/document/holeFaults.ts` (`holeVoid`, `VoidCap`), `src/viewport/holeVoids.ts` (cap emitter)
- Test: `src/document/holeVoid.test.ts`

**Interfaces:**
- Produces: `VoidCap` gains `polygon?: readonly V3[]` — a planar SIMPLE polygon cap (not a fan), triangulated by `holeVoids.ts` with `ShapeUtils.triangulateShape` in its plane; `outer`/`inner` caps unchanged. Dipping cam: one piece, walls `[mouth, far]`, caps `[{ outer: mouth }, { polygon: <far ring with P₁, P₂ inserted, the run between replaced by P₁ Q₁ Q₂ P₂> }]`. Dipping bolt: piece 1 = today's (mouth → `groove.loop`, which is open: walls from the generators above the floor), piece 2 = the groove under the floor (walls: `below` generators mouth → bottom with the split lines; caps: the bottom piece). The builder may choose another convex partition provided no region is covered twice (test below).

- [ ] **Step 1: Failing tests**: `a dipping pair's voids cover the groove`: a point at the groove's centre (`c = 0`, `a` midway between floor and the bolt's lowest point, `b` midway between P and Q) lies inside exactly ONE void piece of the pair; a point in the cam above the floor inside exactly one; `the cam's floor cap is notched`: the cap polygon contains P₁, Q₁, Q₂, P₂ in order. Clear pair: deep-equal today's.
- [ ] **Step 2–4:** FAIL → implement → PASS; mutate (keep the full floor cap) → the double-cover test fails.
- [ ] **Step 5: Commit** `feat: X-ray voids of the cam's floor window (fu 599)`.

### Task 9: The readers that inherit the pair (pins)

**Files:**
- Test: `src/document/camBolt.test.ts`, `src/document/hardware*.test.ts` (the cam-count file), `src/document/holeText.test.ts`, `src/panels/Holes.test.tsx`, `src/document/section*.test.ts` (one pair case)

- [ ] **Step 1: Pinning tests** on `hafele(0.75)` and `hafele(mm(19))`, no production code expected:
  - `holeText`'s pair line prints one line `Cam-and-bolt ×2: 15 mm cam bore 13.5 mm deep …`;
  - hardware: the `Cam locks` line counts 2 sets with a marked cam type;
  - `holeFaults` on both rows: `[]` (the exemption); a third hole crossing the groove (a 1/4" bore down through the floor's slot) is `meets-hole` on it;
  - `separatesPair(hafele(0.75, mm(14.5)), hafele(0.75))` is `false`; to `mm(9.5)` is `true`; the Holes panel accepts `13.5mm` typed on the clear Cam lock's cam (from Task 2) and refuses `9.5mm`;
  - section caps: a plane through both bores of `hafele(0.75, mm(10.5))` along the bolt's axis: a point in the groove (below the floor, inside the bolt) lies in no cap polygon.
- [ ] **Step 2: Run** — PASS (if any FAILS, stop: it is a reader the spec says inherits; report, do not patch silently). **Mutate** one (e.g. revert `meets`' floor half) to see them fail. Restore.
- [ ] **Step 3: Commit** `test: pins for the readers a touching or dipping pair inherits (fu 599)`.

### Task 10: Records, full suite, build, browser check

**Files:**
- Modify: `docs/invariants.md` (inv 50 full text: clause 4's three cases, `DIP_MIN`, the touching ruling, the inscribed clause 6 for dipping), `docs/superpowers/specs/2026-10-30-sloyd-cam-and-bolt-design.md` (an Amended line pointing to the new spec), `docs/module-map.md` (`camFloorCase`, `camGroove`, `camFloorPast`, `VoidCap.polygon`), `docs/follow-ups.md` (599 Status), `CLAUDE.md` (test count only; inv 50's condensed text gains `camGroove the ONE floor-window point home` in its cam sentence)
- Create: `docs/browser-verification-cam-floor-window.md`

- [ ] **Step 1:** `npm test` — all green (timing guards re-run alone if red under load). `npm run build` — clean; `src/exports.test.ts` green (add no allow-list entry; every new export has a production importer or is removed).
- [ ] **Step 2:** Write the records above; commit `docs: fu 599 floor window records`.
- [ ] **Step 3: Browser check** (the user's Chrome over the tunnel, dev server on `localhost:5199`, new dev projects left in place), rows: (1) 3/4" part, Cam lock, type 13.5 mm on the cam: accepted, pair line; (2) the same on a 19 mm part (touching); (3) the groove seen in the viewport with Section through both bores; (4) X-ray shows one void with the groove; (5) edges: slot lines and the broken floor rim; (6) Plans sheet and part diagram show the groove; (7) a deep dip (10.5 mm); (8) 9.5 mm refused with `make the cam at least 9.6 mm deep.`; no console errors. Record PASS/FAIL per row; commit the record.
