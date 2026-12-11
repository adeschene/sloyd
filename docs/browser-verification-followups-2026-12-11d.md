# Browser check — follow-ups 2026-12-11d (fu 271, rough lumber in quarters)

2026-12-11, the user's Chrome over the MobaXterm tunnel, dev server `localhost:5199` on branch `followups-2026-12-11d` (after the
final-review fix wave, `921a84f5`). A NEW dev project, `fu 271 check: rough quarters` (left in place): six walnut parts set up
through the app's store (the page's own `store.ts?t=…` module: a plain `import('/src/store/store.ts')` returned a second store, the
HMR trap), 48 × 6 at 3/4" and 5/8", 24 × 6 at 13/16", 21 mm, 1-1/2" and 4". Walnut stored as board-foot, no price, waste 1.3, no
`rough` key. The checkbox ticked and unticked by click, Save clicked.

| # | Check | Result |
|---|---|---|
| 1 | Default (no `rough` key): Buying `Walnut — 4/4 (5/8", 3/4", 13/16" parts): buy 6.50 bd ft (5.00 bd ft net × 1.3) · no price` (720 in² × 1") | PASS |
| 2 | The 13/16" and 21 mm parts share ONE cut-list group (`Walnut — 13/16"`, 2 ×, 1.64 bd ft) but Buying splits them: 13/16" in 4/4, 21 mm in `Walnut — 5/4 (13/16" parts): buy 1.63 bd ft (1.25 bd ft net × 1.3)` (the final review's per-board fix) | PASS (the label prints 21 mm at 1/16" as 13/16": display, see the copy review) |
| 3 | `Walnut — 8/4 (1-1/2" parts): buy 2.60 bd ft (2.00 bd ft net × 1.3)` | PASS |
| 4 | Too thick: `Walnut — 4": buy 5.20 bd ft (4.00 bd ft net × 1.3)` and the note `Walnut — 4": thicker than 16/4, priced at its own thickness` | PASS |
| 5 | Materials & prices: every board-foot material shows `Rough lumber (4/4, 5/4, 8/4…)` checked by default | PASS |
| 6 | Untick Walnut, Save: stored `rough: false`; Buying is today's lines exactly (`Walnut — 13/16": buy 2.13 bd ft (1.64 bd ft net × 1.3)` etc.); As bought 41 lb (rough: 50 lb) | PASS |
| 7 | Tick again, Save: the stored entry is back to `{mode, pricePerBoardFoot: null, wasteFactor: 1.3}` with NO `rough` key (the user's setting restored exactly) | PASS |
| 8 | Reload: the project and the rough Buying lines are unchanged | PASS |

Outcome: 8/8 PASS. Screenshots: `/tmp/claude-chrome-screenshots-nRef4l/screenshot-1797001072271-2.jpg` (Buying),
`/tmp/claude-chrome-screenshots-nRef4l/screenshot-1797001082373-3.jpg` (the checkboxes).

## Row 9 (after copy review fu 1029)

The user picked `at 4/4` over `net`: after reload, `Walnut — 4/4 (5/8", 3/4", 13/16" parts): buy 6.50 bd ft (5.00 bd ft at 4/4 × 1.3)`, `… (1.25 bd ft at 5/4 × 1.3)`, `… (2.00 bd ft at 8/4 × 1.3)`; the too-thick line keeps `net`. PASS.
