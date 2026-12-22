import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, partGeometry, sectionCaps } from './document';
import type { Board, Cut, Mortise, RectTenon, SloydDocument } from './types';
import { rectTenonFaults } from './rectTenons';
import { flatMortiseFaults, mortiseFaults, mortiseGroove, mortiseLines, mortisePinFaults, mortiseShapes, withMortises } from './mortises';
import { grooveSeatFault, mortiseJointsOf, seatSide } from './mortiseJoints';
import { mortiseToFitPlan } from './mortiseFit';
import { looseTenonJoints } from './looseTenons';
import { MORTISE_FIT_NO_FACE, MORTISE_FIT_GROOVE_SHORT, mortiseFitText, mortiseText } from './rectTenonText';
import { mortiseDrawingSegments } from './holeDrawing';
import { sectionSnapPointsFor } from './capSnaps';
import { checkDesign } from './designCheck';
import { flatDocument, worldParts } from './tree';

/** Panel grooves (fu 759): docs/superpowers/specs/2026-12-22-sloyd-panel-groove-tenons-design.md. A frame of 3/4" × 2-1/2" stock round a 1/4" panel. */
const units = { display: 'imperial-fraction', precision: 16 } as unknown as SloydDocument['units'];
const groove = (from: 'min' | 'max', o: Partial<Cut> = {}): Cut => ({ id: `g-${from}`, face: 'width', from, across: 'length', offset: 0.25, width: 0.25, depth: 0.375, stopMin: 0, stopMax: 0, ...o });
const mortise = (o: Partial<Mortise> = {}): Mortise => ({ id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'max', station: 1.25, acrossFrom: 'min', inset: 0.375, long: 1.5, short: 0.25, depth: 1.5625, ...o } as Mortise);
const stile = (o: Partial<Board> = {}): Board => createBoard({ id: 's', name: 'Stile', length: 24, width: 2.5, thickness: 0.75, posture: 'upright', position: [0, 0, 0], cuts: [groove('max')], ...o });
const tenon = (end: 'min' | 'max', o: Partial<RectTenon> = {}): RectTenon => ({ id: `t-${end}`, end, length: 1.5, width: 1.25, thickness: 0.25, widthFrom: 'min', widthInset: 0.5, thicknessFrom: 'min', thicknessInset: 0.25, ...o } as RectTenon);
const haunch = { haunchFrom: 'max', haunchInset: 0, haunchLength: 0.375 } as const;
/** The top rail, its groove on its lower edge, its shoulder on the stile's inner edge at x = 2.5. */
const rail = (o: Partial<Board> = {}): Board => createBoard({ id: 'r', name: 'Rail', length: 15, width: 2.5, thickness: 0.75, posture: 'on-edge', position: [1, 21.5, 0], cuts: [groove('min')], rectTenons: [tenon('min')], ...o });
const docOf = (...boards: Board[]): SloydDocument => ({ ...createDocument('d'), boards });
const plan = (s: Board, r: Board) => mortiseToFitPlan(docOf(s, r), r.id, r.rectTenons![0]!.id);
const fitted = (s: Board, r: Board): Board => { const p = plan(s, r); if (typeof p === 'string') throw new Error(p); return withMortises(s, [...(s.mortises ?? []), { ...p.mortise, id: `m${s.mortises?.length ?? 0}` }]); };

