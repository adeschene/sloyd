import { offAxisWords } from './offAxisText';
import type { BiscuitSize, Board, CutFrom, FlatDocument, MiterSlot, Region, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { endMiterOf, keptHalfSpace, miterFields, miterLongSide } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import {
  biscuitLens, hasMiterSlots, isThroughSlot, lensVolume, miterSlotsOf, mirrorMiterSlots, slotFace, slotMiter, slotPrism, stoppedRun, throughShear, withMiterSlots, type SlotFace,
} from './miterSlots';
import { biscuitSlotsOf, faceBiscuitLens, faceSlotFace, faceSlotPrism, hasBiscuitSlots } from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { isBiscuitSlot } from './biscuitModel';
import { splineAlreadyBiscuited } from './biscuitText';
import { splineKeysInTheWay } from './keyText';
import { kerfInWay, kerfStop, leastBeside } from './keySlots';
import { miterSlotFaults } from './miterSlotFaults';
import { slotPieces } from './slotSolids';
import type { MiterSlotFault } from './miterSlots';
import type { ConvexPiece } from './hulls';
import { hasEnteringBore, stockChecks } from './holeFaults';
import { toWorld } from './snapPoints';
import { partBounds } from './worldBounds';
import { TOUCH } from './checkTolerances';
import { leans } from './lean';
import { nextId } from './ids';
import { mirrorDim } from './frames';
import { flatDocument, instanceAt, parentPath, partAt, sideAt, worldParts } from './tree';
import { storageKey, writeBackParts } from './treeEdit';
import { catalogOf } from './materials';
import {
  SPLINE_COUNT, SPLINE_MATERIAL_UNKNOWN, SPLINE_NO_CORNER, SPLINE_SIZE_POSITIVE, splineAlready, splineAlreadyDowelled, splineCompound, splineDifferentWays, splineFault,
  splineCutInTheWay, splineLeaning, splineLinkedDisagree, splineLinkSplit, splineMeetsAt, splineOffset, splineOutsideDefinition,
  splineRatios, splineThroughLengths, splineThroughMeets, splineThroughShaped, splineTooShort, splineTwoParts, type ThroughMeetsKind,
  splineAcrossFrame, splineAcrossOut, splineAcrossWall,
  SPLINE_ROWS_ACROSS, splineRowsTooThin,
} from './splineText';
import { rowConsts, rowDistance, webBound } from './biscuitRows';
import { add, dot, scale, sub } from './vec';
import { EPS } from './tolerance';

/**
 * The SPLINE JOINT (splined miters spec §6; invs 38, 39 (d)): THE recogniser, in the WORLD (`worldParts` entries, so the two
 * parts may sit in different assemblies or under mirrors). Nothing about the joint is stored: it is read off two parts' miter
 * slots every time, and the spline that fills it is derived (`splineOf`), never a part.
 *
 * The FOURTH exception to "holes are ignored by every check" (inv 38; the seated round tenon, the dowel joint and the seated
 * rect tenon are the others): a slot is hole-like and never in the bodies, so it decides no overlap, contact, footprint or
 * weight — except that a matched pair of slots joins its two parts in `partners` (inv 39 (d), toward the floor only).
 *
 * Comparisons at 1e-9 (the kept normals) and at `TOUCH` (where the faces and the mouths meet: the checks' own contact
 * tolerance; never a looser one).
 */

export interface SplineJoint {
  /** Board indices into `doc.boards`, `a < b`. */
  a: number;
  b: number;
  /** The slot pairs, in `a`'s stored (canonical) slot order: `sa` on `a`, `sb` on `b`. At least one (C3). */
  pairs: { sa: string; sb: string }[];
}

const world = (b: Board, p: readonly number[]): V3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });

/** A slot in the world: its mouth's four corners, a point on its face's plane, its kept normal (into the wood) and whether it is
 *  THROUGH (through splines spec §5's condition 0). */
interface WorldSlot { id: string; through: boolean; biscuit: BiscuitSize | null; mouth: V3[]; o: V3; n: V3 }

/**
 * The slot in world terms, null when it has no prism. Every point goes through `toWorld` (the turn, the lean, the min corner);
 * the normal is the world image of the part-local `n`, as the difference of two `toWorld` images (an affine map's linear
 * part: inv 44's frame, never `board[dim] − u`).
 */
function worldSlot(b: Board, s: MiterSlot): WorldSlot | null {
  const f = slotFace(b, s.end);
  const p = f && slotPrism(b, s);
  if (!f || !p) return null;
  const o = world(b, f.o);
  return { id: s.id, through: isThroughSlot(s), biscuit: s.biscuit ?? null, mouth: p.mouth.map((q) => world(b, q)), o, n: sub(world(b, [f.o[0] + f.n[0], f.o[1] + f.n[1], f.o[2] + f.n[2]]), o) };
}

/** Every corner of `p` within `TOUCH` of some corner of `q`. */
const covered = (p: readonly V3[], q: readonly V3[]) => p.every((x) => q.some((y) => Math.hypot(...sub(x, y)) <= TOUCH));

/**
 * Whether world slots `x` (on part a) and `y` (on part b) are a SPLINE PAIR (spec §6), both already fault-free:
 * 0. both THROUGH or neither (through splines spec §5, C3: a through kerf against a stopped one is a mistake, not a joint), and
 *    the SAME `biscuit` size or both none (biscuits spec §6: a biscuit slot pairs only with a slot of its own size, never with a
 *    spline slot of the same mouth; the mouth is identical, so pairing on it is right);
 * 2. the faces coincide: the kept normals opposite to 1e-9 (each component of their sum), and `y`'s face within `TOUCH` of
 *    `x`'s plane;
 * 3. the two mouths' corners coincide as SETS within `TOUCH`, both ways round (so `long` and `short` agree to `TOUCH`).
 * The plane clause of 2 is implied by 3 (the mouth corners lie on the faces); it stays, as the spec states it, and is cheap.
 * The REVERSE cover is load-bearing: when a side of `x`'s mouth is 2·`TOUCH` or less (a fault-free 1 mm or 1/16" kerf), two
 * of its corners can match ONE of `y`'s, so the forward cover passes a mouth far narrower than `y`'s.
 */
function isSplinePair(x: WorldSlot, y: WorldSlot): boolean {
  if (x.through !== y.through || x.biscuit !== y.biscuit) return false;
  if (![0, 1, 2].every((k) => Math.abs(x.n[k]! + y.n[k]!) <= EPS)) return false;
  if (Math.abs(dot(x.n, sub(y.o, x.o))) > TOUCH) return false;
  return covered(x.mouth, y.mouth) && covered(y.mouth, x.mouth);
}

/**
 * Every spline JOINT in `doc` (spec §6): each pair of parts (in world order, `a < b`) joined by ONE OR MORE spline pairs
 * (C3: one glued spline is a joint). Only FAULT-FREE slots take part (`miterSlotFaults`, the ONE decider, condition 1). Slots
 * are matched in world order — `a`'s slots in stored order, each against the later parts' slots in world and stored order —
 * and each slot is used in at most ONE pair, the first match (as `dowelJoints`). Only parts whose bounds come within `TOUCH`
 * (`partBounds`, the lean included) are compared, and a part with no fault-free slot is skipped before any pair geometry.
 * Empty for a slot-free document.
 */
export function splineJoints(doc: FlatDocument): SplineJoint[] {
  return slotJoints(doc, false);
}

/** One biscuit of a joint: a pair of mating slots of ONE kind (butt biscuits spec §6), by id on each part (`sa` on part `a`, `sb` on
 *  part `b`): two MITER biscuit slots (`miterSlots`), or two FACE slots (`biscuitSlots`). A pair never mixes the kinds. */
export type BiscuitPair =
  | { kind: 'miter'; sa: string; sb: string; size: BiscuitSize }
  | { kind: 'face'; sa: string; sb: string; size: BiscuitSize };

/** A BISCUIT joint (biscuits spec §6; butt biscuits spec §6): the same recogniser over slots that carry `biscuit` (both the same
 *  size); it holds its two parts in `partners` as a spline does (inv 39 (d)). Nothing is stored; the biscuit is derived (hardware,
 *  never a part). Every joint's pairs are of ONE kind: a face joint is its own entry, after every miter joint. */
export interface BiscuitJoint {
  a: number;
  b: number;
  pairs: BiscuitPair[];
}

/**
 * Every biscuit joint in `doc`: the MITER joints in `splineJoints`' order (last round's output, each pair `kind: 'miter'`), then
 * the FACE joints (butt biscuits spec §6), matched apart from the miter slots so a pair never mixes the kinds. An early `[]` when
 * no slot of either kind carries a biscuit; the face pass runs only when some part has `biscuitSlots` (G5).
 */
export function biscuitJoints(doc: FlatDocument): BiscuitJoint[] {
  const anyMiter = doc.boards.some((b) => miterSlotsOf(b).some((s) => s.biscuit !== undefined));
  const anyFace = doc.boards.some(hasBiscuitSlots);
  if (!anyMiter && !anyFace) return [];
  const miter: BiscuitJoint[] = anyMiter
    ? slotJoints(doc, true).map((j) => ({ a: j.a, b: j.b, pairs: j.pairs.map((p) => ({ kind: 'miter' as const, sa: p.sa, sb: p.sb, size: p.size! })) }))
    : [];
  if (!anyFace) return miter;
  const face = matchSlots(doc.boards, faceWorldSlots(doc), true).map((j) => ({ a: j.a, b: j.b, pairs: j.pairs.map((p) => ({ kind: 'face' as const, sa: p.sa, sb: p.sb, size: p.size! })) }));
  return [...miter, ...face];
}

/**
 * Each part's fault-free FACE slots in the world (butt biscuits spec §6), null for a part with none: the mouth from
 * `faceSlotPrism`, the inward normal from `faceSlotFace`, through the same part→world helpers as `worldSlot` (a flat document's
 * parts are already composed, mirrors included). Only fault-free slots (`biscuitSlotFaults`, the ONE decider) take part. Never
 * THROUGH; always a biscuit, so `isSplinePair`'s condition 0 pairs only equal sizes.
 */
function faceWorldSlots(doc: FlatDocument): (WorldSlot[] | null)[] {
  return doc.boards.map((b) => {
    if (!hasBiscuitSlots(b)) return null;
    const ws = biscuitSlotsOf(b).flatMap((s): WorldSlot[] => {
      if (biscuitSlotFaults(b, s, doc.bandTypes).length > 0) return [];
      const f = faceSlotFace(b, s);
      const o = world(b, f.o);
      const n = sub(world(b, [f.o[0] + f.n[0], f.o[1] + f.n[1], f.o[2] + f.n[2]]), o);
      return [{ id: s.id, through: false, biscuit: s.biscuit, mouth: faceSlotPrism(b, s).mouth.map((q) => world(b, q)), o, n }];
    });
    return ws.length > 0 ? ws : null;
  });
}

/** `slotJoints`' result: a joint whose pairs carry the biscuit size when they are biscuit pairs. */
interface SlotJoint { a: number; b: number; pairs: { sa: string; sb: string; size?: BiscuitSize }[] }

