# Final-review fixes (cam-floor-window)
1. DONE. holeText.ts squareDowelLine now uses depthText. Pin: holeText.mitreFace.test.ts (2.5" frame, 9/16" -> "14.3 mm deep" metric, imperial unchanged line guard). Mutation: reverting to formatLength fails it. Grep: remaining formatLength( in holeText.ts are positions/pitch (lines 94,124,230,278,289), featureKeys.ts positions/thickness, apronText.ts tenon sizes/dowel total (legDepth+apronDepth, a tenon/dowel depth in apron fit text, not a hole-row depth; left, flag for owner), none else are hole depths.
2. DONE. Spec header now APPROVED/built.
3. DONE. curvesWatertight.test.ts: every holeRims segment of every paired hole (cam and bolt) for hafele(mm(19)), hafele(0.75), hafele(0.75, mm(10.5)) is EXACTLY a mesh edge (no splitting; exact Float32 keys). Mutations: camGrooveRims dipping [Q1,Q2] -> [Q1,P1], and touching bolt closedSegs vs openSegs: both fail 2 of 3.
4. DONE. holesPerf.test.ts: four dipping pairs + crossing dado (offset 0.8, width 0.3), asserts faulted, dipping, some hole out of stock; bound 100 ms (measured 12.7 ms). Mutations: bound 1 fails; dado moved away fails precondition.
5. FOLDED. camBolt `plain` requires head undefined, so cam rows carry no head; holeSizeText output identical in metric (and imperial already used it).
6. DONE comment in diagram.ts. 7. DONE camBolt.ts wording. 8. DONE section.test.ts comment placed at the groove pin (~line 1018; ~207 was the counterbore test).
Suite: 18706 total (18702 pass, 3 todo, 1 fail) first run; failure was holesPerf shelf-pin 40 ms guard under load; re-run alone: holesPerf, curvesPerf passed (46 tests). dovetailsPerf not matched by path (file location differs). Build: clean.
CLAUDE.md count 18698 -> 18706 (stated 18694 earlier was already 18698).
