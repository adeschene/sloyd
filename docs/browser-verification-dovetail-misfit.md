# Browser verification — dovetail misfit notes (fu 514)

Dev server in the user's own Chrome (MobaXterm tunnel, `localhost:5199`), Claude driving. Branch `dovetail-misfit`.
Test projects are left in place on the dev profile (never clear it). No paid runs needed.

| # | Check | Result |
|---|---|---|
| 1 | New project: a 4-part drawer (Front/Back 3/4", sides 1/2"), select all four, Dovetail (through). Side left's Dovetails section shows no misfit note; the cut list shows no warning. | PASS 2026-12-08: Side left's section shows its two rows and no note; the cut list has no `.sheet-warning`. |
| 2 | Front thickness → 1/2" in Properties. Side left's Dovetails section: a note under the Front-end row, `Cut 3/4" deep for Front, which is now 1/2" thick — select both parts and Dovetail them again.`; none under the Back-end row. | PASS: Front → 1/2" typed in Properties; exactly one note, under the row at the Front's end, verbatim; none under the other row. |
| 3 | Cut list: the warning above the groups names `Side left and Side right (at Front)`; the sides' row still prints `3/4" deep`; print preview shows the warning. (Its look is for the user's eye, fu 985.) | PASS on screen: the warning sits in the sheet header (`role=status`, weight 600), naming `Side left and Side right (at Front)`; the sides still print `3/4" deep`. PRINT PREVIEW and the look: owed to the user's eye (fu 985). |
| 4 | Select all four, Dovetail again: the note and the warning clear. | PASS: Dovetail the corners (As they are) re-cut the sides' Front ends to 1/2"; the note and the warning cleared. |
| 5 | Back thickness → 1/2" (a MAX-position part): Side left's Back-end row shows the `this end now runs past Back: bring them back together, …` note; the warning names the sides at Back. | PASS: Back → 1/2" typed in Properties (z 16.75 kept): the note `Cut 3/4" deep for Back, which is now 1/2" thick — this end now runs past Back: bring them back together, then select both parts and Dovetail them again.`; the warning names the sides `(at Back)`. |
| 5b | Bring the Back and the sides back together (Back moved out to the sides' ends, or the sides shortened), select all four, Dovetail again: the note and the warning clear (the retry path's `wanted` has no planner oracle; this is its check). | PASS: Back moved to z 17 (`updateBoard`, its outside face back at the sides' ends), Dovetail the corners: no refusal, every end 1/2", the note and the warning cleared. |
| 6 | Half-blind drawer (Joint: Half-blind), Front → 5/8": the note reads `… which now takes 3/8" (its lap 1/4") …`. | PASS: Half-blind drawer planned (lap 1/4"), Front → 5/8": `Cut 1/2" deep for Front, which now takes 3/8" (its lap 1/4") — select both parts and Dovetail them again.` |

Run 2026-12-08 in the user's Chrome (dev server, branch `dovetail-misfit`, after the fix wave). Dev projects LEFT in place: `fu 514 check: through drawer (2026-12-08)` and `fu 514 check: half-blind drawer (2026-12-08)`. Set up through the page's own store module (`/src/store/store.ts?t=…`) and Dovetail the corners clicked in the UI; no console errors. 7/7 PASS; print preview owed to the user's eye.
