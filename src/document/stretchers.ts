import type { Board, HoleRow, Mortise, Rotation, RoundTenon, SloydDocument } from './types';
import type { Units } from '../units/length';
import type { V3 } from './angleCuts';
import { DEFAULT_MATERIAL } from './types';
import { boardExtents, snapStep, snapToGrid } from './geometry';
import { createBoard } from './document';
import { nextId } from './ids';
import { roundStock, turnedRound } from './roundStock';
import { uniqueName } from './names';
import { holeRowValues, mm, socketPinKeys } from './holes';
import { camRowIds } from './camBolt';
import { degreesOf, leans, leanTwist, swings, tilts } from './lean';
import { clipConvex, type BodyFace } from './bodies';
import { worldBodyFaces } from './leanContacts';
import { holeFaults, type HoleFaultKind } from './holeFaults';
import { socketFaultWords } from './holeText';
import { worldBodies } from './drawing';
import { toWorld } from './snapPoints';
import { boreAlongAxis, boreEnds, faceCrossing, partAxis, roundTo, rungEntryOf, rungSocketRow, shoulderStep, socketTooSteep, type WorldAxis } from './legSockets';
import { builtTenons, hasRoundPin, shoulderAt, slopedShoulder, TENON_FIELDS, tenonAt, tenonFaults, tenonsOf, tenonStep, withTenons } from './roundTenons';
import { tenonFaultText } from './tenonText';
import { seatedIn } from './tenonJoints';
import { TOUCH } from './checkTolerances';
import { containerAt, displayNames, flatDocument, instancesOn, parentPath, worldParts } from './tree';
import { mortisesOf } from './mortises';
import { mapWorld, storageKey } from './treeEdit';
import { addedOverlaps } from './designCheck';
import {
  STRETCHER_CONTAINERS, STRETCHER_NOT_SQUARE, STRETCHER_SIZE_POSITIVE, stretcherAmbiguous, stretcherAngleNote, stretcherAtCorner, stretcherClosureDisagrees,
  stretcherDifferentSocket, stretcherLinkedDisagree, stretcherLinkNote, stretcherMirrored, stretcherOutOfReach, stretcherSocketFaulted, stretcherTaken,
  stretcherOverlapNote, stretcherTooDeep, stretcherTurned, stretcherTurnedLeg,
  stretcherTooShallow, STRETCHER_RAILS_NOT_PARALLEL, stretcherRailsLinked, stretcherRailsNoOverlap, stretcherPastShoulders,
} from './stretcherText';
import { dot, sub } from './vec';

/**
 * Stretchers (splayed legs chunk 3, fu 438; stretchers spec §3, §6.1): a level rung between two upright legs at a typed
 * height, a round tenon on each end, each seated in a blind socket bored along the rung's exact axis into its leg. Nothing
 * new is stored: the rung is an ordinary flat part with two `RoundTenon`s, its sockets ordinary single-hole `HoleRow`s. Pure;
 * the store writes the plan (the rung into the legs' container, each leg's holes through `mapWorld`, inv 46).
 */

/** World comparisons (Global Constraints): every number comes through one `partAxis` and the placement, ~1e-15. */
const EPS = 1e-9;
/** The two axis points must differ in exactly one of X and Z by more than this (spec §3.1). */
const SQUARE_EPS = 1e-6;

/** Defaults (Global Constraints): the rung size, the tenon diameter and the default height's stagger, per the units. */
export const RUNG_SIZE = { imperial: 1, metric: mm(25) } as const;
export const RUNG_TENON = { imperial: 5 / 8, metric: mm(16) } as const;
export const RUNG_STAGGER = { imperial: 1.5, metric: mm(40) } as const;
const metric = (u: Units) => u.display === 'metric-mm';
export const rungSize = (u: Units) => (metric(u) ? RUNG_SIZE.metric : RUNG_SIZE.imperial);
export const rungTenon = (u: Units) => (metric(u) ? RUNG_TENON.metric : RUNG_TENON.imperial);

/** `v` rounded DOWN to the drag grid (`snapStep`; spec §3.3), with `roundUp`'s tolerance so a value a hair under a grid
 *  point keeps it. Metric as `k / 25.4` (snapToGrid's form, so the stored length is what a typed `k` mm gives). */
export function floorToGrid(v: number, units: Units): number {
  return metric(units) ? Math.floor(v * 25.4 + EPS) / 25.4 : Math.floor(v / snapStep(units) + EPS) * snapStep(units);
}

const along = (p: readonly number[], w: readonly number[], s: number): V3 => [p[0]! + s * w[0]!, p[1]! + s * w[1]!, p[2]! + s * w[2]!];

/** The world points where `leg`'s axis meets its length's two end faces (at the centre: square or mitered, `shoulderAt`
 *  with a zero length), `min` end first. */
function axisEnds(leg: Board): [V3, V3] {
  const at = (end: RoundTenon['end']) =>
    toWorld(leg, { length: shoulderAt(leg, { end, length: 0 }), width: leg.width / 2, thickness: leg.thickness / 2 });
  return [at('min'), at('max')];
}

/** A part's top height: its axis's highest world Y (Global Constraints' default height). */
export function axisTop(leg: Board): number {
  const [a, b] = axisEnds(leg);
  return Math.max(a[1], b[1]);
}

/** Where `leg`'s axis (`partAxis`) crosses `y = h`, or null when `h` is not strictly between the axis's lowest and
 *  highest world Y (spec §3.1). */
function axisAt(leg: Board, h: number): V3 | null {
  const [a, b] = axisEnds(leg);
  if (!(h > Math.min(a[1], b[1]) + EPS && h < Math.max(a[1], b[1]) - EPS)) return null;
  const { p, u } = partAxis(leg);
  const t = (h - p[1]) / u[1];
  return [p[0] + t * u[0], h, p[2] + t * u[2]];
}

/** A rung's axis (spec §3.1): from leg `a`'s axis point `p0` to leg `b`'s `p1`, both at `y = h`, EXACTLY along world axis
 *  `axis` (X 0, Z 2) — the cross coordinate the two points' midpoint. */
export interface RungLine { p0: V3; p1: V3; axis: 0 | 2;
  /** A DIAGONAL's unit direction, `p0` toward `p1` (diagonal stretchers spec D8), `axis` then the world axis nearer it. Absent on
   *  a square line, whose numbers are the axis-aligned ones exactly. */
  u?: V3 }

/** The line's unit direction as a bore axis: a square line's is its positive world axis. */
const alongLine = (line: RungLine): V3 => line.u ?? (line.axis === 0 ? [1, 0, 0] : [0, 0, 1]);

/**
 * The rung's axis between legs `a` and `b` at height `h` (spec §3.1): the points where the legs' axes (`partAxis`) cross
 * `y = h`, which must differ in exactly one of X and Z (to 1e-6), made exactly axis-aligned (the cross coordinate their
 * midpoint, Y = h), so both sockets are bored along one exact line and the joints seat at 1e-9 by construction. Refusals:
 * a leg whose axis does not reach `h` (strictly inside, `stretcherOutOfReach`, named by `names` or the part's own name),
 * then the not-square sentence (`notSquare`: the stretcher's by default; an apron passes its own, aprons spec §3.1 — the
 * run is ONE function).
 */
export function rungLine(a: Board, b: Board, h: number, names: readonly [string, string] = [a.name, b.name],
  notSquare: string = STRETCHER_NOT_SQUARE): RungLine | string {
  const pa = axisAt(a, h);
  if (!pa) return stretcherOutOfReach(names[0]);
  const pb = axisAt(b, h);
  if (!pb) return stretcherOutOfReach(names[1]);
  const dx = Math.abs(pa[0] - pb[0]) > SQUARE_EPS;
  const dz = Math.abs(pa[2] - pb[2]) > SQUARE_EPS;
  if (dx === dz) return notSquare;
  const axis = dx ? 0 : 2;
  const c = axis === 0 ? 2 : 0;
  const mid = (pa[c] + pb[c]) / 2;
  const p0: V3 = [pa[0], h, pa[2]];
  const p1: V3 = [pb[0], h, pb[2]];
  p0[c] = mid;
  p1[c] = mid;
  return { p0, p1, axis };
}

/** The axis between two legs that are NOT square to each other (diagonal stretchers spec D8), or null when their axes cross
 *  `y = h` at one plan point. Add stretcher's and Add apron's (fu 679). */
export function diagonalLine(a: Board, b: Board, h: number): RungLine | null {
  const p0 = axisAt(a, h);
  const p1 = axisAt(b, h);
  if (!p0 || !p1) return null;
  const d: V3 = [p1[0] - p0[0], 0, p1[2] - p0[2]];
  const n = Math.hypot(d[0], d[2]);
  if (n <= SQUARE_EPS) return null;
  return { p0, p1, axis: Math.abs(d[0]) >= Math.abs(d[2]) ? 0 : 2, u: [d[0] / n, 0, d[2] / n] };
}

/** The turn and swing that point a level part's length (min end toward max) along the level unit direction `v` (spec D8): its
 *  own quarter turn kept when `v` is within 45° of it, else the nearest. `swing` is the exact ratio, never through degrees. */
function headingOf(v: V3, own: Rotation = 0): { rotation: Rotation; swing: number | undefined } {
  // The length's world direction at each turn (inv 44), and the way a swing carries it (the next turn's direction).
  const dirs: [Rotation, number, number][] = [[0, 1, 0], [90, 0, -1], [180, -1, 0], [270, 0, 1]];
  const reach = (i: number) => v[0] * dirs[i]![1] + v[2] * dirs[i]![2];
  let i = own / 90;
  if (reach(i) < Math.abs(reach((i + 1) % 4)) - EPS) i = [0, 1, 2, 3].reduce((m, k) => (reach(k) > reach(m) + EPS ? k : m), 0);
  const s = reach((i + 1) % 4) / reach(i);
  return { rotation: dirs[i]![0], swing: Math.abs(s) <= EPS ? undefined : s };
}

/** The end's axis point and the unit direction toward the other end: exactly ±X or ±Z on a line square to the world (to
 *  `SQUARE_EPS`), else the line's own. */
function endOf(line: Pick<RungLine, 'p0' | 'p1'>, atStart: boolean): { p: V3; w: V3 } {
  const d = sub(line.p1, line.p0);
  const k = Math.abs(d[0]) >= Math.abs(d[2]) ? 0 : 2;
  if (Math.abs(d[k === 0 ? 2 : 0]) > SQUARE_EPS) {
    const n = Math.hypot(d[0], d[2]) * (atStart ? 1 : -1);
    return { p: atStart ? line.p0 : line.p1, w: [d[0] / n, 0, d[2] / n] };
  }
  const w: V3 = [0, 0, 0];
  w[k] = (d[k] > 0) === atStart ? 1 : -1;
  return { p: atStart ? line.p0 : line.p1, w };
}

