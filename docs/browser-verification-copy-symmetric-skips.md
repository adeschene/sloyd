# Browser verification: a skip on one definition copy skips every copy (fu 959)

Spec `docs/superpowers/specs/2026-12-07-sloyd-copy-symmetric-skips-design.md`.
- Run in the user's own Chrome over the MobaXterm tunnel, dev server `localhost:5199` serving the `copy-symmetric-skips` working tree
  (`7b9cde97` + docs), Claude driving claude-in-chrome. Screenshots timed out on this tab; the checks read the store and the
  document through the page's own modules.
- Dev server only. The project made is LEFT in place.

**Status: 3 PASS (2026-12-07), through the store's own action.** As for fu 958, the selection UI cannot reach this case
(`docs/browser-verification-turned-copy-agree.md`, the note at the end): a latent-bug fix.

**Table.** A NEW project (`+ New project`, then `replaceDocument`), `fu 959 check quarter-turned turn-0 copy`, built from the unit
tests' fixture:
- legs: one Shape, quarter-turned (`quarterTurnedLinkedTableDocument`);
- side rails: 8" × 1", plain;
- front and back rails: ONE definition `Def rail`, 4" × 1", placed as `Rail 0` and `Rail 1`, both at turn 0.

**Driven** by `looseTenonButts(ids, fields)` (the panel's action) with every world part's id, shop-made, Thickness 1/4".

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Rows 2 | 4 joints, 4 skipped (one in the copies' words), 4 recognised pairs, nothing stored on the definition, 0 faults. Production refuses (`… are linked, but their joints would give them different mortises …`); master joins 2. | PASS: `Loose-tenoned 4 joints in 2 rows.` + 4 skips, `Rail 0 › Def rail – Front left: skipped with Rail 1 › Def rail – Back left: the copies of a part share their mortises`; 4 recognised; 0 stored; 0 faults |
| 2 | Undo, then Rows 1 | Undo leaves no mortise; 4 joints, the same skips; 0 faults. Production and master refuse. | PASS: after undo 0 recognised; `Loose-tenoned 4 joints.` + 4 skips; 4 recognised; 0 stored; 0 faults |
| 3 | fu 958's bisect layout (linked legs, the back copy turned 180), planner called in the page | 8 joints, nothing skipped, at Rows 1 and 2 (unchanged) | PASS: 8 / 0 both |

No console errors.

**After the final review's C1 fix (`31233ada`), re-run in the page (planner only, nothing written):** the table above at Rows 1 and 2 plans 4 joints and 4 skips, unchanged. The back copy MIRRORED and turned 180 plans the same 4 and 4, where the parent refused. PASS.

**Copy note (fu 965):** in the note the twin's line reads `Skipped <joint>: skipped with <joint>: …`, a stutter. Reworded by the copy review (fu 965, 2026-12-07); the full sentence is pinned in `looseTenonText.test.ts`.
