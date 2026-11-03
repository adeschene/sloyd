# Browser verification: haunched tenons (chunk 2 of fu 709)

**Status: NOT RUN. Every row is PENDING.** Written 2026-11-03 on branch `haunched-tenons` with the records (Task 8, Step 1); the controller runs the check.
Run it against the dev server on `localhost:5199`, in the user's own Chrome over the MobaXterm tunnel, driven through claude-in-chrome with the
user watching (spec §9 chunk 2). Setup steps and state reads may go through the app's own module instances; the actions themselves are clicked in
the panel. No paid call is needed. Test projects are LEFT in the dev profile (the user's 2026-10-17 ruling); never clear the profile. Exact words are
the build's (`rectTenonText.ts`, `apronText.ts`); where the page differs, record what it says and flag it for the copy review (fu 756, items 7-9).
Fill the Result column PASS / FAIL / PASS in part with what was seen. Undo/redo are checked against the document's JSON before and after each action.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Select four upright legs and press `Add apron` with `Joint: Mortise and tenon` and `Haunched` ticked, with each apron's top level with its legs' tops (a four-legged table, plumb legs). | Four aprons, each tenon haunched toward the apron's top (`haunchInset` 0, a third of the tenon's length); each leg is mortised with a step; ONE undo entry per Add. | PENDING |
| 2 | Look at a leg's top (the viewport, then X-ray). | The haunch slot shows in the leg's top: the step runs out through the leg's end, so the opening is a notch in the top, not a pocket inside the leg. No stock edge is drawn across the slot's air (inv 16, TT-R12). | PENDING |
| 3 | Run the design check (the checks panel). | It passes: every apron is held by its two seated tenons; no `overlap` (the strip's wood is waived against its own mortise's part only), no `unsupported`. | PENDING |
| 4 | X-ray (`R`). | The stepped pocket reads through the faded leg: main pocket plus the step, the step's inner edge (shared with the main mouth) NOT drawn; the apron's tenon and its haunch strip draw their edges. | PENDING |
| 5 | A section view (the section tool) through a leg at the mortise. | The cap is cut by both pieces: the main pocket's depth and the step's depth, the step's floor parallel to the face; the haunch strip shows in the tenon's section. Undo/redo exact. | PENDING |
| 6 | Open Plans and read the key (`Joint callouts` area). | The tenon key line carries `haunched <x> long to <edge>`; the mortise key line `stepped <x> more at <edge>, <depth> deep`. | PENDING |
| 7 | Open the cut list. | The tenon rows print the haunch words, the mortise rows the `stepped` words, each tenon and mortise row grouping unchanged when the haunches are equal. | PENDING |
| 8 | Hand rail and post: Add tenon on a rail's end, then choose the Haunch select's first side option (the select starts at `None`; choosing a side fills the inset 0 and a third of the length); then `Mortise to fit` into a post. | The Haunch fields appear; Add tenon's output without a haunch is unchanged; Mortise to fit's readout says it will cut a `… stepped … deep` mortise, the click cuts it; the joint is seated (`mortiseJoints` finds it). ONE undo entry each. | PENDING |
| 9 | Remove the haunch from the rail's tenon (the select back to `None`), then read the Mortise to fit readout and the check. | The stepped mortise no longer seats the plain tenon (both-or-neither); the readout says the mortise `no longer fits its tenon — remove it, then Mortise to fit.` (`MORTISE_FIT_STEP_CHANGED`), never `already has its mortise`. | PENDING |
| 10 | Haunch stops short: set `Tenon haunch stops short` to a positive value on the hand rail, Mortise to fit again (after removing the stale mortise). | The tenon line reads `stopping <x> short of …`; the step's width follows the haunch; seated. | PENDING |
| 11 | Edit the tenon's Length to a value at or below the haunch length (a shrink). | Refused with the field's message (the `haunch` fault is ADDED); nothing changes. | PENDING |
| 12 | Fit the apron again on the Task 1 table after raking a leg, or after changing the apron's tenon length. | The haunch stays (every stored tenon field is kept) and each leg is re-stepped; where it cannot keep it, `… has a mortise there that cannot take this apron's haunch — remove it first.`, never a plain mortise. | PENDING |
| 13 | Level the ends on a mortised leg whose step does not reach an end, then on one whose step reaches the top. | The first carries the mortise (the step with it); the second is refused (`LEVEL_CUTS_MORTISE`'s family). | PENDING |
| 14 | Resize a leg's width and length (Properties) with a stepped mortise in it. | The pocket and its step rebase with the part (a fault a resize causes is KEPT and noted); the joint stays seated where it still fits. | PENDING |
| 15 | Draw a construction line onto the leg's top face across the haunch slot, and hover the slot's corners. | The line lands on wood, never in the slot's air; the slot's corners (the trimmed step's mouth) offer snap points. | PENDING |
| 16 | A raked or splayed leg with an unlevelled top: Add apron `Haunched` into its top (the partial run-out look, fu 761). | Records what is drawn: whether a stock edge crosses the notch partly in air (fu 761). A refusal is also an answer. | PENDING |
| 17 | Exploded: set the explode slider above 0. | The Haunch select, the Haunched checkbox and Mortise to fit are locked with the rest of the sections; sliding back to 0 unlocks them. | PENDING |
| 18 | Undo and redo after EACH action of checks 1, 8, 9 and 12. | Undo restores the document exactly (JSON equal to the pre-state), redo the post-state. | PENDING |

**By eye (the user, on real hardware; software GL hides shader behaviour, fu 26a):**
- The leg-top haunch slot in the mesh (the notch's wall shading, no z-fighting where the step meets the main pocket's wall, the trimmed corners at the leg's top).
- The stepped pocket in X-ray and in the section view; the haunch strip's edges on the tenon.
- The Plans key's haunch and step lines; the Haunch select, `Haunched` checkbox and the stops-short field layout (fu 756).
