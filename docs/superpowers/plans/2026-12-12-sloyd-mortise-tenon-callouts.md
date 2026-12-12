# Mortise-and-tenon Plans callouts (fu 714) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the Plans sheet, a cut rect tenon seated in a mortise keys as ONE joint line shared by both halves (one letter, one tag, counted per joint).

**Architecture:** A text helper composes the joint line from the tenon's and mortise's existing clauses (`rectTenonText.ts`). A per-trio lookup (`trioMortiseTenons`, `mortiseJoints.ts`) runs THE recogniser `mortiseJointsOf` over the trio's drawn parts. `partFeatures` takes it as an optional 8th argument and gives both halves the joint text plus `corner: joint`, so `planKeys`' existing `instancesOf` (JC-1–JC-5) merges them. `PlanTrio` builds and passes the lookup, as it does `fingerCorners`.

**Tech Stack:** TypeScript, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-sloyd-mortise-tenon-callouts-design.md`

## Global Constraints

- No schema change; no change to the cut list, Properties, part diagrams, Buying, viewport or any drawn line (`drawingIdentity` stays green).
- Byte for byte unchanged: every key line, tag and letter for a part with no seated pair, for an unseated or faulted half, and whenever `partFeatures`' new argument is absent.
- Pairs come ONLY from `mortiseJointsOf` (inv 67). No proximity test, no second recogniser.
- Joint words only when BOTH halves' parts are in the trio's `keyed` set; otherwise the plain line.
- Joint key (`corner`): `mt:${tenonPartId}|${tenonId}|${mortisePartId}|${mortiseId}`, world part ids of the trio's parts. One instance per world joint; never one instance across joints.
- Words (draft, to a copy review): `Mortise and tenon <T> × <W>: tenon <L> long — length includes it<tenon extras>; mortise <D> deep<mortise extras>`; `Round-edged mortise and tenon …` for `ends: 'round'`; `mortise through` for a through mortise. Tenon extras in order: wedge kerf clause, haunch clause, `; shoulders at the end-cut angle`, then `, flush` / `, proud <by>` / `, <by> short of the far face`. Mortise extras: chopping tilt (`tiltText`, `chopped`), turn, stepped slot (`stepWords`). NO position words.
- Each clause's words have ONE home: factor them out of `rectTenonText`/`mortiseText`; do not copy strings.
- Layer rule: `rectTenonText.ts` already imports `units`; `mortiseJoints.ts` must not gain a `→ units` edge (it produces no text).

## Review Focus

1. A Shape-linked apron table (linked legs, linked rails): one instance PER joint, `(N×)` counting joints, never a single merged tag (Task 3 test).
2. A seat whose partner is keyed in another trio (a leg inside an assembly figure, its rail in the piece trio): plain lines in both trios (Task 3 test).
3. A faulted half (e.g. a mortise faulted by a hand edit while its tenon is fine): plain lines on both halves, the fault suffix as today (Task 2 test).
4. A loose-tenon pair beside an M&T pair in one piece: the loose line unchanged, no mortise in both (Task 2 test).
5. Metric documents: the joint line reads in mm with the same grammar (Task 1 test).

---

### Task 1: The joint line's words

**Files:**
- Modify: `src/document/rectTenonText.ts` (`rectTenonText`, `mortiseText`, new export)
- Test: `src/document/rectTenonText.test.ts`

**Interfaces:**
- Produces: `mortiseTenonKeyText(tb: Board, t: RectTenon, mb: Board, m: Mortise, relation: ThroughRelation | null, units: Units): string`.

- [ ] **Step 1: Write the failing tests** in `rectTenonText.test.ts` (build a rail/post pair in the file, or reuse the file's own `rail`/`apron` helpers; the text helper does not need a seat, only the objects):
  - plain: tenon thickness 1/2, width 1/2, length 1; blind mortise depth 1-1/16 → `'Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise 1-1/16" deep'`.
  - haunched + stepped: the clause after `long — length includes it` is exactly what `rectTenonText` prints after it for the same tenon, and the clause after `mortise 1-1/16" deep` is `, ` + `stepWords(m, units, mb)`.
  - wedged through, relation `{ kind: 'flush' }`, through mortise: ends `…make 2 wedges per tenon, flush; mortise through`.
  - relation `{ kind: 'proud', by: 0.125 }` → contains `, proud 1/8"; mortise through`.
  - `ends: 'round'` → starts `Round-edged mortise and tenon `.
  - a tilted mortise (`tiltAlong` set) → the mortise clause carries the same `tiltText(…, 'chopped')` words `mortiseText` prints.
  - metric (`display: 'metric'`) → `'Mortise and tenon 13 mm × 13 mm: tenon 25 mm long — length includes it; mortise 27 mm deep'` (derive the mm values from `formatLength` at test time if rounding differs; assert the grammar literally).
  - REGRESSION: every existing `rectTenonText`/`mortiseText` expectation in the file still passes unchanged.

