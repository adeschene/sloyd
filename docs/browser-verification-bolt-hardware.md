# Browser verification — bolt hardware from the Bolt and nut preset (fu 1090)

Branch `bolt-hardware-1090` (no schema change), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; never clear the dev profile;
overlays closed only by their own scoped close button, never a page-wide "✕" match. Run 2026-12-15 at a217d877 in the user's Chrome: 8/8 PASS. Projects left on dev: `fu 1090 bolt check`, `fu 1090 hinge after bolt`, `fu 1090 metric bolt`.

## Setup

`npm run dev -- --port 5199`; open the page; create a new project `fu 1090 bolt check` with one part 12 × 6 × 1 1/2 (inches).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Properties > Holes > Add > `Bolt and nut` on the 12 × 6 × 1-1/2 part | the row's Takes shows three links; the Hardware section lists `5/16" × 1" hex bolts`, `5/16" nuts`, `5/16" washers`, 1 each | PASS: Takes "1 5/16\" × 1\" hex bolts, 1 5/16\" nuts, 1 5/16\" washers"; three types, pack 1, no price; three links on the row |
| 2 | The cut list's hardware list | the same three types, 1 each | PASS: Hardware lists each at 1 (1 from holes); buying "buy 1 · no price" |
| 3 | Add a second `Bolt and nut` | no new types; each count reads 2 | PASS (the first row moved to 2" first: the preset is withheld while its centre spot is taken): 3 types, 6 links, cut list 2 each |
| 4 | Undo once; Undo again | once: the second row and its links are gone, the types kept; again: the first row, links and types all gone | PASS (a station edit sat between the two adds, so three undos): 1st undo 3 types/3 links/1 row; the station undo; then 0 types/0 links/0 rows; three redos restored 3/6/2 |
| 5 | New metric (mm) project, a 38 mm part, add `Bolt and nut` | the Hardware section lists `M8 × 25 mm hex bolts` (with its nut and washer) | PASS: metric-mm project, 38 mm part: `M8 × 25 mm hex bolts`, `M8 nuts`, `M8 washers`, 3 links |
| 6 | Remove one link in Takes | the count drops, the type stays listed | PASS: removing the nuts link from one row: links 5, cut list nuts 1 (bolts and washers 2), type kept |
| 7 | In a project with no other types, add `Bolt and nut`, then add `Hinge cup` | the Hinge cup's Takes picker reads `New Hinge type`; the Hinge cup creates and links a new `Hinge` type by default | PASS (new project "fu 1090 hinge after bolt", 24 × 5-1/2 × 1-1/2): after Bolt and nut the Hinge cup picker read `New Hinge type` (bolt types still offered as links); Hinge cup created `Hinge` and linked it to its row |
| 8 | Without renaming anything, set a price on `5/16" nuts` in Hardware, then add `Bolt and nut` again | the same nut type is reused (no new type) and its price is kept | PASS: price 0.25 on `5/16" nuts` via Materials & prices; a third Bolt and nut (second row moved to 10"): still 3 types, nuts price 0.25, 8 links. Side effect found in fu 1094's check: this price edit also wrote `5/16" nuts` (0.25) into the user's hardware library (an edited project row auto-writes to the library); fu 1094's check 4 deleted it, the library back to `Hinge` 4.5 and `Pull` 0.75 |
