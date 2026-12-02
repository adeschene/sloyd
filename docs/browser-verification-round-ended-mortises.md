# Browser verification — round-ended mortises (fu 898)

Spec `docs/superpowers/specs/2026-12-02-sloyd-round-ended-mortises-design.md` (§11). The user's own Chrome over the MobaXterm tunnel,
dev server `localhost:5199` (serving the `round-ended-mortises` working tree), Claude driving claude-in-chrome. Test projects are LEFT in
place on the dev profile. No paid runs.

Run 2026-12-02 on branch `round-ended-mortises` (`213f8760`): **11 PASS; row 12 owed to the user (by eye)**. No console errors.
Projects, LEFT in place: `Round ends door` (`plainDoorFrame` through `storage.createProject`, opened from the Project menu, then planned
in the panel with `Ends: Round`; four saved views added for the camera), `Round ends door (re-imported)` (check 10); `Domino check door`
(an existing schema-45 project, opened for check 8: it now carries one saved view and was re-saved at schema 48).
Camera placement used saved views written through the store and opened from the Views list (scroll zoom is too slow to reach a mouth).

**Status: 11 PASS, 12 owed to the user.** The copy review (fu 924) later reworded two strings these rows quote: the panel's `Ends` is now
`Mortise ends`, and Buying's `; round both edges over full` is now `; round over both edges to a half-round`. Re-checked 2026-12-02
after the reword: the panel's label reads `Mortise ends` on one line; Buying reads `Loose tenons, row 4: resaw or plane 3/4" stock to 1/4", grain
along the tenon; round over both edges to a half-round`: PASS.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A door frame, Loose tenons, `Ends: Round`, Loose tenon the joints | Every mouth a stadium in the viewport (no square corners), the drawn tenon flush in it | PASS: `Loose-tenoned 4 joints.`, all 8 mortises `ends: 'round'`; with the stiles hidden, the rail's end shows a stadium with the tenon half flush in it; the stile's edge mouth (rails hidden) a stadium, half flush |
| 2 | X-ray on the frame | Round rims, no wall lines down the corners | PASS: rail selected, stile faded: the rail's mouth rim a stadium; the stile's half inside drawn with rounded ends; no wall lines down the corners |
| 3 | A section through a joint, square to the mortises | The cap's hole is a stadium; the tenon is clipped with it | PASS: section Side at x = 2" (flip): the stile's cap has a stadium hole, the tenon clipped inside it |
| 4 | Plans sheet: an elevation and the plan of a stile | The plan shows the stadium; the elevation along the mortise shows a closed outline (two silhouette lines) | PASS (CSS-enlarged copy of the sheet's SVG): the stile's side view draws the mortise with half-circle ends; the front elevation shows each joint as a closed dashed outline (two long lines and the edge-on rims) |
| 5 | Cut list and Buying | `…, loose tenons, edges rounded`; Buying's note `…; round both edges over full` | PASS: `4 × 2" × 2" × 1/4", Pine, loose tenons, edges rounded`; Buying `…resaw or plane 3/4" stock to 1/4", grain along the tenon; round both edges over full` |
| 6 | Plans key and Properties | `Loose tenon, 1 round-ended mortise …`; the stile's mortise row reads `for a loose tenon into …` (paired, read-only) | PASS: key `A Loose tenon, 1 round-ended mortise 1/4" × 2", 1-1/16" deep (8×)`; Left stile's rows `for a loose tenon into Bottom rail` / `…Top rail`, each `Round-ended mortise 1/4" × 2" × 1-1/16" deep …`, Remove only |
| 7 | A Domino joint (Tenon `Domino 5 × 30`) | `Ends` shows Round, disabled; the mouths draw round | PASS: `Domino check door`, all four selected, Tenon `Domino 5 × 30`: Ends shows `Round`, disabled |
| 8 | An older Domino project (saved before this round) re-opened | Its Domino mortises draw round | PASS: `Domino check door` stored at schema 45 (8 Domino 5×30 mortises, no `ends`); opened at 48, still no `ends` stored, every mortise built as a 50-point stadium; the stile's mouth draws round in the viewport |
| 9 | Loose tenon again with `Ends: Square` on the round frame | The joints stay round | PASS: all four selected, Ends Square, Loose tenon again: `Loose-tenoned 4 joints again.`, all 8 mortises still round |
| 10 | Export and re-import | `ends` kept; the frame still round | PASS (no browser download: the page ran exportProject's `JSON.stringify(doc, null, 2)` and importProject's `parseProjectFile` on it): version 48, all 8 `ends: 'round'`; saved as `Round ends door (re-imported)`, opened, every mortise a 50-point stadium |
| 11 | Snaps: hover a round mouth with the tape | The centre and the two end apexes; no rectangle corners | PASS: Tape over the stile's mouth, pointer moves scanned on a grid across it: exactly `corner` (2.5, 5.25, 0.375), `face-center` (2.5, 4.25, 0.375), `corner` (2.5, 3.25, 0.375); no rectangle corner |
| 12 | By eye (the user): the stadium's smoothness in the viewport and on a printed sheet | Owed to the user | OWED to the user |
