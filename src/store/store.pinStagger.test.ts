import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import type { Board, Shape, SloydDocument, StoredBoard } from '../document/types';
import { SHARED_KEYS } from '../document/links';
import { createBoard, createDocument, flatDocument, migrateDocument, type FlatDocument } from '../document/document';
import { drawbore, mortiseJoints, pinSense, type MortiseJoint } from '../document/mortiseJoints';
import { partGeometry } from '../document/bodies';
import type { Hole } from '../document/holes';
import { toWorld } from '../document/snapPoints';
import { applyApronPlan, linkedTableDocument, pairNamed } from '../document/apronTenonsFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from '../document/aprons';
import { mortisesOf } from '../document/mortises';
import { worldParts } from '../document/tree';
import { rectTenonsOf, tenonOffset } from '../document/rectTenons';
import { drawboreRefused, mortisePinFaultText, mortiseText, rectTenonText, tenonPinFaultText } from '../document/rectTenonText';
import { IMPERIAL } from '../units/length';

// A staggered pair of drawbore pins (spec 2026-12-13-sloyd-pin-stagger-design.md, fu 1064) through the store: the recogniser's σ
// rule (G5), the plan and every carrier (G6), the words (G9). Fixtures as store.twoPins.test.ts' (a test file is never imported).

const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const addApron = (d: SloydDocument, a: string, b: string, width = 3, thickness = 0.75) => {
  const ids = pairNamed(d, a, b);
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width, thickness, tenon: defaultTenon(thickness, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};
const storeApron = (a: string, b: string) => {
  const d = s().doc;
  const ids = pairNamed(d, a, b);
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  return s().addApron(ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
};
const flat = () => flatDocument(s().doc);
const halves = (f: FlatDocument, j: MortiseJoint) => {
  const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
  return { a, b, t: rectTenonsOf(a).find((x) => x.id === j.tenon)!, m: mortisesOf(b).find((x) => x.id === j.mortise)! };
};
const stateOf = (f: FlatDocument, j: MortiseJoint) => { const { a, t, b, m } = halves(f, j); return drawbore(a, t, b, m); };
const sigmaOf = (f: FlatDocument, j: MortiseJoint) => { const { a, t, b, m } = halves(f, j); return pinSense(a, t, b, m); };
const jointAt = (f: FlatDocument, leg: string) => mortiseJoints(f).find((j) => f.boards[j.mortisePart]!.name === leg)!;
const jointOf = (f: FlatDocument, apron: string, leg: string) =>
  mortiseJoints(f).find((j) => f.boards[j.tenonPart]!.name === apron && f.boards[j.mortisePart]!.name === leg)!;
const features = (f: FlatDocument) => f.boards.map((b) => ({ id: b.id, rectTenons: rectTenonsOf(b), mortises: mortisesOf(b) }));
const DRAWBORED = { state: 'drawbored', draw: 1 / 16 };

const SPEC = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min' as const, offset: 0 };
const PAIR = { ...SPEC, spacing: 1 };
const STAGGER = { ...PAIR, stagger: 1 / 8 };

const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const sub = (p: readonly number[], q: readonly number[]) => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dotp = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const unitv = (p: readonly number[]) => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return p.map((x) => x / l); };
const axisOf = (b: Board, h: Hole) => ({ p: W(b, h.centre), d: unitv(sub(W(b, [h.centre[0] + h.bit[0], h.centre[1] + h.bit[1], h.centre[2] + h.bit[2]]), W(b, h.centre))) });
/**
 * A seated joint's DRAWN bores, a pair on each half, are the SAME bores in the world but for `draw`: each tenon bore's axis, moved
 * `draw` out toward the tip, lies on exactly one mortise bore's axis (the miss measured square to the mortise's bore, so it
 * includes the position ALONG the pin axis, where a stagger lives). A wrong stagger sign misses by the stagger.
 */
function expectSameBores(f: FlatDocument, j: MortiseJoint, draw: number) {
  const { a, t, b, m } = halves(f, j);
  const ths = partGeometry(a).holes.filter((h) => h.row === `pin:${t.id}`);
  const mhs = partGeometry(b).holes.filter((h) => h.row === `pin:${m.id}`);
  expect([ths.length, mhs.length]).toEqual([2, 2]);
  const out = unitv(sub(W(a, [t.end === 'max' ? 1 : 0, 0, 0]), W(a, [t.end === 'max' ? 0 : 1, 0, 0])));
  const used = new Set<number>();
  for (const th of ths) {
    const T = axisOf(a, th);
    const on = mhs.filter((mh) => {
      const M = axisOf(b, mh);
      const v = sub(T.p, M.p);
      const along = dotp(v, M.d);
      return Math.hypot(...[0, 1, 2].map((i) => v[i]! - along * M.d[i]! + draw * out[i]!)) < 1e-9;
    });
    expect(on).toHaveLength(1);
    used.add(on[0]!.index);
  }
  expect(used.size).toBe(2);
}

/** Linked legs (one Shape: each stored mortise seats a front AND a back apron's tenon), the front and back aprons, and the BACK
 *  apron's tenons re-framed (`widthFrom` flipped, the inset re-solved: the same wood, the frame a hand-placed tenon could hold), so
 *  the closure's two σ differ: the front joints −1, the back +1. */
const opposedTable = () => {
  const d = addApron(addApron(linkedTableDocument(true), 'Front left', 'Front right'), 'Back left', 'Back right');
  return { ...d, boards: (d.boards as Board[]).map((b) => (b.name !== 'Apron (1)' ? b
    : { ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, widthFrom: t.widthFrom === 'min' ? 'max' as const : 'min' as const, widthInset: b.width - t.widthInset - t.width })) })) };
};

