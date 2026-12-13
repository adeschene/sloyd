import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import type { Board, Shape, SloydDocument, StoredBoard } from '../document/types';
import { flatDocument, migrateDocument, type FlatDocument } from '../document/document';
import { SHARED_KEYS } from '../document/links';
import { drawbore, mortiseJoints, type MortiseJoint } from '../document/mortiseJoints';
import { applyApronPlan, linkedTableDocument, pairNamed } from '../document/apronTenonsFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from '../document/aprons';
import { mortisesOf } from '../document/mortises';
import { rectTenonsOf } from '../document/rectTenons';
import { carryDrawbore, drawborePlan, type DrawboreSpec } from '../document/drawborePlan';

// Peg wood (spec 2026-12-13-sloyd-peg-wood-design.md, fu 1067, P3): every path that rebuilds a drawbore pin carries the picked wood.

const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const planApron = (d: SloydDocument, ids: [string, string]) => {
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  return { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) };
};
const addApron = (d: SloydDocument, a: string, b: string) => {
  const ids = pairNamed(d, a, b);
  const p = apronPlan(d, ids, planApron(d, ids));
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};
const storeApron = (a: string, b: string) => {
  const ids = pairNamed(s().doc, a, b);
  return s().addApron(ids, planApron(s().doc, ids));
};
const flat = () => flatDocument(s().doc);
const halves = (f: FlatDocument, j: MortiseJoint) => {
  const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
  return { a, b, t: rectTenonsOf(a).find((x) => x.id === j.tenon)!, m: mortisesOf(b).find((x) => x.id === j.mortise)! };
};
const stateOf = (f: FlatDocument, j: MortiseJoint) => { const { a, t, b, m } = halves(f, j); return drawbore(a, t, b, m); };
const jointOf = (f: FlatDocument, apron: string, leg: string) =>
  mortiseJoints(f).find((j) => f.boards[j.tenonPart]!.name === apron && f.boards[j.mortisePart]!.name === leg)!;
const DY = 4;
const SPEC: DrawboreSpec = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min', offset: 0 };
const WALNUT: DrawboreSpec = { ...SPEC, offset: 0.5, pegMaterial: 'walnut' };
/** Every mortise in the document's world parts that carries a pin. */
const pinnedMortises = () => flat().boards.flatMap((b) => mortisesOf(b)).filter((m) => m.pinDiameter !== undefined);

/** Front and back aprons made ONE Shape (the back a mirrored user turned 180°), legs unlinked: a SHARED TENON, so one pin's closure
 *  spans TWO distinct stored mortises. */
const sharedTenonTable = (): SloydDocument => {
  let d = addApron(addApron(linkedTableDocument(false), 'Front left', 'Front right'), 'Back left', 'Back right');
  const front = d.boards.find((b) => b.name === 'Apron') as Board;
  const back = d.boards.find((b) => b.name === 'Apron (1)') as Board;
  const shape = { id: 'S', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in front).map((k) => [k, (front as unknown as Record<string, unknown>)[k]])) };
  const user = (b: Board, over: object) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'S', ...over }) as unknown as StoredBoard;
  return migrateDocument({ ...d, shapes: [shape as unknown as Shape],
    boards: d.boards.map((b) => (b === front ? user(front, {}) : b === back ? user(back, { rotation: 180, mirrored: true }) : b)) });
};

