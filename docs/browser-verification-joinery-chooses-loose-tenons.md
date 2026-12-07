# Browser verification — joinery chooses loose tenons (fu 905 round 2)

Spec `docs/superpowers/specs/2026-12-07-sloyd-joinery-chooses-loose-tenons-design.md` (and its *Amended (implementation)* block). To be run in the user's own Chrome over the MobaXterm tunnel, with the dev server at `localhost:5199` serving the `joinery-chooses-loose-tenons` working tree and Claude driving claude-in-chrome, the user watching.
- Dev server only, never production (the deployment rule).
- Work on a DUPLICATE of a dev project; projects made are LEFT in place. Never clear the dev profile (it holds the user's API key).
- TWO paid Add joinery runs at most (within the 10 approved for this feature). The key never goes into chat.
- Mortises are read back from the store (JSON of each part's `mortises` before and after), not only from Properties. Use the store module the page itself loaded (`/src/store/store.ts?t=…`; a plain `import('/src/store/store.ts')` gives a second store the UI does not read).
- The model's choices are recorded AS THEY COME: a run where it picks no loose tenon is a result, not a failure (the rule of thumb leaves it the choice). Do not re-run to get one.

**Status: NOT RUN.**

Expected numbers and notes come from the pinned tests (`src/generate/joints/runJoinery.test.ts` "round 1's table, loose at the stretchers", `looseBuild.test.ts`, `looseOffered.test.ts`), not from this page.

Setup A: round 1's dev project `fu905 check: loose table + stretchers` (four 28" legs 1.5" square, four on-edge aprons loose-tenoned by the planner, two PLAIN stretchers 17" × 2" × 3/4" at y 6, no top). Duplicate it. Setup B: a fresh frame, NOT linked (no `linkByRole`, no Generate): two 1-1/2" square posts and two rails 3" × 3/4" between them (one high, one low), plain, no mortises anywhere. Duplicate it before the run.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Setup A's duplicate: open Add joinery, then run it (paid run 1). | Before the run: no refusal; the estimate prices only the stretcher sites; each stretcher site's `Allowed:` list includes `loose-tenon` (read from the narrowed sites), and the call's message opens with `The design already uses loose tenons.` (read from the request or `siteMessage`). After: the eight apron sites read `<Apron> → <Leg>: left as it is — already loose-tenoned.`; the summary counts the stretchers' joints by kind (`loose tenon` / `loose tenons` if the model chose them); any loose site the build skipped reads `<enter> → <receive>: left as a butt — <reason>.`. Record the model's choices as-is. | |
| 2 | Setup B's duplicate: open Add joinery, then run it (paid run 2). | No `The design already uses loose tenons.` line (no loose pair yet); every rail → post site offers `mortise-tenon` and `loose-tenon` (rule of thumb: the model should prefer mortise and tenon). Record the model's choices as-is: a loose choice is joined through the Loose tenon planner (rails keep their length); a mortise-and-tenon choice grows the rail as before. | |
| 3 | Store readback after each run (and Properties on one post and one rail). | Every loose choice the run reports as joined is a pair `looseTenonJoints` recognises across that contact; 0 `mortiseFaults` over every mortise; every LOOSE-joined part's size and position unchanged (deltas 0; only cut-tenon parts grow); in run 1, every apron's and leg's pre-existing mortises JSON-identical to before and the pair count = 8 + the stretcher pairs; no mortise on a part or at a contact the model did not choose loose. | |