/**
 * The miter slots' matcher behind both joints (its loop, `matchSlots`, also runs the face pass): every fault-free slot pair
 * (condition 0 keeps a biscuit slot from pairing with anything but its own size), then only the pairs of the wanted kind. Same
 * order, first match wins, each slot used once; so a spline-only document is matched exactly as before.
 */
function slotJoints(doc: FlatDocument, wantBiscuit: boolean): SlotJoint[] {
  const slots: (WorldSlot[] | null)[] = doc.boards.map((b) => {
    if (!hasMiterSlots(b)) return null;
    const ws = miterSlotsOf(b).flatMap((s) => {
      if (miterSlotFaults(b, s, doc.bandTypes).length > 0) return [];
      const w = worldSlot(b, s);
      return w ? [w] : [];
    });
    return ws.length > 0 ? ws : null;
  });
  return matchSlots(doc.boards, slots, wantBiscuit);
}

/**
 * The pairing loop over one kind's world slots (`slots[k]` part k's, null for none): parts in world order (`a < b`), only parts
 * whose bounds come within `TOUCH` (`partBounds`, the lean included); `a`'s slots in stored order, each against the later part's
 * in stored order (`isSplinePair`); first match wins and each slot is used once. Only the pairs of the wanted kind (`wantBiscuit`)
 * are kept, though every pair consumes its slots (a face slot is always a biscuit, so the face pass keeps every pair).
 */
function matchSlots(boards: readonly Board[], slots: readonly (WorldSlot[] | null)[], wantBiscuit: boolean): SlotJoint[] {
  const bounds = boards.map((b, k) => (slots[k] ? partBounds(b) : null));
  const near = (i: number, j: number) => {
    const p = bounds[i]!;
    const q = bounds[j]!;
    return [0, 1, 2].every((k) => p.min[k]! <= q.max[k]! + TOUCH && q.min[k]! <= p.max[k]! + TOUCH);
  };
  const used = boards.map(() => new Set<string>());
  const out: SlotJoint[] = [];
  for (let i = 0; i < boards.length; i += 1) {
    if (!slots[i]) continue;
    for (let j = i + 1; j < boards.length; j += 1) {
      if (!slots[j] || !near(i, j)) continue;
      const pairs: { sa: string; sb: string; size?: BiscuitSize }[] = [];
      for (const x of slots[i]!) {
        if (used[i]!.has(x.id)) continue;
        const y = slots[j]!.find((w) => !used[j]!.has(w.id) && isSplinePair(x, w));
        if (!y) continue;
        used[i]!.add(x.id);
        used[j]!.add(y.id);
        if ((x.biscuit !== null) === wantBiscuit) pairs.push(x.biscuit === null ? { sa: x.id, sb: y.id } : { sa: x.id, sb: y.id, size: x.biscuit });
      }
      if (pairs.length >= 1) out.push({ a: i, b: j, pairs });
    }
  }
  return out;
}

/** The spline of a joint pair: its blank's `long` × `width` (across the joint) × `short` (the kerf), its material, and whether it
 *  is a THROUGH spline (trimmed flush, through splines spec §5.1). */
export interface Spline { long: number; width: number; short: number; material: Board['material']; through: boolean }

/** `x` rounded UP to the planner's grid (`AutoRules.per`: 1/16", or 1 mm in a metric project), the planner's own 1e-9 slack, so a
 *  value on the grid to rounding stays on it. */
export function ceilToGrid(x: number, units: SloydDocument['units']): number {
  const per = (units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL).per;
  return Math.ceil(x * per - 1e-9) / per;
}

/** The pair's two slots, resolved: part `a` and its slot `sa`, part `b` and its slot `sb`. */
function pairSlots(doc: FlatDocument, j: SplineJoint, k: number): { a: Board; sa: MiterSlot; b: Board; sb: MiterSlot } {
  const pair = j.pairs[k]!;
  const a = doc.boards[j.a]!;
  const b = doc.boards[j.b]!;
  return { a, sa: miterSlotsOf(a).find((s) => s.id === pair.sa)!, b, sb: miterSlotsOf(b).find((s) => s.id === pair.sb)! };
}

/**
 * The spline of pair `k` of joint `j` (spec §6), derived, never stored, not a part, its grain across the joint, in `sa`'s
 * stored `material`, else part `a`'s (through splines spec §6a, C16; chunk 1's C4): the material is never a joint condition, so
 * two slots that disagree (a hand-edited file) take part `a`'s slot's.
 * - STOPPED: `sa.long` × (`sa.depth + sb.depth`) × `sa.short`, EXACT (inv 18: machined, never rounded; the pair's `long` and
 *   `short` agree to `TOUCH` by the recogniser).
 * - THROUGH (spec §5.1, C9, C10): the blank, trimmed flush. `long` is the union of the two prisms along the shared face's u, in
 *   each part's OWN face frame, never from world corners (four identical corners must read one number): the face run `[0, U]`
 *   (`U` part `a`'s) and each floor's `[s, U + s]`, `s` its shear (`throughShear`) signed in `a`'s u (part `b`'s flipped when its
 *   world u runs against `a`'s), so `U + max(0, sa, sb) − min(0, sa, sb)`, rounded UP to the grid (a blank must reach the edge).
 *   A case miter: the width exactly; a 45° frame: `U + depth` (both floors toward the short point); a scarf: `U + |sa| + |sb|`.
 */
export function splineOf(doc: FlatDocument, j: SplineJoint, k: number): Spline {
  const { a, sa, b, sb } = pairSlots(doc, j, k);
  const material = sa.material ?? a.material;
  const width = sa.depth + sb.depth;
  if (!isThroughSlot(sa)) return { long: stoppedRun(sa).long, width, short: sa.short, material, through: false };
  return { long: ceilToGrid(throughSpan(a, sa, b, sb), doc.units), width, short: sa.short, material, through: true };
}

/** A THROUGH pair's union along the shared u, UNROUNDED (`splineOf`'s blank before the round-up; spec §5.1): the own-frame form,
 *  so identical corners read one number bit for bit. Exported for its test only. */
export function throughSplineSpan(doc: FlatDocument, j: SplineJoint, k: number): number {
  const { a, sa, b, sb } = pairSlots(doc, j, k);
  return throughSpan(a, sa, b, sb);
}

function throughSpan(a: Board, sa: MiterSlot, b: Board, sb: MiterSlot): number {
  // Condition 0: `sb` is through too. Both faces exist (a joined slot is fault-free).
  const fa = slotFace(a, sa.end)!;
  const fb = slotFace(b, sb.end)!;
  const dir = dot(worldDir(a, fa.o, fa.u), worldDir(b, fb.o, fb.u)) < 0 ? -1 : 1;
  const s0 = throughShear(fa, sa.depth);
  const s1 = dir * throughShear(fb, sb.depth);
  return fa.U + Math.max(0, s0, s1) - Math.min(0, s0, s1);
}

/**
 * The spline drawn as wood (through splines spec §5.2; the viewport's, Task 10): for every joint pair of two THROUGH slots, its
 * two halves, each that part's slot's wood (`slotPieces`: the prism, minus what a rectangular cut or a shaped edge takes), board-
 * local to THAT part, keyed by the flat board id (the world occurrence), in the spline's material (`splineOf`). A stopped pair,
 * a faulted slot and an unpaired slot draw nothing (no key). The pieces' union is the slot's wood; never read their count.
 * `joints`: `flat`'s spline joints when the caller has them (`insertCaps.ts`).
 */
export function throughSplineHalves(flat: FlatDocument, joints: readonly SplineJoint[] = splineJoints(flat)): Map<string, { pieces: ConvexPiece[]; material: string }[]> {
  const out = new Map<string, { pieces: ConvexPiece[]; material: string }[]>();
  const push = (id: string, v: { pieces: ConvexPiece[]; material: string }) => { const l = out.get(id); if (l) l.push(v); else out.set(id, [v]); };
  for (const j of joints) {
    for (let k = 0; k < j.pairs.length; k += 1) {
      const { a, sa, b, sb } = pairSlots(flat, j, k);
      if (!isThroughSlot(sa)) continue;
      const material = sa.material ?? a.material;
      push(a.id, { pieces: slotPieces(a, sa), material });
      push(b.id, { pieces: slotPieces(b, sb), material });
    }
  }
  return out;
}

/**
 * The wood each spline fills in its parts, for weight (through splines spec §6a, C13; Task 8 weighs it): keyed by the flat
 * board id, ONLY for pairs whose `sa` stores a `material` (none stored: no entry, so the weight is chunk 1's C7, byte for byte),
 * one entry per joined slot, in that material. The volume is the slot's own, never the blank: a STOPPED slot's
 * `long · short · depth` (fault-free, so wholly in wood); a THROUGH slot's summed `slotPieces` volumes.
 * fu 794: then each EMPTY slot — a fault-free spline slot in no spline pair — as `material: null`, its wood gone and nothing
 * filling it. A FAULTED slot adds nothing (its prism may leave the wood: kept at the part's weight, as before).
 * fu 835: every FAULT-FREE biscuit slot, a miter slot's (`biscuit`) or a FACE slot (`biscuitSlots`), paired or not, is `material:
 * null` too: its DRAWN lens's volume (`lensVolume`, inv 68), the biscuit itself weighed as hardware (`weight.ts` `hardwareWeight`).
 * A document whose slots are all joined spline slots, with no biscuit slot, is byte for byte as before.
 */
export function splineFills(flat: FlatDocument): Map<string, { volume: number; material: string | null }[]> {
  const out = new Map<string, { volume: number; material: string | null }[]>();
  const fill = (part: Board, s: MiterSlot) =>
    (isThroughSlot(s) ? slotPieces(part, s).reduce((t, p) => t + p.volume, 0) : stoppedRun(s).long * s.short * s.depth);
  const push = (id: string, v: { volume: number; material: string | null }) => { const l = out.get(id); if (l) l.push(v); else out.set(id, [v]); };
  const joined = new Set<string>();
  for (const j of splineJoints(flat)) {
    for (let k = 0; k < j.pairs.length; k += 1) {
      const { a, sa, b, sb } = pairSlots(flat, j, k);
      joined.add(`${a.id}\u0000${sa.id}`).add(`${b.id}\u0000${sb.id}`);
      if (sa.material === undefined) continue;
      push(a.id, { volume: fill(a, sa), material: sa.material });
      push(b.id, { volume: fill(b, sb), material: sa.material });
    }
  }
  for (const b of flat.boards) {
    for (const s of miterSlotsOf(b)) {
      if (joined.has(`${b.id}\u0000${s.id}`) || miterSlotFaults(b, s, flat.bandTypes).length > 0) continue;
      if (!isBiscuitSlot(s)) push(b.id, { volume: fill(b, s), material: null });
      else {
        const lens = biscuitLens(b, s, 'drawn');
        if (lens) push(b.id, { volume: lensVolume(lens, s.short), material: null });
      }
    }
    for (const s of biscuitSlotsOf(b)) {
      if (biscuitSlotFaults(b, s, flat.bandTypes).length > 0) continue;
      push(b.id, { volume: lensVolume(faceBiscuitLens(b, s, 'drawn'), s.short), material: null });
    }
  }
  return out;
}

