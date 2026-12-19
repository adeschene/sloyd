import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { partGeometry } from './bodies';
import { socketPinFaults } from './socketPins';
import { mortisePinFaults } from './mortises';
import { holeRing, radiusAlong, type Hole } from './holes';
import { boreSpan, cavitySpan, crossingLoops, withCrossings, windowTriangles } from './pinCrossings';
import type { Board, HoleRow, Mortise } from './types';
import type { V3 } from './angleCuts';

// fu 1122 (pin crossings spec D1; plan Task 1): where a drawn pin crosses its socket or mortise, two loops index-aligned with the
// pin's mouth ring, entry first; the socket hole and the mortise shape carry the same loops as `windows`.

/** A 20 × 1-1/2 × 1-1/2 leg; a 3/4" blind socket 1-1/16" deep in its width-min face at length 10, its 1/4" pin through the
 *  thickness 1/2" in (round pins spec R3's fixture). */
const SOCKET: HoleRow = {
  id: 's', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10, count: 1,
  pitch: 0, acrossFrom: 'min', inset: 0.75, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min',
};
const leg = (r: Partial<HoleRow> = {}): Board => createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, holes: [{ ...SOCKET, ...r }] });
/** The staked seat (staked pins spec's fixture): a 1" through socket from the underside, tilted 0.2 per inch along the length,
 *  its 1/4" pin along +length from the length-min face, 3/4" in along the bit. */
const STAKED: HoleRow = {
  id: 's', face: 'thickness', from: 'min', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 3, count: 1,
  pitch: 0, acrossFrom: 'min', inset: 3, tiltAlong: 0.2, pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'length', pinFrom: 'min',
};
const seat = (r: Partial<HoleRow> = {}): Board => createBoard({ id: 'seat', name: 'Seat', length: 14, width: 14, thickness: 1.5, holes: [{ ...STAKED, ...r }] });
/** The drawbore pins spec's leg: a 2 × 1/4 × 1 mortise in its width-min face at length 10, its 1/4" pin through the thickness. */
const MORTISE: Mortise = {
  id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2,
  short: 0.25, depth: 1, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min',
};
const mortised = (m: Partial<Mortise> = {}): Board => createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [{ ...MORTISE, ...m } as Mortise] });

const sub = (p: readonly number[], q: readonly number[]): V3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dot = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const unit = (p: readonly number[]): V3 => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return [p[0]! / l, p[1]! / l, p[2]! / l]; };
/** Distance from q to a hole's axis line, and q's distance along the unit bit from the mouth centre. */
const radial = (h: Hole, q: readonly number[]) => { const b = unit(h.bit); const w = sub(q, h.centre); const s = dot(w, b); return { r: Math.hypot(w[0] - s * b[0], w[1] - s * b[1], w[2] - s * b[2]), s }; };

const pinOf = (b: Board, id: string) => partGeometry(b).holes.find((h) => h.row === `pin:${id}`)!;
const sockOf = (b: Board, id: string) => partGeometry(b).holes.find((h) => h.row === id)!;

/** Every loop vertex k on the pin's generator k (radius r about its axis, same angle as ring vertex k) and on the socket's wall. */
function onBoth(pin: Hole, cavityOn: (q: V3) => number): void {
  const ring = holeRing(pin, 0);
  for (const loop of [pin.crossing!.entry, pin.crossing!.exit]) {
    expect(loop).toHaveLength(ring.length);
    loop.forEach((q, k) => {
      const d = sub(q, ring[k]!);
      const along = dot(d, unit(pin.bit));
      // on generator k: q − ring[k] is along the bit, no sideways part
      expect(Math.hypot(d[0] - along * unit(pin.bit)[0], d[1] - along * unit(pin.bit)[1], d[2] - along * unit(pin.bit)[2])).toBeLessThan(1e-9);
      expect(Math.abs(cavityOn(q as V3))).toBeLessThan(1e-9);
    });
  }
}

