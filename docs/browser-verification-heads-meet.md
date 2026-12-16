# Browser verification — heads that meet, drawn as their true shape (fu 1091)

Branch `heads-meet-1091` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome. Store and document modules read through the page's own module URLs. No paid calls. Test
project LEFT in place on dev; the dev profile was not cleared (one project created with `storage.createProject(…, { activate:
false })`, then opened from the project menu). Run 2026-12-16 on `35615713`: ALL 6 PASS by Claude; the look is for the user's eye.
(The first screenshots timed out in Chrome; the user brought the window forward and they worked.)

## Setup

A new project `fu 1091 heads meet check`, six 4 × 4 Pine parts, flat, 6" apart along X. Each one row through the thickness from
the top (max), centred: an 11/32" bore, a counterbore 3/8" deep at the mouth and a far-side counterbore 1/2" deep. In 3/4" stock
the heads meet (kept `too-deep`, "the counterbores meet inside the thickness"):

- **A equal heads**: 7/8" and 7/8".
- **B entry wider**: 1" and 7/8".
- **C exit wider**: 7/8" and 1".
- **D countersink step**: an 82° countersink 7/8" across and a 7/8" far counterbore.
- **E countersink crease**: an 82° countersink 1" across and a 1/2" far counterbore.
- **F clean control**: A's row in 1-1/2" stock (no fault).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Section (front axis at 2", through every axis), orthographic Front, each part framed (`F`) | the union's profile: A one straight wall; B the 1" to half depth, a step, the 7/8" on; C the 7/8" to the exit floor (1/4" down), a step out, the 1"; D the cone to the exit floor, a step out to 7/8"; E the cone narrowing to 1/2", then straight on, no step; no gap, nothing in air | PASS, all five as expected |
| 2 | `headsMeet` in the page | A at 1/4 no step; B at 3/8 step toward the entry; C, D at 1/4 step toward the exit; E at 0.2876, a crease; F null | PASS |
| 3 | Floor snaps on each axis (`boardSnapPoints`, local thickness) | A `[0, 0.75]`; B `[0, 0.375, 0.75]`; C, D `[0, 0.5, 0.75]`; E `[0, 0.75]`; F `[0, 0.5, 1.125, 1.5]` | PASS |
| 4 | Plans, exploded iso (`drawView` ISO, hidden lines off) | the mouth ring visible (96 segments) on each, nothing else visible from above | PASS, 96 visible each |
| 5 | Cut list, A's face view | one 7/8" circle (the union's opening), no 11/32" bore circle; the note says the counterbores meet | PASS |
| 6 | The X-ray | no void on a meeting part (`drawsVoid` is clean-only; unchanged) | PASS by reading (`holeInStock` false, measured) |

Not covered here: the side-view part diagram (this fixture has no cut that opens a side view; `PartDiagram.test.tsx` pins it), and
the mesh seen from below (the section shows the step annulus; `curvesWatertight.test.ts` pins every case watertight). The
user's eye on the five sections (project `fu 1091 heads meet check`, Section on, front axis at 2"): PASSED 2026-12-16 ("Sections look
right; merge and deploy"). Nothing owed.
