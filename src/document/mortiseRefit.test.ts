import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, Definition, Mortise, RectTenon, SloydDocument } from './types';
import { createBoard, createDocument, migrateDocument } from './document';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { linkByRole } from './roleLinks';
import { fromOtherFace, mortisesOf, withMortises } from './mortises';
import { rectTenonsOf } from './rectTenons';
import { drawbore, seatedInMortise } from './mortiseJoints';
import { squareStoolDocument } from './stoolFixture';
import { addTenonApron } from './apronTenonsFixture';
import { mortiseRefitPlan, mortiseToFitPlan, type MortiseRefit } from './mortiseFit';
import { MORTISE_MEETS_RECT, mortiseFaultText, mortiseRefitText } from './rectTenonText';
import { withDovetails } from './dovetailModel';
import { dovetailMoveClear } from './dovetailText';
import { useStore } from '../store/store';

/** Fit again for a hand-fitted mortise (fu 738): the door of `mortiseFit.test.ts`, its rail fitted, then changed. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null,
  tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const stile = (id: string, name: string, x: number, over: Partial<Board> = {}) =>
  createBoard({ id, name, posture: 'upright', length: 30, width: 3, thickness: 0.75, position: [x, 0, 0], ...over });
const rail = (id = 'r', y = 10, over: Partial<Board> = {}) =>
  createBoard({ id, name: id === 'r' ? 'Rail' : 'Other rail', posture: 'on-edge', length: 14, width: 3, thickness: 0.75, position: [3, y, 0], ...over });
const F = { length: 1, width: 2, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 };
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const ten = (id = 'r', end: RectTenon['end'] = 'max') => rectTenonsOf(part(id)).find((t) => t.end === end)!;
const poke = (id: string, f: (b: Board) => Board) => setup(mapWorld(s().doc, (w) => w.map((b) => (b.id === id ? f(b) : b))));
const raise = (dy: number, id = 'r') => poke(id, (b) => ({ ...b, position: [b.position[0], b.position[1] + dy, b.position[2]] }));
/** The right stile's mortises that seat tenon `t` of `id`. */
const seats = (id = 'r', on = 'R', t = ten(id)) => mortisesOf(part(on)).filter((m) => seatedInMortise(part(id), t, part(on), m, s().doc.bandTypes));
const again = (id = 'r'): MortiseRefit => {
  const p = mortiseRefitPlan(s().doc, id, ten(id).id);
  if (p === null || typeof p === 'string') throw new Error(String(p));
  return p;
};
const door = (...more: Board[]) => {
  setup(migrateDocument({ ...createDocument('Door'), boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail(), ...more] }));
  expect(s().addRectTenon('r', 'max', F)).toBeNull();
  expect(s().mortiseToFit('r', ten().id)).toBeNull();
  useStore.setState({ past: [], future: [] });
};
/** Fit again leaves ONE mortise in the right stile, the same id, and it seats the tenon. */
const refits = () => {
  const old = mortisesOf(part('R'))[0]!;
  expect(seats()).toHaveLength(0);
  const p = again();
  expect(p.replaces).toBe(old.id);
  expect(s().refitMortise('r', ten().id)).toBeNull();
  expect(mortisesOf(part('R')).map((m) => m.id)).toEqual([old.id]);
  expect(seats()).toHaveLength(1);
  expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
  return p;
};

beforeEach(() => setup(createDocument('T')));

