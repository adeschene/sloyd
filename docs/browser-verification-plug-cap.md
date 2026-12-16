# Browser verification — a plug's section cap in its own wood (fu 1100 (a))

Branch `plug-cap-1100a` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel,
Claude driving claude-in-chrome. Store and document modules read through the page's own module URLs. No paid calls. Test project
LEFT in place on dev; the dev profile was not cleared. Run 2026-12-16 on `e2a4e9b3` (rows 1–4) and `8dbf6d05` (row 5, after the cache fix): ALL 5 PASS by Claude; the colour is for the
user's eye.

## Setup

A new project `fu 1100a plug cap check` (built through `replaceDocument` after `+ New project`):
- **Shelf**: 24 × 5-1/2 × 3/4, Maple, flat. Two plugged counterbored rows of 3 (3/16" through, 3/8" × 3/8" head, 2" pitch,
  2-3/4" in): at 4" with `plugMaterial` Walnut, at 16" unpicked (the part's own wood).
- **Rail**: 24 × 5-1/2 × 1-1/2, Oak, at z = 8. A row of 2 (3/8" through, 7/8" × 3/8" head, 7/8" × 1/2" far counterbore), both
  ends plugged, `plugMaterial` Cherry.
- **Leaning leg**: 28 × 1-1/2 × 1-1/2, Maple, upright, leaned 1:12 × 1:8, one plugged counterbored hole at 20", Walnut.

Every hole `holeInStock` (read in the page). `sectionCaps` in the page: the shelf at a side cut x = 4 carries one `walnut` group,
the rail at x = 4 (between its holes) no `plugs` key.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Shelf, Front section at z = 2-3/4" (through all six holes), orthographic | the three walnut plugs dark over the bore; the three own-wood plugs the part's cap colour, only the bore cut | PASS. Three dark walnut squares on the left, the bore below each; on the right the cap is uniform over the plugs, the bore alone showing |
| 2 | Rail, Front section at z = 10-3/4" | cherry at both ends of each bore, the bore cut between | PASS. Two cherry blocks (the 3/8" mouth plug, the 1/2" far plug) with the bore between |
| 3 | Leaning leg, Top section at y = 20-1/4" (the leaning path) | the plug in walnut at the face, the bore running in | PASS. A walnut square at the leg's face, the bore's slot behind it, on the leaned cap |
| 4 | Faded: X-ray on, the Shelf selected, Front section at z = 10-3/4" (the Rail faded) | the Rail's cap one faded colour, no cherry | PASS. Uniform faded cap, the bore showing, no plug colour |
| 5 | The Shelf's Material select switched Maple → Walnut with the row-1 section on, then undone (the cap cache's material key, `capKey`) | Walnut: the cap one colour, no plug group; after undo the walnut plugs return | PASS. Walnut: a uniform dark cap, only the six bores; undo: the three walnut plugs back over maple |

| 6 | After the user's eye ("no way to see the same-colour plugs"): `plugLines`. Shelf, Front view, Front section at z = 2-3/4" | a thin line round each of the six plugs, the three own-wood ones included | PASS. The three maple plugs on the right each outlined on the uniform cap; the walnut ones outlined too (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797406517673-8.png`) |

| 7 | fu 1100 (h): the same project's Plans, Section A–A (Front cut 2-3/4") | a rectangle round each of the six plugs on the shelf's hatched cut, the hatch running through, the bore below each | PASS. In the page: one `path.plans-plug-line` (all six plugs). By eye on an enlarged copy of the figure (removed after): the three walnut plugs (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797408648129-10.png`) and the three maple ones (`…-1797408656335-11.png`) each outlined at the counterbore, under the heavy cap outline |

X-ray was turned off after row 4; row 5's section is left on for the user's look; row 6's too. Test project left in place on dev.

| 8 | fu 1100 (j), branch `plug-hatch-1100j` (`d10190de`), on a duplicate `fu 1100a plug cap check copy` (the section is view state: Front, 2-3/4" set again): Plans, Section A–A | each plug hatched as its own piece, at the other angle to the shelf's, over paper, under the glue line and cap outline | PASS. In the page: `plans-cap-ground ×2 · plans-cap#0 ×2 · plans-plug-ground · plans-cap plans-plug#1 · plan-visible · plans-plug-line · plans-cap-outline ×2` (one plug path for all six plugs). By eye on an enlarged copy of the figure (removed after): the shelf at 45°, the plugs at 135°, no shelf line inside a plug (the plug ground filled red for a moment: it covers each counterbore whole) (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797459772899-30.jpg`, `…-1797459777337-31.png`). The look on the page is the user's eye |
