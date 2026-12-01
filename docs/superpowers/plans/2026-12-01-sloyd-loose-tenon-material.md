# A picked loose-tenon material (fu 900) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Loose tenons section picks the tenon's material; it is stored on both mortises of each pair and read by the cut list, Buying, weight, drawn halves and Properties.

**Architecture:** `Mortise.material?` (schema 47), gated in the loader like a key kerf's `material`; `looseTenonOf` is the ONE reader (both halves alike, else part A's). The planner writes the pick; Again keeps a stored one through a `materialFor` hook beside `dominoFor`. Everything downstream already keys on `looseTenonOf(...).material`.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-sloyd-loose-tenon-material-design.md` (read it whole; its §9/§10 calls C1–C11 govern).

## Global Constraints

- Work on branch `loose-tenon-material` off `master`; merge locally with `git merge --no-ff` (no PRs). Deploy only on the user's explicit "merge and deploy".
- **G5, byte for byte:** with no pick, NO mortise carries a `material` key (never `undefined`), and the cut list, weight, drawing, `mortiseValues` and Plans are unchanged.
- `CURRENT_VERSION` becomes **47**; a v48 file is refused.
- The material is never a joint condition: `looseTenonJoints` is untouched.
- Copy strings go in `src/document/looseTenonText.ts` (a copy review follows the round; draft words are fine).
- `npm test` does not typecheck: run `npm run build` before claiming a task compiles. Stage explicit paths; never `git stash`.
- Mutate each refusal/ordering test (CLAUDE.md working agreement): break the rule, watch the test fail, restore.

## Review Focus

1. **A picked CUSTOM material, then the user deletes it in the Materials dialog** → refused while a mortise names it (the store's `materialUses` check), never a dangling id. Test in Task 1.
2. **A mirrored instance or Shape users of a picked joint** → the material rides through `mirrorMortise` and write-back unchanged; the copy's tenon reads the same material. Test in Task 3.
3. **Hand-edited file: only one half carries `material`, or they differ** → part A's material, no fault. Test in Task 2.
4. **Domino pair with a pick** → off the cut list still; weight uses the pick. Test in Task 2.
5. **Again on a joint with old picked mortises while the panel says `Same as the part`** → keeps; with a panel pick → replaced; a kept (skipped) joint untouched. Test in Task 3.

---

### Task 1: Schema 47 — the stored field, its gate and its uses

**Files:**
- Modify: `src/document/types.ts` (`Mortise`, after `domino`)
- Modify: `src/document/mortises.ts:18-26` (`MORTISE_FIELDS`, `OPTIONAL_KEYS`)
- Modify: `src/document/document.ts` (`validateMortises` gains `known`, caller at ~1426 passes it; `CURRENT_VERSION` 47; the v47 doc-comment paragraph after v46's)
- Modify: `src/document/materials.ts:138-153` (`materialUses`)
- Modify: every test asserting `version` 46 / a "v47 is refused" case (see `git show 0d813918 --stat` for the list the last bump touched: `document*.test.ts`, `dominoLoad.test.ts`, `hardwareLoad.test.ts`, `bandingLoad.test.ts`, `profilesLoad.test.ts`, `guideLines.test.ts`, `obliqueLines.test.ts`, `placedDimensions.test.ts`, `linksToShapes.test.ts`, …); grep for `toBe(46)` and `version: 47`.
- Test: create `src/document/looseMaterialLoad.test.ts`

**Interfaces:**
- Produces: `Mortise.material?: string` (declared LAST in the interface); `mortiseValues` appends `material=<id>` only when present.

- [ ] **Step 1: Write the failing tests** in `looseMaterialLoad.test.ts` (pattern: `dominoLoad.test.ts`' `raw`/`loadMortises` helpers, version 47):
  - `keeps a built-in material on a mortise` → loaded mortise has `material: 'maple'` (use a built-in id from `MATERIALS`).
  - `keeps a custom material the document carries` → a `m-s-…` custom in `materials` and on the mortise: kept, and `doc.materials` still holds it.
  - `drops an unknown material id, keeps the mortise` → `material: 'm-s-nope'` → mortise present, `'material' in m === false`.
  - `drops a non-string material, keeps the mortise` → `material: 3`.
  - `a v46 file with no material loads unchanged but for version` → `version` 47, mortises deep-equal.
  - `a v48 file is refused` → `migrateDocument` throws `DocumentError`.
  - `mortiseValues is unchanged without material and differs with it` → `mortiseValues(m)` equals the pre-change string for a fixture mortise (hard-code the expected string computed on master), and `sameMortise(m, {...m, material: 'maple'}) === false`.
  - `materialUses counts a mortise's material` → on a part, a definition's part and a Shape's `mortises`.
  - `the store refuses deleting a custom material only a mortise names` → follow the existing material-delete refusal test in `src/store/` (grep `materialUses` in `store.ts:2133`) with the only use being a mortise.