beforeEach(() => setup(addApron(linkedTableDocument(false), 'Front left', 'Front right')));

describe('G5: the recogniser — the tenon\'s stagger is the mortise\'s times σ', () => {
  it('pinSense: −1 on every planner joint; +1 on the re-framed back apron (the frame, not the wood, decides)', () => {
    const plain = flatDocument(addApron(addApron(linkedTableDocument(true), 'Front left', 'Front right'), 'Back left', 'Back right'));
    expect(mortiseJoints(plain).map((j) => sigmaOf(plain, j))).toEqual([-1, -1, -1, -1]);
    const f = flatDocument(opposedTable());
    expect(mortiseJoints(f).map((j) => `${f.boards[j.tenonPart]!.name}:${sigmaOf(f, j)}`)).toEqual(['Apron:-1', 'Apron:-1', 'Apron (1):1', 'Apron (1):1']);
  });

  it('agreeing halves are drawbored (a σ −1 and a σ +1 joint on ONE stored mortise); the wrong sign, or a stagger on one half only, is misaligned', () => {
    const d = opposedTable();   // once: every call mints new ids
    const f0 = flatDocument(d);
    const sig = new Map(mortiseJoints(f0).map((j) => [f0.boards[j.tenonPart]!.id + j.tenon, sigmaOf(f0, j)]));
    const pin = (tg: (sigma: number) => number | undefined, mg: number | undefined) => {
      const boards = (d.boards as Board[]).map((b) => ({ ...b,
        ...(b.rectTenons ? { rectTenons: b.rectTenons.map((t) => { const g = tg(sig.get(b.id + t.id)!); return { ...t, pinDiameter: 0.25, pinAt: 0.25, pinSpacing: 1, ...(g !== undefined ? { pinStagger: g } : {}) }; }) } : {}) }));
      const shapes = d.shapes!.map((sh) => ({ ...sh, ...(sh.mortises ? { mortises: sh.mortises.map((m) => ({ ...m, pinDiameter: 0.25, pinAt: 0.3125, pinFrom: 'min' as const, pinSpacing: 1, ...(mg !== undefined ? { pinStagger: mg } : {}) })) } : {}) }));
      const f = flatDocument({ ...d, boards, shapes } as SloydDocument);
      return { f, states: mortiseJoints(f).map((j) => stateOf(f, j)) };
    };
    const ok = pin((sig) => sig * 0.125, 0.125);
    expect(ok.states).toEqual(Array(4).fill(DRAWBORED));
    for (const j of mortiseJoints(ok.f)) expectSameBores(ok.f, j, 1 / 16);
    // The stored tenons' staggers differ in sign: the front's −1/8, the back's +1/8 (one stored mortise's +1/8 seen two ways).
    expect(ok.f.boards.filter((b) => rectTenonsOf(b).length > 0).map((b) => [b.name, rectTenonsOf(b).map((t) => t.pinStagger)]))
      .toEqual([['Apron', [-0.125, -0.125]], ['Apron (1)', [0.125, 0.125]]]);
    const MIS = { state: 'misaligned' };
    expect(pin((sig) => -sig * 0.125, 0.125).states).toEqual(Array(4).fill(MIS));
    expect(pin(() => 0.125, 0.125).states).toEqual([MIS, MIS, DRAWBORED, DRAWBORED]);
    expect(pin(() => -0.125, 0.125).states).toEqual([DRAWBORED, DRAWBORED, MIS, MIS]);
    expect(pin(() => undefined, 0.125).states).toEqual(Array(4).fill(MIS));
    expect(pin((sig) => sig * 0.125, undefined).states).toEqual(Array(4).fill(MIS));
    // Within 1e-9 agrees; in line on both agrees.
    expect(pin((sig) => sig * (0.125 + 1e-10), 0.125).states).toEqual(Array(4).fill(DRAWBORED));
    expect(pin(() => undefined, undefined).states).toEqual(Array(4).fill(DRAWBORED));
  });
});

