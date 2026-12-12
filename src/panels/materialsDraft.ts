import { DENSITY_MAX, MATERIALS, type BandType, type CustomMaterial, type HardwareType, type MaterialKind } from '../document/types';
import { labelKey, mintMaterialId, sameMaterial, validateCustomMaterial } from '../document/materials';
import { IMPERIAL, formatLength, imperialAt, parseLength, type Units } from '../units/length';
import { libraryClash, plannedLibraryNames } from './libraryNames';
import { densityLimitText, densityText, parseDensity } from '../units/quantity';

export type RowSource = 'project' | 'library' | 'new';
/** Text drafts: a field may hold text that does not parse yet; Save stays off until every row does. */
/** `density` is text in the row's `units` (weight spec §5.3): lb/ft³, or kg/m³ in a metric project; empty = unknown. */
export interface DefDraft { label: string; color: string; sheetLength: string; sheetWidth: string; nominal: boolean; density: string }
export interface Row {
  id: string;
  kind: MaterialKind;
  source: RowSource;
  /** The stored value this row started from (project copy, or library entry); null for a new row. */
  original: CustomMaterial | null;
  draft: DefDraft;
  addToLibrary: boolean;
  deleted: boolean;
  /** The project's units, which the density draft is typed in (weight spec §5.3). Fixed while the (modal) dialog is open. */
  units: Units;
  /**
   * The exact stored density the density draft's text was made from: the row's original, or the library version after Use
   * library version (final review I2). An untouched field writes THIS back, never its rounded display (inv 5).
   */
  densityFrom?: number;
  /** The exact stored sheet the sheet drafts were made from: the row's original, or the library's after Use library version
   *  (code review R13: keyed on the project copy, the library's metric sheet was rounded and written back to the library). */
  sheetFrom?: { length: number; width: number };
}
/** What `planSave` decides: the material rows' share of a Save. */
export interface MaterialsPlan { project: CustomMaterial[]; library: CustomMaterial[] | null; assign: { ids: string[]; material: string } | null }
/** The dialog's ONE Save: the materials' plan plus the project's band types (null: unchanged; edge banding spec §5.2),
 *  all written in the one project edit. */
export interface SavePlan extends MaterialsPlan {
  bandTypes: BandType[] | null; hardwareTypes: HardwareType[] | null; hardwareLibrary: HardwareType[] | null;
  /** fu 1032: the remembered joint-hardware prices (biscuit, Domino, dowel, cam types), the whole next list; null when unchanged. */
  jointHardware: HardwareType[] | null;
  /** fu 399: the browser's band library, the whole next list; null when unchanged, unreadable or exploded. */
  bandLibrary: BandType[] | null;
  /** fu 1033: a library the person edited in this dialog whose Save-time read FAILED, so it is not written; App reports it as a failed write.
   *  `bandLibrary` is present only when set (fu 399). */
  unwritten?: { library: boolean; hardwareLibrary: boolean; jointHardware: boolean; bandLibrary?: boolean };
}

// Ruling P1 (metric display): stock and sheet sizes in the Materials dialog stay imperial.
const lengthText = (v: number) => formatLength(v, imperialAt(64));
const toDraft = (m: CustomMaterial, units: Units): DefDraft => ({
  label: m.label, color: m.color, nominal: m.nominal === true,
  sheetLength: m.sheet ? lengthText(m.sheet.length) : '', sheetWidth: m.sheet ? lengthText(m.sheet.width) : '',
  density: m.density !== undefined ? densityText(m.density, units) : '',
});
const row = (m: CustomMaterial, source: RowSource, units: Units): Row =>
  ({ id: m.id, kind: m.kind, source, original: m, draft: toDraft(m, units), addToLibrary: false, deleted: false, units, densityFrom: m.density, sheetFrom: m.sheet });

export function initialRows(project: readonly CustomMaterial[], library: readonly CustomMaterial[], units: Units = IMPERIAL): Row[] {
  const ids = new Set(project.map((m) => m.id));
  return [...project.map((m) => row(m, 'project', units)), ...library.filter((m) => !ids.has(m.id)).map((m) => row(m, 'library', units))];
}

const DEFAULT_SHEET: Record<MaterialKind, [string, string]> = { solid: ['', ''], 'sheet-veneered': ['96', '48'], 'sheet-plain': ['96', '48'] };
export function newRow(kind: MaterialKind, rows: readonly Row[], random?: () => number, units: Units = IMPERIAL): Row {
  const [sheetLength, sheetWidth] = DEFAULT_SHEET[kind];
  return {
    id: mintMaterialId(kind, new Set(rows.map((r) => r.id)), random), kind, source: 'new', original: null,
    draft: { label: '', color: '#c8a878', sheetLength, sheetWidth, nominal: false, density: '' }, addToLibrary: false, deleted: false,
    units,
  };
}

