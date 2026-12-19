# Sloyd — a pin's bore drawn open where it crosses its socket or mortise (fu 1122) — design

2026-12-18. Status: DEPLOYED 2026-12-18 (merge `0b3a5ab6`, `index-DtDgRcAV.js`; record: fu 1122). APPROVED (the user: "yes, go ahead" to file and measure, "yes, go ahead" to the short design, then
"Approved, use your best judgement"). Q1: (b), Claude's call on the user's delegation (the recommended scope: round sockets and
mortise pins in the viewport; Plans and the part diagram, D6, the next round on the same loops).

## Intent

A pin's bore is air, and so is the socket or mortise it crosses. Where they meet, the model should show what the bench leaves:
the pin's wall only where it runs through wood, and an opening in the cavity's wall where the pin goes in and comes out. Today
both walls are drawn whole, as the user saw looking into an empty socket on dev: a trough across the socket, and a socket wall
with no hole in it.

## The problem (measured 2026-12-18, scratch test on the shipped fixtures; record in fu 1122's Status)

Fixtures: a 20 × 1-1/2 × 1-1/2 leg; a 3/4" blind socket 1-1/16" deep with a 1/4" pin through the thickness 1/2" in (round pins
spec R3); a 2 × 1/4 × 1 mortise with a 1/4" drawbore pin the same (drawbore pins spec D5). Areas by sampling each triangle.

