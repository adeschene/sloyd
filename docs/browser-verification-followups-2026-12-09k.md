# Browser verification — follow-ups branch `followups-2026-12-09k` (fu 531)

**Status: RUN 2026-12-09, 3/3 PASS; MERGED and DEPLOYED 2026-12-09 (`9489361b`).** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09k`) in the
user's own Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. One new project, `fu 531 check: finished
sizes and hardware labels, a long project name (2026-12-09)` (Adjustable shelf for the upper carcase 29-1/4 × 10-1/2, one long edge
banded; Top 32 × 12, banded on one edge and both ends; Left side 30 × 11-1/4, unbanded; a 1/4" maple edging; two hardware types, a
long-named shelf pin and a screw), made with `storage.createProject(…, { activate: false })`, opened by `setActiveProject` and a
reload; LEFT in place. The sweep left the browser's remembered stock at 5160.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (finished) | Open Labels. | The two banded parts carry `Finished 32" × 12"` and `Finished 29-1/4" × 10-1/2"`; Left side and the 4 strips none; 7 labels; the toggle shown. | PASS. |
| 2 (hardware) | Tick `Hardware labels`. | 9 labels; two hardware labels after the parts: `Shelf pin, 5 mm brass, spoon style / 12 in all / Adjustable shelf for the upper carcase: 4; Left side: 8 / <project>` and `Screw #8 × 1-1/4" / 12 in all / Top: 8; Left side: 4 / <project>`. | PASS. |
| 3 (fit) | Every one of the 11 stocks, toggle on. | No filled cell overflows (the 1" stocks 5160 and 5161 carry the fifth line). | PASS. 0/9 on every stock. |
