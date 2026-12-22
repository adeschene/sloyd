import { materialKind, type BandType, type Board, type Dimension, type FlatDocument, type Mortise, type RectTenon, type Region, type RoundTenon, type SloydDocument } from './types';
import { storedGroup, worldParts, type Container } from './tree';
import type { V3 } from './angleCuts';
import { clipConvex, type BodyFace } from './bodies';
import { builtRectTenons, hasHaunch, hasTenonPin, isTail, rectTenonCorners, sameRectTenon, sectionOf, shoulderPlane, tenonPinAxis, tenonPinFaults } from './rectTenons';
import { fromOtherFace, hasMortisePin, hasStep, isFlared, isThrough, mortiseDepth, mortiseFaults, mortiseFrame, mortiseGroove, mortisePinAxis, mortisePinFaults, mortisesOf, roundEnded, stepCentre } from './mortises';
import { fromWorld, toWorld } from './snapPoints';
import { DIMENSION_ORDER } from './geometry';
import type { Hole } from './holes';
import { TOUCH } from './checkTolerances';
import { tenonJoints } from './tenonJoints';
import { add, cross, dot, scale, sub } from './vec';
import { foldKerf, kerfTheta } from './roundTenons';
import { EPS } from './tolerance';

/**
 * The MORTISE-AND-TENON joint (apron tenons spec §5.1, invs 38, 39): which rectangular tenons sit in which mortises,
 * structurally, in the WORLD (`worldParts` entries, the lean composed, inv 57 R1). The design checks read it beside the
 * round tenon's joint (`tenonJoints.ts`) and the dowel joint (`dowelJoints.ts`): a seated rect tenon's wood is not measured
 * against its mortise's part (overlap, `withoutRectTenon`), and ONE seated tenon joins its two parts (held clause (d) and
 * `groundedSet`'s `joint`), since a rectangular tenon resists turning, which one dowel does not.
 *
 * The THIRD exception to "holes are ignored by every check" (inv 38): a part's bodies stay mortise-free (inv 50's rule for
 * hole-like features), so a mortise never decides an overlap, a contact, the footprint or the weight — except that a mortise
 * a seated tenon fills makes that tenon a joint.
 *
 * Every world point and direction comes from `toWorld` (points, and differences of points for directions and planes), never
 * a hand-transformed normal: `toWorld` composes the lean (an affine map), so a plane through three mapped points is the
 * mapped plane. Comparisons at 1e-9 (directions, sizes) and at `TOUCH` (the centre line, the shoulder on the face, the
 * length against the depth: the checks' own contact tolerance).
 */

export interface MortiseJoint {
  /** The part with the tenon (board index). */
  tenonPart: number;
  tenon: string;
  /** The part with the mortise. */
  mortisePart: number;
  mortise: string;
}

/** Which face of a mortise a seated tenon enters by (fu 1131): the `mouth` it is stored from, or a through one's `exit`. */
export type SeatSide = 'mouth' | 'exit';

type P = readonly number[];
const norm = (a: P) => Math.hypot(a[0]!, a[1]!, a[2]!);
const unit = (a: P): V3 => { const l = norm(a); return [a[0]! / l, a[1]! / l, a[2]! / l]; };
/** Unit vectors parallel (either sense), to 1e-9. */
const parallel = (a: P, b: P) => norm(cross(a, b)) <= EPS;

/** A board-local point `[length, width, thickness]` in the world. */
const world = (b: Board, p: P) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
/** A board-local direction `v` at local point `p`, in the world, unit. */
const worldDir = (b: Board, p: P, v: P): V3 => unit(sub(world(b, add(p, v)), world(b, p)));
/** The unit normal of the world plane through three board-local points (sense unspecified). */
const planeNormal = (b: Board, p0: P, p1: P, p3: P): V3 => {
  const w0 = world(b, p0);
  return unit(cross(sub(world(b, p1), w0), sub(world(b, p3), w0)));
};

/**
 * What keeps tenon `t` of world part `a` from sitting in a mortise on a GROOVE's floor (panel grooves spec G10, fu 759), or null (also for a mortise in no
 * groove): `short`, the tenon is no longer than the groove is deep, so it never reaches the mortise; `narrow`, the shoulder does not stand on the face on
 * both sides of the groove (a dado as wide as the rail, a rabbet), so it has air behind it. Read at the mouth only.
 */
export function grooveSeatFault(a: Board, t: RectTenon, b: Board, m: Mortise): 'short' | 'narrow' | null {
  const g = mortiseGroove(b, m);
  if (!g) return null;
  if (t.length <= g.depth + TOUCH) return 'short';
  return standsBeside(a, t, b, m.face, g.region) ? null : 'narrow';
}

/** Whether the end `t` of world part `a` is cut on stands on both sides of a groove (`region`, in `face` of `b`): past both of its walls, each inside the
 *  stock (panel grooves spec G7, G10). Read by the seat and by the planners that look for the face under a shoulder. */
export function standsBeside(a: Board, t: RectTenon, b: Board, face: Dimension, region: Region): boolean {
  const sh = rectTenonCorners(a, t);
  if (sh.length < 4) return false;
  const x = (sh[0]![0] + sh[1]![0] + sh[2]![0] + sh[3]![0]) / 4;
  const end = [[0, 0], [a.width, 0], [0, a.thickness], [a.width, a.thickness]].map(([w, th]) => fromWorld(b, world(a, [x, w!, th!])));
  return DIMENSION_ORDER.some((d) => {
    const [lo, hi] = region[d];
    if (d === face || lo <= EPS || hi >= b[d] - EPS) return false;
    const at = end.map((p) => p[d]);
    return Math.min(...at) < lo - TOUCH && Math.max(...at) > hi + TOUCH;
  });
}

