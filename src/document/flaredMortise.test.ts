import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, Mortise, RectTenon, SloydDocument } from './types';
import { buildCutList, createBoard, createDocument, flatDocument, migrateDocument, partGeometry } from './document';
import { apronRefitPlan } from './aprons';
import { addTenonApron } from './apronTenonsFixture';
import { holeDrawingSegments, mortiseDrawingSegments } from './holeDrawing';
import { looseTenonJoints } from './looseTenons';
import { mortiseRefitPlan, mortiseToFitPlan } from './mortiseFit';
import { seatSide, wedgeGrainRisks } from './mortiseJoints';
import { fromOtherFace, insideMortise, mortiseFaults, mortiseFrame, mortiseHulls, mortiseRegion, mortisesOf } from './mortises';
import { mortiseLine, MORTISE_FIT_FLARE_ACROSS, MORTISE_FIT_WEDGED_BLIND } from './rectTenonText';
import { rectTenonsOf } from './rectTenons';
import { sectionCaps } from './section';
import { snapPointsFor } from './snapPoints';
import { squareStoolDocument } from './stoolFixture';
import { worldParts } from './tree';
import { woodVolume } from './weight';
import { mapWorld } from './treeEdit';
import { useStore } from '../store/store';
import { IMPERIAL } from '../units/length';

