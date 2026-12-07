# fu 968 scans (2026-12-07)

Trees: `git archive` copies of production `f8845666` (`prod`), the spec's throwaway rule (`rule`: a kept job's mortise holds when the job
has a recognised pair of its own, or the mortise is no recognised pair's half: `ownPairs.has(key) || !pairHalves.has(g)`), the rule without the lone-half clause (`m3`) and the branch tip (`tip`), `node_modules` symlinked,
`probe968.test.ts.txt` at `src/document/zzprobe968.test.ts` (fu 954's `probe961` plus `same`: the stored table unchanged by Again;
the `rule`/`m3`/`tip` copies also record `stable` (a second Again changes nothing) and `dif` (which mortise fields moved)).
`scan968.sh` runs 13 runs on two trees side by side (edit its `for T in …`); `cmp968.py A.jsonl B.jsonl [n]` classes each layout.

| class (production → tip, 23,460 layouts) | layouts |
|---|---|
| equal | 18,298 |
| Again re-makes joints it kept, the table unchanged | 3,691 |
| a table production re-laid is now kept | 678 |
| more joints after Again | 355 (223 also re-lay the table) |
| the same joints, a kept table now re-laid | 438 |
| fewer joints, planned → refused, throws, faults, strays | 0 |

The tip is byte-identical to `m3` on every run, and `m3` to `rule` (fields `stable`/`dif` aside). A second Again changes nothing
but 25 layouts (`again`, quarter legs), which climb 3 → 3 (re-laid) → 4 or 5 joints, then stay (iterated six times).

Lone halves (`src/document/zzprobelone.test.ts`, not kept; 7,168 layouts: each recognised joint's half on one side deleted, Again
at Rows 2 and Auto): production = `rule` everywhere; `m3` = tip better in 24 (quarter legs, linked rails, Rows Auto: 0 → 2 joints,
4 strays → 0), worse in none. Pinned: `looseTenons.linkedCornerStagger.test.ts`, `fu 968: lone halves through linked legs`.
