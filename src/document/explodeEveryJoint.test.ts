import { describe, expect, it } from 'vitest';
import { explodeOffsets } from './explode';
import { worldParts } from './tree';
import { createDocument, migrateDocument } from './document';
import { applySplines, splinePlan } from './splines';
import { applyBiscuits, biscuitPlan, buttBiscuitPlan } from './biscuits';
import { applyKeys, keyPlan } from './keyedMiters';
import { BOX, boxParts, FRAME, frameParts } from './splineFixtures';
import { carcass } from './camJointFixtures';
import { camJointEnds, camJointPlan } from './camJoint';
import { mapWorld } from './treeEdit';
import { stoolDocument } from './stoolFixture';
import { boxJointedDrawer } from './jointCalloutFixtures';
import { applyBoxPins, boxPinPlan } from './boxPins';
import { useStore } from '../store/store';
import { partBounds } from './worldBounds';
import type { Board, SloydDocument } from './types';

// Explode every joint spec X1–X4, X7 (fu 1142 (a)): the named joints. The housings: `generate/joints/explodeHoused.test.ts`.
const docOf = (boards: Board[]): SloydDocument => migrateDocument({ ...createDocument('T'), boards });
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
const extent = (d: SloydDocument) => {
  const bs = worldParts(d).map(partBounds);
  return Math.max(...[0, 1, 2].map((k) => Math.max(...bs.map((b) => b.max[k]!)) - Math.min(...bs.map((b) => b.min[k]!))));
};
/** Each part's move in reaches, by name. */
const moves = (d: SloydDocument) => {
  const o = explodeOffsets(d, 1, 'joints');
  return Object.fromEntries(worldParts(d).map((b) => [b.name, o.get(b.id)!.map((v) => v / (0.3 * extent(d)))]));
};
const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, k) => expect(v).toBeCloseTo(b[k]!, 6));
const R2 = Math.SQRT2;
const splineAuto = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null } as never;

describe('X1: a miter opens square to its glue line', () => {
  it('a splined frame: each part straight out by √2 reaches (the bottom rail\'s drop is the floor lift)', () => {
    const plain = docOf(frameParts());
    const m = moves(applySplines(plain, ok(splinePlan(plain, FRAME, splineAuto))));
    near(m['Left']!, [-R2, R2, 0]);
    near(m['Right']!, [R2, R2, 0]);
    near(m['Top']!, [0, 2 * R2, 0]);
    near(m['Bottom']!, [0, 0, 0]);
  });
  it('one splined corner: the two parts move exactly opposite, one reach each, along the miter\'s normal', () => {
    const plain = docOf(frameParts().filter((b) => b.id === 'L' || b.id === 'T'));
    const m = moves(applySplines(plain, ok(splinePlan(plain, ['L', 'T'], splineAuto))));
    const apart = m['Top']!.map((v, k) => v - m['Left']![k]!);
    near(apart, [R2, R2, 0]);
  });
  it.each(['keys', 'biscuits'] as const)('a mitered box with %s: front and back along Z, sides along X', (kind) => {
    const plain = docOf(boxParts(0.75));
    const d = kind === 'keys'
      ? applyKeys(plain, ok(keyPlan(plain, BOX, { count: null, kerf: null, depth: null, material: null } as never)))
      : applyBiscuits(plain, ok(biscuitPlan(plain, BOX, { size: null, count: null })));
    const m = moves(d);
    near(m['Front']!, [0, 0, -R2]);
    near(m['Back']!, [0, 0, R2]);
    near(m['Side left']!, [-R2, 0, 0]);
    near(m['Side right']!, [R2, 0, 0]);
  });
});

describe('X2, X3: a carcase with butted shelves', () => {
  const apart = (d: SloydDocument) => {
    const m = moves(d);
    near(m['Left side']!, [-1, 0, 0]);
    near(m['Right side']!, [1, 0, 0]);
    near(m['Shelf']!, [0, 0, 0]);
  };
  it('biscuits: the sides come off the shelf\'s ends, the shelf stays', () => {
    const { doc } = carcass();
    apart(applyBiscuits(doc, ok(buttBiscuitPlan(doc, ['left', 'right', 'shelf'], { size: null, count: null })) as never));
  });
  it('cam locks: the same', () => {
    let { doc } = carcass();
    for (const side of ['left', 'right']) {
      const p = ok(camJointPlan(doc, ['shelf', side], null, null));
      doc = mapWorld(doc, (w) => w.map((b) => { const e = p.writes.find((x) => x.id === b.id); return e ? { ...b, holes: e.holes } : b; }));
    }
    expect(camJointEnds(doc).map((j) => [j.b, j.k, j.side])).toEqual([['left', 0, -1], ['right', 0, 1]]);
    apart(doc);
  });
});

describe('X3: one cam-locked end', () => {
  it('the shelf backs off the side it is locked to, the side off the shelf', () => {
    const c = carcass();
    let doc: SloydDocument = { ...c.doc, boards: c.doc.boards.filter((b) => b.id !== 'right') };
    const p = ok(camJointPlan(doc, ['shelf', 'left'], null, null));
    doc = mapWorld(doc, (w) => w.map((b) => { const e = p.writes.find((x) => x.id === b.id); return e ? { ...b, holes: e.holes } : b; }));
    const m = moves(doc);
    near(m['Shelf']!, [1, 0, 0]);
    near(m['Left side']!, [-1, 0, 0]);
  });
});

describe('X4: a pin adds nothing', () => {
  it('a pinned box-jointed drawer comes apart exactly as the unpinned one', () => {
    const d = boxJointedDrawer();
    const pinned = applyBoxPins(d, ok(boxPinPlan(d, d.boards.map((b) => b.id), 0.125)));
    expect(worldParts(pinned).some((b) => b.holes.length > 0)).toBe(true);
    expect([...explodeOffsets(pinned, 1, 'joints')]).toEqual([...explodeOffsets(d, 1, 'joints')]);
  });
});

describe('X7: pulls nearly alike count once', () => {
  it('a staked seat lifts one reach off its four splayed legs, not four', () => {
    const s = () => useStore.getState();
    s().replaceDocument(stoolDocument());
    s().boreLegSockets(s().doc.boards.find((b) => b.name === 'Seat')!.id, 1, true);
    const d = s().doc;
    expect(worldParts(d).filter((b) => b.tenons?.length)).toHaveLength(4);
    const m = moves(d);
    // Read off a leg: the floor lift is shared, and each leg drops by its own axis's rise, just under one reach.
    const rise = m['Seat']![1]! - m['Front right']![1]!;
    expect(rise).toBeGreaterThan(1.9);
    expect(rise).toBeLessThan(2.1);
    near([m['Seat']![0]!, m['Seat']![2]!], [0, 0]);
  });
});
