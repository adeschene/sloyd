# Hardware from holes + Plans hardware table Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A hole row can take hardware at a count per hole, counted live into every hardware total; the Plans sheet ends with a Hardware table.

**Architecture:** One optional key, `HardwareUse.row` (schema 36), on a PART's existing `hardware` list. `hardware.ts` multiplies by the row's `count` at read time, and nothing stores the product. `edit()` prunes links whose row is gone, the same way `pruneMaterials` runs there. The Plans table reads `hardwareTotals`/`hardwareUseText` only.

**Tech Stack:** TypeScript, React, Zustand, Vitest (existing).

**Spec:** `docs/superpowers/specs/2026-11-01-sloyd-hardware-from-holes-design.md` (APPROVED 2026-11-01). Read it whole before Task 1. Also read invariant 55 in full (`docs/invariants.md`) and CLAUDE.md invs 4, 33, 40, 43, 45, 46, 49.

**Branch:** `hardware-links` off `master`, worked in place (no worktree). Merge locally with `git merge --no-ff`, then delete the branch. No PRs.

## Global Constraints

- Schema **36**. `CURRENT_VERSION` 35 → 36, document-level, no step. A v35 build must refuse a v36 file (spec §3.3).
- `row` is ABSENT on a typed entry, never `undefined`. A link's `count` is PER HOLE, 1..`HARDWARE_COUNT_MAX` (999). Out-of-range input is refused, never clamped.
- One entry per (type, row) per holder. Canonical order: `type` ascending, then typed (no `row`) before linked, then `row` ascending.
- Links exist only on parts (a Board or a Shape). A definition's list and the project's list never carry `row`.
- **PROHIBITION (new, spec §3.5): never store a linked count's product. `per hole × row.count` is computed only in `hardware.ts`.**
- A link-free document is byte for byte as before: totals, `hardwareUseText`, cut list, Buying, drawings. A hardware-free Plans sheet is byte for byte as before.
- Hardware never groups the cut list (inv 18, inv 55).
- Copy, fixed by the spec:
  - where-used suffix: ` (N from holes)`;
  - Properties link line: `<Type> — <n> per hole × <holes> holes = <total> (row: <holeLine>)`, with `hole` when the row's count is 1;
  - Holes block heading: `Takes`;
  - per-hole field label: `per hole`;
  - the empty note: `Add a hardware type in Hardware first.`;
  - the Holes total: `Takes <total> <type name> in all`;
  - Plans section heading: `Hardware`, columns `Hardware | Count | Used by`, with no packs and no prices.
- `npm run build` is the typecheck gate. `npm test` does not typecheck.
- Mutate every test justified by an ordering, a refusal or a "never stored" property (CLAUDE.md working agreements).

## Review Focus

1. **Editing the typed count of a type that also has links.** The links must survive. Today's `withHardwareUse` filters out the whole type. Pinned in Task 1 and Task 4.
2. **A shaped (linked) part.** The link is stored on the Shape, and every user of the Shape counts it. A part placed twice in an assembly counts twice. Pinned in Tasks 3 and 4.
3. **The row's count changes by a path other than the Holes field** (Stretch's per-feature rebase, Fit again). The total follows with no hardware write. Pinned in Task 3: change `count` directly in a fixture and see the total change.
4. **Deleting a hardware type that is only linked.** `Used by N` must count link holders, so the delete stays blocked. Pinned in Task 3.
5. **Duplicate / copy in a row / Ungroup of a part with a link.** The link survives on the copy, because hole ids are kept within a copied part. Pinned in Task 4.

---

### Task 1: The model — `row`, canonical order, the writers, the prune

**Files:**
- Modify: `src/document/types.ts` (`HardwareUse`, ~line 493)
- Modify: `src/document/hardwareModel.ts`
- Test: `src/document/hardwareModel.test.ts`

**Interfaces:**
- Produces:
  - `HardwareUse { type: string; count: number; row?: string }`;
  - `HARDWARE_FIELDS` with `row: true`;
  - `canonicalHardware(uses)`, which dedupes on (type, row);
  - `withHardwareUse(uses, type, count | null)`, which touches ONLY the typed entry of `type`;
  - `withHardwareLink(uses: readonly HardwareUse[], type: string, row: string, count: number | null): HardwareUse[]`, canonical;
  - `mergeHardware`, unchanged in signature, which throws `Error('mergeHardware: a linked entry on a container')` when either list has a `row`;
  - `pruneHardwareLinks<T extends SloydDocument>(doc: T): T`, which returns the SAME object when nothing is pruned.

