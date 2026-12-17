# Tapered (reamed) sockets and tenons (fu 449): schema 70 — design

**Date:** 2026-12-15. **Follow-up:** 449 ("tapered (reamed) sockets", after fu 447's round tenons). **Status:** approved ("Design and wording approved, build it yourself"), built and DEPLOYED 2026-12-15 (merge `eecf5dd6`; `docs/follow-ups.md` 449 governs). Three amendments after review and the browser check are marked *(amended)* in §3, §6 and §8. Builder check done 2026-12-15 (its four questions settled as Claude's calls, marked). The user picked 449
from four, then "use your best judgement" on the approach and the scope, so every call below is Claude's, recorded with its
reason. Words marked *(for approval)* go to the user with this document. One schema bump (69 → 70): rolling back past it refuses
every project saved at 70; export first.

## 1. Why, and the case it serves

Staked furniture (a staked bench, a stool, a Windsor-style chair's undercarriage) joins each leg to the seat with a TAPERED
round tenon in a REAMED socket: drill a pilot hole along the leg's axis, ream it from the seat's underside to a cone, shave the
leg's tenon to the same cone with a tapered tenon cutter, drive it home and wedge it. Today Sloyd draws both as cylinders: a
`RoundTenon` (a diameter and a length) and the straight through row Bore leg sockets drills. The joint on paper is not the joint
in the wood, and the bench numbers (the reamed size at the underside, the tenon's tip) are missing.

Reamers come in included angles that must match the tenon cutter: Veritas states 12.8° for its matched reamer and tenon cutter;
staked-chair makers (Galbert, Manney, Bizzarri) mostly use about 6°; some use 7°. So the angle is TYPED, never a fixed preset.

**Goals:**
- A round tenon may carry an included taper angle; it is then a cone from its shoulder (its `diameter`) toward its tip, built,
  drawn, judged, listed and printed as one.
- A hole row may carry the same angle; it is then a cone narrowing from its mouth (its `diameter`) along the bit, square or
  tilted, blind or through, drawn, sectioned, judged and printed as one.
- Bore leg sockets takes a Taper: each socket is then reamed from the seat's underside, and Tenon the legs fits each leg's tenon on
  the SAME cone, so the pair reads as a seated joint.

**Non-goals (each a follow-up if wanted):** tapered rung tenons and their sockets (Fit stretcher, `rungSocketRow`: rungs stay
straight; a hand-typed taper on a rung is stored and drawn but nothing fits it) — BUILT 2026-12-17 as fu 1099 (a): Fit the stretcher
again reams a tapered rung tenon's socket (Add stays straight); a taper on a headed, pointed or open row; a
tapered tenon on a rectangular tenon; wedges in a round tenon's tip (today's kerfs are rect tenons only); Generate and Refine
authoring a taper (`DESIGN_SCHEMA`, fu 322); a tapered peg or dowel counted as hardware. *(Amended 2026-12-16: the cone's flat facet shading, recorded as fu 1099 (g), was fixed then: `tenonSurfaceNormal`.)*

**Anti-goals:** any document without `taper` changing in meaning, geometry, drawing or words (byte for byte but `version`); a
straight joint and a tapered one ever reading as seated together; a stored apex, tip size or reamed size (all derived from the
diameter, the angle and the part).

## 2. Approaches

1. **The whole joint, drawn true (CHOSEN).** Both halves store the angle; both are cones everywhere. The geometry mostly exists:
   a countersink is a frustum piece (`tip`), a tilted pointed bottom is a tilted cone piece, and a rectangular tenon is already
   built as a convex body cut at its shoulder with seamless round facets (fu 926). The work is making the straight-bore readers
   honour a narrowing radius, and a cone body for the tenon.
2. **Stored and worded, drawn straight.** The angle printed in the bench lines, the parts drawn as cylinders. Rejected: the
   drawings would show a socket nobody cuts (about 1/16" per side off at a 1-1/2" seat's far face at 6°), against "the scene is
   derived from the document" in spirit.
3. **The socket cone only.** Rejected: a cone socket round a cylinder tenon reads as a misfit everywhere.

## 3. Data (schema 69 → 70)

- `RoundTenon.taper?: number` — the INCLUDED angle in degrees, `0 < taper ≤ 20`. `diameter` stays the tenon's diameter AT THE
  SHOULDER (the large end); the tip's is `diameter − 2·length·tan(taper/2)`, derived.
- `HoleRow.taper?: number` — the same angle, the same bound. `diameter` stays the MOUTH's (the entry face's, the large end); the
  bore narrows along the bit: radius `r − s·tan(taper/2)` at distance `s` along the UNIT bit from the mouth centre, measured
  square to the bit. On a tilted through bore `s` runs to the axis's crossing of the far face (`|bit|·depth`, NOT `depth`: the
  builder check found `tiltedPrismOf` and `insideTilted` spread a point piece's slope over `h.depth`; a tapered whole bore must
  use the axial length along the unit bit, and the plan pins it with a tilted through test).
- Absent = straight; never stored as `0` (the store and the loader drop a zero). Not on a row with a `head`, an `exitHead`, a `point` or
  `open` (`taperPlain`; *(amended: the exit head added after review, Claude's call: a file may carry an exit head with no
  entry head, a kept fault, and a cone was never designed under one)* the store refuses, the loader drops the KEY). Not on a cam pair's row (the panel refuses; a stored one is
  kept and the pair is not recognised — a tapered row is never a cam, dowel, hardware or stretcher-socket match, §6).
