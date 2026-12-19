# Browser verification — a linked leg's move refused on the Move tool, Align and spacing (fu 1126)

2026-12-19, dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome, branch `linked-moves-1126` (`3fc7bb04`).
Project left in the dev profile: "fu 1126 check: linked moves" (a new project, built in the page from the app's own modules: the
test suite's `distinctPins()` stool, linked legs, sockets bored with fitted tenons, both diagonal closures pinned). Row 1 and 3's
grab and commit were driven through the store's own actions (`grabSnapPoint`, `commitSnapMove`: the calls MoveTool makes on a
click; clicking a 3D marker by pixel is not reliable), to a point 1/4" from the grabbed corner; rows 2, 4 and 5 by real clicks and
typing. Results read from the page and from the app's own store.

| # | Step | Expected | Seen | Result |
|---|---|---|---|---|
| 1 | Move tool, Front right (linked) grabbed at a corner, committed 1/4" down | refused: the sentence under the tool, nothing written, the grab dropped | "Front right shares its fitted ends with Back left (linked): unlink it to move it alone." at the viewport's bottom left; the document the same object; undo stack unchanged; `grabbed` null | PASS |
| 2 | Click Select, then Move again | the notice gone, and not back | gone after Select; still gone back in Move | PASS |
| 3 | Move tool, Front right committed 1/4" on X | followed | written (one undo entry), X +1/4"; all four legs socketed; Properties "Seated in Seat's socket."; no notice | PASS |
| 4 | Front right + Front left (shift-click in Parts), Align to "A value", Coordinate −1/4", Bottom (Y) | refused: the sentence in the Align section, nothing written | the sentence in red under the spacing row; undo stack still 1 (row 3's) | PASS |
| 5 | Front right + Back left (the linked pair), the same Align | followed | written (undo stack 2); all four legs socketed; no sentence | PASS |

5/5 PASS. Not reproduced by hand: space evenly, pitch and gap (the same guarded write as Align; on the stool they never refuse,
`store.linkedMoves.test.ts`); the gizmo drag (a gesture: not refused, not followed). The sentence is fu 1125's, already approved.
