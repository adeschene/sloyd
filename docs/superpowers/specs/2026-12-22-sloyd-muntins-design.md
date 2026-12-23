# Muntins in Frame and panel (fu 1226 (a))

**Shipped:** merged in `d1c49afc` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

A four-panel door has a centre upright between its rails. Frame and panel (fu 1223, spec `2026-12-22-sloyd-frame-and-panel-design.md`, F1 to F11) refuses to show for one: a part that butts two rails is neither stile nor rail.
Every decision is Claude's (delegated). No schema change.
**N1 and N7 widened by `2026-12-22-sloyd-cross-pieces-design.md` (CP1, CP4, CP5, fu 1230 (b)):** a muntin may stand on any two parts of the frame that cross it, and level ones have a length of their own.

## 1. What is a frame now

- **N1. A muntin** is a selected part whose two whole ends lie on two rails that FOLLOW each other along the stiles, its length along the stiles, its width along the rails and its thickness across the frame. Any number between any two rails; those
  between two other rails need not line up with them.
- **N2.** The stiles are the two parts butting nothing with an end; the rails are the parts with an end on each of the two; everything else must be a muntin. Still null, never a refusal, for anything else (a part between a muntin and a stile, a
  muntin on a stile, a muntin past a rail).
- **N3.** Two muntins between the same rails, or a muntin and a stile, must leave more than nothing between them (F2's rule, the other way).
- **N4. Openings:** between each two rails that follow each other, one more than the muntins there.

## 2. What it makes

- **N5. Muntins are grooved** along both edges, end to end, on the frame's line (F3, which they join: their thickness is in the shared middle, and each must keep its wood beside the groove). The rails' grooves run past them as they do now.
- **N6. Their tenons** go into the rails: the middle rail's (F5): the groove's thickness, inset by the groove's depth on both edges, no haunch. Under 1/2" / 12 mm wide refuses, as a rail.
- **N7. Their length is their own, always Auto** (the `Tenon length` field is the rails'): never longer than the rails' tenons, and in each rail no longer than its ROOM there: from its edge to the far edge, or to the FLOOR OF THE GROOVE in a middle
  rail's far edge (on the same line, so a mortise would break into it), less the clearance and 1/4" / 6 mm of wood. Where another muntin's tenon comes into the same rail from its other edge and the two mortises are less than 1/4" / 6 mm apart along it, at
  most half of what the rail has left with 1/4" / 6 mm between them, less the clearance. One length for all of them, the shortest. When a rail's room is not 1/4" / 6 mm past the groove, refuse naming the rail; a short length TYPED for the rails binds the
  muntins too and refuses only as F5 (longer than the groove).
- **N8. Mortises** by `mortiseToFitPlan`, as F7. A panel in every opening, from the bottom up and in each row along the rails.
- **N9. Said:** `2 stiles, 3 rails, 2 muntins, 4 openings`; `Framed 4 panels: 6 tenons 1-1/2" long and 4 in the muntins 1-3/16" long, grooves 3/8" deep.` (one length when they are the same). Without a muntin every word is as it was.
- **N10. Linked muntins** share their grooves and tenons. Linked middle rails now differ by where muntins stand, so F10's result is judged on the mortises too: each member ends with exactly the mortises it had and one more for each joint planned into it that had none there already (a joint seated in a mortise the part had cuts none), else it is
  linked to a part the frame cuts differently (the same muntins in each row: made; in one row only, or at other places: refused).

## 3. Not here

Muntins crossing (a glazed grid, halved together); a muntin through a rail; a rail butted to a muntin; a typed length for the muntins' tenons.

## 4. Acceptance

A four-panel door by one click: 2 stiles, 3 rails, 2 muntins, lined up and not; three muntins in one row; the middle rail too narrow for both; metric; turned; flat; linked muntins; an assembly; no finding the plain parts did not have. The frame without
muntins gives the same document as before, to the byte.
