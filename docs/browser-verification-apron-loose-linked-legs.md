# Browser verification — loose aprons on linked legs (fu 931)

Spec `docs/superpowers/specs/2026-12-02-sloyd-apron-loose-linked-legs-design.md` (§8). The user's own Chrome over the MobaXterm tunnel,
dev server `localhost:5199` (serving the `apron-loose-linked` working tree), Claude driving claude-in-chrome. Setup (the projects, the
selections, the leg raise) through the app's own store (the `?t=…` URLs the page loaded); every joint pick, Add apron and Fit through the
panel's own select and buttons (DOM events). Projects LEFT in place: `Linked loose table (quarter-turned)` (four linked legs turned
0/90/270/180, four loose aprons) and `Linked loose table (unturned)` (four linked legs at turn 0, four loose aprons).

Run 2026-12-02 on branch `apron-loose-linked` (`146590c0`): **4 PASS; row 5 by eye owed to the user**. No console errors.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Quarter-turned linked table: front, back, left, right, Joint `Loose tenon`, one at a time | Every Add succeeds; every leg mortise used; one undo each | PASS: no alert on any Add; each readout `… loose tenons 1/4" × 2" × 1" at each end` (1/2" a side: the union's corner); every leg 2 mortises, 9/16" deep, both paired; 8 joints; 4 undo entries |
| 2 | The link note | The link-mates named | PASS: the front apron's Add notes `Back left got this mortise too, through its link.` and `Back right got this mortise too, through its link.`; the later Adds reuse (no note) |
| 3 | Raise Front right 1/8", Fit the front apron | The stale note; Fit refuses (the shared mortise is also the back apron's); nothing written | PASS: `No longer fits Front left and Front right — Fit the apron again.`; Fit → `Apron, Apron (1) need the linked legs' shared holes in different places.`; no undo entry (the raise undone after) |
| 4 | Unturned linked table: the four aprons | All four; unused mortises on outside faces | PASS: front and back aprons `… 1/4" × 2" × 1-1/4" …` (only the opposite-face union to clear), the sides `… × 1" …`; every leg 4 mortises, 2 unpaired (outside faces); 8 joints |
| 5 | By eye: the unturned table in X-ray (the outside mortises), the quarter-turned table | — | OWED to the user (`Linked loose table (unturned)` open, X-ray on, Front left selected) |

The definition-copy refusal is pinned in the document and store tests (the panel selects a placed assembly, not its legs).
