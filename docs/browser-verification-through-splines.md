# Browser verification: through splines (fu 767, 770; splined miters chunk 2)

**Status: RUN 2026-11-04** in the user's Chrome over the tunnel (dev server `localhost:5199`, branch `through-splines` at `3f29cd16`). **12 PASS.**
By eye (the user, 2026-11-04): "Everything looks okay, go ahead and merge/deploy" — the spline's shade kept as built, the section's void
(`FrontSide`, spec C12) kept over the `DoubleSide` alternative, the lines at the rabbet and X-ray judged fine. Test projects left in the dev
profile: `Through splines check — walnut box`, `Through splines check — rabbeted frame`.

Run against the dev server (`npm run dev -- --port 5199`) in the user's own Chrome, driven through claude-in-chrome with the user watching
(spec §11). Setup steps and state reads went through the app's own module instances (import the store with the `?t=…` URL the app loaded:
after long HMR a bare `/src/store/store.ts` import is a different instance); the actions themselves were clicked in the panel. No paid
call is needed. Test projects are LEFT in the dev profile (the user's 2026-10-17 ruling); never clear the profile. Undo and redo were
checked against the document's JSON before and after the action.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A mitered box (`boxParts(0.75, 4)`, maple), selected whole; Spline the miters, `Slots` Through, `Spline` Walnut. | `4 mitered corners`; Count and the stops hidden; one click cuts 8 through slots with material walnut, inset centred, depth 3/8", ONE undo entry, the note `Splined 4 corners with through splines`. | PASS. |
| 2 | Look at the box's corners in the viewport. | A walnut stripe across each corner's top edge (the spline drawn as wood, flat colour). | PASS (the shade: the user's, by eye; kept). |
| 3 | Open the cut list. | ONE Splines row `4 × 4" × 3/4" × 1/8", Walnut, grain across the joint, trim flush`; each part's line `Through spline slot 1/8", 3/8" deep, in the miter at Side left's length min end`. | PASS. |
| 4 | X-ray (`R`) with Side left selected. | Its spline halves full height in walnut; the neighbours faded. | PASS (faded-half sorting: by eye, none seen). |
| 5 | Explode to 0.6. | Each part carries its own half of the spline on its miter face (C4: split at the joint). | PASS (by eye). |
| 6 | Section Top at 2". | The kerf reads as a VOID at each corner (C12; the halves are `FrontSide`). | PASS (`DoubleSide` offered to the user; the void kept). |
| 7 | Undo once after check 1, then redo. | JSON equal to the pre-state with no `miterSlots` key on any part; redo restores the 8 slots. | PASS. |
| 8 | A rabbeted picture frame (`rabbetedFrameParts`, cherry), Through, `Same as the part`. | 8 through slots (the rabbet is the one `meets` waiver), no `material` key, the note shown. | PASS. |
| 9 | Design checks on the splined frame, and on the unsplined one. | The splined frame is clean; the unsplined reports `Top is not connected to the floor…`. | PASS. |
| 10 | Cut list of the frame. | ONE row `4 × 2-1/2" × 3/4" × 1/8", Cherry, grain across the joint, trim flush` (the unrounded 2.496" blank rounded UP). | PASS. |
| 11 | Plans on the box. | The key row `A  Through spline slot 1/8", 3/8" deep (8×)`; the exploded isometric shows the kerf's end outlines on the width faces (C11). | PASS. |
| 12 | Buying (the box, default shop). | A `Walnut — 1/8" splines` entry (`buy 0.01 bd ft`) though no part is walnut (C14). | PASS. |

**By eye (the user's), all approved 2026-11-04:** the spline's shade; the lines at the rabbet (same species, a thin kerf: not judged from
screenshots); X-ray's faded-half sorting; `DoubleSide` against the void in section (the void kept).
