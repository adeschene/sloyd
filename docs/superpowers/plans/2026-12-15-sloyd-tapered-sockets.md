# Tapered (reamed) sockets and tenons (fu 449) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a typed included taper on a hole row and on a round tenon, drawn and judged as cones, and Bore leg sockets / Tenon the legs
making a seated reamed joint.

**Architecture:** ONE branch `tapered-sockets-449`, ONE schema bump (69 → 70), ONE merge and ONE deploy (both `taper` keys land in
Task 1; nothing ships between tasks). A tapered hole is a WHOLE hole carrying a new derived key `Hole.taper` (the slope `k =
tan(θ/2)`, radius lost per inch ALONG THE UNIT BIT), never `tip` (Claude's call, amending spec §4: every `tip` reader today means
"a countersink or point piece" — `holeRims` 1193, `holeVoid` 452, `holeDrawing` 384/387, the countersink mesh 1606 — and `radiusAt`
and both prisms spread a slope over `h.depth`, which on a tilted through bore is the axial face dimension; a separate key means no
existing path fires by accident). One reader, `radiusAlong(h, s)`. A tapered tenon is a convex body built in `bodies.ts` beside rect
tenons.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber.

**Spec:** `docs/superpowers/specs/2026-12-15-sloyd-tapered-sockets-design.md`

## Global Constraints

- `taper` is the INCLUDED angle in degrees, `0 < taper ≤ 20` (`TAPER_MAX = 20`), on `HoleRow` and `RoundTenon`; absent = straight;
  never stored as 0.
- A straight document (no `taper`) changes in nothing but `version`: geometry, drawings, words, `Hole` objects (`toEqual`) alike. A
  straight hole and a straight tenon gain NO key.
- Rungs stay straight: `rungSocketRow`, Fit stretcher, `tenonPair` never write a taper.
- Copy, verbatim:
  - `TAPER_NOT_PLAIN = 'Only a plain hole can be tapered: no head, point or open edge, and not half of a cam pair.'`
  - `TAPER_BOUND = 'A taper must be between 0° and 20°.'`
  - hole fault: `The taper closes before the far face — reduce the taper or the depth.`
  - tenon fault: `the taper closes before the tip — shorten the tenon or reduce the taper`
  - field labels: `Taper`; `Diameter at the shoulder` (a tapered tenon's Diameter); `Socket diameter (at the underside)` (Bore leg
    sockets with a taper).
  - hole bench suffix: `, reamed 6° taper (3/4" at the far face)` (blind: `at the bottom`); tenon: `1-1/8" round tenon, 2" long,
    6° taper (7/8" at the tip)`. Angle text as today's tilt angles (whole degrees `6°`, else one decimal `12.8°`).
- Closing limits: a hole closes when its radius at the far rim's farthest point along the bit is `< 1/64"`; a tenon when its tip
  diameter is `< 1/16"`.
- Seating tolerance: `SEAT_TOL = 1/64"` in diameter at the socket's mouth plane. Fitted shoulder diameter rounds to the nearest
  1/64" (metric 0.5 mm).
