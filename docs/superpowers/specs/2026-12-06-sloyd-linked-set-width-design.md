# Linked-set width: start from the widest member, offset a set that fails only test (iii) (fu 954, 955, 961)

Date 2026-12-06. Short design (a small change). The user picked approach 1 ("measure each remedy, keep only what never does
worse") and "use your best judgement"; every call below is Claude's under that, marked.

## Intent

Fu 951's one-width-per-linked-set step (`setWidth`, `looseTenonPlan.ts`) is conservative in three recorded ways. The goal is
to remove what costs joints or tenon width WITHOUT doing worse anywhere: never fewer joints, never a narrower tenon at an equal
joint count, never a planned layout refused, 0 faults, strays or off-grid starts.

Non-goals: fu 959 (definition copies, latent), any change to step 7, the face rule's direction, or `shopStagger`.
Anti-goal: a plan that is "better on average" but loses joints anywhere the scans see.

## What was measured (spike, `docs/superpowers/plans/954-scan/`)

Production `7e92982b` against variants, each a `git archive` copy: the 953 harness's nine runs (43,904 layouts) plus a new
mixed-rows Again probe (`PROBE_MIX`, 7,840 layouts: two actions at different Rows, then Again on Auto, the only way one action
mixes typed 2 and single-row joints). A comparer flags width changes (`cmp4.py`). Each variant's change was shown REACHED
(hit counters) before its clean scan was trusted.

| Variant | Change | vs production |
|---|---|---|
| 954 as named | test (ii) skips a planned square blocker step 7's shortening would clear | **byte-equal everywhere** (16.5k hits in tests) |
| 954 as found | the nominal `W'` starts at the set's LARGEST Auto `W`, not its smallest | 1,568 layouts wider at the same joint count; 0 fewer, 0 narrower |
| 955 | a set no width passes is offset at the widest width passing (i) and (ii), when only (iii) failed; still centred when (i) or (ii) fails | 31 more (4–5 → 7, `frontLegsPairs`); 21 mixed-rows Agains re-lay more joints, same result; 0 fewer |
| 961 | test (iii)'s typed-2 gate replaced by fu 949's gates | **byte-equal everywhere** (reached 188/520 times; every opened case then fails (iii)'s Shape-mate clearance) |
| 954 found + 955 | both | the sum of the two, no interaction; 0 fewer, 0 narrower, 0 bad |

**954's real cause** (traced on its own example, 2-5/16"|5"|7" on linked legs): no test fails at all. The search starts at the
set's SMALLEST member width (the fronts' 1-13/16"), and `at`'s parity rule puts the 2" sides one step under it, 1-3/4". Starting
at the largest member width (2"), the first trial is "nobody narrows", which passes: sides at master's 2". Against master the
narrower-at-equal-joints counts fall from 208 to 64 (four-rail), 734 to 238 (front/back first), 414 to 350 (mixed), 126 to 98
(partial-link); those left are sets whose offset really needs the narrowing.

## Ruling: rule A and fu 951's narrowing (Claude's call, APPROVED by the user 2026-12-06: "the rule A call is fine, go ahead")

Rule A ("a layout that joins every joint today plans byte for byte as before") is cited by fu 961 for `setWidth`. Item 1 below
CHANGES 280 one-action layouts that join every joint today (96 four-rail, 56 partial-link, 128 mixed; the two-action runs do not
record skips, so the true count is higher: 1,568 widened in all). Every change is the same tenons at a WIDER width, the same joints
on the same rails (checked per rail: see below), fault-free, on the grid. The call: rule A guards a joining layout against a NEW
tier changing it; it does not freeze fu 951's own over-narrowing, which fu 954 records as a defect. Widening moves these layouts
TOWARD master's widths (the 954 example back to master's 2"). The 48 sides-first rows the comparer shows "wider than master" are a
rail swap fu 951 made, not this change (traced on `linked 3|2-5/16|7`: master joins the 2-5/16" back rail at 1-13/16", production
and the change the 3" front instead, production at 1-3/4", the change at 2", that rail's own Auto width).

Mixed-rows Again (the 21 rows item 2 changes): mortise geometry dumped, production against the change, on a `1,2 fb` and a
`2,1 sides` row: identical but for ids (Again re-makes those joints in the same places instead of keeping them).

## Approaches (for the record)

1. **Measure each named remedy; keep only those that never do worse** (picked). Cheap, and it found that two of the three named
   remedies were not the cause.
2. Replace `setWidth`'s prediction with trial planning (run steps 7–8 per candidate): not needed — nothing left open calls for it.
3. 961 alone: measured to change nothing.

## The design

1. **`setWidth` starts at `W0 = max(own)`** (one line). The loop, `at`, the parity rule, the `2T` floor and the skip of a
   repeated width key are unchanged. *Why:* fu 954 as found. *Cost:* none measured.
2. **A failed set's fallback** (Claude's call: the conditional form, not fu 955's plain drop, which is already known to break
   rounds 2 and 4). While searching, remember the widths of the FIRST (widest) nominal at which (i) and (ii) pass and only (iii)
   fails; when no nominal passes all three, return those widths (the face rule then offsets the set) instead of null. A set that
   never passes (ii) or (i) stays CENTRED as today. *Why:* (ii) is the clause guarding the union's other mortises, the failure
   rounds 2 and 4 pinned; (iii) only predicts tier 1 inside unshared parts, and step 7 still decides there. *Cost:* the set's
   (iii) prediction is ignored in those 31 layouts (measured 0 fewer). The joints it gains are NARROWER (front legs and rail pairs linked, legs
   otherwise plain: 4 joints at 1-13/16" or 2" become 7 at 13/16"–1-3/4", the width the offset needs); a narrower tenon at a
   HIGHER joint count is within the pass bar (only narrower at an EQUAL count is refused).
3. **961: closed as measured, no code** (Claude's call: a change that alters no measured outcome adds code without value). Its
   JSDoc in `setWidth` (iii) gets one sentence saying the typed-2 gate is not binding and why.
4. **954's named remedy is recorded as not the cause** (no code).

## Tests and checks

- The two fu 951 pins that change (`mixed widths an odd number of steps apart` and `front 2-5/16", back 5", sides 7", linked
  legs`: sides 1-3/4" → 2", joints unchanged) are rewritten by this ruling, comments saying why.
- New pins: a `frontLegsPairs` layout from the 31 (4 → 7) for item 2, with a MUTATION check (restoring `return null` fails it);
  the 954 example at 2" with the mutation `min` failing it; a test that a set failing (ii) stays centred (rounds 2/4 already pin
  it; confirm by mutation that dropping the (ii) condition from the fallback fails one).
- Re-run the full scan set on the branch tip (must match the spike's combo exactly) and `npm run build`, `npm test`.
- Browser: the 954 example on the dev server, sides 2" in Properties (Claude); by eye nothing owed beyond the existing X-ray rows.
- No schema change; rollback free.

## Left to the builder

Exact JSDoc wording; whether the fallback map is built lazily; where the new pins sit in `looseTenons.linkedCornerStagger.test.ts`.

## Amendments during execution (2026-12-06)

- **The user's rulings:** the rule A call approved ("the rule A call is fine, go ahead"); fu 955 kept with its narrower-but-more
  trade ("keep 955").
- **Tests as built:** the fu 955 pin covers four layouts (front|side 2-5/16"|3", 3"|4", 4"|5", 5"|6"; 7 joints each, one skip
  `Rail 3 – Back right`). The 954 example is pinned by rewriting fu 951's two existing width pins (sides 1-3/4" → 2"), not by a new
  test. Mutations: `Math.min` → those two red; `return null` → the 955 pin red; fallback on any failure → six red, including rounds
  2/4's `stays centred (master's 4)`.
- **Claude's calls:** no fixture isolates a set failing test (i) alone (the any-failure mutation covers (i) and (ii) together; a
  regression to (i) alone is caught only by the scans; fu 964 (b)). fu 961's sentence went into `setWidth`'s JSDoc in the fu 955
  commit (the same block).
- **Verification:** the scans were re-run with a per-rail joint count (`rc`): 0 rail swaps against production. Branch tip
  byte-identical to the spike. Final review: no Critical or Important; three minors recorded as fu 964. Merged and deployed
  `ba550313` (`index-BWanZSPt.js`) on the user's "merge and deploy".
