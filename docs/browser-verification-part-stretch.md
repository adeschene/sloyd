# Browser verification: a stretch line for a single part (fu 545)

Date 2026-12-12. Dev server `localhost:5199` (branch `part-stretch-545`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome. A new project `fu 545 check: one-part stretch` (left in place): one flat part `Side` 30" × 10" × 3/4" with two
dados across its width at 10" and 20". Store read through the app's own module instance.

| # | Check | Expected | Seen | Result |
|---|---|---|---|---|
| 1 | Side selected | section headed `Stretch` right after Position; X and Z only (flat: thickness on Y) | `Stretch`; `Width (X)=30"`, `Depth (Z)=10"`; previous heading `Position` | PASS |
| 2 | Width (X) 36 at 15 from the left (typed in the UI) | preview `30" → 36": grows Side`; Stretch applies | preview as expected (screenshot); length 36, dados 10 (kept) and 26 (was 20); line field and guide cleared | PASS |
| 3 | Undo, redo | one entry each way | undo: length 30, dados 10/20; redo: 36, 10/26 | PASS |
| 4 | Line at 50 (outside) | refusal as a status, Stretch disabled; Cancel disarms | `The stretch line must be inside the selection.`, disabled; after Cancel no line field, length 36 | PASS |

Console: no errors. Noted, not new: a line THROUGH a dado (10-1/4") is not refused; the dado widens (`stretchCut`'s crossing growth,
parametric-resize spec §5), as it does for 2+ items.
