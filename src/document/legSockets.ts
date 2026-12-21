import type { AngleCut, Board, CutFrom, Dimension, HoleRow, Mortise, RoundTenon, SloydDocument } from './types';
import { MORTISE_FIELDS, mortisesOf } from './mortises';
import type { Units } from '../units/length';
import type { Vec3 } from './frames';
import type { Point } from './cuts';
import type { V3 } from './angleCuts';
import { axisFrame, DIMENSION_ORDER } from './geometry';
import { leanMap, leans, tilts } from './lean';
import { levelFaces, overlapArea } from './leanContacts';
import { REST_AREA, TOUCH } from './checkTolerances';
import { fromWorld, toWorld } from './snapPoints';
import { holeInstances, holeRowValues, othersOf, socketPinKeys } from './holes';
import { holeFaults } from './holeFaults';
import { isTilted, withinTiltBound } from './holeTilt';
import { socketFaultWords } from './holeText';
import { displayNames, partAt, worldParts } from './tree';
import { mapWorld, storageKey } from './treeEdit';
import { isShaped, shapeMap } from './shapes';
import { nextId } from './ids';
import { levelForLean, levelPlan, roundUp, sameLevelLine } from './levelEnds';
import { shoulderAt, tenonAt, tenonFaults, tenonsOf, tenonStep, tenonPinKeys } from './roundTenons';
import { fittedMoveLinked, legCopiesDisagree, legCopiesOffSeat, legTenonFaulted } from './tenonText';
import { dot, sub } from './vec';

/**
 * Bore leg sockets (angled holes spec §5): the ONE decider. A seat's sockets copy each leaning leg's AXIS — the line
 * through the leg's pivot (`leanMap`) along its leaned length — into a through row of the seat, entering from the face
 * opposite the one the leg meets, tilted so the bore runs along the axis in the seat's own frame. Pure: the store writes
 * the plan through `mapWorld` (inv 46), so a turned, mirrored or shared seat is lowered like every hole edit.
 */

/** World comparisons: every number here comes through one `leanMap` and the placement, ~1e-15 of error (spec §5: 1e-9). */
const EPS = 1e-9;

/** Copy (verbatim, Global Constraints): a leg's socket no longer lies on its axis (a later lean edit, resize or move). */
export const socketStale = (leg: string) => `${leg}'s socket no longer follows its leg — Bore leg sockets again.`;
/** Copy (draft, fu 1121, the user's eye): a row of the shape Bore leg sockets writes that no leg stands in (`deadSockets`). */
export const SOCKET_DEAD = 'No leg stands in this socket. Delete it if the build no longer needs it.';
/** Copy (draft, fu 1121): Bore leg sockets' result when its press leaves such rows. */
export const socketsDeadNote = (n: number) =>
  n === 1 ? '1 old socket serves no leg: see its note in Holes.' : `${n} old sockets serve no leg: see their notes in Holes.`;
/** Copy (verbatim): the seat's copies (placements and Shape users) would store different sockets. */
export const socketsDisagree = (names: readonly string[]) =>
  `Its copies stand over different legs (${names.join(', ')}) — make them match, or make this part unique first.`;
/** Copy (verbatim): a socket with a hole fault (`socketFaultWords`) is not bored. */
export const socketFaulted = (leg: string, words: string) => `${leg}'s socket would ${words} — move the leg, or choose a smaller diameter.`;
/** Copy (verbatim, final review F1): the socket's slopes would pass the tilt bound (`withinTiltBound`), which the loader
 *  would drop; not bored. */
export const socketTooSteep = (leg: string) => `${leg}'s socket would tilt past 45° — reduce the leg's lean.`;
/** Copy (verbatim): the diameter is at or above the leg's smaller section dimension. */
export const socketTooWide = (leg: string) => `The socket must be narrower than ${leg}.`;

