import type { Board, BoltDeclaration, BoltSize, HardwareType, HoleRow, SloydDocument } from './types';
import { mm } from './holes';
import { isCountedType, libraryMatch, nameKey } from './hardwareModel';
import { nextId } from './ids';
import { uniqueName } from './names';
import { boltTypeName, nutTypeName, washerTypeName } from './holeText';

/**
 * The hardware a "Bolt and nut" row brings (fu 1090, spec §3-§5): ONE pure planner, no store. The bolt's length is the LONGEST stock
 * length in `[Lmin, Lmax]` (`g = T - hd - ed`, `Lmin = g + w + n`, `Lmax = T - hd`); none in the window, the SHORTEST stock length
 * `>= Lmin` (it stands proud). Nothing counted is stored (inv 55): the links carry `count: 1` per hole.
 */
const TOL = 1e-9;

/** Imperial stock: 1/2" to 3" by 1/4", 3-1/2" to 6" by 1/2", then 7, 8, 9, 10, 12; past 12", whole inches. */
const IMPERIAL_STOCK: readonly number[] = [
  ...Array.from({ length: 11 }, (_, i) => (2 + i) / 4), // 1/2 .. 3
  ...Array.from({ length: 6 }, (_, i) => 3.5 + i * 0.5), // 3-1/2 .. 6
  6.5, 7, 8, 9, 10, 11, 12,
];
/** Metric stock, each built as `mm(k)` (exact-match discipline, as `exitDefault`): 10, 12, 16, 20, 25, 30..85 by 5, 90..200 by 10. */
const METRIC_STOCK_MM: readonly number[] = [
  10, 12, 16, 20, 25,
  ...Array.from({ length: 11 }, (_, i) => 30 + i * 5), // 30 .. 80
  85,
  ...Array.from({ length: 12 }, (_, i) => 90 + i * 10),
];

/** The fit window for a part `T` thick with counterbores `hd` (mouth) and `ed` (far side) deep: `Lmin` takes the washer and nut,
 *  `Lmax` keeps the bolt's end inside the far counterbore. */
function boltWindow(T: number, hd: number, ed: number, metric: boolean): { lmin: number; lmax: number } {
  const n = metric ? mm(6.5) : 17 / 64;
  const w = metric ? mm(1.6) : 1 / 16;
  return { lmin: T - hd - ed + w + n, lmax: T - hd };
}

/** The bolt length for a part `T` thick with counterbores `hd` (mouth) and `ed` (far side) deep. */
function boltLength(T: number, hd: number, ed: number, metric: boolean): number {
  const { lmin, lmax } = boltWindow(T, hd, ed, metric);
  const stock = metric ? METRIC_STOCK_MM.map(mm) : [...IMPERIAL_STOCK];
  // Past the table: the next whole inch (metric: the next 10 mm), offered up to the window's top and as the proud fallback.
  const step = metric ? mm(10) : 1;
  const top = stock[stock.length - 1]!;
  const last = Math.ceil(Math.max(lmax, lmin) / step + TOL) + 1;
  for (let k = Math.floor(top / step + TOL) + 1; k <= last; k++) stock.push(metric ? mm(k * 10) : k);
  const inWindow = stock.filter((s) => s >= lmin - TOL && s <= lmax + TOL);
  if (inWindow.length > 0) return inWindow[inWindow.length - 1]!;
  return stock.find((s) => s >= lmin - TOL)!;
}

/** A Bolt and nut row's two counterbore depths: a headed through row with an entry and an exit counterbore; else null (fu 1093:
 *  such a row's bolt cannot be judged). */
function boltDepths(row: Omit<HoleRow, 'id'>): { hd: number; ed: number } | null {
  if (row.depth !== 'through' || row.head !== 'counterbore' || row.headDepth === undefined) return null;
  if (row.exitHead !== 'counterbore' || row.exitHeadDepth === undefined) return null;
  return { hd: row.headDepth, ed: row.exitHeadDepth };
}

/** The bolt the preset would pick for `row` on a part `T` thick (its size on the row's face axis), in `size`'s table; null unless a
 *  bolt row (`boltDepths`). */
