# Browser verification — four-finger box-joint corners (fu 489, narrowed)

2026-12-20, dev server `localhost:5199` in the user's Chrome (claude-in-chrome), branch `fingers-489` (`178e23ae`, the main tree
detached there for the check, then back on master). Test project left in place: **"fu 489 check: four-finger drawer"** (Front and
Back 12" between Side left and Side right 17", all 2" × 1/2" pine, on edge; box-jointed at 1/2").

| # | Check | Result |
|---|---|---|
| 1 | All four parts selected, Finger width `1/2`, Box joint the corners: `Jointed 4 corners: 4 fingers, 1/2" wide.`; Front and Back now 13" (each end 1/2" longer); every part carries two notches per end (Front/Back at 1/2" and 1-1/2", the sides at 0 and 1"), complementary | PASS |
| 2 | Cut list: `17" × 2"` (Side left, Side right) and `13" × 2"` (Front, Back), each with two `Box joint — 4 fingers 1/2" wide, 1/2" deep, at the length min/max end; this part has a finger/notch at the width max edge.` lines; no tenon line; the face diagrams show two notches over 2" | PASS |
| 3 | Undo, Finger width `3/4` (three fingers over 2"): `Front and Side right are too narrow for four 3/4" fingers — try narrower fingers.`, nothing cut | PASS |
| 4 | Box joint again at 1/2", page reload: the project reopens with four notches on every part (saved and loaded at schema 77) | PASS |
| 5 | The viewport draws the fingers (the notch lines on the end grain, plainest with a part selected; no viewport code changed) | PASS (by Claude's eye) |

(Before the check a separate store instance, imported without the page's HMR `?t=` suffix, took four `addBoard`s; it was never the app's
store and wrote nothing.)
