# Sloyd — points on tilted rows (fu 1079)

**Date:** 2026-12-14. **Follow-up:** 1079 (fu 334's residue). **Status:** approved 2026-12-14 ("Design and wording approved, build it yourself"); built on `tilted-point-1079`.

## 1. Why this one (and not 1082)

- **1082 (other bit angles):** worth less. A 135° split-point bit's cone is SHALLOWER than the 118° Sloyd assumes, so the
  model already over-states the tip: it never misses a breakthrough, it can only refuse a hole that was safe by a
  hair. Fixing that needs a schema bump. Claude recommends leaving it record-only.
- **1079:** tilted BLIND rows are real and are planned for you. Each one is bored with a twist or brad-point bit, and
  today its Bottom select is hidden, so a point on it cannot be set, judged or drawn:
  - rung sockets in splayed legs (`rungSocketRow`);
  - dowelled leg joints (`dowelLegRow`);
  - dowelled miters.

  A ¾" twist bit's cone runs 0.23" past its depth, so a rung socket bored most of the way through a 1½" leg can come
  out the far side unnoticed. (Seat sockets are through rows: a point never applies to them.)

## 2. The rule

`pointCandidate` drops its "untilted" clause: a point is honoured on any BLIND row that is not cam-paired and does not
enter through an end cut (`pointRefusal`'s `cam` and `end-cut` unchanged; `shape` now means only "through"). No schema
change (a stored point on a tilted row loads today, kept and ignored). Refine keeps tilted-row parts as stored (angled
holes spec §9), so the design form is untouched.

## 3. Geometry

The point runs along the BIT from the tilted bottom disc's centre (the disc is already square to the bit,
`holeBottom`), as a straight hole's does from its floor:
- a twist bit's cone, `coneReach` long along the bit;
- a brad point's spur, D/4 long and D/4 across, with the floor annulus between.

`holePieces` gives a tilted pointed hole `[bore, point]`. The point piece's base is a ring square to the bit, NEVER the
face-plane ellipse a tilted bore's mouth is. Every tilted reader that builds a ring or a cap at a piece's mouth
therefore asks `pieceRole` first, and the point piece takes the square-ring path. The readers:
- the viewport mesh (the cone, or the annulus and spur, from `holeBottom`'s ring to the apex along the bit);
- the X-ray void;
- the section cap (`boredPieces`' prisms: a tilted frustum's planes);
- Plans (`tiltedLines`: two generators to the apex, hidden);
- the part diagram (the tilted band's point: two lines from the bottom edge's ends to the apex).

## 4. Faults

- **`too-deep`, tilted:** today it is the downhill rim of the bottom disc, `reach + r·tanθ/len`. With a point the
  deepest point is the apex or that rim, whichever is lower: `reach + max(r·tanθ, pointReach)/len`. Past about 31° of
  tilt a twist cone's apex is shallower than the rim, so the point changes nothing there.
- **Every other rule** reads the envelope's four stacked cylinders (fu 1080) along the bit. Each slice is a capsule from
  its own start, never extended for an elliptic mouth: `capsuleOf`'s mouth allowance is for the face plane only.
- **`too-shallow`** is unchanged (it is about the uphill rim at the mouth).

## 5. Words

The shape note changes for this round only (fu 1083's three notes otherwise stand):
- before: `The point is kept but not used: only a straight blind hole takes one.`
- now: `The point is kept but not used: only a blind hole takes one.`

The Bottom select now shows on a tilted blind row. The bench line and the change list are unchanged
(`, pointed (tip …)` / `, brad point (tip …)`, tip = depth + reach along the bit, rounded up).

## 6. Not in scope

- A head on a tilted row (fu 569, still refused).
- Planner-made rows (rung sockets, dowels) stay flat by default. A person picks the bottom.

## 7. Tests and checks

- **Unit:**
  - `pointCandidate` and `pointRefusal` for a tilted row (honoured; through still refused);
  - `holePieces` for twist and brad (the base ring square to the bit, the apex along the bit);
  - `too-deep` either side of the apex/rim crossover;
  - the envelope slices of a tilted hole (containment sampled);
  - the mesh closes (every directed edge matched);
  - the void, the section cap through the axis, Plans' generators, the diagram's apex;
  - the note's new words;
  - a straight hole byte-identical everywhere.
- **Browser (dev):**
  - a rung socket set to Pointed and to Brad point;
  - its look in the viewport, X-ray and a section, by your eye;
  - a socket deep enough that the tip breaks through: refused.
