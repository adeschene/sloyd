# Browser verification — brad-point bottoms (fu 1081)

2026-12-14, branch `brad-point-1081`, the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel,
Claude driving claude-in-chrome (the tab in the background: read through the page's JS, no screenshots). Model
`claude-opus-5-5` (the stored setting); the key read only inside page JS, never returned.

## The test project (left in place)

`fu 1081 brad check` (`id_mxnue2dx_2`, schema 63): one 30 × 11¼ × ¾ side with four rows from the top face — 6 × ¼" brad
point, 6 × ¼" twist, 6 × ¼" flat (each ⅜" deep, 1¼" apart), and 2 × 1" brad point ⅜" deep (a large spur to see).

| Check | Result | Verdict |
|---|---|---|
| Properties: the Bottom select | Each row's select offers `Flat` / `Pointed (twist bit)` / `Brad point`, values `brad`, `pointed`, `flat`, `brad` | PASS |
| Properties: bench lines | `1/4" dia × 3/8" deep, brad point (tip 7/16")`, `… pointed (tip 1/2")`, the flat row unchanged, `1" dia × 3/8" deep, brad point (tip 5/8")` | PASS |
| Plans | renders, no console error; key lines A–D read the same words | PASS |
| Cut list | renders, no console error; the part diagram's notes read the same words (no side band: this part has no edge feature to open that view; the band is unit-tested) | PASS |
| The viewport, X-ray and a section through a hole (the look) | the user's eye: "Spur looks right" | PASS |

`parseDesign`'s one caller is `run.ts`, on the model's fresh output (the schema enforces `bottom`); no stored design is parsed, so fu 1078's `point` never reaches it.

## Compile probes (spec §6, fu 322)

| Probe | Schema | Result |
|---|---|---|
| (a) Refine's form: a custom solid, a custom sheet, a custom band type (8 `edging` keys) | 2,885 chars | HTTP 200, stop `max_tokens`, `req_011Ci2Q9y4soMXiMj8FFBS2p` |
| (b) Upper bound: 6 custom materials, 4 custom band types (14 keys) | 3,036 chars | HTTP 200, stop `max_tokens`, `req_011Ci2QAT6rLueEoX7Xe2Ruw` |

Generate's built-in form: 2,826 chars (2,794 with fu 1078's boolean). Both compiled on the first probe.

## Live Refine run (spec §8)

Through `runRefine` and the app's own `AnthropicClient` in the page (no project adopted). The input: a case, two 30 × 11¼ × ¾
sides each with two brad-point shelf-pin rows (¼" Ø, ⅜" deep, 8 holes 1¼" apart).

| # | Instruction | Result | Verdict |
|---|---|---|---|
| 1 | "Add two more shelf-pin holes to each row, continuing upward at the same spacing." (≈ $0.053) | All four rows 8 → 10 holes, each still `point: 'brad'`; no faults; change list `hole row on the inside face now 10 holes` ×4 | PASS |
| 2 | The same case with every row a twist bit (`point: true`): "Make the shelf-pin holes brad-point instead of twist-bit. Change nothing else." (≈ $0.019) | All four rows `point: 'brad'`, each its own id, everything else unchanged; no faults; change list `hole row on the inside face now brad point` ×4 | PASS (the model chose `"brad"` live) |
| 3 | Generate "A bookcase with adjustable shelves on shelf pins" (≈ $0.049) | 10 parts; both sides two rows of 48 × ¼" Ø, every row flat (no `point` key); no violations | PASS (the default stays flat with brad points taught) |

Paid calls: 2 probes + 3 runs = 5 of 10.