// ---------------------------------------------------------------------------------------------------------------------
// H stretchers (fu 476, H stretchers spec §4): a middle rung between two RAILS — two parallel stretchers. Only the line and
// the finder differ from a leg-to-leg rung; the fit, the sockets and the re-fit are the same code.

/** A rail (spec §4.1): an unleaned part whose length is level, found as a stretcher between two upright legs
 *  (`legsStretcherOf`, never `stretcherOf`: the recursion is one level deep by construction). */
function isRail(world: readonly Board[], b: Board): boolean {
  return !leans(b) && b.posture !== 'upright' && rungAxisOf(b) !== null && legsStretcherOf(world, b) !== null;
}

/** Whether world parts `a` and `b` are both rails (the planner's dispatch: `railLine` then refuses any it cannot join). */
function bothRails(world: readonly Board[], a: Board, b: Board): boolean {
  return a.id !== b.id && isRail(world, a) && isRail(world, b);
}

/** Whether world parts `a` and `b` are two PARALLEL rails a middle rung may join (spec §4.1): the Properties gate, so the
 *  section never shows for a pair whose Add could only refuse as not parallel. */
export function railsPair(world: readonly Board[], a: Board, b: Board): boolean {
  return bothRails(world, a, b) && rungAxisOf(a) === rungAxisOf(b);
}

/** A rail's span between its two tenons' shoulders along world axis `j` (spec §4.2: never its extents, a round tenon lies
 *  inside `Board.length`), low first. */
function shoulderSpan(rail: Board, j: 0 | 2): [number, number] {
  const ts = tenonPair(rail)!;
  const a = onAxis(rail, shoulderAt(rail, ts[0]))[j];
  const b = onAxis(rail, shoulderAt(rail, ts[1]))[j];
  return [Math.min(a, b), Math.max(a, b)];
}

/**
 * A middle rung's axis between rails `a` and `b` at height `h` (spec §4.2): level, along the horizontal world axis `k`
 * square to the rails' (both along one axis `j`, else `STRETCHER_RAILS_NOT_PARALLEL`), at station `station` on `j` (Fit
 * again: the rung's own) or, absent, the middle of the rails' common shoulder span. Each axis point lies in its rail's
 * vertical centre plane (`partAxis`' coordinate on `k`). Refusals, in order: not parallel (or one plane), a common span no
 * longer than `cross` (the rung's section along `j`), a given station whose section leaves either span. Reach is `fitOn`'s.
 */
function railLine(a: Board, b: Board, h: number, cross: number, names: readonly [string, string], station?: { at: number; rung: string }):
  RungLine | string {
  const j = rungAxisOf(a);
  if (j === null || rungAxisOf(b) !== j) return STRETCHER_RAILS_NOT_PARALLEL;
  const k = j === 0 ? 2 : 0;
  const pa = partAxis(a).p[k];
  const pb = partAxis(b).p[k];
  if (Math.abs(pa - pb) <= SQUARE_EPS) return STRETCHER_RAILS_NOT_PARALLEL;
  const [a0, a1] = shoulderSpan(a, j);
  const [b0, b1] = shoulderSpan(b, j);
  const lo = Math.max(a0, b0);
  const hi = Math.min(a1, b1);
  let c: number;
  if (station === undefined) {
    if (hi - lo <= cross + EPS) return stretcherRailsNoOverlap(names[0], names[1]);
    c = (lo + hi) / 2;
  } else {
    c = station.at;
    if (c - cross / 2 < lo - EPS || c + cross / 2 > hi + EPS) return stretcherPastShoulders(station.rung, names[0], names[1]);
  }
  const p0: V3 = [0, h, 0];
  const p1: V3 = [0, h, 0];
  p0[k] = pa;
  p1[k] = pb;
  p0[j] = c;
  p1[j] = c;
  return { p0, p1, axis: k };
}

/**
 * THE line between a stretcher's two holders (spec §4.2a): two rails (`railsPair`) → `railLine`; anything else → `rungLine`
 * (unchanged, and Add apron's alone). `rung` (Fit again, the depth fields) gives a middle rung's own station and section.
 */
function lineBetween(world: readonly Board[], holders: readonly [Board, Board], h: number, names: readonly [string, string],
  o: { cross: number; rung?: { board: Board; name: string } }): RungLine | string {
  if (!bothRails(world, holders[0], holders[1])) {
    const line = rungLine(holders[0], holders[1], h, names);
    return line === STRETCHER_NOT_SQUARE ? diagonalLine(holders[0], holders[1], h) ?? line : line;
  }
  const j = rungAxisOf(holders[0]);
  const station = o.rung && j !== null ? { at: partAxis(o.rung.board).p[j], rung: o.rung.name } : undefined;
  return railLine(holders[0], holders[1], h, o.cross, names, station);
}

/** A rung's section in the world, square to its (horizontal) axis: `cross` across on the other horizontal axis, `up` on Y.
 *  Add stretcher's is square (the typed rung size); Fit again reads the rung's own (`sectionOf`). */
interface Section { cross: number; up: number; /** Turned round (fu 477, round stock spec R5): its diameter is `cross`. */ round?: true }
const squareSection = (size: number, round = false): Section => ({ cross: size, up: size, ...(round ? { round: true as const } : {}) });

const isDiagonal = (w: V3) => w[0] !== 0 && w[2] !== 0;

/** The four corner lines' offsets from the axis (section `s`, parallel to `w`): ±up/2 on Y and ±cross/2 on the other
 *  horizontal axis. */
function cornerOffsets(w: V3, s: Section): V3[] {
  if (isDiagonal(w)) {
    return [-1, 1].flatMap((y) => [-1, 1].map((x): V3 => [0 - x * w[2] * s.cross / 2, y * s.up / 2, x * w[0] * s.cross / 2]));
  }
  const c = w[0] !== 0 ? 2 : 0;
  const out: V3[] = [];
  for (const y of [-1, 1]) for (const x of [-1, 1]) {
    const o: V3 = [0, y * s.up / 2, 0];
    o[c] = x * s.cross / 2;
    out.push(o);
  }
  return out;
}

/** Along the line `q(s) = q0 + s·w`, the interval `[lo, hi]` of `s` inside each of `leg`'s world bodies that it meets
 *  (`worldBodies`: the leaned bodies, R1, each convex — a box, or inside half-spaces `m·x + c ≥ 0`). The ONE line-vs-body
 *  clip: `exitAlong` (the shoulder station) and `rungLegAt` (the finder) both read it. */
export function bodySpans(leg: Board, q0: V3, w: V3): [number, number][] {
  const out: [number, number][] = [];
  for (const body of worldBodies(leg)) {
    let lo = -Infinity;
    let hi = Infinity;
    const clip = (num: number, den: number) => {
      // num + s·den ≥ 0
      if (Math.abs(den) <= 1e-15) { if (num < -EPS) lo = Infinity; return; }
      const s = -num / den;
      if (den > 0) lo = Math.max(lo, s); else hi = Math.min(hi, s);
    };
    if (body.box) {
      for (let i = 0; i < 3; i += 1) {
        clip(q0[i]! - body.box.min[i]!, w[i]!);
        clip(body.box.max[i]! - q0[i]!, 0 - w[i]!);
      }
    } else {
      for (const pl of body.planes) clip(dot(pl.m, q0) + pl.c, dot(pl.m, w));
    }
    if (lo <= hi + EPS && Number.isFinite(hi)) out.push([lo, hi]);
  }
  return out;
}

/** Along the line `q(s) = q0 + s·w`, the largest `s` inside any of `leg`'s world bodies (`bodySpans`), or null when the
 *  line meets none. */
function exitAlong(leg: Board, q0: V3, w: V3): number | null {
  const spans = bodySpans(leg, q0, w);
  return spans.length === 0 ? null : Math.max(...spans.map(([, hi]) => hi));
}

/** The farthest `leg`'s wood reaches along `w` from `p` inside the rung's section swept along `w`: its world bodies clipped by the
 *  section's four sides. -Infinity when none is inside. */
function farthestWithin(leg: Board, p: V3, w: V3, sec: Section): number {
  const n: V3 = [0 - w[2], 0, w[0]];
  // A round section's sides are a polygon ROUND its circle, so nothing inside it is missed.
  const sides = (sec.round ? mouthRing(w, 1).map((m) => [m, sec.cross])
    : [[n, sec.cross], [[0 - n[0], 0, 0 - n[2]], sec.cross], [[0, 1, 0], sec.up], [[0, -1, 0], sec.up]]) as [V3, number][];
  let far = -Infinity;
  for (const body of worldBodyFaces(leg)) {
    let faces = body as BodyFace[];
    for (const [m, size] of sides) faces = clipConvex(faces, { n: [0 - m[0], 0 - m[1], 0 - m[2]], d: dot(m, p) + size / 2 });
    for (const f of faces) for (const v of f.verts) far = Math.max(far, dot(sub(v, p), w));
  }
  return far;
}

/** Each corner line's exit from the leg's wood, as a distance from the end's point (`endOf`) toward the other end; null
 *  when a corner line meets no wood. */
function cornerExits(leg: Board, line: Pick<RungLine, 'p0' | 'p1'>, sec: Section, atStart: boolean): number[] | null {
  const { p, w } = endOf(line, atStart);
  const out: number[] = [];
  if (sec.round) {
    // All of its circle on the leg's face: the plane's nearest and farthest points on it, exact.
    const { face, from } = rungEntryOf(leg, w);
    const mouth = mouthAt(leg, line, atStart);
    if (mouth !== null && mouthRing(w, sec.cross / 2).every((o) => faceCrossing(leg, [p[0] + o[0], p[1] + o[1], p[2] + o[2]], w, face, from) !== null)) {
      const g = faceGradient(leg, w);
      const reach = g ? Math.hypot(...g) * sec.cross / 2 : 0;
      return [mouth - reach, mouth + reach];
    }
  }
  for (const o of sec.round ? mouthRing(w, sec.cross / 2) : cornerOffsets(w, sec)) {
    const s = exitAlong(leg, [p[0] + o[0], p[1] + o[1], p[2] + o[2]], w);
    if (s === null) return null;
    out.push(s);
  }
  // On a diagonal the leg's own edge can stand further out than all four corner lines, inside the rung's width (spec D9): the
  // farthest wood of the leg within the section, so the shoulder clears it.
  if (isDiagonal(w)) out.push(farthestWithin(leg, p, w, sec));
  return out;
}

/**
 * The shoulder station (spec §3.3): how far from the end's axis point (`line.p0` when `atStart`, else `line.p1`) the rung's
 * square section of side `size` has fully left `leg`'s (leaned) wood — the largest distance, over the four lines parallel
 * to the axis through the section's corners, to where that line leaves the leg's bodies. Throws when a corner line meets
 * no wood (the caller refuses first: `stretcherPlan`'s reach check).
 */
