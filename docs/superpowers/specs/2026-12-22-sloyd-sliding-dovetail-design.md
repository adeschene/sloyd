# Sliding dovetails (fu 500, one part of it): design

**Shipped:** merged in `f2244da3` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-22, the autonomous backlog run. Every ruling is Claude's call; the advisor reviewed the storage choice (S1).

An END of one part joined into the FACE of another by a tail that widens toward its tip, slid along a socket with undercut walls: a shelf into a case side, a
drawer divider into a leg. v1: both parts level and square to each other, both walls sloped alike, the socket open at one end at least.
Left out (they stay open in fu 500): a tapered (easier to assemble) tail, a one-sided tail, breadboard ends (an EDGE of a panel), a leaning part, a mitered end.

## S1 Storage: a slope on two existing features (SCHEMA 90)

- **Socket:** `Cut.undercut?: number`, inches of undercut per inch of depth, on BOTH walls either side of the cut's position axis; finite, > 0, at most 1.
  `width` stays the MOUTH; the floor is `width + 2 · undercut · depth` wide.
- **Tail:** `RectTenon.flare?: number`, the same slope, on both THICKNESS faces. `thickness` is the TIP, its widest, so `sectionOf` stays a true bounding box;
  the neck at the shoulder is `thickness − 2 · flare · length`.
- Both are symmetric, so every mirror, turn, link and re-key holds with no new rule. Not a `Mortise` (inv 67 forbids its main piece leaving through an edge), not a
  new collection (each of `rectTenons`' ~35 readers over again).
- Loader: an `undercut` or `flare` that is not such a number DROPS THE ENTRY (dropping the key alone would quietly turn the joint into a plain dado and tenon). No step.
- The bump's own harm: an 89 build rebuilds both entries field by field and drops the slopes, silently; the socket comes back a plain dado and the tail a square
  tenon as thick as its tip, wider than that dado: the parts collide, and the next autosave erases the joint.

## S2 Geometry

- `pocketCells` removes the mouth-wide box, as ever; `boardBodies` also subtracts one wedge each side (`undercutPieces`, `cuts.ts`): convex bodies, exact.
- A flared tenon's two thickness planes lean by the slope (`rectSectionPlanes`); its corners at the shoulder are the NECK's.
- A socketed part draws through `bodyMesh` and `bodyEdges` and is `realBodied`: tail and socket partition the wood, so overlap needs no exemption (inv 38).
- Inside a wedge is air for the snap probe; the socket's floor corners are the undercut ones.

## S3 Faults

- Tenon: `size` lets a FLARED tenon's WIDTH insets reach 0 (a shelf's tail runs its full width); the thickness shoulders stay strictly positive. A new kind `flare`:
  the neck not positive, or wedges, a haunch, round ends, a pin or a mitered end with it.
- Everything that judges what a cut RUNS INTO reads `reachedRegion` (the floor-wide box: conservative, never under-reported); everything that SHOWS or measures one reads
  `clippedRegion` (the mouth).
- `socketFaults` (`slidingJoints.ts`): `size` (the floor runs past the part), `closed` (no open end: the tail could never slide in), `meets` (another feature, judged only
  over the tail's stretch of the run, so a socket may run out into a back rabbet; an edging band is no obstacle). A faulted
  socket is still cut (a cut always is); it holds nothing.

## S4 The recogniser: `slidingJoints`

A built flared tenon of `a` and a fault-free undercut cut of `b`, both level: the tenon's axis into the face, its shoulder plane on the face; slopes equal (1e-9); neck = mouth (1e-6),
and standing on it (`TOUCH`); the tail's width along the cut's run and inside it (`TOUCH`); length ≤ depth. A flared tenon never seats in a `Mortise` and Mortise
to fit, Fit again and a drawbore pin are not offered on one.

## S5 The planner: `slidingDovetailPlan` (Sliding dovetail the joints)

On two or more parts selected: every END on a broad FACE `buttJoints` finds. The part grows by the tail (`growForTenon`: the shoulder stays put), the other gets the socket.

- **Angle:** 14° (the usual router bit), or 7°, 8°, 10°. **Depth:** Auto a third of the socketed part's thickness, on the 1/16" grid (whole mm), at least 1/8" (3 mm). **Tail:** the tip
  as thick as the part less 1/16" (1.5 mm) each side.
- **Socket:** right through the face along the run, or **stopped** at one end: the tail is cut back there by the typed amount, the socket ending with it.
- Refused with its sentence: a joint already made; a neck under 1/8" (3 mm); a tail or socket fault; a linked copy left with a tail in no socket, or a new socket with no
  tail (select its neighbours too, or unlink it). ALL OR NOTHING, one undo entry; the output is ASSERTED against `slidingJoints`.
- Past the tail a right-through socket may run out into a rabbet or an edging band, never through a hole, mortise, curve or another joint (refused).
- **Remove** takes tail and socket together, and the part shrinks back; a linked copy's joints go with it, followed to a fixed point (fu 504's rule).

Modules: the recogniser `slidingJoints.ts`, the planner `slidingDovetails.ts` (apart, so the checks can read the first), the words `slidingDovetailText.ts`.

## S6 What prints

Cut list: `1/2" sliding dovetail socket, 1/4" deep, sides undercut 14° — …`, and for the tail its neck, tip, length and angle. Properties (amended while building):
BOTH halves are read-only, each row its one line, `SLIDING_HALF_LOCKED`, which other parts its Remove changes, and Remove, which takes the WHOLE joint (`removeSlidingHalf`;
as a dovetail's, fu 504), or that half alone when nothing is in it; the store's `updateCut` and `updateRectTenon` refuse them. The part diagram opens the
edge view for a tail and draws its slope.

## S7 Who leaves it alone

A part with an undercut cut is kept whole by Refine (`keptWhole`; the design form has no word for it) and left alone by Joinery (`jointed`), as a mortised part is. A finger set never claims
an undercut cut; `storedAsShape` and `refaceFromEnd` never re-write one, and a Stretch across its width or depth is refused. Refine's gate and Repair
set sockets aside before reading joints back (`claimedCutIds`, as finger sets), so a project cut only by them is not "joined", and refuse when the read-back resized a part under one.

## S8 The exploded view

The joint comes apart along the socket's RUN, out of its open end, never along the tail (it is locked): `jointDirections` reads `slidingJoints` before the housings.
