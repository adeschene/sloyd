import type { Board, Definition, HardwareType, HardwareUse, HoleRow, SloydDocument, StoredBoard } from './types';
import { NAME_SEPARATOR, PATH_SEPARATOR, definitionAt, isCovered, joinPath, parentPath, partAt, placementsOf, worldParts } from './tree';
import { resolveBoard, shapeMap } from './shapes';
import { flatDocument } from './tree';
import { biscuitJoints } from './splines';
import { BISCUIT_JOINTS_HOLDER, biscuitTypeName } from './biscuitText';
import { BISCUIT_SIZES } from './biscuitModel';
import { acrossPlace, rowsNote } from './biscuitRows';
import { acrossDim, biscuitSlotsOf } from './biscuitSlots';
import { miterSlotsOf, slotFace } from './miterSlots';
import { mortiseAcrossPlace, mortisesOf } from './mortises';
import type { BiscuitSize, DominoSize } from './types';
import { dominoOf, looseTenonJoints } from './looseTenons';
import { DOMINO_JOINTS_HOLDER } from './looseTenonText';
import { dowelPairings } from './dowelJoints';
import { DOWEL_JOINTS_HOLDER, dowelTypeName } from './dowelText';
import { camPairRows } from './camBolt';
import { CAM_LOCKS_HOLDER, CAM_TYPE_NAME } from './camJointText';
import { nextId } from './ids';
import { uniqueName } from './names';

/** What a hardware entry list is read from (hardware spec §3): a part by occurrence path, an assembly by instance path, or the project. */
export type HardwareTarget = { kind: 'part'; id: string } | { kind: 'assembly'; path: string } | { kind: 'project' };

/** One STORED holder's line for one type: `each` (typed + linked) of the type, carried `times` over (its placements);
 *  `fromHoles` is the linked share of `each` (hardware-from-holes spec §4.1). `rows` (fu 863): what a derived biscuit or Domino line
 *  says of its doubled joints (`rowsNote`); absent when none is doubled. */
export interface HardwareUseLine { holder: string; each: number; times: number; fromHoles: number; rows?: string }
export interface HardwareTotal { type: HardwareType; total: number; uses: readonly HardwareUseLine[] }

interface Holder { name: string; hardware: readonly HardwareUse[]; holes: readonly HoleRow[]; times: number }

/** A link's count (hardware-from-holes spec §4.1; invariant 55): `u.count` per hole × the row's hole count (fu 666: with `per`,
 *  per GROUP of `per` holes, the groups of the row rounded UP), read now, never stored;
 *  0 for a typed entry or a link whose row is missing. A faulted row still counts (it is still stored). THE one product. */