/** Flared mortises (spec 2026-12-22, fu 750) and fox wedging (fu 753). */
type P3 = readonly [number, number, number];
const M: Mortise = { id: 'm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 3, long: 2, short: 0.5, depth: 1, flare: 0.25 };
const thr = (m: Mortise): Mortise => { const { depth: _d, ...rest } = m; return { ...rest, through: true }; };
/** Flat: length on X, thickness up (1.5), width on Z. */
const slab = (m: Mortise, o: Partial<Board> = {}) => createBoard({ id: 'b', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [m], ...o });
const round = (p: readonly number[]) => p.map((x) => Math.round(x * 1e9) / 1e9 + 0);
const xs = (ring: readonly (readonly number[])[]) => [...new Set(ring.map((p) => round(p)[0]))].sort((a, b) => a! - b!);
const area = (p: readonly P3[]) => {
  const s = [0, 0, 0];
  for (let i = 1; i + 1 < p.length; i += 1) {
    const a = p[i]!.map((x, k) => x - p[0]![k]!), b = p[i + 1]!.map((x, k) => x - p[0]![k]!);
    s[0]! += a[1]! * b[2]! - a[2]! * b[1]!; s[1]! += a[2]! * b[0]! - a[0]! * b[2]!; s[2]! += a[0]! * b[1]! - a[1]! * b[0]!;
  }
  return Math.hypot(...s) / 2;
};
const capArea = (b: Board, axis: 'top' | 'front', at: number) => (sectionCaps(b, { axis, at, flip: false })!.pieces as P3[][]).reduce((s, p) => s + area(p), 0);

describe('a flared mortise\'s shape (M4 to M7)', () => {
  it('the mouth as straight, each long end `flare` further out at the bottom; the exit when through; the sides as they were', () => {
    const f = mortiseFrame(slab(M), M);
    expect(xs(f.mouth)).toEqual([9, 11]);
    expect(xs(f.bottom)).toEqual([8.75, 11.25]);
    expect(new Set(f.bottom.map((p) => round(p)[2]))).toEqual(new Set([0.5]));
    expect(new Set(f.bottom.map((p) => round(p)[1]))).toEqual(new Set([2.75, 3.25]));
    const t = mortiseFrame(slab(thr(M)), thr(M));
    expect(xs(t.bottom)).toEqual([8.75, 11.25]);
    expect(new Set(t.bottom.map((p) => round(p)[2]))).toEqual(new Set([0]));
    expect(mortiseRegion(slab(M), M).length).toEqual([8.75, 11.25]);
  });
  it('tilted along and twisted: the bottom stays parallel to the face, and every wall is flat', () => {
    const m = { ...M, tiltAlong: 0.2, tiltAcross: -0.1, twist: 0.3 };
    for (const x of [m, thr(m)]) {
      const f = mortiseFrame(slab(x), x);
      expect(mortiseFaults(slab(x), x)).toEqual([]);
      if (x.through) expect(new Set(f.bottom.map((p) => round(p)[2]))).toEqual(new Set([0]));
      for (let i = 0; i < 4; i += 1) {
        const [a, b, c, d] = [f.mouth[i]!, f.mouth[(i + 1) % 4]!, f.bottom[(i + 1) % 4]!, f.bottom[i]!];
        const s = (p: readonly number[]) => p.map((q, k) => q - a[k]!) as [number, number, number];
        const [u, v, w] = [s(b), s(c), s(d)];
        expect(u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0])).toBeCloseTo(0, 12);
      }
    }
  });
  it('a point is inside by the width at its own depth', () => {
    const b = slab(M);
    expect(insideMortise(b, M, [11.1, 3, 0.6])).toBe(true);
    expect(insideMortise(b, M, [11.1, 3, 1.4])).toBe(false);
    expect(insideMortise(b, M, [10.9, 3, 1.4])).toBe(true);
    const { flare: _f, ...straight } = M;
    expect(insideMortise(b, straight, [11.1, 3, 0.6])).toBe(false);
  });
  it('a flare past the end faults, blind and through; the straight one there does not', () => {
    const near = { ...M, station: 1.1 };
    const { flare: _f, ...straight } = near;
    expect(mortiseFaults(slab(straight), straight)).toEqual([]);
    expect(mortiseFaults(slab(near), near)).toContain('breaks-out');
    expect(mortiseFaults(slab(thr(near)), thr(near)).length).toBeGreaterThan(0);
  });
  it('two mortises whose flares meet below fault, though their mouths are clear', () => {
    const n = { ...M, id: 'n', station: 12.3 };
    const both = slab(M, { mortises: [M, n] });
    expect(mortiseFaults(both, M)).toContain('meets');
    const flat = [M, n].map(({ flare: _f, ...m }) => m);
    expect(mortiseFaults(slab(M, { mortises: flat }), flat[0]!)).toEqual([]);
  });
  it('one leaning past the end wall is clear: the wall\'s slope is judged as it is, not as a box', () => {
    const n: Mortise = { ...M, id: 'n', station: 12, inset: 3.25, long: 1, short: 0.25, flare: 0.4, tiltAcross: 0.3 };
    expect(mortiseFaults(slab(M, { mortises: [M, n] }), M)).toEqual([]);
  });
  it('never on a stepped or round-ended one, nor a zero or negative number', () => {
    expect(mortiseFaults(slab(M), { ...M, ends: 'round' })).toContain('flare-shape');
    expect(mortiseFaults(slab(M), { ...M, haunchSide: 'min', haunchLong: 0.5, haunchDepth: 0.25 })).toContain('flare-shape');
    expect(mortiseFaults(slab(M), { ...M, domino: '5x30' })).toContain('flare-shape');
    for (const flare of [0, -0.1]) expect(mortiseFaults(slab(M), { ...M, flare })).toContain('size');
    for (const flare of [NaN, Infinity]) expect(mortiseFaults(slab(M), { ...M, flare })).toEqual(['size']);
  });
  it('a section takes the frustum: wider lower down, and a trapezium along its middle', () => {
    for (const [m, h] of [[M, 1], [thr(M), 1.5]] as const) {
      expect(capArea(slab(m), 'front', 3)).toBeCloseTo(30 - (h * (2 + 2.5)) / 2, 5);
      expect(capArea(slab(m), 'top', 1.5 - h / 2)).toBeCloseTo(120 - 2.25 * 0.5, 6);
    }
  });
  it('its line says the flare', () => {
    expect(mortiseLine(slab(thr(M)), thr(M), IMPERIAL, [])).toContain('1/4" longer at each end on the far face');
    expect(mortiseLine(slab(M), M, IMPERIAL, [])).toContain('undercut 1/4" at each end at the bottom');
  });
});

it('a drawbore pin through it is drawn as through a straight one: its cheeks are the same planes', () => {
  const pin = { pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const, pinOffset: 0.6 };
  const { flare: _f, ...straight } = M;
  const lines = (m: Mortise, toward: number[]) => holeDrawingSegments(slab(m), toward);
  for (const v of [[0, 0, 1], [0, 1, 0], [1, 1, 1]]) {
    expect(lines({ ...M, ...pin }, v).length).toBeGreaterThan(0);
    expect(lines({ ...M, ...pin }, v)).toEqual(lines({ ...straight, ...pin }, v));
  }
});

it('a flare that is no number has no hull (it is judged `size`, never by its shape)', () => {
  expect(mortiseHulls(slab({ ...M, flare: NaN }))).toEqual([]);
  expect(mortiseHulls(slab(M))).toHaveLength(1);
});

