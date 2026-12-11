# Settings that survive other tabs (fu 1033) and remembered joint-hardware prices (fu 1032) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Materials & prices Save changes only what it changed in each browser store (another tab's work survives), and a
planner-created biscuit, Domino, dowel or cam type takes a price, pack size and weight the browser remembers.

**Architecture:** The dialog re-reads every store at Save (a `readFresh` prop App supplies) and re-runs its pure planners
against those fresh lists, before anything is written; lumber prices merge per material. A new browser store
(`sloyd.jointHardware.v1`) holds one entry per marker; the store's `edit()` funnel fills new, marked, unpriced types from it
(`withRememberedHardware`). App keeps every store fresh from `storage` events (`watchSettings`).

**Tech Stack:** TypeScript, React, Zustand, Vitest (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-11-sloyd-library-tabs-and-joint-prices-design.md` (read it whole first).

## Global Constraints

- No schema change: `CURRENT_VERSION` stays 55; no document field added. Rollback stays free.
- Only `src/storage/` touches `localStorage` (`storage/seam.test.ts`); the store never imports `storage` (`src/layers.test.ts`).
- New key exactly `sloyd.jointHardware.v1`, value `{ layout: 1, types: HardwareType[] }`; `readFailed` rules as `getHardwareLibrary`.
- Dowel markers match within `1e-9` (the `dowelPairings` tolerance); biscuit and Domino by equal size; cam: one entry.
- The fill takes `packSize`, `pricePerPack`, and `weight` for biscuit and cam only; NEVER the name or id.
- A refused Save writes nothing and changes nothing (project included); refusals are decided before `applyMaterials`.
- A failed library read at Save → that library not written, reported (`your material library` / `your hardware library` /
  `your joint hardware prices`); an unreadable PRICE store is replaced (defaults + this Save's changes).
- `src/exports.allow.json` only shrinks; a new export must be imported by production code.
- Inv 5: an untouched field writes the stored value exactly. Inv 4: an edit that changes nothing returns the SAME object.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stage explicit paths; never `git stash`.
- `npm test` does not typecheck: run `npm run build` before reporting done.

## Review Focus

1. **An untouched built-in material's price drafted from a default** must not overwrite another tab's saved price (Task 3 test
   `untouched default-drafted price keeps the fresh value`).
2. **A library row the user edited whose entry another tab deleted** comes back with the edit; one left untouched stays deleted
   (Task 3 tests).
3. **A planner run before the joint store has loaded** fills nothing and does not crash (Task 2 test `empty remembered list`).
4. **Opening the dialog on a project that already has a `#20` biscuit type** shows no separate `#20` library row; the note sits
   on the project row (Task 4 test).
5. **A second tab's Save arriving while this tab's dialog is open** — the open dialog's rows do not change; its Save still
   keeps the other tab's entries (Task 3 test with a `readFresh` returning lists different from the props).

---

### Task 1: The joint-hardware store, marker matching, and the settings watcher

**Files:**
- Modify: `src/document/hardwareModel.ts` (marker helpers)
- Modify: `src/document/document.ts` (`validateJointHardware`, beside `validateHardwareLibrary` ~1218; reuse `hardwareFields`, `takeRefId`)
- Modify: `src/storage/types.ts`, `src/storage/browser.ts` (key, get/set, `watchSettings`), and any other `StorageAdapter`
  implementation or test fake (`src/App.test.tsx`'s fake adapter)
- Test: `src/document/jointHardware.test.ts`, `src/storage/browser.jointHardware.test.ts`

**Interfaces:**
- Produces:
  - `sameMarker(a: HardwareType, b: HardwareType): boolean` — true when both carry the same ONE marker: equal `biscuit`, equal
    `domino`, `|a.dowel − b.dowel| ≤ 1e-9`, or both `cam === true`. False for an unmarked type.
  - `rememberedFor(t: HardwareType, list: readonly HardwareType[]): HardwareType | undefined` — the first `sameMarker` entry.
  - `validateJointHardware(raw: unknown): HardwareType[]` — drops a non-object, an entry with zero or ≥ 2 markers, an entry
    `hardwareFields` rejects; keeps the first per marker (by `sameMarker`); ids via `takeRefId`; keeps `weight` when valid.
  - `StorageAdapter.getJointHardware(): Promise<{ types: HardwareType[]; readFailed: boolean }>`,
    `setJointHardware(types: HardwareType[]): Promise<boolean>`.
  - `type SettingsStore = 'materials' | 'hardware' | 'shop' | 'joint'` (in `storage/types.ts`);
    `StorageAdapter.watchSettings(onChange: (store: SettingsStore) => void): () => void` — on a `storage` event from this
    adapter's storage area for `sloyd.materials.v1` → `'materials'`, `sloyd.hardware.v1` → `'hardware'`, `sloyd.shop.v1` →
    `'shop'`, `sloyd.jointHardware.v1` → `'joint'`; a null key (`clear()`) → all four, in that order; any other key → nothing.

- [ ] **Step 1: Write the failing tests**

`jointHardware.test.ts`:
- `sameMarker matches dowels within 1e-9 and not 1e-6`: `{dowel: 0.375}` vs `{dowel: 0.375 + 5e-10}` → true; vs `0.375 + 1e-6` → false.
- `sameMarker is false across kinds and for unmarked types`: biscuit `'20'` vs domino; plain vs plain → false.
- `validateJointHardware keeps the first entry per marker`: two `biscuit: '20'` entries → one, the first's id and price.
- `validateJointHardware drops an unmarked entry and a doubly marked one`.
- `validateJointHardware keeps a cam entry's weight`.

`browser.jointHardware.test.ts` (copy the setup of `browser.hardware.test.ts`):
- missing key → `{ types: [], readFailed: false }`; unparseable, a non-object, `layout: 2`, or `layout: 1` without `types` → `readFailed: true`.
- `set` then `get` round-trips; the stored JSON is exactly `{"layout":1,"types":[…]}` under `sloyd.jointHardware.v1`.
- `watchSettings`: dispatch a `StorageEvent` (with `storageArea` the adapter's store) for each of the four keys → callback
  gets the matching name; key `null` → all four in order; key `sloyd.project.x` → not called; the returned function removes the listener.

- [ ] **Step 2: Run, see them fail**

Run: `npx vitest run src/document/jointHardware.test.ts src/storage/browser.jointHardware.test.ts` — Expected: FAIL (missing exports).

- [ ] **Step 3: Implement the helpers, the validator, the adapter methods and the watcher** as the Interfaces say. Add the two
  methods and `watchSettings` to every `StorageAdapter` implementation and fake (a fake's `watchSettings` returns a no-op).

- [ ] **Step 4: Run the tests, then `npx vitest run src/storage src/document/jointHardware.test.ts src/App.test.tsx`** — Expected: PASS.

- [ ] **Step 5: Mutate**: make `sameMarker`'s dowel test `===` → the 5e-10 test fails; make the validator keep the LAST per
  marker → its test fails. Restore.

- [ ] **Step 6: Commit** `fu 1032: the joint-hardware store, marker matching, watchSettings`.

---

### Task 2: The fill in `edit()`

**Files:**
- Modify: `src/document/hardwareModel.ts` (`withRememberedHardware`)
- Modify: `src/store/store.ts` (state `rememberedHardware`, setter, the `edit()` chain at ~1546)
- Test: `src/document/rememberedHardware.test.ts`, `src/store/rememberedHardware.store.test.ts`

**Interfaces:**
- Consumes: `rememberedFor` (Task 1).
- Produces:
  - `withRememberedHardware(prev: SloydDocument, next: SloydDocument, remembered: readonly HardwareType[]): SloydDocument` —
    returns `next` (same object) when `next.hardwareTypes === prev.hardwareTypes`, when `remembered` is empty, or when no type
    qualifies. A type qualifies when it is marked (`isCountedType`), its id is not in `prev.hardwareTypes`, and
    `pricePerPack === null`. It becomes `{ ...t, packSize: e.packSize, pricePerPack: e.pricePerPack }` plus
    `weight: e.weight` when `t.biscuit !== undefined || t.cam === true` and `e.weight !== undefined`; name and id kept.
    Comment: inv 55's prohibitions are about counts; a remembered price is not a count.
  - Store: `rememberedHardware: HardwareType[]` (initial `[]`), `setRememberedHardware(list: HardwareType[]): void` — view
    state: not in the document, undo, autosave or `restore`'s clear list. `edit()`'s chain becomes
    `withRememberedHardware(doc, pruneHardwareLinks(pruneMaterials(turnDimensions(doc, fn(doc)))), get().rememberedHardware)`.

- [ ] **Step 1: Write the failing tests**

`rememberedHardware.test.ts` (pure):
- `fills a new unpriced biscuit type`: prev has none; next has `{id:'b1', name:'#20 biscuits', packSize:100, pricePerPack:null, biscuit:'20'}`;
  remembered `{id:'r', name:'Lamello', packSize:1000, pricePerPack:42, biscuit:'20', weight:0.004}` → `{id:'b1', name:'#20 biscuits', packSize:1000, pricePerPack:42, biscuit:'20', weight:0.004}`.
- `keeps an existing type` (id in prev) unchanged; `keeps a priced new type` (`pricePerPack: 5`) unchanged; `keeps a new
  unmarked type` unchanged — three separate tests, each asserting `result === next`.
- `no weight for a Domino or dowel`: remembered Domino entry with `weight` → filled type has no `weight` key.
- `same object when hardwareTypes is the same array` and `empty remembered list` → `result === next`.
- `dowel matched within 1e-9 only`: remembered `dowel: 0.375 + 1e-6` → not filled.

`rememberedHardware.store.test.ts` (use the fixtures of `store.biscuits.test.ts`, `store.looseTenons.test.ts`,
`dowelMiters.test.ts`, `store.camJoint.test.ts`): for each of `biscuitMiters`, `looseTenonButts` with a Domino size (`f.domino` set), `dowelMiters`,
`addCamJoint`: `setRememberedHardware([entry])`, run the action, assert the created marked type's `pricePerPack` equals the
entry's, and `past.length` grew by exactly 1; then `undo()` removes the type. One more: `setRememberedHardware` adds no undo
entry and leaves `doc` the same object.

- [ ] **Step 2: Run, see them fail** — `npx vitest run src/document/rememberedHardware.test.ts src/store/rememberedHardware.store.test.ts`.

- [ ] **Step 3: Implement** as the Interfaces say.

- [ ] **Step 4: Run those tests and `npx vitest run src/store`** — Expected: PASS (existing store tests unchanged: their
  remembered list is empty).

- [ ] **Step 5: Mutate** each of the three qualifying conditions (drop "new", drop "marked", drop "unpriced") in turn; each
  must turn a test red. Restore.

- [ ] **Step 6: Commit** `fu 1032: new marked types take the remembered price (edit())`.

---

### Task 3: Saves plan against a read taken at Save (fu 1033)

**Files:**
- Modify: `src/panels/MaterialsDialog.tsx` (save flow, open-time price snapshot, new prop)
- Modify: `src/document/purchase.ts` (`mergeShop`)
- Modify: `src/App.tsx` (`readFresh`, `watchSettings` effect, `onSave` writes the dialog's merged values)
- Test: `src/document/mergeShop.test.ts`, `src/panels/MaterialsDialog.fresh.test.tsx`, App tests beside the existing Save tests

**Interfaces:**
- Consumes: `watchSettings`, `getJointHardware` (Task 1).
- Produces:
  - `mergeShop(fresh: ShopSettings, saved: ShopSettings, changed: ReadonlySet<string>): ShopSettings` — `layout` 1;
    `materials` = fresh's entries, each id in `changed` replaced by `saved.materials[id]` (removed if absent there); `extra`
    from `fresh` (absent if fresh has none).
  - `interface FreshStores { shop: { settings: ShopSettings; readFailed: boolean }; materials: { materials: CustomMaterial[];
    readFailed: boolean }; hardware: { types: HardwareType[]; readFailed: boolean }; joint: { types: HardwareType[];
    readFailed: boolean } }` exported from `MaterialsDialog.tsx`.
  - MaterialsDialog prop `readFresh?: () => Promise<FreshStores>` — default: resolve from the dialog's own props (so existing
    tests keep working). In `save()`: `await readFresh()`, re-run `planSave` (with `library` = fresh materials,
    `libraryWritable` = `!fresh.materials.readFailed`) and `planHardwareLibrary` (fresh hardware types, `readFailed` from
    fresh); if either returns `{ refused }`, show it, call nothing, stay open. Prices: the dialog keeps the PARSED open-time
    buying per listed id (a ref filled from the initial drafts by the same parser `save()` uses); `changed` = ids whose parsed
    buying is not deep-equal to it, plus every id with no open-time entry (a row added since). `shop` passed to `onSave` =
    `mergeShop(fresh.shop.settings, <today's saved shop>, changed)` — for an unreadable price store `fresh.shop.settings` is
    the defaults `getShopSettings` returns.
  - App: `readFresh` = the four storage getters in parallel; `onSave` writes `plan.library`, `plan.hardwareLibrary` and
    `shop` as given (already merged) and sets its state to them. An effect subscribes `storage.watchSettings` and re-reads the
    named store into App state (materials → `setLibrary`, hardware → `setHardwareLibrary`, shop → `setShop`/`setShopReadFailed`,
    joint → the state Task 4 adds; until then ignore `'joint'`).

- [ ] **Step 1: Write the failing tests**

`mergeShop.test.ts`: `changed id takes saved`; `unchanged id keeps fresh`; `id changed in saved but absent there is removed`;
`extra comes from fresh`; `fresh-only id survives`.

`MaterialsDialog.fresh.test.tsx` (render with props, a `readFresh` mock returning DIFFERENT lists, click Save, inspect `onSave`'s argument):
- `another tab's added hardware type survives`: props library `[Hinge]`, fresh `[Hinge, Glide]`; user edits nothing but a
  project row's price → `plan.hardwareLibrary` contains Glide.
- `another tab's deleted library entry stays deleted when untouched`: props `[Hinge, Pull]`, fresh `[Hinge]`, Pull untouched → no Pull.
- `an edited library row whose entry another tab deleted comes back with the edit`: edit Pull's price → Pull present, new price.
- `a library row this Save deleted is removed from the fresh list`.
- The same four for the MATERIAL library (`plan.library`).
- `untouched default-drafted price keeps the fresh value`: props shop has no `oak`; fresh has `oak` price 9; user changes only
  walnut → `shop.materials.oak` is the fresh entry, `walnut` the new one.
- `a clash only the fresh list creates refuses and calls nothing`: user adds a hardware type `Glide`; fresh already holds a
  different-id `Glide` → `onSave` not called, the refusal text shows, the dialog stays open.
- `a fresh read that failed writes no hardware library`: fresh `hardware.readFailed: true` → `plan.hardwareLibrary` null.
- `rows do not change when props change while open`: rerender with a new `hardwareLibrary` prop → the row list is unchanged.

App tests: `Save writes the merged library` (storage holds an entry added after load → still there after Save);
`watchSettings refresh shows another tab's hardware type in the Add menu` (fire the fake's watcher with `'hardware'` after
changing the fake's stored library → the menu lists it).

- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement** as the Interfaces say.
- [ ] **Step 4: Run `npx vitest run src/panels src/App.test.tsx src/document/mergeShop.test.ts`** — Expected: PASS.
- [ ] **Step 5: Mutate**: plan `planHardwareLibrary` against the PROP library instead of the fresh one → the Glide test fails;
  make `changed` compare against `shop.materials[id]` only → the default-drafted test fails. Restore.
- [ ] **Step 6: Commit** `fu 1033: Materials & prices saves onto what is stored now`.

---

### Task 4: Remembered entries in Materials & prices (fu 1032 UI and write)

**Files:**
- Modify: `src/panels/hardwareLibraryDraft.ts`, `src/panels/hardwareTypesDraft.ts` (row parse for a remembered row), `src/panels/MaterialsDialog.tsx`, `src/App.tsx`
- Test: `src/panels/jointHardwareDraft.test.ts`, `src/panels/MaterialsDialog.joint.test.tsx`, App test

**Interfaces:**
- Consumes: Task 1's helpers and store; Task 2's `setRememberedHardware`; Task 3's `FreshStores`/`readFresh`.
- Produces:
  - `initialRowsWithLibrary(project, library, units, joint: readonly HardwareType[] = [])` — appends, after the library rows,
    each `joint` entry no project type `sameMarker`s, as a row of source `'library'` (its `original` carries the marker).
  - `hardwareRowNotes(r, rows, library, units, joint = [])` — for a MARKED row: `notInLibrary` = project row with no
    `rememberedFor`; `differs` = project row whose parsed `packSize`, `pricePerPack`, or (biscuit, cam) `weight` differ from
    the remembered entry's (name ignored); the two name flags false. Unmarked rows: unchanged.
  - `libraryVersionOfHardware(r, library, units, joint = [])` — a marked row takes the remembered entry's pack size, price and
    (biscuit, cam) weight; its name stays.
  - `planJointHardware(rows: readonly HardwareRow[], fresh: readonly HardwareType[], project: readonly HardwareType[], opts: { units?: Units; readFailed?: boolean }): HardwareType[] | null | { refused: string }`
    — null when `readFailed` or nothing changes; starts from `fresh`; a deleted remembered row removes the `sameMarker` entry;
    a remembered row whose fields changed updates its entry (by marker in `fresh`; appended if gone); a marked project row
    whose fields changed (vs `original`) or with `addToLibrary` writes `{ id: <fresh entry's id, else a new id>, name: row
    name, packSize, pricePerPack, marker, weight (biscuit, cam) }` by marker; a remembered row's own field refusal →
    `{ refused }`. `planHardwareLibrary` keeps skipping marked rows.
  - `SavePlan.jointHardware: HardwareType[] | null`; MaterialsDialog props `jointHardware?: HardwareType[]`,
    `jointHardwareReadFailed?: boolean`; at Save it plans against `fresh.joint` (Task 3's flow).
  - A remembered row renders its name as text (not an input) with pack size, price, weight (biscuit, cam only) and `Delete`
    (aria `Delete <name> from your library`); a marked project row shows the fu 405 notes and buttons.
  - App: state `jointHardware {types, readFailed}` loaded on mount, refreshed on `watchSettings('joint')`, pushed to the store
    with `useStore.getState().setRememberedHardware(readFailed ? [] : types)` whenever it changes; `onSave` writes
    `plan.jointHardware` (failure text joins as `your joint hardware prices`).

- [ ] **Step 1: Write the failing tests**

`jointHardwareDraft.test.ts`:
- `a remembered entry the project has a type for is not a row`: project `[#20 biscuits]`, joint `[{biscuit:'20'}]` → no library row.
- `an entry the project lacks is a library row after the library rows`.
- `notes: Not in your library / Differs (price) / no note when equal; name never differs`.
- `Use library version keeps the name and takes pack, price, weight (biscuit)`; for a dowel row, no weight.
- `planJointHardware`: changed project row writes by marker onto the FRESH entry's id; `addToLibrary` writes an unchanged row;
  deleting a remembered row removes it; `readFailed` → null; nothing changed → null; a remembered row with an invalid price → `{ refused }`.

`MaterialsDialog.joint.test.tsx`: render with a `#20` project type priced 12 and joint `[]` → `Not in your library`; press
`Add to library`, Save → `plan.jointHardware` holds one `biscuit: '20'` entry priced 12; a remembered Domino row shows no
weight field and its name is not a textbox.

App test: after a Save whose plan has `jointHardware`, `useStore.getState().rememberedHardware` equals it.

- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement** as the Interfaces say.
- [ ] **Step 4: Run `npx vitest run src/panels src/App.test.tsx src/store`** — Expected: PASS.
- [ ] **Step 5: Mutate**: match by id instead of marker in `planJointHardware` → the fresh-id test fails; let the name count
  in `differs` → its test fails. Restore.
- [ ] **Step 6: Commit** `fu 1032: remembered joint hardware in Materials & prices`.

---

### Task 5: Docs, full suite, build

**Files:** `docs/invariants.md` (inv 55 full), `CLAUDE.md` (inv 55 condensed; test counts; follow-ups range), `docs/module-map.md`,
`docs/follow-ups.md`, `src/exports.allow.json` (only if an export became unused — it may only shrink).

- [ ] **Step 1:** Inv 55, full and condensed, gains: *A NEW marked type's price, pack size and (biscuit, cam) weight may be
  filled from the browser's remembered joint hardware, in `edit()` only (`withRememberedHardware`); never a count.*
- [ ] **Step 2:** Module map: `sloyd.jointHardware.v1`, `watchSettings`, `withRememberedHardware`, `planJointHardware`,
  `mergeShop`, the Save-time read (`readFresh`).
- [ ] **Step 3:** Follow-ups: a BUILT status line inside fu 1032's entry and inside fu 1033's (find each entry first); a new
  entry **1035. Copy review: fu 1032/1033's words** listing: the failed-write phrase `your joint hardware prices`, the reuse of
  fu 405's notes on marked rows, and any other string added; update the "Feature-sized" index line and CLAUDE.md's `1–1034` → `1–1035`.
- [ ] **Step 4:** `npm test` (record the counts) and `npm run build` — both clean; update CLAUDE.md's test count line.
- [ ] **Step 5: Commit** `docs: fu 1032/1033 docs`.
