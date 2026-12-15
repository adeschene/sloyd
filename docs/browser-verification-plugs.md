# Browser verification — plugs as cut-list pieces (fu 573)

2026-12-15, branch `plugs-573`, the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel, Claude
driving claude-in-chrome through the page's JS (the tab in the background). No paid calls. Overlays closed only by their own
scoped close button (`Close cut list`), never a page-wide "✕" match.

## The test project (left in place)

`fu 573 plugs check` (`id_mxnyxwvv_2`, schema 64): a 30 × 12 × ¾ walnut Top with two rows of 4 × 3/16" screws through under a
3/8" × 3/8" counterbore, one plugged as built.

| Check | Result | Verdict |
|---|---|---|
| Properties: the `Plugged` checkbox | shown on both counterbore rows (checked, unchecked); ticking the second through the UI stores `plug: true` | PASS |
| Bench lines | `3/8" counterbore × 3/8" deep, plugged` on a plugged row; the unplugged row unchanged | PASS |
| Cut list: the Plugs block | after the one part row, numbered 2: `8 × 3/8" dia × 1/2" long, Walnut, cut with a 3/8" plug cutter; glue in with the grain matched, trim flush`; the next section is Buying | PASS |
| Buying | no plug anywhere (decision C) | PASS |
| Head → Countersink on a plugged row | the head switched, the plug cleared (the user's ruling) | PASS |
| The Counterbored screw preset | adds a plugged counterbore (decision A), no alert | PASS |
| Saved | autosave at version 64, two `plug: true` rows, one countersink | PASS |

Observed (not changed: approved wording): the bench line runs on as `…, plugged in the thickness face (max side), …`, as the
pointed line does (`…, pointed (tip …) in the …`).