describe('the groove under a mortise (G2, G3)', () => {
  it('is the one cut whose floor holds the whole mouth', () => {
    const s = stile();
    expect(mortiseGroove(s, mortise())).toMatchObject({ cut: 'g-max', depth: 0.375 });
    expect(mortiseFaults(s, mortise())).toEqual([]);
    expect(mortiseFaults(s, mortise({ ends: 'round' }))).toEqual([]);
  });
  it.each<[string, Partial<Board>, Partial<Mortise>]>([
    ['the mortise wider than the groove', {}, { short: 0.375 }],
    ['the groove stopped inside the mouth', { cuts: [groove('max', { stopMax: 1 })] }, {}],
    ['a groove as deep as the mortise', { cuts: [groove('max', { depth: 1.5625 })] }, {}],
    ['a groove on the other edge, reached by the bottom', { cuts: [groove('min')] }, { depth: 2.2 }],
    ['two grooves one inside the other', { cuts: [groove('max'), groove('max', { id: 'h', depth: 0.25 })] }, {}],
    ['a tilt', { cuts: [groove('max', { offset: 0.125, width: 0.5 })] }, { tiltAlong: 0.1 }],
    ['a step past the groove\'s stop', { cuts: [groove('max', { stopMax: 0.25 })] }, { long: 1.25, station: 1.375, haunchSide: 'min', haunchLong: 0.75, haunchDepth: 0.5 }],
  ])('refuses %s', (_n, b, m) => {
    expect(mortiseGroove(stile(b), mortise(m))).toBeNull();
    expect(mortiseFaults(stile(b), mortise(m))).toContain('off-flat');
  });
  it('waives that one cut only: a dado crossing the groove at the mouth still faults', () => {
    const d: Cut = { id: 'd', face: 'width', from: 'max', across: 'thickness', offset: 22.5, width: 0.5, depth: 0.5, stopMin: 0, stopMax: 0 };
    expect(mortiseFaults(stile({ cuts: [groove('max'), d] }), mortise())).toEqual(['off-flat']);
  });
  it('a mouth edge on the stock\'s end is no groove wall: its line is kept', () => {
    const m = mortise({ station: 0.75 });
    const s = mortiseShapes(stile({ mortises: [m] }))[0]!;
    expect(mortiseLines(stile(), s, true).mouth.map(([a, b]) => [a[0], b[0]])).toEqual([[22.5, 22.5], [24, 24]]);
  });
  it('waives nothing else: a mouth past the end still breaks out', () => {
    expect(mortiseFaults(stile(), mortise({ station: 0.5 }))).toEqual(['off-flat', 'breaks-out']);
  });
  it('a groove added after the mortise is the same mortise', () => {
    const bare = stile({ cuts: [], mortises: [mortise()] });
    expect(mortiseGroove(bare, mortise())).toBeNull();
    expect(mortiseFaults({ ...bare, cuts: [groove('max')] }, mortise())).toEqual([]);
  });
});

