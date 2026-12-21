# Sloyd — level parts at an angle in plan, and diagonal stretchers (fu 475; 481 follows)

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
  otherwise. A slope, as a lean's (`lean.ts`: degrees exist only in display and typing). Positive carries world +X toward +Z.
- **D2. The map.** `leanMap` returns the plan rotation for a swung part: `m = Ry`, pivot the plan centre of its pre-swing box.
  `position` stays the PRE-swing min corner (inv 2, inv 57), so the length changes about the centre. Every reader that
  composes the lean (`toWorld`, `fromWorld`, `worldBodies`, `partBounds`, snaps, section, mesh, drawings) composes the
  swing through the one map, with no code of its own.
- **D3. The predicate.** `leans(b)` widens to "placed off the world axes" (exactly when `leanMap` is non-null, as today): a
  missed reader then REFUSES or skips a swung part rather than reading it as square. A new `tilts(b)` (an upright part's
  lean: the old meaning) is asked only where the code is about a leg leaning over: Bore leg sockets and its follow, Level the
  ends, the Lean section, the lean's own keys and words. Every one of the ~70 call sites is classified in the plan, with a test per class.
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
- **D8. The rung's line.** `rungLine` keeps today's exactly axis-aligned line when the legs are square to each other (byte for
  byte); otherwise the line runs through the two legs' own axis points. `RungLine.axis` becomes the unit direction. The rung is
  a flat part, its quarter turn the nearer one and its swing the rest, its axis then recomputed from the PLACED part
  (`partAxis`), and both sockets bored along that, so the joints seat at 1e-9 by construction.
- **D9. Section.** The rung stays square to its own axis; the shoulder station, the entry face and the socket's tilt already
  read the direction (`cornerExits`, `rungEntryOf`, `rungSocketRow`). A socket past 45 degrees to its face refuses as today
  (`socketTooSteep`); on a square leg a diagonal at exactly 45 degrees meets a corner, so its section leaves the entry face and
  it refuses with the reach words (T1a) unless the leg is thick enough. MEASURE this first: a square table's X is the main case.
- **D10. Words.** Refusals that say a part leans keep it for a leaning part and say `<Part> sits at an angle` for a swung one,
  chosen in one home. New copy goes to a review entry.

## Measured (by hand; the plan's first step re-measures it in code)

A leg of section `2h`, its axis centred, a rung at plan angle `a` to the face, tenon radius `r`: the socket's mouth stays on
the face while `h·tan a + r / cos a <= h`; today's T1a asks it of the whole rung section (`1/2"` for a 1" rung).

| Leg | a = 0 | 26.6 (48 x 24 table) | 30 (three-legged stool, legs facing out) | 45 (square table) |
|---|---|---|---|---|
| 1-3/4", 5/8" tenon, socket only | fits | 0.787 of 0.875: fits | 0.866: just fits | never |
| 1-3/4", the 1" section (T1a) | fits | 0.997: refused | refused | never |

- **D11 (from it).** For a line not square to the leg, T1a asks the centre line and the SOCKET's circle to lie on the entry
  face, not the whole section: a shoulder overhanging the leg's edge is ordinary, and its gap is already printed. A square
  line keeps T1a as it is. `holeFaults` still judges the bore.
- **45 degrees into a square leg stays refused**, in words that name the corner (the rung would meet the leg on its corner),
  not `doesn't reach that height`. A square table's X needs legs turned 45 degrees in plan: a residue (a swing on an upright part).
- **Open question.** Add stretcher refuses a leg leaning TURNED with a non-zero twist (`stretcherTurnedLeg`, S1), yet a leg
  turned to face its sightline is the best case for a diagonal, and is what a three-legged stool has. Lift S1 for a line that
  is not axis-aligned, or for every line?