/**
 * Where rect tenon `t` of world part `a` is SEATED in mortise `m` of world part `b` (spec §5.1), all in the world, or null: at its
 * `mouth`, or at its `exit`, the far face of a THROUGH mortise (fu 1131: one hole takes a tenon from either side; the shoulder on the
 * exit's plane, everything else as at the mouth). A step is cut from the mouth, so neither a stepped mortise nor a haunched tenon seats
 * at the exit. THE decider of the side: no reader tests a direction itself. The conditions:
 * 1. both are built and unfaulted: `t` among `builtRectTenons(a)`; `m` with no fault at all (`mortiseFaults`, judged with
 *    the document's `bandTypes` when given, so a banded part is not wrongly unseated; without them any band faults, the
 *    conservative rule) — a faulted mortise holds nothing;
 * 2. the tenon's axis runs ALONG the mortise's axis — parallel to 1e-9 AND the same sense (the tenon's outward direction
 *    into the mortise; the opposite sense is the exit, a through mortise's only);
 * 3. the sections' edges are parallel and the sizes equal, each to 1e-9: the tenon's width edge along one mortise edge and
 *    its thickness edge along the other, with the matching sizes (`width = long`, `thickness = short`, or the turned pairing
 *    when the edges lie that way: geometrically the same rectangle);
 * 4. the tenon's centre line is the mortise's axis, within `TOUCH` (the shoulder's section centre from the axis line);
 * 5. the shoulder plane IS the mortise's face plane: the normals parallel (1e-9), the shoulder's section centre within
 *    `TOUCH` of the face plane;
 * 7. the haunch, BOTH or NEITHER (through-tenons spec §5): a haunched tenon seats only in a stepped mortise and a stepped mortise
 *    only a haunched tenon, and then only with the pairing `width ↔ long` (the turned pairing never seats a haunched pair), the
 *    strip on the step's WORLD side of the axis (its world centre and the step's `stepCentre` on one side of the mortise's
 *    centre plane along `long`), the strip's world width `haunchLong` to 1e-9, and `haunchLength ≤ haunchDepth + TOUCH`;
 * 8. at the mouth, in a groove (fu 759): `grooveSeatFault` finds nothing;
 * 6. `length ≤ depth + TOUCH` (both along the one axis: the tenon's every length line runs `length`, the mortise's every
 *    corner line `depth`) — for a BLIND mortise only: a THROUGH mortise has no length condition (through-tenons spec §5), a
 *    flush, proud or short tenon being engaged over its length either way (`throughRelation` says which).
 */
export function seatSide(a: Board, t: RectTenon, b: Board, m: Mortise, bandTypes?: readonly BandType[]): SeatSide | null {
  if (a === b || a.id === b.id) return null;
  // A Domino mortise seats no cut tenon (it is a loose tenon's, inv 71). Round ends, both or neither (fu 926, inv 67): a round
  // tenon seats only in a round-ended mortise and a square one only in a square one.
  if (m.domino !== undefined) return null;
  if ((t.ends === 'round') !== roundEnded(m)) return null;
  // A sliding dovetail's tail seats only in its socket (`slidingJoints.ts`), never in a mortise.
  if (isTail(t)) return null;
  if (!builtRectTenons(a).some((x) => x === t || (x.id === t.id && sameRectTenon(x, t)))) return null;
  if (!isThrough(m) && t.length > mortiseDepth(b, m) + TOUCH) return null;
  if (mortiseFaults(b, m, bandTypes).length > 0) return null;
  const sh = rectTenonCorners(a, t);
  if (sh.length < 4) return null;
  const [s0, s1, s2, s3] = sh as [V3, V3, V3, V3];
  const c: V3 = [(s0[0] + s1[0] + s2[0] + s3[0]) / 4, (s0[1] + s1[1] + s2[1] + s3[1]) / 4, (s0[2] + s1[2] + s2[2] + s3[2]) / 4];
  const out = worldDir(a, c, [t.end === 'max' ? 1 : -1, 0, 0]);
  const fr = mortiseFrame(b, m);
  const axis = worldDir(b, fr.centre, fr.axis);
  if (!parallel(out, axis)) return null;
  const side: SeatSide = dot(out, axis) > 0 ? 'mouth' : 'exit';
  if (side === 'exit' && (!isThrough(m) || hasStep(m) || isFlared(m) || hasHaunch(t))) return null;
  if (side === 'mouth' && grooveSeatFault(a, t, b, m) !== null) return null;

  const tw = worldDir(a, c, [0, 1, 0]);
  const tt = worldDir(a, c, [0, 0, 1]);
  const long = worldDir(b, fr.centre, fr.long);
  const short = worldDir(b, fr.centre, fr.short);
  const same = (x: number, y: number) => Math.abs(x - y) <= EPS;
  const widthLong = parallel(tw, long) && parallel(tt, short) && same(t.width, m.long) && same(t.thickness, m.short);
  const matched = widthLong
    || (parallel(tw, short) && parallel(tt, long) && same(t.width, m.short) && same(t.thickness, m.long));
  if (!matched) return null;
  if (hasHaunch(t) !== hasStep(m)) return null;
  if (hasHaunch(t) && !(widthLong && haunchSeated(a, t, c, b, m, world(b, fr.centre), long))) return null;

  const cw = world(a, c);
  // The face the tenon comes from: the mouth's centre, or the exit's (the mean of its corners: the axis, slid onto the far face).
  const e = fr.bottom;
  const mc = world(b, side === 'mouth' ? fr.centre : [0, 1, 2].map((i) => (e[0][i]! + e[1][i]! + e[2][i]! + e[3][i]!) / 4));
  const d = sub(cw, mc);
  const along = dot(d, axis);
  if (norm([d[0] - along * axis[0], d[1] - along * axis[1], d[2] - along * axis[2]]) > TOUCH) return null;

  const face = planeNormal(b, fr.mouth[0], fr.mouth[1], fr.mouth[3]);
  const shoulder = planeNormal(a, s0, s1, s3);
  if (!parallel(face, shoulder)) return null;
  return Math.abs(dot(face, d)) <= TOUCH ? side : null;
}

