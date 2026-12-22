import { describe, expect, it } from 'vitest';
import { partGeometry } from './bodies';
import { buildCutList } from './cutlist';
import { buildDiagrams } from './diagram';
import { checkDesign } from './designCheck';
import { chamferCut } from './angleCuts';
import { createBoard, createDocument, defaultHole, flatDocument, worldParts } from './document';
import { mortiseFaults } from './mortises';
import { drawView, FRONT, TOP } from './drawing';
import { partFeatures } from './featureKeys';
import { geometryBoard, profileFromFields, type ProfileFields } from './profiles';
import { smoothLines } from './curves';
import { twoSide } from './sweepFixtures';
import { clearance } from './roundStockFixtures';
import { resizedSection, roundRefusal, roundStock, squaredAgain, turnedRound } from './roundStock';
import { toWorld } from './snapPoints';
import { squareStoolDocument } from './stoolFixture';
import { bodySpans, refitPlan, stretcherOf, stretcherPlan } from './stretchers';
import { mapWorld } from './treeEdit';
import { IMPERIAL } from '../units/length';
import type { Board, ProfileCut, SloydDocument } from './types';

const bar = (o: Partial<Board> = {}) => createBoard({ id: 'r', name: 'Rung', posture: 'flat', length: 14, width: 1, thickness: 1, position: [0, 5, 0], ...o });
const prof = (id: string, f: Partial<ProfileFields>): ProfileCut => ({ id, ...profileFromFields({ through: 'length', uFrom: 'min', vFrom: 'max', kind: 'roundover', facing: 'v', size: 0.25, ...f }) });
const WORDS = 'Turn it round, 1" diameter, end to end';