- [ ] **Step 2: Run** `npx vitest run src/document/looseMaterialLoad.test.ts` — Expected: FAIL (field dropped / version 46).

- [ ] **Step 3: Implement.** `validateMortises(raw, known: ReadonlySet<string> = BUILT_IN_MATERIAL_IDS)`; a string in `known` → `...{ material }` LAST in the pushed object, else no key (copy `validateMiterKeys`' line 931). `MORTISE_FIELDS` gains `material: true`; `OPTIONAL_KEYS` gains `'material'` last. `materialUses` adds `b.mortises?.[].material` for parts (root and definition) and `s.mortises` for Shapes, beside the slot/kerf lines. `CURRENT_VERSION = 47` with a v47 paragraph (spec §3's harm text).

- [ ] **Step 4: Update the version-literal tests** (46 → 47; "v47 is refused" → "v48 is refused"). Run `npm test` — Expected: all pass.

- [ ] **Step 5:** `npm run build` — Expected: clean. Commit: `git add <paths>; git commit -m "feat(fu 900): schema 47 — a mortise's picked tenon material, gated and counted as a use"`.

### Task 2: The pair's material and the weight

**Files:**
- Modify: `src/document/looseTenons.ts` (`dominoMark`'s neighbourhood: new helper; `looseTenonOf`; `looseFills`; doc comments of `looseTenonOf`, `looseFills`, `looseTenonHalves`)
- Modify: `src/document/purchase.ts` (the stale "part A's material, so always a group's" comment only)
- Test: create `src/document/looseTenons.material.test.ts`; extend `src/document/weight.looseTenons.test.ts`

**Interfaces:**
- Consumes: `Mortise.material` (Task 1).
- Produces: `LooseTenon` gains `picked: boolean` (true when the material came from storage, C10) — `export interface LooseTenon { thickness; width; length; material: string; picked: boolean }`. Helper `pairMaterial(ma: Mortise, mb: Mortise, a: Board): { material: string; picked: boolean }` (module-private).

- [ ] **Step 1: Write the failing tests** (`looseTenons.material.test.ts`, on `doorFrame()` + `withMortisePatch` from `looseTenonFixtures.ts`; give part A oak and part B walnut with `withBoardPatch`):
  - `both halves maple → maple, picked` (`looseTenonOf(...).material === 'maple'`, `picked === true`).
  - `only one half picked → part A's, not picked`.
  - `halves disagree → part A's, not picked`.
  - `no pick → part A's, not picked, byte for byte` (the whole `LooseTenon` equals master's plus `picked: false`).
  - `a Domino pair takes the pick` (`dominoDoorFrame` + both halves `material`): `looseTenonOf` material is the pick; `dominoOf` still names the size.
  - `the cut list row reads the pick` → `cutList(doc)`'s loose tenon row `material === 'maple'`, and a Domino pair with a pick still has no row.
  - `a pick equal to part A's material is still picked` (C10).
  In `weight.looseTenons.test.ts`:
  - `three woods: oak A, walnut B, maple tenon → both sides fill in maple` (`looseFills` returns one entry per joined mortise on BOTH parts, `material: 'maple'`, volumes `T × W × (depth − c)`).
  - `tenon equals A's (picked) → only B fills` (same as unpicked).
  - `one-material project with a maple pick still fills` (the early return must not swallow it, C11) — every part oak, pick maple → both sides fill.
  - `one-material project, no pick → empty map` (unchanged).
  - `a Domino pair with a maple pick fills both sides in maple at h = l / 2` (Review Focus 4).

- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.material.test.ts src/document/weight.looseTenons.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement.** `pairMaterial`: both `material` defined and equal → `{ material: ma.material, picked: true }`, else `{ material: a.material, picked: false }`. `looseTenonOf` uses it on both branches (Domino and shop-made). `looseFills`: the early return now requires every part one material AND no paired mortise storing a material that differs from it (or the simpler "no mortise in the flat document stores a material"; either is C11-correct). Per pair, for each side X ∈ {A, B}: push a fill `{ volume: T × W × h_X, material: t.material }` when `t.material !== X.material` (`h_X` = that side's `depth − c`, or `l / 2` for a Domino, as today). Update the stale comments.

- [ ] **Step 4: Mutate** the "both alike" condition (read `ma.material` alone) → the "disagree" test fails; restore. Mutate the early return back to master's → the one-material test fails; restore. Run `npm test` — Expected: all pass.

- [ ] **Step 5:** `npm run build`; commit `feat(fu 900): looseTenonOf reads a picked material (both halves alike), weight fills each side the tenon's wood differs from`.

### Task 3: The planner and Again

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`LooseFields`, `Entry`, `mortiseOf`, `agreeMortises`, `looseTenonPlan`'s `opts`)
- Modify: `src/document/looseAgain.ts` (`Job` gains `material`, passes `materialFor`)
- Modify: every `LooseFields` literal (`domino: null` → add `material: null`; 14 files, grep `domino: null`)
- Test: create `src/document/looseTenons.materialPlan.test.ts`

**Interfaces:**
- Consumes: Task 1's field; Task 2's `looseTenonOf(...).material`.
- Produces: `LooseFields { thickness; width; depth; count; domino; material: string | null }`; `looseTenonPlan(doc, ids, f, opts?: { only?; thicknessFor?; dominoFor?; materialFor?: (j: ButtJoint) => string | null | undefined })` — `undefined` means "use `f.material`".

- [ ] **Step 1: Write the failing tests** (on `plainDoorFrame()` via the store's `looseTenonButts`/`looseTenonAgain`, as `looseTenons.again.test.ts` does):
  - `a pick writes material on both halves of every pair` (every planned mortise has `material === 'maple'`; `looseTenonOf` reads maple).
  - `no pick writes no material key` (no planned mortise has an own `material` property: `'material' in m === false`).
  - `a Domino plan with a pick writes both domino and material`.
  - `Again with Same as the part keeps a stored maple` (plan maple, Again with `material: null` → still maple both halves).
  - `Again with a pick replaces it` (plan maple, Again with `'ash'` → ash).
  - `Again on a mixed joint (halves differ, hand-edited) with no pick writes none`.
  - `a kept (skipped) joint keeps its old material` (reuse `looseTenons.again.test.ts`' skip fixture).
  - `a mirrored instance's tenon reads the same material` and `a Shape's other user reads it` (reuse the mirrored/linked fixtures in `looseTenons.plan.test.ts`; Review Focus 2).
  - `copies disagreeing only in material refuse as disagreeing` — `agreeMortises` compares `material` (C9): construct via the definitions fixture used for `agreeMortises`' existing test.

- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.materialPlan.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement.** Per joint: `const askedM = opts?.materialFor?.(j); const material = askedM === undefined ? f.material : askedM;` carried on `Entry` (`material?: string`); `mortiseOf` appends `{ material }` LAST (after `domino`) when defined. `agreeMortises` adds `m.material !== n.material`. `looseAgainPlan`: a `Job.material` = the shared stored material when both sides hold old mortises and every one stores the same `material`, else `undefined`; pass `materialFor: (j) => f.material !== null ? undefined : J.get(jointKey([j.a, j.b]))?.material ?? null` — i.e. with a panel pick, `undefined` (use the pick); without, the kept material or `null` (none).

- [ ] **Step 4: Mutate** `materialFor` to ignore the kept material → the keep test fails; restore. Run `npm test` — Expected: all pass. `npm run build` clean.

- [ ] **Step 5:** Commit `feat(fu 900): Loose tenon the joints writes a picked material on both halves; Again keeps a stored one`.

### Task 4: Panel select and the Properties row

**Files:**
- Modify: `src/panels/LooseTenons.tsx` (a `Material` select after `Tenon`)
- Modify: `src/document/looseTenons.ts` (`LooseLock` gains `material?: string`, set from `looseTenonOf(...)` when `picked`)
- Modify: `src/document/looseTenonText.ts` (`looseMortiseRow`, `dominoMortiseRow` gain an optional material label; `LOOSE_FIELD_MATERIAL = 'Material'`, `LOOSE_MATERIAL_SAME = 'Same as the part'`)
- Modify: `src/panels/RectTenons.tsx:271` (pass the catalog label of `partner.material`)
- Test: extend `src/panels/LooseTenons.test.tsx`, `src/panels/RectTenons.loose.test.tsx`, `src/panels/RectTenons.domino.test.tsx`

**Interfaces:**
- Consumes: `LooseFields.material` (Task 3), `LooseTenon.picked` (Task 2).
- Produces: `looseMortiseRow(partner: string, via?: string, material?: string)`, `dominoMortiseRow(size, partner, via?, material?)`; draft words `for a maple loose tenon into Left stile`, `for a maple Domino 5 × 30 into Left stile` (the label lower-cased as the catalog prints it; copy review owns the final words). Without `material` the strings are byte for byte today's.

- [ ] **Step 1: Write the failing tests:**
  - Panel: `the Material select lists Same as the part then the catalog` (options' text: first `Same as the part`, then `catalogOf(doc)`'s labels in its order); `picking maple and Loose tenon the joints stores maple on both halves`; `a picked custom material that leaves the catalog resets to Same as the part` (SplineMiters' test of the same rule is the model); `the select shows under a Domino too`.
  - Row text: `looseMortiseRow('Left stile', undefined, 'maple') === 'for a maple loose tenon into Left stile'`; unchanged without; `dominoMortiseRow('5x30', 'Left stile', undefined, 'maple') === 'for a maple Domino 5 × 30 into Left stile'`.
  - Properties: a paired picked mortise's row shows the label; an unpicked one's is unchanged; a pick equal to part A's still shows (C10).

- [ ] **Step 2: Run** the three test files — Expected: FAIL.

- [ ] **Step 3: Implement** per Interfaces; the panel's reset-on-leave rule is copied from `SplineMiters.tsx:98-101`. In `looseLockedMortises`' `put`, add `material` when `looseTenonOf(flat, j, k).picked`.

- [ ] **Step 4: Run** `npm test`, `npm run build` — Expected: all pass, clean.

- [ ] **Step 5:** Commit `feat(fu 900): the Loose tenons Material select, and Properties names a picked tenon's material`.

### Task 5: Docs and the browser check

**Files:**
- Modify: `docs/invariants.md` (inv 71 clause; inv 49 names mortises; inv 63's loose sentence — spec §7, full text), `CLAUDE.md` (the same, condensed; `CURRENT_VERSION` mention in Versioning is **47**), `docs/versioning.md` (the `46→47` row, spec §3; the head paragraph's version list), `docs/module-map.md` (`looseTenons.ts`' entry: the pair material rule), `docs/follow-ups.md` (fu 900 `**Status:** BUILT 2026-12-01 on branch loose-tenon-material …`; a copy-review follow-up for the new strings)
- Create: `docs/browser-verification-loose-tenon-material.md` (spec §8's browser list as numbered checks)

- [ ] **Step 1:** Write the docs. Every PROHIBITION verbatim in both `invariants.md` and `CLAUDE.md` (none new this round). CLAUDE.md stays under ~60KB (`wc -c CLAUDE.md`).
- [ ] **Step 2:** Run the browser checks on the dev server in the user's Chrome (`npm run dev -- --port 5199`; claude-in-chrome); record PASS/FAIL per check. Test projects stay in place; never clear the dev profile.
- [ ] **Step 3:** `npm test` and `npm run build` on the final tree — Expected: all pass (record the new test count in CLAUDE.md's Commands line).
- [ ] **Step 4:** Commit `docs(fu 900): invariants, versioning 46→47, module map, follow-ups, browser check`.
