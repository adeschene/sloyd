# Typed compound miters (fu 470, 280)

**Shipped:** merged in `bb633740` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-22. BUILT. The autonomous backlog run; every ruling Claude's call. No schema change: `AngleCut.across` has been stored since schema 25
and the loader already bounds it.

## The gap

Only Level the ends (and since fu 679 a diagonal apron) writes an end cut sloping both ways. Anyone else saw a compound end's bench line and
a remove button, and could not make one.

## Rulings

- **C1.** A miter row gets a second angle, `Tilt across the <other dimension>`, 0 on a plain miter. Typing one makes the cut compound; typing 0
  makes it the plain miter again, with no `across` key. No new menu entry: a compound miter is a miter with a tilt.
- **C2.** Both angles are the slopes as drawn on the two faces, which is what is stored and what the bench line has always printed.
- **C3.** Those are not both saw settings. The gauge reads the width's slope, but the blade's tilt is square to the cut:
  `tan B = t / sqrt(1 + w^2)` (30 across the width and 20 across the thickness is a 17.5 degree blade). The bench line of every compound miter,
  a levelled leg's too, now ends `(saw: miter 30.0°, blade tilt 17.5°)`, the part lying on its broad face; the Plans key says it shorter.
- **C4.** The long corner is at the end (depth 0 there), as a plain miter's long point is. The stored slope is anchored at the centre of the
  dimension it crosses, so a later resize of that dimension moves the corner off the end. The row says by how much and offers
  `Cut to the long corner`; an angle edit in between keeps the offset.
- **C5.** The two slopes' depths ADD at the short corner; an edit that would pass the length is refused in the plain miter's words, judged by
  `deepestCorner`. The tilt's own bound is the format's, 45 degrees.
- **C6.** On a part off the world axes (leaning, or swung in plan) a compound end stays a line and a remove button, and a plain miter there offers
  no tilt: a planner cut that end to its neighbours. Clear the lean and it is edited like any other.
- **C7.** What reads a compound cut is unchanged: a spline, key, biscuit or dowel at one refuses, Stretch and Add joinery refuse, Refine keeps the
  part as stored (`hasCompoundCut`, inv 59). These were reachable only on levelled legs and are now ordinary; their words name the cut.

## Not done

A compound bevel, chamfer or taper (fu 471). Joints at a compound corner. Typing saw settings instead of slopes. A crown-molding helper.
