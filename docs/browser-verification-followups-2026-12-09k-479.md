# Browser verification — follow-ups branch `followups-2026-12-09k-479` (fu 479, schema 51)

**Status: RUN 2026-12-09, 5/5 PASS; NOT merged.** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09k-479`) in the
user's own Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. One new project, `fu 479 check: a typed
stretcher depth (schema 51, 2026-12-09)` (two plumb oak legs 1-1/2" × 1-1/2" × 16", axes 12" apart, Leg A at x 0, Leg B at x 12),
made with `storage.createProject(…, { activate: false })`, opened by `setActiveProject` and a reload; LEFT in place (Leg B ends at
x 12-1/2, raised 1/4"; the rung typed 1/2" into Leg A). Stored state read from the project's own `localStorage` key after each step.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fields) | Select both legs, Height 6, `Add stretcher`. | A 12" rung; its panel shows `Depth into Leg A` and `Depth into Leg B`, both `3/4"`; no reset button. | PASS. |
| 2 (type) | Type `1/2` + Enter in `Depth into Leg A`. | Saved at version 51; rung 11-3/4" at x 1; `min` tenon length 1/2", depth 1/2"; Leg A's socket 1/2", Leg B's 3/4"; the field reads `1/2"`; button `Depth into Leg A: back to the leg's axis` shown. | PASS. |
| 3 (Fit keeps it) | Leg B: X 12-1/2, then Y 1/4 (stale: `No longer fits Leg A and Leg B — Fit the stretcher again.`); `Fit the stretcher again`. | Rung 12-1/4" at x 1; Leg A's socket still 1/2", tenon depth 1/2" kept; fields `1/2"` and `3/4"`. | PASS. |
| 4 (reset) | `To the leg's axis`. | Depth key gone; rung 12-1/2" at x 3/4; both sockets 3/4". | PASS. |
| 5 (undo) | Undo. | Back to check 3's state exactly (12-1/4", depth 1/2", socket 1/2"); the field `1/2"`. | PASS. |

Not exercised in the browser (unit-tested only): the linked-rung closure (`store.stretcherDepth.test.ts`), the refusals.
