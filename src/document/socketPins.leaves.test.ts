import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { socketPinFaults, socketPinHole } from './socketPins';
import { holeInstances, radiusAlong } from './holes';
import type { Board, HoleRow } from './types';

// fu 1122 (b): `leaves-socket` judges the pin across the whole socket, not on its axis alone. The socketPins.test fixture: a
// 20 x 1-1/2 x 1-1/2 leg, a 3/4" blind socket 1-1/16" deep in its width-min face at length 10, a 1/4" pin across the thickness.
const ROW: HoleRow = {
  id: 's', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75,
};
const PIN = { pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min' } as const;
const leg = (r: Partial<HoleRow> = {}): Board =>
  createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, holes: [{ ...ROW, ...PIN, ...r }] });
const leaves = (r: Partial<HoleRow> = {}) => { const b = leg(r); return socketPinFaults(b, b.holes[0]!).includes('leaves-socket'); };

/** The sampling oracle: some point of the pin's surface lies inside the socket's (infinite) wall and outside the socket's solid:
 *  above the mouth face, past a blind socket's floor (square to the bit), or past a through socket's far face. */
function oracle(b: Board): boolean {
  const r = b.holes[0]!, h = holeInstances(b, r)[0]!, pin = socketPinHole(b, r)!;
  const len = Math.hypot(...h.bit), u = h.bit.map((x) => x / len);
  const e = pin.bit, rad = pin.radius, a = r.pinAt as number;
  const s = h.centre.map((c, i) => c + a * u[i]!);
  // Two unit vectors square to the pin (it runs along a part axis).
  const v1 = e[0] !== 0 ? [0, 1, 0] : [1, 0, 0], v2 = [e[1]! * v1[2]! - e[2]! * v1[1]!, e[2]! * v1[0]! - e[0]! * v1[2]!, e[0]! * v1[1]! - e[1]! * v1[0]!];
  const L = h.through ? Infinity : h.depth;
  for (let ti = -200; ti <= 200; ti += 1) {
    const t = ti * 0.01;
    for (let k = 0; k < 96; k += 1) {
      const phi = (k / 96) * 2 * Math.PI;
      const p = s.map((c, i) => c + t * e[i]! + rad * (Math.cos(phi) * v1[i]! + Math.sin(phi) * v2[i]!));
      const d = p.map((c, i) => c - h.centre[i]!);
      const z = d[0]! * u[0]! + d[1]! * u[1]! + d[2]! * u[2]!;
      const rho = Math.hypot(d[0]! - z * u[0]!, d[1]! - z * u[1]!, d[2]! - z * u[2]!);
      if (rho > radiusAlong(h, Math.max(0, z))) continue;
      if (p[1]! < 0 || p[1]! > b.width || z > L) return true;
    }
  }
  return false;
}

describe('leaves-socket across the socket (fu 1122 (b))', () => {
  it('untilted: the old axis tests, unchanged (a ± r inside the socket)', () => {
    expect(leaves({ pinAt: 0.125 })).toBe(true);
    expect(leaves({ pinAt: 0.13 })).toBe(false);
    expect(leaves({ pinAt: 0.93 })).toBe(false);
    expect(leaves({ pinAt: 0.94 })).toBe(true);
  });
  it('tilted ACROSS the pin: the pin, parallel to the face, breaks it once a·cos α ≤ r (the old r / sin θ = r passed it)', () => {
    const r = { tiltAlong: 0.5, pinAt: 0.135 };
    expect(oracle(leg(r))).toBe(true);
    expect(leaves(r)).toBe(true);
    expect(leaves({ tiltAlong: 0.5, pinAt: 0.16 })).toBe(false);
  });
  it('tilted IN the pin\'s plane, blind: past the floor at the wall (a + R·cot θ + r / sin θ), clean on the axis', () => {
    // On the axis the pin's reach is a + r / sin θ; across the socket the wall adds R·cot θ.
    // Measured: at tilt 0.3 the old test passed 0.83–0.93; the oracle finds the pin past the floor there.
    const r = { tiltAcross: 0.3, pinAt: 0.88 };
    expect(oracle(leg(r))).toBe(true);
    expect(leaves(r)).toBe(true);
    expect(leaves({ tiltAcross: 0.3, pinAt: 0.75 })).toBe(false);
  });
  it('reamed: the wall narrows toward the floor, so the deepest point is solved on the cone (a straight wall would fault this pin)', () => {
    // Measured: tilt 0.5 with a 6° taper, the straight-wall bound faulted 0.736–0.762; the oracle finds the pin inside.
    const r = { tiltAcross: 0.5, taper: 6, pinAt: 0.75 };
    expect(oracle(leg(r))).toBe(false);
    expect(leaves(r)).toBe(false);
  });
  it('through and tilted: the far face by the same rule as the mouth', () => {
    const r = { depth: 'through' as const, tiltAlong: 0.5, pinAt: 1.55 };
    expect(oracle(leg(r))).toBe(true);
    expect(leaves(r)).toBe(true);
  });
  it('the decider agrees with the sampling oracle wherever the answer does not change within 0.01" of pinAt', () => {
    const odd: string[] = [];
    let n = 0, out = 0;
    for (const depth of [1.0625, 'through' as const]) for (const tiltAlong of [0, 0.2, 0.5, -0.4]) for (const tiltAcross of [0, 0.15, 0.3, -0.25])
      for (const pinFrom of ['min', 'max'] as const) for (const taper of [undefined, 2]) for (let at = 0.05; at < 1.6; at += 0.05) {
        if (taper !== undefined && depth === 'through') continue;
        const r: Partial<HoleRow> = { depth, tiltAlong, tiltAcross, pinFrom, pinAt: at, ...(taper !== undefined ? { taper } : {}) };
        const b = leg(r);
        if (!socketPinHole(b, b.holes[0]!)) continue;
        const mine = leaves(r);
        if (leaves({ ...r, pinAt: at - 0.01 }) !== mine || leaves({ ...r, pinAt: at + 0.01 }) !== mine) continue;
        n += 1; if (mine) out += 1;
        if (oracle(b) !== mine) odd.push(JSON.stringify(r) + ' decider=' + mine);
      }
    expect(odd).toEqual([]);
    expect(n).toBeGreaterThan(400);
    expect(out).toBeGreaterThan(50);
    expect(n - out).toBeGreaterThan(50);
  }, 120000);
});
