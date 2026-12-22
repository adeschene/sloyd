import { describe, expect, it } from 'vitest';
import { bodyVolume, boardBodies, geometryKey, partGeometry } from './bodies';
import { createBoard, createDocument, CURRENT_VERSION, flatDocument, migrateDocument, worldParts } from './document';
import { checkDesign, contactRegions } from './designCheck';
import { buildDiagrams } from './diagram';
import { mirrorPart } from './frames';
import { HOLE_SEGMENTS } from './holes';
import { taperedTenonSilhouettes } from './rectTenonDrawing';
import { mirrorTenons, roundPinFaults, shoulderStationAt, tenonFaults, withTenons } from './roundTenons';
import { endShoulder } from './shoulders';
import { stretcherPlan } from './stretchers';
import { toWorld } from './snapPoints';
import { shoulderSlopeWords, tenonLine } from './tenonText';
import { mapWorld } from './treeEdit';
import type { Board, RoundTenon, SloydDocument } from './types';

// A 20 x 1 x 1 rung, a 5/8 tenon 1 long on its max end, the shoulder rising 0.5 per inch of width and -0.25 of thickness.
const T: RoundTenon = { id: 't', end: 'max', diameter: 5 / 8, length: 1, slopeWidth: 0.5, slopeThickness: -0.25 };
const rung = (t: RoundTenon = T, o: Partial<Board> = {}): Board =>
  withTenons(createBoard({ id: 'r', name: 'Rung', posture: 'flat', length: 20, width: 1, thickness: 1, ...o }), [t]);
const kinds = (t: Partial<RoundTenon>, o: Partial<Board> = {}) => { const x = { ...T, ...t } as RoundTenon; return tenonFaults(rung(x, o), x).map((f) => f.kind); };
const LIMITS = { width: null, depth: null, height: null, maxParts: Infinity };

describe('a sloped shoulder builds (fu 478, F1-F3)', () => {
  it('the stock ends on the plane and the tenon starts on it: the wood is a square shoulder\'s, moved', () => {
    const bodies = boardBodies(rung());
    expect(bodies).toHaveLength(2);
    const stock = bodies.find((b) => b.faces.some((f) => f.verts.some((v) => v[0] === 0)))!;
    const corner = (w: number, t: number) => Math.max(...stock.faces.flatMap((f) => f.verts).filter((v) => v[1] === w && v[2] === t).map((v) => v[0]));
    // 19 at the centre, by hand: +/- 0.25 across the width, -/+ 0.125 across the thickness.
    expect([corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)].map((v) => +v.toFixed(9))).toEqual([18.875, 19.375, 18.625, 19.125]);
    const disc = (HOLE_SEGMENTS / 2) * (5 / 16) ** 2 * Math.sin((2 * Math.PI) / HOLE_SEGMENTS);
    expect(bodies.reduce((s, b) => s + bodyVolume(b), 0)).toBeCloseTo(19 + disc, 9);
  });
  it('draws the shoulder ring and outline, and no facet line along the tenon (inv 16)', () => {
    const along = partGeometry(rung()).edges.filter(([p, q]) => Math.min(p.length, q.length) > 18.5 && Math.abs(p.width - q.width) < 1e-9 && Math.abs(p.thickness - q.thickness) < 1e-9);
    expect(along).toEqual([]);
  });
  it('is its own geometry, and a square one keeps its key', () => {
    const { slopeWidth: _w, slopeThickness: _t, ...square } = T;
    expect(geometryKey(rung())).not.toBe(geometryKey(rung({ ...T, slopeWidth: 0.4 })));
    expect(geometryKey(rung(square))).not.toContain('|tt:');
  });
  it('a taper follows its cone across the slope', () => {
    const b = rung({ ...T, taper: 10 });
    const verts = boardBodies(b).flatMap((x) => x.faces).filter((f) => f.ttenon === 't').flatMap((f) => f.verts);
    const k = Math.tan((5 * Math.PI) / 180);
    const round = verts.filter((v) => Math.hypot(v[1] - 0.5, v[2] - 0.5) < 0.45);
    expect(round.length).toBeGreaterThan(HOLE_SEGMENTS);
    for (const v of round) expect(Math.hypot(v[1] - 0.5, v[2] - 0.5)).toBeCloseTo(5 / 16 - k * (v[0] - 19), 9);
  });
});

