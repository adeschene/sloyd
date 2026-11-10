# Browser verification: Biscuit again and Remove biscuits (fu 836, 852)

**Status: NOT RUN.** Built on branch `biscuit-again` (no schema change; the page reads schema 44). To be run against the dev server
(`npm run dev -- --port 5199`) in the user's own Chrome over the MobaXterm tunnel, driven through claude-in-chrome with the user watching
(spec `docs/superpowers/specs/2026-11-10-sloyd-biscuit-again-design.md` §7). Test projects are LEFT in the dev profile (the user's
2026-10-17 ruling); never clear the profile. Undo and redo are checked against the document's JSON before and after. Record PASS or FAIL per
check, with what was seen; the by-eye items go to the user.

Setup: (A) a face frame of 3/4" stock with a 2 1/2" rail butting a stile's edge, biscuited with Biscuit the joints (Size Auto); (B) a mitered
1 1/2" frame biscuited with Biscuit the miters.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Setup A, nothing biscuited: select the parts. | Biscuit the joints shows only its main button; no Biscuit again, no Remove biscuits, no count. | NOT RUN |
| 2 | Biscuit the joints, then look at the panel. | `Biscuit again` and `Remove biscuits` appear beside `N biscuit slots` (singular for one). | NOT RUN |
| 3 | Resize the rail to 3" wide, then Biscuit again at Size Auto. | The old slots gone, new ones centred on the new run at the SAME size; by eye: slots re-centred. | NOT RUN |
| 4 | Biscuit again with a typed Size and Count. | The typed size and count replace the old slots; the marked type of a new size is made in the same step. | NOT RUN |
| 5 | A joint the re-plan cannot place (rail narrowed under the biscuit's need). | The note names it and says `its old biscuits are kept`; its slots unchanged. | NOT RUN |
| 6 | Remove biscuits on one selected part of a biscuited joint. | `Removed N biscuit slots.`; the partner's slots gone too; the `#` type stays in Hardware, count 0. | NOT RUN |
| 7 | Undo once after check 3, after check 6. | Each: JSON equal to the pre-state, one step; redo restores. | NOT RUN |
| 8 | Setup B: resize a rail, Biscuit again at Size Auto in Biscuit the miters. | The corner's slots re-planned at the kept size, fault-free; by eye: centred on the miter. | NOT RUN |
| 9 | Setup B with two corners of different sizes (hand-edited), Size Auto. | The refusal `These corners have different biscuit sizes — pick a Size to biscuit them again.`; nothing changes. | NOT RUN |
| 10 | Remove biscuits in Biscuit the miters. | `Removed 8 biscuit slots.`; the type kept; undo restores. | NOT RUN |
| 11 | A Shape user or definition copy whose sharer is NOT selected. | Both actions refuse with `<Part> is linked to <other>, which isn't selected — select it too.`; with all selected they work. | NOT RUN |
| 12 | Explode the view (slider above 0), then look at the buttons. | The buttons are locked with the rest of the editing region; no change. | NOT RUN |
