# Browser verification — follow-ups branch `followups-2026-12-09d` (fu 439, 993 (f))

**Status: NOT RUN.** To run on the dev server (`localhost:5199`, branch `followups-2026-12-09d`) in the user's own Chrome over the
MobaXterm tunnel, Claude driving claude-in-chrome. The `hangs` sentence is shown only in the Joinery and Refine dialogs, after a paid
run (Joinery refuses a leaning document before any call), so it is read through the page's own `checkDesign` on a project edited
through the UI. No paid run. Test projects are LEFT in place.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fu 439) | A duplicate of `fu 463/453 check: stool (imperial)` (in inches). Front right: remove its top tenon (Round tenons → Remove), so no joint holds it; then Length 1" shorter in Properties (the pivot is kept, so its foot rises). Read `checkDesign` on the live document. | One `hangs` for Front right: `Front right is not held: it leans, and its foot stops <gap> short of the floor, with nothing under it. A leaning part is held only by resting on a level face or by a joint. Level the ends to bring its foot flat on the floor, rest it on a part below, or join it to a part that is held.` No `covered`. | |
| 2 (fu 439) | The same project: switch to `mm`. | The same violation's `shown` gives the gap in mm; `message` stays in inches. | |
| 3 (fu 993 (f)) | Any project: `setSection({ axis: 'y', at: 27.5, flip: false })` through the store, then the Section button's own controls. | Nothing set (the section stays as it was), no error screen; the toolbar's Section still works. | |
