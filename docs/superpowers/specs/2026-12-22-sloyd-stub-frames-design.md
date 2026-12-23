# Stub tenons held by the groove alone (fu 1226 (b), fu 1224 (f))

**Shipped:** merged in `321cb417` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

A plywood-panel door is grooved right along its stiles, and the rails' ends are cut to tongues that fill the groove: no mortise. Frame and panel (fu 1223) made mortises only. Every decision is Claude's (the autonomous backlog run).

## 1. The tongue

- **ST0. A plain rectangular tenon may be flush with its part's edge across the WIDTH, on one side or both** (`mayBeFlush`). Until now only a sliding dovetail's tail might. Never one with wedges, a haunch, a pin, round ends or a mitered end, and never across the thickness; no mortise rule changes, so a
  mortise for a flush tenon at a stile's end still breaks out. Measured: watertight, no sliver, the shoulder's line broken where the tongue leaves the edge flush, inches and millimetres, over the rail's own groove or not; every part of 66 metric doors, 40 to 100 mm wide, turned and mirrored. A typed offset that makes it flush is stored as exactly 0 (the loader drops a negative inset).
- **No schema change.** An older build keeps such a tenon, says `check:` beside it and finds the parts overlapping: loud, and nothing lost (fu 759's precedent; glass bumped because it loaded as pine without a word). Rolling back is free.
- The other way, two rabbets an end as a dado stack cuts them, was not taken: four cuts a rail, nothing named, nothing resized as one.

## 2. The frame

- **ST1. `Joints`**: `Mortise and tenon` (as before, the default) or `Stub tenons in the grooves`, with grooves only; rabbets take no notice of it.
- **ST2.** Every tongue is as long as the groove is deep and as thick as it is wide; across the width from the groove's floor on an edge that faces an opening to the part's own edge on one that does not. No haunch, no mortise, no `Tenon length`. Grooves run right along; where a horn or a leg runs on past the outer
  rail, the groove stops at that rail's outer edge. Muntins and middle rails likewise. A stile left less than 1/4" / 6 mm behind its groove refuses. Grooved frames with mortises are made to the byte as before.
- **ST3. `stubTenonsOf`** (`stubTenons.ts`) is THE recogniser, never stored: a fault-free plain tenon wholly in one plain cut of another part, its cheeks within 1/64" of two walls, the shoulders on the face past both. Read by the planner's own last check and by the Plans' key (`Stub tenon …, in a groove`, when both parts are keyed).
  The overlap check, what holds a part, and the explode need nothing: the groove is air already, a stub door had no finding, and `housings.ts` gives the same directions as a mortised one (measured).
- **ST4.** Said: `Framed 1 panel: 4 stub tenons 3/8" long, grooves 3/8" deep.`

## Not here

Stubs longer than the groove; a stub frame turned into a mortised one in place; Generate and Refine making them.

## Acceptance

A door; muntins both sides of a narrow middle rail; a horn; legs running past; lying flat; metric; two frames on one leg; linked stiles (a mirrored pair and one turned half round made, the same way round refused); an assembly placed twice; saved and opened again; the refusals; `Mortise to fit` on a finished stub.