- Spec amendment (Claude's call, from reading `holeWorld.ts:191`): `sameHoles` is Refine's row identity map, not a joint matcher;
  it stays as it is (blind to taper, as to point); Refine keeps a tapered part whole (§9), so it never runs on one.

## Review Focus

1. A schema-69 project with straight leg sockets and straight tenons: byte-identical rows, geometry, Plans lines, cut list words and
   seated joints after load at 70 — Task 1 and Task 8 pin it.
2. A lean edit on a tapered seat (the store's leg follow) must re-bore the TAPERED socket from the underside, not straight from the
   top — Task 8 test `leg follow keeps the taper`.
3. A tilted through tapered socket: every slid ring vertex on the cone at its own station — Task 2 test.
4. Bore leg sockets pressed again with the Taper field as it opened (seeded) changes nothing — Task 8 test.
5. A hand-typed tapered tenon on a rung is stored and drawn but never fitted, and a rung socket stays straight — Task 8 test.

---

### Task 1: Schema 70, the keys, the loader and the store

**Files:** Modify `src/document/types.ts`, `src/document/holes.ts` (`HOLE_FIELDS`, `holeRowValues`), `src/document/roundTenons.ts`
(`TENON_FIELDS`), `src/document/document.ts` (loader, `CURRENT_VERSION = 70`, v70 comment), `src/store/store.ts`; version literals
in tests (69→70 "newer" first, then current, as in fu 331). Test: create `src/document/taper.load.test.ts`,
`src/store/store.taper.test.ts`.

**Interfaces — Produces:**
- `HoleRow.taper?: number`, `RoundTenon.taper?: number`.
- `export const TAPER_MAX = 20` and `export function taperPlain(r: HoleRow): boolean` (holes.ts: `r.head === undefined &&
  r.point === undefined && r.open === undefined`; tilt ALLOWED).
- `export function validTaper(x: unknown): x is number` (finite, `> 0`, `≤ TAPER_MAX`) in holes.ts.
- store.ts: `export const TAPER_NOT_PLAIN`, `export const TAPER_BOUND` (copy above).

- [ ] Tests (load): a 70 row with `taper: 6` is kept; `taper: 0`, `-1`, `21`, `'6'`, `NaN` drop the ROW (size rule); `taper` on a
  headed / pointed / open row drops the KEY, row kept; a tenon with `taper: 12.8` kept, a bad one drops the TENON; a 69 document
  loads byte-identical but `version`; a 71 document is refused.
- [ ] Tests (store): `addHoleRows`/`updateHoleRows` refuse `taper` on a non-`taperPlain` row with `TAPER_NOT_PLAIN` and an
  out-of-bound taper with `TAPER_BOUND`; a `taper: 0` patch is stored as the key removed; a tenon edit with a bad taper refused with
  `TAPER_BOUND`. Adding `head`/`point`/`open` to a tapered row refused with `TAPER_NOT_PLAIN`.
- [ ] Run, see fail; implement; `holes.test.ts`' every-field map gains `taper: 6`; tenon field map likewise; bump version literals;
  run the touched files and `npx tsc -b`; commit `fu 449: schema 70, taper keys, loader, store`.

### Task 2: The tapered bore's geometry (`holes.ts`)

**Interfaces — Produces:**
- `Hole.taper?: number` — the slope `k = tan(taper·π/360)`, set by `holeInstances` ONLY for a `taperPlain` row with a valid taper;
  every other hole has no `taper` key.
- `export function radiusAlong(h: Hole, s: number): number` — `h.radius − (h.taper ?? 0)·max(0, s)`, `s` the distance along the
  UNIT bit from the mouth centre.
- `export function farRadius(h: Hole): number` — at the axis's far end: `s = h.reach·|bit|` (equals `h.depth` blind tilted,
  `h.depth` square).
- `export function closingRadius(h: Hole): number` — the smallest radius over the far ring's vertices (the "closes" reading).

Readers to change (each to read `radiusAlong`, nothing else keyed on `taper`):
- `ringOf` square: `r = radiusAlong(h, t)`. Tilted slid ring, closed form per vertex (ŵ_k the unit offset, `L = |bit|`):
  `ρ_k = (R − k·L·t) / (1 − k·L·dir·ŵ_k[a])`, vertex `c + s_k·bit + ρ_k·ŵ_k`, `s_k = t − dir·ρ_k·ŵ_k[a]`. Straight (`k = 0`) reduces
  to today's exactly (keep today's code path for `taper === undefined` so straight rings are bit-identical).
- `holeBottom` tilted: radius `radiusAlong(h, h.depth)`.
- `prismOf` square tapered → `frustumPrismOf` with slope `−k` (generalise its slope source; countersink path unchanged).
  `tiltedPrismOf`: `slope = −k` when `h.taper` (its `t` is along the unit bit already). `tiltedBox` unchanged (the mouth is the max).
- `insideHole`/`insideTilted`: radius `radiusAlong` at the point's along-unit-bit station.
- `holeEnvelope`: a tapered whole hole → `[h without taper]` (memoised like the others), so every fault reads the mouth cylinder.

