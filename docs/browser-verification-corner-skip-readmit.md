# Browser verification — re-admitting a joint whose blamer was skipped (fu 953)

Spec `docs/superpowers/specs/2026-12-06-sloyd-corner-skip-readmit-design.md`. Run in the user's own Chrome over the MobaXterm tunnel, with the dev server at `localhost:5199` serving the `corner-skip-readmit` working tree and Claude driving claude-in-chrome.
- Dev server only, never production (the deployment rule).
- Projects made are LEFT in place. Never clear the dev profile.
- Mortises are read back from the store. Faults come from `mortiseFaults` on every stored mortise.

**Status: not run.**

Table: legs one Shape (`Linked loose table (unturned)`, duplicated); rails 9" front (Rail 0), 2-5/16" back (Rail 1), 7" sides (Rail 2, Rail 3), each 1" thick; Rows typed 2, Thickness 1/4".

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Select the legs and the SIDE rails and run Loose tenon the joints. Then select the legs and the front and back rails and run it again. | Action 1: 4 joints. Action 2: 2 joints, the back rail's. The front rail is skipped at both legs with a `meets … inside Front left/right` message. The skip list does not name the back rail. 0 faults, 0 strays. | |
| 2 | On a fresh duplicate, the same two actions with the front and back first. | The same as production: no change from this round. | |
| 3 | By eye, in X-ray: Back left and Back right after row 1. | The back rail's mortises sit high on the legs, clear of the sides' mortises, which are offset DOWN. | |