describe('round stock (fu 477): the recogniser', () => {
  it('reads the diameter of a turned part, other features aside', () => {
    expect(roundStock(turnedRound(bar()))).toBe(1);
    expect(roundStock({ ...turnedRound(bar()), holes: [{ ...defaultHole(bar()), id: 'h' }] })).toBe(1);
  });
  const r = turnedRound(bar());
  const swap = (p: ProfileCut) => ({ ...r, profiles: [p, ...r.profiles.slice(1)] });
  const first = r.profiles[0]!;
  it.each([
    ['square stock', bar()],
    ['three of the four', { ...r, profiles: r.profiles.slice(1) }],
    ['one edge twice', { ...r, profiles: [...r.profiles.slice(1), { ...r.profiles[1]!, id: 'x' }] }],
    ['a radius off by a thousandth', swap({ ...first, size: 0.499 })],
    ['a fillet', swap({ ...first, fillet: 0.01 })],
    ['a cove', swap({ ...first, kind: 'cove' })],
    ['a stopped one', swap({ ...first, run: { start: { side: { across: 'width', from: 'min' }, through: 'min' }, end: { side: { across: 'width', from: 'min' }, from: 'min', at: 9 } } })],
    ['a wider part', { ...r, width: 1.25 }],
    ['a thicker part', { ...r, thickness: 1.25 }],
  ])('%s is not round', (_n, b) => expect(roundStock(b as Board)).toBeNull());
  it('replaces the long edges own profiles, keeps an end edge one, and squares again', () => {
    const b = bar({ profiles: [prof('a', {}), prof('e', { through: 'width', uFrom: 'max', size: 0.1 })] });
    const t = turnedRound(b);
    expect(t.profiles.map((p) => p.id)[0]).toBe('e');
    expect(t.profiles).toHaveLength(5);
    expect(t.profiles.map((p) => p.id)).toContain('a');
    expect(squaredAgain(t).profiles.map((p) => p.id)).toEqual(['e']);
  });
  it('leaves a run that turns from a long edge onto an end alone, and one back to the other long edge', () => {
    const side = (from: 'min' | 'max') => ({ across: 'width' as const, from });
    const wrap: ProfileCut = { ...prof('w', {}), run: { start: { side: side('min'), from: 'min', at: 5 }, end: { side: side('max'), from: 'min', at: 5 } } };
    expect(squaredAgain(bar({ profiles: [wrap] })).profiles).toEqual([wrap]);
    const turnOn = twoSide('t', side('min'), 5, { across: 'length', from: 'min' }, 0.5);
    expect(squaredAgain(bar({ profiles: [turnOn] })).profiles).toEqual([turnOn]);
  });
  it('drops the long-edge chamfers the turning takes away (an octagon), keeps one that bites into the round', () => {
    const cham = (leg: number) => bar({ angleCuts: [{ id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: leg, legAlong: leg }, bar()) }] });
    // By hand: an octagon's chamfer on a 1" square has legs 1 - 1/√2, and its flat just touches the circle.
    expect(turnedRound(cham(1 - Math.SQRT1_2)).angleCuts).toEqual([]);
    expect(turnedRound(cham(0.295)).angleCuts).toHaveLength(1);
    expect(turnedRound(cham(0.25)).angleCuts).toEqual([]);
    expect(turnedRound(cham(0.4)).angleCuts).toHaveLength(1);
    expect(roundStock(turnedRound(cham(0.25)))).toBe(1);
  });
  it('names what turning would break', () => {
    expect(roundRefusal(bar(), turnedRound(bar()))).toBeNull();
    const near = bar({ holes: [{ id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 7, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.2 }] });
    expect(roundRefusal(near, turnedRound(near))).toBe('hole');
    const mortised = (inset: number) => bar({ mortises: [{ id: 'm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 7, acrossFrom: 'min', inset, long: 2, short: 0.25, depth: 0.5 }] });
    expect(mortiseFaults(mortised(0.2), mortised(0.2).mortises![0]!)).toEqual([]);
    expect(roundRefusal(mortised(0.2), turnedRound(mortised(0.2)))).toBe('mortise');
  });
});

describe('round stock: said once everywhere (R3)', () => {
  const b = turnedRound(bar({ profiles: [] }));
  it('the cut list, the part diagram and the Plans key', () => {
    const doc: SloydDocument = { ...createDocument(), boards: [b] };
    const said: string[] = [];
    JSON.stringify(buildCutList(flatDocument(doc)), (_k, v: unknown) => { if (typeof v === 'string' && /round/i.test(v)) said.push(v); return v; });
    expect(new Set(said)).toEqual(new Set([WORDS]));
    const notes = buildDiagrams(b, IMPERIAL).flatMap((v) => v.curveNotes.map((n) => n.text));
    expect(notes.length).toBeGreaterThan(0);
    expect(new Set(notes)).toEqual(new Set([WORDS]));
    const keys = partFeatures(b, IMPERIAL).filter((k) => k.tags.some((t) => t.includes(':curve:')));
    expect(keys.map((k) => k.text)).toEqual(['Round, 1" diameter']);
    expect(keys[0]!.tags).toHaveLength(4);
  });
  it('end roundovers of the same radius keep their own lines', () => {
    const ends = (['min', 'max'] as const).map((uFrom) => prof('e' + uFrom, { through: 'width', uFrom, size: 0.5 }));
    const text = JSON.stringify(buildCutList(flatDocument({ ...createDocument(), boards: [{ ...b, profiles: [...ends, ...b.profiles] }] })));
    expect(text).not.toContain('all four');
  });
});

describe('round stock: no line along the turning (R4)', () => {
  const long = (b: Board) => partGeometry(b).edges.filter(([p, q]) => Math.abs(p.length - q.length) > 10).length;
  it('a round has none, a smaller rounding its eight, a bullnose loses its midline', () => {
    expect(long(turnedRound(bar()))).toBe(0);
    expect(long({ ...turnedRound(bar()), profiles: turnedRound(bar()).profiles.map((p) => ({ ...p, size: 0.4 })) })).toBe(0);
    const nose = bar({ width: 4, profiles: [prof('t', { size: 0.5 }), prof('u', { size: 0.5, vFrom: 'min' })] });
    expect(long(nose)).toBe(2); // the two square edges of the far side
  });
  it('the smooth pairs: at each of the four places two arcs meet, their own two and exactly one more', () => {
    const t = turnedRound(bar());
    const met = (b: Board) => { const at = smoothLines(geometryBoard(b)).map((l) => l.p.map((v) => v.toFixed(6)).join()); return at.filter((p) => at.filter((q) => q === p).length > 1).length; };
    expect(met(t)).toBe(12);
    expect(met({ ...t, profiles: t.profiles.map((p) => ({ ...p, size: 0.4 })) })).toBe(0);
  });
  it('a join that does not meet tangent keeps its line', () => {
    // A roundover over a cove on one edge: they meet at half thickness, the cove's face square to the roundover's.
    const b = bar({ width: 4, profiles: [prof('t', { size: 0.5 }), prof('u', { size: 0.5, vFrom: 'min', kind: 'cove' })] });
    expect(long(b)).toBeGreaterThan(2);
  });
  it.each([['level', bar(), 14], ['swung', bar({ swing: 0.3 }), 14 * Math.cos(Math.atan(0.3))]] as const)('%s: its two long outline lines, once each, in Front', (_n, sq, run) => {
    const lines = drawView([turnedRound(sq)], FRONT).visible.filter((s) => Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 10);
    expect(lines.map((s) => s.a[1]).sort()).toEqual([5, 6]);
    for (const s of lines) expect(Math.abs(s.a[0] - s.b[0])).toBeCloseTo(run, 9);
    expect(drawView([turnedRound(sq)], TOP).visible.filter((s) => Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 10)).toHaveLength(2);
  });
});

describe('round stock: another diameter keeps the centre line (R2)', () => {
  it.each([
    ['level', bar()], ['swung', bar({ swing: 0.4, rotation: 90 })],
    ['leaning', bar({ posture: 'upright', lean: { x: 0.2, z: 0.1, face: 'width', square: true } })],
    ['leaning rail', bar({ lean: { x: 0.2, z: 0.1, face: 'width', square: true } })],
  ] as const)('%s', (_n, b) => {
    const mid = (x: Board, l: number) => toWorld(x, { length: l, width: x.width / 2, thickness: x.thickness / 2 });
    const next = resizedSection(b, 1.5);
    expect([next.width, next.thickness]).toEqual([1.5, 1.5]);
    for (const l of [0, 14]) mid(next, l).forEach((v, i) => expect(v).toBeCloseTo(mid(b, l)[i]!, 9));
  });
});

type O = Parameters<typeof stretcherPlan>[2];
const leg = (id: string, x: number, z: number) => createBoard({ id, name: `Leg ${id}`, posture: 'upright', length: 28, width: 1.75, thickness: 1.75, position: [x, 0, z] });
const add = (doc: SloydDocument, a: string, b: string, o: O) => {
  const p = stretcherPlan(doc, [a, b], o);
  if (typeof p === 'string') throw new Error(p);
  const holes = new Map(p.legs.map((l) => [l.id, l.holes]));
  const next = mapWorld(doc, (w) => w.map((x) => (holes.has(x.id) ? { ...x, holes: holes.get(x.id)! } : x)));
  return { doc: { ...next, boards: [...next.boards, p.rung] } as SloydDocument, rung: p.rung, gap: p.gap };
};
const O1: O = { height: 8, size: 1, diameter: 5 / 8 };

describe('a round rung (R5)', () => {
  const pair = (dx: number, dz: number): SloydDocument => ({ ...createDocument(), boards: [leg('A', 0, 0), leg('D', dx, dz)] });
  // The rung's length is cut to the grid: a square-shouldered rung stands off by up to this much more than the slope alone needs.
  const SLACK = 1 / 32;
  const within = (gap: number, need: number) => { expect(gap).toBeGreaterThanOrEqual(need - 1e-9); expect(gap).toBeLessThanOrEqual(need + SLACK); };
  it('one way off square: the gap is the diameter times the slope, exactly as the square rung reads', () => {
    const g = add(pair(40, 3), 'A', 'D', { ...O1, round: true });
    expect(roundStock(g.rung)).toBe(1);
    within(g.gap, 3 / 40);
    expect(g.gap).toBeCloseTo(add(pair(40, 3), 'A', 'D', O1).gap, 9);
  });
  it('past the leg edge: never less than the circle needs, never more than the square', () => {
    const round = add(pair(46.25, 22.25), 'A', 'D', { ...O1, round: true });
    // By hand: the axis crosses the face 7/8·tan a off its middle, the circle reaches 1/2 / cos a nearer, and the wood stops at 7/8.
    const a = Math.atan(22.25 / 46.25);
    within(round.gap, (0.875 - 0.875 * Math.tan(a) + 0.5 / Math.cos(a)) * Math.sin(a));
    expect(round.gap).toBeLessThanOrEqual(add(pair(46.25, 22.25), 'A', 'D', O1).gap + 1e-9);
    for (const r of [round, add(pair(46.25, 22.25), 'A', 'D', { ...O1, round: true, fitted: true })])
      expect(checkDesign(flatDocument(r.doc), { width: null, depth: null, height: null, maxParts: 9 }).filter((v) => v.kind === 'overlap')).toEqual([]);
  });
  it('is never let into the leg, wherever its length falls on the grid', () => {
    const lean = { x: 0.15, z: 0.1, face: 'width' as const, square: true as const };
    for (let n = 0; n < 16; n += 1) {
      const doc: SloydDocument = { ...createDocument(), boards: [{ ...leg('A', 0, 0), lean }, { ...leg('D', 46.25 + n / 256, 22.25), lean }] };
      const r = add(doc, 'A', 'D', { height: 8, size: 1.25, diameter: 0.5, round: true });
      expect(clearance(r.doc, r.rung.id).every((d) => d >= -1e-9)).toBe(true);
    }
  });
  it('takes a rung whose square corners would hang off a leaning leg, where its circle does not', () => {
    const lean = { x: 0, z: 0.2, face: 'width' as const, square: true as const };
    const doc: SloydDocument = { ...createDocument(), boards: [{ ...leg('A', 0, 0), lean }, { ...leg('D', 30, 0), lean }] };
    const o: O = { height: 8, size: 1.5, diameter: 0.75 };
    expect(typeof stretcherPlan(doc, ['A', 'D'], o)).toBe('string');
    expect(stretcherOf(worldParts(add(doc, 'A', 'D', { ...o, round: true }).doc), add(doc, 'A', 'D', { ...o, round: true }).rung)).not.toBeNull();
  });
  it('across a compound stool, past the legs edges', () => {
    const lean = { x: 0.15, z: 0.1, face: 'width' as const, square: true as const };
    const doc: SloydDocument = { ...createDocument(), boards: [{ ...leg('A', 0, 0), lean }, { ...leg('D', 46.25, 22.25), lean }] };
    const [a, b] = ['A', 'D'];
    const o: O = { height: 8, size: 1.25, diameter: 0.5 };
    const r = add(doc, a!, b!, { ...o, round: true });
    // Measured on the leg's own wood: from each point of the shoulder's circle, the way on to the leg (its side, past the face's edge).
    const rung = worldParts(r.doc).find((p) => p.id === r.rung.id)!;
    const legs = stretcherOf(worldParts(r.doc), rung)!.legs;
    const off = rung.tenons!.map((t, i) => Array.from({ length: 720 }, (_, n) => {
      const [w, th] = [0.625 + 0.625 * Math.cos(n * Math.PI / 360), 0.625 + 0.625 * Math.sin(n * Math.PI / 360)];
      const at = (x: number) => toWorld(rung, { length: x, width: w, thickness: th });
      const l = t.end === 'max' ? rung.length - t.length : t.length;
      const p = at(l), q = at(l + (t.end === 'max' ? 1 : -1));
      return bodySpans(legs[i]!, p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]])[0]?.[0] ?? null;
    }));
    for (const end of off) {
      const d = end.filter((v) => v !== null);
      expect(Math.min(...d)).toBeGreaterThanOrEqual(0);   // never into the leg
      expect(Math.min(...d)).toBeLessThanOrEqual(SLACK);  // and no further off than the length's grid
    }
    expect(Math.max(...off.flat().map((v) => v ?? 0))).toBeCloseTo(r.gap, 2);
    expect(r.gap).toBeLessThan(add(doc, a!, b!, o).gap);
  });
  it('on a compound stool: less than the square, seated, refits to itself, and cuts to the legs', () => {
    const doc = squareStoolDocument();
    const [a, b] = ['Front left', 'Front right'].map((n) => worldParts(doc).find((x) => x.name === n)!.id) as [string, string];
    const o: O = { height: 5, size: 0.875, diameter: 0.5 };
    const sq = add(doc, a, b, o), rd = add(doc, a, b, { ...o, round: true }), cut = add(doc, a, b, { ...o, round: true, fitted: true });
    // The plane's slopes across and up the rung, read off the cut shoulder: a square's corners reach |s1| + |s2|, a circle hypot(s1, s2).
    const t = cut.rung.tenons![0]!;
    const [s1, s2] = [Math.abs(t.slopeWidth!), Math.abs(t.slopeThickness!)];
    within(sq.gap, 0.875 * (s1 + s2));
    within(rd.gap, 0.875 * Math.hypot(s1, s2));
    expect(rd.gap).toBeLessThan(sq.gap);
    expect(cut.gap).toBe(0);
    for (const x of [rd, cut]) {
      const rung = worldParts(x.doc).find((p) => p.id === x.rung.id)!;
      const found = stretcherOf(worldParts(x.doc), rung)!;
      expect(found).toMatchObject({ seated: true });
      expect(found.gap).toBeCloseTo(x.gap, 9); // read off the rung as it was planned
      const p = refitPlan(x.doc, rung.id);
      if (typeof p === 'string') throw new Error(p);
      for (const r of p.rungs) { const m = { ...rung, ...r.patch }; expect(m.length).toBeCloseTo(rung.length, 9); expect(roundStock(m)).toBe(0.875); }
    }
    expect(stretcherOf(worldParts(cut.doc), cut.rung)).toMatchObject({ fitted: 'flush' });
  });
});