describe('peg wood survives every pin rebuild (fu 1067 P3)', () => {
  it('Fit again keeps the picked peg wood on the refit mortise', () => {
    setup(addApron(linkedTableDocument(false), 'Front left', 'Front right'));
    const f0 = flat();
    const { a, t, b, m } = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(a.id, t.id, WALNUT)).toBeNull();
    expect(pinnedMortises().every((x) => x.pegMaterial === 'walnut')).toBe(true);
    expect(s().updateBoard(a.id, { position: [a.position[0], a.position[1] - 1, a.position[2]] })).toBeUndefined();
    expect(s().fitApron(a.id)).toBeNull();
    const f = flat();
    const now = mortisesOf(f.boards.find((x) => x.id === b.id)!).find((x) => x.id === m.id)!;
    expect(now.station).not.toBe(m.station);
    expect(now.pegMaterial).toBe('walnut');
    expect(stateOf(f, jointOf(f, 'Apron', 'Front left'))).toEqual({ state: 'drawbored', draw: 1 / 16 });
  });

  it('Add apron onto a pinned shared mortise: the new joint is drawbored and every member mortise keeps the pick', () => {
    setup(addApron(linkedTableDocument(true), 'Front left', 'Front right'));
    const f0 = flat();
    const { a, t } = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(a.id, t.id, WALNUT)).toBeNull();
    expect(storeApron('Back left', 'Back right')).toBeNull();
    const f = flat();
    const back = jointOf(f, 'Apron (1)', 'Back left');
    expect(stateOf(f, back)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expect(halves(f, back).m.pegMaterial).toBe('walnut');
    const pinned = pinnedMortises();
    expect(pinned.length).toBeGreaterThan(0);
    for (const m of pinned) expect(m.pegMaterial).toBe('walnut');
  });

  it('Mortise to fit on a pinned shared tenon keeps the pick', () => {
    setup(sharedTenonTable());
    const f0 = flat();
    const mate = halves(f0, jointOf(f0, 'Apron (1)', 'Back left'));
    s().removeMortise(mate.b.id, mate.m.id);
    const f1 = flat();
    const front = halves(f1, jointOf(f1, 'Apron', 'Front left'));
    expect(s().setDrawbore(front.a.id, front.t.id, WALNUT)).toBeNull();
    useStore.setState({ past: [] });
    expect(s().mortiseToFit(mate.a.id, mate.t.id)).toBeNull();
    const f = flat();
    const back = jointOf(f, 'Apron (1)', 'Back left');
    expect(stateOf(f, back)).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expect(halves(f, back).m.pegMaterial).toBe('walnut');
    for (const m of pinnedMortises()) expect(m.pegMaterial).toBe('walnut');
  });

  it('an unpicked closure\'s carry writes no pegMaterial anywhere', () => {
    setup(addApron(linkedTableDocument(true), 'Front left', 'Front right'));
    const f0 = flat();
    const { a, t } = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(s().setDrawbore(a.id, t.id, { ...SPEC, offset: 0.5 })).toBeNull();
    expect(storeApron('Back left', 'Back right')).toBeNull();
    const f = flat();
    expect(stateOf(f, jointOf(f, 'Apron (1)', 'Back left'))).toEqual({ state: 'drawbored', draw: 1 / 16 });
    expect(pinnedMortises().length).toBeGreaterThan(0);
    for (const m of pinnedMortises()) expect('pegMaterial' in m).toBe(false);
  });

  it('a new joint on a closure whose member mortises hold different peg woods takes no pin: it stays half, neither pick changes', () => {
    // The shared-tenon closure {Front left's mortise, Back left's}, pinned walnut; the loader keeps a closure whose picks disagree,
    // so Back left's is hand-set to oak. A THIRD user of the apron Shape, laid over the front apron, seats a twin of Front left's
    // mortise (unpinned): a NEW half joint on the same closure. The carry would re-wood Back left's pegs, so nothing is carried.
    const d0 = sharedTenonTable();
    const f0 = flatDocument(d0);
    const piped = drawborePlan(d0, f0.boards[mortiseJoints(f0)[0]!.tenonPart]!.id, mortiseJoints(f0)[0]!.tenon, WALNUT);
    if (piped === null || typeof piped === 'string') throw new Error(String(piped));
    const f1 = flatDocument(piped);
    const [j1, j2] = mortiseJoints(f1).filter((x) => halves(f1, x).m.pegMaterial === 'walnut');
    expect(j1!.mortisePart).not.toBe(j2!.mortisePart);
    const h1 = halves(f1, j1!), h2 = halves(f1, j2!);
    const front = piped.boards.find((b) => b.name === 'Apron') as unknown as { position: [number, number, number]; rotation: number };
    const third = { id: 'third', name: 'Third', position: [front.position[0], front.position[1] - 4, front.position[2]], rotation: front.rotation, shape: 'S' } as unknown as StoredBoard;
    const bare = (({ pinDiameter, pinAt, pinFrom, pinOffset, pinDepth, pinSpacing, pinStagger, pegMaterial, ...r }) => r)(h1.m as unknown as Record<string, unknown>);
    const before = { ...piped, boards: piped.boards.map((b) => (b.id === h2.b.id ? { ...b, mortises: mortisesOf(b as Board).map((m) => (m.id === h2.m.id ? { ...m, pegMaterial: 'oak' } : m)) } : b)) } as SloydDocument;
    const after = { ...before, boards: [...before.boards.map((b) => (b.id === h1.b.id ? { ...b, mortises: [...mortisesOf(b as Board), { ...bare, id: 'twin', station: (bare.station as number) + DY }] } : b)), third] } as SloydDocument;
    const fa = flatDocument(after);
    const fresh = mortiseJoints(fa).filter((x) => halves(fa, x).m.id === 'twin');
    expect(fresh).toHaveLength(1);
    expect(stateOf(fa, fresh[0]!)).toEqual({ state: 'half' });
    const out = carryDrawbore(before, after);
    expect(out).toBe(after);
    const fo = flatDocument(out);
    expect(stateOf(fo, mortiseJoints(fo).find((x) => halves(fo, x).m.id === 'twin')!)).toEqual({ state: 'half' });
    expect(fo.boards.flatMap((b) => mortisesOf(b)).filter((m) => m.pinDiameter !== undefined).map((m) => m.pegMaterial).sort()).toEqual(['oak', 'walnut']);
  });

  it('store-driven: Mortise to fit on a closure whose member mortises hold different peg woods cuts a half joint and re-woods nothing', () => {
    // Three users of ONE apron Shape on unlinked legs (as store.twoPins.test.ts's threeUsers): Front left's and Back left's own stored
    // mortises share one tenon; the middle apron's joints are new. Pin walnut, then hand-set Back left's mortise to oak "as loaded"
    // (the loader keeps a closure whose picks disagree): the carry would re-wood it, so Mortise to fit's new joint takes no pin.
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
    setup(d);
    const f0 = flat();
    const fh = halves(f0, jointOf(f0, 'Apron', 'Front left'));
    expect(jointOf(f0, 'Apron (2)', 'Mid left')).toBeUndefined();
    expect(s().setDrawbore(fh.a.id, fh.t.id, WALNUT)).toBeNull();
    const f1 = flat();
    const others = mortiseJoints(f1).filter((j) => j.tenon === fh.t.id && f1.boards[j.mortisePart]!.id !== fh.b.id);
    expect(others).toHaveLength(1);
    const other = halves(f1, others[0]!);
    expect(pinnedMortises().map((m) => m.pegMaterial)).toEqual(['walnut', 'walnut']);
    const doc = s().doc;
    setup({ ...doc, boards: (doc.boards as Board[]).map((b) => (b.id !== other.b.id ? b
      : { ...b, mortises: mortisesOf(b).map((x) => (x.id === other.m.id ? { ...x, pegMaterial: 'oak' } : x)) })) });
    const woods = () => pinnedMortises().map((m) => m.pegMaterial);
    const pinned = woods();
    expect([...pinned].sort()).toEqual(['oak', 'walnut']);
    const mid = flat().boards.find((b) => b.name === 'Apron (2)')!;
    expect(s().mortiseToFit(mid.id, rectTenonsOf(mid).find((t) => t.id === fh.t.id)!.id)).toBeNull();
    const f = flat();
    const fresh = jointOf(f, 'Apron (2)', 'Mid left');
    expect(fresh).toBeDefined();
    expect(stateOf(f, fresh)).toEqual({ state: 'half' });
    expect(woods()).toEqual(pinned);
  });
});
