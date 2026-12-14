# Pointed hole bottoms (fu 334) — design

**Date:** 2026-12-14 · **Status:** approved, built and DEPLOYED 2026-12-14 (merge `1ffbdf20`, `index-BL5VHotV.js`, SCHEMA 62); amended in §6 by the final review. Originally: draft, builder-checked, for the user's review. The user: "go ahead with 334", then "use
your best judgement" on the why and the how; every choice below is Claude's call, recorded with its reason. The builder
check's six questions are settled in §6, §5, §7 and §8 (marked *builder check*).

## 1. Intent

A twist bit leaves a cone at the bottom of a blind hole; Sloyd draws every blind hole flat-bottomed (holes spec §2.2). The
cone matters at the bench in one way above the others: **on thin stock the point comes out the back** (a shelf-pin hole in
1/2" ply, a pilot in a drawer bottom). So, in priority order:

1. **Catch the point breaking through** (the strict rule, holes spec §2.4) — the reason this exists.
2. **Say it in the bench numbers**: the cut list's hole line names a pointed hole, and its depth means one stated thing.
3. **Draw it truly**: the viewport, X-ray, the section cut and Plans show the cone, not a flat floor.

**Non-goals (v1):** brad-point spurs (a brad-point bit's bottom is flat but for a small centre spur: drawn FLAT, Claude's
call — the spur never decides a breakthrough a woodworker would worry about); other bit angles (one angle, 118°, the
twist bit's); pointed bottoms where §6 does not honour them (through, tilted, cam-paired, end-entering bores); Generate and
Refine authoring a point (the design form, fu 322); snap points on the tip.

**Anti-goals:** a part with no pointed hole changes in nothing (geometry, drawings, text, keys: byte-identical); a hole's
stored `depth` never changes meaning for an existing hole; nothing is clamped (a point that breaks out is refused, never
shortened).

## 2. Approaches

- **A. Store, check and print only; draw flat.** Cheapest; but Plans and the section cut would contradict the fault note
  ("the point runs through") with a flat floor. Set aside.
- **B. The point as a third hole piece, reusing the countersink's frustum path (CHOSEN).** Countersinks already make a
  headed hole two pieces (`holePieces`: head frustum + bore), every geometry reader already draws a frustum piece (`tip` =
  its far radius), and every fault rule already judges a frustum CONSERVATIVELY as its mouth cylinder (`holeEnvelope`).
  A pointed hole adds one more piece at the far end: a cone from the bore's radius to 0. The fault rules then judge the
  cone as a cylinder to the tip, which is exactly "does the point break through / meet anything", erring safe.
- **C. Exact cone tests in every fault rule.** More exact for `meets-hole` between a cone and a neighbour, at many times
  the work; the conservative envelope refuses only holes whose cones pass within one cone-height of each other, which a
  woodworker would not drill anyway. Set aside; recorded as a follow-up if a real case shows up.

## 3. Schema (62)

`HoleRow.point?: true` — present only on a pointed row (a flat row has NO `point` key, the `head` pattern). `HOLE_FIELDS`
gains `point` (inv 40's table fails `tsc` until it is listed), so "same hole row", `geometryKey` and `boardUVSignature`
see it.

- `validateHoleRows` keeps `point: true` only; any other value drops the ROW (malformed, never coerced). A `point` on a
  row §6 does not honour is KEPT on load (well-formed) and waits (§6).
- **Why a bump (61→62):** `validateHoleRows` rebuilds each row from the keys it knows, so a build at 61 would load a
  pointed row as flat and the next autosave would strip the point silently — a hole that breaks through the back would
  stop saying so. The step adds nothing. Rolling back past it REFUSES every project saved at 62: export first.
- Mirroring: a cone is symmetric about its axis; mirror flips nothing new. Links (inv 45): rows are shape fields already.

## 4. Meaning and the strict rule

- **`depth` stays the depth of the FULL DIAMETER** (the wall), measured from the entry face, as today. The cone adds
  `coneReach = r / tan(59°)` beyond it (≈ 0.30 × the diameter: 0.075" on a 1/4" bit). Claude's call: this is the depth
  that holds a dowel or a shelf pin, and the one existing holes already mean; the tip's depth is printed beside it (§5).
- **`too-deep`** for a pointed row: `depth + coneReach ≥` the `face` dimension (the tip reaching the far face is a
  breakthrough: the closed comparison, as today's numeric depth uses). Its note names the point: "the point runs through
  the {face}" (§5).
- Every other rule judges the cone as a cylinder of the bore's radius to the tip — conservative by design. Most already
  read `holeEnvelope` (`breaks-out`, `off-flat`, `meets-hole`, into a curve, the mortise, miter-slot and key `meets`
  tests), which then carries the point piece as that cylinder. *Builder check:* the box and inside tests (`holeRegion`,
  `holeTouchesBox`, `insideHole`) reach pieces only behind an `if (h.head)` gate; that gate becomes "has more than one
  piece", so their readers (round tenons, joinery's feature zones, the corner planner's "hole in the way", dovetail and
  joint-overlap zones, `stretchPart`'s row span, `cuts.ts`, `lineFaces.ts`) see the cone as removed wood too. Claude's
  call: a point in the way IS wood gone; refusing on it is right, and conservative like the fault rules. The end-entry
  path (`woodPiece` and kin) never sees a point: §6 does not honour one there.
- Authoring refuses a pointed add or edit that faults (holes spec §7); a later edit that makes one is kept with its note.

## 5. Words

- **Properties, Holes row:** a `Bottom` select beside Depth: `Flat` / `Pointed (twist bit)`; hidden (not disabled) on a
  through, tilted or cam row. Presets stay flat (a hinge cup is Forstner; Claude's call: changing a preset changes new
  rows' meaning silently).
- **Cut list / Plans hole line:** `1/4" dia × 3/8" deep, pointed (tip 1/2")` — the tip's depth (`depth + coneReach`)
  through `holeLengthText` (inv 52; a shop fraction at the document's precision, metric whole mm), **rounded UP** to that
  precision (*builder check*, Claude's call: a depth that reads deeper than it is errs toward the back face; "tip 1/2"" on
  a part 1/2" thick is a close call worth seeing even when the exact test passes, and the fault, not the line, decides).
  A headed row keeps its head clause after it. A point §6 does not honour prints nothing (the hole is judged flat).
- **Fault notes:** `too-deep` on a pointed row: "the point runs through the {face}" (row note) / "point runs through"
  (short form, `holeText.ts`).

## 6. Where a point is honoured (v1) — ONE decider

`pointHonoured(board, row, ctx)` is the ONE decider (in `holes.ts`); every reader asks it, none re-derives it.
*Amended after the final review (2026-12-14):* as built, the row-local half is `pointCandidate(row)` in `holes.ts`; the
decider is `pointHonoured(board, row)` in `holeFaults.ts` (it needs `camRowIds` and `rowEntry`, which live there), with ONE
drop, `honourPoints`, read everywhere through `honouredHoles(board)`. A row with ANY cam-paired hole is flat throughout.
A seam test fails any production module but `holes.ts` and `holeFaults.ts` that reads the raw `boardHoles`. A stored
point is honoured only on a row that is **blind** (numeric depth), **straight** (not tilted), **not cam-paired** (today's
`camPartners` recognition, `camRowIds` — recognition, not a stored kind, so it can change when another row is edited) and
**not entering through an end cut** (`woodEntry` / `entryCandidate`: the dowel bores Add apron and dowelled miters make;
*builder check*, Claude's call: their fault rules run their own `woodPiece` path, and a dowel bore's point never nears a
back face along a part's length). Drawbore pin bores are not rows and never carry one.

- The `Bottom` select shows only where the point would be honoured.
- A point that is NOT honoured (hand-edited, or a pointed row later made through, tilted, cam-paired or entering) is
  **kept and ignored everywhere**: drawn flat, judged flat (no `coneReach` in `too-deep` or the envelope), printed without
  "pointed". *Builder check*, Claude's call: judging it pointed while drawing it flat would contradict itself. Properties
  shows one note on the row, "The point is kept but not used on this hole (only a straight blind hole takes one)", and
  the select reappears when the row qualifies again. Never dropped, never a fault that blocks the edit.

## 7. Geometry and drawing

- `holeInstances` sets a `point` mark on a hole only when `pointHonoured`; `holePieces(h)` returns `[head?, bore, point?]`;
  the point piece starts at the bore's far end, radius = the bore's, `tip = 0`, `depth = coneReach`. Every reader that
  takes `[head, bore]` by position (holeFaults ~405, grainTiling ~1559, `holeRims` in holes.ts; *builder check*) finds
  them by role instead. `holeEnvelope` gives the point piece as a cylinder.
- **The cut list's part diagram** (`diagram.ts`, `PartDiagram.tsx`; *builder check*, Claude's call: in, or the bench note
  says "pointed" beside a square-bottomed depth box, the contradiction approach A was set aside for): the side band ends
  in a point, as a countersink's band tapers.
- **Viewport:** the cone replaces the bottom disc (smooth radial normals, as the countersink's cone); the bottom rim line
  stays (the wall meets the cone at a crease, holes spec §3.3); no line at the tip. X-ray voids follow the pieces.
- **Section cut:** the cap is cut by the cone (`section.ts`' `boredPieces` already takes frustum pieces): a triangle
  below the bore's rectangle when the plane passes through the axis.
- **Plans:** the cone's two silhouette generators to the tip, hidden (dashed) in elevations like the wall's; none looking
  down the axis.
- A part with no pointed row: byte-identical everywhere (a test per reader family).

## 8. Who ignores the point (deliberately)

*Builder check, Refine:* Refine sends holes through the design form, which does not learn `point`. `restoreHoles`
restores a matched original row whole, so its point comes back with it; a pointed row the model moved or resized, or one
on a re-framed part, comes back flat. Claude's call: accepted for v1 and recorded — Refine never adopts (inv 36), the
original project keeps its points, and the design form learning `point` is §11's follow-up.


Weight (holes are ignored), hardware counts, dowel pairing and fit (a dowel seats in the full-diameter depth), Buying,
nesting, grounding, explode. Snap points: the mouth centre only, as today.

## 9. Testing

Exact values: `coneReach(1/4) = 0.125 / tan(59°) = 0.07511…`; a 1/4" × 3/8" pointed hole in 1/2" stock passes (tip at
0.4501 < 0.5), in 7/16" stock faults (0.4501 ≥ 0.4375). Mutation-test the too-deep comparison (≥ vs >), the envelope
(drop the point piece: the 7/16 case must go green-to-red), the validator (`point: false` drops the row), and the identity
of point-free parts. Real-hardware check of the cone's shading and grain (26a).

## 10. Left to the builder

The exact piece field naming, the order of tasks, test file names, the note's exact markup.

## 11. Follow-ups this leaves

Points on tilted rows and on end-entering bores; Refine carrying a point onto a re-derived row; exact cone tests (approach C) if a real case is refused; brad-point spurs; other bit angles; the
design form (Generate/Refine) learning `point`.
