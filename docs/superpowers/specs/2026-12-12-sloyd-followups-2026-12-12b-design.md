# Sloyd — follow-ups 2026-12-12b: band library residue (fu 1042, 1039, 1041)

2026-12-12. Status: the user picked "1042 + 1039 + 1041" from a list. MERGED `0e7c53ec` and DEPLOYED 2026-12-12 (`index-CePPFm8m.js`); browser check 6/6 PASS; copy fu 1043 approved. Every call below is Claude's unless marked. No schema change
(`CURRENT_VERSION` stays 55; rollback to `69403c7c` free, with the one browser-store note under fu 1039).

## fu 1042 — Add to library judged against the PLANNED library (materials, hardware and bands)

**Cause.** `bandRowNotes(...).libraryClash`, `hardwareRowNotes(...).libraryClash` and the materials' `rowNotes(...).libraryLabelClash`
(found while reading for this round: the same bug, a third library) read the STORED library entries' names. A
library row renamed in the same dialog still "holds" its old name, so Add to library on a project row of that name refuses (and the
note `Your library has another … called "…"` stays) until a second Save.

**Remedy.** One planned-names view per library, used by the note AND by the plan (one decider, so the note and the refusal agree):
for each stored entry, the name it will have after this Save as far as the dialog's LIBRARY rows say: a library row for it that is
deleted → the entry is gone; a live library row → its draft name; otherwise the stored name. A project row's own pending rename of
its entry is NOT folded in (that write is itself conditional on its clash; folding it in would be circular): the final duplicate
check in `planBandLibrary` / `planHardwareLibrary` stays the safety net, so the result can never hold two touched entries with one
name. Marked hardware rows are unaffected (never in the hardware library). The three rebase helpers (`rebaseRows`,
`rebaseHardwareRows`, `rebaseBandRowsWithLibrary`) decide whether a row keeps Add to library after a failed write by the same
clash test: they read the SAME view, or a retry Save would drop the very write this fixes. One generic helper
(`panels/libraryNames.ts`) builds the view; each library keeps its own name key.

## fu 1039 — the built-in tape remembered

**Decision (Claude's): the band library may hold ONE entry with the built-in's id `band-iron-on`, a tape.** It is the remembered
built-in: never a library row (every project has the id, so `initialBandRowsWithLibrary` never lists it) and never offered by the
Banding menus (they skip ids the project holds). The machinery every other row uses then covers it:

- `validateBandLibrary` keeps a `band-iron-on` entry when it is a TAPE (a solid one is dropped: no build writes it).
- The built-in PROJECT row gets the same notes and buttons as any project row: `Not in your library` + Add to library, `Differs
  from your library` + Use library version, the clash note. No new words.
- Save writes it as any project row: an edited built-in, or one with Add to library, upserts the entry (an auto-write whose name a
  different entry holds is skipped, as today).
- **A new project's built-in takes the remembered entry** (every field; the id stays `band-iron-on`): `New project` in App, and the
  storage adapter's blank documents are NOT touched (first run, after the last project is deleted: those run before App has read
  the library, and the user did not ask for a project). Refine, Repair and joinery carry their source's band types, so they carry
  its built-in. Import and Duplicate keep the file's own. Filled only when the library was read and holds the entry, and only on an
  UNTOUCHED built-in. App reads the library through a ref in `onNewProject` (its `useCallback` deps would otherwise freeze the
  first, empty value).
- **Not Generate** (a non-goal, fu 1044): a fresh Generate parses, converts and judges against the constant `[BUILT_IN_BAND]`;
  filling its built-in after the judging would let a remembered tape's thickness change a finished size the issue count did not
  see, and judging with it means passing it through `designSchema` (the model's schema). **Since built** (fu 1044, `2026-12-12-sloyd-followups-2026-12-12c-design.md`):
  a generated project's untouched built-in takes the remembered price and length allowance only, after judging.
- **Never forgotten** (Claude's call): once remembered, the built-in has no library row, so no Delete. It is changed by editing any
  project's Iron-on veneer and saving.
- **Visible change, narrowed while building (Claude's call):** an UNTOUCHED built-in never reads `Not in your library` (its default
  numbers are nothing to remember, and every project's dialog would otherwise ask); an edited one does, and a project whose
  built-in differs from a remembered one reads `Differs from your library` + Use library version.
- **Rollback note.** The deployed build's `validateBandLibrary` drops a `band-iron-on` entry on read; if that build then writes the
  band library, the remembered tape is gone (nothing else is). Projects are untouched either way.

The band library spec's "never on the built-in row" and its non-goal are superseded here (recorded in that spec's fu 1039 line).

## fu 1041 — Use library version brings the edging's wood in

**Today.** A project solid edging that differs from its library entry, whose entry's wood is a custom material the project lacks,
shows `Differs from your library — its wood is not in this project` and no button.

**Remedy (Claude's call, recorded in fu 1041 as an option): Save brings the wood in from the material library**, as a Banding-menu
pick does. ONE predicate keyed by wood id, `adoptableWood(id, materialRows)` (the material library row of that id, parsed, a solid,
its label clashing with no built-in and no live project / new row; else null), is read by BOTH the button gate and the Save, so the
button never shows where Save would refuse `Edging comes from solid wood.` `bandWoodsToAdopt(bandRows, materialRows)` returns the custom woods this Save must add to
the project: for each live non-library band row whose draft is a solid naming an `m-s-` wood that no live project / new material row
holds, the live material-LIBRARY row of that id, parsed (`fromDraft`), when it parses, is a solid, and its label clashes with no
built-in material and no live project / new material row (the picker's offer rule, judged on the dialog's drafts): the same
`adoptableWood`. A wood it cannot adopt is never silent: the row keeps today's note and offers no button.

- `bandRowNotes`' `libraryVersionUsable` is also true when `adoptableWood(entry wood)` is not null; the dialog passes the
  adoptable ids. A test: every row whose button shows, clicked, then planned, has no refusal.
- The Edge banding plan (`planBandTypes`) is judged with `solids` ∪ adopted ids; the Materials plan's `project` gains the adopted
  woods (a band type now uses each, so `applyMaterials` keeps it: its "used" set is computed on the document WITH the planned band
  types, both paths).
- The row, once its draft names a wood that comes in, reads `<Label> comes into this project on Save.` (new copy, review owed).
- The material library row of that wood is left where it is in the dialog (it moves under the project on the next open).
- When the wood is not adoptable (not in the material library, a label clash, material library unreadable), today's note and no
  button, unchanged.

## Testing

- 1042: pure tests on both drafts (rename a library row, Add to library on a project row of the old name: plan writes; note off;
  delete the library row: same; the final check still refuses two touched entries of one name). Mutate: stored-name view fails.
- 1039: validator keeps a tape built-in, drops a solid one; notes on the built-in row; plan writes an edited built-in; App's New
  project fills (a unit test of the pure fill helper, `withRememberedBuiltIn`), library unreadable or entry absent: untouched.
- 1041: `bandWoodsToAdopt` cases (adopt; already in project; label clash; library row deleted; not a solid; unparseable); the
  dialog: the button shows, Save's plan carries the wood and the band type; `applyMaterials` keeps a wood only the new band type
  uses, one undo entry.
- Browser (the user's Chrome, dev server): the three, end to end.
