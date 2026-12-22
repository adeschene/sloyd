import type { Board, FlatDocument, HoleRow, RoundTenon } from './types';
import { holeFaults } from './holeFaults';
import type { V3 } from './angleCuts';
import { depthAt } from './angleCuts';
import { clipConvex, type BodyFace } from './bodies';
import { builtTenons, endCutOf, hasRoundPin, isOblique, roundPinFaults, roundPinHole, sameTenon, shoulderAt, shoulderSides, slopedShoulder, tenonAt, tenonSlope } from './roundTenons';
import { socketPinFaults, socketPinHole } from './socketPins';
import { hasSocketPin, type Hole } from './holes';
import { boreAlongAxis, boreEnds, partAxis } from './legSockets';
import { toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { camRowIds } from './camBolt';
import { cross, dot, scale, sub } from './vec';
import { EPS } from './tolerance';

/**
 * The tenon JOINT (round tenons spec §5, invs 38, 39): which round tenons sit in which bores, structurally, in the WORLD
 * (`worldParts` entries, so the two parts may sit in different assemblies or under mirrors). The design checks read it:
 * a seated tenon's round wood is not measured against its socket's part (overlap), and a seated tenon holds and grounds
 * both parts (held clause (d), `groundedSet`).
 *
 * The FIRST exception to "holes are ignored by every check" (inv 38; the second is the dowel joint, `dowelJoints.ts`): a
 * part's bodies stay hole-free (inv 50), so a bore never decides an overlap, a contact, the footprint or the weight —
 * except that a single bore a seated tenon fills (`seatedIn`) makes that tenon a joint. Nothing else about a hole reaches
 * the checks.
 *
 * Comparisons at 1e-9 (the axis, the diameter: `boreAlongAxis`) and at `TOUCH` (how far the tenon enters, how far its tip
 * may stand past a blind bottom: the checks' own contact tolerance).
 */

export interface TenonJoint {
  /** The part with the tenon (board index). */
  a: number;
  /** The part with the bore. */
  b: number;
  tenon: string;
  row: string;
}

const neg = (p: readonly number[]): V3 => [0 - p[0]!, 0 - p[1]!, 0 - p[2]!];

/** The world point on `b`'s axis (the section's centre) at local length `l`. */
const onAxis = (b: Board, l: number): V3 => toWorld(b, { length: l, width: b.width / 2, thickness: b.thickness / 2 });

/** The tenon's outward direction in the world: from its shoulder toward its tip (unit). */
function outward(b: Board, t: RoundTenon): V3 {
  const { u } = partAxis(b);
  return t.end === 'max' ? u : neg(u);
}

/**
 * The local length of the tip's FURTHEST point along the axis (spec §5.1 (4)): the length coordinate IS the axial one, so
 * this is exact. A square end: the end face itself. A mitered tip (the end's one miter, §3.3): its depth is linear in the
 * station along the miter's `along`, so over the tenon's disc it is least at the disc's edge, `r` either side of the
 * centre — the centre's depth less r·tan φ, φ the angle between the miter's normal and the axis — never below the end (a
 * miter that reaches depth 0 inside the disc leaves that part of the tip square). A compound miter's least depth is the
 * centre's less r·hypot(k, rise), k its along slope (square-set legs spec §4).
 */
export function tipFarthest(b: Board, t: RoundTenon): number {
  const c = endCutOf(b, t.end);
  let d = 0;
  if (c && c !== 'other' && c.across) {
    // A compound miter (square-set legs spec §4): the full depth is affine over the disc, gradient (k, rise) in the
    // section's (along, through) plane, so its least value is the centre's less r·|gradient| — never the least of ±r
    // probes along each axis, which reports a shallower minimum and seats a tip that passes a blind bottom.
    const [[s1, q1], [s2, q2]] = c.points;
    const k = (q2 - q1) / (s2 - s1);
    const centre = depthAt(c, b[c.along] / 2);
    d = Math.max(0, centre - (t.diameter / 2) * Math.hypot(k, c.across.rise));
  } else if (c && c !== 'other') {
    const mid = b[c.along] / 2;
    const r = t.diameter / 2;
    d = Math.max(0, Math.min(depthAt(c, mid - r), depthAt(c, mid + r)));
  }
  return t.end === 'max' ? b.length - d : d;
}

/**
 * Whether tenon `t` of world part `a` is SEATED in single bore `row` of world part `b` (spec §5.1), all in the world:
 * 1. `t` builds (fault-free, `builtTenons`): a faulted tenon cuts no wood, so it fills no bore;
 * 2. the row is a single bore (`count` 1);
 * 3. matching: the bore's diameter is the tenon's, to 1e-9;
 * 4. coaxial: the bore lies along `a`'s axis (`boreAlongAxis(b, row, partAxis(a))`), through or blind, from any face;
 * 5. it ENTERS the bore: along the tenon's outward direction, the tenon (shoulder to the tip's furthest point) and the bore
 *    (mouth to far centre) share more than `TOUCH`. A tenon short of the mouth is in no socket, however its line runs
 *    (spec §5.1's "seated in"; builder's call: without it a collinear bore further along the line would seat it);
 * 6. inside, for a BLIND bore: no point of the tip passes the bottom's plane by more than `TOUCH` — the tip's furthest
 *    point (`tipFarthest`: the centre advanced by r·tan φ on a mitered tip, by r·hypot(k, rise) of depth on a compound
 *    one), never the centre alone. A through bore takes
 *    any tenon. A blind bore that opens AWAY from the tenon never passes 5 and 6 together (its bottom is the bore's near
 *    end: entering by more than TOUCH puts the tip that far past it), so no separate direction test is needed;
 * 3a. a REAMED joint (fu 449, tapered sockets spec §6) instead: both halves tapered at one angle (1e-9; a straight half and a
 *    tapered one never), the socket opening toward the shoulder, the shoulder outside the mouth (`TOUCH`), and the tenon's
 *    diameter where the axis crosses the mouth within `SEAT_TOL` of the socket's `diameter` (checked after 5);
 * 7. the bore is FAULT-FREE (`holeFaults`, code review R10, the user's ruling 2026-11-24): a socket whose fault was kept after a
 *    later edit (inv 50) holds nothing, as a faulted mortise holds nothing (`seatedInMortise`). Asked LAST, so it runs only
 *    for a bore every geometric condition already seats.
 */
/** Inches: how far a reamed tenon's diameter at the socket's mouth may miss the socket's and still seat (fu 449, tapered sockets
 *  spec §6: a shop fit, the reamer's and the cutter's own slop; covers Bore leg sockets' 1/64" shoulder rounding). */
const SEAT_TOL = 1 / 64;

export function seatedIn(a: Board, t: RoundTenon, b: Board, row: HoleRow): boolean {
  if (a === b || a.id === b.id || row.count !== 1 || row.head !== undefined) return false; // a headed bore is not a tenon's seat
  if (camRowIds(b).has(row.id)) return false; // nor is the bolt (or cam) of a recognised cam pair (cam-and-bolt §6.4)
  // Fu 449 (tapered sockets spec §6): a reamed joint is both halves or neither, at one angle; a straight pair matches exactly.
  const tapered = t.taper !== undefined || row.taper !== undefined;
  // (A valid taper is > 0, so a straight half, read as 0, never matches a tapered one.)
  if (tapered && Math.abs((t.taper ?? 0) - (row.taper ?? 0)) > EPS) return false;
  if (!tapered && Math.abs(row.diameter - t.diameter) > EPS) return false;
  if (!builtTenons(a).some((x) => x === t || (x.id === t.id && sameTenon(x, t)))) return false;
  if (!boreAlongAxis(b, row, partAxis(a))) return false;
  const out = outward(a, t);
  const shoulder = onAxis(a, shoulderAt(a, t));
  const along = (p: readonly number[]) => dot(sub(p, shoulder), out);
  const tip = along(onAxis(a, tipFarthest(a, t)));
  const [mouth, far] = boreEnds(b, row).map(along) as [number, number];
  if (Math.min(tip, Math.max(mouth, far)) - Math.max(0, Math.min(mouth, far)) <= TOUCH) return false;
  // A reamed joint (fu 449): the socket opens toward the shoulder (its cone narrows as the tenon's does), the shoulder outside
  // its mouth, and the tenon's diameter where the axis crosses the mouth within SEAT_TOL of the socket's.
  if (tapered && (mouth > far || mouth < -TOUCH || Math.abs(t.diameter - 2 * tenonSlope(t) * mouth - row.diameter) > SEAT_TOL)) return false;
  if (row.depth !== 'through' && tip > far + TOUCH) return false;
  return holeFaults(b, row).length === 0;
}

/**
 * `leg`'s TOP tenon (its length's `max` end, the end Level the ends and Bore leg sockets treat as the top) when it is
 * seated in none of `seat`'s bores (`seatedIn`), or null: no top tenon, or seated. The seat's Holes section notes it
 * (round tenons spec §6.4, `tenonStale`) for a leg found under the seat (`legsUnder`). A faulted tenon builds nothing, so
 * it is never seated: it is noted too.
 */
export function staleTenonOf(seat: Board, leg: Board): RoundTenon | null {
  const t = tenonAt(leg, 'max');
  if (!t) return null;
  return seat.holes.some((r) => seatedIn(leg, t, seat, r)) ? null : t;
}

/**
 * Every seated tenon in `doc` (spec §5.1), in one pass in world order: each part's fault-free tenons (`builtTenons`), each
 * matched against every OTHER part's single bores in world order, row order within a part; the first match wins (one
 * joint per tenon). Board indices into `doc.boards`. Empty for a document with no tenon.
 */
export function tenonJoints(doc: FlatDocument): TenonJoint[] {
  const out: TenonJoint[] = [];
  doc.boards.forEach((a, i) => {
    for (const t of builtTenons(a)) {
      find: for (let j = 0; j < doc.boards.length; j += 1) {
        if (j === i) continue;
        const b = doc.boards[j]!;
        for (const row of b.holes) {
          if (seatedIn(a, t, b, row)) {
            out.push({ a: i, b: j, tenon: t.id, row: row.id });
            break find;
          }
        }
      }
    }
  });
  return out;
}

/**
 * `b`'s world bodies (`worldBodyFaces`) clipped to tenon `t`'s shoulder's kept half-space — the side toward the part's
 * interior. Exactly the wood that is not the tenon: the zone past the shoulder holds nothing but the tenon (any other
 * feature there is a `meets-feature` fault, and a faulted tenon is never seated). The shoulder is square to the axis
 * (spec §3.1), so its world plane is normal to the world axis through the shoulder's centre; a SLOPED one (fu 478) is its own plane. A body clipped away entirely
 * (fewer than 4 faces left) is dropped.
 */
export function withoutTenon(faces: BodyFace[][], b: Board, t: RoundTenon): BodyFace[][] {
  const out = outward(b, t);
  const s = onAxis(b, shoulderAt(b, t));
  if (slopedShoulder(t)) {
    // Fu 478 (F2): the sloped plane itself, its local normal carried to the world through the part's placement.
    const { n } = shoulderSides(b, t).stock;
    const at = { length: shoulderAt(b, t), width: b.width / 2, thickness: b.thickness / 2 };
    const nw = sub(toWorld(b, { length: at.length + n[0], width: at.width + n[1], thickness: at.thickness + n[2] }), s);
    const slope = { n: nw as V3, d: 0 - dot(nw, s) };
    return faces.map((body) => clipConvex(body, slope)).filter((body) => body.length >= 4);
  }
  // Kept: (s − x)·out ≥ 0, i.e. (−out)·x + s·out ≥ 0 (clipConvex keeps n·x + d ≥ 0).
  const h = { n: neg(out), d: dot(s, out) };
  return faces.map((body) => clipConvex(body, h)).filter((body) => body.length >= 4);
}

/**
 * Whether tenon `t` of `a`, not seated in `b`, runs where one of `b`'s single bores is (spec §5.2's hint): a bore on its
 * axis (any diameter) that it enters by more than `TOUCH`, or one of its diameter (a reamed one: of its angle, fu 449) on another line whose axis segment
 * comes within the two radii of the tenon's (the two cylinders can meet). A bore elsewhere in `b` is not "there".
 */
export function tenonMeetsBore(a: Board, t: RoundTenon, b: Board): boolean {
  const ax = partAxis(a);
  const out = outward(a, t);
  const shoulder = onAxis(a, shoulderAt(a, t));
  const tipPoint = onAxis(a, tipFarthest(a, t));
  const along = (p: readonly number[]) => dot(sub(p, shoulder), out);
  const tip = along(tipPoint);
  return b.holes.some((row) => {
    if (row.count !== 1) return false;
    const [m, f] = boreEnds(b, row);
    if (boreAlongAxis(b, row, ax)) {
      const [sm, sf] = [along(m), along(f)];
      return Math.min(tip, Math.max(sm, sf)) - Math.max(0, Math.min(sm, sf)) > TOUCH;
    }
    // A reamed pair (fu 449, spec §6) never shares a diameter (the socket's is its mouth's, the tenon's its shoulder's): it
    // matches by ONE angle, as `seatedIn` does; a straight pair by diameter, as before.
    const tapered = t.taper !== undefined || row.taper !== undefined;
    const mate = tapered ? Math.abs((t.taper ?? 0) - (row.taper ?? 0)) <= EPS : Math.abs(row.diameter - t.diameter) <= EPS;
    return mate && segmentDistance(shoulder, tipPoint, m, f) < (row.diameter + t.diameter) / 2;
  });
}

/** The least distance between segments [p0, p1] and [q0, q1] (closest points, clamped; Ericson §5.1.9). */
function segmentDistance(p0: V3, p1: V3, q0: V3, q1: V3): number {
  const d1 = sub(p1, p0);
  const d2 = sub(q1, q0);
  const r = sub(p0, q0);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  let s = 0;
  let u = 0;
  if (a <= EPS && e <= EPS) return Math.hypot(...r);
  if (a <= EPS) u = clamp(f / e);
  else {
    const c = dot(d1, r);
    if (e <= EPS) s = clamp(-c / a);
    else {
      const bb = dot(d1, d2);
      const den = a * e - bb * bb;
      s = den > EPS ? clamp((bb * f - c * e) / den) : 0;
      u = (bb * s + f) / e;
      if (u < 0) { u = 0; s = clamp(-c / a); } else if (u > 1) { u = 1; s = clamp((bb - c) / a); }
    }
  }
  const cp = [p0[0] + d1[0] * s - q0[0] - d2[0] * u, p0[1] + d1[1] * s - q0[1] - d2[1] * u, p0[2] + d1[2] * s - q0[2] - d2[2] * u];
  return Math.hypot(cp[0]!, cp[1]!, cp[2]!);
}

/*
 * ---- The pin through a round tenon (fu 1099 (d), round pins spec R4) ----
 */

/** The most draw a drawbored round tenon takes: the rect joint's 1/8" (drawbore pins spec D3). Inches. */
export const MAX_DRAW = 1 / 8;
/** The pin axes may part ACROSS the draw by float drift only (the rect `COAXIAL`). Inches. */
const COAXIAL = 1e-6;

/** A seated round joint's pin state (spec R4): `pinned` (no draw), `drawbored` with its world `draw`, `misaligned`, or `half`. */
export type RoundPin = { state: 'pinned' } | { state: 'drawbored'; draw: number } | { state: 'misaligned' } | { state: 'half' };

/** A local bore's world direction (unit): the world image of its bit. */
function worldBit(b: Board, h: Hole): V3 {
  const at = (p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const d = sub(at([h.centre[0] + h.bit[0], h.centre[1] + h.bit[1], h.centre[2] + h.bit[2]]), at(h.centre));
  const l = Math.hypot(d[0]!, d[1]!, d[2]!);
  return [d[0]! / l, d[1]! / l, d[2]! / l];
}

/**
 * THE round pin recogniser (spec R4) for tenon `t` of world part `a` in socket `row` of world part `b`: null unless the tenon is
 * SEATED there (`seatedIn`, unchanged) and at least one half stores a pin. `half` when only one does. Otherwise, in the WORLD: both
 * pin deciders clean (`roundPinFaults`, `socketPinFaults`), the diameters equal (1e-9), the bores PARALLEL (1e-9) and their axes
 * meeting but for the draw (across it within `COAXIAL`), else `misaligned`. The DRAW is the distance along the tenon's outward
 * axis from the socket's pin axis to the tenon's, positive toward the shoulder (derived, never stored): `pinned` within 1e-9;
 * `drawbored` for `0 < draw ≤ 1/8"` on a STRAIGHT tenon (a reamed tenon seats on its cone: a draw would only split the socket);
 * anything else `misaligned`. A pin adds no holding (inv 39 unchanged), and nothing here is a tenon or hole fault (spec R11).
 */
export function roundPin(a: Board, t: RoundTenon, b: Board, row: HoleRow): RoundPin | null {
  const tp = hasRoundPin(t), sp = hasSocketPin(row);
  if (!tp && !sp) return null;
  if (!seatedIn(a, t, b, row)) return null;
  if (!tp || !sp) return { state: 'half' };
  const th = roundPinHole(a, t), sh = socketPinHole(b, row);
  if (!th || !sh || roundPinFaults(a, t).length > 0 || socketPinFaults(b, row).length > 0) return { state: 'misaligned' };
  if (Math.abs(th.radius - sh.radius) > EPS / 2) return { state: 'misaligned' };
  const td = worldBit(a, th), sd = worldBit(b, sh);
  const c = cross(td, sd);
  if (Math.hypot(c[0]!, c[1]!, c[2]!) > EPS) return { state: 'misaligned' };
  // Between the bore LINES (fu 1106, staked pins spec K4): the offset from the tenon's line to the socket's, square to the
  // (parallel) bores; along the outward axis, made square to the bores, it is the draw; across it, it must vanish. A square pin's
  // bores are square to the axis, so this is the offset between the mouth centres exactly as before.
  const out0 = outward(a, t);
  const tc = toWorld(a, { length: th.centre[0], width: th.centre[1], thickness: th.centre[2] });
  const sc = toWorld(b, { length: sh.centre[0], width: sh.centre[1], thickness: sh.centre[2] });
  const v0 = sub(sc, tc);
  const v = sub(v0, scale(td, dot(v0, td)));
  const o = sub(out0, scale(td, dot(out0, td)));
  const ol = Math.hypot(o[0]!, o[1]!, o[2]!);
  const out = scale(o, 1 / ol);
  const draw = dot(v, out);
  const across = cross(out, td);
  if (Math.abs(dot(v, across)) > COAXIAL) return { state: 'misaligned' };
  if (Math.abs(draw) <= EPS) return { state: 'pinned' };
  // An OBLIQUE joint takes no draw (K8): aligned or misaligned.
  if (isOblique(t)) return { state: 'misaligned' };
  if (t.taper === undefined && draw > EPS && draw <= MAX_DRAW + EPS) return { state: 'drawbored', draw };
  return { state: 'misaligned' };
}