- [ ] **Step 1: Write failing tests** in `hardwareModel.test.ts`:
  - `canonicalHardware keeps a typed entry and links of one type`. Input `[{type:'s',count:1,row:'r2'},{type:'s',count:5},{type:'s',count:2,row:'r1'}]` gives `[{type:'s',count:5},{type:'s',count:2,row:'r1'},{type:'s',count:1,row:'r2'}]`. A duplicate `(s, r1)` keeps the first.
  - `withHardwareUse leaves links alone`. Typed `s:5` plus link `(s,r1)`: set `s` to 7 gives `s:7` and the link. Set `s` to null leaves only the link.
  - `withHardwareLink adds, edits and removes one link`, and leaves the typed entry unchanged.
  - `copyHardwareUse keeps row when present and adds no key when absent`, using `'row' in copy` for the check.
  - `mergeHardware refuses a linked entry` (throws).
  - `pruneHardwareLinks`:
    - a board link naming a missing row is dropped;
    - a link on a Shape naming a missing row of the Shape is dropped;
    - a board inside a definition is pruned too;
    - a document with no dangling link returns the SAME object (`toBe`);
    - a board whose links all resolve keeps its SAME object.
- [ ] **Step 2: Run** `npx vitest run src/document/hardwareModel.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `copyHardwareUse` spreads `row` only when present.
  - `sameHardware` compares through `HARDWARE_KEYS` (now including `row`).
  - `pruneHardwareLinks` walks `doc.boards`, `doc.shapes` and every `doc.definitions[].boards`. Shaped stored boards hold no `hardware`; skip any object without `holes` and `hardware`. It rebuilds only what changed.
- [ ] **Step 4: Mutate** to check the tests can fail:
  - make `withHardwareUse` filter by type alone, and see the leaves-links test fail;
  - make `pruneHardwareLinks` always spread, and see the SAME-object test fail.
  Revert both.
- [ ] **Step 5: Run** `npx vitest run src/document/hardwareModel.test.ts`, then `npm run build`. Expected: PASS, and tsc clean. (`HARDWARE_FIELDS`' `satisfies` forces `row` in.)
- [ ] **Step 6: Commit** `feat(hardware-links): HardwareUse.row, canonical (type,row), withHardwareLink, pruneHardwareLinks`.

### Task 2: Schema 36 and the loader

**Files:**
- Modify: `src/document/document.ts`: `CURRENT_VERSION` (~296); the version history comment beside v20 (~188); `validateHardware` (~923); its callers in `validateSharedFields` (~1170), `validateDefinitions` (~1281) and the project's hardware (~1469+).
- Modify: `docs/versioning.md`: a 35→36 row in the table's format, and the `CURRENT_VERSION is **36**` sentence.
- Test: `src/document/hardwareLoad.test.ts`, plus every test asserting `CURRENT_VERSION` is 35 (grep `toBe(35)`, `version: 36` refusal fixtures). Update the ones that pin the CURRENT version, and leave fixtures that pin a historical version alone.

**Interfaces:**
- Consumes: Task 1's `HardwareUse`, `canonicalHardware`.
- Produces: `validateHardware(raw, typeIds, rowIds?: ReadonlySet<string>)`. With `rowIds` undefined (definitions, the project), any entry with `row` is DROPPED.

- [ ] **Step 1: Write failing tests** in `hardwareLoad.test.ts`:
  - `a v36 part keeps a link to its own row`;
  - `a link naming no row of the part is dropped`;
  - `a non-string or empty row drops the entry`;
  - `a row on a definition's or the project's list drops the entry`;
  - `a duplicate (type,row) keeps the first`;
  - `a Shape's link resolves against the Shape's rows`;
  - `a duplicate hole id (inv 33) leaves the link on the FIRST row`;
  - `CURRENT_VERSION is 36; a v37 file is refused`.
- [ ] **Step 2: Run** `npx vitest run src/document/hardwareLoad.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In `validateSharedFields`, validate `holes` FIRST and pass `new Set(holes.map(r => r.id))` as `rowIds`.
  - Confirm where inv 33's hole-id repair runs relative to this. If it re-mints AFTER, the first row keeps its id, so a link resolved here still names it. Assert that in the duplicate-id test above.
  - Write the versioning row. Its harm column is spec §3.3 verbatim in substance: a v35 build reads a link as a typed per-hole count and may replace a typed entry, a silent wrong count.
