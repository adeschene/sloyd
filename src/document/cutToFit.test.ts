import { beforeEach, describe, expect, it } from 'vitest';
import type { AngleCut, Board, Definition, RectTenon, SloydDocument } from './types';
import { createBoard, createDocument, migrateDocument } from './document';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { squareStoolDocument } from './stoolFixture';
import { addTenonApron } from './apronTenonsFixture';
import { compoundFields, miterFields } from './angleCuts';
import { rectTenonCorners, rectTenonsOf } from './rectTenons';
import { withMortises } from './mortises';
import { mortiseToFitPlan } from './mortiseFit';
import { cutToFitPlan, type CutToFit } from './cutToFit';
import { toWorld } from './snapPoints';
import { chooseFace } from './lean';
import { sharedOf } from './links';
import { CUT_TO_FIT_CORNER, CUT_TO_FIT_TWO, cutToFitClears, cutToFitContainers, cutToFitTooSteep, rectTenonFaultText, rectTenonKeyText } from './rectTenonText';
import { useStore } from '../store/store';

/** Cut to fit (fu 739): a hand-placed tenon's end cut so its shoulder lies on the face its centre line meets. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null,
  tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const T = (end: RectTenon['end'], over: Partial<RectTenon> = {}): RectTenon =>
  ({ id: `t-${end}`, end, length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25, ...over });
const leg = (over: Partial<Board> = {}) =>
  createBoard({ id: 'leg', name: 'Leg', posture: 'upright', length: 28, width: 3, thickness: 3, position: [20, 0, -1.5], ...over });
const rail = (over: Partial<Board> = {}) =>
  createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 18, width: 3, thickness: 0.75, position: [0, 12, -0.375], rectTenons: [T('max')], ...over });
/** The leg leaning `x` along the rail and `z` across it. */
const raked = (x: number, z = 0, over: Partial<Board> = {}) => leg({ lean: { x, z, face: chooseFace(createBoard({ posture: 'upright' }), x, z), ...(x !== 0 && z !== 0 ? { square: true as const } : {}) }, ...over });
const docOf = (...boards: Board[]) => migrateDocument({ ...createDocument('Fit'), boards });
const part = (doc: SloydDocument, id = 'r') => worldParts(doc).find((b) => b.id === id)!;
const plan = (doc: SloydDocument, id = 'r', end: RectTenon['end'] = 'max', id2 = 'new-cut'): CutToFit => {
  const p = cutToFitPlan(doc, id, rectTenonsOf(part(doc, id)).find((t) => t.end === end)!.id, id2);
  if (p === null || typeof p === 'string') throw new Error(String(p));
  return p;
};
const refusal = (doc: SloydDocument, id = 'r', tenon = 't-max') => {
  const p = cutToFitPlan(doc, id, tenon, 'new-cut');
  return p === null || typeof p === 'string' ? p : 'PLANNED';
};
const shoulder = (b: Board, end: RectTenon['end']) =>
  rectTenonCorners(b, rectTenonsOf(b).find((t) => t.end === end)!).slice(0, 4).map((k) => toWorld(b, { length: k[0], width: k[1], thickness: k[2] }));
const near = (a: readonly (readonly number[])[], b: readonly (readonly number[])[]) =>
  a.forEach((p, i) => p.forEach((v, j) => expect(v).toBeCloseTo(b[i]![j]!, 9)));
/** The result's shoulder lies on the target (THE fitting planner takes it), and the target is the one named. */
const fits = (doc: SloydDocument, id: string, tenon: string, target: string) => {
  const m = mortiseToFitPlan(doc, id, tenon);
  if (typeof m === 'string') throw new Error(m);
  expect(m.receiverId).toBe(target);
};

