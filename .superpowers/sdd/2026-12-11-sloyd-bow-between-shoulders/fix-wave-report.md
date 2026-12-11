# fu 417 final-review fix wave report

CLAUDE.md: before 60399 bytes, after 60391 bytes (limit held).

## 1. MAX-measured `short` bench line (critical)
- `curveText.ts` `case 'short'` now prints `bow.from ?? 'min'`; min-measured output is byte-identical.
- Tests (curveText.test.ts): `a MAX-measured short Bow reads from the max end`. Imperial: `Bow the width min side 1/2" over 18" from the length max end (radius 81-1/4")`; metric: `Bow the width min side 13 mm over 457 mm from the length max end (radius 2064 mm)`; the min-measured twin pinned unchanged.
- RED: received `...from the length min end`. GREEN after the fix.
- The Curves row's `short` note ("Spans 18" of this 19" length — change the Rise to refit it.") names no end: no change needed.

## 2. R9 `across` only when the extent passes a shoulder
- `bowPlace`: `across` needs `run.shouldered && (lo < run.lo - CURVE_EPS || hi > run.hi + CURVE_EPS)`, else `short`/`edge`.
- Tests: curveText (start-0 [0,10] on a rail with a max shoulder only: `Bow the width min side 1/2" over 10" from the length min end (radius 25-1/4")`, metric `... 13 mm over 254 mm ...`); curves.writers (short, and its Rise edit refits to span 18; whole-edge Bow on a both-end tenoned rail is still `across`); Curves.test.tsx (the row shows `Spans 10" of this 19" length — change the Rise to refit it.` and never "past the shoulders").
- RED: bench line read "across the shoulders". Mutation (restore `if (run.shouldered) return 'across'`): 2 tests fail (writers + curveText). Restored.
- `bowOnRun` unchanged. inv 53 full text updated (`across`/`short` definitions).

## 3. R10 Radius edit keeps a corner's place
- `cornerOnRun`: after the literal check, unchanged flags (uFrom, vFrom, through) return `cornerCurve(f)` for every place (was: only `shoulder`).
- Tests (writers): no-start corner on a tenoned end keeps no `start` after a Radius edit; Corner select still moves it to the shoulder (`start {length, 1}`); a literal corner's Radius edit keeps start.
- RED: `expected { dim: 'length', at: 1 } to be undefined`. Mutation = the pre-fix code (that RED). GREEN now.

## 4. R11 pinned
- Test: rail tenoned at BOTH ends, `defaultCornersOnRun` gives four corners all with a `start`; `curveLines` gives 4 lines, none "Round all four". Mutation (drop `!x.f.start` from the collapse filter, curveText.ts line 253): the test fails; restored.
- inv 53 full text: "A corner with a `start` never collapses (R11)". Recorded in docs/history.md fu 417 entry as Claude's call (also R9/R10 applied).

## 5. CLAUDE.md inv 53 condensed line
- Both PROHIBITIONs of inv 53's new full text carried verbatim:
  `**PROHIBITION: `curves.ts` never imports `shoulders.ts` or `curvePlace.ts`**` and `**PROHIBITION: never store a shoulder or a "between the shoulders" marker, and never widen `worldOf` to a `start`-bearing curve.**`
- R9/R10/R11 added in a few words. To stay under 60399 I tightened wording across inv 53's line (no rule or PROHIBITION dropped) and dropped two phrases: "the model-facing readers stay strict" (the `worldOf` PROHIBITION says it) and "every run-aware writer and reader of place lives in `curvePlace.ts`" (kept in full in invariants.md and module-map.md). Concern: the second is a non-PROHIBITION rule now only in the full text.

## 6. Bow preset detail
- Curves.tsx: preset detail is `The width min side bowed between the shoulders` when `bowPlace` of the preset's result is `shoulders`; otherwise `The whole width min side bowed` (byte-identical).
- Tests: tenoned rail shows the new text; plain rail keeps the old.

## 7. shoulders.ts JSDoc
- Source (b) now says it is edge-blind on purpose: bowing into a tenon would fault it. Also in inv 53 full text.

## 8. Tests
- q1: real hole-fault wording: `hole 1 runs into the bow` for a hole (inset 0) meeting a shifted Bow [1,18] (kept the deriveCurveKind assert).
- q2: n3 test now uses `span: 18.8 + 1e-12` (asserted not to sum exactly to 18.9), min- and max-measured; mutation `hi === run.hi` in `bowPlace` fails it; restored.
- r1 `cases === 18`; r2 debug string removed (`'no joinery site for the rail'`); r3 `measured` `toBe(0)`; r4 free end `endShoulder` is null for one-end rails.

## Also
- docs/module-map.md: `bowPlace` line notes R9.

## Verification
See the final reply for the full-suite and build results.

Full `npm test`: 18823 passed, 3 todo, 1 failed: `viewport/dovetailsPerf.test.ts` at 41.07 ms vs a 41 ms bound (timing-guard flake under the full run; re-run alone passes 2/2). `npm run build` clean.
