# A picked peg wood (fu 1067) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a pinned joint may store its pegs' wood (`Mortise.pegMaterial`, schema 60); the Pegs rows and Buying take it.

**Architecture:** one optional key on the stored mortise beside its pin group, written only through `drawborePlan` (via
`setDrawbore`), carried by every path that rebuilds a pin, validated on load, read by `pegsOf`. A `Peg wood` select in the
Drawbore pin block.

**Tech Stack:** TypeScript, React, Zustand, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-13-sloyd-peg-wood-design.md` (P1–P6). Read it first.

## Global Constraints

- `CURRENT_VERSION` 60; the 59→60 step adds nothing.
- `pegMaterial` is a SOLID material id (`materialKind(id) === 'solid'`, types.ts:888), present only beside the mortise's pin group
  (`pinDiameter`, `pinAt`, `pinFrom`), never `undefined`, never written for "Same as the mortised part".
- A document without a picked peg wood is byte-identical before and after but for `version` (cut list, Buying, weight).
- Weight is NOT changed (`weight.ts` untouched).
- New words, owed to a copy review follow-up: `Peg wood`, `Same as the mortised part`, the not-solid refusal.
- Branch `peg-wood-1067` off master; stage explicit paths; never `git stash`.
- `npm run build` before claiming anything compiles; the r3f viewport is not touched.

## Review Focus

1. A pinned joint whose peg wood was picked, then ANY other pin control used (diameter, draw, side, Pins one/two, spacing, stagger,
   runs/depth): the pick must survive. Task 4 tests every control.
2. Fit again on a pinned apron with a picked wood: the pick survives (Task 3).
3. Add apron / Mortise to fit onto an already-pinned shared mortise (fu 1062 carry): the new joint's mortise and every member keep
   the pick; two closures with different picks are refused (Task 3).
4. A picked custom material deleted from the catalog (Materials & prices): the select reads Same as the mortised part, and the
   pegs fall back to the part's wood only after a reload drops the unknown id; `materialUses` stops the delete-by-prune while used
   (Task 1, Task 4).
5. A linked part (Shape mortise) and a Definition copy: every user's pegs take the pick (Task 2).

---

### Task 1: The field, its load rules, the bump, materialUses

**Files:**
- Modify: `src/document/types.ts` (Mortise, after `pinStagger`, ~line 491)
- Modify: `src/document/mortises.ts:18-25` (`MORTISE_FIELDS`, `OPTIONAL_KEYS`)
- Modify: `src/document/document.ts` (`validateMortises` ~916–972; `CURRENT_VERSION` 440 and the v-comment above it)
- Modify: `src/document/materials.ts:149-158` (`materialUses`)
- Modify: `docs/versioning.md` (a 59→60 row), `docs/module-map.md` (types.ts / mortises.ts entries)
- Test: `src/document/pegWood.load.test.ts` (new)

**Interfaces:**
- Produces: `Mortise.pegMaterial?: string`; `CURRENT_VERSION === 60`.

- [ ] **Step 1: Write the failing tests** in `pegWood.load.test.ts`, loading through `migrateDocument` a raw v59 document with one
  part carrying a pinned mortise (build the raw JSON from `drawborePins.load.test.ts`' fixture style):
  - `a solid known pegMaterial beside the pin group loads` → `mortisesOf(board)[0].pegMaterial === 'oak'` (use a built-in solid id
    that `BUILT_IN_MATERIAL_IDS` holds; check the id list in `materials.ts`).
  - `a non-string pegMaterial drops the mortise` → `mortisesOf(board)` is `[]`.
  - `pegMaterial without the pin group drops the mortise` → `[]`.
  - `an unknown id loads the mortise without the key` → `'pegMaterial' in m === false`, the pin kept.
  - `a sheet id loads the mortise without the key` (a built-in `sheet-*` id) → key absent, pin kept.
  - `a v59 document without pegMaterial migrates byte-identical but version` → `JSON.stringify({...migrated, version: 0})` equals
    the same for the v59 build's result (compare against an inline expected, or `migrateDocument(raw)` with `version` 59 vs 60 on the
    raw file).
  - `a version 61 file is refused` and `CURRENT_VERSION is 60`.
  - `materialUses counts a mortise's pegMaterial` (part, definition part, shape) and `pruneMaterials` keeps a custom solid it names.

- [ ] **Step 2: Run** `npx vitest run src/document/pegWood.load.test.ts` — FAIL (no key; version 59).

