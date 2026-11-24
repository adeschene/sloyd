# Browser verification: code review R11, corner joints (fu 882)

The dev server (`localhost:5199`, branch `corners-r11` at `7c869af2`) in the user's Chrome over the tunnel, Claude driving
claude-in-chrome; the app's own store reached by its Vite module URL. Two new projects, left in place (the dev-profile rule):
`R11 hole in the lap`, `R11 Z front`.

1. **A-1, a hole in the wood a half-blind inset trims — PASS.** A drawer (Front/Back 3/4" between 1/2" sides), a 1/8" hole through
   Side left 0.1" from its front end (`addHoleRows`, no fault). All four selected, Joint Half-blind, **Dovetail the corners**: the
   panel reads `Side left has a hole where the dovetails go — move or remove it first.`; no dovetail written, no undo entry beyond
   the hole. The hole moved to 1": the same click plans (`Dovetailed 4 corners, half-blind: 4 tails, 1:8, 1/4" lap.`), the side
   17", the hole at 0.75" from the new end; autosaved with it; after a page reload the project opens with the hole (0.75", inset 3").
   (A first attempt passed a PATCH to `updateHoleRow`, which takes a whole row: the stored row lost its fields and the planner
   refused it, correctly; the UI always passes a whole row and TypeScript refuses the patch. Not a finding.)
2. **F3, a Z-shaped front, Lipped — PASS.** Front between Side left (behind it) and Side right (in front of it), all three selected,
   Joint Lipped, Lip edges Ends and top: **Dovetail the corners** reads `Front's lipped corners must both lap the same face of it;
   here one joins its front face and one its back.` (copy review owed); nothing written, no undo entry.

F1 and F2 are store refusals with no new UI; their unit tests drive the store as the panels do.
