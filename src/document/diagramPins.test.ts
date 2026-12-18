import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { buildDiagrams, type DiagramView } from './diagram';
import { pinHoles } from './drawbore';
import { builtRectTenons } from './rectTenons';
import { partGeometry } from './bodies';
import { radiusAlong } from './holes';
import type { AngleCut, Board, HoleRow, Mortise, RectTenon } from './types';

// fu 1105 (diagram pins spec §4): a drawn drawbore pin bore (`pinHoles`) is drawn on the part diagram as a hole row's bore is,
// opening its entry face's view, with no note. Fixtures as `drawborePins.test.ts`'.

/** Apron 10 × 3 × 3/4, a 1"-long 2 × 1/4 tenon at its max end: section width [0.5, 2.5], thickness [0.25, 0.5], shoulder x 9.
 *  Pinned 1/4" at 1/2" from the shoulder: bore centre (9.5, 1.5, 0.25), along the thickness, through the tenon (1/4"). */
const TENON: RectTenon = { id: 't', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const PIN = { pinDiameter: 0.25, pinAt: 0.5 };
const apron = (t: Partial<RectTenon> = {}, over: Partial<Board> = {}) =>
  createBoard({ name: 'Apron', length: 10, width: 3, thickness: 0.75, rectTenons: [{ ...TENON, ...t }], ...over });

/** Leg 20 × 1-1/2 × 1-1/2, a 2 × 1/4 × 1 mortise in its width-min face at length 10; its pin bores along the thickness from
 *  `pinFrom`, right through (1-1/2"), at width 1/2 (pinAt in from the mouth). */
const MORTISE: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const MPIN = { pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const };
const leg = (m: Partial<Mortise> = {}, more: Mortise[] = []) =>
  createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [{ ...MORTISE, ...m } as Mortise, ...more] });

const views = (b: Board) => buildDiagrams(b, IMPERIAL);
const view = (b: Board, key: string): DiagramView => {
  const v = views(b).find((x) => x.key === key);
  expect(v, key).toBeDefined();
  return v!;
};
const pinRows = (vs: DiagramView[]) => vs.flatMap((v) => [...v.holes, ...v.holeSides].map((x) => x.row)).filter((r) => r.startsWith('pin:'));

