# Browser verification — joinery read-back (code review R6, fu 877)

Dev server (`localhost:5199`, branch `joinery-readback-r6`) in the user's Chrome over the tunnel, Claude driving. No paid calls:
Refine's refusal is decided before any model call (`plainForRefine`), so opening the dialog is the check.

Fixtures (gitignored, `tmp/code-review-r6/`; the probe that wrote them is beside them): each is Add joinery's output written back as
`runJoinery` writes it. The old read-back refuses both; the new one reads both.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Import `r6-wide-cabinet.sloyd` (36 × 30 back, built-in defaults: four rabbets, six dados); open Refine | no "Refine cannot account for this design's joints" refusal; the dialog offers Refine | pending |
| 2 | Import `r6-drawer.sloyd` (bottom rabbeted into Left, Left dadoed into Back, the rest butt); open Refine | as 1 | pending |
| 3 | Both projects render: the cabinet's back sits in its rabbets, the drawer's bottom in Left's rabbet | by eye, as joined | pending |
| 4 | Console | no error from the read-back (`Sloyd: reading joints back threw`) | pending |

Test projects are left in the dev profile (the user's ruling, 2026-10-17).
