# Browser check — Refine reads a stopped-dado bottom after the corners (fu 986)

Dev server (`localhost:5199`, branch `followups-2026-12-08b`), the user's Chrome over the tunnel, 2026-12-08. Paid runs: 3 of
the 10 allowed (3 Refine, "Keep everything exactly as it is.", clicked in the UI). Setup: each drawer (1/2" stock, 12 × 16, a
1/4" bottom) built in the page from its own modules: the bottom joined into Front and Back with a STOPPED dado (stop at X min,
inset 1/4", `applyJoints`), then the corners cut by the planners (`dovetailPlan` As they are, `boxJointPlan` 1/2"), NOT migrated
after (as the UI leaves it), saved with `storage.createProject(…, { activate: false })` and opened from the project menu.
Results read from the dialog and from the saved projects in `localStorage`.

Dev projects LEFT in place: `fu 986 check A: stopped bottom, dovetailed (2026-12-08)`, `fu 986 check B: stopped bottom, one
corner at the stop (2026-12-08)`, `fu 986 check C: stopped bottom, box joints (2026-12-08)`, and each one's `— refined` copy.

| # | Step | Expect | Result |
|---|---|---|---|
| 1 | Read-back of the three, in the page | A: both stopped dados with `runOut ['max']`; B: strict, no run-out; C: Refine's entry (`plainForRefine`) accepts it | PASS (C through `plainForRefine`: box-joint finger sets are claimed before the gate, so `gateUnjoin` alone refuses a box-jointed drawer by design) |
| 2 | A: four through-dovetailed corners, Refine (paid 1) | joints kept, no changes | PASS: `0 new issues · 0 already present`, `2 joints kept · 0 chosen · 0 dropped`, `No changes.` |
| 3 | B: one corner (Front, Left) at the stopped end, Refine (paid 2). Before fu 986 this came back unjoined, on master too | joints kept | PASS: `2 joints kept · 0 chosen · 0 dropped`, `No changes.`; also `Drawer front → Drawer right: left as a butt — …` for the corner that was never dovetailed (butt before, butt after) |
| 4 | C: box joints, Refine (paid 3) | joints kept | PASS: `2 joints kept · 0 chosen · 0 dropped`, `No changes.` |
| 5 | The saved `— refined` copies against their originals | Front, Back, Bottom equal | PASS: lengths, cut counts and grooves equal in all three (A, C: grooves 0.75..13, stopped at the notch and run out to the end; B: 0.75..12.5) |
| 6 | Console | no errors | PASS: none (tracked from after the first load) |
