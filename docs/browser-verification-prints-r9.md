# Browser verification — what is printed (code review R9, fu 880)

Dev server (`localhost:5199`, branch `prints-r9` at `5f90c1d9`) in the user's Chrome over the tunnel, Claude driving, 2026-11-24.
No paid runs. Each file imported through the app's Import (fetched from the dev server, handed to the file input in-page).
Files: `tmp/code-review-r8/r9-placed-halo.sloyd`, `r9-counterbore.sloyd`, `r9-banded-hole.sloyd`; the three projects are left
in the dev profile.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | `R9 placed halo`: Plans, the front view | the label halo is the sheet's own ground (`stroke` = the sheet's background, 3px, `paint-order: stroke`); the outer placed row (`1"`) is drawn before the inner (`24"`), and both before the front overall (`48"`), so every label an extension line crosses comes after it in the markup | **PASS** (computed style `rgb(43, 36, 30)` on both; order 1" @45, every placed extension line ≤ @48, 24" @53, 48" @61) |
| 2 | the same, by eye | the extension lines stop at the labels' edges, the text reads clean | owed to the user (Claude's zoom reads clean at the tunnel's resolution) |
| 3 | `R9 counterbore`: Plans, the Plan view and a section through the heads | each counterbore draws two solid circles (head and step ring); a top section at 0.6" shows the step ring | owed to the user by eye (too small to judge in Claude's screenshot); geometry pinned in `holeDrawing.test.ts` |
| 4 | `R9 banded top`: Cut list, the top's diagram | the thickness view shows the band marks AND the edge hole's depth box and its note (production shows neither) | owed to the user by eye; `buildDiagrams` on the imported file: thickness view `holes=1 notes=1` here, `holes=0 notes=0` on `master` |
| 5 | a real print of `R9 placed halo` | the halo prints white | owed to the user |
