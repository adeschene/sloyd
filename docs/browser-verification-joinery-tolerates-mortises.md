# Browser verification — joinery tolerates tenons and mortises (fu 905 round 1)

Spec `docs/superpowers/specs/2026-12-07-sloyd-joinery-tolerates-mortises-design.md`. To be run in the user's own Chrome over the MobaXterm tunnel, with the dev server at `localhost:5199` serving the `joinery-tolerates-mortises` working tree and Claude driving claude-in-chrome, the user watching.
- Dev server only, never production (the deployment rule).
- Work on a DUPLICATE of a dev project; projects made are LEFT in place. Never clear the dev profile (it holds the user's API key).
- ONE paid Add joinery run (within the 10 approved for this feature). The key never goes into chat.
- Mortises are read back from the store (JSON of each part's `mortises` before and after), not only from Properties.

**Status: NOT RUN.** Owed before or with the merge.

Expected numbers and notes come from the pinned tests (`src/generate/joints/alreadyJoined.test.ts`, `mortisedLeftAlone.test.ts`, `tapers.test.ts`), not from this page.

Setup: a table of four legs and four aprons, NO top, joined with Loose tenon the joints (select all, defaults). Duplicate it. In the duplicate add two (or four) PLAIN stretchers as ordinary boards spanning between the legs, well below the aprons, butting the legs' faces. Do NOT use Add stretcher: it writes round tenons, and `tenonRefusal` still refuses the whole project. (With a top, the mortised legs entering it are ruled out before the call too: expect `<Leg> → Top: left as a butt — <Leg> has mortises, so joinery leaves its size and place alone.` lines for those sites as well; copy review fu 972.)

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Open Add joinery on the duplicate. | No refusal (formerly `Add joinery can't join a part with a tenon or mortise yet: …`). The site list shows every site, the apron sites included; the estimate prices ONLY the stretcher sites. | NOT RUN |
| 2 | Run it (the one paid run). | The stretchers are joined (mortise-and-tenon or dado into the legs, the stretchers grown); each apron → leg site reads `<Apron> → <Leg>: left as it is — already loose-tenoned.` (D4; copy review fu 972), one line per site; no `mortises are in the way` line for an apron site. | NOT RUN |
| 3 | Store readback after the run (and Properties on one leg and one apron). | Every leg's and apron's `mortises` byte-identical to before; every apron's size and position unchanged; `looseTenonJoints` recognises the same joints as before the run (8 on a four-apron table); 0 mortise faults. | NOT RUN |
| 4 | Section view (and X-ray) through a leg at a stretcher's height and at an apron's height. | No joinery pocket runs through or meets a loose mortise; the stretcher's pocket sits clear of them. | NOT RUN |
