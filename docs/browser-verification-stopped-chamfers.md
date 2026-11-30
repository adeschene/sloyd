# Browser verification — stopped chamfers (fu 275)

Date: 2026-11-30. Dev server (`vite --port 5199`, origin `http://localhost:5199`), serving branch `stopped-chamfers` at
`615c41b3` (the long-running server on this repo; it serves the working tree). Run in **the user's own Chrome** over the
MobaXterm tunnel (real GPU), Claude driving through claude-in-chrome. Production was not touched. One paid call (Refine,
$0.05).

**Where the test projects are (left in place, per the dev-profile rule):** **"Chamfer check"** (made through
`storage.createProject` with the app's own modules, then opened from the Project menu so it went through the loader) and
**"Chamfer check — refined"** (the Refine result). An empty **"Chamfer check"** from a first attempt (`replaceDocument` is a
load, not a save, inv 29) is also in the list. `localStorage` was not cleared.

**The document.** Three flat cherry parts: **Rail** 30 × 1-3/4 × 1-3/4 with a 1/4" chamfer on the top width-max edge,
stopped 3" from each end; **Top** 24 × 16 × 3/4 with a 1/4" chamfer All round the top face; **Apron** 30 × 4 × 3/4 with an
Arch (3" in, 24" span, 1" rise) on its width-min side and a 3/16" chamfer End to end along that side (it follows the arch).

| # | Check | Result |
|---|---|---|
| 1 | Loader: all three chamfers kept on open, each `{id, face, kind, size, facing, run}` with no `fillet`/`depth` | PASS |
| 2 | Viewport: the rail's chamfer stops with the run-out at both ends; the top's chamfer runs all round, mitred at the corners | PASS (Claude's view at this distance; close look by the user's eye owed) |
| 3 | Properties row words: `Chamfer 1/4" on the edge between the width face (max side) and the thickness face (max side), along the length, from 3" to 27" (stopped)`; controls Size only (no Facing, Fillet, Quirk, Depth) | PASS |
| 4 | C4 refusal: the Rail's Run select greys End to end with `a chamfer the whole length of a straight edge is an Angles chamfer: add it under Angles, or stop it short of an end` (long, fu 897(c)) | PASS |
| 5 | The Apron's following End to end chamfer carries no fault | PASS |
| 6 | Cut list: `Chamfer 1/4" … (stopped)`, `Chamfer 3/16" … along the length`, `Chamfer 1/4" all round the thickness face (max side)` | PASS |
| 7 | Plans key: `A Chamfer 3/16"`, `C Chamfer 1/4", all round`, `D Chamfer 1/4", stopped`; the exploded view draws the rail's chamfer lines ending in the run-out points | PASS |
| 8 | Paid Refine ("Make the Top 2 inches wider…"): the design schema with `chamfer` in its profile enum COMPILED (fu 322's live compile); `0 new issues`; change list `Top: 24" × 16" × 3/4" → 26" × 16" × 3/4"`; all three chamfers came back EXACTLY (stopped stations, loop, following run) | PASS ($0.05, 1 of 10) |
| 9 | Console | PASS (no errors) |

**No defects found.** By the user's eye (2026-11-30): the run-out and the chamfer following the arch, up close — PASS ("Chamfer
check passes, everything looks great").