describe('its faults and trims (F4)', () => {
  it('the outermost corner stops short of the end, the innermost short of everything else', () => {
    expect(kinds({})).toEqual([]);
    expect(kinds({ length: 0.375 })).toEqual(['shoulder-past-end']);
    expect(kinds({ length: 0.376 })).toEqual([]);
    const cut = (station: number) => ({ cuts: [{ id: 'c', face: 'thickness', from: 'max', across: 'width', offset: station, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 }] }) as unknown as Partial<Board>;
    const old = kinds({ slopeWidth: undefined, slopeThickness: undefined }, cut(18.7));
    expect([old, kinds({}, cut(18.7)), kinds({}, cut(18.3))]).toEqual([[], ['meets-feature'], []]);
  });
  it('two sloped shoulders may not meet at their corners', () => {
    const b = (gap: number) => withTenons(createBoard({ length: 2 + gap, width: 1, thickness: 1 }), [{ ...T, id: 'a', end: 'min' }, T]);
    expect(tenonFaults(b(0.7), T).map((f) => f.kind)).toContain('too-long');
    expect(tenonFaults(b(0.8), T)).toEqual([]);
  });
  it('an end cut may not reach the outermost corner', () => {
    // A miter across the end, deepest `deep` at one edge, 0 at the other: at the centre deep/2 off the finished tip.
    const cut = (deep: number) => ({ angleCuts: [{ id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [1, deep]] }] }) as unknown as Partial<Board>;
    const sq = { slopeWidth: undefined, slopeThickness: undefined };
    // Square: refused from deep = deep/2 + 1, so 2; sloped (reach 0.375): from deep/2 + 0.625, so 1.25.
    expect([kinds(sq, cut(1.9)).includes('cut-reaches-shoulder'), kinds(sq, cut(2.1)).includes('cut-reaches-shoulder')]).toEqual([false, true]);
    expect([kinds({}, cut(1.2)).includes('cut-reaches-shoulder'), kinds({}, cut(1.3)).includes('cut-reaches-shoulder')]).toEqual([false, true]);
  });
  it('a wedge kerf and a pin stop short of the slope', () => {
    const w = { wedges: 1 as const, wedgeKerf: 1 / 16, wedgeSpread: 'width' as const };
    expect(kinds({ ...w, wedgeDepth: 0.62 })).toEqual([]);
    expect(kinds({ ...w, wedgeDepth: 0.63 })).toEqual(['wedges']);
    const pin = (pinAt: number, o: Partial<RoundTenon> = {}) => { const t = { ...T, pinDiameter: 0.125, pinAt, pinAcross: 'width' as const, ...o }; return roundPinFaults(rung(t), t); };
    // Along the width the shoulder rises 5/16 x 0.5 at the tenon's side, past the bore's own 1/16 wall.
    expect(pin(0.2)).toEqual(['leaves-tenon']);
    expect(pin(0.23)).toEqual([]);
    expect(pin(0.07, { slopeWidth: undefined, slopeThickness: undefined })).toEqual([]);
  });
  it('contact and a run between the shoulders end at the innermost corner', () => {
    expect(Math.max(...contactRegions(rung()).map((r) => r.length[1]))).toBeCloseTo(18.625, 9);
    expect(endShoulder(rung(), 'length', 'max', { across: 'width', from: 'min' } as never)).toBeCloseTo(18.625, 9);
  });
});

describe('mirrors and storage (F1, F5)', () => {
  it('flips by flags, its own inverse, and the wood is the reflection', () => {
    expect(mirrorTenons([T], 'length')).toEqual([{ ...T, end: 'min', slopeWidth: -0.5, slopeThickness: 0.25 }]);
    expect(mirrorTenons([T], 'width')).toEqual([{ ...T, slopeWidth: -0.5 }]);
    expect(mirrorTenons([T], 'thickness')).toEqual([{ ...T, slopeThickness: 0.25 }]);
    for (const d of ['length', 'width', 'thickness'] as const) expect(mirrorTenons(mirrorTenons([T], d), d)).toEqual([T]);
    const b = rung(T, { position: [3, 0, 5] });
    const m = mirrorPart(b);
    const key = (x: Board, sx: number) => partGeometry(x).edges.flat().map((p) => toWorld(x, p)).map(([X, Y, Z]) => [sx * X!, Y!, Z!].map((v) => (Math.round(v * 1e6) / 1e6 + 0).toFixed(5)).join()).sort();
    expect(new Set(key(m, -1))).toEqual(new Set(key(b, 1)));
  });
  it('loads a good one, drops the tenon for a bad one, and keeps no 0 (schema 87)', () => {
    expect(CURRENT_VERSION).toBe(92);
    const load = (o: object) => (migrateDocument(JSON.parse(JSON.stringify({ ...createDocument(), boards: [rung({ ...T, ...o } as RoundTenon)] }))).boards[0] as Board).tenons;
    expect(load({})).toEqual([T]);
    for (const bad of ['x', null, 1.6, -1.6]) expect(load({ slopeWidth: bad })).toBeUndefined();
    expect('slopeWidth' in load({ slopeWidth: 0 })![0]!).toBe(false);
    expect(() => migrateDocument({ ...createDocument(), version: 93 })).toThrow(/newer version/);
  });
});

