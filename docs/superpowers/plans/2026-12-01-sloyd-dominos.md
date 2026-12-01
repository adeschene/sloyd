# Dominos as Bought Hardware (fu 899) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Loose tenon the joints can plan a Festool Domino size (DF 500 range); such a joint is counted on the Hardware list per size and leaves the cut list.

**Architecture:** The size is DECLARED on both mortises (`Mortise.domino`, schema 45) and confirmed by `dominoOf` (the ONE decision, `looseTenons.ts`); a marked hardware type (`HardwareType.domino`) counts the pairs in `hardware.ts`, as biscuits do (inv 55). The planner (`looseTenonPlan`) takes a size, fixes T/W/depth from the ONE table (`dominos.ts`), never shortens a Domino, and creates the marked type in the same edit.

**Tech Stack:** TypeScript, Vitest, React 19, Zustand.

**Spec:** `docs/superpowers/specs/2026-12-01-sloyd-dominos-design.md` (read whole; §5–§7 and C10–C12 are the builder check's answers).

## Global Constraints

- Branch `dominos` off `master`; merge locally `--no-ff` (no PRs). Stage explicit paths; never `git stash`.
- `CURRENT_VERSION` 44 → **45**. A Domino-free document is byte for byte as before (no `domino` key anywhere, never `undefined`).
- Sizes, exactly: `'4x20' | '5x30' | '6x40' | '8x40' | '8x50' | '10x50'`; mm (t × w × l): 4×17×20, 5×19×30, 6×20×40, 8×22×40, 8×22×50, 10×24×50. Stored lengths inches (`/ MM_PER_INCH`, `units/length.ts`).
- A Domino's W, T and half-depth `l/2` are EXACT (never floored to the grid); its stored depth `l/2 + c` (`mortiseClearance(units)`).
- Names print in mm in every project (trade size): `Domino 5 × 30` (the `×` is U+00D7 with spaces, as other key lines).
- Every refusal before `edit()`; ONE undo entry per action (mortises and the created type together).
- Strings live in `looseTenonText.ts` (drafts; a copy review follows as a new fu).
- `npm run build` (typecheck + lint) and `npm test` green before each commit of code; `src/exports.test.ts` and `src/layers.test.ts` must pass (no new unused export; `dominos.ts` imports only `units/length`'s `MM_PER_INCH` and `./types`).

## Review Focus

1. **The Hardware dialog's Save strips `domino`** from a marked type (`hardwareTypesDraft.ts` carries only `biscuit`) → the count vanishes after any rename. Test in Task 1.
2. **A units switch after planning** (imperial → metric changes `mortiseClearance`) must leave the joint a Domino, counted, `L` = the table's. Test in Task 2.
3. **Copies:** a Definition placed twice / a mirrored instance counts its Dominos per copy (every copy, hidden too). Test in Task 4.
4. **Removing one half** of a Domino pair: the pair is no longer counted, the other half stays read-only, the type stays and its delete is refused (`hardwareUsedBy` ≥ 1). Test in Task 4.
5. **Again over a mixed selection** (one Domino joint, one shop-made, panel on Shop-made): the Domino keeps its size, the shop-made one stays shop-made. Test in Task 3.

---

### Task 1: The catalogue, the stored fields, the loader (schema 45)

**Files:**
- Create: `src/document/dominos.ts`, `src/document/dominos.test.ts`
- Modify: `src/document/types.ts` (Mortise ~399, HardwareType ~618), `src/document/mortises.ts:18-33` (MORTISE_FIELDS, OPTIONAL_KEYS), `src/document/document.ts` (`validateMortises` ~792, hardware types ~1150, `CURRENT_VERSION` 350 + the v45 comment block after v44's), `src/panels/hardwareTypesDraft.ts:49-50` (+ `sameHardwareType`), `docs/versioning.md` (the 44→45 row and the CURRENT_VERSION paragraph)
- Test: `src/document/dominos.test.ts`, `src/document/hardwareLoad.test.ts`, `src/panels/hardwareTypesDraft.test.ts`

**Interfaces:**
- Produces: `export type DominoSize` (in `types.ts`, beside `BiscuitSize`); `DOMINO_SIZES: readonly DominoSize[]` (table order above) and `dominoDims(size): { thickness: number; width: number; length: number }` (inches) in `dominos.ts`; `Mortise.domino?: DominoSize`; `HardwareType.domino?: DominoSize`.

- [ ] **Step 1: Failing tests.**
  - `dominos.test.ts`: `dominoDims('5x30')` → thickness `5/25.4`, width `19/25.4`, length `30/25.4` (`toBe`, exact division); every size's `thickness < width` and `width ≥ 2·thickness`; `DOMINO_SIZES` equals the six strings in order.
  - `hardwareLoad.test.ts` (or a new `dominoLoad.test.ts` beside it): a v45 doc with a blind mortise `domino: '8x50'` loads with the key; `domino: '8X50'` (or any string not in the list, or a number) DROPS that mortise (others kept); a mortise without the key loads with no `domino` key (`'domino' in m === false`); a `domino` on a THROUGH or STEPPED mortise drops it (a Domino mortise is blind and step-free); a hardware type `domino: '5x30'` keeps it, a second type with `'5x30'` loads without it, `domino: 'x'` loads the type without it; a v46 doc refuses (`version > CURRENT_VERSION`); a v44 doc with no Domino loads byte for byte (`JSON.stringify` equal except `version`).
  - `mortises.test` (wherever `mortiseValues` is tested): a Domino-free mortise's `mortiseValues` string is unchanged (pin it against a literal from a current fixture); `sameMortise(m, {...m, domino: '5x30'})` is false.
  - `hardwareTypesDraft.test.ts`: a kept row of a `domino: '5x30'` type keeps the marker through the plan (copy the biscuit marker test, `describe('the domino marker …')`); `sameHardwareType(marked, {...marked, domino: '6x40'})` is false.
- [ ] **Step 2: Run** `npx vitest run src/document/dominos.test.ts src/document/hardwareLoad.test.ts src/panels/hardwareTypesDraft.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.** `domino` joins `MORTISE_FIELDS` and `OPTIONAL_KEYS` (by name, present only). Loader: `validateMortises` accepts `domino` only from `DOMINO_SIZES`, only on a blind step-free mortise, else drops the mortise; hardware types mirror line 1150's `biscuit` rule (first type per size keeps it). The draft carries `r.original?.domino` as it does `biscuit`. v45 comment: document-level, no step; the harm one version back (spec §4). `docs/versioning.md`: the 44→45 row in the table's form; nearest refusing boundary = the current production commit `e9cef8ff` (schema 44).
- [ ] **Step 4: Run** the same tests, then `npm test` — PASS (fixtures pinning `CURRENT_VERSION` 44 updated to 45 where they assert the constant, nothing else).
- [ ] **Step 5: Commit** `feat(fu 899): Domino sizes, Mortise.domino and the type marker (schema 45)`.

### Task 2: `dominoOf` and a Domino's tenon

**Files:**
- Modify: `src/document/looseTenons.ts:149-158` (beside `looseTenonOf`)
- Test: `src/document/looseTenons.domino.test.ts` (new; fixtures from `looseTenonFixtures.ts` — import it, never copy)

**Interfaces:**
- Consumes: `dominoDims`, `Mortise.domino`.
- Produces: `dominoOf(flat: FlatDocument, j: LooseJoint, k: number): DominoSize | null`; `looseTenonOf` returns the table's `thickness`, `width`, `length` for a Domino pair (material still part A's).

- [ ] **Step 1: Failing tests** (a two-part butt fixture with one hand-written pair whose section is 5×19 mm, depths `15/25.4 + c`):
  - both halves `'5x30'` → `'5x30'`; one half marked → null; `'5x30'` / `'6x40'` → null; both marked `'6x40'` but section 5×19 → null; both marked, depth of one `14/25.4` (< l/2) → null; section stored the other pairing (long = T, short = W) → `'5x30'`.
  - `looseTenonOf` on the Domino pair: `length` `toBe(30/25.4)` exactly; on the same fixture with `units` switched to metric (Review Focus 2) — still `'5x30'` and length `30/25.4`.
  - `looseTenonOf` on an unmarked pair: unchanged (`da + db − 2c`).
- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.domino.test.ts` — FAIL.
- [ ] **Step 3: Implement** per spec §5 (sections to 1e-9, either pairing; depth ≥ `l/2 − 1e-9`).
- [ ] **Step 4: Run** it and `npm test` — PASS (every existing loose-tenon test unchanged).
- [ ] **Step 5: Commit** `feat(fu 899): dominoOf, the ONE Domino decision`.

### Task 3: The planner and Again

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`LooseFields` 42, `LoosePlan` 46, `Entry` 112, `mortiseOf` 115, steps 2–5 in the joint loop, `corners()`, `applyLooseTenons`), `src/document/looseAgain.ts` (`looseAgainPlan`: pass `dominoFor`), `src/document/looseTenonText.ts` (new strings)
- Test: `src/document/looseTenons.dominoPlan.test.ts` (new), `src/document/looseTenons.again.test.ts`

**Interfaces:**
- Consumes: `dominoDims`, `DOMINO_SIZES`, `dominoOf`.
- Produces: `LooseFields.domino: DominoSize | null` (every existing caller passes `null`); `LoosePlan.newTypes: HardwareType[]` (empty when no Domino or a marked type exists); `looseTenonPlan(…, opts?: { only?; thicknessFor?; dominoFor?: (j: ButtJoint) => DominoSize | null | undefined })` — `undefined` means "the field's"; `applyLooseTenons` appends `newTypes` in the same document.
- Strings (`looseTenonText.ts`): `dominoName(size) → 'Domino 5 × 30'`; `dominoTypeName(size) → 'Dominos 5 × 30'`; `dominoTooThin(name, size, need, units) → '<name> is too thin for a Domino 5 × 30 (needs <need>)'`; `dominoWouldMeet(other, part) → "its Dominos would meet the <other> joint's inside <part> — pick a shorter size"`.

- [ ] **Step 1: Failing tests** (fixtures: a 3/4" rail end-butted into a 1-3/4" leg; a leg taking two rails at one height; a too-thin 1/2" receiver):
  - plan `domino: '5x30'`: every planned mortise has `domino: '5x30'`, `short` `toBe(5/25.4)`, `long` `toBe(19/25.4)`, `depth` `toBe(15/25.4 + c)` on both parts; typed Thickness/Width/Depth are IGNORED (same result with them set); Count typed 2 → 2 pairs; `dominoOf` of every recognised pair is `'5x30'`; `newTypes` is one `{ name: 'Dominos 5 × 30', packSize: 100, pricePerPack: null, domino: '5x30' }`; with a `'5x30'`-marked type already present `newTypes` is `[]`; a name clash → `uniqueName`'d.
  - receiver 1/2" thick, `'8x50'`: skipped with `dominoTooThin('<leg>', '8x50', 25/25.4 + c + wall, units)` — and NOT a `looseFaultReason`.
  - two rails at one height, `'8x50'` into a 1-3/4" leg: the later joint skipped with `dominoWouldMeet`; neither planned mortise shallower than `25/25.4 + c` (mutate: drop the Domino guard in `corners()` and the test must fail). Same fixture with `'8x40'` → both planned (if the geometry clears; else pick the fixture's leg so `8x40` clears and `8x50` does not — compute, do not assume).
  - `domino: null` → byte for byte: the existing suite passes unchanged, and one new test asserts a shop-made plan's mortises carry no `domino` key (`'domino' in m === false`) and `newTypes` is `[]`.
  - Again (`looseTenons.again.test.ts`, Review Focus 5): a selection with one `'5x30'` joint and one shop-made joint, panel `domino: null` → the Domino joint's new mortises are `'5x30'`, the shop-made ones carry no `domino`; panel `domino: '6x40'` → the Domino joint stays `'5x30'`, the shop-made becomes `'6x40'`.
- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.dominoPlan.test.ts src/document/looseTenons.again.test.ts` — FAIL.
- [ ] **Step 3: Implement.** Per joint, `const size = opts?.dominoFor?.(j) ?? f.domino` (an `undefined` from `dominoFor` falls to the field). With a size: `T`, `W` from `dominoDims` (no grid), `hs = [l/2, l/2]`; the too-shallow check is `s.b[s.face] < l/2 + c + r.wall − EPS` on either side → `dominoTooThin`; too-thin (across) and too-short run as today with T and W. `Entry` gains `domino?: DominoSize`; `mortiseOf` writes it. In `corners()`, a Domino entry whose shortened `h` is below `h0 − EPS` returns its corner with a flag, and the caller skips the later joint with `dominoWouldMeet(nameOfJoint(earlier), partName)`. After step 10, `newTypes` per size used (first-use order), reusing a marked type. `looseAgainPlan`'s `dominoFor`: the job's old mortises all marked with one size → that size, else `undefined`.
- [ ] **Step 4: Run** the two files, then `npm test` — PASS.
- [ ] **Step 5: Commit** `feat(fu 899): Loose tenon the joints plans a Domino size; Again keeps it`.

### Task 4: Readers — cut list, hardware, Plans, Properties lock

**Files:**
- Modify: `src/document/cutlist.ts:864-895` (`looseTenonsOf` skips Domino pairs), `src/document/hardware.ts` (a `dominoPairs` beside `biscuitPairs`; `hardwareTotals`; `hardwareUsedBy`), `src/document/slotJointKeys.ts` (`SlotJointKind` gains `'domino'`, family `mortise`; `copyJoints` splits a loose joint's pairs by `dominoOf`), `src/document/featureKeys.ts:280,335` (`case 'domino'`; the `same` text carries the size), `src/document/looseTenonText.ts`, `src/store/store.ts:2966` (`updateMortise` refuses a Domino mortise), `src/panels/RectTenons.tsx:265-275` (the row)
- Test: `src/document/cutlist.dominos.test.ts`, `src/document/hardware.dominos.test.ts`, `src/document/featureKeys` Domino case in its loose-tenon test file, `src/store` mortise-lock test beside the loose one, `src/panels/RectTenons` test

**Interfaces:**
- Consumes: `dominoOf`, `dominoName`, `looseTenonJoints`, `hasLooseCandidates`.
- Produces strings: `DOMINO_JOINTS_HOLDER = 'Domino joints'`; `dominoKeyText(mortises, units) → 'Domino 5 × 30, 4 mortises, <depth> deep'`; `dominoMortiseRow(partner, via?) → 'for a Domino 5 × 30 into <partner>'` (via: `…'s Domino 5 × 30 into …`, mirroring `looseMortiseRow`); `dominoUnpairedRow(size) → 'Cut for a Domino 5 × 30'`; `DOMINO_MORTISE_LOCKED = 'This mortise is cut for a Domino. To change it, remove it and loose-tenon the joint again.'`

- [ ] **Step 1: Failing tests.**
  - cut list: a doc with only Domino pairs → `looseTenons` absent; one Domino + one shop-made joint → only the shop-made row; weight (`pounds`) unchanged against the same doc with `domino` keys stripped.
  - hardware: marked `'5x30'` type + 3 pairs → one line `{ holder: 'Domino joints', each: 3, times: 1 }`, total 3; no marked type → no line AND `looseTenonJoints` not called (spy, as the biscuit gate test does); a Definition placed twice holding the joint → 6 (Review Focus 3); a hidden part still counts; remove ONE half (Review Focus 4) → total line gone, `hardwareUsedBy(doc, type.id) ≥ 1` (the other half still stored).
  - Plans: a Domino joint's key line is `dominoKeyText`; a Domino and a shop-made joint of one section on one part do not merge; a half-marked pair prints `Loose tenon, …`.
  - store: `updateMortise` on an UNPAIRED Domino mortise returns `DOMINO_MORTISE_LOCKED` and pushes no undo entry; on a paired one, still `LOOSE_MORTISE_LOCKED` (paired wins, unchanged); `removeMortise` works on both.
  - Properties: an unpaired Domino mortise shows `dominoUnpairedRow` and only Remove (no fields); a paired one shows `dominoMortiseRow`.
- [ ] **Step 2: Run** the new/changed files — FAIL.
- [ ] **Step 3: Implement** per spec §7. `dominoPairs` memoised per document (WeakMap), gated on a marked type; `hasDominoMortiseOf(doc, size)` walks boards, definitions' boards and shapes' `mortises` like `hasBiscuitSlotOf`.
- [ ] **Step 4: Run** them and `npm test` — PASS.
- [ ] **Step 5: Commit** `feat(fu 899): Dominos on the Hardware list, off the cut list; Plans and Properties name them`.

### Task 5: The panel and the store action

**Files:**
- Modify: `src/panels/LooseTenons.tsx`, `src/store/store.ts` (`looseTenonButts` / `looseTenonAgain` apply `newTypes` inside the same `edit()`), `src/document/looseTenonText.ts` (`LOOSE_FIELD_TENON = 'Tenon'`, `LOOSE_SHOP_MADE = 'Shop-made'`)
- Test: `src/panels/LooseTenons.test.tsx`, the store's loose-tenon test file

- [ ] **Step 1: Failing tests.** The panel shows a `Tenon` `<select>` first, options `Shop-made` then the six `dominoName`s; picking `Domino 5 × 30` hides Thickness, Width and Depth (Count stays) and the run passes `{ …, domino: '5x30' }`; switching back shows them with their prior values. Store: `looseTenonButts(ids, { …, domino: '5x30' })` writes the mortises AND the new type; ONE `undo()` removes both (`doc.hardwareTypes` back to before, no mortises).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** State gains `domino: DominoSize | null` (initial `null`); the select is a plain `<select>` in the field grid's first row, labelled.
- [ ] **Step 4: Run**, then `npm run build` and `npm test` — PASS.
- [ ] **Step 5: Commit** `feat(fu 899): the Tenon select in Loose tenons`.

### Task 6: Records and the browser check

**Files:** `docs/invariants.md` (inv 55 and 71, FULL; the PROHIBITION verbatim), `CLAUDE.md` (inv 55 and 71 CONDENSED, PROHIBITION verbatim; Versioning `CURRENT_VERSION` 45; test count), `docs/module-map.md` (`dominos.ts`; the ONE-homes table: `dominoOf`), `docs/follow-ups.md` (899 BUILT; new fu: the copy review of every new string; DF 700 sizes; record-only: a hand-edited mismatched mark lists as cut stock silently (C10)), `docs/browser-verification-dominos.md` (new).

- [ ] **Step 1:** Write the records. CLAUDE.md stays under ~60 KB (check `wc -c`).
- [ ] **Step 2:** Browser check against the DEV server in the user's Chrome (`localhost:5199`, claude-in-chrome; work on a DUPLICATE of a dev project, never clear the profile): (1) a two-rail stool, Loose tenon the joints at `Domino 5 × 30` — Hardware shows `Dominos 5 × 30` with `Domino joints: N`, the cut list has no Loose tenons block; (2) the mortise row reads `for a Domino 5 × 30 into …`, no fields; (3) Plans key names the Domino; (4) undo removes mortises and type in one step; (5) switch units to metric: still counted; (6) a leg with two rails at one height at `8 × 50`: the skip sentence. Record PASS/FAIL per check.
- [ ] **Step 3: Commit** `docs(fu 899): invariants, records, browser check`.