/*
 * ---- Spline the miters (splined miters spec §7): the corners, the Auto values and the plan. Pure and numbers-only (its
 *      sentences are `splineText.ts`'; no → units edge). ----
 */

/**
 * One mitered corner (spec §7.1): world parts `a` (the earlier in world order) and `b`, the ends whose usable miters meet, and
 * `run`, the SHARED face's extent along `a`'s face axis u (from `a`'s face corner `o`; u runs toward `a`'s +width).
 * `first` is the end of `run` (index 0 or 1) where `SplineFields.stops[0]` sits, PHYSICALLY, never by document order: on a
 * frame-type corner (a collinear scarf included) `a`'s long point (the outside of a frame corner); on a case-type corner the
 * end lower along the world axis the run is most nearly parallel to. `stops[1]` is at the other end.
 */
export interface MiterCorner { a: string; b: string; endA: CutFrom; endB: CutFrom; run: [number, number]; first: 0 | 1 }

/** One side of a corner: the world part, its end, its face, the face's world axes, and the shared face in ITS OWN face
 *  coordinates (`r` along its u, `q` along its v; each clamped to its face, an end within 1e-9 of the face's edge snapped
 *  onto it, so a full-face overlap reads the face's own numbers exactly). `dir` is +1 when its world u runs with `a`'s.
 *  `plain` (butt biscuits ruling R-P2): the face is a STOCK face (`stockFace`), not a miter's, so it has no own miter for the
 *  stop rules to exempt and `end` is not read by them; absent on every miter side (the miter planners byte for byte). */
export interface Side { b: Board; end: CutFrom; f: SlotFace; o: V3; u: V3; v: V3; n: V3; r: [number, number]; q: [number, number]; dir: 1 | -1; plain?: true }
/** A corner's two sides and `first`, the end of the run (`run[0]` or `run[1]` on side 0's u) where `stops[0]` sits. */
export interface FoundCorner { sides: [Side, Side]; first: 0 | 1 }

/** The world image of part-local direction `d` at part-local point `p` (the difference of two `toWorld` images: inv 44). */
const worldDir = (b: Board, p: V3, d: V3): V3 => sub(world(b, add(p, d)), world(b, p));

/** A mitered end's kept plane in the world: a point on it and its unit normal into the wood (compound and offset miters
 *  included: the candidate test reads planes only, so their refusals are reached). Null with no end miter. */
function endPlane(b: Board, end: CutFrom): { p: V3; n: V3 } | null {
  const c = endMiterOf(b, end);
  if (!c) return null;
  const k = keptHalfSpace(b, c);
  if (!k) return null;
  const x0 = scale(k.n, -k.d);
  return { p: world(b, x0), n: worldDir(b, x0, k.n) };
}

/** Two parts' world bounds overlapping by more than 1e-9 on at least two axes (the stand-in face overlap of an end with no
 *  usable miter: `findCorners`). */
function boundsOverlap(a: Board, b: Board): boolean {
  const p = partBounds(a);
  const q = partBounds(b);
  return [0, 1, 2].filter((k) => Math.min(p.max[k]!, q.max[k]!) - Math.max(p.min[k]!, q.min[k]!) > EPS).length >= 2;
}

/** Two parts' world bounds within `TOUCH` of each other on every axis (`partBounds`, the lean included). */
function boundsMeet(a: Board, b: Board): boolean {
  const p = partBounds(a);
  const q = partBounds(b);
  return [0, 1, 2].every((k) => p.min[k]! <= q.max[k]! + TOUCH && q.min[k]! <= p.max[k]! + TOUCH);
}

/** [lo, hi] of `xs` clamped to [0, max], an end within 1e-9 of 0 or `max` snapped onto it. */
export function clampRange(xs: readonly number[], max: number): [number, number] {
  const snap = (x: number) => (Math.abs(x) <= EPS ? 0 : Math.abs(x - max) <= EPS ? max : x);
  return [snap(Math.max(0, Math.min(...xs))), snap(Math.min(max, Math.max(...xs)))];
}

/** The face's four corners, world. */
function faceCorners(s: Pick<Side, 'o' | 'u' | 'v' | 'f'>): V3[] {
  const { o, u, v, f } = s;
  return [o, add(o, scale(u, f.U)), add(add(o, scale(u, f.U)), scale(v, f.V)), add(o, scale(v, f.V))];
}

/** Face `x`'s side record (`sideOf`), and the shared face read in its own coordinates against the other face's world corners
 *  (`sharedOn`; the butt planner passes the contact rectangle's). */
export function sideOf(b: Board, end: CutFrom, f: SlotFace): Omit<Side, 'r' | 'q' | 'dir'> {
  return { b, end, f, o: world(b, f.o), u: worldDir(b, f.o, f.u), v: worldDir(b, f.o, f.v), n: worldDir(b, f.o, f.n) };
}
export function sharedOn(x: Omit<Side, 'r' | 'q' | 'dir'>, other: readonly V3[]): { r: [number, number]; q: [number, number] } {
  const rel = other.map((p) => sub(p, x.o));
  return { r: clampRange(rel.map((p) => dot(p, x.u)), x.f.U), q: clampRange(rel.map((p) => dot(p, x.v)), x.f.V) };
}

/** The sentences the corner finder refuses with (`cornerCandidates`): Spline the miters' (`splineText.ts`) or Key the miters'
 *  (`keyText.ts`), so one candidate test serves both planners and each speaks its own words. */
export interface CornerWords {
  leaning: (name: string) => string;
  compound: (name: string, end: CutFrom) => string;
  offset: (name: string, end: CutFrom) => string;
  ratios: (a: string, b: string) => string;
  twoParts: (name: string, end: CutFrom) => string;
}
const SPLINE_WORDS: CornerWords = { leaning: splineLeaning, compound: splineCompound, offset: splineOffset, ratios: splineRatios, twoParts: splineTwoParts };

/** One side of a candidate corner: `Side` before `dir` (which a planner decides from its own rule). */
export type CornerSide = Omit<Side, 'dir'>;

/**
 * THE candidate test of a mitered corner among world parts `ids` (spec §7.1), shared by Spline the miters (`findCorners`) and
 * Key the miters (`keyCorners`, keyed miters spec §7.1), or the first refusal. A CANDIDATE is two selected parts' mitered ends
 * (`endMiterOf`'s one end miter, usable or not, chamfers beside it allowed) whose kept planes coincide (normals opposite to 1e-9, `b`'s plane within `TOUCH`
 * of `a`'s: §6's condition 2) and whose parts' bounds meet within `TOUCH`. Each candidate, in world order, then refuses on:
 * a leaning part; a compound or offset miter (`slotMiter` null); ratios that differ (to 1e-9). A candidate whose two face
 * rectangles do not overlap with positive area (each extent > 1e-9) is no corner. Each surviving candidate goes to `take`
 * (the planner's own test, in the same order: a string refuses); last, an end in two taken corners refuses. `words` names
 * the refusals.
 */
export function cornerCandidates<T>(
  flat: FlatDocument, ids: readonly string[], words: CornerWords, take: (a: CornerSide, b: CornerSide) => T | string,
): T[] | string {
  const want = new Set(ids);
  const sel = flat.boards.filter((b) => want.has(b.id));
  const ENDS: CutFrom[] = ['min', 'max'];
  const planes = new Map(sel.map((b) => [b.id, ENDS.map((e) => endPlane(b, e))]));
  const out: T[] = [];
  const taken: [Board, CutFrom][] = [];
  for (let i = 0; i < sel.length; i += 1) {
    for (let j = i + 1; j < sel.length; j += 1) {
      const [A, B] = [sel[i]!, sel[j]!];
      for (const [ia, ea] of ENDS.entries()) {
        for (const [ib, eb] of ENDS.entries()) {
          const pa = planes.get(A.id)![ia];
          const pb = planes.get(B.id)![ib];
          if (!pa || !pb) continue;
          if (![0, 1, 2].every((k) => Math.abs(pa.n[k]! + pb.n[k]!) <= EPS)) continue;
          if (Math.abs(dot(pa.n, sub(pb.p, pa.p))) > TOUCH || !boundsMeet(A, B)) continue;
          // The positive-overlap test FIRST, so a coplanar pair whose faces do not overlap is skipped, never refused. Two usable
          // miters: their face rectangles; otherwise (a compound or offset miter has no face) the parts' world bounds
          // overlapping with positive extent on two axes or more, a conservative stand-in.
          const usable = slotMiter(A, ea) !== null && slotMiter(B, eb) !== null;
          const xa = usable ? sideOf(A, ea, slotFace(A, ea)!) : null;
          const xb = usable ? sideOf(B, eb, slotFace(B, eb)!) : null;
          const sa = xa && xb ? sharedOn(xa, faceCorners(xb)) : null;
          const sb = xa && xb ? sharedOn(xb, faceCorners(xa)) : null;
          if (sa ? !(sa.r[1] - sa.r[0] > EPS && sa.q[1] - sa.q[0] > EPS) : !boundsOverlap(A, B)) continue;
          for (const x of [A, B]) if (leans(x)) return offAxisWords(x, words.leaning(x.name));
          for (const [x, e] of [[A, ea], [B, eb]] as const) {
            if (!slotMiter(x, e)) return endMiterOf(x, e)!.across ? words.compound(x.name, e) : words.offset(x.name, e);
          }
          const ra = miterFields(slotMiter(A, ea)!, A)!.ratio;
          const rb = miterFields(slotMiter(B, eb)!, B)!.ratio;
          if (Math.abs(ra - rb) > EPS) return words.ratios(A.name, B.name);
          const t = take({ ...xa!, ...sa! }, { ...xb!, ...sb! });
          if (typeof t === 'string') return t;
          out.push(t);
          taken.push([A, ea], [B, eb]);
        }
      }
    }
  }
  const seen = new Set<string>();
  for (const [b, end] of taken) {
    const key = `${b.id}\u0000${end}`;
    if (seen.has(key)) return words.twoParts(b.name, end);
    seen.add(key);
  }
  return out;
}

/** The slot planners' corner words: `CornerWords` and the frame-against-case refusal (`findCorners`' own test). */
export interface SlotCornerWords extends CornerWords {
  differentWays: (a: string, aAcross: 'width' | 'thickness', b: string, bAcross: 'width' | 'thickness') => string;
}
const SPLINE_SLOT_WORDS: SlotCornerWords = { ...SPLINE_WORDS, differentWays: splineDifferentWays };

/**
 * The corners among world parts `ids` (spec §7.1), or the first refusal: `cornerCandidates` with the planner's `words` (Spline
 * the miters' by default; Biscuit the miters passes its own), then per corner its own test: a corner whose two u axes are not
 * parallel (to 1e-9, either sense: a frame-type miter against a case-type one) refuses.
 */
