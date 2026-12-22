import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createBoard, cutHoleRims, holeVoid, partGeometry, stockChecks } from '../document/document';
import { holeRing } from '../document/holes';
import { radiusAlong, type Hole } from '../document/holes';
import { socketPinFaults } from '../document/socketPins';
import { mortisePinFaults } from '../document/mortises';
import { geometryBoard, shapedPart } from '../document/profiles';
import type { Board, HoleRow, Mortise } from '../document/types';
import { bodyMesh, drawsAsBox, holeMesh, holesMesh, mortisesMesh, partMesh } from './grainTiling';

// fu 1122 (pin crossings spec D2–D4; plan Task 6): a pin's wall drawn over wood only, a window in its cavity's wall, watertight.

type V = [number, number, number];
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

const SOCKETS: [string, Board, number?][] = [
  ['square, through pin', leg()],
  ['square, stopped pin', leg({ pinDepth: 1.4 })],
  ['square, from max', leg({ pinFrom: 'max' })],
  ['tilted (staked seat), through pin', seat()],
  ['tilted, stopped pin', seat({ pinDepth: 6 })],
  ['reamed', leg({ taper: 4 })],
  // r/R = 1/2: the loop's sides at exactly ±30° = 4 columns of 48 from its centre (the cam window's measured case): loop
  // vertices ON column lines, collinear in 3D with that column's top and far vertices
  ['square, r/R = 1/2', leg({ diameter: 0.5 })],
  // fu 1122's review, scenarios A and B: tilted sockets whose windows a window-wide clearance refused (the mesh fell back to
  // a whole wall while the pin was trimmed: 96 unmatched edges). A's r/R is 0.8: earcut's long triangles reached 0.011" into
  // the pin's bore (measured 2026-12-18); zipped column by column (fu 1122 (a)) it is held to the sweep's 1/512" below.
  ['tilted, review scenario A', seat({ pinDiameter: 0.8, pinAt: 1.1, pinAcross: 'width' }), 1 / 512],
  ['tilted, review scenario B', seat({ tiltAlong: 0.4, pinAt: 0.2, pinAcross: 'width', depth: 1.2 })],
  // a wide pin, r/R = 0.8: windows of ±53° plus their margins, nearly meeting round the back
  // The walls are flat facets of curved surfaces, so they cross by a hair at the loop: held to 1/512" (the sweep below). Every
  // other case is held to 1e-3.
  ['square, r/R = 0.8', leg({ pinDiameter: 0.6, pinAt: 0.5, depth: 1.25 }), 1 / 512],
];
const MORTISES: [string, Board][] = [
  ['plain', mortised()],
  ['from max', mortised({ pinFrom: 'max' })],
  ['stopped', mortised({ pinDepth: 1.25 })],
  ['round-ended', mortised({ ends: 'round', long: 2.5 })],
  ['stepped', mortised({ haunchSide: 'max', haunchLong: 0.5, haunchDepth: 0.25 })],
  // the pin 0.2 in from the mouth (spans 0.075–0.325): its loop straddles the L's split diagonal F–K (mouth corner at the far
  // end, length 9, to the step floor's inner corner, length 11 at depth 1/4: depth 1/8 under the pin), so only the merged L
  // can hold the window
  ['stepped, pin near the mouth', mortised({ haunchSide: 'max', haunchLong: 0.5, haunchDepth: 0.25, pinAt: 0.2 })],
  ['a pair', mortised({ pinSpacing: 1 })],
  ['a staggered pair', mortised({ pinSpacing: 1, pinStagger: 0.25, depth: 1.25 })],
  ['through', mortised({ through: true })],
  // fu 750, 753: a flared one's long walls are trapezoids; a pin near the bottom, where the slant tells most
  ['flared', mortised({ flare: 0.25 })],
  ['flared, pin low and to one end', mortised({ flare: 0.25, pinAt: 0.8, pinOffset: 0.7 })],
  ['flared, pin low and to the other end', mortised({ flare: 0.25, pinAt: 0.8, pinOffset: -0.7 })],
  ['flared, through', mortised({ through: true, flare: 0.25 })],
  ['flared, a pair', mortised({ flare: 0.125, pinSpacing: 1 })],
];