describe('Fit again takes over the empty mortise (fu 738)', () => {
  it('nothing is offered while the tenon is seated, nor off every face', () => {
    door();
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
    poke('r', (b) => ({ ...b, position: [2.5, 10, 0] }));
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
  });
  it('the rail raised 1": Mortise to fit is refused by the old one; Fit again replaces it, one undo entry, and undo brings it back', () => {
    door();
    raise(1);
    const before = part('R').mortises;
    expect(mortiseToFitPlan(s().doc, 'r', ten().id)).toBe(mortiseFaultText('meets', part('R'), before![0]!));
    const p = refits();
    expect(p.moved).toBe(0);
    expect(mortiseRefitText(p, 'Right stile', s().doc.units)).toBe('Fit again replaces the empty mortise there: cuts a 1/4" × 2", 1-1/16" deep mortise in Right stile');
    expect(s().past).toHaveLength(1);
    s().undo();
    expect(part('R').mortises).toEqual(before);
  });
  it('raised 6", clear of the old one: both a second mortise and Fit again are offered, and the distance is said', () => {
    door();
    raise(6);
    expect(typeof mortiseToFitPlan(s().doc, 'r', ten().id)).toBe('object');
    const p = refits();
    expect(p.moved).toBeCloseTo(6, 9);
    expect(mortiseRefitText(p, 'Right stile', s().doc.units)).toMatch(/^Fit again replaces the empty mortise 6" away: cuts a /);
  });
  it.each([
    ['wider', { ...F, width: 2.5 }], ['narrower', { ...F, width: 1 }], ['thicker', { ...F, thickness: 0.375 }], ['longer', { ...F, length: 1.5 }],
    ['offset', { ...F, widthOffset: 0.25 }], ['round-edged', { ...F, ends: 'round' as const }],
    ['haunched', { ...F, haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 0.25 }],
  ])('the tenon made %s: re-fits', (_, t) => {
    door();
    expect(s().updateRectTenon('r', ten().id, t)).toBeNull();
    refits();
  });
  it('a stile lengthened at the end its mortise is measured from: re-fits', () => {
    door();
    const from = mortisesOf(part('R'))[0]!.alongFrom;
    poke('R', (b) => ({ ...b, length: 32, position: from === 'min' ? [17, -2, 0] : b.position }));
    if (seats().length === 0) refits();
    else throw new Error('the fixture did not move the mortise');
  });
  it('a square mortise left in a raked leg: re-cut tilted, and it seats', () => {
    const d = addTenonApron(squareStoolDocument(), 'Front right', 'Front left');
    const apron = worldParts(d).find((b) => b.name === 'Apron')!;
    const t = rectTenonsOf(apron).find((x) => x.end === 'min')!;
    const leg = worldParts(d).find((b) => mortisesOf(b).some((m) => seatedInMortise(apron, t, b, m)))!;
    const own = mortisesOf(leg).find((m) => seatedInMortise(apron, t, leg, m))!;
    const { tiltAlong: _a, tiltAcross: _b, twist: _c, ...square } = own;
    setup(mapWorld(d, (w) => w.map((b) => (b.id === leg.id ? withMortises(b, mortisesOf(b).map((m) => (m.id === own.id ? square : m))) : b))));
    expect(seats(apron.id, leg.id, t)).toHaveLength(0);
    const p = mortiseRefitPlan(s().doc, apron.id, t.id) as MortiseRefit;
    expect([p.replaces, p.tilted, p.linked]).toEqual([own.id, true, true]);
    expect(s().refitMortise(apron.id, t.id)).toBeNull();
    expect(seats(apron.id, leg.id, t)).toHaveLength(1);
  });
});

describe('which mortise it may take', () => {
  it('another rail\'s seated mortise is never taken, even in the way', () => {
    door(rail('o', 20));
    expect(s().addRectTenon('o', 'max', F)).toBeNull();
    expect(s().mortiseToFit('o', ten('o').id)).toBeNull();
    const theirs = seats('o')[0]!;
    poke('R', (b) => withMortises(b, [theirs]));
    raise(9);
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull(); // in the way
    raise(-9);
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull(); // the right size, clear
  });
  it('linked stiles: the right tenon narrowed while the left one still sits in the shared mortise: not offered', () => {
    const linked = linkByRole(migrateDocument({ ...createDocument('Door'), boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()] }), new Map([['L', 'stile'], ['R', 'stile']]));
    setup({ ...linked, boards: linked.boards.map((b) => (b.id === 'L' ? { ...b, mirrored: true as const } : b)) });
    for (const e of ['min', 'max'] as const) expect(s().addRectTenon('r', e, F)).toBeNull();
    expect(s().mortiseToFit('r', ten().id)).toBeNull();
    expect(s().updateRectTenon('r', ten().id, { ...F, width: 1.5 })).toBeNull();
    expect(seats('r', 'L', ten('r', 'min'))).toHaveLength(1);
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
    // Both ends narrowed: the shared mortise is empty on both, and one click seats both.
    expect(s().updateRectTenon('r', ten('r', 'min').id, { ...F, width: 1.5 })).toBeNull();
    refits();
    expect(seats('r', 'L', ten('r', 'min'))).toHaveLength(1);
  });
  it('two empty mortises in the way, or two equally near: not offered; the nearer of two is', () => {
    door();
    const m = mortisesOf(part('R'))[0]!;
    const at = (id: string, d: number): Mortise => ({ ...m, id, station: m.station + d });
    const put = (...ms: Mortise[]) => poke('R', (b) => withMortises(b, ms));
    put({ ...at('a', -0.75), long: 0.5 }, { ...at('b', 0.75), long: 0.5 });
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
    put(at('a', -5), at('b', 5));
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
    put(at('a', -5), at('b', 4));
    expect(again().replaces).toBe('b');
    // Clear of the new one, only a mortise of the tenon's size is taken for its own.
    put({ ...at('a', 5), long: 1.5 });
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
  });
  it('a Domino mortise, half of a loose pair, and one on another face are left alone', () => {
    door();
    const m = mortisesOf(part('R'))[0]!;
    const far = { ...m, station: m.station + 6 };
    poke('R', (b) => withMortises(b, [{ ...far, domino: '5x30' }]));
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
    poke('R', (b) => withMortises(b, [{ ...far, from: m.from === 'min' ? 'max' : 'min' }]));
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
    poke('R', (b) => withMortises(b, [far]));
    expect(again().replaces).toBe(m.id);
    // The same mortise facing one in another rail's plain end is a loose tenon's.
    const y = worldY(part('R'), far) - 1.5;
    setup(migrateDocument({ ...s().doc, boards: [...s().doc.boards, rail('o', y, { length: 14, mortises: [{ id: 'x', face: 'length', from: 'max', along: 'width',
      alongFrom: 'min', station: 1.5, acrossFrom: 'min', inset: 0.375, long: 2, short: 0.25, depth: 1.0625 }] })] }));
    expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
  });
  it('a definition placed twice: one click seats both copies', () => {
    const d: Definition = { id: 'd', boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], instances: [], hardware: [] };
    setup(migrateDocument({ ...createDocument('Door'), definitions: [d], instances: [
      { id: 'i', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0 }, { id: 'j', name: 'Frame', definition: 'd', position: [0, 0, 10], rotation: 0 }] }));
    expect(s().addRectTenon('i/r', 'max', F)).toBeNull();
    expect(s().mortiseToFit('i/r', ten('i/r').id)).toBeNull();
    expect(s().updateRectTenon('i/r', ten('i/r').id, { ...F, width: 1.5 })).toBeNull();
    expect(again('i/r').copies).toBe(2);
    expect(s().refitMortise('i/r', ten('i/r').id)).toBeNull();
    for (const c of ['i', 'j']) expect(seats(`${c}/r`, `${c}/R`)).toHaveLength(1);
  });
});

