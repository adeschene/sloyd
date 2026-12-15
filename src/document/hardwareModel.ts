import { cleanName } from './names';
import type { HardwareType, HardwareUse, SloydDocument } from './types';

/** The most of one type a single holder may carry (hardware spec §2.2); a merge past it is refused (Amended P1). */
export const HARDWARE_COUNT_MAX = 999;
/** The largest pack size a type may state (hardware spec §2.1). */
export const PACK_SIZE_MAX = 10000;

/** Every field of a `HardwareUse`, exact (inv 40): a new field fails tsc until it is listed here. */
export const HARDWARE_FIELDS = { type: true, count: true, row: true, per: true } as const satisfies Record<keyof HardwareUse, true>;
const HARDWARE_KEYS = Object.keys(HARDWARE_FIELDS) as (keyof HardwareUse)[];

export const copyHardwareUse = (u: HardwareUse): HardwareUse => ({ type: u.type, count: u.count, ...(u.row !== undefined ? { row: u.row } : {}), ...(u.per !== undefined ? { per: u.per } : {}) });

/** Equal in order, every `HARDWARE_FIELDS` key exact. */
export function sameHardware(a: readonly HardwareUse[], b: readonly HardwareUse[]): boolean {
  return a.length === b.length && a.every((x, i) => HARDWARE_KEYS.every((k) => x[k] === b[i]![k]));
}

/** One entry per (type, row) (the first wins), sorted by `type`, a type's typed entry first, then its links by `row`. */
export function canonicalHardware(uses: readonly HardwareUse[]): HardwareUse[] {
  const seen = new Set<string>();
  const kept = uses.filter((u) => { const k = `${u.type}\u0000${u.row === undefined ? 'T' : 'L' + u.row}`; if (seen.has(k)) return false; seen.add(k); return true; }).map(copyHardwareUse);
  const cmp = (p: string, q: string) => (p < q ? -1 : p > q ? 1 : 0);
  return kept.sort((p, q) => cmp(p.type, q.type) || (p.row === undefined ? (q.row === undefined ? 0 : -1) : q.row === undefined ? 1 : cmp(p.row, q.row)));
}

/** The TYPED entry of `type` set to `count` (null removes it); links and the rest kept; canonical. */
export function withHardwareUse(uses: readonly HardwareUse[], type: string, count: number | null): HardwareUse[] {
  const rest = uses.filter((u) => u.type !== type || u.row !== undefined);
  return canonicalHardware(count === null ? rest : [...rest, { type, count }]);
}

/** The link of `type` to hole row `row` set to `count` per hole, or per group of `per` holes (fu 666) (null removes it); the rest
 *  kept; canonical. `per` omitted KEEPS the existing link's `per`; `per` 1 (or less) removes it; never stored as 1 or `undefined`. */
export function withHardwareLink(uses: readonly HardwareUse[], type: string, row: string, count: number | null, per?: number): HardwareUse[] {
  const rest = uses.filter((u) => u.type !== type || u.row !== row);
  const keep = per === undefined ? uses.find((u) => u.type === type && u.row === row)?.per : per;
  return canonicalHardware(count === null ? rest : [...rest, { type, count, row, ...(keep !== undefined && keep > 1 ? { per: keep } : {}) }]);
}

/** Counts added per type, canonical; null when any sum passes `HARDWARE_COUNT_MAX` (Amended P1: Ungroup refuses). A container
 *  holds no link (a link names a hole row of a part), so one here is a bug: it throws. */
export function mergeHardware(a: readonly HardwareUse[], b: readonly HardwareUse[]): HardwareUse[] | null {
  const sums = new Map<string, number>();
  for (const u of [...a, ...b]) {
    if (u.row !== undefined) throw new Error('mergeHardware: a linked entry on a container');
    sums.set(u.type, (sums.get(u.type) ?? 0) + u.count);
  }
  const out: HardwareUse[] = [];
  for (const [type, count] of sums) {
    if (count > HARDWARE_COUNT_MAX) return null;
    out.push({ type, count });
  }
  return canonicalHardware(out);
}

