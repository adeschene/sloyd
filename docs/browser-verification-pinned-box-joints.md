# Browser verification — pinned box joints (fu 490)

Date: 2026-12-20. Dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome; the main tree on branch
`pinned-box-490`. Results read from the page's store (the `?t=` store URL from the resource list) and the DOM. Project left in place:
`fu 490 check: pinned drawer` (a new project; an HMR reset during mutation testing emptied it once, and it was rebuilt).

| # | Check | Result |
|---|---|---|
| 1 | Four 1/2" drawer parts selected, Box joint the corners, then Pin the corners at the default | PASS: the field read 1/8" (a third of 1/2", down to 1/16"); four notes `Pinned Front and Side left with a 1/8" pin.` …; 8 bores, `holeFaults` empty on every one |
| 2 | Cut list | PASS: Pegs `4 × 5" × 3/16" × 3/16", Pine, drive through a 1/8" dowel plate, point one end` |
| 3 | Side left's Cuts section | FAIL on the first build: `A hole reaches the box joints at the length min end.` (and max) named the pin. Fixed (spec D3a, `d8f2c131`); re-run PASS: no box-joint note |
| 4 | X-ray, Side left framed | PASS: the bore shows through every finger, clipped to the wood; no wall in the notches. The look is owed to the user's eye |
| 5 | Pin again at 3/16" (store action), then undo | PASS: all 8 bores 3/16", ids kept, 8 rows; undo restores 1/8" |
