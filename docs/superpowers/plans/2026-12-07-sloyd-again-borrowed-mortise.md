# Again: a borrowing job holds nothing (fu 968) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Loose tenon again never keeps a joint because a contact that only BORROWS its mortise (another joint's recognised half, through shared storage) was skipped.

**Architecture:** One filter in `looseAgainPlan`'s closure (`src/document/looseAgain.ts`): the `held` map omits a kept job's mortise that is a recognised pair's half when the job has no recognised pair of its own. Pins re-taken where the spec says.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-sloyd-again-borrowed-mortise-design.md`

## Global Constraints

> **Superseded in part by the spec's *Amended (build)* B1 and B2:** the filter is `ownPairs.has(job.key)` alone (no `pairHalves`; a lone half holds nothing), and `looseAgainSharesSkipped` is removed. The lines below naming `pairHalves` or "a lone half still holds" are the plan as written.

- No schema change; no new stored field; inv 71's Again text amended in `docs/invariants.md` and condensed in `CLAUDE.md` if it names the closure.
- `pairHalves` keyed by `gid` (storage group + mortise id), built from `looseTenonJoints(flat0)`.
- Filter: keep `g` in `held` iff `ownPairs.has(job.key) || !pairHalves.has(g)`.

## Review Focus

- A lone half (no recognised pair anywhere) kept by a skip must still hold a job sharing it: covered by the `pairHalves` half of the filter; fixture if reachable (builder), else recorded.
- A kept joint WITH its own pair must still hold (fu 957's `Rail 1 – Back right … which stays as it is` line keeps it): the `ownPairs` half.
- Again over a fresh plan on fu 955's table re-makes it exactly (the table unchanged).
- Definition copies: `gid` already groups by storage, the scan's definitions runs cover it.
- Nothing ends with fewer joints: the scan re-run on the branch tip.

---

### Task 1: The filter, the pins, the scan, the docs

**Files:**
- Modify: `src/document/looseAgain.ts` (the CLOSURE loop, ~line 155)
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts` (fu 964 (a) pin, fu 951 `re-plans master's 4` pin, fu 957 reverse-flow pin)
- Docs: `docs/follow-ups.md` (968 status), `docs/invariants.md` / `CLAUDE.md` inv 71 if the closure is named, `docs/superpowers/plans/968-scan/` (README, `cmp968.py`, `scan968.sh`, the probe as `.txt`)

- [ ] **Step 1: Re-take the pins to the spec's values (they fail on master)**
  - fu 964 (a) test (rename `fu 968: Again over fu 955's 7 re-makes all 7, the table unchanged`): note `Loose-tenoned 7 joints again in 2 rows. Skipped Rail 3 – Back right: would meet the Rail 2 – Back left joint's mortise.`; `asStored(after)` equals `asStored(all)`; 7 joints, fault-free, no stray.
  - fu 951 `Loose tenon again over all six`: `ag.joints` 6 (title: `re-plans all 6`).
  - fu 957 reverse flow: `said(ag)` = `[4, ['Rail 3 – Front right: ' + meets('Rail 2 – Front left'), 'Rail 2 – Back left: ' + meets('Rail 2 – Front left')]]`; 4 joints after; drop the `asStored(after) == asStored(all)` assertion (the user's ruling: re-laid); title and comment record the amended ruling.
- [ ] **Step 2: Run, expect the three to FAIL.** `npx vitest run src/document/looseTenons.linkedCornerStagger.test.ts`
- [ ] **Step 3: Implement the filter** (`pairHalves` before the `for (;;)`; the `held` map's filter) with a comment citing fu 968.
- [ ] **Step 4: Run the loose/apron/domino suites; expect green.**
- [ ] **Step 5: Mutate**: (a) no filter → the fu 968 pin fails; (b) filter without `ownPairs.has` → record which pin fails; (c) filter without `!pairHalves.has(g)` → record. Restore.
- [ ] **Step 6: Scan the branch tip** with `scan968.sh` against the throwaway's `rule-*.jsonl`: every run byte-identical (or explain each difference).
- [ ] **Step 7: `npm run build`, `npm test`** (timing guards: re-run quiet).
- [ ] **Step 8: Docs and commit** (fu 968 status BUILT on branch, scan dir committed).
