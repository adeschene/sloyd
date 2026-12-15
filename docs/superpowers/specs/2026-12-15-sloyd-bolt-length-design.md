# A bolt type declares its length; a row whose bolt no longer fits says so (fu 1093)

Date 2026-12-15. The user picked fu 1093 "with schema 66" and approach 1, "the type storing its length". **SCHEMA 66.**

## Why

The Bolt and nut preset (fu 1090) sizes a bolt from the part's thickness `T` and the two counterbore depths (`hd` at the
mouth, `ed` at the far side), and links the row to a type named, e.g., `5/16" × 2-1/2" hex bolts`. A later edit to
`T`, `hd` or `ed` leaves that link as it was: the hardware list keeps a bolt that is now too short to take the washer
and nut, or that stands out past the far counterbore, and the user buys the wrong bolts.

Flagging it needs the bolt's length. Today it is only in the type's NAME, and inv 55 says a hardware type's name is
never parsed (no `units` edge, inv 52). So the type must DECLARE its length: a stored field, hence a schema bump. The
user chose this over relaxing inv 55.

## Goals

- A bolt type the preset makes (or adopts) carries its size and length.
- A Holes row linked to such a type whose bolt NO LONGER FITS shows one note, with one button that relinks the row to
  the bolt the preset would pick now.
- Nothing counted is stored (inv 55); the note is computed on every render from the document.

## Non-goals

- Projects saved before 66: their bolt types carry no declaration, so they get no note. Nothing is read back from a
  name; there is no backfill on load. (A type gains the declaration if the preset reuses it, §3.)