const idx = (d: Dimension) => DIMENSION_ORDER.indexOf(d);
const cross = (a: readonly number[], b: readonly number[]): V3 =>
  [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const norm = (a: readonly number[]) => Math.hypot(a[0]!, a[1]!, a[2]!);
const unit = (a: readonly number[]): V3 => { const n = norm(a); return [a[0]! / n, a[1]! / n, a[2]! / n]; };
const point = (v: readonly number[]): Point => ({ length: v[0]!, width: v[1]!, thickness: v[2]! });
const sign = (f: CutFrom) => (f === 'min' ? 1 : -1);

/** A socket's entry: the seat dimension on world Y, from its upper side — world y max is the face dimension's max unless
 *  that axis is reversed (no turn or posture reverses world Y today, `axisFrame`; read through the frame all the same,
 *  inv 44). */
function entryOf(seat: Board, under = false): { face: Dimension; from: CutFrom } {
  const y = axisFrame(seat)[1]!;
  // A REAMED socket (fu 449, tapered sockets spec §7) enters from the LOWER side, the face the leg meets.
  return { face: y.dim, from: y.reversed !== under ? 'min' : 'max' };
}

/** A socket row's entry (fu 449): a reamed one's from the seat's underside, a straight one's from its top. */
const rowEntry = (seat: Board, row: Pick<HoleRow, 'taper'>) => entryOf(seat, row.taper !== undefined);

/** A line in the world: a point on it and a unit direction. */
export interface WorldAxis { p: V3; u: V3 }

/**
 * ANY part's axis in the world (round tenons spec §5.1): the length's centre line through the part's placement and lean,
 * `u` (unit) pointing from the length's `min` end to its `max` end. A leaning part: through its pivot (`leanMap`), along
 * its leaned length — exactly the numbers `legAxis` always used, so Bore leg sockets' rows are unchanged. An unleaned part:
 * through its `max` end's section centre (`toWorld`), along the world axis showing its length, signed by that axis's
 * reversal (inv 44: a turned rung runs max → min along −X).
 */
export function partAxis(b: Board): WorldAxis {
  const frame = axisFrame(b);
  const k = frame.findIndex((a) => a.dim === 'length');
  const e: V3 = [0, 0, 0];
  e[k] = frame[k]!.reversed ? -1 : 1;
  const m = leanMap(b);
  if (m) return { p: m.pivot, u: unit(m.applyDir(e)) };
  return { p: toWorld(b, { length: b.length, width: b.width / 2, thickness: b.thickness / 2 }), u: e };
}

/** A leaning leg's axis in the world: `partAxis`, pointing UP. Null for a part that does not lean (Bore leg sockets only
 *  bores for leaning legs). */
function legAxis(leg: Board): WorldAxis | null {
  if (!tilts(leg)) return null;
  const { p, u } = partAxis(leg);
  return { p, u: u[1] < 0 ? [0 - u[0], 0 - u[1], 0 - u[2]] : u };
}

/**
 * The leaning parts standing under `seat` (spec §5): a leaning part with an up-facing level face (`levelFaces`, inv 57,
 * level to LEVEL_EPS) within `TOUCH` in height of one of `seat`'s down-facing level faces, overlapping it in plan by more
 * than `REST_AREA` — the resting rule the design checks use (`designCheck`'s `rests`). The height gap is `TOUCH`, not
 * LEVEL_EPS (a bound on a face's NORMAL, never a gap): a lean edit then Level the ends keeps the old top cut's
 * reference, so the re-levelled top lands a hair off the seat (0.0013" for rake 8° → 10° on the stool), and the leg must
 * still be found, noted stale and re-bored. `world` is `worldParts`, so the legs and the seat may sit in
 * different assemblies. World order.
 *
 * OR, a TENONED leg (round tenons spec §6.3, amended T9a): its top tenon in the seat (`tenonInSeat`, the ONE predicate
 * `staleSocketOf` shares) and its ends level for the lean it has (`levelForLean`, here only: `staleSocketOf`'s callers have
 * already found the leg through this function). Units-free (fu 463, amending T9d: `isLevelled` rounds in the project's
 * units, so an imperial-levelled leg was lost after a switch to metric, against inv 52); a rake, splay or Set edit not yet
 * re-levelled tilts the ends and the leg is not found, as an untenoned leg is not. Being found grants no support (support
 * is the joint's, `tenonJoints`).
 */
export function legsUnder(world: readonly Board[], seat: Board): Board[] {
  if (leans(seat)) return [];
  const faces = levelFaces(seat);
  const downs = faces.filter((f) => !f.up);
  if (downs.length === 0) return [];
  const ups = faces.filter((f) => f.up);
  return world.filter((w) => w.id !== seat.id && tilts(w) && (levelFaces(w).some((u) => u.up
    && downs.some((d) => Math.abs(u.y - d.y) <= TOUCH && overlapArea(u.poly, d.poly) > REST_AREA))
    || (tenonInSeat(w, downs, ups) && levelForLean(w))));
}

type Face = ReturnType<typeof levelFaces>[number];

/** The world height band of a seat's stock over its down face `d`: from `d` to the up faces above it, inclusive to TOUCH
 *  both ways (round tenons spec §6.3), met by the world segment from height `lo` to `hi`. */
function meetsStock(lo: number, hi: number, d: Face, ups: readonly Face[]): boolean {
  return hi >= d.y - TOUCH && ups.some((u) => u.y > d.y && lo <= u.y + TOUCH);
}

/** The world point on a part's axis at tenon `t`'s shoulder (`t.length` 0: the end's centre, where the axis meets that
 *  end's face, square or mitered). */
function centreAt(b: Board, t: Pick<RoundTenon, 'end' | 'length'>): V3 {
  return toWorld(b, { length: shoulderAt(b, t), width: b.width / 2, thickness: b.thickness / 2 });
}

/**
 * Spec §6.3's tenoned rule (amended T9a), the ONE predicate `legsUnder` and `staleSocketOf` share: a leaning part whose
 * TOP end carries a tenon whose CENTRE SEGMENT — shoulder centre to tip centre, in the world — meets the seat's stock
 * over one of its down-facing level faces (between that face and an up-facing one above it, inclusive to `TOUCH`), and
 * whose axis meets that down face's plane inside its outline. Not the tip alone: a seat lowered under fitted legs leaves
 * the tips above its top, and the leg must still be found, its sockets replaced in place and the leg shortened (shared
 * with `staleSocketOf`, or the re-fit would bore a second socket beside each old one and refuse). Known limit: a seat
 * RAISED clear of the tips (a gap above them) is not found, as an untenoned leg's is not. `levelForLean` is not part of
 * it; `legsUnder` adds it (fu 463).
 */
function tenonInSeat(w: Board, downs: readonly Face[], ups: readonly Face[]): boolean {
  const t = tenonAt(w, 'max');
  if (!t) return false;
  const ax = legAxis(w);
  if (!ax) return false;
  const a = centreAt(w, t)[1];
  const b = centreAt(w, { end: 'max', length: 0 })[1];
  return downs.some((d) => {
    if (!meetsStock(Math.min(a, b), Math.max(a, b), d, ups)) return false;
    const k = (d.y - ax.p[1]) / ax.u[1];
    return inConvex(d.poly, [ax.p[0] + k * ax.u[0], ax.p[2] + k * ax.u[2]]);
  });
}

/**
 * The ONE bore core (stretchers spec §3.4), shared by the seat's sockets (`socketRow`) and a rung's (`rungSocketRow`) so the
 * two cannot drift: a single-hole row of `holder` entering its `face` dimension from `from`, its mouth centre at the world
 * point `mouth` (on that face) and its bit along the world direction `dir` (pointing INTO the holder):
 * - the bit read into the holder's frame by mapping two points (`fromWorld` of `mouth` and `mouth + dir`, exact on an
 *   unleaned holder, ~1e-15 on a leaning one), scaled so the axial component is ±1 (`bitVector`'s form), the lateral
 *   components stored as flag-relative slopes;
 * - `along` as the presets choose it (`othersOf`: the longer, length on a tie), so every copy stores the same layout;
 *   `alongFrom` / `acrossFrom` the nearer end / side (the mouth's centre half, `min` on the exact middle).
 * A zero slope is omitted (Global Constraints). The bound (`withinTiltBound`) is the caller's: it names the leg.
 */
export function boreRow(holder: Board, face: Dimension, from: CutFrom, mouth: V3, dir: V3, diameter: number,
  depth: number | 'through'): Omit<HoleRow, 'id'> {
  const local = fromWorld(holder, mouth);
  const next = fromWorld(holder, [mouth[0] + dir[0], mouth[1] + dir[1], mouth[2] + dir[2]]);
  const d: V3 = [next.length - local.length, next.width - local.width, next.thickness - local.thickness];
  const s = sign(from) / d[idx(face)]!;
  const [along, across] = othersOf(holder, face);
  const alongFrom: CutFrom = local[along] <= holder[along] / 2 ? 'min' : 'max';
  const acrossFrom: CutFrom = local[across] <= holder[across] / 2 ? 'min' : 'max';
  // m[along] = sign(alongFrom) · tiltAlong (bitVector), so the slope is that product again; `+ 0` keeps a zero plus.
  const tiltAlong = sign(alongFrom) * s * d[idx(along)]! + 0;
  const tiltAcross = sign(acrossFrom) * s * d[idx(across)]! + 0;
  return {
    face, from, diameter, depth, along, alongFrom,
    station: alongFrom === 'min' ? local[along] : holder[along] - local[along],
    count: 1, pitch: 0, acrossFrom,
    inset: acrossFrom === 'min' ? local[across] : holder[across] - local[across],
    ...(tiltAlong !== 0 ? { tiltAlong } : {}),
    ...(tiltAcross !== 0 ? { tiltAcross } : {}),
  };
}

/**
 * The socket `leg` needs in `seat` (spec §5), a single THROUGH bore through the one core (`boreRow`): entering from the
 * seat's face OPPOSITE the one the leg meets (the face dimension on world Y, from its upper side), its mouth centre where
 * the leg's axis meets that face, its bit down the axis. The leg must lean (`legsUnder` only returns leaning parts).
 */
export function socketRow(seat: Board, leg: Board, diameter: number, taper?: number): Omit<HoleRow, 'id'> {
  const ax = legAxis(leg);
  if (!ax) throw new Error(`socketRow: ${leg.id} does not lean`);
  const { face, from } = entryOf(seat);
  const top = seat.position[1] + seat[face];
  if (taper !== undefined) {
    // A REAMED socket (fu 449, tapered sockets spec §7): from the underside, its mouth where the axis meets it, its bit UP the
    // axis, `diameter` the reamed size there.
    const under = entryOf(seat, true);
    const y0 = seat.position[1];
    const t = (y0 - ax.p[1]) / ax.u[1];
    const at: V3 = [ax.p[0] + t * ax.u[0], y0, ax.p[2] + t * ax.u[2]];
    return { ...boreRow(seat, under.face, under.from, at, [ax.u[0], ax.u[1], ax.u[2]], diameter, 'through'), taper };
  }
  const t = (top - ax.p[1]) / ax.u[1];
  const at: V3 = [ax.p[0] + t * ax.u[0], top, ax.p[2] + t * ax.u[2]];
  return boreRow(seat, face, from, at, [0 - ax.u[0], 0 - ax.u[1], 0 - ax.u[2]], diameter, 'through');
}


/** A rung socket's entry (stretchers spec §3.4): of `leg`'s four LONG faces (normal square to its length), the one whose
 *  world outward normal (leaned, `leanMap`) is nearest `towardOther` (the largest dot product), the first in `axisFrame`
 *  order on a tie. */
export function rungEntryOf(leg: Board, towardOther: V3): { face: Dimension; from: CutFrom } {
  const m = leanMap(leg);
  let best: { face: Dimension; from: CutFrom } | null = null;
  let most = -Infinity;
  axisFrame(leg).forEach((a, k) => {
    if (a.dim === 'length') return;
    for (const from of ['min', 'max'] as const) {
      const n: V3 = [0, 0, 0];
      n[k] = (from === 'max') !== a.reversed ? 1 : -1;
      const v = dot(m ? m.applyDir(n) : n, towardOther);
      if (v > most) { most = v; best = { face: a.dim, from }; }
    }
  });
  return best!;
}

/** Where the world line `p + t·dir` crosses `leg`'s `face` / `from` face: the `t`, or null when the line runs parallel to
 *  the face's plane or crosses it off the face (outside its rectangle, to 1e-9). The face's plane in the leg's own frame:
 *  `fromWorld` is affine, so the crossing is one division. The ONE face-crossing test: `rungSocketRow`'s mouth and
 *  stretchers' T1a pre-check (`onEntryFace`). */
export function faceCrossing(leg: Board, p: readonly number[], dir: readonly number[], face: Dimension, from: CutFrom): number | null {
  const a = fromWorld(leg, p)[face];
  const b = fromWorld(leg, [p[0]! + dir[0]!, p[1]! + dir[1]!, p[2]! + dir[2]!])[face];
  const at = from === 'min' ? 0 : leg[face];
  if (Math.abs(b - a) <= EPS) return null;
  const t = (at - a) / (b - a);
  const local = fromWorld(leg, [p[0]! + t * dir[0]!, p[1]! + t * dir[1]!, p[2]! + t * dir[2]!]);
  return DIMENSION_ORDER.some((d) => d !== face && (local[d] < -EPS || local[d] > leg[d] + EPS)) ? null : t;
}

/** The entry of a bore along the world line `line` into `leg` toward the other end (`towardOther`): the long face nearest it
 *  (`rungEntryOf`), the bit along `line` into the leg, and the mouth centre where `line` crosses that face. The ONE entry
 *  and mouth of a rung socket (`rungSocketRow`) and a dowel bore (`dowelLegRow`), so the two cannot drift. A line that never
 *  crosses the face is a caller's error: thrown (`who` names the caller). */
function lineEntry(leg: Board, line: WorldAxis, towardOther: V3, who: string): { face: Dimension; from: CutFrom; mouth: V3; dir: V3 } {
  const { face, from } = rungEntryOf(leg, towardOther);
  const dir: V3 = dot(line.u, towardOther) > 0 ? [0 - line.u[0], 0 - line.u[1], 0 - line.u[2]] : line.u;
  const t = faceCrossing(leg, line.p, dir, face, from);
  if (t === null) throw new Error(`${who}: the line misses ${leg.id}'s ${face} ${from} face`);
  return { face, from, dir, mouth: [line.p[0] + t * dir[0], line.p[1] + t * dir[1], line.p[2] + t * dir[2]] };
}

/**
 * The blind socket a rung's tenon needs in `leg` (stretchers spec §3.4), through the one core (`boreRow`): bored along the
 * rung's world axis `line`, entering the long face nearest `towardOther` (the direction toward the other leg,
 * `rungEntryOf`), its mouth centre where `line` crosses that face, its bit along `line` into the leg, `diameter` the
 * tenon's, its depth along the bit from the mouth to the tenon's `tip` (a point on `line`) rounded UP to `step`
 * (`TENON_STEP`'s), so the tip always seats (`seatedIn`'s bottom rule). `socketTooSteep` past the ONE tilt bound (the
 * loader would drop the row). A line that never crosses the face, or a tip short of the mouth, is a caller's error: thrown.
 */
export function rungSocketRow(leg: Board, line: WorldAxis, towardOther: V3, diameter: number, tip: V3, step: number, depth?: number):
  Omit<HoleRow, 'id'> | string {
  const { face, from, mouth, dir } = lineEntry(leg, line, towardOther, 'rungSocketRow');
  const reach = dot(sub(tip, mouth), unit(dir));
  if (reach <= 0) throw new Error(`rungSocketRow: the tip is short of ${leg.id}'s mouth`);
  // A typed depth (fu 479) is bored EXACT; the caller's tip is never past it (the fit stops it short by at most half a grid step).
  if (depth !== undefined && reach > depth + 1e-9) throw new Error(`rungSocketRow: the tip is past ${leg.id}'s typed depth`);
  const row = boreRow(leg, face, from, mouth, dir, diameter, depth ?? roundUp(reach, step));
  return withinTiltBound(row.tiltAlong ?? 0, row.tiltAcross ?? 0) ? row : socketTooSteep(leg.name);
}

/**
 * A dowel's blind bore in `leg` (aprons spec §3.4), beside `rungSocketRow` and through the same entry and mouth
 * (`lineEntry`) and the one core (`boreRow`): along the dowel's world line `line` into the long face nearest `towardOther`,
 * `depth` along the bit from the mouth, stored EXACT (never rounded: the typed or default depth in the leg). A single-hole
 * row, tilted to run along the line on a leaning leg (no tilt key on an unleaned one, Global Constraints).
 * `socketTooSteep(leg.name)` past the ONE tilt bound; a line that never crosses the face is a caller's error: thrown.
 */
export function dowelLegRow(leg: Board, line: WorldAxis, towardOther: V3, diameter: number, depth: number): Omit<HoleRow, 'id'> | string {
  const { face, from, mouth, dir } = lineEntry(leg, line, towardOther, 'dowelLegRow');
  const row = boreRow(leg, face, from, mouth, dir, diameter, depth);
  return withinTiltBound(row.tiltAlong ?? 0, row.tiltAcross ?? 0) ? row : socketTooSteep(leg.name);
}

/** A single bore's mouth centre and far centre (the exit, through; the bottom disc's centre, blind) in the world. */
export function boreEnds(seat: Board, row: HoleRow): [V3, V3] {
  const h = holeInstances(seat, row)[0]!;
  const far = [0, 1, 2].map((i) => h.centre[i]! + h.reach * h.bit[i]!);
  return [toWorld(seat, point(h.centre)), toWorld(seat, point(far))];
}

/** `holder`'s bore `row` (its FIRST hole: a caller asks this of a single bore) lies along the world line `axis`: its mouth
 *  centre on the line and its bit parallel to it (either way), both to 1e-9 (spec §5; round tenons spec §5.1). The
 *  coaxial test ONLY — through or blind, any face: `isSocketOf` and the tenon joint (`seatedIn`) add their own rules. */
export function boreAlongAxis(holder: Board, row: HoleRow, axis: WorldAxis): boolean {
  const [m, f] = boreEnds(holder, row);
  return norm(cross(sub(m, axis.p), axis.u)) <= EPS && norm(cross(unit(sub(f, m)), axis.u)) <= EPS;
}

/** Whether `row` is `leg`'s socket: a single THROUGH bore entering where `socketRow` enters (the seat's top; a reamed row's
 *  underside, fu 449) whose world
 *  axis IS the leg's axis (`boreAlongAxis`, spec §5). A blind bore along the same axis is not the socket. */
export function isSocketOf(seat: Board, row: HoleRow, leg: Board): boolean {
  const ax = legAxis(leg);
  if (!ax || row.count !== 1 || row.depth !== 'through' || row.head !== undefined) return false;
  const entry = rowEntry(seat, row);
  if (row.face !== entry.face || row.from !== entry.from) return false;
  return boreAlongAxis(seat, row, ax);
}

/** The diameter of the sockets `seat` already has for `legs` (`isSocketOf`), when every one is the same (1e-9); null
 *  when none is bored or they differ. The Holes section's Socket diameter starts from it (fu 453): a press re-bores every
 *  matched socket at the field's diameter, so a field reset to 1" must not quietly re-bore 3/4" sockets. */
export function boredDiameter(seat: Board, legs: readonly Board[]): number | null {
  const ds = legs.flatMap((leg) => seat.holes.filter((r) => isSocketOf(seat, r, leg)).map((r) => r.diameter));
  return ds.length > 0 && ds.every((d) => Math.abs(d - ds[0]!) <= EPS) ? ds[0]! : null;
}

/** The taper of the sockets `seat` already has for `legs` (fu 449, tapered sockets spec §7, `boredDiameter`'s rule), when every
 *  one is reamed at the same angle; undefined when none is bored, one is straight, or they differ. The Taper field starts from
 *  it, so a press never un-reams by accident. */
export function boredTaper(seat: Board, legs: readonly Board[]): number | undefined {
  const ts = legs.flatMap((leg) => seat.holes.filter((r) => isSocketOf(seat, r, leg)).map((r) => r.taper));
  const t0 = ts[0];
  return t0 !== undefined && ts.every((t) => t !== undefined && Math.abs(t - t0) <= EPS) ? t0 : undefined;
}

/** Whether plan point `q` is inside (or on) convex polygon `poly`, either winding. */
function inConvex(poly: readonly [number, number][], q: readonly [number, number]): boolean {
  let pos = false;
  let neg = false;
  for (let k = 0; k < poly.length; k += 1) {
    const a = poly[k]!;
    const b = poly[(k + 1) % poly.length]!;
    const c = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
    if (c > EPS) pos = true;
    else if (c < -EPS) neg = true;
  }
  return !(pos && neg);
}

/**
 * `leg`'s STALE socket in `seat` (spec §5), or null: a single TILTED THROUGH bore entering from the seat's top (what
 * `socketRow` writes, `isSocketOf`'s entry: a user's blind or underside bore, or own square clearance hole over a leg top,
 * is never taken for a socket; final review M4) whose axis LINE passes through one of the leg's up-facing level faces —
 * at that face's height, inside its plan polygon — that `legsUnder` finds it by: for a leg with a top tenon, any of them
 * when `tenonInSeat` holds (the ONE predicate both share, T9a: the tenon's centre segment in the seat's stock), none
 * otherwise; for any other leg, one in the resting band (within TOUCH in height of one of the seat's down-facing level
 * faces). The line, not the mouth-to-exit segment: a top up to
 * TOUCH BELOW the seat's bottom is under the seat too (one band for both; Task 10 review, fix 1). The structural test of
 * "the socket this leg once had": a later lean edit, resize or move left it pointing the old way. Null when some row
 * already IS the leg's socket (`isSocketOf`; the plan skips that leg). `skip` names rows already claimed (another leg's
 * match or replacement).
 */
export function staleSocketOf(seat: Board, leg: Board, skip: ReadonlySet<string> = new Set()): HoleRow | null {
  if (seat.holes.some((r) => !skip.has(r.id) && isSocketOf(seat, r, leg))) return null;
  const faces = levelFaces(seat);
  const downs = faces.filter((f) => !f.up);
  const seatUps = faces.filter((f) => f.up);
  // A tenoned leg's top is inside the seat (round tenons spec §6.3, T9a): `legsUnder`'s own predicate, then its up faces
  // (its tip's). Any other leg's, as before: within TOUCH of the underside.
  const ups = tenonAt(leg, 'max') !== undefined
    ? (tenonInSeat(leg, downs, seatUps) ? levelFaces(leg).filter((f) => f.up) : [])
    : levelFaces(leg).filter((f) => f.up && downs.some((d) => Math.abs(f.y - d.y) <= TOUCH));
  if (ups.length === 0) return null;
  for (const row of seat.holes) {
    // Only a row socketRow could have written (final review M4, the T10d precedent): a tilted single THROUGH bore entering
    // from the seat's top (a reamed one from its underside, fu 449), as `isSocketOf` requires. A user's blind bore, or a straight
    // underside bore, along the old line is left alone.
    const entry = rowEntry(seat, row);
    if (row.count !== 1 || row.depth !== 'through' || row.face !== entry.face || row.from !== entry.from) continue;
    if (!isTilted(row) || skip.has(row.id)) continue;
    const [m, f] = boreEnds(seat, row);
    const dy = f[1] - m[1];
    if (Math.abs(dy) <= EPS) continue;
    for (const face of ups) {
      const t = (face.y - m[1]) / dy;
      if (inConvex(face.poly, [m[0] + t * (f[0] - m[0]), m[2] + t * (f[2] - m[2])])) return row;
    }
  }
  return null;
}

/**
 * fu 456 (2): the ORPHANED sockets `staleSocketOf`'s line test misses — a leg moved or resized farther than its top's
 * half-width, so its old socket's axis line no longer meets the top. Each pairing, leg id → row, holds only ONE TO ONE:
 * - the row is one `socketRow` could have written (a single headless TILTED THROUGH bore from the seat's top, as
 *   `staleSocketOf` reads), and no leg's socket (`isSocketOf`) or line-stale socket (`staleSocketOf`);
 * - the leg has neither;
 * - the row's bore lies along the leg's axis (parallel, 1e-9: a move or resize keeps the lean, so the direction is the
 *   old socket's); its diameter is not compared (Bore re-bores another diameter in place, fu 453);
 * - and that row is the ONLY such row for that leg, and that leg the ONLY such leg for that row.
 * Anything ambiguous pairs nothing (as before fu 456). A hand-bored angled hole along no leg's axis (a spindle's) is never
 * paired. Read by the Holes panel's stale note and by Bore leg sockets again (`copyPlan`: replaced IN PLACE, the id kept),
 * so the two cannot disagree. `legs` are `legsUnder`'s.
 */
export function orphanSockets(seat: Board, legs: readonly Board[]): Map<string, HoleRow> {
  const out = new Map<string, HoleRow>();
  const taken = new Set<string>();
  const needing: { leg: Board; u: V3 }[] = [];
  for (const leg of legs) {
    const ax = legAxis(leg);
    if (!ax) continue;
    const own = seat.holes.find((r) => isSocketOf(seat, r, leg)) ?? staleSocketOf(seat, leg);
    if (own) taken.add(own.id);
    else needing.push({ leg, u: ax.u });
  }
  if (needing.length === 0) return out;
  const rows = seat.holes.filter((r) => !taken.has(r.id) && r.count === 1 && r.depth === 'through' && r.head === undefined
    && r.face === rowEntry(seat, r).face && r.from === rowEntry(seat, r).from && isTilted(r));
  const along = (r: HoleRow, u: V3) => { const [m, f] = boreEnds(seat, r); return norm(cross(unit(sub(f, m)), u)) <= EPS; };
  const fits = new Map(needing.map((n) => [n.leg.id, rows.filter((r) => along(r, n.u))]));
  for (const n of needing) {
    const mine = fits.get(n.leg.id)!;
    if (mine.length !== 1) continue;
    const row = mine[0]!;
    if (needing.filter((m) => fits.get(m.leg.id)!.includes(row)).length === 1) out.set(n.leg.id, row);
  }
  return out;
}

/**
 * fu 1121 (dead sockets spec): `seat`'s rows that no leg stands in, by id (`seat` a WORLD part of `doc`, as the Holes panel's).
 * A row counts when, in EVERY world copy of the seat's storage (its Shape's users, or its definition's placements: `socketPlan`'s
 * copy rule; final review 1: a copy over no legs must not call a live socket of another copy dead), ALL hold:
 * - it has the shape `socketRow` writes: a single headless TILTED THROUGH bore entering at `rowEntry` (as `isSocketOf` and
 *   `staleSocketOf` read), so a blind, headed or square bore is never one;
 * - no leg under the copy waits to re-bore into it (`staleSocketOf`, `orphanSockets`): those have the per-leg stale note, and
 *   Bore leg sockets replaces them in place;
 * - no leaning part anywhere in the world is seated along it (`isSocketOf`; a leg slid down its own axis still is);
 * - no leaning part with NO socket of its own in the copy runs PARALLEL to it with its axis meeting the copy's underside (a
 *   down-facing level face, inside its plan polygon): a seat raised clear of its legs, which `legsUnder` no longer finds (final
 *   review 2, Claude's call: lower it, not delete). A seated leg vouches for no other row, so a bench's deleted leg's socket and
 *   a hand-bored hole parallel to a seated leg are still named.
 * Asked only of a part that does not lean (the panel's Bore leg sockets gate). Read by the Holes row note (SOCKET_DEAD) and by
 * the store's press note (`socketsDeadNote`). A hand-bored angled through hole along no leg counts too: the note states a fact
 * and deletes nothing (spec, call 2).
 */
export function deadSockets(doc: SloydDocument, seat: Board, world?: readonly Board[]): Set<string> {
  // Final review 3: most parts have no socket-shaped row; answer before any world walk.
  if (socketShaped(seat).length === 0) return new Set();
  const w = world ?? worldParts(doc);
  const key = storageKey(doc, seat.id);
  const copies = w.filter((c) => (seat.shape !== undefined ? c.shape === seat.shape : storageKey(doc, c.id) === key));
  const leaning = w.flatMap((b) => { const ax = legAxis(b); return ax ? [{ b, ax }] : []; });
  const sets = (copies.length > 0 ? copies : [seat]).map((c) => deadIn(c, w, leaning));
  return new Set([...sets[0]!].filter((id) => sets.every((s) => s.has(id))));
}

/** The socket-shaped rows (`deadSockets`' first test): single, headless, through, entering at `rowEntry`, tilted. */
function socketShaped(seat: Board): HoleRow[] {
  return seat.holes.filter((r) => {
    const e = rowEntry(seat, r);
    return r.count === 1 && r.depth === 'through' && r.head === undefined && r.face === e.face && r.from === e.from && isTilted(r);
  });
}

/** One copy's dead rows (`deadSockets`, every clause but the copies'). */
function deadIn(c: Board, world: readonly Board[], leaning: readonly { b: Board; ax: WorldAxis }[]): Set<string> {
  const legs = legsUnder(world, c);
  const waiting = new Set<string>();
  for (const leg of legs) {
    const s = staleSocketOf(c, leg);
    if (s) waiting.add(s.id);
  }
  for (const r of orphanSockets(c, legs).values()) waiting.add(r.id);
  const downs = levelFaces(c).filter((f) => !f.up);
  const others = leaning.filter((l) => l.b.id !== c.id);
  // A leaning part whose axis meets one of the copy's down-facing level faces inside its plan polygon stands under it.
  // Only a leaning part with NO socket of its own in this copy may vouch for a parallel row (advisor, after the final review: a
  // seated leg vouching for its parallel neighbours hid a bench's deleted leg's socket and a parallel hand-bored hole).
  const below = others.filter(({ b, ax }) => !c.holes.some((r) => isSocketOf(c, r, b)) && Math.abs(ax.u[1]) > EPS && downs.some((f) => {
    const t = (f.y - ax.p[1]) / ax.u[1];
    return inConvex(f.poly, [ax.p[0] + t * ax.u[0], ax.p[2] + t * ax.u[2]]);
  }));
  return new Set(socketShaped(c).filter((r) => {
    if (waiting.has(r.id) || others.some(({ b }) => isSocketOf(c, r, b))) return false;
    const [m, f] = boreEnds(c, r);
    const dir = unit(sub(f, m));
    return !below.some(({ ax }) => norm(cross(dir, ax.u)) <= EPS);
  }).map((r) => r.id));
}

/** One copy's outcome: its new world rows (placeholder ids for new sockets), the legs it bores, its first fault, and every
 *  leg that HAS its socket after the plan (bored now, or found already bored) with that row: the legs Tenon the legs fits. */
interface CopyPlan { rows: HoleRow[]; bored: Board[]; tooWide: Board | null; faults: string[]; socketed: { leg: Board; row: HoleRow }[] }

/** A placeholder id for the k-th new socket while the copies are compared (never stored: the final write mints ids). */
const trialId = (k: number) => `__socket${k}`;

/**
 * One copy's sockets, in its own world frame: per leg in world order, skipped when a row already is its socket,
 * otherwise its socket replaces the leg's stale socket IN PLACE (the id kept) or is appended. Each socket is judged by
 * `holeFaults` on the seat holding every row accepted so far; a faulted one is not added, and named (one sentence each).
 */
function copyPlan(world: readonly Board[], seat: Board, diameter: number, names: ReadonlyMap<string, string>,
  follow?: ReadonlyMap<string, string>, taper?: number): CopyPlan {
  if (follow) return followPlan(world, seat, diameter, follow, taper);
  let rows = seat.holes;
  const claimed = new Set<string>();
  const bored: Board[] = [];
  const socketed: { leg: Board; row: HoleRow }[] = [];
  let tooWide: Board | null = null;
  const faulted: string[] = [];
  let k = 0;
  const legs = legsUnder(world, seat);
  const orphans = orphanSockets(seat, legs); // fu 456 (2): read on the seat as it stands, as the Holes note reads it
  for (const leg of legs) {
    const mine = seat.holes.find((r) => !claimed.has(r.id) && isSocketOf(seat, r, leg));
    // A matched socket of THIS diameter (1e-9) is left alone; one of another is re-bored at it in place (fu 453): every
    // other field and the id kept, judged as a new socket is (too wide, its faults). A re-bore that faults leaves the old
    // socket, which the leg still has (Tenon the legs fits that, T9c).
    // A socket reamed otherwise (fu 449: straight ↔ tapered, or another angle) is re-bored likewise, from its own entry.
    const sameTaper = mine !== undefined && sameAngle(mine.taper, taper);
    if (mine && sameTaper && Math.abs(mine.diameter - diameter) <= EPS) { claimed.add(mine.id); socketed.push({ leg, row: mine }); continue; }
    if (mine) claimed.add(mine.id);
    if (diameter >= Math.min(leg.width, leg.thickness)) { tooWide ??= leg; continue; }
    const orphan = orphans.get(leg.id);
    const stale = mine ?? staleSocketOf(seat, leg, claimed) ?? (orphan && !claimed.has(orphan.id) ? orphan : null);
    // Fu 1099 (d), spec R8: a re-bore keeps the pin keys of the row it replaces.
    const row: HoleRow = mine && sameTaper ? { ...mine, diameter }
      : { ...socketRow(seat, leg, diameter, taper), id: stale ? stale.id : trialId(k++), ...(stale ? socketPinKeys(stale) : {}) };
    // Past the ONE tilt bound the loader would drop the row (final review F1): a faulted socket, named, nothing written.
    if (!withinTiltBound(row.tiltAlong ?? 0, row.tiltAcross ?? 0)) {
      faulted.push(socketTooSteep(names.get(leg.id) ?? leg.name));
      continue;
    }
    const trial = stale ? rows.map((r) => (r.id === stale.id ? row : r)) : [...rows, row];
    const faults = holeFaults({ ...seat, holes: trial }, row, { camPairs: false });
    if (faults.length > 0) {
      faulted.push(socketFaulted(names.get(leg.id) ?? leg.name, socketFaultWords(faults[0]!)));
      if (mine) socketed.push({ leg, row: mine });
      continue;
    }
    if (stale) claimed.add(stale.id);
    rows = trial;
    bored.push(leg);
    socketed.push({ leg, row });
  }
  return { rows, bored, tooWide, faults: faulted, socketed };
}

/**
 * The FOLLOW plan (fu 436 + 448, spec "What follows"): one copy's sockets re-bored for the legs `follow` names, each into
 * the row it names (world leg id → row id, paired BEFORE the edit, never by proximity after it). A named leg no longer under
 * the seat, a named row gone, a re-bore that faults or is too steep or too wide: that leg is SKIPPED, its row kept as it is
 * (no sentence: a follow never refuses, the Holes panel's stale note says it). A leg `follow` does not name is not planned.
 * It NEVER adds a row: the copy's row ids and count are the seat's (asserted).
 */
function followPlan(world: readonly Board[], seat: Board, diameter: number, follow: ReadonlyMap<string, string>, taper?: number): CopyPlan {
  const socketed: { leg: Board; row: HoleRow }[] = [];
  /** Each re-bore the follow would make: the leg and its row at the leg, keeping the old row's id and pin keys. */
  const planned: { leg: Board; row: HoleRow }[] = [];
  for (const leg of legsUnder(world, seat)) {
    const id = follow.get(leg.id);
    const old = id === undefined ? undefined : seat.holes.find((r) => r.id === id);
    if (!old) continue;
    if (isSocketOf(seat, old, leg) && Math.abs(old.diameter - diameter) <= EPS && sameAngle(old.taper, taper)) { socketed.push({ leg, row: old }); continue; }
    if (diameter >= Math.min(leg.width, leg.thickness)) continue;
    const row: HoleRow = { ...socketRow(seat, leg, diameter, taper), id: old.id, ...socketPinKeys(old) }; // fu 1099 (d), spec R8
    if (!withinTiltBound(row.tiltAlong ?? 0, row.tiltAcross ?? 0)) continue;
    planned.push({ leg, row });
  }
  // fu 1117: every re-bore is judged where the OTHER followed rows will be, not where they are now (a seat turned 90° puts each
  // row's new place on another row's old one: judged one at a time, each re-bore met a row about to move, and every one was
  // skipped). A re-bore that still faults is dropped, its row kept where it is, and the rest judged again, until none faults:
  // ONE at a time (the first that faults, in `legsUnder` order), so two re-bores that meet only each other's new places lose
  // one, not both (final review).
  let kept = planned;
  for (;;) {
    const next = new Map(kept.map((p) => [p.row.id, p.row]));
    const trial = seat.holes.map((r) => next.get(r.id) ?? r);
    const bad = kept.findIndex((p) => holeFaults({ ...seat, holes: trial }, p.row, { camPairs: false }).length > 0);
    if (bad < 0) break;
    kept = kept.filter((_, i) => i !== bad);
  }
  const next = new Map(kept.map((p) => [p.row.id, p.row]));
  const rows = kept.length === 0 ? seat.holes : seat.holes.map((r) => next.get(r.id) ?? r);
  const bored = kept.map((p) => p.leg);
  // `socketed` in `legsUnder` order, as before fu 1117 (the fitted tenons' storage writes read it in order).
  const order = new Map(legsUnder(world, seat).map((l, i) => [l.id, i]));
  socketed.push(...kept);
  socketed.sort((x, y) => order.get(x.leg.id)! - order.get(y.leg.id)!);
  if (rows.length !== seat.holes.length || rows.some((r, i) => r.id !== seat.holes[i]!.id)) {
    throw new Error('followPlan: a follow changed the seat\'s row ids');
  }
  return { rows, bored, tooWide: null, faults: [], socketed };
}

/** The STORED rows a copy's world rows would write (`mapWorld`, so lowered through every turn and mirror on its path and
 *  through a mirrored Shape user's own flag, inv 46): the Shape's, or the stored part's. */
function storedRows(doc: SloydDocument, copy: Board, rows: HoleRow[]): readonly HoleRow[] {
  const d = mapWorld(doc, (w) => w.map((b) => (b.id === copy.id ? { ...b, holes: rows } : b)));
  const stored = partAt(d, copy.id)!;
  return isShaped(stored) ? shapeMap(d).get(stored.shape)!.holes : stored.holes;
}

/** A row in a flag-free form for comparison: stations, insets and slopes measured from `min`, so two copies that chose
 *  the other end for a socket on the seat's exact middle (float noise) still compare. */
function canonical(r: HoleRow, size: Pick<Board, Dimension>): (string | number)[] {
  const across = DIMENSION_ORDER.find((x) => x !== r.face && x !== r.along)!;
  const a = r.alongFrom === 'max';
  const c = r.acrossFrom === 'max';
  return holeRowValues({
    ...r, alongFrom: 'min', acrossFrom: 'min',
    station: a ? size[r.along] - r.station : r.station, inset: c ? size[across] - r.inset : r.inset,
    ...(r.tiltAlong !== undefined ? { tiltAlong: a ? 0 - r.tiltAlong : r.tiltAlong } : {}),
    ...(r.tiltAcross !== undefined ? { tiltAcross: c ? 0 - r.tiltAcross : r.tiltAcross } : {}),
  });
}

const nearValues = (x: (string | number)[], y: (string | number)[]) => x.length === y.length
  && x.every((v, i) => (typeof v === 'number' && typeof y[i] === 'number' ? Math.abs(v - (y[i] as number)) <= EPS : v === y[i]));

/** Two stored row sets agree: equal as a MULTISET of canonical rows, every number to 1e-9 (ids ignored: a new socket's
 *  id is a placeholder until the write). */
function sameRowSet(a: readonly HoleRow[], b: readonly HoleRow[], size: Pick<Board, Dimension>): boolean {
  if (a.length !== b.length) return false;
  const left = b.map((r) => canonical(r, size));
  return a.every((r) => {
    const v = canonical(r, size);
    const i = left.findIndex((w) => nearValues(v, w));
    if (i < 0) return false;
    left.splice(i, 1);
    return true;
  });
}

// ---- Tenon the legs (round tenons spec §6) ---------------------------------------------------------------------------

/** A leg's fitted top (spec §6.1), in its WORLD frame: Level the ends' fields with the top through the seat's top face,
 *  and the leg's tenons with the top one fitted. */
export interface LegTenonPlan { length: number; position: Vec3; angleCuts: AngleCut[]; holes: HoleRow[]; tenons: RoundTenon[];
  /** Level the ends' re-anchored mortises (apron tenons spec §6), present only on a mortised leg. */
  mortises?: Mortise[] }

/** The fields a leg's patch may carry: the plan's, or a Shape mate's own `position` alone. */
export type LegPatch = Partial<LegTenonPlan>;

/**
 * The fit, unjudged (spec §6.1, §6.4): the top through `levelPlan(leg, units, { topAt })`, `topAt` the seat's top face, so
 * the tip's level plane is exact and the length change (either way: it sets, not adds) rounds UP to the drag grid; the
 * shoulder `ℓs = min over the 4 section corners of (y_under − c_k(0)) / u_y` on the NEW board (heights are linear in ℓ with
 * slope u_y), where the highest corner just clears the underside; the tenon from there to the tip's centre, its length
 * rounded UP to `tenonStep` (Level the ends' `roundUp`), so the shoulder only drops. The leg's `max` tenon is replaced
 * (its id kept), or a new one; its `min` tenon is never touched. Or Level the ends' refusal (an end already cut another
 * way, a hole the new length would cut away).
 */
function fitTop(seat: Board, leg: Board, diameter: number, units: Units, name: string, taper?: number): LegTenonPlan | string {
  const { face } = entryOf(seat);
  const under = seat.position[1];
  const lv = levelPlan(leg, units, { topAt: under + seat[face], name });
  if (typeof lv === 'string') return lv;
  const nb: Board = { ...leg, length: lv.length, position: lv.position, angleCuts: lv.angleCuts, holes: lv.holes, ...(lv.mortises ? { mortises: lv.mortises } : {}) };
  const uy = partAxis(nb).u[1];
  const ls = Math.min(...[[0, 0], [nb.width, 0], [0, nb.thickness], [nb.width, nb.thickness]]
    .map(([w, t]) => (under - toWorld(nb, { length: 0, width: w!, thickness: t! })[1]) / uy));
  const tip = shoulderAt(nb, { end: 'max', length: 0 });
  const old = tenonAt(leg, 'max');
  const length = roundUp(tip - ls, tenonStep(units));
  const top: RoundTenon = taper === undefined ? { id: old?.id ?? nextId(), end: 'max', diameter, length }
    // A reamed socket (fu 449, tapered sockets spec §7): the SHOULDER's diameter on the socket's cone, `diameter` at the
    // underside crossing (the tip less the seat's thickness along the axis, `/ u_y`), `a` below it, rounded to a size a maker
    // reads (`shoulderStep`).
    : { id: old?.id ?? nextId(), end: 'max', diameter: roundTo(diameter + 2 * (length - seat[face] / uy) * Math.tan((taper * Math.PI) / 360), shoulderStep(units)), length, taper };
  // Fu 1099 (b): the old tenon's wedge rides the re-fit (the kerf is judged against the new length by `tenonFaults`).
  const wedge = old && old.wedges !== undefined ? {
    wedges: old.wedges, wedgeDepth: old.wedgeDepth, wedgeKerf: old.wedgeKerf, wedgeSpread: old.wedgeSpread,
    ...(old.wedgeAngle !== undefined ? { wedgeAngle: old.wedgeAngle } : {}),
    ...(old.wedgeMaterial !== undefined ? { wedgeMaterial: old.wedgeMaterial } : {}), ...(old.wedgeFat !== undefined ? { wedgeFat: old.wedgeFat } : {}),
  } : {};
  // Fu 1099 (d), spec R8: and its pin group, judged on the new tenon by `roundPinFaults`.
  return { ...lv, tenons: [...tenonsOf(leg).filter((t) => t.end !== 'max'), { ...top, ...wedge, ...(old ? tenonPinKeys(old) : {}) }] };
}

/** Fu 449: the grid a reamed leg's shoulder diameter rounds to: 1/64" (metric: 0.5 mm). A reamed rung socket's mouth too (fu 1099 (a)). */
export const shoulderStep = (units: Units): number => (units.display === 'metric-mm' ? 0.5 / 25.4 : 1 / 64);
/** `x` to the nearest multiple of `step`. */
export const roundTo = (x: number, step: number): number => Math.round(x / step) * step;
/** Two tapers the same (fu 449): both straight, or both reamed at one angle (1e-9). */
const sameAngle = (a: number | undefined, b: number | undefined): boolean =>
  a === undefined ? b === undefined : b !== undefined && Math.abs(a - b) <= EPS;

/** The fitted top tenon's faults, judged on the fitted board (`tenonFaults`, THE decider). */
function fitFaults(leg: Board, plan: LegTenonPlan) {
  const b: Board = { ...leg, ...plan };
  return tenonFaults(b, tenonAt(b, 'max')!);
}

/**
 * `leg`'s fitted top tenon under `seat` (round tenons spec §6.1, §6.4): `fitTop`'s plan, judged by `tenonFaults` before it
 * is returned — a fault gives one sentence naming the leg (`<name>'s tenon: <fault>`, `legTenonFaulted`) — or Level the
 * ends' refusal. `diameter` is the socket's. Pure; `socketPlan` judges every copy and writes nothing itself.
 */
export function legTenonPlan(seat: Board, leg: Board, diameter: number, units: Units, name = leg.name, taper?: number): LegTenonPlan | string {
  const plan = fitTop(seat, leg, diameter, units, name, taper);
  if (typeof plan === 'string') return plan;
  const faults = fitFaults(leg, plan);
  return faults.length > 0 ? legTenonFaulted(name, faults[0]!) : plan;
}

/** Whether `leg`'s top tenon is exactly what Tenon the legs would fit under `seat` at `diameter` (`fitTop` would change
 *  nothing, 1e-9): the leg follow (fu 436 + 448) re-fits such a tenon, and leaves a hand-typed one alone. */
export function fittedTop(seat: Board, leg: Board, diameter: number, units: Units, taper?: number): boolean {
  if (!tenonAt(leg, 'max')) return false;
  const p = fitTop(seat, leg, diameter, units, leg.name, taper);
  return typeof p !== 'string' && changesNothing(leg, p);
}

const near = (a: number, b: number) => Math.abs(a - b) <= EPS;
const sameCuts = (a: readonly AngleCut[], b: readonly AngleCut[], size: Pick<Board, Dimension>) => a.length === b.length
  && a.every((c, i) => { const d = b[i]!; return c === d || sameLevelLine(c, d, size[c.along]) || JSON.stringify({ ...c, id: '' }) === JSON.stringify({ ...d, id: '' }); });
const sameTenons = (a: readonly RoundTenon[], b: readonly RoundTenon[]) => a.length === b.length
  && a.every((t, i) => { const u = b[i]!; return t.end === u.end && near(t.diameter, u.diameter) && near(t.length, u.length) && sameAngle(t.taper, u.taper); });

/** The plan would change nothing on world part `w` (1e-9; inv 4: a second press pushes no entry). */
function changesNothing(w: Board, p: LegTenonPlan): boolean {
  return p.position.every((v, i) => near(v, w.position[i]!)) && keepsStored(w, p);
}

/** The plan would change none of the fields `w`'s storage holds for every copy (all but `position`: a Shape user's own). */
function keepsStored(w: Board, p: LegTenonPlan): boolean {
  return near(p.length, w.length)
    && sameCuts(p.angleCuts, w.angleCuts, w) && (p.holes === w.holes || sameRowSet(p.holes, w.holes, w))
    && sameTenons(p.tenons, tenonsOf(w)) && p.tenons.every((t, i) => t.id === tenonsOf(w)[i]!.id)
    && sameMortiseList(p.mortises ?? [], mortisesOf(w));
}

/** Two mortise lists the same to 1e-9 (apron tenons spec §6): every field equal, the numbers within EPS, ids ignored. */
const sameMortiseList = (a: readonly Mortise[], b: readonly Mortise[]) => a.length === b.length
  && a.every((m, i) => { const n = b[i]!; return (Object.keys(MORTISE_FIELDS) as (keyof typeof MORTISE_FIELDS)[]).every((k) => {
    const x = m[k]; const y = n[k];
    return typeof x === 'number' && typeof y === 'number' ? near(x, y) : x === y;
  }); });

/** What world part `w`'s plan would STORE (`mapWorld`, lowered through every turn and mirror on its path and a mirrored
 *  Shape user's own flag, inv 46): the Shape's fields, or the stored part's; and the stored part's own position (a Shape
 *  user's too: its own field), with its storage target, since placements of one stored part share it. */
function storedFit(doc: SloydDocument, w: Board, p: LegTenonPlan): StoredFit {
  const d = mapWorld(doc, (ws) => ws.map((b) => (b.id === w.id ? { ...b, ...p } : b)));
  const stored = partAt(d, w.id)!;
  const key = storageKey(doc, w.id) ?? w.id;
  return { b: isShaped(stored) ? shapeMap(d).get(stored.shape)! : stored as Board, key, position: stored.position };
}

/** The shared fields a fit stores (a Shape's, or a stored part's), and the stored part's own position and storage key. */
interface StoredFit { b: Pick<Board, Dimension | 'angleCuts' | 'holes' | 'tenons' | 'mortises'>; key: string; position: Vec3 }

/** Two copies' fits agree in the shared frame, to 1e-9: length, end cuts, holes and tenons (ids ignored), and, for
 *  placements of ONE stored part (a plain part or a Shape user: the same storage key), the stored position. Reachable for
 *  a Shape user only in principle (two placements k·u_y/16 apart in height under seats at one height, on a first press;
 *  Task 9 review, Minor 2), but only one placement's position is written, so it is compared like a plain part's. */
function sameStoredFit(x: StoredFit, y: StoredFit): boolean {
  const a = x.b;
  const b = y.b;
  return near(a.length, b.length) && sameCuts(a.angleCuts, b.angleCuts, a) && sameRowSet(a.holes, b.holes, a)
    && sameTenons(tenonsOf(a), tenonsOf(b)) && sameMortiseList(mortisesOf(a), mortisesOf(b))
    && (x.key !== y.key || x.position.every((v, i) => near(v, y.position[i]!)));
}

/**
 * Tenon the legs over every copy's socketed legs (spec §6.1, §6.2): each leg's fit against the copy it stands under; then,
 * per storage group (a Shape's users, or one stored part's placements, since `length`, `angleCuts`, `holes` and `tenons`
 * are stored once), EVERY member is judged against its OWN seat — a member under no seat counts as disagreeing — and the
 * group is written only when every member's fit stores the same thing. A group whose fit faults is named (each of its
 * legs under THIS seat) and not written; a group its fit leaves unchanged is not written (inv 4). The write is levelEnds'
 * shape: the shared fields once, through the group's first leg; each other storage target its OWN position.
 */
function fitLegs(doc: SloydDocument, world: readonly Board[], copies: readonly Board[], plans: readonly CopyPlan[], seat: Board,
  names: ReadonlyMap<string, string>): { legs: { id: string; patch: LegPatch }[]; faults: string[] } | string {
  const units = doc.units;
  const name = (b: Board) => names.get(b.id) ?? b.name;
  const fits = new Map<string, LegTenonPlan>();
  const rows = new Map<string, HoleRow>();
  const order: Board[] = [];
  for (let i = 0; i < copies.length; i += 1) {
    for (const { leg, row } of plans[i]!.socketed) {
      if (fits.has(leg.id)) continue;
      rows.set(leg.id, row);
      const p = fitTop(copies[i]!, leg, row.diameter, units, name(leg), row.taper);
      if (typeof p === 'string') return p;
      fits.set(leg.id, p);
      order.push(leg);
    }
  }
  const mine = new Set(plans[copies.indexOf(seat)]!.socketed.map((x) => x.leg.id));
  const groupOf = (b: Board) => (b.shape !== undefined ? `shape:${b.shape}` : `part:${storageKey(doc, b.id) ?? b.id}`);
  const done = new Set<string>();
  const legs: { id: string; patch: LegPatch }[] = [];
  const faults: string[] = [];
  for (const rep of order) {
    const g = groupOf(rep);
    if (done.has(g)) continue;
    done.add(g);
    const users = world.filter((w) => groupOf(w) === g);
    const repFit = fits.get(rep.id)!;
    const userFits = new Map<string, LegTenonPlan>();
    const off: Board[] = [];
    // fu 1123: copies standing under NO seat, named apart (their remedy is to move them back under).
    const stray: Board[] = [];
    const ref = storedFit(doc, rep, repFit);
    // Each storage target's first fit: a later placement of it must store the same position (`sameStoredFit`'s key rule).
    const byKey = new Map<string, StoredFit>([[ref.key, ref]]);
    for (const u of users) {
      let p = fits.get(u.id);
      if (!p) {
        // Not under any copy of this seat: judged against the seat it stands under, with this tenon's diameter; a REAMED one
        // (fu 449) from that seat's own socket row (diameter and taper: the representative's tenon diameter is its shoulder's),
        // else from the representative's socket.
        const own = world.find((s) => s.id !== u.id && !leans(s) && legsUnder(world, s).some((x) => x.id === u.id));
        const repTenon = tenonAt({ tenons: repFit.tenons }, 'max')!;
        const socket = own && repTenon.taper !== undefined ? own.holes.find((r) => isSocketOf(own, r, u)) ?? rows.get(rep.id) : undefined;
        const q = !own ? null : socket ? fitTop(own, u, socket.diameter, units, name(u), socket.taper) : fitTop(own, u, repTenon.diameter, units, name(u));
        if (typeof q === 'string') return q;
        if (!q) { stray.push(u); continue; }
        p = q;
      }
      if (u !== rep) {
        const sf = storedFit(doc, u, p);
        const first = byKey.get(sf.key);
        if (!sameStoredFit(ref, sf) || (first && !sameStoredFit(first, sf))) { off.push(u); continue; }
        if (!first) byKey.set(sf.key, sf);
      }
      userFits.set(u.id, p);
    }
    // A stray wins over a disagreeing copy: moving it back is the first fix, and a re-press reports what remains.
    if (stray.length > 0) return legCopiesOffSeat(name(rep), [...new Set(stray.map(name))]);
    if (off.length > 0) return legCopiesDisagree([...new Set([rep, ...off].map(name))]);
    // Judged ONCE, on the representative's fit, and the sentence given to every member under THIS seat: every member's fit
    // stores the same fields (just checked, to 1e-9), and a tenon's faults read only board-local fields (its zone, the end
    // cuts, the part's features; never the pose), so each member's own fit would fault alike (Task 9 review, Minor 5).
    const f = fitFaults(rep, repFit);
    if (f.length > 0) {
      const named = users.filter((u) => mine.has(u.id));
      for (const u of named.length > 0 ? named : [rep]) faults.push(legTenonFaulted(name(u), f[0]!));
      continue;
    }
    if (users.every((u) => changesNothing(u, userFits.get(u.id)!))) continue;
    // One edit per storage target (placements of one stored part share one), the representative's first.
    const seen = new Set<string>([storageKey(doc, rep.id) ?? rep.id]);
    legs.push({ id: rep.id, patch: repFit });
    for (const u of users) {
      const k = storageKey(doc, u.id) ?? u.id;
      if (seen.has(k)) continue;
      seen.add(k);
      legs.push({ id: u.id, patch: { position: userFits.get(u.id)!.position } });
    }
  }
  // World order, every leg's sentence (one each).
  return { legs, faults };
}

/**
 * Bore leg sockets on the world part `seatId` (spec §5): the seat's new WORLD rows, written by the store through
 * `mapWorld`, or a refusal sentence. Every copy of the seat — each Shape user, or each placement of its stored part, as
 * `levelEnds` collects them — plans its OWN legs (`copyPlan`); the stored row sets they would write must agree, or the
 * action refuses naming the copies, since the rows are stored once and a socket bored from one copy lands in all.
 * Refusals, in the spec's order: a diameter at or above a leg's smaller section (`socketTooWide`); copies that disagree
 * (`socketsDisagree`); and, when no socket can be bored, the faulted ones (`socketFaulted`, or `socketTooSteep` past the
 * tilt bound; one sentence per leg). A
 * faulted socket among others is not added and the rest are bored (§5: "The others are bored"): the plan then carries
 * those sentences as `note`.
 * `holes` is the seat's own array, unchanged, when every leg already has its socket (the store pushes no entry). New
 * sockets get fresh ids; a replaced stale socket keeps its id.
 *
 * `tenonLegs` (round tenons spec §6, the checkbox): every leg that has its socket after the plan also gets its top tenon
 * fitted (`fitLegs`), as `legs` — the WORLD patches the store writes in the same `mapWorld` edit. Refused, before anything,
 * on Level the ends' refusal for a leg, or when a leg's copies (Shape users, placements) would store different tenons or
 * lengths (`legCopiesOffSeat` for copies under no seat, else `legCopiesDisagree`, `tenonText.ts`, fu 1123; naming them). A leg whose tenon would fault is named in `note` (`<leg>'s tenon: …`) and not
 * patched; its socket is still bored. Off, no leg is touched and `legs` is absent: today's plan.
 *
 * `follow` (fu 436 + 448): the leg follow's plan, `followPlan` per copy (world leg id → the row id it had BEFORE the edit, every
 * copy's legs); `tenonLegs` then re-fits the followed legs (the caller passes it only when each had a FITTED top before,
 * `fittedTop`). The copies must still agree; a refusal here is the follow's SKIP, never shown.
 */
export function socketPlan(doc: SloydDocument, seatId: string, diameter: number, tenonLegs = false,
  follow?: ReadonlyMap<string, string>, taper?: number):
  { holes: HoleRow[]; legs?: { id: string; patch: LegPatch }[]; note?: string } | string {
  const world = worldParts(doc);
  const seat = world.find((b) => b.id === seatId);
  if (!seat || leans(seat)) return { holes: seat?.holes ?? [] };
  const names = displayNames(doc);
  const key = storageKey(doc, seatId);
  const copies = world.filter((w) => (seat.shape !== undefined ? w.shape === seat.shape : storageKey(doc, w.id) === key));
  const plans = copies.map((c) => copyPlan(world, c, diameter, names, follow, taper));
  const wide = plans.find((p) => p.tooWide)?.tooWide;
  if (wide) return socketTooWide(names.get(wide.id) ?? wide.name);
  const own = plans[copies.indexOf(seat)]!;
  const ref = storedRows(doc, seat, own.rows);
  const off = copies.filter((c, i) => c !== seat && !sameRowSet(ref, storedRows(doc, c, plans[i]!.rows), seat));
  if (off.length > 0) return socketsDisagree([...new Set([seat, ...off].map((c) => names.get(c.id) ?? c.name))]);
  const fitted = tenonLegs ? fitLegs(doc, world, copies, plans, seat, names) : null;
  if (typeof fitted === 'string') return fitted;
  // Every faulted leg is named, one sentence each, in world order: the sockets', then the tenons'.
  const sentences = [...own.faults, ...(fitted?.faults ?? [])];
  const note = sentences.length > 0 ? sentences.join(' ') : undefined;
  const legs = fitted ? { legs: fitted.legs } : {};
  if (own.bored.length === 0) {
    if (!fitted || fitted.legs.length === 0) return note ?? { holes: seat.holes, ...legs };
    return note ? { holes: seat.holes, ...legs, note } : { holes: seat.holes, ...legs };
  }
  const holes = own.rows.map((r) => (r.id.startsWith('__socket') ? { ...r, id: nextId() } : r));
  return note ? { holes, ...legs, note } : { holes, ...legs };
}

/**
 * fu 1125 (linked-height spec D1): the refusal of a typed move of world parts `ids` to `position`, or null. The leg follow re-fits
 * a seated leg whose top is FITTED (`fittedTop`, Tenon the legs' own) with `fitTop`, which slides it along its axis back to the
 * seat and re-levels its ends; on a LINKED leg those ends are on the Shape another copy uses, which did not move, so the follow
 * refuses and the moved leg is left stale. So a target whose position changes, whose Shape has another user (by
 * `storageKey`, as `turnRefusal`: placements of one definition are not "another"), and which sits in a level seat's socket
 * (paired BEFORE the move) with a fitted top whose re-fit at the new place its copies would not store alike refuses, naming the
 * first such target and its copies. Read by `updateBoards` and the Position fields. A re-fit that is no plan is not refused here
 * (the follow skips it, as for an unlinked leg). Since fu 1126 the TYPED form of `movesRefusal` (every id → `position`), the one decider.
 */
export function heightRefusal(doc: SloydDocument, ids: readonly string[], position: readonly number[] | undefined): string | null {
  if (position === undefined) return null;
  return movesRefusal(doc, new Map(ids.map((id) => [id, position] as const)));
}

/**
 * fu 1126 (linked-moves spec D1, amended at build): fu 1125's `heightRefusal` over any set of moved world parts (`moves`: a world
 * part id → its new pre-lean world position), judged as the leg follow judges it. A moved part with a Shape is judged when it sat,
 * by the BEFORE pairing, in a seat's socket with a fitted top AND still stands under that seat once every move is made (the
 * follow's `followPlan` reads `legsUnder` after the edit; one moved off the seat is skipped, linked or not). Its re-fit there
 * (`fitTop` against the seat at ITS new place) is compared, as `fitLegs` compares, with every other user of the Shape re-fitted
 * where it will stand (`copyFit`): any copy that would store a different fit (`storedFit`, `sameStoredFit`), or has none (under
 * no seat, `fitLegs`' stray), refuses, naming the first such part and its copies (`fittedMoveLinked`). A linked pair moved
 * together re-fits alike and is followed. Pinned against the follow itself by `store.linkedMovesMatrix.test.ts`. Read by
 * `updateBoards` and the Position fields (through `heightRefusal`), and by the store's `translateBoards` and `applyDeltas`
 * (the Move tool, a group move, Align and spacing) outside a gesture.
 */
export function movesRefusal(doc: SloydDocument, moves: ReadonlyMap<string, readonly number[]>): string | null {
  if (moves.size === 0) return null;
  const world = worldParts(doc);
  const key = (x: Board) => storageKey(doc, x.id) ?? x.id;
  const at = (x: Board): Board => { const p = moves.get(x.id); return p ? { ...x, position: [p[0]!, p[1]!, p[2]!] } : x; };
  const after = world.map(at);
  const under = new Map<string, Set<string>>();
  /** The legs standing under `seat` once every move is made (the follow's `followPlan` reads `legsUnder` after the edit). */
  const underAfter = (seat: Board) => {
    let u = under.get(seat.id);
    if (!u) { u = new Set(legsUnder(after, at(seat)).map((l) => l.id)); under.set(seat.id, u); }
    return u;
  };
  /** Moved part `x`'s re-fit at its new place by its BEFORE pairing (a level seat's socket, a fitted top) while it still stands
   *  under that seat, with the row, or null (the follow skips it). */
  const refit = (x: Board): { plan: LegTenonPlan; row: HoleRow } | null => {
    for (const seat of world) {
      if (seat.id === x.id) continue;
      const row = seat.holes.find((r) => isSocketOf(seat, r, x));
      if (!row || !fittedTop(seat, x, row.diameter, doc.units, row.taper)) continue;
      if (!underAfter(seat).has(x.id)) return null;
      const p = fitTop(at(seat), at(x), row.diameter, doc.units, x.name, row.taper);
      return typeof p === 'string' ? null : { plan: p, row };
    }
    return null;
  };
  /** A copy's re-fit as `fitLegs` judges a Shape user: against the seat it stands under at its new place (no pairing needed;
   *  `legsUnder` lists none under a leaning part), at `row`'s diameter and taper. Null when it stands under no seat (`fitLegs`'
   *  stray) or the fit is no plan. Not modelled (fu 1126 residue): `fitLegs` reads a REAMED copy's own row when it stands under
   *  ANOTHER seat whose socket differs; unreachable with one seat. */
  const copyFit = (u: Board, row: HoleRow): LegTenonPlan | null => {
    const own = after.find((s) => s.id !== u.id && underAfter(s).has(u.id));
    if (!own) return null;
    const p = fitTop(own, at(u), row.diameter, doc.units, u.name, row.taper);
    return typeof p === 'string' ? null : p;
  };
  for (const id of moves.keys()) {
    const b = world.find((x) => x.id === id);
    if (!b || !b.shape) continue;
    const copies = world.filter((x) => x.shape === b.shape && key(x) !== key(b));
    const fit = refit(b);
    if (fit === null) continue;
    const mine = storedFit(doc, b, fit.plan);
    if (copies.every((u) => { const q = copyFit(u, fit.row); return q !== null && sameStoredFit(mine, storedFit(doc, u, q)); })) continue;
    const names = displayNames(doc);
    const nameOf = (x: Board) => names.get(x.id) ?? x.name;
    return fittedMoveLinked(nameOf(b), [...new Set(copies.map(nameOf))]);
  }
  return null;
}

/** fu 1126: the world parts an edit placed anew (`after` against `before`), each with its new world position: `movesRefusal`'s
 *  `moves`. Read by the store's `translateBoards` and `applyDeltas`, and by `stretchPlan` (fu 1126 residue). */
export function placedMoves(before: SloydDocument, after: SloydDocument): Map<string, readonly number[]> {
  const was = new Map(worldParts(before).map((b) => [b.id, b.position]));
  const out = new Map<string, readonly number[]>();
  for (const b of worldParts(after)) {
    const p = was.get(b.id);
    if (p && b.position.some((v, i) => v !== p[i])) out.set(b.id, b.position);
  }
  return out;
}