describe('cutToFitPlan (fu 739)', () => {
  it('gives both ends of an apron on splayed legs back as Add apron cut them, from square ends short of and inside the legs', () => {
    const made = addTenonApron(squareStoolDocument(), 'Front right', 'Front left');
    const was = worldParts(made).find((b) => b.name === 'Apron')!;
    expect(was.angleCuts).toHaveLength(2);
    expect(was.angleCuts.every((c) => c.across !== undefined)).toBe(true); // splayed both ways: compound ends
    for (const by of [-0.75, 0.6]) {
      // The apron with square ends, `by` longer at each, and no mortises to go by.
      const blunt = mapWorld(made, (w) => w.map((b) => (b.id === was.id
        ? { ...b, angleCuts: [], length: b.length + 2 * by, position: [b.position[0] - by, b.position[1], b.position[2]] as Board['position'] }
        : withMortises(b, []))));
      const one = plan(blunt, was.id, 'min');
      const two = plan(one.doc, was.id, 'max');
      const now = part(two.doc, was.id);
      expect(now.length).toBeCloseTo(was.length, 9);
      now.position.forEach((v, i) => expect(v).toBeCloseTo(was.position[i]!, 9));
      expect(one.targetId).not.toBe(two.targetId);
      for (const end of ['min', 'max'] as const) {
        near(shoulder(now, end), shoulder(was, end));
        const c = now.angleCuts.find((x) => x.from === end)!;
        const c0 = was.angleCuts.find((x) => x.from === end)!;
        expect(compoundFields(c, now)!.longSide).toBe(compoundFields(c0, was)!.longSide);
        expect(compoundFields(c, now)!.tiltLong).toBe(compoundFields(c0, was)!.tiltLong);
        expect(c.across!.rise).toBeCloseTo(c0.across!.rise, 9);
        fits(two.doc, was.id, rectTenonsOf(now).find((t) => t.end === end)!.id, end === 'min' ? one.targetId : two.targetId);
      }
    }
  });

  it('cuts to a leg raked along the rail with a plain miter, the tenon unchanged and the other end where it was', () => {
    const d = docOf(raked(0.15), rail());
    const p = plan(d);
    expect(p.targetId).toBe('leg');
    expect(p.cut!.across).toBeUndefined();
    expect(miterFields(p.cut!, p.after)!.ratio).toBeCloseTo(0.15, 9);
    expect(rectTenonsOf(p.after)).toEqual(rectTenonsOf(part(d)));
    expect(p.after.position).toEqual(part(d).position);
    expect(p.after.length - part(d).length).toBeCloseTo(p.amount, 12);
    fits(p.doc, 'r', 't-max', 'leg');
  });

  it('each rail posture and end: the slope goes on the dimension that runs up the leg, and Angles can edit it', () => {
    const flat = plan(docOf(raked(0.2), rail({ posture: 'flat', position: [0, 12, -1.5] })));
    expect(flat.cut!.along).toBe('thickness');
    expect(miterFields(flat.cut!, flat.after)!.ratio).toBeCloseTo(0.2, 9);
    fits(flat.doc, 'r', 't-max', 'leg');
    // Across the rail only: an on-edge rail's thickness.
    const across = plan(docOf(raked(0, 0.2, { width: 6, position: [20, 0, -3] }), rail()));
    expect(across.cut).toBeNull(); // a lean across the rail leaves the face it meets square to it
    // The min end: the part's corner moves, its far end does not.
    const d = docOf(raked(-0.1, 0, { position: [-6, 0, -1.5] }), rail({ rectTenons: [T('min')] }));
    const p = plan(d, 'r', 'min');
    expect(p.cut!.from).toBe('min');
    expect(p.after.position[0] + p.after.length).toBeCloseTo(18, 9);
    fits(p.doc, 'r', 't-min', 'leg');
  });

  it('a leg stood up again: the old miter goes, and the end is square', () => {
    const cut = plan(docOf(raked(0.15), rail()));
    const upright = mapWorld(cut.doc, (w) => w.map((b) => { if (b.id !== 'leg') return b; const { lean: _l, ...plumb } = b; return plumb; }));
    const p = plan(upright);
    expect(p.cut).toBeNull();
    expect(p.after.angleCuts).toEqual([]);
    expect(p.after.length).toBeCloseTo(21, 9); // to the leg at 20, and the tenon
    fits(p.doc, 'r', 't-max', 'leg');
  });

  it('a leg leaned the other way: the miter turns over, its id kept, even when the length stays exactly the same', () => {
    const d0 = plan(docOf(raked(0.15), rail())).doc;
    // The same leg mirrored about the shoulder's own centre: the long corner swaps sides, the length does not change.
    const c = shoulder(part(d0), 'max').reduce((a, p) => a + p[0]! / 4, 0);
    const probe = plan(mapWorld(d0, (w) => w.map((b) => (b.id === 'leg' ? raked(-0.15) : b))));
    const c1 = shoulder(probe.after, 'max').reduce((a, p) => a + p[0]! / 4, 0);
    const d1 = mapWorld(d0, (w) => w.map((b) => (b.id === 'leg' ? raked(-0.15, 0, { position: [20 + c - c1, 0, -1.5] }) : b)));
    const p = plan(d1, 'r', 'max', 'another');
    expect(p.amount).toBe(0);
    expect(p.cut!.id).toBe('new-cut');
    expect(p.after.angleCuts).toHaveLength(1);
    expect(miterFields(p.cut!, p.after)!.longSide).not.toBe(miterFields(part(d0).angleCuts[0]!, part(d0))!.longSide);
    fits(p.doc, 'r', 't-max', 'leg');
  });

  it('nothing is offered with the shoulder on a face, with no part on the centre line, or for a tenon that builds nothing', () => {
    const on = docOf(leg(), rail({ length: 21 }));
    expect(refusal(on)).toBeNull();
    expect(refusal(docOf(leg({ position: [20, 0, 10] }), rail()))).toBeNull();
    expect(refusal(docOf(leg(), rail({ rectTenons: [T('max', { width: 5 })] })))).toBeNull();
    expect(refusal(docOf(leg(), rail()), 'gone')).toBeNull();
  });

  it('an old mortise in the face does not hide it, a notch there does', () => {
    const base = docOf(leg(), rail());
    const face = plan(base);
    const planned = mortiseToFitPlan(face.doc, 'r', 't-max');
    if (typeof planned === 'string') throw new Error(planned);
    const holed = mapWorld(base, (w) => w.map((b) => (b.id === 'leg' ? withMortises(b, [{ ...planned.mortise, id: 'm' }]) : b)));
    expect(plan(holed).amount).toBe(face.amount);
    const { face: f, from } = planned.mortise;
    const notched = docOf(leg({ cuts: [{ id: 'n', face: f, from, across: f === 'width' ? 'thickness' : 'width', offset: 10, width: 8, depth: 1, stopMin: 0, stopMax: 0 }] }), rail());
    expect(refusal(notched)).toBeNull();
  });

  it('never aims at a face behind the part: with no leg ahead, the one at its other end is left alone', () => {
    // The near leg's far face looks away; its own near face is behind the rail's other end.
    expect(refusal(docOf(leg({ position: [-3, 0, -1.5] }), rail()))).toBeNull();
    expect(refusal(docOf(leg({ position: [-9, 0, -1.5] }), rail({ position: [-2, 12, -0.375] })))).toBeNull();
  });

  it('refuses a tie, a steep face and another assembly, in its own words', () => {
    expect(refusal(docOf(leg(), leg({ id: 'q', name: 'Post', position: [20, 5, -1.5] }), rail()))).toBe(CUT_TO_FIT_TWO('Leg', 'Post'));
    const steep = createBoard({ id: 'leg', name: 'Leg', posture: 'on-edge', rotation: 0, length: 40, width: 30, thickness: 3, position: [10, 0, -1.5], swing: 0.8 });
    expect(refusal(docOf(steep, rail()))).toBe(cutToFitTooSteep('Rail', 'Leg'));
    // The top END of a leg leaning over the rail looks mostly up: over 45° off square to the rail's width.
    const over = [-0.5, 0.5].flatMap((x) => Array.from({ length: 50 }, (_, k) => refusal(docOf(raked(x), rail({ position: [0, 22 + k / 5, -0.375] })))));
    expect(over).toContain(cutToFitTooSteep('Rail', 'Leg'));
    const d: Definition = { id: 'd', boards: [leg({ position: [0, 0, 0] })], instances: [], hardware: [] };
    const doc: SloydDocument = { ...createDocument('Two'), boards: [rail()], definitions: [d],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [20, 0, -1.5], rotation: 0 }] };
    expect(refusal(doc)).toBe(cutToFitContainers('Rail', 'Frame › Leg'));
  });

  it('back into the part: refuses to take a feature with it, and keeps one clear of the new shoulder where it was', () => {
    const bored = (at: number): Partial<Board> => ({ holes: [{ id: 'h', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: at,
      acrossFrom: 'min', inset: 1.5, pitch: 1, count: 1, diameter: 0.25, depth: 0.5 }] });
    // The rail runs 2" into the leg's place: the shoulder goes back from 19 to 17.
    const at = leg({ position: [17, 0, -1.5] });
    expect(refusal(docOf(at, rail({ length: 20, ...bored(18) })))).toBe(cutToFitClears('Rail', 'Leg', 'hole'));
    const p = plan(docOf(at, rail({ length: 20, ...bored(10) })));
    expect(p.amount).toBe(-2);
    expect(p.after.holes[0]!.station).toBe(10);
  });

  it('takes the NEAREST face either way: the leg ahead, not a divider the rail passes; and one far off all the same', () => {
    const divider = leg({ id: 'q', name: 'Divider', position: [6, 0, -1.5], width: 1, thickness: 3 });
    expect(plan(docOf(leg(), divider, rail())).targetId).toBe('leg');
    expect(plan(docOf(divider, leg(), rail())).amount).toBeCloseTo(3, 9);
    // The shoulder inside the leg, nearer its far face: back to the near one.
    expect(plan(docOf(leg({ position: [14.5, 0, -1.5] }), rail())).amount).toBeCloseTo(-2.5, 9);
    expect(plan(docOf(leg({ position: [150, 0, -1.5] }), rail())).amount).toBeCloseTo(133, 9);
  });

  it('a slanted shoulder is judged at its deepest corner, over a feature and over the other tenon', () => {
    const at = raked(0.5, 0, { position: [8, 0, -1.5] });
    const xs = shoulder(plan(docOf(at, rail())).after, 'max').map((p) => p[0]!);
    const [lo, hi] = [Math.min(...xs) - 0.25, Math.max(...xs) + 0.25]; // the tenon's own corners: 1/2" in at each edge, half that along
    expect(hi - lo).toBeCloseTo(1.5, 9);
    const bored = (x: number) => rail({ holes: [{ id: 'h', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: x, acrossFrom: 'min', inset: 1.5, pitch: 1, count: 1, diameter: 0.25, depth: 0.5 }] });
    expect(refusal(docOf(at, bored((lo + hi) / 2)))).toBe(cutToFitClears('Rail', 'Leg', 'hole'));
    expect(refusal(docOf(at, bored(lo - 0.5)))).toBe('PLANNED');
    // The other tenon's shoulder a little past the deepest corner, short of the centre line.
    const both = rail({ position: [lo - 0.5, 12, -0.375], rectTenons: [T('min'), T('max')] });
    expect(refusal(docOf(at, both))).toBe(rectTenonFaultText('length'));
    // And past the centre line: that face is behind the shoulder there, so it is no target at all.
    expect(refusal(docOf(at, rail({ position: [(lo + hi) / 2 - 0.5, 12, -0.375], rectTenons: [T('min'), T('max')] })))).toBeNull();
  });

  it('refuses an end that would fault the OTHER tenon alone: two short ends slanted the same way', () => {
    const min: AngleCut = { id: 'c', kind: 'miter', face: 'length', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0], [4, 2]] };
    const short = (over: Partial<RectTenon>) => ({ width: 2, widthInset: 1, ...over });
    const r = rail({ width: 4, angleCuts: [min], rectTenons: [T('min', short({})), T('max', short({ length: 0.5 }))] });
    // The face crosses the centre line `gap` past the other shoulder, which is 2" along.
    const at = (gap: number) => {
      const p = plan(docOf(raked(-0.5), r));
      const mid = shoulder(p.after, 'max').reduce((a, q) => a + q[0]! / 4, 0);
      return docOf(raked(-0.5, 0, { position: [20 - mid + 2 + gap, 0, -1.5] }), r);
    };
    expect(refusal(at(1.25))).toBe(rectTenonKeyText('clear|angle-cut'));
    expect(refusal(at(1.6))).toBe('PLANNED');
  });

  it('met right on a corner, names the part once', () => {
    const post = createBoard({ id: 'leg', name: 'Leg', posture: 'on-edge', length: 6, width: 30, thickness: 6, position: [17, 0, -3], swing: 1 });
    expect(refusal(docOf(post, rail()))).toBe(CUT_TO_FIT_CORNER('Leg'));
  });

  it('a mirrored Shape mate and a definition copy take the same end, reflected', () => {
    const base = docOf(raked(0.2), rail());
    const { position: _p, ...r } = part(base);
    const doc: SloydDocument = { ...base, shapes: [{ id: 's1', ...sharedOf({ ...r, position: [0, 0, 0] }) }],
      boards: [base.boards[0]!, { id: 'r', name: 'Rail', position: [0, 12, -0.375], rotation: 0, shape: 's1' }],
      definitions: [{ id: 'd', boards: [{ id: 'u', name: 'Back', position: [0, 0, 0], rotation: 0, shape: 's1' }], instances: [], hardware: [] }],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [60, 0, 40], rotation: 0, mirrored: true }] };
    const p = plan(doc);
    expect(p.linked).toBe(true);
    const mate = part(p.doc, 'i/u');
    const own = part(p.doc);
    expect(mate.length).toBe(own.length);
    // World shapes are reflections: the shoulders' x spreads, measured from each part's square end, agree.
    const spread = (b: Board, end: 'min' | 'max', square: number) => shoulder(b, end).map((q) => [Math.abs(q[0]! - square), q[1]! - b.position[1]]).sort((x, y) => x[0]! - y[0]! || x[1]! - y[1]!);
    const e = rectTenonsOf(mate)[0]!.end;
    const sq = e === 'min' ? mate.position[0] + mate.length : mate.position[0];
    near(spread(mate, e, sq), spread(own, 'max', own.position[0]));
  });
});

describe('Cut to fit in the store (fu 739)', () => {
  beforeEach(() => setup(docOf(raked(0.15), rail())));
  it('is one undo entry, then Mortise to fit takes it; nothing when nothing is offered', () => {
    const before = s().doc;
    expect(s().cutToFit('r', 't-max')).toBeNull();
    expect(s().past).toHaveLength(1);
    const cut: AngleCut = part(s().doc).angleCuts[0]!;
    expect(cut.id).not.toContain('/');
    expect(s().mortiseToFit('r', 't-max')).toBeNull();
    expect(s().past).toHaveLength(2);
    expect(s().cutToFit('r', 't-max')).toBeNull();
    expect(s().past).toHaveLength(2);
    s().undo(); s().undo();
    expect(s().doc).toEqual(before);
  });
  it('does nothing while exploded', () => {
    useStore.setState({ explode: 0.5 });
    const before = s().doc;
    s().cutToFit('r', 't-max');
    expect(s().doc).toBe(before);
  });
});
