# Sloyd — level parts at an angle in plan, and diagonal stretchers (fu 475; 481 follows)

**Shipped:** merged in `a0cc4086` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-21, the autonomous backlog run. Every ruling is Claude's call (the user delegates them); an inv 57 widening. DRAFT.

## Today

A level part turns by quarter turns only (`Rotation`), and only an upright part leans. So a corner brace, an angled shelf or a
diagonal rung cannot be placed, Add stretcher refuses two legs that are not square to each other (`STRETCHER_NOT_SQUARE`), and
no pair of a three-legged stool's legs can take a rung (fu 481).

## Goals and non-goals

- (G1) A level part (posture flat or on-edge) may be swung to any angle in plan, typed in Properties.
- (G2) Add stretcher joins two upright legs at ANY angle in plan; Fit the stretcher again re-fits it. This covers X stretchers
  (two diagonals at staggered heights) and a three-legged stool's rungs.
- Non-goals (residue): two diagonals half-lapped at one height (the lap is an angled cut, which a rectangular cut is not); a
  middle (H) rung between swung rails; aprons and Add joinery on swung parts; Generate or Refine authoring a swing; a swing on
  an upright or leaning part (a lean's twist is that part's turn).
- Anti-goals: a document with no swung part is byte for byte as before, in every reader; nothing treats a swung part's
  pre-swing box as its extent.

## Rulings

- **D1. What is stored.** `Board.swing?: number`: the TANGENT of the angle from the part's quarter-turned frame, about the
  vertical, on a flat or on-edge part; 0 < |swing| <= 1 (45 degrees: past it, the next quarter turn is nearer), absent
  otherwise. A slope, as a lean's (`lean.ts`: degrees exist only in display and typing). Positive turns the way `Rotation` does (+X toward −Z), so the angle in plan is `rotation + atan(swing)`.
- **D2. The map.** `leanMap` returns the plan rotation for a swung part: `m = Ry`, pivot the CENTRE of its pre-swing box (all three
  axes: `partAxis` reads the pivot as a point on the part's axis, so a lean's top-face pivot would put a socket half a thickness
  high). `position` stays the PRE-swing min corner (inv 2, inv 57). Readers that compose the map get the swing from it; these need
  their own edit, each with a test: `partBounds` (it strips `lean`, then applies the map: strip `swing` too, or it turns twice),
  `section.ts`' cap key (`board.lean!`), `featureKeys.ts`' lean key (no rake/splay key for a swing; its own), `BoardMesh`'s
  memo keys, `pivotKeptPosition` (below).
- **D2a. A resize** of a swung part keeps the plan centre and the BOTTOM (`position[1]`), as an unswung level part's resize keeps
  its min corner's height; a typed length grows both ways in plan.
- **D3. The predicate.** `leans(b)` widens to "placed off the world axes" (exactly when `leanMap` is non-null, as today): a
  missed reader then REFUSES or skips a swung part rather than reading it as square. A new `tilts(b)` (an upright part's
  lean: the old meaning) is asked only where the code is about a leg leaning over: Bore leg sockets and its follow, Level the
  ends, the Lean section, the lean's own keys and words. Every call site is classified in the plan. The sites that never ask are the real risk (code that
  assumed a level part is square: `axisFrame`, `boardExtents`, `boardsBounds`, `worldBox`, `worldSolids`, `.rotation` as a
  placement key in copies, lift and lower, `resolveBoard`, mirrors): censused too, each composing, refusing or shown harmless.
- **D4. Mirror and turn.** A mirror negates the swing (`S·Ry(a)·S = Ry(-a)`), exactly; a quarter turn, of the part or its
  assembly, leaves it (plan rotations commute).
- **D5. Placement, not shape.** Linked parts keep their own swings, as they keep their own `rotation`: a table's four braces are
  one Shape. Not in `LINK_FIELDS`; the cut list ignores it (two braces at different angles are one line).
- **D6. Loader and schema.** SCHEMA 86. A swing that is not finite, is 0, is past 1, or sits on an upright part is DROPPED (the
  part kept). The harm that argues the bump: an 85 build drops the key silently, so every diagonal part snaps square to its
  frame, its joints come apart, and the next autosave erases the angle.