/** Mesh (centred on the part; X its length, Y its thickness, Z its width: an unturned flat part) to part-local. */
const local = (b: Board, q: readonly number[]): V => [q[0]! + b.length / 2, q[2]! + b.width / 2, q[1]! + b.thickness / 2];
const tris = (p: Float32Array) => { const out: V[][] = []; for (let i = 0; i < p.length; i += 9) out.push([[p[i]!, p[i + 1]!, p[i + 2]!], [p[i + 3]!, p[i + 4]!, p[i + 5]!], [p[i + 6]!, p[i + 7]!, p[i + 8]!]]); return out; };
const area = (t: V[]) => { const a = t[1]!.map((x, i) => x - t[0]![i]!), c = t[2]!.map((x, i) => x - t[0]![i]!); return Math.hypot(a[1]! * c[2]! - a[2]! * c[1]!, a[2]! * c[0]! - a[0]! * c[2]!, a[0]! * c[1]! - a[1]! * c[0]!) / 2; };
const N = 24;
/** The area of a mesh's triangles whose (part-local) points lie in `f`, by barycentric sampling. */
function areaIn(b: Board, p: Float32Array, f: (q: V) => boolean): number {
  let s = 0;
  for (const t of tris(p)) {
    let hit = 0; let n = 0;
    for (let i = 0; i <= N; i += 1) for (let j = 0; i + j <= N; j += 1) {
      const k = N - i - j;
      n += 1;
      if (f(local(b, [0, 1, 2].map((d) => (i * t[0]![d]! + j * t[1]![d]! + k * t[2]![d]!) / N)))) hit += 1;
    }
    s += area(t) * hit / n;
  }
  return s;
}
const unit = (p: readonly number[]): V => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return [p[0]! / l, p[1]! / l, p[2]! / l]; };
/** Strictly inside a bore's air (1e-3 in from its true wall and its ends: a chord between two wall vertices sags inside it). */
function inBore(h: Hole, tol = 1e-3): (q: V) => boolean {
  const b = unit(h.bit);
  const len = h.through ? h.reach * Math.hypot(...h.bit) : h.depth;
  return (q) => {
    const w = [q[0] - h.centre[0], q[1] - h.centre[1], q[2] - h.centre[2]];
    const s = w[0]! * b[0] + w[1]! * b[1] + w[2]! * b[2];
    const r = Math.hypot(w[0]! - s * b[0], w[1]! - s * b[1], w[2]! - s * b[2]);
    return s > tol && s < len - tol && r < radiusAlong(h, s) - tol;
  };
}

/** mortiseWatertight.test.ts' criterion: every directed edge, as the Float32 numbers the GPU receives, matched by its reverse. */
function unmatchedEdges(board: Board): number {
  const { bodies, holes, mortises } = partGeometry(board);
  for (const body of bodies) expect(drawsAsBox(board, body, holes)).toBe(false);
  const meshes = shapedPart(geometryBoard(board)) ? [partMesh(board, bodies, holes).positions] : bodies.map((body) => bodyMesh(board, body, holes, bodies).positions);
  const h = holesMesh(board, holes, bodies, stockChecks(board));
  if (h) meshes.push(h.positions);
  const m = mortisesMesh(board, mortises, bodies);
  if (m) meshes.push(m.positions);
  const count = new Map<string, number>();
  for (const p of meshes) {
    const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
    for (let t = 0; t < p.length / 9; t += 1) {
      const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
      for (let e = 0; e < 3; e += 1) { const edge = `${k[e]}|${k[(e + 1) % 3]}`; count.set(edge, (count.get(edge) ?? 0) + 1); }
    }
  }
  let unmatched = 0;
  for (const [edge, n] of count) { const [a, b] = edge.split('|'); if ((count.get(`${b}|${a}`) ?? 0) !== n) unmatched += 1; }
  return unmatched;
}

describe('a socket pin (D2, D3)', () => {
  for (const [name, b, tol] of SOCKETS) {
    it(`${name}: the pin's wall none in the socket's air, the socket's wall none in the pin's bore, watertight`, () => {
      expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
      const { holes, bodies } = partGeometry(b);
      const sock = holes.find((h) => h.row === 's')!; const pin = holes.find((h) => h.row === 'pin:s')!;
      expect(pin.crossing).toBeDefined();
      const checks = stockChecks(b);
      const pm = holeMesh(b, pin, bodies, checks).positions; const sm = holeMesh(b, sock, bodies, checks).positions;
      expect(areaIn(b, pm, inBore(sock, tol))).toBe(0);
      expect(areaIn(b, sm, inBore(pin, tol))).toBe(0);
      // and the walls are still there: the pin's over the wood on both sides, the socket's around the windows
      expect(areaIn(b, pm, (q) => !inBore(sock)(q))).toBeGreaterThan(0.1);
      expect(unmatchedEdges(b)).toBe(0);
    });
  }
});

