# Support: the sliver rest and the cycles (fu 879) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Report `'hangs'` for a part resting on a sliver against its overhang (S1), and for parts that hold each other up only in a loop (C1), changing no current result on any sound design.

**Architecture:** Both rules are ADDED to `src/document/designCheck.ts`'s support check after today's per-part test (`isHeld` / `hangsMessage`), which runs unchanged. S1 reads the contacts `isHeld` accepts for (a) and (c) and judges their horizontal footprint against the part's overhang. C1 runs a fixed point of "held" from the floor over the whole piece, then reports the strongly connected components of a "holds" graph among parts it leaves out.

**Tech Stack:** TypeScript, Vitest (`npm test`), `npm run build` (tsc + eslint + vite) as the typecheck gate.

**Spec:** `docs/superpowers/specs/2026-11-30-sloyd-support-sliver-cycles-design.md` (approved 2026-11-30). Read it whole; it holds every ruling this plan cites.

## Global Constraints

- Inv 39's PROHIBITION, verbatim: "do not drop (c), the coverage threshold, or either half of the top-face clause." Both rules are ADDED; every existing `designCheck`, `tenonJoints`, `dowelJoints`, `recipes`, `runJoinery` test passes unchanged, messages byte for byte.
- One fault, one report: no part is reported twice; a load on a faulted part is not reported (T7g).
- AMENDED (the user's ruling): an axis fails only when the part's centre is OUTSIDE the footprint on it AND the overhang exceeds the ratio; no sliver report when the piece is reported `'tips'`.
- `K = 3` exactly (`SLIVER_RATIO`): a part is held only if, on each horizontal world axis (X = 0, Z = 2), its larger overhang past the support footprint is `≤ 3 ×` the footprint's length. The vertical axis (Y = 1) is never judged. An axis is judged only through the holding contacts that LIE ALONG it (`c.axis !== k`; a side lap's own normal is never one of its in-plane axes); an axis no holding contact lies along is not judged.
- Leaning parts (`lean.leaning[i]`) are untouched by both rules.
- No schema change; nothing stored.
- Lengths in sentences go through `worded(display, (len) => …)` (inv 52), as every `'hangs'` sentence already does.
- New sentences are drafts for the user's copy review (spec §"The sentence"), exactly as written below.
- Working agreements: TDD; mutate every new clause and record each mutation's result; `npm run build` before claiming it compiles.

## Review Focus

1. A part held by (a) on its END face (an upright standing on its end): footprint = its whole cross-section, overhang 0, passes — Task 1 test `an upright on its end is never a sliver`.
2. A plank bridging two posts at its ends: footprint spans both, passes — Task 1 test `a plank on two posts at its ends`.
3. A part held by (b) or (d) as well as a sliver contact: untouched by S1 — Task 1 test `a part held between, or joined, is never judged a sliver`.
4. A loop with a crate sitting on one of its parts: only the loop is named, the crate is not — Task 3 test `a load on a loop is not named`.
5. A design with a sliver part that ALSO sits in a loop: one report, not two (the S1 report seeds `H`) — Task 3 test `a sliver part in a loop is reported once`.

---

### Task 1: S1 — the sliver rule