- [ ] Tests `src/document/taperHole.geometry.test.ts`: (a) square blind 1" mouth, 6°, 1-1/2" deep: ring at t has radius
  `0.5 − t·tan3°` (1e-12); bottom ring the same at 1.5. (b) TILTED THROUGH (tiltAlong 0.2, through a 1-1/2" seat): every slid
  mouth and far ring vertex lies on the cone — its perpendicular distance from the bit line equals `R − k·s` at its own station `s`
  (1e-9); the far vertices are on the far face plane. (c) blind tilted: the bottom disc at `R − k·depth`. (d) prism contains every
  ring vertex (each plane ≥ −1e-9) and excludes a point 1e-3 outside the cone at mid-depth. (e) `insideHole` true just inside the
  cone at the mouth, mid and far crossing, false just outside, on both (a) and (b). (f) `holeEnvelope` of a tapered hole has no
  `taper` and radius R. (g) a straight row's `holeInstances` output `toEqual` a fixture captured before the change (no `taper` key).
  (h) `closingRadius` on (b) is the downhill vertex's and less than `farRadius`.
- [ ] Fail, implement, pass; commit `fu 449: the tapered bore's geometry`.

### Task 3: Faults

**Files:** `src/document/holeFaults.ts`, `src/document/holeText.ts`. Test: `src/document/taperHole.faults.test.ts`.

- `HoleFault` gains `taper?: true` beside `point?: true`; in `holeFaults`, a tapered hole with `closingRadius(h) < 1/64` pushes
  `{ index, kind: 'too-deep', taper: true }` (not doubled with a plain too-deep: plain first if both). `holeText`'s words for it:
  `The taper closes before the far face — reduce the taper or the depth.` (blind: same words; the spec fixes one sentence).
- [ ] Tests: 1/4" mouth at 20° through 2" closes (fault); 1" at 6° through 1-1/2" does not; a tilted case that passes on the axis
  but closes on the downhill vertex faults (mutate `closingRadius` → `farRadius`: the test must fail); the mouth breaks-out test
  on a tapered hole matches the straight hole's of the same diameter (envelope); mutate the envelope to keep `taper`, a mouth fault
  still reads.
- [ ] Commit `fu 449: tapered bore faults`.

### Task 4: Drawn — mesh, voids, section, Plans, diagram, bench text

**Files:** `src/viewport/grainTiling.ts` (`holeMesh` plain branch: wall normals with the slope, as the tilted point `cone()`
1315–1330; rings already right), `src/document/holeFaults.ts` `holeVoid` (from rings — check only), `src/document/section.ts`
(square reach uses mouth radius: unchanged, verify), `src/document/holeDrawing.ts` (square tapered → `coneLines` style generators
on the whole hole with its own radii, NOT via `tip`; tilted → generators per `tiltedPointLines`' view-dependent rule; far rim from
rings), `src/document/diagram.ts` (`DiagramHole.farR?: number` on a tapered hole: the exit view's circle uses it; the side box
becomes a quad from ±R at the mouth to ±farRadius at the far end, square and tilted), `src/panels/PartDiagram.tsx` (draw the
exit circle at `farR`), `src/document/holeText.ts` (`holeLine` suffix), `src/document/featureKeys.ts` (Plans key text gains the
taper words without the place). Tests: `src/document/taperHole.drawn.test.ts`, `src/panels/PartDiagram.taper.test.tsx`.

- [ ] Tests: Plans square tapered side view has two generator lines from (±R) at the mouth to (±farRadius) at the far face; a
  tilted one's generators each touch the cone (distance from axis = radius at their station, 1e-6); diagram exit circle r =
  farRadius, side quad corners; `holeLine` prints `, reamed 6° taper (3/4" at the far face)` / `(… at the bottom)`, 12.8° prints
  `12.8°`; the key text; a straight row's lines, diagram and words unchanged (snapshot of today's output for one straight fixture).
