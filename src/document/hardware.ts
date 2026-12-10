import type { Board, Definition, HardwareType, HardwareUse, HoleRow, SloydDocument } from './types';
import { NAME_SEPARATOR, definitionAt, isCovered, joinPath, parentPath, partAt, placementsOf } from './tree';
import { resolveBoard, shapeMap } from './shapes';
import { flatDocument } from './tree';
import { biscuitJoints } from './splines';
import { BISCUIT_JOINTS_HOLDER, biscuitTypeName } from './biscuitText';
import { BISCUIT_SIZES } from './biscuitModel';
import type { BiscuitSize, DominoSize } from './types';
import { dominoOf, looseTenonJoints } from './looseTenons';
import { DOMINO_JOINTS_HOLDER } from './looseTenonText';
import { dowelPairings } from './dowelJoints';
import { DOWEL_JOINTS_HOLDER, dowelTypeName } from './dowelText';
import { nextId } from './ids';
import { uniqueName } from './names';

/** What a hardware entry list is read from (hardware spec §3): a part by occurrence path, an assembly by instance path, or the project. */
export type HardwareTarget = { kind: 'part'; id: string } | { kind: 'assembly'; path: string } | { kind: 'project' };

/** One STORED holder's line for one type: `each` (typed + linked) of the type, carried `times` over (its placements);
 *  `fromHoles` is the linked share of `each` (hardware-from-holes spec §4.1). */
export interface HardwareUseLine { holder: string; each: number; times: number; fromHoles: number }
export interface HardwareTotal { type: HardwareType; total: number; uses: readonly HardwareUseLine[] }

interface Holder { name: string; hardware: readonly HardwareUse[]; holes: readonly HoleRow[]; times: number }

/** A link's count (hardware-from-holes spec §4.1; invariant 55): `u.count` per hole × the row's hole count, read now, never stored;
 *  0 for a typed entry or a link whose row is missing. A faulted row still counts (it is still stored). THE one product. */
export function linkedCount(holes: readonly HoleRow[], u: HardwareUse): number {
  if (u.row === undefined) return 0;
  const row = holes.find((h) => h.id === u.row);
  return row ? u.count * row.count : 0;
}

/** One holder's count of each type for ONE copy, typed + linked (`linkedCount`, the one product; inv 55), per type in the
 *  list's order of first use (canonical: ascending type), a type that comes to 0 left out: the Hardware panel's per-copy
 *  note (final review I2). `holes` are the holder's own rows (none for an assembly or the project). */
export function holderEach(uses: readonly HardwareUse[], holes: readonly HoleRow[]): { type: string; each: number }[] {
  const each = new Map<string, number>();
  for (const u of uses) each.set(u.type, (each.get(u.type) ?? 0) + (u.row === undefined ? u.count : linkedCount(holes, u)));
  return [...each].filter(([, n]) => n > 0).map(([type, n]) => ({ type, each: n }));
}

function deepFreeze<T>(o: T): T {
  if (typeof o !== 'object' || o === null || Object.isFrozen(o)) return o;
  Object.freeze(o);
  for (const v of Object.values(o)) deepFreeze(v);
  return o;
}

/** Every STORED holder with hardware, in `worldParts` order (parts, then each instance depth first), then the project.
 *  Holder names are the FIRST occurrence's flat path name (spec §3, Amended builder check). One walk; hidden-ness and
 *  `explode` are view state and never read (inv 43). A definition never placed has `times` 0 and is dropped. */
function holdersOf(doc: SloydDocument): Holder[] {
  const placed = placementsOf(doc);
  const defs = new Map(doc.definitions.map((d) => [d.id, d]));
  const shapes = shapeMap(doc);
  const out: Holder[] = [];
  const seenParts = new Set<string>();
  const seenDefs = new Set<string>();
  const walk = (c: { boards: SloydDocument['boards']; instances: SloydDocument['instances'] }, cid: string | null, prefix: string, times: number, onPath: Set<string>) => {
    for (const b of c.boards) {
      const key = `${cid ?? ''}\u0000${b.id}`;
      if (seenParts.has(key)) continue;
      seenParts.add(key);
      const r = resolveBoard(shapes, b);
      const hardware = r?.hardware ?? [];
      if (hardware.length > 0 && times > 0) out.push({ name: prefix + b.name, hardware, holes: r?.holes ?? [], times });
    }
    for (const inst of c.instances) {
      const d: Definition | undefined = defs.get(inst.definition);
      if (!d || onPath.has(d.id)) continue;
      const name = prefix + inst.name;
      if (!seenDefs.has(d.id)) {
        seenDefs.add(d.id);
        const times = placed.get(d.id) ?? 0;
        if (d.hardware.length > 0 && times > 0) out.push({ name, hardware: d.hardware, holes: [], times });
      }
      walk(d, d.id, name + NAME_SEPARATOR, placed.get(d.id) ?? 0, new Set([...onPath, d.id]));
    }
  };
  walk(doc, null, '', 1, new Set());
  if (doc.hardware.length > 0) out.push({ name: 'Project', hardware: doc.hardware, holes: [], times: 1 });
  return out;
}

