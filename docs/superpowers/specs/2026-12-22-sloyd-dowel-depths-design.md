# Each dowel its own depth (fu 819)

**Shipped:** merged in `162b379e` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Amends `2026-11-04-sloyd-dowelled-miters-design.md` (C5, one depth per corner). Claude's calls, in the autonomous run; copy and
look review fu 1219.

**Why.** On a frame miter the bit runs toward the outer edge, so the dowel nearest the long point has the least wood. One depth per
corner makes every dowel as short as that one: on a 2 1/2" frame 9/16" a side, where the inner dowel has room for the full 1".

**What.** Dowel the miters gains **Depths**: `Auto` / `All the same` / `Each as deep as fits`.

- **D1. Positions do not change.** Count, spacing, the row's place across the wood, and the switch to a packed row are decided as
  before (the packed row is packed because its shallowest dowel is too shallow, and that is the same dowel here).
- **D2. Each dowel's depth** is its own least limit over BOTH parts (`depthLimit`, §7.3's closed form), rounded down to the grid, at
  most the 1" (25 mm) cap. Both halves of one dowel stay equal: ratios match (the finder), so the two parts offer the same room but
  for other cuts, and a dowel centred on its joint is what the shop expects. A different depth in each part stays unbuilt.
- **D3. A typed Depth is the most any dowel may have**, and lifts the cap. A dowel that reaches neither its diameter nor the typed
  depth refuses with today's `too thin` sentence.
- **D4. Nothing new is stored.** A hole row has always had its own depth, so there is no schema change and rolling back is free. An
  older build reads such a corner as the same joint (`dowelJoints` compares diameters and lines, never depths).
- **D5. Dowel again** on Auto keeps the corner's way, read off its rows: depths that differ are fitted again with the deepest as the
  most any may have (an unchanged corner comes back the same). `All the same` takes the least, which fits them all. `Each`
  asked for keeps no depth: every dowel is fitted afresh (so a corner held to a typed most is let go; type it again to hold it).
- **D6. The note** gives the shortest and longest dowel: `1/4" × 1 1/8" to 2"`. Each hole row lists its own depth, as before.

**If wrong:** a row typed by hand to a depth of its own is re-fitted by Dowel again (before, every dowel took the first row's depth).

**Not built:** a depth typed per dowel (its hole row takes one, in both parts by hand), a different depth in each part, aprons'
dowels (their two depths are already typed apart).
