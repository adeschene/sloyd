# A stretcher's shoulders cut to its legs (fu 478)

2026-12-21. The third round of the autonomous backlog run. Rulings are Claude's calls. Branch `fitted-shoulders-478`.

## The problem

A rung's shoulder is square to its axis (inv 58), so against a leaning leg, or on a diagonal rung (fu 475), it touches at one corner
and stands off at the others: 1/4" on the square-set stool, 1/2" on a 1" rung at 25.7°. The readout prints the gap and the
woodworker pares it by eye. The shoulder that closes it is one flat cut: the plane of the leg's face, round the tenon.

## Rulings

- **F1. Stored on the tenon.** `RoundTenon.slopeWidth?` and `slopeThickness?` (SCHEMA 87), two flat numbers so `tenonValues`,
  `tenonsAgree`, copies and signatures carry them with no code of their own: how far the shoulder's length station moves (toward
  the length's max) per inch along the part's own width and thickness, from the section's centre; each finite, non-zero and within ±1.5.
  Absent, never 0, means none. Not derivable: a rung's legs are found from geometry, and its
  geometry cannot depend on another part (inv 1). `length` and `shoulderAt` keep their meaning: the shoulder where the AXIS crosses it.
- **F2. One reader.** `shoulderPlaneAt(b, t, w, th)` in `roundTenons.ts` gives the station at a section point; `shoulderReach(b, t)` is
  how far it strays from the centre station over the section's corners. Nothing else multiplies a slope.
- **F3. Built as bodies.** `bodyTenons` includes a sloped shoulder; `buildBodies` splits at the sloped plane in place of the square
  one. Both pieces stay convex. A tenon without the key takes the paths it takes today, byte for byte (geometry keys too).
- **F4. Faults.** The zone and `too-long` read the shoulder's INNERMOST corner, `cut-reaches-shoulder` its OUTERMOST (a square end's
  face counts here, only for a sloped shoulder). `contactRegions` trims at the innermost corner, as for an oblique rect tenon.
  A pin must clear the shoulder where it crosses it: `pinAt − r` less the slope's rise along the pin's own line within the tenon's radius.
- **F5. Mirrors.** Along the length both slopes negate with the end swap; across the width or thickness that one negates.
- **F6. The planner.** Add stretcher and Fit again take `fitted`. A fitted end's shoulder centre is where the rung's axis leaves the
  leg's entry face, and its slope is that face's plane in the rung's frame. The leg's wood is all behind the plane of one of its
  faces (a leg is a box with cuts), so nothing overlaps even where the rung hangs past the leg's edge: no corner exits and no
  `farthestWithin`. The shoulder is EXACT, not rounded: the overall length still rounds down to the grid and each tenon takes
  its half of what is left. A face square to the rung stores no slope.
- **F7. What is remembered.** A rung with a slope on either end is a fitted rung: Fit again and a typed depth keep it fitted. On legs
  that meet it square no slope is stored, so it is an ordinary rung and reads as one; raked later, it must be asked again.
- **F8. The panel.** Add stretcher gets `Shoulders`: `Square` (the default, as today) or `Cut to the legs`. A found stretcher shows the
  same select; changing it re-fits in one undo entry. The readout for a fitted one says `shoulders cut to the legs` in place of
  the gap, or the gap when it no longer sits on them.
- **F9. The bench.** The tenon's line ends `…, shoulder 3 1/2" from the other end at its middle, sloping 25.7° across the width` (`and 4.0°
  across the thickness`). The part diagram draws the shoulder line sloped in each side view (its near face's line). The Plans sheet's
  tenon key and its silhouettes start at the sloped plane.
- **F10. A linked rung** shares its tenons, so two linked rungs needing different slopes refuse with the linked-disagree sentence.
- **F11. By hand.** The Round tenons row shows the slope in words with `Square the shoulder`; there is no typed slope.
- **F12. Middle (H) rungs** take it too: a rail's face is a plane like a leg's.

## Not in this round

Aprons and rect tenons (their shoulders already follow the end's cut); a coped shoulder against a round leg (fu 477); Generate.

## Harm of an older build (the bump)

An 86 build's `validateTenons` rebuilds a tenon key by key and drops the slope, so a fitted rung's shoulder turns square: it runs into
the leg on one side by half the old gap, and the next autosave erases it. A malformed slope drops the TENON, as the pin group does.