/** Whether seated tenon `t` of `a` has its WIDTH along `m`'s long edge: a flare (flared mortises spec M8), which lies at the long ends, is then where the
 *  tenon's wedges spread. With the width across, the flare opens nothing for them. */
export function flareAtWidth(a: Board, t: RectTenon, b: Board, m: Mortise): boolean {
  const sh = rectTenonCorners(a, t);
  const fr = mortiseFrame(b, m);
  return sh.length >= 4 && parallel(worldDir(a, sh[0]!, [0, 1, 0]), worldDir(b, fr.centre, fr.long));
}

/** Whether `t` of `a` is seated in `m` of `b` at all (`seatSide`). Geometry only: which tenon HOLDS a hole two tenons enter from its
 *  two faces is `mortiseJointsOf`'s claim (fu 1131, E7). */
export function seatedInMortise(a: Board, t: RectTenon, b: Board, m: Mortise, bandTypes?: readonly BandType[]): boolean {
  return seatSide(a, t, b, m, bandTypes) !== null;
}

/**
 * Condition 7's haunch half (spec §5), for a pairing already known to be `width ↔ long`: the tenon's strip (its board-local
 * centre: the section centre `c` moved half `haunchLength` toward the tip and out to the strip's width midpoint) lies on the
 * same WORLD side of the mortise's centre as the step (`stepCentre`, taken along the world `long`), the strip's world width is
 * `haunchLong` to 1e-9, and `haunchLength ≤ haunchDepth + TOUCH`.
 */
function haunchSeated(a: Board, t: RectTenon, c: P, b: Board, m: Mortise, mc: P, long: P): boolean {
  const step = stepCentre(b, m);
  if (!step || t.haunchLength === undefined || t.haunchInset === undefined || m.haunchLong === undefined || m.haunchDepth === undefined) return false;
  if (t.haunchLength > m.haunchDepth + TOUCH) return false;
  const [w0, w1] = sectionOf(a, t).width;
  const [from, to] = t.haunchFrom === 'min' ? [w0, t.haunchInset] : [w1, a.width - t.haunchInset];
  const tip = t.end === 'max' ? 1 : -1;
  const mid: V3 = [c[0]! + (tip * t.haunchLength) / 2, (from + to) / 2, c[2]!];
  const side = dot(sub(world(a, mid), mc), long) * dot(sub(world(b, step), mc), long);
  if (!(side > 0)) return false;
  const edge = (w: number) => world(a, [mid[0], w, mid[2]]);
  return Math.abs(norm(sub(edge(from), edge(to))) - m.haunchLong) <= EPS;
}

/**
 * Every seated rect tenon in `doc` (spec §5.1), in one pass in world order: each part's built tenons (`builtRectTenons`),
 * each matched against every OTHER part's mortises in world order, stored order within a part; the first match wins, one
 * joint per tenon (as `tenonJoints`) and one per mortise (a mortise already taken seats no second tenon). Every MOUTH seat is claimed
 * first; an exit seat (fu 1131) takes only a tenon and a mortise no mouth seat did, so it never displaces one. The mortises are
 * judged with the document's band types. Board indices into `doc.boards`. Empty for a document with no built rect tenon or
 * no mortise (one scan each).
 */
export function mortiseJoints(doc: FlatDocument): MortiseJoint[] {
  return mortiseJointsOf(doc.boards, doc.bandTypes);
}

/** `mortiseJoints` over the world parts and band types alone (the Plans sheet has no document, only its parts). */
export function mortiseJointsOf(boards: readonly Board[], bandTypes?: readonly BandType[]): MortiseJoint[] {
  const out: MortiseJoint[] = [];
  if (!boards.some((b) => b.mortises !== undefined && b.mortises.length > 0)) return out;
  const taken = new Set<string>();
  // Each tenon's exit seats, found in the one pass (a second would judge every mortise again), claimed after every mouth's.
  const exits: { joint: MortiseJoint; key: string }[][] = [];
  boards.forEach((a, i) => {
    for (const t of builtRectTenons(a)) {
      const late: { joint: MortiseJoint; key: string }[] = [];
      let held = false;
      find: for (let j = 0; j < boards.length; j += 1) {
        if (j === i) continue;
        const b = boards[j]!;
        for (const m of mortisesOf(b)) {
          const key = `${j}\u0000${m.id}`;
          if (taken.has(key)) continue;
          const side = seatSide(a, t, b, m, bandTypes);
          if (side === null) continue;
          const joint = { tenonPart: i, tenon: t.id, mortisePart: j, mortise: m.id };
          if (side === 'exit') { late.push({ joint, key }); continue; }
          out.push(joint);
          taken.add(key);
          held = true;
          break find;
        }
      }
      if (!held && late.length > 0) exits.push(late);
    }
  });
  if (exits.length === 0) return out;
  for (const late of exits) {
    const free = late.find((x) => !taken.has(x.key));
    if (!free) continue;
    out.push(free.joint);
    taken.add(free.key);
  }
  // World order again, as every reader has it: an exit seat stands where its tenon does.
  const at = (j: MortiseJoint) => builtRectTenons(boards[j.tenonPart]!).findIndex((t) => t.id === j.tenon);
  return out.sort((x, y) => x.tenonPart - y.tenonPart || at(x) - at(y));
}

