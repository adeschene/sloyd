# Browser verification: face slots through an end move, and Dowel the miters (fu 857, 858)

**Status: RUN 2026-11-10 — 5/5 PASS.** Built on branch `face-slot-rebase` (no schema change; SCHEMA stays 43). Run by Claude in the
user's Chrome over the tunnel; dev projects `FSR check 1 carcase`, `FSR check 1-2 carcase with shelf`, `FSR check 4 dowel frame` and
`FSR check 4b dowel frame, slot clear`, LEFT in place. No console errors. Setup (the projects, Biscuit the joints) through the app's
store; every checked action clicked in its panel.

**How it runs** (as `docs/browser-verification-butt-biscuits.md`):
- **Where:** the dev server (`npm run dev -- --port 5199`) in the user's own Chrome over the MobaXterm tunnel, driven through
  claude-in-chrome, with the user watching.
- **Setup and state reads** go through the app's own module instances; the actions themselves are clicked in the panels. No paid call.
- **Test projects** are LEFT in the dev profile (the user's 2026-10-17 ruling); each check works on a new project or a duplicate
  (never a project an earlier check may have left broken). Never clear the profile.
- **Undo and redo** are checked against the document's JSON before and after the action.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | **Fu 857's case.** A carcase as butt biscuits check 1 (3/4" sides 11 1/4" × 30" under a top and over a bottom), Biscuit the joints on Auto, then Dovetail the corners Left–Bottom (the side's BOTTOM end, which its slots are set out from). | Dovetailed, no refusal. Every slot in Left and Bottom stays where it was (by eye, and each world mouth equal to before in the store). Undo: the JSON equals the pre-dovetail state, one step. | PASS — `FSR check 1-2 carcase with shelf` (a shelf at 15" and a divider to the top, biscuited; Left's two slots set out 14.546" from its bottom). Dovetailed, no refusal, one undo entry; Left 30 → 30 3/4", its insets 14.546 → 15.296; all 16 slot mouths' world corners moved 0. Undo: JSON equal to the pre-dovetail state. |
| 2 | **Browser check 14's case.** The same carcase (a duplicate of check 1's pre-dovetail state): Dovetail Left–Top. | Dovetailed (before fu 857: refused, `Top has biscuit slots set out from its length min end…`). Top's slots keep their world places. | PASS — on check 1's undone state: Left–Top dovetailed, one undo entry; Top's slots (17.921" from its length min end) kept, world move 0 (Top's end already flush, so nothing rebased; refused before fu 857). |
| 3 | **A slot ON the jointed end.** A part with a face slot in its end (an end ↔ broad-face joint's end slot), then Dovetail that end. | Refused, `… has biscuit slots in its length <side> end, where the dovetails go — remove them first.`, nothing written. | PASS — `FSR check 1 carcase` (Biscuit the joints on all four: the sides' slots IN their ends), Dovetail Left–Bottom: `Left has biscuit slots in its length min end, where the dovetails go — remove them first.`; the document the same object, no undo entry. |
| 4 | **Fu 858.** A 45° frame of 2 1/2" × 3/4" members; a #0 face slot on Top's back face, its chord along the length, 1 1/2" from the end and 1 1/8" across (store setup); Dowel the miters on Auto. | Refused, `The dowel bores would cut into Top's biscuit slot in the thickness min face — move or remove the slot first.`, nothing written, no undo entry. The slot moved 3" further along: dowelled, the slot kept. | PASS — `FSR check 4 dowel frame`: `The dowel bores would cut into Top's biscuit slot in the thickness min face — move or remove the slot first.`, same object, no undo entry, no holes. `FSR check 4b …` (station 4 1/2"): dowelled (4 bores per member), the slot kept as stored, one undo entry. |
| 5 | **Display after check 1.** Select Left. | The slot lines redraw on the dovetailed side in their old places (no line left at the old end, nothing floating). | PASS — Left selected, X-ray: the tails at its foot, both slot arcs still on the shelf's line, nothing left at the old end or floating. |
