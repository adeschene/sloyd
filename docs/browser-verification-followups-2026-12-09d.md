# Browser verification — follow-ups branch `followups-2026-12-09d` (fu 439, 993 (f))

**Status: RUN 2026-12-09, 3/3 PASS.** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09d`) in the user's own
Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. The `hangs` sentence is shown only in the Joinery and Refine dialogs,
after a paid run (Joinery refuses a leaning document before any call), so it was read through the page's own `checkDesign` on a
project edited through the UI. No paid run. Row 1 as first written (a duplicate of the tenoned stool, its tenon removed) does not
reach a hang: that stool's legs run 1.5" up into the seat (the tenon was cut inside the leg's length), so with the tenon gone the
check reports `overlap` and `unsupported` (one fault, one report), as it should. Undone; row 1 was run instead on
`fu 439 check: stool, no tenons (2026-12-09)` (`stoolDocument()`, made with `storage.createProject(…, { activate: false })`, opened from
the Project menu): its seat rests on four levelled, untenoned legs. Test projects LEFT in place: that one (Front right at 16", in mm)
and `fu 463/453 check: stool (imperial) copy` (unchanged after the undo).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fu 439) | `stoolDocument()` (no tenons; no problems before). Front right: Length 17" → 16" in Properties (the pivot is kept, so its foot rises). Read `checkDesign` on the live document. | One `hangs` for Front right: `Front right is not held: it leans, and its foot stops <gap> short of the floor, with nothing under it. A leaning part is held only by resting on a level face or by a joint. Level the ends to bring its foot flat on the floor, rest it on a part below, or join it to a part that is held.` No `covered`. | PASS. Typed `16`: two `hangs`, Front right and Back left (its Shape mate shares the length), each `… it leans, and its foot stops 0.969in short of the floor, with nothing under it. A leaning part is held only by resting on a level face or by a joint. Level the ends to bring its foot flat on the floor, rest it on a part below, or join it to a part that is held.` (0.969 = the foot face's height read off `levelFaces`, 0.96903…). No `covered`. Also `tips` (three feet left), a separate true fault. |
| 2 (fu 439) | The same project: switch to `mm`. | The same violation's `shown` gives the gap in mm; `message` stays in inches. | PASS. After `mm`: `shown` reads `its foot stops 24.6 mm short of the floor`; `message` still `0.969in`. |
| 3 (fu 993 (f)) | Any project: `setSection({ axis: 'y', at: 27.5, flip: false })` through the store, then the Section button's own controls. | Nothing set (the section stays as it was), no error screen; the toolbar's Section still works. | PASS. `setSection({ axis: 'top', at: 10 })`, then `axis: 'y'`: the section stays `top` at 10, no error screen. Cleared; the toolbar's Section button then cut the stool from the front as usual; turned off. |