- [ ] **Step 4: Mutate:** drop the `rowIds` check, and see the dangling-link test fail. Revert.
- [ ] **Step 5: Run** `npx vitest run src/document`, then `npm run build`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(hardware-links): schema 36 — validateHardware keeps links to the part's own rows`.

### Task 3: Counting and the where-used text

**Files:**
- Modify: `src/document/hardware.ts` (`holdersOf`, `HardwareUseLine`, `hardwareTotals`, `hardwareUseText`)
- Test: `src/document/hardware.test.ts`, `src/document/hardwareFreeIdentity.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `HardwareUseLine { holder: string; each: number; times: number; fromHoles: number }`, where `each` = typed + linked, and `fromHoles` = linked share;
  - one line per (holder, type);
  - `hardwareUseText` appends ` (N from holes)` after `each` only when `fromHoles > 0`, BEFORE the ` × times`;
  - `linkedCount(holes: readonly HoleRow[], u: HardwareUse): number`, exported: `u.count × row.count`, or 0 if the row is missing.
- Holder resolution: a part's holes come from `resolveBoard(shapes, b)`, the same object `holdersOf` already reads hardware from.

- [ ] **Step 1: Write failing tests** in `hardware.test.ts`:
  - `a link counts per hole × the row's count`: row count 8, link 1 → 8.
  - `the total follows the row's count with no hardware write`: the same fixture with the row's `count` set to 10 → 10. This is Review Focus 3.
  - `typed and linked of one type sum on one line`: typed 2 + link 1×8 → `each` 10, `fromHoles` 8, text `Side: 10 (8 from holes)`.
  - `placements multiply both`: an assembly placed twice → `Side: 10 (8 from holes) × 2`, total 20.
  - `a shaped part's link counts for every user`: the Shape holds the row and the link, two users → 16. This is Review Focus 2.
  - `hardwareUsedBy counts a link-only holder`: this is Review Focus 4.
  - `a hidden part's links count` (inv 43).
  - `a faulted row still counts its stored count`.
- [ ] **Step 2: Extend** `hardwareFreeIdentity.test.ts` with a holed, typed-hardware, link-free fixture. Assert `hardwareUseText` and totals are unchanged against a literal expected string, not a value computed by the code under test (inv 23).
- [ ] **Step 3: Run** `npx vitest run src/document/hardware`. Expected: FAIL on the new tests.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Mutate:** make `linkedCount` return `u.count` (ignoring holes) and see the tests fail. Revert.
- [ ] **Step 6: Add a cut-list grouping test** to the existing cut list test file (grep `buildCutList` tests). Two parts identical except that one has a link → ONE row.
- [ ] **Step 7: Run** `npx vitest run src/document`, then `npm run build`. Expected: PASS.
- [ ] **Step 8: Commit** `feat(hardware-links): hardware.ts counts links per hole at read time`.

### Task 4: The store — prune in `edit()`, the link action, typed edits keep links

**Files:**
- Modify: `src/store/store.ts`:
  - `edit()` (~930): `const next = pruneHardwareLinks(pruneMaterials(turnDimensions(doc, fn(doc))));`;
  - the action interface (~599, next to `removeHoleRow`);
  - a new action next to `setHardware` (~2850).
- Test: `src/store/hardware.store.test.ts`

**Interfaces:**
- Consumes: Task 1's `withHardwareLink`, `pruneHardwareLinks`.
- Produces: `setHoleHardware: (boardId: string, rowId: string, type: string, count: number | null) => void`. Its guards:
  - `readOnly()` → return;
  - the type exists unless `count === null`;
  - `count` is a whole number in 1..999 or null;
  - the board is in `worldParts`, and the row is in its resolved `holes`.
  It writes through `mapWorld` + `oneEditPerTarget`, exactly as `setHardware`'s part branch does, with `withHardwareLink`. It is one `edit()` and one undo entry, and an unchanged result pushes none (inv 4).

- [ ] **Step 1: Write failing tests** in `hardware.store.test.ts`:
  - `setHoleHardware adds a link; one undo entry; undo removes it`;
  - `setHoleHardware with the same count pushes no undo entry`;
  - `setHoleHardware refuses 0, 1000, 1.5, an unknown type, an unknown row` (doc unchanged);
  - `setHardware on a typed entry keeps that type's links` (Review Focus 1);
  - `removeHoleRow drops the row's links in the same undo entry; undo restores both`;
  - `a shaped part's link is written to the Shape`;
  - `Duplicate, copy in a row and Ungroup keep a part's link` (Review Focus 5);
  - **re-fit survival**, one test each:
    - Fit the joint again (`camJoint` Fit, fu 602) on a linked B bore;
    - Bore leg sockets re-run on a linked socket row;
    - Fit the stretcher again on a linked leg socket.
    For each, the link survives. Spec §3.5's audit says ids are kept; this proves it.
  - `an edit touching no links leaves hardware arrays the SAME objects`.
