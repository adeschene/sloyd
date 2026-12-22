import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { buildDiagrams, type DiagramView } from './diagram';
import { tenonSectionRing } from './rectTenons';
import type { AngleCut, Board, Cut, HoleRow, RectTenon, RoundTenon } from './types';

// fu 1104 (rect tenon diagram spec §4): a rect tenon on the cut-list part diagram. A 20 x 5 x 1 apron (length x width x
// thickness) with a 3 x 1/2 tenon 1-1/2" long at its max end: section y in [1, 4], z in [0.25, 0.75]; shoulder 18.5, tip 20.
const T: RectTenon = { id: 't', end: 'max', length: 1.5, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25 };
// A bore on the width face opens the width views (station 8: clear of the tenon's zone).
const bore: HoleRow = { id: 'h', face: 'width', from: 'min', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min',
  station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.5 };
const miter: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [5, 1]] };
const haunch: Partial<RectTenon> = { haunchFrom: 'min', haunchInset: 0.25, haunchLength: 0.5 };
const wedged: Partial<RectTenon> = { wedges: 2, wedgeDepth: 1, wedgeKerf: 1 / 8 };
const apron = (t: Partial<RectTenon> = {}, extra: Partial<Board> = {}) =>
  createBoard({ id: 'apron', name: 'Apron', length: 20, width: 5, thickness: 1, rectTenons: [{ ...T, ...t }], ...extra });

type Pl = [number, number][];
const view = (b: Board, key: string): DiagramView => {
  const v = buildDiagrams(b, IMPERIAL).find((x) => x.key === key);
  expect(v, key).toBeDefined();
  return v!;
};
const rect = (b: Board, key: string) => {
  const r = view(b, key).rectTenons;
  expect(r, `${key} rectTenons`).toBeDefined();
  expect(r!.length).toBe(1);
  return r![0]!;
};
/** Polylines compared by content (order-free between polylines, ordered within each), to 12 digits. */
const same = (got: Pl[] | undefined, want: number[][][]) => {
  expect(got).toBeDefined();
  const key = (pl: number[][]) => pl.map((p) => p.map((c) => c.toFixed(9)).join(',')).join(' ');
  const g = [...got!].sort((a, b) => key(a).localeCompare(key(b)));
  const w = [...want].sort((a, b) => key(a).localeCompare(key(b)));
  expect(g.map(key)).toEqual(w.map(key));
  g.forEach((pl, i) => pl.forEach((p, j) => p.forEach((c, k) => expect(c).toBeCloseTo(w[i]![j]![k]!, 12))));
};
const RING = [[1, 0.25], [4, 0.25], [4, 0.75], [1, 0.75], [1, 0.25]];
const THICK = [[[18.5, 0], [18.5, 5]], [[18.5, 1], [20, 1]], [[18.5, 4], [20, 4]]];
const WIDE = [[[18.5, 0], [18.5, 1]], [[18.5, 0.25], [20, 0.25]], [[18.5, 0.75], [20, 0.75]]];
const GAPS: [number, number][] = [[1.9375, 2.0625], [2.9375, 3.0625]];

