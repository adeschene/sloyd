# Browser verification: follow-ups 2026-12-10d (fu 1009, 752, 668; 662 unit-tested only)

2026-12-10, on the dev server (`localhost:5199`, serving the branch's source from disk: `setBackAt` confirmed in the served
`aprons.ts`) in the user's own Chrome over the MobaXterm tunnel, Claude driving via claude-in-chrome, branch `followups-2026-12-10d`
(`d92ff547`). Three NEW projects, left in place (dev rule); each document set up through the app's own `?t=` store (`replaceDocument`),
the actions real clicks, typing and select changes in the panels and dialog, results read from the store and the page. Schema 52.
No console errors.

## fu 1009: "fu 1009 check: stool, side apron set back 1/16""

The square stool with its side apron (Front right–Back right) already added at its OWN set-back default (Mortise and tenon, Set back
1/16", Tenon length 7/16"). Front right and Front left selected; Joint → Mortise and tenon: Tenon length `1/2"` (Set back `0"`).
Typed Set back `1/16` + Enter: Tenon length re-judged to **`7/16"`** (Offset stays `1/8"`). **Add apron**: added, no alert; both
aprons' tenons 7/16". (Before the fix the default stayed 1/2" and Add refused: `Front left's mortise would meet another mortise …`,
pinned in `Apron.test.tsx`.) PASS.

## fu 752: "fu 752 check: a wedged through tenon, grain across"

Post A (upright, a through mortise, grain **Across width**) and a Rail with a 1/2" × 1/2" tenon 1-3/4" long, 1 wedge kerf, seated
proud 1/4". Rail selected: under its line `Tenon 1/2" × 1/2", 1-3/4" long — … proud 1/4"` the note `These wedges spread across Post A's
grain and could split it. Wedges should press the mortise's end-grain walls.` PASS. Post A's Grain runs → Along length (the panel's
select): the note is gone, the tenon line unchanged. PASS. Left with the grain across again so the note shows.

## fu 668: "fu 668 check: a hole row linked to Pull"

A Side with a row of 4 holes, its Takes linking Pull at 2 per hole. Properties → Hardware: the link line, then `Hardware linked to a
hole row is changed in that row's Takes, under Holes.` PASS. Settings → Materials & prices… → Delete Pull: `Used by 1 — remove it from
them first. Hardware linked to a hole row is changed in that row's Takes, under Holes.`, Save disabled. PASS. Cancelled (nothing saved;
Pull still in the project).

## fu 662

No UI of its own (joinery's skip reason is the existing box-joint sentence): unit-tested only (`intoCornerJoints.test.ts`); no paid
joinery run.

The wording quoted above is the DRAFT that was checked; the copy review (fu 1010) then took the variants (constants unchanged in
place, unit-tested): fu 752 "… could split it — set Wedges to None, or check Post A's grain."; fu 668 "Change linked hardware in its hole
row's Takes, under Holes." and "Used by 1 — remove it from them first; a hole row's link is removed in that row's Takes, under Holes."
