# Browser verification — code review R14, panels not read (fu 885)

2026-11-24, the dev server (`localhost:5199`) in the user's Chrome over the tunnel, Claude driving; branch `panels-r14`.

Project left in place (dev rule): **R14 stretch units** (`apronTable` from `stretchFixtures.ts`, 9 parts, loaded into a new empty
project; stretched to 1300 mm wide by check 1).

| # | Check | Result |
|---|---|---|
| 1 | Metric project, all parts selected; Overall size Width (X) typed `1300` (arms a stretch); switched to inches with the toolbar's `in` button: the field reads `51-3/16"` and the preview `48" → 51-3/16": grows Front apron, Back apron, Top · moves 3 · 3 stay` (it once read 1300"); Stretch: the table is 51.181102…" wide, exactly 1300 mm | PASS |
| 2 | One part selected; More → Copy in a row…; Count 100, Gap 200" (a 24918" row); Apply: the banner says the change wasn't made (past 10,000"), no part was made, and the form stays open with Count 100 (it once closed) | PASS |

Note on driving: a synthetic Enter did not commit the Gap field, and two attempts hit the "Gap" mode radio (whose DOM `value` was
written, nothing stored); real key presses into the text field did.
