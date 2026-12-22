import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, CutFrom, HoleRow, SloydDocument } from './types';
import { createBoard, createDocument, migrateDocument } from './document';
import { worldParts } from './tree';
import { sharedOf } from './links';
import { bevelCut, chamferCut, endCutOf, miterCut, miterFields } from './angleCuts';
import { cutEndToFitPlan, type CutToFit } from './cutToFit';
import { rectTenonCorners } from './rectTenons';
import { stockFace } from './mortiseFit';
import { toWorld } from './snapPoints';
import { chooseFace } from './lean';
import { DIMENSION_ORDER } from './geometry';
import { frameParts } from './splineFixtures';
import { dot, sub } from './vec';
import { cutoutCurve } from './curves';
import { biscuitSpec } from './biscuitModel';
import { dovetailMoveClear } from './dovetailText';
import { CUT_END_CORNER, CUT_END_TWO, cutEndCrosses, cutEndInTheWay, cutToFitContainers } from './rectTenonText';
import { useStore } from '../store/store';

/** Cut to fit on an end with no tenon (fu 1209 (b)): the end cut to lie on the face its centre line meets. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null,
  tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const leg = (over: Partial<Board> = {}) =>
  createBoard({ id: 'leg', name: 'Leg', posture: 'upright', length: 28, width: 3, thickness: 3, position: [20, 0, -1.5], ...over });
const rail = (over: Partial<Board> = {}) =>
  createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 18, width: 3, thickness: 0.75, position: [0, 12, -0.375], ...over });
const raked = (x: number, z = 0, over: Partial<Board> = {}) => leg({ lean: { x, z, face: chooseFace(createBoard({ posture: 'upright' }), x, z), ...(x !== 0 && z !== 0 ? { square: true as const } : {}) }, ...over });
const docOf = (...boards: Board[]) => migrateDocument({ ...createDocument('Fit'), boards });
const part = (doc: SloydDocument, id = 'r') => worldParts(doc).find((b) => b.id === id)!;
const ask = (doc: SloydDocument, end: CutFrom = 'max', id = 'r') => cutEndToFitPlan(doc, id, end, end === 'max' ? 'new-cut' : 'new-cut-min');
const plan = (doc: SloydDocument, end: CutFrom = 'max', id = 'r'): CutToFit => {
  const p = ask(doc, end, id);
  if (p === null || typeof p === 'string') throw new Error(String(p));
  return p;
};
/** The end's four corners in the world. */
const corners = (b: Board, end: CutFrom) => rectTenonCorners(b, { id: 'x', end, length: 0, width: b.width, widthFrom: 'min', widthInset: 0, thickness: b.thickness, thicknessFrom: 'min', thicknessInset: 0 })
  .slice(0, 4).map(([length, width, thickness]) => toWorld(b, { length, width, thickness }));
/** The end lies on one stock face of the target, and the other end is where it was. */
const lands = (before: SloydDocument, p: CutToFit, end: CutFrom, id = 'r') => {
  const b = part(p.doc, id), to = part(p.doc, p.targetId);
  const off = DIMENSION_ORDER.flatMap((face) => (['min', 'max'] as const).map((from) => {
    const f = stockFace(to, face, from);
    return Math.max(...corners(b, end).map((q) => Math.abs(dot(f.n, sub(q, f.p)))));
  }));
  expect(Math.min(...off)).toBeLessThan(1e-9);
  const far = end === 'max' ? 'min' : 'max';
  const was = corners(part(before, id), far);
  corners(b, far).forEach((q, i) => q.forEach((v, k) => expect(v).toBeCloseTo(was[i]![k]!, 9)));
  expect(ask(p.doc, end, id)).toBeNull(); // it is on the face now
  expect(migrateDocument(structuredClone(p.doc))).toEqual(p.doc); // and it opens as it was saved
};
const hole = (over: Partial<HoleRow> = {}): HoleRow =>
  ({ id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 17, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5, ...over });

