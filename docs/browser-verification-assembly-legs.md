# Browser verification — an assembly's turn or mirror carries its legs (fu 1120 (c) residue)

2026-12-19, dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome, branch `assembly-legs-1120c` at
`53c7a34c`. Project left in the dev profile: "fu 1120 (c) residue check: assembly legs" (a new project; the document is the test
suite's `distinctPins()` four-legged stool: linked legs, sockets bored with fitted tenons, both diagonal closures pinned at
different places). The four legs were grouped (store `groupSelected`) into "Assembly 1"; the Mirrored click and undo/redo were real
clicks, and the Turn was set through the select's native value setter and a `change` event. Each leg's reading was taken from its
Properties panel text, with that leg selected in the Parts list.

| # | Step | Expected | Seen | Result |
|---|---|---|---|---|
| 0 | Before (grouped) | all four seated and pinned | each leg: "Seated in Seat's socket." "Pinned." | PASS |
| 1 | Assembly 1: tick Mirrored | all four still seated and pinned | each leg: "Seated in Seat's socket." "Pinned." | PASS |
| 2 | Assembly 1: Turn → 90° | all four seated and pinned, without pressing Bore leg sockets | each leg: "Seated in Seat's socket." "Pinned."; the legs drawn under the seat at the turned corners | PASS |
| 3 | Undo (one click) | the turn and the re-bore undone together: Turn 0°, Mirrored, pinned | Turn 0°, Mirrored ticked; each leg "Pinned." | PASS |
| 4 | Redo (one click) | Turn 90°, pinned | Turn 90°; each leg "Pinned." | PASS |

5/5 PASS. Not reproduced by hand (covered by `store.assemblyLegs.test.ts`): the whole-or-nothing fallback (T8, T12), a leg the op
takes off the seat (T5, T8), and the half turn of shared pins (T3).
