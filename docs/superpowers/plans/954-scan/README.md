# fu 954 / 955 / 961 measurement spike (2026-12-06)

Trees are `git archive 7e92982b` copies outside the repo (`node_modules` symlinked), each with the 953 probe
(`../953-scan/probe.test.ts.txt` as `src/document/zzprobe3.test.ts`, run by `../953-scan/scan.sh` with `S=` repointed) and
`probe961.test.ts.txt` as `src/document/zzprobe961.test.ts` (run by `scan961.sh`).

- `probe961.test.ts.txt`: the 953 probe plus `PROBE_MIX=R1,R2` — the first pair (`PROBE_TWO`) at Rows R1, the other at R2, then
  Loose tenon again on Rows Auto over every part (Again's `rowsFor` keeps each joint's stored rows, so one action mixes typed 2
  and single-row joints: the only way fu 961's gate is reached). Records `j2` (after two actions), `j`, `re` (Again's count),
  widths.
- `scan961.sh`: six runs, partial-link legs (`p…`) and linked/turned/quarter legs (`l…`), orders 2,1 / 1,2.
- `cmp4.py A B [n] [--one]`: `cmp3.py` plus width flags (`same j, NARROWER` / `wider` from the least `fbL`/`sdL`) and, for a
  one-action run (`--one`, where `sk` is real), `JOINED-ALL-TODAY-CHANGED`.

Reached checks: each variant appended a line per hit to `$SPIKE_HITS`. 954-as-named 16,536 hits in the linked-corner tests; 955
2 there; 961 0 on fully linked legs, 188 (2,1 front/back first) and 520 (1,2 sides first) on partial links.

## Results (production `7e92982b` → variant; 43,904 + 7,840 layouts; every run 0 fewer, 0 narrower, 0 planned → refused, 0 bad)

| run | 954 named | 954 found (max start) | 955 conditional | 961 | 954 found + 955 |
|---|---|---|---|---|---|
| four | equal | 288 wider | equal | equal | 288 wider |
| fb | equal | 672 wider | equal | equal | 672 wider |
| sides | equal | 424 wider | equal | equal | 424 wider |
| again, sidesr1, defs, defsr1 | equal | equal | equal | equal | equal |
| part | equal | 56 wider | 31 more | equal | 56 wider, 31 more |
| mixed | equal | 128 wider | equal | equal | 128 wider |
| mix p12fb, p21sd | equal | equal | 21 Again re-lays more (same j, widths) | equal | as 955 |
| other mix | equal | equal | equal | equal | equal |

Against master `50a368e5` (narrower at equal joints): four 208 → 64, fb 734 → 238, mixed 414 → 350, part 126 → 98.
Production against master reproduces fu 954's order (recorded 224 / 426 / 154; measured 208 / 414 / 126: fu 954 was counted
at an earlier fix round).

961 traced: every set whose typed-2 gate the variant opens then fails (iii)'s Shape-mate clearance (`mate-hit`), so the set
fails as before.

## Branch tip (`linked-set-width` archived at `d107ccf6`, 2026-12-06; no source changed after it through the merge `ba550313`)

Every one of the 15 runs (51,744 layouts, probes with the per-rail `rc` field) is BYTE-IDENTICAL to the spike's `t-combo` (954
found + 955). Against production with `rc`: 0 `same j, DIFFERENT RAILS` anywhere, so every widened layout joins the same joints on
the same rails. The mortise geometry of a `1,2 fb` and a `2,1 sides` mixed-rows row (`frontLegsPairs` 2-5/16"|4", ids aside) is
identical to production's.
