import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, RoundTenon, SloydDocument } from './types';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { stoolDocument } from './stoolFixture';
import { isSocketOf, legsUnder, socketPlan } from './legSockets';
import { builtTenons, roundPinFaults, shoulderAt } from './roundTenons';
import { socketPinFarWall, socketPinFaults, socketPinHole } from './socketPins';
import { roundPin, seatedIn } from './tenonJoints';
import { fromWorld, toWorld } from './snapPoints';

// fu 1106 (staked pins spec K4, K8; plan Task 4): the recogniser measures between bore LINES. The stool fixture's four raked and
// splayed legs, bored at 1" with tenons (straight), one leg pinned by hand: a level pin along the seat's width.
type V = [number, number, number];
const sub = (a: readonly number[], b: readonly number[]): V => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const unit = (a: readonly number[]): V => { const l = Math.hypot(a[0]!, a[1]!, a[2]!); return [a[0]! / l, a[1]! / l, a[2]! / l]; };
const w = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const local = (b: Board, p: readonly number[]): V => { const q = fromWorld(b, p); return [q.length, q.width, q.thickness]; };

function bored(): SloydDocument {
  const doc = stoolDocument();
  const seat = worldParts(doc).find((b) => b.name === 'Seat')!;
  const p = socketPlan(doc, seat.id, 1, true);
  if (typeof p === 'string') throw new Error(p);
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}

/** The pinned pair: the seat's row pinned across its width from min, 3/4" up the bore, stopped a diameter + 1/16" past the far
 *  wall; the leg's tenon pinned on the same LINE, its angles and station worked here from the world geometry. */
function pinned(shift = 0) {
  const doc = bored();
  const parts = worldParts(doc);
  const seat0 = parts.find((b) => b.name === 'Seat')!;
  const leg = legsUnder(parts, seat0)[0]!;
  const t0 = builtTenons(leg)[0]!;
  const i = seat0.holes.findIndex((r) => isSocketOf(seat0, r, leg));
  // In from the seat's NEARER width edge (the far one would bore into the other legs' sockets).
  const probe: HoleRow = { ...seat0.holes[i]!, pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'width', pinFrom: 'min' };
  const near = socketPinFarWall(seat0, probe)! < seat0.width / 2 ? 'min' : 'max';
  const row0: HoleRow = { ...probe, pinFrom: near };
  const far = socketPinFarWall(seat0, row0)!;
  const row: HoleRow = { ...row0, pinDepth: far + 0.25 + 1 / 16 };
  const seat: Board = { ...seat0, holes: seat0.holes.map((r, j) => (j === i ? row : r)) };
  // The socket pin's world line.
  const sh = socketPinHole(seat, row)!;
  const P = w(seat, sh.centre);
  const d = unit(sub(w(seat, [sh.centre[0] + sh.bit[0], sh.centre[1] + sh.bit[1], sh.centre[2] + sh.bit[2]]), P));
  // The leg's axis, outward toward the tenon's tip, from its shoulder.
  const sAt = shoulderAt(leg, t0);
  const k = t0.end === 'max' ? 1 : -1;
  const S = w(leg, [sAt, leg.width / 2, leg.thickness / 2]);
  const u = unit(sub(w(leg, [sAt + k, leg.width / 2, leg.thickness / 2]), S));
  // The crossing on the axis (closest points of the two lines).
  const r0 = sub(S, P), a = dot(u, u), b = dot(u, d), c = dot(d, d), dd = dot(u, r0), e = dot(d, r0);
  const s = (b * e - c * dd) / (a * c - b * b);
  // The pin's direction in the leg's frame, then its angles: Φ = atan2(thickness, width) folded into (−45, 135], tilt toward tip.
  let p = sub(local(leg, [P[0] + d[0], P[1] + d[1], P[2] + d[2]]), local(leg, P));
  let phi = (Math.atan2(p[2], p[1]) * 180) / Math.PI;
  if (phi > 135 || phi <= -45) { p = [-p[0], -p[1], -p[2]]; phi = (Math.atan2(p[2], p[1]) * 180) / Math.PI; }
  const tilt = (Math.asin(k * p[0]) * 180) / Math.PI;
  const across = phi <= 45 ? 'width' : 'thickness';
  const turn = phi <= 45 ? phi : phi - 90;
  const t: RoundTenon = { ...t0, pinDiameter: 0.25, pinAt: s + shift, pinAcross: across, pinTurn: turn, pinTilt: tilt };
  const legP: Board = { ...leg, tenons: (leg.tenons ?? []).map((x) => (x.id === t0.id ? t : x)) };
  return { seat, row, leg: legP, t, turn, tilt };
}

describe('roundPin between bore lines (K4, K8)', () => {
  it('the fixture is a staked joint: seated, both halves clean, the pin truly oblique', () => {
    const { seat, row, leg, t, turn, tilt } = pinned();
    expect(seatedIn(leg, t, seat, row)).toBe(true);
    expect(socketPinFaults(seat, row)).toEqual([]);
    expect(roundPinFaults(leg, t)).toEqual([]);
    expect(Math.abs(turn) + Math.abs(tilt)).toBeGreaterThan(5);
  });

  it('a staked leg pinned by hand reads pinned', () => {
    const { seat, row, leg, t } = pinned();
    expect(roundPin(leg, t, seat, row)).toEqual({ state: 'pinned' });
  });

  it('a 1/32" offset along the axis reads misaligned on an oblique joint (no draw)', () => {
    for (const sh of [1 / 32, -1 / 32]) {
      const { seat, row, leg, t } = pinned(sh);
      expect(roundPinFaults(leg, t)).toEqual([]);
      expect(roundPin(leg, t, seat, row)).toEqual({ state: 'misaligned' });
    }
  });

  it('a changed rake misaligns, never throws', () => {
    const { seat, row, leg, t } = pinned();
    const turned: RoundTenon = { ...t, pinTurn: (t.pinTurn ?? 0) + 3 };
    const l2: Board = { ...leg, tenons: (leg.tenons ?? []).map((x) => (x.id === t.id ? turned : x)) };
    expect(roundPin(l2, turned, seat, row)).toEqual({ state: 'misaligned' });
  });
});