/** A holder with its dangling links (naming a row it lacks) dropped: the SAME object when none dangles. Skips what has no
 *  `holes` and `hardware` (a shaped stored part holds neither; its Shape does), and a list with no link (final review M5:
 *  nothing to prune, so no Set is built; this runs on every `edit()`). */
function prunedHolder<T>(h: T): T {
  const o = h as { holes?: { id: string }[]; hardware?: HardwareUse[] };
  if (!o.holes || !o.hardware || !o.hardware.some((u) => u.row !== undefined)) return h;
  const ids = new Set(o.holes.map((r) => r.id));
  const kept = o.hardware.filter((u) => u.row === undefined || ids.has(u.row));
  return kept.length === o.hardware.length ? h : { ...h, hardware: kept };
}

function prunedList<T>(list: readonly T[]): readonly T[] {
  const next = list.map(prunedHolder);
  return next.every((x, i) => x === list[i]) ? list : next;
}

/** `doc` with every dangling hardware link dropped (boards, Shapes, definition boards): the SAME object when none dangles. */
export function pruneHardwareLinks<T extends SloydDocument>(doc: T): T {
  const boards = prunedList(doc.boards);
  const shapes = prunedList(doc.shapes);
  const defs = doc.definitions.map((d) => { const bs = prunedList(d.boards); return bs === d.boards ? d : { ...d, boards: bs as typeof d.boards }; });
  const defsSame = defs.every((d, i) => d === doc.definitions[i]);
  if (boards === doc.boards && shapes === doc.shapes && defsSame) return doc;
  return { ...doc, boards: boards as T['boards'], shapes: shapes as T['shapes'], definitions: defsSame ? doc.definitions : defs };
}

/** The Add-type menu's presets (hardware spec §5.2): name and pack size, price null. */
export const HARDWARE_PRESETS: readonly { name: string; packSize: number }[] = [
  { name: 'Hinge', packSize: 1 },
  { name: 'Drawer slides (pair)', packSize: 1 },
  { name: 'Pull', packSize: 1 },
  { name: 'Knob', packSize: 1 },
  { name: 'Screw', packSize: 100 },
  { name: 'Shelf pin', packSize: 20 },
  { name: 'Dowel', packSize: 50 },
  { name: 'Other', packSize: 1 },
];

/** Whether a type is COUNTED by the program (a biscuit, Domino, dowel or cam marker; inv 55), never one a user links by hand
 *  (fu 1015 (a), (d)): the hole pickers (a row's Takes, the Hinge cup link) offer and default over the OTHER types only. A link
 *  already stored to one is still shown, never dropped. */
export function isCountedType(t: HardwareType): boolean {
  return t.biscuit !== undefined || t.domino !== undefined || t.dowel !== undefined || t.cam === true;
}

/** Whether two types carry the SAME one marker (fu 1032): an equal `biscuit`, an equal `domino`, dowels within 1e-9, or both `cam`.
 *  False for an unmarked type. The ONE marker-matching rule of the remembered joint-hardware prices; read through `rememberedFor`, and by the Materials dialog's
 *  joint-price plan (`planJointHardware`), which removes an entry by marker. */
export function sameMarker(a: HardwareType, b: HardwareType): boolean {
  if (a.biscuit !== undefined) return a.biscuit === b.biscuit;
  if (a.domino !== undefined) return a.domino === b.domino;
  if (a.dowel !== undefined) return b.dowel !== undefined && Math.abs(a.dowel - b.dowel) <= 1e-9;
  return a.cam === true && b.cam === true;
}

/** Whether two marked types carry the same remembered NUMBERS (fu 1032): pack size, price and, for a biscuit or cam type, weight; never the
 *  name or id. The ONE rule behind both a joint-price write (`planJointHardware`) and its retry after a failed Save (`rebaseHardwareRows`). */
export function sameRememberedNumbers(a: HardwareType, b: HardwareType): boolean {
  return a.packSize === b.packSize && a.pricePerPack === b.pricePerPack && ((a.biscuit === undefined && a.cam !== true) || a.weight === b.weight);
}

