# Sloyd — a browser library of band types (fu 399)

2026-12-12. Status: the user picked fu 399 from a list of four, and on the one question put to them chose: a library solid edging
whose wood is a custom material brings that wood in from the material library ("Bring the wood in from the materials library, then
just dive in"). Every other call below is Claude's, including mirroring the hardware library. SHIPPED: merge `69403c7c` of
`band-library`, DEPLOYED 2026-12-12 (`index-BmQLEboa.js`, no schema change); browser check 8/8 (`docs/browser-verification-band-library.md`).

## Why

Band types (edge banding spec §2.1: tapes and solid edgings, with sizes, allowances and a tape's price per foot) live in each
project. A shop's usual edging, such as a ⅞" maple tape at its price or a ¼" walnut edging, has to be typed again in every
project. Materials (`sloyd.materials.v1`) and hardware (`sloyd.hardware.v1`, fu 405) already solved the same problem with a browser
library; this mirrors them.

## Goals

- A browser-level library of band types that every project on this browser can pick from.
- Materials & prices' Edge banding section shows library types and keeps the library in step, as its Hardware section does.
- The Banding section's `+ Add banding ▾` / `Band ▾` menus offer the library's types; a pick copies the type into the project (with
  its wood, when that is a custom material the project lacks) and bands the edges: ONE undo entry.

## Non-goals

- A schema change. The document is untouched (`CURRENT_VERSION` stays 55; rollback free).
- Seeding new projects with the library; changing other projects when an entry changes (each project keeps its own copy).
- (Superseded 2026-12-12 by fu 1039: the library now remembers the built-in under its own id; spec `2026-12-12-sloyd-followups-2026-12-12b-design.md`.) The built-in `Iron-on veneer` (`band-iron-on`) in the library. Every project has it, so it is never offered, and its id would make
  every project's copy one entry. Claude's call. The cost is real: the built-in's price per foot, the tape a shop most often uses,
  is still typed per project. Remembering it (by its fixed id, as fu 1032 remembers marked hardware by marker, and filling a new
  project's unpriced built-in) is a follow-up, recorded with this round; a priced tape of the user's own works meanwhile.
- Generate or Refine picking library band types (`mintBandTypes` unchanged); exporting the library.
- Saving a band to the library also writing its custom wood to the material library. The wood's own row does that; the band row
  says when it is missing (§2). Claude's call: one Save action per row, no hidden write to a second store.

## Approaches (decided)

A. Mirror the hardware library (chosen: Claude's call, the fu 405 precedent and its code). B. Only an "Add from library…" list in
the dialog (every use through the dialog). C. Seed every project (declined for hardware, same reasons). For a custom-wood edging, put
to the user: (A) adopt the wood from the material library in the same edit (the user's choice) over (B) offering only edgings whose
wood the project already has.

## Design

### 1. Storage

- Key **`sloyd.bandTypes.v1`**, value `{ layout: 1, types: BandType[] }`, read and written ONLY through the `StorageAdapter`:
  `getBandLibrary(): Promise<{ types: BandType[]; readFailed: boolean }>`, `setBandLibrary(types: BandType[]): Promise<boolean>`,
  beside `get/setHardwareLibrary` in `storage/browser.ts`. Never exported with a project, never on the undo stack.
- **Reading never writes.** Missing key: empty, `readFailed: false`. Unparseable JSON, a non-object, a missing or newer `layout`, or
  `types` not an array: empty with `readFailed: true` (the hardware library's rule).
- `watchSettings` gains a fifth store, `'bands'`, so App re-reads it on another tab's write (fu 1033's rule), and the dialog's
  `FreshStores` gains `bands`: Save plans the library half against what is stored NOW.
- Entries are validated by `validateBandLibrary` in `document/document.ts`, sharing `validateBandTypes`' per-entry field rules
  (one shared helper, the hardware precedent), with three differences, all Claude's calls:
  - an entry with id `band-iron-on` is dropped (non-goal above);
  - a solid entry's `material` must be a built-in SOLID or a custom SOLID id (`m-s-…`, the kind is in the id, inv 49), else
    the entry is DROPPED. It never falls back to pine: a library entry has no document to be "legal-but-wrong" in;
  - an unknown `kind` drops the entry; it never refuses (there is no document to refuse).
  Ids through `takeRefId`, names deduped (`dedupeNames`), as for the hardware library. `exports.allow.json` must not grow.

### 2. Materials & prices — the Edge banding section

Rows, in order: this project's band types (as today), then **library types this project does not have** (by id), under a
`Your library` heading (the hardware section's shape). `BandRow` gains `source: RowSource` (`project` / `library` / `new`),
`addToLibrary` and `from` (the exact entry after Use library version: an untouched field writes it back, inv 5), as `HardwareRow` has.

- **Project row notes** (never on the built-in row):
  - `Not in your library` + **Add to library**;
  - `Differs from your library` + **Use library version** ("differs" is `sameBandType` on the parsed draft vs the entry);
  - `Your library has another band type called "<name>"` when a DIFFERENT entry holds its name (an edited or new row then saves
    to the project and skips the library; Add to library on it refuses, below).
- **Library row:** fields editable (they edit the LIBRARY entry; a solid's Material select lists the project's solids plus the
  entry's own wood). The dialog's wood label (`solidLabel`) falls back to the MATERIAL LIBRARY before the raw id, so a library
  row's custom wood the project lacks reads by its label, never `m-s-…`; a **Delete** (removes the entry on Save; projects keep their copies). Never "used": no usage refusal and no
  fault rule (no part uses it). A row whose name equals a project type's reads `Same name as a project band type` and is left out
  of the menus (§3) until renamed.
- **The wood note** (any solid row, project or library): when its wood is a custom material that the material library does not
  hold (by id), the row reads `Its wood is not in your material library, so other projects cannot use this edging.` A library row
  whose wood is in neither this project nor the material library adds nothing else; it is simply not offered in this project's
  menus (§3). Draft copy, Claude's.
- **Save writes, together** (one Save): the project's band types in the ONE project edit (unchanged), then the library: every
  project row ADDED or EDITED in this dialog, every Add to library, every edited library row, minus deleted library rows; the
  built-in never. A failed library write is reported (`your band library`, in the existing failed-writes sentence) and does not
  roll back the project edit.
- **Refusals** (before anything is written; Save off while one stands): a library row's own field refusals (the project rules
  minus usage and faults); two entries with one name after the Save when one of them is touched (`Your library already has a band
  type called "<name>" — rename one first.`); Add to library on a row whose name a DIFFERENT entry holds (same sentence).
- **A failed read:** no library row, note or button; no library write; one line: `Your band library could not be read, so it is
  left as it is.` A failed material-library read: no wood notes (nothing is known), and §3 offers no custom-wood entry whose wood
  the project lacks.
- **Exploded (inv 47):** the section is already disabled; Save writes no band types and no band library then.
- After a Save that reported a failed write, `rebaseBandRows` becomes library-aware, as `rebaseHardwareRows` (a row the project
  took that the library still lacks keeps its Add to library intent; a library row whose entry is gone leaves).
- The undo note under Save, which names materials and hardware, is widened to band types (copy, a fu).

### 3. The Banding menus

`+ Add banding ▾` and `Band ▾` (one part or several): after the project's types' items, the **offerable** library types' items,
the same three per type (`<name>: all edges`, …), each with the detail `From your library`, library order; then the existing
`Remove all bands` and `New solid edging…`.

**Offerable** in this project: not in the project (by id); no project type has its name (`keyOf`); and, for a solid entry, its wood
is a built-in, OR a custom material this project holds (by id), OR one `pickerLibrary(project, materialLibrary)` lists (the material
picker's own offer rule: in the library, not in the project, its label clashing with no built-in or project material). Library read
failed: none offerable; material library read failed: no custom-wood entry whose wood the project lacks.

The per-side selects (`SideSelect`, shown once a part is banded) stay PROJECT types only: a library type reaches a part through a menu
pick, which adopts it; after that it is a project type and every select lists it. Claude's call (a select offering an un-adopted
type would need the adopt path on a select change, and two ways in).

**A pick:** ONE edit adds the wood through `upsertMaterials` (the ONE material-adoption path, as a material pick's `updateBoards(…,
adopt)` uses), appends the type to `doc.bandTypes`, then bands the sides: one undo entry; undo removes all three. Store:
`setBands(ids, sides, type, adopt?: { type: BandType; materials: CustomMaterial[] })`. `adopt` is used only when no project type has
its id; inside the action it is re-validated (`validateBandLibrary` on the type; each material must be a custom SOLID whose id is the
type's wood and pass the materials validator) and REFUSED, nothing written, when the type's name would clash, a material's label
would clash (`pickerLibrary`'s rule, re-checked), or the wood is still missing after the upsert. A material the project already holds
(by id) is not replaced: the project's copy wins (`upsertMaterials` is given only missing ids). Every existing band refusal (`bandEditRefusal`, `jointClearRefusal`, `slotRefusal`) is judged against the
document WITH the adopted type and wood, so a menu item's disabled reason and the action agree. `pruneMaterials` (inv 49) keeps the
wood because the type now uses it. The adopted type is then kept when later unused (today's rule).

### 4. Where the library lives in the app

App reads it at start beside the hardware library (`storage.getBandLibrary()`), holds it in state, passes it to Materials & prices
and to Properties (→ `Banding`, one part and the multi-selection), with the material library for the wood lookup; it replaces its
copy after a successful `setBandLibrary` and on a `'bands'` storage event. **Opening a project never writes the library.**

## Testing

- Storage: absent → empty; bad / newer / non-array → empty + `readFailed`; a read never writes; round trip; the built-in, a sheet or
  veneer wood, an unknown wood id and an unknown kind are dropped; `'bands'` events.
- Draft (pure, `bandLibraryDraft.ts` beside `hardwareLibraryDraft.ts`): rows order; each note; the wood note; Use library version
  keeps exact numbers; Add to library; the library plan (null when unchanged; the built-in never written; a clashing auto-write
  skipped; a clashing Add to library refused); library row edit and delete; library-aware rebase.
- Store: `adopt` adds type, wood and bands in one undo entry, undo removes all; ignored when the id is in the project; refused on a
  name or label clash, an invalid entry or a missing wood; refused while exploded; a joint refusal judged with the adopted type.
- Panels: the menus list offerable library types with `From your library`, leave out the clashing and wood-less ones; a pick adds
  them; the dialog's rows, notes, buttons and failed-read line.
- Browser (the user's Chrome, dev server): make a tape and a custom-wood solid edging in project A, Add to library (and the wood's
  own Add to library); in a new project B band a part from the library (wood arrives, one undo); change the tape's price in B and
  see `Differs from your library` back in A; a library Delete; a reload keeps the library.

## Left to the builder

Component and helper names; whether `BandRow` gains its fields directly or through a shared row base; exact placement of the
notes inside a band row.