export function boltPick(row: Omit<HoleRow, 'id'>, T: number, size: BoltSize): number | null {
  const d = boltDepths(row);
  return d ? boltLength(T, d.hd, d.ed, size === 'M8') : null;
}

/** fu 1093 (spec §2), the ONE fit judgement of a declared bolt: `'short'` when it cannot take the washer and nut (`< Lmin`), `'long'`
 *  when it stands out past the far counterbore (`> Lmax`) AND is longer than the preset's own pick (an empty window's proud pick, or
 *  anything no longer than it, is not flagged); null when it fits, or when the row is not a bolt row. In the DECLARED size's table. */
export function boltFit(row: Omit<HoleRow, 'id'>, T: number, decl: BoltDeclaration): 'short' | 'long' | null {
  const d = boltDepths(row);
  if (!d) return null;
  const metric = decl.size === 'M8';
  const { lmin, lmax } = boltWindow(T, d.hd, d.ed, metric);
  if (decl.length < lmin - TOL) return 'short';
  if (decl.length > lmax + TOL && decl.length > boltLength(T, d.hd, d.ed, metric) + TOL) return 'long';
  return null;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The unmarked type a name finds: the exact name first, else the name ignoring case and surrounding spaces (`nameKey`: a type
 *  adopted from the library under its own case, fu 1094, or one the user typed), else `<name> (<n>)` (`uniqueName`'s form, what a
 *  first use made while a marked type held the exact name), so a second use does not mint another. Never a marked type. */
function reusable(types: readonly HardwareType[], name: string): HardwareType | undefined {
  const plainOnes = types.filter((t) => !isCountedType(t));
  const key = nameKey(name);
  const suffixed = new RegExp(`^${escapeRe(key)} \\(\\d+\\)$`);
  return plainOnes.find((t) => t.name === name) ?? plainOnes.find((t) => nameKey(t.name) === key)
    ?? plainOnes.find((t) => suffixed.test(nameKey(t.name)));
}

const BOLT_NAME = /^(?:5\/16"|m8) × .+ hex bolts(?: \(\d+\))?$/; // matched against `nameKey` (lower-case)

/** True for an UNMARKED type whose name (ignoring case) is one the Bolt and nut preset writes (its bolt, nut or washer, either unit system,
 *  also with a `uniqueName` ` (n)` suffix): the Hinge cup link's "no types" default does not count these (fu 1015 (d)). */
export function isBoltPresetType(t: HardwareType): boolean {
  if (isCountedType(t)) return false;
  const key = nameKey(t.name); // ignoring case (fu 1094: a library version keeps its own case)
  if (BOLT_NAME.test(key)) return true;
  return [false, true].some((m) => [nutTypeName(m), washerTypeName(m)].map(nameKey)
    .some((n) => key === n || new RegExp(`^${escapeRe(n)} \\(\\d+\\)$`).test(key)));
}

const plain = (name: string): HardwareType => ({ id: nextId(), name, packSize: 1, pricePerPack: null });

/** An existing project type that gains a bolt declaration in the same edit (fu 1093 §3: one the plan reuses by name, undeclared). */
interface BoltDeclare { id: string; bolt: BoltDeclaration }

const sameBolt = (a: BoltDeclaration, b: BoltDeclaration) => a.size === b.size && Math.abs(a.length - b.length) <= TOL;
/** `t` with `bolt` written after the markers, before `weight` (the loader's key order). */
function declared(t: HardwareType, bolt: BoltDeclaration): HardwareType {
  const { weight, ...rest } = t;
  return { ...rest, bolt, ...(weight !== undefined ? { weight } : {}) };
}

/** One planned type by name (fu 1094's order: reuse → the library entry → a plain new type). With `decl` (the bolt, fu 1093 §3), a
 *  type or entry declaring ANOTHER bolt is skipped (its declaration wins over its name), a reused undeclared type gains `decl`
 *  (`declare`), and a new or adopted one carries it (an adopted entry keeps its own when equal). */
function planNamed(
  project: readonly HardwareType[], minted: readonly HardwareType[], library: readonly HardwareType[], name: string, decl?: BoltDeclaration,
): { id: string; type?: HardwareType; declare?: BoltDeclare } {
  const fits = (t: HardwareType) => decl === undefined || t.bolt === undefined || sameBolt(t.bolt, decl);
  const found = reusable(project.filter(fits), name);
  if (found) return { id: found.id, ...(decl && found.bolt === undefined ? { declare: { id: found.id, bolt: decl } } : {}) };
  const all = [...project, ...minted];
  // Fu 1096: a library entry skipped for declaring another bolt still holds its name: the new type must not take it (Materials &
  // prices would show the library clash and refuse Add to library). Matched by name key, as the clash is.
  const skipped = library.filter((t) => !fits(t) && nameKey(t.name) === nameKey(name)).map((t) => ({ id: t.id, name }));
  const unique = uniqueName(name, [...all, ...skipped]);
  const lib = libraryMatch(library.filter(fits), all, unique);
  const base = lib ?? plain(unique);
  const t = decl && base.bolt === undefined ? declared(base, decl) : base;
  return { id: t.id, type: t };
}

/** `types` with each `declare` entry's type gaining its bolt declaration (fu 1093 §3); the rest as they are. */
export function withBoltDeclarations(types: readonly HardwareType[], declare: readonly BoltDeclare[]): HardwareType[] {
  if (declare.length === 0) return [...types];
  return types.map((t) => { const d = declare.find((x) => x.id === t.id); return d ? declared(t, d.bolt) : t; });
}

const sizeOf = (metric: boolean): BoltSize => (metric ? 'M8' : '5/16');

/** The new types (0-3, bolt, nut, washer), the three links and any declarations for a Bolt and nut row; null unless the row is a
 *  headed through row with an exit counterbore. `faceDim` is the part's size along the row's face axis; `metric` picks the table.
 *  Per name (`planNamed`, fu 1094): a project type `reusable` finds (by name, ignoring case); else the `library` entry `libraryMatch`
 *  gives, whole; else a plain new type (pack 1, no price). The BOLT carries `bolt: { size, length }` (fu 1093). `library` is VALIDATED. */
export function boltHardwarePlan(
  doc: SloydDocument, row: Omit<HoleRow, 'id'>, faceDim: number, metric: boolean, library: readonly HardwareType[] = [],
): { types: HardwareType[]; links: { type: string; count: 1 }[]; declare: BoltDeclare[] } | null {
  const size = sizeOf(metric);
  const length = boltPick(row, faceDim, size);
  if (length === null) return null;
  const types: HardwareType[] = [];
  const links: { type: string; count: 1 }[] = [];
  const declare: BoltDeclare[] = [];
  const planned: [string, BoltDeclaration | undefined][] = [
    [boltTypeName(length, doc.units, size), { size, length }], [nutTypeName(metric), undefined], [washerTypeName(metric), undefined],
  ];
  for (const [name, decl] of planned) {
    const p = planNamed(doc.hardwareTypes, types, library, name, decl);
    if (p.type) types.push(p.type);
    if (p.declare) declare.push(p.declare);
    links.push({ type: p.id, count: 1 });
  }
  return { types, links, declare };
}

/** fu 1093 (spec §4): the "Use X bolts" relink for `row` (on the resolved part `board`) linked to `staleTypeId`: the bolt the preset
 *  would pick now, in the stale type's declared size, planned as `boltHardwarePlan` plans its bolt. Null when the type declares no
 *  bolt, the row is not a bolt row, or the bolt still fits (`boltFit`). `to` is never the stale type (it declares another length). */
export function boltRelinkPlan(
  doc: SloydDocument, board: Board, rowId: string, staleTypeId: string, library: readonly HardwareType[] = [],
): { types: HardwareType[]; declare: BoltDeclare[]; to: string; pick: number } | null {
  const row = board.holes.find((r) => r.id === rowId);
  const stale = doc.hardwareTypes.find((t) => t.id === staleTypeId);
  if (!row || !stale?.bolt) return null;
  const T = board[row.face];
  if (boltFit(row, T, stale.bolt) === null) return null;
  const size = stale.bolt.size;
  const pick = boltPick(row, T, size)!;
  const p = planNamed(doc.hardwareTypes, [], library, boltTypeName(pick, doc.units, size), { size, length: pick });
  if (p.id === staleTypeId) return null;
  return { types: p.type ? [p.type] : [], declare: p.declare ? [p.declare] : [], to: p.id, pick };
}
