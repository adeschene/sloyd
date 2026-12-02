# Round-ended mortises (fu 898) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mortise can be round-ended (`ends: 'round'`, schema 48; every Domino is): it is judged as its rectangle and drawn, cut,
weighed and listed as a stadium, and the Loose tenons section can plan round-ended shop-made tenons.

**Architecture:** `MortiseShape` keeps its rectangle (`mouth`, `bottom`) for every judged reader and gains `round` (stadium rings) for
the drawn ones; ONE stadium builder in `mortises.ts`; `mortisePrism` becomes the DRAWN prism (N side planes + 2 caps); every
consumer that hard-codes four corners or six planes is generalised to N. The planner writes `ends` like `material`.

**Tech Stack:** TypeScript, Vitest, React, three.js (react-three-fiber). Branch `round-ended-mortises` off master; merge `--no-ff`.

**Spec:** `docs/superpowers/specs/2026-12-02-sloyd-round-ended-mortises-design.md` (read it whole, including "Settled after the
builder check", C9–C12). Project rules: `CLAUDE.md` (invs 16, 40, 45, 50, 63, 67, 71), `docs/invariants.md`.

## Global Constraints

- `Mortise.ends?: 'round'` — present only when round; never `undefined`, never `'square'`; NEVER on a Domino-marked mortise (C9).
- `roundEnded(m)` = (`m.ends === 'round'` || `m.domino !== undefined`) && no non-zero `tiltAlong`/`tiltAcross`/`twist` — the ONE predicate.
- `CURRENT_VERSION` = 48. Loader: `ends` present must be `'round'` on a step-free, untilted, untwisted mortise, else DROP THE MORTISE;
  `ends` on a Domino-marked mortise drops the KEY (mortise kept).
- Judged readers (faults, recognisers, overlap, regions, meets, corner rule) read the RECTANGLE; drawn/cut readers read the stadium.
- Chord counts (Claude's call, the bore precedent): viewport and every non-drawing reader `HOLE_SEGMENTS / 2` (24) chords per half
  circle; drawings `DRAWING_HOLE_SEGMENTS / 2` (48). Vertices ON the arc (inscribed).
- Byte for byte: a project with no `ends` key and no Domino draws, cuts, weighs, lists and prints exactly as before (tests assert
  identity of numbers, not "close").
- Perf guards are MINIMUMS of 9 runs, lowered only, never raised (inv 50).
- Draft copy (a copy review follows): panel label `Ends`, options `Square` / `Round`; cut-list row suffix `, edges rounded`; Buying
  note suffix `; round both edges over full`; Plans key `round-ended mortise(s)`; Properties mortise line adds `round-ended`.
- `npm run build` (tsc + eslint + vite) must pass before any claim that it compiles; `npm test` does not typecheck.
- Stage explicit paths (`git add <paths>`); never `git stash`.

## Review Focus

1. **A round mouth beside a bore or a second mortise on the same face** (the merged-plane and per-face triangulation paths): the mesh
   stays watertight → Task 3 test `round mouth beside a hole is watertight`.
2. **A THROUGH round mortise** (an unpaired half made through in Properties): its exit opens as a stadium, never a rectangle → Task 3
   test `through round exit is a stadium`.
3. **A FAULTED round mortise** (an unpaired half resized off the flat): its lines are clipped to the stock and it draws no wall lines →
   Task 2 test `faulted round lines clip, no walls`, Task 4 test `faulted round drawing`.
4. **A metric project**: the cut-list row and the Plans key read in mm with the round wording → Task 7 test `metric round row`.
5. **A mirrored instance or a Shape-linked part** carrying round mortises: `ends` survives the write-back and both halves pair →
   Task 6 test `round pair across a mirrored instance`.

---

### Task 1: Schema 48 — the field, the predicate, the loader gate

**Files:**
- Modify: `src/document/types.ts:403-432` (`Mortise`), `src/document/mortises.ts:18-26` (`MORTISE_FIELDS`, `OPTIONAL_KEYS`),
  `src/document/document.ts:369` (`CURRENT_VERSION`), `src/document/document.ts:~820-846` (mortise gate), `docs/versioning.md` (47→48 row, header sentence)
- Test: `src/document/roundEnded.test.ts` (new)

**Interfaces:**
- Produces: `Mortise.ends?: 'round'`; `export function roundEnded(m: Pick<Mortise, 'ends' | 'domino' | 'tiltAlong' | 'tiltAcross' | 'twist'>): boolean` in `mortises.ts`.

- [ ] **Step 1: Write the failing tests** in `roundEnded.test.ts`:
  - `roundEnded`: `{ends:'round'}` true; `{domino:'5x30'}` true; neither false; `{ends:'round', tiltAlong: 0.1}` false; `{domino, twist: 0.2}` false; `tiltAlong: 0` still true.
  - Loader (through `migrateDocument` on a v48 raw doc with one part and one mortise): `ends:'round'` on a blind step-free mortise kept;
    `ends:'square'` drops the mortise; `ends: true` drops it; `ends:'round'` with a haunch drops it; with `tiltAcross: 0.2` drops it;
    `ends:'round'` + `through: true` kept; `ends:'round'` + `domino:'5x30'` keeps the mortise WITHOUT `ends`.
  - A v49 file refuses (version gate) and a v48 file loads; `mortiseValues` of an `ends`-free mortise equals the pre-change string
    (pin the literal string for one fixture mortise), and with `ends:'round'` differs (`ends=round` appended).
- [ ] **Step 2: Run** `npx vitest run src/document/roundEnded.test.ts` — expected FAIL (no `roundEnded`, `ends` unknown).
- [ ] **Step 3: Implement.** Add `ends?: 'round'` to `Mortise` (doc comment: schema 48, shop-made only, never on a Domino). Add `ends`
  to `MORTISE_FIELDS` and to `OPTIONAL_KEYS` before `'material'`. `roundEnded` as in Global Constraints. Bump `CURRENT_VERSION` to 48,
  extend the version doc comment above it (v48 line). Loader gate beside the Domino one: drop the mortise when `ends !== undefined` and
  (`ends !== 'round'` || `stepKeys !== 0` || any of tiltAlong/tiltAcross/twist present and non-zero); write `ends: 'round'` only when
  present and `m.domino === undefined`. Add the 47→48 row to `docs/versioning.md` (what it adds, the gate, the harm one version back:
  spec §3) and update its header sentence.
- [ ] **Step 4: Run** the test file — PASS. Run `npx vitest run src/document/document` and `src/document/mortises` — PASS.
- [ ] **Step 5: Mutate** the Domino clause out of `roundEnded` and the step clause out of the gate; each must turn a test red; restore.
- [ ] **Step 6: Commit** `feat(fu 898): schema 48 — a mortise's round ends, roundEnded, the loader gate`.

### Task 2: The stadium — one builder, the drawn prism, air, lines

**Files:**
- Modify: `src/document/hulls.ts:~85-100` (`prismPlanes` over N-gons), `src/document/mortises.ts` (`MortiseShape`, `mortiseShapes`,
  new `stadiumRings`, `drawnMouth`, `drawnBottom`, `mortisePrism`, `inMortiseAir`, `mortiseLines`)
- Test: `src/document/mortiseStadium.test.ts` (new)

**Interfaces:**
- Consumes: `roundEnded` (Task 1).
- Produces:
  - `export function stadiumRings(mouth: Quad, bottom: Quad, perEnd: number): { mouth: V3[]; bottom: V3[] }` — vertices on the two
    half circles (radius `min(edge01, edge12)/2`, ends on the LONGER edges' ends, `perEnd` chords each), the same winding as the quad,
    `bottom[i]` = `mouth[i]` moved by the same vector as the quad's (blind: along the axis; through: onto the exit plane, built from
    the bottom quad by the same parameters). A square section (`long == short`) is a circle of `2·perEnd` chords.
  - `MortiseShape.round?: { mouth: V3[]; bottom: V3[] }` — set by `mortiseShapes` with `perEnd = HOLE_SEGMENTS / 2` when
    `roundEnded(m)` and step-free; absent (no key) otherwise.
  - `export function drawnMouth(s: MortiseShape): readonly V3[]` (`s.round?.mouth ?? mouthRing(s)`), `export function drawnBottom(s: MortiseShape): readonly V3[]` (`s.round?.bottom ?? s.bottom`).
  - `prismPlanes(mouth: readonly V3[], bottom: readonly V3[], push?)`: N side planes, then the mouth cap, then the bottom cap. For a
    quad it must return the IDENTICAL numbers as today (keep the per-point `p/count` accumulation, `count = 8` for a quad).
  - `mortisePrism(s)` = `prismPlanes(drawnMouth(s), drawnBottom(s))` (memoised as now); `inMortiseAir` reads sides as all planes but
    the last two.
  - `mortiseLines` on a round shape: `mouth` = loop of `round.mouth`, `walls` = `[]`, `bottom`/`exit` = loop of `round.bottom`,
    `step` = `[]`; a faulted one clipped as today.

- [ ] **Step 1: Write the failing tests** in `mortiseStadium.test.ts` (fixture: a part with one blind mortise long 2", short 1/4", depth
  1", built via `createBoard` and `withMortises`):
  - `stadium rings`: `round.mouth.length === 2 * (24 + 1)` (each half circle's 25 vertices; state the exact count the builder emits and
    pin it); every vertex's distance from its end's centre = 1/8" ±1e-12 or lies on a straight side; the ring's bounding box in the
    section equals the rectangle's (2" × 1/4") to 1e-12; signed area has the quad's sign; area within `(1−π/4)(1/4)²·(chord error)`
    of the exact stadium area `(2−1/4)·1/4 + π/64`.
  - `long < short` puts the rounded ends on the other pair of edges; `long == short` gives a circle.
  - `byte for byte`: on an `ends`-free, Domino-free fixture, `mortisePrism` equals a literal captured before the change (capture it in
    this step by running the current code, paste the numbers), and `mortiseShapes(b)[0]` has no `round` key.
  - `inMortiseAir`: the rectangle's corner point (inset 1e-4 diagonally) is NOT air on a round mortise and IS air on a square one; the
    centre is air on both.
  - `round lines`: `walls` empty; `mouth.length === round.mouth.length`.
  - `faulted round lines clip, no walls`: a round mortise run past the part's end (station so the mouth crosses the end): every
    segment endpoint `onStock`, `walls` empty.
  - A Domino-marked mortise's shape has `round`; a tilted Domino's has none.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** per Interfaces. `stadiumRings` builds in the quad's own edge frame (edge 0→1 and 1→2), so a twisted
  (never round: Task 1) or flipped frame needs no special case.
- [ ] **Step 4: Run** the new file, then `npx vitest run src/document src/viewport` — PASS (every existing mortise test unchanged).
- [ ] **Step 5: Mutate**: make `inMortiseAir` read only planes 0..3 as sides; the corner test must go red. Restore.
- [ ] **Step 6: Commit** `feat(fu 898): the stadium — one builder, the drawn prism, air and lines`.

### Task 3: The viewport mesh

**Files:**
- Modify: `src/viewport/grainTiling.ts` — `exitShape` (~354), the merged-plane path (~766-830: discs, rings, `mouthHome`),
  `mortisedFace` (~1035-1098), `mortisesMesh` (~1406-1450); `src/viewport/BoardMesh.tsx` only if its line code indexes corners
- Test: `src/viewport/mortiseWatertight.test.ts` (extend), `src/viewport/roundMortisePerf.test.ts` (new)

**Interfaces:**
- Consumes: `drawnMouth`, `drawnBottom`, `MortiseShape.round`, `mortisePrism` (Task 2).

- [ ] **Step 1: Write the failing tests** (extend `mortiseWatertight.test.ts` with its own watertight checker):
  - `round blind mouth is watertight` (door-frame stile with one round mortise), `through round exit is a stadium` (the exit face's
    hole ring has `round.bottom.length` vertices and the mesh is watertight), `round mouth beside a hole is watertight` (a bore 1/2"
    from the mouth on the same face), `two round mortises on one face are watertight`, `a Domino door frame is watertight`.
  - Byte for byte: an existing square-mortise fixture's mesh positions array is unchanged (compare to a literal hash captured before
    the change).
  - `roundMortisePerf.test.ts`: the rebuild of a 40-Domino carcase part set, MINIMUM of 9 runs, under a bound measured on this
    machine with the square version ×1.5 (state the measured numbers in the test comment; the guard may only be lowered later).
- [ ] **Step 2: Run** — FAIL (rectangular rings, `prism[5]` floor).
- [ ] **Step 3: Implement.** `exitShape` carries `round` swapped (`{ mouth: round.bottom, bottom: round.mouth }`). Replace every
  `mouthRing(m)` used as a drawn ring with `drawnMouth(m)` and `m.bottom` as an exit ring with `drawnBottom(m)`; centroids average all
  ring points; `mouthHome`'s `inQuad` becomes a convex-polygon test over the ring (sign against the ring's own orientation).
  `mortisesMesh`: a round shape emits `n` wall quads `[mouth[i], mouth[i+1], bottom[i+1], bottom[i]]` with normal `prism[i].n` and
  the floor `drawnBottom` with normal `prism[n + 1].n`; a square one exactly as now.
- [ ] **Step 4: Run** `npx vitest run src/viewport` — PASS.
- [ ] **Step 5: Mutate**: leave `exitShape` without `round`; the through test must go red. Restore.
- [ ] **Step 6: Commit** `feat(fu 898): round-ended mortises in the viewport mesh`.

### Task 4: Section caps, drawings, the part diagram, snap points

**Files:**
- Modify: `src/document/holeDrawing.ts` (`mortiseDrawingSegments` ~366-404), `src/document/diagram.ts` (~522), `src/document/snapPoints.ts`
  (~248-268); `src/document/section.ts` needs no code (it calls `mortisePrism`) — test only
- Test: `src/document/roundMortiseDrawn.test.ts` (new)

**Interfaces:**
- Consumes: `stadiumRings`, `drawnMouth`, `drawnBottom`, `roundEnded` (Tasks 1–2); `DRAWING_HOLE_SEGMENTS`.

- [ ] **Step 1: Write the failing tests:**
  - Section: a plane through a round mortise's middle, across its long axis: the cap polygon's hole has the stadium's chord vertices
    (more than 4) and no vertex at the rectangle's corners.
  - `round drawing, down the axis`: a clean round mortise viewed along its axis gives the mouth outline of `2·(48+1)` points' segments
    and NO wall segments.
  - `round drawing, side elevation`: viewed square to the axis and along `short`, the outline closes: exactly 2 silhouette wall
    segments plus the edge-on mouth and bottom segments (R2), so the four endpoints form a closed rectangle in the view plane.
  - `faulted round drawing`: clipped, no wall lines.
  - Diagram: the view's `mortises[0].poly.length === round.mouth.length`.
  - Snap points: a clean round mortise offers its centre (`face-center`, equal to the rectangle's centre) and exactly two `corner`
    snaps at the end apexes (each at distance `long/2` from the centre along `long`); none at the rectangle's corners. A square one
    is unchanged (byte for byte: the existing snap tests pass untouched).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** Drawings: for a clean round shape, rings from `stadiumRings(s.mouth, s.bottom, DRAWING_HOLE_SEGMENTS / 2)`;
  mouth outline (and exit when through / `visibleOnly` as now); when not `visibleOnly`, the bottom outline and the silhouette
  generators: generator i (mouth[i]→bottom[i]) is drawn when the two wall facets meeting there (facets i−1 and i) have outward
  normals of opposite sign against `toward`; none when the view is along the axis. Diagram: `drawnMouth`. Snaps: for a round shape
  replace the corner marks with the two apexes (the midpoints of the arcs: ring vertex `perEnd/2` and `perEnd + 1 + perEnd/2`, or
  computed from the rectangle's long edge midpoints' ends — the builder's choice, tested above); the centre from the rectangle's
  four corners as now.
- [ ] **Step 4: Run** `npx vitest run src/document` — PASS.
- [ ] **Step 5: Mutate**: draw every generator; the side-elevation test must go red. Restore.
- [ ] **Step 6: Commit** `feat(fu 898): round-ended mortises in sections, drawings, diagrams and snaps`.

### Task 5: The joint — no cut tenon in a round mortise; the round tenon, drawn and weighed

**Files:**
- Modify: `src/document/mortiseJoints.ts` (`seatedInMortise` ~76), `src/document/looseTenons.ts` (`LooseTenon` type, `looseTenonOf`
  ~183, `looseFills` ~205, `looseTenonHalves` ~283)
- Test: `src/document/looseTenons.round.test.ts` (new; own fixtures — do NOT import a `*Fixtures.ts` file into a new test file
  unless that file is already imported by a test in the same suite run without re-registering; the safe course is local builders)

**Interfaces:**
- Consumes: `roundEnded`, `stadiumRings`, `HOLE_SEGMENTS`.
- Produces: `LooseTenon.round: boolean` (true when EITHER half `roundEnded`).

- [ ] **Step 1: Write the failing tests:**
  - `seatedInMortise` returns false for a rect tenon in a mortise identical but for `ends:'round'` (true when square — control).
  - `looseTenonOf(...).round`: both round true; one round true (C6); neither false; a Domino pair true.
  - Weight: a two-material pair (oak rail, walnut stile, no pick) with round ends: side B's fill volume equals
    `((W − T)·T + π·T²/4)·h` to 1e-12; the square control equals `T·W·h` exactly as before.
  - Halves: a round pair's piece on each side has more than 8 vertices and every vertex inside the drawn prism (`inMortiseAir` or on
    its boundary within 1e-9); a mixed imported pair (one half `ends:'round'`, the other square) draws a stadium piece on BOTH sides.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** `seatedInMortise`: `if (roundEnded(m)) return false;` beside the early returns. `looseTenonOf`: `round`.
  `looseFills`: the stadium area for `t.round`. `looseTenonHalves`: when `t.round`, build each side's rings with
  `stadiumRings(s.mouth, s.bottom, HOLE_SEGMENTS / 2)` (from THAT side's rectangle) and lerp ring vertex i toward bottom vertex i by `t`;
  `convexPiece(prismPlanes(ring, inner, 0))`.
- [ ] **Step 4: Run** `npx vitest run src/document src/viewport` — PASS.
- [ ] **Step 5: Mutate**: `round` = both halves (not either); the mixed-pair test must go red. Remove the `seatedInMortise` line; its test
  must go red. Restore.
- [ ] **Step 6: Commit** `feat(fu 898): a round mortise seats no cut tenon; the round tenon drawn and weighed`.

### Task 6: The planner, Again, the panel

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`LooseFields`, the mortise writer, `agreeMortises` ~126, `LooseOpts`), `src/document/looseAgain.ts`
  (~60-105), `src/panels/LooseTenons.tsx`, `src/document/looseTenonText.ts` (field label and option strings)
- Test: `src/document/looseTenons.plan.test.ts`, `src/document/looseAgain.test.ts`, `src/panels/LooseTenons.test.tsx` (extend each)

**Interfaces:**
- Consumes: `Mortise.ends`, `roundEnded`.
- Produces: `LooseFields.ends?: 'round' | null`; `LooseOpts.endsFor?: (j: ButtJoint) => 'round' | null | undefined` (`undefined` = the field's).

- [ ] **Step 1: Write the failing tests:**
  - Plan: `ends:'round'` on the door frame writes `ends:'round'` on every planned mortise, both sides; the default writes no `ends` key
    on any (`'ends' in m` false); a Domino plan with `ends:'round'` writes NO `ends` key (C9); the plan's assertion still passes
    (`sound`); `round pair across a mirrored instance` (a mirrored instance of a framed part: both halves pair and keep `ends`).
  - Again: a round joint re-planned with the panel at `Square` stays round; a square joint with the panel at `Round` stays square (C5).
  - Panel: an `Ends` select with `Square` (default) and `Round`; choosing a Domino size shows `Round` and disables it; submitting with
    `Round` calls the planner with `ends: 'round'`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** The writer adds `ends: 'round'` (before `material`) when the joint is shop-made and
  `(opts.endsFor?.(j) ?? f.ends) === 'round'` (honouring `undefined` = the field's, as `materialFor`). `agreeMortises` compares `ends`.
  Again's job gets `ends` (both old halves present and every old mortise `ends === 'round'` → `'round'`, else `null`) and passes
  `endsFor: (j) => J.get(key)?.ends ?? null` ALWAYS (Again ignores the panel's Ends, C5). Panel: the select beside `Tenon`, state in `f.ends`.
- [ ] **Step 4: Run** the three files and `npx vitest run src/document/looseTenons src/document/looseAgain src/panels` — PASS.
- [ ] **Step 5: Mutate**: drop `ends` from `agreeMortises`; find which test (if any) goes red; if none, add one that does (a Shape-linked
  pair whose copies would disagree). Restore.
- [ ] **Step 6: Commit** `feat(fu 898): plan round-ended loose tenons; Again keeps the ends`.

### Task 7: The words — cut list, Buying, Plans, Properties

**Files:**
- Modify: `src/document/cutlist.ts` (`looseTenonsOf` ~865, `LooseTenonRow`), `src/document/looseTenonText.ts` (`looseTenonRowLine`,
  `looseTenonPlaneNote`, `looseTenonKeyText`), `src/document/purchase.ts` (~264), `src/document/featureKeys.ts` (~286, 342) if the key
  needs the flag passed, the mortise line text used by `src/panels/RectTenons.tsx` `StoredMortise`
- Test: `src/document/looseTenonText.test.ts`, `src/document/cutlist` loose tests (extend), `src/document/looseTenons.round.test.ts`

**Interfaces:**
- Consumes: `LooseTenon.round` (Task 5), `roundEnded`.
- Produces: `LooseTenonRow.round?: true`; `looseTenonRowLine(qty, t, label, units)` reads `t.round`; `looseTenonPlaneNote(name, stock, thickness, round?: boolean)`;
  `looseTenonKeyText(mortises, units, rows)` reads `roundEnded(mortises[0])`.

- [ ] **Step 1: Write the failing tests:**
  - Row: `2 × 2-1/4" × 2" × 1/4", Maple, loose tenons, edges rounded` for a round pair; the square line unchanged byte for byte; a project
    with a round and a square pair of the same size has TWO rows (key includes round).
  - Buying note: `Loose tenons, row 4: resaw or plane 3/4" stock to 1/4", grain along the tenon; round both edges over full`; square
    unchanged.
  - Plans key: `Loose tenon, 2 round-ended mortises 1/4" × 2", 1" deep`; one: `1 round-ended mortise`; doubled rows keep their wording
    with `round-ended` before `mortises`; Domino key unchanged.
  - `metric round row`: the same row in a metric project reads in mm with `, edges rounded`.
  - Properties: a round mortise's line contains `round-ended`; a square one's is unchanged.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** the strings exactly as the tests pin (they are drafts for the copy review); the cut-list key adds `round`;
  Buying passes the row's `round` to the note (find the piece's row through its `pieceIds`, as `purchase.ts` already maps pieces).
- [ ] **Step 4: Run** `npx vitest run src/document src/panels` — PASS.
- [ ] **Step 5: Commit** `feat(fu 898): round-ended words on the cut list, Buying, Plans and Properties`.

### Task 8: Invariants, docs, the gate

**Files:**
- Modify: `docs/invariants.md` (invs 63, 67, 71 in full; the new PROHIBITION verbatim), `CLAUDE.md` (invs 63, 67, 71 condensed with
  the PROHIBITION verbatim; Versioning `CURRENT_VERSION` 48; test count), `docs/module-map.md` (`mortises.ts`' stadium home,
  `roundEnded`; the ONE homes table), `docs/follow-ups.md` (898 status BUILT, residue entries for anything deferred, a copy-review entry
  listing every draft string), `docs/browser-verification-round-ended-mortises.md` (new: the checks of spec §11, PENDING)

- [ ] **Step 1:** Write the invariant text (spec §9) in full and condensed; keep `CLAUDE.md` under ~60KB.
- [ ] **Step 2:** Run `npm run build` — expected clean (tsc, eslint, vite). Run `npm test` — expected all pass; record the count.
- [ ] **Step 3: Commit** `docs(fu 898): invariants 63, 67, 71; module map; browser check pending`.

After Task 8: a final whole-branch review, then the browser check in the user's Chrome (dev server, `localhost:5199`), then merge on
the user's word, deploy only on an explicit "merge and deploy".