const cache = new WeakMap<SloydDocument, readonly HardwareTotal[]>();
const biscuitCache = new WeakMap<SloydDocument, ReadonlyMap<BiscuitSize, number>>();

/** The biscuit joints' pairs per size (biscuits spec §7; inv 55): ONE biscuit per PAIR of mating slots, miter and face pairs
 *  alike (butt biscuits spec §7), read now off the flat document (every copy, hidden parts included), never stored. THE gate:
 *  with no marked type this returns the empty map WITHOUT building the flat document or calling `biscuitJoints`. Memoised per
 *  document object. */
function biscuitPairs(doc: SloydDocument): ReadonlyMap<BiscuitSize, number> {
  const hit = biscuitCache.get(doc);
  if (hit) return hit;
  const out = new Map<BiscuitSize, number>();
  if (doc.hardwareTypes.some((t) => t.biscuit !== undefined)) {
    for (const j of biscuitJoints(flatDocument(doc))) for (const p of j.pairs) out.set(p.size, (out.get(p.size) ?? 0) + 1);
  }
  biscuitCache.set(doc, out);
  return out;
}

const dominoCache = new WeakMap<SloydDocument, ReadonlyMap<DominoSize, number>>();

/** The Domino joints' pairs per size (Dominos spec §7; inv 55 widened): ONE Domino per recognised loose pair `dominoOf` names (THE
 *  decision: both halves marked alike and confirmed), read now off the flat document (every copy, hidden parts included), never
 *  stored. THE gate: with no marked type this returns the empty map WITHOUT building the flat document or calling
 *  `looseTenonJoints`. Memoised per document object. */
function dominoPairs(doc: SloydDocument): ReadonlyMap<DominoSize, number> {
  const hit = dominoCache.get(doc);
  if (hit) return hit;
  const out = new Map<DominoSize, number>();
  if (doc.hardwareTypes.some((t) => t.domino !== undefined)) {
    const flat = flatDocument(doc);
    for (const j of looseTenonJoints(flat)) {
      for (let k = 0; k < j.pairs.length; k += 1) {
        const size = dominoOf(flat, j, k);
        if (size !== null) out.set(size, (out.get(size) ?? 0) + 1);
      }
    }
  }
  dominoCache.set(doc, out);
  return out;
}

const dowelCache = new WeakMap<SloydDocument, readonly { d: number; n: number }[]>();

/** Two dowel diameters are the same to 1e-9 (`isDowelPair`'s own tolerance; fu 677). */
const sameDiameter = (a: number, b: number) => Math.abs(a - b) <= 1e-9;

/** The dowel pairs per diameter (fu 677, dowel hardware spec §2; inv 55): ONE dowel per PAIR `dowelPairings` returns (never per
 *  joint: an apron with one dowel per end has pairs but no joint), read now off the flat document (every copy, hidden parts
 *  included), never stored; the pair's diameter is its `a` row's (the two agree to 1e-9). THE gate: with no marked dowel type this
 *  returns the empty list WITHOUT building the flat document or calling `dowelPairings`. Memoised per document object. */
function dowelPairs(doc: SloydDocument): readonly { d: number; n: number }[] {
  const hit = dowelCache.get(doc);
  if (hit) return hit;
  const out: { d: number; n: number }[] = [];
  if (doc.hardwareTypes.some((t) => t.dowel !== undefined)) {
    const flat = flatDocument(doc);
    for (const j of dowelPairings(flat)) {
      const rows = flat.boards[j.a]!.holes;
      for (const p of j.pairs) {
        const d = rows.find((r) => r.id === p.rowA)!.diameter;
        const at = out.find((x) => sameDiameter(x.d, d));
        if (at) at.n += 1;
        else out.push({ d, n: 1 });
      }
    }
  }
  dowelCache.set(doc, out);
  return out;
}

/** A new dowel pack (fu 677: the biscuit precedent, `biscuits.ts`' `PACK`). */
const DOWEL_PACK = 100;