- Editing a type's declared length by hand (no field in Materials & prices); a rename does not touch it.
- The note anywhere but the Holes panel (no Checks entry, no Plans or Buying mark).
- Nuts and washers: the system (5/16" or M8) does not change with `T` or the depths, so they never go stale.
- Other bolt sizes or nut tables than the preset's two.

## Anti-goals

- A note that nags while the bolt still fits (a 1/16" thickness change that leaves the bolt in its window says nothing).
- A note after a units switch alone (the system comes from the declaration, not from `doc.units`).
- Any judgement read from a type's name.

## Approaches

1 (chosen by the user): the TYPE stores `bolt: { size, length }`. One declaration per type, as a dowel type declares its
diameter; it travels with the type into and out of the hardware library.
2: the LINK stores the length. Two rows linked to one `2-1/2" bolts` type could then disagree about its length.
3: the ROW stores the `T`, `hd`, `ed` it was planned for, and any change flags it. It nags while the bolt still fits,
and knows nothing about the bolt.

## 1. The field (schema 66)

`HardwareType.bolt?: { size: '5/16' | 'M8'; length: number }`: `length` in inches, finite and > 0 (an M8 length is
stored as `mm(k)`, as the stock table builds it). Absent on every other type, never `undefined`.

- It is a DECLARATION, not a counted marker: `isCountedType` stays false for it, `sameMarker` ignores it, the type is
  linked as any type is (fu 1015's counted-type rules do not apply), and it may sit beside `weight`.
- `validateHardwareTypes`: a malformed `bolt` (not an object, `size` not one of the two, `length` not finite > 0, extra
  keys ignored) drops the FIELD, the type kept (the weight's rule). No once-per-value rule: two types may declare the
  same bolt (a user's duplicate).
- `validateHardwareLibrary` keeps a valid `bolt` too (same rule), so a library entry adopted by the preset (fu 1094)
  brings its declaration, and a project type added to the library keeps it. The library is not versioned: an older
  build reading the library drops the field there; the next write from that build loses it. Accepted (the library is a
  price store; the project's copy is what the note reads).
- Migration 65→66: the step adds nothing (absent = undeclared). The gate exists for refusal: a 65 build rebuilds each
  type from known keys, drops `bolt`, and its next autosave erases the declaration for good, so a stale bolt in that
  project is never flagged again, silently, and the wrong bolts get bought. So a 66 file must be refused by a 65 build.
  Rollback past this round (nearest refusing boundary: production `fc78667e`, `index-B8wxYNuH.js`, schema 65) refuses
  every project saved at 66: export first. `docs/versioning.md` gains the row.
- Write order: `bolt` after the markers, before `weight`.

## 2. The fit (one home: `boltHardware.ts`)

From the row as stored, on the part as resolved (a Shape's rows against the resolved part): the row must still be a
headed through row with an entry counterbore and an exit counterbore (`depth: 'through'`, `head: 'counterbore'`,
`headDepth`, `exitHead: 'counterbore'`, `exitHeadDepth`); otherwise no judgement and no note (the bolt cannot be
judged; the link is left alone). `T` is the part's size on the row's face axis (`board[row.face]`, as the preset reads
it).

With the declared size's allowances (washer `w`, nut `n`: 1/16" and 17/64" for 5/16; `mm(1.6)` and `mm(6.5)` for M8,
the preset's own) and the same window: `Lmin = T - hd - ed + w + n`, `Lmax = T - hd`, and `pick` = the preset's length
for those numbers in the declared size's table (the existing `boltLength`, given the size instead of `doc.units`).

`boltFit(row, T, decl)` returns:
- `'short'` when `decl.length < Lmin - TOL`: it cannot take the washer and nut.
- `'long'` when `decl.length > Lmax + TOL` AND `decl.length > pick + TOL`: it stands out past the far counterbore,
  and a shorter stock bolt would not (when the window is empty the preset's own pick stands proud; a bolt no longer
  than that pick is not flagged).
- null otherwise (it fits).

`TOL` is the module's 1e-9. Faulted rows (heads meeting, `g < 0`) are judged by the same numbers; their own fault note
already speaks.

## 3. The preset writes it

`boltHardwarePlan` declares the bolt on the BOLT type only (not the nut, not the washer):
- a NEW plain type: `bolt: { size, length }`;
- a type adopted whole from the library (`libraryMatch`): its own valid `bolt` if it has one, else the planned one
  added to the adopted copy;
- a project type `reusable` finds: if it has no `bolt`, it GAINS the planned one in the same edit (the planner built
  that name from that length; nothing is read from the name). If it declares the SAME bolt (size equal, length to
  `TOL`) it is reused as it is.
- A project type or library entry found by name that declares a DIFFERENT bolt is SKIPPED (Claude's call, builder
  check Q1): a renamed type's declaration wins over its name, so the plan goes on to the next candidate and, failing
  all, mints a fresh `uniqueName` type. Without this, a renamed stale type could be "reused" as its own replacement
  and the note would never clear.

`size` comes from the preset's `metric` choice, as the name does. The NAME of a planned bolt type is written in the
declared size's own system (Claude's call, builder check Q2): the document's units when they are of that system, else
inches for 5/16 and millimetres for M8. Today the two always agree at add time; after a units switch the relink then
still finds the type the preset made, instead of minting `5/16" × 38.1 mm hex bolts`.

## 4. The note and the button (Holes panel)

In each row's Takes block, under the Takes line, one note per linked type that declares a bolt and fails the fit:

- short: `This 2-1/2" bolt is now too short to take the washer and nut.`
- long: `This 3" bolt now stands out past the far counterbore.`

then a button `Use 3" bolts` (the length `pick`), with the accessible name `Use 3" bolts on this row`. Lengths in the
bolt SIZE's own system, as its type is named (**Amended 2026-12-15, fu 1095, the user's pick "Bolt's own system"**; was
"the document's units": after a units switch an M8 note read `Use 1-3/16" bolts` while the type it made was
`M8 × 30 mm hex bolts`), so the text lives in `holeText.ts` (already a `→ units` module). The name in the
note is the declared length, not the type's name (a renamed type still reads right).

The button is ONE store edit, one undo (`relinkBolt(boardId, rowId, typeId)`): it plans the bolt type as §3 does
(reuse by name → library → new, with the declaration) for the declared size and `pick`, and moves the row's link from
the stale type to it, keeping `count` and `per`. If the row already links that type, the stale link is removed and the
existing one kept as it is (the stale type can never be the target: §3 skips a type declaring another bolt). Nuts and washers untouched. The stale type is kept (types are kept when unused). Refused
(no edit) when the fit is no longer failing at click time. On a part that is a Shape's placement, the link lives where
the row lives (as the Takes block's own edits do).

## 5. Where

- `types.ts`: the field. `document.ts`: both validators. `versioning.md`, `migrate`: 66.
- `boltHardware.ts`: `boltLength` takes the size; `boltFit`; `boltHardwarePlan` declares (§3); the relink plan.
- `holeText.ts`: the two sentences and the button label.
- `store.ts`: `relinkBolt`. `Holes.tsx` `TakesBlock`: the note and button.
- Invariant 55 (full, condensed, CLAUDE.md line): a bolt type's length is DECLARED (`bolt`), read by `boltFit`, never
  recognised from a name or a hole; a type's name is still never parsed.

## Left to the builder

- Test layout; the exact `TOL` handling at the stock-table edges (mutation-test the `'long'` clause's second half and
  the `'short'` boundary).
- Whether Refine/Generate need anything: types are carried as they are today; check that every copy path of a type
  (export/import, library, Refine's carry) spreads the whole type rather than rebuilding it from named keys, and
  fix any that does not.

## Browser check (dev server)

Bolt and nut on a 1-1/2" part (5/16", 3/8" and 1/2" counterbores: window 61/64" to 1-1/8", a 1" bolt): no note.
Thickness to 2": `This 1" bolt is now too short…`, `Use 1-1/2" bolts` relinks, note gone, undo brings it back.
From 1-1/2" again, thickness to 1-1/4" (window 45/64" to 7/8"): `This 1" bolt now stands out…`, `Use 3/4" bolts`. Units switch to mm with a fitting bolt: no note. A
65-era project's bolt row: no note.
