# Browser verification — dovetail misfit notes (fu 514)

Dev server in the user's own Chrome (MobaXterm tunnel, `localhost:5199`), Claude driving. Branch `dovetail-misfit`.
Test projects are left in place on the dev profile (never clear it). No paid runs needed.

| # | Check | Result |
|---|---|---|
| 1 | New project: a 4-part drawer (Front/Back 3/4", sides 1/2"), select all four, Dovetail (through). Side left's Dovetails section shows no misfit note; the cut list shows no warning. | |
| 2 | Front thickness → 1/2" in Properties. Side left's Dovetails section: a note under the Front-end row, `Cut 3/4" deep for Front, which is now 1/2" thick — select both parts and Dovetail them again.`; none under the Back-end row. | |
| 3 | Cut list: the warning above the groups names `Side left and Side right (at Front)`; the sides' row still prints `3/4" deep`; print preview shows the warning. (Its look is for the user's eye, fu 985.) | |
| 4 | Select all four, Dovetail again: the note and the warning clear. | |
| 5 | Back thickness → 1/2" (a MAX-position part): Side left's Back-end row shows the `this end now runs past Back: bring them back together, …` note; the warning names the sides at Back. | |
| 5b | Bring the Back and the sides back together (Back moved out to the sides' ends, or the sides shortened), select all four, Dovetail again: the note and the warning clear (the retry path's `wanted` has no planner oracle; this is its check). | |
| 6 | Half-blind drawer (Joint: Half-blind), Front → 5/8": the note reads `… which now takes 3/8" (its lap 1/4") …`. | |