export function shoulderStation(leg: Board, line: Pick<RungLine, 'p0' | 'p1'>, size: number, atStart: boolean): number {
  const e = cornerExits(leg, line, squareSection(size), atStart);
  if (!e) throw new Error(`shoulderStation: a corner line misses ${leg.id}`);
  return stationOf(e);
}

/** The station from one end's four corner exits (`cornerExits`): the plan computes the exits once per end. */
const stationOf = (exits: readonly number[]) => Math.max(...exits);
/**
 * THE shoulder gap (spec §5.3, ruling P1; `stretcherPlan` and `stretcherOf` both read it, over `cornerExits`): with the
 * shoulder placed `shoulder` from the end's point, the most any of its four corners stands off the leg's wood — the
 * shoulder's distance less the nearest corner line's exit.
 */
const gapOf = (exits: readonly number[], shoulder: number) => shoulder - Math.min(...exits);

/** Points round a bore of radius `r` along the level direction `w`, the two level and two plumb ones exact. */
const mouthRing = (w: V3, r: number): V3[] => Array.from({ length: 32 }, (_, i) => {
  const a = (i * Math.PI) / 16;
  return [0 - w[2] * r * Math.cos(a), r * Math.sin(a), w[0] * r * Math.cos(a)];
});

/** Whether the rung's section at this end lies on `leg`'s entry face (ruling T1a, before `rungSocketRow`, which throws
 *  otherwise): the centre line and the four corner lines, run into the leg, cross the entry face's plane (`rungEntryOf`,
 *  THE choice) inside its rectangle; and the tip, `tipAt` from the axis point, is short of the centre line's crossing. */
function onEntryFace(leg: Board, line: Pick<RungLine, 'p0' | 'p1'>, sec: Section, atStart: boolean, tipAt: number, diameter: number): boolean {
  const { p, w } = endOf(line, atStart);
  const { face, from } = rungEntryOf(leg, w);
  const cross = (q0: V3): number | null => faceCrossing(leg, q0, w, face, from);
  const centre = cross(p);
  if (centre === null || centre <= tipAt + EPS) return false;
  // A diagonal's shoulder may overhang the leg's edge (spec D11): its SOCKET must lie on the face, not the whole section.
  const rim = isDiagonal(w) ? mouthRing(w, diameter / 2) : sec.round ? mouthRing(w, sec.cross / 2) : cornerOffsets(w, sec);
  return rim.every((o) => cross([p[0] + o[0], p[1] + o[1], p[2] + o[2]]) !== null);
}

/** Whether rung tenon `t` (of `rung`) enters the single bore `row` of `leg` by more than `TOUCH` along its outward
 *  direction `w` from the shoulder at world point `s` (`seatedIn`'s rule 5, measured the same way). */
function enters(leg: Board, row: HoleRow, s: V3, w: V3, length: number): boolean {
  const [m, f] = boreEnds(leg, row).map((q) => dot(sub(q, s), w)) as [number, number];
  return Math.min(length, Math.max(m, f)) - Math.max(0, Math.min(m, f)) > TOUCH;
}

/** Whether `leg` leans TURNED with a non-zero twist (`leanTwist`, lean.ts' ONE twist computation; it reads the slopes, never
 *  `square`, so the square-set test is here). A turned lean with zero twist (rake-only, splay-only) is the square-set map. */
function turnedLeg(leg: Board): boolean {
  if (!tilts(leg) || !leg.lean || leg.lean.square) return false;
  return Math.abs(leanTwist(leg, leg.lean) ?? 0) > EPS;
}

/** One leg's entry in the plan: see `StretcherPlan.legs`. */
export interface StretcherLeg {
  id: string;
  holes: HoleRow[];
  /** That world part's FULL new mortise list in its own frame (apron tenons spec §4.1), present ONLY when the plan wrote its
   *  target's mortises (Add apron's tenon branch); absent, its mortises are untouched. */
  mortises?: Mortise[];
}

/** The add plan (spec §3, §6.1). */
export interface StretcherPlan {
  /** The new rung as a WORLD part (its id a fresh stored id, `nextId`; its name `uniqueName` among the legs' container's
   *  parts and assemblies, inv 8): the store adds it to `container` through the write-back (inv 46). */
  rung: Board;
  /** The legs' container path (`parentPath` of their world ids): null for the root. */
  container: string | null;
  /**
   * One entry per STORAGE target the plan writes (a Shape, inv 45, or one stored part shared by every placement of its
   * definition): `id` is the WORLD occurrence id of the selected leg that stands for that target, and `holes` that world
   * part's FULL new hole list in its own frame — its existing rows plus the new socket, or the existing list unchanged when
   * a row is reused. The store writes `{ ...worldPart, holes }` through `mapWorld` once per entry, which lowers it to the
   * Shape or the stored part (and through a mirrored Shape user's own flag). Two selected legs sharing one target share one
   * entry, carrying both sockets.
   */
  legs: StretcherLeg[];
  /** One `stretcherLinkNote` per OTHER world part (not the two legs) whose resolved holes gain a row, world order. */
  notes: string[];
  /** The larger end's widest shoulder-corner gap (`gapOf`, ruling P1). */
  gap: number;
}

/** A refusal, and the hole fault behind it when it is a socket's, or `taken` when the rung would sit on another
 *  (`defaultHeight` steps over `meets-hole` and `taken`). */
interface Refusal { sentence: string; holeFault?: HoleFaultKind; taken?: true }

/** THE "held" test (Fit's stale row, review M-3; Add's reuse, ruling TFa): the first world part other than `except` and the
 *  leg itself with a built tenon `seatedIn` row `r` of `leg`, or undefined. */
function holderOf(world: readonly Board[], leg: Board, r: HoleRow, except: string): Board | undefined {
  return world.find((a) => a.id !== except && a.id !== leg.id && builtTenons(a).some((x) => seatedIn(a, x, leg, r)));
}

/** The checks on the two legs before any geometry, in order (spec Amended S1, §3.2): a leg leaning TURNED with a non-zero
 *  twist (first), the legs' container, a leg reached through a mirrored instance (`mirrored`: the stretcher's sentence by
 *  default; an apron passes its own, aprons spec §3.1). Add stretcher, Fit again and Add apron share them. */
export function legRefusal(doc: SloydDocument, legs: readonly [Board, Board], nameOf: (b: Board) => string,
  mirrored: (leg: string) => string = stretcherMirrored, containers: string = STRETCHER_CONTAINERS): string | null {
  // A leg leaning TURNED with a non-zero twist is turned about its length (spec Amended S1): checked first.
  const turned = legs.find(turnedLeg);
  if (turned) return stretcherTurnedLeg(nameOf(turned));
  return containerRefusal(doc, legs, nameOf, mirrored, containers);
}

/** `legRefusal`'s container checks alone: what a plain butt asks (fu 1209 (b)), which needs only the face's plane, so a turned lean is fine. */
export function containerRefusal(doc: SloydDocument, legs: readonly [Board, Board], nameOf: (b: Board) => string,
  mirrored: (leg: string) => string, containers: string): string | null {
  const container = parentPath(legs[0].id);
  if (parentPath(legs[1].id) !== container) return containers;
  // "Reached through a mirrored instance": any instance on the chain, not the parity (two mirrors are still mirrors).
  const throughMirror = container === null ? false : (instancesOn(doc, container) ?? []).some((i) => i.mirrored === true);
  if (throughMirror) return mirrored(nameOf(legs[0]));
  return null;
}

/** The two ends, `line.p0`'s first. */
const ENDS = [true, false] as const;

/** THE fit on a rung's axis (spec §3.3), Add stretcher's and Fit again's: `L`, each end's tip `tips[i]` short of its leg's
 *  axis point, each end's corner exits and its shoulder's distance from the axis point (`shoulders`, the slack split evenly),
 *  the rung's centre `mid`, and each end's socket depth when typed (`depths`, fu 479: bored EXACT). */
interface Fit { L: number; tips: [number, number]; depths: Depths; exits: [number[], number[]]; shoulders: [number, number]; mid: V3; grads: [V3 | null, V3 | null] | null }

/** How the plane of `leg`'s entry face runs across a rung entering along `w` (fu 478, fitted shoulders spec F6): the world gradient, square
 *  to `w`, of its distance along `w`; null when the face is square to the rung (1e-9). */
function faceGradient(leg: Board, w: V3): V3 | null {
  const { face, from } = rungEntryOf(leg, w);
  const at = (v: number): V3 => toWorld(leg, { length: 0, width: 0, thickness: 0, [face]: v }) as V3;
  const n = sub(from === 'max' ? at(1) : at(0), from === 'max' ? at(0) : at(1));
  const nw = dot(n, w);
  const g: V3 = [w[0] - n[0] / nw, w[1] - n[1] / nw, w[2] - n[2] / nw];
  return Math.hypot(g[0], g[1], g[2]) <= EPS ? null : g;
}

/** A planned tenon number as stored, float noise off it (1e-10, well inside every seat and contact tolerance): the cut list matches
 *  cuts EXACTLY (inv 18), and two rungs that are one piece came out 0.8750000000000003 and 0.8749999999999994 long. */
const tidy = (v: number) => Math.round(v * 1e10) / 1e10;

/** The shoulder slopes on `rung`'s tenon at `end` that lay it on a face of gradient `g` (F6): the length runs along `w` from the
 *  `min` end and against it from the `max` one. */
function slopesOn(rung: Board, end: RoundTenon['end'], g: V3 | null): Pick<RoundTenon, 'slopeWidth' | 'slopeThickness'> {
  if (!g) return {};
  const o = toWorld(rung, { length: 0, width: 0, thickness: 0 });
  const along1 = (d: 'width' | 'thickness') => (end === 'min' ? 1 : -1) * dot(g, sub(toWorld(rung, { length: 0, width: 0, thickness: 0, [d]: 1 }), o));
  const sw = tidy(along1('width')), st = tidy(along1('thickness'));
  return { ...(Math.abs(sw) > EPS ? { slopeWidth: sw } : {}), ...(Math.abs(st) > EPS ? { slopeThickness: st } : {}) };
}

/** Whether a stretcher's shoulders are CUT TO ITS LEGS (F7): either tenon carries a slope. */
const isFitted = (ts: readonly RoundTenon[]) => ts.some(slopedShoulder);

/**
 * The least typed depth (fu 479): TOUCH plus the LARGEST half grid step (imperial 1/32"; metric's 0.5 mm is less). The slack
 * split takes under half a step off a typed tip, so at this floor the tip still enters its leg by more than TOUCH, which is what
 * `rungLegAt` needs to find the rung (below it the rung stops being a stretcher), on this fit and on every later one.
 */
