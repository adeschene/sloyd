# Browser verification — the plywood peg note (fu 1072)

2026-12-14, branch `peg-sheet-note-1072` at `ac2027a3`, dev server `localhost:5199` in the user's Chrome (MobaXterm tunnel), Claude
driving claude-in-chrome. A NEW project `fu 1072 check: plywood peg note` (a Duplicate of `fu 1067 check: peg wood`, renamed; left in
place): Front left an oak leg, Front right a PLYWOOD leg (from that check's row 9), each with a pinned joint to the Apron, no peg
wood picked. Changes made through the Peg wood select; values read from the page DOM and the page's modules.

| # | Check | Result |
|---|---|---|
| 1 | The Apron's pin block for the plywood leg shows `Plywood can't be split into pegs: pick a solid wood.` under `Peg wood`, as a status note | present, `role="status"`; first drawn in the select's half-width column (three lines), then, at the user's word, FULL WIDTH (`field-note field-wide`, 361px against the select's 177px, one line, above the `Drawbored` note). PASS |
| 2 | The oak leg's pin block shows no note | none. PASS |
| 3 | Picking Walnut removes the note; the pick is stored, one undo entry | `pegMaterial` `walnut`, `past` 1 → 2, no note. PASS |
| 4 | `Same as the mortised part` brings the note back and removes the key | after a reload: no `pegMaterial` key, the note shown. PASS |
| 5 | The note writes nothing | showing it added no undo entry (row 3's count starts at the rename's 1). PASS |
| 6 | Console | no errors or exceptions. PASS |

## Copy review (2026-12-14, branch `peg-note-copy-1072` at `9ab0c2e8`)

The user chose the words `{label} is a sheet, not solid wood: pick a solid wood for the pegs.` Same dev server, same project
(`fu 1072 check: plywood peg note`, opened as left), the Apron selected; nothing edited.

| # | Check | Result |
|---|---|---|
| 7 | The plywood leg's pin block reads `Plywood is a sheet, not solid wood: pick a solid wood for the pegs.` under `Peg wood`, full width, as a status note | the one such note on the page, `field-note field-wide`, `role="status"`; wraps to two lines in the panel. Close-up `/tmp/claude-chrome-screenshots-IF9S0q/screenshot-1797219669279-7.png`. PASS |
| 8 | Console | no errors or exceptions. PASS |
