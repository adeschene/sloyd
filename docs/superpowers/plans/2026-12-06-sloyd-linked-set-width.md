# Linked-set width (fu 954, 955, 961) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `setWidth` searches from the set's widest member (fu 954) and offsets a set that fails only test (iii) (fu 955); fu 961 is
closed as measured.

**Architecture:** Two edits inside `setWidth` in `src/document/looseTenonPlan.ts` (one line; a remembered fallback map), pinned in
`src/document/looseTenons.linkedCornerStagger.test.ts`. No schema change, no new module, no new export.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-sloyd-linked-set-width-design.md` (read it whole; the rule A ruling is APPROVED).

## Global Constraints

- Branch `linked-set-width` off `master` (`288c7548` or later); merge `--no-ff` locally; no PR. Deploy needs the user's own "merge and deploy".
- Another `claude --continue` session has been open in this repo: stage EXPLICIT paths only, never `git add -A`, never `git stash`.
- Pass bar against production `7e92982b` on the spike's scans: 0 fewer joints, 0 narrower at an equal joint count, 0 planned → refused, 0 faults, strays, off-grid starts or throws; and per rail (`rc`) the same joints wherever the count is equal.
- The branch tip's scans must equal the spike's `t-combo` outputs row for row (`docs/superpowers/plans/954-scan/`).
- Every test that changes is rewritten with a comment naming fu 954 or 955 and why; a pin is never loosened to a range.

## Review Focus

1. A set whose members all share one Auto `W` (the common case): `max(own) === min(own)`, so nothing may change — the byte-for-byte matrix (`the matrix: every linked arrangement`) must stay green untouched.
2. A set failing (i) (offset leaves the usable run) at every width: must stay centred, never take the fallback — pinned in Task 2 Step 1(c).
3. A set failing (ii) at every width (rounds 2/4: `front 3", back 8", sides 7"`): must stay centred — mutation check in Task 2 Step 5.
4. Pending sets (coupled trial): the fallback's widths are a decided set's widths, read by later sets' trials exactly as a passing set's — covered by the full scan (two linked sets: `part`, `mixed`).
5. Again over a fallback-offset set (Rows Auto, `faceRuleFor`): geometry must match production where production joined all — the `mix p12fb`/`p21sd` rows, checked by the re-scan's geometry dump (Task 3 Step 3).

---

### Task 1: Search from the widest member (fu 954)

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`setWidth`: `const W0 = Math.min(...own);` and its JSDoc sentence "The nominal `W'` runs from the set's smallest Auto `W` down")
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts` (tests at the `mixed widths an odd number of steps apart` and `front 2-5/16", back 5", sides 7", linked legs: master's 6` lines)

**Interfaces:** none new.

- [ ] **Step 1: Rewrite the two pins to the new widths (red first)**
  - `mixed widths an odd number of steps apart …`: `WANT = { 7: [1.8125, 2], 8: [1.8125, 2] }` (sides at master's 2"); comment: fu 954, the search starts at the set's widest `W`, so the first trial is "nobody narrows" and it passes.
  - `front 2-5/16", back 5", sides 7", linked legs: master's 6`: last assertion `[label, [1.8125], [2]]`; joints and skipped unchanged.
- [ ] **Step 2: Run, expect exactly those two to fail**
  Run: `npx vitest run src/document/looseTenons.linkedCornerStagger.test.ts`
  Expected: 2 failed (`Received 1.75`, `Expected 2`), 49 passed.
- [ ] **Step 3: `const W0 = Math.max(...own);`** and the JSDoc: the nominal runs from the set's LARGEST Auto `W` (fu 954: from the smallest, `at`'s parity put a wider member a step under a narrower member's `W` though nothing met it).
- [ ] **Step 4: Run the file, expect 51 passed.** Then mutate back to `Math.min`: the two Step 1 tests fail; restore.
- [ ] **Step 5: Run `npx vitest run src/document/loose src/document/apron src/panels`**
  Expected: all pass (2,361 tests, 1 todo, at the spike).
- [ ] **Step 6: Commit** `src/document/looseTenonPlan.ts src/document/looseTenons.linkedCornerStagger.test.ts`, message `fix(fu 954): a linked set's width search starts at its widest member`.

### Task 2: Offset a set that fails only test (iii) (fu 955)

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`setWidth`'s `passes` and search loop; the `// Fix round 2 (review): a set no width passes` comment above `const centred`; the face-rule comment's "or in a set no width passes")
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts` (new `it` in `describe('B (fu 951): one width per linked set')`)

**Interfaces:** `setWidth` keeps its signature `(js, pending) => Map<number, number> | null`; `null` now means "no width passes (i) and (ii)".

- [ ] **Step 1: Write the failing tests**
  Helper in the test file: `frontLegsPairs(d)` = `linkByRole(d, …)` with roles `fl` for `Front left`/`Front right`, `fb` for `Rail 0`/`Rail 1`, `sd` for `Rail 2`/`Rail 3`.
  (a) `it('fu 955: front legs and rail pairs linked, a set failing only test (iii) is offset: 7 (production 4)')` over
  `[front, side] ∈ [[2.3125, 3], [3, 4], [4, 5]]`, `t ∈ THICKS`, `T ∈ [0.25, null]`, `d = frontLegsPairs(mixedTable(front, side, t, 'unlinked'))`, `rows2(T)`:
  `lp.joints === 7`, `lp.skipped.map((s) => [s.a, s.b])` equals `[['Rail 3', 'Back right']]`, `faultFree`, `strays === 0`, `startsOnGrid`,
  `[longsOf(after, 'Rail 0'), longsOf(after, 'Rail 2')]` equals `{2.3125: [[0.8125], [0.75]], 3: [[1.125], [1.125]], 4: [[1.375], [1.375]]}[front]`.
  (b) the same at `[5, 6]`: 7 joints (production 5), widths `[[1.75], [1.75]]`.
  (c) Review Focus 2: a set failing (i) at every width stays centred. Use the existing `front 3", back 8", sides 7"` pin for (ii); for (i) add no fixture unless one is found by the mutation in Step 5 (record "none found" in the commit message if so).
