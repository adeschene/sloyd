# Sloyd — other twist-bit point angles (fu 1082) — design

The user picked it from Claude's list ("1082 bit angles (Recommended)", 2026-12-17). The angle set (90/118/135), the
Bottom labels (§6), the bench words (§7) and the refusal (§5) were APPROVED by the user 2026-12-17 ("Yes, as written",
"Yes"); every other call is Claude's.

## 1. Problem

`coneReach` (`holes.ts`) assumes a 118° twist bit: a pointed blind hole's tip sits `r / tan 59°` past its full-diameter
depth. A 135° split-point bit's cone is shallower (`r / tan 67.5°`, 0.41 r against 0.60 r) and a 90° spotting bit's is
deeper (`r`). The tip depth decides `too-deep` (a point breaking through the back), the bench line's `tip …`, and the
cone drawn in every view. For a 1" bore the 118°/135° difference is 0.09", enough to call a hole clean
that breaks through, or the reverse.

## 2. Stored field (schema 71)

`HoleRow.pointAngle?: 135 | 90`, the twist bit's included point angle in degrees. **Absent is 118°** (every existing
pointed row is unchanged, byte for byte). Present only beside `point: true` (a brad point has no cone; a flat row no point).
One encoding: `118` is never stored.

Loader (`validateHoleRows`): a present `pointAngle` that is not `135` or `90` drops the ROW (malformed, the `point`
rule); a well-formed one on a row whose `point` is not `true` is a STRAY key, dropped, the row kept (the `plug` rule).
A well-formed angle on a pointed row that `pointHonoured` refuses (through, cam-paired, entering an end cut) is KEPT
with its point: it waits, as the point does.

Harm a v70 build would do (the bump's argument): `validateHoleRows` rebuilds each row key by key and drops `pointAngle`
without a word, so every 135° and 90° hole loads as 118°, its tip and its `too-deep` verdict silently change, and the next
autosave erases the angle for good. So a v71 file must be refused by a v70 build. No migration step: absent is 118°.

## 3. Geometry

`coneReach(diameter, angle)` stays the ONE home of the formula: `r / tan(angle / 2)`. `pointReach` passes
`r.pointAngle ?? 118`. Every reader (`holePieces`' cone, the diagram's point, section, X-ray, `too-deep`, the bench
line's tip) already takes `pointReach`, so nothing else changes.

## 4. Same cut, links, copies

`HOLE_FIELDS` gains `pointAngle` (inv 40's table; `tsc` enforces it). `holeRowValues` appends it as key NAME then value
only when present (the tilt pattern: it joins that condition's key list), so a 118° row's array is exactly as before.
Copies and mirrors spread the row. The loader builds the row from explicit spreads, so `pointAngle` needs its own
(a round-trip test guards it).

## 5. Store

`addHoleRows` / `updateHoleRow` refuse a `pointAngle` that is not 135 or 90, or one beside a `point` that is not `true`:
`Only a twist-bit point takes a point angle.` (`POINT_ANGLE_NOT_TWIST`). Exception, as a plug goes with its counterbore:
when the STORED row had an angle and the edit makes the point flat or brad, the angle is cleared, not refused.

## 6. Panel

The Bottom select (shown where a point is used) gains two options; the row writes `point` and `pointAngle` together:

- Flat
- Pointed (twist bit, 118°)  ← the old "Pointed (twist bit)"
- Pointed (split point, 135°)
- Pointed (spotting bit, 90°)
- Brad point

An undefined `pointAngle` (118° or Flat chosen) is dropped by the store (`pointAngled`), so `cleanPoint` is unchanged.

## 7. Words

Bench line and Plans key: `, pointed (tip …)` unchanged at 118°; `, pointed 135° (tip …)` and `, pointed 90° (tip …)`
otherwise.

## 8. Refine and Generate

The design form has no angle (fu 322 before any `DESIGN_SCHEMA` change). **The user's ruling (2026-12-17, "Keep the part
whole"):** a part with a 135° or 90° point is `keptWhole` (`leanKeep.ts` `hasPointAngle`), as a reamed part is: Refine never
sends it, so it never comes back at 118°. Its reason is named: the dialog `135° or 90° points`, the model `has holes with a
135° or 90° bit point` (Claude's words, pending the user's review). Found on the way and closed: a kept REAMED part (fu 449) was
named nothing in the dialog and `has a compound end cut` to the model; it now reads `reamed holes` / `has reamed holes` (a
tapered tenon `tapered tenons` / `has tapered tenons`). `withPoint` still keeps a matched row's angle while the model's point
is twist and drops it otherwise (never a stray), for any path that reaches it.

## 9. Non-goals (residue)

Generate/Refine authoring the angle (fu 322); other angles than 90/118/135; a countersink-style free angle.

## 10. Tests

Loader (malformed drops the row, stray dropped, kept on a refused point), `coneReach`/`pointReach` at each angle,
`too-deep` flipping between 118° and 135° on the same row, `holeRowValues` unchanged for 118°, store refusal and
clearing, `withPoint`, bench text, the panel's select. Mutation-test each.
