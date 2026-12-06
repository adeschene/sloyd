#!/bin/bash
# usage: scan.sh <tree-dir-name> ; writes $S/<tree>-<run>.jsonl
S=/tmp/claude-1000/s/162060307087/scratchpad
T=$1
run() { (cd $S/$T && env $2 PROBE_OUT=$S/$T-$1.jsonl timeout 3000 npx vitest run src/document/zzprobe3.test.ts -t probe > $S/$T-$1.log 2>&1); }
run four "PROBE_MODE=four" &
run fb "PROBE_MODE=four PROBE_TWO=fb" &
run sides "PROBE_MODE=four PROBE_TWO=sides PROBE_WS=2.3125,2.5,3,5,7,8,9" &
wait
run again "PROBE_MODE=four PROBE_AGAIN=1" &
run sidesr1 "PROBE_MODE=four PROBE_TWO=sides PROBE_WS=2.3125,2.5,3,5,7,8,9 PROBE_ROWS=1" &
run defs "PROBE_MODE=defs" &
wait
run part "PROBE_MODE=mixed PROBE_LEGS=unlinked PROBE_GS=frontLegs,sideLegs,diagLegs,threeLegs,frontLegsPairs,twoLegShapes,twoLegShapesX PROBE_WS=2.3125,3,4,5,6,8,9,12" &
run defsr1 "PROBE_MODE=defs PROBE_ROWS=1" &
run mixed "PROBE_MODE=mixed PROBE_WS=2.25,2.3125,2.5,3,3.5,4,5,6,7,9,10,12" &
wait
echo done > $S/$T.done