describe('a socket crossing (D1)', () => {
  it('a square socket: two loops on the pin and on the socket wall, entry first, the socket carrying both', () => {
    const b = leg();
    expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
    const pin = pinOf(b, 's'); const sock = sockOf(b, 's');
    onBoth(pin, (q) => radial(sock, q).r - sock.radius);
    const t = (q: readonly number[]) => dot(sub(q, pin.centre), unit(pin.bit));
    // every entry vertex nearer the mouth than every exit vertex
    expect(Math.max(...pin.crossing!.entry.map(t))).toBeLessThan(Math.min(...pin.crossing!.exit.map(t)));
    // worked: generator k sits x = 0.125·cos θ off the socket's axis along the length and meets the wall at thickness
    // 0.75 − √(0.375² − x²); the nearest, x = 0 (θ = ±90°, ring vertices 12 and 36 of 48), at 0.75 − 0.375
    expect(Math.min(...pin.crossing!.entry.map(t))).toBeCloseTo(0.75 - 0.375, 3);
    expect(sock.windows).toHaveLength(2);
    expect(sock.windows![0]).toBe(pin.crossing!.entry);
    expect(sock.windows![1]).toBe(pin.crossing!.exit);
  });

  it('a stopped pin crosses too (its far wall ahead of its end)', () => {
    const b = leg({ pinDepth: 1.4 });   // the far wall 1-1/8" + d (stops-short), 0.1" of skin (breaks-out)
    expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
    const pin = pinOf(b, 's');
    expect(pin.through).toBe(false);
    onBoth(pin, (q) => radial(sockOf(b, 's'), q).r - 0.375);
  });

  it('a TILTED socket (the staked seat): on the tilted cylinder', () => {
    const b = seat();
    expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
    const sock = sockOf(b, 's');
    onBoth(pinOf(b, 's'), (q) => radial(sock, q).r - 0.5);
    expect(sock.windows).toHaveLength(2);
  });

  it('a REAMED socket: on the cone (`radiusAlong`)', () => {
    const b = leg({ taper: 4, depth: 1.0625 });
    expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
    const sock = sockOf(b, 's');
    expect(sock.taper).toBeDefined();
    onBoth(pinOf(b, 's'), (q) => { const { r, s } = radial(sock, q); return r - radiusAlong(sock, s); });
  });

  it('a socket with no pin, and every other hole: no keys at all', () => {
    const b = leg({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined, pinFrom: undefined });
    for (const h of partGeometry(b).holes) { expect('windows' in h).toBe(false); expect('crossing' in h).toBe(false); }
  });
});

describe('a mortise crossing (D1)', () => {
  /** On a long wall's plane: the cheek at thickness 0.625 (wall 0) or 0.875 (wall 2). */
  const onCheek = (q: V3) => Math.min(Math.abs(q[2] - 0.625), Math.abs(q[2] - 0.875));
  it('a plain mortise: loops on its two cheeks, the shape carrying them', () => {
    const b = mortised();
    expect(mortisePinFaults(b, b.mortises![0]!)).toEqual([]);
    const pin = pinOf(b, 'm');
    onBoth(pin, onCheek);
    expect(pin.crossing!.entry.every((q) => Math.abs(q[2] - 0.625) < 1e-12)).toBe(true);
    expect(pin.crossing!.exit.every((q) => Math.abs(q[2] - 0.875) < 1e-12)).toBe(true);
    const shape = partGeometry(b).mortises[0]!;
    expect(shape.windows).toEqual([pin.crossing!.entry, pin.crossing!.exit]);
  });

  it('from the max side the entry is the far cheek', () => {
    const pin = pinOf(mortised({ pinFrom: 'max' }), 'm');
    expect(pin.crossing!.entry.every((q) => Math.abs(q[2] - 0.875) < 1e-12)).toBe(true);
  });

  it('round-ended, stepped, a pair and a staggered pair', () => {
    const cases: Partial<Mortise>[] = [
      { ends: 'round', long: 2.5 },
      { haunchSide: 'max', haunchLong: 0.5, haunchDepth: 0.25 },
      { pinSpacing: 1 },
      { pinSpacing: 1, pinStagger: 0.25, depth: 1.25 },
    ];
    for (const c of cases) {
      const b = mortised(c);
      expect(mortisePinFaults(b, b.mortises![0]!), JSON.stringify(c)).toEqual([]);
      const pins = partGeometry(b).holes.filter((h) => h.row === 'pin:m');
      for (const pin of pins) onBoth(pin, onCheek);
      expect(partGeometry(b).mortises[0]!.windows).toHaveLength(2 * pins.length);
    }
  });

  it('an unpinned mortise: no key', () => {
    expect('windows' in partGeometry(mortised({ pinDiameter: undefined, pinAt: undefined, pinFrom: undefined })).mortises[0]!).toBe(false);
  });
});