/** A mortise's middle, up the plumb stile. */
const worldY = (b: Board, m: Mortise) => (m.alongFrom === 'min' ? m.station : b.length - m.station) + b.position[1];

describe('what is in the new mortise\'s way', () => {
  it('an empty mortise on another face is not taken, though the new one runs into it', () => {
    door();
    const m = mortisesOf(part('R'))[0]!;
    const back = { ...m, from: m.from === 'min' ? 'max' as const : 'min' as const, depth: 2.5 };
    const side: Mortise = { id: m.id, face: 'thickness', from: 'min', along: 'length', alongFrom: m.alongFrom, station: m.station, acrossFrom: m.from, inset: 0.5, long: 1, short: 0.5, depth: 0.5 };
    for (const x of [back, side]) {
      poke('R', (b) => withMortises(b, [x]));
      expect(mortiseToFitPlan(s().doc, 'r', ten().id)).toBe(mortiseFaultText('meets', part('R'), x));
      expect(mortiseRefitPlan(s().doc, 'r', ten().id)).toBeNull();
    }
  });
  it('the stile\'s own tenon, or its dovetails: refused, nothing written', () => {
    const own: RectTenon = { id: 'st', end: 'max', length: 1, width: 1, widthFrom: 'min', widthInset: 1, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
    door();
    raise(17);
    const plain = s().doc;
    poke('R', (b) => ({ ...b, rectTenons: [own] }));
    expect(s().refitMortise('r', ten().id)).toBe(MORTISE_MEETS_RECT);
    // Inside the dovetails the mortise faults; just touching them only the store's gate says so (closed, as a hole).
    for (const [down, said] of [[0, mortiseFaultText('off-flat', part('R'), mortisesOf(part('R'))[0]!)], [-0.25, dovetailMoveClear('Right stile')]] as const) {
      setup(plain);
      raise(down);
      poke('R', (b) => withDovetails(b, [{ id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 }]));
      expect(s().refitMortise('r', ten().id)).toBe(said);
      expect(s().past).toHaveLength(0);
    }
  });
});

describe('what it keeps', () => {
  const PIN = { diameter: 0.25, at: 0.5, offset: 0, draw: 1 / 16, from: 'min' as const };
  it('a drawbored joint is drawbored again, by the same pin', () => {
    door();
    expect(s().setDrawbore('r', ten().id, PIN)).toBeNull();
    const was = mortisesOf(part('R'))[0]!;
    raise(1);
    refits();
    const now = mortisesOf(part('R'))[0]!;
    expect([now.pinDiameter, now.pinAt, now.pinFrom]).toEqual([was.pinDiameter, was.pinAt, was.pinFrom]);
    expect(drawbore(part('r'), ten(), part('R'), now)?.state).toBe('drawbored');
  });
  it.each([
    ['off centre', { ...PIN, offset: 0.5 }], ['a staggered pair', { ...PIN, spacing: 1, stagger: 0.125 }], ['a staggered pair, off centre', { ...PIN, offset: 0.25, spacing: 0.75, stagger: -0.125 }],
  ])('a pin %s: still drawbored where the mortise is measured from the stile\'s other end', (_, pin) => {
    door();
    expect(s().setDrawbore('r', ten().id, pin)).toBeNull();
    const from = mortisesOf(part('R'))[0]!.alongFrom;
    const drawn = drawbore(part('r'), ten(), part('R'), mortisesOf(part('R'))[0]!);
    expect(drawn?.state).toBe('drawbored');
    raise(6);
    refits();
    const now = mortisesOf(part('R'))[0]!;
    expect(now.alongFrom).not.toBe(from);
    expect(drawbore(part('r'), ten(), part('R'), now)).toEqual(drawn);
  });
  it('an empty mortise\'s pin is not kept for a tenon without one', () => {
    door();
    expect(s().setDrawbore('r', ten().id, PIN)).toBeNull();
    raise(1);
    poke('r', (b) => ({ ...b, rectTenons: rectTenonsOf(b).map(({ pinDiameter: _d, pinAt: _a, ...t }) => t) }));
    expect(s().refitMortise('r', ten().id)).toBeNull();
    expect(mortisesOf(part('R'))[0]!.pinDiameter).toBeUndefined();
  });
  it('a linked rail\'s tenon, pinned with its mate: a mortise that lost its pin takes the mate\'s', () => {
    const d = linkByRole(migrateDocument({ ...createDocument('Door'), boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail(),
      stile('Q', 'Other stile', 17, { position: [17, 0, 10] }), rail('o', 10, { position: [3, 10, 10] })] }), new Map([['r', 'rail'], ['o', 'rail']]));
    setup(d);
    expect(s().addRectTenon('r', 'max', F)).toBeNull();
    for (const id of ['r', 'o']) expect(s().mortiseToFit(id, ten(id).id)).toBeNull();
    expect(s().setDrawbore('o', ten('o').id, PIN)).toBeNull();
    poke('R', (b) => withMortises(b, mortisesOf(b).map(({ pinDiameter: _d, pinAt: _a, pinFrom: _f, ...m }) => m)));
    raise(1);
    refits();
    expect(drawbore(part('r'), ten(), part('R'), mortisesOf(part('R'))[0]!)?.state).toBe('drawbored');
  });
  it('a through hole cut from the far face stays cut from it, its pin counted from that face', () => {
    door();
    expect(s().updateRectTenon('r', ten().id, { ...F, length: 3 })).toBeNull();
    expect(s().refitMortise('r', ten().id)).toBeNull();
    expect(s().setDrawbore('r', ten().id, PIN)).toBeNull();
    const m = mortisesOf(part('R'))[0]!;
    expect(m.through).toBe(true);
    const far = fromOtherFace(part('R'), m)!;
    poke('R', (b) => withMortises(b, [far]));
    expect(seats()).toHaveLength(1);
    raise(1);
    refits();
    const now = mortisesOf(part('R'))[0]!;
    expect([now.from, now.pinAt]).toEqual([far.from, far.pinAt]);
    // Shortened to a blind tenon: entered from the rail's side again, the pin the same distance in from there.
    expect(s().updateRectTenon('r', ten().id, F)).toBeNull();
    poke('R', (b) => withMortises(b, [{ ...mortisesOf(b)[0]!, station: mortisesOf(b)[0]!.station + 1 }]));
    refits();
    const blind = mortisesOf(part('R'))[0]!;
    expect([blind.from, blind.through, blind.pinAt]).toEqual([m.from, undefined, m.pinAt]);
  });
  it('refused where the new mortise cannot be cut; nothing while exploded, gesturing or stale', () => {
    door();
    raise(18.5); // the tenon's top edge past the stile's end
    const said = mortiseRefitPlan(s().doc, 'r', ten().id);
    expect(typeof said).toBe('string');
    const doc = s().doc;
    expect(s().refitMortise('r', ten().id)).toBe(said);
    raise(-17.5);
    const ready = s().doc;
    useStore.setState({ gesturing: true });
    expect(s().refitMortise('r', ten().id)).toBeNull();
    useStore.setState({ gesturing: false, explode: 1 });
    expect(s().refitMortise('r', ten().id)).toBeNull();
    useStore.setState({ explode: 0 });
    expect(s().refitMortise('nope', 'x')).toBeNull();
    expect(s().refitMortise('r', 'x')).toBeNull();
    expect(s().doc).toBe(ready);
    expect(doc).not.toBe(ready);
  });
});
