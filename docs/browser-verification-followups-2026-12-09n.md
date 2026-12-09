# Browser verification — follow-ups branch `followups-2026-12-09n` (fu 672, a shape-mate's patch)

**Status: RUN 2026-12-09, 2/2 PASS; MERGED `7ea61c3e`, DEPLOYED 2026-12-09.** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09n`) in the
user's own Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. fu 672 is latent (no UI path sends a feature
list through `updateBoard`; `store.mateFeatures.test.ts` covers it), so this check covers what the change could break: the shared
edits a mate still takes, and those it now gets through the Shape alone. One new project, `fu 672 check: a mirrored linked pair
(2026-12-09)` (a chiral rail, `chiralAngled('flat')` plus a hole row, used by Left and by Right MIRRORED); LEFT in place.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (size) | Select Right (mirrored) → Width 6 → 5, Enter. | The Shape's width 5; both parts 5 wide, each still at its own min corner; no error. | PASS (stored: width 5, Left [0,0,0], Right [0,0,10]). |
| 2 (material) | Material → Oak. | The Shape's material `oak` (a mate no longer gets `material` itself; the target's write reaches it); both users still on `s1`, Right still mirrored. | PASS. |
