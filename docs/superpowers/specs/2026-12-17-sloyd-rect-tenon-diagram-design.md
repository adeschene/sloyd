# Sloyd — rect tenons on the cut-list part diagram (fu 1104)

Status: APPROVED 2026-12-17 (the user picked "1104 rect tenons on diagram (Recommended)", then "Approved with the end view;
write the spec and plan"). Short design.

## 1. Intent

The cut-list part diagram is the part's shop drawing. A stored rect tenon (`rectTenons.ts`) adds nothing to it today: a
tenoned apron or rail draws as a plain board (measured 2026-12-17, fu 1104). Round tenons draw their end view, shoulder and
sides (round tenons spec §8) and their kerf (fu 1099 (i)). This round draws a rect tenon the same way, so its shoulder, its
offset, its haunch and its wedge kerfs can be laid out from the drawing.

## 2. Goals, non-goals, anti-goals

- Goal: every BUILT rect tenon (`builtRectTenons`) opens its own end view, and is drawn there and on every side view.
- Goal: a tenoned part with no side view opens `thickness|min` (the round tenons' rule, now for either kind).
- Non-goal: drawbore pin bores (`tenonPinHoles`): the diagram draws no pin bore for any part today. Recorded, not built.
- Non-goal: no schema change, no new words, no new dimension labels. The bench line is unchanged.
- Anti-goal: any change to a diagram of a part without a built rect tenon (byte for byte). A faulted tenon draws nothing and
  opens nothing (round tenons' rule).

## 3. Approaches

1. **Chosen (the user's pick, "with the end view"):** open an end view per tenon, as round tenons do; draw the section,
   haunch and kerfs there, and the shoulder, cheeks, haunch step and kerfs on the side views. `diagram.ts` computes polylines
   in board inches; `PartDiagram.tsx` only maps and strokes them (the fu 1099 (i) split).
2. Rejected (offered): side views only. A lighter page, but an offset or haunched tenon shows in only two views.

## 4. Design

`DiagramView.rectTenons?: DiagramRectTenon[]`, present only on a view with at least one, where
`DiagramRectTenon = { end: 'min' | 'max'; lines: [number, number][][]; hidden?: [number, number][][] }`: polylines in the view's
`(h, v)` board inches (a board-local point `p` maps to `[p[hi], p[vi]]`, `hi`/`vi` the `DIMENSION_ORDER` indices of the view's
horizontal and vertical). `lines` are drawn solid (`cutlist-diagram-tenon`), `hidden` dashed (`cutlist-diagram-kerf`); `hidden`
is absent when empty.

All geometry is read from `rectTenons.ts`, never re-derived: `shoulderPlane`, `sectionOf`, `tenonSectionRing`, `kerfSlabs`,
`kerfBottomPlane`, and the haunch's span as `haunchCorners` builds it. A plane `{n, d}` gives the length station at a point
`(y, z)` as `x = −(n₁y + n₂z + d)/n₀`. The tip station is the shoulder station `+ u·length` (`u = +1` max end, −1 min end):
every length line runs `length` from shoulder to tip (apron tenons spec §3.2), as `rectTenonCorners` uses.

- **End view** (face `length`, from the tenon's end): the section outline, `tenonSectionRing` closed (a rectangle, or the
  stadium for `ends: 'round'`). A haunched tenon adds its strip's rectangle, closed (`haunchCorners`' width span by the
  tenon's thickness span). A wedged tenon adds each kerf wall (both edges of every gap between `kerfSlabs`) as a line across
  the thickness, clipped to the section ring at that width (exact for the faceted stadium too). All in `lines`.
- **Side views** (face `width` or `thickness`; `h` is the length). The convention is the round tenons' (`tipStations`): the
  tenon is drawn in the slice at its section's centre in depth, `m` (the midpoint of the tenon's span along the view's depth
  axis). In `lines`:
  - the shoulder line across the whole part, from `v = 0` to `v = V`, on the shoulder plane at depth `m` (slanted where a
    miter's slope shows in this view, otherwise square);
  - each cheek, at the tenon's two faces along the vertical, from the shoulder station to the tip station at depth `m`; on a
    THICKNESS view of a haunched tenon the haunch-side cheek starts at the haunch's end instead (the haunch is flush with the
    tenon's faces: there is no edge between the shoulder and the haunch's end. Amended 2026-12-17 after the final review,
    Claude's ruling);
  - on a THICKNESS view (vertical = width) of a haunched tenon, the haunch's step: its outer edge from the shoulder to the
    haunch's end (the shoulder moved `haunchLength` toward the tip), then its end across to the tenon's face. A width view
    does not draw the haunch (it lies beside the tenon in depth: the slice at `m` does not cut it);
  - on a THICKNESS view of a wedged tenon, each kerf as a slot that breaks through the broad face: its two walls from the
    kerf bottom to the tip and its bottom line between them (solid).
  - on a WIDTH view of a wedged tenon, each kerf is inside the tenon: its bottom only, one line across the tenon's thickness
    span at the kerf's centre in width, clipped to the section ring there (a round-ended tenon is shorter off its apex; amended
    2026-12-17 after the final review, Claude's ruling), in `hidden` (dashed, as the round kerf's).
- Views: in `buildDiagrams`, every built rect tenon `ensure`s `length|end` where round tenons do theirs (before the angle
  cuts), and the "no side view → `thickness|min`" rule fires for round OR rect tenons. The lines are built where the round
  tenons' are, over every view, once all views exist.

## 5. Left to the builder

Names of the private helper(s); the order of polylines within `lines` (tests pin them by content, not index, unless the
plan fixes an order); how `PartDiagram.tsx` keys its elements.
