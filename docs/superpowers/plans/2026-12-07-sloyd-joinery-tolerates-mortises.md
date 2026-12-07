# Joinery tolerates tenons and mortises — Implementation Plan (fu 905, round 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add joinery, Repair and a joined Refine stop refusing a project with a rect tenon or a mortise; such parts are left alone, no pocket meets a mortise, and an already loose-tenoned contact is never sent to the model.

**Architecture:** Delete the whole-project `rectJointRefusal` step. Widen `recipes.ts`' joinery-local `jointed` predicate (the box-joint/dovetail "left alone" machinery) to rect-tenoned and mortised parts. Let `featureZones`' existing mortise rule run. Add ONE site-narrowing helper that fixes already loose-tenoned sites as butt, used by `runJoinery` and by the dialog's estimate in `App.tsx`.

**Tech Stack:** TypeScript, Vitest; `npm run build` is the typecheck gate.

**Spec:** `docs/superpowers/specs/2026-12-07-sloyd-joinery-tolerates-mortises-design.md` (read it; this plan argues from it).

## Global Constraints

- Branch `joinery-tolerates-mortises` off `master`; merge locally `--no-ff`, no PR. Stage explicit paths; NEVER `git stash`.
- A project with no rect tenon and no mortise is byte for byte as before on every path (runJoinery, Repair, Refine, the estimate).
- `cornerJointed` (`leanKeep.ts`) is NOT changed; the widening is joinery-local (inv 56 territory).
- Generate's `DESIGN_SCHEMA` and `JOINT_SCHEMA`/`JOINERY_PROMPT` unchanged. No schema bump.
- No existing check, gate or fault rule is weakened to let a result pass.
- Copy, verbatim (draft for the copy review):
  - left alone: `` `${part} has a tenon or mortise, so joinery leaves its size and place alone` ``
  - already loose-tenoned: `` `${enter} → ${receive}: left as it is — already joined with a loose tenon.` ``
- Tests that pinned the refusal are REWRITTEN to the new behaviour, never just deleted.
- Mutate every new test (CLAUDE.md): each task names its mutation; a test that survives its mutation is not done.
- `npm run build` before claiming anything compiles; `npm test` before each commit of a task (timing guards: re-run quiet).

## Review Focus

1. **A LINKED mortised pair** (mortises on a Shape, two users): `flatDocument` resolves them, so the left-alone rule and D4 must see each user. Pinned in Task 1 (left alone through a Shape) and Task 2 (an already-loose site on Shape users).
2. **A copied assembly** (legs in a definition placed twice, `flatDocument` path names `Base › Leg`): sites are per placement, and D4's pair must match the site's own flat indices, never another placement's. Pinned in Task 2.
3. **A FAULTED mortise half** (`looseTenonJoints` drops faulted candidates): the site is then NOT already joined, and must fall back to today's ruled-out line, never be sent with a pocket into the mortise. Pinned in Task 2.
4. **A Domino pair** (`Mortise.domino` on both halves): recognised like any loose pair; same D4 line. Pinned in Task 2.
5. **A mortised part as a carried RIDER or trimmed third part of a rabbet unit** (no featureZones event watches moves): D2 must refuse the unit with the left-alone sentence, nothing moved. Pinned in Task 1.

---

### Task 1: Left alone (spec D2)

**Files:**
- Modify: `src/generate/joints/recipes.ts` (~lines 90–100: `jointed`, `leftAlone`)
- Modify: `src/document/rectTenonText.ts` (add the sentence)
- Test (create): `src/generate/joints/mortisedLeftAlone.test.ts`