export function findCorners(flat: FlatDocument, ids: readonly string[], words: SlotCornerWords = SPLINE_SLOT_WORDS): FoundCorner[] | string {
  return cornerCandidates<FoundCorner>(flat, ids, words, (xa, xb) => {
    const [A, ea, B, eb] = [xa.b, xa.end, xb.b, xb.end];
    const ma = slotMiter(A, ea)!;
    const cu = dot(xa.u, xb.u);
    if (Math.abs(Math.abs(cu) - 1) > EPS) return words.differentWays(A.name, ma.along as 'width' | 'thickness', B.name, slotMiter(B, eb)!.along as 'width' | 'thickness');
    // Where `stops[0]` sits, PHYSICALLY (the controller's ruling, Task 7 fix round 1): a frame-type corner (a scarf
    // included) at `a`'s LONG POINT, which is at its face's u = 0 when the long point is on its width min side (u runs
    // toward +width); a case-type corner (no long point along the run) at the run end LOWER along the world axis the run
    // is most nearly parallel to.
    const k = [0, 1, 2].reduce((m, i) => (Math.abs(xa.u[i]!) > Math.abs(xa.u[m]!) ? i : m), 0);
    const first: 0 | 1 = ma.along === 'width' ? (miterLongSide(ma, A) === 'min' ? 0 : 1) : (xa.u[k]! > 0 ? 0 : 1);
    return { sides: [{ ...xa, dir: 1 }, { ...xb, dir: cu > 0 ? 1 : -1 }], first };
  });
}

/** The mitered corners among world parts `ids` of `flat` (spec §7.1), or a refusal sentence. Ids that are not world parts are
 *  skipped. */
export function miterCorners(flat: FlatDocument, ids: readonly string[]): MiterCorner[] | string {
  const found = findCorners(flat, ids);
  if (typeof found === 'string') return found;
  return found.map(({ sides: [a, b], first }) => ({ a: a.b.id, b: b.b.id, endA: a.end, endB: b.end, run: a.r, first }));
}

/** The action's fields (spec §7.2): `null` is Auto. The stops are PHYSICAL per corner (`MiterCorner.first`): `stops[0]` at a
 *  frame corner's long point (outside) end, or a case corner's lower end; `stops[1]` at the other. `through` (through splines
 *  spec §6, C7): one THROUGH slot per side, `count` and `stops` ignored (neither validated nor read). `material` (§6a, C16): a
 *  catalog id written on BOTH slots of every pair, stopped or through; `null` is `Same as the part` and writes no key. */
export interface SplineFields {
  count: number; kerf: number | null; depth: number | null; stops: [number | null, number | null]; through: boolean; material: string | null;
  /** Fu 772 (ruling R4): the distance from the miter's INSIDE (heel) face to the slot's near face, measured across the miter face
   *  (its v) on a CASE corner; absent or null is Auto, the slot centred across the shared face (byte for byte as before). */
  across?: number | null;
  /** Fu 798: two parallel rows of slots across the miter face (a double spline), stopped or through; `count` is then per row. Absent or null: one row (`As now` to Spline again). */
  rows?: 1 | 2 | null;
}

/** The plan: every slotted WORLD part (its occurrence id) with its full new world board; `corners` splined, `perCorner` slots
 *  in each row, `rows` in each (either null when Spline again kept different ones). */
export interface SplinePlan { parts: Map<string, Board>; corners: number; perCorner: number | null; rows: 1 | 2 | null }

/**
 * Spline again's per-corner KEPT values (fu 771): each present key wins over the field for that corner (the caller passes one
 * only where the field is Auto; `through` only on As now, i.e. `through: null`). `count` the corner's old slot count; `kerf`, `depth` its old slots'; `material`
 * its old spline material (null: none); `across` its old place from the inside face (null: centred); `through` its old kind.
 */
export interface SplineKept { count?: number; kerf?: number; depth?: number; material?: string | null; through?: boolean; across?: number | null; rows?: 1 | 2 }
/**
 * A spline planner's restriction (Spline again, fu 771; `PlanScope`'s pattern, biscuits.ts): applied right after the finder,
 * BEFORE the "already" checks, so a corner `only` rejects is never looked at. `sides` is the corner's two world part ids in the
 * finder's side order. `kept` gives a corner's kept values (`SplineKept`). No scope: byte for byte as before.
 */
interface SplineScope { only: (sides: readonly string[]) => boolean; kept?: (sides: readonly string[]) => SplineKept | null }

/** The Auto rules' numbers (spec §7.2, C10–C12), each in inches: imperial 1/16" lattice, metric whole mm (metric values its
 *  own, never the imperial ones converted; stored as `k / 25.4`). `small` is the stop allowance of the small blade's FF and H9
 *  (`allowanceFor`): the imperial wall, one grid step (1 mm) metric, deliberately not the 2 mm metric wall. */
export interface AutoRules { per: number; kerf: number; wall: number; allowance: number; small: number }
const IMPERIAL_WALL = 1 / 16;
export const AUTO_IMPERIAL: AutoRules = { per: 16, kerf: 2 / 16, wall: IMPERIAL_WALL, allowance: 2 / 16, small: IMPERIAL_WALL };
export const AUTO_METRIC: AutoRules = { per: 25.4, kerf: 3 / 25.4, wall: 2 / 25.4, allowance: 3 / 25.4, small: 1 / 25.4 };
/** A biscuit planner's stop allowance past the lens's last contact (face-frame biscuits spec §5.2, C4, C8), the ONE home of the
 *  rule: `rules.allowance` for #0, #10, #20; for the small blade's FF and H9 `rules.small`, the wall (1/16") imperial, one grid
 *  step (1 mm) metric (the 2 mm metric wall would leave FF off a 1 1/2" rail). */
export const allowanceFor = (rules: AutoRules, size: BiscuitSize): number => (size === 'FF' || size === 'H9' ? rules.small : rules.allowance);
const DEPTH_CAP = 0.5;
export const COUNT_MAX = 8;

/** A part-local point on side `s`'s face at face coordinates (x along u, y along v), `d` deep along n. */
const facePoint = (f: SlotFace, x: number, y: number, d: number): V3 => add(add(add(f.o, scale(f.u, x)), scale(f.v, y)), scale(f.n, d));

/**
 * Auto depth (C10), before rounding: per side, the deepest that leaves `wall` to the THICKNESS faces (the faces the slot's
 * v-walls approach: on a frame miter n has no thickness component and nothing binds; on a case miter the inside and outside
 * faces). Each limit is a plane, linear in the depth: over the mouth's two v-edges (u has no thickness component, so the
 * station does not enter). Infinity where nothing binds.
 */
export function depthLimit(s: Side, y0: number, kerf: number, wall: number): number {
  const t = DIMENSION_ORDER.indexOf('thickness');
  const T = s.b.thickness;
  let lim = Infinity;
  for (const y of [y0, y0 + kerf]) {
    const at = s.f.o[t]! + y * s.f.v[t]!;
    const nt = s.f.n[t]!;
    if (nt < -1e-12) lim = Math.min(lim, (at - wall) / -nt);
    else if (nt > 1e-12) lim = Math.min(lim, (T - wall - at) / nt);
  }
  return lim;
}

/** A slot's vertex in side `s`'s face frame, from the slot's END at one run end: `du` inward along the run from that end (so at
 *  `e + sigma·du` along u), `y` along v, `d` deep along n. A spline slot's are its prism's four corners at that end (`du` 0:
 *  `boxEnd`); a biscuit slot's every vertex of its JUDGED lens (biscuits spec §8.2). */
export interface SlotPoint { du: number; y: number; d: number }

/** A stopped prism's four corners at one end (the mouth's and the floor's two v-edges), in `stopNeed`'s order. */
export const boxEnd = (y0: number, kerf: number, depth: number): SlotPoint[] =>
  [y0, y0 + kerf].flatMap((y) => [0, depth].map((d) => ({ du: 0, y, d })));

/**
 * The least stop (C11), before the allowance and rounding, at one end of the shared run on side `s`: the slot's end there sits
 * at face coordinate `e` and moves inward by `sigma` per unit of stop. Every slot vertex `pts` (`SlotPoint`: a spline slot's
 * prism corners at that end, the mouth's and the floor's two v-edges; a biscuit slot's judged lens) must keep inside each stock
 * plane: the box's six faces and every angle cut's kept half-space but the face's own miter (a PLAIN side, a stock face, has
 * none: every angle cut's plane is kept, and `slotMiter` is never read). Each is linear in the stop: a plane the vertex
 * approaches as the stop grows is never the binding one (it is judged at the run's other end). 0 where nothing binds.
 */
export function stopNeed(s: Side, e: number, sigma: 1 | -1, pts: readonly SlotPoint[]): number {
  const b = s.b;
  const own = s.plain ? null : slotMiter(b, s.end)!;
  const planes: { n: V3; d: number }[] = [];
  DIMENSION_ORDER.forEach((dim, i) => {
    const n0: V3 = [0, 0, 0]; n0[i] = 1;
    const n1: V3 = [0, 0, 0]; n1[i] = -1;
    planes.push({ n: n0, d: 0 }, { n: n1, d: b[dim] });
  });
  for (const c of b.angleCuts) {
    if (own !== null && c.id === own.id) continue;
    const k = keptHalfSpace(b, c);
    if (k) planes.push(k);
  }
  let need = 0;
  for (const { du, y, d } of pts) {
    const base = facePoint(s.f, e + sigma * du, y, d);
    for (const q of planes) {
      const g0 = dot(q.n, base) + q.d;
      const g1 = sigma * dot(q.n, s.f.u);
      if (g1 > 1e-12 && g0 < 0) need = Math.max(need, -g0 / g1);
    }
  }
  return need;
}

/** Clear of a region by more than the decider's touching tolerance (`boxTouches`: touching meets). */
export const CLEAR = 2e-9;

/** The box of side `s`'s slot run over the WHOLE shared run (no stops): every slot the plan can lay lies inside it, so a
 *  region it does not touch can meet no planned slot. */
export function runBox(s: Side, y0: number, kerf: number, depth: number): Region {
  const ps = [s.r[0], s.r[1]].flatMap((x) => [y0, y0 + kerf].flatMap((y) => [0, depth].map((d) => facePoint(s.f, x, y, d))));
  const out = {} as Region;
  DIMENSION_ORDER.forEach((dim, i) => { out[dim] = [Math.min(...ps.map((p) => p[i]!)), Math.max(...ps.map((p) => p[i]!))]; });
  return out;
}
export const touches = (a: Region, r: Region) => DIMENSION_ORDER.every((d) => Math.min(a[d][1], r[d][1]) - Math.max(a[d][0], r[d][0]) >= -EPS);

/**
 * The least stop (SM-R14), before the allowance and rounding, at one end of the shared run on side `s` (`e`, `sigma`, `pts` as
 * `stopNeed`'s) that clears rectangular cut region `r` (`stockChecks`' regions, part-local: what the decider's `meets` reads),
 * or Infinity when moving this end cannot. The decider tests the WHOLE slot's box against the region, so the slot is clear
 * when, on ONE dimension, every vertex lies past the region's far side; a dimension `u` moves along at `sigma·u_i` per unit of
 * stop is a candidate, linear in the stop, and the vertices at THIS end bind (the slot's other end lies further along the same
 * way; a vertex past it only adds a bound it already meets). The least over the candidates; closed form, never a search over
 * the decider.
 */