/** Kind is fixed once stored (spec §4.1); an unsaved new row may still change it, which re-mints its id. */
export function setRowKind(r: Row, kind: MaterialKind, rows: readonly Row[], random?: () => number): Row {
  if (r.source !== 'new' || r.kind === kind) return r;
  const fresh = newRow(kind, rows, random, r.units);
  return { ...fresh, draft: { ...fresh.draft, label: r.draft.label, color: r.draft.color, density: r.draft.density } };
}

/** The label was typed: a new row, or one whose label (trimmed, case-insensitive) moved off the stored one. */
export const labelTyped = (r: Row) => r.original === null || labelKey(r.draft.label) !== labelKey(r.original.label);

export function useLibraryVersion(r: Row, library: readonly CustomMaterial[]): Row {
  const lib = library.find((m) => m.id === r.id);
  return lib ? { ...r, draft: toDraft(lib, r.units), densityFrom: lib.density, sheetFrom: lib.sheet } : r;
}

// Ruling P1: a sheet size is typed as inches, as `lengthText` shows it.
const positiveLength = (t: string) => { const v = parseLength(t, IMPERIAL); return v !== null && v > 0 ? v : undefined; };

/**
 * The density a row's draft stores (weight spec §5.3): `null` for an empty field (unknown: no key), `undefined` while refused.
 * An untouched field keeps its stored value EXACTLY (inv 5: display rounds; stored is exact).
 */
function draftDensity(r: Row): number | null | undefined {
  const text = r.draft.density.trim();
  if (text === '') return null;
  const stored = r.densityFrom;
  if (stored !== undefined && text === densityText(stored, r.units)) return stored;
  const v = parseDensity(text, r.units);
  return v !== null && v <= DENSITY_MAX ? v : undefined;
}

/** A sheet row's sizes: an untouched field keeps its stored value exactly (display rounds; stored is exact, inv 5) — a
 *  0.005" sheet shows `0"` and is still 0.005 — else the typed text; undefined while either is refused. */
function draftSheet(r: Row): { length: number; width: number } | undefined {
  const keep = (text: string, stored: number | undefined) =>
    stored !== undefined && text === lengthText(stored) ? stored : positiveLength(text);
  const o = r.sheetFrom;
  const length = keep(r.draft.sheetLength, o?.length), width = keep(r.draft.sheetWidth, o?.width);
  return length === undefined || width === undefined ? undefined : { length, width };
}

/** The material a row's draft describes, or undefined while any field is refused. */
export function fromDraft(r: Row): CustomMaterial | undefined {
  const sheet = r.kind === 'solid' ? undefined : draftSheet(r);
  if (r.kind !== 'solid' && sheet === undefined) return undefined;
  const density = draftDensity(r);
  if (density === undefined) return undefined;
  return validateCustomMaterial({
    id: r.id, kind: r.kind, label: r.draft.label, color: r.draft.color,
    ...(r.kind === 'solid' && r.draft.nominal ? { nominal: true } : {}),
    ...(sheet ? { sheet } : {}),
    ...(density !== null ? { density } : {}),
  }) ?? undefined;
}

const BUILT_IN_LABELS = new Map(Object.values(MATERIALS).map((m) => [labelKey(m.label), m.label]));
const live = (rows: readonly Row[]) => rows.filter((r) => !r.deleted);

export function rowRefusal(r: Row, rows: readonly Row[]): string | null {
  const key = labelKey(r.draft.label);
  if (!key) return 'Give the material a name.';
  if (r.kind !== 'solid' && draftSheet(r) === undefined) {
    return 'Sheet sizes must be positive lengths.';
  }
  if (draftDensity(r) === undefined) {
    return `Density must be a number more than 0 and at most ${densityLimitText(DENSITY_MAX, r.units)}, or left empty.`;
  }
  const builtIn = BUILT_IN_LABELS.get(key);
  if (builtIn !== undefined && labelTyped(r)) return `Another material is already called "${builtIn}".`;
  const other = live(rows).find((o) => o.id !== r.id && labelKey(o.draft.label) === key);
  // A clash refuses only when one side's LABEL was typed; an imported pair is shown, not blocked (edit where you are).
  if (other && (labelTyped(r) || labelTyped(other))) return `Another material is already called "${other.draft.label.trim()}".`;
  if (!fromDraft(r)) return 'Choose a colour.';
  return null;
}

const plannedMaterials = (library: readonly CustomMaterial[], rows: readonly Row[]) =>
  plannedLibraryNames(library, rows, (m) => m.label, (r) => r.draft.label);

export function rowNotes(r: Row, rows: readonly Row[], library: readonly CustomMaterial[]) {
  const lib = library.find((m) => m.id === r.id);
  const parsed = fromDraft(r);
  const key = labelKey(r.draft.label);
  return {
    differs: r.source === 'project' && lib !== undefined && parsed !== undefined && !sameMaterial(lib, parsed),
    notInLibrary: r.source === 'project' && lib === undefined,
    // fu 1042: judged against the library as this dialog's library rows leave it (a rename or delete here clears it at once).
    libraryLabelClash: r.source !== 'library' && libraryClash(plannedMaterials(library, rows), r.id, key, labelKey),
    sameNameAsProject: r.source === 'library' && live(rows).some((o) => o.source === 'project' && labelKey(o.draft.label) === key),
  };
}