describe('G6: setDrawbore with a stagger', () => {
  it('writes each half in its own frame (the mortise the spec\'s, the tenon σ times it) in ONE entry; drawbored, the same bores; in line or One drops it; null clears', () => {
    const before = s().doc;
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(sigmaOf(flat(), j)).toBe(-1);
    expect(s().setDrawbore(a.id, t.id, STAGGER)).toBeNull();
    expect(s().past).toHaveLength(1);
    const h = halves(flat(), j);
    expect([h.m.pinStagger, h.t.pinStagger]).toEqual([1 / 8, -1 / 8]);
    // Written LAST on both (the loader's order).
    expect(Object.keys(h.t).at(-1)).toBe('pinStagger');
    expect(Object.keys(h.m).at(-1)).toBe('pinStagger');
    expect(stateOf(flat(), j)).toEqual(DRAWBORED);
    expectSameBores(flat(), j, 1 / 16);
    // In line (0, or absent): no key on either half.
    expect(s().setDrawbore(a.id, t.id, { ...PAIR, stagger: 0 })).toBeNull();
    let x = halves(flat(), j);
    expect('pinStagger' in x.t || 'pinStagger' in x.m).toBe(false);
    expect(s().setDrawbore(a.id, t.id, STAGGER)).toBeNull();
    expect(s().setDrawbore(a.id, t.id, { ...PAIR, stagger: -0 })).toBeNull();
    x = halves(flat(), j);
    expect('pinStagger' in x.t || 'pinStagger' in x.m).toBe(false);
    // One pin (no spacing) with a stagger in the spec: ignored, nothing written.
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, stagger: 1 / 8 })).toBeNull();
    x = halves(flat(), j);
    expect('pinStagger' in x.t || 'pinStagger' in x.m || 'pinSpacing' in x.m).toBe(false);
    expect(s().setDrawbore(a.id, t.id, STAGGER)).toBeNull();
    expect(s().setDrawbore(a.id, t.id, null)).toBeNull();
    x = halves(flat(), j);
    expect('pinStagger' in x.t || 'pinStagger' in x.m || 'pinDiameter' in x.m).toBe(false);
    for (let i = 0; i < 7; i += 1) s().undo();
    expect(s().doc).toBe(before);
  });

  it('a stagger that pushes ONE bore out is refused with its words (the in-line pair was clean); nothing written', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t, m } = halves(flat(), j);
    // The tenon is 5/8" long, the mortise 11/16" deep (1/16" of clearance at the bottom).
    expect([t.length, m.depth]).toEqual([5 / 8, 11 / 16]);
    expect(s().setDrawbore(a.id, t.id, PAIR)).toBeNull();
    const before = s().doc;
    // at 5/16 (mortise), 1/4 (tenon), r 1/8: in line clean. A stagger of 1/4 puts the tenon's NEARER bore at 1/8, its edge on the
    // shoulder (the mortise's nearer at 3/16 still clears the mouth; every farther bore clears): refused, the tenon's words.
    expect(s().setDrawbore(a.id, t.id, { ...PAIR, stagger: 1 / 4 })).toBe(drawboreRefused('Apron', tenonPinFaultText('leaves-tenon', true)));
    expect(s().setDrawbore(a.id, t.id, { ...PAIR, stagger: -1 / 4 })).toBe(drawboreRefused('Apron', tenonPinFaultText('leaves-tenon', true)));
    expect(s().doc).toBe(before);
    // Just inside, clean on both halves.
    expect(s().setDrawbore(a.id, t.id, { ...PAIR, stagger: 1 / 4 - 1 / 64 })).toBeNull();
    expect(stateOf(flat(), j)).toEqual(DRAWBORED);
    // The FARTHER bores: at 1/2 (mortise), 7/16 (tenon): in line clean (edges at 5/8 of 11/16, 9/16 of 5/8); a stagger of 1/8 puts the
    // mortise's farther edge on its bottom (and the tenon's on its tip: the clearances are equal): the leg is judged first.
    expect(s().setDrawbore(a.id, t.id, { ...PAIR, at: 1 / 2 })).toBeNull();
    const kept = s().doc;
    expect(s().setDrawbore(a.id, t.id, { ...PAIR, at: 1 / 2, stagger: 1 / 8 })).toBe(drawboreRefused('Front left', mortisePinFaultText('leaves-mortise', true)));
    expect(s().doc).toBe(kept);
  });

  it('the re-framed table: ONE closure, σ −1 and +1, every member drawbored with the same bores; the stored tenons opposite in sign', () => {
    setup(opposedTable());
    const f0 = flat();
    const { a, t } = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(a.id, t.id, STAGGER)).toBeNull();
    const f = flat();
    // The closure (by stored feature): the front tenon's joint and the back apron's joint on the SAME stored mortise.
    const js = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    expect(js.map((j) => `${f.boards[j.tenonPart]!.name}@${f.boards[j.mortisePart]!.name}`)).toEqual(['Apron@Front left', 'Apron (1)@Back left']);
    expect(js[0]!.mortise).toBe(js[1]!.mortise);
    for (const j of js) {
      expect(stateOf(f, j)).toEqual(DRAWBORED);
      expectSameBores(f, j, 1 / 16);
      const h = halves(f, j);
      expect(h.t.pinStagger).toBe(sigmaOf(f, j) * h.m.pinStagger!);
    }
    expect(js.map((j) => sigmaOf(f, j))).toEqual([-1, 1]);
    expect(js.map((j) => halves(f, j).m.pinStagger)).toEqual([1 / 8, 1 / 8]);
    expect(js.map((j) => halves(f, j).t.pinStagger)).toEqual([-1 / 8, 1 / 8]);
  });

  it('a MIRRORED user and an unmirrored one in one closure (an apron Shape, the back user mirrored and turned 180°): drawbored, the same bores', () => {
    let d = addApron(addApron(linkedTableDocument(false), 'Front left', 'Front right'), 'Back left', 'Back right');
    const front = d.boards.find((b) => b.name === 'Apron') as Board;
    const back = d.boards.find((b) => b.name === 'Apron (1)') as Board;
    const shape = { id: 'S', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in front).map((k) => [k, (front as unknown as Record<string, unknown>)[k]])) };
    const user = (b: Board, over: object) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'S', ...over }) as unknown as StoredBoard;
    d = migrateDocument({ ...d, shapes: [shape as unknown as Shape], boards: d.boards.map((b) => (b === front ? user(front, {}) : b === back ? user(back, { rotation: 180, mirrored: true }) : b)) });
    setup(d);
    const f0 = flat();
    const { a, t } = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(a.id, t.id, STAGGER)).toBeNull();
    const f = flat();
    // The closure: the Shape's ONE stored tenon through both users, in Front left's and Back left's own stored mortises.
    const js = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    expect(js.map((j) => `${f.boards[j.tenonPart]!.name}@${f.boards[j.mortisePart]!.name}`)).toEqual(['Apron@Front left', 'Apron (1)@Back left']);
    expect(js[0]!.tenon).toBe(js[1]!.tenon);
    expect(js[0]!.mortise).not.toBe(js[1]!.mortise);
    for (const j of js) {
      expect(stateOf(f, j)).toEqual(DRAWBORED);
      expectSameBores(f, j, 1 / 16);
    }
    expect(js.map((j) => halves(f, j).m.pinStagger)).toEqual([1 / 8, 1 / 8]);
    expect(js.map((j) => halves(f, j).t.pinStagger)).toEqual([-1 / 8, -1 / 8]);
  });

  it('a linked closure carries it: linked legs, front and back aprons, every member\'s halves in their own frames', () => {
    setup(addApron(addApron(linkedTableDocument(true), 'Front left', 'Front right'), 'Back left', 'Back right'));
    const f0 = flat();
    const { a, t } = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(a.id, t.id, { ...STAGGER, stagger: -3 / 16 })).toBeNull();
    const f = flat();
    const pinned = mortiseJoints(f).filter((j) => stateOf(f, j) !== null);
    expect(pinned.map((j) => `${f.boards[j.tenonPart]!.name}@${f.boards[j.mortisePart]!.name}`)).toEqual(['Apron@Front left', 'Apron (1)@Back left']);
    for (const j of pinned) {
      const h = halves(f, j);
      expect([h.m.pinStagger, h.t.pinStagger]).toEqual([-3 / 16, 3 / 16]);
      expect(stateOf(f, j)).toEqual(DRAWBORED);
      expectSameBores(f, j, 1 / 16);
    }
  });
});