- [ ] **Step 2: Run** `npx vitest run src/store/hardware.store.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Mutate:** remove the prune from `edit()` and see the removeHoleRow test fail. Revert.
- [ ] **Step 5: Run** `npx vitest run src/store`, then `npm run build`. Expected: PASS. **If a re-fit survival test fails, stop and report.** The spec's audit was wrong for that path, and the carry rule is the user's decision.
- [ ] **Step 6: Commit** `feat(hardware-links): setHoleHardware; edit() prunes links whose row is gone`.

### Task 5: Refine keeps a link only on its own row, and says when one is dropped

**Files:**
- Modify: `src/document/generated.ts`, where the carried hardware is written (~576, `hardware: c ? c.hardware.map(copyHardwareUse) : []`). Filter links to rows present in the part's restored `holes` (`restoreHoles`, ~524, already returns an original row with its ORIGINAL id when its world form matches).
- Modify: `src/document/carryText.ts` `carriedSummary`.
- Test: `src/document/carryText.test.ts` (or the existing `carriedSummary` test file; grep it) and the generated/refine test that covers `restoreHoles`.

**Interfaces:**
- Produces: `carriedSummary` adds to `check`, for each original part `o` with a refined part `r` of the same flat name, one line per link of `o` whose (type, row) is not in `r.hardware`: `` `${o.name}'s ${typeName} link to a hole row was dropped — the row changed; link it again in Holes.` ``. Type names come from `original.hardwareTypes`.

- [ ] **Step 1: Write failing tests:**
  - `a refined part whose linked row comes back unchanged keeps the link`;
  - `a refined part whose linked row moved loses the link and carriedSummary names it`;
  - `a link-free refine's summary is unchanged` (byte for byte against a literal).
- [ ] **Step 2: Run** these tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Mutate:** skip the filter in generated.ts and confirm the dropped-link test still fails, either on the loader's own drop or on the summary. Record which in the commit message.
- [ ] **Step 5: Run** `npx vitest run src/document src/generate`, then `npm run build`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(hardware-links): Refine keeps links on restored rows and names a dropped one`.

### Task 6: The panels — Takes in Holes, link lines in Hardware

**Files:**
- Modify: `src/document/hardware.ts`: add `linkLineText(type: HardwareType, u: HardwareUse, row: HoleRow, rowText: string): string` and `takesText(rows: readonly { type: HardwareType; total: number }[]): string[]`. These are the copy from Global Constraints, built in the module, not in the component (inv 19's spirit).
- Modify: `src/panels/Holes.tsx` (`HoleRowView`, after the head controls): the `Takes` block (spec §4.4).
- Modify: `src/panels/Hardware.tsx`. `entries` renders only `!u.row` as editable. Read-only link lines come after them via `linkLineText`, with the row text from `holeLine(board, row, units)` (`holeText.ts:83`). The `Add hardware` menu's `had` checks typed entries only.
- Modify: `src/styles.css` only if the block needs it. Read `docs/module-map.md`'s `styles.css` per-file rule first.
- Test: `src/panels/Holes.test.tsx`, `src/panels/Hardware.test.tsx`, `src/document/hardware.test.ts` (text).

**Interfaces:**
- Consumes: Task 4's `setHoleHardware`; Task 3's `linkedCount`.
- Selectors return stored arrays or primitives only (inv 43, inv 55). Filter in a `useMemo`, never in a selector.

- [ ] **Step 1: Write failing tests:**
  - text: `linkLineText` gives `Screw — 1 per hole × 8 holes = 8 (row: …)`, and with 1 hole, `× 1 hole = 1`;
  - Holes panel:
    - the `Add hardware…` select lists types not yet linked to this row;
    - choosing one calls `setHoleHardware(board, row, type, 1)`;
    - the `per hole` field commits on blur and refuses 0 with `Enter a whole number, 1 to 999`;
    - `✕` removes the link;
    - with no types, the note `Add a hardware type in Hardware first.` shows;
  - Hardware panel:
    - a link shows as a read-only line, with no CountField for it;
    - a type with only a link is still offered in `Add hardware`.
- [ ] **Step 2: Run** `npx vitest run src/panels/Holes.test.tsx src/panels/Hardware.test.tsx src/document/hardware.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Reuse `CountField` with `max={HARDWARE_COUNT_MAX}`, the same as `Hardware.tsx`. Wrap the block in the row's existing `EditLock` scope (inv 47).
- [ ] **Step 4: Run** `npx vitest run src/panels`, then `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(hardware-links): Takes block on hole rows; link lines in Hardware`.

