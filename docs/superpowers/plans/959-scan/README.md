# fu 959 scans (2026-12-07)

Trees: `git archive` copies of production `ba550313`, master `50a368e5` and the branch's working tree, `node_modules` symlinked,
the probe `../954-scan/probe961.test.ts.txt` at `src/document/zzprobe3.test.ts`. `scan.sh <tree>` (with `S=` the scan directory)
runs the nine standard runs; compare with `../953-scan/cmp3.py A.jsonl B.jsonl`. Extra runs on both production and the branch:
`PROBE_MODE=defs` with `PROBE_ROWS=auto`, `PROBE_DOMINO=5x30` and `PROBE_AGAIN=1`.

| run | production → branch | master → branch |
|---|---|---|
| four, fb, sides, again, part, mixed | equal | 0 fewer (as production) |
| sidesr1 | equal | equal |
| defs (Rows 2, 3,200) | 204 refused → planned | 368 refused → planned, 800 more, 0 fewer |
| defsr1 (Rows 1, 3,200) | 288 refused → planned | 1,600 refused → planned |
| defs, Rows Auto | 344 refused → planned | not run |
| defs, Domino 5×30 | 176 refused → planned (176 refuse in both) | not run |
| defs, then Again on every part | 204 refused → planned; 7 rows Again refused → Again plans 0 joints (same document) | not run |

0 planned → refused, 0 faults, 0 strays, 0 throws in every branch row.
