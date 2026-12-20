import { cleanName } from '../document/names';
import { nextId } from '../document/ids';
import { PACK_SIZE_MAX, isCountedType, rememberedFor, sameHardwareType, sameRememberedNumbers } from '../document/hardwareModel';
import { HARDWARE_LINK_REMOVAL } from '../document/hardware';
import type { HardwareType } from '../document/types';
import { keptPrice, priceText } from './priceDraft';
import { libraryClash, plannedLibraryNames } from './libraryNames';
import type { RowSource } from './materialsDraft';
import { IMPERIAL, type Units } from '../units/length';
import { massEachLimitText, massEachText, parseMassEach } from '../units/quantity';

/**
 * The Materials dialog's Hardware section (hardware spec §5.2): pure rows, parsing and refusals, as `bandTypesDraft.ts`
 * is for the band types. Drafts are TEXT; Save stays off until every live row parses. Hardware types are PROJECT state:
 * a Save writes them in the one project edit.
 */
export type HardwareField = 'name' | 'packSize' | 'pricePerPack' | 'weight';
export interface HardwareRow {
  id: string;
  /** Where the row came from: this project (`project`), the browser library only (`library`: its fields edit the LIBRARY entry,
   *  never the project's list), or typed in this dialog (`new`). Hardware library spec §2. */
  source: RowSource;
  /** The stored type this row started from (the project's copy, or the library entry for a library row); null for a new row. */
  original: HardwareType | null;
  draft: Record<HardwareField, string>;
  deleted: boolean;
  /** Add to library was pressed on a project row (written on Save). */
  addToLibrary: boolean;
  /** The exact entry the draft's text was made from when that is not `original` (after Use library version): an untouched
   *  field writes THIS back, never its rounded display (inv 5). */
  from?: HardwareType;
}
/** `usedBy` counts the placed holders using a type, read off the STORED document (`hardwareUsedBy`); `linkedBy` those of them
 *  whose use is a hole-row link (`hardwareLinkedBy`, fu 668), absent as none. */
export interface HardwareCtx { usedBy: (typeId: string) => number; linkedBy?: (typeId: string) => number; units?: Units }

const WHOLE_RE = /^\d+$/;

/** A weight each's draft text (fu 522): `massEachText` in the project's units, '' for none. */
const weightText = (v: number | undefined, units: Units) => (v === undefined ? '' : massEachText(v, units));
/** The draft text of a stored type. */
export const draftOf = (t: HardwareType, units: Units): Record<HardwareField, string> =>
  ({ name: t.name, packSize: String(t.packSize), pricePerPack: priceText(t.pricePerPack), weight: weightText(t.weight, units) });
export const rowOf = (t: HardwareType, units: Units, source: RowSource = 'project'): HardwareRow =>
  ({ id: t.id, source, original: t, deleted: false, addToLibrary: false, draft: draftOf(t, units) });
export const initialHardwareRows = (types: readonly HardwareType[], units: Units = IMPERIAL): HardwareRow[] => types.map((t) => rowOf(t, units));
const live = (rows: readonly HardwareRow[]) => rows.filter((r) => !r.deleted);

/** A new row from a preset (name and pack size; price empty), named by the band rows' local free-name rule among the
 *  live rows' drafts (`Hinge`, `Hinge 2`, …), its id from `nextId()`. */