describe('cutEndToFitPlan (fu 1209 (b))', () => {
  it('a square end to a raked leg, from short of it and from inside it, by a plain miter', () => {
    for (const length of [18, 23.4]) {
      const d = docOf(raked(0.15), rail({ length }));
      const p = plan(d);
      expect(p.targetId).toBe('leg');
      expect(Math.sign(p.amount)).toBe(length === 18 ? 1 : -1);
      expect(miterFields(p.cut!, p.after)!.ratio).toBeCloseTo(0.15, 9);
      expect(p.cut!.id).toBe('new-cut');
      lands(d, p, 'max');
    }
  });
  it('to a leg raked both ways by a compound miter, and at the min end', () => {
    const d = docOf(raked(0.15, 0.1), rail());
    const p = plan(d);
    expect(p.cut!.across).toBeDefined();
    lands(d, p, 'max');
    const e = docOf(raked(-0.2, 0, { position: [-8, 0, -1.5] }), rail());
    const q = plan(e, 'min');
    lands(e, q, 'min');
  });
  it('a miter there is replaced and keeps its id; a square face takes it off', () => {
    const r = rail();
    const mitred = rail({ angleCuts: [{ id: 'mine', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 0.5 }, r) }] });
    const d = docOf(raked(0.15), mitred);
    const p = plan(d);
    expect(p.after.angleCuts).toEqual([p.cut]);
    expect(p.cut!.id).toBe('mine');
    lands(d, p, 'max');
    const sq = docOf(leg(), mitred);
    const q = plan(sq);
    expect(q.cut).toBeNull();
    expect(q.after.angleCuts).toEqual([]);
    expect(q.after.length).toBeCloseTo(20, 12);
    lands(sq, q, 'max');
  });
  it('a brace at an angle, in plan or leaning, however steep a plain miter it takes; its other end stays put', () => {
    for (const swing of [0.5, 1]) {
      const d = docOf(leg({ thickness: 60, position: [20, 0, -30] }), rail({ swing }));
      const p = plan(d);
      expect(miterFields(p.cut!, p.after)!.across).toBe('thickness');
      lands(d, p, 'max');
    }
    const steep = ([0.6, -0.6] as const).map((swing) => {
      const wall = createBoard({ id: 'leg', name: 'Leg', posture: 'on-edge', rotation: 90, length: 80, width: 30, thickness: 1, position: [24, 0, -40], swing });
      const d = docOf(wall, rail({ swing: 0.8 }));
      const p = plan(d);
      lands(d, p, 'max');
      return miterFields(p.cut!, p.after)!.ratio;
    });
    expect(Math.max(...steep)).toBeGreaterThan(1);
    const post = createBoard({ id: 'brace', name: 'Brace', posture: 'upright', length: 20, width: 2, thickness: 1.5, position: [0, 0, 0], lean: { x: 0.6, z: 0, face: chooseFace(createBoard({ posture: 'upright' }), 0.6, 0) } });
    const top = createBoard({ id: 'top', name: 'Top', posture: 'flat', length: 60, width: 30, thickness: 1, position: [-30, 24, -15] });
    const floor = createBoard({ id: 'floor', name: 'Floor', posture: 'flat', length: 60, width: 30, thickness: 1, position: [-30, -6, -15] });
    const d = docOf(post, top, floor);
    for (const end of ['min', 'max'] as const) { const p = plan(d, end, 'brace'); expect(p.cut).not.toBeNull(); lands(d, p, end, 'brace'); }
  });
  it('nothing is offered: on a face, meeting nothing, on a miter joint, in a housing, or with a joint of its own', () => {
    expect(ask(docOf(leg(), rail({ length: 20 })))).toBeNull();
    expect(ask(docOf(leg({ position: [20, 0, 10] }), rail()))).toBeNull();
    const frame = docOf(...frameParts());
    for (const id of ['L', 'R', 'T', 'B']) for (const end of ['min', 'max'] as const) expect(ask(frame, end, id)).toBeNull();
    const dado = { id: 'd', face: 'width' as const, from: 'min' as const, across: 'thickness' as const, offset: 11.9, width: 3.2, depth: 0.5, stopMin: 0, stopMax: 0 };
    const housed = docOf(leg({ thickness: 3, cuts: [dado] }), rail({ length: 20.5 }), leg({ id: 'beyond', name: 'Beyond', position: [30, 0, -1.5] }));
    expect(ask(housed)).toBeNull();
    const t = { id: 't', end: 'max' as const, length: 1, width: 2, widthFrom: 'min' as const, widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 };
    expect(ask(docOf(leg(), rail({ rectTenons: [t] })))).toBeNull();
    expect(ask(docOf(leg(), rail({ rectTenons: [{ ...t, end: 'min' }] })))).not.toBeNull();
    expect(cutEndToFitPlan(docOf(leg()), 'gone', 'max', 'x')).toBeNull();
  });
  it('what runs out through the end is cut through, longer or shorter, and still runs out', () => {
    const r = rail();
    const side = { across: 'width', from: 'max' } as const;
    const runners: Partial<Board>[] = [
      { cuts: [{ id: 'g', face: 'width', from: 'min', across: 'length', offset: 0.25, width: 0.25, depth: 0.375, stopMin: 0, stopMax: 0 }] },
      { profiles: [{ id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: { side, through: 'min' }, end: { side, through: 'max' } } }] },
      { angleCuts: [{ id: 'b', ...bevelCut({ face: 'width', from: 'max', longSide: 'min', ratio: 0.3 }, r) }] },
      { angleCuts: [{ id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.25, legAlong: 0.25 }, r) }] },
      { angleCuts: [{ id: 't', kind: 'taper', face: 'width', from: 'max', along: 'length', alongFrom: 'min', points: [[2, 0], [18, 1]] }] },
      { bands: [{ side, type: 'band-iron-on' }] },
    ];
    for (const over of runners) for (const length of [18, 23.4]) {
      const d = docOf(raked(0.15), rail({ ...over, length }));
      const p = plan(d);
      if (over.cuts) expect(p.after.cuts[0]).toMatchObject({ stopMin: 0, stopMax: 0 });
      if (over.profiles) expect(p.after.profiles).toEqual(part(d).profiles);
    }
  });
  it('anything else at the end refuses, longer or shorter; past it, it is left where it was', () => {
    const r = rail();
    const kinds: [string, (length: number) => Partial<Board>][] = [
      ['hole', (l) => ({ holes: [hole({ face: 'length', along: 'width', acrossFrom: 'min', depth: 1, station: 1.5, inset: 0.375, from: 'max' })], length: l })],
      ['cut', (l) => ({ cuts: [{ id: 'n', face: 'width', from: 'min', across: 'thickness', offset: l - 0.75, width: 0.75, depth: 1, stopMin: 0, stopMax: 0 }], length: l })],
      ['angle-cut', (l) => ({ angleCuts: [{ id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'length', alongFrom: 'max', legFace: 0.5, legAlong: 0.5 }, { ...r, length: l }) }], length: l })],
      ['curve', (l) => ({ curves: [{ id: 'c', ...cutoutCurve({ through: 'thickness', along: 'width', side: 'max', from: 'min', at: 1.5, length: 1, inset: 0, width: 1, radius: 0.125 }) }], length: l })],
      ['band', (l) => ({ bands: [{ side: { across: 'length', from: 'max' }, type: 'band-iron-on' }], length: l })],
    ];
    for (const [key, over] of kinds) for (const length of [18, 23.4]) {
      if (key === 'curve' && ask(docOf(raked(0.15), rail(over(length)))) === null) continue;
      expect([key, length, ask(docOf(raked(0.15), rail(over(length))))]).toEqual([key, length, cutEndInTheWay('Rail', 'max', key)]);
    }
    const inside = docOf(raked(0.15), rail({ length: 23.4, holes: [hole({ station: 22.5 })] })); // in the piece cut off
    expect(ask(inside)).toBe(cutEndInTheWay('Rail', 'max', 'hole'));
    const clear = docOf(raked(0.15), rail({ length: 23.4, holes: [hole({ station: 15 })] }));
    expect(plan(clear).after.holes[0]!.station).toBe(15);
  });
  it('a mirrored Shape mate and a definition copy take the same end, reflected; two leaning mates each keep their own other end', () => {
    const base = docOf(raked(0.2), rail());
    const { position: _p, ...r } = part(base);
    const doc: SloydDocument = { ...base, shapes: [{ id: 's1', ...sharedOf({ ...r, position: [0, 0, 0] }) }],
      boards: [base.boards[0]!, { id: 'r', name: 'Rail', position: [0, 12, -0.375], rotation: 0, shape: 's1' }],
      definitions: [{ id: 'd', boards: [{ id: 'u', name: 'Back', position: [0, 0, 0], rotation: 0, shape: 's1' }], instances: [], hardware: [] }],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [60, 0, 40], rotation: 0, mirrored: true }] };
    const p = plan(doc);
    lands(doc, p, 'max');
    expect(p.linked).toBe(true);
    const mate = (d: SloydDocument) => worldParts(d).find((b) => b.name === 'Back')!;
    expect(mate(p.doc).length).toBe(p.after.length);
    expect(mate(p.doc).shape).toBe(p.after.shape);
    const cutEnd: CutFrom = endCutOf(mate(p.doc), 'max') ? 'max' : 'min', kept: CutFrom = cutEnd === 'max' ? 'min' : 'max';
    corners(mate(p.doc), kept).forEach((q, i) => q.forEach((v, k) => expect(v).toBeCloseTo(corners(mate(doc), kept)[i]![k]!, 9)));

    // At an angle in plan, the mate's end is its other one: each holds its own.
    const turned = { ...doc, boards: doc.boards.map((b) => (b.id === 'r' ? { ...b, swing: 0.3 } : { ...b, thickness: 60, position: [20, 0, -30] })),
      definitions: [{ ...doc.definitions[0]!, boards: [{ ...doc.definitions[0]!.boards[0]!, swing: 0.4 }] }] } as SloydDocument;
    const w = plan(turned);
    lands(turned, w, 'max');
    const end2: CutFrom = endCutOf(mate(w.doc), 'max') ? 'max' : 'min', kept2: CutFrom = end2 === 'max' ? 'min' : 'max';
    expect(end2).toBe('min');
    corners(mate(w.doc), kept2).forEach((q, i) => q.forEach((v, k) => expect(v).toBeCloseTo(corners(mate(turned), kept2)[i]![k]!, 9)));

    const brace = (id: string, name: string, x: number, slope: number) => createBoard({ id, name, posture: 'upright', length: 20, width: 2, thickness: 1.5, position: [x, 0, 0], lean: { x: slope, z: 0, face: chooseFace(createBoard({ posture: 'upright' }), slope, 0) } });
    const top = createBoard({ id: 'top', name: 'Top', posture: 'flat', length: 60, width: 30, thickness: 1, position: [-30, 24, -15] });
    setup(docOf(brace('a', 'One', 0, 0.6), brace('b', 'Two', 12, -0.3), top));
    s().linkBoards(['a', 'b']);
    const was = s().doc;
    expect(part(was, 'a').shape).toBeDefined();
    const q = plan(was, 'max', 'a');
    lands(was, q, 'max', 'a');
    expect(part(q.doc, 'b').length).toBe(part(q.doc, 'a').length);
    corners(part(q.doc, 'b'), 'min').forEach((c, i) => c.forEach((v, k) => expect(v).toBeCloseTo(corners(part(was, 'b'), 'min')[i]![k]!, 9)));
  });
  it('refused: two parts as near, a corner, another assembly, and ends that would cross at one corner', () => {
    expect(ask(docOf(leg({ position: [19, 0, -1.5] }), rail(), leg({ id: 'k', name: 'Other', position: [19, 0, -1.5] })))).toBe(CUT_END_TWO('Leg', 'Other'));
    const post = createBoard({ id: 'leg', name: 'Leg', posture: 'on-edge', length: 6, width: 30, thickness: 6, position: [17, 0, -3], swing: 1 });
    expect(ask(docOf(post, rail({ length: 10 })))).toBe(CUT_END_CORNER('Leg'));
    const apart: SloydDocument = { ...createDocument('Two'), boards: [rail()], definitions: [{ id: 'd', boards: [leg({ position: [0, 0, 0] })], instances: [], hardware: [] }],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [20, 0, -1.5], rotation: 0 }] };
    expect(ask(apart)).toBe(cutToFitContainers('Rail', 'Frame › Leg'));
    // A short wide rail to a steep leg: square at the other end, or mitered so the two run side by side, it fits; mitered the other way they cross.
    const short = rail({ length: 7, position: [12, 12, -0.375], width: 6 });
    const near = (longSide: CutFrom | null) => ask(docOf(raked(0.9, 0, { position: [5, 0, -1.5] }),
      { ...short, angleCuts: longSide === null ? [] : [{ id: 'm', ...miterCut({ end: 'min', across: 'width', longSide, ratio: 0.8 }, short) }] }));
    expect(near(null)).toMatchObject({ targetId: 'leg' });
    expect(near('max')).toMatchObject({ targetId: 'leg' });
    expect(near('min')).toBe(cutEndCrosses('Rail', 'Leg'));
  });
});