- [ ] The mesh has no unit tests by design (CLAUDE.md): verified in the browser check (Task 9).
- [ ] Commit `fu 449: tapered bore drawn and worded`.

### Task 5: Holes panel

**Files:** `src/panels/Holes.tsx`. Test: `src/panels/Holes.taper.test.tsx`.

- A `Taper` angle field (degrees, blank = straight; id `hole-taper-${row.id}`) on a row where `taperPlain(row) || row.taper`; a
  blank or 0 commits the key removed. `attempt` refuses `TAPER_NOT_PLAIN` when ticking a taper on a cam row (`camRowIds`), and
  `TAPER_BOUND` out of bound; the head / point / open controls refuse with `TAPER_NOT_PLAIN` on a tapered row.
- [ ] Tests: type 6 → stored `taper: 6`; blank → key gone; 25 → `TAPER_BOUND` shown, nothing stored; cam row refused; field
  hidden on a counterbored row. Commit `fu 449: Holes panel Taper`.

### Task 6: The tapered tenon (`roundTenons.ts`, `bodies.ts`, `profiles.ts`, panel, text, diagram)

**Interfaces — Produces:**
- `export function tenonTip(t: RoundTenon): number` — `t.diameter − 2·t.length·tan(taper/2)` (= diameter when straight).
- `export function tenonRadiusAt(b: Board, t: RoundTenon, l: number): number` — the radius at length station `l` (shoulder →
  diameter/2, tip → tenonTip/2), for `onTenonSurface`/`onSurfaceOf`.
- `BodyFace.ttenon?: string` (the tenon id).

Steps:
- `profiles.ts` (~688): a TAPERED tenon is not appended as view curves (`tenonViewCurves` untouched for straight).
- `bodies.ts`, after rect tenons: for each built tapered tenon, split each body at its shoulder plane; keep the stock side whole;
  clip the end side by the `HOLE_SEGMENTS` facet half-spaces of the cone (as `frustumPrismOf`'s facets, axis the part's length
  centreline at the section centre, the facets through the inscribed polygon at the shoulder and tip), tag `ttenon`. Edges: widen the
  smooth-pair rule (fu 926's `rectTenonSmoothPair`) to two `ttenon` faces of one tenon turning by at most one chord (normals NOT
  required ⟂ the length axis: they carry the slope).
- `tenonFaults`: new kind `'taper-closes'` when `tenonTip(t) < 1/16`; `tenonText` words: `the taper closes before the tip — shorten
  the tenon or reduce the taper`. Too-wide reads `diameter` (unchanged).
- `tenonLine`: `1-1/8" round tenon, 2" long, 6° taper (7/8" at the tip) — at …`.
- `DiagramTenon.tip?: number`; PartDiagram draws the trapezoid.
- `RoundTenons.tsx`: `Taper` field; Diameter's label `Diameter at the shoulder` when tapered; refuses `TAPER_BOUND`.
- [ ] Tests `src/document/taperTenon.test.ts`: bodies convex (`isConvex` helper used by rect tenon tests), inside the stock box, the
  tip ring's vertices at `tenonTip/2` (inscribed: their distance from the axis equals it, 1e-9); no edge line between facets, a
  line at shoulder and tip rings; a straight tenon's bodies and curves `toEqual` today's; fault and words; tenon line; panel label.
  Commit `fu 449: the tapered tenon`.

### Task 7: Seating and the other matchers

**Files:** `src/document/tenonJoints.ts` (`seatedIn`, `tenonMeetsBore`), `src/document/dowelJoints.ts` (`isDowelPair`),
`src/document/hardware.ts` (`sameDiameter`), `src/document/camJoint.ts` (264, 317), `src/document/stretchers.ts` (695),
`src/document/aprons.ts` (1472, 1787). Test: `src/document/taperSeat.test.ts`.

- `seatedIn`: when either the tenon or the row is tapered, require BOTH tapered, `|t.taper − row.taper| ≤ 1e-9`, coaxial (today's
  `boreAlongAxis`), the tenon's diameter where the axis crosses the socket's MOUTH plane within `SEAT_TOL = 1/64` of
  `row.diameter`, the shoulder on the mouth's outer side and the tip inside the bore; every other clause as today. A straight pair:
  today's rule, unchanged.