describe('the guard: no crossing unless every generator pierces both walls inside the cavity', () => {
  it('a pin whose generators miss the socket is left as it was (the same object)', () => {
    const b = leg();
    const g = partGeometry(b);
    const sock = { ...g.holes.find((h) => h.row === 's')!, windows: undefined };
    delete (sock as { windows?: unknown }).windows;
    const pin = { ...g.holes.find((h) => h.row === 'pin:s')!, centre: [12, 0.5, 0] as V3 };
    delete (pin as { crossing?: unknown }).crossing;
    const [s2, p2] = withCrossings([sock, pin], []).holes;
    expect(s2).toBe(sock);
    expect(p2).toBe(pin);
  });

  it('a pin that would end inside the socket is left as it was', () => {
    const g = partGeometry(leg());
    const sock = { ...g.holes.find((h) => h.row === 's')! };
    delete (sock as { windows?: unknown }).windows;
    const pin = { ...g.holes.find((h) => h.row === 'pin:s')!, through: false, depth: 0.7, reach: 0.7 };
    delete (pin as { crossing?: unknown }).crossing;
    const [s2, p2] = withCrossings([sock, pin], []).holes;
    expect(s2).toBe(sock);
    expect(p2).toBe(pin);
  });

  it('a pin whose ring pokes out past the socket\'s mouth (some loop points above the face) is left as it was', () => {
    const g = partGeometry(leg());
    const sock = { ...g.holes.find((h) => h.row === 's')! };
    delete (sock as { windows?: unknown }).windows;
    // the pin's axis 0.1" in from the socket's mouth face (width 0): its ring reaches width −0.025, above the face
    const pin = { ...g.holes.find((h) => h.row === 'pin:s')!, centre: [10, 0.1, 0] as V3 };
    delete (pin as { crossing?: unknown }).crossing;
    const [s2, p2] = withCrossings([sock, pin], []).holes;
    expect(s2).toBe(sock);
    expect(p2).toBe(pin);
  });

  it('a pin running into a round-ended mortise\'s half circle is left as it was', () => {
    // long 2.5, short 1/4: the flat run is ±1.125 about length 10; a pin at 11.05 reaches 11.175, inside the rectangle's 11.25
    const g = partGeometry(mortised({ ends: 'round', long: 2.5 }));
    const shape = { ...g.mortises[0]! };
    delete (shape as { windows?: unknown }).windows;
    const pin = { ...g.holes.find((h) => h.row === 'pin:m')!, centre: [11.05, 0.5, 0] as V3 };
    delete (pin as { crossing?: unknown }).crossing;
    const r = withCrossings([pin], [shape]);
    expect(r.holes[0]).toBe(pin);
    expect(r.mortises[0]).toBe(shape);
  });

  it('a pin nearly as wide as its socket (windows past WINDOW_HALF) is left as it was', () => {
    // two columns of 48 are 15°: WINDOW_HALF is 75°. r/R = 0.37/0.375 ≈ 0.987: the loop's sides asin 0.987 ≈ 80.6° from its
    // centre, past it
    const b = leg({ pinDiameter: 0.74, depth: 1.25 });
    expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
    expect(pinOf(b, 's').crossing).toBeUndefined();
    expect('windows' in sockOf(b, 's')).toBe(false);
    // r/R = 0.8 (≈53°) is within it
    expect(pinOf(leg({ pinDiameter: 0.6, depth: 1.25 }), 's').crossing).toBeDefined();
  });
});