/*
 * ---- The drawbore (drawbore pins spec D2, D3; fu 711) ----
 */

/** The most draw a drawbore takes (spec D3): past 1/8" the pin would split the tenon. Inches. */
const MAX_DRAW = 1 / 8;

/** A seated joint's pin state (spec D3): `drawbored` with its `draw` (`mortise.pinAt − tenon.pinAt`, the mortise's read from the tenon's shoulder, `pinAtShoulder`; derived, never stored, D2);
 *  `misaligned`, a pin on both sides that does not draw; `half`, a pin on one side only. */
export type Drawbore = { state: 'drawbored'; draw: number } | { state: 'misaligned' } | { state: 'half' };

/** The bores' axes may part by float drift only (D11): far below any bench precision, far above a world transform's ulps. Inches. */
const COAXIAL = 1e-6;

/**
 * How far tenon `t`'s bore axis (`th`, on world part `a`) lies ACROSS mortise `m`'s (`mh`, on world part `b`), in the world (D11):
 * the displacement between the two axes square to the mortise's bore, less its component along the tenon's axis (the draw's
 * direction), as a length: on a `width ↔ long` seat, the miss along the tenon's width. 0 when the bores line up but for the draw.
 */
function pinAcross(a: Board, t: RectTenon, th: Hole, b: Board, mh: Hole): number {
  const md = worldDir(b, mh.centre, mh.bit);
  const v = sub(world(a, th.centre), world(b, mh.centre));
  const along = dot(v, md);
  const perp: V3 = [v[0]! - along * md[0]!, v[1]! - along * md[1]!, v[2]! - along * md[2]!];
  const out = worldDir(a, th.centre, [t.end === 'max' ? 1 : -1, 0, 0]);
  const o = dot(perp, out);
  return norm([perp[0] - o * out[0], perp[1] - o * out[1], perp[2] - o * out[2]]);
}

/**
 * THE drawbore recogniser (spec D3, D11) for tenon `t` of world part `a` SEATED in mortise `m` of world part `b` (a `mortiseJoints` /
 * `trioMortiseTenons` pair, read off the same parts: this never re-checks the seat); null when neither carries a pin. `drawbored` iff both carry one, both pin
 * deciders are clean (`tenonPinFaults`, `mortisePinFaults`), the diameters agree to 1e-9, the two bores run PARALLEL in the world
 * (the tenon's thickness along the mortise's across dimension: the `width ↔ long` pairing; a turned seat bores them square to each
 * other, Claude's call beyond the spec), `0 < draw ≤ 1/8"` (both to 1e-9: a draw typed as 1/8" stays drawbored after the
 * subtraction rounds), and (D11) the two axes COINCIDE but for the draw: in the world, square to the bores, the tenon's axis lies
 * nowhere ACROSS the mortise's (`pinAcross` ≤ `COAXIAL`: what the two `pinOffset`s must agree on). Along the tenon's axis the
 * draw is the stored one (D2), never re-measured in the world (Claude's call): the seat lets the shoulder stand up to `TOUCH` off
 * the face (`seatedInMortise` condition 5), which a world test would read as a draw error on a joint the seat accepts, and within
 * the seat it can be nothing else. The draw pulls the shoulder home: the tenon's bore sits `draw` nearer its shoulder than the
 * mortise's does to the face. Otherwise `misaligned`; a pin on one side only is `half`. A pin adds no holding (inv 39 unchanged).
 * A PAIR (two pins spec T5, fu 1063): the halves' `pinSpacing`s must agree (both absent, or within 1e-9; else `misaligned`), and the
 * axis tests read each half's pair CENTRE (`tenonPinAxis`, `mortisePinAxis`): the spacing runs along the tenon's width and the
 * mortise's long span, parallel on a `width ↔ long` seat, and a symmetric pair about coincident centres puts both bores on both
 * axes whichever of each half's flags points which way (index 0 of one half may be index 1 of the other; never compared by index).
 * A STAGGERED pair (pin stagger spec G5, fu 1064): the halves' staggers must be the same physical bores, the tenon's `pinStagger`
 * the mortise's times σ (`pinSense`; absent = 0, to 1e-9; else `misaligned`): absent on both agrees, absent on one and present on
 * the other never does (a stored stagger is never 0). Each pair's `pinAt` is its midpoint, so the draw is the same for both bores.
 */
