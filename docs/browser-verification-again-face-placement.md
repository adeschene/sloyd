# Browser verification — Again keeps each joint's face placement (fu 957)

Spec `docs/superpowers/specs/2026-12-05-sloyd-again-keeps-face-placement-design.md` (its "Browser" paragraph and *Amendments during
execution*). The user's own Chrome over the MobaXterm tunnel, dev server `localhost:5199` serving the `again-face-placement` working tree,
Claude driving claude-in-chrome. Dev server only: never production (the deployment rule). Projects made are LEFT in place; never clear the
dev profile. Mortises read back from the store; faults by `mortiseFaults` on every stored mortise.

**Status: rows 1–2 PASS (2026-12-06, branch head `d8e176ae`, dev server, the user's Chrome).** Checks ran on DUPLICATES, so the fu 951 projects (still owed their X-ray rows) are untouched: `fu 951 check 8in rails copy` and `fu 951 check 4in rails copy`, both LEFT in place. Read back from the store with mortise ids ignored, because Again re-issues ids. "Strays" means a Shape or rail mortise that no `looseTenonJoints` pair claims. Each linked leg carries all of the Shape's mortises, so per-leg copies at other corners are not strays.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | On the dev profile's `fu 951 check 8in rails` (a typed-2 plan): select all, Loose tenon again with Rows Auto | every mortise reads back unchanged (the thickness-face ones still offset DOWN 33/16", every `long` 2") | PASS: all 48 world mortises unchanged apart from their ids. Width face at 24, thickness face at 21.9375, every `long` 2. 8 joints, 0 faults, 0 strays. |
| 2 | A NEW project with the 4" linked table (duplicate `Linked loose table (unturned)`, rails 4" wide): plan with Rows Auto, then Loose tenon again with Rows Auto | every mortise unchanged, centred at 26 (`long` 2), 0 faults, 0 strays | PASS: run on the 4" copy. First its typed-2 joints were removed, then it was planned with Rows Auto: 8 joints, every mortise centred at 26 with `long` 2. Again with Rows Auto, run TWICE: unchanged both times ("Loose-tenoned 8 joints again."), 0 faults, 0 strays. 5 undo entries confirm every action ran. |
| 3 | Extra: the 4" copy as stored (a typed-2 plan, narrowed to 1-1/8" and offset DOWN 19/16"), Again with Rows Auto, BEFORE row 2's removal | unchanged: the reverse flow that the plan's first rule broke | PASS: unchanged ("Loose-tenoned 8 joints again in 2 rows."). Width face at 26, thickness face at 24.8125, every `long` 1.125. 0 faults, 0 strays. |
