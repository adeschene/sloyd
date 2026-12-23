# Angle dimensions (fu 1204, the angle part)

**Shipped:** merged in `b4038d31` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-22. Claude's design, under the user's autonomous backlog run. Schema 88 → 89.

## 1. What it is

A placed dimension that measures the angle at a corner between two points: a taper against the foot, a miter against the edge, a diagonal
stretcher against its rail. Probed first: a tapered leg, a mitered end, a leaning leg and a part turned in plan each offer three snap points for it.

**Out:** radius and diameter (an anchor is a point, not a hole or a curve; the part drawings' notes already print both), and placed dimensions on
assembly, ISO, exploded and section figures (drawn once per definition, so an anchor would need mapping into it). Both stay in fu 1204.

## 2. Stored form

`PlacedDimension = LengthDimension | AngleDimension`; `AngleDimension = { id, axis: 'angle', apex, a, b }`, three `DimAnchor`s. No value, no
`view`: its plane is parallel to one view at most.

- **V1. The bump.** An 88 build's `validateDimensions` drops it for its unknown axis, silently, and the next autosave erases it. So 89.
- **V2.** On load it is dropped when any of the three anchors is malformed, and kept when a part is gone, as a length is.
- **V3. `anchorsOf(d)` is the ONE list of a dimension's anchors**: the re-key, Ungroup's taken paths, hidden and detached all read it.
- It never turns with its parts (`turnDimensions` skips it): it has no axis.

## 3. The value

`angleOf(parts, d)`: detached (a part is gone), flat (an arm on the corner, or the three in one line), or the angle, `atan2(|u × v|, u · v)`,
0 to 180° exclusive. **Flat is never read as detached**: a resize can cause it, and undoing the resize brings the angle back. Text: one decimal, none
on a whole number (`angleText`).

## 4. Keeping one

In the Tape tool the held anchor is the CORNER. **A** on a point marks one side; **A** on another keeps the angle; the anchor stays, so another can
follow. A on the marked point again unmarks it. Refused, in the readout: an axis lock, a typed distance, a point on the corner, points in one line.
Handled in App's one keydown effect and in the readout's empty box, one action (`keepTapeAngle`), as D is.

**The marked side is not a held point (inv 24).** `tapeSide = { corner, at: DimAnchor }` is read only by `shownTapeSide`, which returns it only while
`tapeAnchor` IS that corner; it resolves through `resolveAnchor`, so it follows an edit and is nothing once its part is gone. Setting an anchor clears it, and nothing else does: a snap candidate is one cached object, so the same corner picked
again after Escape would otherwise bring the old side back.

## 5. Drawn

- **Viewport:** an arc at the corner (0.6 of the shorter arm, at most 3"), dashed arms, ticks, the text. Picked along the arc or the arms. Save image paints the same.
- **Plans:** in the view its plane is parallel to, else a note names it; its own list in `ViewLines`, outside the rows, so a sheet without one is
  byte for byte as before. An arc of fixed size on the paper, extension lines past it, a further one at the same corner drawn wider. The label is
  held on the paper.
- **List:** `Angle 84.3°`, then the corner and its two sides; `(its points are in one line)` when flat.