export function regionNeed(s: Side, e: number, sigma: 1 | -1, pts: readonly SlotPoint[], r: Region): number {
  let best = Infinity;
  DIMENSION_ORDER.forEach((dim, i) => {
    const ui = sigma * s.f.u[i]!;
    if (Math.abs(ui) <= 1e-12) return;
    let need = 0;
    for (const { du, y, d } of pts) {
      const p = facePoint(s.f, e + sigma * du, y, d)[i]!;
      need = Math.max(need, (ui > 0 ? r[dim][1] + CLEAR - p : p - (r[dim][0] - CLEAR)) / Math.abs(ui));
    }
    best = Math.min(best, need);
  });
  return best;
}

/** The run's two ends on side `s`: where `run[which]` sits in its own u, and the inward sense there. */
export const endAt = (s: Side, which: 0 | 1): [number, 1 | -1] =>
  ((which === 0) === (s.dir === 1) ? [s.r[0], 1] : [s.r[1], -1]);

/**
 * SM-R14 (step 4's region rule, shared): the rectangular cut regions the slot run would meet (a rabbet at a frame's inside back
 * edge), each one more limit at the run end that clears it with the smaller stop, over BOTH sides as the stock limits are
 * (`box` the side's run box, `pts` its slot vertices from the slot's end at a run end of inward sense `sigma`). A region neither end can clear within the run refuses: `{ blocked }`,
 * naming its part. Otherwise the least region stop at each run end (index as `run`) and the first part with a region in the way.
 * `extra` adds the caller's regions per side after the stock's (butt biscuits C9: band strips), judged by the same rule; none by
 * default (the miter planners').
 */
export function cutStops(
  c: FoundCorner, box: (s: Side) => Region, pts: (s: Side, sigma: 1 | -1) => readonly SlotPoint[], extra: (s: Side) => readonly Region[] = () => [],
): { cutStop: [number, number]; cutPart: string | null } | { blocked: string } {
  const runLen = c.sides[0].r[1] - c.sides[0].r[0];
  const cutStop: [number, number] = [0, 0];
  let cutPart: string | null = null;
  for (const s of c.sides) {
    const b = box(s);
    for (const r of [...stockChecks(s.b).regions, ...extra(s)]) {
      if (!touches(b, r)) continue;
      const [n0, n1] = ([0, 1] as const).map((w) => { const [e, sigma] = endAt(s, w); return regionNeed(s, e, sigma, pts(s, sigma), r); });
      const w: 0 | 1 = n0! <= n1! ? 0 : 1;
      const need = Math.min(n0!, n1!);
      if (!(need < runLen)) return { blocked: s.b.name };
      cutStop[w] = Math.max(cutStop[w], need);
      cutPart ??= s.b.name;
    }
  }
  return { cutStop, cutPart };
}

/** The Auto stop at run end `which` (C11, SM-R14), before the round-up: the larger of the region stop there and every side's
 *  `stopNeed` over its slot vertices `pts`. The caller adds the allowance and rounds UP. */
export const autoStopNeed = (c: FoundCorner, which: 0 | 1, cutStop: readonly [number, number], pts: (s: Side, sigma: 1 | -1) => readonly SlotPoint[]) =>
  Math.max(cutStop[which], ...c.sides.map((s) => {
    const [e, sigma] = endAt(s, which);
    return stopNeed(s, e, sigma, pts(s, sigma));
  }));

/** The planned slots of one side, part-local, before any mirror flag: `[x0, x1]` along u and `[y0, y0 + kerf]` along v. A
 *  THROUGH slot's `x0`, `long` are the whole face (`0`, `U`) and are not written. */
export interface SideSlot { x0: number; long: number; y0: number; short: number; depth: number }

/** What the plan writes on every slot besides its numbers: THROUGH or stopped, the picked spline material (null: none), and a
 *  BISCUIT slot's size (biscuits spec §3: present only from Biscuit the miters; such a slot is stopped, with no material). */
export interface SlotKind { through: boolean; material: string | null; biscuit?: BiscuitSize }

/** A world part's slot at face range (x0..x0 + long) × (y0..y0 + short), in the WORLD part's flags chosen so the STORED slot
 *  is canonical (C13: `'min'` both): a part seen across an odd number of mirrors (`sideAt`) along `width` stores its station
 *  from the other edge, along `thickness` its inset, so the world slot is measured from that edge (`U − x1`, `V − y1`) and
 *  the write-back's flag flip (`lowerMiterSlots`) lands on `'min'`. Along `length` the end flips, which needs nothing here.
 *  A THROUGH slot (through splines spec §3, C13) is written `{ id, end, through, insetFrom, inset, short, depth }`: the
 *  thickness flip as a stopped slot's, no width flip (it has no station; its mirror along width changes nothing). A picked
 *  `material` is appended LAST on either form, and only when picked (G5: never `undefined`). A BISCUIT slot (biscuits spec §3.2)
 *  is the stopped form with `biscuit` right after `depth`, written only when `k.biscuit` is given. */
export function worldSlot0(doc: SloydDocument, s: Side, p: SideSlot, id: string, k: SlotKind): MiterSlot {
  const flipped = sideAt(doc, s.b.id) ? mirrorDim(s.b) : null;
  const station = flipped === 'width' ? s.f.U - (p.x0 + p.long) : p.x0;
  const inset = flipped === 'thickness' ? s.f.V - (p.y0 + p.short) : p.y0;
  const insetFrom: CutFrom = flipped === 'thickness' ? 'max' : 'min';
  const material = k.material !== null ? { material: k.material } : {};
  if (k.through) return { id, end: s.end, through: true, insetFrom, inset, short: p.short, depth: p.depth, ...material };
  return {
    id, end: s.end, stationFrom: flipped === 'width' ? 'max' : 'min', station, long: p.long,
    insetFrom, inset, short: p.short, depth: p.depth, ...(k.biscuit !== undefined ? { biscuit: k.biscuit } : {}), ...material,
  };
}

/** Which ONE kind of feature a planned through slot `x` meets on `b` (`miterSlotFaults`, the ONE decider, judging `b` with each
 *  kind taken away: a diagnosis of the planned slot, as SM-R14's halves, never a second rule): the kind whose removal alone
 *  clears the `meets`, or null when none or more than one does. Box-joint fingers are cuts. */
function throughMeetsKind(b: Board, x: MiterSlot, bandTypes: SloydDocument['bandTypes']): ThroughMeetsKind | null {
  const without: [ThroughMeetsKind, Board][] = [
    // Copy review fu 789 D: a rectangular cut never meets a through slot (§4a), so what removing them clears is a box joint's
    // fingers (rectangular cuts recognised by shape); a curve is named a curve.
    ['curve', { ...b, curves: [] }],
    ['box joint', { ...b, cuts: [] }],
    ['hole', { ...b, holes: [] }],
    ['joint', (({ mortises: _m, dovetails: _d, tenons: _t, rectTenons: _r, ...rest }) => ({ ...rest, miterSlots: [x] }))(b)],
    ['edge profile', { ...b, profiles: [] }],
    ['band', { ...b, bands: [] }],
  ];
  const clear = without.filter(([, t]) => !miterSlotFaults(t, x, bandTypes).includes('meets')).map(([kind]) => kind);
  return clear.length === 1 ? clear[0]! : null;
}

/** `b` with no angle cut on it but `x`'s own miter (the same diagnosis for an angle cut, fu 790). */
const ownMiterOnly = (b: Board, x: MiterSlot): Board => ({ ...b, angleCuts: b.angleCuts.filter((c) => c.id === endMiterOf(b, x.end)?.id) });

/** A world part's slots in its storage target's own form, canonical order: the flag flips of `sideAt`'s mirror (inv 44). A
 *  flip is its own inverse, so the same call RAISES a stored form back into the world part's flags. */
export const storedForm = (doc: SloydDocument, b: Board, ss: MiterSlot[]): MiterSlot[] =>
  (sideAt(doc, b.id) ? mirrorMiterSlots(ss, mirrorDim(b)) : withMiterSlots<Pick<Board, 'miterSlots'>>({}, ss).miterSlots ?? []);

/** Two stored-form slot lists equal to 1e-9 (planned values, inv 61's rule): the same ends, `through`, flags, `material` and `biscuit`,
 *  numbers within 1e-9 — a THROUGH slot's `inset`, `short` and `depth` (it has no station or long), a stopped slot's all five. */
function agree(x: readonly MiterSlot[], y: readonly MiterSlot[]): boolean {
  const STOPPED = ['station', 'long', 'inset', 'short', 'depth'] as const;
  const THROUGH = ['inset', 'short', 'depth'] as const;
  return x.length === y.length && x.every((s, i) => {
    const t = y[i]!;
    if (s.end !== t.end || isThroughSlot(s) !== isThroughSlot(t) || s.stationFrom !== t.stationFrom || s.insetFrom !== t.insetFrom || s.material !== t.material || s.biscuit !== t.biscuit) return false;
    return (isThroughSlot(s) ? THROUGH : STOPPED).every((k) => Math.abs(s[k]! - t[k]!) <= EPS);
  });
}

const positiveOrAuto = (x: number | null) => x === null || (Number.isFinite(x) && x > 0);

/**
 * Spline the miters (spec §7.3) among world parts `ids`: the plan, or the first refusal sentence. Pure; every refusal is
 * decided here, before any `edit()`, in this order:
 * 1. the fields: Count a whole number 1..8; a typed kerf, depth or stop finite and more than zero (THROUGH: Count and the stops
 *    are neither validated nor read); a picked `material` in the catalog (`catalogOf`), else `SPLINE_MATERIAL_UNKNOWN`;
 * 2. the corners (`findCorners`: a leaning part, a compound or offset miter, ratios that differ, frame against case, an end
 *    in two corners), none at all;
 * 3. an end already biscuited (biscuits spec §8.3, the biscuit words), slotted (C5) or dowelled (a keyed one is planned round its
 *    kerfs, fu 802: step 4's long-point stop, `kerfStop`; no room refuses `splineKeysInTheWay`);
 * 4. per corner, the values (C10–C12): kerf (Auto 1/8", 3 mm); depth FIRST (Auto `min(T/2, 1/2")` with `T` the thinner part,
 *    cut back to leave the wall to the thickness faces on both sides, rounded DOWN to the lattice); then each stop over BOTH
 *    sides (Auto the larger need plus the allowance, rounded UP); a run too short for the stops and the count. Each slot is
 *    `(run − stop0 − stop1) / (2N − 1)` long SNAPPED DOWN to the lattice (round 1's ruling: equal corners, bitwise-equal slots),
 *    slot k placed from the `stops[0]` end at its stop plus `2k·long` (never a running sum, inv 25), the remainder at the
 *    `stops[1]` end; centred across the shared face's v. Each side lays it out in its OWN face coordinates (the shared face read
 *    there through world points, `Side`), its world u with or against `a`'s;
 *    THROUGH (through splines spec §6, C7): each side's shared run its WHOLE face and the two faces equal, within `TOUCH` (else
 *    `splineThroughLengths`); depth as above; no stops, no rect-region stops (§4a: the decider waives them); ONE slot per side,
 *    the through form (`worldSlot0`); a picked material on every slot, stopped or through;
 * 5. every planned slot confirmed by `miterSlotFaults`, the ONE decider (named by kind, the decider's order; a through slot's
 *    `meets` names the feature kind it meets, `throughMeetsKind`, in `splineThroughMeets`);
 * 6. one storage target per group (a Shape's users; a stored part's placements): every member must plan the same slots in
 *    stored form to 1e-9 (else `splineLinkedDisagree`), and every member is written the FIRST's (ids too);
 * 7. a corner across a definition's boundary (C14): every placement of the stored part on the definition's side must itself be
 *    splined by this plan;
 * 8. on the written trial: the link post-condition (no Shape split, inv 61's); then the recogniser ASSERTION (stretchers'
 *    pattern): every planned corner is a `splineJoints` joint with one pair per slot, or the planner throws.
 */