export function drawbore(a: Board, t: RectTenon, b: Board, m: Mortise): Drawbore | null {
  const tp = hasTenonPin(t), mp = hasMortisePin(m);
  if (!tp && !mp) return null;
  if (!tp || !mp) return { state: 'half' };
  const th = tenonPinAxis(a, t), mh = mortisePinAxis(b, m);
  if (!th || !mh || tenonPinFaults(a, t).length > 0 || mortisePinFaults(b, m).length > 0) return { state: 'misaligned' };
  if (Math.abs((t.pinDiameter as number) - (m.pinDiameter as number)) > EPS) return { state: 'misaligned' };
  // Two pins spec T5 (fu 1063): one pin and a pair, or two pairs spaced apart differently, never draw together.
  if (!sameSpacing(t.pinSpacing, m.pinSpacing)) return { state: 'misaligned' };
  if (!parallel(worldDir(a, th.centre, th.bit), worldDir(b, mh.centre, mh.bit))) return { state: 'misaligned' };
  // Pin stagger spec G5 (fu 1064): the two staggers are the SAME physical bores, the tenon's the mortise's times σ.
  if (!sameSpacing(t.pinStagger ?? 0, pinSense(a, t, b, m) * (m.pinStagger ?? 0))) return { state: 'misaligned' };
  const draw = pinAtShoulder(a, t, b, m, m.pinAt as number) - (t.pinAt as number);
  if (!(draw > EPS && draw <= MAX_DRAW + EPS)) return { state: 'misaligned' };
  return pinAcross(a, t, th, b, mh) <= COAXIAL ? { state: 'drawbored', draw } : { state: 'misaligned' };
}

/**
 * The tenon `pinOffset` (D11) that puts tenon `t`'s bore (world part `a`; its own offset ignored) on the axis of mortise `m`'s bore
 * (world part `b`, its offset read): the world centre of the mortise's bore projected onto the tenon's width direction away from
 * `widthFrom`, relative to the tenon's own bore centred on its width. `setDrawbore` writes it (it is never typed); the same number
 * on every user of a stored tenon, since a mirror flips `widthFrom` and the direction together. A drift below 1e-9 reads 0 (no key).
 * Null when either bore cannot be built.
 */
export function tenonPinOffsetFor(a: Board, t: RectTenon, b: Board, m: Mortise): number | null {
  const th = tenonPinAxis(a, { ...t, pinOffset: undefined }), mh = mortisePinAxis(b, m);
  if (!th || !mh) return null;
  const w = worldDir(a, th.centre, [0, t.widthFrom === 'min' ? 1 : -1, 0]);
  return clean(dot(sub(world(b, mh.centre), world(a, th.centre)), w));
}

/**
 * The mortise `pinOffset` (D11) that puts mortise `m`'s bore (world part `b`; its own offset ignored) on the axis of tenon `t`'s bore
 * (world part `a`, its offset read): `tenonPinOffsetFor`'s inverse, along the mortise frame's `long` (away from `alongFrom`). For a
 * closure member whose tenon is already decided by another member (`setDrawbore`). Null when either bore cannot be built.
 */
export function mortisePinOffsetFor(a: Board, t: RectTenon, b: Board, m: Mortise): number | null {
  const th = tenonPinAxis(a, t), mh = mortisePinAxis(b, { ...m, pinOffset: undefined });
  if (!th || !mh) return null;
  const l = worldDir(b, mh.centre, mortiseFrame(b, m).long);
  return clean(dot(sub(world(a, th.centre), world(b, mh.centre)), l));
}

/**
 * σ (pin stagger spec G5, G6, fu 1064): +1 when tenon `t`'s `+` width direction (away from its `widthFrom`, on world part `a`: the
 * direction `tenonPinOffsetFor` measures) is mortise `m`'s `+` long direction (away from its `alongFrom`, on world part `b`:
 * `mortisePinOffsetFor`'s) in the WORLD, else −1. A stagger is signed in its own half's `+` frame, so the halves' staggers are the same
 * bores when the tenon's is the mortise's times σ, whichever of each half's flags a mirror flipped. On a seated `width ↔ long` pair
 * the two directions lie along one world line (|dot| = 1); read only there (`drawbore` after its parallel test, `drawborePlan` on
 * seated members). A tenon entering at the EXIT turns it once more (fu 1131): "farther in from the mouth" is nearer its shoulder. Defensive: two directions square to each other (never a seated pair) read +1.
 */
export function pinSense(a: Board, t: RectTenon, b: Board, m: Mortise): 1 | -1 {
  const fr = mortiseFrame(b, m);
  const w = worldDir(a, [0, 0, 0], [0, t.widthFrom === 'min' ? 1 : -1, 0]);
  const l = worldDir(b, fr.centre, fr.long);
  return (dot(w, l) < 0) !== atExit(a, t, b, m) ? -1 : 1;
}

/** Two halves' pair spacings agree (two pins spec T5): both one pin, or both a pair within 1e-9 (and two staggers, G5). */
const sameSpacing = (x: number | undefined, y: number | undefined): boolean => (x === undefined || y === undefined ? x === y : Math.abs(x - y) <= EPS);

/** Whether tenon `t` (world part `a`), SEATED in mortise `m` (world part `b`), enters it at the exit (`seatSide`'s side, without judging
 *  the seat again). */
function atExit(a: Board, t: RectTenon, b: Board, m: Mortise): boolean {
  const fr = mortiseFrame(b, m);
  return dot(worldDir(a, [0, 0, 0], [t.end === 'max' ? 1 : -1, 0, 0]), worldDir(b, fr.centre, fr.axis)) < 0;
}

/**
 * A pin's distance `at` along the axis of mortise `m`, turned between the mortise's own reading (from its MOUTH, as `pinAt` is stored)
 * and the seated tenon's (from its SHOULDER): the same at the mouth, `depth − at` at the exit (fu 1131, E5; the round pins'
 * `entersAtMouth` rule). Its own inverse.
 */
export function pinAtShoulder(a: Board, t: RectTenon, b: Board, m: Mortise, at: number): number {
  return atExit(a, t, b, m) ? mortiseDepth(b, m) - at : at;
}