export const STRETCHER_MIN_DEPTH = TOUCH + 1 / 32;

/** Each end's typed depth into its leg (`RoundTenon.depth`, fu 479), by tenon order; undefined: to the leg's axis. */
type Depths = readonly [number | undefined, number | undefined];
const NO_DEPTHS: Depths = [undefined, undefined];

/** How far end `atStart`'s socket mouth lies from its leg's axis point along the rung's axis: where the centre line crosses the
 *  leg's entry face (`rungEntryOf`, THE choice), or null where it does not (fu 479: a typed depth is measured from it). */
function mouthAt(leg: Board, line: Pick<RungLine, 'p0' | 'p1'>, atStart: boolean): number | null {
  const { p, w } = endOf(line, atStart);
  const { face, from } = rungEntryOf(leg, w);
  return faceCrossing(leg, p, w, face, from);
}

/**
 * The fit between `legs` (end 0 at `line.p0`) for a section `sec`; the refusal is T1a's out-of-reach sentence. Each end's tip
 * WANTS to sit at its leg's axis, or, with a typed depth `d` (fu 479), `d` in from its socket's mouth; the stock length is the
 * span between those rounded DOWN to the grid, the slack split evenly, so each tip stops short of where it wants by the same
 * amount. With no depth typed both want 0, which is the default arithmetic exactly (`tips` equal, `mid` the axis points' middle).
 */
function fitOn(legs: readonly [Board, Board], line: RungLine, sec: Section, units: Units, nameOf: (b: Board) => string,
  diameters: readonly [number, number], depths: Depths = NO_DEPTHS, fitted = false): Fit | string {
  const k = line.axis;
  const D = line.u ? Math.hypot(line.p1[0] - line.p0[0], line.p1[2] - line.p0[2]) : Math.abs(line.p1[k] - line.p0[k]);
  const want: number[] = [];
  for (const [i, atStart] of ENDS.entries()) {
    const d = depths[i];
    if (d === undefined) { want.push(0); continue; }
    if (d < STRETCHER_MIN_DEPTH - EPS) return stretcherTooShallow(nameOf(legs[i]!), STRETCHER_MIN_DEPTH, units);
    const mouth = mouthAt(legs[i]!, line, atStart);
    if (mouth === null) return stretcherOutOfReach(nameOf(legs[i]!));
    want.push(mouth - d);
  }
  const span = D - want[0]! - want[1]!;
  const L = floorToGrid(span, units);
  if (L <= EPS) return stretcherTooDeep(nameOf(legs[0]), nameOf(legs[1]));
  const tips: [number, number] = [want[0]! + (span - L) / 2, want[1]! + (span - L) / 2];
  // The rung's section must lie on each leg's entry face, with the tip inside (T1a), before any station is measured.
  const exits: number[][] = [];
  for (const [i, atStart] of ENDS.entries()) {
    const leg = legs[i]!;
    const e = onEntryFace(leg, line, sec, atStart, tips[i]!, diameters[i]!) ? cornerExits(leg, line, sec, atStart) : null;
    if (!e) return line.u ? stretcherAtCorner(nameOf(leg)) : stretcherOutOfReach(nameOf(leg));
    exits.push(e);
  }
  // Shoulders cut to the legs (fu 478, F6): each centred where the axis leaves its leg's face, exact; the leg is all behind that plane.
  // Neither face sloped: today's square shoulders (F6), so a fitted rung on square legs is an ordinary one.
  const g = fitted ? ENDS.map((atStart, i) => faceGradient(legs[i]!, endOf(line, atStart).w)) : [];
  const grads = g.some((x) => x !== null) ? [g[0]!, g[1]!] as [V3 | null, V3 | null] : null;
  const mouths = grads ? ENDS.map((atStart, i) => mouthAt(legs[i]!, line, atStart)!) : [];
  const sA = stationOf(exits[0]!);
  const sB = stationOf(exits[1]!);
  const S = floorToGrid(D - sA - sB, units);
  const slack = (D - sA - sB) - S;
  // Each shoulder's distance from its leg's axis point, the slack split evenly; each tenon what that placement leaves.
  // The rung's centre: the axis points' middle, moved toward the end whose tip stops further short (equal tips: exactly the middle).
  const sign = line.p1[k] >= line.p0[k] ? 1 : -1;
  const c = (line.p0[k] + line.p1[k]) / 2 + (tips[0] === tips[1] ? 0 : sign * (tips[0] - tips[1]) / 2);
  const cross = line.p0[k === 0 ? 2 : 0];
  const h = line.p0[1];
  return {
    L, tips, depths, exits: [exits[0]!, exits[1]!], shoulders: grads ? [mouths[0]!, mouths[1]!] : [sA + slack / 2, sB + slack / 2], grads,
    mid: line.u ? along([(line.p0[0] + line.p1[0]) / 2, h, (line.p0[2] + line.p1[2]) / 2], line.u, (tips[0] - tips[1]) / 2)
      : k === 0 ? [c, h, cross] : [cross, h, c],
  };
}

/** A min corner centring world extents `e` on `mid`. */
const centredOn = (mid: V3, e: readonly number[]): V3 => [mid[0] - e[0]! / 2, mid[1] - e[1]! / 2, mid[2] - e[2]! / 2];

/** Which of `rung`'s length ends faces `line.p0` (its first) and `line.p1`: by the rung's own axis (a turn-90 rung runs
 *  max → min along +Z, inv 44). `rung` centred on `mid`. */
function endsFacing(rung: Board, line: RungLine, mid: V3): readonly [RoundTenon['end'], RoundTenon['end']] {
  const aAtMax = dot(partAxis(rung).u, sub(line.p0, mid)) > 0;
  return aAtMax ? ['max', 'min'] : ['min', 'max'];
}

/** End `atStart`'s socket in `leg` (`rungSocketRow`, spec §3.4): along the rung's exact axis, its depth to the tip (`tipAt`
 *  short of the axis point) rounded up, or a typed `depth` EXACT (fu 479; the tip is then at most half a grid step short of
 *  its bottom), or `socketTooSteep`. Leg-local, so the holes already in the leg do not change it. */
function socketFor(leg: Board, line: RungLine, atStart: boolean, diameter: number, tipAt: number, units: Units, name: string,
  depth?: number, ream?: { taper: number; shoulderAt: number }): Omit<HoleRow, 'id'> | string {
  const { p, w } = endOf(line, atStart);
  const axis: WorldAxis = { p: line.p0, u: alongLine(line) };
  const r = rungSocketRow(leg, axis, w, diameter, along(p, w, tipAt), tenonStep(units), depth);
  if (typeof r === 'string') return socketTooSteep(name);
  if (!ream) return r;
  // Fu 1099 (a): a tapered rung tenon's socket is REAMED at its angle, its mouth the tenon's diameter where the axis crosses the
  // mouth (`seatedIn`'s seat rule), from the shoulder toward the tip, rounded to a size a maker reads (`shoulderStep`, as a
  // reamed leg's shoulder, well inside the 1/64" seat tolerance).
  const mouth = boreEnds(leg, { id: '', ...r })[0];
  const toward = Math.sign(tipAt - ream.shoulderAt);
  const dist = dot(sub(mouth, along(p, w, ream.shoulderAt)), w) * toward;
  const mouthDiameter = roundTo(diameter - 2 * dist * Math.tan((ream.taper * Math.PI) / 360), shoulderStep(units));
  if (!(mouthDiameter > 0)) return stretcherOutOfReach(name);
  return { ...r, diameter: mouthDiameter, taper: ream.taper };
}

/** The storage target a world part's holes are written to (a Shape, inv 45, or the stored part every placement of a
 *  definition shares). */
export const holesKey = (doc: SloydDocument, b: Board) => (b.shape !== undefined ? `shape:${b.shape}` : `part:${storageKey(doc, b.id) ?? b.id}`);

/** A plan's `legs` (`StretcherPlan.legs`, `ApronPlan.legs`): one entry per STORAGE target (`holesKey`) of the selected world
 *  `legs`, in leg order, standing for it the first leg that has it — its FULL hole list in `after` (the world after the
 *  plan's trial writes) when the plan wrote that target (`written`), else its list unchanged (a reused row); and its FULL
 *  mortise list in `after` when the plan wrote that target's mortises (`mortisesWritten`, Add apron's tenon branch), else no
 *  `mortises` key. The ONE grouping Add stretcher and Add apron share. */
export function legsByTarget(doc: SloydDocument, legs: readonly Board[], written: ReadonlySet<string>, after: readonly Board[],
  mortisesWritten?: ReadonlySet<string>): StretcherLeg[] {
  const seen = new Set<string>();
  const out: StretcherLeg[] = [];
  for (const leg of legs) {
    const key = holesKey(doc, leg);
    if (seen.has(key)) continue;
    seen.add(key);
    const now = () => after.find((b) => b.id === leg.id)!;
    out.push({
      id: leg.id, holes: written.has(key) ? now().holes : leg.holes,
      ...(mortisesWritten?.has(key) ? { mortises: [...mortisesOf(now())] } : {}),
    });
  }
  return out;
}