/** The first entry of `list` carrying `t`'s marker (`sameMarker`), or undefined. */
export function rememberedFor(t: HardwareType, list: readonly HardwareType[]): HardwareType | undefined {
  return list.find((x) => sameMarker(t, x));
}

/** `next` with each NEW, marked, unpriced hardware type given the remembered price (fu 1032): the matching entry's pack size and
 *  price, plus its weight for a biscuit or cam type (a Domino's or dowel's is never weighed). Name and id are kept. The SAME `next` when
 *  nothing qualifies. Inv 55's prohibitions are about counts; a remembered price is not a count. */
export function withRememberedHardware(prev: SloydDocument, next: SloydDocument, remembered: readonly HardwareType[]): SloydDocument {
  if (next.hardwareTypes === prev.hardwareTypes || remembered.length === 0) return next;
  const known = new Set(prev.hardwareTypes.map((t) => t.id));
  let changed = false;
  const types = next.hardwareTypes.map((t) => {
    if (!isCountedType(t) || known.has(t.id) || t.pricePerPack !== null) return t;
    const e = rememberedFor(t, remembered);
    if (e === undefined) return t;
    changed = true;
    const filled: HardwareType = { ...t, packSize: e.packSize, pricePerPack: e.pricePerPack };
    if ((t.biscuit !== undefined || t.cam === true) && e.weight !== undefined) filled.weight = e.weight;
    return filled;
  });
  return changed ? { ...next, hardwareTypes: types } : next;
}

export function sameHardwareType(a: HardwareType, b: HardwareType): boolean {
  return a.id === b.id && a.name === b.name && a.packSize === b.packSize && a.pricePerPack === b.pricePerPack && a.biscuit === b.biscuit && a.domino === b.domino && a.dowel === b.dowel && a.cam === b.cam && a.weight === b.weight
    && a.bolt?.size === b.bolt?.size && a.bolt?.length === b.bolt?.length; // fu 1093: the bolt declaration
}

/** `doc` with its hardware types replaced by `next`: the SAME object when `next` is undefined or equal type by type
 *  (edit()'s no-op test, inv 4). */
export function withHardwareTypes<T extends { hardwareTypes: HardwareType[] }>(doc: T, next: readonly HardwareType[] | undefined): T {
  if (next === undefined) return doc;
  if (next.length === doc.hardwareTypes.length && next.every((t, i) => sameHardwareType(t, doc.hardwareTypes[i]!))) return doc;
  return { ...doc, hardwareTypes: [...next] };
}

/** A hardware type name's key: cleaned, trimmed, lower-case (the library's and the presets' one name match). */
export const nameKey = (name: string): string => cleanName(name.trim()).toLowerCase();

/** Fu 1094: the library entry a preset's NEW type named `name` becomes, whole (id, name, pack, price, weight), as a "From your
 *  library" pick adopts it: an unmarked entry whose name key (cleaned, trimmed, lower-case) is `name`'s, unless the project holds
 *  its id or a type of that name key (`adoptedType`'s refusal). null = none; the preset then makes its own type. The caller passes
 *  a VALIDATED library (`validateHardwareLibrary`). */
export function libraryMatch(library: readonly HardwareType[], project: readonly HardwareType[], name: string): HardwareType | null {
  const key = nameKey(name);
  const lib = library.find((t) => !isCountedType(t) && nameKey(t.name) === key);
  if (!lib || project.some((t) => t.id === lib.id || nameKey(t.name) === key)) return null;
  return lib;
}

/** The library types an Add menu may offer (hardware library spec §3): those whose id is not a project type's and whose
 *  name (cleaned, trimmed, lower-case) is not a project type's. Library order. */
export function libraryPicks(project: readonly HardwareType[], library: readonly HardwareType[]): HardwareType[] {
  const ids = new Set(project.map((t) => t.id));
  const names = new Set(project.map((t) => nameKey(t.name)));
  return library.filter((t) => !ids.has(t.id) && !names.has(nameKey(t.name)));
}