/** Mortise `m` as tenon `t` seated in it meets it (fu 1131): stored from the face the tenon enters, its pin's numbers counted from there
 *  (`fromOtherFace`), for the words that describe ONE joint. Itself at the mouth, and where the other face cannot be written. */
export function asEntered(a: Board, t: RectTenon, b: Board, m: Mortise): Mortise {
  return atExit(a, t, b, m) ? fromOtherFace(b, m) ?? m : m;
}

/** A computed offset with float drift read as 0 (a centred bore writes no key). */
const clean = (x: number): number => (Math.abs(x) < 1e-9 ? 0 : x);

/** How a seated tenon stands in a THROUGH mortise (through-tenons spec §5, §7.3): `flush` with the far face within `TOUCH`,
 *  else `proud` or `short` by `|length − mortiseDepth|` along the axis. */
export type ThroughRelation = { kind: 'flush' } | { kind: 'proud' | 'short'; by: number };

/** THE key of a relation lookup: a world part's id and a tenon id (the one accessor; never hand-build it). */
export const relationKey = (partId: string, tenonId: string) => `${partId}\u0000${tenonId}`;

/** One recognised pair's halves off `boards` and its through relation (null: blind), or null when either half is gone. The ONE
 *  reading behind `throughRelations` and `trioMortiseTenons`, so a trio runs the recogniser once. */
function pairOf(boards: readonly Board[], j: MortiseJoint): { tenon: RectTenon; mortise: Mortise; relation: ThroughRelation | null } | null {
  const tenon = boards[j.tenonPart]!.rectTenons?.find((x) => x.id === j.tenon);
  const b = boards[j.mortisePart]!;
  const mortise = mortisesOf(b).find((x) => x.id === j.mortise);
  if (!tenon || !mortise) return null;
  if (!isThrough(mortise)) return { tenon, mortise, relation: null };
  const depth = mortiseDepth(b, mortise);
  const by = Math.abs(tenon.length - depth);
  return { tenon, mortise, relation: by <= TOUCH ? { kind: 'flush' } : { kind: tenon.length > depth ? 'proud' : 'short', by } };
}

/** The relation of every tenon seated in a through mortise of `boards`, keyed `relationKey(board.id, tenon id)`. */
export function throughRelations(boards: readonly Board[], bandTypes?: readonly BandType[]): Map<string, ThroughRelation> {
  const out = new Map<string, ThroughRelation>();
  for (const j of mortiseJointsOf(boards, bandTypes)) {
    const p = pairOf(boards, j);
    if (p?.relation) out.set(relationKey(boards[j.tenonPart]!.id, p.tenon.id), p.relation);
  }
  return out;
}

/** One seated rect tenon and its mortise as a Plans trio draws them (fu 714, mortise-and-tenon callouts spec §3.1): the trio's
 *  own parts, both halves' objects and the pair's through relation over the same parts (null: blind). */
export interface TrioMortiseTenon {
  /** The instance key, one per WORLD joint in the trio: `mt:${tenonPartId}|${tenonId}|${mortisePartId}|${mortiseId}`. */
  joint: string;
  tenonBoard: Board;
  tenon: RectTenon;
  mortiseBoard: Board;
  mortise: Mortise;
  relation: ThroughRelation | null;
}

/** A part's half of the trio lookup, as `partFeatures` asks it: a tenon id or a mortise id of THIS part. */
export type MortiseTenonOf = (kind: 'tenon' | 'mortise', id: string) => TrioMortiseTenon | undefined;

/**
 * The Plans sheet's M&T lookup over ONE trio's parts (fu 714, spec §3.1; the box corners' precedent, `fingerCorners`): every pair
 * `mortiseJointsOf` (THE recogniser, inv 67) seats among `parts`, keyed `${partId}|tenon:${tenonId}` and
 * `${partId}|mortise:${mortiseId}` (world part ids), both halves mapping to the SAME object. No text here (no `→ units` edge).
 */
export function trioMortiseTenons(parts: readonly Board[], bandTypes?: readonly BandType[]): Map<string, TrioMortiseTenon> {
  const out = new Map<string, TrioMortiseTenon>();
  for (const j of mortiseJointsOf(parts, bandTypes)) {
    const p = pairOf(parts, j);
    if (!p) continue;
    const { tenon, mortise, relation } = p;
    const tenonBoard = parts[j.tenonPart]!;
    const mortiseBoard = parts[j.mortisePart]!;
    const hit: TrioMortiseTenon = {
      joint: `mt:${tenonBoard.id}|${tenon.id}|${mortiseBoard.id}|${mortise.id}`,
      tenonBoard, tenon, mortiseBoard, mortise, relation,
    };
    out.set(`${tenonBoard.id}|tenon:${tenon.id}`, hit);
    out.set(`${mortiseBoard.id}|mortise:${mortise.id}`, hit);
  }
  return out;
}

/** The unit world direction in which `b`'s local `d` grows, the lean composed (`toWorld`, affine: a difference of two points). */
function worldDirOf(b: Board, d: Dimension): V3 {
  const o = toWorld(b, { length: 0, width: 0, thickness: 0 });
  const p = toWorld(b, { length: 0, width: 0, thickness: 0, [d]: 1 });
  return unit(sub(p, o));
}

