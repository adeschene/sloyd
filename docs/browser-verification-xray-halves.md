# Browser verification — a faded part's halves show in X-ray from every view (fu 1103)

Branch `xray-halves-1103` (from `smooth-loose-tenons`; no schema change; 70), the dev server (`localhost:5199`) in the user's
Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid calls. Nothing edited; the dev profile was not cleared.
Run 2026-12-16 on `d3e4606f`.

## The report and the production check

The user, on `fu 1102 loose tenon shading check (2)` (Front view, X-ray, Leg R selected): the tenons were not visible at all. The
same project in the PRODUCTION build (`85a1eac6`, `index-BfVHOjzb.js`, the hash matching production's, built in a worktree and
served by `vite preview` on 5199 so it read the dev profile; production's own storage was not touched): the same, so the bug
predates fu 1102.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Production build, Front, X-ray, Leg R selected | (the bug) no half in the faded Leg D or Leg S | REPRODUCED |
| 2 | This branch, the same state | Leg D's Domino and Leg S's square tenon show through the faded legs (both halves, across the joint line) | PASS |
| 3 | This branch, Iso | the halves still show, as before | PASS |
| 4 | `SJC check 3 keyed frame`, X-ray, Left selected, Iso | the faded corner's keys draw over their faces, no flicker, no holes | PASS |
| 5 | The console | no errors | PASS |

Not run: an X-ray void (a selected part's clean hole) beside a faded half. By the order (voids -2, halves -1.5, faded parts -1)
the voids still draw against opaque-only depth, as fu 830 needs.

## The user's second finding: ghost edges popping near Front

The user, on the branch: zoomed out, a few degrees either side of Front, the faded leg's corner edge and the apron's end edges
vanished across the tenon's band (seen on the square tenon too). Reproduced on Leg S, 2° off Front, camera 45" out: the leg's
corner line and the apron's end line stopped inside the band. The same frame rendered three ways in the page (the halves' materials
toggled live): as built, the lines broken; the halves' polygon offset off, the lines whole; the halves' depth writes off, the lines
whole. Cause: the faded half draws first and writes depth, and its -1/-4 offset's slope term grows as its mouth face turns edge-on,
pulling it in front of the lines (lines take no offset). The opaque half was tried the same way and KEEPS its offset: without it its
far end showed through the selected apron's face as a dark line.

| # | Check | Expected | Result |
|---|---|---|---|
| 6 | The fix (faded halves, no polygon offset; on `3e2e5e9b`), Leg S, 2° off Front, 45" out | the leg's corner and the apron's end lines run through the band | PASS |
| 7 | The same at Leg D (Domino), 2° the other way | the same | PASS |
| 8 | Front and Iso (rows 2 and 3 again) | the halves still show | PASS |

The look across a slow orbit: PASSED by the user's eye 2026-12-16 ("looks good; merge and deploy").

**Outcome:** DEPLOYED 2026-12-16 with fu 1102, merge `fb59c694`, `index-M9fY3VWN.js`. Branch deleted.