export function linkedCount(holes: readonly HoleRow[], u: HardwareUse): number {
  if (u.row === undefined) return 0;
  const row = holes.find((h) => h.id === u.row);
  return row ? u.count * Math.ceil(row.count / (u.per ?? 1)) : 0;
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
/** A derived size's joints (fu 863): its pairs in all, and each joint's (a recogniser entry's, by index) across places on its first
 *  part. Two straight parts meet at one place, so an entry is one joint. */
interface SizeJoints { n: number; joints: Map<number, number[]> }
function addPair<S>(out: Map<S, SizeJoints>, size: S, joint: number, place: number): void {
  const at = out.get(size) ?? { n: 0, joints: new Map<number, number[]>() };
  at.n += 1;
  at.joints.set(joint, [...(at.joints.get(joint) ?? []), place]);
  out.set(size, at);
}
/** The derived line of a size's pairs (inv 55): its count, and `rows` only when a joint is doubled (or, `most` 3, tripled: biscuits, fu 864). */
function derivedLine(holder: string, s: SizeJoints, most: 2 | 3 = 2): HardwareUseLine {
  const rows = rowsNote([...s.joints.values()], most);
  return { holder, each: s.n, times: 1, fromHoles: 0, ...(rows ? { rows } : {}) };
}

const biscuitCache = new WeakMap<SloydDocument, ReadonlyMap<BiscuitSize, SizeJoints>>();

/** The biscuit joints' pairs per size (biscuits spec §7; inv 55): ONE biscuit per PAIR of mating slots, miter and face pairs
 *  alike (butt biscuits spec §7), read now off the flat document (every copy, hidden parts included), never stored. THE gate:
 *  with no marked type this returns the empty map WITHOUT building the flat document or calling `biscuitJoints`. Memoised per
 *  document object. */
function biscuitPairs(doc: SloydDocument): ReadonlyMap<BiscuitSize, SizeJoints> {
  const hit = biscuitCache.get(doc);
  if (hit) return hit;
  const out = new Map<BiscuitSize, SizeJoints>();
  if (doc.hardwareTypes.some((t) => t.biscuit !== undefined)) {
    const flat = flatDocument(doc);
    biscuitJoints(flat).forEach((j, n) => {
      const b = flat.boards[j.a]!;
      for (const p of j.pairs) {
        if (p.kind === 'miter') {
          const s = miterSlotsOf(b).find((x) => x.id === p.sa)!;
          addPair(out, p.size, n, acrossPlace(s.inset, s.insetFrom, s.short, slotFace(b, s.end)!.V));
        } else {
          const s = biscuitSlotsOf(b).find((x) => x.id === p.sa)!;
          addPair(out, p.size, n, acrossPlace(s.inset, s.acrossFrom, s.short, b[acrossDim(s)]));
        }
      }
    });
  }
  biscuitCache.set(doc, out);
  return out;
}

const dominoCache = new WeakMap<SloydDocument, ReadonlyMap<DominoSize, SizeJoints>>();

/** The Domino joints' pairs per size (Dominos spec §7; inv 55 widened): ONE Domino per recognised loose pair `dominoOf` names (THE
 *  decision: both halves marked alike and confirmed), read now off the flat document (every copy, hidden parts included), never
 *  stored. THE gate: with no marked type this returns the empty map WITHOUT building the flat document or calling
 *  `looseTenonJoints`. Memoised per document object. */
function dominoPairs(doc: SloydDocument): ReadonlyMap<DominoSize, SizeJoints> {
  const hit = dominoCache.get(doc);
  if (hit) return hit;
  const out = new Map<DominoSize, SizeJoints>();
  if (doc.hardwareTypes.some((t) => t.domino !== undefined)) {
    const flat = flatDocument(doc);
    looseTenonJoints(flat).forEach((j, n) => {
      const b = flat.boards[j.a]!;
      j.pairs.forEach((p, k) => {
        const size = dominoOf(flat, j, k);
        if (size === null) return;
        const m = mortisesOf(b).find((x) => x.id === p.ma)!;
        addPair(out, size, n, mortiseAcrossPlace(b, m));
      });
    });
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

/** The cam fittings of one resolved part (fu 600, ruling R1): Σ of `camPairRows`' cam row counts, ONE set (cam + bolt) per drilled
 *  fitting, joined or not. Memoised on the `holes` array and the part's size (`camRowIds`' key: a `max`-anchored row resolves against
 *  the size); fewer than two rows is never a pair and is never memoised. */
const camMemo = new WeakMap<object, { length: number; width: number; thickness: number; n: number }>();
function camFittingsOf(b: Board): number {
  if (b.holes.length < 2) return 0;
  const hit = camMemo.get(b.holes);
  if (hit && hit.length === b.length && hit.width === b.width && hit.thickness === b.thickness) return hit.n;
  const n = camPairRows(b).reduce((s, p) => s + p.cam.count, 0);
  camMemo.set(b.holes, { length: b.length, width: b.width, thickness: b.thickness, n });
  return n;
}

/** Every STORED part, resolved (its Shape's holes), with its placements: the project's parts once, a definition's parts once per
 *  placement of the definition (`placementsOf`: every ancestor's copies; never placed, 0). Inv 55's counting walk; hidden-ness and
 *  `explode` are never read. */
function placedParts(doc: SloydDocument): { board: Board; times: number }[] {
  const shapes = shapeMap(doc);
  const placed = placementsOf(doc);
  const out: { board: Board; times: number }[] = [];
  const add = (boards: readonly StoredBoard[], times: number) => {
    for (const b of boards) {
      const r = resolveBoard(shapes, b);
      if (r) out.push({ board: r, times });
    }
  };
  add(doc.boards, 1);
  for (const d of doc.definitions) add(d.boards, placed.get(d.id) ?? 0);
  return out;
}

/** Whether any part (or Shape) STORES two or more hole rows: the cam count's cheap pre-gate (a pair needs two rows). */
const mayHaveCamPair = (doc: SloydDocument): boolean => {
  const two = (x: object) => 'holes' in x && ((x as Pick<Board, 'holes'>).holes ?? []).length >= 2;
  return doc.boards.some(two) || doc.definitions.some((d) => d.boards.some(two)) || doc.shapes.some(two);
};

const camCountCache = new WeakMap<SloydDocument, number>();

/** The cam fittings over every placement (fu 600, ruling R1; inv 55): ONE set per fitting of every recognised cam pair, joined or
 *  not, every copy and hidden parts included, never stored. Memoised per document object. Ungated: THE gate is the caller's (only a
 *  `cam`-marked type asks in `hardwareTotals`; `unmarkedCamNames` only with none marked). */
function camFittingsCount(doc: SloydDocument): number {
  const hit = camCountCache.get(doc);
  if (hit !== undefined) return hit;
  const n = mayHaveCamPair(doc) ? placedParts(doc).reduce((s, { board, times }) => s + (times > 0 ? times * camFittingsOf(board) : 0), 0) : 0;
  camCountCache.set(doc, n);
  return n;
}

/** A new cam pack (fu 600: the dowel precedent). */
const CAM_PACK = 100;

/** The marked cam type a cam-pair maker must add (fu 600, spec §7: `addCamJoint` and the Cam lock preset, in their SAME edit), or
 *  null when one is already marked. Named `Cam fittings` through `uniqueName`, pack 100, no price. */
export function newCamType(doc: SloydDocument): HardwareType | null {
  if (doc.hardwareTypes.some((t) => t.cam === true)) return null;
  return { id: nextId(), name: uniqueName(CAM_TYPE_NAME, doc.hardwareTypes), packSize: CAM_PACK, pricePerPack: null, cam: true };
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
    const biscuits = type.biscuit !== undefined ? biscuitPairs(doc).get(type.biscuit) : undefined;
    if (biscuits) uses.push(derivedLine(BISCUIT_JOINTS_HOLDER, biscuits, 3));
    // A marked Domino type's derived line (Dominos spec §7): one Domino per Domino pair.
    const dominos = type.domino !== undefined ? dominoPairs(doc).get(type.domino) : undefined;
    if (dominos) uses.push(derivedLine(DOMINO_JOINTS_HOLDER, dominos));
    // A marked dowel type's derived line (fu 677): one dowel per dowel pair of its diameter.
    const dowels = type.dowel !== undefined ? dowelPairs(doc).find((x) => sameDiameter(x.d, type.dowel!))?.n ?? 0 : 0;
    if (dowels > 0) uses.push({ holder: DOWEL_JOINTS_HOLDER, each: dowels, times: 1, fromHoles: 0 });
    // The marked cam type's derived line (fu 600, ruling R1): one set per drilled fitting, joined or not.
    // THE gate: only the marked type asks, so with none marked no part is walked and `camPairRows` is never called (pinned).
    const cams = type.cam === true ? camFittingsCount(doc) : 0;
    if (cams > 0) uses.push({ holder: CAM_LOCKS_HOLDER, each: cams, times: 1, fromHoles: 0 });
    const total = uses.reduce((s, l) => s + l.each * l.times, 0);
    if (total > 0) out.push({ type, total, uses });
  }
  const frozen = deepFreeze(out);
  cache.set(doc, frozen);
  return frozen;
}

/** A type's DRAWN holders (hardware balloons spec §2, fu 667): one placement per world occurrence, as world part ids. A PART that
 *  holds the type (its resolved `hardware`, every definition copy and Shape user alike; a link only while its row is on the part,
 *  as `hardwareTotals`) is one placement of its own id; an ASSEMBLY whose definition holds it is one placement per placed copy,
 *  holding every world part under that instance path (none: no placement). The project and the derived joint lines hold nothing
 *  drawn. Attribution only: nothing here counts (inv 55). Memoised per document object. */
export function hardwarePlacements(doc: SloydDocument): ReadonlyMap<string, readonly (readonly string[])[]> {
  const hit = placementCache.get(doc);
  if (hit) return hit;
  const out = new Map<string, string[][]>();
  const add = (type: string, ids: string[]) => {
    const list = out.get(type);
    if (list) list.push(ids);
    else out.set(type, [ids]);
  };
  const parts = worldParts(doc);
  for (const b of parts) {
    const types = new Set<string>();
    for (const u of b.hardware ?? []) if (u.row === undefined || (b.holes ?? []).some((r) => r.id === u.row)) types.add(u.type);
    for (const t of types) add(t, [b.id]);
  }
  const defs = new Map(doc.definitions.map((d) => [d.id, d]));
  const walk = (c: { instances: SloydDocument['instances'] }, path: string | null, onPath: Set<string>) => {
    for (const inst of c.instances) {
      const d = defs.get(inst.definition);
      if (!d || onPath.has(d.id)) continue;
      const p = joinPath(path, inst.id);
      if (d.hardware.length > 0) {
        const under = parts.filter((b) => b.id.startsWith(p + PATH_SEPARATOR)).map((b) => b.id);
        // An assembly holds no holes, so a use naming a row adds nothing (as `hardwareTotals`; load and `edit()` prune it).
        if (under.length > 0) for (const t of new Set(d.hardware.filter((u) => u.row === undefined).map((u) => u.type))) add(t, under);
      }
      walk(d, p, new Set([...onPath, d.id]));
    }
  };
  walk(doc, null, new Set());
  placementCache.set(doc, out);
  return out;
}
const placementCache = new WeakMap<SloydDocument, ReadonlyMap<string, readonly (readonly string[])[]>>();

/** The hardware keys (hardware balloons spec §1, fu 667): `H1…Hn` over the types `hardwareTotals` lists that have a DRAWN placement
 *  (`hardwarePlacements`), in its order. The ONE derivation the Plans table and the exploded view's balloons read, so they cannot
 *  disagree. Type id → key. Memoised per document object. */
export function hardwareKeys(doc: SloydDocument): ReadonlyMap<string, string> {
  const hit = keyCache.get(doc);
  if (hit) return hit;
  const placed = hardwarePlacements(doc);
  const out = new Map<string, string>();
  for (const t of hardwareTotals(doc)) if (placed.has(t.type.id)) out.set(t.type.id, `H${out.size + 1}`);
  keyCache.set(doc, out);
  return out;
}
const keyCache = new WeakMap<SloydDocument, ReadonlyMap<string, string>>();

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

/** Whether any STORED cam pair exists, joined or not (fu 600, as R17 for biscuits): on a part of the project or of any definition
 *  (placed or not), a Shape's through its users (holes are SHARED, inv 45). */
function hasCamPair(doc: SloydDocument): boolean {
  if (!mayHaveCamPair(doc)) return false;
  const shapes = shapeMap(doc);
  const has = (b: StoredBoard) => {
    const r = resolveBoard(shapes, b);
    return r !== null && camFittingsOf(r) > 0;
  };
  return doc.boards.some(has) || doc.definitions.some((d) => d.boards.some(has));
}

/** The number of PLACED holders using a type (a part placed twice counts twice; the project once), plus one for a marked biscuit
 *  type while ANY biscuit slot of its size is stored, joined or not (ruling R17: the delete refusal's gate is the slots, so a pair
 *  moved apart keeps its type and moving it back counts again; `hardwareTotals` still counts only the joined pairs), and likewise
 *  one for a marked Domino type while ANY mortise of its size is stored (Dominos spec §7), and one for a marked dowel type while
 *  any single, blind, headless hole row of its diameter is stored (fu 677), and one for the marked cam type while any cam pair is
 *  stored (fu 600). */
export function hardwareUsedBy(doc: SloydDocument, typeId: string): number {
  const stored = holdersOf(doc).reduce((s, h) => s + (h.hardware.some((u) => u.type === typeId) ? h.times : 0), 0);
  const type = doc.hardwareTypes.find((t) => t.id === typeId);
  const biscuit = type?.biscuit !== undefined && hasBiscuitSlotOf(doc, type.biscuit) ? 1 : 0;
  const domino = type?.domino !== undefined && hasDominoMortiseOf(doc, type.domino) ? 1 : 0;
  const dowel = type?.dowel !== undefined && hasDowelRowOf(doc, type.dowel) ? 1 : 0;
  const cam = type?.cam === true && hasCamPair(doc) ? 1 : 0;
  return stored + biscuit + domino + dowel + cam;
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

/**
 * The cam locks counted by NO marked type (fu 600, spec §7, Claude's call; inv 63): hand-drilled pairs, or a project saved before
 * schema 54. Named as a planner would name the type (`Cam fittings`, as `unmarkedBiscuitNames` names `#20 biscuits`), so a weight
 * total names what it could not weigh: never silent. A marked type, or no placed pair, → [].
 */
export function unmarkedCamNames(doc: SloydDocument): readonly string[] {
  return !doc.hardwareTypes.some((t) => t.cam === true) && camFittingsCount(doc) > 0 ? [CAM_TYPE_NAME] : NO_NAMES;
}
const NO_NAMES: readonly string[] = Object.freeze([]);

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

/** The cut list's where-used line (spec §4.1): `<holder>: <each>`, ` (N from holes)` when linked, ` (2 rows of 4)` for doubled joints (fu 863), ` × <times>` when placed more than once, joined by `; `. */
export function hardwareUseText(t: HardwareTotal): string {
  return t.uses.map((l) => `${l.holder}: ${l.each}${l.fromHoles > 0 ? ` (${l.fromHoles} from holes)` : ''}${l.rows ? ` (${l.rows})` : ''}${l.times > 1 ? ` × ${l.times}` : ''}`).join('; ');
}

/** fu 668 (wording settled by the copy review, fu 1010): where a hole-row link is changed, under a part's link lines in its
 *  Hardware section. */
export const HARDWARE_LINK_POINTER = "Change linked hardware in its hole row's Takes, under Holes.";

/** fu 668 / fu 1010: the delete refusal's tail for a type used through a hole-row link ("removed": the refusal asks for a removal). */
export const HARDWARE_LINK_REMOVAL = "a hole row's link is removed in that row's Takes, under Holes.";

/** The Properties link line (hardware-from-holes spec §4.3): `<Type> — <n> per hole × <holes> holes = <total> (row: <holeLine>)`,
 *  `hole` when the row's count is 1. The product comes from `linkedCount` (the ONE product, inv 55), `rowText` from `holeLine`. */
export function linkLineText(type: HardwareType, u: HardwareUse, row: HoleRow, rowText: string): string {
  const per = u.per === undefined ? 'hole' : `${u.per} holes`;
  const up = u.per !== undefined && row.count % u.per !== 0 ? ', rounded up' : '';
  return `${type.name} — ${u.count} per ${per} × ${row.count} ${row.count === 1 ? 'hole' : 'holes'} = ${linkedCount([row], u)}${up} (row: ${rowText})`;
}

/** The Holes panel's total (spec §4.4): `Takes 8 Screw, 2 Washer in all`, per type in the order given (the type name as typed).
 *  '' for an empty list. */
export function takesText(rows: readonly { type: HardwareType; total: number }[]): string {
  return rows.length === 0 ? '' : `Takes ${rows.map((r) => `${r.total} ${r.type.name}`).join(', ')} in all`;
}