describe('what is drawn begins at the floor (G4)', () => {
  const shape = (m: Mortise, b = stile()) => mortiseShapes({ ...b, mortises: [m] })[0]!;
  it('the mouth on the floor, the bottom where it was, no line where the walls go on from the groove\'s', () => {
    const s = shape(mortise());
    expect(s.mouth.map((p) => p[1])).toEqual([2.125, 2.125, 2.125, 2.125]);
    expect(s.bottom.every((p) => Math.abs(p[1] - 0.9375) < 1e-9)).toBe(true);
    const l = mortiseLines(stile(), s, true);
    expect(l.mouth.map(([a, b]) => [a[0], b[0]])).toEqual([[22, 22], [23.5, 23.5]]);
    const wide = stile({ cuts: [groove('max', { offset: 0.1875, width: 0.375 })] });
    expect(mortiseLines(wide, shape(mortise(), wide), true).mouth).toHaveLength(4);
  });
  it('the groove\'s floor line is left out over the mouth, and only there', () => {
    const at = (b: Board) => partGeometry(b).edges.filter(([p, q]) => p.width === 2.125 && q.width === 2.125 && p.thickness === 0.25 && q.thickness === 0.25)
      .map(([p, q]) => [Math.min(p.length, q.length), Math.max(p.length, q.length)]).sort((x, y) => x[0]! - y[0]!);
    expect(at(stile())).toEqual([[0, 24]]);
    expect(at(stile({ mortises: [mortise()] }))).toEqual([[0, 22], [23.5, 24]]);
  });
  it('a step no deeper than the groove is not cut; a deeper one is', () => {
    const step = (haunchDepth: number) => shape(mortise({ long: 1.25, station: 1.375, haunchSide: 'min', haunchLong: 0.75, haunchDepth }));
    expect(step(0.375).haunch).toBeUndefined();
    expect(step(0.25).haunch).toBeUndefined();
    expect(step(0.5).haunch!.mouth.every((p) => p[1] === 2.125)).toBe(true);
    expect(step(0.5).haunch!.bottom.every((p) => Math.abs(p[1] - 2) < 1e-9)).toBe(true);
  });
  it('a deeper slot run out through the end leaves the end\'s lines meeting it exactly', () => {
    const ends = partGeometry(stile({ mortises: [mortise({ long: 1.25, station: 1.375, haunchSide: 'min', haunchLong: 0.75, haunchDepth: 0.75 })] })).edges
      .filter(([p, q]) => p.length === 24 && q.length === 24 && p.thickness === 0.25 && q.thickness === 0.25);
    expect(ends.map(([p, q]) => [p.width, q.width].sort())).toEqual([[2.125, 2.5]]);
  });
  it('a section cutting the opening offers no snap where the walls go on', () => {
    const on = (b: Board) => sectionSnapPointsFor(b, { axis: 'top', at: 22.7, flip: false }).filter((s) => Math.abs(s.at[0] - 2.125) < 1e-6 && Math.abs(s.at[1] - 22.7) < 1e-6);
    expect(on(stile({ mortises: [mortise()] }))).toEqual([]);
    expect(on(stile({ cuts: [groove('max', { offset: 0.1875, width: 0.375 })], mortises: [mortise()] })).length).toBeGreaterThan(0);
  });
  it('a section shows the mortise under the groove, and a drawing no line across the opening', () => {
    const area = (b: Board) => sectionCaps(b, { axis: 'top', at: 22.75, flip: false })!.pieces.reduce((n: number, poly) => {
      let a = [0, 0, 0];
      for (let i = 0; i < poly.length; i += 1) { const p = poly[i]!, q = poly[(i + 1) % poly.length]!; a = [a[0]! + p[1] * q[2] - p[2] * q[1], a[1]! + p[2] * q[0] - p[0] * q[2], a[2]! + p[0] * q[1] - p[1] * q[0]]; }
      return n + Math.hypot(...a) / 2;
    }, 0);
    expect(area(stile())).toBeCloseTo(2.5 * 0.75 - 0.25 * 0.375, 6);
    expect(area(stile({ mortises: [mortise()] }))).toBeCloseTo(2.5 * 0.75 - 0.25 * 1.5625, 6);
    const segs = mortiseDrawingSegments(stile({ mortises: [mortise()] }), [0, 0, 1]);
    expect(segs.some(({ A, E }) => Math.abs(A[0] - 2.125) < 1e-9 && Math.abs(E[0] - 2.125) < 1e-9 && Math.abs(A[1] - E[1]) > 1)).toBe(false);
  });
});

describe('the rail\'s own groove ends in the shoulder\'s waste (G5)', () => {
  const faults = (o: Partial<Board>, t: Partial<RectTenon> = {}) => rectTenonFaults(rail({ ...o, rectTenons: [tenon('min', t)] }), tenon('min', t));
  it('clear of the tenon and its haunch: built', () => {
    expect(faults({})).toEqual([]);
    expect(faults({}, { widthInset: 0.375 })).toEqual([]);
    expect(faults({}, haunch)).toEqual([]);
    expect(faults({ cuts: [groove('min', { stopMax: 3 })] })).toEqual([]);
  });
  it.each<[string, Partial<Board>, Partial<RectTenon>]>([
    ['one that cuts into the tenon', {}, { widthInset: 0.25 }],
    ['one that cuts into the haunch', { cuts: [groove('max')] }, haunch],
    ['one stopped inside the waste', { cuts: [groove('min', { stopMin: 0.5 })] }, {}],
    ['a notch across the end, in the waste', { cuts: [{ id: 'n', face: 'width', from: 'min', across: 'thickness', offset: 0, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 }] }, {}],
    ['a dado across the waste', { cuts: [{ id: 'd', face: 'width', from: 'min', across: 'thickness', offset: 0.5, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 }] }, {}],
  ])('still refused: %s', (_n, b, t) => expect(faults(b, t)).toEqual(['clear']));
  it('nothing of the groove is left past the shoulder', () => {
    const past = partGeometry(rail()).edges.filter(([p, q]) => Math.min(p.length, q.length) < 1.5 - 1e-6);
    expect(past.length).toBeGreaterThan(0);
    expect(past.every(([p, q]) => [p, q].every((x) => x.width >= 0.5 - 1e-9 && x.width <= 1.75 + 1e-9))).toBe(true);
  });
});

