#!/bin/bash
S=/tmp/claude-1000/s/162060307087/scratchpad
$S/scan.sh t-fix2
mkdir -p $S/t-fix2n && cp -a $S/t-fix2/. $S/t-fix2n/ && cp $S/zzprobe3.test.ts $S/t-fix2n/src/document/
mkdir -p $S/t-prodn && [ -d $S/t-prodn/src ] || (cd /home/alec/docker/sloyd && git archive cc8f1208 | tar -x -C $S/t-prodn && ln -sf /home/alec/docker/sloyd/node_modules $S/t-prodn/node_modules)
cp $S/zzprobe3.test.ts $S/t-prodn/src/document/
r() { (cd $S/$1 && env $3 PROBE_OUT=$S/$1-$2.jsonl timeout 3000 npx vitest run src/document/zzprobe3.test.ts -t probe > /dev/null 2>&1); }
r t-fix2n agauto "PROBE_ROWS=auto PROBE_AGAIN=1 PROBE_MODE=four" & r t-fix2n agrev "PROBE_ROWS=2 PROBE_AGAIN=1 PROBE_AGAIN_ROWS=auto PROBE_MODE=four" & wait
for D in 5x30 10x50; do r t-prodn dom$D "PROBE_DOMINO=$D PROBE_MODE=four PROBE_TWO=sides PROBE_WS=2.3125,3,5,7,9" & r t-fix2n dom$D "PROBE_DOMINO=$D PROBE_MODE=four PROBE_TWO=sides PROBE_WS=2.3125,3,5,7,9" & wait; done
echo done > $S/scan3.done
