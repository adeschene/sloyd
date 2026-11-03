# Sloyd — rounds and status log

> Split out of `CLAUDE.md` on 2026-10-20. One row per shipped round (the table), then the Status
> bullets as `CLAUDE.md` carried them up to 2026-10-20 — per round: what shipped, its merge and
> bundle, rollback cost and what awaited the user's review. Add a row (and, if needed, a bullet)
> when a round ships, and keep the rollback table below current; the full narrative goes in `docs/history.md`. Every bundle hash and runbook
> entry: `DEPLOYMENT.local.md`.

## Rollback cost by schema boundary (moved from CLAUDE.md, 2026-10-22)

Newest first; update with every deploy (CLAUDE.md keeps only the nearest refusing boundary). Runbook: `DEPLOYMENT.local.md`.

| Roll back to | Bundle | Schema | Cost |
|---|---|---|---|
| `e8ef893f` (through and wedged tenons fu 710, merge `95083076`; haunched tenons fu 709, merge `e8ef893f`) | `index-DwyNXlrp.js` (CSS `index-BpAzAjZt.css`) | 38 | current |
| `c772d815` (hand-placed mortise and tenon, fu 712, 735; merge `a288ba08`; copy review fu 737, fu 749) | `index-D1MZ1Ywc.js` (CSS `index-BpAzAjZt.css`) | 37 | REFUSES every project saved at 38 (through mortises, wedge kerfs, haunches) — export first |
| `8257c75a` (apron tenons copy review, fu 716) | `index-DqsNdpG-.js` (CSS `index-BpAzAjZt.css`) | 37 | free (no schema change) |
| `5e5d88f7` (apron tenons, fu 673; merge of `apron-tenons`) | `index-BQ2cLci4.js` (CSS `index-BpAzAjZt.css`) | 37 | free (no schema change; copy only) |
| `56116af9` (aprons copy review, fu 681) | `index-FaAGWnSD.js` (CSS `index-BpAzAjZt.css`) | 36 | REFUSES every project saved at 37 (export first) |
| `30c47a2f` (aprons, fu 480; merge `99e4c3c4`) | `index-D81yRjkF.js` (CSS `index-BpAzAjZt.css`) | 36 | free (no schema change; copy only) |
| `6a0ad4a7` (latent fixes, fu 494, 505, 506, 508, 509, 664, 669, 671; merge `efaca196`) | `index-DhjgjZ0r.js` (CSS `index-BpAzAjZt.css`) | 36 | free (no schema change; behaviour only) |
| `aa83f752` (hardware links, fu 404, 406; merge `36e1a48a`) | `index-b1MkY1ua.js` (CSS `index-Cl7WnYCk.css`) | 36 | free (no schema change; behaviour only) |
| `1fd271ac` (joints on featured parts, fu 486, 498) | `index-CpLvMCxk.js` (CSS `index-CgFrzHxN.css`) | 35 | REFUSES every project saved at 36 (a hardware entry's `row`) — export first |
| `74269856` (uneven corners, fu 485, + copy review fu 653) | `index-Bw7x_dp3.js` (CSS `index-CgFrzHxN.css`) | 35 | free (no schema change; the planners refuse featured parts again, box-jointed ends lose their protection) |
| `babc4b36` (lipped fronts copy review, fu 643) | `index-D9VnyaJE.js` (CSS `index-CgFrzHxN.css`) | 34 | REFUSES every project saved at 35 (uneven corners' `plainMin`/`plainMax`) — export first |
| `b3a555fb` (lipped fronts, fu 516) | `index-RbEDnbfC.js` (CSS `index-CgFrzHxN.css`) | 34 | free (no schema change); the pre-review copy |
| `c96a1985` (joint callouts, fu 457, 502) | `index-DzHegPcG.js` (CSS `index-CgFrzHxN.css`) | 33 | REFUSES every project saved at 34 (lipped fronts) — export first |
| `63354e04` (AI curves, fu 363) | `index-u1WGoxcq.js` (CSS `index-CgFrzHxN.css`) | 33 | free (no schema change); the Plans sheet keys no tenon, dovetail or box joint |
| `534eb37c` (live sizes, fu 258) | `index-DwAX22kc.js` (CSS `index-CgFrzHxN.css`) | 33 | free (no schema change); the design checks read a curved part's box again, Generate and Refine author no curves |
| `3e1d59de` (placed dimensions turn with their part, ruling 17) | `index-qqRSerpk.js` (CSS `index-Dsj9hJNc.css`) | 33 | free (no schema change); no live sizes |
| `3cbdb5dd` (placed dimensions, fu 253) | `index-dagGyDyx.js` (CSS `index-Dsj9hJNc.css`) | 33 | free (no schema change); a turned part's dimensions keep their world axis again |
| `4635ae34` (cam-and-bolt joint Fit again, fu 602) | `index-SdbOfA5n.js` (CSS `index-uaGQ0UmW.css`) | 32 | **refuses every project saved at 33** — export first; placed dimensions are gone |
| `640d64c0` (cam-and-bolt joint, fu 568 chunk 2; snap hues fu 590) | `index-CWjTlx_U.js` (CSS `index-uaGQ0UmW.css`) | 32 | free (no schema change); Fit the joint again and the shelf's stale note go |
| `581edd32` (cam-and-bolt rulings R11, R12) | `index-Ca69eV2i.js` (CSS `index-uaGQ0UmW.css`) | 32 | free (no schema change); the Add joint section and the new snap hues go |
| `382d825b` (selectable guides fu 591 + cam-and-bolt chunk 1, fu 568) | `index-CLtY_ePc.js` (CSS `index-uaGQ0UmW.css`) | 32 | free (no schema change); a separating pair edit is accepted again, the Cam lock offered on 1/2" stock |
| `9c3b57b` (construction lines round 2, fu 578–582) | `index-ByMH6Ibb.js` (CSS `index-hpMeTFi2.css`) | 32 | free (no schema change); guides are no longer selectable, a cam pair reads as two meeting holes (kept faults, drawn through air) |
| `fb1e133` (construction lines, fu 130) | `index-zJyvpYf3.js` (CSS `index-Dea2G94f.css`) | 31 | **refuses every project saved at 32** — export first; oblique lines are gone |
| `4f73858` (counterbores and countersinks, fu 330 chunk 1) | `index-D9SIz2nX.js` (CSS `index-Dea2G94f.css`) | 30 | **refuses every project saved at 31** — export first; construction lines are gone |
| `4420042` (glue-up cap, fu 564) | `index-CUJBW7-r.js` (CSS `index-Dea2G94f.css`) | 29 | **refuses every project saved at 30** — export first; a hole's head is gone |
| `31dc0f6` (glue-ups, fu 268) | `index-CIx6QoDx.js` (CSS `index-Dea2G94f.css`) | 29 | free (no schema change); glue-ups uncapped, the thinnest thickness first |
| `e09003b` (parametric resize) | `index-B7bX5cuX.js` (CSS `index-Dea2G94f.css`) | 29 | free (no schema change); a too-wide part is `too wide` again, not glued up |
| `ee43d69` (saved views) | `index-CaZZjZyz.js` (CSS `index-xLh3I_zO.css`) | 29 | free (no schema change); the Overall size section is gone |
| `c0d3b30` (X-ray) | `index-DQJDNnyg.js` (CSS `index-Cag10lzx.css`) | 28 | REFUSES every project saved at 29 — export first; saved views are gone |
| `74b6289` (section caps, fu 347) | `index-COyw6_WQ.js` (CSS `index-Cag10lzx.css`) | 28 | free (no schema change); the X-ray button and R are gone |
| `97b7b1e` (tiny weights read `under 0.1`) | `index-JKBrNQAt.js` (CSS `index-Cag10lzx.css`) | 28 | free; the speckled caps and hidden cap outlines come back |
| `cf911cc` (align / space evenly) | `index-5OtJpPqw.js` (CSS `index-Cag10lzx.css`) | 28 | free; a tiny weight reads `0.0` again |
| `582ce1e` (part labels) | `index-CvkZOxnI.js` (CSS `index-BS0G1u8z.css`) | 28 | free (no schema change); the Align section is gone |
| `5395a21` (weight) | `index-DawoF3J5.js` (CSS `index-iD0ojmiF.css`) | 28 | free (no schema change); Labels… is gone |
| `fbe4bd2` (half-blind copy review, fu 518, 520) | `index-BBLukTqT.js` (CSS `index-BxxVIKzR.css`) | 27 | **REFUSES every project saved at 28** (a custom material's density) — export first |
| `33de29a` (half-blind dovetails) | `index-aWJcbSuP.js` (CSS `index-BPZZhioK.css`) | 27 | free (no schema change); the old pins line, fault reason and tinted lap band come back |
| `c6f60bc` (copy review, fu 491, 512) | `index-k4AGntBh.js` (CSS `index-BRfNHt6R.css`) | 26 | **REFUSES every project saved at 27** (a half-blind lap) — export first |
| `72228cc` (dovetails) | `index-BEpsbfAI.js` (CSS `index-BRfNHt6R.css`) | 26 | free (no schema change); the old box-joint and dovetail wording and the fixed kept list come back |
| `975e418` (box joints) | `index-EQnlonaA.js` (CSS `index-BvtLBoRl.css`) | 25 | REFUSES every project saved at 26 — export first; dovetails stop |
| `fc4302a` (stretchers) | `index-D-XnmIBh.js` (CSS `index-BvtLBoRl.css`) | 25 | free (no schema change); Box joint the corners is gone, finger notches already cut stay as plain rectangular cuts (the cut list reads them as notches again) |
| `447df4b` (square-set legs) | `index-3F79fb4S.js` (CSS `index-BvtLBoRl.css`) | 25 | free (no schema change); Add stretcher and Fit the stretcher again are gone, stretchers already added stay as plain parts with tenons and their sockets |
| `0699965` (round tenons) | `index-ObjqEMR0.js` (CSS `index-BvtLBoRl.css`) | 24 | REFUSES every project saved at 25 — export first; square-set leans and compound end cuts stop |
| `aa1f841` (angled holes) | `index-B114iN-Y.js` | 23 | REFUSES every project saved at 24 — export first; tenons, joints and Tenon the legs stop |
| `f3fced0` (splayed legs) | `index-B3SCZcHR.js` | 22 | REFUSES every project saved at 23 — export first; tilts and sockets stop |
| `68dca2d` (mirrored links) | `index-_J_yZLbU.js` | 21 | REFUSES every project saved at 22 — export first; leans stop |
| `e2729ee` (AI profiles) | `index-D_ed_oQ3.js` | 20 | REFUSES every project saved at 21 — export first; mirrored links stop |
| `ef88e09` (AI bands) | `index-lH3mycr3.js` | 20 | free; Claude stops authoring profiles, and the design form returns to four angle arrays |
| `0b5e5ca` (wording, fu 410–412) | `index-CuLt9iDe.js` | 20 | free; also Claude stops authoring edging |
| `b569dca` (shop words) | `index-B3SxN3Yk.js` | 20 | free; also the old wording (fu 411/412) |
| `424c184` (AI holes) | `index-D3k3tvUe.js` | 20 | free; also "+x" returns to the change list |
| `98f8296` (Refine carries features) | `index-BJwLoCPr.js` | 20 | free; Claude stops authoring holes (Refine carries them again) |
| `3162e68` (fu 419) | `index-DoG-TXKm.js` | 20 | free; Refine refuses holed, curved, profiled, banded and hardware projects again |
| `1d39344` (joinery chunk 3) | `index-bKxsxRuC.js` | 20 | free; a Mitred notched corner prints its old mitre again (fu 419) |
| `100c691` (notch drop) | `index-COsxvOYF.js` | 20 | free; joinery refuses banded projects again; a strip counts its full side again |
| `133c669` (joinery chunk 2) | `index-CYPvNoJ0.js` | 20 | free; a metric notch may drop on load again (fu 416); a bowed rail's ends join as butts again (fu 415) |
| `f3493a7` (joinery chunk 1) | `index-ChnyDt9R.js` | 20 | free; joinery refuses curved/profiled projects again |
| `98c7df4` (hardware) | `index-BZhrLswD.js` | 20 | free (no schema change); joinery refuses holed projects again |
| `4a6d6a1` (band wording) | `index-QDQAnB8n.js` | 19 | REFUSES every project saved at 20 — export first |
| `dc8d5c3` / `834ce5a` / `37ced13` | `index-ymPlKpkL.js` / `index-Vul7x2lO.js` / `index-Df8FpxEW.js` | 19 | same |
| `90ef45f` (chunk c2) | `index-Cqf9kRT7.js` | 18 | REFUSES every project saved at 19 — export first |
| `dc49b01` (b1) | `index-CDDCzMGJ.js` | 18 | also REFUSES a two-side stopped run; a one-side stop on a turned path loads SILENTLY as a2's straight prism (on an arch it vanishes; data intact) |
| `3ee667e` (a1 + a2) | `index-BbXkYYy4.js` | 18 | also REFUSES an All round loop |
| `5a9ead8` (edge profiles 1 + fu 388) | `index-B_aEoJl0.js` | 17 | REFUSES every project saved at 18 |
| `7f851f9` | `index-BZDp6iOz.js` | 16 | REFUSES every project saved at 17 |

**Uneven corners (fu 485, SCHEMA 35) DEPLOYED 2026-11-01** as `74269856` (`index-Bw7x_dp3.js`): `babc4b36` is now the nearest REFUSING boundary.

**Pending (not deployed): joints on featured parts (fu 486, 498 narrowed; NO schema change), branch `featured-joints`.** When it deploys
it heads this table and rolling back to `74269856` is free: the 35 build loads, draws and saves its projects byte for byte (the round
trip, `docs/versioning.md`); only behaviour returns (featured parts refused by the planners, the four kinds' adds refused on a dovetailed
part, box-jointed ends unprotected). No refusing boundary is added; `babc4b36` stays the nearest.

## Rounds shipped


| Round | Date | Schema | What it added |
|---|---|---|---|
| v1–v3 | 07-29/31 | 1–3 | boards, gizmo, names, grid; grain orientation, textures; posture, part-local grain |
| joinery (cuts) | 07-31 | 4 | `Cut`: stock removed by sub-box decomposition |
| cut list line | 08-01 | — | printable sheet, diagrams, label layout, per-face views, board feet, ghost box |
| sheet nesting | 08-02 | 5 | guillotine-cuttable layout; `stock: { kerf }` |
| snap-move, grabs, cut points | 08-02/03 | — | the Move tool; snap points on cuts |
| guides + tape, type-anywhere, cardinal guides | 08-04 | 6 | the Tape tool, `guides` |
| project library | 08-14 | — | multiple projects; `sloyd.library.v1` (layout 1) |
| 08-31 batch | 08-31 | — | fu 157/158, 97/131, 148, 92, 140, 159–163 (163 from a bug report: ply UV sign) |
| generate, batch variety, held and stable, key check | 10-03 | — | prototypes via Claude (inv 36, 39) |
| stopped cuts, phantom cut, joinery | 10-04 | 7 | `stopMin`/`stopMax`; "Add joinery…" (inv 40, 41) |
| cut words / lines / storage, 198–200, 197 | 10-04/05 | — | `cutShape`, `storedAsShape`, `clippedRegion` |
| joinery fixes, joinery residues | 10-05 | — | fu 182–191, 201–203 |
| multi-select, hide/unhide | 10-05 | — | `selectedIds` (inv 42), `hiddenIds` (inv 43) |
| quarter turns | 10-05 | 8 | true 0/90/180/270 turns, `axisFrame` (inv 44) |
| copy in a row | 10-05 | — | `rowLayout`, `copyInRow` (inv 25) |
| linking | 10-06 | 9 | `Board.link` (retired in 11) |
| assemblies | 10-06 | 10 | `instances` + `definitions`, Group/Ungroup (inv 46) |
| components | 10-07 | 11 | shared definitions, links as `Shape`s (inv 45, 46) |
| generate assemblies | 10-09 | — | generated assemblies + role-linked components, distinct-part cap |
| refine | 10-09 | — | refine by instruction: new project + change list (fu 179) |
| refine joined | 10-09 | — | refine keeps joints: unjoin + exact gate, fixed choices (fu 238) |
| repair joints | 10-09 | — | Repair joints: prune pre-a899b51 strays, prove by the gate (fu 240) |
| estimate range | 10-09 | — | Refine/joinery cost shown as a measured range (fu 236) |
| refined name | 10-10 | — | Derived project names count a repeat ("— refined 2", "copy 2"; fu 237) |
| join repair text | 10-10 | — | A joined Refine labels joinery's repair rounds "Choosing joints — …" (fu 242) |
| record-only 243/244 | 10-10 | — | Dialog memos refuse instead of throwing; residue tests; live pass (fu 243, 244) |
| older record-only | 10-10 | — | Fu 211–239 triaged and closed: eye toggles share one undo entry, no-op edits push none, guards, ~140 tests |
| joinery end cuts | 10-10 | — | A cut at a resized end follows the part in any storage form (fu 205); 206 pinned; residue fu 245 |
| opposite-end cut | 10-10 | — | A full-span cut stored into the far end runs out the grown length too (fu 245) |
| posture handedness | 10-10 | 12 | On-edge reverses thickness so all postures share one hand; v12 mirrors on-edge cuts; every sheet view true (fu 215) |
| 246/226/227 | 10-11 | — | Deleting an assembly's last part removes it; dead eyes say why; `›` reserved in written names; sweep re-run on flipped views |
| 229/233 | 10-11 | — | Ungroup keeps the other copy's hidden assembly hidden (as its children); one cap report for one fault |
| mirrored instances | 10-11 | 13 | `Instance.mirrored`: a live mirrored copy through the one composition; Mirrored checkbox, Copy mirrored, ⇋ badge |
| ui polish | 10-11 | — | Grey/walnut palette; tools and view float over the viewport; Claude ▾; action row with More ▾ and a trash icon; Guides footer |
| 248–250 | 10-11 | — | Viewport colours approved on real hardware; ProjectMenu gets Popover's Safari focusout guard; snap markers in muted milk-paint tones |
| plans sheet | 10-11 | — | Printable Plans sheet (exploded isometric, dimensioned third-angle elevations of the piece and each assembly); viewport Explode slider, read-only while exploded (inv 47) |
| lumber yield & cost | 10-12 | — | Cut list Buying section: board feet × waste factor, by-the-piece boards packed and swapped to the cheapest size, sheets; prices per browser (`sloyd.shop.v1`) in a Lumber & prices dialog |
| 254/264/273 | 10-12 | — | Plans trio height cap (tall pieces print on one page); a one-child container is not an explode level and its drawing is not repeated; a note when a smaller unpriced size would hold a board |
| angle cuts (chunk 1) | 10-12 | 14 | `Board.angleCuts` (half-space plane cuts, stored `kind`); `boardBodies` clips pocket cells; tapers drawn, edged, snapped, on the Plans sheet, cut list (bench lines, short point) and part diagrams; Taper preset; joinery/Refine refuse angled projects |
| angle cuts (chunk 2) | 10-12 | — | Miter preset: "+ Add ▾" (Taper, Miter, Miter both ends — one undo entry), End/Across/Long point/Angle controls (ratio stored, 45° exact), AngleField (DimensionField with a degree parse/format), the miter line names the long point |
| angle cuts (chunk 3) | 10-12 | — | Bevel (Face, Long point, Angle; along the length) and Chamfer (any of 12 edges, Size; exact legs) presets and their final bench wording; the angle-cuts feature is complete |
| AI tapers (chunk 1) | 10-13 | — | Add joinery and Repair accept tapers; the taper-at-joint refusal; checks trust only a taper's flat wood (`contactSolids`) |
| AI tapers (chunk 2) | 10-13 | — | Generate and Refine read/write tapers in world words (`taperWorld.ts`); the taper-joint design fault; joined Refine with tapers |
| turned links | 10-13 | — | Role linking aligns angle-cut ids and tries quarter turns: four tapered legs are one component (fu 301); cut order is not geometry |
| 309–313 | 10-13 | — | AI-tapers residue: Refine refuses a taper the converter would reject; the change list diffs tapers face by face; an unjoined Refine states its fault once; taper tests in every pose |
| 302/303 | 10-13 | — | Overlap and the tip check read a tapered part's real bodies (`clipConvex`, `partMass`); untapered results byte-for-byte unchanged |
| standard views + image | 10-13 | — | Front/Side/Top/Iso (the Plans sheet's views; camera up stays +Y, Top tilted 1e-4 rad); Save image (one clean frame, `toBlob`, `StorageAdapter.exportImage`); framing frames exploded parts where drawn (fu 260) |
| AI angles (chunk 1) | 10-13 | — | Add joinery and Repair accept miters, bevels and chamfers: contact trusts their flat wood (`touchedRegion`/`splitRegion`), a cut running into a joint refuses unless it clears the tenon (`angleConflicts`), joinery keeps angle cuts on their wood (`rebaseAngleCuts`, fu 307) |
| AI angles (chunk 2) | 10-14 | — | Generate and Refine write miters, bevels and chamfers in world words (`angleWorld.ts`); exact untouched angles (`angleRatiosOf`); `angle-joint` design fault; the change list names them; chamfered legs link through turns; the design schema in `$defs` (the API's compiled-grammar cap) |
| custom materials (chunk 1) | 10-14 | 15 | User-defined solid and sheet materials (kind in the id, inv 49): a browser library and per-project copies (`doc.materials`, pruned to what parts use); Materials & prices (was Lumber & prices); Properties picks project/library materials and New material…; Refine keeps them (per-project schema enum; Generate's byte-identical) |
| custom materials (chunk 2) | 10-14 | — | Nominal lumber names (`units/nominal.ts`, exact match): cut-list rows named when every board is the section, Buying `2×4 × 8′`, a Properties Nominal size select, the Sold in nominal sizes switch; pine is nominal |
| holes (chunk 1) | 10-14 | 16 | `HoleRow` (blind/through, a row of `count` at `pitch`, inv 50): rendered open (walls, bottoms, rims), centre snap points, `holeFaults`' strict rule, bench lines (32 mm pitch at 1/64 + mm) and cut-list grouping; Holes section (Hole, Shelf-pin row); joinery/Refine/Repair refuse holed projects |
| holes (chunk 2) | 10-14 | — | Plans sheet: hole rims (96-gons; edge-on as one segment) and wall silhouettes through the one hidden-line pass, occluded by the hole-free bodies; plan paths chain within a part; part diagrams: ellipses, centre marks, dashed depth sides, each row's bench line as a note; the Hinge cup preset |
| section cut | 10-15 | — | Viewport section: one Front/Side/Top plane (slider, exact field, Flip), GPU-clipped parts and edges, exact solid caps from the bodies minus bores (one winding, outline = union boundary), picking/snapping on the kept side (guides exempt); view state only (inv 51) |
| metric display (chunks 1–2) | 10-15 | — | Per-project `in \| mm` Units switch; whole mm for fields, typing (a bare number is mm), tape, cut list, bench lines (holes to 0.1 mm), drag snap; drawings bare mm + "Dimensions in mm" note; Buying parts in mm, trade sizes with mm brackets; metric grid (inv 52) |
| fu 354 | 10-15 | — | Metric parts match nominal sections and stock when they READ the same whole mm (`nominalName`, `fitsStock`, one `mmTicks` rounding); imperial exact |
| fu 360 + 355 | 10-15 | — | Built-in pine's default stock adds the nominal 2× and 4×4 sizes (36); metric design faults show mm in the Joinery/Refine dialogs (`Violation.shown`), the model's text unchanged |
| fu 357 | 10-15 | — | A metric sheet's `Dimensions in mm` repeats in every printed page's top margin (`@page metric-sheet`, margin box) |
| curves (chunk 1) | 10-15 | 17 | `Board.curves` (`CurveCut`: a closed waste outline of lines and minor arcs in a face's (u, v), cut clean through one dimension; inv 53): clipped or split bodies, built edges, smooth normals, a watertight mesh and cap; arc snap points; bench lines and grouping; Curves section (Arch, Half-round notch, Bow, Rounded corner(s)); holes into a curve's waste fault; joinery/Refine/Repair refuse curved projects; an unknown segment type refuses the document |
| curves (chunk 2) | 10-15 | — | Plans sheet: arcs at `DRAWING_CURVE_TOLERANCE` 0.001" (≤96 chords) through `curveDrawEdges`, visibility on the model chord, edge-on views unrefined; silhouettes of curved surfaces (`silhouetteLines`; fixes open rounded-top ends and the missing arch crown). Part diagrams: hatched waste, sharp-vertex lines on their own face, curve notes (`curveLineEntries`). Fu 361 |
| follow-ups 1 | 10-15 | — | Fu 369 (a curved part's holed planes as one region: watertight, ~3x faster), 375, 339, 262 (+261), 338/359 (the user's rulings), 335, 348, 344 + 263, 316, 296 |
| fu 368 | 10-16 | — | A non-convex waste rebuilds ~52 → ~6 ms: `bodyEdges` lookups indexed (byte-identical), convex pieces merged (Hertel–Mehlhorn) |
| follow-ups 2 | 10-16 | — | Fu 297, 290, 314, 287/292 (rulings), 208/209 (undo, redo, delete refused mid-drag), 210 |
| follow-ups 3 | 10-16 | — | From the 1–178 triage: fu 168 (failed run's spend), 53, 152, 95, 35 (unopenable project says why), 3, 18, 9, 23, 40, 14, 57, 11 |
| fu 96 | 10-16 | — | Sheet and board layouts: a part too small for its number gets a callout row beside the drawing, with a leader |
| follow-ups 4 | 10-16 | — | Fu 127, 13, 54, 2 (test gaps), 98 (Saw kerf field), 154 (two tabs: pinned), 6 (spaced mixed lengths) |
| plans balloons | 10-16 | — | One numbered balloon per cut-list row on the Plans sheet's exploded view; the cut list and its layouts print the row number (fu 252) |
| feature callouts | 10-16 | — | Lettered feature tags on the Plans sheet's elevations, a key list per trio (fu 333, 279, 362) |
| follow-ups 5 | 10-16 | — | Fu 216 (mm joinery cuts on the exact grid), 7, 51, 71, 78; 151 (row actions on keyboard focus) |
| print sections | 10-16 | — | Fu 383: each cut-list section and Buying prints on a new page; 381(4) a part keyed once |
| follow-ups 6 | 10-17 | — | Fu 8, 17, 19, 27, 126, 128, 169, 175, 234 (the last small items); 269 cheapest-plan Buying |
| section views | 10-17 | — | Plans sheet: the viewport's section as a hatched Section A–A of the assembled piece after its trio, the A–A line on one elevation (fu 256) |
| presets batch | 10-17 | — | Taper two/four faces (fu 278); the Chamfer row edits each leg and a Raised panel preset (fu 298); a Kind select on curve rows, `curveAs` (fu 367) |
| presets minors | 10-17 | — | The Kind select judged on focus (not every render) and a greyed option says why; preset menu details read the project's units |
| edge profiles (chunk 1) | 10-17 | — | Full-length Roundover, Cove, Roman ogee, Bead, Thumbnail (+ fillet) as recognised `CurveCut`s; a Profiles section, bench lines, Plans keys (fu 365 half); fu 386 (`EDGE_ON`); curved edges no longer graze hidden; four-edge tops rebuild in a frame |
| profile runs (a1) | 10-17 | 18 | Edge profiles stored as `Board.profiles` (moved from `curves` on load); every reader through `geometryBoard`; unbuildable runs refused |
| profile runs (a2) | 10-18 | — | Stopped profiles on a straight side with the router's run-out (`runout.ts`): bodies, edges, smooth watertight mesh, silhouettes, snaps, words; presets take the first fitting edge |
| profile runs (b1) | 10-18 | — | Profiles follow the outline: End to end round corner arcs and along arches, All round (loops load); swept bodies (`profilePath.ts`, `sweep.ts`), edges, mesh, drawings, faults, words; a saved run too tight to follow runs straight |
| profile runs (b2) | 10-19 | — | Stops on a turned path (a run-out about the bit's axis in the station chord's frame) and two-side runs (Stop side); a saved a2 stop on a turned path follows, or runs straight with its cause |
| chunk c1 | 10-19 | — | Swept rebuilds faster, byte for byte (`sweptIdentity` pin): plans/chords once per part, scalar clip/minusCover, float32 mesh, scalar bodyEdges setup; ogee loop 80 → 61 ms, two loops 58 → 36 |
| chunk c2 | 10-19 | — | A shaped part is ONE geometry (`partMesh`); exact twin seams skipped (`seams.ts`); covered faces make no edge candidate; ogee loop 63–72 → 48 ms (gate missed), others ≤ 41; idle frame 320 → 183 ms (software GL) |
| edge banding (chunk 1) | 10-20 | 19 | Band types and bands (`banding.ts`, inv 54): the cut list's core sizes, band lines and solid strip rows; nesting at core size; Buying's strips and tape block; Banding in Properties, Edge banding in Materials & prices; joinery/Refine/Repair refuse banded projects (deployed `index-Df8FpxEW.js`) |
| edge banding (chunk 2) | 10-20 | — | Bands visible: band looks by a triangle post-pass (`bandFaces.ts`), glue lines (`glueLines`) in the viewport and on the Plans sheet (`band` tags, a key per band type), part diagrams' band marks, band and core notes, a strip's mitres (deployed `index-Vul7x2lO.js`) |
| + Add banding | 10-20 | — | The Banding section on the additions' pattern (`+ Add banding ▾`, then the selects and `Band ▾`); `New solid edging…` opens Materials & prices with a new Solid row (deployed `index-ymPlKpkL.js`) |
| band wording | 10-20 | — | Band lines list three or more sides and read `all four sides`; Buying's unpriced tail counts band types apart (fu 395(2)–(3); deployed `index-QDQAnB8n.js`) |
| hardware (BOM) | 10-21 | 20 | Hardware types (name, pack size, price) per project; counts on parts, assemblies and the project that multiply with copies (`hardware.ts`, inv 55); the cut list's Hardware section with where-used lines, Buying's Hardware block; Properties' Hardware section, Materials & prices' Hardware section; Refine refuses hardware on parts. **Built on merged `98c7df4`, deployed 2026-10-21 (`index-BZhrLswD.js`)** |
| joinery accepts holes (chunk 1) | 10-21 | — | Add joinery rules out only the joint kinds whose zone a hole enters (`featureZones.ts`, watched trials; rabbet and lap units), says why per site (`ruledOutText.ts`); `rebaseHoles` + `resizeAt` inverse; the gate compares holes; Repair accepts holed projects; Refine still refuses (inv 41/50; fu 328 closed, 413, 414). **Merged `f3493a7`, deployed 2026-10-22 (`index-ChnyDt9R.js`)** |
| joinery accepts curves and profiles (chunk 2) | 10-22 | — | Add joinery rules out only the joint kinds whose zone a curve or profile enters (`featureRegions.ts`; judged in the original frame, P5; per-face run-through exception, P7); `rebaseCurves` / `rebaseProfiles` + `resizeAt` inverse; the gate compares curves and profiles; Repair accepts curved and profiled projects; Refine still refuses (inv 41/53; fu 363 first piece closed, 415). **Merged `133c669`, deployed 2026-10-22 (`index-CYPvNoJ0.js`)** |
| notch drop + fu 415 | 10-22 | — | A metric Half-round notch stored at its stored chord's half circle; the loader holds one a few ulps past it (fu 416, closed); a curve that only meets a tenoned end keeps the growing kinds when it clears the tenon (fu 415, the user's ruling; fu 417 the cost); `rectOverlapsWaste` counts a side only where it enters the waste. **Merged `100c691`, deployed 2026-10-22 (`index-COsxvOYF.js`)** |
| joinery accepts bands (chunk 3) | 10-22 | — | Add joinery rules out only the joint kinds a band is in the way of (`bandRegions`, judged as stored in the original frame, P9–P11; an edged shelf housed whole in a dado, the user's ruling); a stopped dado narrowed to the stop ends that clear ("Offer clear ends") with its smallest inset clearing a receiver band ("Fix now"); strips, tape and glue lines count only the visible run (`visibleRun`, P12–P14); the gate compares bands; Repair accepts banded projects; Refine still refuses (inv 41/54; fu 398's joinery and Repair half closed, 418–423). Merge `1d39344`, deployed 2026-10-22 (`index-bKxsxRuC.js`) |
| Refine carries features | 10-22/23 | — | Refine accepts holes, curves, profiles, bands and hardware: carried by flat name onto the returned part in the ORIGINAL frame (`featureCarry.ts`, `frameFor`; inv 56), before the load gate and linking; a featured part turned onto another face goes back to the model (`feature-turned`); the done view lists Not kept and Check at the new size (`carryText.ts`); joinery's ruled-out notes shown; the four refusal modules deleted (inv 41/50/53/54/55; fu 328/398 closed for Refine, 363 Refine reading, 424–427). **Merged `98f8296`, deployed 2026-10-23 (`index-BJwLoCPr.js`)** |
| AI holes | 10-23 | — | Generate and Refine author hole rows in world words (`holeWorld.ts`, the ONE converter; `holeSnap` nearer of 1/64in or whole mm; canonical rows); untouched rows return exactly (exact-row map, original order kept); `hole-fault` kept and fed back (`holeDesignFaults.ts`); mirrored sides link through turns (`turnCandidates`, `alignedTo`); holes leave the carry; a holes-only part keeps its frame only without a turn (rank + thickness rule); schema compiled live first probe (fu 322) (inv 40/48/50/56; fu 329 closed, 428, 429). **Merged `424c184`, deployed 2026-10-23 (`index-D3k3tvUe.js`)** |
| shop words | 10-23 | — | Refine's change list in shop words (`shopWords.ts`: top/bottom, inside/outside toward the frame's middle, else left/right/front/back; ends absolute); a same-looking add+remove hole pair is one "moved" line; the prompt names +z the front (spec `2026-10-23-sloyd-shop-words-design.md`; fu 431, left as is). **Merged `a4b51fd`, deployed 2026-10-23 at `b569dca` (`index-B3SxN3Yk.js`)** |
| wording | 10-23 | — | `FEATURE_CHECK_FAILED` names edging; the link note says what is not shared (fu 411); per-copy hardware totals per type (fu 412); fu 410 left silent. **Deployed at `0b5e5ca` (`index-CuLt9iDe.js`)** |
| AI bands | 10-23 | — | Generate and Refine author edge bands in world words (`bandWorld.ts`; `edging` = veneer, a project type, or `solid <material>` minted once as `<Label> edging` at 1/4in); band types threaded through every path; band faults fed back (not for curved parts, whose bands stay carried); banded parts link through turns; Generate edges exposed plywood front edges by default; `vec3` into `$defs` (fu 322) (inv 48/54/56; fu 430 chunk 1, 432, 433). **Merged `e7ce893`, deployed 2026-10-23 at `ef88e09` (`index-lH3mycr3.js`)** |
| AI profiles | 10-23 | — | The design form's four angle arrays merged into ONE `angles` item to fit the grammar (`toWireDesign` / `parseDesign` split; the internal form unchanged); Generate and Refine author edge profiles in world words (`profileWorld.ts`; untouched entries exact through the exact-entry map); `profile-fault` kept and fed back (`profileDesignFaults.ts`); profiled parts link through turns and follow the rank + thickness frame rule; a part with curves or a two-side run keeps its profiles carried (`carriesProfiles`); profile lines in the change list (inv 40/41/48/53/56; fu 430 closed, 434). **Merged `30f1299`, deployed 2026-10-23 at `e2729ee` (`index-D_ed_oQ3.js`)** |
| mirrored links | 10-23 | 21 | A linked part may be its Shape's MIRROR image (`mirrored`, an own field of a shaped part; `resolveBoard` applies it by flag flips, `mirrorFeatures`): edits lower through it exactly (`lowerOwnMirror`), a side is chain parity XOR the flag (`sideAt`); Generate and Refine link mirror twins (`mirrorCandidates`, after turns); the Mirrored checkbox (world X, in place) and ⇋ badge; joinery keeps a mirrored link (exact regroup); Unlink leaves two plain parts as they looked (inv 44/45/46; fu 432 closed, 435). **Merged `a2ad5f6`, deployed 2026-10-23 at `68dca2d` (`index-_J_yZLbU.js`)** |
| splayed legs (chunk 1) | 10-24 | 22 | A part LEANS (`Board.lean`: two slopes and a facing dimension, shared, upright only; `lean.ts` the ONE home): typed rake and splay in world words (the Lean section: magnitude fields and direction selects, the resultant and sightline readout, Clear lean); position stays the pre-lean min corner, the pivot is the top's centre (a resize keeps it); mirrors by `leanFlip`; every world crossing composes it and every extent reader uses `partBounds`; drags round the delta; Level the ends (`levelEnds.ts`: two end miters, length rounded up to the grid); the viewport, snapping, section caps, drawings and a Plans note read it; the checks rest a leaning part on its level faces (`leanContacts.ts`); joinery and Repair refuse it, Refine keeps it as is (`leanKeep.ts`) (inv 57; inv 2/24/25/38/39/41/42/44–47/51/56 clauses; fu 436–446). **Deployed `f3fced0`, `index-B3SCZcHR.js`** |
| angled holes (splayed legs chunk 2) | 10-24/25 | 23 | A hole row's bit TILTS (`tiltAlong` / `tiltAcross`, flag-relative slopes; `holeTilt.ts` the ONE home of tilt math; one bound, 45°): typed in the Holes panel (Tilt toward end / side, the readout off square and sightline); faults exact or conservative, never under, and a new `too-shallow`; the mesh watertight, square holes byte for byte; caps, drawings, part diagrams, snap points, callouts and the bench line read the bit; Bore leg sockets bores a seat along its leaning legs' axes (`legSockets.ts`; stale sockets noted); a holed part may lean and a leaning part takes holes (one refusal: a seam re-choice on a holed part); Level the ends keeps holes (`holeRebase.ts` `levelEndHoles`); a leaning part's caps subtract its bores; Refine keeps a part with a tilted row exactly, a joined Refine refuses one (inv 44/50/51/56/57; fu 437 closed but the round tenon, 447–456). **Deployed `aa1f841`, `index-B114iN-Y.js`** |
| round tenons (splayed legs chunk 2b) | 10-25 | 24 | A part's end carries a ROUND TENON (`Board.tenons`, at most one per end, shared; `roundTenons.ts` the ONE home, `tenonFaults` the ONE fault decider, conservative): typed in the Round tenons section (after Holes); built as two square-span view curves through `geometryBoard`, the mesh watertight, a faulted tenon building nothing; edges, caps, snap points (tip and shoulder centres), drawings, part diagrams and a bench line per tenon; a tenon SEATED in a matching single bore is a JOINT (`tenonJoints.ts`: coaxial, same diameter, entered, a blind bottom not passed): its wood not measured against the socket's part, a tenon's wood never a contact, and inv 39's new clause (d) holds either part by a partner grounded without it, leaning parts included; Bore leg sockets' `Tenon the legs` fits each leg's top tenon flush with the seat's top in the same entry, and finds a tenoned leg by its tenon's centre segment (`tenonInSeat`); joinery and Repair refuse a tenoned part, Refine keeps it as is (inv 58; inv 2/38/39/40/41/44/45/48/50/56/57 clauses; fu 447 closed, 457–466). **Merged `0699965`, deployed 2026-10-25 (`index-ObjqEMR0.js`)** |
| square-set legs (splayed legs chunk 2c) | 10-26 | 25 | A lean may be SQUARE-SET (`Lean.square`, the default for a new lean): tilted onto its slopes, never turned about its axis (`leanMap` m = T), so its faces stay within about 1° of the stool's sides; the Lean section's Set select (`Square to the sides` / `Turned to the lean (one-cut ends)`), refused on a holed part when it would turn it; an end miter may slope across both cross dimensions (`AngleCut.across`, a COMPOUND miter, anchored at the through centre, `depthAtCross`), stored, loaded, drawn (both cross views), keyed, cut-listed and mirrored by flag flips; Level the ends cuts a square-set leg's ends as compound miters; a round tenon's compound tip seats on its true disc minimum; joinery and Repair refuse and Refine keeps a compound cut, `worldAngles` never misreads one; Clear lean keeps the cuts (inv 59 new; inv 40/41/44/45/48/56/57/58 clauses; fu 438 amended, 470–474). **Merged `447df4b`, deployed 2026-10-26 (`index-3F79fb4S.js`)** |
| stretchers (splayed legs chunk 3) | 10-26 | — | **Add stretcher**: with two upright legs selected (leaning or not), the multi-selection panel's Stretcher section (Height, Rung size, Tenon diameter) adds, in ONE undo entry, a square `flat` rung along world X or Z at the typed height between the legs' axes — the axis made exactly axis-aligned, the stock length and shoulder-to-shoulder rounded DOWN to the grid, a round tenon on each end to the leg's axis — and a BLIND socket in each leg along the rung's axis (`rungSocketRow`, sharing `boreRow` with Bore leg sockets), reusing a linked leg's existing row the tenon seats in; every refusal before any write; the default height staggers past an existing socket; the rung's panel reads `Between <A> and <B>, <h> up · shoulder gap up to <g>`, or `No longer fits … — Fit the stretcher again.` and the button, which re-fits the CLOSURE of rungs sharing those rows in place, ids kept; the rung is held by the existing joint (inv 39 (d)); nothing stored, legs found structurally (`stretchers.ts`, `stretcherText.ts`, `panels/Stretcher.tsx`; inv 60 new; inv 50/58 clauses; fu 438 closed, 475–483). No schema change: rolling back to `447df4b` is free (no rollback-table row — no schema boundary). **NOT merged or deployed** |
| box joints (dovetails chunk 1) | 10-27 | — | **Box joint the corners**: with two or more parts selected, the multi-selection panel's Box joints section (Finger width, Swap fingers) finds every corner the selection makes in pairs, runs both parts out to the outside faces and cuts exact complementary fingers (at least five, every one the same width, the leftover one odd finger at the bottom edge and a sliver under w/4 merged into its neighbour: the user's ruling after the build, Task 9) into both ends in ONE undo entry; re-running re-plans in place; written back through `writeBackParts` (keepWorld, link post-condition); a box joint is ordinary rectangular cuts, recognised by SHAPE (`boxJoints.ts`, `boxJointText.ts`, `resizeEnd.ts`; inv 61 new, inv 56 extended); the cut list and diagram print one line per set; Add joinery leaves a box-jointed part's size and place alone; Refine keeps box-jointed parts and box-jointed assemblies whole and works on a joined project (`fingerClaim.ts`; Repair claims sets too). No schema change (a box-joint-free project is byte for byte as before; no rollback-table row). Fu 484–496. **Merged `975e418`, DEPLOYED 2026-10-27** (`index-EQnlonaA.js`) |
| dovetails (through) | 10-27 | 26 | **Dovetail the corners**: with two or more parts selected, the Dovetails section (Slope 1:4–1:12, Tails, Swap tails and pins) cuts hand-cut through dovetails — half pins at both edges, 1/4" (6 mm) pins, the tails sharing the rest — into the ends of every corner the selection makes, in ONE undo entry; a STORED parametric feature `Board.dovetails` (shared, mirrors by flag flips; `dovetails.ts`, `dovetailModel.ts`, `dovetailText.ts`, `dovetailBench.ts`; the corner planner shared with box joints, `cornerPlan.ts`; inv 62 new, invs 38, 40, 44, 45, 48, 56, 61 extended); geometry as square-span view curves; the checks read real bodies with inscribed contact boxes; the cut list prints one line per dovetail and two dimensioned bench drawings side by side on the tail part's row; joinery leaves them alone, Refine keeps them, Repair never changes them. A dovetail-free project is byte for byte as before. Fu 497–515. **Merged `72228cc`, DEPLOYED 2026-10-27** (`index-BEpsbfAI.js`) |
| copy review (box joints, dovetails) | 10-27 | — | Nine wording changes the user approved (fu 491, 512): too narrow for five <w> fingers, a hole's fix, dovetails at that end, each <Te> wide at the end, their narrow ends on, the part is too short for it, Refine can't yet keep box joints on a part with other joints too, one odd finger; and Refine's done view `Kept exactly as is: <name> (<reasons>)` (`keptWhy`, `RefineOutcome.leaning.why`). No schema change. **Merged `c6f60bc`, DEPLOYED 2026-10-27** (`index-k4AGntBh.js`) |
| align / space evenly | 10-28 | — | The multi-selection panel's **Align** section: align left/centre/right (X), bottom/middle/top (Y), back/centre/front (Z) to the item selected first (named in the panel; it never moves); **Space evenly** along X/Y/Z with three or more, the outermost two fixed, equal gaps, refused with a sentence when the parts don't fit. Real extents (a leaning part leaned, an assembly whole); exact, never rounded (inv 25), one undo entry, held points re-judged. No schema change |
| part labels | 10-28 | — | **Labels…** in the cut list opens a Labels sheet in its place: one sticker per piece the cut list asks for (strips and every copy included) with the cut list's row number, the name, the cut size, material, grain (words; none on MDF), the project and `k of n`; four sticker sheets (Avery 5160/5163 Letter, L7160/L7163 A4) drawn and printed at true size (named `@page`s at margin 0), a Start at for a part-used sheet. `labels.ts` the ONE home. No schema change |
| weight | 10-28 | 28 | Every material has a DENSITY (lb/ft³; the built-ins fixed — pine 28, oak 44, maple 44, walnut 38, cherry 35, plywood 36, MDF 48 — and a custom material's typed in Materials & prices, kg/m³ in a metric project; `CustomMaterial.density`, schema 28). The cut list prints each group's weight under its stock (`12 lb`) and a project line (`Weight: about 47 lb`); Properties a Weight line for the selection. The weight is of the wood the model keeps (`weight.ts`, inv 63), solid edging at its own species; a material with no density is named, never silently left out. Checks, geometry, Generate unchanged |
| half-blind dovetails (dovetails chunk 3) | 10-27/28 | 27 | **Half-blind**: the Dovetails section gains a Joint select (`As they are`, the default, keeps each corner's stored kind and a new corner through; `Through`; `Half-blind`) and a Lap field (blank is Auto: a third of the pin part's thickness to 1/16" or 1 mm, at least 1/8" or 3 mm; or the stored lap on a re-plan whose pins part is unchanged); a half-blind corner stores `lap` on BOTH dovetails, the pin part's sockets STOP at the lap plane (the view-curve path, no body code; watertight, an exact partition with the lap slab the pin part's alone) and the tail part runs out to that plane through `cornerPlan.ts`' new optional `inset` hook (step 3a; box joints untouched); `dovetailCornerStyle` the ONE tails-side and lap decision; a `lap` fault before `depth`; snap corners on the lap plane; the checks add a lap-slab contact box; the cut list reads `Half-blind dovetails` and names the lap; figure B of the bench draws the lap band and `lap <x>`; joinery, Refine and Repair leave it alone (pinned). A through-dovetailed or dovetail-free project is byte for byte as before (inv 62 extended, inv 38 clause; fu 497 closed for the joint, 485 re-worded, 516–521). **Merged `33de29a`, DEPLOYED 2026-10-28** (`index-aWJcbSuP.js`) — rolling back past it (to `c6f60bc` or earlier) refuses every project saved at 27 |
| X-ray | 10-28 | — | An **X-ray** button after Section, and **R**: the selection draws solid and every other part in the existing faded look, so its joints show through (round tenons inside legs, fingers and tails at a corner). View state (`xray`, ONE writer `setXray`, reset where `section` is); `viewport/xray.ts` `fadedFor` the ONE faded decision; draw-only — picking and snapping unchanged (fu 539). **Deployed `c0d3b30`, `index-DQJDNnyg.js`** |
| saved views | 10-28 | 29 | `SloydDocument.views` (`validateViews`; camera with ortho stored as visible height, section, explode, hidden ids — a hint, re-keyed by Group/Ungroup in the same edit); a `Views · N` footer: Save view (name field focused), go to, rename, Update, ×; the four writes are the one document write allowed while exploded (inv 47, `editViews`); going to a view is its own hide entry (inv 43); a restore's projection swap applies the saved pose instead of re-framing (`viewCamera.ts`). Joinery/Repair/Duplicate keep views; Generate/Refine start with none (fu 540–542). **Deployed `ee43d69`, `index-CaZZjZyz.js`** |
| parametric resize (stretch) | 10-28/29 | — | The assembly and multi-selection panels' **Overall size** section: type a new width, height or depth, place the stretch line (the middle by default), read the preview (grows / moves / stays), Stretch. The min side fixed; everything past the line moves exactly; a part crossing the line grows (never in thickness) and its features follow their side or refuse with a sentence; a shrink refuses a part starting in the removed wood (Rulings 7, 9); copies and links refuse rather than split; a guide plane in the viewport while armed (view state). No schema change; inv 64; fu 545–555. **Deployed `e09003b`, `index-B7bX5cuX.js`** |
| glue-ups (fu 268) | 10-29 | — | By-the-piece **Buying** glues up a part no listed stock is wide enough for (today's `too wide`, and only that): N equal strips, each 1/8" over its share of the width and 1" longer, from the thinnest thickness with a size long enough, packed and swapped down like any part; one note per glued part; strips on the board layouts carry the part's row number. A strip that cannot be cut long enough keeps the part refused (`too wide, and too long to glue up`). The cut list, Labels, Plans and weight unchanged (option A); fu 556–567. **Deployed `31dc0f6`, `index-CIx6QoDx.js`**; then capped at 24 strips, the thickness needing the FEWEST winning (fu 564, the user's ruling), **deployed `4420042`, `index-CUJBW7-r.js`** |
| counterbores and countersinks (fu 330 chunk 1) | 10-29 | 30 | A square hole row may carry a **head**: a counterbore (diameter, depth) or a countersink (diameter, 82° or 90°), drawn, sectioned, faulted per piece (a countersink conservatively as its mouth cylinder), on the bench line and the Plans keys; a **Head** control in the Holes panel and two presets, **Countersunk screw** and **Counterbored screw** (#8 / 4 mm); a headed bore never seats a tenon or counts as a socket; Refine keeps a headed part and its assembly whole. Cam-and-bolt is chunk 2 (fu 568). Follow-ups 568–577. **Deployed `4f73858`, `index-D9SIz2nX.js`** |
| construction lines (fu 130) | 10-29/30 | 31 | Axis-parallel **construction lines** in `guides` (`{ at, axis }`, canonical `at[axis] = 0`): anchor the Tape, lock X/Y/Z, press Enter with nothing typed (a typed distance still places a point; a duplicate keeps the anchor and says so); drawn dashed in axis colours across the scene, hidden while exploded and by the Guides toggle; Tape and Move snap ALONG a line (the along coordinate on the drag grid) and EXACTLY at line crossings (`line-cross`); listed and removed in the Guides list (a removed line drops a point held on its crossing, inv 24). Follow-ups 578–582. **Deployed `fb1e133`, `index-zJyvpYf3.js`** |
| construction lines round 2 (fu 578–582) | 10-30 | 32 | **Oblique lines** (`GuideRay` `{ at, to }`): Enter on a hover with no lock and nothing typed places a line through both points (an exactly axis-parallel pair is an axis line); drawn, slid along (distance from `at` on the grid), crossed (computed, 1e-6"). **Line meets face**: a `line-face` snap point where a line passes between air and wood (`lineFaces.ts` on `worldBodies`; exact on square faces; never in a bore or at a cell seam; section/hidden/moving-part rules). **Shift+Enter steps the tape anchor** by the typed distance (`kind 'offset'`, lives with its base). **Typed line edits** in the Guides list (`moveGuideLine`). **Plans**: an opt-in Construction lines checkbox draws chain lines in the piece's three views. Held points through `heldRoot`/`heldBoard` (inv 24). Follow-ups 583–591. **Deployed `9c3b57b`, `index-ByMH6Ibb.js`** |
| selectable guides (fu 591) | 10-30 | — | Guides are selectable in the viewport and the Guides list: click, Shift/Ctrl toggle, Delete, H / Alt+H / Shift+H, Escape; a line in front of a part wins, a part in front of a line wins; Tape/Move snap without selecting. **Deployed `382d825b`, `index-CLtY_ePc.js`** |
| cam-and-bolt chunk 1 (fu 568) | 10-30 | — | A blind face bore (cam) and a blind edge bore (bolt) in one part meeting as spec §3.1 defines are a **cam pair**, recognised by shape (`camBolt.ts`): exempt from `meets-hole` at one site, a watertight mesh (a window in the cam wall, the bolt wall ending on the shared loop), drawings and part diagrams trimmed, one `Cam-and-bolt ×N` bench line; **Cam lock** (each end) and **Cam bolt bore** presets; a pair's station/count/pitch edits move both rows. Follow-ups 597–601; chunk 2 (the two-part joint) stays 568. **Deployed `382d825b`, `index-CLtY_ePc.js`** |
| cam-and-bolt joint Fit again (fu 602) | 10-31 | — | With the shelf and a side selected after the shelf moved, the section reads `Fit the joint again` with a stale line, and moves the side's LOOSE bores (the planner's shape, lining up with no cam bolt on any carrier) in place onto the bolt axes: the nearest shifted set, ties refused (`CAM_JOINT_TWO_FITS`), one undo entry, R18 and the link notes covering moved rows. The shelf's own panel notes a joint that no longer lines up (`CamJointReadout`, `camJointStaleFits`). No schema change; DEPLOYED `4635ae34` (`index-SdbOfA5n.js`) |
| placed dimensions (fu 253) | 10-31 | 33 | **D in the Tape tool keeps a measurement as a dimension**: two anchors that follow their parts (a lattice point by fraction of the part's size, any other part point by its local station, a guide or offset point fixed in the world) and a world axis; the value is never stored. Drawn in the viewport (not while exploded, not on a hidden part, not in Save image), listed in a `Dimensions · N` footer (✕, hover highlight, `(part deleted)`, `(hidden)`), printed in the Plans sheet's piece trio in packed rows (X and Y in Front, Z in Side; at most 6 rows a side, a label placed by room, an off-drawing or capped one named in a note). Deleting a part detaches its dimensions; Ungroup never lands a path an anchor names. `placedDims.ts`, `PlacedDims.tsx`, `DimensionsList.tsx`, `planDims.ts` `packPlaced` (inv 65 new; inv 33 amended). SCHEMA 33: rolling back to `4635ae34` refuses projects saved since. Browser check 20 PASS + 1 partial; one bug fixed in it (viewport labels over overlays). Fu 615–628. **Merged `1a8526bd`, DEPLOYED 2026-10-31 `3cbdb5dd` (`index-dagGyDyx.js`)** |
| placed dimensions turn with their part (ruling 17) | 10-31 | — | The user's request after the deploy: a dimension with both ends on one part turns with it (a turn, a posture change, an assembly turned) — `turnDimensions` in the store's ONE `edit()` remaps the stored world axis through the part's old and new frame; cross-part and world-ended dimensions keep their axis. No schema change: rolling back to `3cbdb5dd` is free. Checked live. **DEPLOYED 2026-10-31 `3e1d59de` (`index-qqRSerpk.js`)** |
| live sizes (fu 258) | 10-31 | — | Select parts or an assembly and the viewport draws its overall WORLD width, height and depth as three lines on its box, live through a drag (`viewport/liveDims.ts` pure and tested, `LiveDims.tsx`; `partsBounds` over the covered world parts, hidden children counted, as Stretch); lines on the camera's near lower edges, outward from the piece in a square-on view, never pushed along the view axis, an edge-on axis skipped; a **Sizes** toggle (App view state, on by default); Select tool only, not exploded, not in Save image. The dimension drawing contract moved to `dimDraw.ts`. No schema change. Spec amendments A1–A4 and world sizes approved by the user 2026-10-31. **DEPLOYED 2026-10-31 `534eb37c` (`index-DwAX22kc.js`)** |
| AI curves (fu 363) | 10-31 | — | The design checks read curved parts on their real bodies (overlap, weight, contact, the floor test; a leaning part never rests on an arc chord), and Generate and Refine author arches, half-round notches, bows and rounded corners in world words (three kinds of the `angles` item, `curveWorld.ts`): untouched curves exact, faults fed back, change-list lines, linking; Refine's carried features are decided on the original (and per result part by stored id, `carriedInResult`). No schema change. Live: `docs/browser-verification-ai-curves.md` (2 compile probes, 6 live runs PASS, 8 of 10 paid). Follow-ups 630–636 open; spec Amended (build) A1–A17 and the compile entry approved by the user 2026-10-31. **DEPLOYED 2026-10-31 `63354e04` (`index-u1WGoxcq.js`)** |
| Joint callouts (fu 457, 502) | 10-31 | — | The Plans sheet keys round tenons (`Round tenon 1" dia × 3" long`, a buried one on its dashed lines), dovetails (`Through dovetails, 3 tails, 1:8` / `Half-blind …, 1/4" lap`) and box joints (`Box joint, 9 fingers 1/2" wide (one odd finger 1/4")`) like the other features; a corner's two parts share one letter; a tenon's own edges carry its tag (a mitered tip keeps its miter's), a dovetail's and a box joint's are tagged by the joint's zone, a groove through it staying the groove's. No schema change. Live: `docs/browser-verification-joint-callouts.md` (6 PASS; corner crowding and a real print owed by eye). Spec Amended (build) A1–A3 approved by the user 2026-10-31. **DEPLOYED 2026-10-31 `c96a1985` (`index-DzHegPcG.js`)** |
| Lipped fronts (fu 516) | 11-01 | 34 | The Joint select's `Lipped` dovetails a drawer half-blind with the front running out past the sides by the lip (Auto 1/4" or 6 mm), its ends rabbeted `tP − lap` deep and the sockets behind the shoulder; `Lip edges` (Ends and top / All round / Ends only) lips the top (and bottom) too, the front's J faces moved exactly (`Dovetail.lip`, `lipEdges`; inv 62). Re-plan keeps it; Half-blind/Through take the lips off; the cut-list line, Plans callout and success notes (`… taller.`) name it. Overlay fronts pinned as already expressible. Live: `docs/browser-verification-lipped-fronts.md` (no defects; the front face by eye owed). **DEPLOYED 2026-11-01 `b3a555fb` (`index-RbEDnbfC.js`)** |
| Uneven corners (fu 485) | 11-01 | 35 | Box joint the corners and Dovetail the corners (through; half-blind and lipped with the pins on the taller part and `Ends only` lips) work on a corner where one part covers the other's height — a flush drawer front taller than its sides: the joint over the SHARED span, the taller part's wood past it left plain (`Dovetail.plainMin`, `plainMax`, inv 62; box joints an ODD count, the taller part notched at both ends, read back by the recogniser's second pass, nothing stored, inv 61, the user's ruling); a staggered pair, a taller tails part on half-blind, and top/bottom lips on a taller front refuse with their own sentences; the cut-list lines, success notes, bench key, contacts and callout tags read the plain wood. **Built 2026-11-01, browser-checked (`docs/browser-verification-uneven-corners.md`, no defects) and MERGED `1a8d4e83`; copy review `74269856`; DEPLOYED 2026-11-01 (`index-Bw7x_dp3.js`)** |
| Joints on featured parts (fu 486, 498 narrowed) | 11-01 | — | Box joint the corners and Dovetail the corners accept a part whose angle cuts, curves, edge profiles and edge bands are CLEAR of the joint, and a corner-jointed part takes them clear of its zones, in either order with the same document: a lipped or half-blind drawer front with a roundover or thumbnail on its show face (the pins part's show-face slab, which the joint never touches), chest sides with an arched foot cutout, a side dovetailed at one end and shaped at the other. ONE predicate, `jointClear.ts` `notClear`, at the planner, the store and the kept-overlap note; a feature a later edit brings into a zone is kept and noted (`… reaches the dovetails at the length max end.`); box-jointed ends gain the add/edit protection dovetailed ones have (cuts, holes, the four kinds; lean and tenon `… has box joints — remove them first.`). No geometry code changed: the joint's kept wood intersects the features' (proved over eight pairings). No schema change. Follow-ups 656–664 (663 closed by the final fix wave); spec Amended (build) JF-SD1–SD14, JF-R1–R10 APPROVED. **Merged `1fd271ac`; DEPLOYED 2026-11-01 (`index-CpLvMCxk.js`)** (browser check 16/16, by eye passed) |
| Hardware links (fu 404, 406) | 11-01 | 36 | A hole row's Takes block links it to a hardware type, a count PER HOLE; hardware counts multiply by the row's count at read time (` (N from holes)` in the where-used text), links are pruned with their row, follow a plain copy's new hole ids, and survive Refine only on a restored row (a dropped one is named). The Plans sheet gains a Hardware table (no packs or prices). MERGED, deployed 2026-11-02 (`aa83f752`). |
| Latent fixes (fu 494, 505, 506, 508, 509, 664, 669, 671) | 11-02 | — | A batch of latent bugs: Properties edits on a mirrored link no longer throw on tenons or dovetails; Fit the stretcher again refuses a socket it moves into a joint zone; Dovetail and Box joint refuse a part already jointed on its other dimension (reachable before by two actions); a resize that carries a hole or cut into a joint zone is noted (`A hole reaches the dovetails at …`); a joined Refine's guard allows joinery's floor drop; Refine's role linking refuses a turn whose linked row is lost; hardware-links hygiene. No schema change. fu 672 recorded. **Merged `efaca196`; DEPLOYED 2026-11-02 as `6a0ad4a7` (`index-DhjgjZ0r.js`)** (browser check 5/5) |
| Aprons (fu 480, dowelled plumb aprons) | 11-02 | — | **Add apron**: with two upright legs (leaning or not) selected, a plumb, on-edge apron between them at a typed top, each end cut ON its leg's face (a single-slope end miter, compound on a raked leg, square on an unleaned one), its length exact, and N single-hole dowel bores per end in the apron (`… deep from the end cut` when a bore enters through the cut's face, `cutEntry`) and, lined up, tilted in the legs; a linked leg's rows reused; **the dowel joint** (two or more coaxial blind bore pairs whose mouths meet, `dowelJoints.ts`) holds a part toward the floor (inv 39 (d)), the second exception to "holes are ignored"; **Fit the apron again** re-fits it and every apron sharing its rows, keeping its top, offset and stagger. Inv 66 new; invs 38, 39, 50, 60 extended. No schema change: rolling back costs nothing. **Merged `99e4c3c4`; DEPLOYED 2026-11-02 as `30c47a2f` (`index-D81yRjkF.js`); copy review (fu 681) DEPLOYED as `56116af9` (`index-FaAGWnSD.js`); browser check 7/7 PASS.** Fu 673–706 |
| Apron tenons (fu 673, mortise-and-tenon plumb aprons) | 11-02 | 37 | **Add apron** gains a `Joint` select: `Mortise and tenon` adds the same apron with a stored rectangular tenon on each end (its shoulder parallel to the end cut, on the leg's face; `Tenon`, `Offset` toward the outside, `Tenon length`: 1/4", 1/8", 1/2" on the stool) and an oblique mortise in each leg, tilted and twisted in the leg's frame (`Board.rectTenons`, `Board.mortises`); one seated tenon is a joint (`mortiseJoints.ts`, inv 38's third exception, inv 39 (d)'s third kind); the tenon built into the bodies, the mortise hole-like (watertight mesh, caps, drawings, snaps, cut-list and Plans-key lines, Properties lists with Remove); **Fit the apron again** re-fits a tenoned apron, its tenons and depths kept; Level the ends carries mortises; joinery refuses, Refine keeps whole. Inv 67 new. SCHEMA 37: rolling back to `56116af9` refuses every project saved at 37. **Merged and DEPLOYED 2026-11-02 as `5e5d88f7` (`index-BQ2cLci4.js`); browser check 10/10 PASS; Amended (build) APPROVED; copy review (fu 716) DEPLOYED as `8257c75a` (`index-DqsNdpG-.js`).** Fu 707–736 |
| Hand-placed mortise and tenon (fu 712, 735) | 11-03 | — | The **Tenons** and **Mortises** sections author both on any part: **Add tenon** at a free end grows the part by the tenon (the shoulder stays exactly on the old end; linked parts and copies grow alike), a Length edit grows or shrinks it, the other fields edit in place; **Add mortise** cuts a square mortise in any face, its station, inset and size editable (a planner's slopes and twist kept); **Mortise to fit** cuts the mortise a tenon seats in, in the part its shoulder sits against, its readout the click's own decision (`already has its mortise`, `is longer than its mortise … is deep`). A curve or profile edit cutting into a mortise is refused (fu 735). Copy review fu 737 and fu 749 (Add tenon's readout is the click's decision) in the same deploy. |
| Through and wedged tenons, chunk 1 (fu 710) | 11-03 | 38 (NOT deployed) | **Through** checkbox on a hand mortise (and Mortise to fit plans one when the tenon reaches the far face): `Mortise.through?`, no stored depth, a tunnel in the mesh, both mouths drawn and snapped; a flush, proud or short tenon seats in it, and Properties and the Plans key say `flush` / `proud <x>` / `<x> short of the far face` (never the cut list). **Wedges** on a tenon: 1 to 3 kerfs from the tip, `make N wedges per tenon`. Fit the apron again keeps both. Merged-pending; browser check `docs/browser-verification-through-tenons.md` (controller). |
| Haunched tenons, chunk 2 (fu 709) | 11-03 | 38 (NOT deployed; with chunk 1) | **Haunch** on a rect tenon at a width edge (to the edge, or stopping short of it) and the **stepped mortise** that takes it (a second convex piece; the step may run out through the receiver's END, the one exemption): `RectTenon.haunchFrom` / `haunchInset` / `haunchLength`, `Mortise.haunchSide` / `haunchLong` / `haunchDepth`, each group all-or-none. A haunched tenon seats only in a stepped mortise on the `width ↔ long` pairing and the reverse (inv 67). Mortise to fit plans the step; **Add apron** gains a `Haunched` checkbox (off by default: a haunch toward the apron's top, a third of the tenon long) and Fit the apron again keeps it; the Tenons section's **Haunch** select (starts at `None`); Level the ends and resize keep steps. A run-out slot draws no line in air. Merged-pending; browser check `docs/browser-verification-haunched-tenons.md` (controller). |

## Status log (to 2026-11-03)

- **Haunched tenons, chunk 2 of fu 709 (2026-11-03, branch `haunched-tenons`, SCHEMA 38 with chunk 1; MERGED 2026-11-03 (`e8ef893f`) and DEPLOYED 2026-11-03 with chunk 1 as `e8ef893f`, `index-DwyNXlrp.js`).** Spec `docs/superpowers/specs/2026-11-03-sloyd-through-haunched-tenons-design.md` (chunk 2); plan `docs/superpowers/plans/2026-11-03-sloyd-haunched-tenons.md`; ledger `.superpowers/sdd/2026-11-03-sloyd-haunched-tenons/progress.md`. Built subagent-driven on `haunched-tenons` off master `9a89c6b0`, 7 code tasks, every one reviewed (`9a89c6b0..0ff95fdf`; Task 3 and Task 4 and Task 6 each took a review fix round), then these records (Task 8). The haunch fields join schema 38, so **chunks 1 and 2 ship as ONE bump** when deployed (a build without haunches would drop them silently and the joint would still seat: `docs/versioning.md`); rollback to `c772d815` then REFUSES every project saved at 38 — export first. Inv 67 extended in FULL (`docs/invariants.md`) and condensed, with TWO new PROHIBITIONS (the exemption is the receiver's END and the step piece only; a haunched tenon seats only in a stepped mortise, both or neither). Rulings TT-R10–R17 in the spec's *Amended (build)* block, APPROVED 2026-11-03. fu 709 closed for square haunches; residue fu 758–765 (copy review: fu 756, widened; fu 714 widened). 13282 tests (2 todo) across 359 files. Browser check: `docs/browser-verification-haunched-tenons.md`, 7 PASS, 4 in part, 7 to unit tests. Verified: `200` on `/` and a deep route in-network and at the edge; `index-DwyNXlrp.js` sha256 matching `dist/` (7822e454…) at both; the old `index-D1MZ1Ywc.js` 404s in-network; CSP at the edge; a headless throwaway-profile load (new bundle, 0 errors, Add board shows Tenon wedges and Tenon haunch; storage removed and read back empty). 13284 tests (2 todo) at the merge; by eye owed: the leg-top haunch slot, the stepped pocket in X-ray and section, the Haunch select's layout.
- **Through and wedged tenons, chunk 1 of fu 710 (2026-11-03, branch `through-tenons`, SCHEMA 38; MERGED 2026-11-03 (`95083076`); DEPLOYED 2026-11-03 with chunk 2 as `e8ef893f`, `index-DwyNXlrp.js`).** Spec `docs/superpowers/specs/2026-11-03-sloyd-through-haunched-tenons-design.md` (chunk 2, the haunch, not built); plan `docs/superpowers/plans/2026-11-03-sloyd-through-tenons.md`. 12 commits `b802d5e8..a16bb784` plus the records: schema 38 (`Mortise.through?`, `RectTenon.wedges?`/`wedgeDepth?`/`wedgeKerf?`; a 37 build refuses a 38 file, rollback target `c772d815` refuses once deployed: export first), the through exit and faults, the tunnel mesh, caps, drawings and snaps, the joint with no length condition in a through mortise, `throughRelation(s)` and the flush/proud/short words (Properties and the Plans key only), the `'wedges'` fault and convex kerf slabs, Mortise to fit's through/blind/between bands and `MORTISE_FIT_WEDGED_BLIND`, the panel's Wedges select and Through checkbox, Fit the apron again keeping both. Rulings TT-R1–R9 in the spec's *Amended (build)* block, APPROVED 2026-11-03. Residue fu 750–757 (copy review 756). 13146 tests (2 todo) across 359 files. Browser check: `docs/browser-verification-through-tenons.md`, 15 PASS, 1 in part, 1 to unit tests; by eye owed.
- **Hand-placed mortise and tenon, fu 712 and 735 (2026-11-03, no schema change; merged `a288ba08`, DEPLOYED 2026-11-03 as `c772d815`, `index-D1MZ1Ywc.js`).** Spec `docs/superpowers/specs/2026-11-02-sloyd-hand-tenons-design.md` (approved 2026-11-02; the user's rulings: Add tenon lengthens the part, fu 735 included), plan beside it; built subagent-driven, 8 tasks, every one reviewed, then a whole-branch review. Browser check 9/9 PASS in the user's Chrome (`docs/browser-verification-hand-tenons.md`), its findings fu 737 (copy) and fu 749 (Add tenon's readout disagreed with its click on a leaning part); both fixed before the deploy (`c772d815`, Claude's copy review at the user's request). 13040 + 2 todo across 359 files; `npm run build` clean. Verified: `200` on `/` and a deep route in-network and at the edge; `index-D1MZ1Ywc.js` (CSS unchanged) at both, sha256 matching `dist/`; the old `index-DqsNdpG-.js` 404s in-network; CSP at the edge; the edge bundle carries `is longer than its mortise in` and `Mortise station`; a HEADLESS throwaway-profile load: the new bundle, 0 errors, Add board shows the Tenons section; storage cleared, read back empty after 3s; the profile deleted. Amended (build) HT-R1–R20 APPROVED 2026-11-03. Owed: by eye (the grown rail and a raked leg's mortise in X-ray, the Plans lines, the sections' layout). Residue fu 738–748.
- **Apron tenons, fu 673 — mortise-and-tenon plumb aprons (2026-11-02, SCHEMA 37; merged and DEPLOYED 2026-11-02 as `5e5d88f7`, `index-BQ2cLci4.js`).** Spec `docs/superpowers/specs/2026-11-02-sloyd-apron-tenons-design.md` (approved 2026-11-02; the user's rulings: a typed tenon offset toward the outside now, mitred tips later; Refine keeps every tenoned and mortised part and its assembly whole), plan beside it. Built subagent-driven, 10 code tasks, every one reviewed (`c848b396..5059d250`), then the records (Task 11): 12921 + 2 todo across 354 files, `npm run build` clean. Inv 67 new (the stored rect tenon and mortise, the seated recogniser); invs 15, 16, 33, 38–41, 44, 45, 47, 48, 50, 51, 56, 57, 61–64 and 66 extended; fu 673 closed for plumb tenoned aprons, 674 updated, 682 narrowed to dowelled aprons; residue fu 707–736 (716 the copy review). The spec's *Amended (build)* block (AT-SD1–SD10, AT-R1–R19) APPROVED 2026-11-02; notable: the stool's default tenon is 1/2" (the spec's 9/16" was a mortise depth), Level the ends CARRIES mortises (the build's earlier refusal reversed), Fit does no length search (a re-rake to 10° refuses at 1/2"). Final whole-branch review: one Important (I1: four linked legs gave one apron), fixed `ef8f49ba` (12930 + 2 todo across 354 files). Browser check 10/10 PASS (`docs/browser-verification-apron-tenons.md`). Verified: `200` on `/` and a deep route in-network and at the edge; the bundle's sha256 matches `dist/` at both; the old `index-FaAGWnSD.js` 404s in-network; CSP at the edge; a headless throwaway-profile load (new bundle, 0 errors, Add board; storage cleared and read back empty). Copy review (fu 716) done 2026-11-02, four reworded; DEPLOYED as `8257c75a` (`index-DqsNdpG-.js`). **Owed:** by eye (the checklist's list). **Rollback:** to `56116af9` REFUSES every project saved at 37 (export first).
- **Aprons, fu 480 — dowelled plumb aprons (2026-11-02, merged `99e4c3c4`, NO schema change; DEPLOYED 2026-11-02 as `30c47a2f`, `index-D81yRjkF.js`).** Spec `docs/superpowers/specs/2026-11-02-sloyd-aprons-design.md` (approved 2026-11-02; joint: dowels first, the user's choice), plan beside it. Built subagent-driven, 8 code tasks, every one reviewed (`9ed4197e..3075c262`), then the records (Task 9): 12636 + 2 todo across 346 files, `npm run build` clean. Inv 66 new (aprons, the dowel joint, the entering bore); invs 38, 39 (d), 50, 60 extended; fu 480 closed on merge; residue fu 673–706. Spec §7's check (measured): the square stool's four aprons are kept exactly by Refine (through their tiny compound `across`), a rake-0 stool's are not (fu 682). The spec's *Amended (build)* block (AP-SD1–SD6, AP-R1–R18) APPROVED 2026-11-02; the 5/16" default depth in leg kept (the user's ruling). **Rollback once deployed:** free (no schema change). Final whole-branch review: one Important (Fit threw on linked aprons; the stretcher twin too), fixed `24b3a29a`, `b5a3da24` (12649 + 2 todo). Browser check 7/7 PASS (`docs/browser-verification-aprons.md`). Copy review (fu 681) done 2026-11-02, five sentences reworded; DEPLOYED as `56116af9` (`index-FaAGWnSD.js`). By eye (the end on the leg face): flush, the user, 2026-11-02. Nothing owed.
- **Latent fixes, fu 494, 505, 506, 508, 509, 664, 669, 671 (2026-11-02, branch `latent-fixes`, no schema change; merged `efaca196`, DEPLOYED 2026-11-02 as `6a0ad4a7`, `index-DhjgjZ0r.js`).** Rulings: 509 refuse in the planner, no fault; 506's words `A hole` / `A cut`. 12516 + 2 todo across 340 files, `npm run build` clean. Browser 5/5 PASS (`docs/browser-verification-latent-fixes.md`). DEPLOYED: `200` on `/` and a deep route in-network and at the edge; `index-DhjgjZ0r.js` (CSS `index-BpAzAjZt.css`) at both, sha256 matching `dist/` (689d79f5…); the old `index-b1MkY1ua.js` 404s in-network; CSP at the edge; the edge bundle carries `reaches the box joints at the`, `a hole`, `a cut`; a HEADLESS real-browser load (throwaway profile, playwright-core 1.56.1 with `chromium_headless_shell-1223`): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. **Rollback:** to `aa83f752` is free. Owed: a Plans print by eye; fu 672 (ask first).
- **Hardware links, fu 404 and 406 (2026-11-01, branch `hardware-links`, SCHEMA 36; merged `36e1a48a`, DEPLOYED 2026-11-02 as `aa83f752`, `index-b1MkY1ua.js`).** Spec `docs/superpowers/specs/2026-11-01-sloyd-hardware-from-holes-design.md` (approved 2026-11-01: the inv 55 change, the Plans table, no packs or prices). `HardwareUse.row`; `hardware.ts` `linkedCount`/`fromHoles`; `edit()` prunes dangling links; `setHoleHardware`; `copyBoard` rewrites a plain copy's links to its new hole ids (spec §6 amended at build); Refine keeps a link only on a restored row; Holes' Takes block; link lines in Hardware; the Plans Hardware table. Inv 55 amended in full and condensed. The final review's fix wave: Refine's role linking follows a link's ROW through `alignedTo` (`followRows`; `sameShared` unchanged), the per-copy note counts links (`holderEach`), the link line reads the WORLD part. Browser 6/6 PASS (`docs/browser-verification-hardware-links.md`); the Takes block tidied on the user's by-eye ruling (`6f4d571e`); *Amended (build)* A1–A5 APPROVED by the user 2026-11-02. Residue fu 405, 407, 665–671. Owed: a Plans print by eye.
- **Joints on featured parts, fu 486 and 498 narrowed (2026-11-01, no schema change; merged and DEPLOYED 2026-11-01 as `1fd271ac`, `index-CpLvMCxk.js`).** Spec `docs/superpowers/specs/2026-11-01-sloyd-joints-on-featured-parts-design.md` (approved 2026-11-01; its *Amended (build)* block JF-SD1–SD14, JF-R1–R10 APPROVED by the user 2026-11-01), plan beside it. Built subagent-driven on branch `featured-joints`, 7 code tasks, every one reviewed (`614fb5ec..d5998780`), then the records (Task 8): 12389 + 2 todo across 338 files, `npm run build` clean. The rollback round trip in the 35 build (`74269856`) passed byte for byte (`docs/versioning.md`). Then the final review's fix wave (fu 663; 12422 + 2 todo across 340 files), the browser check in the user's Chrome (16/16, `docs/browser-verification-featured-joints.md`; viewport and Plans passed by the user's eye) and the merge `1fd271ac` (12422 + 2 todo). DEPLOYED: `200` on `/` and a deep route in-network and at the edge; `index-CpLvMCxk.js` at both, sha256 matching `dist/` (d4d00317…); the old `index-Bw7x_dp3.js` 404s in-network; CSP at the edge; the edge bundle carries `keep other features clear of the joint` and `where the fingers go`; a HEADLESS real-browser load (throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. **Rollback:** to `74269856` is free (no schema change; behaviour only).

- **Uneven corners, fu 485 (2026-11-01, SCHEMA 35; merged `1a8d4e83`; copy review `74269856`; DEPLOYED 2026-11-01, `index-Bw7x_dp3.js`).** Spec `docs/superpowers/specs/2026-11-01-sloyd-uneven-corners-design.md` (approved 2026-11-01; its *Amended (build)* block UC-SD1–SD10, UC-R1–R17 approved 2026-11-01), plan beside it. Built subagent-driven on branch `uneven`, 9 code tasks, every one reviewed (`0e0dd9f6..1d7815e1`), then the records (Task 10): 12211 + 2 todo across 329 files, `npm run build` clean. Then a whole-branch review (one fix wave: margins made position-independent so identical drawers group), the browser check (10 checks, no defects; `docs/browser-verification-uneven-corners.md`) and the merge `1a8d4e83` (12225 + 2 todo, 330 files). Copy review (fu 653) `74269856`, then DEPLOYED: `200` on `/` and a deep route in-network and at the edge; `index-Bw7x_dp3.js` at both, sha256 matching `dist/` (23ce0f7b…); the old `index-D9VnyaJE.js` 404s in-network; CSP at the edge; the edge bundle carries `each run past the other along the joint` and `that wood is left plain`; a HEADLESS real-browser load (throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. **Rollback once deployed:** to `babc4b36` (`index-D9VnyaJE.js`, schema 34) REFUSES every project saved at 35 — export first. Copy review fu 653 closed; the viewport passed by the user's eye; the Plans tags (fu 654) deferred to the user's Plans refining session.
- **AI curves, fu 363 (2026-10-31, no schema change).** Spec `docs/superpowers/specs/2026-10-31-sloyd-ai-curves-design.md` (Amended (build) A1–A17 and the compile entry approved by the user 2026-10-31), check `docs/browser-verification-ai-curves.md` (2 compile probes, 6 live runs PASS, 8 of 10 paid). MERGED to `master` (63354e04); DEPLOYED 2026-10-31 as `63354e04`, `index-u1WGoxcq.js`: 11215 + 2 todo across 324 files, `npm run build` clean. Verified: `200` on `/` and a deep route in-network and at the edge; `index-u1WGoxcq.js` (CSS unchanged `index-CgFrzHxN.css`) at both, sha256 matching `dist/` (1bb9879e…); the old `index-DwAX22kc.js` 404s in-network; CSP at the edge (`connect-src 'self' https://api.anthropic.com`); the edge bundle carries `Three more kinds in` and `half-round notch added`; a HEADLESS real-browser load (DISPLAY unset, a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rolling back to `534eb37c` is free; the nearest refusing boundary is still `4635ae34`. Follow-ups 630–636 open.
- **Lipped fronts copy review, fu 643 (2026-11-01, no schema change).** Claude's review at the user's request: four refusals reworded (disagree, Swap, top, mixing), the `lip` fault reason, and the J-move note's `wider`/`narrower` on a level joint line; record in the spec's *Copy review (2026-11-01)* block. 11641 + 2 todo across 327 files, `npm run build` clean. DEPLOYED 2026-11-01 as `index-D9VnyaJE.js` (`babc4b36`). Verified: `200` on `/` and a deep route in-network and at the edge; `index-D9VnyaJE.js` (CSS unchanged `index-CgFrzHxN.css`) at both, sha256 matching `dist/` (d9f2e545…); the old `index-RbEDnbfC.js` 404s in-network; CSP at the edge (`connect-src 'self' https://api.anthropic.com`); the edge bundle carries `must keep the pins`; a HEADLESS real-browser load (DISPLAY unset, a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rolling back to `b3a555fb` is free.
- **Lipped fronts, fu 516 (2026-11-01, SCHEMA 34).** Spec `docs/superpowers/specs/2026-10-31-sloyd-lipped-fronts-design.md` (Amended (build) LF-SD1–SD9, LF-R1–R18 APPROVED by the user 2026-11-01), plan beside it, check `docs/browser-verification-lipped-fronts.md` (the user's Chrome; no defects). Built subagent-driven, 12 tasks, every task reviewed; final review (fresh reviewer): one Important fixed (the J move's height change was not announced), minors in fu 645. MERGED to `master` (`b3a555fb`); DEPLOYED 2026-11-01 as `index-RbEDnbfC.js`: 11640 + 2 todo across 327 files, `npm run build` clean. Verified: `200` on `/` and a deep route in-network and at the edge; `index-RbEDnbfC.js` (CSS unchanged `index-CgFrzHxN.css`) at both, sha256 matching `dist/` (d8249e3e…); the old `index-DzHegPcG.js` 404s in-network; CSP at the edge (`connect-src 'self' https://api.anthropic.com`); the edge bundle carries `Lipped half-blind`; a HEADLESS real-browser load (DISPLAY unset, a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rolling back to `c96a1985` REFUSES every project saved at 34 — export first.
- **Joint callouts, fu 457 and 502 (2026-10-31, no schema change).** Spec `docs/superpowers/specs/2026-10-31-sloyd-joint-callouts-design.md` (Amended (build) A1–A3 approved by the user 2026-10-31), plan beside it, check `docs/browser-verification-joint-callouts.md` (6 live checks PASS in the user's Chrome; owed by eye: two same-letter tags close together at each drawer corner, a real print). Final review (fresh reviewer): one Important fixed (a through groove's edges took the joint's tag), four minors deferred (fu 637). MERGED to `master` (`c96a1985`); DEPLOYED 2026-10-31 as `index-DzHegPcG.js`: 11234 + 2 todo across 325 files, `npm run build` clean. Verified: `200` on `/` and a deep route in-network and at the edge; `index-DzHegPcG.js` (CSS unchanged `index-CgFrzHxN.css`) at both, sha256 matching `dist/` (f6e4d580…); the old `index-u1WGoxcq.js` 404s in-network; CSP at the edge (`connect-src 'self' https://api.anthropic.com`); the edge bundle carries `Round tenon `; a HEADLESS real-browser load (DISPLAY unset, a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rolling back to `63354e04` is free; the nearest refusing boundary is still `4635ae34`.

- **Live sizes, fu 258 (2026-10-31, no schema change).** Spec `docs/superpowers/specs/2026-10-31-sloyd-live-dimensions-design.md` (questions waived by the user: "just start, use your best judgement"; every decision Claude's call, A1–A4 amended in the build), plan beside it, check `docs/browser-verification-live-dimensions.md` (7 PASS, the colour owed by eye). Commits `d036a35a..534eb37c` on `master`; DEPLOYED 2026-10-31 as `534eb37c`, `index-DwAX22kc.js`: Verified: `200` on `/` and a deep route in-network and at the edge; `index-DwAX22kc.js` (CSS `index-CgFrzHxN.css`) at both, sha256 matching `dist/` (dc8fca3c…), carrying `overall width, height and depth`; the old `index-qqRSerpk.js` 404s in-network; CSP at the edge; a HEADLESS real-browser load (DISPLAY unset, a throwaway profile): the new bundle, 0 errors, the Sizes button, Add board drew three live sizes (24", 3/4", 5-1/2"); the load's two keys removed, read back empty after 3s; the profile deleted. Rolling back to `3e1d59de` is free.

- **Cam-and-bolt joint Fit again, fu 602 (2026-10-31, no schema change).** MERGED to `master` (26103915); DEPLOYED 2026-10-31 as `4635ae34`, `index-SdbOfA5n.js`: `200` on `/` and a deep route in-network and at the edge; `index-SdbOfA5n.js` (CSS unchanged `index-uaGQ0UmW.css`) at both, sha256 matching `dist/` (d3b16ba2…), carrying `Fit the joint again` and `moved there too`; the old `index-CWjTlx_U.js` 404s in-network; CSP at the edge; a HEADLESS real-browser load (DISPLAY unset, a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rollback to `640d64c0` is free (no schema change). 10848 + 2 todo. `camJointPlan` finds B's loose bores and moves the nearest shifted set in place (`moved: string[]`), `camJointStaleFits` and `CamJointReadout` for the shelf's panel, the section's `Fit the joint again` (`docs/browser-verification-cam-joint-fit.md`: 11/11 PASS 2026-10-31 in the user's Chrome); `docs/follow-ups.md` fu 608–614 (613, 614 ask first). Spec Amended R1–R10 approved by the user 2026-10-31.

- **Cam-and-bolt joint, fu 568 chunk 2 (2026-10-31, no schema change), with fu 590's snap hues.** Two parts selected, A's end butting B's face: the multi-selection panel's `Cam-and-bolt joint` section (Cam face, Fittings, Add joint) lays out N cam locks at A's end and one 5 × 12 mm bore per fitting in B on its bolt's axis, one undo entry (`camJoint.ts`, inv 50); reuse of an existing pair and of bores already there by world geometry; R17 (too narrow for the count) and R18 (a link would bore a bare face) refuse. Every snap-marker hue retuned to fu 249's floors (set C, the user's choice; `snapColors.test.ts`). Browser check 12/12 PASS in the user's Chrome. 10813 + 2 todo. DEPLOYED `640d64c0` as `index-CWjTlx_U.js` (CSS unchanged): `200` on `/` and a deep route in-network and at the edge, sha256 matching `dist/` (b6b0638c…) at both, the old `index-Ca69eV2i.js` 404s in-network, CSP at the edge, the edge bundle carries `Add joint`, `opens onto a bare face` and `#8210aa`; a HEADLESS real-browser load (a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Spec Amended R1–R18 approved by the user 2026-10-31.

- **Cam-and-bolt rulings R11, R12 (2026-10-30, no schema change).** The user ruled R11 "refused" (`separatesPair`: an edit leaving a paired hole unpaired is refused in the Holes panel) and R12 "yes" (the Cam lock only on stock thicker than 1/2"). 10702 + 2 todo. DEPLOYED `581edd32` as `index-Ca69eV2i.js`: `200` on `/` and a deep route in-network and at the edge; the bundle at both, sha256 matching `dist/` (ff5f1a5f…), carrying `pull a cam and its bolt bore apart`; the old `index-CLtY_ePc.js` 404s in-network; CSP at the edge; a HEADLESS real-browser load (a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rollback to `382d825b` is free.

- **Selectable guides + cam-and-bolt chunk 1 (2026-10-30; fu 591 and fu 568, no schema change).** Specs `docs/superpowers/specs/2026-10-30-sloyd-selectable-guides-design.md` and `…-cam-and-bolt-design.md` (Amended R1–R12, awaiting approval). Selectable guides: merged `978c48e`, browser 18/19 with check 9 fixed (`5a347b0`; `docs/browser-verification-selectable-guides.md`), Save image and A–D owed by eye. Cam-and-bolt: eleven tasks with a review each, a whole-branch review (no Critical/Important; posture coverage and refusal wording fixed), browser check 12 PASS + 1 PARTIAL (`docs/browser-verification-cam-and-bolt.md`; the Plans lines need a print), one copy fix. 10692 + 2 todo. DEPLOYED `382d825b` as `index-CLtY_ePc.js` (CSS `index-uaGQ0UmW.css`): `200` on `/` and a deep route in-network and at the edge; the bundle at both, sha256 matching `dist/` (d0125a2b…), carrying `15 mm cam and 8 mm bolt bore`; the old `index-ByMH6Ibb.js` 404s in-network; CSP at the edge; a HEADLESS real-browser load (a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rollback to `9c3b57b` is free.

- **Construction lines round 2 (2026-10-30; fu 578–582, SCHEMA 32).** Spec `docs/superpowers/specs/2026-10-30-sloyd-construction-lines-2-design.md` (Amended A1–A10), plan beside it; ten tasks with a review each, a whole-branch review (three Important: `addGuideLine` stored an oblique line raw, `moveGuideLine`'s refusal order unpinned, an oblique floor line had no ground lift — all fixed). Browser check 21/21 in the user's Chrome (`docs/browser-verification-construction-lines-2.md`); by eye kept as built; the CVD retune is fu 590 (approved in principle), selectable guides fu 591. 10525/10525. DEPLOYED `9c3b57b` as `index-ByMH6Ibb.js` (CSS `index-hpMeTFi2.css`): `200` on `/` and a deep route in-network and at the edge; the bundle at both, sha256 matching `dist/` (edde23fc…), carrying `Enter for a line through both points`; the old `index-zJyvpYf3.js` 404s in-network; CSP at the edge; a HEADLESS real-browser load (a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rollback to `fb1e133` refuses schema 32.

- **Construction lines (2026-10-30; fu 130, SCHEMA 31).** Spec `docs/superpowers/specs/2026-10-29-sloyd-construction-lines-design.md` (its Amended block A1–A2, B1–B4), plan beside it; built task by task with a review each and a whole-branch review (fix wave `0a236a2`). Browser check 19/19 on the dev server in the user's Chrome (`docs/browser-verification-construction-lines.md`); by eye the user kept line look, depth-testing and marker hues as built. 10386/10386. DEPLOYED `fb1e133` as `index-zJyvpYf3.js` (CSS unchanged): `200` on `/` and a deep route in-network and at the edge; the bundle at both, sha256 matching `dist/` (81f05d9f…), carrying `Enter for a line`; the old `index-D9SIz2nX.js` 404s in-network; CSP at the edge; a HEADLESS real-browser load (a throwaway profile): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted. Rollback to `4f73858` refuses schema 31.

- **Counterbores and countersinks (2026-10-29; fu 330 chunk 1, SCHEMA 30).** Spec `docs/superpowers/specs/2026-10-29-sloyd-counterbores-design.md` (its Amended (build) block: three rulings and two parked residues, unapproved), plan beside it; built task by task with a review each and a whole-branch review (one Important: stretchers' Fit again could drop a head — fixed). Browser check 6/6 on the dev server in the user's Chrome (`docs/browser-verification-counterbores.md`). 10322/10322. DEPLOYED `4f73858` as `index-D9SIz2nX.js` (CSS unchanged): `200` on `/` and a deep route in-network and at the edge; the bundle at both, sha256 matching `dist/` (0e900444…), carrying `counterbore`; the old `index-CUJBW7-r.js` 404s in-network; CSP at the edge; a HEADLESS real-browser load (a throwaway profile): the new bundle, 0 errors, Add board; storage read empty first, the load's two keys removed, read back empty after 3s; the profile deleted. Rollback to `4420042` refuses every project saved at 30.
- **Glue-ups: cap the strip count, fewest strips wins (2026-10-29; fu 564, the user's ruling on the review's M1).** `GLUE_MAX_STRIPS
  = 24` bounds the count (and the stall a stored near-1/8" width could cause); the thickness needing the fewest strips wins, a tie to
  the thinner; over the cap the part is refused with its own reason. The band-free identity's by-the-piece Buying hash re-captured
  (its Top: 2 strips planed from 1-1/2" stock instead of 3 of 3/4"; $45 → $48, price not weighed, fu 558). Every mutation killed (the
  loop bound by a stall test). No schema change. DEPLOYED `4420042` as `index-CUJBW7-r.js` (CSS unchanged): `200` on `/` and a deep
  route in-network and at the edge; the bundle at both, sha256 matching `dist/` (35ea3fef…), carrying `strips to glue up`; the old
  `index-CIx6QoDx.js` 404s in-network; CSP at the edge; a headless throwaway-profile load: the new bundle, 0 errors, Add board;
  storage empty first, the load's two keys removed, read back empty after 3s; the profile deleted. Rollback to `31dc0f6` free.

- **Glue-ups from narrow stock (2026-10-29; branch `glue-ups`; fu 268).** Picked from `docs/feature-gaps.md`'s residue by the user,
  who skipped the brainstorm questions and approved option A (derived in Buying, no schema change). Built inline (three code tasks,
  TDD, every plan test mutated; seven rulings, three of them added mutation-killing cases), then an opus whole-branch review: no
  Critical or Important, six Minor (fu 564–567; 564, a bound on N, is the user's call). Checked in the user's Chrome
  (`docs/browser-verification-glue-ups.md`): a 22" pine top bought as two strips on one 1×12 × 8′. MERGED `31dc0f6` (10197/10197,
  build clean), DEPLOYED as `index-CIx6QoDx.js` (CSS `index-Dea2G94f.css`, unchanged). Verified: `200` on `/` and a deep route
  in-network and at the edge; the bundle at both, sha256 matching `dist/` (d4796a1d…), carrying `glue up from` and `too long to glue
  up`; the old `index-B7bX5cuX.js` 404s in-network; CSP at the edge; a headless throwaway-profile load: the new bundle, 0 errors, Add
  board; storage empty first, the load's two keys removed, read back empty after 3s; the profile deleted. No schema change: rolling
  back to `e09003b` (`index-B7bX5cuX.js`) is free.

- **Parametric resize (2026-10-28/29; branch `stretch`).** Picked from `docs/feature-gaps.md` by the user, who skipped the brainstorm
  questions; Claude's calls (spec §12) approved. Built subagent-driven (eight tasks, a review each, an opus whole-branch review that
  found the shrink-past-the-line bug: Rulings 7 and 9). Checked in the user's Chrome (`docs/browser-verification-stretch.md`): widen,
  raise, shrink back, the thickness and removed-band refusals, undo. No schema change. MERGED `e09003b` (10179/10179), DEPLOYED as
  `index-B7bX5cuX.js` (CSS `index-Dea2G94f.css`). Verified: `200` on `/` and a deep route in-network and at the edge; the bundle at
  both, sha256 matching `dist/` (0b64d8bf…), carrying `Overall size` and the refusal copy; the old `index-CaZZjZyz.js` 404s
  in-network; CSP at the edge; a headless throwaway-profile load: the new bundle, 0 errors, Add board; storage empty first, the load's
  two keys removed, read back empty; the profile deleted. Owed by eye: an assembly selected, the plane's look, a metric project.
- **Saved views (2026-10-28; branch `saved-views`).** Picked from `docs/feature-gaps.md` §2; the user skipped the brainstorm questions, so
  every choice was Claude's (spec §10), then approved. Built subagent-driven (six tasks, a review each, an opus whole-branch review: 0
  Critical/Important; one fix wave: docs for invs 33/43/51, per-row accessible names, a shared-definition Ungroup test). Checked in the user's
  Chrome (`docs/browser-verification-saved-views.md`). **SCHEMA 29.** MERGED `ee43d69` (10055/10055), DEPLOYED as `index-CaZZjZyz.js`
  (CSS `index-xLh3I_zO.css`). Verified: `200` on `/` and a deep route in-network and at the edge; the bundle at both, sha256 matching
  `dist/`, carrying the footer's copy; the old `index-DQJDNnyg.js` 404s in-network; CSP at the edge; a headless throwaway-profile load: the
  new bundle, 0 errors, the Views footer present, storage cleared and read back empty, the profile deleted. Owed by eye: a resized window,
  export/import, the rows' look, the sidebar fit.
- **X-ray (2026-10-28; branch `xray`).** Picked from `docs/feature-gaps.md` §2 by the user; brainstormed with a throwaway spike in the
  user's Chrome ("the focused part solid, everything else faded"; "That looks good to me"). Spec and plan approved. An X-ray button and R
  fade every part the selection does not cover; nothing selected fades nothing; draw-only by the user's ruling (fu 539 records
  click-through). Checked in the user's Chrome (`docs/browser-verification-xray.md`). No schema change. MERGED `c0d3b30` (9988/9988),
  DEPLOYED as `index-DQJDNnyg.js` (CSS unchanged). Verified: `200` on `/` and a deep route in-network and at the edge; the bundle at both,
  sha256 matching `dist/`, carrying the button's title; the old `index-COyw6_WQ.js` 404s in-network; CSP at the edge; a headless
  throwaway-profile load: the new bundle, 0 errors, one X-ray button, storage cleared and read back empty, the profile deleted. Owed to
  the user: Save image with X-ray on, and walking joints inside an opened assembly, by eye.
- **Section caps on real hardware (fu 347, 2026-10-28; branch `section-caps`).** The first real-hardware pass (the user's own Chrome over a
  MobaXterm tunnel, Claude driving) found the caps speckled and a tenon or tail inside its socket illegible. Fixed at the two root causes:
  the cap casts from its back side (no self-shadowing), and its outline is lifted 0.01" toward the viewer and drawn lighter on a dark cap
  (`viewport/capOutline.ts`). Seen fixed in the user's Chrome on pine and cherry. No schema change. MERGED `74b6289` (9968/9968),
  DEPLOYED as `index-COyw6_WQ.js` (CSS unchanged). Verified: `200` on `/` and a deep route in-network and at the edge; the bundle at
  both, sha256 matching `dist/`; the old `index-JKBrNQAt.js` 404s in-network; CSP at the edge; a headless throwaway-profile load: 0
  errors, storage cleared and read back empty, the profile deleted.

- **Tiny weights (2026-10-28; the user's ruling after watching weight in their own Chrome): a weight that would print `0.0` reads
  `under 0.1 lb|kg`, never `about under` (`approxWeight`).** Branch `weight-small`, MERGED `97b7b1e` (9966/9966), DEPLOYED as
  `index-JKBrNQAt.js` (CSS unchanged). Verified: `200` on `/` and a deep route in-network and at the edge; the bundle at both, sha256
  matching `dist/`; the old `index-5OtJpPqw.js` 404s in-network; CSP at the edge; the edge bundle carries `under 0.1`; a headless
  throwaway-profile load: 0 errors, storage cleared and read back empty, the profile deleted. fu 526, 532, 537 closed by the user.

- **Align / space evenly (2026-10-28; BUILT on branch `align` from master `844a2a5`; no schema change; inline execution, one
  whole-branch review).** Spec `2026-10-28-sloyd-align-distribute-design.md`, plan `2026-10-28-sloyd-align-distribute.md`; browser
  check `docs/browser-verification-align.md`. Final review: no Critical; one Important fixed test-first (a repeat click moved parts by
  1e-15 and pushed an empty undo entry: a delta within 1e-9 is now no move, spec §3 amended); minors deferred (fu 538). MERGED `cf911cc`
  (identical to `95736e4`, 9964/9964), DEPLOYED 2026-10-28 as `index-5OtJpPqw.js` (CSS `index-Cag10lzx.css`). Verified: `200` on `/` and a
  deep route in-network and at the edge; the bundle and CSS at both, sha256 matching `dist/`; the old `index-CvkZOxnI.js` 404s in-network;
  CSP at the edge; the edge bundle carries `selected first`, `Space evenly along` and `fit between`, the edge CSS `.align-row`; a HEADLESS
  real-browser load (a throwaway profile): the new bundle, 0 errors, Add board; storage read empty first, the load's two keys removed,
  read back empty after 3s; the profile deleted. Rollback to `582ce1e` is free. Owed: fu 537 (copy, by eye).

- **Part labels (2026-10-28; BUILT on branch `labels` from master `dcfe2ec`; no schema change; inline execution, one whole-branch
  review).** Spec `2026-10-28-sloyd-part-labels-design.md`, plan `2026-10-28-sloyd-part-labels.md`. The PDF print geometry measured exact
  (`docs/browser-verification-labels.md`). Final review: no Critical or Important as graded; one Minor regraded and fixed test-first (a
  long material name truncated the grain away: the grain is now its own span, measured inside the sticker in a browser); minors
  deferred (fu 533). MERGED `582ce1e` (identical to the branch head `3e66ff1`; 9942/9942 on the merged tree), DEPLOYED 2026-10-28 as
  `index-CvkZOxnI.js` (CSS `index-BS0G1u8z.css`). Verified: `200` on `/` and a deep route in-network and at the edge; the bundle and CSS
  at both, sha256 matching `dist/`; the old `index-DawoF3J5.js` 404s in-network; CSP at the edge; the edge bundle carries `Labels…`,
  `Enter a label number from 1 to`, `Avery 5160 / 8160` and `grain along length`, the edge CSS `@page labels-letter`; a HEADLESS
  real-browser load (DISPLAY unset, a throwaway profile): the new bundle, 0 errors, Add board; storage read empty first from the CSS
  asset page, the load's two keys removed there, read back empty after 3s; the profile deleted. Rollback to `5395a21` is free.
  Owed: fu 532 (a real sheet, by eye).

- **Weight (2026-10-28; BUILT on branch `weight` from master `f824f89`; schema 28; inline execution, one whole-branch review).** Spec
  `2026-10-28-sloyd-weight-design.md` (option A, approved), plan `2026-10-28-sloyd-weight.md`. Final review: no Critical; two Important fixed test-first (I1 edging weighed at its FINISHED size, allowances never;
  I2 Use library version writes the library's exact density back); seven minors deferred (fu 527). Full suite 9919/9919, build clean.
  MERGED `5395a21` (the merged tree identical to the verified branch head `dbbe762`), DEPLOYED 2026-10-28 as `index-DawoF3J5.js` (CSS
  `index-iD0ojmiF.css`). Verified at deploy: `200` on `/` and a deep route in-network and at the edge; the bundle and CSS at both, sha256
  matching `dist/`; the old `index-BBLukTqT.js` 404s in-network; CSP at the edge; the edge bundle carries `not counting`, `no density`,
  `Density must be a number more than 0` and `Weight: not known`, the edge CSS `.cutlist-weight`; a HEADLESS real-browser load (DISPLAY
  unset, a throwaway profile): the new bundle, 0 errors, Add board; storage read empty first from the CSS asset page, the load's two keys
  removed there, read back empty after 3s; the profile deleted. Rollback to `fbe4bd2` refuses every project saved at 28 — export first.
  Owed: fu 526 (copy and two calls).

- **Half-blind dovetails, dovetails chunk 3 (2026-10-27/28; BUILT on branch `half-blind` from master `48d2f92`, commits `48d2f92..22a66f2`;
  MERGED `33de29a`, DEPLOYED 2026-10-28 as `index-aWJcbSuP.js` (CSS `index-BPZZhioK.css`); 9867/9867 across 272 files, build clean; SCHEMA 27:
  rolling back to `c6f60bc` or earlier refuses every project saved at 27 — export first. Verified at deploy: `200` on `/` and a deep route in-network and at the edge; `index-aWJcbSuP.js` (CSS `index-BPZZhioK.css`) at both, sha256 matching `dist/`; the old `index-k4AGntBh.js` 404s in-network; CSP at the edge; the edge bundle carries `Half-blind`, `is too thin for a` and `A lap must be a length more than 0`; a HEADLESS real-browser load (a throwaway profile): the new bundle, 0 errors, "Add board"; storage read empty first from the CSS asset page, the load's two keys removed there, read back empty after 3s; the profile deleted.)**: spec `docs/superpowers/specs/2026-10-27-sloyd-half-blind-dovetails-design.md`
  (approved 2026-10-27, all five §9 items as proposed; its *Amended (build)* block APPROVED 2026-10-28, after the deploy), plan
  `docs/superpowers/plans/2026-10-27-sloyd-half-blind-dovetails.md`. Subagent-driven, seven build tasks each task-reviewed (one fix round:
  Task 6, one `dovetailLine` template for both kinds), then these records. Task 1 was the proof the spec asked for first: the stopped pin
  sockets ride the view-curve path (no fallback). Owed to the user before merge: the browser check (Task 9; fu 520, the lap band and label
  by eye), the *Amended (build)* block, the copy review (fu 518); ask first: fu 517 (a third bench figure), fu 519 (mirror-twin sides in a
  mixed drawer, pre-existing).

- **Copy review, box joints and dovetails (2026-10-27; branch `copy-review`, `8f652e2`; MERGED `c6f60bc`, DEPLOYED 2026-10-27 as
  `index-k4AGntBh.js` (CSS unchanged); 9713/9713; NO schema change, rollback to `72228cc` free)**: the user approved all nine proposals
  ("Apply all of them"); fu 491 and 512 closed. Before it, the paid runs (fu 496 (2) and its dovetailed twin passed live; fu 283 closed).
  Verified at deploy: `200` on `/` and a deep route in-network and at the edge; `index-k4AGntBh.js` at both, sha256 matching `dist/`; the
  old `index-BEpsbfAI.js` 404s in-network; CSP at the edge; the edge bundle carries the new wording and no `Kept as is (`; a HEADLESS
  real-browser load (the watched browser's X display was gone): the new bundle, 0 errors, storage empty first from the CSS asset page, the
  load's two keys removed there, read back empty after 3s, the throwaway profile deleted.
- **Through dovetails (2026-10-27; BUILT on branch `dovetails`, commits `e8ca93f..fac2be8`; MERGED `72228cc` 2026-10-27 at the user's choice, DEPLOYED
  2026-10-27 as `index-BEpsbfAI.js` (CSS `index-BRfNHt6R.css`; 9715/9715 on merged master); SCHEMA 26: rolling back to `975e418` refuses every
  project saved at 26)**: spec `docs/superpowers/specs/2026-10-27-sloyd-dovetails-design.md` (its *Amended (build)* block SD1–SD20 APPROVED by the
  user 2026-10-27, after the deploy), plan `docs/superpowers/plans/2026-10-27-sloyd-dovetails.md`. Subagent-driven, ten tasks each task-reviewed, a final
  whole-branch review (count bound 100, one-tail wording, re-plan keeps the pin, mesh perf guard). Browser check 7/7
  (`docs/browser-verification-dovetails.md`). Verified at deploy: `200` on `/` and a deep route in-network and at the edge; `index-BEpsbfAI.js`
  at both, sha256 matching `dist/`; the old `index-EQnlonaA.js` 404s in-network; CSP at the edge; the edge bundle carries `Dovetail the corners`
  and `too short for its dovetails`; a real-browser load: the new bundle, 0 errors, "Add board"; storage read empty first from the CSS asset
  page, the load's two keys removed there, read back empty after 3s; browser left on about:blank. Owed then: fu 511, 512, real hardware (511 and 512 closed 2026-10-27; real hardware, fu 496 (1), still owed).
- **Box joints, dovetails chunk 1 (2026-10-26/27; BUILT on branch `box-joints`, commits `b35dd8b..88e7181` + the records; MERGED `975e418` 2026-10-27 after the user approved ("Approved, merge it"), DEPLOYED 2026-10-27 as `index-EQnlonaA.js` (9406/9406 on merged master, load 0.8); NO
  schema change, so rolling back is free, no rollback-table row)**: spec `docs/superpowers/specs/2026-10-26-sloyd-box-joints-design.md` (its
  *Amended (build)* block — spec differences 1–5 and the build rulings — and the equal-fingers amendment APPROVED 2026-10-27), plan
  `docs/superpowers/plans/2026-10-27-sloyd-box-joints.md`. Subagent-driven, 7 build tasks (1, 2, 3, 4, 5, 6, 6b) and this records task, each
  task-reviewed (fix rounds: Task 2 — the tie's outer fingers, a live "three segments IS a tenon" test, `positionAxisOf`; Task 3 — blocked on
  `mapWorld` (three measured failures), re-dispatched with `writeBackParts`, then the J-span overlap, the corner-region rule, the lean
  sentence before heights; Task 4 — `judgeHeld` pinned; Task 6 — joinery never resizes, trims or moves a box-jointed part, Repair claims sets, a
  joined Refine fixes sites on kept parts as butt behind the (c) guard, the reason copy; Task 6b — placements dropped only on kept placement
  names, the unjoined reason names the kept part plainly). The user's rulings: "Refine keeps box joints" (spec §7) and "Widen Task 6 to
  assemblies" (the kept assembly, spec difference 5). Full suite at the records commit: 9135 tests across 254 files; 9130 passed and the 5 that failed were curve perf guards under load (a browser's GPU process held the load average near 8; the guards pass alone, one run 34/34, and fail at random under that load on the pre-branch tree `ec6a363` too), so no regression. `npm run build` clean. Browser check done
  (0eb465d, `docs/browser-verification-box-joints.md`; the paid Refine run NOT done, no API key on the dev origins) and the final review's fixes
  taken (linked sizes at 1e-9, R-F1; Repair claims, then decides). **Task 9 (2026-10-27, the user's ruling after seeing the build, spec "Amended 2026-10-27 … equal fingers"):** every finger
  the same width, the leftover one odd finger at J's world MIN on every axis (bottom for Y, back for Z, left for X; fix round 1's ruling), a sliver under w/4
  merged into its neighbour, `N` may be even; the recogniser takes one odd END segment in `(0, 1.25w)` and reports part-local `fingerAtMin`/
  `oddEnd`; the linked signature compares them Shape-locally (a user mirrored along J at the SAME turn, and unmirrored users at opposite
  turns, now refuse unless the layout is symmetric along J: the coordinator's ruling); new copy (fu 491); spec difference 4 (the tie) moot. The browser verification above predates it (its sentences are the old
  layout's). Owed (closed 2026-10-27 unless noted: the approval, fu 491, fu 496 (2)'s paid run; fu 496 (1) still owed): the Amended (build) approval, the copy review (fu 491; the tie is moot), fu 496 (the corner by eye on real hardware, one paid Refine run), the merge and the deploy. Invariant 61 new; 56 extended; follow-ups
  484–496 new.
- **Stretchers, splayed legs chunk 3 (fu 438; 2026-10-26; MERGED `fc4302a`, DEPLOYED 2026-10-26 as `index-D-XnmIBh.js`; NO schema change —
  rolling back to `447df4b` is free)**: spec `docs/superpowers/specs/2026-10-25-sloyd-stretchers-design.md`
  (its *Amended (build)* block — S1 and the build rulings P1, T3b–T3e, T4a, T5a–T5c and the stale-row exclusion — awaits the user's
  approval), plan `docs/superpowers/plans/2026-10-25-sloyd-stretchers.md`. Parked 2026-10-25 at Task 1 for square-set legs (the user's
  "Untwisted legs first"), resumed 2026-10-26 on `447df4b` (branch rebased; Task 1 is `e5a81c2`). Subagent-driven, 5 build tasks and
  this records task, each task-reviewed (fix rounds: Task 2 — the turned check first, nested mirrors, the name scope, the lower
  top, the material, one `faceCrossing`; Task 3 — one closure entry per STORED rung (T3d), the stale row's diameter and through
  filters, a row holding another part's tenon never taken, the closure's repeat-until-stable loop; Task 4 — Fit's no-change
  check by name, store tests against `refitPlan`, twice-placed and turned assemblies; Task 5 — the Height default keyed on the
  pair (T5c), a Fit alert retired by any edit). Full suite at `8982cfc` + these records (docs only): 8880 tests across 247 files,
  all passing in one run, the perf guards included (load average 5.5 at the start and end); an earlier run under heavier load
  (9.5, a browser check alongside) failed only three perf guards, which passed alone. `npm run build` clean (`index-oqCfCXQr.js`, CSS `index-BvtLBoRl.css`). Owed: the browser check (plan Task 7), the
  final review, the Amended (build) block, the copy review (fu 482). Invariant 60 new; 50 and 58 extended; fu 438 closed,
  475–483 new.
- **Square-set legs, splayed legs chunk 2c (2026-10-26; MERGED `447df4b`, DEPLOYED 2026-10-26 as `index-3F79fb4S.js`, CSS
  `index-BvtLBoRl.css`; SCHEMA 25 — rolling back to `0699965` REFUSES every project saved at 25, export first)**: spec
  `docs/superpowers/specs/2026-10-25-sloyd-square-set-legs-design.md` (its *Amended (build)* block holds the rulings that changed or
  refined it, awaiting the user's approval), plan `docs/superpowers/plans/2026-10-26-sloyd-square-set-legs.md`. Came from stretchers'
  Task 2 (a turned leg's ~33.5° twist breaks a 5/8" rung socket out of its side; the user chose "Untwisted legs first"); stretchers
  are parked on branch `stretchers` at `52e975f`, to rebase after this merges. Subagent-driven, 7 build tasks and this records task,
  each task-reviewed (fix rounds: Task 2 — the across flag pinned in `keptHalfSpace`, all four corners for either rise sign; Task 3 —
  the leaning-cap key's square term pinned, both Set-gate directions; Task 4 — `levelCutOf`'s note, one `axisFrame` in `dirOf`, a
  store test of a square-set Shape; Task 6 — `worldAngles` / `angleRatiosOf` never read a compound miter (T6b), Repair's chain
  wrapped). Full suite at `e318f88` (the records are docs only): 8766 tests across 244 files, all passing in one run (load average
  0.6 at the start, the perf guards included); `npm run build` clean (`index-C0hRLH4b.js`, CSS `index-BvtLBoRl.css`). Owed:
  the Amended (build) block; the copy review (fu 473). Browser verification (Task 9) PASS 7/7; final review approved (TFa: the
  compound line names its long corner). Merged master: 8769/8769, the perf guards included (load 1.8 at the start). Invariant 59 new; 40, 41, 44, 45, 48, 56, 57 and 58 extended; follow-ups 470–474 (438 amended).
- **Round tenons, splayed legs chunk 2b (fu 447; 2026-10-25; MERGED `0699965`, DEPLOYED 2026-10-25 as `index-ObjqEMR0.js`, CSS
  `index-BvtLBoRl.css`; SCHEMA 24 — rolling back to `aa1f841` REFUSES every project saved at 24, export first)**: spec
  `docs/superpowers/specs/2026-10-25-sloyd-round-tenons-design.md` (its *Amended (build)* block holds the rulings that changed it,
  awaiting the user's approval), plan `docs/superpowers/plans/2026-10-25-sloyd-round-tenons.md`. Subagent-driven, 10 build tasks
  and this records task, each task-reviewed (fix rounds: Task 1 — `sameShared` compares tenon ids; Task 3 — shaped features through
  `featureRegions`, the centre depth clamped; Task 4 — view-curve ids the loader can never keep; Task 5 — a mitered tip's snap
  corners and diagram sides; Task 6 — the tip keeps the miter's tag, a faulted bench line; Task 7 — a tenon's wood is never a
  contact, a joint holds only toward the floor; Task 8 — refusals as sentences; Task 9 — one centre-segment predicate shared by
  `legsUnder` and `staleSocketOf`; Task 10 — the assembly refusal names tenons). Full suite with the records (`c144abf` + this
  commit, docs only): 8659 tests across 242 files, all passing in one run (load average 0.4 at the start, 2.8 at the end; the perf guards included);
  `npm run build` clean. Browser verification (Task 12) PASS, 8/8 (`docs/browser-verification-round-tenons.md`). Final review:
  ready to merge, 5 minors (M2 TFa: holes skip a tenon's view curves; M3; M4; M1, M5 → fu 467, 468; fu 469 the tangent-bore
  crack). At `6012b9f`: 8663 tests across 242 files, all passing in one run, the perf guards included (load average 1.3 at the
  start, quiet), and `npm run build` clean (`index-ObjqEMR0.js`, CSS `index-BvtLBoRl.css`). Owed: merge and deploy (the user's decision); the Amended (build) block; the copy review (fu 464) and the by-eye items (fu 465). Invariant 58 new;
  2, 38, 39, 40, 41, 44, 45, 48, 50, 56 and 57 extended; follow-ups 457–469 (447 closed).
- **Angled holes, splayed legs chunk 2 (fu 437; 2026-10-24/25; MERGED `aa1f841`, DEPLOYED 2026-10-25 at `aa1f841` as `index-B114iN-Y.js` (CSS unchanged); SCHEMA 23 — once
  deployed, rolling back past it REFUSES every project saved at 23, export first)**: spec
  `docs/superpowers/specs/2026-10-24-sloyd-angled-holes-design.md` (Amended (build) holds Rulings P1, T2a–T11a with their costs), plan
  `docs/superpowers/plans/2026-10-24-sloyd-angled-holes.md`. Subagent-driven, 11 build tasks and this records task, each
  task-reviewed (fix rounds: Task 7 — the tilted diagram ellipse as a user-unit path; Task 10 — stale sockets within the resting band;
  Task 11 — a joined Refine refuses a kept part with angled holes). Full suite with the records: 8389 tests across 237 files, all
  passing in one run; `npm run build` clean. Browser verification on the dev server (plan Task 13) DONE 2026-10-25: 9/9 PASS
  (`docs/browser-verification-angled-holes.md`; its finding is fu 456). Final review fixes: F1 (the tilt bound takes lean's 1e-9
  allowance, so a 45° leg's socket survives a reload; `socketPlan` refuses a socket past it), F2 (the other entry side keeps a tilted
  bore's angle, a parallel bore; F2a), M4 (only a through row from the top can be a stale socket). Merged tree = branch tree; at the merge 8395/8395 pass on a quiet machine (load average 0.5 at start; the perf guards included, closing chunk 1's owed re-run), build clean. Deploy verified: `200` on `/` and a deep route in-network and at the edge; `index-B114iN-Y.js` at both, sha256 matching `dist/`; the old `index-B3SCZcHR.js` 404s in-network; CSP at the edge; the edge bundle carries `Bore leg sockets` and `off square on a`; a real-browser load: the new bundle, 0 errors, "+ Add board"; storage read empty first from the CSS asset page, the load's two keys removed there, read back empty after 3s; browser left on about:blank. Owed to the user: the Amended (build) block and the copy review (fu
  454). Invariants 41, 44, 50, 51, 56 and 57 extended; follow-ups 447–456.
- **Splayed legs, chunk 1 (feature gap §1; 2026-10-24; MERGED `02e7b24`, DEPLOYED 2026-10-24 at `f3fced0` as `index-B3SCZcHR.js` (CSS unchanged); SCHEMA 22 — once deployed, rolling back past it REFUSES every project saved at 22, export first)**: spec
  `docs/superpowers/specs/2026-10-24-sloyd-splayed-legs-design.md` (Amended (build) holds Rulings 1–19 with their costs), plan
  `docs/superpowers/plans/2026-10-24-sloyd-splayed-legs.md`. Subagent-driven, 12 build tasks and this records task, each task-reviewed
  (fix rounds: Task 1 ×2 — the seam removed, a zero lean is no lean; Task 6 — any end miter is a level cut; Task 8 — magnitude and
  direction separate). Full suite at 4b06e42 + records: 8200 tests across 235 files, 8195 pass — the 5 failures are
  load timing (4 `curvesPerf` budgets, 1 `curvesOracle` 5 s timeout), the known class; `npm run build` clean. Browser verification (plan Task 14) DONE on the dev server: 15 checks PASS
  (`docs/browser-verification-splayed-legs.md`). Merged at the user's word with the three remaining browser checks owed; they PASS on master at `bfa1c96` (checks 16–18: a gizmo drag of a levelled leg, a lean
  edit with a section on, a pointer snap onto a foot). Deployed at the user's word with the perf guards still owed: the perf guards re-run on a quiet machine (curvesPerf failed under load on
  master too). The final whole-branch review's fixes (I1 tip hull from the feet's vertices, I2 no sites with a leaning part, I3 one lean
  predicate, M1 no turn candidates for a leaning part, M3 the Gizmo's null-start guard) are in. Merged tree = branch tree; at the merge 8204/8209 pass (5 `curvesPerf` budgets, load average 7.7), build clean. Owed to the user: the Amended (build) block. New invariant 57; follow-ups 436–446. Deploy Verified: `200` on `/` and a deep route in-network and at the edge; `index-B3SCZcHR.js` at both, sha256 matching `dist/`; the old `index-_J_yZLbU.js` 404s in-network; CSP at the edge; the edge bundle carries `toward the front` and `Level the ends`; a real-browser load: the new bundle, 0 errors, "+ Add board"; storage read empty first from the CSS asset page, the load's two keys removed there, read back empty after 3s; browser left on about:blank.
- **Mirrored links (fu 432; 2026-10-23; branch `mirrored-links`, MERGED `a2ad5f6`, DEPLOYED at `68dca2d` as `index-_J_yZLbU.js`, CSS unchanged; SCHEMA 21 —
  rolling back past it REFUSES every project saved at 21, export first)**: spec
  `docs/superpowers/specs/2026-10-23-sloyd-mirrored-links-design.md` (the user chose a mirror flag on parts, §1.1; Amended (execution) holds
  Rulings 1–11 with their costs), plan `docs/superpowers/plans/2026-10-23-sloyd-mirrored-links.md`. Subagent-driven, 5 build tasks, each
  task-reviewed (Task 3: one fix round — the checkbox reflects across WORLD X inside a turned assembly, Ruling 5). 7981 tests across 229
  files, all passing in one full run; `npm run build` clean. Tell the user (Ruling 9): a non-square, inside-tapered leg set now links as ONE
  Shape with two mirrored users (was two Shapes), so the parts list shows one 4-leg link with two ⇋ badges. Record-only: fu 435 (spec §8's
  out-of-scope items, the all-mirrored metric regroup residue, Ruling 6's cost, deferred minors). Live check and the deploy ASK pending
  (plan Task 6 Steps 4–5).
- **AI profiles (fu 430 chunk 2; 2026-10-23; branch `ai-profiles`, MERGED `30f1299`, DEPLOYED at `e2729ee` as `index-D_ed_oQ3.js`, CSS unchanged; schema 20 — no schema change, so a
  rollback past it is free: it only stops Claude authoring profiles and returns the design form's four angle arrays)**: spec `docs/superpowers/specs/2026-10-23-sloyd-ai-profiles-bands-design.md` ("Chunk 2, revised" R1–R6;
  Amended (execution) holds chunk 2's Rulings 1–16 and the final review's fixes), plan `docs/superpowers/plans/2026-10-23-sloyd-ai-profiles.md`.
  Subagent-driven, 7 build tasks, each task-reviewed; the final schema compiled on the first probe (2,800 chars, fu 322); the angle re-check
  after the merge passed live (Generate a Shaker side table and a picture frame, a Refine echo with every angle cut identical bar fresh ids, as before the round). Final
  review: one Important (a moved stop's line; Rulings 14, 16) and three minors, two fix waves. 7888 tests across 226 files, all passing in one full run;
  `npm run build` clean. Live check `docs/browser-verification-ai-profiles.md`
  (4 of 10 paid calls so far); the profile runs (plan Task 8 Step 3) and the deploy are pending. Record-only: fu 434. Approved by the user in bulk
  2026-10-23: the spec's *Chunk 2 (execution)* block — chiefly Ruling 10/16 against §3.4 (an echoed stop on a resized part is restored as stored,
  moving with its end, where §3.4 said the model's numbers win) and R6.3 dropping §4.2's done-view line for ignored carried profiles.
- **AI bands (fu 430 chunk 1; 2026-10-23; branch `ai-bands`, MERGED `e7ce893`, DEPLOYED at `ef88e09` as `index-lH3mycr3.js`, CSS unchanged;
  schema 20, rollback to `0b5e5ca` / `index-CuLt9iDe.js` free; verified in-network and at the edge: 200 on / and a deep route, sha256 = dist,
  old bundle 404, CSP, new strings in the edge bundle, a real-browser load with 0 errors, storage read empty before and after)**: spec
  `docs/superpowers/specs/2026-10-23-sloyd-ai-profiles-bands-design.md` (the user's four §11 answers; Amended (execution) holds Rulings
  1–9), plan `docs/superpowers/plans/2026-10-23-sloyd-ai-bands.md`. Subagent-driven, 7 tasks, each task-reviewed; the first compile was
  refused (grammar too large) and `vec3` moved into `$defs` (Ruling 3); the final review (I1: no band faults fed back for carried curved
  parts; I2: a headroom probe) and one fix wave. 7777 tests (curvesPerf's wall-clock guards flake under full-suite load, pass alone). Live
  check `docs/browser-verification-ai-bands.md` (7 of 10 paid calls). Record-only: fu 433. Owed to the user: whether the edging defaults
  read right (Generate banded a top's overhanging ends and both doors all round).
- **Wording (2026-10-23; `14a0e54` + `0b5e5ca`, DEPLOYED at `0b5e5ca` as `index-CuLt9iDe.js`, CSS unchanged; schema 20, rollback to `b569dca` /
  `index-B3SxN3Yk.js` free; verified in-network and at the edge: 200 on / and a deep route, sha256 = dist, old bundle 404, CSP, the three new
  strings in the edge bundle, a real-browser load with 0 errors, storage read empty before and after)**: from the owed-reviews pass. 7726
  tests (one wall-clock guard failed under load 4.5 and passed alone); `links.test.ts` pins LINK_FIELDS' own set to the link note (mutated).
- **Shop words (2026-10-23; branch `shop-words`, MERGED `a4b51fd`, DEPLOYED at `b569dca` as `index-B3SxN3Yk.js`, CSS unchanged; schema 20,
  rollback to `424c184` / `index-D3k3tvUe.js` free; verified in-network and at the edge: 200 on / and a deep route, sha256 = dist, old bundle
  404, CSP, the new prompt and `face moved` in the edge bundle, a real-browser load with 0 errors, storage read empty before and after)**: from the AI-holes review (the user: reword
  "+x" to "45 holes added on the inside face"; design approved in chat, spec `docs/superpowers/specs/2026-10-23-sloyd-shop-words-design.md`).
  `shopWords.ts` + `designDiff.ts` (matched on raw directions, worded per side's frame), `SYSTEM_PROMPT` names +z the front. 7724
  tests; six mutations each caught. Live check `docs/browser-verification-shop-words.md` (3 paid runs ≈ $0.16): Generate puts the
  back panel at the smallest z; Refine reads "hole row on the inside face moved 1\" toward the front"; an OLD project (back at +z)
  still moves the right way but reads "toward the back" (fu 431; the user: leave old projects as they are).
- **AI holes (fu 329; 2026-10-23; branch `ai-holes`, MERGED `424c184`, DEPLOYED 2026-10-23 as `index-D3k3tvUe.js`, CSS unchanged; schema 20,
  rollback to `98f8296` / `index-BJwLoCPr.js` free)**: spec `docs/superpowers/specs/2026-10-23-sloyd-ai-holes-design.md` (the user took
  all three §11 calls; Amended (execution) carries the controller's rulings), plan `docs/superpowers/plans/2026-10-23-sloyd-ai-holes.md`.
  Subagent-driven, 7 tasks; the final review (Not ready: C1 a turned holes-only part stored the wrong way round, I1 metric mirrored sides
  never linked) and one fix wave, then R1 (plan turn; the user: "Fix it, then merge") and the tie clause. 7711 tests. Live check
  `docs/browser-verification-ai-holes.md` (compile probe + 5 paid runs ≈ $0.23, all one call: bookcase, 32 mm bookcase, move pins, echo
  exact, knob hole; CHARS_PER_TOKEN 2 holds). Production verified by bundle hash in-network and at the edge, CSP, a real-browser load
  (0 errors), storage cleared and read back empty. **Reviewed by the user 2026-10-23** (in the watched dev browser): the look reads fine
  (software GL — the real-hardware look stays owed); "move the pins" moving both rows is right; the "+x" words became the shop-words
  round. Still owed: the look on real hardware; the controller's rulings (rank + thickness frame rule; §3.2 taper guarantee narrowed;
  distances snapped from the measured end/side; original order kept on a no-op). Record-only: fu 428, 429.
- **Refine carries features (2026-10-22/23; branch `refine-features`, MERGED `98f8296`, DEPLOYED 2026-10-23 as `index-BJwLoCPr.js`, CSS unchanged;
  schema 20, rollback to `3162e68` / `index-DoG-TXKm.js` free)**: spec `docs/superpowers/specs/2026-10-22-sloyd-refine-features-design.md`
  (the user's three rulings §12: carry not authoring; features stay measured from the ends they name; a turned part goes back to Claude),
  plan `docs/superpowers/plans/2026-10-22-sloyd-refine-features.md`. Subagent-driven, 7 tasks, one final review + one fix wave (person-facing
  noun forms; a feature-check throw after the paid call saves the design unjoined; `JointsSummary.notes`; the tie rule). 7563 tests. Live check
  `docs/browser-verification-refine-features.md` (dev, 3 paid runs ≈ $0.08: taller, second shelf, joined wider — all features identical).
  Production verified by bundle hash in-network and at the edge, CSP, a real-browser load (0 errors), storage cleared and read back empty.
  **Reviewed by the user 2026-10-23** (watched dev browser, software GL): the look reads fine; the check-list words kept as they are; a
  hardware-only resized part stays off the check list; the controller's rulings approved as they stand (hardware never on the check list;
  plan turns not caught, fu 425; duplicate names, fu 426; the broad error guard, fu 427; unused custom band types now kept).
  Still owed: the refined cabinets on real hardware.
- **Joinery accepts bands (joinery features chunk 3; 2026-10-22; merge `1d39344`, DEPLOYED 2026-10-22 as `index-bKxsxRuC.js`, CSS unchanged; schema 20, rollback to `100c691` / `index-COsxvOYF.js` free; verified in-network and at the edge: 200 on / and a deep route, sha256 = dist, old bundle 404, CSP, `edge band` in the edge bundle, a real-browser load with 0 errors and storage read empty before and after)**: spec
  `docs/superpowers/specs/2026-10-21-sloyd-joinery-features-design.md` (§8 Q3–Q5, *Amended (planning, chunk 3)* P9–P14 and *Amended
  (execution, chunk 3)*), plan `docs/superpowers/plans/2026-10-22-sloyd-joinery-bands.md`. Branch tree: 7483 tests across 221 files. No
  schema change, so rolling back is free. Final review with one fix wave: F1 (no negative strip or backward glue line after give-way), F2
  (the user's "Fix now": an edged receiver's stop inset clears the band), and the user's "Offer clear ends" (stop ends narrowed per end,
  reversing chunk 1's "ruled out whole"). **§4.4 changes existing documents:** a hand-notched banded part (a full-thickness cut through
  the band at a run end) now buys and draws a shorter strip, tape run and glue line; no existing test's number moved (Task 1). Intended
  test flips: `bandedRefusal.test.ts`'s `'joinery'` assertions, and `App.test.tsx`'s "a refused project (holes and a band)", whose
  refusal example is now a taper into the joint. Live check `docs/browser-verification-joinery-bands.md` (dev server: the edged rail's
  strip at the visible run, Add joinery opening and Repair offered on banded projects, the edged bookcase joined at its front stop);
  the paid run was made later that day with the user's approval (see fu 419 below). **Reviewed 2026-10-23: all approved** (the words
  kept; the failure message now names edging). Was owed: the `edge band` summary words; P10 (faulted bands judged as
  stored), P12's "no visible run, no strip", P13 and P14; §4.4's change to existing hand-notched documents; the chunk-3 spec amendments
  (Review Focus 4's test moved to 5/8 edging after F2 among them); the edged rail's look on real hardware (Review Focus 5). Record-only: fu 418, 420–423. Merged and deployed the same day (row above).
- **fu 419 (2026-10-22; `ac799bb`, DEPLOYED at `3162e68` as `index-DoG-TXKm.js`, CSS unchanged; schema 20, rollback to `1d39344` free)**: under Mitred a corner is mitred only where a mitre can be cut — a shortened corner, or one
  where a notch left a strip's mitred inner edge ≤ EPS, is joined as under Long there (`endModesOf`; follow-ups 419 closed). 7484 tests.
  Live (dev): the F1 probe's leftover is a square 7/8" strip. Also the approved paid run of chunk 3 (`docs/browser-verification-joinery-bands.md`).
- **Notch drop + fu 415 (2026-10-22; branch `notch-and-bow`, MERGED `100c691`, DEPLOYED as `index-COsxvOYF.js`, CSS unchanged; schema 20)**: fu 416
  closed (archCurve stores a notch at its stored chord's half circle; the loader holds an arc within 4 ulps of its coordinates past the bound
  to it — swept 25–3600 mm); fu 415 closed by the user's ruling (end-face clearance; costs: fu 417 and a dadoed bowed end's step at the
  housing). One independent review (its loader-tolerance finding fixed). 7390 tests. Verified by bundle hash in-network and at the edge, CSP,
  the old bundle 404s, a clean real-browser load, production storage read empty after. Rollback to `133c669` is free.
- **Joinery accepts curves and profiles (joinery features chunk 2; 2026-10-22; branch `joinery-curves`, MERGED `133c669`, DEPLOYED 2026-10-22 as `index-CYPvNoJ0.js` (CSS unchanged); verified by bundle hash in-network and at the edge, CSP, the old bundle 404s in-network, a clean real-browser load, production storage read empty after; rollback to `f3493a7` is free)**:
  spec `docs/superpowers/specs/2026-10-21-sloyd-joinery-features-design.md` (P4–P8 and *Amended (execution, chunk 2)*), plan
  `docs/superpowers/plans/2026-10-22-sloyd-joinery-curves.md`. Branch tree: 7382 tests across 217 files. No schema change, so rolling back is free.
  Owed to the user: the curve and profile summary-line wording and `FEATURE_CHECK_FAILED` (P8), and the joinery-features spec's
  *Amended (planning, chunk 2)* and *Amended (execution, chunk 2)* blocks, in particular the bow correction. Record-only: fu 415 (a bowed rail
  loses tenon, dado and stopped dado at its ends; CLOSED later that day by the user's ruling, see notch drop + fu 415 above). Next: chunk 3 (bands).
- **Joinery accepts holes (joinery features chunk 1; 2026-10-22; branch `joinery-holes`, MERGED `f3493a7`, DEPLOYED 2026-10-22 as `index-ChnyDt9R.js` / CSS
  `index-Cj7r9G0C.css` unchanged; schema 20 unchanged)**: spec `docs/superpowers/specs/2026-10-21-sloyd-joinery-features-design.md` (P1–P3 and
  the execution amendments), plan `docs/superpowers/plans/2026-10-21-sloyd-joinery-holes.md`. Live check `docs/browser-verification-joinery-holes.md`
  (free checks + one approved paid run, ≈ $0.03). Merged tree: build green, 7139 tests. Deployed and verified by bundle hash (sha256 matching
  `dist/`) in-network and at the edge, CSP, the old bundle 404s in-network, a clean real-browser load; production storage read empty after.
  **Rollback:** no schema change, so rolling back to `98c7df4` (`index-BZhrLswD.js`) is free. Owed to the user: the summary-line and
  `HOLE_CHECK_FAILED` wording (chunk 2 generalised it to `FEATURE_CHECK_FAILED`). Record-only: fu 413, 414. Next: chunks 2 (curves and profiles) and 3 (bands), each its own plan.
- **Hardware bill of materials (production until joinery chunk 1; 2026-10-21; branch `hardware` 218816a..53e483f, MERGED `98c7df4`, DEPLOYED 2026-10-21 as `index-BZhrLswD.js` / CSS `index-Cj7r9G0C.css`; schema 20)**: spec
  `docs/superpowers/specs/2026-10-20-sloyd-hardware-design.md` (approved, P1/P2 approved). Ten tasks; the full suite passes (CLAUDE.md has the count),
  `npm run build` green. The live pass on the dev server (`docs/browser-verification-hardware.md`) found one crash, a SHAPED part's
  Properties Hardware section (a fresh array per `getSnapshot`), fixed in `c9d5c08`. **Rollback once deployed:** a build below 20 REFUSES every
  project saved at 20, so export first. Owed to the user: the spec's *Amended (implementation)* wording (fu 410–412) and the four dialog
  refusal words. Review minors: fu 409; spec §11: fu 404–408. Merged `--no-ff` (merged tree verified, 7018 tests, build green), branch deleted; deployed and verified by bundle hash, CSP and a clean real-browser load.
- **Band wording** (production until the hardware round; deployed 2026-10-20 from the merge `4a6d6a1`, bundle `index-QDQAnB8n.js`, CSS unchanged: sides as a list,
  `all four sides`, band types counted apart in Buying's tail; no schema change, so rolling back to `dc8d5c3` (`index-ymPlKpkL.js`) is free).
  The Banding section on the additions' pattern was deployed 2026-10-20 from the merge `dc8d5c3` (bundle `index-ymPlKpkL.js`,
  CSS `index-CgWDfdXW.css` (unchanged); `+ Add banding ▾` until a part is banded, `New solid edging…`; no schema change, so rolling back to
  edge banding chunk 2 (`834ce5a`, `index-Vul7x2lO.js`) is free). Edge banding chunk 2 was deployed 2026-10-20 from `834ce5a` (merge
  `5e55b17`; no schema change, so rolling back from it to chunk 1 (`37ced13`, `index-Df8FpxEW.js`) is free). Chunk 1 was deployed
  2026-10-20 from `37ced13` (merge `b7f700b`; **SCHEMA 19**: rolling back from it to chunk c2 (`90ef45f`, `index-Cqf9kRT7.js`, CSS `index-CXYEMHnU.css`) REFUSES every
  project saved since — export first). Chunk c2 was deployed 2026-10-19 from the merge `90ef45f` (no schema
  change, so rolling back from it to c1 (`65fb1fe`, `index-TCisED7E.js`) is free). Chunk c1 was deployed from `65fb1fe` (no schema
  change, so rolling back to b2 (`7794999`, `index-BhtaBf2G.js`) is free). Profile runs b2 was deployed 2026-10-19 from `31d88fd` (**SCHEMA 18**,
  unchanged): rolling back to b1 (`dc49b01`, `index-CDDCzMGJ.js`) REFUSES a project holding a two-side stopped run — export first —
  and builds a one-side stop on a turned path as a2's straight prism (on an arch it vanishes; its data intact). Rolling back further, to
  a1 + a2 (`3ee667e`, `index-BbXkYYy4.js`), also REFUSES a project holding an All round profile; an End to end saved by b1 loads on a2 unchanged.
  Rolling back to edge profiles chunk 1 + fu 388 (`5a9ead8`, `index-B_aEoJl0.js`) or earlier REFUSES every project saved since schema 18 — export first.
  Curves chunk 2's bundle was `index-C-5a29hA.js`, CSS
  `index-DdiQhqkN.css`, **SCHEMA 17** (unchanged by chunk 2, so rolling back to curves chunk 1, `54ea740` / `index-D4nh2vvL.js`,
  is free; below 17, `7f851f9` / `index-BZDp6iOz.js` or earlier, REFUSES every project saved since — export first). Test count
  is under Commands.
- **Curves chunk 1 (spec `2026-10-15-sloyd-curves-design.md`, plan `…-curves-chunk1.md`, inv 53)**: deployed. Arch,
  Half-round notch, Bow, Rounded corner(s) cut through a part; viewport, edges, section caps, snap points, cut list, Properties.
  The execution rulings marked *Amended (implementation, chunk 1)* in the spec await the user's review. Open near it:
  361 closed (chunk 2), 362–367 (spec §12), 368 closed 2026-10-16, 369–373 (residue; 370 real-hardware looks: smooth shading, the grain seam).
- **Curves chunk 2 (drawings; plan `…-curves-chunk2.md`, inv 47/53, fu 361 closed)**: deployed (merge `1e16c01`). **No schema change** (17). The Plans sheet draws arcs at 0.001" and the silhouettes of curved surfaces (a live defect on master: open rounded-top
  ends, no arch crown); part diagrams draw the waste, sharp-vertex lines and curve notes. Rulings Q1–Q6 (marked *Amended
  (implementation, chunk 2)* in the spec) await the user's review. Open near it: 374–379 (residue).
- **Metric display (spec `2026-10-15-sloyd-metric-display-design.md`, inv 52)**: deployed. 354 closed (metric parts match the nominal
  sections and stock they read the same as). 359 closed (follow-ups 1: imperial omits a plane note that reads the same), 356/358 record-only. 355, 357 and 360 closed and deployed (357's real Brave print is owed for the user's eye).
- **Section cut (spec `2026-10-14-sloyd-section-cut-design.md`, inv 51)**: deployed. Open near it: 347 (cap look on real
  hardware), 349–350, 352 record-only (348 closed: a drilled cap's outline is built, ~10.6 ms) (351 closed: inv 43 amended).
- **Holes (spec `2026-10-14-sloyd-holes-design.md`, inv 50)**: both chunks deployed (schema 16; fu 327 and 343 closed).
  Open near it: 328–342 (336: the wall-grain seam, deferred by the user to a texture/shader session; 337: real-hardware
  looks owed), 345–346 (335, 338, 339, 344 closed in follow-ups 1).
- **Follow-ups 1 (2026-10-15, branch `follow-ups-1`, merged to master as `333bddf` and DEPLOYED as `index-LdkILHkB.js`; no schema change, so
  rolling it back costs nothing)**: closed 369 (a curved part's holed planes drawn as one region: watertight, the pinned
  arched side ~52 → 16 ms), 375 (silhouettes clipped to the wood), 339, 262 (+261 not reproducible), 338 and 359 (the
  user's rulings), 335 (bookkeeping), 348, 344 + 263, 316, 296. Its two implementation rulings were APPROVED by the user
  2026-10-16: 296 (angle-cuts spec §7 amended) and 262's set of view-only actions (Hide others, Select copies, Select
  linked, the guides disclosure).
- **Fu 368 (2026-10-16, merged as `1015f08`, deployed as `index-DG6bkBPk.js`)**: a non-convex waste's rebuild ~52 → ~6 ms: `bodyEdges`' line and
  coplanar lookups indexed (byte-identical, A/B over 21 fixtures), ear-clip triangles merged into convex pieces
  (Hertel–Mehlhorn; 83 bodies → 16); the frozen-bodies hypothesis did not reproduce. No schema change.
- **Follow-ups 2 (2026-10-16, merged as `0f4d732`, deployed as `index-BFCf2c3f.js`; no schema change)**: closed 297 (offset miters read-only),
  290 (Float32 slivers measured absent, pinned), 314 (unreachable), 287 and 292 (the user's rulings: record-only, wording
  kept), 208/209 (undo, redo, delete refused mid-drag), 210 (a cleared mixed field stays mixed).
- **Follow-ups 3 (2026-10-16, merged as `11743cd`, deployed as `index-DwWqjN7c.js`; no schema change)**: from the 1–178 triage, closed 168 (a
  failed run's spend reported, `< $0.01`), 53 (offset refused past `posDim - width`), 152 (Escape returns focus to the caret), 95
  (the sheet count says what it leaves out), 35 (a project that cannot be opened says why in the menu), 3, 18, 9, 23, 40, 14, 57,
  and 11 (its named remedy rejected: three's Raycaster would throw on `raycast={null}`). The user's rulings (2026-10-16): 37
  record-only (the new centre seed's band crossed its neighbour; reverted); 96 closed by its own round (below).
- **Fu 96 (2026-10-16, merged as `9a31093`, deployed as `index-BspJH3pS.js`; no schema change)**: a sheet or board layout part too small for its index
  number gets a callout beside the drawing with a leader (the user's rulings: beside the part; a long interior leader accepted).
- **Follow-ups 4 (2026-10-16, merged as `c27f8ff`, deployed as `index-BxqTdZO2.js`; no schema change)**: the triage's last code-sized opens —
  test gaps 127, 13, 54 (`groupFields`: the group key is the row key's prefix), 2 (an import test that could not fail, fixed);
  98 (a Saw kerf field in the cut list header, `setKerf`), 154 (closed: the index is re-read on every write; pinned with two
  adapters), 6 (`1  1/2`, `1 - 1/2` parse).
- **Plans balloons (2026-10-16, spec `2026-10-16-sloyd-plans-balloons-design.md`, plan `…-plans-balloons.md`, merged as
  `2cbfff4`, deployed as `index-CCbseJx_.js`; no schema change)**: fu 252 closed — one numbered balloon per cut-list row on the Plans sheet's exploded view; the
  cut list prints the row number, and its layouts label small parts with it (the user's ruling: one series). Residue 380 (column
  balance, for the user's eye; the real print).
- **Feature callouts (2026-10-16, spec `2026-10-16-sloyd-feature-callouts-design.md`, plan `…-feature-callouts.md`, merged as
  `ec438c9`, deployed as `index-CaMRIw2a.js`; no schema change)**: fu 333, 279, 362 closed — every hole row, angle cut and curve gets a lettered tag on the elevation trio that keys
  its part, in its true view (dashed when hidden everywhere), and a key list under the trio in short bench words. Residue 381
  (tags over dimension lines, for the user's eye; the real print).
- **Follow-ups 5 (2026-10-16, merged as `007ea3a`, deployed as `index-uIgR_wtf.js`; no schema change)**: closed 216 (`pocketFor` stores a mm cut's own numbers on
  the exact grid point — turned and moved parts split no cut-list row), 7 (device filenames), 51 (`id_` ids), 71 (pinned), 78
  (no sliver cell; it was marked crossing), 151 (row actions reveal on KEYBOARD focus; the user approved the look). 207
  record-only by the user's ruling (rare; the one remedy re-enables orbit mid-press). Residue 382.
- **Fu 383 + 381(4) (2026-10-16, on master after follow-ups 5; no schema change; deployed 2026-10-17 as `index-BGflwWYN.js`)**: the printed cut list starts each
  material section and Buying on a new page (the user's ruling), checked with a real Chromium PDF (`page.pdf()` via the
  Playwright code runner — a real print IS possible on this host); a stored part is keyed once on the Plans sheet (381(4)).
  The user's real print closed 70, 79, 84, 94, 254, 345, 374, 379, 380(4), 381(3).
- **Follow-ups 6 (2026-10-17, merged as `51f022f`; with fu 269 deployed as `index-D-v_Ne4g.js`; no schema change)**: closed 8 (`storage/index.ts`, guarded), 17
  (`viewport/gizmoPatch.ts`), 19 (showX/Y/Z honoured; the patch unit-tested), 27 (`pointer.test.ts`), 126, 128, 169 (`api_error`
  retryable), 175 (a throwing cost function no longer strands a batch), 234 (the concept planner knows assemblies AND tapers);
  12 by decision, 31 by measurement. **269** (the user's go): priced by-the-piece Buying keeps the cheapest of a plan per
  preferred opener (was largest-first only: up to 44% dearer); unpriced stock unchanged (the user: "keep unpriced as is").
- **Section views (2026-10-17, spec `2026-10-17-sloyd-section-views-design.md`, plan `…-section-views.md`, merged to master as `114f449`; DEPLOYED as
  `index-CosJqZi4.js`; no schema change)**: fu 256 closed — with the viewport's Section on, the Plans sheet marks A–A on one edge-on elevation of the piece
  trio and draws a hatched Section A–A of the ASSEMBLED piece after it (`drawView`'s `section` option, `sectionView.ts`). Residue 384
  (hatch density and the cut line's weight for the user's eye on a real print).
- **Presets batch (2026-10-17, spec `2026-10-17-sloyd-presets-batch-design.md`, plan `…-presets-batch.md`, merged to master as `ec795fb`; DEPLOYED as `index-D8voXrmI.js`;
  no schema change)**: fu 278 (Taper two/four faces), 298 (the Chamfer row edits each leg; a Raised panel preset), 367 (a Kind select on
  curve rows, `curveAs`) closed. Residue 385 closed by the user's ruling (an end chamfer that leaves a tongue sets no short point), deployed as `index-JgTwUVAc.js`. The bevels' look on real hardware: approved by the user.
- **Presets minors (2026-10-17, merged to master as `e776ecc`; DEPLOYED as `index-fwemJPwC.js`; no schema change)**: the presets batch's three deferred review minors — the
  curve Kind select judged on focus with the reason on a greyed option, and the preset menu details in the project's units.
- **Edge profiles chunk 1 (2026-10-17, spec `2026-10-17-sloyd-edge-profiles-design.md`, plan `…-edge-profiles.md`, merged to master as `7b04744`; DEPLOYED as
  `index-D9D90lOX.js`; no schema change)**: fu 365's full-length half and fu 386 closed — Roundover, Cove, Roman ogee, Bead, Thumbnail (an optional
  fillet) along a long edge or an end, as plain `CurveCut`s recognised by `profileFields`; a Profiles section; bench lines, a four-edge
  collapse, Plans key lines. Fu 386's cause was single-axis (`EDGE_ON`). The final review's fixes: a curved part's edges no longer graze
  hidden in their own wood (`curveEdgeLifts`), and a four-edge ogee top rebuilds in ~30 ms (was 142). Open near it: 365 (blind curved recesses;
  stopped profiles shipped in a2), 387, 389, 390 (a profile following a curved edge), 391 ((1) closed in a2). **Fu 388** (the Profile select greys a
  refused option and says why; the user's ruling) merged as `b64b7a1`, DEPLOYED as `index-B_aEoJl0.js`. Real-hardware look: approved.
- **Profile runs chunk a1 (2026-10-17, spec `2026-10-17-sloyd-profile-runs-design.md`, plan `…-profile-runs-a1.md`, merged to master as
  `305934d`; DEPLOYED with a2 2026-10-18; **SCHEMA 18**)**: edge profiles are stored as `Board.profiles` (`ProfileCut`), moved out
  of `curves` on every load; every geometry, word and fault reader goes through `geometryBoard`; a run this build cannot build (all
  round, stopped, ends on two sides) or an unknown kind refuses the document. No visible change (a v17 project reads byte for byte the
  same, checked live). **Rolling back below 18 refuses every project saved since — export first.** **Deploy a1 together with a2, never alone**
  (a1 shows nothing new; its loader's last gate hole, fu 391(1), closed in a2). Planning rulings P1–P8 are in the spec (*Amended (planning)*).
- **Profile runs chunk a2 (2026-10-18, plan `…-profile-runs-a2.md`, merged to master as `a0b0186`; DEPLOYED with a1 2026-10-18 as `index-BbXkYYy4.js`; schema 18,
  unchanged by a2)**: a profile on a straight side may stop short of either end (Run → Stopped; Start/Stop from the run dimension's min
  end) and runs out as the router's bit would — the profile revolved about the bit's axis `BEARING` 1/4" outside the edge
  (`runout.ts`; inscribed sectors, no step at the station). Bodies, edges (`smoothPair`), smooth run-out normals, a watertight mesh,
  span-clipped and facet-chain silhouettes, snap points (P17), hole faults (P14), bench lines (`, from <a> to <b> (stopped)`) and keys
  (`, stopped`). Rulings P9–P19 (*Amended (planning)*) and I1/I2 (*Amended (implementation, a2)*: a preset takes the FIRST edge its
  default fits, its detail names the edge; a typed 0 or full length makes that end run out through) — I1/I2 await the user's review.
  Open near it: 392 (residue; the run-outs' shading on real hardware and the cove's dashed contours on a real print for the user's eye).
  **Rolling back below 18 refuses every project saved since — export first.** Chunks b1 and b2 followed (below).
- **Profile runs chunk b1 (2026-10-18, plan `…-profile-runs-b1.md`, code complete at `fafc8b6`; MERGED to master as `dc49b01`, DEPLOYED 2026-10-18 as `index-CDDCzMGJ.js`; no
  schema change, 18)**: a profile follows the outline. End to end on a side an Arch, notch, Bow or Rounded corner has cut follows that
  side's stretch and carries round its corner arcs to run out at the far tangent point (B1); two End to end runs sharing only a corner
  arc mitre at its middle (B1a); Run → All round (`{ loop: true }`, now loaded) follows the whole outline. Built as SWEPT profiles
  (`profilePath.ts`, `sweep.ts`: the outline's skeleton bands × the kept section, inv 48), shaded smooth and watertight, edged
  (`sweptSmoothPair`), probed, drawn (fine-path creases, facet-chain silhouettes), diagrammed (the thickness view's inner line),
  faulted (`runs-off`, `too-tight`, overlap on the path's cover), worded (`all round <face>`, `, round the corner(s)`) and keyed; a
  straight run keeps a1/a2's bytes. Saved End to end profiles on a cut side follow on load (B10); one too tight to follow runs
  straight as a2 built it, its row noting `Runs straight: too tight to follow the curve.` (the final review's I1; **the user's ruling,
  approved**: "Fall back to straight"). Curves refuses an edit that ADDS a profile fault, naming the profile. **b1 can deploy alone
  (B7)**: the row greys Stopped on a turned run (`A stop on a curved or cornered run comes later`). **Rollback:** a2 REFUSES a b1
  project holding a loop (All round), so rolling back to `3ee667e` / `index-BbXkYYy4.js` refuses such projects — export first; a b1
  End to end loads on a2 unchanged (drawn as a2's straight prism). Await the user's review: the *Amended (implementation, b1)* blocks
  (B1a; Q3/Q6's Task 3 amendments — dropped cells, the odd-count mitre projection, a swallowed end chord is `too-tight`), B1's ε
  (the built run goes on 2·reach·tan(φ/2) past the tangent point, up to 0.084"; never a decision), Q7's wording (`, top on the edge`,
  `, round the corner(s)`), and Q6's I2 amendment (the controller's ruling: a station run claims only straight side chords). Open
  near it: 393 (residue; the user's eye; its speed rows went to chunk c — the ogee loop's 48 ms left as is by the user's ruling). b2 followed (below).
- **Profile runs chunk b2 (2026-10-19, plan `…-profile-runs-b2.md`, code complete at `5027ff9`; MERGED to master as `0e41f87` (guards re-baselined `bbc46fd`), DEPLOYED 2026-10-19 as `index-BhtaBf2G.js`; no
  schema change, 18)**: chunk b complete (fu 390 closed). A Start or Stop may sit on an arch, a bow, a notch or a corner arc
  (B2, `stationPoint`) and runs out there with the cutter revolved about the bit's axis `BEARING` outside the station's MODEL
  chord (Q12, `StopFrame`, `stopRunoutPieces`). A stopped run may start on one side and stop on another, round every corner
  between (B3; a second select, **Stop side**; up to two whole sides between, never back onto Start's side). Stopped is offered
  on any side (B7 lifted). A one-side stop on a turned path is SWEPT (Q9). A saved a2 stop there follows on load when the bit
  fits; it runs straight as a2 built it when it does not, or when following would ADD a fault to another profile (Q10, decided
  first: `stopFallsBack`), its row note worded by cause (`runsStraightNote(fallbackCause(…))`). A two-side run never falls
  back. Built, shaded (junction vertices take the band's normal), watertight, edged, probed, snapped, drawn, diagrammed,
  faulted, worded (`, from <Start> round <between> to <Stop> (stopped)`, Q21) and keyed (`, stopped`). The row refuses an edit
  that adds a fault to ANY profile; Curves names the profile on an added `stop-off`. Deploys on top of b1 alone. **On upgrade**
  a saved a2 stop on a turned path that fits changes its wood on first open (`stopOnArch` 97.527 → 97.375 in³), its bench line
  unchanged. **Rollback** to `dc49b01` / `index-CDDCzMGJ.js`: a project holding a two-side run is REFUSED (export first); a
  one-side stop on a turned path (an arch, notch, bow or corner arc) loads SILENTLY on b1 (no fault, no note, the same bench
  line) and is built as a2's straight prism along the side, which on an arch cuts only air, so the profile vanishes. Its data
  is intact, and it follows again when reopened on b2. Await the user's review: R5–R7 (the Stop side select: an adjacent side
  moves the station NEARER the shared corner, the short way round; an opposite side keeps the station SHOWN as Start, or, where
  that would make an inconsistent through Start, the profiled extent on the kept side; a moved through end is seeded), the
  crossed-stations `stop-off` rule (inv 53), M1 (a long-way run with ONE station on the arc its two sides share is refused as `stop-off`,
  with `A stop runs off the part` words), M2 (Side onto a shorter side on a one-side run is greyed, as a2, not seeded), the neighbour-refusal
  words (`The roundover overlaps another profile on this edge — move the roundover first.`, ambiguous between two of one kind)
  and Curves' `A stop on the roundover runs off the part — move it first.`, and Task 6's junction shading override. Open near
  it: 394 (residue; its speed rows closed by chunk c — the two-side cove ≤ 38.2 ms, wrapFour 27.9 — and wall-clock guards flaky
  under load). Live pass: `docs/browser-verification-profile-runs-b2.md`.
- **Chunk c1 (2026-10-19, MERGED to master as `65fb1fe`, DEPLOYED 2026-10-19 as `index-TCisED7E.js`)**: byte-identical speed fixes for swept rebuilds (the spike's
  bounded half; the user's target "all under 40 ms"). Kept: a part's face plans and arc chords built once per board (`grainTiling`), a
  faster `deepFreeze`, scalar `clipPolygon`/`minusCover`/`twiceArea` (`holes`), `clip`/`ring` without per-face arrays (`bodies`), `bodyMesh`
  straight into Float32Arrays and `bodyEdges`' setup as scalars. Dropped (not provably byte-identical): the piece reject and the twin
  skip. Alone, min of 9: ogee loop 80 → 61, cove 61 → 45, bead 56 → 46, two loops 58 → 36, two-side cove 56 → 43 ms; guards lowered only.
  Still over a frame then: bead, cove, ogee loops and the two-side cove — **c2** followed (below). No schema change; rollback free.
- **Chunk c2 (2026-10-19, MERGED to master as `90ef45f`, DEPLOYED 2026-10-19 as `index-Cqf9kRT7.js`; plan `…-swept-speed-c2.md`; no schema change, so rollback is free)**: the restructure for swept rebuilds, in three stages. Stage 1:
  a shaped part draws ONE geometry (`partMesh`), not a mesh per body (313 meshes on the ogee loop). Stage 2: an exact twin seam draws nothing without
  `minusCover` (`seams.ts`: `twinFaces`, `faceCover`). Stage 3: a face the part's other bodies cover completely makes no edge candidate (it stays a wing).
  Bodies unchanged. **Gate MISSED**: alone, every row but the ogee loop (48.1) is <= 40; in full runs the bead loop (40.2) and two loops (41.2) also cross 40. Worst minimum, before → after, alone with alone: ogee loop 63–72 → 48.1,
  cove 45–49 → 38.2, bead 41–42 → 39.1, two loops 35–37 → 37.4, two-side cove 43–44 → 38.2. Guards lowered: ogee 89 → 61, bead
  71 → 51, cove 62 → 48, two-side cove 62 → 48; two loops stays 51. Levers left (spec §5, the user's decision; most grow with the body count, which
  spec §1 holds fixed): `sweepBodies` (~11 ms), `sectionSeams` (~5), per-body mesh emission and swept normals. Browser (production, software GL):
  idle two frames 320 → ~183 ms, a commit's two frames 431 → ~270–290. Amendments A1–A4 (*Amended (planning)* in the spec: stage 2 by the twin test alone with no
  `internal` tag; stage 3 removes candidates, never faces; no memo on `partMesh`; stage 3 runs) were APPROVED by the user 2026-10-19. Merged and deployed (Production, above). **The ogee loop's 48 ms is left as is by the user's ruling
  (2026-10-19): fu 393(2), open by decision — do not pursue unasked.**
- **Edge banding chunk 1 (2026-10-19/20, spec `2026-10-19-sloyd-edge-banding-design.md`, plan `…-edge-banding-1.md`, inv 54; branch
  `edge-banding-1`, MERGED to master as `b7f700b` (final review's fixes `9f36387`); DEPLOYED 2026-10-20 as `index-Df8FpxEW.js`; **SCHEMA 19**)**: fu 267's
  banding half. Band types (`doc.bandTypes`: tape or solid, the built-in `Iron-on veneer` always present) and bands on a part's four
  broad-face sides (`Board.bands`, `cornerRule`); the model is the FINISHED size, the cut list the CORE, with band lines, a header note,
  solid strip rows (numbered, no balloon), cores nested; Buying adds strips to their material and an `Edge banding` tape block; a Banding
  section in Properties and an Edge banding section in Materials & prices; Curves refuses breaking a band; joinery, Refine and Repair
  refuse banded projects. Live pass: `docs/browser-verification-edge-banding-1.md` (every planned number matched). Every amendment in the spec (P1–P5, *Amended (implementation,
  chunk 1)*) was APPROVED by the user 2026-10-20; fu 395 (the live pass's items) closed
  the same day. **Rolling back below 19 refuses every project saved since — export first.** Chunk 2 followed (below).
- **Edge banding chunk 2 (2026-10-20, plan `…-edge-banding-2.md`, spec §8; branch `edge-banding-2`, MERGED to master as `5e55b17`;
  DEPLOYED 2026-10-20 as `index-Vul7x2lO.js`; no schema change, 19)**: bands made visible. Viewport: a banded side's triangles take the band's look by a
  POST-PASS (`viewport/bandFaces.ts`: tape the part's long grain, no plies; solid the band's colour), solid bands draw glue lines
  (`glueLines`, `banding.ts`), clipped by the section. Plans sheet: glue lines as `band`-tagged segments, a key line per (part,
  band type). Part diagrams: heavy marks on banded sides, the band line and a core note (fu 395(1), the user's ruling: drawn at
  the finished size), a strip's mitred ends hatched. The spec's *Amended (planning, chunk 2)* Q2–Q7 were APPROVED by the user 2026-10-20. Open
  near it: fu 402 (real hardware and a real print). Live pass: `docs/browser-verification-edge-banding-2.md`. Rollback is free (no schema change).
- **+ Add banding (2026-10-20, the user's request; merged `dc8d5c3`, DEPLOYED as `index-ymPlKpkL.js`; no schema change)**: the Banding
  section follows the additions' pattern — only `+ Add banding ▾` until a selected part is banded, then the side selects, Corners, notes
  and `Band ▾` — and both menus end with `New solid edging…` (Materials & prices opens on a new Solid row; solid edging was reachable
  only from the cut list). Spec §5.1 records the change.
- **Band wording (2026-10-20, the user's choices on fu 395(2)–(3); merged `4a6d6a1`, DEPLOYED as `index-QDQAnB8n.js`; no schema change)**:
  band lines list three or more sides and read `all four sides`; Buying's unpriced tail counts band types apart. **Edge banding is
  complete and every spec amendment is approved; fu 395 is closed.**
- **NEXT (audited 2026-10-20, session close):** nothing is pending deploy (production is `4a6d6a1`; later commits are docs). Owed to the
  user: fu 402(1)–(2) (band looks on real hardware, glue lines on a real print). As the user directs: fu 396–403 (396, 397 open by
  decision; 398–400 features; 401, 403 record-only), and fu 267's hardware bill of materials (needs its own spec). Otherwise no follow-up is open as code-sized work: the triage's four (207, 216, 234, 269) are done — 207 record-only by
  the user's ruling, 216/234/269 closed — and fu 256 shipped as section views. What is left, all under Open follow-ups below: a
  feature spec (the feature-sized list), the user's eye or hardware (the owed list), or an open-by-decision item (ask first). Every follow-up 1–380 was TRIAGED 2026-10-16 (each
  entry's last `**Status:**` line tagged `(triaged 2026-10-16)`); 381–384 came later. `docs/follow-ups.md` is authoritative —
  some entries close mid-line (`… **Status:** closed.` after an older `- **Status:** open.` bullet), so read an entry whole.
- **The deployed commit always trails `HEAD`**: a deploy's own record is committed after
  it. Docs-only commits past the hash above are not unreleased work, and some rounds ship
  byte-identical bundles (test-only). Check what a later commit touches before reading
  `git log` as a pending release.
- Every runbook entry and bundle hash: `DEPLOYMENT.local.md`. Per-round narrative and the
  deployment record: `docs/history.md`. Design specs:
  `docs/superpowers/specs/<date>-sloyd-<slug>-design.md`; live checks:
  `docs/browser-verification-<slug>.md`; screenshots: `docs/img/` (prefer a DOM readout,
  add an image when the finding is spatial).
- **Do not re-propose** two items declined on purpose: CSV/clipboard export and name
  run-collapsing (`Leg 1..4`).

## Owed to the user: spec amendments awaiting review (moved from CLAUDE.md, 2026-10-22)

**APPROVED 2026-11-03 ("Approve HT-R1 to HT-R20"):** the hand-tenons spec's *Amended (build)* block (`2026-11-02-sloyd-hand-tenons-design.md`: HT-R1–R20; fu 712, 735, 737, 749), merged `a288ba08`, DEPLOYED 2026-11-03 as `c772d815` (`index-D1MZ1Ywc.js`); browser check 9/9.

**APPROVED 2026-11-02:** the apron-tenons spec's *Amended (build)* block (`2026-11-02-sloyd-apron-tenons-design.md`: AT-SD1–SD10, AT-R1–R19; fu 673), merged `5e5d88f7` and DEPLOYED 2026-11-02 (`index-BQ2cLci4.js`); copy review fu 716 DEPLOYED as `8257c75a` (`index-DqsNdpG-.js`). Browser check 10/10 PASS. Still owed: the by-eye items (`docs/browser-verification-apron-tenons.md`).

**APPROVED 2026-11-01 ("Build record approved"):** the joints-on-featured-parts spec's *Amended (build)* block (`2026-11-01-sloyd-joints-on-featured-parts-design.md`: JF-SD1–SD13, JF-R1–R10; fu 486, 498), merged `1fd271ac`, deployed 2026-11-01 (`index-CpLvMCxk.js`); browser check 16/16 (`docs/browser-verification-featured-joints.md`). Still owed: its copy review (fu 659). (This line's AWAITING status corrected 2026-11-02 from the spec's own record.)

**APPROVED 2026-11-01:** the uneven-corners spec's *Amended (build)* block (`2026-11-01-sloyd-uneven-corners-design.md`: UC-SD1–SD10, UC-R1–R17; fu 485), merged `1a8d4e83`, deployed 2026-11-01 (`74269856`); copy review fu 653 closed. The viewport passed by the user's eye; the Plans tags (fu 654) are deferred to the user's Plans refining session.

**Approved 2026-11-01:** the lipped-fronts spec's *Amended (build)* block (`2026-10-31-sloyd-lipped-fronts-design.md`: LF-SD1–SD9, LF-R1–R18; fu 516), by the user after the deploy. Still owed: its copy review (fu 643) and by-eye items (fu 644).

**APPROVED 2026-10-31:** the cam-and-bolt joint spec's *Amended (build)* R1–R18, all of them (the user, "approve all the rulings"); and the cam-and-bolt chunk 1 spec's R1–R10 ("Yes, approve R1-10"; R11 and R12 were ruled 2026-10-30), so that spec's block is wholly approved.

**APPROVED 2026-10-23, all of the list below, in bulk** (the user, in the owed-reviews pass; joinery chunks 2–3's calls walked
through in plain terms first: their words kept, `FEATURE_CHECK_FAILED` now names edging, fu 419's part note fine as is). The
by-eye items further down stay owed.

Spec amendments awaiting the user's review: the joinery-features spec's *Amended (planning, chunk 2)* and *Amended (execution,
chunk 2)* blocks — the bow correction (a bow at a tenoned end lost the growing kinds) is SUPERSEDED by fu 415's ruling (2026-10-22:
a curve that only meets a growing end keeps them when its end-face waste clears the tenon section; a default bow keeps its tenon),
whose accepted costs are owed too (fu 417, open: a shifted Bow or Rounded corner loses its preset; a dadoed bowed end's step at
the housing) — and its P8 words: the summary lines (`… ruled out — <part>'s roundover profile is in the way.`, `left as a butt —
… in the way of every joint.`) and `FEATURE_CHECK_FAILED`; the curves spec's *Amended (implementation, chunk 1/2)* rulings, the profile runs spec's I1/I2 *Amended (implementation, a2)*, its b1 amendments (B1a, B1's ε, Q3/Q6 Task 3, Q6's I2, Q7's wording), its b2 amendments (R5–R7, crossed stations, M1, M2, the neighbour-refusal and Curves stop-off words, the junction shading override; fu 394), and the section views spec's §3.3 *Amended (implementation)* (its own block, `DRAW_EPS` touching, no kept wood
  draws nothing).

**APPROVED 2026-10-26, all six Amended blocks below, in bulk** (the user, after a plain-terms walk-through of every
ruling that changes what a person sees; the copy reviews — fu 454, 464, 468, 473, 482 — are separate and stay owed).

Since the bulk approval of 2026-10-23: the angled holes spec's *Amended (build)* (Rulings P1, T2a–T2d, T3a, T7a, T8a, T9a–T9c, T10a–T10d,
T11a — chiefly T2d the new `too-shallow` fault, T9b Level the ends refusing an unstorable hole where §7 said "kept and noted", T10a
partial bores, T11a the joined-Refine refusal; deployed) and its copy (fu 454). The splayed legs spec's *Amended (build)* (Rulings 1–19 — chiefly Ruling 1 `seamFree`, Ruling 4 the
magnitude/direction controls replacing §4's "same world lean to each", Ruling 7 Level's top reference R narrowing §5's "always extends",
Ruling 8 any end miter recognised, Rulings 14–16 Repair only with cuts, Refine's assembly refusal and no floor shift; deployed). The mirrored links spec's *Amended (execution)* (Rulings 1–11, chiefly Ruling 1 replacing §5.1's
mirror-candidate mechanism, Ruling 5 the checkbox's world-X form, Ruling 6 Link's flag rule, Rulings 10–11 joinery's exact regroup).
The round tenons spec's *Amended (build)* (Rulings P1, T2a, T5d, T6a–T10c and TFa; merged and deployed) and its
copy (fu 464, 468). The square-set legs spec's *Amended (build)* (T1a–T6b and the T3 API choice — chiefly T1b the loader's rise bound, T3a the Set gate's
turned end, T5a the feature key, T5b the extra along-face diagram view, T6a/T6b Refine's reason words and `worldAngles`' null; deployed)
and its copy (fu 473). The stretchers spec's *Amended (build)* (S1 and P1, T3b–T3e, T4a, T5a–T5c, the stale-row exclusion —
chiefly T3e the closure joining through every used row where §6.3 said "moves", T3b a stale tenon with no bore re-bored where
§6.4 said "nothing else", T5a the link notes in the rung's panel; deployed) and its copy (fu 482).
(The AI profiles and bands spec's *Chunk 2 (execution)* block — Rulings 1–16, the final review's fixes,
R6.3 dropping §4.2's done-view line — was APPROVED in bulk by the user 2026-10-23; Rulings 10/16 individually the same day.)

**Approved 2026-10-27 ("Approved, merge it"):** the box joints spec's *Amended (build)* block (spec differences D1–D5, chiefly D3 `writeBackParts`, D4 the tie (moot since the equal-fingers ruling, Task 9), D5 kept
assemblies; rulings R-T1 to R-T6e, chiefly R-T6a Refine's mechanism for "kept exactly" and R-T6c the joinery reason) and the equal-fingers amendment. Its copy (fu 491) was reviewed and changed 2026-10-27.

**Approved 2026-10-28 ("Approved, the amended build section"), after the deploy:** the half-blind dovetails spec's *Amended (build)* block
(spec differences HB-SD1–SD4 and build rulings HB-R1–R10). Its copy (fu 518) and the lap's look (fu 520) were reviewed by Claude at the user's request 2026-10-28: the pins line names the lap
(`their narrow ends behind a <lap> lap on …`), the fault reads `the lap is too thick for the part`, and figure B draws the lap plane
as a dashed line over unshaded wood (branch `half-blind-copy`, MERGED `fbe4bd2`, DEPLOYED 2026-10-28 as `index-BBLukTqT.js`; no
schema change). Verified at deploy: `200` on `/` and a deep route in-network and at the edge; `index-BBLukTqT.js` (CSS `index-BxxVIKzR.css`) at both, sha256 matching `dist/`; the old `index-aWJcbSuP.js` 404s in-network; CSP at the edge; the edge bundle carries `lap on its thickness` and `the lap is too thick for the part`, the edge CSS the dashed `.cutlist-bench-lap`; a HEADLESS real-browser load (DISPLAY unset, a throwaway profile): the new bundle, 0 errors; storage read empty first from the CSS asset page, the load's two keys removed there, read back empty after 3s; the profile deleted.

**Approved 2026-10-27 ("Approved, the amended build section"), after the deploy:** the dovetails spec's *Amended (build)* block (spec
differences SD1–SD20 and every build ruling recorded under it). Its copy (fu 512) was reviewed and changed, and the bench chain seen by eye (fu 511), both 2026-10-27.

**Awaiting review (2026-10-29, deployed):** the counterbores spec's *Amended (build)* block — R1 the exploded iso draws only a clean
headed hole's mouth rim (fu 570), R2 the Head select sits beside the tilt controls (spec §4.1 said below Through/Depth), R3 the new
`headJoinChanged` sentence (`Joinery would have changed <part>, which Refine keeps as it is for its counterbores or countersinks, so the
design comes back unjoined.`), and the two parked residues (fu 577). By eye: the Head select's place, the Plans side views at a
readable size (`docs/browser-verification-counterbores.md`).

By eye (moved from CLAUDE.md in full): 142, 319, 380(1) column balance, 384(2) section hatch and cut line on a real print, 387(1) a profile's edge-on silhouette on a real print, 392(2) stopped profiles' run-outs (real hardware; a cove's dashed contours on a real print), 393 swept surfaces' and tangent points' shading (real hardware) and the cove's doubled Iso silhouette (a real print), 394 b2's stops on a curve (shading at a curved stop, a resize drag on a two-side cove, the Stop side select live), 272 (a phone).


## Moved from CLAUDE.md (2026-11-03, to keep it under ~60KB)

- Rollback cost: a build understanding less than the file's version refuses the document. The library round changed the storage *layout*, not the schema: rolling past it loses only projects created after adoption (inv 30).
- The deployment rule's aside: Generate was once run on production (inv 36); not a precedent.
