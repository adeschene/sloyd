# Sloyd — pinned box joints (fu 490, narrowed) — design

Date: 2026-12-20. Follow-up: 490 ("A dowelled or pinned box joint, and a box joint at an angle"). Picked by Claude under the
user's "choose a feature-sized task or a set of related follow-ups … use your best judgement when it comes to questions, and build
it". Every decision below is **Claude's call**, with its reason. No schema change.

## 1. What is measured today (HEAD `241c3fc1`)

A drawer box-jointed by the planner (four 1/2" parts, 1/2" fingers), then a 1/4" through bore drilled on Front and on Side left
along the corner's J (the drawer's height) at the centre of the T×T overlap (probe, branch `pinned-box-490`):

- `holeFaults` reports **off-flat** on BOTH bores: each runs through its own part's notches (air in the part, wood of the partner).
- Nothing pairs them (`dowelRow` excludes a through row), so no hardware count and **no peg in the cut list**: the pin is not bought.
- `checkDesign` and the corner pairing (`fingerCorners`) are unaffected.

So a woodworker can draw the pin today but is told it is faulted and is never told to make it.

## 2. Scope (v1)

In: ONE pin per paired box-joint corner (`fingerCorners`), a round pin driven along the corner's J through every finger of both
parts, at the centre of the T×T overlap; Pin the corners in the Box joints section; the bores judged as the joint is; a peg per
pinned corner in the cut list's Pegs block (and so in Buying).

Out (residue, a new follow-up): a box joint at an angle (a splayed box: 490's other half, needs compound corners); pins on an
UNEVEN corner (§4 D6); a picked pin wood (a schema bump, as fu 1067); blind pins (stopped short of a face); two or more pins per
corner; pins through dovetails; a Remove pins button (a pin's rows are deleted under Holes, as any row).

## 3. Storage (D1)

**D1. A pin is two ordinary hole rows, one per part, recognised by shape; nothing new is stored.** Each part carries a single
square, headless, untapered THROUGH row on its finger set's J face, centred in the set's zone. Reason: inv 61's own precedent (a box
joint is ordinary cuts), inv 55 (never store a count), and no schema bump (rollback free). An earlier build shows the two bores
with an off-flat fault and lists no peg; nothing is refused or lost.

## 4. Decisions

**D2. The pin bore's ONE part-local predicate, `boxPinSet(board, row)` (`boxPins.ts`).** A row is a box-pin bore at finger set
S of its part when: `count` 1; `depth: 'through'`; no head, taper, tilt, point or exit head; `face` is S's J (the one dimension
that is neither S's `dim` nor `thickness`); S has no `span` (D6); and the bore's disc lies inside S's zone by its radius on
S's `dim` (`[end − depth, end]`) and inside the thickness. Reason: the bore is the joint's only where it crosses nothing but the
set's own notches; a bore half outside the zone is an ordinary bore.

**D3. `holeFaults` judges a box-pin bore's off-flat against the stock with that set's OWN notches filled.** Every other check
(breaks-out, meets-hole, meets-mortise, the other cuts: a drawer-bottom groove the pin runs into still faults) is unchanged. It is
part-local (no partner): an orphaned set is already reported (`boxJointOrphans`). Reason: in the glued joint the partner's
fingers fill exactly those notches (`confirms`: depth = the partner's thickness, opposite phase). `holeInStock` is NOT changed:
it decides the DRAWN wall, and the bore's wall in its own notch is air (the partner's bore draws the wall there), so it stays
clipped to the part's bodies.

**D3a. A box-pin bore at a set is that set's JOINT, never an overlap of its zone** (`pinOfZone`). *Amended (build), found by the
browser check:* the Cuts section's kept-overlap note ("A hole reaches the box joints at the length min end") named the pin, and the
store's `holesZoneRefusal` would refuse editing the pin's row under Holes (or drawing one by hand). `zoneHits` (the notes and the
planner's kept set), the corner planner's hole test (read on the STORED part, so Box joint the corners again keeps a pin) and
`holesZoneRefusal` (finger zones only) skip a box-pin bore at the zone's own set; a stray bore in the zone is judged as before.

**D4. The pinned corner's ONE recogniser, `boxPinnedCorners(boards)` (`boxPins.ts`), over world parts.** For each
`fingerCorners` corner, the first box-pin bore of each end's part at that end's printed set, such that the two are coaxial
(`boreAlongAxis`, the one coaxial test) and of one diameter (1e-9). Not pinned: one side only, or two bores off each other's
axis. Inv 61's prohibitions hold: no misfit is decided here and nothing becomes a check kind.

**D5. A pinned corner gives ONE peg (`pegs.ts`, the one home of a peg's blank).** Length: the corner's J run (the set's whole J,
both parts' are equal by `confirms`) plus `PEG_DRIVE`, rounded UP to the grid, as every peg; section `d + PEG_OVER`; wood: the
corner's first part's (`ends[0]`, document order). Pegs follow rect and round pegs. The Pegs block's gate widens to "a part
carries a pin" (rect, round, or a box-pin bore). Reason: a box pin is driven and trimmed exactly as a drawbore peg; the Pegs row's
words ("drive through a … dowel plate, point one end") are true of it. Which part's wood: a stable, visible rule; a picked wood is
residue (schema).

**D6. An uneven corner (a set with a `span`) is refused.** The taller part's bore would run through its plain wood past the
shared span, and the pin's length is no longer one number. Reason: narrow v1.

**D7. Pin the corners (Box joints section, `boxPinPlan`).** Field: Pin diameter, default `defaultPinDiameter(thinner, units)`:
a third of the thinner part rounded DOWN to the drag grid (1/16", 1 mm), never under 1/8" (3 mm) — 1/2" stock takes 1/8",
3/4" takes 1/4". The corners pinned are the `fingerCorners` whose BOTH parts are selected. Each part gets, per corner, one row:
`face` J, `from 'min'`, through, `along` the set's `dim` at the zone's centre, `across` the thickness at its centre. A
box-pin bore already at that set is REPLACED (Pin again changes the size), keeping its id; a new row's id is `pin-<dim>-<end>`
(made unique), deterministic so linked users agree. Written through `writeBackParts` (`writeCorners`), as box joints are.

Refusals, before any mutation, in this order:
1. no paired box-joint corner among the selection: `BOX_PIN_NO_CORNER`;
2. a diameter not a positive number: `BOX_PIN_POSITIVE`;
3. an uneven corner (D6): its sentence names both parts;
4. a diameter over half the thinner part's thickness (the walls each side would be under a quarter of it): names both parts and the
   largest pin that fits;
5. a written bore that would fault (`holeFaults` non-empty, judged on the planned part: a groove, a hole, an edge in the way):
   names the part;
6. after the write, every pinned corner must read pinned (`boxPinnedCorners`), else refused (a link the write-back would split).

On success one note per corner: `Pinned <A> and <B> with a <d> pin.`

**D8. Words.** `boxPinText.ts` (imports `units`: it prints lengths). Owed: the user's copy review.

## 5. Tests and checks

Unit: `boxPinSet` (each clause mutated), the off-flat exemption (own notches only; a groove still faults; mutation: drop the
filter → off-flat back), `boxPinnedCorners` (one side, off-axis, other diameter), pegs (count, length, wood, gate), the planner
(each refusal, replace on Pin again, linked Front/Back stay one Shape, a re-plan of the box joints keeps the pins).
Browser (dev server, the user's Chrome): pin a drawer, see the bores, no fault, the Pegs row, Pin again, undo.
