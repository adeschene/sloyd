# Browser verification — joints on featured parts (fu 486, 498)

Date: 2026-11-01. Dev server (`vite --port 5199 --strictPort`, origin `http://localhost:5199`), serving branch
`featured-joints` at `b0b2f7ad` (the long-running server on this repo; it serves the working tree). The run was in **the
user's own Chrome** over the MobaXterm tunnel (real GPU), Claude driving through claude-in-chrome. No paid call was made, and
production was not touched.

**Where the test project is:** **"Featured joints check"**, made with Project menu → `+ New project` and left in place on
`:5199` per the dev-profile rule. `localStorage` was not cleared. The project reads `version: 35`.

**How the document was built.** As the uneven-corners check: the app's own modules imported in the page (URLs from
`performance.getEntriesByType('resource')`), then `replaceDocument` on the empty new project. All parts `On edge`:
- **A** and **C**: drawers, Front 12 × 6 × 3/4, Back 12 × 6 × 1/2, sides 16-1/2 × 6 × 1/2 turned 90°.
- **D** and **E**: chests, Front and Back 24 × 10 × 3/4, each with an arch on its bottom edge (4" in, 16" span, 2" rise), and
  ends 14 × 10 × 3/4 turned 90°.
- **F**, **G**: a front and one side each, added later for the preset check.

Joint runs on A, C, D and E went through the panel (selection set through the store; the Joint select and the buttons
clicked). Feature adds went through the store or the panels as noted.

| # | Check | Result |
|---|---|---|
| 1 | A, joint first: Joint `Lipped`, Dovetail the corners on Front + both sides | PASS: `Dovetailed 2 corners, lipped half-blind: 4 tails, 1:8, 1/4" lap, 1/4" lip on the ends and top.` Pins `outside: max`, lap 1/4 |
| 2 | A: then a 3/8 × 3/16 thumbnail all round the INSIDE face (min) | PASS: refused, `A Front has dovetails at that end — keep other features clear of the joint.`, no undo entry |
| 3 | A: the same thumbnail on the SHOW face (max) | PASS: stored, dovetails kept, one undo entry |
| 4 | C, feature first: the show-face thumbnail, then Joint `Through` | PASS: refused, `C Front has an edge profile where the dovetails go — move or remove it first.`, no dovetails written |
| 5 | C: Joint `Lipped` | PASS: the same note as 1; C Front, C Left side, C Right side equal A's part for part (sizes, cuts, curves, profiles and dovetails ids aside, positions relative to the front) |
| 6 | D: Joint `Through`, Dovetail the corners on the arched chest | PASS: `Dovetailed 4 corners: 7 tails, 1:8.`, `Tails on D Left end, D Right end.`; both arches kept |
| 7 | E: Box joint the corners on the arched chest | PASS: `Jointed 4 corners: 14 fingers, 3/4" wide (one odd finger 1/4").`; both arches kept |
| 8 | Add ▾ → Miter on D Left end (dovetailed at both ends) | PASS: the panel's alert `D Left end has dovetails at that end — keep other features clear of the joint.`, nothing added |
| 9 | Add curve ▾ → Rounded corner on E Left end (box-jointed at both ends) | PASS: `E Left end has box joints at that end — keep other features clear of the joint.`, nothing added |
| 10 | G Side dovetailed at its length max end only; Add ▾ → Miter (default at length max) | PASS (JF-SD14): the miter landed at the FREE end (`face: length, from: min`), no alert |
| 11 | D Front resized to 20-1/2" in Properties (the arch now reaches the max-end joint) | PASS: arch kept; the Dovetails section reads `A curve reaches the dovetails at the length max end.`; undone after |
| 12 | Design checks (`checkDesign` on the flat document) | PASS for both chests and every jointed corner: no violation. The only violations are the four unjoined drawer-back corners, where the test layout overlaps the backs with the sides (the fixture, not this round) |
| 13 | Cut list | PASS: `A Front, C Front` is ONE row (the two orders give the same part), with both lipped lines and `Thumbnail 3/8" × 3/16" all round the thickness face (max side)`; D Front prints both dovetail lines and the arch line (and the diagram's curve note); E Front's box-joint lines print beside its arch |
| 14 | Viewport: chest E's fingers with the arch foot between them; chest D | PASS by Claude's eye (zoomed screenshot) |
| 15 | Plans opens; callouts for every joint kind | PASS: four callouts (box joints, lipped, two through); drawing by eye owed to the user |
| 16 | Console | PASS (no errors) |

**No defects found.**

**By eye:** the lipped drawer's thumbnail where it meets the lip and the J rabbet, and the Plans sheet of the chests — PASS
by the user's eye (2026-11-01, "Everything looks good").
