# Browser verification — linked-set width (fu 954, 955)

Spec `docs/superpowers/specs/2026-12-06-sloyd-linked-set-width-design.md`. Run in the user's own Chrome over the MobaXterm tunnel,
the dev server at `localhost:5199` serving the `linked-set-width` working tree, Claude driving claude-in-chrome.
- Dev server only, never production (the deployment rule).
- Projects made are LEFT in place. Never clear the dev profile.
- Each project made with the app's own `+ New project` (0 parts before); the fixture (built in node from the pinned tests'
  `mixedTable` and `frontLegsPairs`, the 2-5/16"|5"|7" and 3"|4" tables) set through the app's store (`replaceDocument` after
  `migrateDocument`, the modules at the URL the app loaded them from); `selectAll`; the panel's Tenon Shop-made, Rows 2,
  Thickness 1/4", Width/Depth/Count Auto, then `Loose tenon the joints`. Joints, faults and widths read back from the store.

**Run 2026-12-06 on `80f29cf4`: rows 1–2 PASS.** No console errors. Projects LEFT in place: `Linked set width 2-5/16|5|7 (fu 954)`,
`Linked set width front legs pairs 3|4 (fu 955)`.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Linked legs, rails front 2-5/16", back 5", sides 7", 1" thick (fu 954's example). | 6 joints (the back's two skipped, as master and production), 0 faults; side rails' tenons 2" (master's; production 1-3/4"), the front's 1-13/16". | PASS: "Loose-tenoned 6 joints in 2 rows", skips `Rail 1 – Back left` / `Back right` (would meet the Rail 0 joints); 6 recognised, 0 faults; Rail 0 1-13/16", Rails 2 and 3 2". |
| 2 | Front legs linked, front/back rails linked, side rails linked, back legs plain; front 3", sides 4", 1" thick (fu 955). | 7 joints (production 4), one skip `Rail 3 – Back right`, 0 faults; every tenon 1-1/8". | PASS: "Loose-tenoned 7 joints in 2 rows. Skipped Rail 3 – Back right: would meet the Rail 2 – Back left joint's mortise."; 7 recognised, 0 faults; Rails 0–3 1-1/8". |

By eye: nothing owed beyond the existing X-ray rows (the spec).