function plan(doc: SloydDocument, legIds: readonly [string, string], o: { height: number; size: number; diameter: number; fitted?: boolean; round?: boolean }):
  StretcherPlan | Refusal {
  const refuse = (sentence: string, holeFault?: HoleFaultKind): Refusal => (holeFault ? { sentence, holeFault } : { sentence });
  // First (final review M2): a size the loader would drop (a socket of diameter <= 0), or no number at all.
  if (![o.height, o.size, o.diameter].every((v) => Number.isFinite(v) && v > 0)) return refuse(STRETCHER_SIZE_POSITIVE);
  const world = worldParts(doc);
  const legs = legIds.map((id) => {
    const w = world.find((b) => b.id === id);
    if (!w) throw new Error(`stretcherPlan: no part ${id}`);
    return w;
  }) as [Board, Board];
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  const legsRefuse = legRefusal(doc, legs, nameOf);
  if (legsRefuse) return refuse(legsRefuse);
  const container = parentPath(legs[0].id);

  const line = lineBetween(world, legs, o.height, [nameOf(legs[0]), nameOf(legs[1])], { cross: o.size });
  if (typeof line === 'string') return refuse(line);
  const rails = bothRails(world, legs[0], legs[1]);
  const k = line.axis;
  const fit = fitOn(legs, line, squareSection(o.size, o.round), doc.units, nameOf, [o.diameter, o.diameter], NO_DEPTHS, o.fitted);
  if (typeof fit === 'string') return refuse(fit);
  const { L, tips, exits, shoulders, mid } = fit;

  // The rung: flat, its length along the axis (turn 0 along X, 90 along Z), centred between the axis points.
  // A diagonal's: the nearer of the two and a swing (spec D8), its length run whichever way round keeps the turn at 0 or 90.
  const flip = line.u !== undefined && (k === 0 ? line.u[0] < 0 : line.u[2] > 0);
  const heading = line.u ? headingOf(flip ? [0 - line.u[0], 0, 0 - line.u[2]] : line.u, k === 0 ? 0 : 90) : { rotation: (k === 0 ? 0 : 90) as Rotation, swing: undefined };
  const position = centredOn(mid, k === 0 ? [L, o.size, o.size] : [o.size, o.size, L]);
  const home = containerAt(doc, container)!;
  const base = createBoard({
    name: uniqueName('Stretcher', [...home.boards, ...home.instances]),
    posture: 'flat', rotation: heading.rotation, ...(heading.swing === undefined ? {} : { swing: heading.swing }), length: L, width: o.size, thickness: o.size, position,
    grain: 'length', material: legs[0].material === legs[1].material ? legs[0].material : DEFAULT_MATERIAL,
  });
  const endAt = endsFacing(base, line, mid);
  const tenons: RoundTenon[] = ENDS.map((_, i) => ({ id: nextId(), end: endAt[i]!, diameter: o.diameter, length: tidy(shoulders[i]! - tips[i]!), ...(fit.grads ? slopesOn(base, endAt[i]!, fit.grads[i]!) : {}) }));
  if (tenons.some((t) => t.length <= EPS)) return refuse(stretcherOutOfReach(nameOf(legs[tenons.findIndex((t) => t.length <= EPS)]!)));
  const rung = withTenons(o.round ? turnedRound(base) : base, tenons);
  for (const t of tenons) {
    const f = tenonFaults(rung, t);
    if (f.length > 0) return refuse(tenonFaultText(f[0]!));
  }

  // The sockets, leg by leg, through `mapWorld` on a trial document, so a leg whose storage the first leg shares (a Shape,
  // a definition's part) is judged with the first socket already in it, in its own frame.
  const keyOf = (b: Board) => holesKey(doc, b);
  const written = new Set<string>();
  const axis: WorldAxis = { p: line.p0, u: alongLine(line) };
  let trial = doc;
  for (const [i, atStart] of ENDS.entries()) {
    const leg = worldParts(trial).find((b) => b.id === legs[i]!.id)!;
    const t = tenons[i]!;
    const { p, w } = endOf(line, atStart);
    // A row the tenon is seated in is REUSED (a linked mate's copy of a socket), unless another part's tenon already sits
    // in it in this leg: that is a second rung on the first (ruling TFa).
    const seated = leg.holes.filter((r) => seatedIn(rung, t, leg, r));
    if (seated.length > 0) {
      const holders = seated.map((r) => holderOf(world, leg, r, rung.id));
      if (holders.some((h) => h === undefined)) continue;
      return { sentence: stretcherTaken(nameOf(holders[0]!)), taken: true };
    }
    // Two rails sharing one storage target (spec §4.2b): the first rail's socket is already in the second, on the face the
    // first's local frame puts it on. Not seated (above), it is on the second rail's OUTER face: refused with its own words.
    if (rails && i === 1 && written.has(keyOf(leg))) return refuse(stretcherRailsLinked(nameOf(legs[0]), nameOf(legs[1])));
    // A bore on the rung's axis the tenon would enter but not be seated in: never bored beside (spec §6.1).
    const shoulder = along(p, w, shoulders[i]!);
    const out: V3 = [0 - w[0], 0 - w[1], 0 - w[2]];
    if (leg.holes.some((r) => r.count === 1 && boreAlongAxis(leg, r, axis) && enters(leg, r, shoulder, out, t.length))) {
      return refuse(stretcherDifferentSocket(nameOf(leg)));
    }
    const r = socketFor(leg, line, atStart, o.diameter, tips[i]!, doc.units, nameOf(leg));
    if (typeof r === 'string') return refuse(r);
    const row: HoleRow = { ...r, id: nextId() };
    const faults = holeFaults({ ...leg, holes: [...leg.holes, row] }, row, { camPairs: false });
    if (faults.length > 0) {
      const meets = faults.some((f) => f.kind === 'meets-hole');
      return refuse(stretcherSocketFaulted(nameOf(leg), socketFaultWords(faults[0]!)), meets ? 'meets-hole' : faults[0]!.kind);
    }
    trial = mapWorld(trial, (ws) => ws.map((b) => (b.id === leg.id ? { ...b, holes: [...b.holes, row] } : b)));
    written.add(keyOf(leg));
  }

  const after = worldParts(trial);
  const out = legsByTarget(doc, legs, written, after);
  const before = new Map(world.map((b) => [b.id, b]));
  const notes = after.filter((b) => !legIds.includes(b.id) && JSON.stringify(b.holes) !== JSON.stringify(before.get(b.id)?.holes))
    .map((b) => stretcherLinkNote(nameOf(b)));
  if (rung.swing !== undefined) notes.push(stretcherAngleNote(degreesOf(Math.abs(rung.swing))));
  const gap = fit.grads ? 0 : Math.max(gapOf(exits[0]!, shoulders[0]!), gapOf(exits[1]!, shoulders[1]!));
  return { rung, container, legs: out, notes, gap };
}

/**
 * Add stretcher's plan (spec §3, §6.1) between the world parts `legIds` (flat WORLD ids, `worldParts`' occurrence ids) at
 * height `o.height` (world Y of the rung's axis), with a square rung of side `o.size` and two round tenons of `o.diameter`:
 * - the axis (`rungLine`); the stock length `L` = the axis points' distance `D` rounded DOWN to the drag grid, centred, so
 *   each tip stops `(D − L)/2` short of its leg's axis; the shoulder-to-shoulder `S` = `D − sA − sB` (`shoulderStation`)
 *   rounded DOWN to the same grid, its slack split evenly; each tenon the length that placement leaves (exact);
 * - each leg's socket (`rungSocketRow`): REUSED when the planned tenon is already `seatedIn` a row of the leg (a linked
 *   leg's mate bored it, inv 45) that holds no OTHER part's seated tenon (`holderOf`), else bored, judged by `holeFaults`
 *   (THE decider, inv 50) on the leg holding it.
 * Every refusal is decided here, before anything is written, in this order: a height, rung size or tenon diameter not
 * finite and more than zero (`STRETCHER_SIZE_POSITIVE`), a leg leaning TURNED with a
 * non-zero twist (`stretcherTurnedLeg`, spec Amended S1: first, before the geometry), the legs' container
 * (`STRETCHER_CONTAINERS`), a leg reached through a mirrored instance, out of reach (the axis), not square, out of reach
 * again (the section must lie on the entry face, its tip inside: ruling T1a), the tenons' faults (`tenonFaults`: the too-wide sentence first), then per leg a
 * seated row another part's tenon holds (`stretcherTaken`, ruling TFa), a different socket on the axis, too steep
 * (`socketTooSteep`) and a socket fault (`stretcherSocketFaulted`).
 */
export function stretcherPlan(doc: SloydDocument, legIds: [string, string], o: { height: number; size: number; diameter: number; fitted?: boolean; round?: boolean }):
  StretcherPlan | string {
  const p = plan(doc, legIds, o);
  return 'sentence' in p ? p.sentence : p;
}

/**
 * Whether the planned `rung` would run through another level part with two round tenons (diagonal stretchers spec D8b): the two
 * diagonals of an X share no leg, so nothing else staggers them. Their heights overlap and their plan rectangles do (separating
 * axes over the four edge directions). Only a pair with a swung part: two square rungs keep the default they had.
 */
function crossesRung(world: readonly Board[], rung: Board): boolean {
  const plan4 = (b: Board) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([l, x]) => {
    const across = b.posture === 'on-edge' ? { width: 0, thickness: x! * b.thickness } : { width: x! * b.width, thickness: 0 };
    return toWorld(b, { length: l! * b.length, ...across });
  });
  const up = (b: Board): [number, number] => [b.position[1], b.position[1] + boardExtents(b)[1]];
  const [lo, hi] = up(rung);
  const mine = plan4(rung);
  return world.some((b) => {
    if (b.posture === 'upright' || !tenonPair(b) || !(swings(b) || swings(rung))) return false;
    const [l2, h2] = up(b);
    if (Math.min(hi, h2) - Math.max(lo, l2) <= TOUCH) return false;
    const theirs = plan4(b);
    return [mine, theirs].every((q) => [0, 1].every((i) => {
      const n = [q[i]![2] - q[i + 1]![2], q[i + 1]![0] - q[i]![0]];
      const span = (r: V3[]) => r.map((v) => (v[0] * n[0]! + v[2] * n[1]!) / Math.hypot(n[0]!, n[1]!));
      const [s, t] = [span(mine), span(theirs)];
      return Math.min(Math.max(...s), Math.max(...t)) - Math.max(Math.min(...s), Math.min(...t)) > TOUCH;
    }));
  });
}

/**
 * The panel's default height (Global Constraints): one third of the lower leg's top height (`axisTop`), rounded to the
 * drag grid, stepped up by 1-1/2" (40 mm) while a trial plan there (the default rung size, this `diameter`) refuses with a
 * `meets-hole` socket fault on either leg (two rungs meeting a leg at one height; spec §3.4) or because a rung already sits
 * there (`stretcherTaken`, ruling TFa). At most 20 steps; then the last height tried.
 */
export function defaultHeight(doc: SloydDocument, legIds: [string, string], diameter: number): number {
  const world = worldParts(doc);
  const pair = legIds.map((id) => world.find((b) => b.id === id)!) as [Board, Board];
  const units = doc.units;
  // A middle rung (spec §4.3): the rails' mean axis height, on the grid; no stagger (that is for two rungs in one leg).
  if (bothRails(world, pair[0], pair[1])) return snapToGrid((partAxis(pair[0]).p[1] + partAxis(pair[1]).p[1]) / 2, units);
  const top = Math.min(...pair.map(axisTop));
  const base = snapToGrid(top / 3, units);
  // Metric heights stay `k / 25.4` (snapToGrid's form).
  const at = (n: number) => (metric(units) ? (Math.round(base * 25.4) + Math.round(RUNG_STAGGER.metric * 25.4) * n) / 25.4 : base + n * RUNG_STAGGER.imperial);
  const size = rungSize(units);
  let n = 0;
  while (n < 20) {
    const p = plan(doc, legIds, { height: at(n), size, diameter });
    if ('sentence' in p ? p.holeFault !== 'meets-hole' && !p.taken : !crossesRung(world, p.rung)) break;
    n += 1;
  }
  return at(n);
}

