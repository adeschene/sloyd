# Browser verification — a linked leg's height move refused (fu 1125)

2026-12-19, dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome, branch `linked-height-1125` (`18dffc02`
plus the gesture fix's test file; the Properties and store code as committed). Project left in the dev profile: "fu 1125 check: linked
height" (a new project; the document is the test suite's `distinctPins()` stool: linked legs, sockets bored with fitted tenons, both
diagonal closures pinned). Typing was real (triple-click, typed text, Enter in the Position fields); results read from the page and
from the app's own store (`store.ts?t=…`).

| # | Step | Expected | Seen | Result |
|---|---|---|---|---|
| 1 | Front right (linked), Y typed −1-1/16" (from −13/16") | refused: the sentence under Position, the field back to the stored value, nothing in the undo stack | "Front right shares its fitted ends with Back left (linked): unlink it to move it alone." under Position; Y reads −13/16"; stored Y unchanged; undo stack 0 | PASS |
| 2 | Front right (linked), X typed 4-1/8" (from 3-7/8") | followed; the sentence cleared | X 4-1/8"; "Seated in Seat's socket." "Pinned."; no alert; undo stack 1 | PASS |
| 3 | Unlink, then Y typed −1-1/16" | followed (the unlinked leg re-fits alone) | "Seated in Seat's socket." "Pinned."; no alert; Y reads −3/4" (the follow re-seated it along its axis: pre-existing) | PASS |

3/3 PASS. Owed to the user's eye: the sentence's words (row 1). Not reproduced by hand: the gizmo drag (a gesture: not refused,
not followed; `store.linkedHeight.test.ts`).
