# Browser verification — joinery read-back (code review R6, fu 877)

Dev server (`localhost:5199`, branch `joinery-readback-r6`) in the user's Chrome over the tunnel, Claude driving. No paid calls:
Refine's refusal is decided before any model call (`plainForRefine`), so opening the dialog is the check.

Fixtures (gitignored, `tmp/code-review-r6/`; the probe that wrote them is beside them): each is Add joinery's output written back as
`runJoinery` writes it. The old read-back refuses both; the new one reads both.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Import `r6-wide-cabinet.sloyd` (36 × 30 back, built-in defaults: four rabbets, six dados); open Refine | no "Refine cannot account for this design's joints" refusal; the dialog offers Refine | **PASS** — no refusal; the joined path ("plus a joinery call if new meetings appear"); Refine enables once an instruction is typed (typed and cleared, never run) |
| 2 | Import `r6-drawer.sloyd` (bottom rabbeted into Left, Left dadoed into Back, the rest butt); open Refine | **PASS** — as 1 |
| 3 | Both projects render: the cabinet's back sits in its rabbets, the drawer's bottom in Left's rabbet | **PASS** (rendered as joined; the user's own by-eye look is theirs to take) |
| 4 | Console | **PASS** — no error or exception with tracking on across a fresh Refine open |

Test projects are left in the dev profile (the user's ruling, 2026-10-17).

**Run 2026-11-23, 4/4 PASS.** Imported through the app's own Import (the detached file input's `click` was answered in-page with
the fixture file, so no native picker opened). The projects `R6 wide cabinet (joined, defaults)` and `R6 drawer (joined)` are
left in the dev profile. No paid call was made.

## R6b (fu 877 F4), 2026-11-23 — 3/3 PASS

Fixture `tmp/code-review-r6/r6b-back-in-sides.sloyd`: the wide cabinet with its back rabbeted into its two sides alone and the bottom
stopped-dadoed into the left side, stopped 8" from the front. Imported as above; the shipped modules were then run in the page through
the URLs the app itself loaded (`performance.getEntriesByType('resource')`: a bare `/src/…` import makes a second, empty store, and a
module loaded before an edit stays stale until the page reloads, so read the result only after a reload).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | `plainForRefine` on the open project | the plain is the ORIGINAL: the back flush behind the carcass (z −0.25, 36" wide), the bottom, top and shelf 16" deep; joints `Back->Left side rabbet`, `Back->Right side rabbet`, `Bottom->Left side stopped-dado`, each valid on the plain | **PASS** — exactly so. (Before the reload the page still ran the pre-R6b module: the back set in, the parts 15.75", the stopped dado NOT valid — the old behaviour, seen in the same browser.) |
| 2 | Refine dialog | no refusal; the joined path | **PASS** |
| 3 | Console | no errors | **PASS** |
