import { isCountedType, sameHardwareType } from '../document/hardwareModel';
import type { HardwareType } from '../document/types';
import { IMPERIAL, type Units } from '../units/length';
import { draftOf, fromDraft, hardwareRowRefusal, initialHardwareRows, keyOf, rowOf, type HardwareRow } from './hardwareTypesDraft';

/**
 * The Materials dialog's hardware LIBRARY rows (hardware library spec §2), the shape `materialsDraft.ts` gives materials: pure
 * rows, notes and the library half of a Save. A library row is a `HardwareRow` of source `library`: its fields edit the
 * browser's library entry and never enter `planHardwareTypes` (the project's list). Marked types (biscuit, Domino, dowel, cam)
 * never reach the library (§2.1): they show no note or button and are never written.
 */

/** The project's rows, then the library types this project does not have (by id), library order. */
export function initialRowsWithLibrary(project: readonly HardwareType[], library: readonly HardwareType[], units: Units = IMPERIAL): HardwareRow[] {
  const ids = new Set(project.map((t) => t.id));
  return [...initialHardwareRows(project, units), ...library.filter((t) => !ids.has(t.id)).map((t) => rowOf(t, units, 'library'))];
}

/** `rows` with `row` added after the last project / new row, so it never lands under the `Your library` heading. */
export function withAddedHardwareRow(rows: readonly HardwareRow[], row: HardwareRow): HardwareRow[] {
  const at = rows.findIndex((r) => r.source === 'library');
  return at < 0 ? [...rows, row] : [...rows.slice(0, at), row, ...rows.slice(at)];
}

/** A project row takes the library entry's text; its `original` stays the project's copy (so Save writes the PROJECT), and
 *  `from` keeps the entry's exact numbers so an untouched field writes them back (inv 5). */
export function libraryVersionOfHardware(r: HardwareRow, library: readonly HardwareType[], units: Units = IMPERIAL): HardwareRow {
  const lib = library.find((t) => t.id === r.id);
  return lib ? { ...r, draft: draftOf(lib, units), from: lib } : r;
}

const marked = (r: HardwareRow, project: readonly HardwareType[] = []): boolean => {
  const t = r.original ?? project.find((x) => x.id === r.id);
  return t !== undefined && t !== null && isCountedType(t);
};
const live = (rows: readonly HardwareRow[]) => rows.filter((r) => !r.deleted);

/** What a row says about the library; every flag false for a marked row (§2.1). */
export function hardwareRowNotes(r: HardwareRow, rows: readonly HardwareRow[], library: readonly HardwareType[], units: Units = IMPERIAL) {
  const none = { notInLibrary: false, differs: false, sameNameAsProject: false, libraryClash: false };
  if (marked(r)) return none;
  const lib = library.find((t) => t.id === r.id);
  const parsed = fromDraft(r, units);
  const key = keyOf(r.draft.name);
  return {
    notInLibrary: r.source === 'project' && lib === undefined,
    differs: r.source === 'project' && lib !== undefined && parsed !== null && !sameHardwareType(lib, parsed),
    sameNameAsProject: r.source === 'library' && live(rows).some((o) => o.source !== 'library' && keyOf(o.draft.name) === key),
    libraryClash: r.source !== 'library' && key !== '' && library.some((t) => t.id !== r.id && keyOf(t.name) === key),
  };
}

const clashText = (name: string) => `Your library already has a hardware type called "${name}" — rename one first.`;

/**
 * The library a Save writes: null when it would not change (or `readFailed`); `{ refused }` for a library row's own field
 * refusal, an Add to library whose name a DIFFERENT entry holds, or two entries of the result sharing a name; else the next
 * list: existing entries in order, each updated by an edited library row or an added / edited / Add-to-library project row
 * (marked types skipped; an auto-write whose name a different entry holds skipped, never refused), deleted library rows out,
 * new entries appended in row order.
 */
export function planHardwareLibrary(
  rows: readonly HardwareRow[], library: readonly HardwareType[], project: readonly HardwareType[],
  opts: { units?: Units; readFailed?: boolean } = {},
): HardwareType[] | null | { refused: string } {
  const units = opts.units ?? IMPERIAL;
  if (opts.readFailed) return null;
  let next = [...library];
  const touched = new Set<string>(); // entries this Save adds or changes
  const upsert = (t: HardwareType) => {
    touched.add(t.id);
    const i = next.findIndex((x) => x.id === t.id);
    next = i >= 0 ? next.map((x, j) => (j === i ? t : x)) : [...next, t];
  };
  for (const r of rows) {
    if (r.deleted) { if (r.source === 'library') next = next.filter((t) => t.id !== r.id); continue; }
    if (marked(r, project)) continue;
    if (r.source === 'library') {
      const why = hardwareRowRefusal(r, [r], { usedBy: () => 0, units });
      if (why) return { refused: why };
    }
    const t = fromDraft(r, units);
    if (!t) continue; // a project row's own refusal is `planHardwareTypes`'
    const clash = hardwareRowNotes(r, rows, library, units).libraryClash;
    if (r.source === 'library') {
      if (!sameHardwareType(r.original!, t)) upsert(t);
    } else if (r.addToLibrary && clash) {
      return { refused: clashText(t.name) };
    } else if (!clash && (r.original === null || !sameHardwareType(r.original, t) || r.addToLibrary)) {
      upsert(t);
    }
  }
  // Only a name clash involving an entry this Save adds or changes refuses; stored case-variants (`Hinge` + `hinge`) never block a Save.
  const byKey = new Map<string, HardwareType[]>();
  for (const t of next) byKey.set(keyOf(t.name), [...(byKey.get(keyOf(t.name)) ?? []), t]);
  for (const group of byKey.values()) {
    if (group.length > 1 && group.some((t) => touched.has(t.id))) return { refused: clashText(group[group.length - 1]!.name) };
  }
  const same = next.length === library.length && next.every((t, i) => sameHardwareType(t, library[i]!));
  return same ? null : next;
}