describe('a rect tenon on the part diagram (fu 1104)', () => {
  it('square end: the end view draws the section ring, closed, and no hidden key', () => {
    const r = rect(apron(), 'length|max');
    same(r.lines, [RING]);
    expect('hidden' in r).toBe(false);
  });

  it('square end: the thickness view draws the shoulder and the two cheeks', () => {
    same(rect(apron(), 'thickness|min').lines, THICK);
  });

  it('square end: the width view (slice at the tenon\'s centre in width)', () => {
    same(rect(apron({}, { holes: [bore] }), 'width|min').lines, WIDE);
  });

  it('min end: the end view is length|min and the cheeks run from the shoulder toward 0', () => {
    const b = apron({ end: 'min' });
    expect(view(b, 'length|min').rectTenons).toBeDefined();
    expect(buildDiagrams(b, IMPERIAL).some((v) => v.key === 'length|max')).toBe(false);
    same(rect(b, 'thickness|min').lines, [[[1.5, 0], [1.5, 5]], [[1.5, 1], [0, 1]], [[1.5, 4], [0, 4]]]);
  });

  it('haunch: the thickness view adds its step, the end view its strip, the width view nothing', () => {
    const b = apron(haunch);
    // The haunch-side cheek starts at the haunch's end: the haunch is flush with the tenon, so no edge runs from the shoulder
    // to it along y = 1 (final review 1).
    same(rect(b, 'thickness|min').lines, [[[18.5, 0], [18.5, 5]], [[19, 1], [20, 1]], [[18.5, 4], [20, 4]], [[18.5, 0.25], [19, 0.25]], [[19, 0.25], [19, 1]]]);
    same(rect(b, 'length|max').lines, [RING, [[0.25, 0.25], [1, 0.25], [1, 0.75], [0.25, 0.75], [0.25, 0.25]]]);
    // The bore opens the width view (and so no thickness view is opened for the tenon).
    same(rect(apron(haunch, { holes: [bore] }), 'width|min').lines, WIDE);
  });

  it('wedges: the end view draws each kerf wall across the thickness', () => {
    const walls = GAPS.flat().map((y) => [[y, 0.25], [y, 0.75]]);
    same(rect(apron(wedged), 'length|max').lines, [RING, ...walls]);
  });

  it('wedges: the thickness view draws each kerf as a slot through the broad face (solid)', () => {
    const slots = GAPS.flatMap(([lo, hi]) => [[[19, lo], [20, lo]], [[19, hi], [20, hi]], [[19, lo], [19, hi]]]);
    const r = rect(apron(wedged), 'thickness|min');
    same(r.lines, [...THICK, ...slots]);
    expect('hidden' in r).toBe(false);
  });

  it('wedges: the width view draws each kerf\'s bottom hidden, the outline solid', () => {
    const r = rect(apron(wedged, { holes: [bore] }), 'width|min');
    same(r.lines, WIDE);
    same(r.hidden, [[[19, 0.25], [19, 0.75]], [[19, 0.25], [19, 0.75]]]);
  });

  it('miter: the shoulder and tip slant where the slope shows; the width view reads them at the tenon\'s centre (y = 2.5)', () => {
    const b = apron({}, { angleCuts: [miter], holes: [bore] });
    same(rect(b, 'thickness|min').lines, [[[18.5, 0], [17.5, 5]], [[18.3, 1], [19.8, 1]], [[17.7, 4], [19.2, 4]]]);
    same(rect(b, 'width|min').lines, [[[18, 0], [18, 1]], [[18, 0.25], [19.5, 0.25]], [[18, 0.75], [19.5, 0.75]]]);
  });

  it('miter, an off-centre tenon: the width view slices at the TENON\'s centre in width (y = 2), not the board\'s (2.5)', () => {
    const b = apron({ widthInset: 0.5 }, { angleCuts: [miter], holes: [bore] });
    same(rect(b, 'width|min').lines, [[[18.1, 0], [18.1, 1]], [[18.1, 0.25], [19.6, 0.25]], [[18.1, 0.75], [19.6, 0.75]]]);
  });

  it('round ends: a kerf wall in the rounded end is clipped to the stadium', () => {
    const t = { width: 1, widthInset: 2, ends: 'round' as const, wedges: 3 as const, wedgeDepth: 1, wedgeKerf: 1 / 8 };
    const b = apron(t);
    const ring = tenonSectionRing(b, { ...T, ...t });
    const lines = rect(b, 'length|max').lines;
    const closed = [...ring, ring[0]!];
    same([lines[0]!], [closed]);
    const onRing = (p: [number, number]) => ring.some((a, i) => {
      const q = ring[(i + 1) % ring.length]!;
      const cross = (q[0] - a[0]) * (p[1] - a[1]) - (q[1] - a[1]) * (p[0] - a[0]);
      const dot = (p[0] - a[0]) * (q[0] - a[0]) + (p[1] - a[1]) * (q[1] - a[1]);
      return Math.abs(cross) < 1e-12 && dot >= -1e-12 && dot <= (q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2 + 1e-12;
    });
    const wall = (y: number) => {
      const w = lines.find((pl) => pl.length === 2 && Math.abs(pl[0]![0] - y) < 1e-12);
      expect(w, `wall at ${y}`).toBeDefined();
      return w!;
    };
    const inEnd = wall(2.1875);
    expect(inEnd.every(onRing)).toBe(true);
    expect(Math.abs(inEnd[1]![1] - inEnd[0]![1])).toBeLessThan(0.5 - 1e-6);
    const mid = wall(2.4375);
    expect(Math.abs(mid[1]![1] - mid[0]![1])).toBeCloseTo(0.5, 12);
  });

  it('round ends, taller than wide: a width view\'s hidden kerf bottom is clipped to the stadium at the kerf\'s centre (final review 2)', () => {
    const t = { width: 0.5, widthInset: 2, thickness: 0.8, thicknessInset: 0.1, ends: 'round' as const, wedges: 3 as const, wedgeDepth: 1, wedgeKerf: 1 / 32 };
    const b = apron(t, { holes: [bore] });
    const ring = tenonSectionRing(b, { ...T, ...t });
    const chord = (y: number) => {
      const zs: number[] = [];
      ring.forEach((a, i) => {
        const q = ring[(i + 1) % ring.length]!;
        if (a[0] !== q[0] && (a[0] - y) * (q[0] - y) <= 0) zs.push(a[1] + ((y - a[0]) / (q[0] - a[0])) * (q[1] - a[1]));
      });
      return [Math.min(...zs), Math.max(...zs)];
    };
    const [z0, z1] = chord(2.125);
    expect(z0).toBeGreaterThan(0.1 + 1e-3);   // the case is real: the stadium is shorter there than the full span
    same(rect(b, 'width|min').hidden, [[[19, z0], [19, z1]], [[19, 0.1], [19, 0.9]], [[19, chord(2.375)[0]], [19, chord(2.375)[1]]]]);
  });

  it('a faulted tenon draws and opens nothing', () => {
    const vs = buildDiagrams(apron({ thicknessInset: 0 }), IMPERIAL);
    expect(vs.map((v) => v.key)).toEqual(['thickness|min']);
    expect(vs.some((v) => 'rectTenons' in v)).toBe(false);
  });
  it('one flush with the edge is none: its end is drawn (fu 1226 (b))', () => {
    const vs = buildDiagrams(apron({ widthInset: 0 }), IMPERIAL);
    expect(vs.map((v) => v.key)).toEqual(['length|max', 'thickness|min']);
    expect(vs.every((v) => 'rectTenons' in v)).toBe(true);
  });

  it('a part with no rect tenon: no rectTenons key and the same views as before', () => {
    const cut: Cut = { id: 'c1', face: 'thickness', across: 'width', from: 'max', offset: 10, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
    const b = createBoard({ id: 'b', name: 'B', length: 20, width: 5, thickness: 1, cuts: [cut], holes: [bore] });
    const vs = buildDiagrams(b, IMPERIAL);
    expect(JSON.stringify(vs)).not.toContain('rectTenons');
    expect(vs.map((v) => v.key)).toEqual(VIEWS_WITHOUT);
  });

  it('round and rect tenons together: each draws on its own end, both on the side view', () => {
    const round: RoundTenon = { id: 'r', end: 'min', diameter: 0.5, length: 1 };
    const b = apron({}, { tenons: [round] });
    expect(view(b, 'length|min').tenons).toBeDefined();
    expect(view(b, 'length|min').rectTenons).toBeUndefined();
    expect(view(b, 'length|max').rectTenons).toBeDefined();
    expect(view(b, 'length|max').tenons).toBeUndefined();
    const side = view(b, 'thickness|min');
    expect(side.tenons).toBeDefined();
    expect(side.rectTenons).toBeDefined();
  });
});

/** The untenoned board's view keys, pinned from the code before fu 1104. */
const VIEWS_WITHOUT: string[] = ['width|min', 'thickness|max'];