describe('G6: every carrier keeps the stagger', () => {
  const pinStaggered = () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, STAGGER)).toBeNull();
    return j;
  };

  it('a tenon edit (updateRectTenon, keepPin) and a mortise edit (updateMortise) keep it', () => {
    const j = pinStaggered();
    const { a, t, b, m } = halves(flat(), j);
    const input = { length: t.length + 1 / 8, width: t.width, thickness: t.thickness,
      widthOffset: tenonOffset(t.width, t.widthFrom, t.widthInset, a.width), thicknessOffset: tenonOffset(t.thickness, t.thicknessFrom, t.thicknessInset, a.thickness) };
    expect(s().updateRectTenon(a.id, t.id, input)).toBeNull();
    expect(rectTenonsOf(worldParts(s().doc).find((x) => x.id === a.id)!).find((x) => x.id === t.id)!.pinStagger).toBe(-1 / 8);
    expect(s().updateMortise(b.id, m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, depth: (m.depth ?? 0) + 1 / 16 })).toBeNull();
    expect(mortisesOf(worldParts(s().doc).find((x) => x.id === b.id)!).find((x) => x.id === m.id)!.pinStagger).toBe(1 / 8);
  });

  it('Fit again on a moved apron (keepMortisePin): the re-planned mortise keeps the stagger, the joint stays drawbored', () => {
    const j = pinStaggered();
    const { a, b, m } = halves(flat(), j);
    expect(s().updateBoard(a.id, { position: [a.position[0], a.position[1] - 1, a.position[2]] })).toBeUndefined();
    expect(s().fitApron(a.id)).toBeNull();
    const f = flat();
    const now = mortisesOf(f.boards.find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
    expect(now.station).not.toBe(m.station);
    expect(now.pinStagger).toBe(1 / 8);
    const again = jointAt(f, 'Front left');
    expect(stateOf(f, again)).toEqual(DRAWBORED);
    expectSameBores(f, again, 1 / 16);
  });

  it('fu 1062\'s carry: Add apron onto a leg Shape whose mortise holds a STAGGERED pair: the new joint takes it, drawbored, the same bores, one entry', () => {
    setup(addApron(linkedTableDocument(true), 'Front left', 'Front right'));
    const f0 = flat();
    const { a, t } = halves(f0, jointAt(f0, 'Front left'));
    expect(s().setDrawbore(a.id, t.id, { ...STAGGER, offset: 0.25 })).toBeNull();
    useStore.setState({ past: [] });
    expect(storeApron('Back left', 'Back right')).toBeNull();
    expect(s().past).toHaveLength(1);
    const f = flat();
    const back = jointOf(f, 'Apron (1)', 'Back left');
    expect(stateOf(f, back)).toEqual(DRAWBORED);
    expect([halves(f, back).m.pinStagger, halves(f, back).t.pinStagger]).toEqual([1 / 8, -1 / 8]);
    expectSameBores(f, back, 1 / 16);
  });

  it('keepsEveryPin compares the stagger: a closure member whose tenon lost its stagger (as loaded) is never re-written by a carry', () => {
    // Linked legs, Back left and Back right MIRRORED users turned 180°: one stored mortise seats both ends of each side apron.
    const d = linkedTableDocument(true);
    const boards = (d.boards as Board[]).map((b) => (b.name === 'Back left' || b.name === 'Back right' ? { ...b, rotation: 180 as const, mirrored: true as const } : b));
    setup(addApron({ ...d, boards }, 'Front left', 'Back left'));
    const f0 = flat();
    const [j1, j2] = mortiseJoints(f0);
    expect(j1!.mortise).toBe(j2!.mortise);
    const { a, t } = halves(f0, j1!);
    expect(s().setDrawbore(a.id, t.id, STAGGER)).toBeNull();
    const f1a = flat();
    expect(mortiseJoints(f1a).map((j) => stateOf(f1a, j))).toEqual([DRAWBORED, DRAWBORED]);
    // As loaded: the side apron's OTHER tenon without its stagger (in line): that joint reads misaligned, the first drawbored.
    const other = halves(flat(), j2!).t;
    expect(other.pinStagger).toBe(-1 / 8);
    const doc = s().doc;
    setup({ ...doc, boards: (doc.boards as Board[]).map((b) => (b.id !== a.id ? b
      : { ...b, rectTenons: rectTenonsOf(b).map((x) => { if (x.id !== other.id) return x; const { pinStagger: _g, ...rest } = x; return rest; }) })) });
    const f1 = flat();
    expect(mortiseJoints(f1).map((j) => stateOf(f1, j))).toEqual([DRAWBORED, { state: 'misaligned' }]);
    const pinned = features(f1);
    // The right side apron reuses that stored mortise at both its ends: two NEW half joints; a carry would re-stagger the other
    // tenon, so nothing is carried.
    expect(storeApron('Front right', 'Back right')).toBeNull();
    const f = flat();
    const fresh = mortiseJoints(f).filter((j) => f.boards[j.tenonPart]!.id !== a.id);
    expect(fresh).toHaveLength(2);
    for (const j of fresh) expect(stateOf(f, j)).toEqual({ state: 'half' });
    expect(features(f).filter((x) => pinned.some((p) => p.id === x.id))).toEqual(pinned);
  });
});

