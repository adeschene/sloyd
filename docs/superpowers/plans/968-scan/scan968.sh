#!/bin/bash
# usage: scan968.sh ; each run on prod and rule side by side, writes $S/<tree>-<run>.jsonl
S=/tmp/claude-1000/s/781221474418/scratchpad/968scan
run() { for T in prod rule; do (cd $S/$T && env $2 PROBE_OUT=$S/$T-$1.jsonl timeout 5000 npx vitest run src/document/zzprobe968.test.ts -t probe > $S/$T-$1.log 2>&1) & done; wait; echo "$1 $(date +%T)" >> $S/progress; }
P="PROBE_MODE=mixed PROBE_LEGS=unlinked PROBE_GS=frontLegs,sideLegs,diagLegs,threeLegs,frontLegsPairs,twoLegShapes,twoLegShapesX PROBE_WS=2.3125,3,4,5,6,8,9"
L="PROBE_MODE=mixed PROBE_LEGS=linked,turned,quarter PROBE_GS=none,pairs PROBE_WS=2.3125,3,4,5,6,8,9"
run again "PROBE_MODE=four PROBE_AGAIN=1"
run againpart "$P PROBE_AGAIN=1"
run againl "$L PROBE_AGAIN=1"
run againpartauto "$P PROBE_AGAIN=1 PROBE_ROWS=auto"
run againlauto "$L PROBE_AGAIN=1 PROBE_ROWS=auto"
run againpartr1 "$P PROBE_AGAIN=1 PROBE_ROWS=1"
run againdefs "PROBE_MODE=defs PROBE_AGAIN=1"
run againdefsauto "PROBE_MODE=defs PROBE_AGAIN=1 PROBE_ROWS=auto"
run againldom "$L PROBE_AGAIN=1 PROBE_DOMINO=5x30"
run mixp21fb "$P PROBE_MIX=2,1 PROBE_TWO=fb"
run mixp12sd "$P PROBE_MIX=1,2 PROBE_TWO=sides"
run mixl21fb "$L PROBE_MIX=2,1 PROBE_TWO=fb"
run mixl12sd "$L PROBE_MIX=1,2 PROBE_TWO=sides"
echo done >> $S/progress