/** The marked dowel type a planner that makes dowel pairs of diameter `d` must add (fu 677, dowel hardware spec §2: Add apron and
 *  Dowel the miters, in their SAME edit), or null when a type is already marked with `d` (to 1e-9). Named `<d> dowels` through
 *  `uniqueName`, pack 100, no price. */
export function newDowelType(doc: SloydDocument, d: number): HardwareType | null {
  if (doc.hardwareTypes.some((t) => t.dowel !== undefined && sameDiameter(t.dowel, d))) return null;
  return { id: nextId(), name: uniqueName(dowelTypeName(d, doc.units), doc.hardwareTypes), packSize: DOWEL_PACK, pricePerPack: null, dowel: d };
}

/** THE hardware counter (spec §3): per type, the total over placed parts, assemblies (once per placement) and the
 *  project, with one where-used line per stored holder. Memoised per document object, deep-frozen; types with no use
 *  are omitted, `doc.hardwareTypes` order. */
export function hardwareTotals(doc: SloydDocument): readonly HardwareTotal[] {
  const hit = cache.get(doc);
  if (hit) return hit;
  const holders = holdersOf(doc);
  const out: HardwareTotal[] = [];
  for (const type of doc.hardwareTypes) {
    const uses: HardwareUseLine[] = [];
    for (const h of holders) {
      let each = 0, fromHoles = 0, any = false;
      for (const u of h.hardware) {
        if (u.type !== type.id) continue;
        // A link whose row is not on the holder adds nothing and prints no `<holder>: 0` line (fu 671; unreachable past
        // load and `edit()`, which prune it).
        if (u.row !== undefined && !h.holes.some((r) => r.id === u.row)) continue;
        any = true;
        const linked = linkedCount(h.holes, u);
        fromHoles += linked;
        each += u.row === undefined ? u.count : linked;
      }
      if (any) uses.push({ holder: h.name, each, times: h.times, fromHoles });
    }
    // A marked type's derived line, after its stored-holder lines (biscuits spec §7): one biscuit per joint pair.
    const biscuits = type.biscuit !== undefined ? biscuitPairs(doc).get(type.biscuit) ?? 0 : 0;
    if (biscuits > 0) uses.push({ holder: BISCUIT_JOINTS_HOLDER, each: biscuits, times: 1, fromHoles: 0 });
    // A marked Domino type's derived line (Dominos spec §7): one Domino per Domino pair.
    const dominos = type.domino !== undefined ? dominoPairs(doc).get(type.domino) ?? 0 : 0;
    if (dominos > 0) uses.push({ holder: DOMINO_JOINTS_HOLDER, each: dominos, times: 1, fromHoles: 0 });
    // A marked dowel type's derived line (fu 677): one dowel per dowel pair of its diameter.
    const dowels = type.dowel !== undefined ? dowelPairs(doc).find((x) => sameDiameter(x.d, type.dowel!))?.n ?? 0 : 0;
    if (dowels > 0) uses.push({ holder: DOWEL_JOINTS_HOLDER, each: dowels, times: 1, fromHoles: 0 });
    const total = uses.reduce((s, l) => s + l.each * l.times, 0);
    if (total > 0) out.push({ type, total, uses });
  }
  const frozen = deepFreeze(out);
  cache.set(doc, frozen);
  return frozen;
}

/** Whether any STORED biscuit slot of `size` exists, a miter biscuit slot or a FACE slot (butt biscuits spec §7), joined or not
 *  (ruling R17): on a part of the project or of any definition (placed or not), or on a Shape (slots are SHARED, inv 45: a shaped
 *  part stores none). */
function hasBiscuitSlotOf(doc: SloydDocument, size: BiscuitSize): boolean {
  const has = (x: object) => ('miterSlots' in x && ((x as Pick<Board, 'miterSlots'>).miterSlots ?? []).some((sl) => sl.biscuit === size))
    || ('biscuitSlots' in x && ((x as Pick<Board, 'biscuitSlots'>).biscuitSlots ?? []).some((sl) => sl.biscuit === size));
  return doc.boards.some(has) || doc.definitions.some((d) => d.boards.some(has)) || doc.shapes.some(has);
}

/** Whether any STORED mortise of Domino `size` exists, paired or not (Dominos spec §7): on a part of the project or of any
 *  definition (placed or not), or on a Shape (mortises are SHARED, inv 45: a shaped part stores none). Reads the mark only. */
function hasDominoMortiseOf(doc: SloydDocument, size: DominoSize): boolean {
  const has = (x: object) => 'mortises' in x && ((x as Pick<Board, 'mortises'>).mortises ?? []).some((m) => m.domino === size);
  return doc.boards.some(has) || doc.definitions.some((d) => d.boards.some(has)) || doc.shapes.some(has);
}

