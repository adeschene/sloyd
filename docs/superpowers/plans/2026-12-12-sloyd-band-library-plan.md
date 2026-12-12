# Band library (fu 399) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser library of band types (`sloyd.bandTypes.v1`) that Materials & prices keeps in step and the Banding menus offer, a
pick adopting the type (and its custom wood, from the material library) in one undo entry.

**Architecture:** Mirror fu 405's hardware library file for file: a document-layer validator, two `StorageAdapter` methods and a
fifth watched store; a pure panels-layer draft module for the dialog's library rows and the library half of a Save; a store `adopt`
argument on `setBands`; App holds the library in state and threads it to the dialog and to `Banding`.

**Tech Stack:** TypeScript, React, Zustand, Vitest (+ Testing Library).

**Spec:** `docs/superpowers/specs/2026-12-12-sloyd-band-library-design.md` (read it whole; it wins over this plan).

## Global Constraints

- No schema change: `CURRENT_VERSION` stays 55; no document field is added.
- Storage key `sloyd.bandTypes.v1`, value `{ layout: 1, types: BandType[] }`; reading never writes; only through `StorageAdapter` (`storage/seam.test.ts`).
- The built-in `band-iron-on` is never in the library (dropped on read, never written, never offered).
- A library solid entry's `material` is a built-in solid or an `m-s-…` id; anything else drops the ENTRY (never pine).
- Material adoption goes only through `upsertMaterials`; the offer rule for a missing custom wood is `pickerLibrary`.
- `SideSelect` lists project types only.
- `src/exports.allow.json` must not grow; layer order (`src/layers.test.ts`) holds: `storage` imports `document`, never `panels`.
- Copy (draft, Claude's; copy review is a follow-up): `Not in your library`, `Add to library`, `Differs from your library`,
  `Use library version`, `Your library`, `Same name as a project band type`, `Your library has another band type called "<name>"`,
  `Your library already has a band type called "<name>" — rename one first.`, `Its wood is not in your material library, so other
  projects cannot use this edging.`, `Your band library could not be read, so it is left as it is.`, failed write `your band library`,
  menu detail `From your library`.
- Every refusal and ordering test gets a MUTATION step (break the guarded line, see the test go red, restore). Plan- and spec-supplied
  expectations have been wrong before: if one looks wrong, stop and report, never bend the test.
- `npm test` does not typecheck; each task ends with `npx tsc -b` clean on its files, the last with `npm run build`.

## Review Focus

1. A library entry whose custom wood was later DELETED from the material library: not offered (no crash, no `m-s-…` label in a menu). Test in Task 4.
2. A project that already holds the library entry's wood (by id) but with a different price/density: the pick must not replace the project's material. Test in Task 3.
3. A name typed in the dialog that equals a library entry's name while that entry is also edited in the same Save (rename swap): the touched-clash rule must judge the RESULT, not the inputs. Test in Task 2.
4. Another tab wrote the band library between dialog open and Save: Save plans against the fresh read and keeps the other tab's entries. Test in Task 5.
5. Exploded view: a menu pick is refused at `setBands`' `readOnly()` before adoption, nothing written. Test in Task 3.

---

### Task 1: Validator and storage

**Files:**
- Modify: `src/document/document.ts` (beside `validateBandTypes`, ~1172)
- Modify: `src/storage/types.ts` (`SettingsStore`, `StorageAdapter`), `src/storage/browser.ts` (beside `getHardwareLibrary`, ~757; `watchSettings`)
- Test: `src/document/bandLibrary.test.ts` (new), `src/storage/browser.bands.test.ts` (new, the shape of `browser.hardware.test.ts`)

**Interfaces:**
- Produces: `validateBandLibrary(raw: unknown): BandType[]` (exported from `document/document.ts`);
  `StorageAdapter.getBandLibrary(): Promise<{ types: BandType[]; readFailed: boolean }>`, `setBandLibrary(types: BandType[]): Promise<boolean>`;
  `SettingsStore` gains `'bands'` (last).

- [ ] **Step 1: Failing validator tests** (`bandLibrary.test.ts`): a valid tape and a valid solid (`material: 'maple'`) and a solid with
  `material: 'm-s-abc'` round-trip unchanged; dropped: `id: 'band-iron-on'`, `material: 'plywood'`, `material: 'm-v-x'`, `material: 'm-p-x'`,
  `material: 'nope'`, `kind: 'weird'` (no throw), a solid with thickness 0, a tape with `tapeWidth: 0`, a negative price; a second
  `/`-id duplicate keeps the first (`takeRefId`); two `Maple` names → second renamed by `dedupeNames`; the result NEVER contains the built-in.
- [ ] **Step 2: Run** `npx vitest run src/document/bandLibrary.test.ts` → FAIL (not exported).
- [ ] **Step 3: Implement.** Extract `validateBandTypes`' per-entry field checks into one private `bandFields(t, material: (raw: unknown) => string | null)`
  used by both (the document passes its pine fallback, the library passes a check returning null for a non-solid id, which drops the
  entry); `validateBandTypes`' output must stay byte for byte as before (its existing tests prove it). The library version skips `refuseBand`.
- [ ] **Step 4: Run** the new test and `npx vitest run src/document` → PASS (existing banding load tests unchanged).
- [ ] **Step 5: Failing storage tests** (`browser.bands.test.ts`): absent → `{ types: [], readFailed: false }`; `'{'`, `'[]'`, `{layout:2,types:[]}`,
  `{layout:1}`, `{layout:1,types:{}}` → `readFailed: true`; a read leaves `localStorage` byte-identical; `setBandLibrary` then
  `getBandLibrary` round-trips; an invalid entry in storage is dropped on read; a `storage` event with key `sloyd.bandTypes.v1` calls the
  `watchSettings` callback with `'bands'`, and `null` key (clear) calls it for all five.
- [ ] **Step 6: Run** → FAIL. **Step 7: Implement** (`BANDS_KEY = 'sloyd.bandTypes.v1'`, `BANDS_LAYOUT = 1`, copy of the hardware pair;
  add `[BANDS_KEY, 'bands']` to `watchSettings`' keys). Any other `StorageAdapter` implementation or test double (grep `getHardwareLibrary`)
  gains the two methods. **Step 8: Run** `npx vitest run src/storage src/document` and `npx tsc -b` → PASS.
- [ ] **Step 9: Mutate:** make the validator accept `m-v-` → a test goes red; restore. Make `getBandLibrary` treat `layout: 2` as fine → red; restore.
- [ ] **Step 10: Commit** `feat(bands): band library storage and validator (fu 399)`.

### Task 2: Dialog draft logic (pure)

**Files:**
- Modify: `src/panels/bandTypesDraft.ts`
- Create: `src/panels/bandLibraryDraft.ts`
- Test: `src/panels/bandLibraryDraft.test.ts` (new); existing `bandTypesDraft*.test.ts` must pass unchanged.

**Interfaces:**
- Consumes: `validateBandLibrary` (Task 1), `RowSource` from `materialsDraft.ts`, `sameBandType`, `BUILT_IN_BAND_ID`.
- Produces:
  - `BandRow` gains `source: RowSource`, `addToLibrary: boolean`, `from?: BandType`; `initialBandRows(types)` yields `source: 'project', addToLibrary: false`; `newBandRow` yields `source: 'new'`.
  - `fromDraft`, `bandFieldValid` and the untouched-field rule read `r.from ?? r.original` (exact numbers after Use library version, inv 5).
  - `planBandTypes` ignores `source === 'library'` rows (they never enter the project's list).
  - `bandLibraryDraft.ts`:
    - `initialBandRowsWithLibrary(project: readonly BandType[], library: readonly BandType[]): BandRow[]` — project rows, then library entries whose id the project lacks, as `source: 'library'`.
    - `withAddedBandRow(rows, row): BandRow[]` — inserted before the first library row.
    - `libraryVersionOfBand(r: BandRow, library: readonly BandType[]): BandRow` — draft from the entry, `from` = entry, `original` kept.
    - `bandRowNotes(r, rows, library, woodLibrary: readonly CustomMaterial[] | null): { notInLibrary: boolean; differs: boolean; sameNameAsProject: boolean; libraryClash: boolean; woodMissing: boolean }` — all false on the built-in row; `woodMissing` only for a solid whose draft material starts `m-s-` and `woodLibrary` (null = unreadable → false) lacks that id.
    - `planBandLibrary(rows, library, project: readonly BandType[], opts: { solids: readonly string[]; readFailed?: boolean }): BandType[] | null | { refused: string }` — the hardware rule set (`planHardwareLibrary`), with the built-in never written; a library row judged by `bandRowRefusal(r, [r], { parts: [], solids: new Set([...opts.solids, <the row original's material, when solid>]) })`.
    - `rebaseBandRowsWithLibrary(rows, types, library): BandRow[]` — `rebaseHardwareRows`' non-marked branch for band rows (replaces `rebaseBandRows` at its call site; keep `rebaseBandRows` only if still imported, else delete it and its exports-allow entry if any).

- [ ] **Step 1: Failing tests** — rows order (project, then library-only by library order); `withAddedBandRow` lands before `Your library`;
  notes: project row not in library → `notInLibrary`; edited price → `differs`; built-in row → all false even when edited; library row named like
  a project type (case-insensitive, after `cleanName`) → `sameNameAsProject`; project row named like a different entry → `libraryClash`;
  `woodMissing` true for `m-s-x` absent from the wood library, false when present, false for `maple`, false when the wood library is `null`.
  `libraryVersionOfBand` then `fromDraft` returns the entry's exact numbers (use a thickness like `0.2501` whose display rounds).
  `planBandLibrary`: unchanged → `null`; `readFailed` → `null`; a new project row → appended; an edited project row → updated in place;
  `addToLibrary` → written; built-in edited → never written; an edited row clashing with a different entry → skipped, not refused;
  `addToLibrary` on it → `{ refused: 'Your library already has a band type called "Maple" — rename one first.' }`; library row edited → upserted;
  library row deleted → removed; a library row with an empty name → refused with `Give the band type a name.`;
  **rename swap** (Review Focus 3): library entry `A` renamed to `B` while project row `B` exists in the library as `B` (another id) → refused
  (the result has two `B`s, one touched); stored case variants `Tape`/`tape` untouched → not refused.
  `planBandTypes` with a library row present → that row absent from its output.
  Rebase: a row the project took but the library still lacks keeps `addToLibrary`; a library row whose entry is gone leaves; a deleted project row
  whose id the library holds becomes a library row (not deleted).
- [ ] **Step 2: Run** `npx vitest run src/panels/bandLibraryDraft.test.ts` → FAIL. **Step 3: Implement.** **Step 4: Run** it plus
  `npx vitest run src/panels/bandTypesDraft` → PASS.
- [ ] **Step 5: Mutate:** remove the built-in skip in `planBandLibrary` → red; drop the touched-only condition from the clash check → the
  case-variant test goes red; read `r.original` instead of `r.from ?? r.original` → the exact-number test goes red. Restore each.
- [ ] **Step 6:** `npx tsc -b` clean. **Commit** `feat(bands): band library rows and save plan (fu 399)`.

### Task 3: Store — `setBands` adopts

**Files:**
- Modify: `src/store/store.ts` (`setBands` type ~760, body ~3545)
- Test: `src/store/store.bandLibrary.test.ts` (new)

**Interfaces:**
- Consumes: `validateBandLibrary`, `validateCustomMaterial` (`document/materials.ts`), `upsertMaterials`, `pickerLibrary`.
- Produces: `setBands(ids: string[], sides: readonly ProfileSide[], type: string | null, adopt?: { type: BandType; materials: CustomMaterial[] }) => string | null`.
  Adoption applies only when `type !== null`, `adopt.type.id === type` and no project type has that id (else `adopt` is ignored, as today).
  Refused (returns `null`, NOTHING written, no undo entry — matching `setHardware`'s silent refusal; the menu never offers these): adopt type
  fails `validateBandLibrary`; its name clashes with a project type (`keyOf`); a material is not an `m-s-` id equal to the type's wood or fails
  `validateCustomMaterial`; a material the project lacks is not in `pickerLibrary(doc.materials, adopt.materials)`; after the upsert the wood is
  still unknown to the catalog. Only materials whose id the project LACKS are upserted. The joint/slot refusals run against the adopted
  document (`withAdopted(doc)`), and the ONE `edit()` writes materials, band type and bands together. `readOnly()` first.

- [ ] **Step 1: Failing tests** — a tape pick: one `edit`, `doc.bandTypes` gains the entry at the end, the part's bands use it, ONE undo
  removes both (assert the undo stack length grew by exactly 1 and the post-undo doc equals the pre-pick doc); a solid pick with wood `m-s-w`
  absent from the project: material appended, `pruneMaterials` keeps it, one undo removes all three; project already holds `m-s-w` with a
  different price/density: project copy unchanged (Review Focus 2); adopt ignored when the id is already in the project (no second copy);
  refused, doc identical (`toBe`) and undo stack unchanged: name clash, label clash with a project material, `material: 'm-v-x'`, missing
  wood (materials `[]`), invalid type (thickness 0 solid), exploded (Review Focus 5); a dovetailed part whose joint the adopted solid band
  reaches → the joint refusal string, nothing written.
- [ ] **Step 2: Run** `npx vitest run src/store/store.bandLibrary.test.ts` → FAIL. **Step 3: Implement.** **Step 4: Run** it and
  `npx vitest run src/store` → PASS.
- [ ] **Step 5: Mutate:** move adoption into a second `edit()` → the one-undo test goes red; drop the label-clash check → red; upsert all
  materials, not only missing ids → Review Focus 2 goes red. Restore each.
- [ ] **Step 6:** `npx tsc -b`. **Commit** `feat(bands): setBands adopts a library band type and its wood (fu 399)`.

### Task 4: Banding menus

**Files:**
- Create: `src/panels/bandOffer.ts`
- Modify: `src/panels/Banding.tsx`, `src/panels/Properties.tsx` (both `<Banding>` sites, `GroupProperties`, `Properties` props)
- Test: `src/panels/bandOffer.test.ts` (new), `src/panels/Banding.test.tsx`

**Interfaces:**
- Consumes: Task 3's `setBands(…, adopt)`; `pickerLibrary`; `BUILT_IN_SOLIDS`-style built-in check (`MATERIALS`, `isSheetGood`).
- Produces: `offerableBandTypes(project: { bandTypes: readonly BandType[]; materials: readonly CustomMaterial[] }, bandLibrary: readonly BandType[], materialLibrary: readonly CustomMaterial[] | null): { type: BandType; materials: CustomMaterial[] }[]`
  (library order; `materials` is `[]` or the one library material to adopt; `materialLibrary` null = unreadable). `Banding` gains props
  `bandLibrary?: readonly BandType[]` and `materialLibrary?: readonly CustomMaterial[] | null` (defaults: none offered). `Properties` gains
  `bandLibrary?: BandType[]` and passes `library`/`bandLibrary` down; App passes `[]` when the band library read failed and `null` for the
  material library when its read failed.

- [ ] **Step 1: Failing tests** (`bandOffer.test.ts`): offered: a tape; a solid on `maple`; a solid on a project-held `m-s-a` (materials `[]`);
  a solid on library-only `m-s-b` (materials `[that entry]`). Not offered: id in the project; name clash with a project type; wood `m-s-c` in
  neither (Review Focus 1); wood `m-s-d` whose label equals a project material's; wood missing with `materialLibrary: null`.
  (`Banding.test.tsx`): with no library the menu's item labels equal today's list exactly (pin the array); with a library, its items follow the
  project's, each `detail: 'From your library'`, before `Remove all bands` / `New solid edging…`; picking `Maple tape: all edges` adds the
  type and bands the part in one undo; a library item whose adopted band would fault is disabled with `bandEditRefusal`'s reason computed over
  `[...types, entry]`; `SideSelect` options never include a library type.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run src/panels/Banding src/panels/bandOffer src/panels/Properties` → PASS.
- [ ] **Step 5: Mutate:** offer a wood in neither library → Review Focus 1 test red; restore.
- [ ] **Step 6:** `npx tsc -b`. **Commit** `feat(bands): library band types in the Banding menus (fu 399)`.

### Task 5: Materials & prices dialog and App

**Files:**
- Modify: `src/panels/MaterialsDialog.tsx` (props, `FreshStores`, band rows state/rebase, `bandSection`, `save`, the modal note ~683),
  `src/App.tsx` (state beside `hardwareLibrary` ~164; start-up read; `watchSettings` ~242; `readFresh` and `onSave` ~1236; Properties props ~1150)
- Modify: `SavePlan` type (wherever `hardwareLibrary` is declared on it) gains `bandLibrary: BandType[] | null` and `unwritten.bandLibrary?: boolean`
- Test: `src/panels/MaterialsDialog.bandLibrary.test.tsx` (new); existing `MaterialsDialog*.test.tsx` pass (update only the modal note string)

**Interfaces:**
- Consumes: Task 2 (`initialBandRowsWithLibrary`, `withAddedBandRow`, `libraryVersionOfBand`, `bandRowNotes`, `planBandLibrary`,
  `rebaseBandRowsWithLibrary`), Task 1 storage.
- Produces: dialog props `bandLibrary?: BandType[]`, `bandLibraryReadFailed?: boolean`; `FreshStores.bands: { types: BandType[]; readFailed: boolean }`.

Behaviour (spec §2): library rows under `<h4 className="material-note">Your library</h4>`; per-row notes and the two buttons, as the hardware
section renders them; a library row's ✕ marks it deleted (Undo delete) with no usage refusal; `solidLabel(id)` falls back to the MATERIAL
library before the raw id; the failed-read line under the legend; `+ Add band type ▾` uses `withAddedBandRow`; Save plans `planBandLibrary`
against `fresh.bands` and the open-time snapshot for `unwritten`, exactly as `freshHardware` / `openHardware`; App writes
`plan.bandLibrary` with `setBandLibrary` (failure → `your band library`), updates state on success, re-reads on `'bands'`.
Modal note (draft copy): `Your materials, hardware types, band types and prices are stored in this browser; each project also keeps a copy of
the materials, hardware types and band types it uses. Undo reverts the project's copies, not your libraries or material prices.`

- [ ] **Step 1: Failing tests** — library rows render under `Your library` after project rows; a project row shows `Not in your library` and
  `Add to library`, and Save sends `bandLibrary` containing it; editing a library row's price and saving sends it updated and leaves
  `bandTypes` `null`; `Use library version` then Save writes the entry's exact numbers to the project; deleting a library row sends it removed;
  `bandLibraryReadFailed` → the line, no library rows/notes/buttons, `bandLibrary: null`; a solid library row on library-only wood reads the
  wood's LABEL in its select (not `m-s-…`); the wood note shows for a project solid row on `m-s-x` not in the material library; **two tabs**
  (Review Focus 4): `readFresh` returns a band library with an extra entry → the saved `bandLibrary` keeps it; fresh read failed but the user
  edited the library → `unwritten.bandLibrary: true`; exploded → no library write. With only the built-in in the project and an empty library,
  the Edge banding section's text content equals master's (pin the string).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** dialog, then App. **Step 4: Run** `npx vitest run src/panels/MaterialsDialog src/App` → PASS.
- [ ] **Step 5: Mutate:** plan against the open-time library instead of `fresh.bands` → two-tab test red; restore.
- [ ] **Step 6:** `npm run build` clean; full `npm test` green (timing guards: re-run quiet). **Commit** `feat(bands): band library in Materials & prices and App (fu 399)`.

### Task 6: Docs

**Files:** `docs/module-map.md` (new files `bandLibraryDraft.ts`, `bandOffer.ts`; storage key list), `docs/follow-ups.md` (fu 399's Status:
BUILT on `band-library`; NEW entries at the file end in their own section `## From the band library round — 2026-12-12`: fu 1039 the built-in
tape's remembered price (spec non-goal), fu 1040 copy review of the drafted strings above), `docs/follow-ups.md` indexes (Feature-sized: 399),
`CLAUDE.md` follow-ups count line (1–1040). No invariant changes (none is added or altered; confirm by reading invs 49, 54, 55).

- [ ] **Step 1:** Write the entries; check each follow-up Status line sits inside its own entry. **Step 2: Commit** `docs: band library (fu 399), fu 1039–1040`.
