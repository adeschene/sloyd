# Browser verification — the Plans round (fu 869, 638, 870)

**Status: RUN 2026-11-29/30 in the user's Chrome: 8/8 PASS** (4 and 7 judged by the user's eye). MERGED and DEPLOYED 2026-11-30 as `93cc1d7b` (`index-CT2udVlk.js`).
Built on branch `plans-round` (`8ec6d95c..20e25610`: the records commit `daa6c465`, the final review's fix wave `20e25610`; then fu 891 `481d422a`, `7b3d95a4`). Gates at the records commit: `npm run build` exit 0; `npm test` 503 files, 16249 tests passed, 2 todo (all green). At the fix wave: `npm run build` exit 0; `npm test` 503 files, 16342 passed, 2 todo (all green). The touching-drawers fix (fu 891, after `7a69fe36`): `npm run build` exit 0; `npm test` 503 files, 16347 passed, 2 todo; at `7b3d95a4`: build exit 0, 503 files, 16348 passed, 2 todo.

Dev server (`vite --port 5199 --strictPort`, origin `http://localhost:5199`) serving branch `plans-round`, in **the user's own
Chrome** over the MobaXterm tunnel, Claude driving through claude-in-chrome. No paid call; production is not touched.

**Projects (dev profile, the user's).** `Uneven Plans check` and `Lipped check`. Work on DUPLICATES of them (the dev rule: never
clear the dev profile, test projects are left in place, read a check's record before reusing one). `localStorage` is not cleared.

| # | Check | Result |
|---|---|---|
| 1 | `Uneven Plans check`, drawer D: the Plans key prints ONE `Box joint, 7 fingers 3/4" wide` line for the drawer, and the front's plain 1/2" is untagged (its tag zone stops at the shared span) | **PASS** (`Uneven Plans check copy`): one `Box joint, 7 fingers 3/4" wide (2×)` line; D is jointed at its two front corners only, so `(2×)` is right. The tags sit on the jointed span; the plain 1/2" is untagged. |
| 2 | The cut list's front line carries `(plain wood beyond)` (D's sides print the same 7 fingers) | **PASS**: D Front reads `(plain wood beyond)`; D's sides print 7 fingers 3/4". |
| 3 | Every drawer shows one tag per corner (Front, Side, Plan), and the key reads `(4×)` | **PASS** on a new four-corner drawer (`Plans walk 18 — corner pair copy`, Assembly 1, 8 fingers 1/2"): `(4×)`, four tags, none merged (R12). |
| 4 | `Lipped check`: Tape snaps at the pins' shoulders and at the tails' socket floors (the corners fu 870 found missing on the side boards) | **PASS** (the user's eye, `Lipped check copy`): snaps where expected. |
| 5 | The console has no errors | **PASS**: none through a reload and Plans and Cut list on all three copies. |
| 6 | The far corners' tags in Side or Plan (R11, the user's confirmation): a box-jointed drawer's two near corners tag in Front, the two far corners tag in Side or Plan, since they are hidden in Front. Acceptable, or should a corner prefer one view? | **PASS**: near corners tag in Front; the far corners one in Side, one in Plan (R11 confirmed by the user). |
| 7 | Tape at an uneven tails part's margin corner (R13, the user's confirmation): the corner where a half-pin socket meets the plain margin offers a snap point. Wanted? | **PASS** (the user's eye): snaps where expected (R13 confirmed). |
| 8 | Touching drawers (fu 891, built by the user's ruling): two box-jointed drawers touching side by side (a duplicate moved flush) — every corner keys as a corner (none as a lone part end), the shared-plane corners included, and drawer D's Front still prints its 7-finger line | **PASS**: D copied in a row (+X, gap 0); both Fronts share one cut-list row with `(plain wood beyond)` at both ends. |

Notes: R12 (two different box corners with the same letter never distance-merge) shows in check 3 as tags kept apart; confirm it
reads right alongside 6 and 7. Follow-up 891 holds the residue.
