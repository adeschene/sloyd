import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, CURRENT_VERSION, DocumentError, migrateDocument } from './document';
import type { Board, Mortise, RectTenon, SloydDocument } from './types';
import { mortiseFaults } from './mortises';
import { ENDS_HAUNCHED, HAUNCH_ROUND, MORTISE_FIELDS_TEXT, MORTISE_FIT_ENDS_CHANGED, MORTISE_FIT_ROUND_TILTED, mortiseFaultText, mortiseFitText, rectTenonFaultText, rectTenonText, TENON_FIELDS } from './rectTenonText';
import { apronMortiseWords, apronTenonWords } from './apronText';
import { looseFaultReason } from './looseTenonText';
import { IMPERIAL } from '../units/length';
import { builtRectTenons, haunchHalfSpaces, rectTenonFaults, sameRectTenon, tenonHalfSpaces, tenonSectionRing } from './rectTenons';
import { HOLE_SEGMENTS } from './holes';
import { bodyVolume } from './bodies';
import { partGeometry } from './document';
import { boardSnapPoints, toWorld } from './snapPoints';

/*
 * Round-edged cut tenons (fu 926, spec `2026-12-02-sloyd-round-cut-tenons-design.md`): a rect tenon's `ends: 'round'` (schema 50).
 */
const T: RectTenon = { id: 't1', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const R: RectTenon = { ...T, ends: 'round' };
const rail = (t: RectTenon | Record<string, unknown>): Board => ({ ...createBoard({ id: 'r', name: 'Rail', length: 10, width: 2.5, thickness: 0.75 }), rectTenons: [t as RectTenon] });
const load = (b: Board) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('Round tenons'), boards: [b] })));
const tenonOf = (d: SloydDocument) => (d.boards[0] as Board).rectTenons;

describe('the stored key (fu 926)', () => {
  it('loader keeps ends round', () => {
    expect(tenonOf(load(rail(R)))![0]!.ends).toBe('round');
  });
  it('loader drops a bad ends', () => {
    const d = load(rail({ ...T, ends: 'square' }));
    expect(d.boards).toHaveLength(1);
    expect(tenonOf(d)).toBeUndefined();
  });
  it('loader drops round with a haunch', () => {
    expect(tenonOf(load(rail({ ...R, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.25 })))).toBeUndefined();
  });
  it('an ends-free tenon is byte for byte', () => {
    const t = tenonOf(load(rail(T)))![0]!;
    expect('ends' in t).toBe(false);
    expect(JSON.stringify(t)).toBe(JSON.stringify({ ...T }));
  });
  it('the schema is 52 and a newer file is refused', () => {
    expect(CURRENT_VERSION).toBe(91);
    expect(() => migrateDocument({ ...createDocument('x'), version: 91 })).toThrow(DocumentError);
  });
  it('links keep round apart (Review Focus 1)', () => {
    expect(sameRectTenon(R, T)).toBe(false);
    expect(sameRectTenon(R, { ...R })).toBe(true);
  });
});

