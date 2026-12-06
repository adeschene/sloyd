# Again keeps each joint's face placement (fu 957): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans
> to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Loose tenon again with Rows Auto leaves every joint's thickness-face placement as stored: centred stays centred, offset stays offset.

**Architecture:**
- Again (`looseAgain.ts`) measures, per job, whether the joint's STORED layout is face-offset.
- It hands that to the planner through a new per-joint option beside `rowsFor`.
- `looseTenonPlan.ts` applies fu 951's face rule and linked-set narrowing only to joints the answer does not call centred.
- Fresh plans and Again with Rows typed pass no answer, so they are unchanged.

**Tech Stack:** TypeScript, Vitest. Branch `again-face-placement`, off master `0ddce1f4`.

**Spec:** `docs/superpowers/specs/2026-12-05-sloyd-again-keeps-face-placement-design.md`

## Global Constraints
- No schema change. Nothing new stored. No new user-facing sentence (no `looseTenonText.ts` change).
- Byte for byte unchanged: every fresh `looseTenonPlan` call; Again with Rows typed (1 or 2); unlinked parts; Dominos; Add apron. Every existing snapshot stays green.
- The face-offset measure is EXACT against the planner's own centred placement (`Entry.x0`, the centred station along the run). Equal within 1e-9 counts as centred, and it lives in ONE home.
- Closed form (inv 71): the answer is read from stored geometry. It is never chosen by calling `mortiseFaults` or by planning twice.
- Never `git stash`. Stage explicit paths. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. **Mixed placement on one Shape face.**
   - Case: Again over only some joints of a linked table. A kept-centred joint sits beside a re-planned typed-2 joint on the same Shape face.
   - Expect: no stray and no fault. A conflicting joint is skipped by step 8, in today's words.
