# Browser verification — H stretchers (fu 476)

2026-12-19, dev server `localhost:5199` in the user's Chrome (claude-in-chrome), branch `h-stretchers-476` (`d48462df` + docs).
Test project left in place: **"fu 476 check: H stretchers"** (the square stool, side rungs Left side / Right side at 6").

| # | Check | Result |
|---|---|---|
| 0 | Read-only sweep of the dev profile (437 projects, 2,102 parts): `stretcherOf` finds 6 stretchers, none newly found as a middle rung (2 projects that already fail to load skipped) | PASS |
| 1 | Two side rungs selected: the Stretcher section shows, Height defaults to 6" (their height), Rung size 1", Tenon diameter 5/8" | PASS |
| 2 | Add stretcher: a 14-1/4" middle rung across, its min tenon "Seated in Left side's socket." | PASS |
| 3 | Its panel: `Between Left side and Right side, 6" up · shoulder gap up to 1/16"`, depth fields `Depth into Left side` / `Right side` (1/2"); no design-check warning | PASS |
| 4 | Moved 2" along the rails: `No longer fits Left side and Right side — Fit the stretcher again.`; Fit again re-seats it where moved; each rail still one socket, moved in place (station 6-3/8" → 4-3/8") | PASS |
| 6 | Left side's Holes section: `Hole 5/8" dia × 1/2" deep in the width face (max side), 4-3/8" from the length min end, 1/2" in from the thickness min side`; no socket note misreads it (after a page reload; the app's store reached at its own `?t=` module URL) | PASS |
| 5 | X-ray: the middle rung's round tenons drawn entering both side rungs' inner faces | PASS (by Claude's eye; the user's eye owed) |