// ---------------------------------------------------------------------------------------------------------------------
// Finding a stretcher's legs again (spec §6.2) and fitting it again (§6.3, §6.4). Nothing is stored about which legs a rung
// belongs to: they are found from the geometry, every time.

/** The world point on `b`'s axis (its section's centre) at local length `l`. */
const onAxis = (b: Board, l: number): V3 => toWorld(b, { length: l, width: b.width / 2, thickness: b.thickness / 2 });

/** Tenon `t`'s centre segment in the world: its shoulder's centre, then its tip's (the end face's centre: a rung's ends
 *  are square, and an end cut is read through `shoulderAt` with a zero length, as `axisEnds` does). */
function tenonSegment(rung: Board, t: RoundTenon): [V3, V3] {
  return [onAxis(rung, shoulderAt(rung, t)), onAxis(rung, shoulderAt(rung, { end: t.end, length: 0 }))];
}

/**
 * The leg tenon `t` of `rung` sits in (spec §6.2; a NEW predicate — chunk 2b's `tenonInSeat` reads only the `max` tenon,
 * needs the tenoned part to lean and measures a seat between its level faces): the first part in world order, other than
 * the rung, that is UPRIGHT and whose world BODIES (`worldBodies`, the lean composed, R1; hole-free, inv 50) the tenon's
 * centre segment (shoulder centre → tip centre) meets by more than `TOUCH` — the length of the segment inside a body, the
 * one line-vs-body clip (`bodySpans`), `seatedIn`'s "enters" measure. Null when it meets none.
 */
export function rungLegAt(world: readonly Board[], rung: Board, t: RoundTenon): Board | null {
  const [s, tip] = tenonSegment(rung, t);
  const d = sub(tip, s);
  const n = Math.hypot(d[0], d[1], d[2]);
  if (n <= EPS) return null;
  const w: V3 = [d[0] / n, d[1] / n, d[2] / n];
  for (const b of world) {
    if (b.id === rung.id || b.posture !== 'upright') continue;
    if (bodySpans(b, s, w).some(([lo, hi]) => Math.min(n, hi) - Math.max(0, lo) > TOUCH)) return b;
  }
  return null;
}

/** One end of a seated stretcher, for its depth field (fu 479): the tenon's `end`, its leg, its depth into the leg (the typed one
 *  when stored, else what the rung shows: mouth to tip along the axis) and whether it is typed. */
interface StretcherEnd { end: RoundTenon['end']; leg: Board; depth: number; typed: boolean }

/** A SEATED stretcher's two ends in tenon order (fu 479), or null for a part `stretcherOf` does not find seated. Reads only. */
export function stretcherEnds(world: readonly Board[], rung: Board): [StretcherEnd, StretcherEnd] | null {
  const found = stretcherOf(world, rung);
  if (!found || !found.seated) return null;
  const k = rungAxisOf(rung)!;
  const line = lineBetween(world, found.legs, found.height, [found.legs[0].name, found.legs[1].name],
    { cross: sectionOf(rung, k).cross, rung: { board: rung, name: rung.name } });
  if (typeof line === 'string') return null;
  const pair = tenonPair(rung)!;
  const out: StretcherEnd[] = [];
  for (const [i, atStart] of ENDS.entries()) {
    const t = pair[i]!;
    const leg = found.legs[i]!;
    const mouth = mouthAt(leg, line, atStart);
    if (mouth === null) return null;
    const { p, w } = endOf(line, atStart);
    const tip = tenonSegment(rung, t)[1];
    out.push({ end: t.end, leg, depth: t.depth ?? mouth - dot(sub(tip, p), w), typed: t.depth !== undefined });
  }
  return [out[0]!, out[1]!];
}

/** `rung` with end `end`'s tenon given typed depth `depth` (fu 479), or the depth removed (`null`: to the leg's axis; never
 *  stored as `undefined`). The same object when nothing changes. */
export function withTenonDepth(rung: Board, end: RoundTenon['end'], depth: number | null): Board {
  const ts = tenonsOf(rung);
  const t = ts.find((x) => x.end === end);
  if (!t || (t.depth ?? null) === depth) return rung;
  const { depth: _drop, ...rest } = t;
  return withTenons(rung, ts.map((x) => (x === t ? (depth === null ? rest : { ...rest, depth }) : x)));
}

/** A found stretcher (spec §6.2). */
export interface FoundStretcher {
  /** The legs in tenon order: the `min` tenon's leg, then the `max` tenon's. */
  legs: [Board, Board];
  /** The rung's axis height (world Y). */
  height: number;
  /** Both tenons `seatedIn` a row of their leg. */
  seated: boolean;
  /** The larger end's widest shoulder-corner gap (THE gap helper, ruling P1), measured along the rung's own axis; 0 when fitted. */
  gap: number;
  /** Its shoulders are cut to its legs (fu 478, F7): `flush` while they still lie on them, `off` once they do not. */
  fitted?: 'flush' | 'off';
  /** A leg's face is not square to the rung, so its shoulders could be cut to it (F8). */
  slopes: boolean;
}

/** The rung's tenons by end, `min` first, when it has both. */
function tenonPair(rung: Board): [RoundTenon, RoundTenon] | null {
  const a = tenonAt(rung, 'min');
  const b = tenonAt(rung, 'max');
  return a && b ? [a, b] : null;
}

/** The rung's world section across its (horizontal) axis: its extents on Y and on the other horizontal axis. */
function sectionOf(rung: Board, k: 0 | 2): Section {
  const e = boardExtents(rung);
  return { cross: e[k === 0 ? 2 : 0], up: e[1], ...(roundStock(rung) !== null ? { round: true as const } : {}) };
}

/** The world axis (X 0, Z 2) a level part's length runs along, or null when its length is not horizontal. */
function rungAxisOf(rung: Board): 0 | 2 | null {
  // A swung rung's is its quarter turn's axis (diagonal stretchers spec D8a): its section is read off its own box.
  const { swing: _swing, ...square } = rung;
  const { u } = partAxis(square);
  if (u[1] !== 0) return null;
  return u[0] !== 0 ? 0 : 2;
}

/**
 * `rung` as a stretcher (spec §6.2), or null: non-null only for an UNLEANED rung whose length is level (along world X or
 * Z) and whose two tenons (`min` and `max`) find two DIFFERENT upright legs (`rungLegAt`). `seated` when both tenons are
 * `seatedIn` a row of their leg; otherwise it is stale (the panel's note and Fit again). `gap` (ruling P1) is `gapOf`'s
 * measure along the rung's OWN axis — the line through its two tip centres, each shoulder its tenon's length from its tip —
 * so it is the add plan's number on a fitted rung and still a number on a stale one; an end whose corner lines miss its leg
 * adds no gap.
 */
export function stretcherOf(world: readonly Board[], rung: Board): FoundStretcher | null {
  return legsStretcherOf(world, rung) ?? railsStretcherOf(world, rung);
}

/** The leg-to-leg finder (spec §6.2): `stretcherOf` as it was before fu 476, and the ONE test a rail must pass (`isRail`). */
function legsStretcherOf(world: readonly Board[], rung: Board): FoundStretcher | null {
  if (tilts(rung)) return null;
  const k = rungAxisOf(rung);
  const ts = tenonPair(rung);
  if (k === null || !ts) return null;
  const a = rungLegAt(world, rung, ts[0]);
  const b = rungLegAt(world, rung, ts[1]);
  if (!a || !b || a.id === b.id) return null;
  return foundOn(rung, k, ts, [a, b]);
}

/**
 * The rail a middle rung's tenon `t` sits in (H stretchers spec §4.4): the first part in world order, other than the rung,
 * that is a rail (`isRail`) running SQUARE to the rung (its level axis the other horizontal one) and whose world bodies the
 * tenon's centre segment meets by more than `TOUCH` (`rungLegAt`'s measure). Pre-filtered on the cheap tests first.
 */
function railAt(world: readonly Board[], rung: Board, t: RoundTenon, k: 0 | 2): Board | null {
  const [s, tip] = tenonSegment(rung, t);
  const d = sub(tip, s);
  const n = Math.hypot(d[0], d[1], d[2]);
  if (n <= EPS) return null;
  const w: V3 = [d[0] / n, d[1] / n, d[2] / n];
  for (const b of world) {
    if (b.id === rung.id || b.posture === 'upright' || leans(b) || rungAxisOf(b) !== (k === 0 ? 2 : 0) || !tenonPair(b)) continue;
    if (!bodySpans(b, s, w).some(([lo, hi]) => Math.min(n, hi) - Math.max(0, lo) > TOUCH)) continue;
    if (isRail(world, b)) return b;
  }
  return null;
}

/** A middle rung as a stretcher (spec §4.4): unleaned, level, both tenons in two different rails, NEITHER in an upright part
 *  (a rung with one end in a leg and one in a rail is not a stretcher). */
function railsStretcherOf(world: readonly Board[], rung: Board): FoundStretcher | null {
  if (leans(rung)) return null;
  const k = rungAxisOf(rung);
  const ts = tenonPair(rung);
  if (k === null || !ts) return null;
  if (rungLegAt(world, rung, ts[0]) || rungLegAt(world, rung, ts[1])) return null;
  const a = railAt(world, rung, ts[0], k);
  const b = railAt(world, rung, ts[1], k);
  if (!a || !b || a.id === b.id) return null;
  return foundOn(rung, k, ts, [a, b]);
}

/** How far a fitted shoulder may miss its leg's face, in inches and in slope, and still read as lying on it. */
const FLUSH = 1e-6;

/** A found stretcher's numbers between its two holders, either kind: seated, the gap (ruling P1), the height. */
function foundOn(rung: Board, k: 0 | 2, ts: [RoundTenon, RoundTenon], [a, b]: [Board, Board]): FoundStretcher {
  const seated = ([[ts[0], a], [ts[1], b]] as const).every(([t, leg]) => leg.holes.some((r) => seatedIn(rung, t, leg, r)));
  const line = { p0: tenonSegment(rung, ts[0])[1], p1: tenonSegment(rung, ts[1])[1] };
  const sec = sectionOf(rung, k);
  let gap = 0;
  const fitted = isFitted(ts);
  let flush = true;
  let slopes = false;
  for (const [i, atStart] of ENDS.entries()) {
    const leg = i === 0 ? a : b;
    const g = faceGradient(leg, endOf(line, atStart).w);
    slopes ||= g !== null;
    if (fitted) {
      const mouth = mouthAt(leg, line, atStart);
      const want = slopesOn(rung, ts[i]!.end, g);
      flush &&= mouth !== null && Math.abs(mouth - ts[i]!.length) <= FLUSH && (['slopeWidth', 'slopeThickness'] as const).every((k) => Math.abs((want[k] ?? 0) - (ts[i]![k] ?? 0)) <= FLUSH);
      continue;
    }
    const e = cornerExits(leg, line, sec, atStart);
    if (e) gap = Math.max(gap, gapOf(e, ts[i]!.length));
  }
  return { legs: [a, b], height: partAxis(rung).p[1], seated, gap, ...(fitted ? { fitted: flush ? 'flush' as const : 'off' as const } : {}), slopes };
}

