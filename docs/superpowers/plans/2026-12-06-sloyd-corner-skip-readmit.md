# Corner skip re-admission (fu 953) and test (iii)'s definition clause (fu 952) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In `looseTenonPlan`, a joint skipped only because it met another joint's planned mortises comes back when that other joint is itself skipped (fu 953). Test (iii) stops refusing a set because of a definition copy (fu 952).

**Architecture:** Both changes live in `src/document/looseTenonPlan.ts`.
- 953: `corners()` marks the re-admittable skips with a flag. `skipTaken` records each flagged skip's blamer and re-admits the blamed joints when the blamer leaves `live`.
- 952: test (iii) in `setWidth` loses its one `definitionShared` clause.
- Scans against master and HEAD gate both changes.

**Tech Stack:** TypeScript, Vitest. Branch `corner-skip-readmit`, off master at the commit that adds this plan.

**Spec:** `docs/superpowers/specs/2026-12-06-sloyd-corner-skip-readmit-design.md`. Read it whole first; its Termination and "What is re-admittable" paragraphs are the rules.

## Global Constraints

- No schema change. No new copy (no new message words). Inv 71.
- **Never fewer joints than master (`50a368e5`, before fu 951) or HEAD (`cc8f1208`, production) on any scanned row.** Any such row is a STOP: report it, never re-pin it.
- No faults, no stray mortises, and no planned → refused rows in the scans.
- 952: if any definition-copy scan row goes from planned to refused, or has fewer joints, the clause STAYS. Close 952 as measured-and-kept, and record the rows.
- Re-pins only where this plan names them. Each re-pinned test's comment says "by ruling (fu 953)" and gives the old value.
- Stage explicit paths. Never `git stash`. Never `vitest -u`.
- Merge with `--no-ff` locally. No PR. **Deploy only on the user's own "merge and deploy".**

## Review Focus

1. **Rows 1 / non-typed-2 corners.** Here `shopStagger` returns its plain `today` from the `!typed2` gate. This is the commonest re-admittable skip, so a Rows-1 table must re-admit too. Owned by Task 2, test (c).
2. **An Auto-doubled joint that is re-admitted.** `skipTaken` pushed it onto `retry`. The C10 retry pass must not lose a joint the re-admission kept. Covered by Task 2 Step 7 and the scans.
3. **Head-on and Domino corners.** They must take the same path as before: no flag on any `dominoSkip` or stored-mortise result. Owned by Task 2, test (d).
4. **fu 942 I2's `blameSetter` second pass.** Re-admission lives inside one pass. Clear the blame map at the start of a pass. Owned by Task 2 Step 3.
5. **Again and Add apron's loose joints both call `looseTenonPlan`.** `looseAgain` and `apronLoose` must stay green unchanged (Task 2 Step 6). Any change there is a stop and a report.

---

### Task 1: Scan harness and baselines