/**
 * THE wedge-grain rule (fu 752; through spec §4.2, §11): a wedged tenon's wedges spread along its WIDTH (its part's width
 * dimension), which on a plumb leg presses the mortise's end-grain walls; spreading nearer ACROSS the receiver's grain than along
 * it (|cos| below √½: the nearer axis, so a few degrees of splay never fire it) risks a split. Only a SOLID receiver
 * (`materialKind`): a sheet good's veneer direction is not a splitting grain. Directions are world, the lean composed. A ROUND tenon's note
 * does not come through here: `roundWedgeGrainRisks` tests the TURNED kerf (`kerfTheta`) against the grain projected across the tenon
 * (`grainAcross`, spec §7).
 */
function wedgesAcrossGrain(tenonPart: Board, receiver: Board, spread: Dimension = 'width'): boolean {
  if (materialKind(receiver.material) !== 'solid') return false;
  return Math.abs(dot(worldDirOf(tenonPart, spread), worldDirOf(receiver, receiver.grain))) < Math.SQRT1_2 - EPS;
}

/** Every WEDGED round tenon of `boards` (fu 1099 (b), wedged round tenons spec §7) seated (`tenonJoints`, THE recogniser) in a
 *  THROUGH hole whose wedge spreads (`wedgeSpread`, the tenon part's own dimension) across the receiver's grain
 *  (`wedgesAcrossGrain`, THE rule): the receiver's board index, keyed `relationKey(board.id, tenon id)`. A readout note only. */
export function roundWedgeGrainRisks(boards: readonly Board[]): Map<string, number> {
  const out = new Map<string, number>();
  if (!boards.some((b) => b.tenons?.some((t) => t.wedges !== undefined))) return out;
  for (const j of tenonJoints({ boards } as unknown as FlatDocument)) {
    const a = boards[j.a]!;
    const t = a.tenons?.find((x) => x.id === j.tenon);
    const b = boards[j.b]!;
    const row = b.holes.find((r) => r.id === j.row);
    if (!t || !row || t.wedgeSpread === undefined || row.depth !== 'through') continue;
    // The grain across the tenon, normalised (`grainAcross`): a kerf squared by `wedgeSquareTo` is never "across" it.
    const f = materialKind(b.material) === 'solid' ? grainAcross(a, b) : null;
    const th = kerfTheta(t);
    if (f && Math.abs((Math.cos(th) * f.w + Math.sin(th) * f.h) / f.n) < Math.SQRT1_2 - EPS) out.set(relationKey(a.id, t.id), j.b);
  }
  return out;
}

/** The seated THROUGH SOLID receiver of round tenon `t` of `part`, and the grain across the tenon (fu 1099 (h), spec §6): the
 *  receiver's board index, the part's width and thickness in world, and `g⊥ = g − (g·x)x` (g the receiver's grain, x the tenon's
 *  axis, the part's length) expressed as `w = g⊥·W`, `h = g⊥·T`. Null: unseated, not through, not solid, or the grain along the
 *  tenon (|g⊥| below 1e-6, an end-grain receiver). */
function squareFrame(boards: readonly Board[], part: Board, t: { id: string }): { receiver: number; w: number; h: number } | null {
  const i = boards.findIndex((b) => b.id === part.id);
  const j = i < 0 ? undefined : tenonJoints({ boards } as unknown as FlatDocument).find((x) => x.a === i && x.tenon === t.id);
  const b = j && boards[j.b]!;
  const row = j && b!.holes.find((r) => r.id === j.row);
  if (!j || !b || !row || row.depth !== 'through' || materialKind(b.material) !== 'solid') return null;
  const f = grainAcross(part, b);
  return f && { receiver: j.b, w: f.w, h: f.h };
}

/** THE projection of a receiver's grain across a round tenon (fu 1099 (h)): `g⊥ = g − (g·x)x` (x the tenon part's length in
 *  world), as `w = g⊥·W`, `h = g⊥·T`, and `n = |g⊥|`. Null when the grain runs along the tenon (|g⊥| below 1e-6). */
function grainAcross(part: Board, receiver: Board): { w: number; h: number; n: number } | null {
  const g = worldDirOf(receiver, receiver.grain);
  const x = worldDirOf(part, 'length');
  const gp = sub(g, scale(x, dot(g, x)));
  const n = Math.hypot(gp[0], gp[1], gp[2]);
  return n < 1e-6 ? null : { w: dot(gp, worldDirOf(part, 'width')), h: dot(gp, worldDirOf(part, 'thickness')), n };
}

/** The kerf a NEW wedge on round tenon `t` takes, and what "Square to the grain" writes (fu 1099 (h), spec §6): the kerf's spread
 *  direction along the receiver's grain as seen across the tenon, θ = atan2(h, w) from the part's width toward its thickness,
 *  folded (`foldKerf`, so a plumb leg gets the nearer dimension and no angle). Null: unseated, not through, not solid, or the
 *  grain along the tenon; a caller falls back to the width. */
export function wedgeSquareTo(boards: readonly Board[], part: Board, t: { id: string }): { wedgeSpread: 'width' | 'thickness'; wedgeAngle?: number } | null {
  const f = squareFrame(boards, part, t);
  return f && foldKerf('width', Math.atan2(f.h, f.w) * 180 / Math.PI);
}

/** How far round tenon `t`'s stored kerf is from square to its receiver's grain: degrees, modulo 180° (a kerf is a line), in
 *  [0, 90], with the receiver's board index. Null when `wedgeSquareTo` is. */
export function kerfOffSquare(boards: readonly Board[], part: Board, t: RoundTenon): { receiver: number; off: number } | null {
  const f = squareFrame(boards, part, t);
  if (!f) return null;
  const d = (kerfTheta(t) - Math.atan2(f.h, f.w)) * 180 / Math.PI;
  const r = ((d % 180) + 180) % 180;
  return { receiver: f.receiver, off: Math.min(r, 180 - r) };
}