describe('keepsEveryPin on the MORTISE side: a closure with two stored mortises (fu 1064 G6)', () => {
  /** Three users of ONE apron Shape (front, back mirrored, and a middle one) between UNLINKED legs (store.twoPins.test.ts'). */
  const threeUsers = () => {
    let d = addApron(addApron(linkedTableDocument(false), 'Front left', 'Front right'), 'Back left', 'Back right');
    const front = d.boards.find((b) => b.name === 'Apron') as Board;
    const back = d.boards.find((b) => b.name === 'Apron (1)') as Board;
    const shape = { id: 'S', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in front).map((k) => [k, (front as unknown as Record<string, unknown>)[k]])) };
    const user = (b: Board, over: object) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'S', ...over }) as unknown as StoredBoard;
    const dz = (back.position[2] - front.position[2]) / 2;
    const shift = (p: readonly number[]) => [p[0]!, p[1]!, p[2]! + dz] as [number, number, number];
    const legCopy = (name: string, as: string) => {
      const leg = d.boards.find((b) => b.name === name) as Board;
      const { mortises: _m, ...rest } = leg;
      return { ...rest, id: `mid-${as}`, name: as, position: shift(leg.position) } as Board;
    };
    d = migrateDocument({ ...d, shapes: [shape as unknown as Shape],
      boards: [...d.boards.map((b) => (b === front ? user(front, {}) : b === back ? user(back, { rotation: 180, mirrored: true }) : b)),
        legCopy('Front left', 'Mid left'), legCopy('Front right', 'Mid right'),
        user(front, { id: 'mid-apron', name: 'Apron (2)', position: shift(front.position) })] });
    return d;
  };

  it('Mortise to fit on the third user: the carry copies the stagger (drawbored, the same bores); the other mortise lost it: nothing carried', () => {
    setup(threeUsers());
    const f0 = flat();
    const front = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(front.a.id, front.t.id, STAGGER)).toBeNull();
    const f1 = flat();
    const others = mortiseJoints(f1).filter((j) => j.tenon === front.t.id && f1.boards[j.mortisePart]!.id !== front.b.id);
    expect(others).toHaveLength(1);
    const other = halves(f1, others[0]!);
    expect([halves(f1, jointOf(f1, 'Apron', 'Front left')).m.pinStagger, other.m.pinStagger]).toEqual([1 / 8, 1 / 8]);
    const mid = f1.boards.find((b) => b.name === 'Apron (2)')!;
    const midT = rectTenonsOf(mid).find((t) => t.id === front.t.id)!;
    // The carry: the new joint takes the source's stagger.
    const saved = s().doc;
    expect(s().mortiseToFit(mid.id, midT.id)).toBeNull();
    const fc = flat();
    const carried = jointOf(fc, 'Apron (2)', 'Mid left');
    expect(stateOf(fc, carried)).toEqual(DRAWBORED);
    expect(halves(fc, carried).m.pinStagger).toBe(1 / 8);
    expectSameBores(fc, carried, 1 / 16);
    // As loaded: that other stored mortise without its stagger: its joint misaligned; Mortise to fit then carries nothing.
    setup({ ...saved, boards: (saved.boards as Board[]).map((b) => (b.id !== other.b.id ? b
      : { ...b, mortises: mortisesOf(b).map((x) => { if (x.id !== other.m.id) return x; const { pinStagger: _g, ...rest } = x; return rest; }) })) });
    const f2 = flat();
    expect(stateOf(f2, others[0]!)).toEqual({ state: 'misaligned' });
    const pinned = features(f2);
    expect(s().mortiseToFit(mid.id, midT.id)).toBeNull();
    const f = flat();
    const fresh = jointOf(f, 'Apron (2)', 'Mid left');
    expect(stateOf(f, fresh)).toEqual({ state: 'half' });
    const before = new Set(pinned.flatMap((x) => x.mortises.map((m) => m.id)));
    const kept = features(f).filter((x) => pinned.some((p) => p.id === x.id)).map((x) => ({ ...x, mortises: x.mortises.filter((m) => before.has(m.id)) }));
    expect(kept).toEqual(pinned);
  });
});

