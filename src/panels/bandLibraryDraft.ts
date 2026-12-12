import { BUILT_IN_BAND, BUILT_IN_BAND_ID, sameBandType } from '../document/banding';
import { MATERIALS, type BandType, type CustomMaterial } from '../document/types';
import { labelKey } from '../document/materials';
import { fromDraft as materialFromDraft, type Row as MaterialRow } from './materialsDraft';
import { libraryClash, plannedLibraryNames } from './libraryNames';
import { bandRowOf, bandRowRefusal, fromDraft, initialBandRows, keyOf, toDraft, type BandRow } from './bandTypesDraft';

/**
 * The Materials dialog's band LIBRARY rows (band library spec §2), the shape `hardwareLibraryDraft.ts` gives hardware: pure rows,
 * notes and the library half of a Save. A library row is a `BandRow` of source `library`: its fields edit the browser's library
 * entry and never enter `planBandTypes`. Since fu 1039 the library may hold the built-in `band-iron-on` (the remembered tape): every
 * project has that id, so it is never a library row, never offered, and its PROJECT row is compared and written as any other.
 */

/** The project's rows, then the library types this project does not have (by id), library order. */
export function initialBandRowsWithLibrary(project: readonly BandType[], library: readonly BandType[]): BandRow[] {
  const ids = new Set(project.map((t) => t.id));
  return [...initialBandRows(project), ...library.filter((t) => !ids.has(t.id)).map((t) => bandRowOf(t, 'library'))];
}

/** `rows` with `row` added after the last project / new row, so it never lands under the `Your library` heading. */
export function withAddedBandRow(rows: readonly BandRow[], row: BandRow): BandRow[] {
  const at = rows.findIndex((r) => r.source === 'library');
  return at < 0 ? [...rows, row] : [...rows.slice(0, at), row, ...rows.slice(at)];
}

/** A project row takes the library entry's text; its `original` stays the project's copy (so Save writes the PROJECT), and `from`
 *  keeps the entry's exact numbers so an untouched field writes them back (inv 5). */
export function libraryVersionOfBand(r: BandRow, library: readonly BandType[]): BandRow {
  const lib = library.find((t) => t.id === r.id);
  return lib ? { ...r, kind: lib.kind, draft: toDraft(lib), from: lib } : r;
}

const live = (rows: readonly BandRow[]) => rows.filter((r) => !r.deleted);
const plannedBands = (library: readonly BandType[], rows: readonly BandRow[]) =>
  plannedLibraryNames(library, rows, (t) => t.name, (r) => r.draft.name ?? '');

/** What a row says about the library (the built-in row too, fu 1039, except `Not in your library` on an UNTOUCHED built-in: its
 *  default numbers are nothing to remember, so every project's dialog does not ask). `woodMissing`: a solid whose draft wood is a custom `m-s-…`
 *  material the browser's material library lacks (null = unreadable, never missing). `libraryVersionUsable`: the library entry this row would take is a tape, or a
 *  solid whose wood is in `solids` (the project's usable solids, plus since fu 1041 a wood `adoptableWood` brings in; omitted = not judged, usable): else "Use library version" would copy
 *  a wood Save refuses ("Edging comes from solid wood."), so the dialog offers no button. */
export function bandRowNotes(
  r: BandRow, rows: readonly BandRow[], library: readonly BandType[], woodLibrary: readonly CustomMaterial[] | null, solids?: readonly string[],
) {
  const lib = library.find((t) => t.id === r.id);
  const parsed = fromDraft(r);
  const key = keyOf(r.draft.name ?? '');
  const wood = r.kind === 'solid' ? r.draft.material ?? '' : '';
  return {
    notInLibrary: r.source === 'project' && lib === undefined && !(r.id === BUILT_IN_BAND_ID && parsed !== null && sameBandType(parsed, BUILT_IN_BAND)),
    differs: r.source === 'project' && lib !== undefined && parsed !== null && !sameBandType(lib, parsed),
    sameNameAsProject: r.source === 'library' && live(rows).some((o) => o.source !== 'library' && keyOf(o.draft.name ?? '') === key),
    // fu 1042: judged against the library as this dialog's library rows leave it (a rename or delete here clears it at once).
    libraryClash: r.source !== 'library' && libraryClash(plannedBands(library, rows), r.id, key, keyOf),
    woodMissing: wood.startsWith('m-s-') && woodLibrary !== null && !woodLibrary.some((m) => m.id === wood),
    libraryVersionUsable: lib !== undefined && (lib.kind === 'tape' || solids === undefined || solids.includes(lib.material)),
  };
}

const clashText = (name: string) => `Your library already has a band type called "${name}" — rename one first.`;

/**
 * The library a Save writes: null when it would not change (or `readFailed`); `{ refused }` for a library row's own field
 * refusal, an Add to library whose name a DIFFERENT entry holds, or two entries of the result sharing a name that this Save
 * touched; else the next list: existing entries in order, each updated by an edited library row or an added / edited /
 * Add-to-library project row (the built-in too, fu 1039; an auto-write whose name a different entry holds skipped, never refused),
 * deleted library rows out, new entries appended in row order.
 */
