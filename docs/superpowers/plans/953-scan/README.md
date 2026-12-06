# fu 952 / 953 scan harness (2026-12-06)

The probe is fu 951's `zzprobe3.test.ts` (from that round's scratchpad), plus three changes:
- `PROBE_ROWS` (`1`, `auto`, default typed 2);
- `PROBE_MODE=defs` (`defsDoc`: one rail pair a definition placed twice — translate, turn 0, or turned, turn 180 — with the other pair plain or one Shape; legs unlinked, linked, turned, quarter; rails 3, 4, 6, 8, 9 by 1 and 1-1/2; T 1/4 and Auto);
- a `dbl` field (`LoosePlan.doubled`). The baseline trees ran WITHOUT `dbl`; only the Rows Auto comparison used it.

## Running it

Run from a `git archive <rev>` copy outside the repo, with `node_modules` symlinked and the probe at `src/document/zzprobe3.test.ts`:

    scan.sh <tree>   # four, fb, sides (gap widths), again, sidesr1 (Rows 1), defs, part, defsr1, mixed

Compare two trees with `cmp3.py A.jsonl B.jsonl [n]`. It counts equal, more, fewer, planned->refused, refused->planned and bad rows (faulted, or with strays). `cmp.py` is fu 951's original comparer.

Trees: master before fu 951 `50a368e5`; production `cc8f1208`; the branch; `t-wide` (the branch with `readmit` widened to the too-shallow branch and `shopStagger`'s tilted/0 return, mutation M2+M2b).

## Results

**FINAL (after the final review's fixes, `ab01d042`):** the branch against production. Every run is equal except sides-first (gap widths), which has **176 more**: the 80 gap rows are now master's 4 + 2, and 96 more 9"-front rows join where master had 4.
- Typed-2 Again: equal. The 6 "more" rows below are gone, because a tie keeps production's plan.
- Rows Auto then Again (4,320): equal.
- Typed 2 then Again on Auto, the reverse flow (4,320): equal. Before the tie rule it had **24 fewer**: quarter-turned legs, 4 → 2.
- Dominos 5x30 and 10x50, sides first (2,400 each): equal.

Against production overall: 0 fewer, 0 planned → refused, 0 faults, 0 strays, 0 throws, on 57,344 layouts. Against master: 0 fewer, except fu 958's pre-existing 272 defs refusals, which are unchanged.

### Before the final review (`8f07d6c5`), for the record

Rows per run: four 4320, fb 4320, sides 7056, again 4320, sidesr1 7056, defs 3200, part 1792, defsr1 3200, mixed 8640.

| run | master → production | production → branch | master → branch |
|---|---|---|---|
| four | 1776 more | equal | 1776 more |
| fb | 1610 more | equal | 1610 more |
| sides (sides first, gap widths) | 3712 more, **80 fewer** (fu 953's 10 gap layouts × 8) | **176 more** (the 80 gap rows now master's 4 + 2; 96 more at 9" fronts where master had 4), 0 fewer | 3808 more, 0 fewer |
| again | 1794 more | 6 more (quarter-turned 3"/5"/8": 2 → 7) | 1800 more |
| sidesr1 (Rows 1) | equal | equal | equal |
| defs | 448 more, **272 planned → refused** (fu 958) | equal | as production |
| part | 1096 more | equal | 1096 more |
| defsr1 (Rows 1) | equal | equal | equal |
| mixed | 4523 more | equal | 4523 more |

Every branch row has 0 faults and 0 strays. Against production, 0 rows plan fewer joints and 0 go from planned to refused.

**Widened `readmit` (t-wide, mutation M2+M2b): byte-equal to the branch** on the four, sides, defs and mixed runs. The restriction to the met joint alone cannot be told apart by any scanned layout or any test. It is kept on the spec's reasoning: those causes are not the blamer alone.

**fu 952's clause** (6" defs scan, production vs the clause dropped): 16 rows more (translated copy, 4 → 8) and 16 rows planned → refused (turned copy, 4 → 0). The clause stays.

**Superseded (fu 958, 2026-12-06):** those 16 planned → refused rows were step 9's order bug: a turned copy's identical mortises, listed end-reversed. With `oneTargetPerGroup` matching in any order, dropping the clause plans more (80 `defs` layouts) and never fewer, so it was dropped (merge `af1e4e25`).

**Rows Auto, four** (the `dbl` probe, 4,320 rows, 944 of which re-admit an Auto-doubled joint): production, the branch, and the branch withdrawing ONLY the re-admitted joint's OWN retry key are byte-equal (joints and doubled). The blamer's keys and the Shape-target keys that the withdrawn skip pushed were not measured.

**Probe additions after the final review:** `PROBE_DOMINO=<size>` (every joint a Domino) and `PROBE_AGAIN_ROWS` (Again's Rows, for the reverse flow). A Domino run with a throw on any re-admission involving a Domino (40,320 layouts) never fired.

