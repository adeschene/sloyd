import { bandFaultText, bandFaults, newBandType, sameBandType, BUILT_IN_BAND_ID } from '../document/banding';
import { edgingMeetsText } from '../document/bandText';
import { addedMortiseFaults, mortisesOf } from '../document/mortises';
import { addedMiterSlotFaults } from '../document/miterSlotFaults';
import { addedBiscuitSlotFaults } from '../document/biscuitSlotFaults';
import { addedMiterKeyFaults } from '../document/miterKeyFaults';
import { hasMiterSlots, miterSlotsOf } from '../document/miterSlots';
import { isBiscuitSlot } from '../document/biscuitModel';
import { hasBiscuitSlots } from '../document/biscuitSlots';
import { hasMiterKeys } from '../document/miterKeys';
import { cleanName } from '../document/names';
import type { BandType, Board } from '../document/types';
import { formatLength, imperialAt, parseLength } from '../units/length';
import { keptPrice, priceText } from './priceDraft';
import type { RowSource } from './materialsDraft';

/**
 * The Materials dialog's Edge banding section (edge banding spec §5.2): pure rows, parsing and refusals, as
 * `materialsDraft.ts` is for the material rows. Drafts are TEXT: a field may hold text that does not parse yet, and Save
 * stays off until every live row does. Band types are PROJECT state: a Save writes them in the one project edit.
 */
export interface BandRow {
  id: string; kind: 'tape' | 'solid'; original: BandType | null; draft: Record<string, string>; deleted: boolean;
  /** Where the row came from: this project, the browser's band library only (its fields edit the LIBRARY entry and never enter
   *  `planBandTypes`), or new (band library spec §2). */
  source: RowSource;
  /** Add to library: write this project row into the browser's band library on Save. */
  addToLibrary: boolean;
  /** The exact entry the draft's text was made from when that is not `original` (after Use library version): an untouched field
   *  writes its numbers exactly (inv 5). */
  from?: BandType;
}
export interface BandCtx { parts: readonly Board[]; solids: ReadonlySet<string> }

// Ruling P1 (metric display): the dialog's sizes stay imperial, shown and typed as inches.
const UNITS = imperialAt(64);
const lengthText = (v: number) => formatLength(v, UNITS);

export function toDraft(t: BandType): Record<string, string> {
  const base = { name: t.name, thickness: lengthText(t.thickness), lengthAllowance: lengthText(t.lengthAllowance) };
  return t.kind === 'tape'
    ? { ...base, tapeWidth: lengthText(t.tapeWidth), price: priceText(t.pricePerFoot) }
    : { ...base, material: t.material, widthAllowance: lengthText(t.widthAllowance) };
}
export const bandRowOf = (t: BandType, source: RowSource = 'project'): BandRow =>
  ({ id: t.id, kind: t.kind, original: t, draft: toDraft(t), deleted: false, source, addToLibrary: false });
const rowOf = (t: BandType): BandRow => bandRowOf(t);

export const initialBandRows = (types: readonly BandType[]): BandRow[] => types.map(rowOf);
const live = (rows: readonly BandRow[]) => rows.filter((r) => !r.deleted);

/** A new row with spec §2.1's defaults (`newBandType`, the one home), named uniquely among the live rows' drafts. */
export function newBandRow(kind: 'tape' | 'solid', rows: readonly BandRow[]): BandRow {
  // newBandType reads only the taken NAMES; the drafts are what a Save would store.
  const taken = live(rows).map((r) => ({ name: r.draft.name?.trim() ?? '' }) as BandType);
  const t = newBandType(kind, taken);
  return { ...rowOf(t), original: null, source: 'new' };
}

/** A length field: an untouched field keeps its stored value exactly (display rounds; stored is exact, inv 5). Refused
 *  (undefined) when it does not parse or is negative — never clamped. */
function lengthOf(text: string | undefined, stored: number | undefined): number | undefined {
  const s = text ?? '';
  if (stored !== undefined && s === lengthText(stored)) return stored;
  const v = parseLength(s, UNITS);
  return v !== null && Number.isFinite(v) && v >= 0 ? v : undefined;
}
/** A tape's price: untouched keeps the stored one exactly (`keptPrice`, R13). */
const priceOf = (r: BandRow): number | null | undefined =>
  keptPrice(r.draft.price ?? '', (r.from ?? r.original)?.kind === 'tape' ? ((r.from ?? r.original) as { pricePerFoot: number | null }).pricePerFoot : undefined);