describe('drawbore pins on the part diagram (fu 1105)', () => {
  it('a tenon pin: a circle on the thickness view, a through box in the end view, no note', () => {
    const b = apron(PIN);
    expect(views(b).map((v) => v.key)).toEqual(['length|max', 'thickness|min']);
    const t = view(b, 'thickness|min');
    expect(t.holes).toEqual([{ row: 'pin:t', index: 0, h: 9.5, v: 1.5, r: 0.125 }]);
    expect(t.holeNotes).toEqual([]);
    const e = view(b, 'length|max');
    expect(e.holeSides).toHaveLength(1);
    const s = e.holeSides[0]!;
    expect(s).toMatchObject({ row: 'pin:t', index: 0, axis: 'v', bottomAt: null });
    expect(s.h[0]).toBeCloseTo(1.375, 12);
    expect(s.h[1]).toBeCloseTo(1.625, 12);
    expect(s.v[0]).toBeCloseTo(0.25, 12);
    expect(s.v[1]).toBeCloseTo(0.5, 12);
  });

  it('a mortise pin opens the view of the face it is bored from', () => {
    expect(views(leg()).map((v) => v.key)).toEqual(['width|min']);
    const b = leg(MPIN);
    expect(views(b).map((v) => v.key)).toEqual(['width|min', 'thickness|min']);
    expect(view(b, 'thickness|min').holes).toEqual([{ row: 'pin:m', index: 0, h: 10, v: 0.5, r: 0.125 }]);
    const s = view(b, 'width|min').holeSides;
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ row: 'pin:m', index: 0, axis: 'v', bottomAt: null });
    expect(s[0]!.h[0]).toBeCloseTo(9.875, 12);
    expect(s[0]!.h[1]).toBeCloseTo(10.125, 12);
    expect(s[0]!.v).toEqual([0, 1.5]);
  });

  it('a pin bored from the max side opens the max view', () => {
    expect(views(leg({ ...MPIN, pinFrom: 'max' })).map((v) => v.key)).toEqual(['width|min', 'thickness|max']);
  });

  it('a pair draws two circles, its spacing apart', () => {
    const b = leg({ ...MPIN, pinSpacing: 0.75 });
    expect(pinHoles(b)).toHaveLength(2);
    const c = view(b, 'thickness|min').holes;
    expect(c.map((x) => x.index)).toEqual([0, 1]);
    expect(c.map((x) => x.h).sort((p, q) => p - q)).toEqual([9.625, 10.375]);
    expect(view(b, 'width|min').holeSides).toHaveLength(2);
  });

  it('a stopped mortise pin draws a blind box', () => {
    const b = leg({ ...MPIN, pinDepth: 1.25 });   // past the far wall (7/8) by more than the skin, short of the far face
    expect(pinHoles(b)).toHaveLength(1);
    const s = view(b, 'width|min').holeSides[0]!;
    expect(s.v).toEqual([0, 1.25]);
    expect(s.bottomAt).toBe('vmax');
  });

  it('a corner leg: each mortise\'s pin opens its own face\'s view', () => {
    const second: Mortise = { id: 'n', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1,
      pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'max' };
    const b = leg({ ...MPIN, pinFrom: 'max' }, [second]);
    expect(pinHoles(b)).toHaveLength(2);
    const vs = views(b);
    expect(vs.map((v) => v.key)).toEqual(['width|min', 'width|max', 'thickness|min', 'thickness|max']);   // the final (face, from) order
    expect(view(b, 'thickness|max').holes.map((x) => x.row)).toEqual(['pin:m']);
    expect(view(b, 'width|max').holes.map((x) => x.row)).toEqual(['pin:n']);
  });

  // A regression guard, not a proof (final review): `cutEntry` takes only a blind bore on the length axis, so no pin reaches the
  // slid-ellipse branch today; this pins the plain circle should that change.
  it('a pin on a mitred tenon end is a plain circle, not a slid cut-entry ellipse', () => {
    const miter: AngleCut = { id: 'a', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 0.5]] };
    const b = apron(PIN, { angleCuts: [miter] });
    expect(builtRectTenons(b)).toHaveLength(1);
    const [h] = pinHoles(b);
    expect(h).toBeDefined();
    const c = view(b, 'thickness|min').holes.filter((x) => x.row === 'pin:t');
    expect(c).toHaveLength(1);
    expect(c[0]).toEqual({ row: 'pin:t', index: 0, h: h!.centre[0], v: h!.centre[1], r: 0.125 });
  });

  // A regression guard (final review): `openNotch` needs `h.open`, which no pin carries.
  it('a round-ended tenon\'s pin is never drawn as an open notch', () => {
    const b = apron({ ...PIN, ends: 'round' });
    expect(pinHoles(b)).toHaveLength(1);
    const c = view(b, 'thickness|min').holes;
    expect(c).toHaveLength(1);
    expect('open' in c[0]!).toBe(false);
  });

  it('a part with hole rows keeps their notes; the pin adds none', () => {
    const bore: HoleRow = { id: 'h', face: 'width', from: 'min', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min',
      station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
    const plain = views(apron({}, { holes: [bore] }));
    const pinned = views(apron(PIN, { holes: [bore] }));
    // The pin opens its own thickness view (the bore's width view stood in for the tenon's side view); every view's notes
    // are the row's.
    expect(pinned.map((v) => v.key)).toEqual(['length|max', 'width|min', 'thickness|min']);
    expect(plain.map((v) => v.key)).toEqual(['length|max', 'width|min']);
    for (const v of plain) expect(pinned.find((x) => x.key === v.key)!.holeNotes).toEqual(v.holeNotes);
    // The new view draws the row's depth box, so it carries the row's note (a row's rule), and only that.
    expect(pinned.find((x) => x.key === 'thickness|min')!.holeNotes.map((n) => n.row)).toEqual(['h']);
    expect(pinned.flatMap((v) => v.holeNotes.map((n) => n.row))).not.toContain('pin:t');
    expect(pinRows(pinned).length).toBeGreaterThan(0);
  });

  it('a faulted pin draws nothing and opens nothing', () => {
    const faulted = leg({ ...MPIN, pinAt: 0.05 });
    expect(pinHoles(faulted)).toEqual([]);
    expect(views(faulted).map((v) => v.key)).toEqual(['width|min']);
    expect(pinRows(views(faulted))).toEqual([]);
    const t = apron({ pinDiameter: 0.25, pinAt: 0.125 });
    expect(pinHoles(t)).toEqual([]);
    expect(pinRows(views(t))).toEqual([]);
  });

  it('an unpinned part draws no pin and keeps its views', () => {
    expect(pinRows(views(apron()))).toEqual([]);
    expect(views(apron()).map((v) => v.key)).toEqual(['length|max', 'thickness|min']);
    expect(pinRows(views(leg()))).toEqual([]);
  });
});


