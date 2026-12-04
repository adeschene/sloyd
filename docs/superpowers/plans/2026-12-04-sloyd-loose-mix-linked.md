# Mixing Add apron and Loose tenon the joints on linked legs (fu 940) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On Shape-linked legs, Loose tenon the joints re-uses a spare union mortise that matches the planned one (depth taken
from the stored one), and fu 922 clears several existing mortises, so Add apron then Loose tenon the joints reaches 8/8.

**Architecture:** All in `planOnce` (`src/document/looseTenonPlan.ts`). Candidates are found per side in the per-joint loop. The match
is decided once after the face rule, by marking entries `reuse` (the stored id). Reused entries are stored mortises: they are never
appended, shortened or staggered. `sameBox` and `mortisesAgree` move from `aprons.ts` to `mortises.ts` so both planners share them.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-sloyd-loose-mix-linked-design.md`

## Global Constraints

- No schema change. Unlinked parts and definition copies with a spare mortise at a contact are byte for byte as before (still
  `looseAlreadyJoined` / `faceBlocked`'s reason).
- `noUnion` (Loose tenon again) is byte for byte as before; Add apron's results are byte for byte as before.
- `mortiseFaults` and `faceBlocked` are never widened (inv 71 PROHIBITION; `faceBlocked` is shared with the biscuit planners).
- A stored mortise is never moved, resized or re-minted.
- New copy, recorded for a copy review: `${part} already has a different mortise there` (no full stop: the skip lines add their own
  punctuation; match how `looseAlreadyJoined` is used).
- `npm run build` (tsc + eslint) before claiming anything compiles; `src/exports.test.ts` must still pass (every new export imported
  by production code).

## Review Focus

1. **A mirrored link-mate:** the candidate is stored from its max side. Match with `sameMortiseBox` (the canonical form), never
   field equality. Test: the mixed-mirrored arrangement from `looseTenons.linked.test.ts`, order A → 8/8 (Task 3).
2. **A doubled-row joint:** every row's entry must match a distinct candidate; a partial match is no match. Test: Rows 2 typed on
   both actions, order A → the side's two candidates reused, or the joint skipped named, never one row reused and one appended
   (Task 3).
3. **A matched joint that would be STAGGERED** (a Domino meeting on the unshared rail): never shift a joint with a reused entry.
   Skip it as `dominoLinkedMeet` does. Guarded in code; asserted by the 5x30 runs staying fault-free and every reused mortise
   keeping its numbers (Task 3).
4. **A candidate that is paired on THIS occurrence too** (the front legs' own apron mortise): never a candidate. Test: in order A
   the front legs' mortises keep their pairing, and the recogniser still finds the front apron joint (Task 3).
5. **Selection without the back legs:** only the rail and front-left selected. The back legs get no new mortise through the union
   that re-pairs a spare. Covered by fu 942 M3's `extra` reporting; assert no throw and an honest note (Task 3).

---

### Task 1: Share the mortise-box test

**Files:**
- Modify: `src/document/mortises.ts` (add the two functions), `src/document/aprons.ts:510-522,1862-1875` (remove them; import)
- Test: `src/document/mortises.sameBox.test.ts` (new)

**Interfaces:**
- Produces: `export function mortisesAgree(a: Omit<Mortise, 'id'>, b: Omit<Mortise, 'id'>): boolean` and
  `export function sameMortiseBox(b: Board, x: Mortise, y: Mortise): boolean` in `mortises.ts`. Bodies moved verbatim, doc
  comments kept, `sameBox` renamed. `MORTISE_FIELDS` and `DIMS` imported where they live.

- [ ] Step 1: Test `sameMortiseBox`. A mortise and the same box written from `alongFrom: 'max'` (station `b[along] − station`)
  agree. Depth +1/16 does not. Ids are ignored.
- [ ] Step 2: Run it. It fails (no export).
- [ ] Step 3: Move both functions. `aprons.ts` imports them, with every call site unchanged but the rename.
- [ ] Step 4: Run `npx vitest run src/document/mortises.sameBox.test.ts src/document/apron src/exports.test.ts src/layers.test.ts`,
  then `npm run build`. All pass.
- [ ] Step 5: Commit `refactor(fu 940): mortisesAgree and sameMortiseBox move to mortises.ts`.

### Task 2: fu 922 clears several existing mortises

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (the fu 922 block in `corners()`, ~line 563–582)
- Test: `src/document/looseTenons.linked.test.ts` (new `describe`)

**Interfaces:** none new.

The rule: `hit` = existing mortises `m` such that `meets(withNew(withMortises(b, [m]), [e]), e)`. The entry must not meet the part
with no stored mortises: `!meets(withNew(withMortises(b, []), [e]), e)`; otherwise `continue` (step 8's). Every `m` in `hit` must be
blind, untilted, and head-on or square, else `continue`. Then `h = min(e.h0, min over hit of floorGrid(near_m − c − TOUCH))`. With
`|hit| = 1` this is today's rule exactly.

- [ ] Step 1: Failing test, unlinked. Build the turn-0 linked table and Add apron front (`addLooseApron`). Unlink it: shapes `[]`,
  boards from `worldParts` with `shape` deleted. Every leg now carries both width-face mortises as its own. Add the two side rails
  (`withRails(d, [PAIRS[2], PAIRS[3]])`). Loose tenon the joints with the side rails and four legs selected.
  - Expect `joints` 4 and `skipped` `[]`.
  - Every new leg mortise clears both stored ones: fault-free (`faultFree`).
  - The recogniser finds 6.
  - Today this skips all 4 (`would meet`): this is the unlinked outcome the change moves, pinned here.
- [ ] Step 2: Flip the linked pin "STORED aprons on the Shape (Add apron, front)…" (today 0 joints, 4 `would meet` skips). Its
  side contacts are thickness faces with no spare mortise on them, so this rule alone joins them: 4 joints, no skips, fault-free.
  Keep the mirrored `set` loop.
- [ ] Step 3: Test, tilted. Set `tiltAlong: 0.1` on one of the two stored width mortises of Front left (the unlinked doc). Expect
  Front left's side joint skipped with the `would meet` reason, as before.
- [ ] Step 4: Implement the rule above.
- [ ] Step 5: Run `npx vitest run src/document/looseTenon src/document/looseTenons src/document/looseAgain src/document/apron`. All
  pass. Any other changed expectation is a finding: report it and do not edit it to pass.
- [ ] Step 6: Mutate: restore `cause.length !== 1`. The Step 1 test must fail. Revert.
- [ ] Step 7: Commit `feat(fu 940): fu 922 clears several existing mortises`.

### Task 3: Re-use a spare union mortise

**Files:**
- Modify: `src/document/looseTenonPlan.ts`, `src/document/looseTenonText.ts` (new `looseDifferentMortise`)
- Test: `src/document/looseTenons.linked.test.ts`

**Interfaces:**
- Consumes: `sameMortiseBox` (Task 1); `looseOldMortises`, `claimedMortises` (`looseTenons.ts`).
- Produces: `Entry.reuse?: string` (the stored mortise's id); `export const looseDifferentMortise = (part: string) =>
  \`${part} already has a different mortise there\``, with a doc comment naming fu 940 and "copy review owed".

