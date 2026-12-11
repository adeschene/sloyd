# Sloyd — a browser library of hardware types (fu 405)

2026-12-11. Status: APPROVED by the user 2026-12-11 ("approved, write the plan"); built and DEPLOYED 2026-12-11 (`8fea9706`).

## Why

Hardware types (name, pack size, price per pack, weight each) live in each project. A new project starts with none, so a
shop's usual Hinge, Glide or Pull — and its price — is typed again in every project. Custom materials already solved the
same problem with a browser library (`sloyd.materials.v1`, custom materials spec §2.4, §4.1–4.2); the user chose to mirror
it (approach A, 2026-12-11, "use your best judgement").

## Goals

- A browser-level library of hardware types that every project on this browser can pick from.
- Materials & prices' Hardware section shows library types and keeps the library in step, the way its materials section does.
- Every `+ Add hardware ▾` menu offers the library's types; a pick copies the type into the project and adds it, ONE undo entry.

## Non-goals

- A library of band types (fu 399, ask first) — the same shape, later, if wanted.
- Seeding new projects with the library (approach C, declined: projects fill with unused types and stale prices).
- Changing other projects when a library entry changes (each project keeps its own copy, as materials do).
- Generate or Refine authoring hardware types; exporting the library; hardware links (holes) from the library.
- A schema change: the document is untouched (`CURRENT_VERSION` stays 55; rollback free).

## Approaches (decided)

A. Mirror the materials library (chosen). B. An explicit "Add from library…" list in the dialog only (every use goes
through the dialog). C. Seed every new project with the whole library (declined above).

## Design

### 1. Storage

- Key **`sloyd.hardware.v1`**, value `{ layout: 1, types: HardwareType[] }`, read and written ONLY through the
  `StorageAdapter` (`getHardwareLibrary(): Promise<{ types: HardwareType[]; readFailed: boolean }>`,
  `setHardwareLibrary(types: HardwareType[]): Promise<boolean>`), beside `get/setMaterialLibrary` in `storage/browser.ts`.
  Never exported with a project, never on the undo stack.
- **Reading never writes.** Missing key → empty, `readFailed: false`. Unparseable JSON, a non-object, a missing or newer
  `layout` → empty with `readFailed: true`; the dialog then says so and never saves the library over it (materials' rule).
- Entries are validated by a document's hardware-type FIELD rules (name, pack size, price, weight; ids; a later duplicate name is renamed by `dedupeNames`, as in a document, never dropped: a ruling), so a library entry is always a legal `HardwareType`. **The library holds no MARKED types** (§2.1): an
  entry carrying `biscuit`, `domino`, `dowel` or `cam` is dropped on read. The validator lives in `document/` beside
  `validateHardwareTypes`, sharing its field checks (one exported function imported by `storage/`; `exports.allow.json`
  must not grow). Claude's call.
- Ids: a library entry keeps the id it was minted with (`nextId()`, time-based, so ids from different projects do not
  collide). Identity across projects is by id, as for materials.

### 2. Materials & prices — the Hardware section

Rows, in order: this project's types (as today), then **library types this project does not have** (by id).

- **Project row** notes (beside the row, `field-note`):
  - `Not in your library` + button **Add to library** (writes the library on Save).
  - `Differs from your library` + button **Use library version** (the row's draft becomes the library entry; written to
    the project on Save). The project's copy wins everywhere in the project until then.
- **Library row** (not in this project): its fields editable (they edit the LIBRARY entry), a **Delete** button (removes
  the library entry on Save; projects keep their copies). A library row is never "used", so no usage refusal. No `Used by`.
  Heading text before the first library row: `Your library` (Claude's call; the materials section's grouping).
- **Save writes, together** (one Save, as today): the project's hardware types in the ONE project edit (unchanged), then
  the library: every project row that was **added or edited** in this dialog, every **Add to library**, every edited
  library row, minus deleted library rows. (Materials' rule: "Editing: where you are" — an edit here also updates the
  library.) A failed library write is reported in the dialog (`your hardware library`, joining the existing failed-writes
  sentence) and does not roll back the project edit.
- **Refusals** (decided before anything is written, Save off while one stands):
  - a library row's own fields: the same field refusals as a project row (name, pack size, price, weight);
  - two library entries with one name (case-insensitive, after `cleanName`) after the Save: `Your library already has a
    hardware type called "<name>" — rename one first.` (materials' wording, Claude's call);
  - Add to library on a project row whose name a DIFFERENT library entry holds: the same refusal.
  - An ADDED or EDITED project row whose name a different library entry holds is NOT refused: Save writes the project and
    skips that row's library write, and the row reads `Your library has another hardware type called "<name>"` (materials'
    rule: `planSave` skips an auto-write on a label clash and refuses only an explicit Add to library). Claude's call.
