# Browser verification: angle dimensions (fu 1204)

2026-12-22, dev server, the user's Chrome (real GPU), Claude driving. Dev project `Angle dimensions (1204)` (left in place): a tapered leg, a mitered rail, a
splayed leg.

1. Tape, click the leg's foot corner, hover the taper's top, A: the side is drawn dashed; hover the foot's far corner: the box reads `One side marked · A keeps the
   angle, 92.9°` (90° + atan 1/20); A keeps it. Real mouse and keys. PASS
2. The list: `Angle 92.9° Leg` and five more; the miter reads 60.3° and 119.7°. PASS
3. Viewport: arcs, dashed sides, labels; from far off a label covers its arc, closer it does not. A click on a label selects its angle. PASS
4. Plans: the leg's angle in Front, the rail's four in the plan, two at one corner one outside the other; the splayed leg's 90° is named in the notes, not drawn. PASS
5. A shown angle edited: the rail's length takes 60.3° to 81.9°, 119.7° and 23.6°, then undo: the whole arc each time, side to side. (The review before the merge asked for
   this: arcs first had a chord count that followed the angle, which a drawn line cannot take; every arc now has 36.) PASS
6. Console: no errors. PASS

The angles after the first were kept through the store, not by hand.