Code steps, in `planOnce`:
1. Before the joint loop, build `paired`: `Set<string>` of `` `${worldId}\u0000${mortiseId}` `` from `storedPairs`, both halves.
   Also build `claimed = claimedMortises(flat)`.
2. In the loop, before `faceBlocked`: for each side `s` whose world part is a union Shape user (`!opts?.noUnion &&
   byId-of-flat(s.b).shape !== undefined`, using `s.b.shape`), `cands[w] = looseOldMortises(j, claimed)[w].filter(not paired on
   s.b.id)`. `faceBlocked` is then called on `{ ...s, b: withMortises(s.b, mortisesOf(s.b).filter(not a cand)) }` for that side.
   Keep `candsOf: Map<number /*joint*/, [Mortise[], Mortise[]]>` for taken joints with any candidate.
3. After the face rule's loop, before steps 7–8, for each live joint in `candsOf` and each side `w` with candidates:
   - Take the side's entries `es`. A one-to-one match is each `e` paired with a distinct candidate `m` where
     `sameMortiseBox(e.s.b, { ...mortiseOf(doc, e, c), depth: m.depth }, m)`. Depth then follows the joint's own rule:
     - a Domino (`e.domino`): already exact through the box;
     - `f.depth !== null`: `|m.depth − c − e.h0| ≤ EPS`;
     - Auto: `m.depth − c ≤ e.h0 + EPS`.
   - The match must cover every entry and every candidate, else `skipTaken(joint, looseDifferentMortise(s.b.name))`.
   - On a match, each `e` gets `e.reuse = m.id`, `e.id = m.id` and `e.h0 = m.depth − c`.