describe('G9: the words', () => {
  it('a staggered pair gives both distances and where the farther lies, on the tenon line and the mortise line; in line unchanged', () => {
    const j = jointAt(flat(), 'Front left');
    const { a, t } = halves(flat(), j);
    expect(s().setDrawbore(a.id, t.id, STAGGER)).toBeNull();
    const h = halves(flat(), j);
    expect(rectTenonText(h.a, h.t, IMPERIAL)).toContain('bored for two 1/4" pins 1" apart, 3/16" and 5/16" from the shoulder, the farther one toward the bottom edge');
    expect(mortiseText(h.m, IMPERIAL, h.b)).toContain('bored through for two 1/4" pins 1" apart, 1/4" and 3/8" in from the face, the farther one toward the bottom end');
    // The other sign: the other bore is the farther, both lines turn to the top (the same physical bore, seen from each half).
    expect(s().setDrawbore(a.id, t.id, { ...STAGGER, stagger: -1 / 8 })).toBeNull();
    const n = halves(flat(), j);
    expect(rectTenonText(n.a, n.t, IMPERIAL)).toContain('3/16" and 5/16" from the shoulder, the farther one toward the top edge');
    expect(mortiseText(n.m, IMPERIAL, n.b)).toContain('1/4" and 3/8" in from the face, the farther one toward the top end');
    expect(s().setDrawbore(a.id, t.id, PAIR)).toBeNull();
    const p = halves(flat(), j);
    expect(rectTenonText(p.a, p.t, IMPERIAL)).toContain('bored for two 1/4" pins 1" apart, 1/4" from the shoulder');
  });

  it('without a part (or not vertical) the face words; a negative stagger names the other end', () => {
    const m = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25,
      depth: 1, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min', pinSpacing: 1, pinStagger: 0.25 } as const;
    expect(mortiseText(m, IMPERIAL)).toContain('3/8" and 5/8" in from the face, the farther one toward the length max end');
    expect(mortiseText({ ...m, pinStagger: -0.25 }, IMPERIAL)).toContain('the farther one toward the length min end');
    expect(mortiseText({ ...m, alongFrom: 'max' }, IMPERIAL)).toContain('the farther one toward the length min end');
    const leg = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [m] });
    expect(mortiseText(m, IMPERIAL, leg, false)).toContain('the farther one toward the length max end');
  });
});

