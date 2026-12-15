# Browser verification — bolt hardware from the Bolt and nut preset (fu 1090)

Branch `bolt-hardware-1090` (no schema change), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; never clear the dev profile;
overlays closed only by their own scoped close button, never a page-wide "✕" match. Run: PENDING.

## Setup

`npm run dev -- --port 5199`; open the page; create a new project `fu 1090 bolt check` with one part 12 × 6 × 1 1/2 (inches).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Properties > Holes > Add > `Bolt and nut` on the 12 × 6 × 1-1/2 part | the row's Takes shows three links; the Hardware section lists `5/16" × 1" hex bolts`, `5/16" nuts`, `5/16" washers`, 1 each | PENDING |
| 2 | The cut list's hardware list | the same three types, 1 each | PENDING |
| 3 | Add a second `Bolt and nut` | no new types; each count reads 2 | PENDING |
| 4 | Undo once; Undo again | once: the second row and its links are gone, the types kept; again: the first row, links and types all gone | PENDING |
| 5 | New metric (mm) project, a 38 mm part, add `Bolt and nut` | the Hardware section lists `M8 × 25 mm hex bolts` (with its nut and washer) | PENDING |
| 6 | Remove one link in Takes | the count drops, the type stays listed | PENDING |
| 7 | In a project with no other types, add `Bolt and nut`, then add `Hinge cup` | the Hinge cup's Takes picker reads `New Hinge type`; the Hinge cup creates and links a new `Hinge` type by default | PENDING |
| 8 | Without renaming anything, set a price on `5/16" nuts` in Hardware, then add `Bolt and nut` again | the same nut type is reused (no new type) and its price is kept | PENDING |
