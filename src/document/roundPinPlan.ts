import type { Board, CutFrom, Dimension, HoleRow, RoundTenon, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import type { Units } from '../units/length';
import { displayNames, flatDocument, mapWorld, worldParts } from './document';
import { axisFrame, DIMENSION_ORDER, snapToGrid } from './geometry';
import { foldPin, hasRoundPin, roundPinFaults, roundPinHole, sameTenon, shoulderAt, tenonsOf, withTenons } from './roundTenons';
import { hasSocketPin, holeInstances, mm, sameHoleRow } from './holes';
import { socketPinFarWall, socketPinFaults } from './socketPins';
import { MIN_PIN_SKIN } from './mortises';
import { MAX_DRAW, roundPin, tenonJoints, tipFarthest, type TenonJoint } from './tenonJoints';
import { featureOwner } from './drawborePlan';
import { leans } from './lean';
import { toWorld } from './snapPoints';
import { dot, sub } from './vec';
import { socketPinFaultText } from './holeText';
import { roundPinDrawBound, ROUND_PIN_NOT_SEATED, ROUND_PIN_PEG_NOT_SOLID, ROUND_PIN_SHARED_SOCKET, ROUND_PIN_OBLIQUE_DRAW, ROUND_PIN_REAMED_DRAW, ROUND_PIN_SQUARE, ROUND_PIN_TWO_PLACES, roundPinFaultText, roundPinRefused } from './tenonText';
import { EPS } from './tolerance';
import { storageKey } from './treeEdit';
import { catalogOf } from './materials';
import { materialKind } from './types';

/*
 * ---- Pins through round tenons: the store's decision, pure (fu 1099 (d), round pins spec R7; drawborePlan's pattern) ----
 */

/** A round pin's authored numbers (spec R7): the pin's diameter, its axis `at` in from the face the tenon ENTERS (builder check Q3:
 *  the panel's words; the row stores it from its own mouth), the `draw` (the tenon's bore that much nearer its shoulder; 0 a plain
 *  pin), and the side of the TARGET socket part it is bored from (`across`, `from`, in that part's words). `pegMaterial` (fu 1108,
 *  round pegs spec D3) is the PEG's picked wood, a solid wood of the document, written on every member socket row; absent, the
 *  pegs are the socketed part's own wood (no key; a re-pin without it strips a stored one). */
export type RoundPinSpec = { diameter: number; at: number; draw: number; across: Dimension; from: CutFrom; pegMaterial?: string;
  /** The TARGET socket's pin depth from its `pinFrom` face (fu 1106, staked pins spec K2, K6); absent, right through. Every other
   *  member row bears the same distance past its OWN far wall (`socketPinFarWall`), snapped up to the grid; a row whose far wall
   *  is the target's stores the typed number itself (fu 1116 (a)). */
  depth?: number };

const unpinTenon = (t: RoundTenon): RoundTenon => { const { pinDiameter: _d, pinAt: _a, pinAcross: _c, pinTurn: _u, pinTilt: _l, ...rest } = t; return rest; };
const unpinRow = (r: HoleRow): HoleRow => { const { pinDiameter: _d, pinAt: _a, pinAcross: _c, pinFrom: _f, pinDepth: _p, pegMaterial: _w, ...rest } = r; return rest; };

const pt = (p: readonly number[]) => ({ length: p[0]!, width: p[1]!, thickness: p[2]! });
const unit = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
/** The world direction of part `b`'s local `+d` (unit). */
const dirOf = (b: Board, d: Dimension): V3 => {
  const e = [0, 0, 0];
  e[DIMENSION_ORDER.indexOf(d)] = 1;
  return unit(sub(toWorld(b, pt(e)), toWorld(b, pt([0, 0, 0]))));
};
/** The dimension of `b` whose world direction runs along `w` (to 1e-9), with the sign of `+dim` against `w`; null when none. */
function dimAlong(b: Board, w: V3, dims: readonly Dimension[] = DIMENSION_ORDER): { dim: Dimension; sign: 1 | -1 } | null {
  for (const dim of dims) {
    const c = dot(dirOf(b, dim), w);
    if (Math.abs(Math.abs(c) - 1) <= 1e-9) return { dim, sign: c > 0 ? 1 : -1 };
  }
  return null;
}

/** A seated joint's world frame: the tenon's outward unit axis and its shoulder's world point; the socket's mouth and unit bit. */
function frameOf(a: Board, t: RoundTenon, b: Board, r: HoleRow) {
  const h = holeInstances(b, r)[0]!;
  const out = unit(sub(toWorld(a, pt([t.end === 'max' ? 1 : 0, 0, 0])), toWorld(a, pt([t.end === 'max' ? 0 : 1, 0, 0]))));
  const shoulder = toWorld(a, { length: shoulderAt(a, t), width: a.width / 2, thickness: a.thickness / 2 });
  const mouth = toWorld(b, pt(h.centre));
  const bit = unit(sub(toWorld(b, pt([h.centre[0] + h.bit[0], h.centre[1] + h.bit[1], h.centre[2] + h.bit[2]])), mouth));
  // Along the tenon's outward axis from the shoulder: the mouth and the far end (`seatedIn`'s reading).
  const mouthAlong = dot(sub(mouth, shoulder), out);
  const farAlong = mouthAlong + h.reach * dot(bit, out);
  return { out, shoulder, mouth, bit, reach: h.reach, entersAtMouth: mouthAlong <= farAlong, mouthAlong, farAlong };
}

interface Closure { world: Board[]; members: TenonJoint[]; tKey: (j: TenonJoint) => string; rKey: (j: TenonJoint) => string; owner: (i: number) => string }

/** THE closure walk (spec R7; `drawboreClosure`'s): from the seated joint of tenon `tenonId` of world part `tenonPartId`, every
 *  seated round joint whose tenon or socket row is the SAME STORED FEATURE as a member's, added until nothing new joins. */
function closureOf(doc: SloydDocument, tenonPartId: string, tenonId: string): Closure | string | null {
  const world = worldParts(doc);
  const part = world.find((b) => b.id === tenonPartId);
  if (!part || !tenonsOf(part).some((t) => t.id === tenonId)) return null;
  const joints = tenonJoints(flatDocument(doc));
  const target = joints.find((j) => world[j.a]!.id === tenonPartId && j.tenon === tenonId);
  if (!target) return ROUND_PIN_NOT_SEATED;
  const owner = (i: number) => featureOwner(doc, world[i]!);
  const tKey = (j: TenonJoint) => `${owner(j.a)}\u0000t\u0000${j.tenon}`;
  const rKey = (j: TenonJoint) => `${owner(j.b)}\u0000r\u0000${j.row}`;
  const members = [target];
  const keys = new Set([tKey(target), rKey(target)]);
  for (let grew = true; grew;) {
    grew = false;
    for (const j of joints) {
      if (members.includes(j) || (!keys.has(tKey(j)) && !keys.has(rKey(j)))) continue;
      members.push(j); keys.add(tKey(j)); keys.add(rKey(j)); grew = true;
    }
  }
  return { world, members, tKey, rKey, owner };
}

const halves = (c: Closure, j: TenonJoint) => {
  const a = c.world[j.a]!, b = c.world[j.b]!;
  return { a, b, t: tenonsOf(a).find((x) => x.id === j.tenon)!, r: b.holes.find((x) => x.id === j.row)! };
};

/** A tenon's pin: its station, and its ENTRY direction in the tenon part's own frame (unit; from the socket's `pinFrom` side). */
type TenonPin = { pinAt: number; dir: V3 };
type RowPin = { pinAt: number; pinAcross: Dimension; pinFrom: CutFrom; pinDepth?: number };

/** A world direction in part `b`'s own frame (unit). */
const localDir = (b: Board, e: V3): V3 => unit([dot(e, dirOf(b, 'length')), dot(e, dirOf(b, 'width')), dot(e, dirOf(b, 'thickness'))]);
/** Part `b`'s local direction in the world (unit). */
const worldDir = (b: Board, p: V3): V3 => unit([0, 1, 2].map((i) => p[0] * dirOf(b, 'length')[i]! + p[1] * dirOf(b, 'width')[i]! + p[2] * dirOf(b, 'thickness')[i]!) as V3);
const DEG = 180 / Math.PI;
/** The pin's stored form from its local direction (K3): `pinAcross` with `pinTurn`/`pinTilt` folded by `foldPin`; a direction within
 *  1e-9 of a section dimension is a SQUARE pin (no angles). Null past K1's bound (the tilt toward the tip 45° or more). */
function pinForm(t: RoundTenon, p: V3): { pinAcross: 'width' | 'thickness'; pinTurn?: number; pinTilt?: number } | null {
  const k = t.end === 'max' ? 1 : -1;
  if (Math.abs(p[0]) <= 1e-9) {
    if (Math.abs(p[2]) <= 1e-9) return { pinAcross: 'width' };
    if (Math.abs(p[1]) <= 1e-9) return { pinAcross: 'thickness' };
  }
  const tilt = Math.asin(Math.max(-1, Math.min(1, k * p[0]))) * DEG;
  if (Math.abs(tilt) >= 45 - 1e-9) return null;
  const f = foldPin('width', Math.atan2(p[2], p[1]) * DEG, tilt);
  const c = (x: number | undefined) => (x === undefined ? undefined : clean(x));
  const turn = c(f.pinTurn), tl = c(f.pinTilt);
  return { pinAcross: f.pinAcross, ...(turn ? { pinTurn: turn } : {}), ...(tl ? { pinTilt: tl } : {}) };
}
const clean = (x: number) => (Math.abs(x - Math.round(x * 1e9) / 1e9) < 1e-12 ? Math.round(x * 1e9) / 1e9 : x);

/** Whether the joint of tenon `tenonId` of world part `tenonPartId` is STAKED (fu 1106, staked pins spec K10): its tenon part leans
 *  or its socket row is tilted. False for a stale or unseated tenon. The panel's Draw gate and the default depth read it. */
function obliqueJoint(doc: SloydDocument, tenonPartId: string, tenonId: string): boolean {
  const c = closureOf(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return false;
  const { a, r } = halves(c, c.members[0]!);
  return leans(a) || (r.tiltAlong ?? 0) !== 0 || (r.tiltAcross ?? 0) !== 0;
}

/**
 * `setRoundPin`'s decision (spec R7) on `doc`: the next document (the SAME one for a no-op), the refusal, or null for a stale part or
 * tenon id. Pure.
 * - The CLOSURE: `closureOf`, the ONE walk. Per stored feature, in closure order, the target first (builder check Q1: THE TARGET
 *   DECIDES): the target's socket takes `spec` (its `at` converted to the row's own mouth: `reach − at` when the tenon enters from
 *   the far face, Q3); a tenon not yet decided is worked out from its member's socket through the world (its `pinAcross` the
 *   width or thickness running along the socket pin; its `pinAt` the socket pin's place along the axis, less the draw), with the
 *   SENSE of the socket's entry in the tenon's own frame; a socket not yet decided is worked back from its member's tenon: the pin's
 *   direction mapped into that part, entering from the side facing the same way in the tenon's frame (`sense`), `pinAt` from the
 *   row's mouth to the tenon pin's axis moved `draw` away from the shoulder. A STAKED joint (fu 1106, staked pins spec K1, K6):
 *   the tenon's pin is the socket pin's direction in the tenon's frame, stored as `pinAcross`/`pinTurn`/`pinTilt` (`pinForm`,
 *   folded by `foldPin`); within 45° of the socket's axis, or a socket pin along the row's own face, refuses with `ROUND_PIN_SQUARE`;
 *   a shared tenon whose one bore lands along no dimension of another member's socket part with `ROUND_PIN_TWO_PLACES`; a draw on an
 *   oblique pin with `ROUND_PIN_OBLIQUE_DRAW`, on a reamed joint with `ROUND_PIN_REAMED_DRAW`. Each row stores its own `pinDepth`
 *   (the target's typed depth; every other row the target's bearing past its own far wall, snapped up to the grid, but a row
 *   whose far wall is the target's, which stores the typed depth itself: fu 1116 (a)).
 * - ONE writer per owner (the first world part met in closure order), as `drawborePlan`.
 * - Refused when any pinned feature of any world part gains a pin fault it did not have, naming the first such part; then when a
 *   member does not read as the pin asked (`roundPin`: pinned, or drawbored by the draw), `ROUND_PIN_TWO_PLACES`.
 */
export function roundPinPlan(doc: SloydDocument, tenonPartId: string, tenonId: string, spec: RoundPinSpec | null): SloydDocument | string | null {
  // The peg wood (fu 1108, spec D3): a solid wood of the document, judged before anything is planned (fu 1067's rule).
  if (spec?.pegMaterial !== undefined && (!catalogOf(doc).ids.includes(spec.pegMaterial) || materialKind(spec.pegMaterial) !== 'solid')) return ROUND_PIN_PEG_NOT_SOLID;
  const c = closureOf(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return c;
  const { world, members, tKey, rKey, owner } = c;
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  const tenons = new Map<string, TenonPin>();
  const rows = new Map<string, RowPin>();
  if (spec !== null) {
    // Two tenons in one world socket (fu 1110 (b)): the row stores one pin, so it cannot cross both; named, before anything else.
    const target = members[0]!;
    const isTarget = (m: TenonJoint) => m.a === target.a && m.tenon === target.tenon;
    for (const j of members) {
      const k = members.find((m) => m.b === j.b && m.row === j.row && (m.a !== j.a || m.tenon !== j.tenon));
      // Named: the sharing tenon that is not the target's (either of the two when neither is).
      if (k) return roundPinRefused(nameOf(world[target.a]!), ROUND_PIN_SHARED_SOCKET(nameOf(world[isTarget(j) ? k.a : j.a]!)));
    }
    // The bound `roundPin` reads (spec R4); past it no member could read drawbored, and the "two places" words would mislead.
    if (!(spec.draw >= 0 && spec.draw <= MAX_DRAW + EPS)) return roundPinRefused(nameOf(halves(c, members[0]!).a), roundPinDrawBound(MAX_DRAW, doc.units));
    for (const j of members) {
      const { a, t, r } = halves(c, j);
      if (spec.draw !== 0 && (t.taper !== undefined || r.taper !== undefined)) return roundPinRefused(nameOf(a), ROUND_PIN_REAMED_DRAW);
    }
    // The target's bearing past its socket's far wall (K6): each other row stops the same distance past its OWN far wall.
    let bearing: number | undefined;
    let targetFar: number | undefined;
    const grid = doc.units.display === 'metric-mm' ? mm(1) : 1 / 16;
    for (const [k, j] of members.entries()) {
      const { a, t, b, r } = halves(c, j);
      const f = frameOf(a, t, b, r);
      if (k === 0) {
        const rp: RowPin = { pinAt: f.entersAtMouth ? spec.at : f.reach - spec.at, pinAcross: spec.across, pinFrom: spec.from };
        if (spec.depth !== undefined) {
          rp.pinDepth = spec.depth;
          const far = socketPinFarWall(b, { ...r, pinDiameter: spec.diameter, ...rp });
          if (far !== null) { bearing = spec.depth - far; targetFar = far; }
        }
        rows.set(rKey(j), rp);
      }
      if (!rows.has(rKey(j))) {
        const tp = tenons.get(tKey(j))!;
        const e = worldDir(a, tp.dir);
        const d = dimAlong(b, e);
        // The shared tenon's one bore lands along no dimension of this socket's part: it would need the pin in two directions.
        if (!d) return roundPinRefused(nameOf(a), ROUND_PIN_TWO_PLACES);
        if (d.dim === r.face) return roundPinRefused(nameOf(b), ROUND_PIN_SQUARE);
        // The tenon pin's axis point, then `draw` away from the shoulder: the socket pin's.
        const along = tp.pinAt + spec.draw;
        const s = f.shoulder.map((x, i) => x + along * f.out[i]!) as V3;
        const rp: RowPin = { pinAt: dot(sub(s, f.mouth), f.bit), pinAcross: d.dim, pinFrom: d.sign > 0 ? 'min' : 'max' };
        if (spec.depth !== undefined) {
          const far = socketPinFarWall(b, { ...r, pinDiameter: spec.diameter, ...rp });
          // A row whose far wall is the target's takes the target's typed number exactly (fu 1116 (a): an off-grid typed depth
          // would otherwise be snapped up on its twin alone, so a symmetric seat's rows differed); any other row, snapped up.
          if (far !== null && bearing !== undefined) {
            rp.pinDepth = targetFar !== undefined && Math.abs(far - targetFar) <= 1e-9 ? spec.depth : clean(Math.ceil((far + bearing) / grid - 1e-9) * grid);
          }
        }
        rows.set(rKey(j), rp);
      }
      if (!tenons.has(tKey(j))) {
        const rp = rows.get(rKey(j))!;
        // The socket pin's entry direction in the world, and its axis point on the socket's axis.
        const e = dirOf(b, rp.pinAcross).map((x) => x * (rp.pinFrom === 'min' ? 1 : -1)) as V3;
        // K1: the pin must cross the socket at 45° or more.
        if (Math.abs(dot(e, f.bit)) >= Math.SQRT1_2 - 1e-9) return roundPinRefused(nameOf(a), ROUND_PIN_SQUARE);
        const dir = localDir(a, e);
        const form = pinForm(t, dir);
        if (!form) return roundPinRefused(nameOf(a), ROUND_PIN_SQUARE);
        // An OBLIQUE pin takes no draw (K8).
        if (spec.draw !== 0 && (form.pinTurn !== undefined || form.pinTilt !== undefined)) return roundPinRefused(nameOf(a), ROUND_PIN_OBLIQUE_DRAW);
        const s = f.mouth.map((x, i) => x + rp.pinAt * f.bit[i]!) as V3;
        tenons.set(tKey(j), { pinAt: dot(sub(s, f.shoulder), f.out) - spec.draw, dir });
      }
    }
  }
  // ONE writer per owner: the first world part met in closure order (the target's socket part, then its tenon part).
  const writerOf = new Map<string, number>();
  const writer = (i: number) => { const o = owner(i); if (!writerOf.has(o)) writerOf.set(o, i); return writerOf.get(o)!; };
  const writes = new Map<number, { tenons: Map<string, TenonPin | null>; rows: Map<string, RowPin | null> }>();
  const at = (i: number) => { let w = writes.get(i); if (!w) writes.set(i, w = { tenons: new Map(), rows: new Map() }); return w; };
  for (const j of members) {
    at(writer(j.b)).rows.set(j.row, spec === null ? null : rows.get(rKey(j))!);
    at(writer(j.a)).tenons.set(j.tenon, spec === null ? null : tenons.get(tKey(j))!);
  }
  const pinT = (t: RoundTenon, p: TenonPin | null): RoundTenon => {
    if (p === null || spec === null) return hasRoundPin(t) ? unpinTenon(t) : t;
    const form = pinForm(t, p.dir)!;
    const next: RoundTenon = { ...unpinTenon(t), pinDiameter: spec.diameter, pinAt: clean(p.pinAt), ...form };
    const { id: _i, ...x } = t; const { id: _j, ...y } = next;
    return sameTenon(x, y) ? t : next;
  };
  const pinR = (r: HoleRow, p: RowPin | null): HoleRow => {
    if (p === null || spec === null) return hasSocketPin(r) ? unpinRow(r) : r;
    const next: HoleRow = { ...unpinRow(r), pinDiameter: spec.diameter, pinAt: clean(p.pinAt), pinAcross: p.pinAcross, pinFrom: p.pinFrom,
      ...(p.pinDepth !== undefined ? { pinDepth: clean(p.pinDepth) } : {}),
      ...(spec.pegMaterial !== undefined ? { pegMaterial: spec.pegMaterial } : {}) };
    const { id: _i, ...x } = r; const { id: _j, ...y } = next;
    return sameHoleRow(x, y) ? r : next;
  };
  const next = mapWorld(doc, (w) => w.map((b, i) => {
    const ws = writes.get(i);
    if (!ws) return b;
    const ts = tenonsOf(b).map((t) => (ws.tenons.has(t.id) ? pinT(t, ws.tenons.get(t.id)!) : t));
    const hs = b.holes.map((r) => (ws.rows.has(r.id) ? pinR(r, ws.rows.get(r.id)!) : r));
    const tDone = ts.every((t, k) => t === tenonsOf(b)[k]);
    const hDone = hs.every((r, k) => r === b.holes[k]);
    if (tDone && hDone) return b;
    const withT = tDone ? b : withTenons(b, ts);
    return hDone ? withT : { ...withT, holes: hs };
  }));
  if (next === doc) return doc;
  // A pin fault the write ADDS (spec R5), on every world part.
  const before = new Map(world.map((b) => [b.id, b]));
  const after = worldParts(next);
  for (const a of after) {
    const b0 = before.get(a.id)!;
    for (const r of a.holes) {
      if (!hasSocketPin(r)) continue;
      const r0 = b0.holes.find((x) => x.id === r.id);
      const had = new Set(r0 ? socketPinFaults(b0, r0) : []);
      const gained = socketPinFaults(a, r).find((f) => !had.has(f));
      if (gained) return roundPinRefused(nameOf(a), socketPinFaultText(gained));
    }
    for (const t of tenonsOf(a)) {
      if (!hasRoundPin(t)) continue;
      const t0 = tenonsOf(b0).find((x) => x.id === t.id);
      const had = new Set(t0 ? roundPinFaults(b0, t0) : []);
      const gained = roundPinFaults(a, t).find((f) => !had.has(f));
      if (gained) return roundPinRefused(nameOf(a), roundPinFaultText(gained));
    }
  }
  // Every member reads as asked (a stored feature its joints want in two places cannot).
  if (spec !== null) {
    const byId = new Map(after.map((b) => [b.id, b]));
    for (const j of members) {
      const a = byId.get(world[j.a]!.id)!, b = byId.get(world[j.b]!.id)!;
      const p = roundPin(a, tenonsOf(a).find((x) => x.id === j.tenon)!, b, b.holes.find((x) => x.id === j.row)!);
      const ok = spec.draw === 0 ? p?.state === 'pinned' : p?.state === 'drawbored' && Math.abs(p.draw - spec.draw) <= 1e-6;
      if (!ok) return roundPinRefused(nameOf(a), ROUND_PIN_TWO_PLACES);
    }
  }
  return next;
}

/** The target joint's socket sides (spec R7, builder check Q4): every side of the socket part square to the socket, the pin bore's
 *  length through the part shortest first, ties in dimension order then min before max; each side's stop from `pin` (the view's
 *  stored pin), else the default pin (fu 1116 (b); `defaultRoundPin` passes none: its spec is the default's). Empty for a stale or unseated tenon. */
function roundPinSides(doc: SloydDocument, tenonPartId: string, tenonId: string, pin?: { diameter: number; at: number }): { across: Dimension; from: CutFrom; length: number; stoppedLength?: number }[] {
  const c = closureOf(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return [];
  const { a, t, b, r } = halves(c, c.members[0]!);
  // Every side offers its stop (fu 1106, staked pins spec §2: `Stopped` on EVERY round socket pin; final review, Important 4), from
  // `pin` (the view passes the STORED pin's diameter and place), else the default pin's (fu 1116 (b): `Pin runs → Stopped` and a side change send this
  // stop, so a widened pin took the default's and was refused `stops-short`). A STAKED joint (K9, K10) is ordered by it (a side
  // with no room to stop sorts by its through length, after every stoppable side of equal length); any other joint by its
  // through length, as before.
  const staked = obliqueJoint(doc, tenonPartId, tenonId);
  const { diameter, at } = pin ?? pinDefaults(c, doc.units);
  const f = frameOf(a, t, b, r);
  const stop = (across: Dimension, from: CutFrom): number | undefined => {
    const far = socketPinFarWall(b, { ...r, pinDiameter: diameter, pinAt: f.entersAtMouth ? at : f.reach - at, pinAcross: across, pinFrom: from });
    if (far === null) return undefined;
    const metric = doc.units.display === 'metric-mm';
    const grid = metric ? mm(1) : 1 / 16;
    const v = clean(Math.ceil((far + diameter + (metric ? mm(2) : 1 / 16)) / grid - 1e-9) * grid);
    return v <= b[across] - MIN_PIN_SKIN + 1e-9 ? v : undefined;
  };
  const key = (s: { length: number; stoppedLength?: number }) => (staked ? s.stoppedLength ?? s.length : s.length);
  return DIMENSION_ORDER.filter((d) => d !== r.face)
    .flatMap((d) => (['min', 'max'] as const).map((from) => {
      const sl = stop(d, from);
      return { across: d, from, length: b[d], ...(sl !== undefined ? { stoppedLength: sl } : {}) };
    }))
    .map((s, i) => ({ s, i })).sort((p, q) => key(p.s) - key(q.s) || p.i - q.i).map(({ s }) => s);
}

/** The default pin's diameter and `at` (spec R7): `suggestedRoundPin`, and half the engaged length on the grid (at most 1/2"). */
function pinDefaults(c: Closure, units: Units): { diameter: number; at: number } {
  const { a, t, b, r } = halves(c, c.members[0]!);
  const metric = units.display === 'metric-mm';
  const f = frameOf(a, t, b, r);
  const tip = (t.end === 'max' ? 1 : -1) * (tipFarthest(a, t) - shoulderAt(a, t));
  const engaged = Math.min(tip, Math.max(f.mouthAlong, f.farAlong)) - Math.max(0, Math.min(f.mouthAlong, f.farAlong));
  return { diameter: suggestedRoundPin(t, units), at: Math.min(snapToGrid(engaged / 2, units), metric ? mm(12) : 0.5) };
}

/** The target joint's stored pin as the panel shows it (spec R7, Q3): `at` from the face the tenon ENTERS, the draw derived (the
 *  socket pin's place less the tenon's, along the axis). Null when the target's socket stores no pin, or for a stale or unseated
 *  tenon. */
function currentRoundPin(doc: SloydDocument, tenonPartId: string, tenonId: string): RoundPinSpec | null {
  const c = closureOf(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return null;
  const { a, t, b, r } = halves(c, c.members[0]!);
  if (!hasSocketPin(r) || r.pinAt === undefined || r.pinAcross === undefined || r.pinFrom === undefined) return null;
  const f = frameOf(a, t, b, r);
  const s = f.mouth.map((x, i) => x + r.pinAt! * f.bit[i]!) as V3;
  const draw = t.pinAt !== undefined ? dot(sub(s, f.shoulder), f.out) - t.pinAt : 0;
  const near = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);
  return { diameter: r.pinDiameter!, at: f.entersAtMouth ? r.pinAt : f.reach - r.pinAt, draw: near(draw), across: r.pinAcross, from: r.pinFrom,
    ...(r.pinDepth !== undefined ? { depth: r.pinDepth } : {}),
    ...(r.pegMaterial !== undefined ? { pegMaterial: r.pegMaterial } : {}) };
}

/** fu 1118 D4 (re-bore pins spec): the target joint's stored pin kept on the LEG: `currentRoundPin` with the socket pin's place
 *  moved onto the tenon's (`pinAt` from the shoulder, along the axis), so no draw. A re-bore moves the socket's mouth (a seat
 *  edit moved its top), never the leg, and the row's `pinAt` is measured from that mouth. Null where `currentRoundPin` is, or
 *  when the tenon stores no `pinAt`. */
function pinOnLeg(doc: SloydDocument, tenonPartId: string, tenonId: string): RoundPinSpec | null {
  const stored = currentRoundPin(doc, tenonPartId, tenonId);
  const c = closureOf(doc, tenonPartId, tenonId);
  if (stored === null || c === null || typeof c === 'string') return null;
  const { a, t, b, r } = halves(c, c.members[0]!);
  if (t.pinAt === undefined) return null;
  return { ...stored, at: legAt(frameOf(a, t, b, r), t.pinAt), draw: 0 };
}

/** A pin's `at` as the panel shows it (from the face the tenon enters) that puts the socket pin on the tenon's pin at `tenonPinAt`
 *  from the shoulder, no draw (fu 1118 D4; fu 1120 (a) D4). */
function legAt(f: ReturnType<typeof frameOf>, tenonPinAt: number): number {
  const x = (tenonPinAt - f.mouthAlong) / dot(f.bit, f.out); // the row's own `pinAt` (from its mouth) that meets the tenon's pin
  return f.entersAtMouth ? x : f.reach - x;
}

/**
 * The LEG's pin after Bore leg sockets re-seated a stale joint (fu 1120 (a), `docs/superpowers/specs/2026-12-18-sloyd-stale-turn-pins-design.md`):
 * `after` (the button's re-bore of `before`, or `before` itself when it re-bored nothing) with every pin kept where the LEGS
 * have it (D1). A seat already stale (turned without the follow) has no BEFORE pairing, so the button pairs rows to legs by
 * place, and a row's pin half went with the row to another leg. Pure; `boreLegSockets` calls it before `followSocketPins`.
 * - Candidates (D2, Q1 (b)): a joint seated now whose leg's tenon was seated NOWHERE in `before`; and, on a seat whose joints in
 *   `before` carried both halves of the signature (a pinned tenon over a bare row AND a pinned row under a bare tenon), each of
 *   those halves. A joint seated before is otherwise fu 1118's (left alone unless the button broke it).
 * - Every spec is computed first, on `after` (D3's order): a candidate whose tenon is pinned takes the tenon's diameter, its
 *   place kept on the leg (`legAt`), the side along the tenon pin's world line (D4: the row's own side when on it, else the
 *   NEAREST face on it, `roundPinSides`' order for a staked joint; none → skipped), the row's depth and peg wood when its own
 *   side was kept, else the displaced pins' (D5, `staleSpec`).
 * - Then every candidate whose tenon is bare and row pinned is CLEARED (another leg's pin), unless its closure holds a pin that
 *   is not a candidate's; then each spec through `repinOne` (fu 1113 P4, P5 (A)), a joint already pinned skipped.
 * Returns `after` itself when nothing changed.
 */
export function staleLegPins(before: SloydDocument, after: SloydDocument, seatId: string): SloydDocument {
  const w0 = worldParts(before);
  // Only the pressed seat, and a copy of it whose rows the re-bore rewrote (final review, Important 1: a pin on ANOTHER seat is
  // not the button's to touch, and a press that changes nothing writes nothing, inv 4).
  const rows0 = new Map(w0.map((b) => [b.id, b.holes]));
  const ours = (b: Board) => b.id === seatId || (rows0.has(b.id) && rows0.get(b.id) !== b.holes);
  const j0 = tenonJoints(flatDocument(before));
  const legKey = (aId: string, tenon: string) => `${aId}\u0000${tenon}`;
  const seated0 = new Map<string, { tp: boolean; sp: boolean; seat: string }>();
  const kinds = new Map<string, Set<'t' | 'r'>>();
  const underPinnedTenon = new Set<string>();
  for (const j of j0) {
    const a = w0[j.a]!, b = w0[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    const tp = hasRoundPin(t), sp = hasSocketPin(r);
    seated0.set(legKey(a.id, j.tenon), { tp, sp, seat: b.id });
    if (tp !== sp && b.id === seatId) (kinds.get(b.id) ?? kinds.set(b.id, new Set()).get(b.id)!).add(tp ? 't' : 'r');
    if (tp) underPinnedTenon.add(legKey(b.id, r.id));
  }
  const signed = new Set([...kinds].filter(([, k]) => k.size === 2).map(([id]) => id));
  // D5's pool: every socket pin in `before` that no pinned tenon is seated in (the pins the button displaces), per socket part.
  const pool = new Map<string, HoleRow[]>();
  for (const b of w0) pool.set(b.id, b.holes.filter((r) => hasSocketPin(r) && !underPinnedTenon.has(legKey(b.id, r.id))));
  const w1 = worldParts(after);
  const candidates = tenonJoints(flatDocument(after)).filter((j) => {
    if (!ours(w1[j.b]!)) return false;
    const was = seated0.get(legKey(w1[j.a]!.id, j.tenon));
    return was === undefined || (signed.has(was.seat) && was.tp !== was.sp);
  });
  if (candidates.length === 0) return after;
  const isCandidate = new Set(candidates.map((j) => legKey(w1[j.a]!.id, j.tenon)));
  const specs: { a: string; t: string; b: string; r: string; spec: RoundPinSpec }[] = [];
  const clears: { a: string; t: string }[] = [];
  for (const j of candidates) {
    const a = w1[j.a]!, b = w1[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    if (hasRoundPin(t)) {
      const spec = staleSpec(after, a, t, b, r, pool.get(b.id) ?? []);
      if (spec) specs.push({ a: a.id, t: t.id, b: b.id, r: r.id, spec });
    } else if (hasSocketPin(r)) {
      const c = closureOf(after, a.id, t.id);
      if (c === null || typeof c === 'string') continue;
      const foreign = c.members.some((m) => {
        const h = halves(c, m);
        return !isCandidate.has(legKey(h.a.id, m.tenon)) && (hasRoundPin(h.t) || hasSocketPin(h.r));
      });
      if (!foreign) clears.push({ a: a.id, t: t.id });
    }
  }
  let doc = after;
  for (const c of clears) {
    const next = roundPinPlan(doc, c.a, c.t, null);
    if (next !== null && typeof next !== 'string') doc = next;
  }
  for (const p of specs) {
    const now = pinReading(doc, { a: p.a, t: p.t, b: p.b, r: p.r });
    if (now?.state === 'pinned') continue; // re-pinned with an earlier member of its closure
    doc = repinOne(doc, p.a, p.t, p.spec) ?? doc;
  }
  return doc;
}

/** fu 1120 (a) D4, D5: the pin of a re-seated joint planned from its LEG (tenon `t` of world part `a`, in row `r` of `b`), or null
 *  when no side of the socket part runs along the tenon pin's line. `pool`: the socket part's displaced pins (`staleLegPins`). */
function staleSpec(doc: SloydDocument, a: Board, t: RoundTenon, b: Board, r: HoleRow, pool: readonly HoleRow[]): RoundPinSpec | null {
  return lineSpecs(doc, a, t, b, r, pool)[0] ?? null;
}

/** Every pin spec along the tenon pin's world line, in `staleSpec`'s order of preference (its first is `staleSpec`): the row's own
 *  side when on the line, then every face on the line in `roundPinSides`' order; `nearestFirst` drops the row's own side from the
 *  front (fu 1120 (c) residue D3, `lineSides`: a half turn leaves a staked pin's own side on the line but facing away; a staked
 *  pin enters from one face only). Empty when the tenon has no pin hole. */
function lineSpecs(doc: SloydDocument, a: Board, t: RoundTenon, b: Board, r: HoleRow, pool: readonly HoleRow[], nearestFirst = false): RoundPinSpec[] {
  const h = roundPinHole(a, t);
  if (!h || t.pinAt === undefined || t.pinDiameter === undefined) return [];
  const line = dimAlong(b, worldDir(a, h.bit as V3));
  if (!line) return [];
  const at = legAt(frameOf(a, t, b, r), t.pinAt);
  const diameter = t.pinDiameter;
  const out: RoundPinSpec[] = [];
  const own = !nearestFirst && hasSocketPin(r) && r.pinAcross === line.dim;
  if (own) {
    out.push({ diameter, at, draw: 0, across: r.pinAcross!, from: r.pinFrom!,
      ...(r.pinDepth !== undefined ? { depth: r.pinDepth } : {}), ...(r.pegMaterial !== undefined ? { pegMaterial: r.pegMaterial } : {}) });
  }
  // A depth is a face's: a stopped pool takes this side's own stop, never a number typed from another face. No pool (nothing
  // displaced), as the default pin on a staked joint: stopped.
  const stopped = pool.every((x) => x.pinDepth !== undefined);
  const peg = pool.length > 0 && pool.every((x) => x.pegMaterial !== undefined && x.pegMaterial === pool[0]!.pegMaterial) ? pool[0]!.pegMaterial : undefined;
  for (const side of roundPinSides(doc, a.id, t.id, { diameter, at })) {
    if (side.across !== line.dim || (own && side.from === r.pinFrom)) continue;
    out.push({ diameter, at, draw: 0, across: side.across, from: side.from,
      ...(stopped && side.stoppedLength !== undefined ? { depth: side.stoppedLength } : {}), ...(peg !== undefined ? { pegMaterial: peg } : {}) });
  }
  return out;
}

/** The suggested pin diameter (spec R7), from the tenon alone (fu 1110 (f): the panel's "(suggested)" label reads it on every
 *  render, so it plans nothing): 1/4" (3/16" under a 5/8" tenon; metric 6 mm, 5 mm under 16 mm), stepped down by 1/16" (1 mm)
 *  until it is at most a third of the tenon's diameter, never below 1/16" (2 mm). */
export function suggestedRoundPin(t: Pick<RoundTenon, 'diameter'>, units: Units): number {
  const metric = units.display === 'metric-mm';
  const [step, floor] = metric ? [mm(1), mm(2)] : [1 / 16, 1 / 16];
  let diameter = metric ? (t.diameter < mm(16) - EPS ? mm(5) : mm(6)) : (t.diameter < 5 / 8 - EPS ? 3 / 16 : 1 / 4);
  while (diameter > t.diameter / 3 + EPS && diameter - step >= floor - EPS) diameter -= step;
  return diameter;
}

/**
 * The panel's pin from None (spec R7): `suggestedRoundPin`'s diameter; `at` half the tenon's engaged length in the socket, on the grid, at most 1/2"
 * (12 mm); no draw; the first side (`roundPinSides`' order) whose pin the plan accepts on the WHOLE closure, else the first side
 * (the store then refuses with its words). Null for a stale or unseated tenon.
 */
export function defaultRoundPin(doc: SloydDocument, tenonPartId: string, tenonId: string, units: Units): RoundPinSpec | null {
  const c = closureOf(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return null;
  const { diameter, at: atFace } = pinDefaults(c, units);
  const sides = roundPinSides(doc, tenonPartId, tenonId);
  // A staked joint's pin stops (K10) where its side leaves room; through otherwise, and on every other joint.
  const staked = obliqueJoint(doc, tenonPartId, tenonId);
  const spec = (s: (typeof sides)[number]): RoundPinSpec => ({ diameter, at: atFace, draw: 0, across: s.across, from: s.from,
    ...(staked && s.stoppedLength !== undefined ? { depth: s.stoppedLength } : {}) });
  const ok = sides.find((s) => typeof roundPinPlan(doc, tenonPartId, tenonId, spec(s)) !== 'string');
  return sides.length === 0 ? null : spec(ok ?? sides[0]!);
}

/** The Pin block's reading of a tenon (spec R7): null unless it is seated; else the target joint's stored pin as shown
 *  (`currentRoundPin`), its state (`roundPin`, null when neither half is pinned), whether the joint is reamed (no draw), the
 *  sides in order (`roundPinSides`). */
export function roundPinView(doc: SloydDocument, tenonPartId: string, tenonId: string): {
  stored: RoundPinSpec | null; state: ReturnType<typeof roundPin>; reamed: boolean; sides: ReturnType<typeof roundPinSides>;
  /** No Draw field (fu 1106, K8): the joint is reamed or staked. */
  noDraw: boolean;
  /** The SOCKETED part's wood, the pegs' unpicked wood (fu 1108, spec D4: the panel's sheet note). */
  socketMaterial: string;
} | null {
  const c = closureOf(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return null;
  const { a, t, b, r } = halves(c, c.members[0]!);
  const reamed = t.taper !== undefined || r.taper !== undefined;
  const noDraw = reamed || obliqueJoint(doc, tenonPartId, tenonId);
  // A joint that takes no draw shows its pin with none (fu 1106 K11, found in the browser check): a misaligned staked or reamed
  // joint's derived offset is not a draw, and carrying it into a re-pick would refuse the re-pin.
  const stored = currentRoundPin(doc, tenonPartId, tenonId);
  return { stored: stored !== null && noDraw ? { ...stored, draw: 0 } : stored, state: roundPin(a, t, b, r), reamed,
    noDraw, sides: roundPinSides(doc, tenonPartId, tenonId, stored ?? undefined), socketMaterial: b.material };
}

/**
 * The PIN FOLLOW (fu 1113, `docs/superpowers/specs/2026-12-17-sloyd-pin-follow-design.md`): `after` (the leg follow's result for
 * an edit of the world parts `legIds`, applied to `before`) with every round-tenon joint that the edit broke re-pinned through
 * the ONE writer, `roundPinPlan`. Pure; `followLegs` calls it last, inside the edit's own `edit()`.
 * - P2: a joint whose TENON part is one of `legIds` and which read pinned or drawbored in `before`; one already misaligned is
 *   left alone, and one still reading as before in the current document (unbroken, or re-pinned with an earlier closure) too.
 * - P3: the spec is the BEFORE pin as the panel shows it (`roundPinView`'s `stored`: no draw on a staked or reamed joint).
 * - P4: a refused STOPPED spec is tried once more at that side's stop for the stored pin (`roundPinSides`, fu 1116 (b);
 *   through where the side has no room).
 * - P5 (A), the user's ruling: a re-pin still refused is SKIPPED (the leg follow's rule): the joint keeps its keys and reads
 *   misaligned, and the edit is written. Returns `after` itself when nothing was re-pinned.
 */
export function followPins(before: SloydDocument, after: SloydDocument, legIds: Iterable<string>): SloydDocument {
  const ids = new Set(legIds);
  if (ids.size === 0 || after === before) return after;
  const w0 = worldParts(before);
  type Key = { a: string; t: string; b: string; r: string };
  const reading = pinReading;
  const same = (p: ReturnType<typeof roundPin>, q: ReturnType<typeof roundPin>) =>
    p !== null && q !== null && p.state === q.state && (p.state !== 'drawbored' || (q.state === 'drawbored' && Math.abs(p.draw - q.draw) <= 1e-6));
  let doc = after;
  for (const j of tenonJoints(flatDocument(before))) {
    const a0 = w0[j.a]!, b0 = w0[j.b]!;
    if (!ids.has(a0.id)) continue;
    const k: Key = { a: a0.id, t: j.tenon, b: b0.id, r: j.row };
    const was = reading(before, k);
    if (was === null || (was.state !== 'pinned' && was.state !== 'drawbored')) continue;
    if (same(was, reading(doc, k))) continue;
    // As the panel shows it (`roundPinView`): a staked or reamed joint's derived offset is not a draw (fu 1106 K11's finding).
    const spec = roundPinView(before, a0.id, j.tenon)?.stored ?? null;
    if (spec === null) continue;
    doc = repinOne(doc, a0.id, j.tenon, spec) ?? doc;
  }
  return doc;
}

/** fu 1113 P4 and P5 (A), shared by `followPins` and `followSocketPins`: `spec` through the ONE writer; a STOPPED spec that does
 *  not leave the joint pinned or drawbored once more at that side's stop for the stored pin (`roundPinSides`, fu 1116 (b); through
 *  where the side has no room); still not, null: the caller skips the joint. "Does not leave it pinned" is the joint's READING,
 *  not only a refusal (fu 1118's browser check): a spec equal to what is stored is the writer's no-op (the SAME document, no
 *  fault judged), so a pin already on the leg whose stop the edit left short would otherwise be "re-pinned" as it was. */
function repinOne(doc: SloydDocument, legId: string, tenonId: string, spec: RoundPinSpec): SloydDocument | null {
  const pinned = (d: SloydDocument | string | null): d is SloydDocument => {
    if (d === null || typeof d === 'string') return false;
    const p = roundPinView(d, legId, tenonId)?.state;
    return p?.state === 'pinned' || p?.state === 'drawbored';
  };
  let next = roundPinPlan(doc, legId, tenonId, spec);
  if (!pinned(next) && spec.depth !== undefined) {
    const side = roundPinSides(doc, legId, tenonId, spec).find((x) => x.across === spec.across && x.from === spec.from);
    next = roundPinPlan(doc, legId, tenonId, { ...spec, depth: side?.stoppedLength });
  }
  if (pinned(next) && !keepsPinned(doc, next)) {
    // fu 1127: a closure re-pin (linked legs share one pin) re-plans every member row's stop from the target's bearing, so a
    // partner whose joint reads pinned or drawbored in `doc` (AFTER the edit: one the edit broke reads misaligned and is not kept)
    // can come back 1/16" off its stored depth (a snap), which `keepsPinned` refuses. Its stored depth put back, re-judged: the
    // partner keeps its pin, the target its new stop.
    const kept = keptDepths(doc, next);
    if (kept !== next && pinned(kept) && keepsPinned(doc, kept)) return kept;
  }
  return pinned(next) && keepsPinned(doc, next) ? next : null;
}

/** fu 1127: `next` with every socket row whose joint read pinned or drawbored in `doc` given back its stored `pinDepth` there (a
 *  row with no stored depth, or one not pinned going in, is `next`'s). Keyed by where the rows are STORED (`rowsKey`), so every
 *  world copy of a shared seat gets the same rows (`mapWorld` refuses copies written differently; review finding). Returns `next`
 *  itself when no depth differs. */
/** Where a world part's hole rows are stored: its Shape (`holes` is a shared link field, inv 45), else its record. */
const rowsKey = (doc: SloydDocument, b: Board): string => b.shape ?? storageKey(doc, b.id) ?? b.id;

function keptDepths(doc: SloydDocument, next: SloydDocument): SloydDocument {
  const w = worldParts(doc);
  const held = new Map<string, number>();
  for (const j of tenonJoints(flatDocument(doc))) {
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon), r = b.holes.find((x) => x.id === j.row);
    if (!t || !r || r.pinDepth === undefined) continue;
    const p = roundPin(a, t, b, r);
    if (p !== null && (p.state === 'pinned' || p.state === 'drawbored')) held.set(rowsKey(doc, b) + '\x00' + r.id, r.pinDepth);
  }
  let changed = false;
  const out = mapWorld(next, (ws) => ws.map((b) => {
    let touched = false;
    const holes = b.holes.map((r) => {
      const d = held.get(rowsKey(next, b) + '\x00' + r.id);
      if (d === undefined || r.pinDepth === undefined || r.pinDepth === d) return r;
      touched = true;
      return { ...r, pinDepth: d };
    });
    if (!touched) return b;
    changed = true;
    return { ...b, holes };
  }));
  return changed ? out : next;
}

/** fu 1120 (c) D4 (leg turns spec): every joint that reads pinned or drawbored in `doc` reads the same in `next`: its state, its
 *  draw, and both halves' stored pin fields on the WORLD parts (a re-pin moves no part, so these are its pin's place and side in
 *  the room), numbers within 1e-9 (a staked pin's `pinTurn`/`pinTilt` are re-derived). A re-pin that moves one is dropped by
 *  `repinOne`: the measured case was a linked leg's re-pin rewriting its Shape's tenon keys, which moved its untouched copy's pin.
 *  A joint misaligned going in (the one being re-pinned, a seat follow's re-bored rows) is free to change. */
function keepsPinned(doc: SloydDocument, next: SloydDocument): boolean {
  if (next === doc) return true;
  const pins = (d: SloydDocument) => {
    const w = worldParts(d);
    const out = new Map<string, { state: string; draw: number; fields: [string, unknown][] }>();
    for (const j of tenonJoints(flatDocument(d))) {
      const a = w[j.a]!, b = w[j.b]!;
      const t = tenonsOf(a).find((x) => x.id === j.tenon), r = b.holes.find((x) => x.id === j.row);
      if (!t || !r) continue;
      const p = roundPin(a, t, b, r);
      if (p === null) continue;
      const own = (x: object) => Object.entries(x).filter(([k]) => k.startsWith('pin') || k === 'pegMaterial').sort(([p1], [q1]) => p1.localeCompare(q1));
      out.set([a.id, j.tenon, b.id, j.row].join('\x00'), { state: p.state, draw: p.state === 'drawbored' ? p.draw : 0, fields: [...own(t), ...own(r)] });
    }
    return out;
  };
  const same = (x: unknown, y: unknown) => (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= 1e-9 : x === y);
  const was = pins(doc), now = pins(next);
  for (const [k, p] of was) {
    if (p.state !== 'pinned' && p.state !== 'drawbored') continue;
    const q = now.get(k);
    if (!q || q.state !== p.state || !same(q.draw, p.draw) || q.fields.length !== p.fields.length
      || q.fields.some(([f, v], i) => f !== p.fields[i]![0] || !same(v, p.fields[i]![1]))) return false;
  }
  return true;
}

/** A seated round joint's pin reading in `doc` by ids (`roundPin`), or null: a part, tenon or row gone, or not seated there. */
function pinReading(doc: SloydDocument, k: { a: string; t: string; b: string; r: string }): ReturnType<typeof roundPin> {
  const w = worldParts(doc);
  const a = w.find((x) => x.id === k.a), b = w.find((x) => x.id === k.b);
  const t = a && tenonsOf(a).find((x) => x.id === k.t), r = b?.holes.find((x) => x.id === k.r);
  return a && b && t && r ? roundPin(a, t, b, r) : null;
}

/**
 * The RE-BORE's pin follow (fu 1118, `docs/superpowers/specs/2026-12-18-sloyd-rebore-pins-design.md`): `after` (Bore leg sockets'
 * re-bore of `before`) with every pinned joint the re-bore touched re-pinned through the ONE writer, `roundPinPlan`. Pure;
 * `boreLegSockets` calls it before its `edit()`.
 * - D2: a joint seated in the current document and reading misaligned there; one SEATED in `before` and not pinned or
 *   drawbored there (half, misaligned) is left alone: the button did not break it. One unseated in `before` (its socket stale
 *   after a seat edit) is re-pinned: its pin was chosen. A joint the re-bore did not touch reads as it did, so these two
 *   readings alone leave it alone (no "changed" test: a leg patch that moves no tenon field could still break a pin).
 * - D3, D4: every such joint is staked (Bore leg sockets bores leaning legs only), so the spec is the stored pin kept on the LEG
 *   (`pinOnLeg`), no draw.
 * - D5: fu 1113's P4 and P5 (A) (`repinOne`). Returns `after` itself when nothing was re-pinned and no side remapped.
 * - fu 1119 (final review): `rows`, when given, limits the follow to joints in those socket rows (the seat follow's re-bored
 *   groups). A seat EDIT is not only a re-bore: the same edit can misalign another joint (a plumb drawbore), which D3's
 *   premise does not cover and which must keep its pin and draw.
 */
export function followSocketPins(before: SloydDocument, after: SloydDocument, rows?: ReadonlySet<string>, lineRows?: ReadonlySet<string>): SloydDocument {
  if (after === before) return after;
  // fu 1117: a seat turned (or put in another posture) carries its rows' pin sides in its OWN frame, so a stored side now faces
  // another way in the room; every re-bored pin row of such a part first takes the face now facing where it did (`turnedSide`),
  // ALL at once, so a closure (linked legs, one pin) is planned from sides that agree (one at a time: "the pin in two places").
  const w0 = new Map(worldParts(before).map((b) => [b.id, b]));
  const remap = new Map<string, Map<string, Pick<HoleRow, 'pinAcross' | 'pinFrom'>>>();
  for (const b1 of worldParts(after)) {
    for (const r of b1.holes) {
      if (rows !== undefined && !rows.has(r.id)) continue;
      const side = turnedSide(w0.get(b1.id), b1, r.id);
      if (side) remap.set(b1.id, (remap.get(b1.id) ?? new Map()).set(r.id, side));
    }
  }
  let doc = remap.size === 0 ? after : mapWorld(after, (ws) => ws.map((b) => {
    const m = remap.get(b.id);
    return m ? { ...b, holes: b.holes.map((r) => (m.has(r.id) ? { ...r, ...m.get(r.id)! } : r)) } : b;
  }));
  const lines = lineRows ?? new Set<string>();
  doc = repinRows(before, doc, (row) => rows === undefined || rows.has(row));
  if (lines.size === 0) return doc;
  // fu 1120 (c) residue D3 (assembly-legs spec, amended at build): a leg an assembly's turn or mirror carried sits in its re-bored
  // row with the row's OLD side, which may no longer run along its pin (a quarter turn) or face it (a half turn: a staked pin
  // enters from one face only). Only a joint the re-bore left NOT pinned is touched (one it left pinned keeps its face: a far-face pin
  // keeps its world side, final review finding 4). Every such row's side is set ALL at once (one row at a time, each re-pin met
  // its neighbours' stale pins: "meets") to the NEAREST face on the tenon pin's world line, then re-pinned kept on the leg. A joint
  // this does not pin fails the whole carry (`lineJointsHeld`; the caller then writes the op alone, review finding 1).
  const pending = lineJoints(before, doc, lines).filter((k) => !reads(doc, k));
  return pending.length === 0 ? doc : repinRows(before, lineSides(doc, pending), (row) => pending.some((k) => k.r === row));
}

/** The re-pin pass of `followSocketPins` (fu 1118): every joint on a row `take` accepts that reads `misaligned` now and read pinned
 *  or drawbored in `before` (or was not seated there) is re-pinned kept on the leg (`pinOnLeg`, `repinOne`). */
function repinRows(before: SloydDocument, doc0: SloydDocument, take: (row: string) => boolean): SloydDocument {
  let doc = doc0;
  const w1 = worldParts(doc);
  for (const j of tenonJoints(flatDocument(doc))) {
    const a1 = w1[j.a]!, b1 = w1[j.b]!;
    if (!take(j.row)) continue; // fu 1119: not a row the seat follow re-bored
    const k = { a: a1.id, t: j.tenon, b: b1.id, r: j.row };
    if (pinReading(doc, k)?.state !== 'misaligned') continue; // pinned already (an earlier closure), half or no pin
    const was = pinReading(before, k);
    if (was !== null && was.state !== 'pinned' && was.state !== 'drawbored') continue;
    const spec = pinOnLeg(doc, a1.id, j.tenon);
    if (spec === null) continue;
    doc = repinOne(doc, a1.id, j.tenon, spec) ?? doc;
  }
  return doc;
}

type JointKey = { a: string; t: string; b: string; r: string };
/** The joint reads pinned or drawbored. */
const reads = (doc: SloydDocument, k: JointKey) => { const s = pinReading(doc, k)?.state; return s === 'pinned' || s === 'drawbored'; };

/** fu 1120 (c) residue D3: the joints on `lineRows` (as `doc` seats them) that read pinned or drawbored in `before`, both halves pinned. */
function lineJoints(before: SloydDocument, doc: SloydDocument, lineRows: ReadonlySet<string>): JointKey[] {
  const w = worldParts(doc);
  const out: JointKey[] = [];
  for (const j of tenonJoints(flatDocument(doc))) {
    if (!lineRows.has(j.row)) continue;
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon), r = b.holes.find((x) => x.id === j.row);
    if (!t || !r || !hasRoundPin(t) || !hasSocketPin(r)) continue;
    const k = { a: a.id, t: j.tenon, b: b.id, r: j.row };
    if (reads(before, k)) out.push(k);
  }
  return out;
}

/** fu 1120 (c) residue D1: an assembly's turn or mirror left leg `legId`'s joints as they read: every round tenon of it seated in
 *  `before` is seated in `after` (in any row) with the same pin reading (pinned, drawbored by the same draw, half, misaligned or
 *  none). A rigid swap of legs whose pins agree (a half turn of a stool whose diagonal legs share a pin) is such a case: nothing
 *  to follow, so nothing is re-bored (inv 4). */
export function legJointsKept(before: SloydDocument, after: SloydDocument, legId: string): boolean {
  const readings = (doc: SloydDocument) => {
    const w = worldParts(doc);
    const out = new Map<string, string>();
    for (const j of tenonJoints(flatDocument(doc))) {
      const a = w[j.a]!, b = w[j.b]!;
      if (a.id !== legId) continue;
      const t = tenonsOf(a).find((x) => x.id === j.tenon), r = b.holes.find((x) => x.id === j.row);
      if (!t || !r) continue;
      const p = roundPin(a, t, b, r);
      out.set(j.tenon, p === null ? 'none' : p.state === 'drawbored' ? `drawbored:${p.draw.toFixed(9)}` : p.state);
    }
    return out;
  };
  const r0 = readings(before), r1 = readings(after);
  // A leg with no seated round tenon has nothing to compare: not "kept" (review finding 3), so its sockets are carried.
  return r0.size > 0 && [...r0].every(([t, s]) => r1.get(t) === s);
}

/** fu 1120 (c) residue D3: `doc` with each joint `ks`'s row set to the NEAREST face on its tenon pin's world line (`lineSpecs`,
 *  nearest first): the side only, as `turnedSide`; a stopped pin's
 *  depth is the re-pin's (`repinOne` retries at the side's own stop). */
function lineSides(doc: SloydDocument, ks: readonly JointKey[]): SloydDocument {
  const w = worldParts(doc);
  const sides = new Map<string, Map<string, Pick<HoleRow, 'pinAcross' | 'pinFrom'>>>();
  for (const k of ks) {
    const a = w.find((x) => x.id === k.a), b = w.find((x) => x.id === k.b);
    const t = a && tenonsOf(a).find((x) => x.id === k.t), r = b?.holes.find((x) => x.id === k.r);
    if (!a || !b || !t || !r) continue;
    const spec = lineSpecs(doc, a, t, b, r, [r], true)[0];
    if (spec) sides.set(b.id, (sides.get(b.id) ?? new Map()).set(r.id, { pinAcross: spec.across, pinFrom: spec.from }));
  }
  if (sides.size === 0) return doc;
  return mapWorld(doc, (ws) => ws.map((b) => {
    const m = sides.get(b.id);
    return m ? { ...b, holes: b.holes.map((r) => (m.has(r.id) ? { ...r, ...m.get(r.id)! } : r)) } : b;
  }));
}

/** fu 1120 (c) residue D2: every joint on `lineRows` that read pinned or drawbored in `before` still does in `doc` (a carried leg
 *  not seated in its row any more is the caller's test). */
export function lineJointsHeld(before: SloydDocument, doc: SloydDocument, lineRows: ReadonlySet<string>): boolean {
  return lineJoints(before, doc, lineRows).every((k) => reads(doc, k));
}

/** A side's world direction: the world axis index its dimension runs along (`axisFrame`, the ONE turn table) and its sign. */
function sideDirection(b: Board, across: Dimension, from: CutFrom): [number, number] | null {
  const i = axisFrame(b).findIndex((m) => m.dim === across);
  if (i < 0) return null;
  const m = axisFrame(b)[i]!;
  return [i, (from === 'max' ? 1 : -1) * (m.reversed ? -1 : 1)];
}

/** fu 1117: when the socket part `b1`'s frame turned since `b0` (the BEFORE world part), the side of row `rowId`'s stored pin
 *  that faces the same world way as the stored side did; null when nothing turned, no pin is stored, or no side matches. */
function turnedSide(b0: Board | undefined, b1: Board, rowId: string): Pick<HoleRow, 'pinAcross' | 'pinFrom'> | null {
  const r0 = b0?.holes.find((r) => r.id === rowId);
  if (!b0 || !r0 || r0.pinAcross === undefined || r0.pinFrom === undefined) return null;
  if (b0.rotation === b1.rotation && b0.posture === b1.posture) return null;
  const want = sideDirection(b0, r0.pinAcross, r0.pinFrom);
  if (!want) return null;
  for (const across of DIMENSION_ORDER) {
    for (const from of ['min', 'max'] as const) {
      const d = sideDirection(b1, across, from);
      if (d && d[0] === want[0] && d[1] === want[1]) return across === r0.pinAcross && from === r0.pinFrom ? null : { pinAcross: across, pinFrom: from };
    }
  }
  return null;
}
