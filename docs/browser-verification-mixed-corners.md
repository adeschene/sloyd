# Browser verification: fu 503, box joints and dovetails on one part

Date: 2026-12-19. Dev server (`localhost:5199`, branch `mixed-corners-503` at `b2f737be`), the user's Chrome over their tunnel,
Claude driving. Project: "fu 503 check: drawer dovetailed front, box-jointed back" (new, imported as four plain boards through the
app's Import with a test-only file-picker shim in the page; left in place).

A drawer: Front and Back 13 × 6 × 3/4 on edge, the sides 16 × 6 × 1/2 on edge turned 90° between them. Jointed through the app's
own sections, never by script.

| # | Check | Result |
|---|---|---|
| 1 | Front + both sides, Dovetail the corners (defaults): "Dovetailed 2 corners: 4 tails, 1:8."; then Back + both sides, Box joint the corners at 1/2": "Jointed 2 corners: 12 fingers, 1/2" wide.", "Side left is now 3/4" longer.", "Side right is now 3/4" longer."; the viewport shows dovetails at the front corners and square fingers at the back, full height; no console errors | PASS |
| 2 | Cut list: the sides one row (2 ×, 17-1/2" × 6"), the box-joint line then the dovetail line; its sheet draws the finger diagram and both dovetail bench drawings (tail board's face, pin board's end grain) | PASS |
| 3 | Front + both sides again, Box joint the corners: "Front has dovetails in its length min end, where the box joints go — remove them first." (R1); nothing changed | PASS |
| 4 | All four, Overall size Height 8: preview `6" → 8": grows Front, Back, Side left, Side right`; Stretch: Back 16 notches, each side 8 (16 fingers at 1/2"), the dovetails kept (4 tails); no console errors | PASS |
| 5 | Undo: 6" with 12 / 6 / 6 cuts and every dovetail; Redo: 8" with 16 / 8 / 8; no console errors | PASS |
| 6 | After the review fix (`d3748c3c`, reloaded): Plans: the exploded view and the side's elevation draw fingers at the back end and dovetails at the front; the key reads `A Through dovetails, 4 tails, 1:8 (4×)` and `B Box joint, 16 fingers 1/2" wide (2×)`; no console errors | PASS |

6/6 PASS. Checks 1–5 ran at `b2f737be`; the later fix touches only the move-out (fu 982), which they do not exercise.