it('it snaps by its mouth, and a through one by its wider exit too; its weight is as a straight one\'s (mortises are not weighed out)', () => {
  const ends = (b: Board) => [...new Set(snapPointsFor(b).filter((p) => p.at[2] > 2.5 && p.at[2] < 3.5 && p.kind === 'corner').map((p) => round(p.at)[0]))].sort((a, b) => a! - b!);
  expect(ends(slab(M))).toEqual([9, 11]);
  expect(ends(slab(thr(M)))).toEqual([8.75, 9, 11, 11.25]);
  const { flare: _f, ...straight } = M;
  expect(woodVolume(slab(M))).toBe(woodVolume(slab(straight)));
});

describe('a flared mortise drawn (M5)', () => {
  const widths = (b: Board, toward: number[]) => new Set(mortiseDrawingSegments(b, toward, true).flatMap((s) => [s.A, s.E]).map((p) => round(p)[0]));
  it('from the entry: the mouth is the only opening seen of a blind one; a through one\'s exit is wider behind it', () => {
    expect(widths(slab(M), [0, 1, 0])).toEqual(new Set([9, 11]));
  });
  it('from the exit: the wide outline and the entry\'s two ends inside it', () => {
    const b = slab(thr(M));
    const segs = mortiseDrawingSegments(b, [0, -1, 0], true);
    expect(segs).toHaveLength(6);
    expect(new Set(segs.flatMap((s) => [round(s.A)[0], round(s.E)[0]]))).toEqual(new Set([8.75, 9, 11, 11.25]));
    // The entry's two SHORT edges, across the width.
    const inner = segs.filter((x) => [9, 11].includes(round(x.A)[0]!) && round(x.A)[0] === round(x.E)[0]);
    expect(inner.map((x) => Math.abs(x.A[2]! - x.E[2]!))).toEqual([0.5, 0.5]);
    // On the exit's plane, so nothing hides them.
    expect(new Set(segs.flatMap((s) => [round(s.A)[1], round(s.E)[1]]))).toEqual(new Set([0]));
  });
  it('from the front both slopes are drawn', () => {
    const segs = mortiseDrawingSegments(slab(M), [0, 0, 1]);
    const slant = segs.filter((s) => Math.abs(s.A[0]! - s.E[0]!) > 0.2 && Math.abs(s.A[1]! - s.E[1]!) > 0.9);
    expect(slant.length).toBe(2);
  });
});

describe('the loader (M2, M3)', () => {
  const load = (m: object) => migrateDocument({ ...createDocument('T'), boards: [slab(m as Mortise)] }).boards[0]! as Board;
  it('keeps a flare, and a straight mortise gains no key', () => {
    expect(load(M).mortises).toEqual([M]);
    const { flare: _f, ...straight } = M;
    expect('flare' in load(straight).mortises![0]!).toBe(false);
  });
  it('drops the entry for a flare that is no length, or on a stepped, round or Domino mortise', () => {
    for (const bad of [{ ...M, flare: 0 }, { ...M, flare: -1 }, { ...M, flare: '1/4' }, { ...M, ends: 'round' }, { ...M, domino: '5x30' },
      { ...M, haunchSide: 'min', haunchLong: 0.5, haunchDepth: 0.25 }]) expect(load(bad).mortises ?? []).toEqual([]);
  });
});

// ---- Fitting ----
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null,
  tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const ten = () => rectTenonsOf(part('r')).find((t) => t.end === 'max')!;
const poke = (id: string, f: (b: Board) => Board) => setup(mapWorld(s().doc, (w) => w.map((b) => (b.id === id ? f(b) : b))));
const W = { wedges: 2 as const, wedgeDepth: 0.75, wedgeKerf: 1 / 16 };
/** A 1-1/2" square post and a rail (on edge, or `flat`) tenoned into it, the tenon `length` long; wedged unless `wedged` is false. */
const joint = (length: number, o: { flat?: boolean; wedged?: boolean; tenon?: Partial<RectTenon>; metric?: boolean } = {}) => {
  const post = createBoard({ id: 'P', name: 'Post', posture: 'upright', length: 30, width: 3, thickness: 3, position: [17, 0, 0] });
  const rail = createBoard({ id: 'r', name: 'Rail', posture: o.flat ? 'flat' : 'on-edge', length: 14, width: 2.5, thickness: 0.75, position: [3, 10, 0.25] });
  setup(migrateDocument({ ...createDocument('T'), boards: [post, rail], ...(o.metric ? { units: { display: 'metric-mm', precision: 16 } } : {}) } as SloydDocument));
  expect(s().addRectTenon('r', 'max', { length, width: 1.5, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 })).toBeNull();
  poke('r', (b) => ({ ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, ...(o.wedged === false ? {} : W), ...o.tenon })) }));
};
const fit = (flare?: number) => {
  expect(s().mortiseToFit('r', ten().id, flare)).toBeNull();
  return mortisesOf(part('P')).at(-1)!;
};
const wedges = () => buildCutList(flatDocument(s().doc)).wedges!.rows;
beforeEach(() => setup(createDocument('T')));