export function planBandLibrary(
  rows: readonly BandRow[], library: readonly BandType[], _project: readonly BandType[],
  opts: { solids: readonly string[]; readFailed?: boolean },
): BandType[] | null | { refused: string } {
  if (opts.readFailed) return null;
  let next = [...library];
  const touched = new Set<string>();
  const upsert = (t: BandType) => {
    touched.add(t.id);
    const i = next.findIndex((x) => x.id === t.id);
    next = i >= 0 ? next.map((x, j) => (j === i ? t : x)) : [...next, t];
  };
  for (const r of rows) {
    if (r.deleted) { if (r.source === 'library') next = next.filter((t) => t.id !== r.id); continue; }
    if (r.source === 'library') {
      const own = r.original?.kind === 'solid' ? [r.original.material] : [];
      const why = bandRowRefusal(r, [r], { parts: [], solids: new Set([...opts.solids, ...own]) });
      if (why) return { refused: why };
    }
    const t = fromDraft(r);
    if (!t) continue; // a project row's own refusal is `planBandTypes`'
    const clash = bandRowNotes(r, rows, library, null).libraryClash;
    if (r.source === 'library') {
      if (!sameBandType(r.original!, t)) upsert(t);
    } else if (r.addToLibrary && clash) {
      return { refused: clashText(t.name) };
    } else if (!clash && (r.original === null || !sameBandType(r.original, t) || r.addToLibrary)) {
      upsert(t);
    }
  }
  // Only a name clash involving an entry this Save adds or changes refuses; stored case-variants (`Tape` + `tape`) never block a Save.
  const byKey = new Map<string, BandType[]>();
  for (const t of next) byKey.set(keyOf(t.name), [...(byKey.get(keyOf(t.name)) ?? []), t]);
  for (const group of byKey.values()) {
    if (group.length > 1 && group.some((t) => touched.has(t.id))) return { refused: clashText(group[group.length - 1]!.name) };
  }
  const same = next.length === library.length && next.every((t, i) => sameBandType(t, library[i]!));
  return same ? null : next;
}

/** After a Save that reported a failed browser write (hardware's `rebaseHardwareRows`, non-marked branch): each project row takes the
 *  stored type as its original and keeps Add to library only while the entry is still wanted; a deleted project row whose id the
 *  library holds becomes a library row; a library row whose entry is gone leaves; an unsaved new row stays. */
export function rebaseBandRowsWithLibrary(rows: readonly BandRow[], types: readonly BandType[], library: readonly BandType[]): BandRow[] {
  const planned = plannedBands(library, rows);
  return rows.flatMap((r): BandRow[] => {
    const t = types.find((x) => x.id === r.id);
    const l = library.find((x) => x.id === r.id);
    if (t) {
      const meant = r.addToLibrary || r.original === null || !sameBandType(r.original, t);
      // fu 1042: the same planned view as the first Save, or a retry would drop the write a rename here allowed.
      const clash = libraryClash(planned, r.id, keyOf(t.name), keyOf);
      return [{ ...r, source: 'project', original: t, addToLibrary: meant && !clash && !(l && sameBandType(l, t)) }];
    }
    if (l) return [{ ...r, source: 'library', original: l, addToLibrary: false, deleted: r.source === 'library' && r.deleted }];
    return r.source === 'new' ? [r] : [];
  });
}

/**
 * fu 1041: the ONE rule for bringing a band row's custom wood into the project on Save. The live material-LIBRARY row of `id`
 * (as this dialog leaves it), parsed, when it is a solid that no live project / new row holds and whose label clashes with no
 * built-in material and no live project / new row (the picker's offer rule, `pickerLibrary`, judged on the dialog's drafts); else
 * null. Read by BOTH the Use library version gate and the Save (`bandWoodsToAdopt`), so the button never shows where Save would
 * refuse `Edging comes from solid wood.` Pass `materialRows` without library rows when the material library is unreadable.
 */
export function adoptableWood(id: string, materialRows: readonly MaterialRow[]): CustomMaterial | null {
  if (!id.startsWith('m-s-')) return null;
  const liveRows = materialRows.filter((r) => !r.deleted);
  if (liveRows.some((r) => r.source !== 'library' && r.id === id)) return null; // already the project's
  const row = liveRows.find((r) => r.source === 'library' && r.id === id);
  const m = row ? materialFromDraft(row) : undefined;
  if (m === undefined || m.kind !== 'solid') return null;
  const key = labelKey(m.label);
  if (Object.values(MATERIALS).some((b) => labelKey(b.label) === key)) return null;
  if (liveRows.some((r) => r.source !== 'library' && labelKey(r.draft.label) === key)) return null;
  return m;
}

/** fu 1041: the custom woods this Save brings into the project: each live project / new band row whose draft is a solid on an
 *  `adoptableWood`, once per wood, in row order. */
export function bandWoodsToAdopt(bandRows: readonly BandRow[], materialRows: readonly MaterialRow[]): CustomMaterial[] {
  const out: CustomMaterial[] = [];
  for (const r of bandRows) {
    if (r.deleted || r.source === 'library' || r.kind !== 'solid') continue;
    const m = adoptableWood(r.draft.material ?? '', materialRows);
    if (m && !out.some((x) => x.id === m.id)) out.push(m);
  }
  return out;
}
