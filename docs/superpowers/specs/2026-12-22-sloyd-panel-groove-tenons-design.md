# A mortise in a panel groove (fu 759)

**Shipped:** merged in `dc45772a` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Frame and panel: stiles and rails carry a groove along their inner edges, the panel sits in it, and the rails' tenons go into mortises cut in the FLOOR of the
stiles' grooves. Where a stile's groove runs out at its end a haunch on the tenon fills it. Sloyd refuses all of it today. Design choices are Claude's (the
autonomous backlog run).

## 1. Measured (2026-12-22, a 3/4" × 2-1/2" stile and rail, 1/4" × 3/8" grooves, a 1/4" tenon)

| | today |
|---|---|
| stile grooved, Mortise to fit | `Rail's tenon shoulder doesn't sit on another part's face.` (`onKeptFace`: the shoulder's centre is over the groove) |
| stile grooved, the mortise by hand | `off-flat`; no joint |
| rail grooved | the tenon faults `clear` (its own groove runs out through its end) and is not built |

## 2. Decisions

- **G1. Stored as ever.** A mortise's `depth`, and a step's `haunchDepth`, stay measured from the part's FACE. No new field, no schema change: a build before this one keeps
  the entries and shows the fault it shows today.
- **G2. `mortiseGroove(b, m)` is the ONE recogniser** (`mortises.ts`): the one rectangular cut, no undercut, on the mortise's own face and side, untilted and untwisted
  mortise, no `domino`, whose floor holds the WHOLE mouth (main and, bar the end exemption, step) and is shallower than the mortise. A mouth partly on the face
  (a tenon thicker than the groove), two cuts under one mouth, a tilt: null, refused as today.
- **G3. A separate exemption, not a wider one.** `off-flat` leaves out that one cut's region and nothing else. Inv 67's step exemption (one face, the step only) and its
  mouth tests are untouched; the haunch-to-step seating rule is untouched too (G6).
- **G4. Everything drawn or cut away starts at the floor.** `mortiseShapes` puts the mouth on the groove's floor; the mesh, caps, drawings, snaps and probes read
  shapes, so they follow. Everything judged or seated reads the frame, on the face. Where the mortise is as wide as the groove its long walls go on from the groove's: no crease,
  so no line there (inv 16), neither the mouth's nor the floor's.
- **G5. The rail's own groove.** `clear` leaves out a cut that runs along the length, out through that end, and whose section misses the tenon's (its haunch included): it ends in the
  shoulder's waste. One that would cut into the tenon faults as today. Rectangular tenons only.
- **G6. The haunch.** A haunched tenon still seats only in a stepped mortise. Its step's mouth lies in the groove too; Mortise to fit gives it `haunchDepth` = the groove's depth
  when the haunch is no longer than that (the groove IS the step: nothing more is cut and nothing more drawn), else `haunchLength` + clearance as now.
- **G7. Finding the face.** `onKeptFace` also takes a point over a groove on that face when the wood under its floor is kept. The shoulder still lies on the FACE.
- **G8. Loose tenons and Dominos** do not take it (inv 71): their planner reads `flatMortiseFaults`, their recogniser leaves a grooved mortise out.
- **G9. Words.** The cut list and Properties say the depth is from the edge, not from the groove's floor: `…, the depth from the face, 1-3/16" past the groove`; a step the groove already
  makes: `the haunch fills the groove`.

- **G10. Two more seat conditions** (`seatSide`, only where `mortiseGroove` answers): the tenon is longer than the groove is deep (else it never reaches the mortise), and the
  tenon part's end stands on the face on BOTH sides of the groove (`standsBeside`; else the shoulder is over air: a dado as wide as the rail, a rabbet). Mortise to fit says the
  first in its own words; the second is no face for the shoulder at all, as ever (`onKeptFace`).
- **G11. Pins.** A pin's bore must pass wholly below the groove's floor: a pin in the groove's depth has no wall to bear on. `mortisePinFaults` alone.
- **G12. Aprons refuse a grooved leg as today**: `aprons.ts` treats a mortise in a groove as faulted (residue).
- **G13. Haunch depth is compared, never matched**: a step no deeper than the groove draws and cuts nothing, so deepening the groove later is the same.
- **G14. What changes in a saved project:** a rectangular tenon that faulted only on its rail's own groove running out through its end is built now, and a mortise by hand in a groove is cut.

## 3. Order of work

Geometry first: a mortise exactly as wide as its groove, square, round-ended, and stepped out through the end, watertight in the mesh, the caps and the lines. If that cannot be made
clean, stop and re-plan. Then the rail's end past its shoulder (bodies, edges, cut snaps, drawings, caps, blank). Then seats, pins, planners, words.

Acceptance: a whole frame, two grooved stiles, two grooved haunched rails, a panel: four joints, no overlap or unsupported part, every mesh watertight; again in metric, and with a stile
turned half round.

## 4. Not here

A tenon thicker than the groove; a tilted mortise in a groove; loose tenons in a grooved frame; an action that makes the whole frame (grooves, tenons, mortises and
panel at once): the likely next step, its own follow-up; a shoulder standing on the groove's floor; a stub tenon held by the groove alone (common on doors; measured in
this round: it already reads with no fault and no finding, only no joint is named in the Plans).