describe('leaning both ways, turned to the lean (the default Set)', () => {
  const turned = (x: number, z: number) => ({ x, z, face: chooseFace(createBoard({ posture: 'upright' }), x, z) });
  it('a leg leaning so is a target', () => {
    for (const length of [18, 23.4]) {
      const d = docOf(leg({ lean: turned(0.15, 0.1) }), rail({ length }));
      lands(d, plan(d), 'max');
    }
  });
  it('a brace leaning so is cut at both ends, level and in an assembly turned a quarter', () => {
    const slab = (id: string, y: number) => createBoard({ id, name: id, posture: 'flat', length: 60, width: 60, thickness: 1, position: [-30, y, -30] });
    const parts = [createBoard({ id: 'br', name: 'Brace', posture: 'upright', length: 20, width: 2, thickness: 1.5, position: [0, 10, 0], lean: turned(0.5, 0.3) }), slab('top', 34), slab('shelf', 5)];
    const nested: SloydDocument = migrateDocument({ ...createDocument('Turned'), boards: [], definitions: [{ id: 'd', boards: parts, instances: [], hardware: [] }],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 7], rotation: 90 }] });
    for (const d of [docOf(...parts), nested]) {
      const id = worldParts(d).find((b) => b.name === 'Brace')!.id;
      const p = plan(d, 'max', id);
      lands(d, p, 'max', id);
      const q = plan(p.doc, 'min', id);
      lands(p.doc, q, 'min', id);
    }
  });
  it('a rail at an angle in plan in that assembly', () => {
    const nested: SloydDocument = migrateDocument({ ...createDocument('Turned'), boards: [], definitions: [{ id: 'd', boards: [leg({ thickness: 60, position: [20, 0, -30] }), rail({ swing: 0.3 })], instances: [], hardware: [] }],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 7], rotation: 90 }] });
    const id = worldParts(nested).find((b) => b.name === 'Rail')!.id;
    lands(nested, plan(nested, 'max', id), 'max', id);
  });
});