- [ ] **Step 2: Run** `npx vitest run src/document/rectTenonText.test.ts` — expect the new tests to FAIL (`mortiseTenonKeyText` not exported).

- [ ] **Step 3: Implement.** Factor `rectTenonText`'s tail after `length includes it` (kerfs, haunch, shoulders) into a private `tenonExtras(b, t, units, vertical)`, and `mortiseText`'s tilt + turn + step into a private `mortiseExtras(m, units, b, vertical)`; both originals call them so their output is unchanged. `mortiseTenonKeyText` composes the Global Constraints grammar from them plus `throughRelationText`. Doc comment: spec §4, draft words to a copy review.

- [ ] **Step 4: Run** the file, then `npx vitest run src/document src/panels` — all PASS (the factored originals print the same everywhere they are read).

- [ ] **Step 5: Mutate** — drop the `, ` before the relation, or swap the haunch and kerf clauses: at least one new test fails. Restore.

- [ ] **Step 6: Commit** `feat(plans): mortise-and-tenon joint line words (fu 714)`.

### Task 2: The per-trio lookup and the key

**Files:**
- Modify: `src/document/mortiseJoints.ts` (new export), `src/document/featureKeys.ts` (`partFeatures` 8th argument, the rect tenon loop in `jointFeatures`, the mortise loop)
- Test: `src/document/mortiseJoints.test.ts` (its fixtures `post`, `rail`, `sqTenon`, `mA`, `mB`, `plainWith`, `hs` already live there; add a `describe('trioMortiseTenons and the Plans key (fu 714)')`)

**Interfaces:**
- Consumes: `mortiseTenonKeyText` (Task 1).
- Produces:
  ```ts
  export interface TrioMortiseTenon { joint: string; tenonBoard: Board; tenon: RectTenon; mortiseBoard: Board; mortise: Mortise; relation: ThroughRelation | null }
  export function trioMortiseTenons(parts: readonly Board[], bandTypes?: readonly BandType[]): Map<string, TrioMortiseTenon>
  // keys `${partId}|tenon:${tenonId}` and `${partId}|mortise:${mortiseId}`, both halves → the SAME object
  export type MortiseTenonOf = (kind: 'tenon' | 'mortise', id: string) => TrioMortiseTenon | undefined;
  partFeatures(b, units, bandTypes?, relationOf?, slotJointOf?, fingerSetOf?, cornerOf?, mortiseTenonOf?: MortiseTenonOf)
  ```

