import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { partGeometry } from './bodies';
import { holeDrawingTagged, mortiseDrawingSegments } from './holeDrawing';
import { radiusAlong, type Hole } from './holes';
import { fromWorld } from './snapPoints';
import type { Board, HoleRow, Mortise } from './types';
import type { V3 } from './angleCuts';

// fu 1122 D6 (pin crossings drawn spec E2; plan Task 2): Plans draws no pin line in its cavity's air and no cavity line in the
// pin's bore, and draws each loop. Fixtures as pinCrossings.test.ts'.

const SOCKET: HoleRow = {
  id: 's', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10, count: 1,
  pitch: 0, acrossFrom: 'min', inset: 0.75, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min',
};
const leg = (r: Partial<HoleRow> = {}): Board => createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, holes: [{ ...SOCKET, ...r }] });
const STAKED: HoleRow = {
  id: 's', face: 'thickness', from: 'min', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 3, count: 1,
  pitch: 0, acrossFrom: 'min', inset: 3, tiltAlong: 0.2, pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'length', pinFrom: 'min',
};
const seat = (r: Partial<HoleRow> = {}): Board => createBoard({ id: 'seat', name: 'Seat', length: 14, width: 14, thickness: 1.5, holes: [{ ...STAKED, ...r }] });
const MORTISE: Mortise = {
  id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2,
  short: 0.25, depth: 1, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min',
};
const mortised = (m: Partial<Mortise> = {}): Board => createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [{ ...MORTISE, ...m } as Mortise] });

const sub = (p: readonly number[], q: readonly number[]): V3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dot = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const unit = (p: readonly number[]): V3 => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return [p[0]! / l, p[1]! / l, p[2]! / l]; };
const radial = (h: Hole, q: readonly number[]) => { const b = unit(h.bit); const w = sub(q, h.centre); const s = dot(w, b); return { r: Math.hypot(w[0] - s * b[0], w[1] - s * b[1], w[2] - s * b[2]), s, w }; };
const local = (b: Board, v: readonly number[]): V3 => { const q = fromWorld(b, v as [number, number, number]); return [q.length, q.width, q.thickness]; };

const TOL = 1e-6;
/** Strictly inside a socket's air (its wall's span and radius, less TOL). */
const inSocket = (h: Hole) => (q: V3) => {
  const { r, s, w } = radial(h, q);
  const a = ['length', 'width', 'thickness'].indexOf(h.axis);
  const axial = w[a]! * h.dir;
  if (!(axial > TOL)) return false;
  if (h.through ? !(axial < h.reach - TOL) : !(s < h.depth - TOL)) return false;
  return r < radiusAlong(h, s) - TOL;
};
/** Strictly inside an axis-aligned mortise's box (its mouth and bottom corners' extent, less TOL). */
const inMortise = (b: Board, id: string) => {
  const m = partGeometry(b).mortises.find((x) => x.id === id)!;
  const pts = [...m.mouth, ...m.bottom];
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]!))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i]!)));
  return (q: V3) => [0, 1, 2].every((i) => q[i]! > lo[i]! + TOL && q[i]! < hi[i]! - TOL);
};
/** Strictly inside a pin's bore. */
const inBore = (pin: Hole) => (q: V3) => { const { r, s } = radial(pin, q); return r < pin.radius - TOL && s > TOL && s < (pin.through ? pin.reach : pin.depth) - TOL; };

/** Total length of the segments (world) whose board-local sample points satisfy `f`, 400 samples each. */
function lengthIn(b: Board, segs: readonly { A: readonly number[]; E: readonly number[] }[], f: (q: V3) => boolean): number {
  let sum = 0;
  for (const { A, E } of segs) {
    const len = Math.hypot(E[0]! - A[0]!, E[1]! - A[1]!, E[2]! - A[2]!);
    const N = 400;
    for (let i = 0; i < N; i += 1) {
      const t = (i + 0.5) / N;
      if (f(local(b, [0, 1, 2].map((k) => A[k]! + t * (E[k]! - A[k]!))))) sum += len / N;
    }
  }
  return sum;
}

const VIEWS: [string, number[]][] = [['front', [0, 0, 1]], ['side', [1, 0, 0]], ['top', [0, 1, 0]], ['iso', unit([1, 1, 1])]];
/** A pin's WALL lines (its silhouettes, along its bit): its loops' chords sag into the cavity by their sagitta, as any drawn rim. */
const alongBit = (b: Board, pin: Hole) => (l: { A: readonly number[]; E: readonly number[] }) => {
  const d = unit(sub(local(b, l.E), local(b, l.A))); const u = unit(pin.bit);
  return Math.abs(Math.abs(dot(d, u)) - 1) < 1e-9;
};
const pinOf = (b: Board, id: string) => partGeometry(b).holes.find((h) => h.row === `pin:${id}`)!;
const sockOf = (b: Board, id: string) => partGeometry(b).holes.find((h) => h.row === id && h.index === 0)!;

