# Browser verification: a loose apron in an assembly placed more than once (fu 931, copies)

Spec `docs/superpowers/specs/2026-12-07-sloyd-apron-loose-copies-design.md`.
- Run in the user's own Chrome over the MobaXterm tunnel, dev server `localhost:5199` serving the `apron-loose-copies` working tree
  (`b00c5abb`), Claude driving claude-in-chrome. Screenshots timed out on this tab (as in fu 959's check); the checks read the store
  and the document through the page's own modules.
- Dev server only. The projects made are LEFT in place: `fu 931 check assembly placed twice` and `fu 931 check assembly off the origin`
  (each `+ New project`, then `replaceDocument` with the unit tests' fixture).

**Status: 3 PASS (2026-12-07), through the store's own `addApron` and `fitApron`.** No console errors.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The four-leg table as one assembly placed twice (`i2` at x 60, turned 90); the four loose aprons added through `i2`'s legs, then Fit on each | Each add `null`; the aprons stored once in the definition (4), placed twice (8); 16 recognised joints; 0 mortise faults; Fit writes nothing. Production refuses (`… placed more than once … make that copy unique first`). | PASS: `[null ×4]`, 4 stored, 8 placed, 16 joints, 0 faults; Fit `[null ×4]`, the document unchanged |
| 2 | Undo ×4; then the same assembly with `i2` MIRRORED: Add through `i2`, then through `i1` | Undo leaves no apron and no joint; through the mirrored placement `An apron can't join a leg inside a mirrored copy yet: …`, nothing written; through the plain one it plans (4 joints, both placements) | PASS: 0 aprons, 0 joints; the mirrored-copy sentence, the document object unchanged; through `i1` `null`, 4 joints |
| 3 | The table as an assembly placed ONCE at x 60: Front left – Front right | Plans, the apron between the legs (legs at x 45 and 73.5, 1-1/2" thick: apron from 46.5); 2 joints. Production refuses (`The apron's end wouldn't sit flat against …`). | PASS: `null`, apron at x 46.5 (length 27 to 73.5), 2 joints |

**After the final review's I1 fix (`53b3a241`), re-run in the page (planner only, nothing written):** the assembly placed twice
(`i2` turned 90), the four aprons through `i1` with Dominos 5 × 30: all four plan, 16 joints (before the fix the side pair refused,
8). PASS.
