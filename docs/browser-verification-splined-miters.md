# Browser verification: splined miters (chunk 1 of fu 276, hidden splines)

**Status: NOT RUN.** Written with the records (Task 11a); the controller runs it (Task 11b) after the final review and before the merge.
Run it against the dev server (`npm run dev -- --port 5199`) on `localhost:5199`, in the user's own Chrome over the MobaXterm tunnel, driven
through claude-in-chrome with the user watching (spec §12). Setup steps and state reads may go through the app's own module instances; the
actions themselves are clicked in the panel. No paid call is needed. Test projects are LEFT in the dev profile (the user's 2026-10-17
ruling); never clear the profile. Exact words are the build's (`splineText.ts`); where the page differs, record what it says and flag it for
the copy review (fu 777). Fill the Result column PASS / FAIL / PASS in part with what was seen. Undo/redo are checked against the document's
JSON before and after each action.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A 4-part picture frame (45° frame miters), standing on edge (upright), selected whole; the multi-selection panel's `Spline the miters`, all fields Auto. | The section reads `4 mitered corners`; one click cuts one slot in each miter face (8 slots), the note `Splined 4 corners, 1 slot each`; ONE undo entry. The design check passes (before splining it reported the top rail `not connected to the floor`). Then the same frame RABBETED 3/8" × 3/8" at the inside back edge (SM-R14), all Auto: it splines too (no refusal), each slot stopping 11/16" short of the inside corner and 1/2" short of the long point, clear of the rabbet; the design check passes. | |
| 2 | A mitered 4-sided box (case miters), selected whole; `Spline the miters`, Auto. | The same: 4 corners, 8 slots, one undo entry, the check clean. | |
| 3 | Look at a corner in the viewport (normal shading). | The slot's mouth outline sits on each miter face; walls and floor read as lines through the faded wood only where they should (no line in air, inv 16). | |
| 4 | X-ray (`R`) with one framed part selected. | The slot (mouth, walls and floor) reads through the faded neighbours. No spline solid is drawn (v1). | |
| 5 | A section through a corner (the section tool). | The cap is cut by the slot's prism on both parts: a rectangular notch the slot's depth deep, square to the miter face. | |
| 6 | Open Plans and read the key. | A `Spline slot <long> × <kerf>, <depth> deep` row per slot kind; no `Spline` callout tag on the drawing (deferred, fu 778). | |
| 7 | Open the cut list. | A `Splines` block after Hardware: `N × <long> × <width> × <kerf>, <material>, grain across the joint`, ONE row when the corners are equal (the `long` snap, SM-R11); each slotted part's line prints `Spline slot … in the <end> miter`. Buying (by the piece) lists the splines. | |
| 8 | Undo once after check 1 (and check 2). | Every slot on every part is gone in ONE undo (JSON equal to the pre-state); redo restores them exactly. | |
| 9 | Resize a splined rail narrower (Properties width) until its slot runs off the face. | The resize is NOT refused; the slot is KEPT, drawn clipped to the stock; the design check lists a `slot-fault` for it (with Count > 1, one per slot, each named `slot k of n`: fu 779) and the joint no longer holds that rail. Properties' slot list, the cut-list slot line and the part diagram's slot note read `Spline slot … — check: <the fault's words>` (e.g. `runs off its miter face`; fu 787); the partner's fault-free slot line has no note. | |
| 10 | Typed fields: Count 2, a typed Stop at the long point, the other Auto, on a fresh frame. | Two slots per face with a gap equal to one slot; the typed stop lands at the outside (long point) of EVERY corner (SM-R9). | |
| 11 | Refusals: run Spline the miters again on the splined frame; select a frame with one 30° and one 45° miter. | `<Part>'s <end> miter is already splined; remove its slots first.`; `<A> and <B> are mitered at different angles — a spline needs a matching pair.` Nothing written. | |
| 12 | Properties on one slotted part: `Miter slots` list, Remove one slot. | Read-only rows (the bench line) with Remove; Remove takes one undo entry and the joint is gone. On a plain part the corner's partner keeps its slot; on a linked part (a Shape user) the slot goes from EVERY user of the Shape (inv 45: the slots are shared), so each user's corner loses its joint while the partners keep theirs. | |
| 13 | Exploded: set the explode slider above 0. | `Spline the miters` and the slot list's Remove are locked; back to 0 unlocks them. | |

**By eye (the user's):** the slot lines' weight and colour at a corner, in X-ray and in section; the Splines block's layout on the cut list
sheet; the panel's field layout and the stops note under them.
