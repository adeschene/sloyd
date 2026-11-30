# Browser verification — the owed copy review (fu 887, 882, 879, 874, 875, 659), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 3/3 PASS** (the three strings a panel shows). Built on `master` as `c5f459b7`, NOT deployed.
The user's ruling: "use your suggestions" (887 and 875 approved as written; 882, 879, 874 and 659 (a) reworded; 659 (b) kept).
Gates: `npm run build` exit 0; `npm test` 503 files, 16361 passed, 2 todo (one timing guard, `curvesPerf.test.ts`' bead, failed under the
full run's load and passed re-run alone: 449/449).

Dev server (`vite --port 5199 --strictPort`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome. No paid
call; production is not touched. **Project (dev profile, left in place):** `Copy review check 2026-11-30`, made with + New project, its
document loaded through the app's own store (`replaceDocument`): the hangs fixtures, `Two arches` (30" side, two arches, tails at length
max), `Dadoed` (30" with a dado at 28"), and the Z-shaped front (`Z front`, `Z side left`, `Z side right`).

| # | Check | Result |
|---|---|---|
| 1 | `Two arches`: Length 27 1/2" in Properties brings both arches into the dovetails; the Dovetails section shows ONE count line (fu 659 (a)) | **PASS**: `Two curves reach the dovetails at the length max end.`, one line. |
| 2 | `Dadoed`: Length 27"; the Cuts section's note says `part` (fu 874) | **PASS**: `This cut no longer fits the part and removes nothing. It comes back if the part grows back to fit it.` |
| 3 | The Z parts, Joint `Lipped`, Dovetail the corners: the refusal (fu 882) | **PASS**: `Z front's lipped corners must both lap the same face of it; here one corner laps its front face and the other its back.` No console errors. |

Not shown by any panel, so checked by tests only: the hangs clauses (fu 879; `checkDesign` reaches the user only through Generate's
feedback to the model: `designCheck.test.ts`, `dowelJoints.test.ts` pin the sentences); 887's four sentences and 875's are unchanged.