describe('the stadium section (fu 926, spec §4)', () => {
  const B = { length: 20, width: 2.5, thickness: 0.75 };
  const n = HOLE_SEGMENTS / 2;
  const inscribed = (W: number, Th: number) => (W - Th) * Th + n * (Th / 2) ** 2 * Math.sin(Math.PI / n);
  const area = (ring: readonly (readonly [number, number])[]) => ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]!; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);
  it('square tenon planes unchanged', () => {
    const planes = [{ n: [0, 1, 0], d: -0.25 }, { n: [0, -1, 0], d: 2.25 }, { n: [0, 0, 1], d: -0.25 }, { n: [0, 0, -1], d: 0.5 }];
    expect(tenonHalfSpaces(B, T)).toEqual(planes);
  });
  it('round ring is the stadium', () => {
    const ring = tenonSectionRing(B, R);
    expect(ring).toHaveLength(2 * (n + 1));
    for (const [y, z] of ring) {
      expect(y).toBeGreaterThanOrEqual(0.25 - 1e-12); expect(y).toBeLessThanOrEqual(2.25 + 1e-12);
      expect(z).toBeGreaterThanOrEqual(0.25 - 1e-12); expect(z).toBeLessThanOrEqual(0.5 + 1e-12);
    }
    const has = (y: number, z: number) => ring.some((p) => Math.abs(p[0] - y) < 1e-12 && Math.abs(p[1] - z) < 1e-12);
    expect(has(0.25, 0.375) && has(2.25, 0.375)).toBe(true);
    expect(area(ring)).toBeCloseTo(inscribed(2, 0.25), 12);
    const planes = tenonHalfSpaces(B, R);
    expect(planes).toHaveLength(ring.length);
    for (const q of planes) {
      expect(q.n[0]).toBe(0);
      expect(q.n[1] * 1.25 + q.n[2] * 0.375 + q.d).toBeGreaterThan(0);   // the centre is inside every side
    }
  });
  it('circle: width = thickness', () => {
    const c = { ...R, width: 0.25 };
    const ring = tenonSectionRing(B, c);
    expect(ring).toHaveLength(HOLE_SEGMENTS);
    for (const [y, z] of ring) expect(Math.hypot(y - 0.375, z - 0.375)).toBeCloseTo(0.125, 12);
  });
  it('the square ring is the rectangle', () => {
    expect(tenonSectionRing(B, T)).toEqual([[0.25, 0.25], [2.25, 0.25], [2.25, 0.5], [0.25, 0.5]]);
  });
  const endVolume = (b: Board) => partGeometry(b).bodies.filter((x) => x.faces.every((f) => f.verts.every((v) => v[0] >= 9 - 1e-9))).reduce((s, x) => s + bodyVolume(x), 0);
  it('body volume is the stadium prism', () => {
    expect(endVolume(rail(R))).toBeCloseTo(inscribed(2, 0.25) * 1, 9);
    expect(endVolume(rail(T))).toBeCloseTo(2 * 0.25 * 1, 9);
  });
  it('wedged round tenon volume (Review Focus 3)', () => {
    const w = { ...R, wedges: 2 as const, wedgeDepth: 0.5, wedgeKerf: 0.0625 };
    expect(endVolume(rail(w))).toBeCloseTo(inscribed(2, 0.25) * 1 - 2 * 0.0625 * 0.25 * 0.5, 9);
  });
  it('round-haunch fault', () => {
    const h = { haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 0.25 };
    const b = rail(R);
    expect(rectTenonFaults(b, { ...R, ...h })).toContain('round-haunch');
    expect(builtRectTenons({ ...b, rectTenons: [{ ...R, ...h }] })).toEqual([]);
    expect(rectTenonFaults(b, { ...T, ...h })).not.toContain('round-haunch');
    expect(rectTenonFaults(b, R)).toEqual([]);
  });
  it('haunch strip unchanged', () => {
    const h = { ...T, haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 0.25 };
    const b = rail(h);
    const sh = haunchHalfSpaces(b, h)!;
    expect(sh.slice(4)).toEqual([{ n: [0, 0, 1], d: -0.25 }, { n: [0, 0, -1], d: 0.5 }]);
  });
});

describe('snaps on a round tenon (fu 926, spec §7)', () => {
  const at = (b: Board) => boardSnapPoints(b).map((p) => p.at.map((v) => +v.toFixed(9)).join(','));
  const w = (b: Board, l: number, wd: number, th: number) => toWorld(b, { length: l, width: wd, thickness: th }).map((v) => +v.toFixed(9)).join(',');
  it('the apexes and section centres, on the shoulder and the tip; no air corners', () => {
    const b = rail(R), pts = at(b);
    for (const x of [9, 10]) {
      for (const y of [0.25, 2.25, 1.25]) expect(pts).toContain(w(b, x, y, 0.375));
      for (const [y, z] of [[0.25, 0.25], [2.25, 0.25], [2.25, 0.5], [0.25, 0.5]]) expect(pts).not.toContain(w(b, x, y!, z!));
    }
  });
  it('a square tenon keeps its corners', () => {
    const b = rail(T);
    expect(at(b)).toContain(w(b, 10, 0.25, 0.25));
  });
});