export function splinePlan(doc: SloydDocument, ids: readonly string[], f: SplineFields, scope?: SplineScope): SplinePlan | string {
  if (!f.through && !(Number.isInteger(f.count) && f.count >= 1 && f.count <= COUNT_MAX)) return SPLINE_COUNT;
  if (![f.kerf, f.depth, ...(f.through ? [] : f.stops), f.across ?? null].every(positiveOrAuto)) return SPLINE_SIZE_POSITIVE;
  if (f.material !== null && catalogOf(doc).get(f.material) === undefined) return SPLINE_MATERIAL_UNKNOWN;
  const kind: SlotKind = { through: f.through, material: f.material };
  const flat = flatDocument(doc);
  const all = findCorners(flat, ids);
  if (typeof all === 'string') return all;
  const sidesOf = (c: FoundCorner) => c.sides.map((x) => x.b.id);
  const found = scope ? all.filter((c) => scope.only(sidesOf(c))) : all;
  if (found.length === 0) return SPLINE_NO_CORNER;
  // Spline again (fu 771): a corner's kept values win where the caller passes them, else the fields (no scope: the fields).
  const keptOf = (c: FoundCorner): SplineKept => scope?.kept?.(sidesOf(c)) ?? {};
  const kindOf = (c: FoundCorner): SlotKind => {
    const k = keptOf(c);
    return { through: 'through' in k ? k.through! : kind.through, material: 'material' in k ? k.material! : kind.material };
  };
  for (const c of found) for (const s of c.sides) {
    // Biscuits spec §8.3 (C13, both ways): an end with biscuit slots says so, before the slot test would call it splined.
    if (miterSlotsOf(s.b).some((x) => x.end === s.end && isBiscuitSlot(x))) return splineAlreadyBiscuited(s.b.name, s.end);
    if (miterSlotsOf(s.b).some((x) => x.end === s.end)) return splineAlready(s.b.name, s.end);
    // Dowelled miters §9 (C8 both ways): an end with an entering bore refuses, as Dowel the miters refuses an end with slots.
    if (hasEnteringBore(s.b, s.end)) return splineAlreadyDowelled(s.b.name, s.end);
  }

  const rules: AutoRules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const floorTo = (x: number) => Math.floor(x * rules.per + 1e-9) / rules.per;
  const ceilTo = (x: number) => Math.ceil(x * rules.per - 1e-9) / rules.per;
  const counts = new Set<number>();
  const rowCounts = new Set<1 | 2>();

  // Per side, its planned slots (part-local) in shared order k = 0..N−1.
  const planned = new Map<string, PlannedEnd[]>();   // world id -> its planned ends
  for (const c of found) {
    const [A, B] = c.sides;
    const runLen = A.r[1] - A.r[0];
    const kept = keptOf(c);
    const ck = kindOf(c);
    const through = ck.through;
    // A kept STOPPED corner under a Through field (Spline again keeps each corner's kind) reads the stops: judged here.
    if (!through && f.through && !f.stops.every(positiveOrAuto)) return SPLINE_SIZE_POSITIVE;
    const N = through ? 1 : kept.count ?? f.count;
    counts.add(N);
    const kerf = kept.kerf ?? f.kerf ?? rules.kerf;
    // Across (fu 772): Auto centres the slot across the shared face (as before); a typed Across places it from the inside face.
    // Two rows (fu 798) are symmetric about the shared face's middle, so they take no typed place.
    const rows = kept.rows ?? f.rows ?? 1;
    rowCounts.add(rows);
    const across = 'across' in kept ? kept.across! : f.across ?? null;
    if (rows === 2 && across !== null) return SPLINE_ROWS_ACROSS;
    const placed = acrossPlace(c, across, kerf, rules.wall);
    if (typeof placed === 'string') return placed;
    const two = rows === 2 ? rowPlaces(c, kerf, rules, rowConsts(doc.units).web, leastRowDepth(doc.units)) : null;
    if (rows === 2 && two === null) return splineRowsTooThin(A.b.name, B.b.name);
    /** Each row's near edge on a side's face (row 0, then 1, the same world row on both sides). */
    const y0s: ((s: Side) => number)[] = two ?? [placed ?? ((s: Side) => (s.q[0] + s.q[1] - kerf) / 2)];
    // THROUGH (spec §6): each side's shared run must be its WHOLE face, and the two faces equally long (within `TOUCH`), or the
    // spline would stop inside one of them.
    if (through) {
      const whole = (s: Side) => Math.abs(s.r[0]) <= TOUCH && Math.abs(s.r[1] - s.f.U) <= TOUCH;
      if (!whole(A) || !whole(B) || Math.abs(A.f.U - B.f.U) > TOUCH) return splineThroughLengths(A.b.name, B.b.name);
    }
    const depth = kept.depth ?? f.depth ?? floorTo(Math.min(DEPTH_CAP, Math.min(A.b.thickness, B.b.thickness) / 2,
      ...c.sides.flatMap((s) => y0s.map((y0) => depthLimit(s, y0(s), kerf, rules.wall)))));
    // On a case corner a row near the outside face has little wood behind it: too shallow a pair of splines is no use (fu 798).
    if (rows === 2 && kept.depth === undefined && f.depth === null && depth < leastRowDepth(doc.units) - EPS) return splineRowsTooThin(A.b.name, B.b.name);
    // A typed Across whose place leaves Auto no depth inside the wall on either side (`depthLimit`, per side at the place).
    if (placed !== null && !(depth > 0)) return splineAcrossWall(A.b.name, B.b.name);
    // A through slot has no stops and no planned run (rectangular cut regions are the decider's: §4a waives them); one per row.
    const own = scope ? { kind: ck } : {};
    if (through) {
      const whole = (s: Side) => y0s.map((y0): SideSlot => ({ x0: 0, long: s.f.U, y0: y0(s), short: kerf, depth }));
      const hit = c.sides.find((s) => whole(s).some((p) => kerfInWay(s, p, rules.wall)));
      if (hit) return splineKeysInTheWay(hit.b.name, hit.end);
      for (const s of c.sides) planned.set(s.b.id, [...(planned.get(s.b.id) ?? []), { s, c, slots: whole(s), ...(rows === 2 ? { rows: [0, 1] } : {}), ...own }]);
      continue;
    }
    // SM-R14: the rectangular cut regions the slot run would meet (`cutStops`), then each stop over BOTH sides' prism corners.
    const pts = (s: Side) => y0s.flatMap((y0) => boxEnd(y0(s), kerf, depth));
    const band = (s: Side): [number, number] => { const ys = y0s.map((y0) => y0(s)); return [Math.min(...ys), Math.max(...ys) - Math.min(...ys) + kerf]; };
    const cuts = cutStops(c, (s) => runBox(s, ...band(s), depth), pts);
    if ('blocked' in cuts) return splineCutInTheWay(cuts.blocked);
    const { cutStop, cutPart } = cuts;
    // Fu 802: at a frame corner's long point the Auto stop also clears the kerfs in line with the slot.
    const keys = c.sides.map((s) => Math.max(...y0s.map((y0) => kerfStop(s, ...endAt(s, c.first), y0(s), kerf, rules.wall))));
    const stop = (which: 0 | 1) => f.stops[which === c.first ? 0 : 1]
      ?? ceilTo(Math.max(autoStopNeed(c, which, cutStop, pts), which === c.first ? Math.max(...keys) : 0) + rules.allowance);
    const [s0, s1] = [stop(0), stop(1)];
    // The slot length SNAPPED DOWN to the lattice (1/16", or 1 mm in a metric project; round 1's ruling), so equal corners write
    // bitwise-equal slots and one Splines row. On a FRAME corner the slots are laid from the `stops[0]` end (`c.first`, the long
    // point: geometry), slot k at its stop plus `2k·long` (never a running sum, inv 25), the snap's remainder joining the
    // `stops[1]` end. A CASE corner's `stops[0]` end is the lower one in the WORLD, so two placements of one part, one turned
    // over, laid them from opposite ends (D8, code review M4): there, with BOTH stops Auto, the remainder is split between the
    // two ends, each slot's inset from its nearer stop rounded DOWN (never past the stop; `symmetricRound` over the span between
    // the stops). A TYPED stop is a number the user chose: the slots start at it, as before.
    const long = floorTo((runLen - s0 - s1) / (2 * N - 1));
    const by = c.sides[keys[1]! > keys[0]! + EPS ? 1 : 0];
    // The keys are named only when the slots fit without them (else the miter is too short, keys or no keys).
    const plain = ceilTo(autoStopNeed(c, c.first, cutStop, pts) + rules.allowance);
    const first = c.first === 0 ? s0 : s1;
    const keysBind = f.stops[0] === null && first > plain && floorTo((runLen - s0 - s1 + first - plain) / (2 * N - 1)) > 0;
    if (keysBind && long < leastBeside(doc.units) - EPS) return splineKeysInTheWay(by.b.name, by.end);
    if (!(long > 0)) {
      return cutPart !== null ? splineCutInTheWay(cutPart) : splineTooShort(A.b.name, B.b.name);
    }
    const frame = slotMiter(A.b, A.end)!.along === 'width';
    const fromFirst = frame || f.stops[0] !== null || f.stops[1] !== null;
    const span = runLen - s0 - s1;
    const rem = span - (2 * N - 1) * long;
    const caseStarts = fromFirst ? [] : symmetricRound(span, Array.from({ length: N }, (_, k) => rem / 2 + 2 * k * long), long, floorTo).map((x) => s0 + x);
    for (const s of c.sides) {
      const slots = Array.from({ length: N }, (_, k): SideSlot[] => {
        // `from`: the slot's start along the run, from run[0]; slot k counted from the `stops[0]` end.
        const from = !fromFirst ? caseStarts[c.first === 0 ? k : N - 1 - k]!
          : c.first === 0 ? s0 + 2 * k * long : runLen - s1 - (2 * k + 1) * long;
        const x0 = s.dir === 1 ? s.r[0] + from : s.r[1] - from - long;
        return y0s.map((y0) => ({ x0, long, y0: y0(s), short: kerf, depth }));
      }).flat();
      // A case corner's kerfs run across the slot, so no stop clears them; a frame corner's typed stop is the decider's (SM-R14 (b)).
      if (!frame && slots.some((p) => kerfInWay(s, p, rules.wall))) return splineKeysInTheWay(s.b.name, s.end);
      planned.set(s.b.id, [...(planned.get(s.b.id) ?? []), { s, c, slots, ...(rows === 2 ? { rows: slots.map((_, i) => i % 2) } : {}), ...own }]);
    }
  }

  // Steps 5–8, shared with Biscuit the miters (`confirmSlots`, `finishSlotPlan`).
  const confirmed = confirmSlots(doc, flat, planned, kind, ({ name, x, fault, after, s, c, p }) => {
    if (kindOf(c).through && (fault === 'off-face' || fault === 'breaks-out') && miterSlotFaults(ownMiterOnly(after, x), x, doc.bandTypes)[0] !== fault)
      return splineThroughShaped(name, x.end, 'angle cut');
    if (fault !== 'meets') return splineFault(name, x.end, fault);
    // A through slot runs the whole miter: no stop to raise, so the kind it meets is named instead (spec §6).
    if (kindOf(c).through) {
      const kind = throughMeetsKind(after, x, doc.bandTypes);
      return kind === 'curve' || kind === 'edge profile' ? splineThroughShaped(name, x.end, kind) : splineThroughMeets(name, x.end, kind);
    }
    // Which stop to raise (SM-R14 (b)): the slot's half toward each run end, judged by the ONE decider (a diagnosis of the
    // planned slot, never a search over stop values); exactly one half meeting names its end's stop, else the plain sentence.
    const halves = ([0, 1] as const).filter((w) => {
      const low = (w === 0) === (s.dir === 1);   // run[w] sits at this side's low u
      const half: SideSlot = { ...p, x0: low ? p.x0 : p.x0 + p.long / 2, long: p.long / 2 };
      return miterSlotFaults(after, worldSlot0(doc, s, half, x.id, kindOf(c)), doc.bandTypes).includes('meets');
    });
    return halves.length === 1 ? splineMeetsAt(name, x.end, halves[0] === c.first ? 0 : 1) : splineFault(name, x.end, fault);
  });
  if (typeof confirmed === 'string') return confirmed;
  const parts = finishSlotPlan(doc, flat, found, planned, confirmed, SPLINE_PLAN_WORDS, splineJoints, 'splinePlan', 'spline joint');
  if (typeof parts === 'string') return parts;
  return { parts, corners: found.length, perCorner: counts.size === 1 ? [...counts][0]! : null, rows: rowCounts.size === 1 ? [...rowCounts][0]! : null };
}