- **A library row whose name equals a project type's** (an imported file's "Hinge" beside a library "Hinge", other ids):
  the row reads `Same name as a project hardware type` and is left out of every Add menu (§3) until renamed here.
- **Marked types stay in the project (§2.1).** A type with a biscuit, Domino, dowel or cam marker is never written to the
  library, shows no library note or button, and is never auto-written on Save.
- **"Differs" compares** name, pack size, price per pack and weight each, exactly (marked types never reach the library, so
  nothing else can differ).
- **A failed read (`readFailed`)**: the project's hardware edits save as today; no library row, note or button is shown, no
  library write is attempted, and one line under the section says `Your hardware library could not be read, so it is
  left as it is.` (Claude's call, the materials dialog's behaviour.)
- **Deleting a project row** changes only the project; a type the library also holds shows as a library row after Save.
  A library entry is removed only by its library row's Delete.
- **Two tabs**: Save writes the whole library from the app's copy, as the material library does; a second tab's library
  edits since this tab read it are lost (accepted, the materials precedent; recorded as a follow-up).
- **Exploded (inv 47).** The Hardware section is already disabled while exploded; its library controls are inside it, so
  Save writes no hardware types and no hardware library then.
- Undo reverts the project's copy; the library stays (the dialog's existing line under Save already says this for materials;
  it is widened to name hardware too — copy, fu NNN).

### 2.1 Why marked types stay out

A marked type (biscuit, Domino, dowel, cam) is created by a planner and counts joints (inv 55); its marker is unique per
size per DOCUMENT. In a library shared by projects, two projects' biscuit-#20 types would both claim the marker, and a
picked copy could collide with a project's own. Marked types are made by the joint planners in each project anyway, so the
library is for the hardware a user TYPES (hinges, pulls, screws, glides). Carrying their prices across projects is a
follow-up. Claude's call.

### 3. The Add menus

`+ Add hardware ▾` in Properties — one part, an assembly, the project (nothing selected) — and in the multi-selection section
(fu 407): after the project's types, the **library's types this project lacks**, each with the detail line `From your
library`, then `New hardware type…`. Left out: a library type whose name equals a project type's (§2). Library types are listed in library order.

Picking one: ONE edit adds the type to `doc.hardwareTypes` (appended, as stored in the library) AND adds it to the holder(s)
with count 1 — one undo entry; undo removes both. Store: `setHardware(holder, type, count, adopt?: HardwareType)` and
`setSelectionHardware(ids, type, count, mode, adopt?: HardwareType)`; `adopt` is used only when no project type has its id,
and refused (nothing written) when its name would clash, re-checked inside the action. The type is then kept even
when later unused (today's rule: types are never pruned).

A failed library read (`readFailed`) lists no library types.

### 4. Where the library lives in the app

App reads it once at start beside the material library (`storage.getHardwareLibrary()`), holds it in state, passes it to
Materials & prices and to Properties (→ `Hardware`, `SelectionHardware`), and replaces it after a successful
`setHardwareLibrary`. **Opening a project never writes the library.**

## Testing

- Storage: absent → empty; bad / newer → empty + `readFailed`; a read never writes; round trip; invalid entries dropped.
- Draft logic (pure, beside `hardwareTypesDraft.ts`): rows order; notes (not in library, differs, same name); Use library
  version; marked rows get no notes and are never written; an added row clashing by name saves to the project and skips
  the library; Add to library; library row edit and delete; the library plan (what Save writes,
  null when unchanged); each refusal.
- Store: `adopt` adds type + use in one undo entry; undo removes both; refused on a name clash or a marked `adopt`, nothing
  written; ignored when the id is already in the project; refused while exploded.
- Panels: the menu lists library types with `From your library`, leaves out the name-clashing ones; a pick
  adds both; the multi-selection section likewise.
- Browser: make types in project A, see them in a new project B's menu, pick one (undo), edit price in B and see
  `Differs from your library` back in A; a library delete; reload keeps the library.

## Left to the builder

Component and helper names; where the `Your library` heading sits; how the dialog's draft keeps library rows (a second row
list or a `source` field on `HardwareRow`, as `materialsDraft.ts` does).
