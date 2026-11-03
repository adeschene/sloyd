# Browser verification: through and wedged tenons (chunk 1 of fu 710)

**Status: PENDING.** Written 2026-11-03 with the records (Task 9); the controller runs it. Branch `through-tenons`, schema 38, NOT deployed.
Run it against the dev server on `localhost:5199`, in the user's own Chrome over the MobaXterm tunnel, driven through claude-in-chrome with the
user watching. Setup steps and state reads may go through the app's own module instances; the actions themselves are clicked in the panel.
No paid call is needed. Test projects are LEFT in the dev profile (the user's 2026-10-17 ruling); never clear the profile. Exact words are
the build's (`rectTenonText.ts`); where the page differs, record what it says and flag it for the copy review (fu 756).

**Test project "Through tenons check".** A new project. A trestle base: two posts (`Left post`, `Right post`, upright, 2" x 3" in section, 28"
tall, 24" apart inner face to inner face) and a stretcher (`Stretcher`, 24" between the posts, on edge, 3/4" x 3", lying between them).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Add tenon at both ends of `Stretcher` by hand (Tenons section, `Add tenon`), each a few inches long, then set Wedges to 2 on each (the Wedges select starts at `None`; kerf depth and width fill their defaults). | Each Add grows the stretcher with the shoulder fixed; the Wedges select starts at `None`; choosing 2 fills the kerf fields; the tenon line reads `…, 2 wedge kerfs … deep, … kerf — make 2 wedges per tenon`; undo and redo exact. | PENDING |
| 2 | Press `Mortise to fit` on each tenon, with the tenon length just past the post's thickness (the receiver's far face passed). | The readout says it will cut a `… through mortise in …post`; after the click each post has a through mortise (the line reads `Mortise … × …, through, in …`, no depth); the wedged tenon seats; ONE undo entry per Fit. | PENDING |
| 3 | With the tenon exactly the post's thickness long, Mortise to fit again (undo first). | `flush`; the mortise is through. The check passes (`mortiseJoints` finds both joints, no `overlap`, no `unsupported`). | PENDING |
| 4 | Lengthen the tenon past the far face (a Length edit), then read Properties. | The tenon line reads `proud <x>`; the joint stays seated; the check passes; the proud tip is ordinary wood outside the post. A shorter tenon reads `<x> short of the far face`. | PENDING |
| 5 | A wedged tenon too short for a through mortise: Mortise to fit with the wedged tenon stopping short of the far face by less than a through tenon needs. | Refuses `… wedged tenon needs a through mortise: lengthen it by …` (never advice to shorten for a blind one); an unwedged tenon in the same band reads the between sentence (lengthen for through, shorten for blind). | PENDING |
| 6 | Open the cut list. | The tenon rows print the length and `make 2 wedges per tenon` but NO flush / proud / short words; the mortise rows read `through` with no depth. | PENDING |
| 7 | Open Plans and read the key. | The tenon key line carries `flush` or `proud <x>`; with two copies of one stored tenon in different relations (a Link or a copy into a thicker post) the key prints none. | PENDING |
| 8 | A section view (the section tool) through the post at the mortise. | The tunnel runs face to face with both mouths visible; the cap opens from face to face; the wedge kerfs show in the tenon's section (the slabs between them); undo/redo exact. | PENDING |
| 9 | X-ray (`R`). | Both mouths and the tunnel read; the kerf slab edges draw (no stray coplanar lines at the kerf roots: ledger caution, inv 16). | PENDING |
| 10 | Draw a construction line onto the post's face where the exit mouth is (the Tape/guide tools), and snap to the exit's corners. | The line lands on wood, not in the tunnel's air; the exit mouth corners and centre snap (ledger TT-R2). | PENDING |
| 11 | Through checkbox on a hand mortise: turn it on, then off again. | On: the Depth field reads the derived depth and is disabled; off: the mortise returns to its stored blind depth; a refusal (a mortise that would break out) is SHOWN in the field. Add tenon stays enabled. | PENDING |
| 12 | Resize the post's thickness, with a tenon seated in a through mortise. | The mortise stays through (depth follows the stock); the tenon reads `proud` or `short` accordingly and stays seated. | PENDING |
| 13 | Exploded: set the explode slider above 0. | The new Wedges and Through controls are locked with the rest of the sections; sliding back to 0 unlocks them. | PENDING |
| 14 | Undo and redo after EACH action of checks 1, 2, 4, 11 and 12. | Undo restores the document exactly (JSON equal to the pre-state), redo the post-state. | PENDING |
| 15 | Fit the apron again on a four-legged table made with Add apron `Mortise and tenon`, after hand-making one leg's mortise through and adding kerfs to its apron tenon. | The through mortise stays through and the kerfs stay (Fit keeps both); where the old kind cannot be kept, a refusal, never a silent change. | PENDING |

**By eye (the user, on real hardware; software GL hides shader behaviour, fu 26a):**
- The exit rim of a through mortise in the mesh (`BoardMesh` exit rim: ledger caution), the tunnel's wall shading, and the proud tip.
- The kerfs' look at the tenon's tip (slab edges, no z-fighting at the kerf roots) and in a section view.
- The flush / proud / short words on the Properties tenon line and the Plans key; the Wedges select and Through checkbox layout (fu 756).