| Reader | Round socket pin | Mortise drawbore pin |
|---|---|---|
| viewport mesh: the pin's wall inside the cavity's air | 44% of it (geometry: 50%) | 12% (geometry: 17%) |
| viewport mesh: the cavity's wall inside the pin's bore | ~0.10 sq in (two windows' worth: none cut) | ~0.11 sq in (two 1/4" windows ≈ 0.10) |
| section caps (59 × 59 grid on the pin's plane and 0.05" off) | right: 0 wrong samples | not run (same cap path) |
| X-ray void | the pin's void runs its whole length, through the socket's void | (same path) |
| Plans, a view square to the pin: the pin's silhouettes in the cavity's air | 1.41" of hidden line (geometry 2 × 0.707") | 0.51" (geometry 0.50") |
| edge lines at the meeting | none (hole lines are `BoardMesh`'s rims; `partGeometry().edges` carries no hole line) | none |
| the part diagram (fu 1105) | NOT measured: by reading it draws the pin as a row's bore (`holeDrawingSegments`), so as Plans | as Plans |

The cause: a pin bore is a plain `Hole` (`pinHoles`: `socketPinHole`, `mortisePinHoles`), and every reader draws a hole whole
(`holeMesh` draws a clean hole unclipped; `holeDrawingSegments` its full silhouettes; `holeVoid` its whole void). Nothing
trims one bore against the air of the cavity it was planned to cross. The one crossing drawn right is the cam pair (fu 599).

## What the deciders already guarantee (read, 2026-12-18)

Only CLEAN pins are drawn (`pinHoles`), and a clean pin pierces its cavity fully, both walls, never grazing:
- a socket pin's axis crosses the socket's axis by construction (`socketPinHole`); `leaves-socket` keeps the bore's extent along
  the socket inside its length (*Amended 2026-12-19, fu 1122 (b): across the whole socket, so the guarantee now holds for a blind
  tilted socket's floor at the wall too; the wide reamed pin past `WINDOW_HALF` stays a drawing limit, no fault*), `too-wide` keeps it narrower than the socket there (`radiusAlong`: a reamed cone too),
  `stops-short` makes a stopped pin end past the far wall; `meets` keeps every other hole off it;
- a mortise pin runs along the mortise's across dimension, square to the two long cheeks; `too-wide` and `off-centre` keep it
  inside the flat run (a round end's included), `leaves-mortise` inside the depth; a tilted or twisted mortise refuses a pin.
So none of fu 599's touching, dipping or past-centre cases arise: every generator of a drawn pin enters the cavity once and
leaves it once. **One check is open (to measure before the plan):** whether a clean pin on a STEPPED mortise can reach the
step's shallower floor (if `leaves-mortise` reads the full depth, a pin under the haunch would cross the step, not the cheek).

## Design

- **D1. One crossing, one home.** `pinCrossing(b, pin)` (a new `document/pinCrossings.ts`; named in inv 50): for a drawn pin
  whose row is a socket's (`pin:<row id>`) or a mortise's (`pin:<mortise id>`), per vertex k of the pin's ring
  (`holeRing`, `HOLE_SEGMENTS`), the two distances along the pin's bit where generator k enters and leaves the cavity's air,
  hence two LOOPS of points, index-aligned with the ring (as `camLoop` is). Solved per cavity kind:
  - a mortise: the two cheek PLANES (each loop is the ring carried along the bit to the plane);
  - a socket: the socket's cylinder, tilted or square, or a reamed socket's cone (`radiusAlong`): a quadratic per generator.
  A tenon's pin (rect or round) has no cavity in its own part: no crossing. Memoised per frozen hole (`holesPerf` guard: a part
  rebuilds every drag frame). Pure, in `document` (no `three`), tested there.
- **D2. The pin's wall over wood only.** `holeMesh` draws a crossing pin as its wood pieces: mouth ring to the entry loop, the
  exit loop to the far ring or the bottom (a stopped pin's bottom unchanged), bands ruled along the bit as today.
- **D3. A window in the cavity's wall, from the same loop.** A mortise's cheek is a flat face: the loop is a ring hole in it
  (the rings-as-holes triangulation the part's faces already use). A socket's wall is cut in its unrolled (angle, distance along
  the bit) plane with the loop as a hole, the cam window's method widened from a square cylinder to a tilted one and a cone.
  Both walls share every loop vertex exactly, so the pair is watertight with no tolerance (`camLoop(mateHole(cam))`'s rule).
- **D4. Lines.** Each loop is a rim line in the viewport (inv 16: the meeting is a drawn feature now), coloured as the cavity's
  rims. No snap points on a loop (Claude's call: inside a cavity, out of reach of a click from outside but through a section,
  and nothing measures to it today; a later ask if wanted).
- **D5. X-ray.** The pin's void is its wood pieces, each OPEN where it meets the cavity (no cap on a loop): the cam bolt's
  void (`holeVoid`: the bolt's piece runs to `camLoop` with no far cap). The cavity's void stays whole, as the cam's does
  (fu 599: "its wall stays the n-gon prism's"); a mortise has no void at all. (Amended at planning, 2026-12-18: the draft
  windowed the cavity's void too; the shipped precedent keeps it whole, and a ghost is translucent, so nothing is hidden.)
- **D6. Plans and the part diagram** (Q1): the pin's silhouettes stop at the loops, each loop is drawn (projected, hidden or
  seen as `drawView` decides), and a line on the cavity's wall (a socket's silhouette) breaks over a window: `boltLines`'
  precedent.
- **Unchanged:** section caps (measured right); faults and every decider (drawing only); a seated tenon's own pin bore (clipped
  to the round surface already); every part with no socket or mortise pin, byte for byte. No schema change: rollback free.

## Q1. Scope of the first round (the user's call)

- (a) Round sockets only, viewport only (D1–D5 for a socket): what the user saw, the staked seat's tilted socket included.
- (b) **Recommended:** (a) plus the mortise pin in the viewport. The mortise is the easy case (flat cheeks, a circle cut in a
  flat face) and shares D1–D2 whole; Plans and the diagram (D6) a second round straight after, on the same loops.
- (c) Everything at once, D6 included.
The reamed socket's cone rides in (a) because D1's quadratic covers it at no extra cost; if it does not at build, it is split out
and named, never dropped silently.

## Tests and checks

- `pinCrossings.test.ts`: loops for a square, a tilted (the staked stool's bit) and a reamed socket and for a plain, a
  round-ended, a paired and a staggered mortise pin; every loop point on both surfaces within 1e-9.
- Watertight (every directed edge matched, `curvesWatertight`'s test) for the pin plus its cavity, each case above, stopped and
  through.
- Byte identity for a part with no crossing pin (`bodyMeshIdentity`'s guard).
- The measurement as the regression: pin wall inside the cavity's air → 0, cavity wall inside the pin's bore → 0; each mutated
  (skip the trim, skip the window) and seen red.
- `holesPerf` within its budget.
- Browser (dev, the user watching): the empty leftover socket from fu 1120's check project (the view the user reported); a seated
  pinned staked stool in section; the same in X-ray; a drawbore apron's mortise in section (under (b)); Plans (under (c)).
