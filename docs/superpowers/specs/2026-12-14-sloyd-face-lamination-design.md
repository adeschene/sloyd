# Face lamination for a part too thick for every stock (fu 559) — design

Short design (a small change). Date 2026-12-14. Builds on `2026-10-29-sloyd-glue-ups-design.md` (strips, §4) and
`2026-12-14-sloyd-glue-thickness-by-price-design.md` (fu 558, price picks the thickness).

## Intent

In by-the-piece Buying (big-box stock), a part thicker than every listed thickness of its material is refused today:
`Leg (4 × 4 × 30) fits no pine stock — too thick`. A woodworker laminates it: equal layers glued face to face, then the
stack planed to thickness. Buying should say so and buy the layers. Board-foot (rough) Buying already prices a thick part at
its own thickness (fu 271/1027) and is untouched.

**Goals:** derive the lamination in Buying, as strips are derived today; pack and price the layers with everything else.
**Non-goals:** mixed-thickness stacks (the user's choice: equal layers of one thickness); a layer that is itself too wide
(it would need each layer edge-glued first; the part stays refused, with its reason); anything stored; the cut list, Plans,
Labels or the viewport (the glue-ups spec's Option A limit: the document cannot see the shop's stock list).
**Anti-goal:** a part that gets a board today getting anything different.

## Approaches

- **A, equal layers of one thickness (the user's pick).** One thickness, N layers.
- B, mixed thicknesses (e.g. 3-1/2" + 3/4" for a 4" leg): less to plane, a wider search and an odd note. Not taken.

## The design

**When (mirrors glue-ups §3).** A part is a lamination candidate exactly when today's reason is `too thick`, it is not an
edging strip, and it is not a thin piece (spline, key, loose tenon, wedge, peg). End grain is refused before this, as today.

**One plan per thickness `t` listed for the material.** With `L` and `W` the part's grain footprint (`grainFootprint`) and
the project's glue allowances (`doc.stock.glueLength`, `glueWidth`, fu 557):
- each layer is `L + glueLength` long (layers slide in the clamps: trim the ends) and `W + glueWidth` wide (true the edges
  after glue-up), and `t` thick: the stock as bought, never planed alone;
- `N` is the fewest layers (≥ 2) whose stack `N·t` is thick enough for the part (`thickEnough`, whole mm in metric),
  at most `GLUE_MAX_STRIPS` (24);
- `t` qualifies when some size at `t` holds a layer's footprint (`fitsIn`, the existing test: the layer's length along the stock's length, as the grain requires; a layer that fits only turned is refused `too wide`).

**The default.** The thickness whose stack leaves the LEAST to plane off (`N·t − T`, at EPS); a tie goes to the fewer layers
(the thicker). A 4" pine leg: 3 × 1-1/2" (4-1/2", 1/2" off) over 6 × 3/4" (same excess, more layers) and 2 × 3-1/2" (3" off).

**By price (fu 558's rule, reused).** The other qualifying thicknesses go in `others`; when every board in the material's
purchase is priced, an option whose WHOLE purchase is strictly cheaper replaces the default, one part at a time in parts
order. Laminated parts join the same choice loop as glued ones.

**The layers.** Plain solid boards, never stored: id `${part.id}#glue:${k}` (the existing tag, so the layouts number them
with their part through `glueStripPart`), name `${part.name} layer ${k} of ${N}`, `grain: 'length'`, the part's material,
no features. Exact, never rounded (inv 18).

**The notes** (in the part's own place, as strips):
- `Leg (4 × 4 × 30): laminate from 3 layers, 1-1/2 × 4-1/8 × 31 — no pine stock is 4" thick`
- `Leg: plane the 4-1/2" stack to 4"` (only when the stack reads thicker than the part, by `planeText`'s same-reading rule).

**Refusals** (the note keeps today's shape, `fits no pine stock — …`):
- no thickness has a size long enough for a layer: `too thick, and too long to laminate (layers need 1" to trim)`;
- sizes are long enough but none wide enough: `too thick, and too wide to laminate`;
- every qualifying thickness needs more than 24 layers: `too thick, and it would take more than 24 layers to laminate`.

**Rollback.** No schema change; a rollback costs nothing (the part reads `too thick` again).

## Left to the builder

The function's shape (a `laminatePlan` beside `gluePlan`, returning the same `GluePlan` shape so the choice loop takes both,
is the expected one); the test file layout; the identity fixture is expected NOT to change (nothing in it is too thick —
confirm by running it).

## Claude's calls, for checking

1. Layers carry the project's glue allowances in both length and width (the width allowance reread as truing the stack's
   edges).
2. Least excess first, then fewest layers, for the default; price as fu 558.
3. The `#glue:` tag reused for layers.
4. Copy: `laminate from N layers`, `plane the X stack to Y`, and the three refusals above.

## Amended in the build (2026-12-14, the final review)

- **M1, the user's ruling:** a thickness that reads the same as the part counts as fitting, for EVERY part (`thickEnough`,
  imperial; metric already read whole mm). A 1.5001" part (reads 1-1/2") comes from 1-1/2" stock instead of laminating behind a
  note that says no stock is 1-1/2" thick. Rough classes follow (the rough-quarters spec amended).
- **M2:** the `fitsIn` wording above corrected (the code keeps a layer's length along the board, with the grain).

