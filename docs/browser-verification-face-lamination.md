# Browser verification — face lamination (fu 559)

Date 2026-12-14. The user's own Chrome over the tunnel, dev server `localhost:5199` serving branch `face-lamination-559`
(at `02959a45`), Claude driving. The user's stored pine list (by the piece, unpriced: 3/4", 1-1/2" and one 3-1/2" size).
Project **"fu 559 check: face lamination"** (new; left in place, per the dev rule). No paid runs.

| # | Check | Result |
|---|---|---|
| 1 | A part `Leg` 4" × 4" × 30" (pine, too thick for every listed thickness): the cut list's Buying | PASS: `Buy 1 × 2×6 × 8′ · no price`; `Leg (4" × 4" × 30"): laminate from 3 layers, 1-1/2" × 4-1/8" × 31" — no pine stock is 4" thick`; `Leg: plane the 4-1/2" stack to 4"` |
| 2 | The layout under Buying | PASS: one 2×6 × 8′ holding `Leg layer 1 of 3`, `2 of 3`, `3 of 3` |
| 3 | The same part at thickness `1.5001` (stored as typed: 1.5001, read back from the saved project, read-only); it reads 1-1/2" | PASS: `Buy 1 × 2×6 × 8′ · no price`, no lamination and no planing note (the user's ruling: a thickness that reads the same counts as fitting) |
| 4 | Console errors through 1–3 | PASS: none |

Screenshot (row 1–2): `/tmp/claude-chrome-screenshots-IF9S0q/screenshot-1797233039438-8.jpg`. The first two screenshots on load came
back blank (as in earlier sessions); the page's DOM had loaded, and a later screenshot rendered.