describe('Mortise to fit and the seat (G6, G7, G10)', () => {
  it('cuts the mortise under the groove, its depth from the face, and seats the tenon', () => {
    const p = plan(stile(), rail());
    expect(p).toMatchObject({ receiverId: 's', mortise: { face: 'width', from: 'max', depth: 1.5625, long: 1.25, short: 0.25 } });
    const s = fitted(stile(), rail());
    expect(mortiseJointsOf([s, rail()])).toHaveLength(1);
    expect(mortiseText(s.mortises![0]!, units, s)).toContain(', the depth from the face, 1-3/16" past the groove');
  });
  it('a haunch no longer than the groove is deep fills it; a longer one cuts a slot in its floor', () => {
    const fill = plan(stile(), rail({ rectTenons: [tenon('min', haunch)] }));
    expect(fill).toMatchObject({ mortise: { haunchDepth: 0.375, haunchLong: 0.75 } });
    if (typeof fill === 'string') throw new Error(fill);
    expect(mortiseFitText(fill, 'Stile', units, stile())).toContain('the haunch fills the groove');
    const s = fitted(stile(), rail({ rectTenons: [tenon('min', haunch)] }));
    expect(mortiseShapes(s)[0]!.haunch).toBeUndefined();
    expect(mortiseJointsOf([s, rail({ rectTenons: [tenon('min', haunch)] })])).toHaveLength(1);
    // The pairing rule is untouched (inv 67): the same mortise without its step seats no haunched tenon.
    const { haunchSide: _s, haunchLong: _l, haunchDepth: _d, ...plain } = s.mortises![0]!;
    expect(mortiseJointsOf([withMortises(s, [plain as Mortise]), rail({ rectTenons: [tenon('min', haunch)] })])).toHaveLength(0);
    expect(plan(stile(), rail({ rectTenons: [tenon('min', { ...haunch, haunchLength: 0.5 })] }))).toMatchObject({ mortise: { haunchDepth: 0.5625 } });
  });
  it('a tenon no longer than the groove is deep reaches no mortise', () => {
    const r = rail({ length: 13.875, position: [2.125, 21.5, 0], rectTenons: [tenon('min', { length: 0.375 })] });
    expect(plan(stile({ cuts: [groove('max', { depth: 0.375 })] }), r)).toBe(MORTISE_FIT_GROOVE_SHORT('Rail', 'Stile'));
    const s = stile({ mortises: [mortise({ long: 1.25, station: 1.375, depth: 1 })] });
    expect(grooveSeatFault(r, r.rectTenons![0]!, s, s.mortises![0]!)).toBe('short');
    expect(seatSide(r, r.rectTenons![0]!, s, s.mortises![0]!)).toBeNull();
  });
  it('a dado as wide as the rail is no groove to stand over', () => {
    const wide = stile({ cuts: [{ id: 'd', face: 'width', from: 'max', across: 'thickness', offset: 21.5, width: 2.5, depth: 0.375, stopMin: 0, stopMax: 0 }] });
    expect(plan(wide, rail())).toBe(MORTISE_FIT_NO_FACE('Rail'));
    const s = { ...wide, mortises: [mortise({ long: 1.25, station: 1.375 })] };
    expect(mortiseJointsOf([s, rail()])).toHaveLength(0);
  });
  it('a groove running past one side of the rail leaves the shoulder no face on that side', () => {
    const thick = stile({ thickness: 1.5, cuts: [groove('max', { offset: 0.25, width: 0.75 })] });
    expect(plan(thick, rail())).toBe(MORTISE_FIT_NO_FACE('Rail'));
    expect(plan(stile({ thickness: 1.5 }), rail())).toMatchObject({ receiverId: 's' });
  });
  it('no wood under the groove\'s floor: no face either', () => {
    const cut: Cut = { id: 'w', face: 'thickness', from: 'max', across: 'length', offset: 1, width: 1.2, depth: 0.75, stopMin: 0, stopMax: 0 };
    expect(plan(stile({ cuts: [groove('max'), cut] }), rail())).toBe(MORTISE_FIT_NO_FACE('Rail'));
  });
  it('a pin in the groove\'s depth has no cheek to bear on (G11)', () => {
    const pinned = (pinAt: number) => mortise({ pinDiameter: 0.25, pinAt, pinFrom: 'min' });
    expect(mortisePinFaults(stile(), pinned(0.5))).toEqual(['leaves-mortise']);
    expect(mortisePinFaults(stile(), pinned(0.625))).toEqual([]);
    expect(mortisePinFaults(stile({ cuts: [] }), pinned(0.5))).toEqual([]);
  });
  it('loose tenons and aprons take no grooved mortise (G8, G12)', () => {
    expect(flatMortiseFaults(stile(), mortise())).toEqual(['off-flat']);
    expect(flatMortiseFaults(stile({ cuts: [] }), mortise())).toEqual([]);
    // Two parts edge to edge, a mortise in each: a loose pair until one is in a groove.
    const a = stile({ cuts: [], mortises: [mortise({ depth: 1 })] });
    const b = (cuts: Cut[]) => stile({ id: 'b', name: 'B', position: [2.5, 0, 0], cuts, mortises: [mortise({ from: 'min', depth: 1 })] });
    const pairs = (x: Board) => looseTenonJoints(flatDocument(docOf(a, x))).length;
    expect(pairs(b([]))).toBe(1);
    expect(pairs(b([groove('min')]))).toBe(0);
  });
});

