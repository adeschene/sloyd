# Browser verification — placed dimensions in Save image (fu 622)

2026-12-12, the user's Chrome on the dev server (`localhost:5199`, branch `dims-in-save-image`), Claude driving. No paid runs.
Save image's PNG was caught in the page (`URL.createObjectURL` and a `.png` anchor's `click` wrapped for the check) and shown on
screen instead of downloaded; a reload removed the wrapper afterwards.

Project: a duplicate of `Placed dimensions check` (`… copy`): four parts, 14 placed dimensions, imperial.

| # | Check | Result |
|---|---|---|
| 1 | Perspective (the saved camera): the PNG carries all 14 labels where the screen shows them, the same look (dark fill, orange border and text, rounded); overlapping labels overlap as on screen. | PASS |
| 2 | Shelf hidden, orthographic: the Shelf's dimensions are absent on screen and in the PNG alike; the other four labels sit where the screen shows them. | PASS |
| 3 | Exploded: no lines and no labels in the PNG, as on screen. | PASS |
| 4 | A project with no placed dimensions (`fu 719 check: tenoned stool, re-raked 8° → 10° copy`): the PNG is produced as before. | PASS |
| 5 | After each save the screen comes back: 14 labels, Save image enabled. Console: no errors (two existing three.js deprecation warnings). | PASS |

A capture of a 14-dimension frame took about a second (a ~6 MB PNG at the screen's pixel ratio); an 800 ms wait was too short once.
One React "error occurred in the <div> component" warning was seen once, before the first save, after a page reload during the
session; it did not recur on a clean repeat of the same steps with the console watched from load (check 5).

Left in place (dev profile rule): the duplicate `Placed dimensions check copy` (its view reset: Shelf shown, explode 0).
