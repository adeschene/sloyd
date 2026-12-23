# Placed dimensions 2: the view, and straight dimensions (fu 615, 617), with a hole note (fu 820)

**Shipped:** merged in `fa005049` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Decisions are Claude's, under the autonomous backlog run (the user, 2026-12-21); copy and look review fu 1203. Schema **88**.

- **P1. Stored.** A placed dimension may carry `view` (`front` | `side` | `top`), and its `axis` may be `aligned`. Absent `view` = the default, never written.
  The bump: an 87 build drops an aligned dimension for its unknown axis and rebuilds the rest without `view`, silently, and its autosave erases both. On load a
  `view` that is not one drops the key alone; an unknown axis still drops the entry.
- **P2. Which views** (`dimensionViews`, the ONE decider). X: Front or Plan. Y: Front or Side. Z: Side or Plan. The first is the default, as before. An aligned one:
  those it is parallel to (1e-6"), so it always prints at its true length. A stored view it cannot print in is ignored (`printView`), never repaired: a part turned
  and turned back keeps the pick.
- **P3. Where.** Three new bands: rows under the plan, a column right of the plan (over the side view, in the empty quarter), a column right of the side view. The
  same packing, running lines, off-piece paper and notes as the old three. The layout reserves them; a sheet without them is byte for byte the same (150 random
  sheets of X, Y and Z dimensions rendered on the old build and this one: all equal).
- **P4. Straight.** An aligned dimension along or up the paper takes a row. A slanted one is drawn beside its two points, 24 units off, on the side away from the
  drawing's middle, its label along it and never upside down. One that slants out of all three views is not drawn, and the sheet says so with its length.
- **P5. Keeping one.** Shift+D in the Tape tool, both handlers. With an axis locked it refuses (the readout shows another number). D alone is unchanged, and its
  refusal now names Shift+D; so does the hint when D would refuse.
- **P6. Picking the view.** The selected row of the Dimensions list has a small select when more than one view is possible. One undo entry.
- **P7. Turns.** An aligned dimension has no axis to turn (`turnDimensions` skips it).
- **P8 (fu 820).** The Holes line already gives a tilted entering bore's place on the cut (fu 824, 829). Its Depth, First at and In from fields show the stored
  numbers, traced back to the square end: one note says so (`tracedBackNote`).

Not built: dragging rows or offsets (fu 616), angle, radius and diameter dimensions, assembly and ISO figures (fu 1204).

Tests: `placedDims.views.test.ts`, `PlansSheet.dimViews.test.tsx` (with a seeded sweep of 160 sheets, off-piece ends and very long pieces included: page width, labels on the paper and off each other), the store,
list, readout, App and viewport files. Mutants: three survive and are margins, not rules: the plan–front gap's share with the plan's rows, how far down a plan-column
label may start, and the plan rows' extra reach. Each only matters for a label wider than about 80 units; the sweep has no case where it shows, and no test covers it.