/** Whether two rows agree to 1e-9: every `holeRowValues` entry, strings exactly, numbers within 1e-9. */
export function rowsAgree(a: Omit<HoleRow, 'id'>, b: Omit<HoleRow, 'id'>): boolean {
  const x = holeRowValues(a);
  const y = holeRowValues(b);
  return x.length === y.length && x.every((v, i) => {
    const u = y[i]!;
    return typeof v === 'number' && typeof u === 'number' ? Math.abs(v - u) <= EPS : v === u;
  });
}

/**
 * The row tenon `t` of `rung` used in `leg` (spec §6.2): the first row it is `seatedIn`; once stale, the single blind bore of
 * the tenon's diameter (to 1e-9), not holding another part's seated tenon, whose bottom centre is nearest the tip's centre — `{ tied }` when two are equally near
 * (to 1e-9: a hand-made duplicate needs a human), null when the leg has none.
 */
function usedRow(world: readonly Board[], rung: Board, t: RoundTenon, leg: Board): HoleRow | null | { tied: HoleRow[] } {
  const seated = leg.holes.find((r) => seatedIn(rung, t, leg, r));
  if (seated) return seated;
  const tip = tenonSegment(rung, t)[1];
  // Another part's tenon seated in a row holds it: never taken for this tenon's (review M-3).
  const held = (r: HoleRow) => holderOf(world, leg, r, rung.id) !== undefined;
  const free = leg.holes.filter((r) => r.count === 1 && r.depth !== 'through' && r.head === undefined && !camRowIds(leg).has(r.id) && !held(r));
  // A row of the tenon's OWN kind first: a straight tenon's is a straight row of its diameter (fu 449: never a nearer reamed
  // bore while its own straight socket is there); a tapered tenon's (fu 1099 (a)) a reamed row at its angle (its mouth is
  // narrower than the shoulder: no diameter test). Only when there is none, the OTHER kind, so a taper typed, changed or
  // cleared re-bores the stale socket IN PLACE: a straight row of the tenon's diameter, or any reamed row.
  const straightOwn = (r: HoleRow) => r.taper === undefined && Math.abs(r.diameter - t.diameter) <= EPS;
  const own = free.filter((r) => (t.taper === undefined ? straightOwn(r) : r.taper !== undefined && Math.abs(r.taper - t.taper) <= EPS));
  const pool = own.length > 0 ? own : free.filter((r) => r.taper !== undefined || straightOwn(r));
  const near = pool
    .map((r) => ({ r, d: Math.hypot(...sub(boreEnds(leg, r)[1], tip)) }))
    .sort((p, q) => p.d - q.d);
  if (near.length === 0) return null;
  const tied = near.filter((n) => n.d - near[0]!.d <= EPS);
  return tied.length > 1 ? { tied: tied.map((n) => n.r) } : near[0]!.r;
}

/** Whether two tenons agree: every `TENON_FIELDS` field (inv 40's table), a number to 1e-9, anything else exactly. */
function tenonsAgree(a: RoundTenon, b: RoundTenon): boolean {
  return (Object.keys(TENON_FIELDS) as (keyof typeof TENON_FIELDS)[]).every((k) => {
    const x = a[k];
    const y = b[k];
    return typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= EPS : x === y;
  });
}

/** Fit again's plan (spec §6.3, §6.4). */
export interface RefitPlan {
  /** One entry per STORED rung in the closure (another placement of its definition follows through the write-back; ruling
   *  T3d), the selected one first, then in the order found: its WORLD id and the fields it changes
   *  (`length`, `position`, `tenons` — the same ids, by end). A value within 1e-9 of the stored one is the stored one. A later
   *  rung on the SAME Shape as an earlier one (linked rungs, inv 45) carries the earlier rung's shared values exactly (as it
   *  sees them), so the Shape is written once. */
  rungs: { id: string; patch: Partial<Board> }[];
  /** One entry per STORAGE target whose rows move, as `StretcherPlan.legs`: a world leg standing for it and that world
   *  part's FULL new hole list in its own frame, each moved row in place (its index and id kept). */
  legs: StretcherLeg[];
}

/** A closure member: the rung, its found legs (tenon order) and the row each tenon used (null: none; a new one is bored). */
interface Member { rung: Board; found: FoundStretcher; rows: [HoleRow | null, HoleRow | null] }

/**
 * Fit the stretcher again (spec §6.3, §6.4): the CLOSURE of the world rung `rungId` (which must be a stretcher,
 * `stretcherOf`; thrown otherwise — the button shows only for one) — the rung itself, every other stretcher seated in (or,
 * stale, found at, `usedRow`) a row the re-fit moves, and so on, a linked leg's rows being SHARED (inv 45: on the stool the
 * front and back rungs, or the two side rungs) — each re-planned at its OWN axis height through THE add geometry (`legRefusal`,
 * `rungLine`, `fitOn`, `socketFor`), its tenons and section its own. A re-fit changes only the rung's length, position and
 * tenon lengths (ids kept by end) and moves each used row IN PLACE (index and id kept); a tenon with no row gets a new one.
 * Every refusal is decided before anything is written, in this order: a tenon that could be in two rows
 * (`stretcherAmbiguous`), found as the closure grows; then each rung in closure order — its legs' checks, the axis, the
 * turned-rung sentence when the axis now runs along the other world axis (or the other way along it), the fit, the tenons'
 * faults, too steep; then the shared rows: one planned by two rungs must agree to 1e-9 (`stretcherClosureDisagrees`, the
 * two rungs named); then two rungs on ONE Shape: what each writes to it (`length`, `tenons`, lowered into the Shape) must
 * agree to 1e-9 (`stretcherLinkedDisagree`, both named), and is then written once; `shoulders` (fu 478, F8) re-cuts the selected
 * rung's and its Shape mates'; absent, each rung keeps its own kind (F7); then, on the final rows, a different socket on a rung's axis and a socket fault (`holeFaults`).
 */
