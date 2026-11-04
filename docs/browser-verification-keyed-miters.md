# Browser verification: keyed miters (fu 768)

**Status: NOT RUN (checklist).** Branch `keyed-miters` (records on top of `32ffac3e`), SCHEMA 41, MERGE PENDING. The controller runs it
after the final whole-branch review; the merge waits for the user's by-eye approval.

Run against the dev server (`npm run dev -- --port 5199`) in the user's own Chrome over the MobaXterm tunnel, driven through
claude-in-chrome with the user watching (spec §12). Setup steps and state reads go through the app's own module instances (import the
store with the `?t=…` URL the app loaded: after long HMR a bare `/src/store/store.ts` import is a different instance); the actions
themselves are clicked in the panel. No paid call is needed. Test projects are LEFT in the dev profile (the user's 2026-10-17 ruling);
never clear the profile. Undo and redo are checked against the document's JSON before and after the action. Record PASS or FAIL per
check, with what was seen; the by-eye items go to the user.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Keying: a picture frame (frame miters, `splineFixtures`' `frameParts` or its like), standing on edge, selected whole; Key the miters, Count 1, `Key material` Walnut. | `4 mitered corners`; one click saws one kerf per side of each corner (8 kerfs, each with `material` walnut), ONE undo entry, the note `Keyed 4 corners, 1 key each`. Design checks on the keyed frame are clean (the key joint holds it); the same frame unkeyed still reports a part not connected to the floor. | |
| 2 | Keying: a maple mitered box (`boxParts` or its like), selected whole; Key the miters, Count 3, `Same as the part`. | `4 mitered corners`; 3 kerfs per side of each corner (24 kerfs), level (square to the vertical corner edges), evenly spaced, no `material` key, ONE undo entry, the note `Keyed 4 corners, 3 keys each`. | |
| 3 | Display: look at both pieces' corners in the viewport. | Each key drawn as wood at the corner (the frame's in walnut, the box's in maple), a thin stripe running in from the corner on both outside faces. The shade: BY EYE (the user's). | |
| 4 | Display: X-ray (`R`) with one keyed part selected; then explode to about 0.6; then a section through the keys. | X-ray: the selected part's key halves full, the neighbours' faded. Explode: each part carries its own half of each key (split at the joint). Section: each kerf reads as a VOID (`FrontSide`; no key fill, fu 805). | |
| 5 | Display: the Plans sheet of the box. | A `Miter key <kerf>, <depth> deep` row in the Plans key; the kerfs' lines drawn on the views; no fill. | |
| 6 | Display: the cut list and Buying (default shop) of the frame. | A `Keys` block after the parts: ONE row `4 × <base> × <height> × 1/8", Walnut, cut to a triangle, trim flush` (the blank rounded UP); each keyed part's line `1 key 1/8" wide, <depth> deep, in the miter at the length <end> end`. Buying: a `Walnut` entry for the keys even though no part is walnut. | |
| 7 | Editing: undo once after check 2, then redo. | Undo: JSON equal to the pre-state, with no `miterKeys` key on any part; redo restores the 24 kerfs. One step each way. | |
| 8 | Editing: on the keyed frame, resize one rail's width (or thickness) so a kerf no longer fits. | The resize is NOT refused; the kerf's fault is KEPT and noted: a `key-fault` in the design checks, ` — check: …` on Properties' `Miter keys` row and on the cut list's kerf line; the faulted kerf draws clipped, and its corner's key is no longer drawn as wood. | |

**By eye (the user's):** the key's shade on walnut and on maple; the stripe's look at the corner; X-ray's faded halves; the section's void.
