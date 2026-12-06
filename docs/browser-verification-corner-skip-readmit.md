# Browser verification — re-admitting a joint whose blamer was skipped (fu 953)

Spec `docs/superpowers/specs/2026-12-06-sloyd-corner-skip-readmit-design.md`. Run in the user's own Chrome over the MobaXterm tunnel, with the dev server at `localhost:5199` serving the `corner-skip-readmit` working tree and Claude driving claude-in-chrome.
- Dev server only, never production (the deployment rule).
- Projects made are LEFT in place. Never clear the dev profile.
- Mortises are read back from the store. Faults come from `mortiseFaults` on every stored mortise.

**Status: rows 1–2 PASS (2026-12-06, branch head `8435bc8e`, dev server, the user's Chrome); row 3's numbers read back, its look owed to the user by eye.**

The tables were built in the page the way the unit tests build them: `linkedTableDocument(true)` plus `apronPlan`'s four rails at 1" thick, with the mortises dropped. Each table went into a NEW project (`+ New project`, then `replaceDocument`): `fu 953 check sides first` and `fu 953 check front first`. Both are LEFT in place. Rows 2 and Thickness 1/4" were set through the panel's own controls, and each action was run with its `Loose tenon the joints` button. Strays were counted the test's way (`strays`, per storage key).

Production's expected numbers for both orders come from a probe that runs the same fixture through `looseTenonPlan` in the production (`cc8f1208`) and branch trees:
- Sides first: production 4 + 0, the branch 4 + 2.
- Front and back first: 2 + 4 in both.

Table: legs one Shape (`Linked loose table (unturned)`, duplicated); rails 9" front (Rail 0), 2-5/16" back (Rail 1), 7" sides (Rail 2, Rail 3), each 1" thick; Rows typed 2, Thickness 1/4".

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Select the legs and the SIDE rails and run Loose tenon the joints. Then select the legs and the front and back rails and run it again. | Action 1: 4 joints. Action 2: 2 joints, the back rail's. The front rail is skipped at both legs with a `meets … inside Front left/right` message. The skip list does not name the back rail. 0 faults, 0 strays. | PASS. Action 1 `Loose-tenoned 4 joints in 2 rows.` Action 2 `Loose-tenoned 2 joints in 2 rows.`, skipping Rail 0 at Front left (`width max edge … would meet …`) and Front right (`width min edge …`), word for word the test's pin; the back rail is not named. 6 joints, 0 faults, 0 strays. |
| 2 | On a fresh duplicate, the same two actions with the front and back first. | The same as production: no change from this round. | PASS, as production: action 1 made 2 joints and skipped Rail 1 at both back legs (`would meet the Rail 0 – Front left/right joint's mortise`); action 2 made 4 joints with no skips. 0 faults, 0 strays. |
| 3 | By eye, in X-ray: Back left and Back right after row 1. | The back rail's mortises sit high on the legs, clear of the sides' mortises, which are offset DOWN. | Read back: the back rail's mortises are on the width face, 1-13/16" long, centred at 26-27/32" (25-15/16" to 27-3/4", just under the 28" top). The sides' are on the thickness face, 2" long, centred at 22-7/16" (21-7/16" to 23-7/16"). About 2-1/2" of wood between them. The X-ray look is OWED to the user (`fu 953 check sides first`, back legs selected). |
