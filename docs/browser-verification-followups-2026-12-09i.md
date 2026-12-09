# Browser verification — follow-ups branch `followups-2026-12-09i` (fu 536)

**Status: RUN 2026-12-09, 3/3 PASS; MERGED `d70b2aa8` and DEPLOYED 2026-12-09 (`index-CzdRjnEz.js`).** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09i`, schema 50) in the user's own
Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. One new project, `fu 536 check: typed gap and pitch
(2026-12-09)` (Short 4", Long 12", Mid 6", 4 × 1 flat, at x 0, 7, 30), made with `storage.createProject(…, { activate: false })`, opened by
`setActiveProject` and a reload; LEFT in place. All three selected; positions read back from the stored project after each click.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (gap) | `Spacing` 1 1/2, `Gap`, `Along X`. | By min: Short stays; Long's min to 4 + 1.5 = 5.5; Mid's to 4 + 3 + 12 = 19. | PASS. x 0, 5.5, 19. |
| 2 (pitch) | `Pitch`, `Spacing` 15, `Along X`. | Centres 2, 11.5, 22: Long's to 17 (x 11), Mid's to 32 (x 29). | PASS. x 0, 11, 29. |
| 3 (refusal) | `Spacing` 4, `Along X`. | Long's centre to 6 ([0,12]) overlaps Short: refused, `These parts would overlap with equal centres along X.`, nothing moved. | PASS. The sentence shown; x 0, 11, 29 unchanged. |
