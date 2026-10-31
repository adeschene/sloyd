# Browser verification: AI curves (fu 363)

2026-10-31, branch `ai-curves`, the dev server (`localhost:5199`) in the user's own Chrome over the MobaXterm tunnel, Claude
driving through claude-in-chrome. Model `claude-opus-5-5` (the stored setting). The key was read only inside page JS and never
returned. Readouts come from the stored project (`sloyd.project.<id>`, through `migrateDocument` and `flatDocument`), with
world forms from `worldCurves`. Every test project is left in the dev profile (the user's ruling, 2026-10-17).

## Compile probes (spec §3.3, fu 322)

| Probe | Schema | Result |
|---|---|---|
| (a) Refine's form: a custom solid, a custom sheet, a custom solid band type (8 `edging` keys) | 2,822 chars | HTTP 200, stop `max_tokens`, `req_011CgasZizY9hCFmnzx9bw7d` |
| (b) Upper bound: 6 custom materials, 4 custom band types (14 keys) | 2,963 chars | HTTP 200, `req_011Cgasacn1amWZzWvekwpy5` |

Generate's built-in form is 2,749 chars. Both forms compiled on the first probe, so no fallback was needed. The fixture was
re-captured, and both schema pins pass again (`56759f58`).

## Live runs (spec §9)

| # | Run | Stored result | Verdict |
|---|---|---|---|
| 1 | Generate "A hall table with arched aprons" (≈ $0.07) | 9 parts. Front/back aprons 39×5×¾: arch `-y/+z` (3, 36, 1.5). Side aprons 11×5×¾: arch `-y/+x` (2.5, 8.5, 1). No faults. Each pair linked (2 Shapes). Tapered legs. | PASS |
| 2 | Generate "A coffee table with rounded corners" (≈ $0.04) | Top 48×24×¾: four corners of radius 2, faces `±x/±z` (through the thickness). No faults. | PASS |
| 3 | Refine "Round the two front corners of Shelf 1 to a 1 inch radius" on a copy of "Checks — weight, labels, align"; Shelf 1 has ¼" solid walnut edging on its front edge (≈ $0.09, one repair round) | Two 25 mm corners at the front. The edging was REMOVED, and the change list says so ("edging on the front edge removed"). | PASS (B1 as designed) |
| 4 | Refine "Make it 4 inches longer" on run 1's project (≈ $0.04) | Top 44 → 48. Front/back aprons 39 → 43, arch re-placed to (3, 40, 1.5), and the change list says "now from 3" to 40"". Side aprons' arches come back exactly (2.5, 8.5, 1). Still 2 Shapes. No faults. | PASS |
| 5 | Refine "Add a bracket-foot cut-out to the bottom edge of both sides" on the same copy (≈ $0.04) | Both 30×12×¾ sides: arch `-y/+x` (2, 10, 2.5). Bottom raised 76 mm. Shelf 1's edging came back exactly, with no change line. No faults. | PASS |
| 6 | Generate "A Shaker side table" (≈ $0.04): the angle features after the enum grew | Legs: inside-face tapers (two faces each) toward `-y`, start 19, amount 0.5. Top: four ⅛" chamfers on its top edges. No curves, per the prompt default. | PASS |

**Run 3 in detail.** The original part had no curves, so its edging was authored (B1). Rounding the corners at the edged edge's
ends makes that band `needs-straight`: solid edging cannot follow a curve (`bandFaults`; checked in the page). The fault was fed
back as `Shelf 1's edging on +z needs a straight edge.`, and the model resolved it by dropping the edging, which the change list
reports. The instruction and the edging could not both stand. Nothing was lost silently.

Paid calls: 2 probes + 6 runs = **8 of 10** (≈ $0.32 for the runs).

## Load sweep

Every stored project in the dev profile (15 at the time) was run through the branch's `migrateDocument` read-only, three times.
The first sweep threw a `TypeError` (reading `length`) on 3 projects. The two later sweeps, one of them in the tab where the app
had booted normally, loaded all 15. A 15-second fingerprint of every `sloyd.*` key showed no writes in between. Not reproduced;
recorded here.