describe("fu 1122's review: the window layout and the pairing", () => {
  it('a socket with no pin sharing an id with a pinned mortise: the mortise pin pairs with its mortise (separate takeId scopes)', () => {
    const b = createBoard({
      id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5,
      holes: [{ ...SOCKET, id: 'x', station: 4, pinDiameter: undefined, pinAt: undefined, pinAcross: undefined, pinFrom: undefined } as HoleRow],
      mortises: [{ ...MORTISE, id: 'x' } as Mortise],
    });
    expect(b.holes[0]!.id).toBe('x'); expect(b.mortises![0]!.id).toBe('x');
    const g = partGeometry(b);
    expect(g.holes.find((h) => h.row === 'pin:x')!.crossing).toBeDefined();
    expect(g.mortises[0]!.windows).toHaveLength(2);
    expect('windows' in g.holes.find((h) => h.row === 'x')!).toBe(false);
  });

  it('a hole no pin crosses, beside a crossed pair, comes back as the SAME object', () => {
    const plain: Hole = { ...partGeometry(leg()).holes.find((h) => h.row === 's')!, row: 'other', crossing: undefined, windows: undefined };
    delete (plain as { crossing?: unknown }).crossing; delete (plain as { windows?: unknown }).windows;
    const raw = withCrossings([...partGeometry(leg({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined, pinFrom: undefined } as Partial<HoleRow>)).holes, plain], []);
    expect(raw.holes[1]).toBe(plain);
    const b = leg();
    const g = partGeometry(b);
    const sock = g.holes.find((h) => h.row === 's')!; const pin = g.holes.find((h) => h.row === 'pin:s')!;
    const strip = (h: Hole): Hole => { const c = { ...h }; delete (c as { crossing?: unknown }).crossing; delete (c as { windows?: unknown }).windows; return c; };
    const out = withCrossings([strip(sock), plain, strip(pin)], []);
    expect(out.holes[1]).toBe(plain);
    expect(out.holes[0]!.windows).toHaveLength(2);
  });

  // The review's scenarios A and B: a tilted socket's top and far rows slope along the face planes, so a window-wide clearance
  // (the highest top vertex, the lowest far vertex over the window's columns) refused windows whose loop clears the rows at its
  // own X; withCrossings then attached loops the mesh would not cut. Both are laid out now, per loop vertex.
  for (const [name, r] of [
    ['A: tilted 0.2, a 0.8 pin across the width 1.1 in', { pinDiameter: 0.8, pinAt: 1.1, pinAcross: 'width' }],
    ['B: tilted 0.4, a 1/4 pin across the width 0.2 in, blind 1.2', { tiltAlong: 0.4, pinAt: 0.2, pinAcross: 'width', depth: 1.2 }],
  ] as [string, Partial<HoleRow>][]) {
    it(`scenario ${name}: crossed`, () => {
      const b = seat(r);
      expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
      const g = partGeometry(b);
      expect(g.holes.find((h) => h.row === 'pin:s')!.crossing).toBeDefined();
      expect(g.holes.find((h) => h.row === 's')!.windows).toHaveLength(2);
    });
  }
});