const SOCKETS: [string, Board][] = [
  ['square socket', leg()], ['stopped pin', leg({ pinDepth: 1.4 })], ['staked seat', seat()], ['reamed socket', leg({ taper: 4, depth: 1.0625 })],
];
const MORTISES: [string, Board][] = [
  ['plain mortise', mortised()], ['from max', mortised({ pinFrom: 'max' })], ['stopped pin', mortised({ pinDepth: 1.2 })],
];

describe('Plans: a crossed socket pin (fu 1122 D6, E2)', () => {
  it.each(SOCKETS)('%s: no pin line in the socket\'s air, no socket line in the pin\'s bore, in every view', (_, b) => {
    const pin = pinOf(b, 's'); const sock = sockOf(b, 's');
    expect(pin.crossing).toBeDefined();
    let seen = 0;
    for (const [, toward] of VIEWS) {
      const lines = holeDrawingTagged(b, toward);
      const walls = lines.filter((l) => l.row === pin.row && alongBit(b, pin)(l));
      seen += walls.length;   // none looking down the pin
      expect(lengthIn(b, walls, inSocket(sock))).toBeLessThan(1e-9);
      expect(lengthIn(b, lines.filter((l) => l.row === 's'), inBore(pin))).toBeLessThan(1e-9);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('worked: on the square leg, the front view drew 1.41" of pin line in the socket (2 × 0.707) before; the loops are drawn', () => {
    const b = leg(); const pin = pinOf(b, 's'); const sock = sockOf(b, 's');
    for (const [, toward] of VIEWS) {
      const mine = holeDrawingTagged(b, toward).filter((l) => l.row === pin.row);
      // every loop segment: both ends on the pin's cylinder and the socket's
      const onLoop = mine.filter((l) => [l.A, l.E].every((v) => { const q = local(b, v); return Math.abs(radial(pin, q).r - pin.radius) < 1e-9 && Math.abs(radial(sock, q).r - sock.radius) < 1e-9; }));
      expect(onLoop.length).toBe(2 * 96);
    }
  });
});

describe('Plans: a crossed mortise pin (fu 1122 D6, E2)', () => {
  it.each(MORTISES)('%s: no pin line in the mortise\'s air, no mortise line in the pin\'s bore', (_, b) => {
    const pin = pinOf(b, 'm');
    expect(pin.crossing).toBeDefined();
    for (const [, toward] of VIEWS) {
      expect(lengthIn(b, holeDrawingTagged(b, toward).filter((l) => l.row === pin.row), inMortise(b, 'm'))).toBeLessThan(1e-9);
      expect(lengthIn(b, mortiseDrawingSegments(b, toward), inBore(pin))).toBeLessThan(1e-9);
    }
  });

  it('a pair and a staggered pair: every pin\'s lines out of the air', () => {
    for (const b of [mortised({ pinSpacing: 1 }), mortised({ pinSpacing: 1, pinStagger: 0.25 })]) {
      const pins = partGeometry(b).holes.filter((h) => h.row === 'pin:m');
      for (const [, toward] of VIEWS) {
        const lines = holeDrawingTagged(b, toward).filter((l) => l.row === 'pin:m');
        expect(lengthIn(b, lines, inMortise(b, 'm'))).toBeLessThan(1e-9);
        for (const pin of pins) if (pin.crossing) expect(lengthIn(b, mortiseDrawingSegments(b, toward), inBore(pin))).toBeLessThan(1e-9);
      }
    }
  });

  it('each loop: 96 segments on the cheek, or ONE seen edge-on (R2)', () => {
    const b = mortised(); const pin = pinOf(b, 'm');
    const onCheek = (v: readonly number[]) => { const q = local(b, v); return Math.min(Math.abs(q[2] - 0.625), Math.abs(q[2] - 0.875)) < 1e-9 && Math.abs(radial(pin, q).r - pin.radius) < 1e-9; };
    const counts = VIEWS.map(([, toward]) => holeDrawingTagged(b, toward).filter((l) => l.row === pin.row && onCheek(l.A) && onCheek(l.E)).length);
    // the pin runs along thickness; a view square to it sees each cheek edge-on: one segment per loop
    expect(counts.some((c) => c === 2)).toBe(true);
    expect(counts.some((c) => c === 2 * 96)).toBe(true);
    expect(counts.every((c) => c === 2 || c === 2 * 96)).toBe(true);
  });
});

describe('Plans: what does not change (master snapshots, taken before fu 1122 D6)', () => {
  it.each([...SOCKETS, ...MORTISES])('%s, visibleOnly: as master (a clean pin draws no wall and no loop)', (_, b) => {
    expect(VIEWS.map(([, t]) => [holeDrawingTagged(b, t, true), mortiseDrawingSegments(b, t, true)])).toMatchSnapshot();
  });
  it('a pin too wide to cross (r/R ≈ 0.987): as master', () => {
    const b = leg({ pinDiameter: 0.74, depth: 1.25 });
    expect(pinOf(b, 's').crossing).toBeUndefined();
    expect(VIEWS.map(([, t]) => holeDrawingTagged(b, t))).toMatchSnapshot();
  });
});