/** How far a mesh's points (sampled) reach into a bore's air: the least of the distances in from its wall and its two ends. */
function reachInto(b: Board, p: Float32Array, h: Hole): number {
  const u = unit(h.bit);
  const len = h.through ? h.reach * Math.hypot(...h.bit) : h.depth;
  let d = 0;
  for (const t of tris(p)) for (let i = 0; i <= 12; i += 1) for (let j = 0; i + j <= 12; j += 1) {
    const k = 12 - i - j;
    const q = local(b, [0, 1, 2].map((x) => (i * t[0]![x]! + j * t[1]![x]! + k * t[2]![x]!) / 12));
    const w = [q[0] - h.centre[0], q[1] - h.centre[1], q[2] - h.centre[2]];
    const s = w[0]! * u[0] + w[1]! * u[1] + w[2]! * u[2];
    const r = Math.hypot(w[0]! - s * u[0], w[1]! - s * u[1], w[2]! - s * u[2]);
    d = Math.max(d, Math.min(s, len - s, radiusAlong(h, s) - r));
  }
  return d;
}

// fu 1122 (a): a window's triangles zipped column by column (`windowTriangles`), never across many columns. Earcut's long flat
// triangles cut chords through the curved wall into a wide pin's bore: up to 0.023" on this sweep (measured 2026-12-19, seat r/R
// 0.9 at tilt 0.4); zipped, 0.0010", about one 48-gon facet's own sag on a 1" socket (0.0011"). Held to 1/512".
describe('a wide pin\'s window stays out of its bore (fu 1122 (a))', () => {
  it('square, tilted and reamed sockets, r/R 0.3 to 0.9, both pin directions on a staked seat', () => {
    const out: string[] = []; let n = 0;
    for (const f of [0.3, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9]) {
      const cases: [string, Board][] = [];
      for (const taper of [undefined, 3]) for (const tiltAcross of [undefined, 0.2]) {
        cases.push([`leg r/R ${f} taper ${taper} tilt ${tiltAcross}`, leg({ depth: 1.25, pinAt: 0.6, pinDiameter: 0.75 * f, ...(taper ? { taper } : {}), ...(tiltAcross ? { tiltAcross } : {}) })]);
      }
      for (const tiltAlong of [0.2, 0.4]) for (const pinAcross of ['length', 'width'] as const) cases.push([`seat r/R ${f} tilt ${tiltAlong} ${pinAcross}`, seat({ pinDiameter: f, tiltAlong, pinAcross })]);
      for (const [name, b] of cases) {
        expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
        const { holes, bodies } = partGeometry(b);
        const sock = holes.find((h) => h.row === 's')!; const pin = holes.find((h) => h.row === 'pin:s')!;
        if (!pin.crossing || !sock.windows) continue;
        n += 1;
        const d = reachInto(b, holeMesh(b, sock, bodies, stockChecks(b)).positions, pin);
        if (d > 1 / 512) out.push(`${name}: ${d.toFixed(4)}`);
      }
    }
    expect(out).toEqual([]);
    expect(n).toBe(56);
  });
});

describe('a mortise pin (D2, D4)', () => {
  /** The pocket's air, 1e-3 in from its walls, from its shape's corners (an untilted mortise: an axis-aligned box). */
  const inPocket = (b: Board) => {
    const m = partGeometry(b).mortises[0]!;
    const pts = [...m.mouth, ...m.bottom];
    const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]!))); const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i]!)));
    return (q: V) => q.every((x, i) => x > lo[i]! + 1e-3 && x < hi[i]! - 1e-3);
  };
  for (const [name, b] of MORTISES) {
    it(`${name}: the pin's wall none in the pocket, the cheeks none in the pin's bore, watertight`, () => {
      expect(mortisePinFaults(b, b.mortises![0]!)).toEqual([]);
      const { holes, bodies, mortises } = partGeometry(b);
      const pins = holes.filter((h) => h.row === 'pin:m');
      const checks = stockChecks(b);
      const mm = mortisesMesh(b, mortises, bodies)!.positions;
      for (const pin of pins) {
        expect(pin.crossing).toBeDefined();
        expect(areaIn(b, holeMesh(b, pin, bodies, checks).positions, inPocket(b))).toBe(0);
        expect(areaIn(b, mm, inBore(pin))).toBe(0);
      }
      expect(unmatchedEdges(b)).toBe(0);
    });
  }
});