describe('the printed-line solvers (fu 1122 D6, design E1)', () => {
  const near = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
  const pinLen = (pin: Hole) => (pin.through ? pin.reach : pin.depth);
  const lerp = (a: readonly number[], e: readonly number[], f: number): V3 => [0, 1, 2].map((i) => a[i]! + f * (e[i]! - a[i]!)) as V3;
  const CASES: [string, Board, string][] = [
    ['square socket', leg(), 's'], ['stopped pin', leg({ pinDepth: 1.4 }), 's'], ['staked seat', seat(), 's'],
    ['reamed socket', leg({ taper: 4, depth: 1.0625 }), 's'], ['plain mortise', mortised(), 'm'], ['from max', mortised({ pinFrom: 'max' }), 'm'],
  ];

  it.each(CASES)('%s: crossingLoops at 48 are the crossing loops; the cavity is recorded', (_, b, id) => {
    const pin = pinOf(b, id);
    expect(pin.crossing).toBeDefined();
    const c = pin.crossing!;
    expect(id === 's' ? 'socket' in c.cavity && c.cavity.socket.row === 's' : 'mortise' in c.cavity && c.cavity.mortise.id === 'm').toBe(true);
    const l = crossingLoops(pin, 48);
    l.entry.forEach((q, k) => expect(near(q, c.entry[k]!)).toBeLessThan(1e-12));
    l.exit.forEach((q, k) => expect(near(q, c.exit[k]!)).toBeLessThan(1e-12));
  });

  it.each(CASES)('%s: crossingLoops at 96 lie on the pin and on the cavity; each generator\'s cavitySpan ends at its loops', (_, b, id) => {
    const pin = pinOf(b, id);
    const l = crossingLoops(pin, 96);
    expect(l.entry).toHaveLength(96); expect(l.exit).toHaveLength(96);
    const ring = holeRing(pin, 0, 96);
    const u = unit(pin.bit); const L = pinLen(pin);
    ring.forEach((p, k) => {
      const e = [p[0] + L * u[0], p[1] + L * u[1], p[2] + L * u[2]];
      const s = cavitySpan(pin, p, e)!;
      expect(near(lerp(p, e, s[0]), l.entry[k]!)).toBeLessThan(1e-9);
      expect(near(lerp(p, e, s[1]), l.exit[k]!)).toBeLessThan(1e-9);
      expect(radial(pin, l.entry[k]!).r - pin.radius).toBeCloseTo(0, 9);
    });
    // on the cavity: a socket's wall (cone or cylinder), a mortise's cheek planes
    const sock = id === 's' ? sockOf(b, 's') : null;
    for (const q of [...l.entry, ...l.exit]) {
      if (sock) { const { r, s } = radial(sock, q); expect(Math.abs(r - radiusAlong(sock, s))).toBeLessThan(1e-9); }
      else expect(Math.min(Math.abs(q[2] - 0.625), Math.abs(q[2] - 0.875))).toBeLessThan(1e-9);
    }
  });

  it('worked: the square leg\'s pin generator on the socket\'s axis plane enters at 0.75 − 0.375', () => {
    const pin = pinOf(leg(), 's');
    const p = holeRing(pin, 0)[12]!;
    expect(Math.abs(p[0] - 10)).toBeLessThan(1e-12);   // ring vertex 12 of 48 sits on length 10: x = 0
    const u = unit(pin.bit); const L = pinLen(pin);
    const s = cavitySpan(pin, p, [p[0] + L * u[0], p[1] + L * u[1], p[2] + L * u[2]])!;
    expect(s[0] * L).toBeCloseTo(0.375, 9);
    expect(s[1] * L).toBeCloseTo(1.125, 9);
  });

  it('a segment shorter than the cavity is clamped to its own ends; one beside it is null', () => {
    const pin = pinOf(leg(), 's');
    const p = holeRing(pin, 0)[12]!;
    // from inside the socket's air (thickness 0.5) to 1.0: wholly inside
    expect(cavitySpan(pin, [p[0], p[1], 0.5], [p[0], p[1], 1])).toEqual([0, 1]);
    expect(cavitySpan(pin, [12, 0.5, 0], [12, 0.5, 1.5])).toBeNull();
    // past the blind socket's bottom (width 1.0625): the infinite cylinder's roots are no wall
    expect(cavitySpan(pin, [10, 1.2, 0], [10, 1.2, 1.5])).toBeNull();
    // above the mouth plane (width < 0): none either
    expect(cavitySpan(pin, [10, -0.1, 0], [10, -0.1, 1.5])).toBeNull();
  });

  it('boreSpan: the square socket\'s wall line through the pin\'s axis is in the bore 2r long, its ends on the pin', () => {
    const pin = pinOf(leg(), 's');
    const a: V3 = [10, 0, 1.125]; const e: V3 = [10, 1.0625, 1.125];
    const s = boreSpan(pin, a, e)!;
    expect((s[1] - s[0]) * 1.0625).toBeCloseTo(0.25, 9);
    for (const f of s) expect(radial(pin, lerp(a, e, f)).r).toBeCloseTo(0.125, 9);
    expect(boreSpan(pin, [11, 0, 1.125], [11, 1.0625, 1.125])).toBeNull();
  });

  it('boreSpan stops at the pin\'s length (a stopped pin ends inside the stock)', () => {
    const pin = pinOf(leg({ pinDepth: 1.4 }), 's');
    // a line along the pin's own axis: in the bore from its mouth to its bottom, 1.4 of 1.5
    const s = boreSpan(pin, [10, 0.5, 0], [10, 0.5, 1.5])!;
    expect(s[0]).toBeCloseTo(0, 12);
    expect(s[1] * 1.5).toBeCloseTo(1.4, 9);
  });

  it('nothing for a pin with no crossing', () => {
    const pin = pinOf(leg({ pinDiameter: 0.74, depth: 1.25 }), 's');
    expect(pin.crossing).toBeUndefined();
    expect(cavitySpan(pin, [10, 0.5, 0], [10, 0.5, 1.5])).toBeNull();
  });
});

