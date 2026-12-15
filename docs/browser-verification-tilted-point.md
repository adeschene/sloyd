# Browser verification — points on tilted rows (fu 1079)

2026-12-14, branch `tilted-point-1079`, the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel,
Claude driving claude-in-chrome through the page's JS (the tab in the background). No paid calls.

## The test project (left in place)

`fu 1079 tilted point check` (`id_mxnwr0b4_2`): one 20 × 1½ × 1½ leg with four ¾" sockets from the top face, each tilted
0.2 toward the length's far end (11.3°): at 4" Pointed 1" deep, at 8" Brad point 1" deep, at 12" Flat 1" deep, at 16"
Pointed 1⅜" deep.

| Check | Result | Verdict |
|---|---|---|
| Properties: the Bottom select on tilted blind rows | shown on all four, values `pointed`, `brad`, `flat`, `pointed` | PASS |
| Bench lines | `3/4" dia × 1" deep, pointed (tip 1-1/4")…, depth measured along the bit`; `… brad point (tip 1-3/16")…`; the flat row unchanged | PASS |
| A breakthrough refused | the 1⅜" pointed socket: `— check: the point runs through the thickness`, note `The point runs through the thickness at this size.` | PASS |
| Plans, Cut list | render, no console error (no side band: the leg has no edge feature; the band is unit-tested) | PASS |
| The viewport, X-ray and a section through the sockets (the look) | the user's eye: "Points look right" | PASS |

**An incident in the check (Claude's error, repaired):** closing the Plans and Cut list overlays by clicking every "✕"
button on the page also clicked the four hole rows' delete buttons, so the user first saw a plain leg. Restored through the
store's own `undo` (exactly four steps, `past` → 0), re-read and confirmed saved before the user's look.
