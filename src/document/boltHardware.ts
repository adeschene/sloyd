import type { HardwareType, HoleRow, SloydDocument } from './types';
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

/** The bolt length for a part `T` thick with counterbores `hd` (mouth) and `ed` (far side) deep. */
function boltLength(T: number, hd: number, ed: number, metric: boolean): number {
  const n = metric ? mm(6.5) : 17 / 64;
  const w = metric ? mm(1.6) : 1 / 16;
  const lmin = T - hd - ed + w + n;
  const lmax = T - hd;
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

/** The new types (0-3, bolt, nut, washer) and the three links for a Bolt and nut row; null unless the row is a headed through row
 *  with an exit counterbore. `faceDim` is the part's size along the row's face axis; `metric` picks the table. Per name (fu 1094):
 *  a project type that `reusable` finds (by name, ignoring case); else the `library` entry `libraryMatch` gives, whole; else a plain new type (pack 1, no price). `library` is VALIDATED. */
export function boltHardwarePlan(
  doc: SloydDocument, row: Omit<HoleRow, 'id'>, faceDim: number, metric: boolean, library: readonly HardwareType[] = [],
): { types: HardwareType[]; links: { type: string; count: 1 }[] } | null {
  if (row.depth !== 'through' || row.head !== 'counterbore' || row.headDepth === undefined) return null;
  if (row.exitHead !== 'counterbore' || row.exitHeadDepth === undefined) return null;
  const length = boltLength(faceDim, row.headDepth, row.exitHeadDepth, metric);
  const types: HardwareType[] = [];
  const links: { type: string; count: 1 }[] = [];
  for (const name of [boltTypeName(length, doc.units, metric), nutTypeName(metric), washerTypeName(metric)]) {
    const found = reusable(doc.hardwareTypes, name);
    if (found) { links.push({ type: found.id, count: 1 }); continue; }
    const all = [...doc.hardwareTypes, ...types];
    const unique = uniqueName(name, all);
    const t = libraryMatch(library, all, unique) ?? plain(unique);
    types.push(t);
    links.push({ type: t.id, count: 1 });
  }
  return { types, links };
}
