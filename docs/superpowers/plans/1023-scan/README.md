# fu 1023 scan (2026-12-11)

Trees: `git archive` copies of `a7a76c77` (`head`: mortises' curve and profile term OPEN, `featureMeetsBox`) and the same with the
fix (`new`: `featureFloorMeetsBox`, closed on the face axis, open in plane), `node_modules` symlinked, `probe1023.test.ts.txt` at
`src/document/zzprobe1023.test.ts`, run with `PROBE_OUT=<file>.jsonl npx vitest run src/document/zzprobe1023.test.ts` in each.
Fit rows are compared with the random tenon id stripped from the key.

Legs: `linkedTableDocument(false)` (four 1-1/2" square legs), every leg carrying the same profiles: none, or a roundover, chamfer
or cove of 1/8, 3/16, 1/4, 5/16 or 3/8" on all four arrises or on one (76 variants). Pairs: front, side. Per pair:

- Add apron, tenons: tenon 1/4, 5/16, 3/8; length 1/2, 1, 1-1/16 … 1-3/8 (floors exactly at each profile's depth); offset 0, 1/8,
  1/4; haunched or not; set-back 0, ±1/4, 3/8, ±1/2, 5/8. Each plan's apron alone (no leg mortises): Mortise to fit per tenon.
- Add apron, loose: shop-made square or round, Domino 5x30, 6x40, 8x40; the same set-backs. Each: Loose tenon the joints on the
  bare apron (its mortises removed), depth Auto or 1 … 1-5/16", Rows Auto or 1.

Per layout: the refusal, or the mortise table, every mortise's faults and the recognised mortise and loose joints.

| | layouts | differences | planned | faulted (either tree) |
|---|---|---|---|---|
| run 1 (narrow) | 83,040 | 0 | 37,140 | 0 |
| run 2 (widened) | 265,840 | 0 | 67,572 | 0 |

Reach: in run 2, 1,152 planned mortises had a floor exactly at a profile's depth with their across span inside the profile's
band. A round-over, chamfer or cove's waste meets that plane only at a point on the outside face, so none is a floor tangency;
a stopped profile's run-out or a curve is refused by the planners (`… is shaped where they meet`).
