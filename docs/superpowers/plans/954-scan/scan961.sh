#!/bin/bash
# usage: scan961.sh <tree> ; mixed-rows Again runs (fu 961), writes $S/<tree>-mix<run>.jsonl
S=${S:?set S to the scratchpad holding the trees}
T=$1
run() { (cd $S/$T && env $2 PROBE_OUT=$S/$T-mix$1.jsonl timeout 3000 npx vitest run src/document/zzprobe961.test.ts -t probe > $S/$T-mix$1.log 2>&1); }
P="PROBE_MODE=mixed PROBE_LEGS=unlinked PROBE_GS=frontLegs,sideLegs,diagLegs,threeLegs,frontLegsPairs,twoLegShapes,twoLegShapesX PROBE_WS=2.3125,3,4,5,6,8,9"
L="PROBE_MODE=mixed PROBE_LEGS=linked,turned,quarter PROBE_GS=none,pairs PROBE_WS=2.3125,3,4,5,6,8,9"
run p21fb "$P PROBE_MIX=2,1 PROBE_TWO=fb" &
run p12sd "$P PROBE_MIX=1,2 PROBE_TWO=sides" &
run p12fb "$P PROBE_MIX=1,2 PROBE_TWO=fb" &
wait
run p21sd "$P PROBE_MIX=2,1 PROBE_TWO=sides" &
run l21fb "$L PROBE_MIX=2,1 PROBE_TWO=fb" &
run l12sd "$L PROBE_MIX=1,2 PROBE_TWO=sides" &
wait
echo done > $S/$T.mixdone