### Task 7: The Plans sheet's Hardware table

**Files:**
- Modify: `src/panels/PlansSheet.tsx`: after the assemblies map, inside the parts-non-empty branch: `{hardware.length > 0 && <section className="plans-section plans-hardware" aria-label="Hardware"><h3>Hardware</h3><table>…</table></section>}`, with `const hardware = hardwareTotals(doc)`. Add a `<thead>` with `Hardware`, `Count`, `Used by`. Rows give `t.type.name`, `t.total`, `hardwareUseText(t)`.
- Modify: `src/styles.css`, print rules only if the table needs them. Follow the cut list's `cutlist-hardware` styles.
- Test: `src/panels/PlansSheet.test.tsx`

- [ ] **Step 1: Write failing tests:**
  - `the Plans sheet lists hardware with counts and where-used, linked counts included`;
  - `no packs or prices appear` (no `$`, no `pack` text in the section);
  - `a hardware-free project's sheet is byte for byte as before`: snapshot the sheet's `innerHTML` for a hardware-free fixture BEFORE implementing, commit the expected string as a literal, and assert equality after;
  - `hidden parts' hardware is in the table`.
- [ ] **Step 2: Run** `npx vitest run src/panels/PlansSheet.test.tsx`. Expected: FAIL on the new tests (the identity test passes before and after).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/panels/PlansSheet.test.tsx`, then `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(hardware-links): Hardware table on the Plans sheet (fu 406)`.

### Task 8: Docs

**Files:** `docs/invariants.md` (inv 55 full text), `CLAUDE.md` (inv 55 condensed, Versioning's `CURRENT_VERSION`, the test count, `hardware.ts` in the ONE-homes table if the wording changes), `docs/module-map.md` (hardware files' roles, Holes/Hardware/PlansSheet entries), `docs/follow-ups.md`, `docs/feature-gaps.md` (Hardware row).

- [ ] **Step 1: Rewrite inv 55** per spec §7, in both files, with the PROHIBITION verbatim in both.
- [ ] **Step 2: Follow-ups.**
  - Mark 404 and 406 shipped (merged; "deployed" comes at deploy).
  - Add new entries from 665: auto-link from presets (Hinge cup, cam pair, Add joint); one per N holes; keyed Plans balloons for hardware.
  - Update the indexes at the top of `docs/follow-ups.md`.
- [ ] **Step 3: Run** `wc -c CLAUDE.md`. Expected: under ~60KB.
- [ ] **Step 4: Commit** `docs(hardware-links): inv 55 linked rule, schema 36, module map, follow-ups`.

### Task 9: Whole-branch gate and browser verification

- [ ] **Step 1: Run** `npm test` and `npm run build`. Expected: all pass, tsc clean. Re-run timing guards quiet before calling one a regression.
- [ ] **Step 2: Whole-branch review** (a fresh reviewer, given the spec and the diff).
- [ ] **Step 3: Browser checks** on the dev server in the user's Chrome (`localhost:5199` over the tunnel). Write `docs/browser-verification-hardware-links.md`. The checks:
  - (1) a countersink row of 8 linked to Screw shows `Takes 8 Screw in all`, and Properties shows the link line;
  - (2) setting the row count to 10 makes Properties, the cut list and Buying read 10;
  - (3) undo returns to 8;
  - (4) removing the row removes the link (one undo restores both);
  - (5) Plans shows the Hardware table;
  - (6) a hardware-free project's Plans shows no table.
  Leave test projects in place, and never clear the dev profile.
- [ ] **Step 4: Merge** `git checkout master && git merge --no-ff hardware-links`. Verify the merged tree (`npm test`, `npm run build`), then `git branch -d hardware-links`.
- [ ] **Step 5: Deploy only on the user's word,** per `DEPLOYMENT.local.md`, then update the Status block, the rollback line (the nearest refusing boundary becomes `1fd271ac`, schema 35) and `docs/rounds.md`.
