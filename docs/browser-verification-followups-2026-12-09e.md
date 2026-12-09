# Browser verification — follow-ups branch `followups-2026-12-09e` (fu 504, 524, 529)

**Status: RUN 2026-12-09, 7/7 PASS; MERGED `8dae8307` and DEPLOYED 2026-12-09 (`index-qW0chs27.js`).** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09e`) in the user's own Chrome
over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. Dovetail rows on copies made with `storage.createProject(…,
{ activate: false })` and opened from the Project menu: `fu 504 check: through drawer (2026-12-09)` (of `fu 514 check: through drawer
(2026-12-08)`; restored by the Undo) and `fu 504 check: touching drawers (2026-12-09)` (of `fu 891 touching drawers check`; left with
Back's min-end joint removed). Row 7 on a new `fu 524 check: oak top, no-density leg (2026-12-09)` (a custom material labelled
`Reclaimed (no density)`, so the line reads "(no density)" twice: the label, not the app). All LEFT in place. Row 4: `sloyd.labels.v1`
was absent before; the key was removed after.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fu 504) | A duplicate of a dovetailed drawer. Select one side; read its Dovetails rows. | Each row shows `Remove takes the whole joint: the dovetail on <partner> goes too.`, each naming its own partner. | PASS. Side right: `Remove takes the whole joint: the dovetail on Back goes too.` and `… on Front goes too.` |
| 2 (fu 504) | The same: Remove on one row. Then Undo once. | That end's dovetail AND the partner's end go in one step (both parts' Dovetails counts drop by one; the other corners untouched). One Undo restores both. | PASS. Remove on the min-end row: Side right `[max]`, Back `[min]` (its max end gone), Front and Side left both ends. One Undo: all four parts both ends; Undo then disabled. |
| 3 (fu 504) | A duplicate of a two-drawer (side by side) dovetailed layout: Remove on a side's end next to the other drawer. | Only this drawer's joint goes; the neighbouring drawer's dovetails unchanged. The reach note named only this drawer's part. | PASS. Back (z 16.5, touching Front 2 at z 17): notes name Side left and Side right only. Remove on its min end: Back `[max]`, Side left `[max]`; every drawer-2 part keeps both ends. |
| 4 (fu 529) | Labels sheet: note the stock; choose another; close; reopen; then reload the page and reopen. Put the stock back. | The chosen stock is kept on reopen and after the reload; `sloyd.labels.v1` holds `{ layout: 1, stock: <id> }`. | PASS. Stored before: none. Chose Avery 5163: key `{"layout":1,"stock":"avery-5163"}`. Closed and reopened: 5163. Page reloaded, reopened: 5163. Key removed after. |
| 5 (fu 524) | An imperial project: Plans sheet, then the cut list's Buying. | Plans ends with `Weight: about …`, the cut list's own line. Each Buying entry: `In the finished piece: about … lb.`; the entries sum to the total (to display rounding). | PASS (touching drawers, pine). Plans: `Weight: about 3.8 lb`, last on the sheet in bold; cut list `Weight: about 3.8 lb`; Buying Pine `In the finished piece: about 3.8 lb.` |
| 6 (fu 524) | A metric project: the same. | `kg` on both. | PASS. After `mm`: Plans and cut list `Weight: about 1.7 kg`; Pine `In the finished piece: about 1.7 kg.` Switched back to `in`. |
| 7 (fu 524) | A duplicate with a custom material that has no density on one part. | Plans: `Weight: about …, not counting <material> (no density)`; its Buying entry `In the finished piece: weight not known (no density).` | PASS. Plans and cut list: `Weight: about 7.3 lb, not counting Reclaimed (no density) (no density)`; Buying Oak `In the finished piece: about 7.3 lb.`, Reclaimed `In the finished piece: weight not known (no density).` |