2. **Two-row joints, centred across but offset along.** The measure is ALONG the run (the face rule's axis), never across.
3. **A stored joint with one side offset and the other side's mortise centred** (an unlinked rail end against a linked leg). The joint counts as offset when ANY side's stored mortises sit off that side's centred station.
4. **Again over a fu 941-kept or fu 940-spare joint.** The new answer must not change which joints Again keeps.
5. **A Domino joint in Again.** It is untouched: Dominos keep fu 936's rule regardless of the answer.

---

### Task 1: The face-placement answer, planner gate, and pins

**Files:**
- Modify: `src/document/looseTenonPlan.ts`
  - the `LooseOpts` type (~:249);
  - `faceRuled` (~:868);
  - `linkedSets`' candidate filter (~:903).
- Modify: `src/document/looseAgain.ts`
  - the `Job` type (~:66) and job construction (~:83);
  - the `looseTenonPlan` call (~:166).
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts`, the fu 957 pin at ~:718, plus new cases beside it.

**Interfaces:**
- Produces: `LooseOpts.faceRuleFor?: (j: ButtJoint) => boolean | undefined`.
  - `false`: the joint is planned as master plans it. It is not face-ruled (shop-made), and it is not a `linkedSets` candidate.
  - `true` or `undefined`: today's behaviour.
  - Dominos ignore it.
- The face-offset measure: one exported helper or one local function. The builder picks the home and names it in `docs/module-map.md` (Task 2). It compares each stored mortise's centre along the run with the centred station the planner would place for that joint. Again calls it per job, before stripping the mortises.
- Again passes `faceRuleFor` ONLY when `f.rows == null`, in the same spread as `rowsFor`.

- [ ] **Step 1: Flip the fu 957 pin to identity.** Rename it `fu 957: Again after a Rows Auto plan leaves every linked-leg mortise as stored`. The `after` legs must equal `all` exactly: `expect(at(after)).toEqual(at(all))`, plus every stored mortise's `station`, `inset`, `long`, `short`, `depth` and `face`, compared per world part. Keep `faultFree` and `strays === 0`. Cover linked and turned legs; 4" and 8" by 1-1/2"; T 1/4" and Auto.
- [ ] **Step 2: Add `it('fu 957 reverse flow: a typed-2 plan, then Again with Rows Auto, leaves every mortise as stored')`.** Use the same legs, widths and T values, with all four rails `railTable(w, 1.5, legs)` and Rows typed 2. Expect 8 joints before and after, mortises identical, fault-free, 0 strays.
- [ ] **Step 3: Add `it('fu 957: Again with Rows typed 2 over an Auto plan face-rules as a fresh typed-2 plan')`.** Plan Auto, then run Again with `rows2(T)`. The resulting leg mortises must equal those of a fresh typed-2 plan on the stripped table (offset DOWN 19/16" at 4" or 33/16" at 8", width 1-1/8" or 2"). Expect fault-free and 0 strays.
- [ ] **Step 4: Add `it('fu 957: Again over part of a table keeps a mixed Shape face clean')`** (Review Focus 1).
  - Setup: linked legs, 4" by 1-1/2" rails, all four. Plan with Rows Auto, then run Again with Rows Auto over the legs plus Rail 0 only. Then run a typed-2 Again over the legs plus Rail 2.
  - Pin the exact joint counts and skip words. Assert fault-free and `strays === 0` after each step.
- [ ] **Step 5: Run the tests and confirm they fail.**
  - Run: `npx vitest run src/document/looseTenons.linkedCornerStagger.test.ts`
  - Expected: Steps 1 and 2 FAIL, because stations moved.
  - Steps 3 and 4: record what they do at this point.
- [ ] **Step 6: Implement.** Make these changes in `looseTenonPlan.ts` and `looseAgain.ts`:
  - add the option;
  - add the measure, in one home;
  - add the job field;
  - gate `faceRuled` with `opts?.faceRuleFor?.(j) !== false` for shop-made entries;
  - gate the `linkedSets` candidates the same way.
- [ ] **Step 7: Run the new tests, then every loose-tenon, apron and domino file.**
  - Run: `npx vitest run src/document/looseTenons src/document/looseAgain src/document/apronLoose src/document/looseTenons.dominoPlan`
  - Expected: all PASS, with no snapshot written (`-u` is never used).
- [ ] **Step 8: Mutation-test, one at a time, and record each RED:**
  - drop the gate in `faceRuled` (Steps 1 and 2 go red);
  - invert the measure (Step 2 goes red);
  - pass `faceRuleFor` also when Rows is typed (Step 3 goes red);
  - drop the `linkedSets` gate (Step 1 goes red at 4", which is narrowed).
- [ ] **Step 9: Re-run fu 951's Again scan against master.**
  - Use the "Again" mode of `/tmp/claude-1000/s/259953356305/scratchpad/zzprobe3.test.ts`. Run it on a `git archive HEAD` copy outside the repo.
  - Compare it with `x-again-master.jsonl` beside the probe, using `cmp.py`.
  - Expected: 0 fewer joints than master, 0 faults, 0 strays.
  - Also report how many layouts now leave every mortise unchanged under Again, where fu 951 moved them.
- [ ] **Step 10: Run `npm run build`, then the full `npm test`.** Re-run any timing guard alone if it fails under load.
- [ ] **Step 11: Commit.**
  ```bash
  git add src/document/looseTenonPlan.ts src/document/looseAgain.ts src/document/looseTenons.linkedCornerStagger.test.ts
  git commit -m "fix(fu 957): Again keeps each joint's face placement"
  ```

### Task 2: Docs and browser checklist

**Files:**
- Modify:
  - `docs/invariants.md`: inv 71's fu 951 clause. Add: "Again with Rows Auto keeps each joint's stored face placement (`faceRuleFor`; fu 957)."
  - `CLAUDE.md`: inv 71 condensed, the same rule. Keep the file under 60,000 bytes; move detail out, never rules.
  - `docs/module-map.md`: the entries for `looseAgain.ts` and `looseTenonPlan.ts`.
  - `docs/follow-ups.md`: fu 957 gets `**Status:** BUILT 2026-12-05 on branch again-face-placement`. Update the ask-first lists.
  - `docs/history.md`: a short narrative.
- Create: `docs/browser-verification-again-face-placement.md`, not yet run. It has two rows:
  1. On `fu 951 check 8in rails` (a typed-2 plan), select all and run Loose tenon again with Rows Auto. Expected: every mortise reads back unchanged.
  2. On a NEW project with the same 4" linked table, plan with Rows Auto, then Again with Rows Auto. Expected: unchanged, centred at 26".

- [ ] **Step 1:** Write the doc changes.
- [ ] **Step 2:** Update the test count in CLAUDE.md's Commands block from a quiet `npm test`.
- [ ] **Step 3:** Commit with message `docs(fu 957): inv 71, module map, follow-ups, browser checklist`.

The merge, the browser check, and the deploy each wait for the user's own yes.