describe('Mortise to fit with a flare (M9)', () => {
  it('through: the planned mortise with the flare; without one it is as before', () => {
    joint(3);
    const plain = mortiseToFitPlan(s().doc, 'r', ten().id);
    if (typeof plain === 'string') throw new Error(plain);
    expect('flare' in plain.mortise).toBe(false);
    const m = fit(0.125);
    expect(m).toEqual({ ...plain.mortise, id: m.id, flare: 0.125 });
    expect(seatSide(part('r'), ten(), part('P'), m)).toBe('mouth');
  });
  it('short of the far face: refused straight, naming the flare; flared, a blind one its clearance deeper', () => {
    joint(2);
    expect(mortiseToFitPlan(s().doc, 'r', ten().id)).toBe(MORTISE_FIT_WEDGED_BLIND('Rail', 1, s().doc.units, true));
    const m = fit(0.125);
    expect(m).toMatchObject({ depth: 2 + 1 / 16, flare: 0.125 });
    expect(seatSide(part('r'), ten(), part('P'), m)).toBe('mouth');
  });
  it('a flared one too near the far face to be blind and not through is refused as any other', () => {
    joint(2.95);
    expect(mortiseToFitPlan(s().doc, 'r', ten().id, 0.125)).toMatch(/^Rail's tenon stops .* short of Post's far face/);
  });
  it('an unwedged tenon ignores a flare', () => {
    joint(2, { wedged: false });
    expect('flare' in fit(0.125)).toBe(false);
  });
  it('a flat rail, its width across the post: a flare is refused and never suggested', () => {
    joint(2, { flat: true });
    expect(mortiseToFitPlan(s().doc, 'r', ten().id)).toBe(MORTISE_FIT_WEDGED_BLIND('Rail', 1, s().doc.units, false));
    expect(mortiseToFitPlan(s().doc, 'r', ten().id, 0.125)).toBe(MORTISE_FIT_FLARE_ACROSS('Rail', 'Post'));
  });
  it('the exit of a flared mortise seats nothing, and it is not the same hole from its other face', () => {
    joint(3);
    const m = fit(0.125);
    expect(fromOtherFace(part('P'), m)).toBeNull();
    const other = { ...m, from: m.from === 'min' ? 'max' as const : 'min' as const };
    expect(seatSide(part('r'), ten(), part('P'), other)).toBeNull();
    const { flare: _f, ...straight } = other;
    expect(seatSide(part('r'), ten(), part('P'), straight)).toBe('exit');
  });
  it('two facing flared blind mortises are no loose tenon joint', () => {
    const at = (o: Partial<Mortise>): Mortise => ({ id: 'm', face: 'length', from: 'max', along: 'width', alongFrom: 'min', station: 1.5, acrossFrom: 'min', inset: 0.375, long: 1.5, short: 0.25, depth: 1, ...o });
    const boards = (o: Partial<Mortise>) => [
      createBoard({ id: 'a', length: 10, width: 3, thickness: 0.75, position: [0, 0, 0], mortises: [at(o)] }),
      createBoard({ id: 'b', length: 10, width: 3, thickness: 0.75, position: [10, 0, 0], mortises: [at({ from: 'min', ...o })] })];
    const count = (o: Partial<Mortise>) => looseTenonJoints(flatDocument({ ...createDocument('T'), boards: boards(o) })).length;
    expect(count({})).toBe(1);
    expect(count({ flare: 0.125 })).toBe(0);
  });
});

