# Sloyd — browser settings that survive other tabs (fu 1033), and remembered joint-hardware prices (fu 1032)

2026-12-11. Status: APPROVED by the user 2026-12-11 ("Yes, go ahead"); built and DEPLOYED 2026-12-11 (`c3763f88`). The user handed over every choice ("just use your best judgement",
2026-12-11); each decision below is Claude's call, with its reason.

## Why

**fu 1033.** Materials & prices writes three browser stores: the material library (`sloyd.materials.v1`), the hardware
library (`sloyd.hardware.v1`, fu 405) and the lumber prices (`sloyd.shop.v1`). App reads each ONCE, at page load, and a Save
writes the whole value back. So a tab left open since the morning that saves at night erases every library or price change
another tab made during the day. The two dialogs need not be open at once. The entry was recorded as "the materials
precedent"; the precedent has the same bug.

**fu 1032.** The planners make the joint-counting ("marked") hardware types: Biscuit joints (`biscuits.ts`), Loose tenon with a
Domino size (`looseTenonPlan.ts`), Dowel the miters / Add apron (`hardware.ts` `dowelType`), the cam lock (`hardware.ts`
`camType`). Each creates its type with `pricePerPack: null`. Marked types are kept out of the hardware library (fu 405 §2.1),
so every project starts with blank biscuit, Domino, dowel and cam prices, typed again each time.

## Goals