describe('a whole door (acceptance)', () => {
  const door = (turned: boolean, h: Partial<RectTenon> = haunch): SloydDocument => {
    // Stiles 24 long at x 0 and 14.5; rails 12 between shoulders with 1-1/2" tenons; the panel in all four grooves.
    let s1 = stile();
    let s2 = turned ? stile({ id: 'q', name: 'Stile 2', rotation: 180, position: [14.5, 0, 0], cuts: [groove('max')] })
      : stile({ id: 'q', name: 'Stile 2', position: [14.5, 0, 0], cuts: [groove('min')] });
    const ends = [tenon('min', h), tenon('max', h)];
    const top = rail({ rectTenons: ends });
    const low = ends.map((t) => ({ ...t, widthFrom: 'max' as const, ...(t.haunchFrom ? { haunchFrom: 'min' as const } : {}) }));
    const foot = rail({ id: 'f', name: 'Foot rail', position: [1, 0, 0], cuts: [groove('max')], rectTenons: low });
    const panel = createBoard({ id: 'p', name: 'Panel', length: 19.5, width: 12.5, thickness: 0.25, posture: 'upright', position: [2.25, 2.25, 0.25] });
    for (const r of [top, foot]) for (const t of r.rectTenons!) {
      const p = mortiseToFitPlan(docOf(s1, s2, top, foot, panel), r.id, t.id);
      if (typeof p === 'string') throw new Error(`${r.name} ${t.id}: ${p}`);
      const add = (s: Board) => withMortises(s, [...(s.mortises ?? []), { ...p.mortise, id: `m-${r.id}` }]);
      if (p.receiverId === 's') s1 = add(s1); else s2 = add(s2);
    }
    return docOf(s1, s2, top, foot, panel);
  };
  it.each<[string, boolean, Partial<RectTenon>]>([['haunched', false, haunch], ['a stile turned half round', true, haunch], ['without haunches', false, {}]])('%s: four joints, no findings', (_n, turned, h) => {
    const doc = door(turned, h);
    const parts = worldParts(doc);
    expect(mortiseJointsOf(parts)).toHaveLength(4);
    for (const b of parts) for (const m of b.mortises ?? []) expect(mortiseFaults(b, m)).toEqual([]);
    expect(checkDesign(flatDocument(doc), { width: null, depth: null, height: null, maxParts: 99 })).toEqual([]);
  });
  it('in metric, off any inch fraction: four joints, no findings', () => {
    // 19 mm stock 63 mm wide, 6 mm grooves 10 mm deep, tenons 38 mm long and 33 mm wide, haunches 9.5 mm: shorter than the groove is deep.
    const mm = (n: number): number => n / 25.4;
    const g = (from: 'min' | 'max') => groove(from, { offset: mm(6.5), width: mm(6), depth: mm(10) });
    const t = (end: 'min' | 'max', high: boolean) => tenon(end, { length: mm(38), width: mm(33), thickness: mm(6), widthFrom: high ? 'min' : 'max', widthInset: mm(12),
      thicknessInset: mm(6.5), haunchFrom: high ? 'max' : 'min', haunchInset: 0, haunchLength: mm(9.5) });
    const stock = { width: mm(63), thickness: mm(19) };
    const frame = { ...stock, length: mm(600) };
    let s1 = stile({ ...frame, cuts: [g('max')] });
    let s2 = stile({ ...frame, id: 'q', name: 'Stile 2', position: [mm(337), 0, 0], cuts: [g('min')] });
    const top = rail({ ...stock, length: mm(350), position: [mm(25), mm(537), 0], cuts: [g('min')], rectTenons: [t('min', true), t('max', true)] });
    const foot = rail({ ...stock, length: mm(350), id: 'f', name: 'Foot rail', position: [mm(25), 0, 0], cuts: [g('max')], rectTenons: [t('min', false), t('max', false)] });
    const panel = createBoard({ id: 'p', name: 'Panel', length: mm(490), width: mm(290), thickness: mm(6), posture: 'upright', position: [mm(55), mm(55), mm(6.5)] });
    for (const r of [top, foot]) for (const x of r.rectTenons!) {
      const p = mortiseToFitPlan(docOf(s1, s2, top, foot, panel), r.id, x.id);
      if (typeof p === 'string') throw new Error(`${r.name} ${x.id}: ${p}`);
      expect(p.mortise.haunchDepth).toBeCloseTo(mm(10), 9);
      const add = (s: Board) => withMortises(s, [...(s.mortises ?? []), { ...p.mortise, id: `m-${r.id}` }]);
      if (p.receiverId === 's') s1 = add(s1); else s2 = add(s2);
    }
    const doc = docOf(s1, s2, top, foot, panel), parts = worldParts(doc);
    expect(mortiseJointsOf(parts)).toHaveLength(4);
    for (const b of parts) for (const m of b.mortises ?? []) expect(mortiseFaults(b, m)).toEqual([]);
    expect(checkDesign(flatDocument(doc), { width: null, depth: null, height: null, maxParts: 99 })).toEqual([]);
  });
  it('a middle rail grooved on both edges, between two panels: two joints, no findings', () => {
    let s1 = stile(), s2 = stile({ id: 'q', name: 'Stile 2', position: [14.5, 0, 0], cuts: [groove('min')] });
    const own = { width: 1.25, widthInset: 0.625 };
    const mid = rail({ name: 'Middle rail', position: [1, 11, 0], cuts: [groove('min'), groove('max')], rectTenons: [tenon('min', own), tenon('max', own)] });
    expect(mid.rectTenons!.map((t) => rectTenonFaults(mid, t))).toEqual([[], []]);
    for (const t of mid.rectTenons!) {
      const p = mortiseToFitPlan(docOf(s1, s2, mid), mid.id, t.id);
      if (typeof p === 'string') throw new Error(p);
      if (p.receiverId === 's') s1 = withMortises(s1, [{ ...p.mortise, id: 'm' }]); else s2 = withMortises(s2, [{ ...p.mortise, id: 'm' }]);
    }
    const parts = worldParts(docOf(s1, s2, mid));
    expect(mortiseJointsOf(parts)).toHaveLength(2);
    for (const b of parts) for (const m of b.mortises ?? []) expect(mortiseFaults(b, m)).toEqual([]);
  });
});