describe('Fit again keeps the flare (M10)', () => {
  it('through and blind, unless another is given; judged with it', () => {
    for (const len of [3, 2]) {
      joint(len);
      const old = fit(0.125);
      poke('r', (b) => ({ ...b, position: [b.position[0], b.position[1] + 1, b.position[2]] }));
      const p = mortiseRefitPlan(s().doc, 'r', ten().id);
      expect(p).toMatchObject({ replaces: old.id, mortise: { flare: 0.125 } });
      expect(mortiseRefitPlan(s().doc, 'r', ten().id, 0.25)).toMatchObject({ mortise: { flare: 0.25 } });
      expect(s().refitMortise('r', ten().id)).toBeNull();
      expect(mortisesOf(part('P'))).toHaveLength(1);
      expect(seatSide(part('r'), ten(), part('P'), mortisesOf(part('P'))[0]!)).toBe('mouth');
    }
  });
  it.each([['unwedged', { wedged: false }], ['lying across', { flat: true }]] as const)('a flare typed on the mortise of a tenon %s stays its own', (_n, o) => {
    joint(3, o);
    const m = fit();
    expect(s().updateMortise('P', m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, through: true, flare: 0.125 })).toBeNull();
    poke('r', (b) => ({ ...b, position: [b.position[0], b.position[1] + 1, b.position[2]] }));
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toMatchObject({ replaces: m.id, mortise: { flare: 0.125 } });
  });
  it('dropped when the tenon has gone round-edged', () => {
    joint(3, { wedged: false });
    const m = fit();
    s().updateMortise('P', m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, through: true, flare: 0.125 });
    poke('r', (b) => ({ ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, ends: 'round' as const })) }));
    const p = mortiseRefitPlan(s().doc, 'r', ten().id);
    expect(p).toMatchObject({ mortise: { ends: 'round' } });
    expect('flare' in (p as { mortise: object }).mortise).toBe(false);
  });
  it('an apron\'s Fit again keeps each leg\'s own', () => {
    let d = addTenonApron(squareStoolDocument(), 'Front right', 'Front left');
    const apron = worldParts(d).find((b) => b.name === 'Apron')!;
    const leg = worldParts(d).find((b) => b.name === 'Front left')!;
    d = mapWorld(d, (w) => w.map((b) => (b.id === leg.id ? { ...b, mortises: mortisesOf(b).map((m) => ({ ...m, flare: 0.0625 })) }
      : b.id === apron.id ? { ...b, position: [b.position[0], b.position[1] - 0.5, b.position[2]] } : b)));
    const p = apronRefitPlan(d, apron.id);
    if (typeof p === 'string') throw new Error(p);
    const byLeg = new Map(p.legs.map((l) => [l.id, l.mortises!.map((m) => m.flare)]));
    expect(byLeg.size).toBe(2);
    expect(byLeg.get(leg.id)).toEqual([0.0625]);
    expect([...byLeg].find(([id]) => id !== leg.id)![1]).toEqual([undefined]);
  });
});

describe('the store\'s edit (M15)', () => {
  const edit = (m: Mortise, o: object) => s().updateMortise('P', m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, ...(m.through ? { through: true } : { depth: m.depth }), ...o });
  it('sets, keeps through Through, and clears; refused where it faults', () => {
    joint(3);
    const m = fit();
    expect(edit(m, { flare: 0.125 })).toBeNull();
    const now = () => mortisesOf(part('P'))[0]!;
    expect(now().flare).toBe(0.125);
    expect(edit(now(), { through: undefined, depth: 1 })).toBeNull();
    expect(now()).toMatchObject({ depth: 1, flare: 0.125 });
    expect(edit(now(), { flare: null })).toBeNull();
    expect('flare' in now()).toBe(false);
    expect(typeof edit(now(), { flare: 40 })).toBe('string');
  });
});