type Field = { key: string; label: string };
const BASE_FIELDS: Field[] = [{ key: 'thickness', label: 'Thickness' }, { key: 'lengthAllowance', label: 'Length allowance' }];
const KIND_FIELDS: Record<BandRow['kind'], Field[]> = {
  tape: [{ key: 'tapeWidth', label: 'Tape width' }], solid: [{ key: 'widthAllowance', label: 'Width allowance' }],
};
const storedNumber = (r: BandRow, key: string) => {
  const v = ((r.from ?? r.original) as unknown as Record<string, unknown> | null)?.[key];
  return typeof v === 'number' ? v : undefined;
};

/** The band type a row's draft describes, or null while any field is refused (the rule-level refusals are
 *  `bandRowRefusal`'s). */
export function fromDraft(r: BandRow): BandType | null {
  const num = (key: string) => lengthOf(r.draft[key], storedNumber(r, key));
  const name = cleanName((r.draft.name ?? '').trim());
  const thickness = num('thickness'), lengthAllowance = num('lengthAllowance');
  if (!name || thickness === undefined || lengthAllowance === undefined) return null;
  if (r.kind === 'tape') {
    const tapeWidth = num('tapeWidth'), pricePerFoot = priceOf(r);
    if (tapeWidth === undefined || tapeWidth <= 0 || pricePerFoot === undefined) return null;
    return { id: r.id, name, kind: 'tape', thickness, lengthAllowance, tapeWidth, pricePerFoot };
  }
  const widthAllowance = num('widthAllowance');
  if (widthAllowance === undefined || thickness <= 0) return null;
  return { id: r.id, name, kind: 'solid', thickness, lengthAllowance, material: r.draft.material ?? '', widthAllowance };
}

/** The live rows as band types (a row that does not parse keeps its original, or is left out when new). */
function listed(rows: readonly BandRow[], swap?: { id: string; type: BandType | null }): BandType[] {
  return live(rows).flatMap((r) => {
    const t = swap && r.id === swap.id ? swap.type : (fromDraft(r) ?? r.original);
    return t ? [t] : [];
  });
}

/** Keyed AFTER `cleanName`, as hardware (`keyOf`): the name stored is `cleanName(name)`, so `A›B` and `A>B` are ONE name
 *  (code review R13, P8: keyed on raw text, the two saved as two band types with one name). */
export const keyOf = (name: string) => cleanName(name.trim()).toLowerCase();
const nameKey = (r: BandRow) => keyOf(r.draft.name ?? '');
const nameTyped = (r: BandRow) => r.original === null || nameKey(r) !== keyOf(r.original.name);

/** Why this row cannot be saved, or null. Order (spec §5.2): the name, each number, a solid's thickness and material, a
 *  deletion in use, then the fault rule — an edit that ADDS a (side, kind) fault to a part using the type. */
export function bandRowRefusal(r: BandRow, rows: readonly BandRow[], ctx: BandCtx): string | null {
  const users = ctx.parts.filter((p) => p.bands.some((b) => b.type === r.id));
  if (r.deleted) {
    if (r.id === BUILT_IN_BAND_ID || users.length === 0) return null;
    return users.length === 1 ? 'Used by 1 part — change its bands first.' : `Used by ${users.length} parts — change their bands first.`;
  }
  const key = nameKey(r);
  if (!key) return 'Give the band type a name.';
  const other = live(rows).find((o) => o.id !== r.id && nameKey(o) === key);
  // A clash refuses only when one side's NAME was typed: the loader dedupes names exactly, so an imported `Tape` and
  // `tape` load side by side, and refusing them untouched would block every Save, prices included (the materials' rule).
  if (other && (nameTyped(r) || nameTyped(other))) return `Another band type is called "${other.draft.name!.trim()}".`;
  for (const f of [...BASE_FIELDS, ...KIND_FIELDS[r.kind]]) {
    const v = lengthOf(r.draft[f.key], storedNumber(r, f.key));
    if (v === undefined || (f.key === 'tapeWidth' && v <= 0)) return `${f.label} must be a length.`;
  }
  if (r.kind === 'tape' && priceOf(r) === undefined) return 'Price must be dollars or empty.';
  if (r.kind === 'solid') {
    if (lengthOf(r.draft.thickness, storedNumber(r, 'thickness')) === 0) return 'Solid edging needs a thickness.';
    if (!ctx.solids.has(r.draft.material ?? '')) return 'Edging comes from solid wood.';
  }
  // The fault rule: only a part using this type can change. Before: the list AS STORED (every row's original — a baseline
  // of other rows' drafts let two edits each hide the other's added fault); after: as planned, with this row's draft
  // (which `rows` may hold an older copy of).
  const drafted = fromDraft(r);
  if (r.original && drafted && users.length > 0) {
    const before = rows.flatMap((x) => (x.original ? [x.original] : []));
    const after = listed(rows, { id: r.id, type: drafted });
    for (const p of users) {
      const had = new Set(bandFaults(p, before).map((f) => `${f.side.across}:${f.side.from}:${f.kind}`));
      const added = bandFaults(p, after).find((f) => !had.has(`${f.side.across}:${f.side.from}:${f.kind}`));
      if (added) return `${p.name}: ${bandFaultText(added.kind)}.`;
    }
    // fu 781: the joint features that read a band type's THICKNESS (its strip, `bandRegions`): a mortise (`bandsMeet`), a miter
    // slot, a face slot and a key kerf (`slotMeets`' `bandsMeetSide`). The same edit rule, kind-level (a fault the part already
    // has is KEPT), the part unchanged and only the band types moved. Gated on the thickness changing (nothing else of a type
    // reaches them), so every other Save is judged exactly as before.
    if (drafted.thickness !== r.original.thickness) {
      for (const p of users) {
        const why = jointFaultAdded(p, before, after);
        if (why) return why;
      }
    }
  }
  return null;
}