export function newHardwareRow(preset: { name: string; packSize: number }, rows: readonly HardwareRow[]): HardwareRow {
  const taken = new Set(live(rows).map((r) => (r.draft.name ?? '').trim().toLowerCase()));
  let name = preset.name;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${preset.name} ${n}`;
  return { id: nextId(), source: 'new', original: null, deleted: false, addToLibrary: false, draft: { name, packSize: String(preset.packSize), pricePerPack: '', weight: '' } };
}

function packOf(text: string): number | undefined {
  const s = text.trim();
  if (!WHOLE_RE.test(s)) return undefined;
  const v = Number(s);
  return v >= 1 && v <= PACK_SIZE_MAX ? v : undefined;
}
/** A pack's price: untouched keeps the stored one exactly (`keptPrice`, R13). */
const priceOf = (r: HardwareRow): number | null | undefined => keptPrice(r.draft.pricePerPack, (r.from ?? r.original)?.pricePerPack);

/** Whether a row shows the Weight each field (hardware weight spec §3, §6): never for a Domino- or dowel-marked type, whose wood is
 *  already weighed (`weight.ts` never weighs them as hardware). */
export const weighsAsHardware = (r: HardwareRow): boolean => r.original?.domino === undefined && r.original?.dowel === undefined;

/**
 * A row's weight each (fu 522), POUNDS: `null` for none (empty), `undefined` while refused (`parseMassEach`). An UNTOUCHED field keeps
 * the stored value exactly (inv 5, `keptPrice`'s rule: its text is rounded). A row with no field keeps its original's.
 */
function weightOf(r: HardwareRow, units: Units): number | null | undefined {
  const stored = (r.from ?? r.original)?.weight;
  if (!weighsAsHardware(r)) return r.original?.weight ?? null;
  const text = r.draft.weight.trim();
  if (stored !== undefined && r.draft.weight === weightText(stored, units)) return stored;
  if (text === '') return null;
  return parseMassEach(text, units) ?? undefined;
}

/** The type a row's draft describes, or null while any field is refused. */
export function fromDraft(r: HardwareRow, units: Units): HardwareType | null {
  const name = cleanName(r.draft.name.trim());
  const packSize = packOf(r.draft.packSize), pricePerPack = priceOf(r), weight = weightOf(r, units);
  if (!name || packSize === undefined || pricePerPack === undefined || weight === undefined) return null;
  // The biscuit, domino, dowel and cam markers and a bolt's declaration (fu 1093) are never shown or edited (biscuits spec §7): a kept
  // row carries its original's, or Save would strip it.
  return { id: r.id, name, packSize, pricePerPack, ...(r.original?.biscuit !== undefined ? { biscuit: r.original.biscuit } : {}), ...(r.original?.domino !== undefined ? { domino: r.original.domino } : {}), ...(r.original?.dowel !== undefined ? { dowel: r.original.dowel } : {}), ...(r.original?.cam === true ? { cam: true as const } : {}), ...(r.original?.bolt !== undefined ? { bolt: r.original.bolt } : {}), ...(weight !== null ? { weight } : {}) };
}

/** Keyed AFTER `cleanName` (the loader renames `›` to `>`, so `A›B` and `A>B` are one name). */
export const keyOf = (name: string) => cleanName(name.trim()).toLowerCase();
const nameKey = (r: HardwareRow) => keyOf(r.draft.name);
const nameTyped = (r: HardwareRow) => r.original === null || nameKey(r) !== keyOf(r.original.name);

/** Why this row cannot be saved, or null. Order (spec §5.2): a deletion in use, the name, the pack size, the price, the weight each (fu 522). A
 *  name clash refuses only when one side's name was TYPED (the band types' amended rule: the loader keeps imported
 *  clashes, and refusing them untouched would block every Save). */
export function hardwareRowRefusal(r: HardwareRow, rows: readonly HardwareRow[], ctx: HardwareCtx): string | null {
  if (r.deleted) {
    const n = r.original ? ctx.usedBy(r.id) : 0;
    if (n === 0) return null;
    // fu 668: a link is not removed in the Hardware section but in its hole row's Takes; say where.
    return (ctx.linkedBy?.(r.id) ?? 0) > 0 ? `Used by ${n} — remove it from them first; ${HARDWARE_LINK_REMOVAL}` : `Used by ${n} — remove it from them first.`;
  }
  const key = nameKey(r);
  if (!key) return 'Give the hardware type a name.';
  const other = live(rows).find((o) => o.id !== r.id && nameKey(o) === key);
  if (other && (nameTyped(r) || nameTyped(other))) return `Another hardware type is called "${other.draft.name.trim()}".`;
  if (packOf(r.draft.packSize) === undefined) return `Pack size must be a whole number from 1 to ${PACK_SIZE_MAX}.`;
  if (priceOf(r) === undefined) return 'Price must be a number or empty.';
  // Draft words (copy review fu 1013).
  if (weightOf(r, ctx.units ?? IMPERIAL) === undefined) return `Weight each must be above 0 and at most ${massEachLimitText(ctx.units ?? IMPERIAL)}, or empty.`;
  return null;
}

/** The hardware types a Save writes: `{ refused }` for the first refusal; null when nothing changed; else the whole
 *  list in row order, deleted rows out. */
export function planHardwareTypes(all: readonly HardwareRow[], original: readonly HardwareType[], ctx: HardwareCtx): HardwareType[] | null | { refused: string } {
  // A library-only row edits the LIBRARY (`hardwareLibraryDraft.ts`), never the project's list.
  const rows = all.filter((r) => r.source !== 'library');
  for (const r of rows) {
    const why = hardwareRowRefusal(r, rows, ctx);
    if (why) return { refused: why };
  }
  const next = live(rows).map((r) => fromDraft(r, ctx.units ?? IMPERIAL)!);
  const same = next.length === original.length && next.every((t, i) => sameHardwareType(t, original[i]!));
  return same ? null : next;
}

/** Whether one field's draft parses (the field's `aria-invalid`); the rule-level refusals are `hardwareRowRefusal`'s. */
export function hardwareFieldValid(r: HardwareRow, key: HardwareField, units: Units = IMPERIAL): boolean {
  if (key === 'name') return r.draft.name.trim() !== '';
  if (key === 'weight') return weightOf(r, units) !== undefined;
  return key === 'packSize' ? packOf(r.draft.packSize) !== undefined : priceOf(r) !== undefined;
}

/** After a Save that reported a failed browser write (see `rebaseBandRowsWithLibrary`): each row takes the stored type with its id
 *  as its original, a deleted row the project no longer has leaves, an unsaved new row the project now holds becomes a
 *  stored row. Drafts are kept. A type only the library holds is a library row; one neither holds leaves (a library delete
 *  that was written). A row the project took that the library still lacks keeps its Add to library intent, so a retry
 *  writes it (a failed library write), unless a DIFFERENT library entry holds its name. A marked row is compared with the remembered
 *  joint store (`joint`, by marker) on its numbers instead, and a remembered-price row whose entry is gone leaves. */
export function rebaseHardwareRows(rows: readonly HardwareRow[], types: readonly HardwareType[], library: readonly HardwareType[], joint: readonly HardwareType[] = []): HardwareRow[] {
  // fu 1042: the same planned view as the first Save, or a retry would drop the write a rename here allowed.
  const planned = plannedLibraryNames(library, rows, (t) => t.name, (r) => r.draft.name);
  return rows.flatMap((r): HardwareRow[] => {
    const t = types.find((x) => x.id === r.id);
    const l = library.find((x) => x.id === r.id);
    if (t) {
      const marked = t.biscuit !== undefined || t.domino !== undefined || t.dowel !== undefined || t.cam === true;
      // A marked type's library is the remembered joint prices (fu 1032): judged on the NUMBERS only (a rename alone writes nothing), and a retry
      // is wanted only while the stored entry's numbers differ.
      const e = marked ? rememberedFor(t, joint) : undefined;
      const meant = marked ? r.addToLibrary || !sameRememberedNumbers(r.original!, t)
        : r.addToLibrary || r.original === null || !sameHardwareType(r.original, t);
      const clash = libraryClash(planned, r.id, keyOf(t.name), keyOf);
      return [{ ...r, source: 'project', original: t, deleted: r.deleted, addToLibrary: marked ? meant && !(e !== undefined && sameRememberedNumbers(e, t)) : meant && !clash && !(l && sameHardwareType(l, t)) }];
    }
    // A deleted PROJECT row that becomes a library row is not a library delete (spec §2): only a library row's own Delete is.
    if (l) return [{ ...r, source: 'library', original: l, addToLibrary: false, deleted: r.source === 'library' && r.deleted }];
    // A remembered joint-price row stays while its entry is stored; one whose entry is gone (a written delete) leaves.
    if (r.source === 'library' && r.original && isCountedType(r.original)) {
      const e = rememberedFor(r.original, joint);
      return e ? [{ ...r, original: e, addToLibrary: false, deleted: r.deleted }] : [];
    }
    return r.source === 'new' ? [r] : [];
  });
}