- Every matcher listed: a row with `taper` never matches (early `return false` / skip).
- [ ] Tests: fitted pair seats; retyped shoulder off by 1/128" seats, by 1/32" not; another angle not; straight tenon in tapered
  bore not and the reverse; tenon shoulder inside the bore not; offset axis not; a straight joint seats as before. MUTATE each
  clause (angle, coaxial, tolerance, shoulder side, tip inside) — each mutant must fail a test. Each matcher's refusal: one test.
  Commit `fu 449: seating a tapered joint`.

### Task 8: Bore leg sockets and Tenon the legs

**Files:** `src/document/legSockets.ts`, `src/store/store.ts` (leg follow ~1561–1580), `src/panels/Holes.tsx`. Test:
`src/document/legSockets.taper.test.ts`, `src/panels/Holes.legTaper.test.tsx`.

**Interfaces:** `socketRow(seat, leg, diameter, taper?: number)`; `legTenonPlan(seat, leg, diameter, units, name?, taper?)`;
`fittedTop(seat, leg, diameter, units, taper?)`; `boreLegSockets(seatId, diameter, tenonLegs, taper?)` (store);
`export function boredTaper(seat): number | undefined` beside `boredDiameter` (the shared taper when every socket agrees, else
undefined).

- `socketRow` with a taper: enter from the face the leg MEETS (the lower side of `entryOf`'s face), mouth where the axis crosses the
  underside, bit UP the axis, `taper` stored. Without: today's row exactly.
- `fitTop` with a taper: as today, then `taper` and shoulder diameter `round64(d + 2·a·tan(θ/2))` (metric round to 0.5 mm), `a` the
  axial distance from the shoulder to the underside crossing.
- `isSocketOf`/`staleSocketOf`/`orphanSockets`: a tapered row is read from the underside; `isSocketOf` compares taper. `copyPlan`,
  `followPlan`, `sameTenons`, `fittedTop`: taper compared beside diameter.
- `fitLegs` (~686): a Shape mate under another seat is fitted from THAT seat's socket row (diameter and taper).
- store leg follow: group by diameter AND taper; pass both.
- Holes.tsx: `Taper` field beside Socket diameter, seeded from `boredTaper`; Socket diameter's label switches.
- [ ] Tests: four raked legs under a 1-1/2" seat, Bore at 1", 6°: each socket enters the underside, `taper: 6`, `diameter: 1`;
  each leg's top tenon `taper: 6`, shoulder a 1/64" multiple, seated (`seatedIn`); taper blank → today's rows byte-identical
  (fixture); bored again at the seeded taper → no change; bored straight over tapered → re-bored from the top; `leg follow keeps the
  taper` (a lean edit re-bores tapered from the underside); a hand-tapered rung tenon stays as typed after Fit stretcher, its socket
  straight; panel label switch and seed. Commit `fu 449: tapered Bore leg sockets`.

### Task 9: Verify and records

- [ ] `npm run build` clean; full suite in a detached worktree (`wt449`, symlinked node_modules); fix, repeat.
- [ ] Browser check on dev (`docs/browser-verification-tapered-sockets.md`): a staked bench project (seat + four raked legs), Bore
  at 1"/6° with Tenon the legs: 3D, X-ray, a section through a socket, Plans, cut list, part diagram; then 12.8°; a hand-tapered
  blind hole; reload keeps both.
- [ ] Records: `docs/versioning.md` 69→70; invariants 50 (tapered bore: `Hole.taper`, `radiusAlong` the one reader, envelope the
  mouth) and 58 (a tapered tenon is a body, not view curves), and 16 if the smooth-pair rule widened — full, condensed, CLAUDE.md
  line; `docs/module-map.md`; follow-ups 449 BUILT + residue entry (rungs, wedges, Generate, a peg); `docs/rounds.md`;
  `docs/history.md`. Ask "merge and deploy".
