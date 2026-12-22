// fu 1131: a through mortise entered from either face (spec docs/superpowers/specs/2026-12-22-sloyd-through-either-face-design.md).
import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, Mortise, SloydDocument } from './types';
import { apronOf, apronPlan, type TenonApronOptions } from './aprons';
import { apronTaken } from './apronText';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { checkDesign } from './designCheck';
import { createBoard, createDocument } from './document';
import { drawbore, mortiseJointsOf, pinAtShoulder, pinSense, seatSide, trioMortiseTenons } from './mortiseJoints';
import { fromOtherFace, isThrough, mortisePinAxis, mortisePinHoles, mortisesOf, withMortises } from './mortises';
import { DRAWBORE_TWO_PLACES, mortiseTenonKeyText, MORTISE_FIT_DONE } from './rectTenonText';
import { rectTenonsOf, tenonPinAxis, tenonPinHoles, withRectTenons } from './rectTenons';
import { toWorld } from './snapPoints';
import { flatDocument, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { IMPERIAL } from '../units/length';
import { useStore } from '../store/store';

const O: TenonApronOptions = { joint: 'tenons', top: 27, width: 4, thickness: 0.75, tenon: 0.25, tenonLength: 1, offset: 0, through: true };
const NO_LIMITS = { width: null, depth: null, height: null, maxParts: 50 };
const add = (doc: SloydDocument, a: string, b: string, o = O): SloydDocument => {
  const p = apronPlan(doc, pairNamed(doc, a, b), o);
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(doc, p);
};
const named = (doc: SloydDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
const aprons = (doc: SloydDocument) => worldParts(doc).filter((b) => b.name.startsWith('Apron'));
const joints = (doc: SloydDocument) => { const w = worldParts(doc); return mortiseJointsOf(w, doc.bandTypes).map((j) => ({ a: w[j.tenonPart]!, b: w[j.mortisePart]!, j,
  t: rectTenonsOf(w[j.tenonPart]!).find((t) => t.id === j.tenon)!, m: mortisesOf(w[j.mortisePart]!).find((m) => m.id === j.mortise)! })); };
const said = (doc: SloydDocument) => joints(doc).map((x) => [x.a.name, x.t.end, x.b.name, seatSide(x.a, x.t, x.b, x.m)]);
const front = () => add(linkedTableDocument(true), 'Front left', 'Front right');
const store = () => useStore.getState();
const load = (d: SloydDocument) => store().replaceDocument(d);

/** The linked legs' one hole stored from its other face (written through one leg: the Shape's). */
const turnedHole = (d: SloydDocument): SloydDocument => mapWorld(d, (w) => {
  const first = w.find((b) => mortisesOf(b).length > 0)!.id;
  return w.map((b) => (b.id === first ? withMortises(b, mortisesOf(b).map((m) => fromOtherFace(b, m)!)) : b));
});

/** Three plumb legs in a row along X, not linked, 12" apart: one apron each side of the middle leg, BOTH through at one height, the
 *  middle leg holding the first's hole only. */
function middleLeg(): { doc: SloydDocument; left: Board; right: Board } {
  const leg = (name: string, x: number) => createBoard({ name, posture: 'upright', length: 28, width: 1.5, thickness: 1.5, position: [x, 0, 0] });
  const base = { ...createDocument('Row'), boards: [leg('A', 0), leg('M', 12), leg('B', 24)] };
  const one = add(base, 'A', 'M'), two = add(base, 'M', 'B');
  const right = { ...aprons(two)[0]!, name: 'Apron R' };
  const doc = { ...one, boards: [...one.boards.map((b) => (b.name === 'B' ? named(two, 'B') : b)), right] };
  return { doc, left: aprons(one)[0]!, right };
}

beforeEach(() => { load(createDocument('Untitled')); });

describe('the seat (E1, E2)', () => {
  it('linked legs: one stored hole, the near leg entered at the mouth and the far one at the exit; the checks are clean', () => {
    const d = front();
    expect(d.shapes.flatMap((s) => s.mortises ?? [])).toHaveLength(1);
    expect(said(d)).toEqual([['Apron', 'min', 'Front left', 'mouth'], ['Apron', 'max', 'Front right', 'exit']]);
    expect(checkDesign(flatDocument(d), NO_LIMITS)).toEqual([]);
    const f = apronOf(worldParts(d), aprons(d)[0]!, d.bandTypes, d);
    expect(f?.joint === 'tenons' && [f.seated, f.through]).toEqual([true, [true, true]]);
  });

  it('the back apron takes the same stored hole in the back legs', () => {
    const d = add(front(), 'Back left', 'Back right');
    expect(d.shapes.flatMap((s) => s.mortises ?? [])).toHaveLength(1);
    expect(joints(d)).toHaveLength(4);
    expect(checkDesign(flatDocument(d), NO_LIMITS)).toEqual([]);
  });

  it('only a through, step-free mortise and a haunch-free tenon seat at the exit', () => {
    const { a, t, b, m } = joints(front())[1]!;
    expect(seatSide(a, t, b, m)).toBe('exit');
    const { through: _t, ...rest } = m;
    for (const depth of [1.5, 1.25, 2]) expect(seatSide(a, t, b, { ...rest, depth } as Mortise)).toBeNull();
    const stepped: Mortise = { ...m, haunchSide: 'max', haunchLong: 0.25, haunchDepth: 0.5 };
    expect(seatSide(a, t, withMortises(b, [stepped]), stepped)).toBeNull();
    const haunched = { ...t, haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 0.5 };
    expect(seatSide(withRectTenons(a, [haunched]), haunched, b, m)).toBeNull();
    expect(seatSide(withRectTenons(a, [haunched]), haunched, withMortises(b, [stepped]), stepped)).toBeNull();
    // Nor in a blind one whose bottom the shoulder happens to stand on.
    const blind = { ...rest, depth: 1.25 } as Mortise, u = { ...t, length: 1 };
    const position: Board['position'] = [a.position[0] + 0.25, a.position[1], a.position[2]];
    const c = withRectTenons({ ...a, length: a.length - 0.5, position }, rectTenonsOf(a).map((x) => (x.id === t.id ? u : x)));
    expect(seatSide(c, u, withMortises(b, [blind]), blind)).toBeNull();
  });

  it('the shoulder must stand on the EXIT face, and the tenon in line; proud, flush and short all seat', () => {
    const { a, t, b, m } = joints(front())[1]!;
    const by = (dx: number, dy = 0): Board => ({ ...a, position: [a.position[0] + dx, a.position[1] + dy, a.position[2]] });
    expect([seatSide(by(0.25), t, b, m), seatSide(by(-0.25), t, b, m), seatSide(by(0, 0.25), t, b, m)]).toEqual([null, null, null]);
    for (const [length, kind] of [[2, 'proud'], [1.5, 'flush'], [1, 'short']] as const) {
      // The far end's shoulder kept where it is: the stock grows or shrinks at the tip.
      const u = { ...t, length };
      const c = withRectTenons({ ...a, length: a.length + length - t.length }, rectTenonsOf(a).map((x) => (x.id === t.id ? u : x)));
      expect(seatSide(c, u, b, m)).toBe('exit');
      expect(trioMortiseTenons([c, b]).get(`${c.id}|tenon:${t.id}`)?.relation?.kind).toBe(kind);
    }
  });
});

describe('one joint per hole (E3, E7)', () => {
  it('two aprons either side of one leg: the mouth holds the hole whichever part comes first', () => {
    const { doc } = middleLeg();
    const inM = (d: SloydDocument) => said(d).filter((x) => x[2] === 'M');
    const mouth = named(doc, 'M');
    const holder = joints(doc).find((x) => x.b.id === mouth.id)!.a.name;
    expect(inM(doc)).toEqual([[holder, holder === 'Apron' ? 'max' : 'min', 'M', 'mouth']]);
    expect(inM({ ...doc, boards: [...doc.boards].reverse() })).toEqual(inM(doc));
    // The hole turned to face the other apron: the other one holds it.
    const turned = mapWorld(doc, (w) => w.map((b) => (b.name === 'M' ? withMortises(b, mortisesOf(b).map((m) => fromOtherFace(b, m)!)) : b)));
    expect(inM(turned)[0]![0]).not.toBe(holder);
    expect(inM(turned)).toHaveLength(1);
  });

  it('a tenon seated at a mouth takes no exit too', () => {
    const [x] = joints(front());
    const twin = { ...x!.b, id: 'twin', mortises: [fromOtherFace(x!.b, x!.m)!] };
    const boards = [x!.a, twin, x!.b];
    expect(mortiseJointsOf(boards).filter((j) => j.tenon === x!.t.id)).toEqual([{ tenonPart: 0, tenon: x!.t.id, mortisePart: 2, mortise: x!.m.id }]);
  });

  it('Add apron refuses a hole held from the other face; the design check reports a second tenon in it', () => {
    const { doc, right } = middleLeg();
    const less = { ...doc, boards: doc.boards.filter((b) => b.id !== right.id) };
    const one = mapWorld(less, (w) => w.map((b) => (b.name === 'B' ? withMortises(b, []) : b)));
    expect(apronPlan(one, pairNamed(one, 'M', 'B'), O)).toBe(apronTaken('Apron'));
    expect(checkDesign(flatDocument(doc), NO_LIMITS).some((w) => w.kind === 'overlap')).toBe(true);
    expect(checkDesign(flatDocument(one), NO_LIMITS).some((w) => w.kind === 'overlap')).toBe(false);
  });

  it('Mortise to fit and Fit again never call the unheld one fitted', () => {
    // The holder's tenon cut 1/2" short, so its tip is not a second face at the other's shoulder.
    const { doc: flush, left, right } = middleLeg();
    const doc = mapWorld(flush, (w) => w.map((b) => (b.id !== left.id ? b
      : withRectTenons({ ...b, length: b.length - 0.5 }, rectTenonsOf(b).map((t) => (t.end === 'max' ? { ...t, length: 1 } : t))))));
    expect(joints(doc).find((x) => x.b.name === 'M')!.a.id).toBe(left.id);
    load(doc);
    const r = store().mortiseToFit(right.id, rectTenonsOf(right).find((t) => t.end === 'min')!.id);
    expect(r).toContain('another mortise');
    expect(store().fitApron(right.id)).toBe(apronTaken('Apron'));
    expect(store().fitApron(left.id)).toBe(apronTaken('Apron R'));
    expect(store().doc).toBe(doc);
  });

  it('Mortise to fit on the held exit tenon says it already fits', () => {
    const d = front();
    load(d);
    const { a, t } = joints(d)[1]!;
    expect(store().mortiseToFit(a.id, t.id)).toBe(MORTISE_FIT_DONE('Apron'));
  });
});

/** Both bores of joint `x` in the world, along the tenon from its shoulder: the mortise's less the tenon's is the draw. */
const worldDraw = (x: ReturnType<typeof joints>[number]) => {
  const p = (b: Board, c: readonly number[]) => toWorld(b, { length: c[0]!, width: c[1]!, thickness: c[2]! });
  const tc = p(x.a, tenonPinAxis(x.a, x.t)!.centre), mc = p(x.b, mortisePinAxis(x.b, x.m)!.centre);
  return (mc[0] - tc[0]) * (x.t.end === 'max' ? 1 : -1);
};

describe('drawbore pins (E5)', () => {
  const SPEC = { diameter: 0.25, at: 0.5, draw: 1 / 16, from: 'min' as const, offset: 0 };

  it.each([0, 1])('pinned from either end, both ends draw home in the world (target %i)', (k) => {
    const d = front();
    load(d);
    const { a, t } = joints(d)[k]!;
    expect(store().setDrawbore(a.id, t.id, SPEC)).toBeNull();
    const js = joints(store().doc);
    expect(js.map((x) => drawbore(x.a, x.t, x.b, x.m))).toEqual([{ state: 'drawbored', draw: 1 / 16 }, { state: 'drawbored', draw: 1 / 16 }]);
    for (const x of js) expect(worldDraw(x)).toBeCloseTo(1 / 16, 9);
    // `at` is from the TARGET's shoulder: 1/2" there, 1" from the other's (a 1-1/2" leg); each tenon 1/16" nearer its own.
    expect(js[k]!.t.pinAt).toBe(0.5 - 1 / 16);
    expect(js[1 - k]!.t.pinAt).toBe(1 - 1 / 16);
    expect(js[0]!.m.pinAt).toBe(k === 0 ? 0.5 : 1);
    expect(pinAtShoulder(js[k]!.a, js[k]!.t, js[k]!.b, js[k]!.m, js[k]!.m.pinAt!)).toBe(0.5);
    // The Plans line reads the hole from the face its own tenon enters.
    expect(mortiseTenonKeyText(js[k]!.a, js[k]!.t, js[k]!.b, js[k]!.m, null, IMPERIAL)).toContain('1/2" in from the face');
  });

  it('a staggered pair: each bore of the tenon meets its own in the leg, at both ends', () => {
    const d = front();
    load(d);
    const { a, t } = joints(d)[1]!;
    expect(store().setDrawbore(a.id, t.id, { ...SPEC, at: 0.625, spacing: 1.5, stagger: 0.25 })).toBeNull();
    for (const x of joints(store().doc)) {
      expect(drawbore(x.a, x.t, x.b, x.m)?.state).toBe('drawbored');
      expect(x.t.pinStagger).toBe(pinSense(x.a, x.t, x.b, x.m) * x.m.pinStagger!);
      const w = (b: Board, c: readonly number[]) => toWorld(b, { length: c[0]!, width: c[1]!, thickness: c[2]! });
      const legs = mortisePinHoles(x.b, x.m).map((h) => w(x.b, h.centre));
      for (const h of tenonPinHoles(x.a, x.t)) {
        const q = w(x.a, h.centre);
        const mate = legs.find((p) => Math.abs(p[1] - q[1]) < 1e-9)!;
        expect((mate[0] - q[0]) * (x.t.end === 'max' ? 1 : -1)).toBeCloseTo(1 / 16, 9);
      }
    }
  });

  it.each([false, true])('an apron added to pinned linked legs takes the pin at both ends (the hole stored from the far face: %s)', (flipped) => {
    load(flipped ? turnedHole(front()) : front());
    const { a, t } = joints(store().doc)[0]!;
    store().setDrawbore(a.id, t.id, SPEC);
    expect(store().addApron(pairNamed(store().doc, 'Back left', 'Back right'), O)).not.toBeTypeOf('string');
    expect(joints(store().doc).map((x) => drawbore(x.a, x.t, x.b, x.m)?.state)).toEqual(['drawbored', 'drawbored', 'drawbored', 'drawbored']);
  });

  it('one stored tenon at a mouth and at an exit: refused off half the depth, taken at half', () => {
    // The back apron a linked copy of the front one turned end for end: its min tenon enters the back right leg, at the exit.
    const d = add(front(), 'Back left', 'Back right');
    const [f, k] = aprons(d);
    const turned = { ...k!, rotation: 180 as const };
    const w = { ...d, boards: d.boards.map((b) => (b.id === k!.id ? { ...turned } : b)) };
    load(w);
    expect(joints(w)).toHaveLength(4);
    store().linkBoards([f!.id, k!.id]);
    const linked = store().doc;
    expect(joints(linked)).toHaveLength(4);
    const t = joints(linked)[0]!;
    expect(store().setDrawbore(t.a.id, t.t.id, SPEC)).toContain(DRAWBORE_TWO_PLACES);
    expect(store().doc).toBe(linked);
    // Bored at 3/4": the middle of the 1-1/2" leg from either face.
    expect(store().setDrawbore(t.a.id, t.t.id, { ...SPEC, at: 0.75 })).toBeNull();
    expect(joints(store().doc).map((x) => drawbore(x.a, x.t, x.b, x.m)?.state)).toEqual(['drawbored', 'drawbored', 'drawbored', 'drawbored']);
  });
});

describe('Fit again (E6)', () => {
  it.each(['mouth', 'exit'])('both legs moved: one hole still, moved, its pin kept (the min end at the %s)', (first) => {
    load(first === 'exit' ? turnedHole(front()) : front());
    const { a, t } = joints(store().doc)[0]!;
    expect(seatSide(a, t, joints(store().doc)[0]!.b, joints(store().doc)[0]!.m)).toBe(first);
    store().setDrawbore(a.id, t.id, { diameter: 0.25, at: 0.5, draw: 1 / 16, from: 'min', offset: 0 });
    const was = joints(store().doc)[0]!.m;
    // The apron raised 1": both ends stale, the one hole to move up with it.
    load(mapWorld(store().doc, (w) => w.map((b) => (b.name === 'Apron' ? { ...b, position: [b.position[0], b.position[1] + 1, b.position[2]] } : b))));
    expect(joints(store().doc)).toHaveLength(0);
    expect(store().fitApron(a.id)).toBeNull();
    const d = store().doc;
    expect(d.shapes.flatMap((s) => s.mortises ?? [])).toHaveLength(1);
    const js = joints(d);
    expect(js.map((x) => drawbore(x.a, x.t, x.b, x.m))).toEqual([{ state: 'drawbored', draw: 1 / 16 }, { state: 'drawbored', draw: 1 / 16 }]);
    expect([js[0]!.m.id, js[0]!.m.from, js[0]!.m.pinAt]).toEqual([was.id, was.from, was.pinAt]);
    expect(isThrough(js[0]!.m)).toBe(true);
    expect(checkDesign(flatDocument(d), NO_LIMITS)).toEqual([]);
  });
});

it('Fit again: a stale tenon takes the NEARER hole, measured to the face it comes from', () => {
  // A 1" wide tenon's hole, and an empty hole of the same section 2.3" below it; the apron then dropped 1".
  const small: TenonApronOptions = { ...O, width: 1.5, tenon: 0.25 };
  const d = add(linkedTableDocument(true), 'Front left', 'Front right', small);
  const x = joints(d)[0]!;
  // Stored from the other face, so for the far end the wanted hole is an exit and the other one a mouth.
  const low = { ...fromOtherFace(x.b, x.m)!, id: 'low', station: x.m.station + (x.m.alongFrom === 'max' ? 2.3 : -2.3) };
  const w = mapWorld(d, (ps) => ps.map((b) => (b.id === x.b.id ? withMortises(b, [...mortisesOf(b), low])
    : b.id === x.a.id ? { ...b, position: [b.position[0], b.position[1] - 1, b.position[2]] } : b)));
  load(w);
  expect(joints(w)).toHaveLength(0);
  const r = store().fitApron(x.a.id);
  expect(r).toBeNull();
  const js = joints(store().doc);
  expect(js.map((j) => j.m.id)).toEqual([x.m.id, x.m.id]);
  expect(store().doc.shapes.flatMap((s) => s.mortises ?? []).find((m) => m.id === 'low')).toEqual(low);
});

it('fromOtherFace is its own inverse and the same hole; a blind, stepped or tilted one has no other face', () => {
  const { b, m } = joints(front())[0]!;
  const pinned = { ...m, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const, pinSpacing: 1, pinStagger: 0.25 };
  const o = fromOtherFace(b, pinned)!;
  expect([o.from !== m.from, o.pinAt, o.pinStagger]).toEqual([true, 1, -0.25]);
  expect(fromOtherFace(b, o)).toEqual(pinned);
  const key = (x: Mortise) => mortisePinHoles(b, x).map((h) => h.centre.map((c) => c.toFixed(9)).join()).sort();
  expect(key(o)).toEqual(key(pinned));
  expect(fromOtherFace(b, { ...m, tiltAlong: 0.1 })).toBeNull();
  const { through: _t, ...rest } = m;
  expect(fromOtherFace(b, { ...rest, depth: 1 } as Mortise)).toBeNull();
  expect(fromOtherFace(b, { ...m, haunchSide: 'max', haunchLong: 0.25, haunchDepth: 0.5 })).toBeNull();
});
