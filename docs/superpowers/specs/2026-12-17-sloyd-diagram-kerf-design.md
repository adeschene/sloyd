# Sloyd — a wedged round tenon's kerf on the cut-list part diagram (fu 1099 (i))

Status: APPROVED 2026-12-17 (the user: "Go with round tenons only", then "Approved; write the spec and plan"). Short design.

## 1. Intent

The cut-list part diagram is the part's shop drawing. A wedged round tenon's kerf (fu 1099 (b); turned, fu 1099 (h)) is cut
at the bench, but the diagram never draws it: only the bench line names it. Plans, sections and the viewport already draw it.
This round draws it on the diagram, so the kerf's turn and depth can be read off the part's drawing.

## 2. Goals, non-goals, anti-goals

- Goal: on each wedged round tenon, the end view draws the kerf at its stored turn, and every side view draws its hidden
  outline down to the kerf bottom.
- Non-goal (the user's ruling, "round tenons only"): rect tenons. They draw nothing on the part diagram today (measured
  2026-12-17: a 3" × 1/2" wedged through tenon on a 20" apron gives one plain `thickness|min` view). Drawing them is a new
  follow-up, not this round.
- Non-goal: no schema change, no new words, no new view. The bench line is unchanged.
- Anti-goal: any change to a diagram that has no wedged round tenon. Such diagrams stay byte for byte (`diagramIdentity`).

## 3. Approaches

1. **Chosen:** `diagram.ts` computes the kerf's lines per view, in board inches, on the `DiagramTenon` it already builds;
   `PartDiagram.tsx` only maps and strokes them. This keeps geometry out of `panels`, as every other diagram feature does.
2. Rejected: compute the kerf in `PartDiagram.tsx` from the stored tenon. That puts geometry in a panel, and it can't be
   tested without a DOM.

## 4. Design

Kerf frame, in section coordinates (width, thickness) about the section's centre (W/2, T/2): the normal is
`n = (cos θ, sin θ)` with θ = `kerfTheta(t)`, which is THE reader of the direction (inv 58). The kerf's in-plane direction is
`k = (−sin θ, cos θ)`, and its half-width is `w = wedgeKerf / 2`. With `u = +1` on a max-end tenon and −1 on a min-end one,
the kerf bottom is at station `xb = shoulderAt + u·(length − wedgeDepth)` (as `roundKerf`). The radius at a station is
`ρ(x) = D/2 − tenonSlope·|x − shoulder|`.

- **End view** (face `length`, from the tenon's end): the kerf's two walls seen down the axis, as two SOLID chords
  (`cutlist-diagram-tenon`). Each chord is `n·q = ±w`, `|q| ≤ R`, with `R = ρ(xb)`: the radius at the kerf bottom, so a
  tapered tenon's slot runs down the cone to the bottom, all of which is seen from the end. On a straight tenon, R = D/2.
- **Side view** (face width or thickness: h is the length, v the view's `vertical` dimension, lateral unit `l` = that
  dimension in section coordinates): the kerf is inside the tenon, so its outline is DASHED (the new class
  `cutlist-diagram-kerf`, the hole-side dash `3 2`). The slab `|n·q| ≤ w` inside the disc of radius ρ reaches out to
  `m(ρ) = ρ` when `ρ·|n·l| ≤ w`, else `m(ρ) = w·|n·l| + √(ρ² − w²)·|k·l|`.
  - The outline is the bottom line at `xb`, across `v = V/2 ± m(ρ(xb))`, plus two edges from `xb` toward the tip, at
    `v = V/2 ± m(ρ(x))`.
  - Kerf edge-on (`k ⊥ l`): a slot `2w` wide down the middle. Kerf facing the view (`k ∥ l`): a box the tenon's width.
  - On a straight tenon each edge is a straight line. On a tapered one it is sampled at `KERF_EDGE_POINTS` = 16 stations.
    `m` is not linear in x there; this follows the tilted-ellipse sampling precedent.
- **Where an edge stops:** on a square end, at the part's end (0 or L). On a mitered end, at the station where the edge's
  extreme point meets the end's kept half-space plane (`keptHalfSpace(endCutOf)`, as `tipStations` does for the silhouette).
  - The extreme point is `ρ·l` (centre depth) in the first case of `m`. Otherwise it is `±w·sign(n·l)·n + √(ρ²−w²)·sign(k·l)·k`;
    the depth coordinate is not 0 there. AMENDED after the final review (finding 1, Claude's ruling): when the kerf is seen
    edge-on (`k·l` = 0), a wall is a segment along the view's depth, all at one reach, and `sign(k·l)` is noise. Both edges
    then take the segment's end toward which the end's plane keeps more wood (the last point to leave it), so an unturned
    kerf draws symmetric.
  - The station is solved by bisection on `[xb, end]`. On a straight tenon the plane test is affine in the length (the reach
    point is fixed); on a taper the slope's term is small beside the plane's length component (final review, finding 3).
  - If the plane already passes `xb`, that edge draws nothing; the bottom line still draws.
  - **Amended 2026-12-17 (the deferred Minor, measured reachable):** on a mitered end the bottom line and the end view's walls
    are clipped to the wood AT `xb`. The plane only loses wood toward the end, so what is air at the bottom is air above it.
    The bottom line is the floor's (`|n·q| ≤ w`, `|q| ≤ R`) extent along the view's vertical within the plane's wood side,
    exactly (`floorSpan`: the floor's corners, `±R·l`, and the plane's line against each wall and the circle); each end-view
    wall keeps its stretch with `n·p + d ≥ 0` at `xb` (`clipSpan`) and is dropped when none is wood. A square end draws
    bit for bit as before; a mitered one that cuts neither, to rounding (final review). One tolerance, `WOOD_EPS`, for both clips. Measured case: the 45° fixture with a 1/4" kerf drew the bottom
    line to width 1.5 and the walls to 1.496 where wood ends at 1.25.
- **Data:** `DiagramTenon.kerf?: [number, number][][]`, the polylines in the view's (h, v) board inches. It is present only
  on a built tenon with a wedge (`wedges` 1 and every wedge key: the `roundKerf` guard). An unwedged tenon's object keeps
  exactly its keys today.
- **Render:** `PartDiagram.tsx` maps each polyline through the view's X/Y (the `vUp` flip as the tenon's lines) and strokes it
  solid on an end view and dashed on a side view. The CSS class goes in `src/styles.css` beside `.cutlist-diagram-hole-side`.

## 5. Constraints

- Inv 48 (bodies) is untouched: this is drawing only. Inv 19: no text. Inv 58: the direction is read only through `kerfTheta`.
- `panels` computes no geometry (layer order). No new export unless a production module imports it (`exports.test`).
- `diagramIdentity`: diagrams of parts with no wedged round tenon are identical.
- Viewport: no change. The diagram has unit tests; its LOOK is checked in the user's Chrome (Windsor copy).

## 6. Left to the builder

The helper's name and file placement inside `diagram.ts`, the bisection's tolerance (1e-9 in or 60 steps), and the
polyline point order.
