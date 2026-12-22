import { halfTurnInPlace } from './frames';
import type { AngleCut, BandType, Board, CutFrom, Dimension, DominoSize, FlatDocument, HardwareType, HoleRow, Mortise, RectTenon, Shape, SloydDocument } from './types';
import type { Units } from '../units/length';
import type { V3 } from './angleCuts';
import { DEFAULT_MATERIAL } from './types';
import { depthAtCross, keptHalfSpace } from './angleCuts';
import { axisFrame, boardExtents, snapStep, snapToGrid } from './geometry';
import { createBoard } from './document';
import { addedOverlaps } from './designCheck';
import { worldBodyFaces } from './leanContacts';
import { nextId } from './ids';
import { uniqueName } from './names';
import { newDowelType } from './hardware';
import { degreesOf, leanMap, leans, swingOf, swings } from './lean';
import { mm } from './holes';
import { isTilted } from './holeTilt';
import { entryWoodDepth, holeFaults } from './holeFaults';
import { socketFaultWords } from './holeText';
import { fromWorld, toWorld } from './snapPoints';
import { boreAlongAxis, boreEnds, boreRow, dowelLegRow, faceCrossing, partAxis, rungEntryOf, type WorldAxis } from './legSockets';
import { bodySpans, diagonalLine, floorToGrid, holesKey, legRefusal, legsByTarget, rowsAgree, rungLine, type StretcherLeg } from './stretchers';
import { dowelMouth, dowelRow, isDowelPair } from './dowelJoints';
import { builtTenons } from './roundTenons';
import { seatedIn } from './tenonJoints';
import { partBounds } from './worldBounds';
import { withinTiltBound } from './holeTilt';
import { flatMortiseFaults, fromOtherFace, hasStep, isFlared, isThrough, mortiseClearance, mortiseDepth, mortiseFrame, mortisesAgree, mortisesOf, sameMortiseBox, withMortises } from './mortises';
import { claimedMortises, dominoOf, looseOldMortises, looseTenonJoints, looseTenonOf } from './looseTenons';
import { builtRectTenons, hasHaunch, hasRectTenons, rectTenonCorners, rectTenonFaults, rectTenonsOf, sameRectTenon, sectionOf, withRectTenons } from './rectTenons';
import { mortiseJointsOf, seatedInMortise, seatSide, type SeatSide } from './mortiseJoints';
import { TOUCH } from './checkTolerances';
import { containerAt, displayNames, flatDocument, joinPath, lastSegment, parentPath, resolvedPartAt, worldParts } from './tree';
import { plainOf } from './shapes';
import { insertItems } from './treeOps';
import { buttJoints, type ButtJoint } from './biscuits';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';
import { looseLeaning } from './looseTenonText';
import { mapWorld, storageKey, updateContainer } from './treeEdit';
import {
  APRON_NOT_SQUARE, APRON_SIZE_POSITIVE, APRON_TOO_FEW, apronAmbiguous, apronClosureDisagrees, apronDifferentHoles, apronEndTooSteep,
  apronBoreFaulted, apronLegBoreFaulted, apronLinkedDisagree, apronLinkNote, apronOverlapNote, apronMirrored, apronOutOfReach, apronTaken, apronTooSteep, apronTurned,
  APRON_SET_BACK_NO_MIDDLE, APRON_SET_BACK_OFF_LEGS, APRON_SET_BACK_RANGE, APRON_SHOULDER_RANGE, APRON_TENON_OFFSET_RANGE, APRON_TENON_SIZE_POSITIVE, apronDifferentMortise, apronMortiseFaulted, apronMortiseLinkNote, apronMortiseTooSteep,
  apronMortiseWords, apronTenonFaulted, apronTenonWords, apronAmbiguousMortise, apronLinkedTenons, apronSide, type ApronSide,
  apronLinkedOutsides, apronThroughLeaning, apronThroughShared, apronAngleNote, apronAtCorner, apronThroughAngled, APRON_LOOSE_ANGLED, APRON_ROUND_ANGLED,
  apronLinkedSeated, apronHaunchUnkept, apronHaunchAngle, apronLooseNoJoint, apronLooseSkipped, apronLooseUnpaired, apronLooseDifferentMortise, apronLooseLinkedMeet, apronLooseInUse,
} from './apronText';
import { MORTISE_FIT_ROUND_TILTED } from './rectTenonText';
import { dot } from './vec';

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
  /** A DIAGONAL's (fu 679): the run's unit direction, positive along `axis` (then the NEARER world axis), and the apron's
   *  `swing`. Absent on a square run, whose numbers are the axis-aligned ones exactly. */
  u?: V3;
  swing?: number;
}

/** A level run as the planner measures along and across it (fu 679, diagonal aprons spec A1): a square one's coordinates are
 *  the world's own (`axis` and the other horizontal axis), read and written as they are; a diagonal's are the dot products with
 *  `u` and with the horizontal square to it, positive toward the positive cross axis. Every "along the run" and "across the
 *  run" number goes through `runAt` / `crossAt` and back through `runPoint`. */
interface Run { axis: 0 | 2; u?: V3 }
const crossAxisOf = (r: Run): 0 | 2 => (r.axis === 0 ? 2 : 0);
const runDir = (r: Run, s: 1 | -1): V3 => {
  if (r.u) return [s * r.u[0], 0, s * r.u[2]];
  const v: V3 = [0, 0, 0];
  v[r.axis] = s;
  return v;
};
const crossDir = (r: Run): V3 => {
  if (r.u) return r.axis === 0 ? [0 - r.u[2], 0, r.u[0]] : [r.u[2], 0, 0 - r.u[0]];
  const v: V3 = [0, 0, 0];
  v[crossAxisOf(r)] = 1;
  return v;
};
const runAt = (r: Run, p: V3): number => (r.u ? p[0] * r.u[0] + p[2] * r.u[2] : p[r.axis]);
const crossAt = (r: Run, p: V3): number => {
  if (!r.u) return p[crossAxisOf(r)];
  const v = crossDir(r);
  return p[0] * v[0] + p[2] * v[2];
};
const runPoint = (r: Run, along: number, y: number, cross: number): V3 => {
  if (r.u) {
    const v = crossDir(r);
    return [along * r.u[0] + cross * v[0], y, along * r.u[2] + cross * v[2]];
  }
  const p: V3 = [0, y, 0];
  p[r.axis] = along;
  p[crossAxisOf(r)] = cross;
  return p;
};
/** The run along the level direction `d` when it is off both world axes (its unit taken positive along the nearer), else the
 *  square run along `axis`. */
function runAlong(d: V3, axis: 0 | 2): Run {
  const n = Math.hypot(d[0], d[2]);
  if (Math.abs(d[0]) <= EPS * n || Math.abs(d[2]) <= EPS * n) return { axis };
  const k = Math.abs(d[0]) >= Math.abs(d[2]) ? 0 : 2;
  const s = (d[k] > 0 ? 1 : -1) / n;
  return { axis: k, u: [s * d[0], 0, s * d[2]] };
}
/** The run an apron's own length lies along. */
const ownRun = (apron: Board, axis: 0 | 2): Run => (swings(apron) ? runAlong(partAxis(apron).u, axis) : { axis });

/** The swing (`lean.ts`: a slope from the turned frame) of a part running along `r`, turned 0 along X and 90 along Z. */
const swingAlong = (r: Run): { swing?: number } =>
  (r.u ? { swing: r.axis === 0 ? 0 - r.u[2] / r.u[0] : r.u[0] / r.u[2] } : {});

/** The line between two upright legs at height `h` (diagonal aprons spec A1): `rungLine`, and only its not-square answer the
 *  legs' own axis points (`diagonalLine`, the ONE diagonal line). */
function apronLine(legA: Board, legB: Board, h: number, names: readonly [string, string]): { p0: V3; p1: V3; run: Run } | string {
  const square = rungLine(legA, legB, h, names, APRON_NOT_SQUARE);
  if (typeof square !== 'string') return { p0: square.p0, p1: square.p1, run: { axis: square.axis } };
  const d = square === APRON_NOT_SQUARE ? diagonalLine(legA, legB, h) : null;
  return d ? { p0: d.p0, p1: d.p1, run: runAlong(d.u!, d.axis) } : square;
}

/** `position` (inv 2, inv 57: the PRE-swing min corner) of an on-edge part running along the diagonal `r` whose box's centre,
 *  the swing's pivot, is `c`. */
function cornerAbout(r: Run, c: V3, length: number, width: number, thickness: number): Board['position'] {
  const e: V3 = r.axis === 0 ? [length, width, thickness] : [thickness, width, length];
  return [c[0] - e[0] / 2, c[1] - e[1] / 2, c[2] - e[2] / 2];
}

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

/** Where the line through `q` along the run crosses the plane `n·x = c`: its coordinate along the run. On a square run (world
 *  axis `k`) solved for that one coordinate (no running sum, so a plane square to the run gives `c` itself, exactly). */
function crossingAt(pl: { n: V3; c: number }, q: V3, r: Run): number {
  if (r.u) return runAt(r, q) + (pl.c - dot(pl.n, q)) / dot(pl.n, r.u);
  const k = r.axis;
  const o = k === 0 ? 2 : 0;
  return (pl.c - pl.n[1] * q[1] - pl.n[o] * q[o]) / pl.n[k];
}

/** The section's four corner lines (spec §3.1): Y at the apron's bottom and top, the cross coordinate either side of the
 *  centre plane `cc`, each a point (its coordinate along the run is ignored). */
function corners(r: Run, top: number, width: number, cc: number, thickness: number): V3[] {
  const out: V3[] = [];
  for (const y of [top - width, top]) for (const z of [cc - thickness / 2, cc + thickness / 2]) out.push(runPoint(r, 0, y, z));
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
 * - legs not square to each other (diagonal aprons spec, fu 679): the run is the line between their axis points, the part turned to
 *   the nearer axis with a `swing`. Its end planes are the legs' faces all the same, so a corner may OVERHANG a leg's edge without
 *   entering the leg: only the centre line must meet the entry face (`apronAtCorner`), and the joints' deciders judge the mouths.
 * Refusals, in order: out of reach (the axis, `rungLine`), one plan point (`APRON_NOT_SQUARE`), out of reach again (every
 * corner of each end section must cross the leg's entry face inside its rectangle, `faceCrossing`, AND lie on the kept side
 * of every leg angle cut, `keptHalfSpace`), then an end whose `across` slope passes 1 (`apronEndTooSteep`). `names` name the
 * legs (default their own names). `_units` is the document's: the frame does not depend on it.
 */
export function apronFrame(legA: Board, legB: Board, o: { top: number; width: number; thickness: number; offset: number },
  _units: Units, names: readonly [string, string] = [legA.name, legB.name]): ApronFrame | string {
  const legs = [legA, legB] as const;
  const ym = o.top - o.width / 2;
  const line = apronLine(legA, legB, ym, names);
  if (typeof line === 'string') return line;
  const run = line.run;
  const k = run.axis;
  const c = crossAxisOf(run);
  const cc = crossAt(run, line.p0) + o.offset;
  const sec = corners(run, o.top, o.width, cc, o.thickness);
  const centre = runPoint(run, 0, ym, cc);

  // Leg i's end: the plane, the corners' crossings (run coordinates) and the centre line's.
  const ends = legs.map((leg, i) => {
    const ahead = runAt(run, line.p1) - runAt(run, line.p0);
    const s = (i === 0 ? ahead : 0 - ahead) > 0 ? 1 : -1;
    const toward = runDir(run, s);
    const entry = rungEntryOf(leg, toward);
    const pl = facePlane(leg, entry.face, entry.from);
    const into: V3 = [0 - toward[0], 0 - toward[1], 0 - toward[2]];
    const at = (q: V3): V3 => {
      if (run.u) return runPoint(run, crossingAt(pl, q, run), q[1], crossAt(run, q));
      const p: V3 = [q[0], q[1], q[2]];
      p[k] = crossingAt(pl, q, run);
      return p;
    };
    const onFace = (q: V3) => faceCrossing(leg, q, into, entry.face, entry.from) !== null;
    const reach = sec.every((q) => {
      if (!run.u) return onFace(q) && keptByCuts(leg, at(q));
      const p = at(q);
      const l = fromWorld(leg, p).length;
      return l >= -EPS && l <= leg.length + EPS && keptByCuts(leg, p);
    });
    const corner = run.u !== undefined && !onFace(centre);
    return { leg, i, entry, s, reach, corner, corners: reach ? sec.map(at) : [], centre: reach ? at(centre) : centre };
  });
  for (const e of ends) if (e.corner) return apronAtCorner(names[e.i]!);
  for (const e of ends) if (!e.reach) return apronOutOfReach(names[e.i]!);

  // The world-min end's long point is its smallest run coordinate, the world-max end's its largest.
  const lowFirst = ends[0]!.s > 0;
  const [lo, hi] = lowFirst ? [ends[0]!, ends[1]!] : [ends[1]!, ends[0]!];
  const rLo = Math.min(...lo.corners.map((p) => runAt(run, p)));
  const rHi = Math.max(...hi.corners.map((p) => runAt(run, p)));
  const length = rHi - rLo;
  let position: Board['position'] = [0, o.top - o.width, 0];
  position[k] = rLo;
  position[c] = cc - o.thickness / 2;
  if (run.u) position = cornerAbout(run, runPoint(run, (rLo + rHi) / 2, ym, cc), length, o.width, o.thickness);
  const rotation = k === 0 ? 0 : 90;
  const swing = swingAlong(run);
  const apron = createBoard({ posture: 'on-edge', rotation, ...swing, length, width: o.width, thickness: o.thickness, position });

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
    ...(run.u ? { u: run.u, ...swing } : {}),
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
  /** The joint (apron tenons spec §4.2): absent or `'dowels'`, so every existing caller is unchanged. */
  joint?: 'dowels';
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
  /** fu 676: Add's typed set-back, the apron's distance INWARD from centred on the legs (toward the middle of the piece,
   *  `setBackOffset`). Absent or 0: centred, byte for byte as before. */
  setBack?: number;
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
  /** The loose branch (apron loose tenon spec §5.3, inv 55): the marked Domino hardware types the plan needs that no type is
   *  marked with yet; the dowel branch on Add (fu 677): the marked dowel type of its diameter when none is. Appended in the SAME
   *  `edit()`; absent when none. */
  newTypes?: HardwareType[];
}

/** Add apron's loose-tenon joint (apron loose tenon spec §5.1): the section, and the loose planner's three picks; Thickness,
 *  Width, Depth, Count and Rows are Auto (Loose tenon again takes typed ones afterwards). */
export interface LooseApronOptions {
  joint: 'loose';
  top: number;
  width: number;
  thickness: number;
  /** A bought Domino size, or null for shop-made. */
  domino: DominoSize | null;
  /** A picked tenon material id, or null for Same as the part. */
  material: string | null;
  /** `'round'` for round-ended shop-made mortises; null square (a Domino is round by its size). */
  ends: 'round' | null;
  /** fu 676: as `ApronOptions.setBack`. */
  setBack?: number;
}

/** The planned bores at one end (the apron's `min` end first): the leg, the dowels' world lines, the leg rows and the
 *  apron rows (in-wood depth `apronDepth`, stored `depth` = the cut's waste run at the station + `apronDepth`). */
interface EndBores { leg: Board; toward: V3; lines: WorldAxis[]; legRows: Omit<HoleRow, 'id'>[]; apronRows: HoleRow[] }

/** The dowel stations' world Y at stagger `s` (spec §3.4): one centred in each of `n` equal width bands, top band first,
 *  all shifted by `s`. */
const stationYs = (top: number, width: number, n: number, s: number) =>
  Array.from({ length: n }, (_, j) => top - ((j + 0.5) * width) / n + s);

/** The direction (exactly ±X or ±Z on a square run) from end `i` toward the other end. */
const towardFrom = (f: ApronFrame, i: 0 | 1): V3 => runDir(f, runAt(f, f.ends[1 - i]!) > runAt(f, f.ends[i]!) ? 1 : -1);

/** The frame's centre plane, across the run. */
const planeOf = (f: ApronFrame, thickness: number): number =>
  (f.u ? crossAt(f, f.ends[0]) : f.position[crossAxisOf(f)] + thickness / 2);

/** Each end's bores at stagger `s`, or a refusal: the ONE tilt bound (`apronTooSteep`, naming the leg). `apron` is the
 *  hole-free part the frame gives. */
function boresAt(f: ApronFrame, apron: Board, legs: readonly [Board, Board], o: ApronOptions, s: number, nameOf: (b: Board) => string):
  [EndBores, EndBores] | string {
  const u = runDir(f, 1);
  const cc = planeOf(f, o.thickness);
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
      const p = runPoint(f, runAt(f, f.ends[i]), y, cc);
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
      // A diagonal's bit is along the length too, by construction: the swing's arithmetic leaves a slope of ~1e-16, dropped.
      const { tiltAlong: _s, tiltAcross: _t, ...a } = boreRow(apron, 'length', from, mouth, toward, o.diameter, run + o.apronDepth);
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
 * Add apron's plan (aprons spec §3, §6.1) between the world parts `legIds` (`worldParts`' occurrence ids). With `o.joint`
 * `'tenons'` it is the tenon branch (`tenonPlan`, apron tenons spec §4.1); otherwise (`joint` absent or `'dowels'`) the dowels,
 * every refusal decided here, before anything is written, in this order (Global Constraints):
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
 *    `apronLegBoreFaulted`, except that a `meets-hole` tries the next shift; when no shift clears, the FIRST try's sentence
 *    (shift 0 on Add, the kept stagger on Fit). Only the first try's other refusal (steps 5–7, or the apron's own rows) stops
 *    at once; a LATER shift's refusal of any kind tries the next shift (fu 696, the user's ruling).
 * `except` (Fit again only, ruling C5): world ids never counted as the "other part" of step 6's taken check — the closure's
 * members, whose own rows the re-fit re-plans (without it a fitted member would refuse `apronTaken` naming itself).
 * The apron is `on-edge`, unleaned, its frame's end cuts and one single-hole row per dowel per end (`from` that end); its
 * material the legs' when they share one, else the project default; its grain along its length (spec §3.2).
 */
export function apronPlan(doc: SloydDocument, legIds: [string, string], o: ApronOptions | TenonApronOptions | LooseApronOptions,
  keep?: { offset: number; stagger: number; name?: string } | TenonKeep, except?: ReadonlySet<string>): ApronPlan | string {
  if (o.joint === 'tenons') return tenonPlan(doc, legIds, o, keep, except);
  if (o.joint === 'loose') return loosePlan(doc, legIds, o);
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

  const f = keep ? apronFrame(legs[0], legs[1], { top: o.top, width: o.width, thickness: o.thickness, offset: keep.offset },
    doc.units, [nameOf(legs[0]), nameOf(legs[1])]) : addFrame(doc, legs, legIds, o, [nameOf(legs[0]), nameOf(legs[1])]);
  if (typeof f === 'string') return f;
  const tries = shifts(o, doc.units, keep && 'stagger' in keep ? keep.stagger : undefined);
  if (tries.length === 0) return APRON_TOO_FEW;

  const home = containerAt(doc, container)!;
  const base = createBoard({
    name: keep?.name ?? uniqueName('Apron', [...home.boards, ...home.instances]),
    posture: 'on-edge', rotation: f.rotation, ...swingOf(f), length: f.length, width: o.width, thickness: o.thickness, position: f.position,
    grain: 'length', material: legs[0].material === legs[1].material ? legs[0].material : DEFAULT_MATERIAL,
    angleCuts: f.angleCuts,
  });

  // fu 696 (the user's ruling, 2026-12-10: keep searching): only the FIRST try's non-`meets-hole` refusal stops at once; a LATER
  // shift's refusal of any kind means that shift does not clear, so the next is tried. None clears: the first try's sentence.
  let first: string | null = null;
  for (const s of tries) {
    const r = planAt(doc, world, legs, f, base, o, s, nameOf, except);
    if (!('sentence' in r)) {
      const before = new Map(world.map((b) => [b.id, b]));
      const notes = r.after.filter((b) => !legIds.includes(b.id) && JSON.stringify(b.holes) !== JSON.stringify(before.get(b.id)?.holes))
        .map((b) => apronLinkNote(nameOf(b)));
      // fu 677: Add (never Fit) brings the marked dowel type of its diameter, in the SAME edit.
      const type = keep ? null : newDowelType(doc, o.diameter);
      return { apron: r.apron, container, legs: r.legs, notes: [...angleNotes(f), ...notes], stagger: s, ...(type ? { newTypes: [type] } : {}) };
    }
    if (first === null) {
      first = r.sentence;
      if (!r.meets) return r.sentence;
    }
  }
  return first!;
}

/** What Add says of a diagonal apron's angle, as Add stretcher does. */
const angleNotes = (f: ApronFrame): string[] => (f.swing === undefined ? [] : [apronAngleNote(degreesOf(Math.abs(f.swing)))]);

/** One stagger's plan (`apronPlan`'s steps 5–7): the apron with its rows, the legs' storage targets' full new lists, and
 *  the world after the trial writes; or the refusal. */