- **D7. Editing.** Properties shows `Angle in plan` (degrees, -45 to 45; past it the field turns the part a quarter and stores
  the rest) for level parts, under Turn. Setting it on a part whose box joints, dovetails or tenons seat in a neighbour is
  allowed, as a move is: the checks then report what no longer meets. A posture change to upright is refused while it is set,
  as a lean's is.
- **D8. The rung's line.** `rungLine` is untouched, refusal included: Add apron shares it and depends on the refusal. The diagonal
  is a stretcher-only branch in `lineBetween`: when `rungLine` says not square, the line runs through the two legs' own axis
  points. The helpers that snap a direction to X or Z take a unit direction: `endOf`, `cornerOffsets`, `rungAxisOf`,
  `endsFacing`, `centredOn`, `sectionOf`, and the `[1,0,0]` / `[0,0,1]` axes in `plan` and `refitPlan`; a square line gives
  exactly the numbers it gives today. The rung is
  a flat part, its quarter turn the nearer one and its swing the rest, its axis then recomputed from the PLACED part
  (`partAxis`), and both sockets bored along that, so the joints seat at 1e-9 by construction.
- **D8a. Found again and fitted again.** `stretcherOf` accepts a swung rung. Fit again writes `swing` and `rotation` with the
  length and position, and clears the swing when the legs have become square.
- **D8b. X stretchers.** The two diagonals share no leg, so nothing staggers them today: `defaultHeight` also steps past a height
  where the new rung would run into another rung.
- **D9. Section.** The rung stays square to its own axis; the entry face and the socket's tilt already read the direction
  (`rungEntryOf`, `faceCrossing`, `boreRow`). A socket past 45 degrees to its face refuses as today
  (`socketTooSteep`); on a square leg a diagonal at exactly 45 degrees meets a corner, so its section leaves the entry face and
  it refuses with the reach words (T1a) unless the leg is thick enough. MEASURE this first: a square table's X is the main case.
- **D10. Words.** Refusals that say a part leans keep it for a leaning part and say `<Part> sits at an angle` for a swung one,
  chosen in one home. New copy goes to a review entry.

## Measured (step 0, the real `rungSocketRow` and `holeFaults`, plumb legs, axis centred)

| Leg, tenon | 0 to 20 | 26.6 (48 x 24 table) | 30 (three-legged stool) | first refused |
|---|---|---|---|---|
| 1-3/4", 5/8" | fits | fits, 0.088" to spare | fits, 0.009" to spare | 32 |
| 1-1/2", 5/8" | fits | fits, 0.026" | breaks out | 28 |
| 1-1/2", 1/2" | fits | fits, 0.096" | fits, 0.028" | 32 |
| 2-1/2", 5/8" | fits | fits | fits, 0.168" | 35 |
| 40 mm, 16 mm | fits | fits, 0.042" | breaks out | 30 |

`holeFaults` agrees with the mouth ellipse (`h - h·tan a - r / cos a`) at every row, so it is not reading an open bore as legal.

- **D11 (from it).** For a line not square to the leg, T1a asks the centre line and the SOCKET's mouth ellipse to lie on the
  entry face, not the whole rung section: a shoulder overhanging the leg's edge is ordinary. A square line keeps T1a as it is.
- **45 degrees into a square leg stays refused**, in words that name the corner, not `doesn't reach that height`. A square table's X
  needs legs turned in plan: residue (a swing on an upright part).
- **D12. The gap.** A square shoulder on a 1" rung stands off by about 1" x tan(a): 1/2" at 26.6, 9/16" at 30. Printed as today,
  and in the look review; it makes a shoulder cut to the leg's face (fu 478) worth more than round stock (fu 477), so 478 comes first.
- **S1 stays** (a leg leaning TURNED with a twist is refused). On an equilateral stool, square-set legs meet the rungs at 0, 30 and
  30 degrees to the nearest face and legs facing out at 30 everywhere, so fu 481 does not need it lifted; confirmed on the
  three-legged fixture in the plan, then recorded.

## Build order

1. The swing as a placement: types, loader and schema 86, the map, every reader, mirror, Properties; its own commits and browser check.
2. Diagonal stretchers on top. Both ship in one deploy, so there is one rollback boundary.