/** Every WEDGED tenon of `boards` seated (`mortiseJointsOf`, THE recogniser; never by proximity) in a THROUGH mortise, or a flared blind one (fox wedging, fu 753), whose
 *  wedges spread across the receiver's grain (`wedgesAcrossGrain`): the receiver's board index, keyed `relationKey(board.id,
 *  tenon id)`. A readout note only (fu 752), never a check kind or a refusal. */
export function wedgeGrainRisks(boards: readonly Board[], bandTypes?: readonly BandType[]): Map<string, number> {
  const out = new Map<string, number>();
  if (!boards.some((b) => b.rectTenons?.some((t) => t.wedges !== undefined))) return out;
  for (const j of mortiseJointsOf(boards, bandTypes)) {
    const a = boards[j.tenonPart]!;
    const t = a.rectTenons?.find((x) => x.id === j.tenon);
    const b = boards[j.mortisePart]!;
    const m = mortisesOf(b).find((x) => x.id === j.mortise);
    if (!t || !m || t.wedges === undefined || !(isThrough(m) || isFlared(m))) continue;
    if (wedgesAcrossGrain(a, b)) out.set(relationKey(a.id, t.id), j.mortisePart);
  }
  return out;
}

const sameRelation = (a: ThroughRelation, b: ThroughRelation) =>
  a.kind === b.kind && (a.kind === 'flush' || Math.abs(a.by - (b as { by: number }).by) <= EPS);

const groupCache = new WeakMap<SloydDocument, Map<string, ThroughRelation | null>>();

/** Per STORED tenon (stored part, or its Shape, plus tenon id): the one relation all its world copies share, else null. An
 *  unseated copy, or one in a different relation (same kind, `by` within 1e-9), makes the group null. */
function groupRelations(doc: SloydDocument): Map<string, ThroughRelation | null> {
  const hit = groupCache.get(doc);
  if (hit) return hit;
  const parts = worldParts(doc);
  const rels = throughRelations(parts, doc.bandTypes);
  const out = new Map<string, ThroughRelation | null>();
  for (const b of parts) {
    const g = storedGroup(doc, doc, '', b.id);
    if (g === null) continue;
    for (const t of b.rectTenons ?? []) {
      const key = relationKey(g, t.id);
      const r = rels.get(relationKey(b.id, t.id)) ?? null;
      if (!out.has(key)) out.set(key, r);
      else {
        const prev = out.get(key)!;
        if (prev === null || r === null || !sameRelation(prev, r)) out.set(key, null);
      }
    }
  }
  groupCache.set(doc, out);
  return out;
}

/** The Plans key's lookup for the trio of `container` (null: the whole piece; else a definition, its id): for a part id in that
 *  trio's frame and a tenon id, the relation words' source, computed from the WHOLE document's world parts and mapped back to
 *  the stored tenon the key line describes. undefined unless every world copy of that stored tenon is seated in a through
 *  mortise in the SAME relation. */
export function planRelations(doc: SloydDocument, container: (Container & { id: string }) | null): (partId: string, tenonId: string) => ThroughRelation | undefined {
  const groups = groupRelations(doc);
  return (partId, tenonId) => {
    const g = storedGroup(doc, container ?? doc, container?.id ?? '', partId);
    return g === null ? undefined : groups.get(relationKey(g, tenonId)) ?? undefined;
  };
}

/** Tenon `tenonId` of `doc.boards[boardIndex]` against the far face of the through mortise it is seated in; null unless it is
 *  SEATED (`mortiseJoints`) in a THROUGH mortise (a blind seat, an unseated or unknown tenon: null). */
export function throughRelation(doc: FlatDocument, boardIndex: number, tenonId: string): ThroughRelation | null {
  return throughRelations(doc.boards, doc.bandTypes).get(relationKey(doc.boards[boardIndex]?.id ?? '', tenonId)) ?? null;
}

/**
 * `b`'s world bodies (`worldBodyFaces`) clipped to rect tenon `t`'s shoulder plane's kept half-space (`shoulderPlane`, the
 * side the main stock keeps; oblique on a mitred end). Exactly the wood that is not the tenon: past the shoulder there is
 * nothing but the tenon (any other feature there is a `clear` fault, and a faulted tenon builds nothing). The world plane
 * passes through the shoulder's outer corners (`rectTenonCorners`, mapped by `toWorld`), its sense taken from a mapped
 * point on the kept side. A body clipped away entirely (fewer than 4 faces left) is dropped. `t` must build.
 */
export function withoutRectTenon(faces: BodyFace[][], b: Board, t: RectTenon): BodyFace[][] {
  const sh = shoulderPlane(b, t);
  const corners = rectTenonCorners(b, t);
  if (!sh || corners.length < 12) return faces;
  const [p0, p1, , p3] = corners.slice(8, 12) as [V3, V3, V3, V3];
  let n = planeNormal(b, p0, p1, p3);
  const w0 = world(b, p0);
  // A local point on the kept side: off the shoulder corner along the local normal (n·x + d grows along n).
  if (dot(n, sub(world(b, add(p0, sh.n)), w0)) < 0) n = [0 - n[0], 0 - n[1], 0 - n[2]];
  const h = { n, d: -dot(n, w0) };
  return faces.map((body) => clipConvex(body, h)).filter((body) => body.length >= 4);
}