**Files:**
- Modify: `src/document/designCheck.ts` (`Contact`, `solidContactsOf`, `isHeld`'s outer (a)/(c) acceptance, the hangs loop in `checkDesign`)
- Test: `src/document/designCheck.test.ts` (new `describe('hangs — the sliver rest (fu 879 S1)')`, using the file's `span`, `docOf`, `hangs` helpers)

**Interfaces:**
- Produces: `interface Contact` gains `lo: number[]; hi: number[]` (the shared rectangle's extents on all three axes; on `axis` both equal the face plane). `export const SLIVER_RATIO = 3`. `function holdingContacts(i, boxes, contacts, groundedWithout, lean, partners, stands, within: ((o: number) => boolean) | null): { contacts: Contact[]; other: boolean }` — the contacts the OUTER test's (a) and (c) accept for `i` (same guards as `isHeld`), restricted to `within(o)` when given; `other` true when (b) or (d) holds `i`. `function sliverFault(b: Box, holding: Contact[]): { axis: 0 | 2; s: number; o: number; other: number } | null` — the first horizontal axis (0, then 2) where, over the holding contacts with `c.axis !== axis`, the larger overhang `o > SLIVER_RATIO * s`, with `other` the holding contact of largest area; an axis with no such contact is skipped. Task 3 consumes both.

- [ ] **Step 1: Write the failing tests** (world coords via `span(name, min, max)`; Y up)

```ts
// The diving board: a plank resting 1/16" on a post's top, running 30" past it.
const board = docOf(span('Post', [0, 0, 0], [2, 20, 2]), span('Plank', [1.9375, 20, 0], [31.9375, 20.75, 2]));
expect(hangs(board).map((v) => v.parts)).toEqual([['Plank']]);
expect(hangs(board)[0]!.message).toBe('Plank is not held: it rests on only 1/16" of Post and runs 29-15/16" past it; an overhang can be at most 3 times the support under it. Rest it on more, fit it between two parts, or join it.');
// The stool seat: a 12 × 12 seat on a 4 × 4 post, 8" past it each way (8 ≤ 3 × 4): held.
expect(hangs(docOf(span('Post', [0, 0, 0], [4, 18, 4]), span('Seat', [0, 18, 0], [12, 19, 12])))).toEqual([]);
// K exact: 2" of support, 6" past it is held; 6.01" is not.
const lap = (x: number) => docOf(span('Post', [0, 0, 0], [2, 20, 2]), span('Shelf', [0, 20, 0], [2 + x, 20.75, 2]));
expect(hangs(lap(6))).toEqual([]);
expect(hangs(lap(6.01)).map((v) => v.parts)).toEqual([['Shelf']]);
```
Plus, each its own `it`: `a plank on two posts at its ends` (Posts at x [0,2] and [28,30], Plank [0,30]: `[]`); `an upright on its end is never a sliver` (a 2 × 30 × 2 upright standing on a 2 × 2 block: `[]`); `the vertical is never judged` (a 2 × 20 × 0.75 backrest lapped 4" up a post's face, running 16" above the lap: `[]`); `a part held between, or joined, is never judged a sliver` (a shelf with both X faces covered ≥ 50% by posts and a 1/16" rest on a block: `[]`); `a leaning part is untouched` (reuse an existing splayed-leg fixture from `tenonJoints.test.ts` or `designCheck.test.ts`: its results equal before and after).

- [ ] **Step 2: Run them — expect the diving board and `lap(6.01)` to FAIL (no report today), the rest to pass**

Run: `npx vitest run src/document/designCheck.test.ts -t "sliver"`

- [ ] **Step 3: Implement.** Record `lo`/`hi` in `solidContactsOf` (the shared span on the two in-plane axes, the plane on `axis`). Factor `isHeld`'s OUTER (a) and (c) acceptance into `holdingContacts` so `isHeld` keeps ONE decision (its results must not move). In the hangs loop, after `hangsMessage` returns null for a non-leaning part, call `holdingContacts(i, …, null)`; when `!other` and `sliverFault` is non-null, push `'hangs'` with the sentence above. The footprint on axis `k` is `[min lo[k], max hi[k]]` over the holding contacts with `c.axis !== k`; `s` its length; `o = max(footprint.lo − b.min[k], b.max[k] − footprint.hi)`. `<s>`, `<o>` via `worded`; `<Other>` = `boxes[other].name`.

- [ ] **Step 4: Run the file and every support suite — all pass**

Run: `npx vitest run src/document/designCheck.test.ts src/document/tenonJoints.test.ts src/document/dowelJoints.test.ts src/generate/joints/recipes.test.ts src/generate/joints/runJoinery.test.ts`
Expected: PASS, no existing expectation edited.

- [ ] **Step 5: Mutate and record** — `SLIVER_RATIO` 3 → 4 (`lap(6.01)` no longer flagged: red) and 3 → 2 (`lap(6)` flagged: red); judge an axis through every contact, its normal ones too (the backrest test red); drop the `!other` guard (the between/joined test red); judge Y too (the backrest test red); footprint from the largest contact only (the two-posts test red). Restore after each.

- [ ] **Step 6: Commit** — `git add src/document/designCheck.ts src/document/designCheck.test.ts && git commit -m "feat(fu 879 S1): a part resting on a sliver against its overhang hangs"`

### Task 2: S1 — measure against the sound set, then docs

**Files:**
- Create: `tmp/fu-879/stored.probe.test.ts` (copied from `tmp/code-review-r8/stored-designs.probe-ts.txt`, run with the repo's vitest root as earlier rounds did), results to `tmp/fu-879/`.
- Modify: `docs/invariants.md` (inv 39, in full), `CLAUDE.md` (inv 39 condensed), `docs/follow-ups.md` (fu 879, fu 176).

- [ ] **Step 1: Run the stored-designs probe on `HEAD~1` and `HEAD`; diff every design's violations.** Expected: identical. Any change → STOP, write the case down, report it to the user (spec: never tune K silently).
- [ ] **Step 2: In the user's dev Chrome (claude-in-chrome, read-only), run `checkDesign` through the dev modules over every `sloyd.project.*` and count `'hangs'` before/after** (the old module via `git show HEAD~1:src/document/designCheck.ts` is not loadable in-page; instead record the after-count and list every sliver report, each judged by eye in the report to the user).
- [ ] **Step 3: Docs.** Inv 39 full text gains the S1 clause (ADDED, outer test only, horizontal axes, `SLIVER_RATIO = 3`, (b)/(d)-held and leaning parts untouched); condensed line in CLAUDE.md; fu 879 record (measurements, mutations, gates) and fu 176's sliver line closed; the sentence on the copy-review list.
- [ ] **Step 4: Gates** — `npm run build` exit 0; `npm test` all pass (a timing guard failing under load is re-run alone and recorded).
- [ ] **Step 5: Commit** the docs (explicit paths).

### Task 3: C1 — the whole-piece pass and its loops

**Files:**
- Modify: `src/document/designCheck.ts` (after the hangs loop and Task 1's sliver reports)
- Test: `src/document/designCheck.test.ts` (new `describe('hangs — loops (fu 879 C1)')`)

**Interfaces:**
- Consumes: `holdingContacts(…, within)` and `sliverFault` from Task 1; `HELD_COVERAGE`, `coverage`, `partners`, `onFloor`, `grounded`, `overlapping`, `contacts` already in `checkDesign`.
- Produces: `function heldFromFloor(seed: Set<number>, boxes, contacts, partners, lean): Set<number>` (the fixed point) and `function loopsOf(outside: number[], boxes, contacts, partners): number[][]` (the strongly connected components of size ≥ 2 of the holds graph among `outside`, each sorted by index).

- [ ] **Step 1: Write the failing tests**

```ts
// The strip–cleat–panel cycle (tmp/code-review-r8/cycle.probe-ts.txt's geometry, via `span`).
expect(hangs(cycleDoc).map((v) => v.parts)).toEqual([['Strip', 'Cleat', 'Panel']]);
expect(hangs(cycleDoc)[0]!.message).toBe('Strip, Cleat and Panel hold each other up, and nothing holds them: none of them rests on, fits between or is joined to a part that is held. Rest one of them on a part below, or join it to one that is.');
// B9: N wedged between post P and E, E resting on M, M lapped face to face to N (tmp/code-review-r8/r8b-probe.test.ts.txt).
expect(hangs(b9Doc).map((v) => [...v.parts].sort())).toEqual([['E', 'M', 'N']]);
```
Plus each its own `it`: `a ring of three joined parts` (three parts dowelled to each other, none to anything held — build with `dowelJoints.test.ts`'s helpers: one report naming all three); `two blocks in a row between posts stay held` (the span: `[]`); `a load on a loop is not named` (a crate resting on the cycle's Panel: still exactly one report, `['Strip', 'Cleat', 'Panel']`); `a sliver part in a loop is reported once` (the Task 1 diving board joined into a loop: only its sliver report names it); and the recorded sound cases unchanged by name — the cleat under a top and the glued strip (`R8b adversarial fixtures`), the crate on a hanging shelf (`parts standing on a hanging shelf`), the peg in a hanging shelf (`tenonJoints.test.ts` T7g): the existing tests ARE these, so Step 4 runs them.

- [ ] **Step 2: Run — the cycle, B9 and the ring FAIL (no report today); the rest pass**

Run: `npx vitest run src/document/designCheck.test.ts -t "loops"`

- [ ] **Step 3: Implement.** Seed = `onFloor` parts ∪ every part already reported `'hangs'` (Task 1's included) ∪ `overlapping` ∪ parts outside `grounded`. Fixed point: add `i` when, with `within = (o) => H.has(o)`, (a) or (c) holds through `holdingContacts(…, within)` and `sliverFault` is null; or a `partners[i]` member is in `H` ((d)); or (b): both faces of the X or Z pair covered ≥ `HELD_COVERAGE` by parts in `H`, where a maximal row of parts butted end to end on that axis (adjacent facing faces covered ≥ `HELD_COVERAGE` by each other) whose two outer faces are so covered joins whole. A top contact never adds the part BELOW. `outside` = parts not reported and not in `H`; holds graph `j → i` when `j` could hold `i` by (a), (b) (span whole), (c) or (d) were `j` held (never a part above holding the one below); report each component of `loopsOf(outside, …)` as one `'hangs'` naming its parts in index order with the sentence above ("A and B" for two, "A, B and C" for more).

- [ ] **Step 4: Run every support suite — all pass, no expectation edited** (Task 1's command).

- [ ] **Step 5: Mutate and record** — seed without the reported parts (the load-on-loop / T7g tests red); no span (the two-blocks test red); top contact adds the part below (a hanging-shelf test red); connected components instead of SCCs (the load-on-loop test red). Restore after each.

- [ ] **Step 6: Commit** — `git add src/document/designCheck.ts src/document/designCheck.test.ts && git commit -m "feat(fu 879 C1): parts held only in a loop hang"`

### Task 4: C1 — measure, perf, docs

- [ ] **Step 1:** Task 2 Step 1's probe on Task 3's parent and `HEAD`: identical, else STOP and report.
- [ ] **Step 2:** Task 2 Step 2's dev-profile count; list every loop report for the user to judge.
- [ ] **Step 3: Perf** — time `checkDesign` on the 2,500-part limit fixture (`caps.test.ts`'s builders) before and after; the rise must be within run-to-run noise (three runs each); record the numbers.
- [ ] **Step 4: Docs** — inv 39 full and condensed gain the C1 pass (ADDED; seed; span; SCC reporting; loads not named); fu 879's one-level family closed; the loop sentence on the copy-review list.
- [ ] **Step 5: Gates and commit** (as Task 2 Steps 4–5).

After Task 2 and again after Task 4, stop for the user: browser check on the dev server and the deploy each need their own yes.