describe('round-shape: a round-ended mortise is never stepped or tilted (fu 926, spec §5)', () => {
  const M: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
  const leg = createBoard({ id: 'a', name: 'Leg', length: 28, width: 1.5, thickness: 1.5, posture: 'upright' });
  const step = { haunchSide: 'max' as const, haunchLong: 0.5, haunchDepth: 0.25 };
  it('round + step: round-shape, first', () => {
    expect(mortiseFaults(leg, { ...M, ends: 'round', ...step })[0]).toBe('round-shape');
    const deep = mortiseFaults(leg, { ...M, ends: 'round', ...step, haunchDepth: 2 });   // a step deeper than the mortise: `size` too
    expect(deep).toContain('size');
    expect(deep[0]).toBe('round-shape');
  });
  it('round + a tilt or a twist: round-shape', () => {
    expect(mortiseFaults(leg, { ...M, ends: 'round', tiltAlong: 0.1 })).toContain('round-shape');
    expect(mortiseFaults(leg, { ...M, ends: 'round', twist: 0.1 })).toContain('round-shape');
  });
  it('round alone: no round-shape; an ends-free stepped mortise as before', () => {
    expect(mortiseFaults(leg, { ...M, ends: 'round' })).toEqual([]);
    expect(mortiseFaults(leg, { ...M, ...step })).not.toContain('round-shape');
  });
  it('the words', () => {
    expect(mortiseFaultText('round-shape')).toBe("A round-ended mortise can't be stepped or tilted: make its ends square first.");
  });
});

describe('the words (fu 926, spec §8)', () => {
  it('a round tenon reads Round-edged tenon; a square one as before', () => {
    expect(rectTenonText(rail(R), R, IMPERIAL)).toBe('Round-edged tenon 1/4" × 2", 1" long — length includes it');
    expect(rectTenonText(rail(T), T, IMPERIAL)).toBe('Tenon 1/4" × 2", 1" long — length includes it');
    expect(TENON_FIELDS.ends).toBe('Tenon edges');
    expect(rectTenonFaultText('round-haunch')).toBe("A round-edged tenon can't have a haunch: its mortise can't be stepped. Square the tenon's edges, or remove the haunch.");
    expect(ENDS_HAUNCHED).toBe("A haunched tenon can't have round edges: remove the haunch first.");
    expect(HAUNCH_ROUND).toBe("A round-edged tenon can't have a haunch: square its edges first.");
    expect(MORTISE_FIT_ROUND_TILTED).toBe("A round-edged tenon can't go into a raked leg: its mortise would be tilted, and a round-ended one can't be. Square the tenon's edges to fit it.");
    expect(MORTISE_FIT_ENDS_CHANGED('Rail', 'Right stile', true)).toBe("Rail's mortise in Right stile has square ends but its tenon is round-edged — set the mortise's Ends to match, or remove it, then Mortise to fit.");
    expect(MORTISE_FIT_ENDS_CHANGED('Rail', 'Right stile', false)).toBe("Rail's mortise in Right stile has round ends but its tenon is square-edged — set the mortise's Ends to match, or remove it, then Mortise to fit.");
    expect(apronMortiseWords('round-shape')).toBe('be round-ended and stepped or tilted');
    expect(apronTenonWords('round-haunch')).toBe('be round-edged with a haunch');
    expect(looseFaultReason('Top', 'width', 'min', 'round-shape')).toMatch(/would be round-ended and stepped or tilted$/);
  });
  it("Mortise to fit's readout names a round-ended mortise", () => {
    const m = { face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, station: 4, acrossFrom: 'min' as const, inset: 0.375, long: 2.5, short: 0.25, depth: 1.0625 };
    expect(mortiseFitText({ mortise: { ...m, ends: 'round' }, tilted: false, copies: 1, linked: false }, 'Right stile', IMPERIAL)).toBe('Cuts a 1/4" × 2-1/2", 1-1/16" deep round-ended mortise in Right stile');
    expect(mortiseFitText({ mortise: m, tilted: false, copies: 1, linked: false }, 'Right stile', IMPERIAL)).toBe('Cuts a 1/4" × 2-1/2", 1-1/16" deep mortise in Right stile');
    expect(MORTISE_FIELDS_TEXT.ends).toBe('Mortise ends');
  });
});
