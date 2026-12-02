# Browser verification — round-ended mortises (fu 898)

Spec `docs/superpowers/specs/2026-12-02-sloyd-round-ended-mortises-design.md` (§11). The user's own Chrome over the MobaXterm tunnel,
dev server `localhost:5199` (serving the `round-ended-mortises` working tree), Claude driving claude-in-chrome. Test projects are LEFT in
place on the dev profile. No paid runs.

**Status: PENDING.**

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A door frame, Loose tenons, `Ends: Round`, Loose tenon the joints | Every mouth a stadium in the viewport (no square corners), the drawn tenon flush in it | |
| 2 | X-ray on the frame | Round rims, no wall lines down the corners | |
| 3 | A section through a joint, square to the mortises | The cap's hole is a stadium; the tenon is clipped with it | |
| 4 | Plans sheet: an elevation and the plan of a stile | The plan shows the stadium; the elevation along the mortise shows a closed outline (two silhouette lines) | |
| 5 | Cut list and Buying | `…, loose tenons, edges rounded`; Buying's note `…; round both edges over full` | |
| 6 | Plans key and Properties | `Loose tenon, 1 round-ended mortise …`; the stile's mortise row reads `for a loose tenon into …` (paired, read-only) | |
| 7 | A Domino joint (Tenon `Domino 5 × 30`) | `Ends` shows Round, disabled; the mouths draw round | |
| 8 | An older Domino project (saved before this round) re-opened | Its Domino mortises draw round | |
| 9 | Loose tenon again with `Ends: Square` on the round frame | The joints stay round | |
| 10 | Export and re-import | `ends` kept; the frame still round | |
| 11 | Snaps: hover a round mouth with the tape | The centre and the two end apexes; no rectangle corners | |
| 12 | By eye (the user): the stadium's smoothness in the viewport and on a printed sheet | Owed to the user | |