describe('rims and X-ray (D4, D5)', () => {
  const segs = (ring: readonly (readonly number[])[]) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!]);
  it('a crossing pin\'s rims: its mouth and far rings, then each loop closed (inv 16: the meeting is drawn)', () => {
    for (const b of [leg(), seat({ pinDepth: 6 }), mortised()]) {
      const pin = partGeometry(b).holes.find((h) => h.row.startsWith('pin:'))!;
      const rims = cutHoleRims(b, pin, stockChecks(b));
      expect(rims).toEqual([...segs(holeRing(pin, 0)), ...segs(holeRing(pin, pin.depth)), ...segs(pin.crossing!.entry), ...segs(pin.crossing!.exit)]);
    }
  });
  it('a crossing pin\'s void: two pieces, mouth to entry and exit to far, open at both loops; the socket\'s void whole', () => {
    for (const b of [leg(), leg({ pinDepth: 1.4 }), mortised()]) {
      const g = partGeometry(b);
      const pin = g.holes.find((h) => h.row.startsWith('pin:'))!;
      const far = holeRing(pin, pin.depth);
      expect(holeVoid(b, pin)).toEqual([
        { walls: [holeRing(pin, 0), pin.crossing!.entry], caps: [{ outer: holeRing(pin, 0) }] },
        { walls: [pin.crossing!.exit, far], caps: [{ outer: far }] },
      ]);
    }
    const g = partGeometry(leg());
    const sock = g.holes.find((h) => h.row === 's')!;
    expect(holeVoid(leg(), sock)).toEqual([{ walls: [holeRing(sock, 0), holeRing(sock, sock.depth)], caps: [{ outer: holeRing(sock, 0) }, { outer: holeRing(sock, sock.depth) }] }]);
  });
});

describe('past WINDOW_HALF (fu 1122): a pin nearly as wide as its socket is drawn as before, its socket whole, watertight', () => {
  it('r/R ≈ 0.987', () => {
    const b = leg({ pinDiameter: 0.74, depth: 1.25 });
    expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
    expect(partGeometry(b).holes.find((h) => h.row === 'pin:s')!.crossing).toBeUndefined();
    expect(unmatchedEdges(b)).toBe(0);
  });
});

describe('byte identity: a cavity no pin crosses is drawn as on master (hashes taken on master e8955e49, 2026-12-18)', () => {
  const hash = (a: Float32Array | undefined) => (a ? createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16) : 'none');
  const noPin = { pinDiameter: undefined, pinAt: undefined, pinAcross: undefined, pinFrom: undefined };
  const cases: [string, Board, string, string][] = [
    ['socket', leg(noPin), '782a8579db7e344d', 'none'],
    ['staked', seat(noPin), 'f0fa29f6faca50cc', 'none'],
    ['reamed', leg({ ...noPin, taper: 4 }), '0f23b36824e60fd9', 'none'],
    ['mortise', mortised({ pinDiameter: undefined, pinAt: undefined, pinFrom: undefined }), 'none', 'c5e9133f791d93b2'],
    ['stepped', mortised({ pinDiameter: undefined, pinAt: undefined, pinFrom: undefined, haunchSide: 'max', haunchLong: 0.5, haunchDepth: 0.25 }), 'none', '8f27fe5fb5f803f3'],
  ];
  for (const [name, b, holesHash, mortisesHash] of cases) {
    it(name, () => {
      const g = partGeometry(b);
      expect(hash(holesMesh(b, g.holes, g.bodies, stockChecks(b))?.positions)).toBe(holesHash);
      expect(hash(mortisesMesh(b, g.mortises, g.bodies)?.positions)).toBe(mortisesHash);
    });
  }
});
