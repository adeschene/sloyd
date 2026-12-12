# Add false front (fu 641) — design

Status: APPROVED by the user 2026-12-12 ("yes, approved — go ahead"). The user picked fu 641 and ruled the sizing: **from the drawer box**, with
Claude's pick of separate overlaps for the sides and for the top and bottom ("from the box, go with your pick").

## Why

An overlay drawer is a plain box with a separate false front screwed over its front. Sloyd can already model this by hand
(fu 516's overlay half: the false front broad face to broad face on the box front checks clean, held by inv 39 (c), and lists
as its own cut-list row). Doing it by hand means working out the size, the posture and the position, and adding the screws one
field at a time. The action does that in one click, the way Add apron does for an apron.

## Goals

- Select a drawer box's front and get a **False front** section in Properties. **Add false front** adds an ordinary part over
  the front's outside face, sized to the front plus the overlaps, in one undo entry, and selects it.
- Optionally (on by default) **screw it on**: four clearance holes through the box front from the inside, linked to a
  `Screw` hardware type, so Buying counts four screws.

## Non-goals

- Sizing from the cabinet opening (the user ruled box; a later round if missed).
- Pilot holes in the false front, screw length, pulls (a pull is its own hardware, added as today).
- Anything stored new: no schema change. The false front is an ordinary part; the holes are ordinary hole rows; the screw
  count is a link (inv 55: never stored as a product).

## Anti-goals

- Never guess the outside face. When it cannot be told, refuse and say why.
- Never add a part that overlaps something (`addedOverlaps`, as Add apron).

## The design

**When the section shows.** Exactly one part is selected. It stands (its broad faces are vertical) and is square to the axes
(no lean, no tilt). Its outside is decidable: every other part that touches or overlaps it lies on one side of its thickness and
none on the other (the box's sides and bottom are on the inside). Otherwise the section renders nothing, like Splined miters, so
an ordinary single part shows no new section. *Builder's call:* the touching test reads world bounds (`partBounds`) with
`TOUCH`, in a new pure `src/document/falseFront.ts`, the ONE planner.

**Fields** (lengths through `units/length.ts`, in the project's units):
- `Side overlap` (drafted `Overlap at the sides`; fu 1051): default 1/2". Added to each end of the front's horizontal extent.
- `Top/bottom overlap` (drafted `Overlap at top and bottom`, which wrapped; fu 1051): default 1/2". Added above and below.
- `Thickness`: default 3/4".
- `Screw it on (4 screws)`: checkbox, default on.

Zero overlaps are allowed (a flush false front); negatives are not.

**The part.** Name `False front` (`uniqueName` among siblings), in the same container as the box front. Material: the box
front's. Grain runs along the horizontal. It sits broad face to broad face on the outside face: its min corner (inv 2) is the
front's outside-face rectangle grown by the overlaps, at zero gap.

**The screws.** Two hole rows on the box front, entering from the inside face, `depth: 'through'`, diameter 3/16". Each row
runs along the front's horizontal axis: 2 holes, the first 1-1/2" from one end and the second 1-1/2" from the other. One row is
1-1/4" up from the bottom edge and the other 1-1/4" down from the top. That clears a half-blind socket and a bottom groove on an
ordinary box. Each row links to the project's hardware type named `Screw` (one per hole). If there is no such type, one is
created from the existing preset (`Screw`, pack of 100). If the front is too small for the layout (under 3" long or 2-1/2"
high), or `holeFaults` faults a row, the screws are refused with that reason and the false front is not added. The user can
untick the box and add the part alone.

**Refusals** (shown in the section, Add off): the overlap fields not lengths, or negative; thickness not positive; the new part
would overlap a part (naming it, as Add apron); the screw refusals above. One undo entry for the part, the holes and any new
hardware type, through `treeEdit.ts` (inv 46).

**Copy** (a copy-review follow-up on build): the section `False front`, the fields above, the button `Add false front`, and
the refusals as drafted in the plan.

## What's left to the builder

The exact refusal sentences; the readout after adding (as `ApronReadout`: the size added); where the section sits in Properties
(after Splined miters).

## Rollback

No schema change: no cost. An older build reads the part and holes as ordinary ones.

## Amended (build), 2026-12-12

- **The floor (fu 1052e, Claude's call, delegated by the user).** The bottom overlap stops at the floor (world y 0), trimmed
  by the lowest placement. A box front already below the floor refuses.
- **Kept (fu 1052a, b, Claude's calls).** The section stays collapsed on every outer panel, and overlaps are still refused.

- **Sized from the box outline.** Across, the front and the parts at its ENDS (each narrower than half the front's width, so a
  cabinet bottom, a drawer bottom or a rail never counts: final review C1); up and down, the front's own; then the overlaps.
  The section needs at least one such end part, so a false front just added shows none. The spec had said "the front plus the overlaps". The user ruled "from the box", and a front set between its sides
  would otherwise come out two side-thicknesses narrower than the box.
- **Collapsed section.** No shape test can tell a drawer front from a drawer or cabinet side: any outer panel of a box is
  touched on one face only. So the section shows on every such panel, collapsed to one line (`False front ▸`). This replaces
  "an ordinary single part shows no new section".
- **Countersunk screws.** The holes use the existing Countersunk screw preset's sizes: 3/16" with a 3/8" countersink at 82°,
  or 4.5 mm / 9 mm / 90° in a metric project. The heads sit flush inside the drawer.
- **Overlaps are refused, not noted.** This follows the anti-goal. Add apron does the opposite: it adds, then notes the
  overlap (fu 704). The two disagree, and that is raised with the user.