describe('pin crossings on the part diagram (fu 1122 D6, E3)', () => {
  // The round socket leg of pinCrossings.test.ts (a 3/4" blind socket in the width-min face at length 10, thickness 3/4; its
  // 1/4" pin through the thickness at width 1/2), with a small end hole so the LENGTH view (across both axes) exists.
  const SOCKET: HoleRow = {
    id: 's', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10, count: 1,
    pitch: 0, acrossFrom: 'min', inset: 0.75, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min',
  };
  const END: HoleRow = { id: 'e', face: 'length', from: 'min', diameter: 0.125, depth: 0.5, along: 'width', alongFrom: 'min', station: 1.25, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.25 };
  const sockLeg = (r: Partial<HoleRow> = {}, end = true) => createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, holes: [{ ...SOCKET, ...r }, ...(end ? [END] : [])] });
  const side = (v: DiagramView, row: string) => v.holeSides.find((s) => s.row === row)!;
  const R = 0.375, r = 0.125;
  const expectBreaks = (b: { wall: 0 | 1; from: number; to: number }[] | undefined, from: number, to: number) => {
    expect(b).toHaveLength(2);
    expect(b!.map((x) => x.wall).sort()).toEqual([0, 1]);
    for (const x of b!) { expect(x.from).toBeCloseTo(from, 9); expect(x.to).toBeCloseTo(to, 9); }
  };

  it('across both axes (the length view): the pin breaks over the socket ±R, the socket over the pin ±r', () => {
    const v = view(sockLeg(), 'length|min');
    expectBreaks(side(v, 'pin:s').breaks, 0.75 - R, 0.75 + R);
    expectBreaks(side(v, 's').breaks, 0.5 - r, 0.5 + r);
  });

  it('down the socket (its entry view): the pin breaks over ±√(R² − r²), the cam bolt\'s rule', () => {
    const v = view(sockLeg(), 'width|min');
    const w = Math.sqrt(R * R - r * r);
    expectBreaks(side(v, 'pin:s').breaks, 0.75 - w, 0.75 + w);
  });

  it('down the pin: the socket\'s walls are not the ones it pierces, no break', () => {
    const v = view(sockLeg(), 'thickness|min');
    expect(side(v, 's').breaks).toBeUndefined();
  });

  it('a stopped pin breaks the same and keeps its bottom', () => {
    const v = view(sockLeg({ pinDepth: 1.4 }), 'length|min');
    expectBreaks(side(v, 'pin:s').breaks, 0.75 - R, 0.75 + R);
    expect(side(v, 'pin:s').bottomAt).not.toBeNull();
  });

  it('a mortise pin breaks between the cheeks; the mortise has no side box', () => {
    const v = view(leg(MPIN), 'width|min');
    expectBreaks(side(v, 'pin:m').breaks, 0.625, 0.875);
    expect(v.holeSides.some((s) => s.row === 'm')).toBe(false);
  });

  it('the staked seat (a tilted socket): each pin break ends on the socket\'s wall', () => {
    const STAKED: HoleRow = {
      id: 's', face: 'thickness', from: 'min', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 3, count: 1,
      pitch: 0, acrossFrom: 'min', inset: 3, tiltAlong: 0.2, pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'length', pinFrom: 'min',
    };
    const b = createBoard({ name: 'Seat', length: 14, width: 14, thickness: 1.5, holes: [STAKED] });
    const sock = partGeometry(b).holes.find((h) => h.row === 's')!;
    const pin = partGeometry(b).holes.find((h) => h.row === 'pin:s')!;
    const v = view(b, 'thickness|min');   // in-plane length (h) and width (v); the pin runs along the length
    const s = side(v, 'pin:s');
    expect(s.breaks).toHaveLength(2);
    const L = Math.hypot(...sock.bit);
    const bb = sock.bit.map((x) => x / L);
    for (const x of s.breaks!) {
      const lat = pin.centre[1] + (x.wall === 0 ? -1 : 1) * pin.radius;
      for (const at of [x.from, x.to]) {
        const q = [at, lat, pin.centre[2]];
        const w = q.map((c, i) => c - sock.centre[i]!);
        const d = w[0]! * bb[0]! + w[1]! * bb[1]! + w[2]! * bb[2]!;
        expect(Math.hypot(w[0]! - d * bb[0]!, w[1]! - d * bb[1]!, w[2]! - d * bb[2]!)).toBeCloseTo(0.5, 9);
      }
    }
  });

  it('a reamed socket (a cone band): the socket\'s two walls break about the pin, one break each', () => {
    const v = view(sockLeg({ taper: 4 }), 'length|min');
    const s = side(v, 's');
    expect(s.quad).toBeDefined();
    expect(s.breaks).toHaveLength(2);
    expect(s.breaks!.map((x) => x.wall).sort()).toEqual([0, 1]);
    for (const x of s.breaks!) { expect((x.from + x.to) / 2).toBeCloseTo(0.5, 2); expect(x.to - x.from).toBeGreaterThan(0.2); expect(x.to - x.from).toBeLessThan(0.3); }
  });

  it('a reamed socket: each PIN wall breaks where its own generator meets the cone (the cone narrows across the pin: walls differ)', () => {
    const b = sockLeg({ taper: 4 });
    const sock = partGeometry(b).holes.find((h) => h.row === 's' && h.index === 0)!;
    const s = side(view(b, 'length|min'), 'pin:s');   // in-plane width (h), thickness (v); the pin's walls at width 0.5 ∓ r
    expect(s.breaks).toHaveLength(2);
    const [w0, w1] = [0, 1].map((w) => s.breaks!.find((x) => x.wall === w)!);
    expect(Math.abs((w0!.to - w0!.from) - (w1!.to - w1!.from))).toBeGreaterThan(1e-4);
    const L = Math.hypot(...sock.bit); const bb = sock.bit.map((x) => x / L);
    for (const x of s.breaks!) for (const at of [x.from, x.to]) {
      const q = [10, 0.5 + (x.wall === 0 ? -r : r), at];
      const w = q.map((c, i) => c - sock.centre[i]!);
      const d = w[0]! * bb[0]! + w[1]! * bb[1]! + w[2]! * bb[2]!;
      expect(Math.hypot(w[0]! - d * bb[0]!, w[1]! - d * bb[1]!, w[2]! - d * bb[2]!)).toBeCloseTo(radiusAlong(sock, d), 9);
    }
  });

  it('a socket entering through an end miter (a slanted cut-entry band): its walls break over the pin too (the final review)', () => {
    const SOCK: HoleRow = { id: 'c', face: 'length', from: 'max', diameter: 0.75, depth: 1.75, along: 'width', alongFrom: 'min', station: 0.75, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75, pinDiameter: 0.25, pinAt: 1.1, pinAcross: 'thickness', pinFrom: 'min' };
    const SIDE: HoleRow = { id: 'w', face: 'width', from: 'min', diameter: 0.125, depth: 0.25, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 };
    const miter: AngleCut = { kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [1.5, 1]] } as unknown as AngleCut;
    const b = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, holes: [SOCK, SIDE], angleCuts: [miter] });
    expect(partGeometry(b).holes.find((h) => h.row === 'pin:c')!.crossing).toBeDefined();
    const s = side(view(b, 'width|min'), 'c');
    expect(s.quad).toBeDefined();
    expect(s.breaks).toHaveLength(2);
    expect(s.breaks!.map((x) => x.wall).sort()).toEqual([0, 1]);
    for (const x of s.breaks!) expect(x.to - x.from).toBeCloseTo(0.25, 9);
  });

  it('no crossing, no breaks: an unpinned socket, a pin too wide to cross (r/R ≈ 0.987)', () => {
    for (const b of [sockLeg({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined, pinFrom: undefined }), sockLeg({ pinDiameter: 0.74, depth: 1.25 })])
      for (const v of views(b)) for (const s of v.holeSides) expect('breaks' in s).toBe(false);
  });
});