describe('an end seated in a mortise or a bore', () => {
  const seat = { id: 'm', face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, station: 13.5, long: 3, acrossFrom: 'min' as const, inset: 1.5, short: 0.75, depth: 1 };
  it('is not offered a cut out of it; an end run into solid wood is', () => {
    const into = rail({ length: 20.5 });
    expect(ask(docOf(leg(), into))).toMatchObject({ targetId: 'leg', amount: -0.5 });
    expect(ask(docOf(leg({ mortises: [seat] }), into))).toBeNull();
    expect(ask(docOf(leg({ mortises: [seat] }), rail()))).toMatchObject({ targetId: 'leg', amount: 2 }); // short of the mortise: to the face
    const bore = hole({ face: 'width', from: 'min', along: 'length', station: 13.5, acrossFrom: 'min', inset: 1.5, diameter: 1, depth: 1 });
    const peg = rail({ length: 20.5, width: 0.5, thickness: 0.5, position: [0, 13.25, -0.25] });
    expect(ask(docOf(leg(), peg))).toMatchObject({ targetId: 'leg', amount: -0.5 });
    expect(ask(docOf(leg({ holes: [bore] }), peg))).toBeNull();
  });
});

describe('what the new end would reach at the other end', () => {
  /** A short wide rail whose max end is cut to a steep leg: the new end slopes back to about `dx - 3.5`" from the min end. */
  const short = (over: Partial<Board>) => rail({ length: 7, position: [12, 12, -0.375], width: 6, ...over });
  const at = (dx: number, over: Partial<Board>) => docOf(raked(0.9, 0, { position: [dx, 0, -1.5] }), short(over));
  it('a tenon there, rectangular or round, keeps its shoulder clear', () => {
    const rect = { id: 't', end: 'min' as const, width: 2, widthFrom: 'min' as const, widthInset: 2, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 };
    expect(ask(at(5, { rectTenons: [{ ...rect, length: 1 }] }))).toMatchObject({ targetId: 'leg' });
    expect(ask(at(5, { rectTenons: [{ ...rect, length: 2 }] }))).toBe(cutEndCrosses('Rail', 'Leg'));
    const round = { id: 't', end: 'min' as const, diameter: 0.5 };
    expect(ask(at(5, { tenons: [{ ...round, length: 1 }] }))).toMatchObject({ targetId: 'leg' });
    expect(ask(at(5, { tenons: [{ ...round, length: 2 }] }))).toBe(cutEndCrosses('Rail', 'Leg'));
  });
  it('a dovetail or a spline slot there is judged by the store', () => {
    const judged = (dx: number, over: Partial<Board>) => { setup(at(dx, over)); return s().cutEndToFitCheck('r', 'max'); };
    const tails = (depth: number) => ({ dovetails: [{ id: 'd1', dim: 'length' as const, end: 'min' as const, role: 'tails' as const, count: 3, slope: 8, pin: 0.25, depth }] });
    expect(judged(5, tails(0.75))).toMatchObject({ targetId: 'leg' });
    expect(judged(4.2, tails(0.75))).toBe(dovetailMoveClear('Rail'));
    const slot = (depth: number) => ({
      angleCuts: [{ id: 'm', ...miterCut({ end: 'min', across: 'width', longSide: 'max', ratio: 0.8 }, short({})) }],
      miterSlots: [{ id: 'x', end: 'min' as const, stationFrom: 'min' as const, station: 2.5, long: 2, insetFrom: 'min' as const, inset: 0.3, short: 0.125, depth }],
    });
    expect(judged(4, slot(0.25))).toMatchObject({ targetId: 'leg' });
    expect(judged(4, slot(0.75))).toMatch(/slot/);
  });
  it('a biscuit slot in the end is in the way', () => {
    const sp = biscuitSpec('0');
    const slot = { id: 's', face: 'length' as const, from: 'max' as const, along: 'width' as const, alongFrom: 'min' as const, station: 0.3, long: sp.long, acrossFrom: 'min' as const, inset: 0.3, short: sp.short, depth: sp.depth, biscuit: '0' as const };
    expect(ask(docOf(leg(), rail({ biscuitSlots: [slot] })))).toBe(cutEndInTheWay('Rail', 'max', 'slot'));
    expect(ask(docOf(leg(), rail({ biscuitSlots: [{ ...slot, from: 'min' }] })))).toMatchObject({ targetId: 'leg' });
  });
});

