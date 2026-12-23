# Saved views: a smooth move, and a key for each (fu 542)

**Shipped:** merged in `1e92bdda` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

- **V1. The camera moves to a saved view** in 350 ms, eased, by orbiting: the target slides, the camera goes round it the shorter way, distance and
  an orthographic height change by ratio (`poseBetween`). It ends on the saved pose itself, the numbers a jump writes.
- **V2. It jumps, as before,** when the view is in the other projection (perspective and orthographic have no pose between them), under
  `prefers-reduced-motion`, and when it is already there. Explode, section, hidden parts and selection apply at once, as before.
- **V3. A hand on the canvas stops it where it is** (a press or the wheel); a standard view, F or Home replaces it; another saved view starts
  from wherever it has got to. Save view pressed mid-move saves the pose it is going to.
- **V4. Save images and the Plans sheet's saved views still jump** (`setCamera`): the capture loop waits on frames, not on a move.
- **V5. Shift+1 to Shift+9** go to the first nine views in list order, in App's one keydown effect (inv 27), read by `e.code`. A plain digit begins a
  length; Alt or Ctrl with a digit switches browser tabs. On a layout whose digits are typed with Shift (French), a digit still types a length while
  the tape wants one. Said in the view button's title.
- **Not here:** standard views, F and Home still jump; explode and section do not animate; views cannot be reordered, so a key follows the list.