describe('drawn and printed (F9)', () => {
  it('the bench line names the angles and the longer edges', () => {
    expect(shoulderSlopeWords(T)).toBe(' at its middle, cut 26.6° across the width (longer at the width max edge) and 14° across the thickness (longer at the thickness min edge)');
    expect(shoulderSlopeWords({ end: 'min', slopeWidth: 0.5 })).toBe(' at its middle, cut 26.6° across the width (longer at the width min edge)');
    expect(tenonLine(rung(), T, createDocument().units)).toMatch(/shoulder 19" from the other end at its middle, cut 26\.6°/);
  });
  it('a side view slopes the line and starts each side on it', () => {
    const v = buildDiagrams(rung(), createDocument().units).find((x) => x.face === 'thickness')!;
    const s = v.tenons![0]!.slope!;
    const near = v.from === 'max' ? 1 : 0;
    expect(s.line[0]).toBeCloseTo(shoulderStationAt(rung(), T, 0, near), 9);
    expect(s.line[1] - s.line[0]).toBeCloseTo(0.5, 9);
    expect(s.start[0]).toBeCloseTo(19 - 0.5 * (5 / 16), 9);
    expect(s.start[1]).toBeCloseTo(19 + 0.5 * (5 / 16), 9);
  });
  it('each axis the shoulder slopes on has a view that shows it, and no other view is opened', () => {
    const faces = (t: RoundTenon) => buildDiagrams(rung(t), createDocument().units).map((v) => v.face).filter((f) => f !== 'length').sort();
    const { slopeWidth, slopeThickness, ...square } = T;
    expect(faces(square)).toEqual(['thickness']);
    expect(faces({ ...square, slopeWidth })).toEqual(['thickness']);
    expect(faces({ ...square, slopeThickness })).toEqual(['width']);
    expect(faces(T)).toEqual(['thickness', 'width']);
    const v = buildDiagrams(rung(), createDocument().units).find((x) => x.face === 'width')!;
    expect(v.tenons![0]!.slope!.line[1] - v.tenons![0]!.slope!.line[0]).toBeCloseTo(-0.25, 9);
  });
  it('a tapered side starts where its cone meets the slope', () => {
    for (const end of ['min', 'max'] as const) {
      const t: RoundTenon = { ...T, end, taper: 20 };
      const v = buildDiagrams(rung(t), createDocument().units).find((x) => x.face === 'thickness')!;
      const u = end === 'max' ? 1 : -1, s0 = end === 'max' ? 19 : 1;
      v.tenons![0]!.slope!.start.forEach((x, i) => {
        // On the shoulder's line at the side's own height there, the cone's radius having shrunk from the shoulder toward the tip.
        const r = 5 / 16 - Math.tan((10 * Math.PI) / 180) * u * (x - s0);
        expect(x - s0).toBeCloseTo(0.5 * (i === 0 ? -r : r), 9);
      });
    }
  });
  it('the silhouettes start where the shoulder is', () => {
    for (const taper of [undefined, 8]) {
      const b = rung({ ...T, ...(taper ? { taper } : {}) } as RoundTenon);
      const lines = taperedTenonSilhouettes(b, [0, 1, 0]);
      expect(lines).toHaveLength(2);
      for (const l of lines) expect(l.A[0]).toBeCloseTo(shoulderStationAt(b, b.tenons![0]!, l.A[2], 1 - l.A[1]) , 6);
    }
  });
});

describe('seated in a leg (the overlap check splits on the slope)', () => {
  const leg = (id: string, x: number, z: number) => createBoard({ id, name: `Leg ${id}`, posture: 'upright', length: 28, width: 1.75, thickness: 1.75, position: [x, 0, z] });
  const table = (sign: number): SloydDocument => {
    const doc = { ...createDocument(), boards: [leg('A', 0, 0), leg('D', 46.25, 22.25)] };
    const p = stretcherPlan(doc, ['A', 'D'], { height: 8, size: 1, diameter: 5 / 8 });
    if (typeof p === 'string') throw new Error(p);
    const holes = new Map(p.legs.map((l) => [l.id, l.holes]));
    // By hand: each shoulder's centre on the leg's face (7/8 along X from its axis), its slope the face's plane.
    const a = Math.atan(p.rung.swing!);
    const D = Math.hypot(46.25, 22.25);
    const tip = (D - p.rung.length) / 2;
    const tenons = p.rung.tenons!.map((t) => ({ ...t, length: 0.875 / Math.cos(a) - tip, slopeWidth: sign * Math.tan(a) }));
    const next = mapWorld(doc, (w) => w.map((b) => ({ ...b, holes: holes.get(b.id)! })));
    return { ...next, boards: [...next.boards, { ...p.rung, tenons }] };
  };
  const overlaps = (d: SloydDocument) => checkDesign(flatDocument(d), LIMITS).filter((v) => v.kind === 'overlap').length;
  it('flush on both faces: no overlap; sloped the wrong way: overlap', () => {
    expect(worldParts(table(1)).length).toBe(3);
    const n = [overlaps(table(1)), overlaps(table(-1))];
    expect(Math.min(...n)).toBe(0);
    expect(Math.max(...n)).toBeGreaterThan(0);
  });
});
