import { isCountedType, rememberedFor, sameHardwareType, sameRememberedNumbers, sameMarker } from '../document/hardwareModel';
import { nextId } from '../document/ids';
import type { HardwareType } from '../document/types';
import { IMPERIAL, type Units } from '../units/length';
import { libraryClash, plannedLibraryNames } from './libraryNames';
import { draftOf, fromDraft, hardwareRowRefusal, initialHardwareRows, keyOf, rowOf, weighsAsHardware, type HardwareRow } from './hardwareTypesDraft';

/**
 * The Materials dialog's hardware LIBRARY rows (hardware library spec §2), the shape `materialsDraft.ts` gives materials: pure
 * rows, notes and the library half of a Save. A library row is a `HardwareRow` of source `library`: its fields edit the
 * browser's library entry and never enter `planHardwareTypes` (the project's list). Marked types (biscuit, Domino, dowel, cam)
 * never reach the hardware library (§2.1); since fu 1032 a marked row is compared with the remembered joint-hardware
 * store by its marker (`hardwareRowNotes`, `planJointHardware`), judged on its numbers.
 */

/** The project's rows, then the library types this project does not have (by id), library order, then (fu 1032) the remembered
 *  joint-hardware entries no project type shares a marker with, each a `library` row whose `original` carries the marker. */
export function initialRowsWithLibrary(project: readonly HardwareType[], library: readonly HardwareType[], units: Units = IMPERIAL, joint: readonly HardwareType[] = []): HardwareRow[] {
  const ids = new Set(project.map((t) => t.id));
  return [
    ...initialHardwareRows(project, units),
    ...library.filter((t) => !ids.has(t.id)).map((t) => rowOf(t, units, 'library')),
    ...joint.filter((e) => !project.some((p) => sameMarker(p, e))).map((e) => rowOf(e, units, 'library')),
  ];
}

/** `rows` with `row` added after the last project / new row, so it never lands under the `Your library` heading. */
export function withAddedHardwareRow(rows: readonly HardwareRow[], row: HardwareRow): HardwareRow[] {
  const at = rows.findIndex((r) => r.source === 'library');
  return at < 0 ? [...rows, row] : [...rows.slice(0, at), row, ...rows.slice(at)];
}

/** A project row takes the library entry's text; its `original` stays the project's copy (so Save writes the PROJECT), and
 *  `from` keeps the entry's exact numbers so an untouched field writes them back (inv 5). */
export function libraryVersionOfHardware(r: HardwareRow, library: readonly HardwareType[], units: Units = IMPERIAL, joint: readonly HardwareType[] = []): HardwareRow {
  if (marked(r)) {
    // A marked row takes the remembered entry's pack size, price and (biscuit, cam) weight; its name stays.
    const e = rememberedFor(r.original!, joint);
    if (!e) return r;
    const d = draftOf(e, units);
    return { ...r, draft: { ...r.draft, packSize: d.packSize, pricePerPack: d.pricePerPack, ...(weighsAsHardware(r) ? { weight: d.weight } : {}) },
      from: { ...r.original!, packSize: e.packSize, pricePerPack: e.pricePerPack, weight: e.weight } };
  }
  const lib = library.find((t) => t.id === r.id);
  return lib ? { ...r, draft: draftOf(lib, units), from: lib } : r;
}

const marked = (r: HardwareRow, project: readonly HardwareType[] = []): boolean => {
  const t = r.original ?? project.find((x) => x.id === r.id);
  return t !== undefined && t !== null && isCountedType(t);
};
const live = (rows: readonly HardwareRow[]) => rows.filter((r) => !r.deleted);

/** What a row says about the library. A marked row is never compared with the hardware library: a marked PROJECT row is compared
 *  with the remembered joint entry of its marker (fu 1032: `notInLibrary`, `differs` on the numbers); any other marked row says nothing. */
export function hardwareRowNotes(r: HardwareRow, rows: readonly HardwareRow[], library: readonly HardwareType[], units: Units = IMPERIAL, joint: readonly HardwareType[] = []) {
  const none = { notInLibrary: false, differs: false, sameNameAsProject: false, libraryClash: false };
  if (marked(r)) {
    // A marked PROJECT row is compared with the remembered entry of its marker (fu 1032); the name never differs.
    if (r.source !== 'project') return none;
    const e = rememberedFor(r.original!, joint);
    const parsed = fromDraft(r, units);
    return { ...none, notInLibrary: e === undefined, differs: e !== undefined && parsed !== null && !sameRememberedNumbers(e, parsed) };
  }
  const lib = library.find((t) => t.id === r.id);
  const parsed = fromDraft(r, units);
  const key = keyOf(r.draft.name);
  return {
    notInLibrary: r.source === 'project' && lib === undefined,
    // fu 1093 review: a bolt's declaration is never shown here, and "Use library version" cannot change it, so it is no difference.
    differs: r.source === 'project' && lib !== undefined && parsed !== null && !sameHardwareType(withoutBolt(lib), withoutBolt(parsed)),
    sameNameAsProject: r.source === 'library' && live(rows).some((o) => o.source !== 'library' && keyOf(o.draft.name) === key),
    // fu 1042: judged against the library as this dialog's library rows leave it (a rename or delete here clears it at once).
    libraryClash: r.source !== 'library' && libraryClash(plannedLibraryNames(library, rows, (t) => t.name, (x) => x.draft.name), r.id, key, keyOf),
  };
}

/** `t` without its bolt declaration (fu 1093): the library's "Differs" note compares what the dialog shows. */
function withoutBolt(t: HardwareType): HardwareType {
  const { bolt: _b, ...rest } = t;
  return rest;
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

/**
 * The remembered joint-hardware prices a Save writes (fu 1032): null when `readFailed` or nothing would change; `{ refused }` for a
 * remembered row's own field refusal; else `fresh` with each deleted remembered row's entry removed (by marker), each edited one updated
 * (by marker; appended when gone), and each marked project row whose pack size, price or weight changed, or that has Add to library,
 * written by marker onto the FRESH entry's id (a new id when there is none). Matching is by marker, never by id.
 */
export function planJointHardware(
  rows: readonly HardwareRow[], fresh: readonly HardwareType[], project: readonly HardwareType[],
  opts: { units?: Units; readFailed?: boolean } = {},
): HardwareType[] | null | { refused: string } {
  const units = opts.units ?? IMPERIAL;
  if (opts.readFailed) return null;
  let next = [...fresh];
  const put = (t: HardwareType, mint = false) => {
    const at = next.findIndex((x) => sameMarker(x, t));
    next = at >= 0 ? next.map((x, i) => (i === at ? { ...t, id: x.id } : x)) : [...next, mint ? { ...t, id: nextId() } : t];
  };
  for (const r of rows) {
    if (!marked(r, project)) continue;
    if (r.source === 'library') {
      if (r.deleted) { next = next.filter((x) => !sameMarker(x, r.original!)); continue; }
      const why = hardwareRowRefusal(r, [r], { usedBy: () => 0, units });
      if (why) return { refused: why };
      const t = fromDraft(r, units);
      if (t && !sameHardwareType(r.original!, t)) put(t);
    } else if (r.source === 'project' && !r.deleted) {
      const t = fromDraft(r, units);
      if (!t) continue; // a project row's own refusal is `planHardwareTypes`'
      if (r.addToLibrary || !sameRememberedNumbers(r.original!, t)) put(t, true);
    }
  }
  const same = next.length === fresh.length && next.every((t, i) => sameHardwareType(t, fresh[i]!));
  return same ? null : next;
}