/** The first joint feature of part `p` that band types `after` fault and `before` did not (fu 781), in words; or null. Mortises,
 *  then miter slots, face slots and key kerfs (the store's `slotRefusal` order). */
function jointFaultAdded(p: Board, before: readonly BandType[], after: readonly BandType[]): string | null {
  for (const [i, m] of mortisesOf(p).entries()) {
    if (addedMortiseFaults(p, p, m.id, before, after).length > 0) return edgingMeetsText(p.name, `mortise ${i + 1}`, 'mortise');
  }
  const slot = hasMiterSlots(p) ? addedMiterSlotFaults(p, p, before, after) : null;
  if (slot) {
    const biscuit = isBiscuitSlot(miterSlotsOf(p).find((s) => s.id === slot.id)!);
    return edgingMeetsText(p.name, biscuit ? 'biscuit slot' : 'spline slot', 'slot');
  }
  if (hasBiscuitSlots(p) && addedBiscuitSlotFaults(p, p, before, after)) return edgingMeetsText(p.name, 'biscuit slot', 'slot');
  if (hasMiterKeys(p) && addedMiterKeyFaults(p, p, before, after)) return edgingMeetsText(p.name, 'key kerf', 'kerf');
  return null;
}

/** The band types a Save writes: `{ refused }` for the first refusal; null when nothing changed (every live row equal
 *  to its original, none new, none deleted); else the whole list in row order, deleted rows out. */
export function planBandTypes(allRows: readonly BandRow[], original: readonly BandType[], ctx: BandCtx): BandType[] | null | { refused: string } {
  const rows = allRows.filter((r) => r.source !== 'library'); // library rows edit the library, never the project's list
  for (const r of rows) {
    const why = bandRowRefusal(r, rows, ctx);
    if (why) return { refused: why };
  }
  const next = live(rows).map((r) => fromDraft(r)!);
  const same = next.length === original.length && next.every((t, i) => sameBandType(t, original[i]!));
  return same ? null : next;
}

/** Whether one field's draft parses (the field's `aria-invalid`); the rule-level refusals are `bandRowRefusal`'s. */
export function bandFieldValid(r: BandRow, key: string): boolean {
  if (key === 'price') return priceOf(r) !== undefined;
  const v = lengthOf(r.draft[key], storedNumber(r, key));
  if (v === undefined) return false;
  if (key === 'tapeWidth') return v > 0;
  return !(key === 'thickness' && r.kind === 'solid' && v === 0);
}

/**
 * After a Save that reported a failed browser write the dialog stays open over a CHANGED project (App applies the project
 * edit first): each row takes the stored type with its id as its original, a deleted row the project no longer has leaves,
 * an unsaved new row the project now holds becomes a stored row. Drafts are kept.
 */
export function rebaseBandRows(rows: readonly BandRow[], types: readonly BandType[]): BandRow[] {
  return rows.flatMap((r): BandRow[] => {
    const t = types.find((x) => x.id === r.id);
    if (t) return [{ ...r, original: t }];
    return r.original === null ? [r] : [];
  });
}