/** Whether any STORED single, blind, headless hole row of diameter `d` (to 1e-9) exists, paired or not (fu 677, as R17 for
 *  biscuits): on a part of the project or of any definition, or on a Shape (holes are SHARED, inv 45). */
function hasDowelRowOf(doc: SloydDocument, d: number): boolean {
  const has = (x: object) => 'holes' in x && ((x as Pick<Board, 'holes'>).holes ?? [])
    .some((r) => r.count === 1 && r.depth !== 'through' && r.head === undefined && sameDiameter(r.diameter, d));
  return doc.boards.some(has) || doc.definitions.some((x) => x.boards.some(has)) || doc.shapes.some(has);
}

/** The number of PLACED holders using a type (a part placed twice counts twice; the project once), plus one for a marked biscuit
 *  type while ANY biscuit slot of its size is stored, joined or not (ruling R17: the delete refusal's gate is the slots, so a pair
 *  moved apart keeps its type and moving it back counts again; `hardwareTotals` still counts only the joined pairs), and likewise
 *  one for a marked Domino type while ANY mortise of its size is stored (Dominos spec §7), and one for a marked dowel type while
 *  any single, blind, headless hole row of its diameter is stored (fu 677). */
export function hardwareUsedBy(doc: SloydDocument, typeId: string): number {
  const stored = holdersOf(doc).reduce((s, h) => s + (h.hardware.some((u) => u.type === typeId) ? h.times : 0), 0);
  const type = doc.hardwareTypes.find((t) => t.id === typeId);
  const biscuit = type?.biscuit !== undefined && hasBiscuitSlotOf(doc, type.biscuit) ? 1 : 0;
  const domino = type?.domino !== undefined && hasDominoMortiseOf(doc, type.domino) ? 1 : 0;
  const dowel = type?.dowel !== undefined && hasDowelRowOf(doc, type.dowel) ? 1 : 0;
  return stored + biscuit + domino + dowel;
}

/** The number of PLACED holders whose entry for a type is a hole-row LINK (`row`), counted as `hardwareUsedBy` counts holders
 *  (fu 668): the delete refusal adds where a link is removed (`HARDWARE_LINK_POINTER`). Typed entries and the derived biscuit,
 *  Domino and dowel uses are not links. */
export function hardwareLinkedBy(doc: SloydDocument, typeId: string): number {
  return holdersOf(doc).reduce((s, h) => s + (h.hardware.some((u) => u.type === typeId && u.row !== undefined) ? h.times : 0), 0);
}

/** How many times a target is placed: 1 for the project; a part's container's placements, an assembly's definition's. */
export function holderPlacements(doc: SloydDocument, target: HardwareTarget): number {
  if (target.kind === 'project') return 1;
  const def = target.kind === 'assembly' ? definitionAt(doc, target.path) : parentPath(target.id) === null ? null : definitionAt(doc, parentPath(target.id)!);
  if (!def) return target.kind === 'part' && parentPath(target.id) === null ? 1 : 0;
  return placementsOf(doc).get(def.id) ?? 0;
}

/**
 * The hardware a SELECTION carries (hardware weight spec §4, fu 522; inv 55: counted here only): per type, the stored entries of the
 * selected holders, each OCCURRENCE once — a part covered by `selected` (its own path or an ancestor assembly's, `isCovered`) adds
 * its typed and hole-linked counts (`holderEach`, the one product), and a covered assembly occurrence adds its definition's own
 * entries; an assembly nested twice inside a selected one counts twice, as `hardwareTotals` counts placements. The DERIVED joint
 * lines (biscuits, Dominos, dowels) belong to the project, never to a selection (a biscuit belongs to a pair, not a part). Types
 * with no count are left out; `doc.hardwareTypes` order. Read off the STORED document (definitions and Shapes intact).
 */
export function selectionHardware(doc: SloydDocument, selected: ReadonlySet<string>): { type: HardwareType; count: number }[] {
  if (selected.size === 0) return [];
  const defs = new Map(doc.definitions.map((d) => [d.id, d]));
  const shapes = shapeMap(doc);
  const counts = new Map<string, number>();
  const add = (uses: readonly HardwareUse[], holes: readonly HoleRow[]) => {
    for (const { type, each } of holderEach(uses, holes)) counts.set(type, (counts.get(type) ?? 0) + each);
  };
  const walk = (c: { boards: SloydDocument['boards']; instances: SloydDocument['instances'] }, path: string | null, onPath: Set<string>) => {
    for (const b of c.boards) {
      if (!isCovered(joinPath(path, b.id), selected)) continue;
      const r = resolveBoard(shapes, b);
      if (r) add(r.hardware, r.holes);
    }
    for (const inst of c.instances) {
      const d = defs.get(inst.definition);
      if (!d || onPath.has(d.id)) continue;
      const p = joinPath(path, inst.id);
      if (isCovered(p, selected)) add(d.hardware, []);
      walk(d, p, new Set([...onPath, d.id]));
    }
  };
  walk(doc, null, new Set());
  return doc.hardwareTypes.flatMap((type) => ((counts.get(type.id) ?? 0) > 0 ? [{ type, count: counts.get(type.id)! }] : []));
}

