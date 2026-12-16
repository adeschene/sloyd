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