describe('the wedges (M12 to M14)', () => {
  it('through: as thick at the far face as the opened kerf, never thinner than it was', () => {
    joint(3);
    fit();
    const straight = wedges();
    expect(straight).toHaveLength(1);
    expect(straight[0]!.thickness).toBe(3 / 16);
    joint(3);
    fit(0.25);
    const [w] = wedges();
    // k + 2·flare/n = 5/16 at 3/4" up, on a 1-1/4" blank.
    expect(w!.length).toBe(1.25);
    expect(w!.thickness).toBeCloseTo((0.3125 * 1.25) / 0.75, 12);
    joint(3);
    fit(1 / 64);
    expect(wedges()).toEqual(straight);
  });
  it('proud: measured from the far face, and when the kerf hardly passes it, as before', () => {
    joint(3.25);
    fit(0.25);
    expect(wedges()[0]!.thickness).toBeCloseTo((0.3125 * 1.25) / 0.5, 12);
    joint(3.5);
    fit(0.25);
    expect(wedges()[0]!.thickness).toBe(3 / 16);
  });
  it.each([[1, 0.125], [2, 0.0625], [3, 0.0625]] as [1 | 2 | 3, number][])('fox, %i wedges: the kerf\'s length, exactly the opened kerf thick, and its own words', (n, flare) => {
    joint(2, { tenon: { wedges: n } });
    fit(flare);
    const [w] = wedges();
    const open = 1 / 16 + (2 * flare) / n;
    expect(w).toMatchObject({ qty: n, length: 0.75, width: 0.25 });
    expect(w!.thickness).toBeCloseTo(open, 12);
    expect(w!.line).toMatch(/cut to a wedge, driven by the mortise's floor$/);
    const cut = buildCutList(flatDocument(s().doc)).wedges!.pieces[0]!.thickness;
    expect(cut).toBeLessThanOrEqual(open + 1e-9);
    expect(open - cut).toBeLessThan(1 / 64);
    expect(cut).toBeGreaterThan(1 / 16);
  });
  it('fox in millimetres: down, never up, to a tenth', () => {
    joint(2, { metric: true });
    fit(0.0625);
    const list = buildCutList(flatDocument(s().doc)).wedges!;
    // 1/8" is 3.175 mm; the 3/4" kerf 19.05 mm.
    expect(list.rows[0]!.line).toBe("2 × 19 mm × 6 mm × 3.1 mm, Pine, cut to a wedge, driven by the mortise's floor");
    expect(list.pieces[0]!.length).toBeLessThanOrEqual(0.75);
    expect(list.pieces[0]!.thickness).toBeCloseTo(3.1 / 25.4, 9);
  });
  it('a coarse display never rounds a fox wedge away: 1/8" at quarters reads 1/8"', () => {
    joint(2);
    fit(0.0625);
    const d = s().doc;
    const row = buildCutList(flatDocument({ ...d, units: { display: 'imperial-fractional', precision: 4 } } as SloydDocument)).wedges!;
    expect(row.rows[0]!.line).toContain('× 1/8", Pine');
    expect(row.pieces[0]!.thickness).toBe(0.125);
  });
  it('a fox wedge keeps its own row beside a trimmed one of the very same size', () => {
    joint(2, { tenon: { wedgeFat: 3 / 16 } });
    fit(0.125);
    const lone = createBoard({ id: 'x', length: 20, width: 3, thickness: 0.75, position: [0, 0, 40],
      rectTenons: [{ ...ten(), id: 'lt', wedgeDepth: 0.25, wedgeFat: 3 / 16 }] });
    setup({ ...s().doc, boards: [...s().doc.boards, lone] });
    const rows = wedges();
    expect(rows.map((r) => [r.length, r.width, r.thickness])).toEqual([[0.75, 0.25, 3 / 16], [0.75, 0.25, 3 / 16]]);
    expect(rows.map((r) => r.line.includes('driven'))).toContain(false);
  });
  it('a typed fat end stays, fox or not', () => {
    joint(2, { tenon: { wedgeFat: 0.1 } });
    fit(0.125);
    expect(wedges()[0]!.thickness).toBe(0.1);
  });
  it('a flare across the tenon\'s width (typed on the mortise) opens nothing for them', () => {
    joint(3, { flat: true });
    const m = fit();
    const before = wedges();
    expect(s().updateMortise('P', m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, through: true, flare: 0.25 })).toBeNull();
    expect(mortisesOf(part('P'))[0]!.flare).toBe(0.25);
    expect(wedges()).toEqual(before);
  });
  it('a fox-wedged tenon spreading across the grain is noted too (M11)', () => {
    // Planned for the unwedged tenon, then the tenon wedged.
    joint(2, { flat: true, wedged: false });
    const m = fit();
    poke('r', (b) => ({ ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, ...W })) }));
    const risks = (x: Mortise) => wedgeGrainRisks([{ ...part('P'), mortises: [x] }, part('r')]).size;
    expect(risks(m)).toBe(0);
    expect(risks({ ...m, flare: 0.125 })).toBe(1);
  });
});

it('its bodies\' mortise says it is flared; a straight one\'s has no key', () => {
  expect(partGeometry(slab(M)).mortises[0]!.flared).toBe(true);
  const { flare: _f, ...straight } = M;
  expect('flared' in partGeometry(slab(straight)).mortises[0]!).toBe(false);
});
