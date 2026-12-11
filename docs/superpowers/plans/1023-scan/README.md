# fu 1023 scans (2026-12-11)

Trees: `git archive` copies of `a7a76c77` (`head`: mortises' curve and profile term OPEN, `featureMeetsBox`) and of the fix
(`new`), `node_modules` symlinked, `probe1023.test.ts.txt` (run 3's form) at `src/document/zzprobe1023.test.ts`, run with
`PROBE_OUT=<file>.jsonl npx vitest run src/document/zzprobe1023.test.ts` in each. Rows are compared by key (a fit row's random
tenon id stripped); a plan refused in one tree has no fit rows there.

Legs: `linkedTableDocument(false)` (four 1-1/2" square legs), every leg carrying the same features. Pairs: front, side. Per pair:

- Add apron, tenons: tenon 1/4, 5/16, 3/8; length 1/2, 1, 1-1/16 … 1-3/8 (floors landing exactly at each profile's or notch's
  depth); offset 0, 1/8, 1/4; haunched or not; set-back 0, ±1/4, 3/8, ±1/2, 5/8. Each plan's apron alone: Mortise to fit per tenon.
- Add apron, loose: shop-made square or round, Domino 5x30, 6x40, 8x40; the same set-backs. Each: Loose tenon the joints on the
  bare apron, depth Auto or 1 … 1-5/16", Rows Auto or 1.

Per layout: the refusal, or the mortise table, every mortise's faults and the recognised mortise and loose joints.

| run | features | layouts | plans | result |
|---|---|---|---|---|
| 1, 2 | roundover, chamfer, cove (fillet 0), 1/8–3/8", one or all four arrises | 83,040; 265,840 | 37,140; 67,572 | no difference |
| 3 | roundover, cove, ogee with fillet 1/16 or 1/8; bead; thumbnail (depth 1/16–3/16); straight-edged notches through either section, either side, 3/16–1/2" deep | 730,950 | 193,015 | see below |

Runs 1–2 never reached the case: a fillet-free roundover, chamfer or cove meets a plane parallel to the floor only at a point.

Run 3 against the first fix (a closed outline test on the box shrunk in plane): 54 haunched Add apron plans on thumbnailed legs
were REFUSED. The far thumbnail's arc leaves the face tangentially at the mortise's mouth corner, and `segArcHits` turned the
~1e-16 near-tangency into a hit. Hence the final form: the open, stretch-based test on the box grown along the face axis
(`featureFloorMeetsBox`; pinned in `mortises.curveTangency.test.ts`).

Run 3 against the final form: 193,015 plans in both trees, none changed; no plan refused, no refusal planned. 434 refusals
(notches 360, filleted coves/ogees/roundovers and beads 74) differ ONLY in the leg named: both legs' mortises fault, and the new
term also catches one floor lying exactly on a notch's or a fillet's flat, so the other leg is named first. That is the reach:
the fixed case occurs, and only where the plan was already refused.