describe('the browser rows\' corner (fu 1065\'s 3" × 3/4" corner, 3/8" pins, the front pair leaned −1/8"): the numbers rows 39–45 expect', () => {
  /** A table with four 1-1/2" legs and all four 3" × 3/4" tenon aprons at Add apron's numbers, unlinked (store.twoPins.test.ts'). */
  const cornerTable = () => {
    const leg = (name: string, x: number, z: number) => createBoard({ name, posture: 'upright', length: 28, width: 1.5, thickness: 1.5, position: [x, 0, z] });
    let d: SloydDocument = migrateDocument({ ...createDocument('Table'),
      boards: [leg('Front left', -15, 7.5), leg('Front right', 13.5, 7.5), leg('Back left', -15, -9), leg('Back right', 13.5, -9)] });
    for (const [a, b] of [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']] as const) d = addApron(d, a, b);
    return d;
  };

  it('From the shoulder 3/8", Stagger 1/8": the bores at 5/16" and 7/16" in, 1/4" and 3/8" from the shoulder; −1/8" turns the words; 1/4" refused', () => {
    setup(cornerTable());
    const f0 = flat();
    const j = jointOf(f0, 'Apron', 'Front left');
    const { a, t, m } = halves(f0, j);
    expect([t.length, m.depth]).toEqual([5 / 8, 11 / 16]);
    // The front pair as fu 1065's rows left it (Pins → Two at the defaults: −1/8" along, 1-1/8" apart; through, from the min side).
    const corner = { diameter: 3 / 8, draw: 1 / 16, from: 'min' as const, offset: -1 / 8, spacing: 1.125 };
    expect(s().setDrawbore(a.id, t.id, { ...corner, at: 5 / 16 })).toBeNull();
    expect(s().setDrawbore(a.id, t.id, { ...corner, at: 3 / 8 })).toBeNull();
    expect(stateOf(flat(), j)).toEqual(DRAWBORED);
    expect(s().setDrawbore(a.id, t.id, { ...corner, at: 3 / 8, stagger: 1 / 8 })).toBeNull();
    let h = halves(flat(), j);
    expect([h.m.pinStagger, h.t.pinStagger, h.m.pinAt, h.t.pinAt]).toEqual([1 / 8, -1 / 8, 3 / 8, 5 / 16]);
    expect(stateOf(flat(), j)).toEqual(DRAWBORED);
    expectSameBores(flat(), j, 1 / 16);
    expect(mortiseText(h.m, IMPERIAL, h.b)).toContain('two 3/8" pins 1-1/8" apart, 5/16" and 7/16" in from the face, the farther one toward the bottom end, 1/8" off centre');
    expect(rectTenonText(h.a, h.t, IMPERIAL)).toContain('two 3/8" pins 1-1/8" apart, 1/4" and 3/8" from the shoulder, the farther one toward the bottom edge');
    // The other joint on Front left (the side apron, unpinned here) and its mortise are untouched; no pin fault on the front mortise.
    expect(s().setDrawbore(a.id, t.id, { ...corner, at: 3 / 8, stagger: -1 / 8 })).toBeNull();
    h = halves(flat(), j);
    expect([h.m.pinStagger, h.t.pinStagger]).toEqual([-1 / 8, 1 / 8]);
    expect(mortiseText(h.m, IMPERIAL, h.b)).toContain('the farther one toward the top end');
    expect(rectTenonText(h.a, h.t, IMPERIAL)).toContain('the farther one toward the top edge');
    const before = s().doc;
    // 1/4": the mortise's farther bore reaches its bottom (1/2 + 3/16 = 11/16) and the tenon's nearer its shoulder (5/16 − 1/8 − 3/16 =
    // 0) at once; the leg is judged first.
    expect(s().setDrawbore(a.id, t.id, { ...corner, at: 3 / 8, stagger: 1 / 4 })).toBe(drawboreRefused('Front left', mortisePinFaultText('leaves-mortise', true)));
    expect(s().doc).toBe(before);
  });
});
