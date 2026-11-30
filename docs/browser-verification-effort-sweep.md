# Paid check: the effort retune (fu 887), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome. Decision: keep `medium` on both models (no code change).** The only change is the
measured reason, now in `EFFORT`'s doc comment in `src/llm/anthropic.ts`.

Setup: the dev server (`localhost:5199`) serving `master`, in the user's own Chrome. Claude drove it through claude-in-chrome, using
the user's own key. `EFFORT` was switched by editing the constant (Vite hot reload). A temporary `[sweep]` console line in `complete()`
logged model, effort, stop reason, wall time and `usage`, and was removed afterwards (`git diff` empty before the comment edit).

Paid: **7 Generate clicks (10 API calls, about $0.72 as shown)**, within the 10-run ruling (2026-10-22); 3 left unspent. Settings was set to
Sonnet 5.5 for runs 4–5 and back to Opus 5.5 afterwards. Each result is a new project in the dev profile, left in place (inv 36).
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

Every call ended `end_turn`. None came near `MAX_TOKENS` (largest 6,384). No fallback ran (one `message` iteration each).
Changing effort did not cost the cached prefix: every call after run 1 on a model read 6,490 cached tokens.

**Reading (decision rule written before the runs):** keep `medium` unless `low` is clearly cheaper or faster with no added repairs,
or `medium` shows repairs that a higher level removes.
- **Opus:** `medium` was clean 2 of 2 (~38 s, ~$0.09 like-for-like). `low` is ~25% cheaper and ~9 s faster when clean, but needed a
  repair round in 1 of 2 runs, which made that run dearer and slower than `medium`. `high` was clean but ~30% dearer and ~10 s
  slower, with nothing for `medium` to fix. **Keep `medium`.**
- **Sonnet:** `high` (its API default) still needed a repair and took about twice the tokens and time of `medium`. That gives no
  reason for a per-model level (spec §5.2 allows one). **Keep `medium`.**
- Limits: one prompt, n = 1–2 per level, Generate only. Refine and joinery share the constant and were not swept. The repair rate
  is what decides, and it cannot be estimated from two runs; a later sweep should use several prompts. `estimate.ts`' shapes were
  measured at `medium` and stay valid.

Owed to the user, by eye (optional): the seven designs are in the dev project list (Shaker side table, one per run). Comparing the
low and high designs against the medium ones is the only quality judgment this check could not make.