export function refitPlan(doc: SloydDocument, rungId: string, shoulders?: 'square' | 'fitted'): RefitPlan | string {
  const world = worldParts(doc);
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  const keyOf = (leg: Board, row: HoleRow) => `${holesKey(doc, leg)}#${row.id}`;

  // The closure. A candidate's rows are resolved once; a tie refuses only a rung that joins.
  const memberOf = (rung: Board): { m: Member; keys: string[] } | { ambiguous: Board; keys: string[] } | null => {
    const found = stretcherOf(world, rung);
    if (!found) return null;
    const ts = tenonPair(rung)!;
    const rows: (HoleRow | null)[] = [];
    let ambiguous: Board | null = null;
    const keys: string[] = [];
    for (const [i, leg] of found.legs.entries()) {
      const r = usedRow(world, rung, ts[i]!, leg);
      if (r && 'tied' in r) {
        ambiguous ??= leg;
        keys.push(...r.tied.map((x) => keyOf(leg, x)));
        rows.push(null);
      } else {
        if (r) keys.push(keyOf(leg, r));
        rows.push(r);
      }
    }
    return ambiguous ? { ambiguous, keys } : { m: { rung, found, rows: [rows[0]!, rows[1]!] }, keys };
  };
  const rung0 = world.find((b) => b.id === rungId);
  const first = rung0 ? memberOf(rung0) : null;
  if (!first) throw new Error(`refitPlan: ${rungId} is not a stretcher`);
  const candidates = new Map(world.filter((b) => b.id !== rungId && tenonPair(b) !== null).map((b) => [b.id, memberOf(b)]));
  const members: Member[] = [];
  const moved = new Set<string>();
  // One member per STORED rung (ruling T3d): another placement of a definition holding a member is the same rung, its rows
  // the same storage targets; planned once, through the first placement found.
  const stored = new Set<string>();
  // A member's Shape (inv 45): its length and tenons are SHARED, so a re-fit writes them to every rung on it; each such mate
  // joins the closure and is re-planned on its own legs (fu 479: before this, a mate on other legs took the new length and
  // tenons and kept its old place and sockets). Mates that cannot agree refuse (`stretcherLinkedDisagree`).
  const shapes = new Set<string>();
  const join = (c: NonNullable<ReturnType<typeof memberOf>>): string | null => {
    if ('ambiguous' in c) return stretcherAmbiguous(nameOf(c.ambiguous));
    for (const key of c.keys) moved.add(key);
    if (c.m.rung.shape) shapes.add(c.m.rung.shape);
    const sk = storageKey(doc, c.m.rung.id) ?? c.m.rung.id;
    if (stored.has(sk)) return null;
    stored.add(sk);
    members.push(c.m);
    return null;
  };
  const r0 = join(first);
  if (r0) return r0;
  for (let grew = true; grew;) {
    grew = false;
    for (const [id, c] of candidates) {
      if (!c || !(c.keys.some((key) => moved.has(key)) || ('m' in c && c.m.rung.shape !== undefined && shapes.has(c.m.rung.shape)))) continue;
      candidates.delete(id);
      const r = join(c);
      if (r) return r;
      grew = true;
    }
  }

  // Each rung re-planned at its own height.
  interface Planned { m: Member; patch: Partial<Board>; rung: Board; rows: [Omit<HoleRow, 'id'>, Omit<HoleRow, 'id'>]; line: RungLine; shoulders: [number, number] }
  const planned: Planned[] = [];
  for (const m of members) {
    const { rung, found } = m;
    const legs = found.legs;
    const legsRefuse = legRefusal(doc, legs, nameOf);
    if (legsRefuse) return legsRefuse;
    const ownAxis = rungAxisOf(rung)!;
    const line = lineBetween(world, legs, found.height, [nameOf(legs[0]), nameOf(legs[1])],
      { cross: sectionOf(rung, ownAxis).cross, rung: { board: rung, name: nameOf(rung) } });
    if (typeof line === 'string') return line;
    // A diagonal, or a rung that was one, takes the line's own heading (spec D8a), its min end still toward the min tenon's leg.
    const turning = line.u !== undefined || swings(rung);
    if (!turning && line.axis !== ownAxis) return stretcherTurned(nameOf(rung));
    // Each end's typed depth (fu 479), by tenon order: kept across every re-fit.
    const pair = tenonPair(rung)!;
    const mine = m === members[0] || (rung.shape !== undefined && rung.shape === members[0]!.rung.shape);
    const fitted = shoulders !== undefined && mine ? shoulders === 'fitted' : isFitted(pair);
    const fit = fitOn(legs, line, sectionOf(rung, ownAxis), doc.units, nameOf, [pair[0].diameter, pair[1].diameter], [pair[0].depth, pair[1].depth], fitted);
    if (typeof fit === 'string') return fit;
    const keep = (v: number, stored: number) => (Math.abs(v - stored) <= EPS ? stored : v);
    const length = keep(fit.L, rung.length);
    const to = headingOf(endOf(line, true).w, rung.rotation);
    const heading: Partial<Board> = !turning ? {} : { rotation: to.rotation,
      swing: to.swing !== undefined && rung.swing !== undefined ? keep(to.swing, rung.swing) : to.swing };
    const at = centredOn(fit.mid, boardExtents({ ...rung, ...heading, length: fit.L }));
    const position: V3 = [keep(at[0], rung.position[0]), keep(at[1], rung.position[1]), keep(at[2], rung.position[2])];
    // The rung's min end must still face its min tenon's leg (line.p0): a rung reversed along its axis runs the other way.
    const moved0 = { ...rung, ...heading, length, position };
    if (endsFacing(moved0, line, fit.mid)[0] !== 'min') return stretcherTurned(nameOf(rung));
    const recut = fit.grads !== null || isFitted(pair);
    const tenons = pair.map((t, i): RoundTenon => {
      const plain = { ...t, length: keep(tidy(fit.shoulders[i]! - fit.tips[i]!), t.length) };
      if (!recut) return plain;
      // Shoulders cut to the legs, or squared again (fu 478, F6): the slopes the faces need, and a pin left where it is in the leg.
      const { slopeWidth: sw, slopeThickness: st, ...square } = plain;
      const to2 = fit.grads ? slopesOn(moved0, t.end, fit.grads[i]!) : {};
      const kept = { ...(to2.slopeWidth !== undefined ? { slopeWidth: keep(to2.slopeWidth, sw ?? Infinity) } : {}),
        ...(to2.slopeThickness !== undefined ? { slopeThickness: keep(to2.slopeThickness, st ?? Infinity) } : {}) };
      const row = m.rows[i];
      if (!hasRoundPin(t) || t.pinAt === undefined || !row) return { ...square, ...kept };
      const [s0, tip0] = tenonSegment(rung, t);
      const out = Math.hypot(...sub(tip0, s0));
      const w0 = sub(s0, tip0).map((v) => v / out) as V3;
      const was = dot(sub(s0, boreEnds(legs[i]!, row)[0]), w0);
      const is = fit.shoulders[i]! - (mouthAt(legs[i]!, line, i === 0) ?? 0);
      return { ...square, ...kept, pinAt: keep(tidy(t.pinAt + is - was), t.pinAt) };
    });
    const bad = tenons.findIndex((t) => t.length <= EPS);
    if (bad >= 0) return stretcherOutOfReach(nameOf(legs[bad]!));
    const next = withTenons(moved0, tenonsOf(rung).map((t) => tenons.find((x) => x.id === t.id) ?? t));
    for (const t of tenons) {
      const f = tenonFaults(next, t);
      if (f.length > 0) return tenonFaultText(f[0]!);
    }
    const rows: Omit<HoleRow, 'id'>[] = [];
    for (const [i, atStart] of ENDS.entries()) {
      const tn = tenons[i]!;
      const r = socketFor(legs[i]!, line, atStart, tn.diameter, fit.tips[i]!, doc.units, nameOf(legs[i]!), fit.depths[i],
        tn.taper !== undefined ? { taper: tn.taper, shoulderAt: fit.shoulders[i]! } : undefined);
      if (typeof r === 'string') return r;
      const old = m.rows[i];
      rows.push(old && rowsAgree(old, r) ? old : r);
    }
    planned.push({ m, patch: { length, position, ...heading, tenons: next.tenons }, rung: next, rows: [rows[0]!, rows[1]!], line, shoulders: fit.shoulders });
  }

  // The rows, written on a trial document through `mapWorld` (lowered to each storage target in its own frame); a row two
  // rungs plan is compared in the second rung's leg, after the first's write.
  let trial = doc;
  const closure = new Set(planned.map((p) => p.m.rung.id));
  const writer = new Map<string, Planned>();
  const firstLeg = new Map<string, string>();
  const placed: { p: Planned; i: number; legId: string; rowId: string }[] = [];
  for (const p of planned) {
    for (const [i, leg0] of p.m.found.legs.entries()) {
      const leg = worldParts(trial).find((b) => b.id === leg0.id)!;
      const old = p.m.rows[i];
      // No row to move (removed by hand): reuse one an earlier rung of the closure just bored that this tenon now seats in
      // (Add's reuse, spec §6.1: the shared row of a linked leg), else bore a new one.
      const reused = old ? undefined : leg.holes.find((r) => seatedIn(p.rung, tenonPair(p.rung)![i]!, leg, r));
      if (reused) {
        // Only a row of the closure's own: one another rung already sits in is a second rung on the first, refused as Add
        // refuses it (ruling TFa; code review R10 — Fit put a copy of a rung into the rung's own sockets).
        const holder = world.find((a) => !closure.has(a.id) && a.id !== leg.id && builtTenons(a).some((x) => seatedIn(a, x, leg, reused)));
        if (holder) return stretcherTaken(nameOf(holder));
        placed.push({ p, i, legId: leg.id, rowId: reused.id });
        continue;
      }
      // A middle rung's second end needing a NEW row in a rail that shares its storage with the first (H stretchers spec
      // §4.2b, Add's own guard): the row would land in both rails, beside whatever the first end uses. Refused with the link words.
      if (!old && i === 1 && holesKey(doc, leg) === holesKey(doc, p.m.found.legs[0]) && bothRails(world, p.m.found.legs[0], p.m.found.legs[1])) {
        return stretcherRailsLinked(nameOf(p.m.found.legs[0]), nameOf(p.m.found.legs[1]));
      }
      // Fu 1099 (d), spec R8: Fit again keeps the pin keys of the row it re-bores (the rect Fit again rule).
      const row: HoleRow = { ...p.rows[i]!, id: old?.id ?? nextId(), ...(old ? socketPinKeys(old) : {}) };
      const key = keyOf(leg, row);
      const by = old ? writer.get(key) : undefined;
      if (by) {
        if (!rowsAgree(leg.holes.find((r) => r.id === row.id)!, row)) {
          // One middle rung planning one shared row twice: its two rails are linked (H stretchers spec §4.2b).
          if (by === p && bothRails(world, p.m.found.legs[0], p.m.found.legs[1])) {
            return stretcherRailsLinked(nameOf(p.m.found.legs[0]), nameOf(p.m.found.legs[1]));
          }
          return stretcherClosureDisagrees([nameOf(by.m.rung), nameOf(p.m.rung)]);
        }
      } else {
        writer.set(key, p);
        if (!firstLeg.has(holesKey(doc, leg))) firstLeg.set(holesKey(doc, leg), leg.id);
        trial = mapWorld(trial, (ws) => ws.map((b) => (b.id !== leg.id ? b
          : { ...b, holes: old ? b.holes.map((r) => (r.id === old.id ? row : r)) : [...b.holes, row] })));
      }
      placed.push({ p, i, legId: leg.id, rowId: row.id });
    }
  }

  // Two rungs on ONE Shape (linked rungs, inv 45): each patch lowered ALONE into the Shape (the write-back's own lowering);
  // different shared values (`length`, `tenons`) refuse, both named — the write-back would otherwise throw, or, when one
  // rung's values are its stored ones, silently give it the other's. Agreeing ones are written once: the later rung keeps its
  // FULL patch (its new extents are what the write-back's `lower` corrects a turned box's corner offset by), its shared values
  // replaced by the first rung's EXACTLY as the later rung sees them (the first lowering, resolved for it), so the two shared
  // edits are bit-identical.
  const onShape = new Map<string, { rung: Board; length: number; tenons: readonly RoundTenon[]; doc: SloydDocument }>();
  for (const p of planned) {
    const { rung } = p.m;
    if (rung.shape === undefined) continue;
    const lowered = mapWorld(trial, (ws) => ws.map((b) => (b.id === rung.id ? { ...b, ...p.patch } : b)));
    const shape = lowered.shapes.find((x) => x.id === rung.shape)!;
    const prior = onShape.get(rung.shape);
    if (!prior) { onShape.set(rung.shape, { rung, length: shape.length, tenons: shape.tenons ?? [], doc: lowered }); continue; }
    const tenons = shape.tenons ?? [];
    const agree = Math.abs(prior.length - shape.length) <= EPS && prior.tenons.length === tenons.length
      && prior.tenons.every((t, i) => tenonsAgree(t, tenons[i]!));
    if (!agree) return stretcherLinkedDisagree([nameOf(prior.rung), nameOf(rung)]);
    const seen = worldParts(prior.doc).find((b) => b.id === rung.id)!;
    p.patch = { ...p.patch, length: seen.length, tenons: seen.tenons };
  }

  // On the final rows: a different socket on the rung's axis (never bored beside, spec §6.1), then a socket fault.
  const after = worldParts(trial);
  for (const { p, i, legId, rowId } of placed) {
    const leg = after.find((b) => b.id === legId)!;
    const row = leg.holes.find((r) => r.id === rowId)!;
    const { p: q, w } = endOf(p.line, i === 0);
    const axis: WorldAxis = { p: p.line.p0, u: alongLine(p.line) };
    const t = tenonPair(p.rung)![i]!;
    const out: V3 = [0 - w[0], 0 - w[1], 0 - w[2]];
    if (leg.holes.some((r) => r.id !== rowId && r.count === 1 && boreAlongAxis(leg, r, axis) && enters(leg, r, along(q, w, p.shoulders[i]!), out, t.length))) {
      return stretcherDifferentSocket(nameOf(leg));
    }
    const faults = holeFaults(leg, row, { camPairs: false });
    if (faults.length > 0) return stretcherSocketFaulted(nameOf(leg), socketFaultWords(faults[0]!));
  }

  const legsOut: StretcherLeg[] = [...firstLeg.values()].map((id) => ({ id, holes: after.find((b) => b.id === id)!.holes }));
  return { rungs: planned.map((p) => ({ id: p.m.rung.id, patch: p.patch })), legs: legsOut };
}

/**
 * Add stretcher's overlap notes (fu 1004 (e); fu 704's rule for Add apron: note, never refuse): after the add, one
 * `stretcherOverlapNote` per part the new rung (world id `rungId`) runs into (`addedOverlaps`, the design check's own
 * overlaps, so its tenons seated in their sockets never read as one). Empty when the rung is clear. Run once per Add.
 */
export function stretcherOverlapNotes(doc: SloydDocument, rungId: string): string[] {
  return addedOverlaps(flatDocument(doc), rungId).map(([rung, other]) => stretcherOverlapNote(rung, other));
}
