# Browser verification — follow-ups branch `followups-2026-12-09j` (fu 528)

**Status: RUN 2026-12-09, 5/5 PASS (row 5 after two fixes it found); MERGED `44bea8e0` and DEPLOYED 2026-12-09 (`index-D-XHUY3F.js`).** Run on the dev server (`localhost:5199`, branch
`followups-2026-12-09j`) in the user's own Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. One new
project, `fu 528 check: label stocks, a long project name for the foot (2026-12-09)` (four parts, one named `Left side panel of the upper
carcase`), made with `storage.createProject(…, { activate: false })`, opened by `setActiveProject` and a reload; LEFT in place. The
browser's `sloyd.labels.v1` now holds the typed stock from row 4 (dev profile; left).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (presets) | Each of the 11 stocks in turn; every cell's box against its geometry; filled cells' overflow. | Cells at `left + col·colPitch`, `top + row·rowPitch`, the label's size; no filled cell overflows. | PASS. Worst error 0.00 px (Letter), 0.01 px (A4); 0/4 overflow on every stock; 30, 20, 14, 10, 6, 24, 21, 18, 16, 14, 8 cells. |
| 2 (Custom starts) | From 5163, choose `Custom — your sheet's sizes`. | The fields show 5163's numbers (2 × 5, 4" × 2"); 10 cells. | PASS. |
| 3 (refusal) | Rows 6. | Refused in the field, `The labels run 1-1/2" past the bottom edge of the page.`; still 10 cells. | PASS. |
| 4 (fits) | Label height 1-1/2", Down pitch 1-1/2", Rows 6. | 12 cells, the last ending 0.5 + 6 × 1.5 = 9.5" down; 8pt; no overflow; stored. | PASS. 12 cells, 9.5000"; 10.67 px (8pt); 0 overflow. |
| 5 (layout, remembered) | Reopen Labels after a reload. | Opens on Custom, 12 cells; the fields above the page, full width. | FAIL first: the fields' class `labels-custom` matched the sheet's own stock class, laying the sheet out as a row of 117 px columns; and the stored record carried the stock's id, name and unit. Fixed (`5a787bc8`: `labels-custom-fields`; only the geometry stored), tests added and mutated. Re-run PASS: Custom, 12 cells, 9.5"; header 814 px, fields 814 × 120, page 816 × 1056. |

Found after the run, not in the browser: a typed `0` size passed `customFault` (then read back as malformed). Fixed `6e15149e` (a 1/16"
floor in the fields and the decider), unit-tested and mutated.
