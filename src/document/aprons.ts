import type { AngleCut, Board, CutFrom, Dimension, HoleRow, SloydDocument } from './types';
import type { Units } from '../units/length';
import type { V3 } from './angleCuts';
import { DEFAULT_MATERIAL } from './types';
import { depthAtCross, keptHalfSpace } from './angleCuts';
import { axisFrame, snapStep } from './geometry';
import { createBoard } from './document';
import { nextId } from './ids';
import { uniqueName } from './names';
import { leanMap } from './lean';
import { mm } from './holes';
import { holeFaults } from './holeFaults';
import { socketFaultWords } from './holeText';
import { fromWorld, toWorld } from './snapPoints';
import { boreAlongAxis, boreEnds, boreRow, dowelLegRow, faceCrossing, partAxis, rungEntryOf, type WorldAxis } from './legSockets';
import { floorToGrid, holesKey, legRefusal, legsByTarget, rungLine, type StretcherLeg } from './stretchers';
import { isDowelPair } from './dowelJoints';
import { partBounds } from './worldBounds';
import { TOUCH } from './checkTolerances';
import { containerAt, displayNames, parentPath, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import {
  APRON_NOT_SQUARE, APRON_SIZE_POSITIVE, APRON_TOO_FEW, apronDifferentHoles, apronEndTooSteep, apronLegBoreFaulted, apronLinkNote,
  apronMirrored, apronOutOfReach, apronTaken, apronTooSteep,
} from './apronText';

/**
 * Aprons (fu 480; aprons spec §3): a plumb, on-edge apron between two upright legs, leaning or not, each end cut on its leg's
 * entry face plane and joined by dowels. Nothing new is stored: the apron is an ordinary on-edge part, unleaned, turned 0
 * (runs along world X) or 90 (along Z), its end cuts ordinary `AngleCut`s (`kind 'miter'`, `face 'length'`, `along` the
 * width; `across` when the leg cants across the apron, schema 25, inv 59). No → units (its sentences are `apronText.ts`');
 * deterministic apart from the fresh ids it mints (`nextId`: the end cuts', the apron's and its rows'). The FRAME
 * (`apronFrame`): the run, the section, the end cuts and the exact length; the ADD PLAN (`apronPlan`) builds the dowel bores
 * on it; the finder and the re-fit build on both.
 */

/** World comparisons (Global Constraints): every number comes through one `partAxis` and the placement, ~1e-15. */
const EPS = 1e-9;

/** The apron's frame (spec §3.1, §3.3): everything about the part but its holes. */
export interface ApronFrame {
  /** The world axis it runs along: X (0) or Z (2). */
  axis: 0 | 2;
  /** Its turn: 0 along X, 90 along Z (posture `on-edge`, unleaned). */
  rotation: 0 | 90;
  /** Its min corner (inv 2). */
  position: Board['position'];
  /** The long-point distance, EXACT (never rounded, spec §3.3). */
  length: number;
  /** Its end cuts, the `min` end's first; none on an end square to the run (an unleaned leg). */
  angleCuts: AngleCut[];
  /** Each end's leg entry face (`rungEntryOf`, toward the other leg), the apron's `min` end first. */
  entries: [{ face: Dimension; from: CutFrom }, { face: Dimension; from: CutFrom }];
  /** The world points where the centre line at `y_m` meets each leg's entry face, the apron's `min` end first. */
  ends: [V3, V3];
  /** Which of the two legs passed (0 the first, 1 the second) is at each end, the apron's `min` end first. */
  legOf: [0 | 1, 0 | 1];
}

const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** The world PRE-lean direction in which dimension `d`'s local coordinate grows (`axisFrame`, inv 44: a reversed axis runs
 *  along the world axis's negative). */
function dirOf(b: Board, d: Dimension): V3 {
  const v: V3 = [0, 0, 0];
  const frame = axisFrame(b);
  const i = frame.findIndex((a) => a.dim === d);
  v[i] = frame[i]!.reversed ? -1 : 1;
  return v;
}

/** `leg`'s `face` / `from` face as a world plane `n·x = c`, `n` its unit OUTWARD normal (the lean composed, R1). On an
 *  unleaned leg `n` is exactly a signed world axis, so a crossing on it is exact (`crossingAt`). */
function facePlane(leg: Board, face: Dimension, from: CutFrom): { n: V3; c: number } {
  const m = leanMap(leg);
  const d = dirOf(leg, face);
  const s = from === 'max' ? 1 : -1;
  const placed: V3 = [s * d[0], s * d[1], s * d[2]];
  const n = m ? m.applyDir(placed) : placed;
  const on = toWorld(leg, { length: 0, width: 0, thickness: 0, [face]: from === 'max' ? leg[face] : 0 });
  return { n: [n[0], n[1], n[2]], c: dot(n, on) };
}

/** Where the line through `q` parallel to world axis `k` crosses the plane `n·x = c`: its coordinate on `k`, solved for
 *  that one coordinate (no running sum, so a plane square to the run gives `c` itself, exactly). */
function crossingAt(pl: { n: V3; c: number }, q: V3, k: 0 | 2): number {
  const o = k === 0 ? 2 : 0;
  return (pl.c - pl.n[1] * q[1] - pl.n[o] * q[o]) / pl.n[k];
}

/** The section's four corner lines (spec §3.1): Y at the apron's bottom and top, the cross coordinate either side of the
 *  centre plane `cc`, each a point (its coordinate on the run axis `k` is ignored). */
function corners(k: 0 | 2, top: number, width: number, cc: number, thickness: number): V3[] {
  const out: V3[] = [];
  for (const y of [top - width, top]) for (const z of [cc - thickness / 2, cc + thickness / 2]) {
    const p: V3 = [0, y, 0];
    p[k === 0 ? 2 : 0] = z;
    out.push(p);
  }
  return out;
}

/** Whether world point `p` lies on the kept side of every one of `leg`'s angle cuts (`keptHalfSpace`; its level end cuts
 *  among them), to 1e-9: a top flush with a levelled top lies ON the plane and reaches. */
function keptByCuts(leg: Board, p: V3): boolean {
  const l = fromWorld(leg, p);
  const x: V3 = [l.length, l.width, l.thickness];
  return leg.angleCuts.every((c) => {
    const h = keptHalfSpace(leg, c);
    return h === null || dot(h.n, x) + h.d >= -EPS;
  });
}

/**
 * The apron's frame between upright legs `legA` and `legB` (spec §3.1, §3.3; Global Constraints), for a top at world Y
 * `o.top`, a section `o.width` (vertical) × `o.thickness` (horizontal) whose centre plane sits `o.offset` along the cross
 * axis from the axis points' midpoint (Add: 0; Fit again: the kept offset):
 * - the run (`rungLine`, the ONE run function) at the mid-height `y_m = top − width/2`;
 * - each end's cut plane IS the leg's entry face plane (`rungEntryOf`, toward the other leg), taken into the apron's own
 *   frame (`fromWorld`): its depths at the four section corners, fitted as a line through the through dimension's CENTRE
 *   along the width and, when the leg cants across the apron, an `across` slope (`levelPlan`'s form); a cut no corner is
 *   deeper than 1e-9 into is no cut (a square end);
 * - the stored `length` the long-point distance and the position the min side's long point, both EXACT.
 * Refusals, in order: out of reach (the axis, `rungLine`), not square (`APRON_NOT_SQUARE`), out of reach again (every
 * corner of each end section must cross the leg's entry face inside its rectangle, `faceCrossing`, AND lie on the kept side
 * of every leg angle cut, `keptHalfSpace`), then an end whose `across` slope passes 1 (`apronEndTooSteep`). `names` name the
 * legs (default their own names). `_units` is the document's: the frame does not depend on it.
 */
export function apronFrame(legA: Board, legB: Board, o: { top: number; width: number; thickness: number; offset: number },
  _units: Units, names: readonly [string, string] = [legA.name, legB.name]): ApronFrame | string {
  const legs = [legA, legB] as const;
  const ym = o.top - o.width / 2;
  const line = rungLine(legA, legB, ym, names, APRON_NOT_SQUARE);
  if (typeof line === 'string') return line;
  const k = line.axis;
  const c = k === 0 ? 2 : 0;
  const cc = line.p0[c] + o.offset;
  const sec = corners(k, o.top, o.width, cc, o.thickness);
  const centre: V3 = [0, ym, 0];
  centre[c] = cc;

  // Leg i's end: the plane, the corners' crossings (run coordinates) and the centre line's.
  const ends = legs.map((leg, i) => {
    const toward: V3 = [0, 0, 0];
    toward[k] = (i === 0 ? line.p1[k] - line.p0[k] : line.p0[k] - line.p1[k]) > 0 ? 1 : -1;
    const entry = rungEntryOf(leg, toward);
    const pl = facePlane(leg, entry.face, entry.from);
    const into: V3 = [0 - toward[0], 0 - toward[1], 0 - toward[2]];
    const at = (q: V3): V3 => { const p: V3 = [q[0], q[1], q[2]]; p[k] = crossingAt(pl, q, k); return p; };
    const reach = sec.every((q) => faceCrossing(leg, q, into, entry.face, entry.from) !== null && keptByCuts(leg, at(q)));
    return { leg, i, entry, toward, reach, corners: reach ? sec.map(at) : [], centre: reach ? at(centre) : centre };
  });
  for (const e of ends) if (!e.reach) return apronOutOfReach(names[e.i]!);

  // The world-min end's long point is its smallest run coordinate, the world-max end's its largest.
  const lowFirst = ends[0]!.toward[k] > 0;
  const [lo, hi] = lowFirst ? [ends[0]!, ends[1]!] : [ends[1]!, ends[0]!];
  const rLo = Math.min(...lo.corners.map((p) => p[k]));
  const rHi = Math.max(...hi.corners.map((p) => p[k]));
  const length = rHi - rLo;
  const position: Board['position'] = [0, o.top - o.width, 0];
  position[k] = rLo;
  position[c] = cc - o.thickness / 2;
  const rotation = k === 0 ? 0 : 90;
  const apron = createBoard({ posture: 'on-edge', rotation, length, width: o.width, thickness: o.thickness, position });

  // Each end in the apron's own frame: which length end it is, and its cut from the four corners' depths.
  const W = o.width;
  const T = o.thickness;
  const local = ends.map((e) => {
    const from: CutFrom = fromWorld(apron, e.centre).length < length / 2 ? 'min' : 'max';
    const depth = { s0t0: 0, s0t1: 0, s1t0: 0, s1t1: 0 };
    for (const p of e.corners) {
      const l = fromWorld(apron, p);
      const d = from === 'min' ? l.length : length - l.length;
      depth[`s${l.width < W / 2 ? 0 : 1}t${l.thickness < T / 2 ? 0 : 1}` as keyof typeof depth] = d;
    }
    return { e, from, depth };
  });
  const cuts: { cut: AngleCut | null; rise: number; i: number }[] = local.map(({ e, from, depth: D }) => {
    const square = Object.values(D).every((d) => Math.abs(d) <= EPS);
    // The depth is affine in the section (a plane): its slope across the thickness, and the centre line's depths.
    const b = ((D.s0t1 - D.s0t0) + (D.s1t1 - D.s1t0)) / (2 * T);
    const d0 = (D.s0t0 + D.s0t1) / 2;
    const d1 = (D.s1t0 + D.s1t1) / 2;
    const across = Math.abs(b) > EPS ? { rise: Math.abs(b), from: (b > 0 ? 'min' : 'max') as CutFrom } : undefined;
    const cut: AngleCut | null = square ? null : {
      id: nextId(), kind: 'miter', face: 'length', from, along: 'width', alongFrom: 'min', points: [[0, d0], [W, d1]],
      ...(across ? { across } : {}),
    };
    return { cut, rise: square ? 0 : Math.abs(b), i: e.i };
  });
  for (const x of cuts) if (x.rise > 1) return apronEndTooSteep(names[x.i]!);

  const order = local[0]!.from === 'min' ? [0, 1] : [1, 0];
  const [m0, m1] = order.map((j) => local[j]!) as [typeof local[0], typeof local[0]];
  return {
    axis: k, rotation, position, length,
    angleCuts: order.map((j) => cuts[j]!.cut).filter((x): x is AngleCut => x !== null),
    entries: [m0.e.entry, m1.e.entry],
    ends: [m0.e.centre, m1.e.centre],
    legOf: [m0.e.i as 0 | 1, m1.e.i as 0 | 1],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The add plan (spec §3.2, §3.4, §6.1): the apron part, its dowel bores and each leg's, the stagger, linked reuse.

const metric = (u: Units) => u.display === 'metric-mm';
/** Defaults (Global Constraints, spec §4), per the units. */
export const APRON_WIDTH = { imperial: 3, metric: mm(75) } as const;
export const APRON_THICKNESS = { imperial: 0.75, metric: mm(19) } as const;
export const APRON_DOWELS = 2;
export const APRON_DOWEL = { imperial: 3 / 8, metric: mm(10) } as const;
export const APRON_DEPTH = { imperial: 1, metric: mm(25) } as const;
/** The cap of `defaultLegDepth` (1", 25 mm). */
export const APRON_LEG_DEPTH_CAP = { imperial: 1, metric: mm(25) } as const;
const pick = (v: { imperial: number; metric: number }, u: Units) => (metric(u) ? v.metric : v.imperial);
export const apronWidth = (u: Units) => pick(APRON_WIDTH, u);
export const apronThickness = (u: Units) => pick(APRON_THICKNESS, u);
export const apronDowel = (u: Units) => pick(APRON_DOWEL, u);
export const apronDepth = (u: Units) => pick(APRON_DEPTH, u);

/** `n` grid steps (`snapStep`), metric as `n / 25.4` (snapToGrid's form, so a shift or depth of k mm is what a typed k gives). */
const steps = (n: number, u: Units) => (metric(u) ? n / 25.4 : n * snapStep(u));

/** Add apron's typed values (Global Constraints, spec §4). */
export interface ApronOptions {
  /** The apron's top face, world Y. */
  top: number;
  /** Its section: `width` vertical, `thickness` horizontal. */
  width: number;
  thickness: number;
  /** Dowels per end (a whole number, at least 1) and their diameter. */
  dowels: number;
  diameter: number;
  /** Each leg bore's depth along the bit from its mouth; each apron bore's depth into the WOOD from its end cut. */
  legDepth: number;
  apronDepth: number;
}

/** The add plan (spec §3, §6.1), as `StretcherPlan`. */
export interface ApronPlan {
  /** The new apron as a WORLD part (a fresh stored id; `Apron` through `uniqueName` among the legs' container's parts and
   *  assemblies, inv 8), its end cuts and one single-hole row per dowel per end: the store adds it to `container`. */
  apron: Board;
  /** The legs' container path: null for the root. */
  container: string | null;
  /** One entry per STORAGE target written, as `StretcherPlan.legs` (a reused row leaves its leg's list as it is). */
  legs: StretcherLeg[];
  /** One `apronLinkNote` per OTHER world part (not the two legs) whose resolved holes gain a row, world order. */
  notes: string[];
  /** The stations' shift from the centred bands (world Y, up positive): Add's search result, or the kept one. */
  stagger: number;
}

/** The planned bores at one end (the apron's `min` end first): the leg, the dowels' world lines, the leg rows and the
 *  apron rows (in-wood depth `apronDepth`, stored `depth` = the cut's waste run at the station + `apronDepth`). */
interface EndBores { leg: Board; toward: V3; lines: WorldAxis[]; legRows: Omit<HoleRow, 'id'>[]; apronRows: HoleRow[] }

/** The dowel stations' world Y at stagger `s` (spec §3.4): one centred in each of `n` equal width bands, top band first,
 *  all shifted by `s`. */
const stationYs = (top: number, width: number, n: number, s: number) =>
  Array.from({ length: n }, (_, j) => top - ((j + 0.5) * width) / n + s);

/** The direction (exactly ±X or ±Z) from end `i` toward the other end. */
function towardFrom(f: ApronFrame, i: 0 | 1): V3 {
  const v: V3 = [0, 0, 0];
  v[f.axis] = f.ends[1 - i]![f.axis] > f.ends[i]![f.axis] ? 1 : -1;
  return v;
}

/** Each end's bores at stagger `s`, or a refusal: the ONE tilt bound (`apronTooSteep`, naming the leg). `apron` is the
 *  hole-free part the frame gives. */
function boresAt(f: ApronFrame, apron: Board, legs: readonly [Board, Board], o: ApronOptions, s: number, nameOf: (b: Board) => string):
  [EndBores, EndBores] | string {
  const k = f.axis;
  const c = k === 0 ? 2 : 0;
  const u: V3 = [0, 0, 0];
  u[k] = 1;
  const cc = f.position[c] + o.thickness / 2;
  const out: EndBores[] = [];
  for (const i of [0, 1] as const) {
    const leg = legs[f.legOf[i]]!;
    const toward = towardFrom(f, i);
    const from: CutFrom = i === 0 ? 'min' : 'max';
    const cut = f.angleCuts.find((x) => x.from === from);
    const lines: WorldAxis[] = [];
    const legRows: Omit<HoleRow, 'id'>[] = [];
    const apronRows: HoleRow[] = [];
    for (const y of stationYs(o.top, o.width, o.dowels, s)) {
      const p: V3 = [0, y, 0];
      p[k] = f.ends[i][k];
      p[c] = cc;
      const line: WorldAxis = { p, u };
      const r = dowelLegRow(leg, line, toward, o.diameter, o.legDepth);
      if (typeof r === 'string') return apronTooSteep(nameOf(leg));
      // The apron's bore (Global Constraints: square, `face 'length'`, `from` that end): through THE bore core (`boreRow`,
      // inv 50), its mouth on the stock end at the station, its bit `toward` the other end; on the unleaned apron, turned 0 or
      // 90, the bit reads back exactly along the length, so no tilt key. Its stored depth: the waste run there plus the depth
      // in apron.
      const l = fromWorld(apron, p);
      const run = cut ? depthAtCross(cut, apron, l.width, o.thickness / 2) : 0;
      const mouth = toWorld(apron, { length: from === 'min' ? 0 : apron.length, width: l.width, thickness: o.thickness / 2 });
      const a = boreRow(apron, 'length', from, mouth, toward, o.diameter, run + o.apronDepth);
      lines.push(line);
      legRows.push(r);
      apronRows.push({ ...a, id: nextId() });
    }
    out.push({ leg, toward, lines, legRows, apronRows });
  }
  return [out[0]!, out[1]!];
}

/** Whether the existing single bore `r` of `leg` lies on `line` and overlaps the planned bore `planned` (of `leg`) along it
 *  by more than `TOUCH` (the stretchers' `enters` measure): the dowel would enter it without pairing (spec §6.1). */
function overlapsOnLine(leg: Board, r: HoleRow, planned: HoleRow, line: WorldAxis): boolean {
  if (r.count !== 1 || !boreAlongAxis(leg, r, line)) return false;
  const span = (row: HoleRow) => boreEnds(leg, row).map((q) => (q[0] - line.p[0]) * line.u[0] + (q[1] - line.p[1]) * line.u[1] + (q[2] - line.p[2]) * line.u[2]);
  const [a0, a1] = span(r) as [number, number];
  const [b0, b1] = span(planned) as [number, number];
  return Math.min(Math.max(a0, a1), Math.max(b0, b1)) - Math.max(Math.min(a0, a1), Math.min(b0, b1)) > TOUCH;
}

/** A refusal, and whether it is a leg bore's `meets-hole` fault (the stagger search tries the next shift on it). */
interface Refusal { sentence: string; meets?: true }

/** The stagger shifts to try (spec §3.4): `keep`'s first when given, then 0, +g, −g, +2g, −2g, … while every centre stays at
 *  least `d` from the apron's top and bottom faces (`|s| ≤ W/(2N) − d`, to 1e-9). Empty when even 0 does not fit. */
function shifts(o: ApronOptions, units: Units, keep?: number): number[] {
  const limit = o.width / (2 * o.dowels) - o.diameter;
  const fits = (s: number) => Math.abs(s) <= limit + EPS;
  const out: number[] = keep !== undefined && fits(keep) ? [keep] : [];
  for (let n = 0; fits(steps(n, units)); n += 1) {
    for (const s of n === 0 ? [0] : [steps(n, units), -steps(n, units)]) if (!out.some((x) => x === s)) out.push(s);
  }
  return out;
}

/**
 * Add apron's plan (aprons spec §3, §6.1) between the world parts `legIds` (`worldParts`' occurrence ids), every refusal
 * decided here, before anything is written, in this order (Global Constraints):
 * 1. a top, width, thickness, dowel diameter or depth not finite and more than zero, or a dowel count not a whole number of
 *    at least 1 (`APRON_SIZE_POSITIVE`);
 * 2. the legs' checks (`legRefusal`, the stretchers' ONE helper): a turned leg, the container, a mirrored copy
 *    (`apronMirrored`);
 * 3. the frame (`apronFrame`: out of reach, not square, out of reach again, end too steep);
 * 4. too few (`APRON_TOO_FEW`): even the centred bands put a dowel centre closer than `d` to the apron's top or bottom;
 * then for each stagger shift (`shifts`: `keep.stagger` first when given, then 0, +g, −g, …; Add's offset 0):
 * 5. each leg bore's tilt bound (`apronTooSteep`);
 * 6. reuse: a planned apron bore that makes a dowel pair (`isDowelPair`, THE recogniser) with an existing row of its leg
 *    REUSES that row when the row pairs with no OTHER world part, else `apronTaken` (naming the part it pairs with); a
 *    leg row on the dowel's line the planned leg bore would enter without pairing refuses `apronDifferentHoles`;
 * 7. `holeFaults` (THE decider, inv 50, `{ camPairs: false }`) on each NEW leg row on the legs' final rows, written on a
 *    trial document through `mapWorld` (so a linked leg's Shape carries both legs' rows): a fault refuses
 *    `apronLegBoreFaulted`, except that a `meets-hole` tries the next shift; when no shift clears, shift 0's sentence.
 * The apron is `on-edge`, unleaned, its frame's end cuts and one single-hole row per dowel per end (`from` that end); its
 * material the legs' when they share one, else the project default; its grain along its length (spec §3.2).
 */
export function apronPlan(doc: SloydDocument, legIds: [string, string], o: ApronOptions, keep?: { offset: number; stagger: number }):
  ApronPlan | string {
  const sizes = [o.top, o.width, o.thickness, o.diameter, o.legDepth, o.apronDepth];
  if (!sizes.every((v) => Number.isFinite(v) && v > 0) || !Number.isInteger(o.dowels) || o.dowels < 1) return APRON_SIZE_POSITIVE;
  const world = worldParts(doc);
  const legs = legIds.map((id) => {
    const w = world.find((b) => b.id === id);
    if (!w) throw new Error(`apronPlan: no part ${id}`);
    return w;
  }) as [Board, Board];
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  const legsRefuse = legRefusal(doc, legs, nameOf, apronMirrored);
  if (legsRefuse) return legsRefuse;
  const container = parentPath(legs[0].id);

  const f = apronFrame(legs[0], legs[1], { top: o.top, width: o.width, thickness: o.thickness, offset: keep?.offset ?? 0 },
    doc.units, [nameOf(legs[0]), nameOf(legs[1])]);
  if (typeof f === 'string') return f;
  const tries = shifts(o, doc.units, keep?.stagger);
  if (tries.length === 0) return APRON_TOO_FEW;

  const home = containerAt(doc, container)!;
  const base = createBoard({
    name: uniqueName('Apron', [...home.boards, ...home.instances]),
    posture: 'on-edge', rotation: f.rotation, length: f.length, width: o.width, thickness: o.thickness, position: f.position,
    grain: 'length', material: legs[0].material === legs[1].material ? legs[0].material : DEFAULT_MATERIAL,
    angleCuts: f.angleCuts,
  });

  let first: string | null = null;
  for (const s of tries) {
    const r = planAt(doc, world, legs, f, base, o, s, nameOf);
    if (!('sentence' in r)) {
      const before = new Map(world.map((b) => [b.id, b]));
      const notes = r.after.filter((b) => !legIds.includes(b.id) && JSON.stringify(b.holes) !== JSON.stringify(before.get(b.id)?.holes))
        .map((b) => apronLinkNote(nameOf(b)));
      return { apron: r.apron, container, legs: r.legs, notes, stagger: s };
    }
    first ??= r.sentence;
    if (!r.meets) return r.sentence;
  }
  return first!;
}

/** One stagger's plan (`apronPlan`'s steps 5–7): the apron with its rows, the legs' storage targets' full new lists, and
 *  the world after the trial writes; or the refusal. */
function planAt(doc: SloydDocument, world: readonly Board[], legs: readonly [Board, Board], f: ApronFrame, base: Board, o: ApronOptions,
  s: number, nameOf: (b: Board) => string): { apron: Board; legs: StretcherLeg[]; after: Board[] } | Refusal {
  const ends = boresAt(f, base, legs, o, s, nameOf);
  if (typeof ends === 'string') return { sentence: ends };
  const apron: Board = { ...base, holes: [...ends[0].apronRows, ...ends[1].apronRows] };

  let trial = doc;
  const placed: { legId: string; rowId: string }[] = [];
  const written = new Set<string>();
  for (const e of ends) {
    for (const [j, a] of e.apronRows.entries()) {
      const leg = e.leg;
      const pair = leg.holes.find((r) => isDowelPair(apron, a, leg, r));
      if (pair) {
        // Reused unless another part's dowel is already in it (stretchers ruling TFa): a second apron on the first.
        const holder = world.find((b) => b.id !== leg.id && b.holes.some((x) => isDowelPair(b, x, leg, pair)));
        if (holder) return { sentence: apronTaken(nameOf(holder)) };
        continue;
      }
      const row: HoleRow = { ...e.legRows[j]!, id: nextId() };
      if (leg.holes.some((r) => overlapsOnLine(leg, r, row, e.lines[j]!))) return { sentence: apronDifferentHoles(nameOf(leg)) };
      trial = mapWorld(trial, (ws) => ws.map((b) => (b.id === leg.id ? { ...b, holes: [...b.holes, row] } : b)));
      placed.push({ legId: leg.id, rowId: row.id });
      written.add(holesKey(doc, leg));
    }
  }

  // On the legs' final rows (both ends written: a Shape two legs share carries both), each new row's faults.
  const after = worldParts(trial);
  for (const { legId, rowId } of placed) {
    const leg = after.find((b) => b.id === legId)!;
    const faults = holeFaults(leg, leg.holes.find((r) => r.id === rowId)!, { camPairs: false });
    if (faults.length > 0) {
      const sentence = apronLegBoreFaulted(nameOf(leg), socketFaultWords(faults[0]!));
      return faults.some((x) => x.kind === 'meets-hole') ? { sentence, meets: true } : { sentence };
    }
  }
  // Then the apron's own rows (fix round 1, ruling C2), named by the apron: no shift helps them, so a fault refuses at once.
  for (const r of apron.holes) {
    const faults = holeFaults(apron, r, { camPairs: false });
    if (faults.length > 0) return { sentence: apronLegBoreFaulted(apron.name, socketFaultWords(faults[0]!)) };
  }

  return { apron, legs: legsByTarget(doc, legs, written, after), after };
}

/** The panel's default Top (Global Constraints, spec §4): the lower of the two legs' highest world Y (`partBounds`, the
 *  lean included), rounded DOWN to the drag grid (a flush top). */
export function defaultTop(doc: SloydDocument, legIds: [string, string]): number {
  const world = worldParts(doc);
  const top = Math.min(...legIds.map((id) => partBounds(world.find((b) => b.id === id)!).max[1]));
  return floorToGrid(top, doc.units);
}

/**
 * The panel's default Depth in leg (spec §3.4; fix round 1, ruling C1): the deepest grid step (`snapStep`; metric `k / 25.4`)
 * at most 1" (25 mm) at which, on each of the two legs, Add's planned bores at stagger 0 (offset 0, `dowelLegRow`) and a set
 * planned THE SAME WAY from an ADJACENT long face at the same heights — the same depth, diameter and stations, along the
 * other horizontal world axis through the leg's own axis point at the apron's mid-height (where a centred apron between it
 * and a symmetric neighbour runs) — are all fault-free by `holeFaults` (THE decider, inv 50, `{ camPairs: false }`), judged
 * on the leg with only those rows. Both adjacent faces are tried (the planner does not know which neighbour the leg has); a
 * face whose bores pass the tilt bound is skipped. The smaller over the two legs. When the frame refuses, or Add's own bore
 * is past the tilt bound (Add refuses either way), the cap; when not even one step is clear, one step.
 */
export function defaultLegDepth(doc: SloydDocument, legIds: [string, string],
  o: Pick<ApronOptions, 'top' | 'width' | 'thickness' | 'dowels' | 'diameter'>): number {
  const units = doc.units;
  const cap = Math.round(pick(APRON_LEG_DEPTH_CAP, units) / snapStep(units));
  const world = worldParts(doc);
  const legs = legIds.map((id) => world.find((b) => b.id === id)!) as [Board, Board];
  const f = apronFrame(legs[0], legs[1], { top: o.top, width: o.width, thickness: o.thickness, offset: 0 }, units);
  if (typeof f === 'string' || !Number.isInteger(o.dowels) || o.dowels < 1) return steps(cap, units);
  const k = f.axis;
  const c = k === 0 ? 2 : 0;
  const ys = stationYs(o.top, o.width, o.dowels, 0);
  const along = (axis: 0 | 2, s: 1 | -1): V3 => { const v: V3 = [0, 0, 0]; v[axis] = s; return v; };
  let n = cap;
  for (const i of [0, 1] as const) {
    const leg = legs[f.legOf[i]]!;
    const toward = towardFrom(f, i);
    // The leg's axis point at the mid-height (`partAxis`, as `rungLine` takes it; the frame passed, so it reaches).
    const ax = partAxis(leg);
    const t = (o.top - o.width / 2 - ax.p[1]) / ax.u[1];
    const at: V3 = [ax.p[0] + t * ax.u[0], 0, ax.p[2] + t * ax.u[2]];
    // Each candidate depth: null when Add's own bore is too steep, else whether every adjacent face is clear.
    const clear = (depth: number): boolean | null => {
      const mine: HoleRow[] = [];
      for (const y of ys) {
        const p: V3 = [0, y, 0];
        p[k] = f.ends[i][k];
        p[c] = f.position[c] + o.thickness / 2;
        const r = dowelLegRow(leg, { p, u: along(k, 1) }, toward, o.diameter, depth);
        if (typeof r === 'string') return null;
        mine.push({ ...r, id: `own${mine.length}` });
      }
      for (const s of [1, -1] as const) {
        const theirs: HoleRow[] = [];
        for (const y of ys) {
          const p: V3 = [at[0], y, at[2]];
          const r = dowelLegRow(leg, { p, u: along(c as 0 | 2, 1) }, along(c as 0 | 2, s), o.diameter, depth);
          if (typeof r === 'string') break;
          theirs.push({ ...r, id: `adj${theirs.length}` });
        }
        if (theirs.length < ys.length) continue;
        const trial = { ...leg, holes: [...mine, ...theirs] };
        if (trial.holes.some((r) => holeFaults(trial, r, { camPairs: false }).length > 0)) return false;
      }
      return true;
    };
    while (n > 1) {
      const ok = clear(steps(n, units));
      if (ok === null) return steps(cap, units);
      if (ok) break;
      n -= 1;
    }
  }
  return steps(n, units);
}