/** The least Auto depth worth two rows (fu 798), inches: 3/16", 5 mm. */
const leastRowDepth = (units: SloydDocument['units']) => (units.display === 'metric-mm' ? 5 / 25.4 : 3 / 16);

/**
 * Two rows' places across a corner (fu 798; doubled loose tenons' layout, `rowDistance`): each row's centre the same distance from its own edge of
 * the shared face, on the grid, the walls and the web between as near equal as it allows, among the places with wood behind them for `least` of
 * depth on both sides (a case corner's outer row; with no such place, among all: a typed depth may still do); null when the rows do not fit. Rows are
 * told apart by WORLD place: row 0 is by side A's `q[0]` edge, which is a side's own far edge when its v runs against A's.
 */
function rowPlaces(c: FoundCorner, kerf: number, rules: AutoRules, web: number, least: number): ((s: Side) => number)[] | null {
  const [A] = c.sides;
  const w = A.q[1] - A.q[0];
  const rowsAt = (at: number) => ([0, 1] as const).map((row) => (s: Side) => ((row === 0) === (dot(s.v, A.v) >= 0) ? s.q[0] + at : s.q[1] - at) - kerf / 2);
  const deep = (at: number) => c.sides.every((s) => rowsAt(at).every((y0) => depthLimit(s, y0(s), kerf, rules.wall) >= least - EPS));
  const place = (ok?: (at: number) => boolean) => rowDistance(kerf / 2 + rules.wall, webBound(w, kerf, web), w, rules.per, w / 3 - kerf / 6, ok);
  const at = place(deep) ?? place();
  return at === null ? null : rowsAt(at);
}

/**
 * A typed Across's place (fu 772, ruling R4), per side, or null for Auto (centred), or a refusal. The distance `across` runs
 * from the miter's INSIDE (heel) face to the slot's near face, along the face's v: the inside face is the thickness side
 * opposite the long point (`miterLongSide`), and v runs toward +thickness, so on side `A` (the corner's side 0) the near face
 * sits at `across` from v = 0 when the long point is at thickness max, else at `V − across − kerf`. Side `B` takes the SAME
 * world line, read in its own face coordinates through world points (never a hand reflection, inv 44), so the two mouths
 * coincide and `splineJoints` pairs them; the stored flags are `worldSlot0`'s. Refusals: a FRAME corner (its miter slopes
 * across the width, so across its face lies no inside face: `splineAcrossFrame`); a slot running out of the shared face on
 * either side (`splineAcrossOut`); a mouth edge within `wall` of either edge of the shared face (`splineAcrossWall`).
 */
function acrossPlace(c: FoundCorner, across: number | null, kerf: number, wall: number): ((s: Side) => number) | null | string {
  if (across === null) return null;
  const [A, B] = c.sides;
  const ma = slotMiter(A.b, A.end)!;
  if (ma.along !== 'thickness') return splineAcrossFrame(A.b.name, B.b.name);
  const ya = miterLongSide(ma, A.b) === 'max' ? across : A.f.V - across - kerf;
  const yb = Math.min(...[ya, ya + kerf].map((y) => dot(sub(add(A.o, scale(A.v, y)), B.o), B.v)));
  const at = new Map<Side, number>([[A, ya], [B, yb]]);
  for (const s of c.sides) {
    const y = at.get(s)!;
    if (y < s.q[0] - EPS || y + kerf > s.q[1] + EPS) return splineAcrossOut(A.b.name, B.b.name);
  }
  for (const s of c.sides) {
    const y = at.get(s)!;
    if (y < s.q[0] + wall - EPS || y + kerf > s.q[1] - wall + EPS) return splineAcrossWall(A.b.name, B.b.name);
  }
  return (s) => at.get(s)!;
}

/** One planned end of a corner: its side, its corner and its slots (part-local, before any mirror flag), in shared order. */
export interface PlannedEnd {
  s: Side; c: FoundCorner; slots: SideSlot[]; /** each slot's row index, parallel to `slots` (absent: every slot row 0) */ rows?: number[];
  /** This end's slot kind when it differs per corner (Spline again's kept kind, fu 771); absent: the planner's one kind. */
  kind?: SlotKind;
}

/** The centre of a world slot's mouth (the mean of its mouth corners): how a recognised slot is matched to a planned one. */
const mouthCentre = (w: WorldSlot): V3 => {
  const n = w.mouth.length;
  return [0, 1, 2].map((a) => w.mouth.reduce((t, q) => t + q[a]!, 0) / n) as V3;
};
const sameCentre = (p: V3, q: V3) => [0, 1, 2].every((a) => Math.abs(p[a]! - q[a]!) <= TOUCH);

/** A part's mouth centre per slot id in the world, miter slots and face slots alike (null for a slot with no prism). */
export function slotMouthCentres(b: Board): Map<string, V3 | null> {
  const out = new Map<string, V3 | null>();
  for (const s of miterSlotsOf(b)) { const w = worldSlot(b, s); out.set(s.id, w ? mouthCentre(w) : null); }
  for (const s of biscuitSlotsOf(b)) out.set(s.id, mouthCentre({ id: s.id, through: false, biscuit: s.biscuit, mouth: faceSlotPrism(b, s).mouth.map((q) => world(b, q)), o: [0, 0, 0], n: [0, 0, 0] }));
  return out;
}

/** What a slot planner's step 5 refusal reads: the slotted part's display name, the planned world slot, its FIRST fault (the
 *  decider's order), the world part with every new slot on it, and the slot's side, corner and part-local numbers. */
export interface PlannedFault { name: string; x: MiterSlot; fault: MiterSlotFault; after: Board; s: Side; c: FoundCorner; p: SideSlot }

/** Step 5's result: the NEW world slots per planned world part, and the world parts they were planned on. */
export interface ConfirmedSlots { fresh: Map<string, MiterSlot[]>; world0: Board[]; byId: Map<string, Board> }

/**
 * Step 5 of a slot planner (Spline and Biscuit the miters): the world slots per planned part, ids minted (`worldSlot0`, the
 * stored form's flags), each confirmed by `miterSlotFaults`, the ONE decider, on the part with every new slot on it. The first
 * faulted slot refuses with `refuse`'s sentence (the planner's words, by kind).
 */
export function confirmSlots(
  doc: SloydDocument, flat: FlatDocument, planned: ReadonlyMap<string, PlannedEnd[]>, kind: SlotKind, refuse: (f: PlannedFault) => string,
): ConfirmedSlots | string {
  const world0 = worldParts(doc);
  const byId = new Map(world0.map((b) => [b.id, b]));
  const fresh = new Map<string, MiterSlot[]>();   // world id -> its NEW world slots
  for (const [id, ends] of planned) {
    const b = byId.get(id)!;
    const meta = ends.flatMap(({ s, c, slots, kind: own }) => slots.map((p) => ({ s, c, p, x: worldSlot0(doc, s, p, nextId(), own ?? kind) })));
    const added = meta.map((m) => m.x);
    const after = withMiterSlots(b, [...miterSlotsOf(b), ...added]);
    for (const { s, c, p, x } of meta) {
      const fault = miterSlotFaults(after, x, doc.bandTypes)[0];
      if (!fault) continue;
      return refuse({ name: flat.boards.find((w) => w.id === id)!.name, x, fault, after, s, c, p });
    }
    fresh.set(id, added);
  }
  return { fresh, world0, byId };
}

/** A slot planner's document-rule sentences (steps 6–8). */
export interface SlotPlanWords {
  linkedDisagree: (names: readonly string[]) => string;
  outsideDefinition: (name: string, definition: string) => string;
  linkSplit: (names: readonly string[]) => string;
}
const SPLINE_PLAN_WORDS: SlotPlanWords = { linkedDisagree: splineLinkedDisagree, outsideDefinition: splineOutsideDefinition, linkSplit: splineLinkSplit };

/**
 * Steps 6–8 of a slot planner (Spline and Biscuit the miters), every rule: one storage target per group (a Shape's users, or a
 * stored part's placements: C13's planned values compared at 1e-9, `agree`); C14, a corner across a definition's boundary needs
 * every placement of its stored part on the definition's side planned; the full new world parts; then on the written trial
 * (`writePlanned`) the link post-condition (inv 61's, reused: every Shape with two or more stored users keeps them all) and the
 * recogniser ASSERTION (stretchers' pattern): every planned corner is a `joints` joint with one pair per planned slot at `a`'s
 * end, or the planner throws (`who`: `<who>: <a> and <b> are not a <what>`). `confirmed.fresh` is mutated (each group written
 * the first member's slots).
 */
