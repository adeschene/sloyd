# Browser verification — latent fixes (fu 494, 505, 506, 508, 509, 664, 669, 671)

Date: 2026-11-02. master at `efaca196` (merge of `latent-fixes`). Dev server `localhost:5199` in the user's Chrome over the
MobaXterm tunnel. Claude drove the browser through claude-in-chrome while the user watched. Each fixture was set up through the
app's own store actions (`dovetailCorners`, `boxJointCorners`, `addHoleRows`, `addCut`/`updateCut`, `applyMaterials`,
`setHoleHardware`, `setHardware`) from the page, imported at the app's own module URL. The resizes went through the Properties
Length field. Two new test projects, "Latent fixes check — dovetails" and "Latent fixes check — box joints", are left in place (no
cleanup on dev).

| # | Check | Result |
|---|---|---|
| 1 | fu 506, dovetails: the drawer dovetailed; Side left (17-1/2") carries a 1/4" hole at 16.3 and a 1/2" dado at 15.8, both clear of the zone; no notes. Properties Length set to 17: the hole and dado are stored unchanged, and the Dovetails section shows `A hole reaches the dovetails at the length max end.` and `A cut reaches the dovetails at the length max end.`, styled as the existing kept-overlap notes | PASS |
| 2 | fu 506, box joints: the drawer box-jointed; Side left (17") with a 1/4" hole at 15.8; no notes. Length set to 16-1/4": both finger sets still read, the hole is kept, and the Cuts section shows `A hole reaches the box joints at the length max end.`; the joint's own 8 finger cuts are not noted | PASS |
| 2a | fu 509, live: a board under the box-jointed Side left, then `boxJointCorners(['Side left', board])`: `Side left would be box-jointed on two different edges — that isn't supported yet.`, and the document is unchanged (the same object) | PASS |
| 3 | fu 671, Hardware panel (narrowed subscription): Side left shows its typed `Pull` and the read-only link line `Screw — 2 per hole × 1 hole = 2 (row: …)`. Front (link-free) shows `Pull` and no link line; its count edited to 3 through the field is stored. With Front's panel open, a linked row added: the link line appears (`Screw — 1 per hole × 2 holes = 2`); an undo that removes the link: the line goes | PASS |
| 4 | fu 671, Plans hardware table (shared CSS): rows `Screw · 2 · Side left: 2 (2 from holes)` and `Pull · 4 · Front: 3; Side left: 1`. Computed styles equal the old rules: table `border-collapse: collapse` and tabular nums; td padding `3px 12px 3px 0`, top, 1px rule; th left, 600, 2px rule; the Count header and total cells right-aligned, the total 600; Used by in `--ink-dim` | PASS |

No console errors (tracking started at check 3).

## By eye, the user's call

- **Plans table print.** A print preview of the Plans sheet (still owed from hardware links as well); the box-joints test project's
  sheet has the table. PASS 2026-11-29 (the Plans walk): covered by hardware links' print of the same table CSS (`Hardware links check`, "Table prints fine, legible").
- **The Side left hole's own fault note** (`check: hole 1 sits where a cut has removed the wood`), shown after the box-joint resize,
  is correct (the hole now sits in a finger notch; KEPT, inv 50) and pre-existing behaviour.