**Interfaces:**
- Produces: `rectJointedLeftAlone(part: string): string` in `rectTenonText.ts` (the left-alone copy above).
- `recipes.ts`: `const jointed = (b: Board) => cornerJointed(b) || hasRectTenons(b) || hasMortises(b)`; `leftAlone(b)` = box-joint sentence if `fingerSets(b).length > 0`, else dovetail sentence if `hasDovetails(b)`, else `rectJointedLeftAlone(b.name)`. Update the `jointed` doc comment (spec D2's reasons: a resize moves mortise stations, `resizeEnd` does not rebase them; a move takes a pair off its partner).

Tests call `applyJoints(flat, sites, choices)` directly (it never calls the refusal), with sites from `findSites` and explicit `JointChoice`s.

- [ ] **Step 1: Write the failing tests** in `mortisedLeftAlone.test.ts`, each asserting `skipped`/refusal reason equals `rectJointedLeftAlone(<name>)` and the left-alone part's stored board (`JSON.stringify` of the flat board) is unchanged in the result:
  - `a mortised rail is not grown at an end its mortise does not touch` — rail between two posts, one `Mortise` on its broad face mid-length (touching neither end); choose `mortise-tenon` at both sites → both skipped with the sentence; posts get no pocket.
  - `a rect-tenoned part is not grown` — a rail with one `RectTenon` at `max` and a plain `min` end butting a post; `dado` at the `min` site → skipped.
  - `a mortised panel is not moved into a rabbet` — case sides + a thin back carrying a `Mortise`; `rabbet` → refused with the sentence, back's position unchanged.
  - `a mortised rider or trimmed part refuses the rabbet unit` (Review Focus 5) — the back plain, a mortised shelf the back's move would trim → refused with the shelf's sentence.
  - `a mortised part is not moved by a half-lap` — two crossing equal-thickness stretchers, one mortised → refused.
  - `a pocket INTO a mortised receiver away from its mortise is still cut` — plain rail into a post whose mortise is 10" away → `mortise-tenon` applied; post's `mortises` byte-identical.
  - `a linked mortised part (Shape) is left alone through every user` (Review Focus 1) — two rails linked by `linkByRole` with the mortise on the Shape; both skipped, each named.
  - `box-jointed and dovetailed parts keep their own sentences` — a part with both a dovetail and a mortise is named by the dovetail sentence (order: box, dovetail, rect).

- [ ] **Step 2: Run, verify they fail**
  Run: `npx vitest run src/generate/joints/mortisedLeftAlone.test.ts`
  Expected: FAIL (grown/moved; the pocket test passes already).

- [ ] **Step 3: Implement** `rectJointedLeftAlone` and the widened `jointed`/`leftAlone` as in Interfaces.

- [ ] **Step 4: Run the new file and `src/generate/` whole** — all PASS (no existing test has a mortised part reaching `applyJoints`).

- [ ] **Step 5: Mutate** — drop `|| hasMortises(b)`: the mortised cases fail; drop `|| hasRectTenons(b)`: the rect-tenon case fails; swap the sentence order: the last case fails. Restore.

- [ ] **Step 6: Commit** `feat(fu 905): joinery leaves a tenoned or mortised part's size and place alone`.

### Task 2: Already loose-tenoned sites (spec D4)

**Files:**
- Create: `src/generate/joints/alreadyJoined.ts`
- Modify: `src/document/ruledOutText.ts` (add the line)
- Modify: `src/generate/run.ts` (`runJoinery`: ~line 490; `ruledOutLines`; `joineryShape` ~line 580)
- Modify: `src/App.tsx` (~line 119: the dialog's `featureAllowed` call)
- Test (create): `src/generate/joints/alreadyJoined.test.ts`

**Interfaces:**
- Produces: `alreadyLooseLine(enter: string, receive: string): string` in `ruledOutText.ts`.
- Produces: in `alreadyJoined.ts`:
  ```ts
  export interface NarrowedSites { sites: Site[]; ruledOut: RuledOut[]; loose: number[] /* site ids already loose-tenoned */ }
  export function narrowSites(flat: FlatDocument, found: readonly Site[]): NarrowedSites
  ```
  `narrowSites` = `featureAllowed(flat, found)`, then for every site whose `{enter, receive}` equals some `looseTenonJoints(flat)` joint's `{a, b}` (either order): `allowed: ['butt']`, its `ruledOut` entries removed, id pushed to `loose` (site order). It calls `looseTenonJoints` once, and only after `hasMortises` holds for some flat board (else `loose: []` and the result is exactly `featureAllowed`'s: byte-for-byte rule).
  Why parts-equality is "across that contact": two axis-aligned part boxes touch on at most one plane, and the recogniser requires the two mouths to coincide, so a pair between a site's two parts lies on that site's contact. State this in the helper's doc comment.
- `runJoinery` and `App.tsx` call `narrowSites` in place of `featureAllowed` (App's try/catch kept around it). `ruledOutLines` gains the `loose` ids: one `alreadyLooseLine` per loose site, in site order, at the place its ruled-out line would be. A loose site is `buttOnly` and newly so, so `leftButt` already keeps it out of `open` and out of `joineryShape` — check `leftButt` (it compares to the RAW site, which still offers its kinds) rather than assume.

- [ ] **Step 1: Write the failing tests** in `alreadyJoined.test.ts`. Fixture: two 1-1/2" posts (x = ±6, 30 long), a 10-1/2" rail butting them at y = 10 loose-tenoned with `looseTenonPlan(base, ['pa','pb','ra'], AUTO)` (2 joints), and a plain lower rail at y = 3 — the measured probe of the spec.
  - `narrowSites fixes the loose rail's two sites as butt and reports them` → `loose` = the rail's two site ids; their `allowed` = `['butt']`; no `ruledOut` entry for them; the lower rail's sites keep `['mortise-tenon','dado','butt']`.
  - `runJoinery sends only the open sites and notes the loose ones` — fake client (as `tapers.test.ts`) answering `mortise-tenon` for the lower rail; assert the first user message (`siteMessage`) names only `Lower`, `notes` contains `Rail → Post A: left as it is — already joined with a loose tenon.` and the Post B line, and every flat board's `mortises` is byte-identical to the input. (Needs Task 3's refusal removal: write it now `it.todo`-free but expect FAIL until Task 3; or place it in Task 3 — implementer's choice, stated in the commit.)
  - `the estimate counts only the open sites` — `joineryEstimateUsd(client, doc, narrowSites(flat, findSites(flat)).sites)` equals the estimate over a doc without the loose rail.
  - `a faulted half is not already joined` (Review Focus 3) — shrink one rail mortise's `depth` to fault it (`mortiseFaults` non-empty); that site is NOT in `loose` and keeps the ruled-out `mortises` line.
  - `a Domino pair is already joined` (Review Focus 4) — plan with `domino: '5x30'`; both sites in `loose`.
  - `Shape users and copied placements` (Review Focus 1, 2) — the frame as a definition placed twice: `loose` holds each placement's own two sites, and no site pairs a rail of one placement with a post of another.
  - `a pocket meeting ANOTHER joint's mortise keeps today's ruled-out line` (spec D3, precedence) — a third rail entering Post A from the adjacent face at the rail's height: its `mortise-tenon` is ruled out by `mortises` (Post A's), its site not in `loose`, and its line is `ruledOutLine`'s, not `alreadyLooseLine`.
  - `a cut-tenoned contact makes no site` — the `rectTenonsRefine.test.ts` stool shape: `findSites` has no site with `Rail`.
  - `no mortise, no change` — a mortise-free doc: `narrowSites(flat, found)` `toEqual(featureAllowed(flat, found))` with `loose: []`, and `looseTenonJoints` not called (spy).

- [ ] **Step 2: Run, verify they fail** — `npx vitest run src/generate/joints/alreadyJoined.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement** `alreadyLooseLine`, `narrowSites`, and the `run.ts`/`App.tsx` call sites.

- [ ] **Step 4: Run** the new file, `src/generate/`, `src/App.test.tsx`, `src/panels/JoineryDialog.test.tsx` → PASS (except the `runJoinery` case if deferred to Task 3).

- [ ] **Step 5: Mutate** — match on `a` only (not either order): a fixture with the pair stored `b`-first fails; drop the faulted-candidate reliance by marking every parts-matched site loose regardless of `looseTenonJoints` (use `hasMortises` on both): the faulted test fails; skip the `App.tsx` change: the estimate test fails if it goes through App's path (if it does not, add an `App.test.tsx` assertion that the dialog's site list omits the loose sites).

- [ ] **Step 6: Commit** `feat(fu 905): an already loose-tenoned contact is fixed as butt, never sent, and noted`.

### Task 3: The refusal comes off (spec D1)

**Files:**
- Modify: `src/generate/joints/tapers.ts` (delete `RECT_JOINT_TEXT`, `rectJointRefusal`; `joineryRefusal`'s chain; neighbouring comments at ~196, 235, 249)
- Modify: `src/generate/joints/repair.ts:~133` (chain), `src/generate/refine.ts:~95–99` (delete the step and its comment; import)
- Modify: `src/document/leanKeep.ts:~72–81` (`keptWhole` doc: "never reaches joinery (`rectJointRefusal`)" → joinery leaves it alone)
- Modify: `src/generate/joints/featureZones.ts:~63` (replace "Unreachable from the dialog and `runJoinery`…" with what reaches it now)
- Modify (rewrite tests): `src/generate/joints/tapers.test.ts:~685–735`, `src/generate/rectTenonsRefine.test.ts:~95`
- Check: `src/exports.allow.json` (remove the name if listed)

**Interfaces:** consumes Task 1 (`jointed`) and Task 2 (`narrowSites`). Produces nothing new.

- [ ] **Step 1: Rewrite the pinned tests to the new behaviour** (they fail on the current code):
  - tapers: `joinery joins around a tenoned part` — `joineryRefusal('joinery'|'repair'|'refine', docOf(top(), apron()))` is `null`; `runJoinery` with a fake client returns a result (not `refused`), `apron`'s and `leg`'s stored boards unchanged. Keep `runs after the round-tenon refusal` (the round-tenon sentence still wins). The linked-pair case: `joineryRefusal` null; the Shape's `rectTenons` unchanged in the result.
  - tapers Repair case: `repairDocument(docOf({ ...top(), cuts: [CUT] }, apron()))` — measure what it returns now and assert it (expected `null` or `REPAIR_REFUSAL`: the top's lone cut is unexplained; record which and why in the test's comment).
  - rectTenonsRefine: `a joined Refine (the seat dadoed) keeps the base and re-joins` — one or more calls, not refused; the Base's three parts byte-identical (`keptWhole`) in the result; the seat's recorded dado re-applied (or the outcome the gate gives, measured and stated).
  - Task 2's deferred `runJoinery` loose-frame test, if deferred.

- [ ] **Step 2: Run** them → FAIL with the old refusal text.

- [ ] **Step 3: Implement** the deletions and comment fixes. `grep -rn "rectJointRefusal\|RECT_JOINT_TEXT\|tenon or mortise yet" src` → only test/history hits gone; `docs/` hits are handled in Task 5.

- [ ] **Step 4: Run** `npm test` → all PASS; `npm run build` → clean (exports test included).

- [ ] **Step 5: Mutate** — put `rectJointRefusal` back in `joineryRefusal` only: the tapers joinery case fails; back in `plainForRefine` only: the Refine case fails.

- [ ] **Step 6: Commit** `feat(fu 905): Add joinery, Repair and a joined Refine no longer refuse a tenoned or mortised part`.

### Task 4: Read-back pins (spec D5)

**Files:**
- Test (create): `src/generate/joints/mortisedReadBack.test.ts`

**Interfaces:** consumes `plainForRefine`, `repairDocument`, `GATE_REFUSAL`, `REPAIR_REFUSAL`, `applyJoints`.

- [ ] **Step 1: Write the tests.** Fixture: the two posts + a plain rail joined by `applyJoints` with `mortise-tenon` at both sites (the rail GROWN), then a `Mortise` added to the rail's broad face (the "joined, then mortised" part).
  - `Refine refuses a grown-then-mortised part through its gate` → `plainForRefine(doc)` equals `{ refused: { reason: 'joints', message: GATE_REFUSAL } }`.
  - `Repair refuses it` → damage the doc as `repair.test.ts`' fixtures do (a duplicated cut on one post, an unexplained stray) and assert `repairDocument(doc)` is `{ refused: REPAIR_REFUSAL }`.
  - `a RECEIVER's mortise does not block the read-back` — the same frame with the mortise on a POST instead: `plainForRefine` returns `{ plain, joints }` with the two recorded joints, the post's `mortises` unchanged.

- [ ] **Step 2: Run** → expected PASS on arrival (the spec says the existing proofs refuse).

- [ ] **Step 3: Mutate and RECORD** — revert Task 1's widening locally: does the Refine test still refuse? Write the measured answer in the test's comment (spec D5: "if it does, the pin is not about D2 and says so"). Also measure, with the widening reverted, whether the round trip of the grown-then-mortised rail is exact (mortise world position before and after) and record it: it decides whether D5's refusal is protective or merely conservative, for the follow-up record.

- [ ] **Step 4: The property (spec Testing).** In `unjoin.property.test.ts`, add one family: an existing frame family with a `Mortise` added after `designToDocument` to one RECEIVING part, away from every contact (e.g. a leg's outer face). Its property is the file's own: any Add joinery output over a valid choice set reads back through `plainForRefine`, and the mortise is byte-identical in the output. Mutate: put the mortise where a default pocket lands, and check `featureAllowed` rules that kind out instead (the family must still read back).

- [ ] **Step 5: Commit** `test(fu 905): pin the read-back refusals for a part joinery grew and a mortise was later added to`.

### Task 5: Docs and the round's close

**Files:** `docs/invariants.md`, `CLAUDE.md`, `docs/module-map.md`, `docs/follow-ups.md`, `docs/history.md`, `docs/browser-verification-joinery-tolerates-mortises.md` (create).

- [ ] **Step 1:** Inv 41 (full text and condensed): drop the tenon-or-mortise refusal step; add "a part with a rect tenon or mortise is left alone like a box-jointed one (joinery-local; `cornerJointed` unchanged); no pocket meets a mortise; an already loose-tenoned contact is fixed as butt before the call (`narrowSites`)". Inv 67/71: one line each pointing at inv 41.
- [ ] **Step 2:** `module-map.md`: `alreadyJoined.ts` (new), tapers.ts loses `rectJointRefusal`, recipes `jointed`, featureZones' mortise rule reachable, run.ts/App.tsx call `narrowSites`.
- [ ] **Step 3:** `follow-ups.md`: 905 narrowed to round 2 (joinery CHOOSING a loose tenon); a new record-only entry: the other whole-project refusals (round tenons, miter slots, kerfs, face slots, compound cuts, lean) as candidates for the same pattern, plus Task 4's recorded measurement; a copy-review entry for the two new strings. Update CLAUDE.md's Status NEXT and follow-up count, test count.
- [ ] **Step 4:** Browser-check doc: on the dev server (user's Chrome, `localhost:5199`), a duplicate of a loose-tenoned table with plain stretchers → Add joinery (one paid run): stretchers joined, the loose joints' notes read as D4, mortises unchanged (Properties), no pocket through a mortise (section view).
- [ ] **Step 5:** `npm test`, `npm run build`; commit `docs(fu 905): round 1 invariants, module map, follow-ups, browser check`.
