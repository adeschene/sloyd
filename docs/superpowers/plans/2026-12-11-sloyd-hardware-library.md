# Hardware library (fu 405) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser library of hardware types (`sloyd.hardware.v1`) that Materials & prices keeps in step and every `+ Add hardware ▾` menu picks from.

**Architecture:** Mirrors the custom-material library: a `StorageAdapter` pair read once by App, a pure draft module for the dialog's library rows and plan, and an `adopt` argument on the two hardware store actions so a pick copies the type and adds it in ONE edit. No schema change.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-sloyd-hardware-library-design.md`

## Global Constraints

- Storage key `sloyd.hardware.v1`, value `{ layout: 1, types: HardwareType[] }`; reading never writes; missing key → `{ types: [], readFailed: false }`; bad JSON / non-object / `layout !== 1` / `types` not an array → `{ types: [], readFailed: true }`.
- The library holds NO marked types: an entry with `biscuit`, `domino`, `dowel` or `cam` is dropped on read; a marked type is never written to it, never shows a library note or button.
- "Differs" compares `name`, `packSize`, `pricePerPack`, `weight` exactly.
- Copy, verbatim: `Your library` (heading before library rows); `Not in your library`; `Add to library`; `Differs from your library`; `Use library version`; `Delete`; `Same name as a project hardware type`; `Your library has another hardware type called "<name>"`; refusal `Your library already has a hardware type called "<name>" — rename one first.`; failed-read line `Your hardware library could not be read, so it is left as it is.`; failed write joins the existing sentence as `your hardware library`; menu detail `From your library`.
- `CURRENT_VERSION` stays 55; no document field added.
- `src/exports.allow.json` only shrinks; every new export is imported by a production module.
- Layer order (CLAUDE.md): `document` imports nothing from `storage`/`panels`; `storage` may import `document`.
- Inv 47: the dialog's Hardware section is already disabled while exploded (no library write then); `adopt` goes through `edit()` so exploded refuses.
- Inv 5 / R13: an untouched draft field writes the stored value exactly (reuse `hardwareTypesDraft.ts`' `fromDraft`/`keptPrice` rules for library rows).
- Never `git stash`; stage explicit paths; commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; `npm run build` clean before claiming done.

## Review Focus

1. A library read that failed (`readFailed`): the dialog writes NO library on Save, lists no library rows, and the Add menus list no library types; project edits still save.
2. A project type added with a name a different library entry holds: Save writes the project, skips that row's library write, shows the note; nothing refused.
3. A marked project type (biscuit, Domino, dowel, cam): never written to the library by any Save path, no notes, no buttons.
4. Picking a library type, then Undo: both the type and the use leave the document in one step; the library is unchanged.
5. An `adopt` whose name equals an existing project type's (a stale menu): refused inside the action, document unchanged, no undo entry.

---

### Task 1: Storage and the library validator

**Files:**
- Modify: `src/document/hardwareModel.ts` (or wherever the field checks live — `validateHardwareTypes` is in `src/document/document.ts:1205`)
- Modify: `src/storage/types.ts`, `src/storage/browser.ts`
- Modify: `src/App.test.tsx` (its fake adapter gains the two methods)
- Test: `src/storage/browser.hardware.test.ts` (new), and the validator's test beside its module

**Interfaces:**
- Produces: `validateHardwareLibrary(raw: unknown): HardwareType[]` exported from `src/document/` — the same per-entry field rules as `validateHardwareTypes` (name non-empty after trim and `cleanName`, `packSize` integer 1..`PACK_SIZE_MAX`, price `null`/absent or finite ≥ 0, weight finite > 0 else the field dropped, id through `takeRefId`, names deduped the first kept), but any entry carrying a `biscuit`, `domino`, `dowel` or `cam` key is DROPPED. Refactor so both validators share one per-entry field check (no copied rules).
- Produces: `StorageAdapter.getHardwareLibrary(): Promise<{ types: HardwareType[]; readFailed: boolean }>` and `setHardwareLibrary(types: HardwareType[]): Promise<boolean>` (doc comments as the material pair's).

- [ ] **Step 1: Write failing tests** — `browser.hardware.test.ts`: absent → `{ types: [], readFailed: false }`; `'{'` → readFailed; `{ layout: 2, types: [] }` → readFailed; `{ layout: 1 }` → readFailed; a read leaves the stored string byte-identical; round trip of `[{ id: 'h1', name: 'Hinge', packSize: 2, pricePerPack: 4.5, weight: 0.1 }]`; an entry with `biscuit: '20'` dropped; an entry with `packSize: 0` dropped; two `Hinge` → one; `setHardwareLibrary` with a throwing store → false. Validator test: a document's `validateHardwareTypes` output is unchanged for a marked fixture (biscuit + cam + dowel) — guard the refactor.
- [ ] **Step 2: Run** `npx vitest run src/storage/browser.hardware.test.ts` → FAIL (method missing).
- [ ] **Step 3: Implement** `HARDWARE_KEY = 'sloyd.hardware.v1'`, `HARDWARE_LAYOUT = 1`, the two methods copying `getMaterialLibrary`'s shape; the shared field check; the App.test fake adapter's two methods (in-memory, like `materialLibrary`).
- [ ] **Step 4: Run** the new tests, `src/storage`, `src/document/*hardware*`, `src/storage/seam.test.ts`, `src/layers.test.ts`, `src/exports.test.ts` → PASS. Mutate: remove the marker drop → the biscuit test fails; restore.
- [ ] **Step 5: Commit** `fu 405: the hardware library in browser storage`.

### Task 2: `adopt` on the store's hardware actions

**Files:**
- Modify: `src/store/store.ts` (`setHardware` ~4100, `setSelectionHardware` ~4128, their interface lines ~961/966)
- Test: `src/store/hardwareAdopt.store.test.ts` (new; copy fixture helpers from `hardware.store.test.ts`, never import a test file)

**Interfaces:**
- Produces: `setHardware(target: HardwareTarget, type: string, count: number | null, adopt?: HardwareType): void`; `setSelectionHardware(ids: string[], type: string, count: number | null, mode?: 'all' | 'missing', adopt?: HardwareType): void`.
- Rule: when `adopt` is given and `adopt.id === type` and no project type has that id: refuse (write nothing) if `adopt` carries any marker key or its name (`cleanName`, trimmed, case-insensitive) equals a project type's name; otherwise the ONE `edit()` appends `adopt` to `doc.hardwareTypes` and applies the use as the action does today. When a project type already has the id, `adopt` is ignored. All refusals before `edit()`.

- [ ] **Step 1: Write failing tests**: adopt on a part → `doc.hardwareTypes` ends with the type, part has `{ type, count: 1 }`, `past.length + 1`; one `undo()` → both gone (`doc` equals the before doc by value); adopt on the project target and on an assembly; `setSelectionHardware(['a','b'], id, 1, 'missing', adopt)` → type once, both parts; name clash (`'hinge'` vs project `Hinge`) → doc identical (`toBe`), no undo entry; marked adopt → refused; adopt when the id is already a project type → behaves exactly as without adopt (type list unchanged); exploded → refused.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** in both actions, sharing one small helper for the adopt check and the appended list.
- [ ] **Step 4: Run** the new file + `src/store` → PASS; `npm run build`. Mutate: drop the name-clash check → its test fails; restore.
- [ ] **Step 5: Commit** `fu 405: adopt a library hardware type in the same edit`.

### Task 3: The Add menus list the library

**Files:**
- Modify: `src/panels/Hardware.tsx` (`Hardware`'s `menu()`, `SelectionHardware`'s menu), `src/panels/Properties.tsx` (thread a `hardwareLibrary` prop to both, as `library` is threaded for materials), `src/App.tsx` (state, read at start beside `getMaterialLibrary`, pass to Properties)
- Modify/Test: `src/panels/Hardware.test.tsx`, `src/panels/SelectionHardware.test.tsx`, `src/App.test.tsx`

**Interfaces:**
- Produces: `libraryPicks(project: readonly HardwareType[], library: readonly HardwareType[]): HardwareType[]` in `src/document/hardwareModel.ts` — library entries whose id is not a project type's and whose name (cleanName, trimmed, lower-case) is not a project type's; library order. Consumed by both menus and Task 4's dialog.
- App state `{ types: HardwareType[]; readFailed: boolean }`; Properties prop `hardwareLibrary?: HardwareType[]` (`readFailed` → pass `[]`).

- [ ] **Step 1: Write failing tests**: `libraryPicks` (id taken, name taken case-insensitive, order kept); Hardware menu shows project types, then a library type `Glide` with detail `From your library`, then `New hardware type…`; picking it → doc has the type and the part `{ Glide, 1 }`, one undo entry; a clashing library name is absent; SelectionHardware likewise with `'missing'`; App: a library read at start reaches the menu.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Menu items for picks call `setHardware(target, t.id, 1, t)` / `setSelectionHardware(ids, t.id, 1, 'missing', t)`.
- [ ] **Step 4: Run** `src/panels`, `src/App.test.tsx`, `src/document` → PASS; `npm run build`.
- [ ] **Step 5: Commit** `fu 405: the Add hardware menus offer the library`.

### Task 4: Materials & prices — library rows and Save

**Files:**
- Create: `src/panels/hardwareLibraryDraft.ts` (pure) + `src/panels/hardwareLibraryDraft.test.ts`
- Modify: `src/panels/hardwareTypesDraft.ts` (export what the new module reuses: `fromDraft`-equivalent and row refusals; no duplicated rules), `src/panels/MaterialsDialog.tsx` (props `hardwareLibrary`, `hardwareLibraryReadFailed`; rows; notes; buttons; `plan.hardwareLibrary`), `src/App.tsx` (onSave writes it: `storage.setHardwareLibrary`, failure → `'your hardware library'`; the `projectChanged` sentence unchanged)
- Test: `src/panels/MaterialsDialog.test.tsx` (or a new `MaterialsDialog.hardwareLibrary.test.tsx`), `src/App.test.tsx`

**Interfaces:**
- Library rows are `HardwareRow`s with a source (`'project' | 'library' | 'new'`, as `materialsDraft.ts`' `Row`) plus `addToLibrary: boolean`; a project row's `Use library version` replaces its draft with the library entry's text and its `original` stays the project copy (so Save writes the project).
- Produces: `planHardwareLibrary(rows, library, project): HardwareType[] | null | { refused: string }` — `null` when the library would not change or `readFailed`; otherwise the next library: existing entries in order, each updated by an edited library row or by an added/edited/Add-to-library project row (marked types skipped; an auto-write whose name a different library entry holds skipped), deleted library rows removed, new ones appended in row order. Refusals: an `Add to library` row whose name a different library entry holds; any two entries of the result sharing a name — both `Your library already has a hardware type called "<name>" — rename one first.`
- Produces: `hardwareRowNotes(row, rows, library)`: `{ notInLibrary, differs, sameNameAsProject, libraryClash }` (all false for marked rows).

- [ ] **Step 1: Write failing tests** (pure): row order (project, then library-only by id); notes for each case; marked row → all false and never in the plan; edit a project row's price → library updated; new project row → appended to library; new project row named like a different library entry → plan skips it, note `libraryClash`, NO refusal; Add to library on such a row → refusal; edit a library row → library updated, project untouched; Delete a library row → removed; nothing changed → `null`; readFailed → `null`. Dialog: the `Your library` heading and library rows render; `Use library version` then Save → project takes the library values, one undo entry; failed read shows the line and no library rows; Save with a library change calls `setHardwareLibrary` once with the plan; a failed write reports `your hardware library`. Untouched library row price/weight → written back exactly (inv 5).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** The Save gate: a library refusal joins the dialog's one refusal element (`shownRefusal`) and keeps Save off. Locked (exploded): no library plan.
- [ ] **Step 4: Run** `src/panels`, `src/App.test.tsx` → PASS; `npm run build`. Mutate: remove the marked-row skip in `planHardwareLibrary` → a test fails; restore.
- [ ] **Step 5: Commit** `fu 405: Materials & prices keeps the hardware library`.

### Task 5: Docs

**Files:** `docs/module-map.md` (storage line: `get/setHardwareLibrary`, `sloyd.hardware.v1`; `hardwareLibraryDraft.ts`; Hardware menus; `libraryPicks`; `validateHardwareLibrary`), `docs/follow-ups.md` (fu 405 Status `BUILT 2026-12-11 on branch followups-2026-12-11f (NOT merged)`, inside its entry; index line annotated; new entries after the last: (a) marked types' prices across projects (ask first), (b) two tabs overwrite each other's library (record-only, materials precedent), (c) the copy review listing every Global Constraints string, Status `open (to show the user before merge)`), CLAUDE.md (only the `npm test` counts line, from a full `npm test`; and the follow-ups range `(1–N)`).

- [ ] **Step 1:** Edit the docs; run the full `npm test` (≈10 min) and `npm run build`; record counts.
- [ ] **Step 2: Commit** `docs: fu 405 docs and copy review`.
