# Browser verification — the design form learns `point` (fu 1078)

2026-12-14, branch `design-point-1078`, the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel,
Claude driving claude-in-chrome (the tab in the background: read through the page's JS, no screenshots). Model
`claude-opus-5-5` (the stored setting); the key read only inside page JS, never returned.

## Compile probes (spec §8, fu 322)

| Probe | Schema | Result |
|---|---|---|
| (a) Refine's form: a custom solid, a custom sheet, a custom band type (8 `edging` keys) | 2,853 chars | HTTP 200, stop `max_tokens`, `req_011Ci2JXbk9RwDcSD1xq6M6g` |
| (b) Upper bound: 6 custom materials (4 solid, 2 sheet), 4 custom band types (14 keys) | 3,004 chars | HTTP 200, stop `max_tokens`, `req_011Ci2JXzbKaqb1Pr4JoATF7` |

Generate's built-in form: 2,794 chars (2,759 before). Both compiled on the first probe; no fallback.

## Live Refine runs (spec §11)

Through `runRefine` and the app's own `AnthropicClient` in the page (the real run loop and client; no project adopted).
The input: a case, two 30 × 11¼ × ¾ sides each with two pointed shelf-pin rows (¼" Ø, ⅜" deep, 8 holes 1¼" apart).

| # | Instruction | Result | Verdict |
|---|---|---|---|
| 1 | "Add two more shelf-pin holes to each row, continuing upward at the same spacing." (≈ $0.053) | All four rows 8 → 10 holes, each still `point: true`; no faults; change list `hole row on the inside face now 10 holes` ×4 | PASS (before fu 1078 each came back flat) |
| 2 | "Make the shelf-pin holes flat-bottomed instead of pointed. Change nothing else." (≈ $0.019) | All four rows flat, no `point` key, everything else unchanged; no faults | PASS, but the change list was EMPTY: fixed on the branch (`now flat-bottomed`), the same result re-read through the fixed diff gives `hole row on the inside face now flat-bottomed` ×4 |

| 3 | Generate "A bookcase with adjustable shelves on shelf pins" (after the deploy, on master; ≈ $0.079) | 10 parts; both sides two shelf-pin rows of 47 × ¼" Ø, every row flat (no `point` key); no faults | PASS (the prompt's default) |

Paid calls: 2 probes + 3 runs = 5 of 10.