describe('the store', () => {
  beforeEach(() => setup(docOf(raked(0.15), rail(), rail({ id: 'k', name: 'Second', position: [0, 12, 40] }))));
  it('one undo entry, the check and the click one decision; nothing while exploded', () => {
    const before = s().doc;
    expect(s().cutEndToFitCheck('r', 'max')).toMatchObject({ targetId: 'leg', copies: 1, linked: false });
    useStore.setState({ explode: 0.5 });
    expect(s().cutEndToFit('r', 'max')).toBeNull();
    expect(s().doc).toBe(before);
    useStore.setState({ explode: 0 });
    expect(s().cutEndToFit('r', 'max')).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(endCutOf(part(s().doc), 'max')).not.toBeNull();
    expect(s().cutEndToFitCheck('r', 'max')).toBeNull();
    s().undo();
    expect(s().doc).toEqual(before);
  });
  it('a linked part follows at its own end', () => {
    s().linkBoards(['r', 'k']);
    expect(part(s().doc).shape).toBeDefined();
    const p = s().cutEndToFitCheck('r', 'max');
    if (p === null || typeof p === 'string') throw new Error(String(p));
    expect(p.linked).toBe(true);
    expect(part(p.doc, 'k').length).toBe(part(p.doc).length);
    expect(part(p.doc, 'k').angleCuts).toHaveLength(1);
    expect(part(p.doc, 'k').shape).toBe(part(p.doc).shape);
  });
});