export function planSave(input: {
  rows: readonly Row[]; library: readonly CustomMaterial[]; libraryWritable: boolean; assignIds: string[] | null; locked: boolean;
}): MaterialsPlan | { refused: string } {
  const { rows, library, libraryWritable, assignIds, locked } = input;
  if (locked) return { project: [], library: null, assign: null };
  for (const r of live(rows)) {
    const why = rowRefusal(r, rows);
    if (why) return { refused: why };
    if (r.addToLibrary && rowNotes(r, rows, library).libraryLabelClash) {
      return { refused: `Your library already has a material called "${r.draft.label.trim()}" — rename one first.` };
    }
  }
  const parsed = new Map(live(rows).map((r) => [r.id, fromDraft(r)!]));
  const changed = (r: Row) => r.original === null || !sameMaterial(r.original, parsed.get(r.id)!);
  const newRows = live(rows).filter((r) => r.source === 'new');
  const assigned = assignIds && newRows[0] ? newRows[0] : null;

  const project = live(rows).filter((r) => (r.source === 'project' && changed(r)) || r === assigned).map((r) => parsed.get(r.id)!);

  let lib: CustomMaterial[] | null = null;
  if (libraryWritable) {
    let next = [...library];
    const upsert = (m: CustomMaterial) => {
      const i = next.findIndex((x) => x.id === m.id);
      next = i >= 0 ? next.map((x, j) => (j === i ? m : x)) : [...next, m];
    };
    for (const r of rows) {
      if (r.deleted) { if (r.source === 'library') next = next.filter((m) => m.id !== r.id); continue; }
      const m = parsed.get(r.id)!;
      if (r.source === 'project') {
        if ((changed(r) || r.addToLibrary) && !rowNotes(r, rows, library).libraryLabelClash) upsert(m);
      } else if (changed(r)) {
        upsert(m);
      }
    }
    const seen: CustomMaterial[] = [];
    for (const m of next) {
      const k = labelKey(m.label);
      const twin = seen.find((e) => labelKey(e.label) === k);
      if (twin) {
        const a = library.find((x) => x.id === twin.id), b = library.find((x) => x.id === m.id);
        const preExisting = a !== undefined && b !== undefined && labelKey(a.label) === k && labelKey(b.label) === k;
        if (!preExisting) return { refused: `Your library would have two materials called "${m.label.trim()}" — rename one first.` };
      }
      seen.push(m);
    }
    const same = next.length === library.length && next.every((m, i) => sameMaterial(m, library[i]!));
    lib = same ? null : next;
  }
  return { project, library: lib, assign: assigned && assignIds ? { ids: assignIds, material: assigned.id } : null };
}

/**
 * After a Save that reported a failed browser write the dialog stays open, so its rows must start again from what
 * is NOW stored (Task 7 review, fix round 1): otherwise `changed` compares against the opening copy, and an
 * assigned new row keeps its kind select although its material exists. The user's drafts are kept. A row stored in
 * the project becomes a project row, one stored only in the library a library row; an unsaved new row stays new;
 * a stored row in neither (a library delete that was written) leaves the list. A library row's own edit needs no
 * flag: its original is the library prop, which a failed write left unchanged.
 */
export function rebaseRows(rows: readonly Row[], project: readonly CustomMaterial[], library: readonly CustomMaterial[]): Row[] {
  const inProject = new Map(project.map((m) => [m.id, m]));
  const inLibrary = new Map(library.map((m) => [m.id, m]));
  const planned = plannedMaterials(library, rows);
  return rows.flatMap((r): Row[] => {
    const p = inProject.get(r.id);
    if (p) {
      // A row this Save wrote to the project was also meant for the library (planSave upserts an edited project
      // row). If the library still lacks that content, its write failed: keep the intent so a retry writes it.
      const meant = r.addToLibrary || r.original === null || !sameMaterial(r.original, p);
      // Not when ANOTHER library entry holds its label: planSave never writes such a row, and refuses one flagged.
      const l = inLibrary.get(r.id);
      // fu 1042: the same planned view as the first Save, or a retry would drop the write a rename here allowed.
      const clash = libraryClash(planned, r.id, labelKey(p.label), labelKey);
      return [{ ...r, source: 'project', original: p, deleted: false, addToLibrary: meant && !clash && !(l && sameMaterial(l, p)) }];
    }
    const l = inLibrary.get(r.id);
    if (l) return [{ ...r, source: 'library', original: l, addToLibrary: false }];
    return r.source === 'new' ? [r] : [];
  });
}