function planAt(doc: SloydDocument, world: readonly Board[], legs: readonly [Board, Board], f: ApronFrame, base: Board, o: ApronOptions,
  s: number, nameOf: (b: Board) => string, except?: ReadonlySet<string>): { apron: Board; legs: StretcherLeg[]; after: Board[] } | Refusal {
  const ends = boresAt(f, base, legs, o, s, nameOf);
  if (typeof ends === 'string') return { sentence: ends };
  const apron: Board = { ...base, holes: [...ends[0].apronRows, ...ends[1].apronRows] };

  let trial = doc;
  const placed: { legId: string; rowId: string }[] = [];
  const written = new Set<string>();
  for (const e of ends) {
    for (const [j, a] of e.apronRows.entries()) {
      // The leg as the TRIAL has it (code review R10; Add stretcher's rule): a leg whose storage the first leg shares (a Shape,
      // a definition's part) already carries the first leg's new rows, in its own frame — reused below, never met.
      const leg = trial === doc ? e.leg : worldParts(trial).find((b) => b.id === e.leg.id)!;
      const pair = leg.holes.find((r) => isDowelPair(apron, a, leg, r));
      if (pair) {
        // Reused unless another part's dowel is already in it (stretchers ruling TFa): a second apron on the first.
        // `except` (Fit again, ruling C5): the closure's own aprons are never "another part".
        const holder = world.find((b) => b.id !== leg.id && !except?.has(b.id) && b.holes.some((x) => isDowelPair(b, x, leg, pair)));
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
    if (faults.length > 0) return { sentence: apronBoreFaulted(apron.name, socketFaultWords(faults[0]!)) };
  }

  return { apron, legs: legsByTarget(doc, legs, written, after), after };
}

/**
 * Add apron's LOOSE branch (apron loose tenon spec §5.2, §5.3): the apron framed as the dowel branch frames it (offset 0, no
 * holes), then BOTH its contacts loose-tenoned through THE planner (`looseTenonPlan`, inv 71) on a trial document holding it —
 * never a second layout. Every refusal before anything is written, in this order: a size not finite and more than zero
 * (`APRON_SIZE_POSITIVE`); the legs' checks (`legRefusal`); a leaning leg (`looseLeaning`, the planner's own words, before the
 * frame would place a mitered apron); the frame (`apronFrame`); a leg whose contact `buttJoints` does not find
 * (`apronLooseNoJoint`); the planner's whole-action refusal; then ALL OR NOTHING: either joint skipped refuses with its reason (an
 * apron joined at one end reads as a plain part). The plan's `legs` carry each leg storage target's FULL new mortise list, so the
 * store's own pre-edit checks and write run unchanged; `newTypes` carries a new Domino type.
 */

/** `board`, built at its WORLD placement, added to `container` and set there through `mapWorld` (the store's `addApron` writes it so):
 *  `insertItems` reads a position as LOCAL, which misplaced the apron in any assembly off the origin (fu 931, copies). */
function insertAtWorld(doc: SloydDocument, container: string | null, board: Board): SloydDocument {
  const at = joinPath(container, board.id);
  return mapWorld(insertItems(doc, container, { boards: [board] }), (w) => w.map((b) => (b.id === at ? { ...board, id: at } : b)));
}

function loosePlan(doc: SloydDocument, legIds: [string, string], o: LooseApronOptions): ApronPlan | string {
  if (![o.top, o.width, o.thickness].every((v) => Number.isFinite(v) && v > 0)) return APRON_SIZE_POSITIVE;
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
  const leaning = legs.find((l) => leans(l));
  if (leaning) return looseLeaning(nameOf(leaning));
  // Fu 931, definition copies (spec `2026-12-07-sloyd-apron-loose-copies-design.md`): `legRefusal` keeps both legs in ONE container
  // reached through no mirror, so legs in an assembly placed more than once plan as a dowel apron does: the apron goes INTO the
  // assembly and every placement gets it and its joints (the planner sees one placement; its other copies are outside the plan).
  const container = parentPath(legs[0].id);
  const f = addFrame(doc, legs, legIds, o, [nameOf(legs[0]), nameOf(legs[1])]);
  if (typeof f === 'string') return f;

  const home = containerAt(doc, container)!;
  if (f.u) return APRON_LOOSE_ANGLED; // diagonal aprons spec A4: the loose planner joins parts square to each other
  const base = createBoard({
    name: uniqueName('Apron', [...home.boards, ...home.instances]),
    posture: 'on-edge', rotation: f.rotation, length: f.length, width: o.width, thickness: o.thickness, position: f.position,
    grain: 'length', material: legs[0].material === legs[1].material ? legs[0].material : DEFAULT_MATERIAL,
    angleCuts: f.angleCuts,
  });
  const at = joinPath(container, base.id);
  let trial = insertAtWorld(doc, container, base);
  const ids = [at, legIds[0], legIds[1]];
  const ours = (j: { a: string; b: string }) => {
    const pair = [j.a, j.b];
    return pair.includes(at) && (pair.includes(legIds[0]) || pair.includes(legIds[1]));
  };
  // Each leg's contact must be found before the planner is asked: a leg the apron does not sit square against is named.
  const found = buttJoints(flatDocument(trial), ids);
  if (typeof found !== 'string') {
    const missing = legs.find((l) => !found.some((j) => ours(j) && (j.a === l.id || j.b === l.id)));
    if (missing) return apronLooseNoJoint(nameOf(missing));
  }

  // Fu 931 §4 step 2: a Shape-user leg stands ALONE in the trial (`plainOf`, placement unchanged), and its contact's unpaired,
  // unclaimed mortises (the reuse candidates) leave it, so the planner neither refuses the link (step 9) nor meets a candidate.
  const linked = legs.some((l) => l.shape !== undefined);
  const candidates = new Map<string, Set<string>>();
  if (linked) {
    const setLeg = (d: SloydDocument, occ: string, next: (b: Board) => Board) => updateContainer(d, parentPath(occ), (c) => ({
      ...c, boards: c.boards.map((b) => (b.id === lastSegment(occ) ? { ...next(resolvedPartAt(d, occ)!), id: b.id } : b)),
    }));
    const flat0 = flatDocument(trial);
    const claimed = claimedMortises(flat0);
    const paired = new Set<string>();
    for (const j of looseTenonJoints(flat0)) for (const p of j.pairs) { paired.add(`${flat0.boards[j.a]!.id}\u0000${p.ma}`); paired.add(`${flat0.boards[j.b]!.id}\u0000${p.mb}`); }
    for (const l of legs) {
      const j = (found as ButtJoint[]).find((x) => ours(x) && (x.a === l.id || x.b === l.id))!;
      const side = j.sides[0].b.id === l.id ? 0 : 1;
      const cands = looseOldMortises(j, claimed)[side].filter((m) => !paired.has(`${l.id}\u0000${m.id}`));
      candidates.set(l.id, new Set(cands.map((m) => m.id)));
      if (l.shape !== undefined || cands.length > 0) {
        trial = setLeg(trial, l.id, (b) => withMortises(plainOf(b), mortisesOf(b).filter((m) => !cands.some((x) => x.id === m.id))));
      }
    }
  }
  const trialLegIds = new Map(legs.map((l) => [l.id, new Set(mortisesOf(worldParts(trial).find((b) => b.id === l.id)!).map((m) => m.id))]));
  const before = new Map(world.map((b) => [b.id, b]));

  // A leg whose storage another world part shares: a Shape user, or (fu 931, copies) a leg of an assembly placed more than once.
  const storedAs = (b: Board) => storageKey(doc, b.id) ?? b.id;
  const sharedLegs: ReadonlySet<string> = new Set(legs.filter((l) => l.shape !== undefined
    || world.some((b) => b.id !== l.id && storedAs(b) === storedAs(l))).map((l) => l.id));
  type Attempt = ApronPlan | { refusal: string } | { fault: 'different' | 'meet'; part: string; inUse?: string };
  const attempt = (depth: number | null): Attempt => {
    const plan = looseTenonPlan(trial, ids,
      { thickness: null, width: null, depth, count: null, rows: null, domino: o.domino, material: o.material, ends: o.ends },
      // Fu 932 M3: a Shape-user leg stands alone here, but its mortises are every link-mate's: never STAGGER a Domino on it; fu 936:
      // the FACE RULE instead (a Domino into its thickness faces always offset, so every corner agrees in any order).
      { only: ours, noStagger: sharedLegs, offsetFaces: sharedLegs });
    if (typeof plan === 'string') return { refusal: plan };
    if (plan.skipped.length > 0) return { refusal: apronLooseSkipped(plan.skipped[0]!.a, plan.skipped[0]!.b, plan.skipped[0]!.reason) };
    if (plan.joints !== 2) throw new Error(`apronPlan: the loose planner joined ${plan.joints} of the apron's two contacts`);
    const done = worldParts(applyLooseTenons(trial, plan));
    const apron = { ...done.find((b) => b.id === at)!, id: base.id };
    if (!linked) {
      const written = new Set(legs.map((l) => holesKey(doc, l)));
      const notes = done.filter((b) => b.id !== at && !legIds.includes(b.id)
        && before.has(b.id) && JSON.stringify(mortisesOf(b)) !== JSON.stringify(mortisesOf(before.get(b.id)!)))
        .map((b) => apronMortiseLinkNote(nameOf(b)));
      return {
        apron, container, legs: legsByTarget(doc, legs, new Set(), done, written), notes, stagger: 0,
        ...(plan.newTypes.length > 0 ? { newTypes: plan.newTypes } : {}),
      };
    }
    // Fu 931 §4 steps 4–5: the UNION, leg by leg on the real document (the second leg read after the first's write); an exact match
    // (`mortisesAgree`: flags, numbers to 1e-9, Domino, material, ends) is REUSED, anything else appended through `mapWorld`.
    let real = insertAtWorld(doc, container, apron);
    const written = new Set<string>();
    for (const l of legs) {
      const planned = mortisesOf(done.find((b) => b.id === l.id)!).filter((m) => !trialLegIds.get(l.id)!.has(m.id));
      const cur = worldParts(real).find((b) => b.id === l.id)!;
      const add = planned.filter((m) => !mortisesOf(cur).some((x) => sameMortiseBox(cur, x, m)));
      if (add.length === 0) continue;
      written.add(holesKey(doc, l));
      real = mapWorld(real, (ws) => ws.map((b) => (b.id === l.id ? withMortises(b, [...mortisesOf(b), ...add]) : b)));
    }
    const after = worldParts(real);
    for (const b of after) {
      // Another placement's copy of the apron is new here (fu 931, copies): its mortises are the apron's own, stored once.
      if (b.id === at || !before.has(b.id)) continue;
      const was = new Set(mortisesOf(before.get(b.id)!).map((m) => m.id));
      for (const m of mortisesOf(b)) {
        if (was.has(m.id) || flatMortiseFaults(b, m, doc.bandTypes).length === 0) continue;
        // A candidate is a SHAPE mortise, so the clash with it can show on any link-mate: judged by its id, named by the apron's leg
        // that offered it.
        const holder = legs.find((l) => { const c = candidates.get(l.id); return !!c && mortisesOf(b).some((x) => c.has(x.id)); });
        const cands = holder ? new Set([...candidates.values()].flatMap((c) => [...c])) : null;
        const different = !!cands
          && flatMortiseFaults(withMortises(b, mortisesOf(b).filter((x) => !cands.has(x.id))), m, doc.bandTypes).length === 0;
        // Final review I2: a candidate in the way that ANOTHER apron uses through a link-mate is locked (`looseLockedMortises`), so
        // "remove it first" would be a dead end: name the apron using it.
        const blocking = different ? [...cands!].find((c) => mortisesOf(b).some((x) => x.id === c)
          && flatMortiseFaults(withMortises(b, mortisesOf(b).filter((x) => x.id !== c)), m, doc.bandTypes).length === 0) : undefined;
        const user = blocking ? inUseBy(blocking) : undefined;
        if (different && user) return { fault: 'different', part: nameOf(holder!), inUse: user };
        // Link-mates carry the same mortises, so the meeting is named on the apron's OWN leg of that Shape when it has one.
        const own = legs.find((l) => l.id === b.id) ?? legs.find((l) => l.shape !== undefined && l.shape === b.shape) ?? b;
        return different ? { fault: 'different', part: nameOf(holder!) } : { fault: 'meet', part: nameOf(own) };
      }
    }
    // The recogniser ASSERTED (inv 71): both apron ends paired with their legs on the final document.
    const flat = flatDocument(real);
    const ai = flat.boards.findIndex((b) => b.id === at);
    const partners = new Set(looseTenonJoints(flat).filter((j) => j.a === ai || j.b === ai).map((j) => flat.boards[j.a === ai ? j.b : j.a]!.id));
    if (!legs.every((l) => partners.has(l.id))) return { fault: 'meet', part: nameOf(legs.find((l) => !partners.has(l.id))!) };
    const notes = after.filter((b) => b.id !== at && !legIds.includes(b.id)
      && before.has(b.id) && JSON.stringify(mortisesOf(b)) !== JSON.stringify(mortisesOf(before.get(b.id)!)))
      .map((b) => apronMortiseLinkNote(nameOf(b)));
    return {
      apron, container, legs: legsByTarget(doc, legs, new Set(), after, written), notes, stagger: 0,
      ...(plan.newTypes.length > 0 ? { newTypes: plan.newTypes } : {}),
    };
  };

  // Which apron uses stored mortise `id` through any world occurrence (`looseTenonJoints` on the document as it is), by display name.
  let inUseMemo: Map<string, string> | null = null;
  const inUseBy = (id: string): string | undefined => {
    if (!inUseMemo) {
      inUseMemo = new Map();
      const flat = flatDocument(doc);
      for (const j of looseTenonJoints(flat)) {
        for (const p of j.pairs) {
          inUseMemo.set(p.ma, nameOf(flat.boards[j.b]!));
          inUseMemo.set(p.mb, nameOf(flat.boards[j.a]!));
        }
      }
    }
    return inUseMemo.get(id);
  };

  const first = attempt(null);
  if ('apron' in first) return first;
  // Unlinked legs are byte for byte as fu 674: the planner's refusal stands. On linked legs (Ruling T1-a of fu 931) a planner skip
  // at Auto is searched too: the union's other mortises can leave a joint the planner cannot clear at Auto (since fu 940 the planner
  // itself clears SEVERAL existing mortises, which used to need this search: a side apron now plans at Auto, the user's ruling on
  // the fu 940 final review I1); with nothing clearing, the Auto refusal stands.
  if ('refusal' in first && !linked) return first.refusal;
  // Fu 931 §4 step 3: on linked legs a union that faults is searched SHALLOWER, over the planner's typed half-depth only, from the
  // Auto one down by grid steps to `3/8"` (9 mm); a Domino is never shortened (C12).
  const refuse = (a: Exclude<Attempt, ApronPlan>) =>
    ('refusal' in a ? a.refusal : a.fault === 'different'
      ? (a.inUse ? apronLooseInUse(a.part, a.inUse) : apronLooseDifferentMortise(a.part)) : apronLooseLinkedMeet(a.part));
  if (o.domino !== null) return refuse(first);
  const metric = doc.units.display === 'metric-mm';
  const step = metric ? 1 / 25.4 : 1 / 16;
  const hMin = metric ? 9 / 25.4 : 3 / 8;
  // From the planner's own ceiling (`hMax`: 1", 25 mm) down. A typed half-depth applies to both sides WITHOUT Auto's per-side wall
  // floor, so on a leg thinner than about 1-3/16" the first tries can be deeper than Auto's (final review M1: wasted planner runs, and
  // in principle a thinner wall than Auto keeps; no reachable case found; fu 932).
  const hMax = metric ? 25 / 25.4 : 1;
  let last: Exclude<Attempt, ApronPlan | { refusal: string }> | null = null;
  for (let k = 1; hMax - k * step >= hMin - 1e-9; k += 1) {
    const h = Math.round((hMax - k * step) / step) * step;
    const a = attempt(h);
    if ('apron' in a) return a;
    if ('fault' in a) last = a;
  }
  // The SHALLOWEST fault names what no depth clears (a different mortise in the way, or a meeting); with none, the Auto refusal.
  return refuse(last ?? first);
}

/**
 * Add apron's overlap notes (fu 704, the user's ruling: note, never refuse): after the add, one `apronOverlapNote` per
 * part the new apron (world id `apronId`) runs into (`addedOverlaps`, the design check's own overlaps). Empty when the apron
 * is clear. Run once per Add, on the document as added.
 */
export function apronOverlapNotes(doc: SloydDocument, apronId: string): string[] {
  return addedOverlaps(flatDocument(doc), apronId).map(([name, other]) => apronOverlapNote(name, other));
}

/**
 * The REAL neighbour of the apron framed as `f`, at its leg `i` (diagonal aprons spec A6), for the defaults: on a piece whose
 * container holds exactly three upright parts, the frame between that leg and the third, with the end that meets the leg; null
 * when there is no such frame, or when both runs are square (the defaults then assume a neighbour square to the apron, as on
 * every four-legged piece). Its first leg is the shared one.
 */
function thirdLegFrame(doc: SloydDocument, world: readonly Board[], legIds: readonly [string, string], i: 0 | 1, f: ApronFrame,
  o: { top: number; width: number; thickness: number; setBack?: number }): { g: ApronFrame; end: 0 | 1; ids: [string, string] } | null {
  const container = parentPath(legIds[0]);
  const ups = world.filter((b) => b.posture === 'upright' && parentPath(b.id) === container);
  const third = ups.length === 3 ? ups.find((b) => !legIds.includes(b.id)) : undefined;
  if (!third) return null;
  const leg = ups.find((b) => b.id === legIds[f.legOf[i]])!;
  const ids: [string, string] = [leg.id, third.id];
  const g = addFrame(doc, [leg, third], ids, o);
  if (typeof g === 'string' || (!f.u && !g.u)) return null;
  return { g, end: g.legOf[0] === 0 ? 0 : 1, ids };
}

/** Whether a leg of the pair keeps its joints in one store with another leg of the piece (a link, one definition): it then holds
 *  its mates' joints too, on faces this pair never meets, so a square apron's defaults keep the square neighbours beside the real one. */
function legsShared(doc: SloydDocument, world: readonly Board[], legIds: readonly [string, string]): boolean {
  const container = parentPath(legIds[0]);
  const stored = world.filter((b) => b.posture === 'upright' && parentPath(b.id) === container)
    .map((b) => ({ id: b.id, key: b.shape !== undefined ? `shape:${b.shape}` : storageKey(doc, b.id) ?? b.id }));
  return stored.some((x) => legIds.includes(x.id) && stored.some((y) => y.id !== x.id && y.key === x.key));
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
 * fu 1009: with a set-back, Add's bores are judged on Add's own frame (`addFrame`, its refusals the cap as any refusing frame's),
 * and the adjacent set is the symmetric neighbour's, its line set back the same way (`setBackAt`; none where it passes the
 * middle, which Add refuses). Absent or 0: byte for byte as before.
 */
export function defaultLegDepth(doc: SloydDocument, legIds: [string, string],
  o: Pick<ApronOptions, 'top' | 'width' | 'thickness' | 'dowels' | 'diameter' | 'setBack'>): number {
  const units = doc.units;
  const cap = Math.round(pick(APRON_LEG_DEPTH_CAP, units) / snapStep(units));
  const world = worldParts(doc);
  const legs = legIds.map((id) => world.find((b) => b.id === id)!) as [Board, Board];
  const f = addFrame(doc, legs, legIds, o);
  if (typeof f === 'string' || !Number.isInteger(o.dowels) || o.dowels < 1) return steps(cap, units);
  const k = f.axis;
  const c = k === 0 ? 2 : 0;
  const ys = stationYs(o.top, o.width, o.dowels, 0);
  const run = runDir(f, 1);
  const mid = pieceMiddle(world, parentPath(legIds[0]), f.ends[0][1]);
  const along = (axis: 0 | 2, s: 1 | -1): V3 => { const v: V3 = [0, 0, 0]; v[axis] = s; return v; };
  const shared = legsShared(doc, world, legIds);
  let n = cap;
  for (const i of [0, 1] as const) {
    const leg = legs[f.legOf[i]]!;
    const toward = towardFrom(f, i);
    // The leg's axis point at the mid-height (`partAxis`, as `rungLine` takes it; the frame passed, so it reaches).
    const ax = partAxis(leg);
    const t = (o.top - o.width / 2 - ax.p[1]) / ax.u[1];
    const at: V3 = [ax.p[0] + t * ax.u[0], 0, ax.p[2] + t * ax.u[2]];
    // fu 1009: the neighbour is set back as Add would set it back (none where its plane passes the middle: Add refuses it).
    at[k] += setBackAt(at[k], mid[k], k, o.setBack) ?? 0;
    // The neighbour's bore lines and directions: the real one's on a three-legged piece, else square to this apron, both ways
    // (none on a diagonal: diagonal aprons spec A6).
    const third = thirdLegFrame(doc, world, legIds, i, f, o);
    const sides: { p: (y: number) => V3; u: V3; toward: V3 }[] = third
      ? [{ p: (y) => runPoint(third.g, runAt(third.g, third.g.ends[third.end]), y, planeOf(third.g, o.thickness)),
        u: runDir(third.g, 1), toward: towardFrom(third.g, third.end) }] : [];
    if (!f.u && (!third || shared)) {
      for (const s of [1, -1] as const) sides.push({ p: (y: number): V3 => [at[0], y, at[2]], u: along(c as 0 | 2, 1), toward: along(c as 0 | 2, s) });
    }
    // A diagonal is judged against the dowels already in the leg too: its neighbours stand at any angle (A6).
    const held = f.u ? leg.holes.filter((r) => dowelHolder(world, leg, r, new Set())) : [];
    // Each candidate depth: null when Add's own bore is too steep, else whether every adjacent face is clear.
    const clear = (depth: number): boolean | null => {
      const mine: HoleRow[] = [];
      for (const y of ys) {
        const p = runPoint(f, runAt(f, f.ends[i]), y, planeOf(f, o.thickness));
        const r = dowelLegRow(leg, { p, u: run }, toward, o.diameter, depth);
        if (typeof r === 'string') return null;
        mine.push({ ...r, id: `own${mine.length}` });
      }
      for (const s of sides) {
        const theirs: HoleRow[] = [];
        for (const y of ys) {
          const r = dowelLegRow(leg, { p: s.p(y), u: s.u }, s.toward, o.diameter, depth);
          if (typeof r === 'string') break;
          theirs.push({ ...r, id: `adj${theirs.length}` });
        }
        if (theirs.length < ys.length) continue;
        const trial = { ...leg, holes: [...mine, ...theirs] };
        if (trial.holes.some((r) => holeFaults(trial, r, { camPairs: false }).length > 0)) return false;
      }
      if (f.u && mine.some((r) => holeFaults({ ...leg, holes: [...held, ...mine] }, r, { camPairs: false }).length > 0)) return false;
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

// ---------------------------------------------------------------------------------------------------------------------
// The tenon branch (apron tenons spec §4.1, §4.2): Add apron with `Mortise and tenon`. The frame (`apronFrame`, the ONE frame)
// runs unchanged; the stock then grows by each end's tenon past the frame's end, the end miter moving out with it.

/** Defaults and constants (Global Constraints, spec §4.1, §4.2), per the units. */
export const APRON_TOP_SHOULDER = { imperial: 1 / 2, metric: mm(12) } as const;
export const APRON_BOTTOM_SHOULDER = { imperial: 1 / 4, metric: mm(6) } as const;
export const APRON_TENON_OFFSET = { imperial: 1 / 8, metric: mm(3) } as const;
/** The cap of `defaultTenonLength` (1-1/4", 32 mm). */
export const APRON_TENON_LENGTH_CAP = { imperial: 1.25, metric: mm(32) } as const;
export const apronTopShoulder = (u: Units) => pick(APRON_TOP_SHOULDER, u);
export const apronBottomShoulder = (u: Units) => pick(APRON_BOTTOM_SHOULDER, u);
export const apronTenonOffset = (u: Units) => pick(APRON_TENON_OFFSET, u);

/** Add apron's typed values on the tenon branch (spec §4.2). `offset` is the TENON's, toward the apron's outside face from
 *  centred in the thickness (never the apron's own offset from the legs' axis plane, which is `keep.offset`). */
export interface TenonApronOptions {
  joint: 'tenons';
  top: number;
  width: number;
  thickness: number;
  /** The tenon's thickness. */
  tenon: number;
  /** Each tenon's length, shoulder to tip (the stored apron length includes both). */
  tenonLength: number;
  offset: number;
  /** Haunched tenons spec §6.3: each tenon gets a haunch toward world-UP to the apron's top (`haunchInset` 0), a third of the
   *  tenon length (rounded down, at least a grid step) long, and each leg mortise the matching step. Absent or false: today's plan. */
  haunched?: boolean;
  /** fu 755: THROUGH tenons. Each end's tenon runs the leg's whole depth along its axis (`throughLengths`: flush with the leg's
   *  far face, `tenonLength` ignored) and each leg mortise is through (`Mortise.through`). A leg whose mortise would tilt or
   *  twist refuses (`apronThroughLeaning`). Absent or false: today's blind plan, byte for byte. */
  through?: boolean;
  /** fu 755: on a through plan only, two wedge kerfs in each tenon at the hand section's defaults (`wedgeDefaults`). */
  wedged?: boolean;
  /** fu 676: as `ApronOptions.setBack`. */
  setBack?: number;
  /** fu 708: the typed shoulders (each at least 0), top and bottom; absent: `APRON_TOP_SHOULDER` and `APRON_BOTTOM_SHOULDER`,
   *  byte for byte as before. Read only through `shouldersOf`. */
  shoulders?: { top: number; bottom: number };
}

/** The tenon's shoulders (fu 708): the typed pair, else the defaults. The ONE reader. */
const shouldersOf = (o: Pick<TenonApronOptions, 'shoulders'>, units: Units): { top: number; bottom: number } =>
  o.shoulders ?? { top: apronTopShoulder(units), bottom: apronBottomShoulder(units) };

/** Add's typed set-back as the frame's signed cross offset (fu 676, the user's ruling 2026-12-10: inward from centred, toward the
 *  middle of the piece, `outsideSign`'s middle): 0 for none; null when the set-back is above 0 but the centred apron's plane passes
 *  within 1e-9 of that middle (a lone pair of legs: no inside to set it back toward), which Add refuses. Through `setBackAt`, the
 *  ONE place a set-back becomes an offset. */
function setBackOffset(doc: SloydDocument, legIds: [string, string], f0: ApronFrame, setBack: number | undefined): number | null {
  return setBackAt(crossAt(f0, f0.ends[0]), crossAt(f0, pieceMiddle(worldParts(doc), parentPath(legIds[0]), f0.ends[0][1])), crossAxisOf(f0), setBack);
}

/** A set-back as a signed offset along the cross axis `cross` of a centre plane at `at` (fu 676; fu 1009): 0 for none; null when
 *  `at` is within 1e-9 of the piece's middle `mid` (no inside); else `setBack` toward `mid` (`awayFrom`'s opposite). Read by
 *  `setBackOffset` (Add's own apron) and by the defaults' symmetric neighbour (`defaultLegDepth`, `defaultTenonLength`). */
function setBackAt(at: number, mid: number, cross: 0 | 2, setBack: number | undefined): number | null {
  if (!setBack) return 0;
  if (Math.abs(at - mid) <= EPS) return null;
  return -awayFrom(at, mid, cross) * setBack;
}

/** The frame Add plans (fu 676): `apronFrame` centred, then, for a set-back, again at its offset (`setBackOffset`). The set-back's
 *  three refusals (`APRON_SET_BACK_RANGE`, `APRON_SET_BACK_NO_MIDDLE`, `APRON_SET_BACK_OFF_LEGS`) are decided here, after the centred
 *  frame's own. */
function addFrame(doc: SloydDocument, legs: readonly [Board, Board], legIds: [string, string],
  o: { top: number; width: number; thickness: number; setBack?: number }, names?: [string, string]): ApronFrame | string {
  const f0 = apronFrame(legs[0], legs[1], { top: o.top, width: o.width, thickness: o.thickness, offset: 0 }, doc.units, names);
  if (typeof f0 === 'string' || o.setBack === undefined || o.setBack === 0) return f0;
  if (!Number.isFinite(o.setBack) || o.setBack < 0) return APRON_SET_BACK_RANGE;
  const off = setBackOffset(doc, legIds, f0, o.setBack);
  if (off === null) return APRON_SET_BACK_NO_MIDDLE;
  // The centred frame passed, so a refusal now is the set-back's doing (past a leg's inside face): its own sentence.
  const f = apronFrame(legs[0], legs[1], { top: o.top, width: o.width, thickness: o.thickness, offset: off }, doc.units, names);
  return typeof f === 'string' ? APRON_SET_BACK_OFF_LEGS : f;
}

/** The panel's default Tenon (spec §4.2): the apron thickness ÷ 3 rounded to the drag grid (`snapToGrid`): 1/4" for 3/4",
 *  6 mm for 19 mm. */
export function defaultTenon(thickness: number, units: Units): number {
  return snapToGrid(thickness / 3, units);
}

/** Wedge kerfs' defaults (through-tenons spec §6.1), THE one home (the Tenons section and Add apron's Wedged, fu 755): kerf width
 *  1/16" (2 mm), kerf depth 3/4 of the tenon's length rounded DOWN to the grid. */
export const wedgeDefaults = (length: number, units: Units) => ({
  wedgeDepth: floorToGrid(length * 0.75, units), wedgeKerf: units.display === 'metric-mm' ? mm(2) : 1 / 16,
});
/** How many kerfs Add apron's Wedged cuts in each tenon (fu 755, Claude's call D3): two, the hand section's usual pick. */
const APRON_WEDGES = 2;

/** The world middle of the piece at height `y` (spec §4.2): the centre of the axis points (`partAxis`, at `y`) of every
 *  UPRIGHT part in `container`. */
function pieceMiddle(world: readonly Board[], container: string | null, y: number): V3 {
  const ups = world.filter((b) => b.posture === 'upright' && parentPath(b.id) === container);
  const ps = ups.map((b) => axisPointAt(b, y));
  return [0, 1, 2].map((i) => ps.reduce((acc, p) => acc + p[i]!, 0) / ps.length) as V3;
}

/** The sign (along world axis `cross`, the apron's cross axis) of the side of `at` away from `mid`; on a tie (within 1e-9),
 *  the fixed side: −Z for an apron along X (cross axis Z), +X for one along Z (spec §4.2). */
const awayFrom = (at: number, mid: number, cross: 0 | 2): 1 | -1 =>
  (Math.abs(at - mid) <= EPS ? (cross === 2 ? -1 : 1) : at > mid ? 1 : -1);

/**
 * Which way the apron's OUTSIDE face lies along its cross axis (spec §4.2): the face farther from the middle of the piece —
 * the centre, at the apron's mid-height, of the axis points (`partAxis`) of every upright part in the legs' container
 * (`pieceMiddle`). When the apron's centre plane passes within 1e-9 of that middle, −Z for an apron along X and +X for one
 * along Z. `frame` is the apron's (`apronFrame`): its `ends` carry the mid-height and the centre plane.
 */
export function outsideSign(doc: SloydDocument, legIds: [string, string], frame: ApronFrame): 1 | -1 {
  const mid = pieceMiddle(worldParts(doc), parentPath(legIds[0]), frame.ends[0][1]);
  return awayFrom(crossAt(frame, frame.ends[0]), crossAt(frame, mid), crossAxisOf(frame));
}

/** A tenon's prism in the world, as `mortiseFor` reads it: a point on its centre line, the unit direction INTO the leg along
 *  that line, the unit world direction of the section's `long` edge, the section's two sizes, and the mortise's depth. */
export interface WorldTenon { centre: V3; into: V3; up: V3; long: number; short: number; depth: number;
  /** A haunched tenon's strip (haunched tenons spec §6.2): `dir` the unit world direction from the section's centre toward the
   *  haunch along `up` (`±up`), `width` the strip's world width (the mortise's `haunchLong`), `depth` the step's depth from the
   *  entry face (`haunchDepth`). Forces the pairing `width ↔ long`: `up` must be the tenon's WIDTH edge. */
  haunch?: { dir: V3; width: number; depth: number };
  /** Plan a THROUGH mortise (schema 38: no `depth`, face to face); `depth` is then ignored. Absent: blind. */
  through?: boolean }

const sgn = (f: CutFrom): 1 | -1 => (f === 'min' ? 1 : -1);
const dotL = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The mortise `leg` needs for the world tenon `w` entering its `entry` face (spec §4.1; Global Constraints), board-local:
 * - its centre where the tenon's centre line crosses the face's plane (the line slid along `into` onto the face, solved in
 *   the leg's own frame, `fromWorld` being affine), and its flags, station, inset and the axis's two slopes through THE bore
 *   core (`boreRow`, legSockets.ts: the same layout, nearer ends and flag-relative slopes a dowel's bore stores; its
 *   diameter is not read);
 * - its section: `long` the tenon's size on `w.up`'s edge, `short` the other; its `depth`;
 * - its `twist`, solved through `mortiseFrame`'s own definition (never an independent closed form): with no twist the frame's
 *   `long` is `e0` and its `short` is `e1 = axis × e0`, and a twisted long edge is `cos θ·e0 + σ·sin θ·e1` with
 *   `σ = sign(from)·sign(alongFrom)·sign(acrossFrom)`; so for the local direction `ℓ` of `w.up`,
 *   `twist = tan θ = σ·(ℓ·e1)/(ℓ·e0)` (the sign of `ℓ` cancels).
 * - a haunched tenon's step (`w.haunch`, haunched tenons spec §6.2): `haunchSide` the end of the (twisted) frame's `long` edge
 *   the strip lies toward, `haunchLong` its world width, `haunchDepth` its depth; null when `w.up` is across the frame's
 *   `long` axis (an infinite twist: no `width ↔ long` mortise).
 * A zero slope or twist is omitted (an unleaned leg's mortise stores neither). Null past the ONE tilt bound
 * (`withinTiltBound`): the caller words it (`apronMortiseTooSteep`, naming the leg by its display name).
 */
export function mortiseFor(leg: Board, entry: { face: Dimension; from: CutFrom }, w: WorldTenon): Omit<Mortise, 'id'> | null {
  const a = fromWorld(leg, w.centre)[entry.face];
  const b = fromWorld(leg, [w.centre[0] + w.into[0], w.centre[1] + w.into[1], w.centre[2] + w.into[2]])[entry.face];
  const t = ((entry.from === 'min' ? 0 : leg[entry.face]) - a) / (b - a);
  const mouth: V3 = [w.centre[0] + t * w.into[0], w.centre[1] + t * w.into[1], w.centre[2] + t * w.into[2]];
  const r = boreRow(leg, entry.face, entry.from, mouth, w.into, 1, w.depth);
  if (!withinTiltBound(r.tiltAlong ?? 0, r.tiltAcross ?? 0)) return null;
  const base: Omit<Mortise, 'id'> = {
    face: r.face, from: r.from, along: r.along, alongFrom: r.alongFrom, station: r.station, acrossFrom: r.acrossFrom, inset: r.inset,
    long: w.long, short: w.short, ...(w.through ? { through: true as const } : { depth: w.depth }),
    ...(r.tiltAlong !== undefined ? { tiltAlong: r.tiltAlong } : {}),
    ...(r.tiltAcross !== undefined ? { tiltAcross: r.tiltAcross } : {}),
  };
  const fr = mortiseFrame(leg, { ...base, id: '' });
  const p0 = fromWorld(leg, w.centre);
  const p1 = fromWorld(leg, [w.centre[0] + w.up[0], w.centre[1] + w.up[1], w.centre[2] + w.up[2]]);
  const l: V3 = [p1.length - p0.length, p1.width - p0.width, p1.thickness - p0.thickness];
  const sigma = sgn(base.from) * sgn(base.alongFrom) * sgn(base.acrossFrom);
  const twist = (sigma * dotL(l, fr.short)) / dotL(l, fr.long) + 0;
  if (!w.haunch) return twist !== 0 ? { ...base, twist } : base;
  // A haunch needs `up` along the frame's `long` edge: a width edge across the face's `long` axis (an infinite twist) has no
  // such mortise (spec §10 item 14; the caller words it as a tilt past the bound).
  if (!Number.isFinite(twist)) return null;
  // Which end of the (twisted) frame's `long` edge the strip lies toward: `haunchSide` is flag-relative, so read it off the
  // frame itself, never from the world direction alone.
  const twisted = twist !== 0 ? mortiseFrame(leg, { ...base, twist, id: '' }) : fr;
  const q = fromWorld(leg, [w.centre[0] + w.haunch.dir[0], w.centre[1] + w.haunch.dir[1], w.centre[2] + w.haunch.dir[2]]);
  const toward: V3 = [q.length - p0.length, q.width - p0.width, q.thickness - p0.thickness];
  // In `MORTISE_FIELDS` order (face .. short, depth / through, the step, the slopes, twist).
  const { tiltAlong, tiltAcross, ...head } = base;
  return {
    ...head,
    haunchSide: dotL(toward, twisted.long) > 0 ? 'max' : 'min', haunchLong: w.haunch.width, haunchDepth: w.haunch.depth,
    ...(tiltAlong !== undefined ? { tiltAlong } : {}), ...(tiltAcross !== undefined ? { tiltAcross } : {}),
    ...(twist !== 0 ? { twist } : {}),
  };
}

/**
 * Why `mortiseFor(leg, entry, w)` returned null — the ONE reading, for Add apron / Fit and Mortise to fit (fu 763): `'haunch'`
 * when `w` carries a haunch and the same tenon without it plans (the haunch's width edge across the face's `long` axis, an
 * infinite twist; the tilt bound does not read the haunch), else `'tilt'` (the tilt bound). Read only after a null.
 */
export function mortiseNullCause(leg: Board, entry: { face: Dimension; from: CutFrom }, w: WorldTenon): 'haunch' | 'tilt' {
  if (!w.haunch) return 'tilt';
  const { haunch: _h, ...plain } = w;
  return mortiseFor(leg, entry, plain) !== null ? 'haunch' : 'tilt';
}

/** The tenon's section in the world at one apron (spec §4.1): its centre's world Y (the bottom shoulder up from the apron's
 *  bottom, then half the tenon's width) and its cross coordinate (the centre plane moved `offset` toward the outside). */
function tenonCentre(o: Omit<TenonApronOptions, 'tenonLength'>, units: Units, cc: number, out: 1 | -1): { y: number; cross: number; width: number } {
  const sh = shouldersOf(o, units);
  const width = o.width - sh.top - sh.bottom;
  return { y: o.top - o.width + sh.bottom + width / 2, cross: cc + out * o.offset, width };
}

/** A stored haunched tenon's strip as `mortiseFor` reads it (haunched tenons spec §6.3): `dir` world up or down along the
 *  apron's vertical width edge toward `haunchFrom`'s side, `width` from the section's edge out to `haunchInset` from the part's
 *  face there, `depth` the haunch's length plus the clearance the main depth leaves (`depth − length`, as Mortise to fit). */
function haunchStrip(apron: Board, t: RectTenon, depth: number): WorldTenon['haunch'] | undefined {
  if (!hasHaunch(t) || t.haunchInset === undefined || t.haunchLength === undefined) return undefined;
  const [w0, w1] = sectionOf(apron, t).width;
  const up = dirOf(apron, 'width')[1] > 0 ? 1 : -1;
  return { dir: [0, (t.haunchFrom === 'max' ? 1 : -1) * up, 0],
    width: t.haunchFrom === 'max' ? apron.width - t.haunchInset - w1 : w0 - t.haunchInset, depth: t.haunchLength + (depth - t.length) };
}

/** Each end's world tenon at depth `depth` (the apron's `min` end first): on the leg's side, so a linked leg's mortise is
 *  planned from the same numbers whichever end of whichever apron plans it — the frame's end on the run, the tenon's centre
 *  height and cross coordinate. */
function worldTenonAt(f: ApronFrame, i: 0 | 1, y: number, cross: number, o: { width: number; tenon: number }, depth: number): WorldTenon {
  const centre = runPoint(f, runAt(f, f.ends[i]), y, cross);
  const toward = towardFrom(f, i);
  return { centre, into: [0 - toward[0], 0 - toward[1], 0 - toward[2]], up: [0, 1, 0], long: o.width, short: o.tenon, depth };
}

/** The world centre of a mortise's mouth and its unit direction INTO the leg (`mortiseFrame`, through `toWorld`). */
function worldMouth(leg: Board, m: Mortise): { c: V3; into: V3 } {
  const fr = mortiseFrame(leg, m);
  const mean = (ps: readonly (readonly number[])[]): V3 => {
    const w = ps.map((p) => toWorld(leg, { length: p[0]!, width: p[1]!, thickness: p[2]! }));
    return [0, 1, 2].map((i) => w.reduce((acc, q) => acc + q[i]!, 0) / w.length) as V3;
  };
  const c = mean(fr.mouth);
  const b = mean(fr.bottom);
  const d: V3 = [b[0] - c[0], b[1] - c[1], b[2] - c[2]];
  const n = Math.hypot(d[0], d[1], d[2]);
  return { c, into: [d[0] / n, d[1] / n, d[2] / n] };
}

/**
 * THE linked-outsides decider (Amended (build) AT-SD10; the final review's I1): a leg of the pair LINKED to a mate (a Shape's
 * other user, a definition's other placement) whose own apron through the face that receives this apron's mortise has its
 * OUTSIDE (spec §4.2's rule: away from the middle of the piece, `pieceMiddle`; the tie rule of `outsideSign`) the other way
 * in the shared frame — so the ONE shared mortise cannot sit toward both outsides, and only a centred tenon (Offset 0) suits
 * both. Each end's mortise is planned twice (`mortiseFor`), centred and moved a positive probe toward this apron's outside,
 * and both are written through the link (`mapWorld`, as Add writes them); on each OTHER world part that receives them, the
 * world shift between the two mouths along the cross axis of the face they land on (the horizontal axis across the copy's
 * run) is that apron's offset direction, compared with that part's would-be outside at the mouth's height. Direction only:
 * the answer does not depend on the offset's size, so the default (`defaultTenonOffset`) and Add's refusal agree. Every face
 * that receives a copy is judged, whether or not an apron stands there yet (conservative: a mate's outward face in the same
 * row always agrees). `{ leg, mate }`, the first disagreement (the `min` end first, world order), or null; null too when
 * either end's mortise is past the tilt bound (Add refuses that itself).
 */
function linkedOutsideClash(doc: SloydDocument, legs: readonly [Board, Board], f: ApronFrame,
  o: { top: number; width: number; thickness: number; tenon: number }): { leg: Board; mate: Board } | null {
  const units = doc.units;
  const out = outsideSign(doc, [legs[0].id, legs[1].id], f);
  const probe = (o.thickness - o.tenon) / 4;
  if (!(probe > 0)) return null;
  const at = (offset: number) => tenonCentre({ joint: 'tenons', ...o, offset }, units, crossAt(f, f.ends[0]), out);
  const [s0, s1] = [at(0), at(probe)];
  const depth = snapStep(units) + mortiseClearance(units);
  const tag = (k: number, i: number) => `outsides-probe-${k}-${i}`;
  let trial = doc;
  for (const i of [0, 1] as const) {
    const leg = legs[f.legOf[i]]!;
    const ms = [s0, s1].map((s) => mortiseFor(leg, f.entries[i], worldTenonAt(f, i, s.y, s.cross, { width: s.width, tenon: o.tenon }, depth)));
    if (ms[0] === null || ms[1] === null) return null;
    const rows = ms.map((m, k) => ({ ...m!, id: tag(k, i) }));
    trial = mapWorld(trial, (ws) => ws.map((b) => (b.id === leg.id ? withMortises(b, [...mortisesOf(b), ...rows]) : b)));
  }
  const world = worldParts(doc);
  for (const i of [0, 1] as const) {
    const leg = legs[f.legOf[i]]!;
    for (const mate of worldParts(trial)) {
      if (mate.id === leg.id) continue;
      const m0 = mortisesOf(mate).find((m) => m.id === tag(0, i));
      const m1 = mortisesOf(mate).find((m) => m.id === tag(1, i));
      if (!m0 || !m1) continue;
      const a = worldMouth(mate, m0);
      const b = worldMouth(mate, m1);
      const cm: 0 | 2 = Math.abs(a.into[0]) >= Math.abs(a.into[2]) ? 2 : 0;
      // Across the mate's own run: a diagonal's is off the axes, read from the mouth itself (diagonal aprons spec A5).
      const run: Run = f.u ? runAlong(a.into, cm === 2 ? 0 : 2) : { axis: cm === 2 ? 0 : 2 };
      const shift = crossAt(run, b.c) - crossAt(run, a.c);
      if (Math.abs(shift) <= EPS) continue;
      const y = a.c[1];
      const mid = pieceMiddle(world, parentPath(mate.id), y);
      const theirs = awayFrom(crossAt(run, axisPointAt(mate, y)), crossAt(run, mid), crossAxisOf(run));
      if ((shift > 0 ? 1 : -1) !== theirs) return { leg, mate: world.find((x) => x.id === mate.id) ?? mate };
    }
  }
  return null;
}

/**
 * The panel's default Offset (spec §4.2 as amended, Amended (build) AT-SD10): `APRON_TENON_OFFSET` (1/8", 3 mm), or 0 when a
 * leg of the pair is linked to a mate whose apron's outside lies the other way (`linkedOutsideClash`, THE decider Add's
 * refusal uses too). When the frame refuses, a size is not positive or the tenon leaves no shoulder, the default (Add refuses
 * either way). Memoised per pair by the panel (as `defaultTenonLength`, which then runs at it). fu 1009: judged on Add's own
 * frame (`addFrame`, as Add's refusal is), so a typed set-back reaches it; a set-back Add refuses gives the default.
 */
export function defaultTenonOffset(doc: SloydDocument, legIds: [string, string], o: Omit<TenonApronOptions, 'tenonLength' | 'offset'>): number {
  const units = doc.units;
  const plain = apronTenonOffset(units);
  if (![o.top, o.width, o.thickness, o.tenon].every((v) => Number.isFinite(v) && v > 0) || o.tenon >= o.thickness) return plain;
  const sh = shouldersOf(o, units);
  if (!(sh.top >= 0 && sh.bottom >= 0) || o.width - sh.top - sh.bottom <= 0) return plain;
  const world = worldParts(doc);
  const legs = legIds.map((id) => world.find((b) => b.id === id)) as [Board | undefined, Board | undefined];
  if (!legs[0] || !legs[1]) return plain;
  const f = addFrame(doc, legs as [Board, Board], legIds, o);
  if (typeof f === 'string') return plain;
  return linkedOutsideClash(doc, legs as [Board, Board], f, o) ? 0 : plain;
}

/** Fit again's `keep` on the tenon branch (`tenonPlan`, apron tenons spec §4.3). */
export interface TenonKeep {
  /** The apron's own offset from the legs' axis plane (as the dowels' `keep.offset`). */
  offset: number;
  /** The stored tenons, the `min` end's first, kept exactly. */
  tenons?: readonly [RectTenon, RectTenon];
  /** Each end's mortise depth, the `min` end's first; `'through'` keeps a through mortise through (schema 38), never blind. */
  depths?: readonly [number | 'through', number | 'through'];
  /** Each end's mortise flare, the `min` end's first (flared mortises spec M10), kept on the plan before it is judged; undefined: straight. */
  flares?: readonly [number | undefined, number | undefined];
  /** The planned apron's name (Fit again: the fitted apron's display name, so the plan's own refusals name it). */
  name?: string;
}

/** Where the STORED tenon `t` of the (unleaned, on-edge) `apron` puts its section's centre in the world: its world Y and its
 *  coordinate across the run (the centre of the width and thickness spans its flags and insets give). */
function keptCentre(apron: Board, t: RectTenon, run: Run): { y: number; cross: number } {
  const span = (from: CutFrom, inset: number, size: number, whole: number) => (from === 'min' ? inset + size / 2 : whole - inset - size / 2);
  const p = toWorld(apron, { length: 0, width: span(t.widthFrom, t.widthInset, t.width, apron.width),
    thickness: span(t.thicknessFrom, t.thicknessInset, t.thickness, apron.thickness) });
  return { y: p[1], cross: crossAt(run, [p[0], p[1], p[2]]) };
}

/** The fault words of a planned mortise `m` on `leg` (its first fault): a `meets` against another mortise, or else a hole. */
function mortiseWords(leg: Board, m: Mortise, faults: readonly ReturnType<typeof flatMortiseFaults>[number][], doc: SloydDocument): string {
  const f = faults[0]!;
  if (f !== 'meets') return apronMortiseWords(f);
  return apronMortiseWords(f, !flatMortiseFaults({ ...leg, holes: [] }, m, doc.bandTypes).includes('meets'));
}

/**
 * A mortise of `leg`'s that the plan meets (`met`) which a tenon is SEATED in through ANY user of its storage target (`holesKey`:
 * the leg itself, a Shape's other user, a definition's other placement; `except`'s parts not counted): never "remove it first",
 * which would take it from that user too (Amended (build) AT-SD10). Seated in the leg itself: `apronTaken`, naming the
 * holder; only through a mate: `apronLinkedSeated`, naming the leg and the mate, when the pair's link disagrees about
 * outsides (`clash`, `linkedOutsideClash`'s answer, asked only here), else `apronTaken` (an agreeing link: the mate's apron is
 * simply in the way). Null when nothing is seated in any of them.
 */
function metMortise(doc: SloydDocument, world: readonly Board[], leg: Board, met: readonly Mortise[], nameOf: (b: Board) => string,
  clash: () => boolean, except?: ReadonlySet<string>): string | null {
  const key = holesKey(doc, leg);
  const users = [leg, ...world.filter((u) => u.id !== leg.id && holesKey(doc, u) === key)];
  for (const u of users) {
    for (const x of met) {
      const xu = mortisesOf(u).find((y) => y.id === x.id);
      if (!xu) continue;
      const holder = mortiseHolder(world, u, xu, except ?? new Set(), doc.bandTypes);
      if (holder) return u.id !== leg.id && clash() ? apronLinkedSeated(nameOf(leg), nameOf(u)) : apronTaken(nameOf(holder));
    }
  }
  return null;
}

/**
 * Add apron's plan on the tenon branch (apron tenons spec §4.1; aprons spec §3.1–3.3 unchanged), every refusal decided here,
 * before anything is written, in this order:
 * 1. a top, width, thickness, tenon or tenon length not finite and more than zero (`APRON_TENON_SIZE_POSITIVE`);
 * 2. a tenon that leaves no shoulder (thickness at least the apron's, or no width left between the shoulders): the tenon's
 *    `size` sentence, naming the apron;
 * 3. an offset not finite, below 0, or at least `(T − tenon)/2` (`APRON_TENON_OFFSET`: no outside shoulder);
 * 4. the legs' checks (`legRefusal`) and the frame (`apronFrame`, called UNCHANGED with `keep.offset`, the apron's own offset
 *    from the legs' axis plane, Add's 0);
 * 4a. Add only, a typed offset above 0: a leg linked to a mate whose apron's outside lies the other way
 *    (`linkedOutsideClash`, THE decider `defaultTenonOffset` uses too): `apronLinkedOutsides`, naming the leg and the mate
 *    (Amended (build) AT-SD10);
 * 5. per end (the apron's `min` end first): the mortise (`mortiseFor`, depth `tenonLength + mortiseClearance`) past the tilt
 *    bound (`apronMortiseTooSteep`); an existing mortise of its leg in which the planned tenon would be SEATED
 *    (`seatedInMortise`, THE recogniser, Task 5 — never a looser test; controller ruling, fix round 1: exact equality missed
 *    a linked leg's mortise by ulps off the fixture's coordinates) is REUSED, stored unchanged, unless another world part's
 *    tenon (not `except`'s) is seated in it (`apronTaken`) or, with `keep.depths`, it is not the kept kind (through or blind:
 *    `apronDifferentMortise`, naming the leg; inv 67, never a silent change of kind); one the planned mortise meets entered from the same face, but in
 *    which the tenon would not seat, refuses: `apronTaken` or (through a mate, the link disagreeing about outsides)
 *    `apronLinkedSeated` when a tenon is seated in it through any user of its Shape (`metMortise`, AT-SD10: removing it would
 *    take it from that user too), else `apronDifferentMortise`;
 * 6. `mortiseFaults` (THE decider, with the document's band types) on each NEW mortise on the legs' final lists, written on a
 *    trial document through `mapWorld` (a Shape two legs share carries both): `apronMortiseFaulted`, naming the leg;
 * 7. `rectTenonFaults` (THE decider) on each of the apron's tenons: `apronTenonFaulted`, naming the apron.
 * The apron: the frame's part (its `angleCuts` the frame's, unchanged: an end miter's points are depths from its own end, so
 * growing the stock at that end moves the cut out with it, exactly) with `length` grown by both tenons and its min corner
 * moved back by one along the run; a `RectTenon` on each end — `width` the apron's less both shoulders, from the world-LOW
 * side by the bottom shoulder, `thickness` the typed tenon, from the OUTSIDE face (`outsideSign`) by `(T − tenon)/2 − offset`.
 * No holes; `stagger` 0. Each entry of `legs` carries `mortises` only for a target whose mortises the plan wrote.
 * `keep` (Fit again, spec §4.3): `offset` the apron's own (above); `tenons` the apron's STORED tenons (`min` end first), used
 * as they are — ids, sizes, flags and insets — in place of fresh ones, the stock growing by each one's own length and each
 * planned mortise taking its tenon's section where the stored tenon puts it (`keptCentre`); `depths` each end's mortise depth
 * (the `min` end's first) in place of `tenonLength + mortiseClearance`, so the clearance is kept as found.
 */
function tenonPlan(doc: SloydDocument, legIds: [string, string], o: TenonApronOptions, keep?: TenonKeep, except?: ReadonlySet<string>):
  ApronPlan | string {
  const units = doc.units;
  // fu 755: Add's through plan derives each tenon's length from its leg, so a typed length is not read (Fit again never sets it).
  const through0 = !keep && o.through === true;
  if (![o.top, o.width, o.thickness, o.tenon, ...(through0 ? [] : [o.tenonLength])].every((v) => Number.isFinite(v) && v > 0)) return APRON_TENON_SIZE_POSITIVE;
  const world = worldParts(doc);
  const legs = legIds.map((id) => {
    const w = world.find((b) => b.id === id);
    if (!w) throw new Error(`apronPlan: no part ${id}`);
    return w;
  }) as [Board, Board];
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  const container = parentPath(legs[0].id);
  const home = containerAt(doc, container)!;
  const name = keep?.name ?? uniqueName('Apron', [...home.boards, ...home.instances]);
  const T = o.thickness;
  const sh = shouldersOf(o, units);
  const tw = o.width - sh.top - sh.bottom;
  // Add's typed tenon and offset; kept tenons (Fit again) are used as they are, judged by their own `rectTenonFaults` (step 7).
  if (!keep?.tenons) {
    if (!(Number.isFinite(sh.top) && Number.isFinite(sh.bottom) && sh.top >= 0 && sh.bottom >= 0)) return APRON_SHOULDER_RANGE;
    if (o.tenon >= T || tw <= 0) return apronTenonFaulted(name, apronTenonWords('size'));
    if (!Number.isFinite(o.offset) || o.offset < 0 || o.offset >= (T - o.tenon) / 2) return APRON_TENON_OFFSET_RANGE;
  }
  const legsRefuse = legRefusal(doc, legs, nameOf, apronMirrored);
  if (legsRefuse) return legsRefuse;

  const f = keep ? apronFrame(legs[0], legs[1], { top: o.top, width: o.width, thickness: T, offset: keep.offset }, units,
    [nameOf(legs[0]), nameOf(legs[1])]) : addFrame(doc, legs, legIds, { ...o, thickness: T }, [nameOf(legs[0]), nameOf(legs[1])]);
  if (typeof f === 'string') return f;
  // Add's typed offset toward an outside a linked mate's apron would need the other way (AT-SD10; Fit keeps its tenons).
  if (!keep?.tenons && o.offset > 0) {
    const clash = linkedOutsideClash(doc, legs, f, o);
    if (clash) return apronLinkedOutsides(nameOf(clash.leg), nameOf(clash.mate));
  }
  const k = f.axis;
  const c = crossAxisOf(f);
  const out = outsideSign(doc, legIds, f);
  const L = o.tenonLength;
  // Diagonal aprons spec A4: a through tenon meets a diagonal's leg at an angle, so it can't be flush (Fit's kept ones too).
  if (f.u && (through0 || keep?.depths?.includes('through'))) return apronThroughAngled(nameOf(legs[f.legOf[0]]!));
  const kept = keep?.tenons;
  // fu 755: a through tenon runs its leg's whole depth along its axis, end by end: the through mortise Add will plan there, at
  // the planned section, measured by THE depth reader (`mortiseDepth`). A mortise that would tilt or twist refuses (D4).
  let throughDepths: readonly [number, number] | null = null;
  if (through0) {
    const sec0 = tenonCentre(o, units, crossAt(f, f.ends[0]), out);
    const ds: number[] = [];
    for (const i of [0, 1] as const) {
      const leg = legs[f.legOf[i]]!;
      const wt: WorldTenon = { ...worldTenonAt(f, i, sec0.y, sec0.cross, { width: tw, tenon: o.tenon }, 1), through: true };
      const m = mortiseFor(leg, f.entries[i], wt);
      if (m === null) return apronMortiseTooSteep(nameOf(leg));
      if ((m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0 || (m.twist ?? 0) !== 0) return apronThroughLeaning(nameOf(leg));
      ds.push(mortiseDepth(leg, { ...m, id: '' }));
    }
    throughDepths = [ds[0]!, ds[1]!];
  }
  const lengths = kept ? [kept[0].length, kept[1].length] as const : throughDepths ?? [L, L] as const;
  const length = f.length + lengths[0] + lengths[1];
  let position: Board['position'] = [f.position[0], f.position[1], f.position[2]];
  // The min corner moves back by the tenon of the end at the world min: the frame's `min` end along X, its `max` end along Z
  // (turned 90 a length runs toward −Z, `axisFrame`).
  position[k] -= lengths[k === 0 ? 0 : 1];
  if (f.u) {
    // The box's centre, the swing's pivot, moves along the run by half the tenons' difference.
    const ax = boardExtents({ posture: 'on-edge', rotation: f.rotation, length: f.length, width: o.width, thickness: T } as Board);
    const s = (k === 0 ? lengths[1] - lengths[0] : lengths[0] - lengths[1]) / 2;
    const mid: V3 = [f.position[0] + ax[0] / 2 + s * f.u[0], f.position[1] + ax[1] / 2, f.position[2] + ax[2] / 2 + s * f.u[2]];
    position = cornerAbout(f, mid, length, o.width, T);
  }
  const plain = createBoard({
    name, posture: 'on-edge', rotation: f.rotation, ...swingOf(f), length, width: o.width, thickness: T, position,
    grain: 'length', material: legs[0].material === legs[1].material ? legs[0].material : DEFAULT_MATERIAL,
    angleCuts: f.angleCuts,
  });
  // The section's flags through the frame (inv 44): the width end that is world-low, the thickness side that faces outside.
  const widthFrom: CutFrom = dirOf(plain, 'width')[1] > 0 ? 'min' : 'max';
  const thicknessFrom: CutFrom = dirOf(plain, 'thickness')[c] === out ? 'max' : 'min';
  // Haunched (spec §6.3): toward world-UP, to the apron's top, a third of the length rounded down (at least a grid step).
  // Each end's own length (fu 755: a through end's is its leg's depth; otherwise both are the typed length, as before).
  const haunch = (len: number) => (o.haunched
    ? { haunchFrom: (widthFrom === 'min' ? 'max' : 'min') as CutFrom, haunchInset: 0, haunchLength: Math.max(floorToGrid(len / 3, units), snapStep(units)) }
    : {});
  // fu 755 (D3): Wedged, on a through plan only, two kerfs at the hand section's defaults.
  const wedges = (len: number) => (through0 && o.wedged ? { wedges: APRON_WEDGES as 2, ...wedgeDefaults(len, units) } : {});
  const tenons: RectTenon[] = kept ? [kept[0], kept[1]] : (['min', 'max'] as const).map((end, j) => ({
    id: nextId(), end, length: lengths[j]!, width: tw, widthFrom, widthInset: sh.bottom,
    thickness: o.tenon, thicknessFrom, thicknessInset: (T - o.tenon) / 2 - o.offset, ...wedges(lengths[j]!), ...haunch(lengths[j]!),
  }));
  const apron = withRectTenons(plain, tenons);

  const sec = tenonCentre(o, units, crossAt(f, f.ends[0]), out);
  let trial = doc;
  const placed: { legId: string; id: string }[] = [];
  const written = new Set<string>();
  for (const i of [0, 1] as const) {
    // The leg as the TRIAL has it (code review R10), as the dowel branch reads it: a shared storage target's first mortise is
    // already in the second leg, reused below, never met.
    const leg = trial === doc ? legs[f.legOf[i]]! : worldParts(trial).find((b) => b.id === legs[f.legOf[i]]!.id)!;
    const tenon = apron.rectTenons!.find((t) => t.end === (i === 0 ? 'min' : 'max'))!;
    const kept_ = keep?.depths?.[i];
    const through = kept_ === 'through' || through0;
    const depth = typeof kept_ === 'number' ? kept_ : lengths[i] + mortiseClearance(units);
    const at = kept ? keptCentre(apron, tenon, f) : sec;
    const strip = haunchStrip(apron, tenon, depth);
    const wt: WorldTenon = { ...worldTenonAt(f, i, at.y, at.cross, { width: tenon.width, tenon: tenon.thickness }, depth),
      ...(through ? { through: true } : {}), ...(strip ? { haunch: strip } : {}) };
    const m = mortiseFor(leg, f.entries[i], wt);
    if (m === null) {
      // Null for two reasons (`mortiseNullCause`): the tilt bound (today's sentence), or only the step (fu 763: no accepted leg
      // posture is known to reach it; the shared reading is pinned with a forged tenon).
      return mortiseNullCause(leg, f.entries[i], wt) === 'haunch' ? apronHaunchAngle(nameOf(leg)) : apronMortiseTooSteep(nameOf(leg));
    }
    // Round ends (fu 926, spec §6): the leg mortise takes its tenon's; a round mortise never tilts (a raked leg refuses).
    if (tenon.ends === 'round' && ((m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0 || (m.twist ?? 0) !== 0)) return f.u ? APRON_ROUND_ANGLED : MORTISE_FIT_ROUND_TILTED;
    if (tenon.ends === 'round') m.ends = 'round';
    const flare = keep?.flares?.[i];
    if (flare !== undefined && tenon.ends !== 'round' && !strip) m.flare = flare;
    const same = mortisesOf(leg).find((x) => seatedInMortise(apron, tenon, leg, x, doc.bandTypes));
    if (same) {
      // Fit again keeps each end's mortise KIND (inv 67; final review item 3): a seated mortise of the other kind is not reused
      // (that would silently turn a kept through mortise blind, or a blind one through) but refused, naming the leg.
      if (keep?.depths && isThrough(same) !== through) return apronDifferentMortise(nameOf(leg));
      // Reused unless another part's tenon is already in it (the dowels' ruling TFa); `except`: Fit again's closure.
      const holder = world.find((b) => b.id !== leg.id && !except?.has(b.id)
        && builtRectTenons(b).some((t) => seatedInMortise(b, t, leg, same, doc.bandTypes)));
      if (holder) return apronTaken(nameOf(holder));
      continue;
    }
    const row: Mortise = { ...m, id: nextId() };
    const sameFace = mortisesOf(leg).filter((x) => x.face === row.face && x.from === row.from);
    const met = sameFace.filter((x) => flatMortiseFaults({ ...leg, holes: [], mortises: [x] }, row, doc.bandTypes).includes('meets'));
    const clash = () => linkedOutsideClash(doc, legs, f, { top: o.top, width: o.width, thickness: T, tenon: tenon.thickness }) !== null;
    // On a piece not square in plan two aprons can enter ONE face at different angles (a three-legged table's back leg): their
    // tenons converge inside the leg, and a shorter one clears it. Never "taken" (diagonal aprons spec A4).
    const crossing = (x: Mortise) => { const [p, q] = [worldMouth(leg, x).into, worldMouth(leg, row).into]; return dotL(p, q) < 1 - 1e-6; };
    const angled = () => f.u !== undefined || met.some((x) => { const h = mortiseHolder(world, leg, x, except ?? new Set(), doc.bandTypes); return h !== undefined && swings(h); });
    if (met.length > 0 && met.every(crossing) && angled()) return apronMortiseFaulted(nameOf(leg), apronMortiseWords('meets'));
    if (met.length > 0) return metMortise(doc, world, leg, met, nameOf, clash, except) ?? (strip && kept ? apronHaunchUnkept(nameOf(leg)) : apronDifferentMortise(nameOf(leg)));
    trial = mapWorld(trial, (ws) => ws.map((b) => (b.id === leg.id ? withMortises(b, [...mortisesOf(b), row]) : b)));
    placed.push({ legId: leg.id, id: row.id });
    written.add(holesKey(doc, leg));
  }

  // On the legs' final lists (both ends written: a Shape two legs share carries both), each new mortise's faults.
  const after = worldParts(trial);
  for (const { legId, id } of placed) {
    const leg = after.find((b) => b.id === legId)!;
    const m = mortisesOf(leg).find((x) => x.id === id)!;
    const faults = flatMortiseFaults(leg, m, doc.bandTypes);
    // fu 755 D9: a through end whose leg shares its stored mortises with the other end's leg (a link, or one definition) meets
    // the other end's new mortise from the opposite face. One plain hole serves both (reused above, fu 1131); what is left is a
    // haunched pair (its step is cut from one face) or two holes that overlap without being one.
    const shared = () => mortisesOf(leg).some((x) => x.id !== id && placed.some((p) => p.id === x.id)
      && flatMortiseFaults({ ...leg, holes: [], mortises: [x] }, m, doc.bandTypes).includes('meets'));
    if (through0 && faults.includes('meets') && shared()) return apronThroughShared(nameOf(leg), o.haunched === true);
    if (faults.length > 0) return apronMortiseFaulted(nameOf(leg), mortiseWords(leg, m, faults, doc));
  }
  for (const t of tenons) {
    const faults = rectTenonFaults(apron, t);
    if (faults.length > 0) return apronTenonFaulted(name, apronTenonWords(faults[0]!));
  }

  const before = new Map(world.map((b) => [b.id, b]));
  const notes = after.filter((b) => !legIds.includes(b.id) && JSON.stringify(mortisesOf(b)) !== JSON.stringify(mortisesOf(before.get(b.id) ?? {})))
    .map((b) => apronMortiseLinkNote(nameOf(b)));
  return { apron, container, legs: legsByTarget(doc, legs, new Set(), after, written), notes: [...angleNotes(f), ...notes], stagger: 0 };
}

/**
 * The panel's default Tenon length (spec §4.2), as `defaultLegDepth` for dowels (AP-SD3's rule, mortise for bore): the
 * deepest grid step (`snapStep`; metric `k / 25.4`) at most 1-1/4" (32 mm) at which, on each of the two legs, Add's planned
 * mortise (`mortiseFor`, depth the length plus `mortiseClearance`, at the typed tenon and offset) and one planned THE SAME
 * WAY from an ADJACENT long face at the same height — the same tenon, length and offset, its centre line along the other
 * horizontal world axis through the leg's own axis point at the apron's mid-height, moved the offset toward THAT apron's
 * outside (away from the middle of the piece, `pieceMiddle`; the tie rule of `outsideSign`) — are both fault-free by
 * `mortiseFaults` (THE decider, the document's band types), judged on the leg with only those two mortises and no holes.
 * Both adjacent faces are tried; a face whose mortise passes the tilt bound is skipped. The smaller over the two legs. When
 * the frame refuses, a size or the offset is out of Add's range, or Add's own mortise is past the tilt bound (Add refuses
 * either way), the cap;
 * when not even one step is clear, one step. Memoised per pair by the panel (as `defaultLegDepth`).
 * fu 1009: with a set-back, as `defaultLegDepth`'s: Add's own frame (`addFrame`), and the adjacent mortise's centre line set back
 * the same way before the offset moves it toward that apron's outside. Absent or 0: byte for byte as before.
 */
export function defaultTenonLength(doc: SloydDocument, legIds: [string, string], o: Omit<TenonApronOptions, 'tenonLength'>): number {
  const units = doc.units;
  const cap = Math.round(pick(APRON_TENON_LENGTH_CAP, units) / snapStep(units));
  const world = worldParts(doc);
  const legs = legIds.map((id) => world.find((b) => b.id === id)!) as [Board, Board];
  const sizes = [o.top, o.width, o.thickness, o.tenon].every((v) => Number.isFinite(v) && v > 0);
  const f = addFrame(doc, legs, legIds, o);
  if (typeof f === 'string' || !sizes || !(o.offset >= 0) || o.tenon >= o.thickness || o.offset >= (o.thickness - o.tenon) / 2) {
    return steps(cap, units);
  }
  const k = f.axis;
  const c = crossAxisOf(f);
  const out = outsideSign(doc, legIds, f);
  const sec = tenonCentre(o, units, crossAt(f, f.ends[0]), out);
  if (sec.width <= 0) return steps(cap, units);
  const ym = f.ends[0][1];
  const mid = pieceMiddle(world, parentPath(legIds[0]), ym);
  const along = (axis: 0 | 2, s: 1 | -1): V3 => { const v: V3 = [0, 0, 0]; v[axis] = s; return v; };
  const clr = mortiseClearance(units);
  const shared = legsShared(doc, world, legIds);
  let n = cap;
  for (const i of [0, 1] as const) {
    const leg = legs[f.legOf[i]]!;
    const at = axisPointAt(leg, ym);
    // The adjacent apron runs along `c`; its outside is along `k`, away from the middle; fu 1009: its centre plane set back as
    // Add would set it back (none where it passes the middle: Add refuses it).
    const theirCross = at[k] + (setBackAt(at[k], mid[k], k, o.setBack) ?? 0) + awayFrom(at[k], mid[k], k) * o.offset;
    // The neighbours' tenons at a length: the real one's on a three-legged piece, else square to this apron, both ways (none on
    // a diagonal: diagonal aprons spec A6).
    const third = thirdLegFrame(doc, world, legIds, i, f, o);
    const neighbours = (len: number): { entry: { face: Dimension; from: CutFrom }; w: WorldTenon }[] => {
      const real = () => {
        if (!third) return [];
        const s3 = tenonCentre(o, units, crossAt(third.g, third.g.ends[0]), outsideSign(doc, third.ids, third.g));
        return [{ entry: third.g.entries[third.end], w: worldTenonAt(third.g, third.end, s3.y, s3.cross, { width: s3.width, tenon: o.tenon }, len + clr) }];
      };
      if (f.u || (third && !shared)) return real();
      return [...real(), ...([1, -1] as const).map((s) => {
        const toward = along(c, s);
        const centre: V3 = [0, sec.y, 0];
        centre[c] = at[c];
        centre[k] = theirCross;
        return { entry: rungEntryOf(leg, toward), w: { centre, into: along(c, (0 - s) as 1 | -1), up: [0, 1, 0] as V3, long: sec.width, short: o.tenon, depth: len + clr } };
      })];
    };
    // As `defaultLegDepth`: a diagonal is judged against the tenons already in the leg too.
    const held = f.u ? mortisesOf(leg).filter((m) => mortiseHolder(world, leg, m, new Set(), doc.bandTypes)) : [];
    const clear = (len: number): boolean | null => {
      const mine = mortiseFor(leg, f.entries[i], worldTenonAt(f, i, sec.y, sec.cross, { width: sec.width, tenon: o.tenon }, len + clr));
      if (mine === null) return null;
      for (const { entry, w } of neighbours(len)) {
        const theirs = mortiseFor(leg, entry, w);
        if (theirs === null) continue;
        const ms: Mortise[] = [{ ...mine, id: 'own' }, { ...theirs, id: 'adj' }];
        const trial: Board = { ...leg, holes: [], mortises: ms };
        if (ms.some((m) => flatMortiseFaults(trial, m, doc.bandTypes).length > 0)) return false;
      }
      const own: Mortise = { ...mine, id: 'own' };
      if (f.u && flatMortiseFaults({ ...leg, holes: [], mortises: [...held, own] }, own, doc.bandTypes).length > 0) return false;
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

// ---------------------------------------------------------------------------------------------------------------------
// Finding an apron's legs again (spec §6.2) and fitting it again (§6.3, §6.4). Nothing about an apron is stored: its legs
// are found from the geometry, every time (stretchers' `stretcherOf` and `refitPlan` are the precedent).

/** What every found apron carries (spec §6.2, §6.4). */
interface FoundApronBase {
  /** The legs, the apron's `min` end's first. */
  legs: [Board, Board];
  /** Its top face, world Y. */
  top: number;
  /** Its centre plane's signed distance from the legs' axis plane (the axis points' midpoint at its mid-height, along the
   *  cross axis): Add's 0, or the reveal a user dragged it to. */
  offset: number;
  /** Each end's joint is recognised: every dowel row makes a dowel pair (`isDowelPair`) with a row of that end's leg, or
   *  the end's tenon is seated (`seatedInMortise`) in a mortise of it. */
  seated: boolean;
}

/** A dowelled apron (aprons spec §6.2, §6.4). */
export interface FoundDowelApron extends FoundApronBase {
  joint: 'dowels';
  /** Read back from its rows: dowels per end, their diameter, the leg rows' depth (along the bit from the mouth) and the
   *  apron rows' depth into the WOOD (stored depth less the end cut's waste run). */
  dowels: number;
  diameter: number;
  legDepth: number;
  apronDepth: number;
  /** The stations' shift from the centred bands (world Y, up positive), read back from the `min` end's top row. */
  stagger: number;
}

/** A mortise-and-tenon apron (apron tenons spec §4.3): everything Fit again keeps, read back from the stored tenons and the
 *  mortises they use. */
export interface FoundTenonApron extends FoundApronBase {
  joint: 'tenons';
  /** Its two built tenons as the world part stores them, the `min` end's first: Fit again keeps them exactly. */
  tenons: [RectTenon, RectTenon];
  /** The `min` end's tenon's thickness, width (shoulder to shoulder) and length. */
  tenon: number;
  tenonWidth: number;
  tenonLength: number;
  /** The tenon's offset toward the OUTSIDE face from centred in the thickness, as found: `(T − tenon)/2 − thicknessInset`. */
  tenonOffset: number;
  /** The outside face's world direction (the side its `thicknessFrom` face looks to), named for the readout. */
  side: ApronSide;
  /** Each end's (the `min` end's first) mortise depth past its tenon's length, read off the mortise it uses: kept by Fit
   *  again, which keeps each mortise's depth. An end whose leg offers no free mortise takes the other end's. */
  clearance: [number, number];
  /** fu 755: each end's used mortise is through, and each tenon carries wedge kerfs (the `min` end's first): the readout's words. */
  through: [boolean, boolean];
  wedged: [boolean, boolean];
}

/** One end of a loose apron as the readout says it (apron loose tenon spec §6.1, §6.2): the tenon's thickness × width × length
 *  (`looseTenonOf` when seated; when stale, from the apron's own first mortise there), how many, a Domino size or null, round. */
interface LooseEnd { thickness: number; width: number; length: number; count: number; domino: DominoSize | null; round: boolean }

/** A loose-tenoned apron (apron loose tenon spec §6.1): its end mortises by end (`looseEndMortises`, the `min` end's first) and
 *  each end's readout facts. */
interface FoundLooseApron extends FoundApronBase {
  joint: 'loose';
  ends: [Mortise[], Mortise[]];
  looseEnds: [LooseEnd, LooseEnd];
}

/** A found apron, by its joint (both ends the same kind; mixed ends are a plain part, apron tenons spec §4.3). */
export type FoundApron = FoundDowelApron | FoundTenonApron | FoundLooseApron;

/** The apron's dowel rows at end `from`, top station first: single blind headless square bores on its `length` face. */
function endRows(apron: Board, from: CutFrom): HoleRow[] {
  const y = (r: HoleRow) => dowelMouth(apron, r).m[1];
  return apron.holes.filter((r) => r.face === 'length' && r.from === from && dowelRow(apron, r) && r.tiltAlong === undefined && r.tiltAcross === undefined)
    .map((r) => ({ r, y: y(r) })).sort((p, q) => q.y - p.y).map((p) => p.r);
}

/** A leg's rows that a stale dowel of diameter `d` could be in: single blind headless bores in no cam pair (`dowelRow`) of
 *  that diameter (to 1e-9). */
const candidates = (leg: Board, d: number) => leg.holes.filter((r) => dowelRow(leg, r) && Math.abs(r.diameter - d) <= EPS);

/**
 * The leg at one end of `apron` (spec §6.2): the first UPRIGHT part in world order, other than the apron, with which every
 * one of the end's rows makes a dowel pair (`isDowelPair`; seated); once stale, the first upright part whose world bodies
 * (`bodySpans`, the lean composed, R1) EVERY row's axis meets by more than `TOUCH` (stretchers ruling T3c's measure), each
 * axis carried from its mouth (the cut-plane mouth, `dowelMouth`) OUT of the apron by that part's leg depth — the deepest of
 * its candidate rows (`candidates`; this finder's one reach: the leg depth is read off the leg, so a part with no candidate
 * bore is no leg). Null when none.
 */
function legAtEnd(world: readonly Board[], apron: Board, rows: readonly HoleRow[]): { leg: Board; seated: boolean } | null {
  const uprights = world.filter((b) => b.id !== apron.id && b.posture === 'upright');
  const seated = uprights.find((b) => rows.every((a) => b.holes.some((r) => isDowelPair(apron, a, b, r))));
  if (seated) return { leg: seated, seated: true };
  const d = rows[0]!.diameter;
  for (const b of uprights) {
    const rs = candidates(b, d);
    if (rs.length === 0) continue;
    const reach = Math.max(...rs.map((r) => r.depth as number));
    const meets = rows.every((a) => {
      const { m, u } = dowelMouth(apron, a);
      const out: V3 = [0 - u[0], 0 - u[1], 0 - u[2]];
      return bodySpans(b, m, out).some(([lo, hi]) => Math.min(reach, hi) - Math.max(0, lo) > TOUCH);
    });
    if (meets) return { leg: b, seated: false };
  }
  return null;
}

/** The world part other than `apron`, `except`'s and the leg itself already holding a dowel in row `r` of `leg` (a dowel
 *  pair with it), or undefined: stretchers' `holderOf` for dowels (review M-3: never another part's row). */
const dowelHolder = (world: readonly Board[], leg: Board, r: HoleRow, except: ReadonlySet<string>) =>
  world.find((b) => !except.has(b.id) && b.id !== leg.id && b.holes.some((x) => isDowelPair(b, x, leg, r)));

/** Of `xs` (candidates one apron end could use, each with its unit axis), those that run most nearly along `u`: every one within
 *  about 10° of the nearest. Asked for an apron at an angle in plan alone (diagonal aprons spec A7), whose neighbour's holes can
 *  open in the SAME face of the leg 60° apart, nearer than its own once the leg has moved. */
function alongside<T>(apron: Board, u: V3, xs: readonly T[], axis: (x: T) => V3): readonly T[] {
  if (!swings(apron) || xs.length === 0) return xs;
  const off = xs.map((x) => { const a = axis(x); return Math.acos(Math.min(1, Math.abs(dotL(a, u)) / Math.hypot(a[0], a[1], a[2]))); });
  const least = Math.min(...off);
  return xs.filter((_, i) => off[i]! <= least + 0.175);
}

/**
 * The leg row each of `rows` (one end of `apron`, top first) uses in `leg` (spec §6.2): the row it pairs with; once stale,
 * the candidate (`candidates`) holding no other part's dowel (`dowelHolder`) and not already taken by an earlier dowel of
 * this end, whose mouth is nearest the apron row's mouth (`dowelMouth`, mouth centre to mouth centre) — `{ tied }` when
 * two are equally near (to 1e-9: a hand-made duplicate needs a human), null when none is left (a new row is bored).
 */
function usedRows(world: readonly Board[], apron: Board, rows: readonly HoleRow[], leg: Board, except: ReadonlySet<string>):
  (HoleRow | null | { tied: HoleRow[] })[] {
  const taken = new Set<string>();
  return rows.map((a) => {
    const paired = leg.holes.find((r) => isDowelPair(apron, a, leg, r));
    if (paired) { taken.add(paired.id); return paired; }
    const { m, u } = dowelMouth(apron, a);
    const near = alongside(apron, u, candidates(leg, a.diameter).filter((r) => !taken.has(r.id) && !dowelHolder(world, leg, r, except)), (r) => dowelMouth(leg, r).u)
      .map((r) => { const q = dowelMouth(leg, r).m; return { r, d: Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]) }; })
      .sort((p, q) => p.d - q.d);
    if (near.length === 0) return null;
    const tied = near.filter((n) => n.d - near[0]!.d <= EPS);
    if (tied.length > 1) return { tied: tied.map((n) => n.r) };
    taken.add(near[0]!.r.id);
    return near[0]!.r;
  });
}

/** The world axis (X 0, Z 2) a level part's length runs along (at an angle in plan: the nearer), or null when its length is not
 *  horizontal. */
function levelAxisOf(b: Board): 0 | 2 | null {
  const { u } = partAxis(b);
  if (u[1] !== 0) return null;
  if (swings(b)) return Math.abs(u[0]) >= Math.abs(u[2]) ? 0 : 2;
  return u[0] !== 0 ? 0 : 2;
}

/** Where `leg`'s axis (`partAxis`) crosses world `y` (the infinite line; `rungLine` judges the reach). */
function axisPointAt(leg: Board, y: number): V3 {
  const { p, u } = partAxis(leg);
  const t = (y - p[1]) / u[1];
  return [p[0] + t * u[0], y, p[2] + t * u[2]];
}

/** The centre of a level part's box: a swing's pivot, so where the part stands whatever its angle in plan. */
const planCentre = (b: Board): V3 => { const e = boardExtents(b); return [b.position[0] + e[0] / 2, b.position[1] + e[1] / 2, b.position[2] + e[2] / 2]; };

/** The signed offset of `apron`'s centre plane from its legs' axis plane at its mid-height (spec §6.4), along the cross axis.
 *  Where the apron or its legs' line is at an angle in plan (diagonal aprons spec A7), measured across the apron's own run from
 *  each leg's axis point: the one distance when they agree; else a leg has moved, and the end still `seated` tells it (both or
 *  neither: the middle, as on a square run). */
function apronOffset(apron: Board, k: 0 | 2, legs: readonly [Board, Board], top: number, width: number, seated: readonly [boolean, boolean]): number {
  const e = boardExtents(apron);
  const c = k === 0 ? 2 : 0;
  const ym = top - width / 2;
  const run = ownRun(apron, k);
  const [a, b] = legs.map((l) => axisPointAt(l, ym)) as [V3, V3];
  if (run.u || Math.min(Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2])) > 1e-6) {
    const at = crossAt(run, planCentre(apron));
    const [oa, ob] = [at - crossAt(run, a), at - crossAt(run, b)];
    if (Math.abs(oa - ob) > EPS && seated[0] !== seated[1]) return seated[0] ? oa : ob;
    return (oa + ob) / 2;
  }
  return apron.position[c] + e[c] / 2 - (axisPointAt(legs[0], ym)[c] + axisPointAt(legs[1], ym)[c]) / 2;
}

/** A built rect tenon's axis in the world (apron tenons spec §4.3): its shoulder section's centre (`rectTenonCorners`' first
 *  four, through `toWorld`) and the unit world direction OUT of the part along its length, toward the tip. */
function tenonAxis(b: Board, t: RectTenon): { p: V3; u: V3 } {
  const sh = rectTenonCorners(b, t).slice(0, 4);
  const c = [0, 1, 2].map((i) => sh.reduce((acc, q) => acc + q[i]!, 0) / 4) as V3;
  const p = toWorld(b, { length: c[0], width: c[1], thickness: c[2] });
  const q = toWorld(b, { length: c[0] + (t.end === 'max' ? 1 : -1), width: c[1], thickness: c[2] });
  const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const n = Math.hypot(d[0], d[1], d[2]);
  return { p, u: [d[0] / n, d[1] / n, d[2] / n] };
}

/** The world part other than `except`'s and the leg itself whose built rect tenon is seated in mortise `m` of `leg`, or
 *  undefined (the tenon twin of `dowelHolder`: never another part's mortise). */
const mortiseHolder = (world: readonly Board[], leg: Board, m: Mortise, except: ReadonlySet<string>, bandTypes?: readonly BandType[]) =>
  world.find((b) => !except.has(b.id) && b.id !== leg.id && builtRectTenons(b).some((t) => seatedInMortise(b, t, leg, m, bandTypes)));

/**
 * The leg at the tenoned end `t` of `apron` (apron tenons spec §4.3): the first UPRIGHT part in world order, other than the
 * apron, holding a mortise `t` is seated in (`seatedInMortise`, THE recogniser); once stale, the first upright part with a
 * mortise whose world bodies (`bodySpans`, the lean composed) the tenon's axis (`tenonAxis`), carried from the shoulder OUT of
 * the apron by that part's deepest mortise, meets by more than `TOUCH` (stretchers ruling T3c's measure; AP-R13's reach, the
 * mortise for the bore: a part with no mortise is no leg). Null when none.
 */
function tenonLegAtEnd(world: readonly Board[], apron: Board, t: RectTenon, bandTypes?: readonly BandType[]): { leg: Board; seated: boolean } | null {
  const uprights = world.filter((b) => b.id !== apron.id && b.posture === 'upright');
  const seated = uprights.find((b) => mortisesOf(b).some((m) => seatedInMortise(apron, t, b, m, bandTypes)));
  if (seated) return { leg: seated, seated: true };
  const { p, u } = tenonAxis(apron, t);
  for (const b of uprights) {
    const ms = mortisesOf(b);
    if (ms.length === 0) continue;
    const reach = Math.max(...ms.map((m) => mortiseDepth(b, m)));
    if (bodySpans(b, p, u).some(([lo, hi]) => Math.min(reach, hi) - Math.max(0, lo) > TOUCH)) return { leg: b, seated: false };
  }
  return null;
}

/**
 * The mortise of `leg` the tenon `t` (of `apron`) uses (apron tenons spec §4.3): the one it is seated in; once stale, among
 * the mortises holding no other part's tenon (`mortiseHolder`), of the tenon's section (its width and thickness against
 * `long` and `short`, either pairing, 1e-9) and entered from the tenon's side (`facing`), the one whose mouth centre is
 * nearest the tenon's SHOULDER centre (`tenonAxis`' point; the dowels' `usedRows` and stretchers' `usedRow` precedent, the
 * controller's ruling amending spec §4.3's "nearest that axis": in-line aprons on a middle leg would tie on the axis line) —
 * `{ tied }` when two are equally near (to 1e-9: a hand-made duplicate needs a human), null when none (a new mortise is cut).
 */
function usedMortise(world: readonly Board[], apron: Board, t: RectTenon, leg: Board, except: ReadonlySet<string>, bandTypes?: readonly BandType[]):
  Mortise | null | { tied: Mortise[] } {
  const ms = mortisesOf(leg);
  const seated = ms.find((m) => seatedInMortise(apron, t, leg, m, bandTypes));
  if (seated) return seated;
  const { p, u } = tenonAxis(apron, t);
  const same = (x: number, y: number) => Math.abs(x - y) <= EPS;
  const near = alongside(apron, u, ms.filter((m) => !mortiseHolder(world, leg, m, except, bandTypes)
    && ((same(m.long, t.width) && same(m.short, t.thickness)) || (same(m.long, t.thickness) && same(m.short, t.width)))
    && sideFacing(leg, m, u, !hasHaunch(t)) !== null), (m) => worldMouth(leg, m).into).map((m) => {
    const q = mortiseMouth(leg, m, sideFacing(leg, m, u, !hasHaunch(t))!);
    return { m, d: Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) };
  }).sort((x, y) => x.d - y.d);
  if (near.length === 0) return null;
  const tied = near.filter((n) => n.d - near[0]!.d <= EPS);
  return tied.length > 1 ? { tied: tied.map((n) => n.m) } : near[0]!.m;
}

/** Mortise `m`'s mouth centre on `leg`, in the world; a through one's exit centre with `side` `'exit'` (fu 1131). */
function mortiseMouth(leg: Board, m: Mortise, side: SeatSide = 'mouth'): V3 {
  const fr = mortiseFrame(leg, m);
  const c = side === 'mouth' ? fr.centre : [0, 1, 2].map((i) => fr.bottom.reduce((s, p) => s + p[i]!, 0) / 4);
  return toWorld(leg, { length: c[0]!, width: c[1]!, thickness: c[2]! });
}

/** Whether mortise `m` of `leg` is entered from the side a tenon running along world `u` (unit, out of its part) comes from:
 *  its world axis within 45° of `u` (never parallel to 1e-9, since a stale leg may have turned; fix round 2: a positive dot
 *  alone let a perpendicular face's mortise on a square-set leg through). A mortise on the far face, or an adjacent face, is
 *  another apron's. */
function facing(leg: Board, m: Mortise, u: V3): boolean {
  return sideFacing(leg, m, u, false) !== null;
}

/** The face of `m` a tenon running along `u` comes to, by `facing`'s 45° rule: its mouth, or, with `exits`, the exit of a through,
 *  step-free one (fu 1131: one hole serves the legs at both ends of an apron when they share it). Null: neither. */
function sideFacing(leg: Board, m: Mortise, u: V3, exits: boolean): SeatSide | null {
  const fr = mortiseFrame(leg, m);
  const a = toWorld(leg, { length: fr.centre[0], width: fr.centre[1], thickness: fr.centre[2] });
  const b = toWorld(leg, { length: fr.centre[0] + fr.axis[0], width: fr.centre[1] + fr.axis[1], thickness: fr.centre[2] + fr.axis[2] });
  const w: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const d = dotL(w, u), near = Math.SQRT1_2 * Math.hypot(w[0], w[1], w[2]);
  if (d > near) return 'mouth';
  return exits && isThrough(m) && !hasStep(m) && !isFlared(m) && d < -near ? 'exit' : null;
}

/** A found tenoned apron's tenon offset toward ITS OWN outside face (spec §4.2's outside: away from the middle of the piece,
 *  `pieceMiddle`, the tie rule of `outsideSign`), signed: `tenonOffset` when the tenon's `thicknessFrom` face is that
 *  outside, its negative when it faces in. Two linked aprons share one stored tenon, so on opposite sides of a piece one of
 *  them has it toward its inside. */
function towardOutside(world: readonly Board[], apron: Board, f: FoundTenonApron): number {
  const run = ownRun(apron, levelAxisOf(apron)!);
  const width = boardExtents(apron)[1];
  const mid = pieceMiddle(world, parentPath(f.legs[0].id), f.top - width / 2);
  const out = awayFrom(crossAt(run, planCentre(apron)), crossAt(run, mid), crossAxisOf(run));
  const face = f.side === 'front' || f.side === 'right' ? 1 : -1;
  return face === out ? f.tenonOffset : 0 - f.tenonOffset;
}

/** An end's joint kind: a built rect tenon on it, else dowel rows (`endRows`), else loose-candidate mortises
 *  (`looseEndMortises`, apron loose tenon spec §6.1), else none. */
function endKind(apron: Board, from: CutFrom): 'tenons' | 'dowels' | 'loose' | null {
  if (builtRectTenons(apron).some((t) => t.end === from)) return 'tenons';
  if (endRows(apron, from).length > 0) return 'dowels';
  return looseEndMortises(apron, from).length > 0 ? 'loose' : null;
}

/** The apron's loose-candidate mortises at end `from` (apron loose tenon spec §6.1): blind and step-free (a loose half's shape,
 *  `looseTenons.ts`' `blindPlain`), on its `length` face from that end, in stored order. */
function looseEndMortises(apron: Board, from: CutFrom): Mortise[] {
  return mortisesOf(apron).filter((m) => m.face === 'length' && m.from === from && !isThrough(m) && !hasStep(m) && !isFlared(m));
}

/** Mortise `m`'s mouth centre on `b` and the unit world direction OUT of `b` along its axis. */
function mortiseOutward(b: Board, m: Mortise): { p: V3; u: V3 } {
  const fr = mortiseFrame(b, m);
  const p = toWorld(b, { length: fr.centre[0], width: fr.centre[1], thickness: fr.centre[2] });
  const q = toWorld(b, { length: fr.centre[0] - fr.axis[0], width: fr.centre[1] - fr.axis[1], thickness: fr.centre[2] - fr.axis[2] });
  const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const n = Math.hypot(d[0], d[1], d[2]);
  return { p, u: [d[0] / n, d[1] / n, d[2] / n] };
}

/**
 * The leg at a STALE loose end (apron loose tenon spec §6.1; `tenonLegAtEnd`'s measure): the first UPRIGHT part in world order,
 * other than the apron, carrying a blind step-free mortise, whose world bodies (`bodySpans`) EVERY one of the end's mortise axes,
 * carried from its mouth OUT of the apron by that part's deepest such mortise, meets by more than `TOUCH`. Null when none.
 */
function looseLegAtEnd(world: readonly Board[], apron: Board, ms: readonly Mortise[]): Board | null {
  const axes = ms.map((m) => mortiseOutward(apron, m));
  for (const b of world) {
    if (b.id === apron.id || b.posture !== 'upright') continue;
    const own = mortisesOf(b).filter((m) => !isThrough(m) && !hasStep(m) && !isFlared(m));
    if (own.length === 0) continue;
    const reach = Math.max(...own.map((m) => mortiseDepth(b, m)));
    if (axes.every(({ p, u }) => bodySpans(b, p, u).some(([lo, hi]) => Math.min(reach, hi) - Math.max(0, lo) > TOUCH))) return b;
  }
  return null;
}

/**
 * A loose apron (apron loose tenon spec §6.1): its pairs read ONLY from `looseTenonJoints` (inv 71) over the world parts as a
 * `FlatDocument` (`doc` with `boards` = the world, `apron` standing in for its own entry). An end is SEATED when every one of its
 * mortises is in a pair and every pair's other part is ONE upright part; otherwise its leg is `looseLegAtEnd`'s. Null unless both
 * legs are found and different.
 */
function looseApronOf(world: readonly Board[], apron: Board, k: 0 | 2, top: number, width: number, doc: SloydDocument): FoundLooseApron | null {
  const boards = world.some((b) => b.id === apron.id) ? world.map((b) => (b.id === apron.id ? apron : b)) : [...world, apron];
  const flat: FlatDocument = { ...doc, boards };
  const i = boards.findIndex((b) => b.id === apron.id);
  const pairOf = new Map<string, { other: number; j: ReturnType<typeof looseTenonJoints>[number]; n: number }>();
  for (const j of looseTenonJoints(flat)) {
    if (j.a !== i && j.b !== i) continue;
    j.pairs.forEach((p, n) => pairOf.set(j.a === i ? p.ma : p.mb, { other: j.a === i ? j.b : j.a, j, n }));
  }
  const ends: [Mortise[], Mortise[]] = [looseEndMortises(apron, 'min'), looseEndMortises(apron, 'max')];
  const c = mortiseClearance(doc.units);
  const endOf = (ms: Mortise[]): { leg: Board; seated: boolean; end: LooseEnd } | null => {
    const ps = ms.map((m) => pairOf.get(m.id));
    const others = new Set(ps.map((p) => p?.other));
    if (ps.every((p) => p !== undefined) && others.size === 1 && boards[ps[0]!.other]!.posture === 'upright') {
      const t = looseTenonOf(flat, ps[0]!.j, ps[0]!.n);
      return { leg: boards[ps[0]!.other]!, seated: true,
        end: { thickness: t.thickness, width: t.width, length: t.length, count: ms.length, domino: dominoOf(flat, ps[0]!.j, ps[0]!.n), round: t.round } };
    }
    const leg = looseLegAtEnd(boards, apron, ms);
    if (!leg) return null;
    const m = ms[0]!;
    return { leg, seated: false, end: { thickness: Math.min(m.long, m.short), width: Math.max(m.long, m.short),
      length: 2 * mortiseDepth(apron, m) - 2 * c, count: ms.length, domino: m.domino ?? null, round: m.ends === 'round' || m.domino !== undefined } };
  };
  const a = endOf(ends[0]);
  const b = endOf(ends[1]);
  if (!a || !b || a.leg.id === b.leg.id) return null;
  const legs: [Board, Board] = [a.leg, b.leg];
  return { joint: 'loose', legs, top, offset: apronOffset(apron, k, legs, top, width, [a.seated, b.seated]), seated: a.seated && b.seated, ends, looseEnds: [a.end, b.end] };
}

/**
 * `apron` as an apron (spec §6.2; apron tenons spec §4.3), or null: non-null only for an `on-edge` part whose length is level
 * (along world X or Z, or at an angle in plan: diagonal aprons spec A7, never a loose-tenoned one), whose two ends have the SAME joint kind (`endKind`: a built rect tenon, else dowel rows;
 * mixed ends read as a plain part), and whose two ends each find an upright leg, two DIFFERENT parts. `seated` when both ends
 * are; otherwise it is stale (the panel's note and Fit again).
 * - Dowels: both ends carry the same number (at least one) of dowel rows of one diameter, each end's leg `legAtEnd`; the
 *   dowel fields are read back from its rows (§6.4): the leg depth from the leg row the `min` end's top dowel uses
 *   (`usedRows`; on a tie the first), the depth in apron from that dowel's own row. When `usedRows` finds that dowel NO free
 *   leg row, the whole apron is null, so it reads as a plain part (fu 702).
 * - Tenons: each end's leg `tenonLegAtEnd`; the tenon fields from the stored tenons (the `min` end's), the offset toward the
 *   outside from its thickness inset, the side from its `thicknessFrom` face's world direction; each end's clearance off the
 *   mortise it uses (`usedMortise`, excepting only the apron; on a tie the first), an end with none taking the other's —
 *   null when neither end has one.
 * `bandTypes`: the document's, so a banded leg's mortise is judged as the checks judge it (`seatedInMortise`).
 */
export function apronOf(world: readonly Board[], apron: Board, bandTypes?: readonly BandType[], doc?: SloydDocument): FoundApron | null {
  if (apron.posture !== 'on-edge') return null;
  const k = levelAxisOf(apron);
  if (k === null) return null;
  const kind = endKind(apron, 'min');
  if (kind === null || endKind(apron, 'max') !== kind) return null;
  const e = boardExtents(apron);
  const width = e[1];
  const top = apron.position[1] + width;

  if (kind === 'loose') {
    if (swings(apron)) return null;
    // A loose end is read through THE recogniser, which needs the document (units, band types): never a silent plain part.
    if (!doc) throw new Error('apronOf: a loose end needs the document');
    return looseApronOf(world, apron, k, top, width, doc);
  }
  if (kind === 'tenons') {
    const built = builtRectTenons(apron);
    const ts = [built.find((t) => t.end === 'min')!, built.find((t) => t.end === 'max')!] as [RectTenon, RectTenon];
    const a = tenonLegAtEnd(world, apron, ts[0], bandTypes);
    const b = tenonLegAtEnd(world, apron, ts[1], bandTypes);
    if (!a || !b || a.leg.id === b.leg.id) return null;
    const legs: [Board, Board] = [a.leg, b.leg];
    const own = new Set([apron.id]);
    const usedOne = (i: 0 | 1): Mortise | null => {
      const m = usedMortise(world, apron, ts[i], legs[i], own, bandTypes);
      return m && 'tied' in m ? m.tied[0]! : m;
    };
    const used = [usedOne(0), usedOne(1)] as const;
    const depthPast = (i: 0 | 1): number | null => (used[i] ? mortiseDepth(legs[i], used[i]!) - ts[i].length : null);
    const d0 = depthPast(0);
    const d1 = depthPast(1);
    if (d0 === null && d1 === null) return null;
    const t = ts[0];
    const c = k === 0 ? 2 : 0;
    const face = dirOf(apron, 'thickness')[c] >= 0 ? 1 : -1;
    return {
      joint: 'tenons', legs, top, offset: apronOffset(apron, k, legs, top, width, [a.seated, b.seated]), seated: a.seated && b.seated, tenons: ts,
      tenon: t.thickness, tenonWidth: t.width, tenonLength: t.length, tenonOffset: (e[c] - t.thickness) / 2 - t.thicknessInset,
      side: apronSide(c, (t.thicknessFrom === 'max' ? face : 0 - face) as 1 | -1), clearance: [d0 ?? d1!, d1 ?? d0!],
      through: [used[0] !== null && isThrough(used[0]), used[1] !== null && isThrough(used[1])],
      wedged: [ts[0].wedges !== undefined, ts[1].wedges !== undefined],
    };
  }

  const rows = [endRows(apron, 'min'), endRows(apron, 'max')] as const;
  const n = rows[0].length;
  if (rows[1].length !== n) return null;
  const d = rows[0][0]!.diameter;
  if (![...rows[0], ...rows[1]].every((r) => Math.abs(r.diameter - d) <= EPS)) return null;
  const a = legAtEnd(world, apron, rows[0]);
  const b = legAtEnd(world, apron, rows[1]);
  if (!a || !b || a.leg.id === b.leg.id) return null;

  const offset = apronOffset(apron, k, [a.leg, b.leg], top, width, [a.seated, b.seated]);
  const first = rows[0][0]!;
  const used = usedRows(world, apron, [first], a.leg, new Set([apron.id]))[0];
  const legRow = used && 'tied' in used ? used.tied[0]! : used;
  if (!legRow) return null;
  const inWood = entryWoodDepth(apron, first) ?? (first.depth as number);
  const stagger = dowelMouth(apron, first).m[1] - (top - width / (2 * n));
  return {
    joint: 'dowels', legs: [a.leg, b.leg], top, offset, seated: a.seated && b.seated && cutAsFramed(apron, [a.leg, b.leg], top, width, offset), dowels: n, diameter: d,
    legDepth: legRow.depth as number, apronDepth: inWood, stagger,
  };
}

/**
 * Whether a DOWELLED apron is cut as its frame plans it (fu 705, the user's ruling): the WORLD corners of its stock with only
 * its end cuts (the angle cuts on its `length` faces, its turn and place as stored) are, as a set, those of `apronFrame`'s part
 * for its legs, top, width, thickness and offset, each within 1e-9 of one in the other. In the world, never on the cuts'
 * flags: a mirrored Shape user (`mirrorLinkedPart`) is read through `mirrorFeatures`, so its world cuts can spell the same wood
 * with other flags (`from` swapped, points reversed). A linked apron that took its mate's end cuts or length (a raked stool's back apron adopting the
 * front's `across.from`) then reads stale, though its dowels still pair; Fit names the unlink (`apronLinkedDisagree`). A frame
 * that refuses judges nothing (true): the dowels alone decide, as before.
 */
function cutAsFramed(apron: Board, legs: [Board, Board], top: number, width: number, offset: number): boolean {
  // The frame ignores its units (`_units`); a literal, so this module keeps no runtime edge to `units`.
  const f = apronFrame(legs[0], legs[1], { top, width, thickness: apron.thickness, offset }, { display: 'imperial-fractional', precision: 16 });
  if (typeof f === 'string') return true;
  const stock = (o: { position: Board['position']; rotation: Board['rotation']; swing?: number; length: number; angleCuts: AngleCut[] }): Board =>
    createBoard({ posture: 'on-edge', position: o.position, rotation: o.rotation, ...swingOf(o), length: o.length, width: apron.width, thickness: apron.thickness,
      angleCuts: o.angleCuts.filter((c) => c.face === 'length') });
  const corners = (b: Board) => worldBodyFaces(b).flat().flatMap((x) => x.verts);
  const a = corners(stock(apron));
  const b = corners(stock(f));
  const near = (p: readonly number[], q: readonly number[]) => p.every((v, k) => Math.abs(v - q[k]!) <= EPS);
  return a.every((p) => b.some((q) => near(p, q))) && b.every((q) => a.some((p) => near(p, q)));
}

/** Fit the apron again's plan (spec §6.3, §6.4), as stretchers' `RefitPlan`. */
export interface ApronRefitPlan {
  /** One entry per STORED apron in the closure (another placement of its definition follows through the write-back; ruling
   *  T3d), the selected one first, then in the order found: its WORLD id and the fields it changes (`length`, `position`,
   *  `angleCuts` — its end cuts' ids kept by end — and `holes`, each dowel row moved in place, its index and id kept; a
   *  tenoned apron's `rectTenons` only when the fu 719 search shortened one, ids kept). A value within 1e-9 of the stored one is the stored
   *  one, so a fitted apron's patch equals its current values. A later member on the SAME Shape as an earlier one (linked
   *  aprons, inv 45) carries the earlier member's shared values exactly (as it sees them), so the Shape is written once. */
  aprons: { id: string; patch: Partial<Board> }[];
  /** One entry per STORAGE target whose rows or mortises a member uses, as `StretcherPlan.legs`: a world leg standing for it
   *  and that world part's FULL new hole list in its own frame, each moved row in place (its index and id kept); and, ONLY
   *  for a target where a mortise moves (apron tenons spec §4.3), its FULL new mortise list, each moved mortise in place (its
   *  index and id kept). */
  legs: StretcherLeg[];
  /** fu 719: the length Fit shortened tenons to (the search's), absent when every tenon was kept. */
  shortened?: number;
}

/** A closure member: the apron, what was found, its dowel rows by end (top first) and the leg row each uses (null: none);
 *  a tenoned member's (apron tenons spec §4.3) the leg mortise each end's tenon uses, the `min` end's first (null: none free,
 *  a new one is cut; a dowelled member's both null, its rows empty for a tenoned one). `stale`: the keys of the rows and
 *  mortises it uses but no longer fits. */
interface ApronMember {
  apron: Board; found: FoundApron; rows: [HoleRow[], HoleRow[]]; used: [(HoleRow | null)[], (HoleRow | null)[]];
  mortises: [Mortise | null, Mortise | null]; stale: string[];
  /** A LOOSE member (apron loose tenon spec §7.1): the leg mortise each of its end mortises uses, by end (`found.ends`' order); null
   *  where none is left (a new one is cut). */
  loose?: [(Mortise | null)[], (Mortise | null)[]];
}

/** The world loose pairs, keyed `${partId}\u0000${mortiseId}` → the partner's part id and mortise id (`looseTenonJoints`, inv 71). */
function loosePartners(flat: FlatDocument): Map<string, { part: string; mortise: string }> {
  const out = new Map<string, { part: string; mortise: string }>();
  for (const j of looseTenonJoints(flat)) {
    const [a, b] = [flat.boards[j.a]!.id, flat.boards[j.b]!.id];
    for (const p of j.pairs) {
      out.set(`${a}\u0000${p.ma}`, { part: b, mortise: p.mb });
      out.set(`${b}\u0000${p.mb}`, { part: a, mortise: p.ma });
    }
  }
  return out;
}

/**
 * The leg mortise the apron's end mortise `am` uses (apron loose tenon spec §7.1, `usedMortise`'s loose twin): its loose partner on
 * `leg`; once stale, among `leg`'s blind step-free mortises NOT in `taken` (an earlier mortise of this end took it), not claimed by a
 * seated cut tenon (`claimed`), not in a loose pair with any part outside `except`, of `am`'s section (either pairing, 1e-9), its
 * Domino mark and its ends, and entered from `am`'s side (`facing`), the one whose mouth is nearest `am`'s — `{ tied }` when two are
 * equally near (to 1e-9), null when none is left (a new one is cut).
 */
function usedLooseMortise(apron: Board, am: Mortise, leg: Board, partners: ReadonlyMap<string, { part: string; mortise: string }>,
  claimed: ReadonlySet<string>, except: ReadonlySet<string>, taken: ReadonlySet<string>): Mortise | null | { tied: Mortise[] } {
  const ms = mortisesOf(leg);
  const mine = partners.get(`${apron.id}\u0000${am.id}`);
  if (mine && mine.part === leg.id) {
    const m = ms.find((x) => x.id === mine.mortise);
    if (m) return m;
  }
  const { p, u } = mortiseOutward(apron, am);
  const same = (x: number, y: number) => Math.abs(x - y) <= EPS;
  const near = ms.filter((m) => {
    if (taken.has(m.id) || isThrough(m) || hasStep(m) || isFlared(m) || claimed.has(`${leg.id}\u0000${m.id}`)) return false;
    const partner = partners.get(`${leg.id}\u0000${m.id}`);
    if (partner && !except.has(partner.part)) return false;
    return ((same(m.long, am.long) && same(m.short, am.short)) || (same(m.long, am.short) && same(m.short, am.long)))
      && m.domino === am.domino && m.ends === am.ends && facing(leg, m, u);
  }).map((m) => {
    const q = mortiseMouth(leg, m);
    return { m, d: Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) };
  }).sort((x, y) => x.d - y.d);
  if (near.length === 0) return null;
  const tied = near.filter((n) => n.d - near[0]!.d <= EPS);
  return tied.length > 1 ? { tied: tied.map((n) => n.m) } : near[0]!.m;
}

const DIMS = ['length', 'width', 'thickness'] as const;

/**
 * The leg mortise that pairs with the apron's end mortise `am` once the apron is re-placed (apron loose tenon spec §7.2): `old` MOVED
 * IN PLACE — every flag, the section, depth, Domino mark, material, ends and id kept; only `station` and `inset` re-solved from `am`'s
 * world mouth centre (`fromWorld`) against the kept flags — or, with no `old`, a new one (Ruling T4-a: `'min'` flags, `along` the
 * leg's dimension along `am`'s long edge, `am`'s section, depth, Domino mark, material and ends; mirrored legs are refused before).
 * Null when the mouth centre is not on the face (the leg turned): the caller refuses.
 */
function movedLegMortise(apron: Board, am: Mortise, leg: Board, old: Mortise | null, entry: { face: Dimension; from: CutFrom }): Mortise | null {
  const { p } = mortiseOutward(apron, am);
  const l = fromWorld(leg, p);
  const onFace = (face: Dimension, from: CutFrom) => Math.abs(l[face] - (from === 'min' ? 0 : leg[face])) <= 1e-7;
  const place = (along: Dimension, alongFrom: CutFrom, across: Dimension, acrossFrom: CutFrom) => ({
    station: alongFrom === 'min' ? l[along] : leg[along] - l[along],
    inset: acrossFrom === 'min' ? l[across] : leg[across] - l[across],
  });
  if (old) {
    if (!onFace(old.face, old.from)) return null;
    const across = DIMS.find((d) => d !== old.face && d !== old.along)!;
    return { ...old, ...place(old.along, old.alongFrom, across, old.acrossFrom) };
  }
  if (!onFace(entry.face, entry.from)) return null;
  // `am`'s long edge in the world, then the leg dimension it runs along.
  const fr = mortiseFrame(apron, am);
  const a0 = toWorld(apron, { length: fr.centre[0], width: fr.centre[1], thickness: fr.centre[2] });
  const a1 = toWorld(apron, { length: fr.centre[0] + fr.long[0], width: fr.centre[1] + fr.long[1], thickness: fr.centre[2] + fr.long[2] });
  const l1 = fromWorld(leg, [p[0] + a1[0] - a0[0], p[1] + a1[1] - a0[1], p[2] + a1[2] - a0[2]]);
  const along = DIMS.filter((d) => d !== entry.face).sort((x, y) => Math.abs(l1[y] - l[y]) - Math.abs(l1[x] - l[x]))[0]!;
  const across = DIMS.find((d) => d !== entry.face && d !== along)!;
  return {
    id: nextId(), face: entry.face, from: entry.from, along, alongFrom: 'min', ...place(along, 'min', across, 'min'),
    acrossFrom: 'min', long: am.long, short: am.short, depth: mortiseDepth(apron, am),
    ...(am.domino !== undefined ? { domino: am.domino } : {}), ...(am.material !== undefined ? { material: am.material } : {}),
    ...(am.ends !== undefined ? { ends: am.ends } : {}),
  } as Mortise;
}

/** An end cut of an apron (its frame's kind): a `face 'length'` miter. Every other angle cut is kept as it is. */
const isEndCut = (c: AngleCut) => c.kind === 'miter' && c.face === 'length';

/** Whether two end cuts agree: every flag exactly, every number to 1e-9. */
/**
 * A square single bore centred across its third dimension (or, the row's only bore, along `along`) is the SAME bore under
 * either flag; written with `min`, the bore core's own tie (`legSockets.ts`), so that a twin's plan turned back agrees with the
 * stored row it re-plans (R5b: the twin's frame resolves the tie the other way).
 */
function tieNormal(b: Board, r: Omit<HoleRow, 'id'>): Omit<HoleRow, 'id'> {
  if (isTilted(r)) return r;
  const across = (['length', 'width', 'thickness'] as const).find((d) => d !== r.face && d !== r.along)!;
  let x = r;
  if (x.acrossFrom === 'max' && Math.abs(2 * x.inset - b[across]) <= EPS) x = { ...x, acrossFrom: 'min', inset: b[across] - x.inset };
  if (x.count === 1 && x.alongFrom === 'max' && Math.abs(2 * x.station - b[x.along]) <= EPS) x = { ...x, alongFrom: 'min', station: b[x.along] - x.station };
  return x;
}
/** `rowsAgree`, a centred bore's tie aside (`tieNormal`). */
const boresAgree = (b: Board, x: Omit<HoleRow, 'id'>, y: Omit<HoleRow, 'id'>) => rowsAgree(x, y) || rowsAgree(tieNormal(b, x), tieNormal(b, y));

function cutsAgree(a: AngleCut, b: AngleCut): boolean {
  const flags = (c: AngleCut) => JSON.stringify([c.kind, c.face, c.from, c.along, c.alongFrom, c.across?.from ?? null, c.points.length]);
  if (flags(a) !== flags(b)) return false;
  const na = [...a.points.flat(), a.across?.rise ?? 0];
  const nb = [...b.points.flat(), b.across?.rise ?? 0];
  return na.every((v, i) => Math.abs(v - nb[i]!) <= EPS);
}

/** Whether two lowerings of one Shape agree on what a re-fit writes (`length`, `angleCuts`, `holes`): in order, every flag
 *  exactly and every number to 1e-9 (`cutsAgree`, `rowsAgree`). Ids are not compared: only the first lowering is written,
 *  and a newly cut end carries a freshly minted id in each member's plan. */
function sharedPlansAgree(a: Shape, b: Shape): boolean {
  const ta = a.rectTenons ?? [];
  const tb = b.rectTenons ?? [];
  // fu 719: a re-fit that shortens a tenon writes the Shape's tenons too; two members must shorten them alike.
  if (ta.length !== tb.length || ta.some((t, i) => t !== tb[i] && !sameRectTenon(t, tb[i]!))) return false;
  return Math.abs(a.length - b.length) <= EPS
    && a.angleCuts.length === b.angleCuts.length && a.angleCuts.every((c, i) => c === b.angleCuts[i] || cutsAgree(c, b.angleCuts[i]!))
    && a.holes.length === b.holes.length && a.holes.every((r, i) => r === b.holes[i] || rowsAgree(r, b.holes[i]!));
}


/** Planned mortise `planned` of `leg` written from the face `old` is stored from, when that is its other face and it is the same hole
 *  from both (`fromOtherFace`); otherwise itself (fu 1131). */
export function enteredFrom(leg: Board, planned: Mortise, old: Mortise | null | undefined): Mortise {
  if (!old || !isThrough(old) || hasStep(old) || isFlared(old) || old.face !== planned.face || old.from === planned.from) return planned;
  return fromOtherFace(leg, planned) ?? planned;
}

/** Planned mortise `planned` with `from`'s drawbore pin keys (its `pinOffset` too, D11, a stopped pin's `pinDepth`, fu 1058, and a pair's `pinSpacing`, fu 1063, and `pinStagger`, fu 1064, and the picked `pegMaterial`, fu 1067) when it has none of its own (drawbore pins spec D8: Fit again
 *  carries the OLD mortise's pin onto the refit one), appended in `MORTISE_FIELDS`' order (they are its last). A pin the move
 *  faults is kept and noted (`mortisePinFaults`), never refused here. */
export function keepMortisePin(planned: Mortise, from: Mortise | null | undefined): Mortise {
  if (planned.pinDiameter !== undefined || !from || from.pinDiameter === undefined || from.pinAt === undefined || from.pinFrom === undefined) return planned;
  // Both run away from the end the mortise is measured from (`mortiseBore`'s `long`), so a plan measured from the OTHER end turns their signs (fu 1186).
  const s = planned.along === from.along && planned.alongFrom !== from.alongFrom ? -1 : 1;
  return { ...planned, pinDiameter: from.pinDiameter, pinAt: from.pinAt, pinFrom: from.pinFrom, ...(from.pinOffset !== undefined ? { pinOffset: s * from.pinOffset } : {}),
    ...(from.pinDepth !== undefined ? { pinDepth: from.pinDepth } : {}), ...(from.pinSpacing !== undefined ? { pinSpacing: from.pinSpacing } : {}),
    ...(from.pinStagger !== undefined ? { pinStagger: s * from.pinStagger } : {}), ...(from.pegMaterial !== undefined ? { pegMaterial: from.pegMaterial } : {}) };
}

/**
 * Fit the apron again (spec §6.3, §6.4; apron tenons spec §4.3): the CLOSURE of the world apron `apronId` (which must be an
 * apron, `apronOf`; thrown otherwise — the button shows only for one) — the apron itself, every other apron that uses (pairs
 * with or is seated in, or, stale, found at, `usedRows` / `usedMortise`) a row or mortise a member uses, and so on (ruling
 * T3e), a linked leg's rows and mortises being SHARED (inv 45), ONE member per STORED apron (ruling T3d). A dowelled member
 * only ever uses rows and a tenoned one only mortises, so a closure joins aprons of one kind; it walks both. Each member is
 * re-planned through THE add plan (`apronPlan`) with its own top and section, and `except` = the closure (ruling C5: a
 * member's rows and mortises are not "another part"):
 * - dowels: its dowels and `keep` = its found offset and stagger (the stagger re-searched only when the kept one now faults,
 *   `apronPlan`'s own search);
 * - tenons: `keep` = its found offset, its STORED tenons (kept exactly: thickness, width, insets, length, ids) and each
 *   end's mortise depth as found (the used mortise's own; with none, the tenon's length plus the found clearance), so the
 *   clearance is kept; a change that now faults refuses, except a mortise that would meet another, which `apronRefitPlan`'s
 *   fu 719 search retries with the blind tenons shortened (a moved mortise's depth shortened with its tenon; a still-seated
 *   one reused as it is, its clearance then larger).
 * Each plan is made on the document with every row and mortise a member uses STALE removed (about to move; one still paired
 * or seated stays and is reused), so the old position never faults the new one. A re-fit changes only each apron's length,
 * position, end cuts (ids kept by end) and dowel rows (moved in place, ids kept by end and station), and moves each used leg
 * row and mortise IN PLACE (index and id kept; a stored one within 1e-9 of the plan stays the stored object); a dowel or tenon
 * with none gets the planned one, appended. Every refusal is decided before anything is written, in this order:
 * a dowel that could be in two rows (`apronAmbiguous`) or a tenon in two mortises (`apronAmbiguousMortise`), or a used row a
 * round tenon is seated in (`apronClosureDisagrees`, the apron and the tenoned part named), found as the closure grows; then
 * each member in closure order — its legs' checks, the run (`rungLine`), a run now along the other world axis or reversed
 * along it (`apronTurned`), then `apronPlan`'s own refusals; then the shared rows and mortises: one planned by two members
 * must agree to 1e-9 (`apronClosureDisagrees`, both named); then two members on ONE Shape (linked aprons, inv 45): what each
 * writes to it (`length`, `angleCuts`, `holes`, lowered into the Shape) must agree to 1e-9 (`apronLinkedDisagree`, both
 * named), and is then written once; then, on the final rows: a hole fault on any moved leg row or member apron row
 * (`apronLegBoreFaulted`, `apronBoreFaulted`), a mortise fault on any used mortise (`apronMortiseFaulted`), a tenon fault on a
 * member's tenons (`apronTenonFaulted`).
 */
export function apronRefitPlan(doc: SloydDocument, apronId: string): ApronRefitPlan | string {
  const tell: RefitTell = { meets: false };
  const first = refitAt(doc, apronId, null, tell);
  if (typeof first !== 'string' || !tell.meets) return first;
  // fu 719 (the user's pick 2026-12-10; Amended (build) AT-R11 reversed): the kept tenons' new mortises would meet another
  // mortise. Search shorter, as Add's default does: the deepest grid step (`steps`) below the longest tenon at which the
  // closure re-fits, every member's BLIND tenons capped at it (a shorter typed one kept), each mortise's depth kept at
  // its found clearance past its tenon. The WHOLE closure is capped: its members are the aprons that share stored mortises
  // (linked legs carry one set), so one shortened mortise is every member's. Never longer; a through tenon is never shortened.
  // None fits: the first refusal.
  // From just below the closure's longest BLIND tenon (`tell.longest`; a cap at or above it changes nothing: the first try), so a
  // member's longer tenon, or the longer end of an apron typed shorter at the other, is reached.
  const longest = tell.longest ?? 0;
  for (let n = Math.ceil(longest / steps(1, doc.units) - 1e-9) - 1; n >= 1; n -= 1) {
    const plan = refitAt(doc, apronId, steps(n, doc.units), { meets: false });
    if (typeof plan !== 'string') return { ...plan, shortened: steps(n, doc.units) };
  }
  return first;
}

/** What one attempt tells the search: whether it refused on a member's meet, and the closure's longest blind tenon (set once the
 *  closure is walked). */
interface RefitTell { meets: boolean; longest?: number }

/** `apronRefitPlan`'s one attempt: every member's blind tenons capped at `cap` (null: every tenon kept exactly, as before fu
 *  719). Sets `tell.meets` when it refuses because a mortise would meet another mortise (the one refusal a shorter tenon can
 *  clear), from a member's own plan; the final check's meet (two members' new mortises meeting each other) is not searched
 *  (no case reaches it; it refuses as before). */
function refitAt(doc: SloydDocument, apronId: string, cap: number | null, tell: RefitTell): ApronRefitPlan | string {
  // R5b (the user's ruling 2026-11-23): an apron that runs the other way along its run — turn 180 along X, 270 along Z, as a
  // turned assembly or a turned copy of its definition places it — is planned as its TWIN at the run's own turn
  // (`halfTurnInPlace`: the same wood, so every geometric test answers alike), and its patch is turned back before it is
  // written. Only a run swung to the other world axis refuses (`apronTurned`, spec §6.4).
  const real = new Map(worldParts(doc).map((b) => [b.id, b]));
  const reversed = (b: Board) => b.posture === 'on-edge' && !b.lean && (b.rotation === 180 || b.rotation === 270);
  const world = [...real.values()].map((b) => (reversed(b) ? halfTurnInPlace(b) : b));
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  const bt = doc.bandTypes;
  const keyOf = (leg: Board, row: HoleRow) => `${holesKey(doc, leg)}#${row.id}`;
  const mkeyOf = (leg: Board, m: Mortise) => `${holesKey(doc, leg)}#m:${m.id}`;
  const storedOf = (b: Board) => storageKey(doc, b.id) ?? b.id;

  // The world's loose pairs and cut-tenon claims (apron loose tenon spec §7.1), read once, only when a loose member asks.
  let partnersMemo: Map<string, { part: string; mortise: string }> | null = null;
  let claimedMemo: Set<string> | null = null;
  const partners = () => (partnersMemo ??= loosePartners({ ...doc, boards: world }));
  const claimed = () => (claimedMemo ??= claimedMortises({ ...doc, boards: world }));

  // The closure. A candidate's rows and mortises are resolved once (excepting only itself; the closure is not known yet); a
  // tie or a tenon-held row refuses only an apron that joins.
  type Candidate = { m: ApronMember; keys: string[] } | { refusal: string; keys: string[] };
  const memberOf = (apron: Board): Candidate | null => {
    const f = apronOf(world, apron, bt, doc);
    if (!f) return null;
    const keys: string[] = [];
    const stale: string[] = [];
    let refusal: string | null = null;
    if (f.joint === 'loose') {
      // Apron loose tenon spec §7.1: each end mortise's leg mortise (`usedLooseMortise`, excepting only the apron).
      const loose: [(Mortise | null)[], (Mortise | null)[]] = [[], []];
      for (const i of [0, 1] as const) {
        const leg = f.legs[i];
        const taken = new Set<string>();
        for (const am of f.ends[i]) {
          const m = usedLooseMortise(apron, am, leg, partners(), claimed(), new Set([apron.id]), taken);
          if (m && 'tied' in m) {
            refusal ??= apronAmbiguousMortise(nameOf(leg));
            keys.push(...m.tied.map((x) => mkeyOf(leg, x)));
            loose[i].push(null);
            continue;
          }
          if (m) {
            taken.add(m.id);
            keys.push(mkeyOf(leg, m));
            const mate = partners().get(`${apron.id}\u0000${am.id}`);
            if (!mate || mate.part !== leg.id || mate.mortise !== m.id) stale.push(mkeyOf(leg, m));
          }
          loose[i].push(m);
        }
      }
      return refusal ? { refusal, keys } : { m: { apron, found: f, rows: [[], []], used: [[], []], mortises: [null, null], stale, loose }, keys };
    }
    if (f.joint === 'tenons') {
      const mortises: [Mortise | null, Mortise | null] = [null, null];
      for (const i of [0, 1] as const) {
        const leg = f.legs[i];
        const m = usedMortise(world, apron, f.tenons[i], leg, new Set([apron.id]), bt);
        if (m && 'tied' in m) {
          refusal ??= apronAmbiguousMortise(nameOf(leg));
          keys.push(...m.tied.map((x) => mkeyOf(leg, x)));
          continue;
        }
        if (!m) continue;
        keys.push(mkeyOf(leg, m));
        if (!seatedInMortise(apron, f.tenons[i], leg, m, bt)) stale.push(mkeyOf(leg, m));
        mortises[i] = m;
      }
      return refusal ? { refusal, keys } : { m: { apron, found: f, rows: [[], []], used: [[], []], mortises, stale }, keys };
    }
    const rows: [HoleRow[], HoleRow[]] = [endRows(apron, 'min'), endRows(apron, 'max')];
    const used: [(HoleRow | null)[], (HoleRow | null)[]] = [[], []];
    for (const i of [0, 1] as const) {
      const leg = f.legs[i];
      for (const [j, r] of usedRows(world, apron, rows[i], leg, new Set([apron.id])).entries()) {
        if (r && 'tied' in r) {
          refusal ??= apronAmbiguous(nameOf(leg));
          keys.push(...r.tied.map((x) => keyOf(leg, x)));
          used[i].push(null);
          continue;
        }
        if (r) {
          keys.push(keyOf(leg, r));
          if (!isDowelPair(apron, rows[i][j]!, leg, r)) stale.push(keyOf(leg, r));
          // A dowel and a round tenon in one bore: out of reach (the closure sentence, the two parts named).
          const tenoned = world.find((t) => builtTenons(t).some((x) => seatedIn(t, x, leg, r)));
          if (tenoned) refusal ??= apronClosureDisagrees([nameOf(apron), nameOf(tenoned)]);
        }
        used[i].push(r);
      }
    }
    return refusal ? { refusal, keys } : { m: { apron, found: f, rows, used, mortises: [null, null], stale }, keys };
  };
  const apron0 = world.find((b) => b.id === apronId);
  const first = apron0 ? memberOf(apron0) : null;
  if (!first) throw new Error(`apronRefitPlan: ${apronId} is not an apron`);
  const pool = new Map(world.filter((b) => b.id !== apronId && b.posture === 'on-edge' && (b.holes.length > 0 || hasRectTenons(b) || mortisesOf(b).length > 0))
    .map((b) => [b.id, b]));
  const members: ApronMember[] = [];
  const usedKeys = new Set<string>();
  const stored = new Set<string>();
  const join = (c: Candidate): string | null => {
    if ('refusal' in c) return c.refusal;
    for (const key of c.keys) usedKeys.add(key);
    const sk = storedOf(c.m.apron);
    if (stored.has(sk)) return null;
    stored.add(sk);
    members.push(c.m);
    return null;
  };
  const r0 = join(first);
  if (r0) return r0;
  const memo = new Map<string, Candidate | null>();
  for (let grew = true; grew;) {
    grew = false;
    for (const [id, b] of pool) {
      if (!memo.has(id)) memo.set(id, memberOf(b));
      const c = memo.get(id)!;
      if (!c || !c.keys.some((key) => usedKeys.has(key))) continue;
      pool.delete(id);
      const r = join(c);
      if (r) return r;
      grew = true;
    }
  }

  // fu 719: the search starts below the closure's longest BLIND tenon (a cap at or above it changes nothing).
  tell.longest = Math.max(0, ...members.flatMap((m) => (m.found.joint !== 'tenons' ? []
    : m.found.tenons.filter((_, i) => !(m.mortises[i] && isThrough(m.mortises[i]!))).map((t) => t.length))));

  // Every placement of a member is "the closure" to the taken check (ruling C5).
  const except = new Set(world.filter((b) => stored.has(storedOf(b))).map((b) => b.id));
  // The rows and mortises about to move (used STALE by any member) leave the planning document; once per storage target. An apron
  // about to TURN in plan (diagonal aprons spec A7: one leg moved across the run) leaves every hole it uses, the ones it still
  // fits in the leg that stayed among them: they turn with it, and left in place would stand in their own way.
  const turning = ({ apron, found: f }: ApronMember): boolean => {
    const line = apronLine(f.legs[0], f.legs[1], f.top - boardExtents(apron)[1] / 2, ['', '']);
    if (typeof line === 'string') return false;
    const [a, b] = [runDir(line.run, 1), runDir(ownRun(apron, line.run.axis), 1)];
    return Math.hypot(a[0] - b[0], a[2] - b[2]) > EPS;
  };
  const usedOf = (m: ApronMember): string[] => ([0, 1] as const).flatMap((i) => {
    const leg = m.found.legs[i];
    return [...m.used[i].flatMap((r) => (r ? [keyOf(leg, r)] : [])), ...(m.mortises[i] ? [mkeyOf(leg, m.mortises[i]!)] : [])];
  });
  const staleKeys = new Set(members.flatMap((m) => (turning(m) ? usedOf(m) : m.stale)));
  let base = doc;
  const cleared = new Set<string>();
  for (const leg of world) {
    const target = holesKey(doc, leg);
    if (cleared.has(target)) continue;
    if (!leg.holes.some((r) => staleKeys.has(keyOf(leg, r))) && !mortisesOf(leg).some((m) => staleKeys.has(mkeyOf(leg, m)))) continue;
    cleared.add(target);
    base = mapWorld(base, (ws) => ws.map((b) => (b.id !== leg.id ? b
      : withMortises({ ...b, holes: b.holes.filter((r) => !staleKeys.has(keyOf(leg, r))) }, mortisesOf(b).filter((m) => !staleKeys.has(mkeyOf(leg, m)))))));
  }

  // Each member re-planned on its own.
  interface Planned { m: ApronMember; plan: ApronPlan; after: Board[]; loose?: [Mortise[], Mortise[]] }
  const planned: Planned[] = [];
  for (const m of members) {
    const { apron, found: f } = m;
    const legs = f.legs;
    const legsRefuse = legRefusal(doc, legs, nameOf, apronMirrored);
    if (legsRefuse) return legsRefuse;
    const line = apronLine(legs[0], legs[1], f.top - boardExtents(apron)[1] / 2, [nameOf(legs[0]), nameOf(legs[1])]);
    if (typeof line === 'string') return line;
    // The frame turns 0 along X, 90 along Z, its min end at the world min (a reversed apron is its twin here, above): any
    // other turn is a run swung to the other world axis (a diagonal's: the nearer one, diagonal aprons spec A7).
    const axis = line.run.axis;
    if ((axis === 0 ? 0 : 90) !== apron.rotation) return apronTurned(nameOf(apron));
    const e = boardExtents(apron);
    const thickness = e[axis === 0 ? 2 : 0];
    const ids: [string, string] = [legs[0].id, legs[1].id];
    if (f.joint === 'loose' && line.run.u) return APRON_LOOSE_ANGLED;
    if (f.joint === 'loose') {
      // Apron loose tenon spec §7.2: the apron re-framed (its mortises KEPT, the stored objects), each used leg mortise moved in place.
      const fr = apronFrame(legs[0], legs[1], { top: f.top, width: e[1], thickness, offset: f.offset }, doc.units, [nameOf(legs[0]), nameOf(legs[1])]);
      if (typeof fr === 'string') return fr;
      const placed: Board = { ...apron, length: fr.length, position: fr.position, angleCuts: fr.angleCuts };
      const loose: [Mortise[], Mortise[]] = [[], []];
      for (const i of [0, 1] as const) {
        const leg = legs[i];
        // Leg i's entry face looks toward the other leg (the frame's `entries`, by which leg is at which end).
        const entry = fr.entries[fr.legOf[0] === i ? 0 : 1];
        for (const [j, am] of f.ends[i].entries()) {
          const mm = movedLegMortise(placed, am, leg, m.loose![i][j] ?? null, entry);
          if (!mm) return apronLooseUnpaired(nameOf(apron), nameOf(leg));
          loose[i].push(mm);
        }
      }
      planned.push({ m, plan: { apron: placed, container: parentPath(apron.id), legs: [], notes: [], stagger: 0 }, after: world, loose });
      continue;
    }
    // fu 719: under a cap, each BLIND tenon longer than it is shortened to it and its mortise keeps its found clearance.
    const through = ([0, 1] as const).map((i) => m.mortises[i] !== null && isThrough(m.mortises[i]!));
    const L = cap;
    const capped = (ts: FoundTenonApron['tenons']) => (L === null ? ts
      : ts.map((t, i) => (!through[i] && t.length > L + EPS ? { ...t, length: L } : t)) as FoundTenonApron['tenons']);
    const plan = f.joint === 'tenons'
      ? ((tenons) => apronPlan(base, ids, {
        joint: 'tenons', top: f.top, width: e[1], thickness, tenon: f.tenon, tenonLength: L === null ? f.tenonLength : Math.min(f.tenonLength, L), offset: f.tenonOffset,
      }, {
        offset: f.offset, tenons, name: nameOf(apron),
        depths: ([0, 1] as const).map((i) => (m.mortises[i] ? (through[i] ? 'through' as const : mortiseDepth(legs[i]!, m.mortises[i]!) - (f.tenons[i]!.length - tenons[i]!.length)) : undefined)
          ?? tenons[i]!.length + f.clearance[i]!) as [number | 'through', number | 'through'],
        flares: [m.mortises[0]?.flare, m.mortises[1]?.flare],
      }, except))(capped(f.tenons))
      : apronPlan(base, ids, {
        top: f.top, width: e[1], thickness, dowels: f.dowels, diameter: f.diameter, legDepth: f.legDepth, apronDepth: f.apronDepth,
      }, { offset: f.offset, stagger: f.stagger, name: nameOf(apron) }, except);
    if (typeof plan === 'string') {
      if (f.joint === 'tenons' && legs.some((l) => plan === apronMortiseFaulted(nameOf(l), apronMortiseWords('meets')))) tell.meets = true;
      return plan;
    }
    let after = base;
    for (const l of plan.legs) {
      after = mapWorld(after, (ws) => ws.map((b) => {
        if (b.id !== l.id) return b;
        const next = { ...b, holes: l.holes };
        return l.mortises ? withMortises(next, l.mortises) : next;
      }));
    }
    planned.push({ m, plan, after: worldParts(after) });
  }

  // The leg rows and mortises, written on a trial document through `mapWorld` (lowered to each storage target in its own
  // frame), each used one replaced IN PLACE; one two members plan is compared in the second member's leg, after the first's
  // write.
  let trial = doc;
  const writer = new Map<string, Planned>();
  const firstLeg = new Map<string, string>();
  const mortisesWritten = new Set<string>();
  const placed: { legId: string; rowId: string }[] = [];
  const placedM: { legId: string; id: string }[] = [];
  const patches: { id: string; patch: Partial<Board> }[] = [];
  // Each member's patch (before the claims, so a disagreement can compare two members' shared values).
  const patchOf = new Map<Planned, Partial<Board>>();
  for (const p of planned) {
    const { apron } = p.m;
    const newRows = [endRows(p.plan.apron, 'min'), endRows(p.plan.apron, 'max')] as const;
    // The apron's patch: its stored values kept within 1e-9; end cuts' ids kept by end, dowel rows' by end and station.
    const keep = (v: number, s: number) => (Math.abs(v - s) <= EPS ? s : v);
    const length = keep(p.plan.apron.length, apron.length);
    const position: Board['position'] = [0, 1, 2].map((q) => keep(p.plan.apron.position[q]!, apron.position[q]!)) as Board['position'];
    // A diagonal's angle in plan goes with the run (diagonal aprons spec A7); `undefined` takes it off legs square again. No key
    // for an apron square before and after.
    const to = p.plan.apron.swing;
    const swing = to === undefined && apron.swing === undefined ? {}
      : { swing: to !== undefined && apron.swing !== undefined ? keep(to, apron.swing) : to };
    // In the stored order: each end cut replaced in place by its end's planned one (its id kept; the stored object when they
    // agree), or dropped when that end is now square; every other angle cut kept; an end newly cut appended.
    const plannedAt = (from: CutFrom) => p.plan.apron.angleCuts.find((c) => c.from === from);
    const angleCuts: AngleCut[] = [];
    for (const c of apron.angleCuts) {
      if (!isEndCut(c)) { angleCuts.push(c); continue; }
      const q = plannedAt(c.from as CutFrom);
      if (q) angleCuts.push(cutsAgree(c, q) ? c : { ...q, id: c.id });
    }
    for (const q of p.plan.apron.angleCuts) if (!apron.angleCuts.some((c) => isEndCut(c) && c.from === q.from)) angleCuts.push(q);
    const swap = new Map<string, HoleRow>();
    for (const i of [0, 1] as const) {
      for (const [j, a] of newRows[i].entries()) {
        const was = p.m.rows[i][j];
        if (was) swap.set(was.id, boresAgree(apron, was, a) ? was : { ...a, id: was.id });
      }
    }
    const holes = apron.holes.map((r) => swap.get(r.id) ?? r);
    // A twin's patch turned back to the apron's own turn (R5b): the flips are exact, so a value kept above is kept here.
    // A row it re-planned is written in the bore core's own tie (`tieNormal`: a centred bore `min`), as the apron's canonical
    // placement would write it, so two copies fitted from either side group as one cut-list row (inv 40); a kept row is the
    // stored one.
    // fu 719: a tenon shortened by the search is written (the planned ones, ids kept); otherwise tenons are never in a patch.
    const plannedT = p.plan.apron.rectTenons ?? [];
    const shortened = p.m.found.joint === 'tenons' && rectTenonsOf(apron).some((t) => plannedT.some((q) => q.id === t.id && q.length !== t.length));
    const rectTenons = shortened ? rectTenonsOf(apron).map((t) => plannedT.find((q) => q.id === t.id) ?? t) : undefined;
    const back = real.get(apron.id) === apron ? null : halfTurnInPlace({ ...apron, length, position, angleCuts, holes, ...(rectTenons ? { rectTenons } : {}) });
    const replaced = new Set([...swap].filter(([id, r]) => r !== apron.holes.find((x) => x.id === id)).map(([id]) => id));
    patchOf.set(p, back ? { length: back.length, position: back.position, ...swing, angleCuts: back.angleCuts,
      holes: back.holes.map((r) => (replaced.has(r.id) ? { ...tieNormal(back, r), id: r.id } : r)), ...(rectTenons ? { rectTenons: back.rectTenons } : {}) }
      : { length, position, ...swing, angleCuts, holes, ...(rectTenons ? { rectTenons } : {}) });
  }
  // A shared row or mortise planned in two places. Two LINKED aprons (one Shape) whose shared values truly differ say so —
  // their lengths or end cuts (lowered into the Shape, `sharedPlansAgree`, AP-R18), or their one shared tenon offset toward
  // the outside for one and the inside for the other (`towardOutside`) — each with the remedy that resolves it; anything
  // else (different tops, a reveal: the parts' own placement) is the legs' shared holes (`apronClosureDisagrees`).
  const disagree = (a: Planned, b: Planned): string => {
    const names = a === b ? [nameOf(a.m.apron)] : [nameOf(a.m.apron), nameOf(b.m.apron)];
    const sh = a.m.apron.shape;
    if (sh === undefined || sh !== b.m.apron.shape) return apronClosureDisagrees(names);
    const lowered = (q: Planned) => mapWorld(doc, (ws) => ws.map((x) => (x.id === q.m.apron.id ? { ...x, ...patchOf.get(q)! } : x)))
      .shapes.find((x) => x.id === sh)!;
    if (!sharedPlansAgree(lowered(a), lowered(b))) return apronLinkedDisagree(names);
    const fa = a.m.found;
    const fb = b.m.found;
    if (fa.joint === 'tenons' && fb.joint === 'tenons'
      && Math.abs(towardOutside(world, a.m.apron, fa) - towardOutside(world, b.m.apron, fb)) > EPS) return apronLinkedTenons(names);
    return apronClosureDisagrees(names);
  };
  const claim = (key: string, p: Planned, leg: Board): Planned | null => {
    const by = writer.get(key);
    if (by) return by;
    writer.set(key, p);
    if (!firstLeg.has(holesKey(doc, leg))) firstLeg.set(holesKey(doc, leg), leg.id);
    return null;
  };
  for (const p of planned) {
    const { apron } = p.m;
    const newRows = [endRows(p.plan.apron, 'min'), endRows(p.plan.apron, 'max')] as const;
    if (p.loose) {
      // Apron loose tenon spec §7.2: each used leg mortise in place (index and id kept; the stored object when it agrees), a new one appended.
      for (const i of [0, 1] as const) {
        for (const [j, planM] of p.loose[i].entries()) {
          const leg = worldParts(trial).find((b) => b.id === p.m.found.legs[i].id)!;
          const old = p.m.loose![i][j] ?? null;
          const now = old ? mortisesOf(leg).find((x) => x.id === old.id) : undefined;
          const mm: Mortise = now && mortisesAgree(now, planM) ? now : { ...planM, id: old?.id ?? planM.id };
          const by = claim(mkeyOf(leg, mm), p, leg);
          // By another member or by THIS one at its other end (fu 931 §6: one stored mortise serving both ends of one apron): the
          // two plans must agree, else the closure refuses — never a silent one-end write.
          if (by) {
            if (!mortisesAgree(mortisesOf(leg).find((x) => x.id === mm.id)!, planM)) return disagree(by, p);
          } else if (mm !== now) {
            mortisesWritten.add(holesKey(doc, leg));
            trial = mapWorld(trial, (ws) => ws.map((b) => (b.id !== leg.id ? b
              : withMortises(b, now ? mortisesOf(b).map((x) => (x.id === mm.id ? mm : x)) : [...mortisesOf(b), mm]))));
          }
          placedM.push({ legId: leg.id, id: mm.id });
        }
      }
    } else if (p.m.found.joint === 'tenons') {
      for (const i of [0, 1] as const) {
        const legAfter = p.after.find((b) => b.id === p.m.found.legs[i].id)!;
        const t = p.plan.apron.rectTenons!.find((x) => x.end === (i === 0 ? 'min' : 'max'))!;
        const planM = mortisesOf(legAfter).find((x) => seatedInMortise(p.plan.apron, t, legAfter, x, bt));
        if (!planM) throw new Error('apronRefitPlan: a planned tenon has no mortise');
        const leg = worldParts(trial).find((b) => b.id === legAfter.id)!;
        const old = p.m.mortises[i];
        const now = old ? mortisesOf(leg).find((x) => x.id === old.id) : undefined;
        // Drawbore pins spec D8 (fu 711): a moved mortise keeps its pin (the plan never makes one), before both comparisons.
        // fu 1131: written from the face the stored one is entered from (one hole, either face), so its pin's numbers keep their
        // meaning and two members' plans of it agree. Before the pin is carried.
        const planP = keepMortisePin(enteredFrom(legAfter, planM, now ?? old), now ?? old);
        const mm: Mortise = now && mortisesAgree(now, planP) ? now : { ...planP, id: old?.id ?? planM.id };
        const by = claim(mkeyOf(leg, mm), p, leg);
        // By another member or by THIS one at its other end (fu 931 §6): the two plans must agree.
        if (by) {
          if (!mortisesAgree(mortisesOf(leg).find((x) => x.id === mm.id)!, planP)) return disagree(by, p);
        } else if (mm !== now) {
          mortisesWritten.add(holesKey(doc, leg));
          trial = mapWorld(trial, (ws) => ws.map((b) => (b.id !== leg.id ? b
            : withMortises(b, now ? mortisesOf(b).map((x) => (x.id === mm.id ? mm : x)) : [...mortisesOf(b), mm]))));
        }
        placedM.push({ legId: leg.id, id: mm.id });
      }
    } else {
      for (const i of [0, 1] as const) {
        for (const [j, a] of newRows[i].entries()) {
          const legAfter = p.after.find((b) => b.id === p.m.found.legs[i].id)!;
          const planRow = legAfter.holes.find((r) => isDowelPair(p.plan.apron, a, legAfter, r));
          if (!planRow) throw new Error('apronRefitPlan: a planned dowel has no leg row');
          const leg = worldParts(trial).find((b) => b.id === legAfter.id)!;
          const old = p.m.used[i][j] ?? null;
          const now = old ? leg.holes.find((r) => r.id === old.id) : undefined;
          const row: HoleRow = now && rowsAgree(now, planRow) ? now : { ...planRow, id: old?.id ?? planRow.id };
          const by = claim(keyOf(leg, row), p, leg);
          // By another member or by THIS one at its other end (fu 934: one stored row serving both ends of one dowelled apron): the
          // two plans must agree, else the closure refuses — never a silent one-end write.
          if (by) {
            if (!rowsAgree(leg.holes.find((r) => r.id === row.id)!, planRow)) return disagree(by, p);
          } else {
            trial = mapWorld(trial, (ws) => ws.map((b) => (b.id !== leg.id ? b
              : { ...b, holes: old ? b.holes.map((r) => (r.id === old.id ? row : r)) : [...b.holes, row] })));
          }
          placed.push({ legId: leg.id, rowId: row.id });
        }
      }
    }

    patches.push({ id: apron.id, patch: patchOf.get(p)! });
  }

  // Two members on ONE Shape (linked aprons, inv 45): each patch lowered ALONE into the Shape (the write-back's own lowering,
  // so a mirrored user is compared in the Shape's hand); different shared values refuse (both named). Agreeing ones are written
  // once: the later member keeps its FULL patch (its new extents are what the write-back's `lower` corrects a turned box's corner
  // offset by), its shared values replaced by the first member's EXACTLY as the later member sees them (the first lowering,
  // resolved for the later member: its own `mirrored` flag and chain applied), so the two shared edits are bit-identical. A
  // tenoned apron's tenons (SHARED) are in a patch only when the fu 719 search shortened them; then the later member takes the
  // first's too (`sharedPlansAgree` compares them).
  const onShape = new Map<string, { apron: Board; shape: Shape; doc: SloydDocument }>();
  for (const q of patches) {
    const a = world.find((b) => b.id === q.id)!;
    if (a.shape === undefined) continue;
    const lowered = mapWorld(trial, (ws) => ws.map((b) => (b.id === q.id ? { ...b, ...q.patch } : b)));
    const shape = lowered.shapes.find((s) => s.id === a.shape)!;
    const prior = onShape.get(a.shape);
    if (!prior) { onShape.set(a.shape, { apron: a, shape, doc: lowered }); continue; }
    if (!sharedPlansAgree(prior.shape, shape)) return apronLinkedDisagree([nameOf(prior.apron), nameOf(a)]);
    const seen = worldParts(prior.doc).find((b) => b.id === q.id)!;
    q.patch = { ...q.patch, length: seen.length, angleCuts: seen.angleCuts, holes: seen.holes, ...('rectTenons' in q.patch ? { rectTenons: seen.rectTenons } : {}) };
  }

  // On the final rows: every moved leg row's faults, then each member apron's dowel rows'; every used mortise's, then each
  // tenoned member's tenons'.
  const after = worldParts(mapWorld(trial, (ws) => ws.map((b) => {
    const q = patches.find((x) => x.id === b.id);
    return q ? { ...b, ...q.patch } : b;
  })));
  for (const { legId, rowId } of placed) {
    const leg = after.find((b) => b.id === legId)!;
    const faults = holeFaults(leg, leg.holes.find((r) => r.id === rowId)!, { camPairs: false });
    if (faults.length > 0) return apronLegBoreFaulted(nameOf(leg), socketFaultWords(faults[0]!));
  }
  for (const q of patches) {
    const a = after.find((b) => b.id === q.id)!;
    for (const r of [...endRows(a, 'min'), ...endRows(a, 'max')]) {
      const faults = holeFaults(a, r, { camPairs: false });
      if (faults.length > 0) return apronBoreFaulted(nameOf(a), socketFaultWords(faults[0]!));
    }
  }
  for (const { legId, id } of placedM) {
    const leg = after.find((b) => b.id === legId)!;
    const m = mortisesOf(leg).find((x) => x.id === id)!;
    const faults = flatMortiseFaults(leg, m, bt);
    if (faults.length > 0) return apronMortiseFaulted(nameOf(leg), mortiseWords(leg, m, faults, doc));
  }
  for (const p of planned) {
    if (p.m.found.joint !== 'tenons') continue;
    const a = after.find((b) => b.id === p.m.apron.id)!;
    for (const t of rectTenonsOf(a)) {
      const faults = rectTenonFaults(a, t);
      if (faults.length > 0) return apronTenonFaulted(nameOf(a), apronTenonWords(faults[0]!));
    }
  }

  // fu 1131 (E7): two aprons on opposite faces of ONE leg may both reach its one through hole, and only one holds it
  // (`mortiseJointsOf`'s claim). Every placement of a member is asked, since the closure itself never counts as "taken".
  if (planned.some((p) => p.m.mortises.some((m) => m !== null && isThrough(m)))) {
    const joints = mortiseJointsOf(after, bt);
    for (const a of after) {
      if (!except.has(a.id)) continue;
      for (const t of builtRectTenons(a)) {
        if (joints.some((j) => after[j.tenonPart]!.id === a.id && j.tenon === t.id)) continue;
        for (const leg of after) {
          const m = mortisesOf(leg).find((x) => seatSide(a, t, leg, x, bt) === 'exit');
          const holder = m && joints.find((j) => after[j.mortisePart]!.id === leg.id && j.mortise === m.id);
          // Named: the OTHER apron, whichever of the two is being fitted.
          if (holder) return apronTaken(nameOf(after[holder.tenonPart]!.id === apronId ? a : after[holder.tenonPart]!));
        }
      }
    }
  }

  // Apron loose tenon spec §7.3: the recogniser ASSERTED — every loose member's end mortises paired with its legs on the final document.
  if (planned.some((p) => p.loose)) {
    const final = loosePartners({ ...doc, boards: after });
    for (const p of planned) {
      if (!p.loose || p.m.found.joint !== 'loose') continue;
      for (const i of [0, 1] as const) {
        const leg = p.m.found.legs[i];
        for (const am of p.m.found.ends[i]) {
          if (final.get(`${p.m.apron.id}\u0000${am.id}`)?.part !== leg.id) return apronLooseUnpaired(nameOf(p.m.apron), nameOf(leg));
        }
      }
    }
  }

  const legsOut: StretcherLeg[] = [...firstLeg.entries()].map(([target, id]) => {
    const b = after.find((x) => x.id === id)!;
    return { id, holes: b.holes, ...(mortisesWritten.has(target) ? { mortises: [...mortisesOf(b)] } : {}) };
  });
  return { aprons: patches, legs: legsOut };
}
