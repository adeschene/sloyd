# Feature gaps — what woodworkers would miss, coming from SketchUp and similar apps

Researched 2026-10-11 against SketchUp and its woodworking extensions (OpenCutList,
CutList Bridge, CabinetSense, Fredo Round Corner, the rake-and-splay tool), Fusion 360,
Shapr3D, SketchList 3D, CutList Plus fx and Mozaik. Each gap was checked against the code
and `docs/follow-ups.md` before being listed. Statuses last brought up to date 2026-11-02 (production `6a0ad4a7`, schema 36: latent fixes (fu 494, 505, 506, 508, 509, 664, 669, 671) deployed; residue only)
(production `3e1d59de`, schema 33: placed dimensions (fu 253) deployed — every gap below is shipped; what is left is residue in `docs/follow-ups.md`); `docs/follow-ups.md` wins on any follow-up's status.

**This is a candidate list, not a roadmap.** Nothing here is chosen until the user picks it.
Excluded on purpose: CSV/clipboard export and name run-collapsing (`Leg 1..4`), both
declined; fu 147 and fu 163's ply residue, open by decision.

Status column: `open` = not started; otherwise the round that took it up.

## 1. Inexpressible in the box + rectangular-cut model

Biggest woodworker gaps and the biggest architectural asks. The v1 spec logs free-angle
rotation and curves as *unscheduled, not declined* ("angled parts can arrive later as an
explicit feature with compound-angle math"; a mesh kernel is to be revisited "only if
curves" arrive). Most of these need a schema bump, with the rollback cost that brings.

| Gap | Notes | Status |
|---|---|---|
| Tapered legs | The most-asked SketchUp furniture question (several Fine Woodworking articles) | shipped 2026-10-12 (angle cuts chunk 1, schema 14) |
| Miters and bevels | Picture-frame and case miters, bevelled panel edges; a miter is faked as a butt today | shipped 2026-10-12: Miter (chunk 2), Bevel and Chamfer (chunk 3) |
| Splayed / raked legs, compound angles | Windsor chairs, splayed stools; SketchUp has a dedicated extension | chunk 1 shipped 2026-10-24 (schema 22: a part leans by typed rake and splay; Level the ends; resultant and sightline in Properties and on the Plans sheet; checks read the lean; joinery refuses, Refine keeps), deployed `index-B3SCZcHR.js`. Chunk 2 angled holes shipped 2026-10-25 (schema 23: a hole row's bit tilts; Bore leg sockets bores a seat along its leaning legs; holes on leaning parts; Level the ends keeps holes), deployed `index-B114iN-Y.js`. Chunk 2b round tenons (fu 447) shipped 2026-10-25 (schema 24: a part's end carries a round tenon; a tenon seated in a matching socket is a joint the checks hold; Bore leg sockets tenons the legs; joinery refuses, Refine keeps), deployed `index-ObjqEMR0.js`. Chunk 2c square-set legs shipped 2026-10-26 (schema 25: a lean may be square to the sides, the default for a new lean, and Level the ends cuts a square-set leg's ends as compound miters; joinery refuses, Refine keeps a compound cut), deployed `index-3F79fb4S.js`. Chunk 3 stretchers (fu 438) shipped 2026-10-26, deployed `index-D-XnmIBh.js` (no schema change: Add stretcher puts a square rung with two round tenons between two upright legs at a typed height, its sockets bored along the rung in the legs, held by the joint's clause (d); Fit the stretcher again re-fits it after a lean edit). Open: diagonal/X and H stretchers, round rung stock, a shoulder cut to the leg, aprons, three-legged stools' rungs (fu 475–481) |
| Curves | Arched aprons, curved stretchers, rounded tops, bandsawn parts | chunk 1 shipped 2026-10-15 (schema 17: Arch, Half-round notch, Bow, Rounded corner(s) cut through a part; viewport, section, snap, cut list), deployed 2026-10-15; chunk 2 (drawings: finer arcs, silhouettes, part diagrams; fu 361) deployed 2026-10-15 (no schema change); Add joinery and Repair accept curved parts (joinery-features chunk 2, deployed 2026-10-22) and Refine carries curves (refine-features, deployed 2026-10-23); the design checks reading curved bodies and Generate/Refine authoring curves in world words (arch, bow, rounded corner; fu 363) authoring and the checks DEPLOYED 2026-10-31 (`63354e04`, `index-u1WGoxcq.js`); residue fu 630–636 |
| Edge profiles | Chamfers, roundovers, eased edges; mostly visual, but expected | chamfers shipped 2026-10-12 (angle cuts chunk 3); roundovers and other profiles shipped 2026-10-17 to 10-19 (edge profiles chunk 1, profile runs a1–c2; deployed `index-Cqf9kRT7.js` and later); Add joinery and Repair accept them (joinery-features chunk 2, deployed 2026-10-22); Generate and Refine author them (AI profiles, fu 430 chunk 2, deployed 2026-10-23) |
| Holes | Dowels, shelf-pin rows, hardware bores | shipped 2026-10-14: chunk 1 (schema 16: bores and shelf-pin rows, cut list) and chunk 2 (drawings, Hinge cup), both deployed 2026-10-14; Add joinery and Repair accept holed parts (joinery-features chunk 1, deployed 2026-10-22; fu 328); Generate and Refine author hole rows (AI holes, deployed 2026-10-23; fu 329); counterbores and countersinks (schema 30; deployed 2026-10-29, `4f73858`, `index-D9SIz2nX.js`); cam-and-bolt chunk 1 (a cam pair in one part, no schema change; deployed 2026-10-30, `382d825b`, `index-CLtY_ePc.js`); cam-and-bolt chunk 2, the joint across two parts (Add joint: N cam locks at A's end and B's coaxial bores, one undo entry, no schema change; deployed 2026-10-31, `640d64c0`, `index-CWjTlx_U.js`); Fit the joint again (fu 602: B's loose bores move onto the new bolt axes, one undo entry; deployed 2026-10-31, `4635ae34`, `index-SdbOfA5n.js`); residue: a head on a tilted row (fu 569), the joint's dowels (fu 603) |
| Dovetails, box joints | Joinery generator is rectangular joints only | box joints DEPLOYED 2026-10-27 (Box joint the corners, `boxJoints.ts`, inv 61; `975e418`); through dovetails DEPLOYED 2026-10-27 (`72228cc`, schema 26: Dovetail the corners with a typed slope and tail count, hand-cut layout with half pins at both edges, the cut list line and two bench drawings, the checks read real bodies, joinery leaves them alone, Refine keeps them; `dovetails.ts`, inv 62; fu 484); half-blind dovetails DEPLOYED 2026-10-28 (`33de29a`, `index-aWJcbSuP.js`) (schema 27: a Joint select — As they are / Through / Half-blind — and a Lap field, Auto a third of the front's thickness; the stopped pin sockets, the cut-list lap and the bench's lap line; fu 497 closed for the joint); Plans callouts for dovetails, box joints and round tenons DEPLOYED 2026-10-31 (`c96a1985`, `index-DzHegPcG.js`; fu 457, 502); lipped (rabbeted) drawer fronts DEPLOYED 2026-11-01 (`b3a555fb`, `index-RbEDnbfC.js`) (schema 34: the Joint select's `Lipped`, a `Lip` field, Auto 1/4" or 6 mm, and `Lip edges` — Ends and top / All round / Ends only; the front runs out past the sides with its ends and top rabbeted `tP − lap` deep, the sockets behind the shoulder; fu 516), overlay fronts pinned as already expressible (a separate false front checks clean and lists as its own part; fu 516); uneven corners DEPLOYED 2026-11-01 (`74269856`, `index-Bw7x_dp3.js`) (schema 35: a flush drawer front taller than its sides, or any corner where one part covers the other's height, is box-jointed or dovetailed — through, half-blind and lipped `Ends only` — over the shared span with the taller part's wood left plain; dovetails store `Dovetail.plainMin`/`plainMax`, box joints take an odd count and store nothing; fu 485); joints on featured parts DEPLOYED 2026-11-01 (`1fd271ac`, `index-CpLvMCxk.js`) (no schema change: a box-jointed or dovetailed part carries angle cuts, curves, edge profiles and edge bands CLEAR of its joint, in both orders — a lipped or half-blind front with a show-face roundover or thumbnail, chest sides with arched feet; one predicate, `jointClear.ts`; box-jointed ends protected as dovetailed ones; fu 486, 498 narrowed); open: staggered corners, a taller tails part on half-blind, top/bottom lips on a taller front, J-lipped mixing, box joints at an even count on an uneven corner, cuts in the plain wood, callouts naming it (fu 646–652), a rabbet depth independent of the lap, lips per edge, an Add false front action, lipped through dovetails (fu 639–642), a feature running through the corner and features in the plain margins (fu 656, 657), proud tails, typed spacing, joinery choosing one (fu 499–501, 503) |
| Claude features on angled parts | Generate/Refine/Add joinery refused angle cuts after they shipped | tapers shipped 2026-10-13 (AI tapers chunks 1–2, turned links); miters, bevels and chamfers shipped 2026-10-13/14 (AI angles chunks 1–2); splined/biscuited miter joints still open (fu 276) |

## 2. Drawings and views — fit the current model

| Gap | Notes | Status |
|---|---|---|
| Dimensioned drawings | The most-cited gap anywhere ("if I don't have a drawing with dimensions, what's the point of having a great model?"). Per-part diagrams exist; no assembly elevations with dimension strings | shipped (plans-sheet round, deployed 2026-10-12); user-placed dimensions (fu 253: D in the Tape tool keeps a measurement, printed on the piece trio; schema 33) DEPLOYED 2026-10-31 (`3cbdb5dd`, `index-dagGyDyx.js`); live sizes of the selection in the viewport (fu 258, a Sizes toggle; no schema change) DEPLOYED 2026-10-31 (`534eb37c`, `index-DwAX22kc.js`) |
| Exploded view | SketchUp scenes / OpenCutList; also shows joinery | shipped (plans-sheet round, deployed 2026-10-12) |
| Section cut | Clipping plane to see inside a joint | shipped 2026-10-15 (section cut: Front/Side/Top plane, exact caps with bores, viewport only), deployed 2026-10-15 |
| Standard views | One-click top/front/side; only a perspective/orthographic toggle exists | merged 2026-10-13 (standard views + image export: Front/Side/Top/Iso), deployed 2026-10-13 |
| X-ray / transparency; saved views ("scenes") | | X-ray DEPLOYED 2026-10-28 (`c0d3b30`, `index-DQJDNnyg.js`) (no schema change: an `X-ray` button and R draw the selection solid and every other part faded, to see joints inside; draw-only — clicking through a faded part is fu 539); saved views DEPLOYED 2026-10-28 (`ee43d69`, `index-CaZZjZyz.js`) (schema 29: `views` on the document — camera, section, explode, hidden parts; a `Views · N` footer to save, go to, rename, update, delete; allowed while exploded; residue fu 540–542) |
| Image export | PNG of the viewport; no export path exists | merged 2026-10-13 (Save image: a clean PNG of the view), deployed 2026-10-13 |

## 3. Materials and buying — fit, mostly in the cut list

| Gap | Notes | Status |
|---|---|---|
| Solid-lumber yield | Only sheet goods get a nesting layout. OpenCutList applies a 1.2–1.7 rough-lumber waste factor; CutList Plus picks starting board sizes | shipped (lumber yield & cost round, deployed 2026-10-12) |
| Cost | Price per board foot / per sheet, project total (OpenCutList, CutList Plus, SketchList 3D) | shipped (lumber yield & cost round, deployed 2026-10-12) |
| Custom materials | `MATERIALS` is a fixed seven entries; the `SheetStock` doc comment anticipates this round (ash, poplar, 5×5 Baltic birch, ½" ply…) | merged 2026-10-14 (custom materials chunk 1, schema 15: library + per-project copies, Materials & prices dialog, Refine keeps them) |
| Nominal dimensional lumber | A 2×4 is 1½ × 3½ | merged 2026-10-14 (custom materials chunk 2: names in the cut list and Buying, a Nominal size select, a per-material switch) |
| Edge banding | Banded edges flagged on the cut list | shipped 2026-10-20 (schema 19: band types, bands, core sizes, strips and tape in Buying, looks, glue lines; deployed `index-QDQAnB8n.js`); Add joinery and Repair accept banded parts (joinery-features chunk 3, deployed 2026-10-22); Generate and Refine author bands (AI bands, fu 430 chunk 1, deployed 2026-10-23) |
| Hardware / accessories BOM | Screws, hinges, slides, pulls | deployed 2026-10-21 (schema 20: per-project types with pack size and price, counts on parts, assemblies and the project, the cut list's Hardware section, Buying's block); hardware from holes and a Hardware table on the Plans sheet shipped (hardware links, schema 36, DEPLOYED 2026-11-02, `aa83f752`, `index-b1MkY1ua.js`); residue: a cross-project library, multi-selection (fu 405, 407, open), auto-link, one per N holes, keyed balloons (fu 665–667, open); handedness and parsed sizes (fu 408, open by decision); fu 410–412 closed 2026-10-23 |
| Weight | OpenCutList reports cost and weight together | DEPLOYED 2026-10-28 (`5395a21`, `index-DawoF3J5.js`) (schema 28: a density on every material — fixed on the built-ins, typed on a custom one; each cut-list group's weight and the project's, Properties' Weight for the selection; edging at its own species; a material with no density named, never silently left out); residue: hardware weight, holes, the Plans sheet and Buying, density in the tip check (fu 522–525) |
| Printable part labels | OpenCutList-style stickers; distinct from the diagram label layout | DEPLOYED 2026-10-28 (`582ce1e`, `index-CvkZOxnI.js`) (no schema change: `Labels…` in the cut list opens a Labels sheet — one sticker per piece with the row number, name, cut size, material, grain, project and copy, on Avery 5160/5163 or L7160/L7163 at true size, a Start at for a part-used sheet); residue fu 528–532 |
| Glue-ups from narrow stock | A part wider than every stock board was `too wide` (fu 268) | DONE 2026-10-29 (glue-ups round, no schema change: by-the-piece Buying glues up a part no listed stock is wide enough for, from N equal strips 1/8" over their share and 1" long, packed like any part, one note; the cut list unchanged); capped at 24 strips, the thickness needing the fewest winning (fu 564, deployed `4420042`); residue fu 556–563, 565–567 (a stored glue-up, option B, is fu 556) |
| Metric display | Input already parses metric; `units.display` only allows `'imperial-fractional'` | shipped 2026-10-15 in two chunks (Units switch, fields, typing, tape, cut list, bench lines; drawings bare mm + sheet note, Buying brackets, metric grid) |

## 4. Ergonomics

| Gap | Notes | Status |
|---|---|---|
| Parametric resize | Fusion users praise resizing a piece and having parts follow | DEPLOYED 2026-10-29 (`e09003b`, `index-B7bX5cuX.js`) (no schema change, inv 64: "stretch", not stored constraints — the assembly and multi-selection panels' Overall size section: type a new width, height or depth, place the stretch line (the middle by default), see what grows, moves and stays, and Stretch; the min side fixed, everything past the line moves exactly, spanning parts grow and their features follow their side or refuse; one undo entry); residue fu 545–555 |
| Align / distribute | Equal shelf spacing etc.; copy in a row covers part of it | DEPLOYED 2026-10-28 (`cf911cc`, `index-5OtJpPqw.js`) (no schema change: the multi-selection panel's Align section — align left/centre/right, bottom/middle/top, back/centre/front to the part selected first; Space evenly along X/Y/Z with the outer two fixed; exact, one undo entry); residue fu 534–537 |
| Construction lines | fu 130 — ask before assuming it's wanted; needs real hardware (26a) | shipped (construction lines, schema 31, `fb1e133`; round 2 — oblique lines, line-meets-face, typed offset, line edits, Plans — schema 32, `9c3b57b`, both deployed 2026-10-30); selectable guides (fu 591: click or list-select a point or line, Delete, H; no schema change) deployed 2026-10-30 (`382d825b`, `index-CLtY_ePc.js`); residue fu 583–590, 592–596 |

## Sources

- OpenCutList: https://forums.sketchup.com/t/opencutlist-a-crowdfunded-extension/301089 ,
  https://forums.sketchup.com/t/opencutlist-5-0-ideas-exploded-views/222670
- https://forums.sketchup.com/t/cut-list-extension-recommendation/183795
- https://www.finewoodworking.com/forum/extensions
- https://www.finewoodworking.com/2016/01/09/extensions-for-sketchup
- https://www.finewoodworking.com/2023/07/11/modeling-curved-and-tapered-legs-in-sketchup
- https://www.finewoodworking.com/2026/06/05/raked-and-splayed-legs-in-sketchup
- https://forums.sketchup.com/t/rounding-a-tapered-leg-question/42925
- https://forums.sketchup.com/t/sketchup-and-fusion-360-for-woodworking-furniture-design/185939
- https://popularwoodworking.com/editors-blog/sketchup-fusion-360
- https://discourse.shapr3d.com/t/features-for-woodworking/14634
- https://shapr3d.com/industry/woodworking
- https://www.capterra.ca/software/204375/sketchlist-3d
- https://forestsource.io/software/cutlist-plus-fx
- https://www.mozaiksoftware.com/en-uk/products
- https://forums.sketchup.com/t/the-sketchup-wish-list/33695?page=18