- [ ] **Step 3: Implement.**
  - types.ts: `pegMaterial?: string` with a doc comment (spec P1).
  - mortises.ts: `pegMaterial: true` in `MORTISE_FIELDS`; append `'pegMaterial'` to `OPTIONAL_KEYS` (last).
  - document.ts `validateMortises`: after the `pinStagger` check, `if (m.pegMaterial !== undefined && (typeof m.pegMaterial !==
    'string' || pinKeys !== 3)) continue;` and in the push, after `pinStagger`:
    `...(typeof m.pegMaterial === 'string' && known.has(m.pegMaterial) && materialKind(m.pegMaterial) === 'solid' ? { pegMaterial: m.pegMaterial } : {})`.
  - `CURRENT_VERSION = 60`, a `v60` paragraph in the comment above it (the harm: a v59 build's `validateMortises` rebuilds from
    known keys and would drop the pick silently).
  - materials.ts `materialUses`: `if (m.pegMaterial !== undefined) out.add(m.pegMaterial);` in both the boards loop and the shapes loop.
  - versioning.md: the 59→60 row (adds nothing; the field; P2's three load rules; the harm).

- [ ] **Step 4: Run** the new file, then `npx vitest run src/document` — PASS. Any test pinning `CURRENT_VERSION`/`59` as current
  that now fails: update it only where it asserts "current"; never one pinning a historical step.

- [ ] **Step 5: Commit** `fu 1067 T1: Mortise.pegMaterial, its load rules, schema 60`.

### Task 2: The writer and the pegs

**Files:**
- Modify: `src/document/drawborePlan.ts` (`DrawboreSpec` :24, `unpinMortise` :37, `pinMortise` ~:167–174, refusal at the top of
  `drawborePlan` :115)
- Modify: `src/document/rectTenonText.ts` (beside `DRAWBORE_NOT_SEATED`: `PEG_WOOD_NOT_SOLID`)
- Modify: `src/document/pegs.ts` (`pegsOf`, and its header comment)
- Test: `src/document/pegWood.test.ts` (new)

**Interfaces:**
- Consumes: Task 1's field.
- Produces: `DrawboreSpec.pegMaterial?: string`; `PEG_WOOD_NOT_SOLID: string` (draft: `Pegs are split or ripped from solid wood: pick a solid wood or Same as the mortised part.`).

- [ ] **Step 1: Write the failing tests** (fixtures: `cutlist.pegs.test.ts`' `frontTable`/`pinFirst`, `SPEC`):
  - `a pick writes pegMaterial onto the mortise, never the tenon`.
  - `a pick reaches every member mortise of the closure` (a closure of two joints: the linked table of `apronTenonsFixture`).
  - `a re-pin without pegMaterial removes it; a clear (null) removes it`.
  - `a sheet or unknown id is refused with PEG_WOOD_NOT_SOLID, the document untouched`.
  - `pegsOf takes the pick; an unpicked joint keeps the mortised part's wood` and
    `buildCutList's Pegs rows split by wood` (one picked, one not: two rows, numbers after Wedges).
  - `a linked (Shape) mortise's pick reaches every user's pegs` (the linked table fixture's pegs all name the pick).

- [ ] **Step 2: Run** `npx vitest run src/document/pegWood.test.ts` — FAIL.

- [ ] **Step 3: Implement.** `DrawboreSpec` gains `pegMaterial?: string`; `unpinMortise` destructures `pegMaterial` away;
  `pinMortise` appends `...(spec.pegMaterial !== undefined ? { pegMaterial: spec.pegMaterial } : {})`; `drawborePlan` refuses first
  (before the closure walk) when `spec?.pegMaterial !== undefined` and it is not in `catalogOf(doc).ids` or not solid. `pegsOf`:
  `material: m.pegMaterial ?? b.material`.

- [ ] **Step 4: Run** the new file and `npx vitest run src/document/cutlist.pegs.test.ts src/document/purchase.pegs.test.ts src/document/drawborePins.test.ts` — PASS.

- [ ] **Step 5: Commit** `fu 1067 T2: setDrawbore writes the peg wood; pegsOf reads it`.

### Task 3: Every pin rebuild carries it

**Files:**
- Modify: `src/document/aprons.ts:1986-1991` (`keepMortisePin`)
- Modify: `src/document/drawborePlan.ts` (`carryDrawbore`'s spec ~:330, `keepsEveryPin` :279-300)
- Grep: every other place listing mortise pin keys by name (`grep -n "pinStagger" src -r --include=*.ts | grep -v test`); add the
  key wherever a pin is COPIED key by key; list in the commit message what was checked and left.
- Test: `src/store/store.pegWood.test.ts` (new; fixtures and calls as `store.drawbore.test.ts` :466 "Fit again", :718 "Add apron
  onto a leg whose Shape mortise is already pinned", :782 "a closure whose stored pins already disagree")

- [ ] **Step 1: Write the failing tests:**
  - `Fit again keeps the picked peg wood on the refit mortise`.
  - `Add apron onto a pinned shared mortise: the new joint is drawbored and every member mortise keeps the pick`.
  - `Mortise to fit on a pinned shared tenon keeps the pick` (the :815 fixture).
  - `a new joint joining two closures with different peg woods takes no pin` (stays `half`; neither closure's pick changes).
  - `an unpicked closure's carry writes no pegMaterial anywhere`.

- [ ] **Step 2: Run** — FAIL (the pick is dropped).

- [ ] **Step 3: Implement.** `keepMortisePin` copies `from.pegMaterial` when present; `carryDrawbore`'s spec carries the source
  mortise's `pegMaterial`; `keepsEveryPin`'s mortise test adds `|| u.pegMaterial !== m.pegMaterial`.

- [ ] **Step 4: Run** the new file and `npx vitest run src/store/store.drawbore.test.ts src/store/store.twoPins.test.ts src/store/store.pinStagger.test.ts src/document/aprons*.test.ts` — PASS.

- [ ] **Step 5: Commit** `fu 1067 T3: Fit again, the carry and its guard keep the peg wood`.

### Task 4: The Peg wood select

**Files:**
- Modify: `src/panels/RectTenons.tsx` (the Drawbore pin block, ~:280–420: `send` :291-297, a new select after the pin controls)
- Modify: `src/document/rectTenonText.ts` (`DRAWBORE_TEXT.pegWood: 'Peg wood'`, `DRAWBORE_TEXT.pegSame: 'Same as the mortised part'`)
- Test: `src/panels/RectTenons.test.tsx` (a new `describe('Peg wood (fu 1067)')` beside `Drawbore pin` :766)

**Interfaces:**
- Consumes: `DrawboreSpec.pegMaterial` (Task 2), `PEG_WOOD_NOT_SOLID`.

- [ ] **Step 1: Write the failing tests:**
  - `an unpinned joint shows no Peg wood select`.
  - `Peg wood lists Same as the mortised part, then the catalog's solid materials only` (no `sheet-*` option).
  - `a pick stores the id on the mortise; Same as the mortised part removes it`.
  - `every other pin control keeps the pick`: with a pick stored, change Pin (diameter), Draw, Bored from, Pins (Two, then One),
    Spacing, Stagger, Pin runs (Stopped, then Right through); after each, the mortise's `pegMaterial` is unchanged.
  - `a pick whose material left the catalog reads Same as the mortised part`.
  - `choosing None removes the pin and the pick`.

- [ ] **Step 2: Run** `npx vitest run src/panels/RectTenons.test.tsx -t "Peg wood"` — FAIL.

- [ ] **Step 3: Implement.** `send` carries `...(m.pegMaterial !== undefined ? { pegMaterial: m.pegMaterial } : {})` unless the
  patch names `pegMaterial` (Patch gains `pegMaterial: string | undefined`, as `depth`). The select: markup and value rule as
  `Wedge wood` (:175–177), options `catalog.ids.filter((id) => materialKind(id) === 'solid')`, refusal control `'peg'` (add to
  `Control`) shown by `alertAt('peg')`.

- [ ] **Step 4: Run** the describe, then the whole `src/panels/RectTenons.test.tsx` — PASS. `npm run build` — clean.

- [ ] **Step 5: Commit** `fu 1067 T4: the Peg wood select`.

### Task 5: Docs, full suite, browser check

- [ ] **Step 1:** `docs/module-map.md` (pegs row of the homes table: "a picked wood `Mortise.pegMaterial`, schema 60"; the pegs.ts
  and drawborePlan.ts entries), `docs/invariants*.md` only if an invariant's text names the peg's wood (grep `mortised part's
  wood`), and `docs/follow-ups.md`: a Status line in fu 1067 (located with `grep -n '^\*\*1067\. '`, inserted before 1068), new
  entries after the last: the copy review (the three words), the weight residue (record-only), the unpicked sheet-good default
  (ask first).
- [ ] **Step 2:** full suite in a detached worktree with symlinked `node_modules`; `npm run build`. Expect 677+ files green.
- [ ] **Step 3:** browser check `docs/browser-verification-peg-wood.md` on the dev server in the user's Chrome (spec P6's five
  rows), test projects left in place.
- [ ] **Step 4:** commit `fu 1067 T5: docs and browser check`.