**Files:**
- Create: `docs/superpowers/plans/953-scan/README.md`, `probe.test.ts.txt`, `cmp.py` (durable copies; the run copies live in this session's scratchpad `$S=/tmp/claude-1000/s/162060307087/scratchpad`).

- [ ] **Step 1: Copy the probe and the comparer, and add a definition mode.**
  - Copy fu 951's probe `/tmp/claude-1000/s/259953356305/scratchpad/zzprobe3.test.ts` and its `cmp.py` into `$S`. If they are gone, rebuild the probe from `docs/superpowers/plans/951-spike/probe.test.ts.txt`.
  - Add `PROBE_MODE=defs`. It builds `sideRailDefinition(w, t, turn, legs)` exactly as `looseTenons.linkedCornerStagger.test.ts` builds it (copy the helper, don't import the test file).
    - Legs: unlinked, linked, turned, quarter.
    - `w`: 3–9 by 1. `t`: 1 and 1.5. `T`: 0.25 and null. `turn`: 0 and 180.
    - Also run the "reverse" mixed layouts: front and back linked with the sides a definition, and the sides linked with the front and back a definition (6" and 4" and 8").
  - Each row is one JSON line keyed like `cmp.py`'s key, with `j`, `ff` and `st`. A refusal writes `err`.
- [ ] **Step 2: Make two archives.** Run `git archive 50a368e5 | tar -x -C $S/master` and the same for `cc8f1208` into `$S/head`. Then `npm ci` (or symlink `node_modules`) in each, and drop the probe in at `src/document/zzprobe3.test.ts`.
- [ ] **Step 3: Run the baselines in both trees, as fu 951's `ff-scan.sh` and `gap.sh` did.** The runs:
  - `four`
  - `four PROBE_TWO=fb`
  - `four PROBE_TWO=sides`, with `PROBE_WS=2.3125,2.5,3,5,7,8,9` (the gap widths)
  - `four PROBE_AGAIN=1`
  - `mixed`
  - `mixed` partial-link (`k-part`'s groups)
  - `defs`
  - Expected: one `.jsonl` per run per tree, and no `throw` rows.
- [ ] **Step 4: Run `cmp.py master head` on each run.** Expected: it reproduces the record — 0 fewer in fu 951's scans; the gap rows fewer; defs at least master's (4 more on quarter-turned 8" turn 180). If it does not reproduce, stop and report before Task 2.
- [ ] **Step 5: Write the durable copies and the README.** The README lists the command lines and the baseline summary lines. Commit:
  ```bash
  git add docs/superpowers/plans/953-scan
  git commit -m "chore(fu 952, 953): scan harness and baselines"
  ```

### Task 2: Re-admit a joint whose blamer was skipped (fu 953)

**Files:**
- Modify: `src/document/looseTenonPlan.ts`: the `Corner` type (~l.751), `shopStagger` (~l.675–742), the planned branch of `corners()` (~l.840–860), `skipTaken` (~l.481), the step 7–8 driver (~l.1142–1200), and the header comment's step 7 (~l.200–205).
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts`, `src/document/looseTenons.cornerStagger.test.ts`.

**Interfaces:**
- Produces: `Corner` gains `readmit?: true`. It is set ONLY on a planned-branch result whose sole cause is the met joint (`bad.earlier >= 0`, no `part`, not the `too` path, not `shopStagger`'s `s === 'tilted' || s === 0` return). `skipTaken(k, reason, blamer?: number)`.

- [ ] **Step 1: Re-pin the KNOWN GAP pins as the failing tests (by ruling, fu 953).**
  - Rename the first to `sides first, then a 9" front and a narrow back: 4 + 2, master's plan (fu 953)`.
  - Assert `[label, 4, 2]` and `p2.skipped` = `[['Rail 0','Front left', meetsIn('Front left','width max edge')], ['Rail 0','Front right', meetsIn('Front right', legs === 'linked' ? 'width min edge' : 'width max edge')]]`.
  - Keep `faultFree` and `strays === 0`. Leave the one-action pin at 6.
  - Update the comment block above (l.1042–1046): it is no longer a gap. Give the old value 4 + 0.
- [ ] **Step 2: Add three more tests.**
  - (c) A Rows-1 (`rows: 1`) sides-first two-action table on the gap widths: never fewer than master's joints. Read the numbers from the Task 1 `four PROBE_TWO=sides` master rows with Rows 1. If the probe has no Rows-1 mode, add one in Task 1.
  - (d) A head-on pair and a Domino corner whose skip lists are unchanged against HEAD. Re-use `looseTenons.headOn.test.ts`'s and `looseTenons.dominoPlan.test.ts`'s existing fixtures, and assert their HEAD skip lists verbatim.
  - (e) A re-admitted joint that is skipped again reports its NEW reason. This is the fu 957 reverse-flow pin. Re-pin its words by ruling: `Rail 1 – Back left` now reads `would meet the Rail 0 – Front left joint's mortise`, and the skip order is as the spike measured. Its counts stay `[3, 2]`.
- [ ] **Step 3: Run them.** `npx vitest run src/document/looseTenons.linkedCornerStagger.test.ts`. Expected: Step 1 and (e) FAIL; (c) and (d) pass.
- [ ] **Step 4: Implement.**
  - Add `readmit: true` as the spec's "What is re-admittable" paragraph defines it.
  - `skipTaken(k, reason, blamer)` records `blamedBy.set(k, blamer)` when given. Then, for every `j` with `blamedBy.get(j) === k`, it deletes `j` from the map, adds `j` back to `live`, and removes `j`'s `skipped` and `skippedIds` entries. Match on `[taken[j].a, taken[j].b]`, last match.
  - The driver passes `bad.readmit ? bad.earlier : undefined`.
  - `blamedBy` is per pass. It is declared beside `live` and is never read by a later pass.
  - Termination comment at `skipTaken`: copy the spec's bit-vector argument in one line. It holds because a flagged skip has `later > earlier`. Assert that with a `throw` in development: `if (blamer !== undefined && blamer >= k) throw …`.
- [ ] **Step 5: Run Step 3's command.** Expected: all PASS.
- [ ] **Step 6: Run every loose, apron and Domino file, and `looseAgain`.** Command: `npx vitest run src/document/looseTenons src/document/looseAgain src/document/apronLoose src/document/looseTenonPlan`. Expected: all PASS. Any other red is a stop and a report, never a re-pin.
- [ ] **Step 7: C10 and retry.** Read how the pass comparison picks between the first pass and the `retry` pass (ties included).
  - If a tie can pick the retry pass, remove the `retry` key that a re-admitted joint's own skip pushed.
  - Record which way it went in a comment.
- [ ] **Step 8: Mutation-test, one at a time, and record each RED in the commit body.**
  - Never pass the blamer: Step 1 goes red.
  - Set `readmit` on every planned-branch result: (d) or a scan row should go red; if nothing does, say so.
  - Drop the `skipped` removal: Step 1's skip list goes red.
  - Drop the `live.add`: Step 1 goes red.
- [ ] **Step 9: Scan 953 alone.** Run Task 1's runs on a `git archive HEAD` copy of the branch, then `cmp.py` against master and against head.
  - Expected: 0 fewer than either, 0 bad, 0 planned → refused.
  - Report "more" and "diff" counts per run.
  - The gap rows must read master's 4 + 2.
- [ ] **Step 10: Commit.**
  ```bash
  git add src/document/looseTenonPlan.ts src/document/looseTenons.linkedCornerStagger.test.ts src/document/looseTenons.cornerStagger.test.ts
  git commit -m "fix(fu 953): re-admit a joint whose blamer was skipped"
  ```

### Task 3: Drop test (iii)'s definition clause (fu 952)

**Files:**
- Modify: `src/document/looseTenonPlan.ts`, `setWidth` test (iii) (~l.1053–1057; the clause `|| entries.some((e) => e.joint === later && definitionShared(byId.get(e.s.b.id)!))` and its comment).
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts` (the `Q6 (fu 951 C)` describe).

- [ ] **Step 1: Write the failing test.**
  - Pick from Task 1's `defs` scan ONE 6" layout where the record says dropping the clause gives 4 → 8: the side rails a definition, with the front and back linked.
  - Name the test `fu 952: a definition's copy at a typed-2 corner no longer keeps its set centred (6" rails, 4 → 8)`.
  - Assert `joints === 8`, `faultFree`, `strays === 0`, and `looseTenonJoints(...)` length 8.
- [ ] **Step 2: Run it.** Expected: FAIL (4).
- [ ] **Step 3: Drop the clause.** Rewrite its comment: the clause is gone since fu 952, and the turned-copy refusal stays (master's).
- [ ] **Step 4: Run Task 2 Step 6's command.** Expected: all PASS.
- [ ] **Step 5: Mutate: restore the clause.** Step 1 goes red. Record it.
- [ ] **Step 6: Scan 952 alone and both together.**
  - For 952 alone, apply only this task's change on a HEAD archive.
  - Use the `defs` and `mixed` runs plus all of Task 1's runs. Compare against master and head.
  - Expected: 0 fewer than either, 0 bad, 0 planned → refused.
  - **If any row fails: revert Steps 1–3, re-pin nothing, and record the rows on fu 952 (Task 4).**
- [ ] **Step 7: Commit.**
  ```bash
  git add src/document/looseTenonPlan.ts src/document/looseTenons.linkedCornerStagger.test.ts
  git commit -m "fix(fu 952): a definition's copy no longer keeps a typed-2 set centred"
  ```

### Task 4: Gate, docs, browser checklist

**Files:**
- Modify: `docs/invariants.md` (inv 71), `CLAUDE.md` (inv 71, condensed; the Status block's NEXT line), `docs/follow-ups.md` (952, 953; the indexes at the top that name them), `docs/rounds.md`, `docs/history.md`, `docs/module-map.md` (only if a helper was added).
- Create: `docs/browser-verification-corner-skip-readmit.md`.

- [ ] **Step 1: Run `npm run build`, then the full `npm test`.** Expected: green. Re-run any timing guard alone if it fails under load. Update the test count in CLAUDE.md's Commands block.
- [ ] **Step 2: inv 71.**
  - In full: "A joint skipped at step 7 only for meeting another PLANNED joint (`Corner.readmit`) is re-admitted when that joint is itself skipped, within one pass; never for a named-part, stored, depth or fault skip (fu 953)."
  - In CLAUDE.md, add one condensed sentence after the fu 947 sentence: `A joint skipped only for a planned joint that is itself skipped later is RE-ADMITTED (fu 953, `readmit`, one pass).`
  - If Task 3 landed, remove "none on a definition copy" wording only where test (iii) is meant; read both texts.
- [ ] **Step 3: Follow-ups.**
  - 953: `**Status:** BUILT …` with the scan summary.
  - 952: BUILT (clause dropped), or measured-and-kept with the rows.
  - Record the definition-copy union as residue on 952: feature-sized, ask first, with fu 931's.
  - Update the top indexes.
- [ ] **Step 4: Write the browser checklist.**
  - Row 1: on the dev server, the 9"|2-5/16"|7" linked table. Join the sides, then the front and back. 4 + 2; the back joined; the front skipped in `meetsIn` words.
  - Row 2: the same table, the front first. Unchanged.
  - Row 3: by eye, Back left and Back right in X-ray.
  - Add 952's 6" layout if Task 3 landed.
  - Leave the result cells empty: the check is run with the user.
- [ ] **Step 5: `docs/rounds.md` and `docs/history.md`.** Add a "BUILT, not merged" row and narrative.
- [ ] **Step 6: Commit the docs.**
  ```bash
  git add docs/invariants.md CLAUDE.md docs/follow-ups.md docs/rounds.md docs/history.md docs/browser-verification-corner-skip-readmit.md
  git commit -m "docs(fu 952, 953): inv 71, statuses, browser checklist"
  ```
- [ ] **Step 7: Stop.** Report the scan table and the mutation results. The browser check runs with the user watching. Merge and deploy wait for the user's own words.