- [ ] **Step 2: Run, expect (a) and (b) to fail** with `4` (or `5`) received.
- [ ] **Step 3: Implement in `setWidth`:** a `passedII` flag set by `passes` after (i) and (ii) hold (before (iii)); the search loop remembers the widths of the FIRST nominal with `passedII` and not `ok`; where the loop today returns `null` (a member under `2 * e.short`), it returns that remembered map, or `null` if none. JSDoc and the `centred` comment: a set no width passes all three is offset at the widest width passing (i) and (ii) (fu 955: (iii) only predicts tier 1 in unshared parts, step 7 still decides there; measured 31 layouts more, 0 fewer); centred only when no width passes (i) and (ii) (rounds 2 and 4).
- [ ] **Step 4: Run the file, expect all pass.**
- [ ] **Step 5: Mutations, each must turn a test red, then restore:**
  (1) return `null` instead of the remembered map → (a), (b) red.
  (2) remember widths on ANY failure (drop the `passedII` condition) → `front 3", back 8", sides 7" … stays centred (master's 4)` or another rounds-2/4 pin red. If nothing goes red, STOP and report: the (ii) guard is then unpinned.
- [ ] **Step 6: Run `npx vitest run src/document/loose src/document/apron src/panels`**, expect all pass.
- [ ] **Step 7: Commit** both files, `fix(fu 955): a linked set failing only test (iii) is offset, not centred`.

### Task 3: 961's note, the scans, the build, the docs

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`setWidth` JSDoc, test (iii)): one sentence — the typed-2 gate is not binding: measured (fu 961), opening it to fu 949's gates changes no scanned layout, every such set then failing (iii)'s Shape-mate clearance.
- Modify: `docs/follow-ups.md` (954, 955, 961 entries: a `**Status:**` line each; index lines naming them), `CLAUDE.md` (inv 71 condensed: "centred if no width passes" → "centred if no width passes (i) and (ii)"; NEXT list drops 954, 955, 961), `docs/invariants.md` (inv 71 full text at "stepping down from its smallest Auto `W`" and "A set no width passes stays CENTRED"), `docs/module-map.md` (`centred (a set no width passes)` → `(a set no width passes (i) and (ii))`), `docs/superpowers/plans/954-scan/README.md` (branch-tip results).

- [ ] **Step 1: JSDoc sentence; commit** `docs(fu 961): test (iii)'s typed-2 gate, measured not binding`.
- [ ] **Step 2: `npm run build`** — expected: tsc, eslint and vite all clean.
- [ ] **Step 3: Scans on the branch tip.** `git archive HEAD` into the scratchpad as `t-tip`, add `zzprobe3.test.ts` and `zzprobe961.test.ts` WITH the `rc` field (copy from the spike's `t-combo`), run `scan.sh t-tip` then `scan961.sh t-tip`. Compare with `cmp4.py` against `t-combo` (expect `equal` on every row) and against `t-prod` (expect exactly the spike's combo column: 288/672/424/56/128 wider, 31 more, 21 mixed-rows re-lays; 0 `DIFFERENT RAILS`, 0 fewer, 0 narrower, 0 bad). Re-run the geometry dump on one `p12fb` and one `p21sd` row (ids aside identical).
- [ ] **Step 4: `npm test`** — expected: all pass (count = 17,276 + Task 2's new tests; re-run quiet on a timing-guard flake).
- [ ] **Step 5: Docs** per Files above, statuses "BUILT on branch `linked-set-width`" (DEPLOYED is written at deploy). Commit explicit paths.

### Task 4: Browser check on the dev server

**Files:** Create `docs/browser-verification-linked-set-width.md`.

- [ ] **Step 1:** On the dev server (the user's Chrome over the tunnel, `localhost:5199`), a NEW project: linked legs, rails front 2-5/16", back 5", sides 7" (1" thick), Loose tenon the joints, Rows 2, T 1/4": 6 joints; Properties on a side rail's mortise shows Width 2". Record PASS/FAIL with the bundle hash.
- [ ] **Step 2:** A NEW project: front legs linked, front/back rails linked, side rails linked, front 3", sides 4": 7 joints, one skip `Rail 3 – Back right`. PASS/FAIL.
- [ ] **Step 3:** Leave both projects in place (dev profile rule). Commit the record.