// fu 1122 (a): `windowTriangles` zips a window column by column; it covers the region exactly (area and count) and refuses a layout
// it cannot triangulate (the caller falls back to earcut).
describe('windowTriangles (fu 1122 (a))', () => {
  const area2 = (p: readonly number[], q: readonly number[], r: readonly number[]) => (q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!);
  const polyArea = (ps: readonly (readonly number[])[]) => Math.abs(ps.reduce((t, p, i) => { const q = ps[(i + 1) % ps.length]!; return t + p[0]! * q[1]! - q[0]! * p[1]!; }, 0)) / 2;
  // A 6-column window, X 0..6, S 0..4, its loop an octagon round (3, 2).
  const span = 6;
  const outer: [number, number][] = [];
  for (let i = 0; i <= span; i += 1) outer.push([i, 0]);
  for (let i = span; i >= 0; i -= 1) outer.push([i, 4]);
  const loop = (cx: number, cy: number, rx: number, ry: number): [number, number][] => Array.from({ length: 8 }, (_, k) => [cx + rx * Math.cos((k * Math.PI) / 4 + 0.1), cy + ry * Math.sin((k * Math.PI) / 4 + 0.1)]);
  it('covers the window less its loop exactly, every triangle wound as the outer, none wider than two columns', () => {
    const hole = loop(3, 2, 1.6, 1);
    const t = windowTriangles({ k0: 0, span, outer, hole })!;
    expect(t).not.toBeNull();
    expect(t.length).toBe(outer.length + hole.length);
    const P = (i: number) => (i < outer.length ? outer[i]! : hole[i - outer.length]!);
    const s0 = Math.sign(area2(outer[0]!, outer[1]!, outer[2 * span + 1]!));
    let sum = 0;
    for (const [a, b, c] of t) {
      expect(Math.sign(area2(P(a), P(b), P(c)))).toBe(s0);
      sum += Math.abs(area2(P(a), P(b), P(c))) / 2;
      expect(Math.max(P(a)[0], P(b)[0], P(c)[0]) - Math.min(P(a)[0], P(b)[0], P(c)[0])).toBeLessThanOrEqual(2);
    }
    expect(sum).toBeCloseTo(polyArea(outer) - polyArea(hole), 12);
  });
  it('picks the loop\'s chains by its winding, not its points (the final review: a thin slanted loop sampled unevenly)', () => {
    // Its mouth-side chain's points crowd its far-S end, the other's its near-S end: by mean S the chains swap and the strips
    // covered the loop twice (area 25.337 for 22.663), every triangle wound right.
    const hole: [number, number][] = [[1.5, 1], [4.2, 2.6], [4.3, 2.68], [4.4, 2.76], [4.5, 3], [4.4, 3.3], [1.8, 1.54], [1.7, 1.47], [1.6, 1.4]];
    for (const h of [hole, [...hole].reverse()]) {
      const t = windowTriangles({ k0: 0, span, outer, hole: h });
      if (t === null) continue;
      const P = (i: number) => (i < outer.length ? outer[i]! : h[i - outer.length]!);
      const sum = t.reduce((s, [a, b, c]) => s + Math.abs(area2(P(a), P(b), P(c))) / 2, 0);
      expect(sum).toBeCloseTo(polyArea(outer) - polyArea(h), 9);
    }
  });
  it('refuses a loop that breaks out of the window (null: the caller earcuts, and the layout guard draws the wall whole)', () => {
    expect(windowTriangles({ k0: 0, span, outer, hole: loop(3, 0.5, 1.6, 1) })).toBeNull();     // through the top row: a zip step
    expect(windowTriangles({ k0: 0, span, outer, hole: loop(1.2, 2, 1.6, 1) })).toBeNull();     // past the edge column: a side triangle
    expect(windowTriangles({ k0: 0, span, outer, hole: loop(3, 2, 0.9, 1) })).not.toBeNull();
  });
});