const unmarkedCache = new WeakMap<SloydDocument, readonly string[]>();

/**
 * The biscuit sizes that make joint PAIRS with NO marked type (hardware weight spec §5, fu 835): hand-made slots; the planners always
 * add one. Named as a planner would name the type (`#20 biscuits`), `BISCUIT_SIZES` order, so a weight total names what it could not
 * weigh: never silent. THE gate: no stored biscuit slot of an unmarked size → [] without building the flat document or calling
 * `biscuitJoints`. Memoised per document object.
 */
export function unmarkedBiscuitNames(doc: SloydDocument): readonly string[] {
  const hit = unmarkedCache.get(doc);
  if (hit) return hit;
  const unmarked = BISCUIT_SIZES.filter((z) => !doc.hardwareTypes.some((t) => t.biscuit === z) && hasBiscuitSlotOf(doc, z));
  let out: string[] = [];
  if (unmarked.length > 0) {
    const sizes = new Set(biscuitJoints(flatDocument(doc)).flatMap((j) => j.pairs.map((p) => p.size)));
    out = unmarked.filter((z) => sizes.has(z)).map(biscuitTypeName);
  }
  unmarkedCache.set(doc, out);
  return out;
}

const NO_HARDWARE: readonly HardwareUse[] = Object.freeze([]);

/** The stored entry list of a target (a shaped part's from its Shape). Always a STORED array (or the frozen empty one),
 *  never a copy: it is read by store selectors, which must return a stable value (inv 43). */
export function holderHardware(doc: SloydDocument, target: HardwareTarget): readonly HardwareUse[] {
  if (target.kind === 'project') return doc.hardware;
  if (target.kind === 'assembly') return definitionAt(doc, target.path)?.hardware ?? NO_HARDWARE;
  const p = partAt(doc, target.id);
  if (!p) return NO_HARDWARE;
  if ('shape' in p && p.shape !== undefined) return doc.shapes.find((sh) => sh.id === p.shape)?.hardware ?? NO_HARDWARE;
  return (p as { hardware?: readonly HardwareUse[] }).hardware ?? NO_HARDWARE;
}

/** The cut list's where-used line (spec §4.1): `<holder>: <each>`, ` (N from holes)` when linked, ` × <times>` when placed more than once, joined by `; `. */
export function hardwareUseText(t: HardwareTotal): string {
  return t.uses.map((l) => `${l.holder}: ${l.each}${l.fromHoles > 0 ? ` (${l.fromHoles} from holes)` : ''}${l.times > 1 ? ` × ${l.times}` : ''}`).join('; ');
}

/** fu 668 (wording settled by the copy review, fu 1010): where a hole-row link is changed, under a part's link lines in its
 *  Hardware section. */
export const HARDWARE_LINK_POINTER = "Change linked hardware in its hole row's Takes, under Holes.";

/** fu 668 / fu 1010: the delete refusal's tail for a type used through a hole-row link ("removed": the refusal asks for a removal). */
export const HARDWARE_LINK_REMOVAL = "a hole row's link is removed in that row's Takes, under Holes.";

/** The Properties link line (hardware-from-holes spec §4.3): `<Type> — <n> per hole × <holes> holes = <total> (row: <holeLine>)`,
 *  `hole` when the row's count is 1. The product comes from `linkedCount` (the ONE product, inv 55), `rowText` from `holeLine`. */
export function linkLineText(type: HardwareType, u: HardwareUse, row: HoleRow, rowText: string): string {
  return `${type.name} — ${u.count} per hole × ${row.count} ${row.count === 1 ? 'hole' : 'holes'} = ${linkedCount([row], u)} (row: ${rowText})`;
}

/** The Holes panel's total (spec §4.4): `Takes 8 Screw, 2 Washer in all`, per type in the order given (the type name as typed).
 *  '' for an empty list. */
export function takesText(rows: readonly { type: HardwareType; total: number }[]): string {
  return rows.length === 0 ? '' : `Takes ${rows.map((r) => `${r.total} ${r.type.name}`).join(', ')} in all`;
}