4. Reused entries are stored mortises:
   - `withNew` and `fresh` append only `!e.reuse` entries (filter inside `uniq`'s callers, not `uniq`).
   - The fu 922 pass, the planned-pairs corner loop, `short`/`least` and every stagger skip reused entries.
   - A joint with any reused entry is never staggered: where a stagger would be tried for it, skip it with the same reason the
     Shape-user (`unstaggered`) path gives.
   - Step 8 still judges every entry (`mortiseFaults` excludes by id, so the stored one is judged once, against the new ones).
5. Step 10 and `extra` are unchanged; the reused entry's world centre is the stored one's.

- [ ] Step 1: Failing tests (all in a new `describe('fu 940: Add apron then Loose tenon the joints on linked legs')`):
  - For each of `ARRANGEMENTS` plus the mixed-mirrored set `['Back left']`, × `null`/`'5x30'`: order A, i.e. `addLooseApron` front,
    then `withRails(d, PAIRS.slice(1))`, all selected:
    - `skipped` `[]`, `joints` 6, `looseTenonJoints` 8, `faultFree`, `'extra' in lp` false;
    - every mortise stored before the action is still there with the same id and `mortisesAgree` numbers;
    - order B (Loose tenon the front, then `addLooseApron` ×3) also gives 8. Log any `legSig` difference between the two orders
      (`console.info`, not an assertion) and report it.
  - Typed depth: order A on turn 0 shop-made with `depth` typed equal to the stored half-depth (`m.depth − c`) joins the back rail.
    Typed 1/16" deeper skips the back rail with `looseDifferentMortise('Back left')` (or right) as its reason.
  - A deeper stored mortise on Auto: build order A, then set the Shape's spare mortise depth to `h0 + c + 1/16` (raise it past
    Auto). The back rail is skipped with the different-mortise reason.
  - Unlinked order A with a hand-placed spare mortise copied onto Back left's contact face still skips with
    `looseAlreadyJoined`'s reason (byte for byte).
  - `noUnion`: `looseAgainPlan` on order A's document gives today's refusal (inline snapshot taken BEFORE the change).
- [ ] Step 2: Run them. They fail (skips `already joined`).
- [ ] Step 3: Implement steps 1–5 above.
- [ ] Step 4: Run the four suites from Task 2, then `npx vitest run` and `npm run build`. All pass.
- [ ] Step 5: Mutate, each must fail a test, then revert:
  - drop the per-part `paired` filter;
  - move the match after steps 7–8;
  - drop the Auto `≤ h0` condition;
  - append reused entries in `fresh`.
- [ ] Step 6: Commit `feat(fu 940): Loose tenon the joints re-uses a matching spare mortise on linked legs`.

### Task 4: Records

**Files:** `docs/invariants.md` (inv 71 full text), `CLAUDE.md` (inv 71 condensed, test count, follow-up range), `docs/follow-ups.md`
(940 status; new 944 copy review of `looseDifferentMortise`), `docs/module-map.md` (`mortises.ts` gains the two helpers),
`docs/browser-verification-loose-mix-linked.md` (rows to run).

- [ ] Step 1: inv 71: "An EXISTING mortise is fixed (fu 922): a new one meeting it head-on, or SQUARE, is shortened alone" becomes
  "...meeting one or more, each head-on or SQUARE, is shortened to clear every one (fu 940)". Add: "On a Shape user a spare union
  mortise (unpaired on that part) at a contact is RE-USED when the planned one is its box, depth at most Auto's (a typed depth
  exactly), never moved; else the joint is skipped (fu 940)." Make the same edit in both files; the PROHIBITIONs are untouched.
- [ ] Step 2: The browser rows:
  1. On a linked table, Add apron the front, then Loose tenon the joints on the other three rails with every part selected: 6
     joints, no skips; the Plans list shows 8 loose tenons.
  2. The same with 5x30.
- [ ] Step 3: Commit `docs(fu 940): invariants, follow-ups, browser rows`.