- [ ] **Step 1: Write the failing tests:**
  - `trioMortiseTenons(plainWith([mA],[mB]).boards, bandTypes)` has 4 keys; `get('<rail id>|tenon:t0') === get('<Post A id>|mortise:ma')`; its `joint` is `mt:<rail id>|t0|<Post A id>|ma`; `relation` null.
  - An empty map, and `mortiseJointsOf` not reached, for parts with no mortise (assert size 0).
  - Key, both halves: with `lookup = (b) => (k, id) => map.get(\`${b.id}|${k}:${id}\`)`, the rail's `t0` feature and Post A's `ma` feature have the SAME text `'Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise 1-1/16" deep'` and the same `corner`; the `t1`/`mb` pair has another `corner`.
  - Absent 8th argument: every feature of all three parts deep-equals today's (call without it vs `JSON` of features computed before the change — assert `'corner' in f` false and the texts equal `rectTenonText`/`mortiseText` lines as the existing test at line ~607 does).
  - Unseated: move Post B by 1/8" so `mb` no longer seats `t1`: `t1` and `mb` keep their plain lines, no `corner`.
  - Faulted half (Review Focus 3): make `mb` faulted (e.g. depth past the post); `mortiseJointsOf` drops it; both plain, the fault suffix on the mortise as today.
  - Haunched/stepped (`hs()`): the joint line contains the haunch and step clauses; through-flush: a through `mA` with a tenon reaching the far face → the line ends `, flush; mortise through`.
  - Loose beside M&T (Review Focus 4): a third post pair joined by a loose tenon (two facing blind mortises, as in `looseTenons.test.ts`' fixture) keeps `Loose tenon, …`; none of its mortises appear in `trioMortiseTenons`.

- [ ] **Step 2: Run** `npx vitest run src/document/mortiseJoints.test.ts` — new tests FAIL.

- [ ] **Step 3: Implement** `trioMortiseTenons` over `mortiseJointsOf(parts, bandTypes)` with `relation = throughRelations(parts, bandTypes).get(relationKey(tenonPartId, tenonId)) ?? null` (compute `throughRelations` only when at least one pair exists). In `partFeatures`, pass `mortiseTenonOf` into `jointFeatures`: a rect tenon with a hit and no `rectTenonFaults` → `jointFeature(... mortiseTenonKeyText(...) ...)` plus `corner: hit.joint` (spread, as the box set does; never an `undefined` corner). In the mortise loop: a hit and no `mortiseFaults(b, m, bandTypes)` → push the joint feature (kind `'mortise'`, its own tag, the same true axis as today's line) with `corner`, and do NOT call `walk` for it; others go through `walk` unchanged. Keep the mortise's place in the key order.

- [ ] **Step 4: Run** the file, then `npx vitest run src/document src/panels/planKeys.test.ts` — all PASS.

- [ ] **Step 5: Mutate** — (a) drop the fault re-check on the mortise and fake a hit for a faulted mortise in a unit test: the faulted test fails; (b) key the map by `tenon:` for both halves: the mortise test fails. Restore.

- [ ] **Step 6: Commit** `feat(plans): per-trio M&T lookup and joint key (fu 714)`.

### Task 3: PlanTrio plumbing, instances, and records

**Files:**
- Modify: `src/panels/PlanFigure.tsx` (`PlanTrio`), `src/panels/planKeys.test.ts` (new describe), `src/panels/PlansSheet.test.tsx` (one sheet-level case)
- Docs: `docs/module-map.md` (`mortiseJoints.ts`, `featureKeys.ts`, `rectTenonText.ts`, `PlanFigure.tsx` entries), `docs/invariants.md` + `docs/invariants-condensed.md` (inv 67: one sentence — the Plans key reads seated pairs per trio through `trioMortiseTenons`, a reader of `mortiseJointsOf`), `docs/follow-ups.md` (fu 714 Status: built on branch; new fu for the copy review of spec §4's words, owed to the user, ask the user; update the "Owed to the user (index)"), `src/exports.allow.json` only if `src/exports.test.ts` demands (it only shrinks).

**Interfaces:**
- Consumes: `trioMortiseTenons`, `MortiseTenonOf`, `partFeatures`' 8th argument (Task 2).

- [ ] **Step 1: Write the failing tests** in `planKeys.test.ts`, modelled on the box-joint corner describe (its `trio` helper and `planKeys(…, 10, SIZE)`):
  - The plain fixture (two posts, one rail, both ends seated; build it in the test file): `plan.lines.map(l => l.shown)` equals `['Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise 1-1/16" deep (2×)']`; two tags, both `A`. Without the lookup: today's separate tenon and mortise lines.
  - Review Focus 1: four rails between four posts in a square (or two copies of the fixture side by side with Shape-linked rails, if the fixture tools make linking simple): lines count JOINTS (`(N×)` = number of seated pairs) and there are N tags.
  In `PlansSheet.test.tsx` (Review Focus 2): a piece whose legs live in a definition (an assembly figure) and whose rail is in the piece: neither trio prints `Mortise and tenon`. If building that fixture costs more than the test is worth, assert it at the `PlanTrio` level instead (a trio whose `keyed` holds only the rail prints the plain tenon line).

- [ ] **Step 2: Run** them — FAIL.

- [ ] **Step 3: Implement** in `PlanTrio`: `const mts = useMemo(() => (keyed ? trioMortiseTenons(parts, bandTypes) : null), [parts, bandTypes, keyed])`, and pass each keyed part `(k, id) => { const j = mts?.get(\`${b.id}|${k}:${id}\`); return j && keyed.has(j.tenonBoard.id) && keyed.has(j.mortiseBoard.id) ? j : undefined; }` as `partFeatures`' 8th argument; add `mts` to the features memo deps.

- [ ] **Step 4: Run** `npm test` (all) and `npm run build` — all pass (a timing guard failing under load: re-run it alone).

- [ ] **Step 5: Docs** as listed in Files; commit `feat(plans): M&T joints key as one instance on Plans (fu 714)`.

The live browser check (dev server, the user's Chrome; `docs/browser-verification-mortise-tenon-callouts.md`) follows the final review, run by the controller.