- Inv 40: `HOLE_FIELDS` and `TENON_FIELDS` gain `taper`; `holeRowValues`' key-name list too. Mirror (inv 44): nothing (a scalar
  about the axis).
- **The bump's harm:** a 69 build drops `taper` from both without a word: the joint draws straight, Bore leg sockets would re-bore
  from the top, and the next autosave erases the angle. So a 70 file must be refused by a 69 build. No step.

## 4. The tapered hole (`holes.ts`, `holeFaults.ts`; inv 50)

*(Amended at planning, Claude's call: a tapered hole carries its own derived key `Hole.taper`, the slope along the unit bit, NOT `tip`: every `tip` reader means a countersink or point piece. Read every `tip` below as "the far radius, derived".)* A tapered row's holes are whole holes carrying `tip` (the far radius along the bit: at the bottom for a blind bore, at the axis's
crossing of the far face for a through bore, square to the bit). `tip` is documented today as "on pieces only, never set by
`holeInstances`" (holes.ts:332): that comment changes, and `holeEnvelope` (which returns a non-`multi` hole as itself) gains a
tapered branch returning the MOUTH cylinder, so faults judge the mouth cylinder as §4 says. It is a NARROWING frustum: every existing cone helper's assumption (the mouth the
large end) holds. *(Claude's call: the socket is stored from the face the reamer enters, so this is true by construction.)*

- **Geometry readers** to honour `tip` on a whole bore (today keyed on `h.head`/`role`): `ringOf` (square: `radiusAt`, already;
  TILTED: the slid ring's vertices each at their own distance along the bit, so each gets its own radius), `holeBottom`,
  `tiltedBox`, `holeRegion`/`holeTouchesBox` (the mouth radius is the max: unchanged), `holeEnvelope` (the mouth cylinder:
  conservative, unchanged), `insideHole`/`insideTilted` (already interpolate), the prism (`frustumPrismOf` square,
  `tiltedPrismOf` tilted: both already honour `tip`).
- **Faults:** judged on the envelope (the mouth cylinder): exact for breaks-out at the mouth, conservative elsewhere (the codebase
  rule). One new condition: the cone must not close before its far end, judged at the FARTHEST point of the far rim along the bit (on a
tilted through bore up to `r·tanθ` past the axis crossing: the downhill side closes first): radius there `≥ 1/64"`, else the existing kind
  `too-deep` with a flag `taper: true` (as `point: true`). Words *(for approval)*: **`The taper closes before the far face —
  reduce the taper or the depth.`**
- **Mesh** (`grainTiling.ts` `holeMesh`): the wall's normals take the slope term (the countersink's and the tilted point's cone
  normals are the precedent); the floor disc at `tip`.
- **X-ray voids, section caps:** from the rings (right once the rings are); the section's square reach uses `tip`.
- **Plans** (`holeDrawing.ts`): the silhouette generators of a cone are view-dependent (`tiltedPointLines`/`coneLines` are the
  precedent); the far rim at `tip`.
- **Cut-list diagram:** the exit circle (through) at `tip` (`DiagramHole` gains an optional far radius or the exit view's own
  `r`); the side box becomes a trapezoid (`quad` for tilted; a square tapered bore uses the same quad form). A tilted one's mouth
  and exit ellipses are exact since fu 1099 (f) (2026-12-16; `docs/superpowers/specs/2026-12-16-sloyd-reamed-entry-design.md`).
- **Snaps:** unchanged (mouth and exit centres; a floor snap at its own centre).

## 5. The tapered tenon (`roundTenons.ts`, `bodies.ts`; inv 48, 58)

A tapered tenon is NOT built by `tenonViewCurves` (a view curve has one cross-section along its span). It is built as a
rectangular tenon is (`bodies.ts`, after every other feature): each body split at the shoulder plane, the end side intersected
with the cone's `HOLE_SEGMENTS` facet half-spaces (a polygonal frustum, convex), tagged with the tenon (a new `BodyFace` tag,
e.g. `ttenon`). Edges: two faces of one tapered tenon that turn by at most one chord meet without a line (the fu 926 rule,
`rectTenonSmoothPair`, widened to a cone's facets whose normals carry the slope term); the shoulder ring and the tip ring are
drawn. A straight round tenon keeps its view curves, byte for byte.

- **Faults** (`tenonFaults`): the too-wide test reads `diameter` (the shoulder, the max): unchanged; new: the cone closes before
  the tip (`tip < 1/16"` diameter), a new tenon fault *(for approval)*: **`the taper closes before the tip — shorten the tenon or
  reduce the taper`**.
- **Surface readers** (`onTenonSurface`, `onSurfaceOf`; `drawing.ts`, `snapPoints.ts`): the radius at the point's station.
- **Cut list:** the tenon signature includes `taper` (via `TENON_FIELDS`).
- **The part diagram:** `DiagramTenon` gains the tip's diameter; the tenon drawn as a trapezoid.

## 6. Recognising the joint

- **`seatedIn`** (`tenonJoints.ts`): a tapered tenon is seated only in a tapered socket of the same angle (1e-9), coaxial
  (today's `boreAlongAxis`), whose cones AGREE AT THE SOCKET'S MOUTH: the tenon's diameter where the axis crosses the mouth plane
  is within **1/64"** of the socket's `diameter`. *(Claude's call, from the builder check: an apex test at 1e-6 amplifies a
  diameter error ~9.5× at 6°, so a retyped or hand-typed pair would never seat; 1/64" is a shop fit, the reamer and cutter's own
  slop, and covers the shoulder rounding above. A hand-typed pair that fits within it seats.)* The tenon must also reach the
  mouth (its shoulder on the mouth's outer side, its tip inside the bore). A straight tenon is seated only in a straight bore,
  exactly as today; a straight with a tapered never.
- **Every other diameter matcher** (`isDowelPair`, hardware `sameDiameter`, the cam recogniser, `stretchers.ts`' socket reuse,
  `aprons.ts`' matches, `holeWorld.ts` `sameHoles`): a tapered row never matches. *(Claude's call: none of them is a reamed joint.)*
- **The design-check hint** (`tenonMeetsBore`) and the stale note (`staleTenonOf`): read through `seatedIn`'s new rule.
  *(amended after review: the hint's off-axis branch compared diameters, which a reamed pair never shares (the socket's is the
  mouth's, the tenon's the shoulder's); it matches a reamed pair by ONE angle instead, as `seatedIn` does.)*

## 7. Bore leg sockets and Tenon the legs (`legSockets.ts`)

- The panel gains **`Taper`** (an angle field, degrees, blank or 0 = straight), beside `Socket diameter`.
- With a taper: each socket row ENTERS FROM THE SEAT'S UNDERSIDE (the face the leg meets), its mouth where the leg's axis
  meets that face, its bit UP the axis, `depth: 'through'`, `taper` stored; `diameter` = the typed Socket diameter = the reamed
  size at the underside. Without: today's row, byte for byte (from the top).
- Tenon the legs on a taper: the leg's top tenon is fitted as today (the tip where the axis crosses the seat's top, the shoulder
  where the highest section corner clears the underside, the length rounded UP to `tenonStep`, so the shoulder sits a gap `a`
  below the underside), with `taper` and the SHOULDER diameter on the same cone, `d_s + 2·a·tan(taper/2)`, ROUNDED to the
  nearest 1/64" (metric: 0.5 mm) so the stored number is one a maker reads. *(Claude's call: the cutter sets the cone, the
  shoulder is where it stops; a clean shoulder size is what goes on the bench. The rounding moves the cone's fit at the mouth by
  at most 1/128", inside the seating tolerance below.)* The exposed cone below the seat is real wood: `too-wide` reads the
  shoulder, so a leg whose straight fit passed can be refused at a taper; that is correct and the existing words name it.
- **One taper per seat**, as there is one diameter: the Taper field starts from the sockets already bored (`boredDiameter`'s
  rule: the shared value when every socket agrees, else blank), so pressing Bore again never un-reams by accident.
- **Every caller carries the taper beside the diameter:** the store's leg follow (`store.ts` ~1561–1580: group by diameter AND
  taper, pass both to `fittedTop` and `socketDoc`), `fitLegs` (legSockets.ts ~686: a Shape mate under another seat is fitted
  from that seat's SOCKET row — diameter and taper — never from the representative's tenon diameter, which on a taper is the
  larger shoulder), `Holes.tsx`'s seeds.
- `isSocketOf`, `staleSocketOf`, `orphanSockets`, `copyPlan`, `followPlan`, `fittedTop`, `sameTenons`: a tapered socket is read
  entering from the underside (`entryOf`'s face, the lower side), a straight one from the top; `isSocketOf` compares the taper,
  so a straight row is never "already the socket" of a tapered bore (and `copyPlan` re-bores it). A seat with straight sockets that is bored again with a
  taper re-bores them (and the reverse), as a changed diameter does today.
- The label reads **`Socket diameter`** without a taper and **`Socket diameter (at the underside)`** with one *(for approval)*.

## 8. The panels and words *(for approval)*

- Holes row: a **`Taper`** angle field (degrees; blank = straight), shown on a row with no head, point or open (or already
  tapered). Refusal (store, and the panel for a cam row): **`Only a plain hole can be tapered: no head, point or open edge, and
  not half of a cam pair.`**
- Round tenons row: a **`Taper`** angle field beside Diameter and Length; Diameter's label reads **`Diameter at the shoulder`**
  when tapered.
- Bench line, hole: `…, reamed 6° taper (3/4" at the far face)` (the far size at the axis's crossing) (blind: `at the bottom`), after the size and place, before any
  check. Tenon line: `1-1/8" round tenon, 2" long, 6° taper (7/8" at the tip) — at …`. The Plans key lines: the same taper
  words, without the place. Angles print as today's tilt angles do (whole degrees as `6°`, else one decimal, `12.8°`).
  *(amended after the browser check, Claude's call: a TAPERED tenon's diameters, shoulder and tip, print at 1/64" at least, as
  a pitch does (`tenonDiameterText`), in the bench line, the Plans key and the field: §7 fits the shoulder to a 1/64" size, and
  at the document's 1/16" a 1-1/64" shoulder read `1"`, the whole seating tolerance off. Straight tenons and metric unchanged.)*
- Bound refusal for both fields: **`A taper must be between 0° and 20°.`**

## 9. Load, links, Refine

- `validateHoleRows`/`validateTenons`: `taper` non-finite, ≤ 0 or > 20 drops the ROW / TENON (the size rule); on a headed,
  pointed or open row it is a STRAY key, dropped, the row kept.
- Copies, links, mirror: carried whole. Refine: a part with a tapered hole or tenon is kept whole (as a headed part,
  `keptWhole`), since the design form does not carry the angle.

## 10. Tests and checks

Load (kept; bounds; strays; a 69 document byte-identical but `version`; 71 refused); geometry (rings at `tip`, square and tilted,
every vertex's radius on the cone; the prism; inside); faults (closes; the envelope conservative); the tenon body (convex, inside
the stock box, its tip ring at the derived diameter; no seam lines); `seatedIn` (same cone yes; another angle, another apex, a
straight with a tapered: no); Bore leg sockets (underside entry, the diameter at the underside, the fitted tenon on the same
cone, seated; taper 0 byte-identical); every matcher refusing a tapered row; words; mutation on the seated rule's every clause.
**Browser check (dev):** a staked bench: four raked legs, Bore leg sockets at 6° and 1" with Tenon the legs; 3D, X-ray, a section
through a socket, Plans, the cut list; then 12.8°; a hand-tapered blind hole; a reload.

## 11. Left to the builder

Helper names, the body tag's name, how the cone's silhouettes share code with `tiltedPointLines`, test layout, task order.

## 12. Rollback

Schema 70: any earlier build (nearest `8a0e1d78`, `index-B3EnilcL.js`, schema 69) refuses every project saved at 70. Export first.

*Amended 2026-12-16 (fu 1099 (e)):* a reamed bore entering through its end cut, left drawn as its mouth cylinder on paper and in the
diagram (and its rims and X-ray void slid along the axis, off the cone), is drawn as its cone: `docs/superpowers/specs/2026-12-16-sloyd-reamed-entry-design.md`.