export function finishSlotPlan(
  doc: SloydDocument, flat: FlatDocument, found: readonly FoundCorner[], planned: ReadonlyMap<string, PlannedEnd[]>, confirmed: ConfirmedSlots,
  words: SlotPlanWords, joints: (flat: FlatDocument) => readonly { a: number; b: number; pairs: readonly { sa: string; sb: string; kind?: 'miter' | 'face' }[] }[], who: string, what: string,
): Map<string, Board> | string {
  const { fresh, world0, byId } = confirmed;
  // One storage target per group: a Shape's users, or a stored part's placements (C13's planned values compared at 1e-9).
  const nameOf = (id: string) => flat.boards.find((w) => w.id === id)?.name ?? byId.get(id)!.name;
  // C9: the world mouth centre of every planned slot, per end in planned order, BEFORE a group rewrites slots into canonical
  // order (a recognised slot is matched to a planned one by where it is, never by list position or id).
  const plannedAt = new Map<string, V3 | null>();   // `${part id}|${end}|${slot index}` -> mouth centre
  for (const [id, ends] of planned) {
    const b = byId.get(id)!;
    const added = fresh.get(id)!;
    const centres = slotMouthCentres(withMiterSlots(b, [...miterSlotsOf(b), ...added]));
    let at = 0;
    for (const { s, slots } of ends) for (let m = 0; m < slots.length; m += 1) plannedAt.set(`${id}|${s.end}|${m}`, centres.get(added[at++]!.id) ?? null);
  }
  const disagree = oneTargetPerGroup(doc, byId, fresh, (b, ss) => storedForm(doc, b, ss), agree, nameOf, words.linkedDisagree);
  if (disagree) return disagree;

  // C14: a corner across a definition's boundary needs every placement of its stored part on the definition's side planned.
  const outside = outsideDefinition(doc, world0, found.map(({ sides: [A, B] }) => [A.b, B.b] as const), planned, words.outsideDefinition);
  if (outside) return outside;

  const parts = new Map<string, Board>();
  for (const [id, added] of fresh) {
    const b = byId.get(id)!;
    parts.set(id, withMiterSlots(b, [...miterSlotsOf(b), ...added]));
  }
  const after = writePlanned(doc, parts);

  // The link post-condition (inv 61's, reused): every Shape with two or more stored users keeps them all.
  const split = linkSplit(doc, after, world0, nameOf, words.linkSplit);
  if (split) return split;

  // The recogniser asserts the planner's output (stretchers' pattern): every corner a joint, one pair per slot. Only MITER pairs
  // count (`kind` 'miter', or none: the spline and key recognisers' pairs carry no kind); a face pair is a separate
  // `biscuitJoints` entry (BB-R12) and never stands in for a mitered corner (BB-R29).
  const afterFlat = flatDocument(after);
  const index = new Map(afterFlat.boards.map((b, i) => [b.id, i]));
  const found0 = joints(afterFlat);
  for (const { sides: [A, B] } of found) {
    const [i, j] = [index.get(A.b.id)!, index.get(B.b.id)!];
    const miterPairs = found0.filter((x) => x.a === Math.min(i, j) && x.b === Math.max(i, j))
      .reduce((n, x) => n + x.pairs.filter((p) => p.kind === undefined || p.kind === 'miter').length, 0);
    const endA = planned.get(A.b.id)!.find((p) => p.s.end === A.end)!;
    const endB = planned.get(B.b.id)!.find((p) => p.s.end === B.end)!;
    const want = endA.slots.length;
    if (miterPairs === 0 || miterPairs !== want) throw new Error(`${who}: ${A.b.id} and ${B.b.id} are not a ${what}`);
    // C9: not only the count: slot m planned on A (same row, `rows`) is recognised as paired with the slot planned on B at m.
    const [ca, cb] = [slotMouthCentres(afterFlat.boards[i]!), slotMouthCentres(afterFlat.boards[j]!)];
    const pairs = found0.filter((x) => x.a === Math.min(i, j) && x.b === Math.max(i, j)).flatMap((x) => x.pairs.filter((p) => p.kind === undefined || p.kind === 'miter'));
    const [on, from] = i < j ? [ca, cb] : [cb, ca];   // `sa` is on the lower-indexed part
    for (let m = 0; m < want; m += 1) {
      const [pa, pb] = [plannedAt.get(`${A.b.id}|${A.end}|${m}`), plannedAt.get(`${B.b.id}|${B.end}|${m}`)];
      const [xa, xb] = i < j ? [pa, pb] : [pb, pa];
      const rowsAgree = (endA.rows?.[m] ?? 0) === (endB.rows?.[m] ?? 0);
      const ok = rowsAgree && !!xa && !!xb && pairs.some((p) => {
        const [qa, qb] = [on.get(p.sa), from.get(p.sb)];
        return !!qa && !!qb && sameCentre(qa, xa) && sameCentre(qb, xb);
      });
      if (!ok) throw new Error(`${who}: ${A.b.id} and ${B.b.id} are not a ${what}`);
    }
  }
  return parts;
}

/*
 * ---- The plan's document rules, shared by Spline the miters and Key the miters (keyed miters spec §7.3: "as `splinePlan`, every
 *      rule"): one storage target per group, C14, the link post-condition and the write. Each takes the planner's own
 *      sentence. ----
 */

/**
 * One storage target per group (spec §7.3, C13): a Shape's users, or a stored part's placements (`storageKey`). `fresh` maps a
 * planned world part to its NEW features in world form; `stored` turns a world part's features into its storage target's
 * form (its own inverse: the same call raises a stored form back); `same` compares two stored forms to 1e-9 (planned values,
 * inv 61's rule). Every member must plan the same features in stored form, IN ANY ORDER (fu 958: a turned copy meets its joints
 * end-reversed, so its list comes out in another order), matched as a MULTISET, item by item through `same` on single items;
 * else `refuse(names)`. Every member after the first is then written the FIRST's (ids too, in the first's order), raised into its
 * own flags, in `fresh` (mutated). Null when every group agrees.
 */
/**
 * D8, narrowed (code review R5): items `w` long laid along a run `[0, L]` at their EXACT starts (from the run's start,
 * ascending), each rounded as an INSET from its NEARER run end: the first half's starts from 0, the second half's far ends
 * from `L`, a lone middle item kept exact (the only place symmetric about the middle). For a run with NO geometric reference
 * end (a case miter's run, whose "first" end was the lower one in the WORLD): read from either end the layout is the same, so
 * two placements of one part, one turned or mirrored, plan the same numbers (M2, M4). A frame miter's run keeps its long
 * point (geometry; the bench text reads from it). `round` is the planner's own rounding.
 */
export function symmetricRound(L: number, starts: readonly number[], w: number, round: (x: number) => number): number[] {
  const N = starts.length;
  return starts.map((x, i) => (i < N - 1 - i ? round(x) : i > N - 1 - i ? L - round(L - x - w) - w : x));
}

/** Fu 958: `x` and `y` hold the same items as a multiset, by `same` on single items (each of `y` used once). In order first. */
function sameInAnyOrder<K>(x: readonly K[], y: readonly K[], same: (x: readonly K[], y: readonly K[]) => boolean): boolean {
  if (same(x, y)) return true;
  if (x.length !== y.length) return false;
  const used = new Array<boolean>(y.length).fill(false);
  return x.every((a) => {
    const j = y.findIndex((b, i) => !used[i] && same([a], [b]));
    if (j < 0) return false;
    used[j] = true;
    return true;
  });
}

export function oneTargetPerGroup<K extends object>(
  doc: SloydDocument, byId: ReadonlyMap<string, Board>, fresh: Map<string, K[]>, stored: (b: Board, ks: K[]) => K[],
  same: (x: readonly K[], y: readonly K[]) => boolean, nameOf: (id: string) => string, refuse: (names: readonly string[]) => string,
): string | null {
  const groupOf = (b: Board) => (b.shape !== undefined ? `shape:${b.shape}` : `key:${storageKey(doc, b.id)}`);
  const groups = new Map<string, string[]>();
  for (const id of fresh.keys()) {
    const g = groupOf(byId.get(id)!);
    groups.set(g, [...(groups.get(g) ?? []), id]);
  }
  for (const members of groups.values()) {
    const rep = members[0]!;
    const repStored = stored(byId.get(rep)!, fresh.get(rep)!);
    for (const m of members.slice(1)) {
      if (!sameInAnyOrder(stored(byId.get(m)!, fresh.get(m)!), repStored, same)) return refuse(members.map(nameOf));
      fresh.set(m, stored(byId.get(m)!, repStored.map((s) => ({ ...s }))));
    }
  }
  return null;
}

/** C14 (spec §7.3): a corner across a definition's boundary needs every placement of its stored part on the definition's side
 *  planned too (`planned` holds the planned world ids), else `refuse(part, definition)` for the first part that lacks it. */
export function outsideDefinition(
  doc: SloydDocument, world0: readonly Board[], corners: readonly (readonly [Board, Board])[], planned: { has(id: string): boolean },
  refuse: (name: string, definition: string) => string,
): string | null {
  for (const [A, B] of corners) {
    if (parentPath(A.id) === parentPath(B.id)) continue;
    for (const x of [A, B]) {
      const path = parentPath(x.id);
      if (path !== null && definitionCopy(doc, world0, x, planned)) return refuse(x.name, instanceAt(doc, path)?.name ?? path);
    }
  }
  return null;
}

/** THE definition-copy test (`outsideDefinition`'s, also read by joinery's loose-tenon trial, fu 905 r2 D1): world part `x` lies
 *  inside an assembly and ANOTHER world part not in `planned` is stored with it (`storageKey`), so a feature written to `x`'s
 *  storage reaches that other placement too. A part at the root, or in a definition placed once, is no copy. */
export function definitionCopy(doc: SloydDocument, world0: readonly Board[], x: Board, planned: { has(id: string): boolean } = new Set<string>()): boolean {
  if (parentPath(x.id) === null) return false;
  const key = storageKey(doc, x.id);
  return world0.some((w) => w.id !== x.id && storageKey(doc, w.id) === key && !planned.has(w.id));
}

/** The link post-condition (inv 61's, reused) on the written trial `after`: every Shape with two or more stored users keeps them
 *  all, else `refuse(users)`. */
export function linkSplit(
  doc: SloydDocument, after: SloydDocument, world0: readonly Board[], nameOf: (id: string) => string, refuse: (names: readonly string[]) => string,
): string | null {
  for (const sh of doc.shapes) {
    const users = world0.filter((w) => w.shape === sh.id);
    const keys = [...new Set(users.map((u) => storageKey(doc, u.id)))];
    if (keys.length < 2) continue;
    const now = new Set(users.map((u) => {
      const p = partAt(after, u.id);
      return p && 'shape' in p && !('length' in p) ? p.shape : `plain:${u.id}`;
    }));
    if (now.size > 1) return refuse(users.map((u) => nameOf(u.id)));
  }
  return null;
}

/** Write planned world parts (spec §7.3): `writeBackParts`, one `{ before, after }` per planned world part, with `keepWorld`
 *  (inv 46), so every placement of a definition and every user of a Shape follows. */
export function writePlanned(doc: SloydDocument, parts: ReadonlyMap<string, Board>): SloydDocument {
  const world = worldParts(doc);
  return writeBackParts(doc, [...parts].map(([id, after]) => ({ before: world.find((b) => b.id === id)!, after })));
}

/** Write a spline plan (spec §7.3): `writePlanned`. */
export function applySplines(doc: SloydDocument, plan: SplinePlan): SloydDocument {
  return writePlanned(doc, plan.parts);
}
