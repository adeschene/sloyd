# Browser verification — joint callouts on the Plans sheet (fu 457, 502, box joints)

Date: 2026-10-31. Dev server (`vite --port 5199`, origin `http://localhost:5199`) serving the working tree on branch
`joint-callouts` at `2d1bce34`, driven in the user's own Chrome through claude-in-chrome. DOM readouts first, then
screenshots for the user's eye. No paid call; production not touched. Four test projects were made through the storage
seam with `createProject(doc, { activate: false })` from the round's fixtures (`jointCalloutFixtures.ts`) and opened through
the Project menu. They are LEFT in the dev profile and `localStorage` was not cleared:
**Callouts — through dovetails**, **Callouts — half-blind**, **Callouts — box joints** and **Callouts — buried tenon**.
The dev profile is left on **Callouts — buried tenon** as the active project.

Screenshots are in the job scratchpad, which is not durable: `/home/alec/.claude/jobs/47a1c600/tmp/shots/`. They are
`…-4.jpg` (through), `…-5.jpg` (half-blind), `…-6.jpg` (box joints) and `…-7.jpg` (buried tenon).

| # | Check | Result |
|---|---|---|
| 1 | Through-dovetailed drawer: one letter, every instance marked, nothing not shown | PASS: `A Through dovetails, 3 tails, 1:8 (8×)`, 8 marks, no notes |
| 2 | Half-blind drawer | PASS: `A Half-blind dovetails, 3 tails, 1:8, 1/4" lap (8×)`, 8 marks |
| 3 | Box-jointed drawer, odd finger | PASS: `A Box joint, 9 fingers 1/2" wide (one odd finger 1/4") (8×)`, 8 marks |
| 4 | A tenon buried in a seat: keyed on its hidden lines | PASS: `A Round tenon 1" dia × 3" long`, one mark in Front on the tenon's dashed outline |
| 5 | Exploded view carries no tags | PASS: 0 marks in every project |
| 6 | Console | PASS: 0 errors (reload, then the Plans sheet) |
| 7 | A joint-free sheet is unchanged | PASS by test, not live: `drawing.test`'s hash test (tags included) is unedited and green, and `featureKeys.test` pins joint-free features |

**After this pass**, the final review's fix (`0dd77a0f`: a groove through a joint's end keeps the groove's tag, never the joint's) landed.
It is pinned by unit tests (`drawingJoints.test.ts`) and was not re-checked live. None of the four test projects carries a groove, so
nothing above changes.

## Owed to the user's eye

- **Corner crowding.** The two parts at a corner key separately: the anchors come from different part centres, so they
  rarely land within a tag's diameter and do not merge. Every drawer corner therefore shows two `A` tags close together. In
  Plan's top-left corner they nearly touch (screenshots 4–6). The spec accepts this (§3: "two tags with the same letter where
  they do not"). Whether it reads as clutter is your call.
- **A real print**, as with fu 254 and 357: a print preview was not taken in this pass. PASS 2026-11-29 (the Plans walk, the user's Chrome; Claude driving) on `Callouts — through dovetails`: "Prints fine, tags and tails legible". Box-joint corner tags change with fu 638 (the Plans round); print those after it.