- A Save in Materials & prices changes, in each browser store, only what THAT Save changed; every other entry is whatever the
  store holds at the moment of the Save (another tab's work survives).
- An open tab sees another tab's library and price changes without a reload (the Add hardware menus, the dialog on next open).
- The browser remembers a price, pack size and weight for each biscuit size, Domino size, dowel diameter and the cam lock. A
  planner that creates such a type takes them, in the same edit (ONE undo entry).
- Materials & prices shows the remembered entries and lets the user change or delete them, as it does library types.

## Non-goals

- A merge of the OPEN PROJECT across tabs (fu X2's rule stands: the other tab wins, this one stops saving).
- Locking, or a field-level merge inside one entry: two tabs changing the SAME entry, the later Save wins for that entry.
- Changing a type already in a project when the remembered price changes (each project keeps its copy, as fu 405).
- Remembering the NAME of a marked type (the planner's name, `uniqueName`d, stands).
- Generate or Refine: neither creates a marked type (Generate's joinery calls `looseTenonPlan` with `LOOSE_AUTO`, whose
  `domino` is null, so its tenons are shop-made; no `generate/` path reaches the biscuit, dowel or cam creators). Checked
  2026-12-11; nothing to fill there.
- A schema change: no document field changes (`CURRENT_VERSION` stays 55).

## Approaches

**fu 1033.**
- A. **Plan against a read taken at Save (chosen).** Right before writing, App re-reads each store and the plan is applied
  onto that fresh value. Both library planners (`planHardwareLibrary`, `materialsDraft.ts` `planSave`) already decide "what
  changed" from each row's `original` (its snapshot when the dialog opened) and start from the library they are given, so an
  untouched entry flows through from whatever list they start from. Cheap, no new merge concept for the libraries.
- B. Storage events only (keep App's state fresh, no read at Save). Declined: an event can arrive after a fast Save, and a
  page that missed one (a discarded tab restored) would still overwrite.
- C. A version counter with "changed elsewhere, reopen" refusals. Declined: refuses work the merge can keep.
Storage events are still added (Design §1.3), but for freshness of what is SHOWN, not for correctness.

**fu 1032.**
- A. **A separate browser store of remembered entries, filled in at the store's ONE edit funnel (chosen).**
- B. Marked entries inside `sloyd.hardware.v1`. Declined: the deployed builds (`8fea9706`, `7fae6630`) drop marked entries on
  read (`validateHardwareLibrary`) and write the whole list back on Save, so a rollback followed by a Save would silently
  erase the remembered prices — rollback would no longer be free.
- C. Pass the remembered entries into each of the five creation sites. Declined: five sites (and any future one) to keep in
  step; one funnel cannot miss one.

## Design

### Part 1 — fu 1033: Saves merge with what is stored now

**1.1 The rule.** Every browser store Materials & prices writes (material library, hardware library, lumber prices, and the
remembered joint hardware of Part 2) is written as: *the value read from storage at the moment of the Save, with this Save's
changes applied*. "This Save's changes" are decided against what the dialog OPENED with (each row's `original`; for prices,
what the dialog SHOWED for each material at open), never against the fresh read. A LIBRARY store (materials, hardware,
remembered) whose Save-time read fails (`readFailed`) is not written, and is reported as today (`Could not save your …
library`) — the open-time rule, re-applied at Save. The lumber PRICES keep their own open-time rule: an unreadable price store
is replaced (the dialog already says `Saving will replace them`), so its fresh value is `defaultShop()` with this Save's changes
applied (Claude's call, builder check Q1: otherwise a damaged price store could never be repaired from the page).

**1.1a Order (builder check Q3).** The Save-time reads, the re-plans and every refusal happen BEFORE the project edit
(`applyMaterials`). A refused Save changes nothing — not the project, not a store — and the dialog stays open with the refusal
shown; `onSave`'s result gains a refused outcome beside today's failure string (shape: the builder's). A WRITE that fails after
the project edit is reported as today and does not roll the edit back (unchanged).

**1.2 Per store.**
- *Libraries (materials, hardware, remembered).* The dialog's plan functions are called with the FRESH list as their
  `library` argument. Builder: the planner calls move from render time to the Save (or App re-plans; the builder picks where,
  §5), but the rows and their `original`s are the dialog's. Consequences, all intended:
  - an entry another tab added or changed, and this Save did not touch, is kept as stored now;
  - an entry another tab deleted, and this Save did not touch, stays deleted; one this Save EDITED is written back (the edit
    wins; Claude's call: losing a deliberate edit is worse than resurrecting an entry);
  - an entry this Save deleted is removed if still present;
  - two tabs editing the same entry: this Save's version wins for that entry.
  - The name-clash refusals run on the merged list (they already run on the planner's result). A clash that only the other
    tab's change creates refuses the Save with the existing message (`… rename one first.`); the dialog stays open, nothing is
    written (the planners already refuse before any write).
- *Lumber prices (`ShopSettings`).* Per material id: an entry is CHANGED when the dialog's saved `MaterialBuying` differs
  (deep-equal) from what the dialog SHOWED for that material at open — `given.materials[m]`, or, when that was absent, the
  default the dialog drafted from (`defaultBuying(m, …)`, computed the same way). Never "differs from `given.materials[m]`"
  alone: every untouched built-in drafted from a default would then overwrite another tab's price (builder check Q2). Changed
  entries are written; every other material's entry, and `extra`, come from the fresh read. The builder may record the
  open-time buying per material in the dialog rather than recompute it. ONE pure helper, `mergeShop(given, saved, fresh)`, in the document layer beside `ShopSettings`.
- After a successful write App's state holds the MERGED value, not the plan.

**1.3 Freshness.** The storage adapter gains ONE watcher, `watchSettings(onChange: (store) => void)`, firing on a `storage`
event for any of the four keys (`sloyd.materials.v1`, `sloyd.hardware.v1`, `sloyd.shop.v1`, `sloyd.jointHardware.v1`) (a null key = `clear()`, all four); App re-reads that store into its state. So another tab's
new hardware type shows in this tab's Add hardware menus without a reload. While Materials & prices is OPEN its rows are not
rebuilt (the user may be mid-edit); the Save-time read covers that dialog (Claude's call: rebuilding rows under a typing user
loses drafts).

### Part 2 — fu 1032: remembered joint hardware

**2.1 Storage.** A new key, **`sloyd.jointHardware.v1`**, value `{ layout: 1, types: HardwareType[] }`, through the
`StorageAdapter` (`getJointHardware`, `setJointHardware`, the shape of `get/setHardwareLibrary`, the same `readFailed` rules).
Every entry carries exactly ONE marker (`biscuit`, `domino`, `dowel` or `cam: true`); `validateJointHardware` drops an entry
with none or more than one, validates the rest with the shared `hardwareFields`, and keeps the FIRST entry per marker key
(biscuit size, Domino size, dowel diameter to 1e-9 — the tolerance `dowelPairings` uses —, cam). Never exported, never in
undo. Old builds never read this key, so rollback stays free.

**2.2 The fill — ONE home.** A pure helper in `hardwareModel.ts`,
`withRememberedHardware(prev: SloydDocument, next: SloydDocument, remembered: readonly HardwareType[]): SloydDocument`, joins
the store's `edit()` chain (beside `pruneHardwareLinks`). It returns `next` UNCHANGED (the same object) when
`next.hardwareTypes === prev.hardwareTypes`, or when no remembered entry applies — inv 4's no-op test depends on it. Otherwise
each type in `next` that is (a) marked, (b) NEW in this edit (its id is not in `prev.hardwareTypes`) and (c) unpriced
(`pricePerPack === null`) takes from the remembered entry with the same marker key: `packSize`, `pricePerPack`, and `weight`
for a biscuit or cam type only (a Domino's or dowel's wood is already weighed, inv 63; a remembered weight on one is ignored).
Never the name, never the id. A type with no matching entry is unchanged.
- Before the remembered store is read, or when its read failed, the list is empty and nothing is filled (no retry).
- Any `edit()` that leaves a NEW, marked, unpriced type gets the fill, whatever the action (Claude's call, builder check Q7: the
  rule is "a new marked type with no price takes the remembered one"; today only the planners create marked types).
- The remembered list lives in the STORE as view state (`rememberedHardware`, set by App through one setter after each read),
  never in the document, undo or autosave; the store never imports `storage` (layers).
- Inv 55's prohibitions are about COUNTS; a remembered price is not a count and does not touch `hardware.ts`. Say so in the
  code comment so a reviewer does not flag it.
- Undo/redo do not pass `edit()`, so they restore exactly what was stored. A planner run after an undo creates a NEW type (new
  id) and is filled again.

**2.3 Writing remembered entries.** Materials & prices' Hardware section treats a marked project row like a plain one, with
MARKER matching in place of id matching:
- A project marked row notes `Not in your library` (no remembered entry for its marker; button `Add to library`) or `Differs
  from your library` (pack size, price, or — biscuit and cam — weight differ; button `Use library version`, which takes those
  fields only and keeps the row's name). The name never counts as a difference.
- A Save writes a marked row to the remembered store when its fields changed or `Add to library` was pressed (the auto-write
  rule plain types follow, fu 405): the entry for that marker IN THE FRESH READ is updated in place (its id kept), else a new
  entry with a fresh id and the row's current name (shown in the library row only). Matching is by marker against the fresh
  list, never by an id from open time (builder check Q5); two tabs adding the same marker: the later Save's numbers win.
- A remembered entry whose marker a project type has is NOT a separate row: it is folded into that project row's note. Only
  entries with no project type of their marker show under `Your library` (builder check Q4).
- Its own planner (`planJointHardware`, beside `planHardwareLibrary`) and its own parse of the row's fields; a Domino or
  dowel row shows no weight field (as today, `weighsAsHardware`). Row variant: the builder's.
- Remembered entries this project has no type for show under `Your library` like library types, with `Delete`. Their name is
  shown but not editable (it is never copied anywhere; Claude's call); pack size, price and — biscuit and cam — weight are.
- Remembered entries never appear in an `+ Add hardware ▾` menu or a hole picker (`isCountedType`, fu 405's rule; a marked type
  is only ever created by its planner).
- The fu 405 name-clash rules do not apply between remembered entries and library types (they are matched by marker, never
  by name).

**2.4 Copy (draft; shown to the user before merge, fu 1035).** No new strings expected beyond reuse of fu 405's (`Your
library`, `Not in your library`, `Add to library`, `Differs from your library`, `Use library version`, `Delete`); a failed
write joins the existing sentence as `your joint hardware prices`. The note under Save gains nothing (its "hardware types and
prices" already covers it).

### 3. Tests the builder must include (mutation-tested)

- The fill: only NEW, MARKED, UNPRICED types; mutate each of the three conditions and see a test fail. Same object when
  nothing applies. Weight not taken for a Domino or dowel. Dowel matched to 1e-9 (a diameter 1e-6 off is not matched).
  A planner action (one per creator: biscuit, Domino, dowel, cam) through the store gives ONE undo entry with the price filled.
- The merge: a fresh read holding another tab's added, changed and deleted entries, crossed with this Save's add, edit and
  delete; mutate "plan against the fresh read" back to "against the open-time list" and see a test fail. The same for
  `mergeShop`, `extra` included.
- A Save-time `readFailed` writes nothing to that store and reports it.
- `watchSettings` fires for each of the four keys and for `clear()`, and not for a project key.

## 4. Invariants and docs

No invariant changes text. Inv 55 gains a sentence (condensed and full): *a NEW marked type's price, pack size and (biscuit,
cam) weight may be filled from the browser's remembered joint hardware, in `edit()` only (`withRememberedHardware`); never a
count.* The module map gains the new store and helper; `docs/versioning.md` is untouched (no schema change).

## 5. Left to the builder

- Where the Save-time plan is computed (inside the dialog's Save handler, or App re-planning with the dialog's rows).
- The exact `watchSettings` signature and how App re-reads.
- Row layout of a remembered entry's read-only name.
