# Browser verification — an untouched angle cut echoes through Refine to the bit (fu 877 F2), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 3/3 PASS.** On `master`; DEPLOYED 2026-11-30 as `85451160` (`index-XqPO41AH.js`). Gates: `npm run build` exit 0; `npm test` 504
files, 16389 passed, 2 todo (the `curvesPerf` timing guard failed once under load, 34/34 alone).

Dev server (`localhost:5199`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome. **One paid Refine**
(≈ $0.04, claude-opus-5-5; 1 of the 10 approved for this feature). Production untouched. **Projects (dev profile, left in place):**
`F2 check (12° rails)` (imported; the file is `tmp/fu-877-f2/f2-12deg-rails.sloyd`: two flat oak rails, 24" long, 3/4" thick, `Wide`
2-3/4" and `Narrow` 1-1/2" wide, each mitered 12° at its min end across its width — the unit tests' reproducing pair) and its result,
`F2 check (12° rails) — refined`.

| # | Check | Result |
|---|---|---|
| 1 | Refine with "change nothing", the result's cuts | **PASS**: `No changes.`, `0 new issues`; stored: `Wide` `[[0,0],[2.75,0.5845305445925608]]`, `Narrow` `[[0,0],[1.5,0.31883484250503313]]`, both exactly the original. |
| 2 | The same echo replayed in the page through the dev modules, with the slope half of the map alone (before F2) | **PASS (the check discriminates)**: `Narrow` comes back `0.3188348425050332`, an ulp off; with the depths, exact. |
| 3 | The console | **PASS**: no errors. |

The Import was driven by handing the file to the app's own file input in-page (the native picker cannot be driven); nothing in the
app was changed.
