# Frame and panel in one action (fu 1223)

**Shipped:** merged in `9d888914` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

A door, a cabinet side or a framed back is laid out as plain parts: two long ones and the rails between them, butted. Making it a real frame and panel today is a groove in each part, a tenon on
each rail end, Mortise to fit for each, and a panel sized by hand. This action does it all, on what fu 759 made possible. Every decision below is Claude's (delegated). No schema change: grooves, tenons,
mortises and the panel are ordinary features and an ordinary part; nothing says they were made together (inv 1).

## 1. When it shows

`panelFrameOf(doc, ids)` (`panelFrames.ts`, THE recogniser of a frame waiting to be joined), over the selected WORLD parts, all of them:

- **F1. Two stiles and two or more rails, and nothing else.** Every selected part is square to the axes (`leans` false). Each rail's two whole ends lie on the two stiles' facing sides (`buttJoints`: `end-edge` or
  `end-face`), the stiles are parallel, and **each rail's WIDTH runs along the stiles** and its thickness across the frame. So shelves between two cabinet sides are no frame (their width runs front to back). Legs are stiles
  too: a stile may be thicker than the rails, and its grooved side may be its width or its thickness face.
- **F2. One opening between each two rails that follow each other along the stiles**, each longer than nothing. A door has one, a two-panel door two.
- Anything else: no section (null), never a refusal: four legs and a rail is not a failed door.

## 2. What it makes

Fields, with defaults (inch / metric):

| Field | Default | |
|---|---|---|
| Panel thickness | 1/4" / 6 mm | the grooves' width and the tenons' thickness too |
| Groove depth | 3/8" / 10 mm | |
| Tenon length | Auto | the lesser of 1-1/2" / 38 mm and the stile less the clearance and 1/4" / 6 mm of wood, down to the grid; refused when that is not 1/4" / 6 mm past the groove |
| Room for the panel | 1/16" / 1.5 mm | left at the bottom of each groove, so the panel is smaller by that on every side |

- **F3. The groove's line is the middle of the thickness every part shares** (the overlap of all their extents across the frame), so thicker legs keep the panel in line with the rails. Each part must keep 1/8" / 3 mm of
  wood each side of it, else refuse, naming the part.
- **F4. Rails:** a groove along each edge that faces an opening, end to end (the tenon's shoulder waste takes its ends, fu 759). A middle rail has two.
- **F5. Tenons:** thickness the groove's. Across the rail's width: on an edge that faces an opening, inset the groove's depth (the panel fills the stile's groove there). On an outer edge, a third of what is left, down to the grid;
  with a HAUNCH to that edge, as long as the groove is deep, when the stile's groove runs out there (F6). A tenon narrower than 1/2" / 12 mm refuses: the rail is too narrow.
- **F6. Stiles:** one groove on the side facing the rails, running out through an end when the outer rail is flush with it. Where the stile runs on past the rail (a leg, or a horn left to trim), the groove STOPS at the tenon's own
  edge, so none shows past the rail, and there is no haunch.
- **F7. Mortises** by `mortiseToFitPlan`, one per tenon, so the depth, through or blind, and every refusal are that planner's.
- **F8. Panels:** one per opening, an ordinary part named `Panel`, its length up the world's vertical when that lies in the frame, else along the stiles; the groove's width thick; reaching into each groove its depth less the room.
  Material the first rail's. Added beside the rails (their container).
- **F9. All or nothing, one undo entry**, the selection kept so the note can be read: `Framed 2 panels: 6 tenons 1-1/2" long, grooves 3/8" deep.`

## 3. Refusals, each before anything is written

In order: a field that is not a length; the room not less than the grooves are deep; parts in different assemblies (the panel would belong to neither); a mirrored assembly (as Add false front); a rail with a tenon already at an end; too thin (F3); the tenon no longer than
the groove is deep, or the stile too narrow for it; the rail too narrow (F5); a groove running into another feature of its part (a groove already there, exactly the one planned, is kept); a cut in a dovetail's or box joint's zone; a mortise meeting another in the stile
(two frames on one leg: shorter tenons); what a planner refuses, verbatim; a fault ADDED to any tenon or mortise of a part; the panel running
into something (`addedOverlaps`).

- **F10. Linked parts.** Two stiles sharing a Shape take one groove between them when the copy stands turned half round or is mirrored (each sees the groove on its inner side), and so do two middle rails.
  A top and a bottom rail never can: no turn puts a rail's upper edge down. When a link would leave a groove or a mortise on the
  wrong side of a copy, or change a part outside the frame, refuse and say to unlink. Judged on the RESULT: every part of the frame has exactly the features planned for it, every tenon seated, and no other part changed but another
  placement of the same assembly.
- **F11. An assembly placed twice** gets its panels in each (one stored part).

The output is asserted against the recognisers: `mortiseJointsOf` seats two joints a rail, and no overlap is new (the tests hold every other design check to none added too).

## 4. Where

`panelFrames.ts` (recogniser and planner), `panelFrameText.ts` (words), `panels/PanelFrame.tsx` (the section `Frame and panel`, above Box joints, being the most particular of them), the store's `framePanel(ids, fields)` (gates, slots, one `edit`).

## 5. Not here

Stub tenons (fu 1224 (f)); a muntin standing between two rails (since made: `2026-12-22-sloyd-muntins-design.md`, fu 1226 (a)); raised panels (since made: `2026-12-22-sloyd-raised-panels-design.md`, fu 1240); a removable or glazed rebate; removing the whole frame (undo, or the rows); mitered frames; Generate.

## 6. Acceptance

The door of fu 759's check, from four plain butted parts, by one click: four joints, no fault, no findings, the panel the opening plus its reach. Two frames on one leg. A two-panel door. A cabinet side: legs 1-1/2" square running past the lower rail.
A frame lying flat, and one turned a quarter. In metric. Inside an assembly placed twice. Linked stiles both ways (turned: made; not turned: refused), linked outer rails refused, linked middle rails made.
