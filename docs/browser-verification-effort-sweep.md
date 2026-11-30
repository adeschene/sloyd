# Paid check: the effort retune (fu 887), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome. Decision (the user's, by eye): Opus 5.5 stays at `medium`, Sonnet 5.5 moves to
`high`.** Effort is now per model (`EFFORT_BY_MODEL` in `src/llm/anthropic.ts`, spec §5.2's "effort fixed per model"). The first
record of this check (`007d0398`) said "keep `medium` on both"; the user's look at the designs overturned it. Run 8 confirms the change. DEPLOYED 2026-11-30 as `f256f906` (`index-CqVjbCD8.js`).

Setup: the dev server (`localhost:5199`) serving `master`, in the user's own Chrome. Claude drove it through claude-in-chrome, using
the user's own key. `EFFORT` was switched by editing the constant (Vite hot reload). A temporary `[sweep]` console line in `complete()`
logged model, effort, stop reason, wall time and `usage`, and was removed afterwards (`git diff` empty before the comment edit).

Paid: **8 Generate clicks (11 API calls, about $0.79 as shown)**, within the 10-run ruling (2026-10-22); 2 left unspent. Settings was set to
Sonnet 5.5 for runs 4–5 and 8, and back to Opus 5.5 afterwards. Each result is a new project in the dev profile, left in place (inv 36).
Production untouched.

Every run used the same request: `A Shaker side table with an 18in square top, one drawer under the top, and four tapered legs`,
1 generation, Max height 28, everything else Any / Moderate.

| # | Model | Effort | Calls | Repair | Wall (s) | Out tokens (thinking) | Shown |
|---|---|---|---|---|---|---|---|
| 1 | Opus 5.5 | medium | 1 | none | 38.1 | 4,335 (2,233) | ≈ $0.12 (incl. the cache write) |
| 2 | Opus 5.5 | low | 2 | 5 issues, 1 round | 26.3 + 16.6 = 42.9 | 3,211 (1,179) + 2,285 (249) | ≈ $0.13 |
| 3 | Opus 5.5 | high | 1 | none | 48.2 | 5,633 (3,367) | ≈ $0.11 |
| 4 | Sonnet 5.5 | medium | 2 | 1 round (first call did not think: 0 thinking tokens) | 7.2 + 26.4 = 33.6 | 1,204 (0) + 3,868 (1,915) | ≈ $0.07 |
| 5 | Sonnet 5.5 | high | 2 | 2 issues, 1 round | 43.4 + 35.1 = 78.5 | 6,384 (4,399) + 5,177 (3,185) | ≈ $0.13 |
| 6 | Opus 5.5 | low | 1 | none | 28.7 | 3,294 (1,335) | ≈ $0.07 |
| 7 | Opus 5.5 | medium | 1 | none | 38.0 | 4,533 (2,434) | ≈ $0.09 |
| 8 | Sonnet 5.5 | high (sent by `EFFORT_BY_MODEL`) | 1 | none | — | 5,033 (3,057) | ≈ $0.07 (incl. the cache write) |

Every call ended `end_turn`. None came near `MAX_TOKENS` (largest 6,384). No fallback ran (one `message` iteration each).
Changing effort did not cost the cached prefix: every call after run 1 on a model read 6,490 cached tokens.

**By eye (the user, 2026-11-30): five of runs 1–7 drew good tables, essentially the same; two were bad "in subtle but real
ways".** The user viewed them bottom to top in the project menu, which lists newest first. Before any was opened that order was
generation order, so the bad two were runs 3 and 4. (Matching saved times to opening order instead gives runs 2 and 4; the list shifted
as projects were opened, so this cannot be settled now.) Either way:
- **Sonnet `medium` (run 4) was bad, and Sonnet `high` (run 5) was good.** Run 4's first call did no thinking at all. Sonnet moves to
  `high`, at about twice Sonnet `medium`'s tokens, still about Opus `medium`'s cost ($0.07–$0.13 here against Opus's ~$0.09).
- **Opus `medium` was good 2 of 2 (runs 1, 7).** One of Opus `low` (run 2) and Opus `high` (run 3) drew the other bad table; neither
  beat `medium`. Opus stays at `medium`.
- The numbers alone had pointed to "keep `medium` on both": repairs and cost do not see what the user saw. Design quality needs the
  user's eye.
- Limits: one prompt, n = 1–2 per level, Generate only. Refine and joinery share the per-model setting and were not swept. The
  before-you-run estimate (Refine and joinery only) uses output ratios measured on Opus `medium`. Sonnet `high` roughly doubles output,
  which the estimate's high end allows for (`HIGH_OUTPUT_HEADROOM` 2) but its low end may now undershoot on Sonnet (record-only). Run 8's
  6.5k output is far from `MAX_TOKENS` 64,000; a Refine at the 60-part cap is unmeasured at Sonnet `high`.

**Run 8, the confirmation (after the change, temporary log line again, removed):** Sonnet 5.5 sent `high`. One call with no repair,
`end_turn`. The table is the newest project in the dev list; owed: the user's eye on it.

Owed to the user, by eye: run 8's table (the newest Shaker side table in the dev list).
