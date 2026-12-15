import { describe, expect, it } from 'vitest';
import type { Board, ShapedBoard, SloydDocument } from './types';
import { createBoard, createDocument, migrateDocument } from './document';
import { carcass } from './camJointFixtures';
import { camJointPlan, camJoints, type CamJointPlan } from './camJoint';
import { CAM_JOINT_ALREADY, CAM_JOINT_LEAN } from './camJointText';
import { checkDesign } from './designCheck';
import { flatDocument, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { groupItems } from './treeOps';
import { SHARED_KEYS } from './links';
import { chooseFace } from './lean';

// Fu 605: a made cam-and-bolt joint holds (inv 39 (d)): THE recogniser `camJoints`, over the planner's own "already joined"
// (`joinedAt`), and the support check's eighth kind of `partners` entry.

const LIMITS = { width: null, depth: null, height: null, maxParts: Infinity };

function planOf(doc: SloydDocument, ids: [string, string]): CamJointPlan {
  const p = camJointPlan(doc, ids, null, null);
  if (typeof p === 'string') throw new Error(p);
  return p;
}
/** The store's write: each entry through `mapWorld`. */
const apply = (doc: SloydDocument, p: Pick<CamJointPlan, 'writes'>): SloydDocument => mapWorld(doc, (w) => w.map((b) => {
  const e = p.writes.find((x) => x.id === b.id);
  return e && JSON.stringify(e.holes) !== JSON.stringify(b.holes) ? { ...b, holes: e.holes } : b;
}));
const patched = (doc: SloydDocument, id: string, f: (b: Board) => Board): SloydDocument =>
  ({ ...doc, boards: doc.boards.map((b) => (b.id === id ? f(b as Board) : b)) });
const movedY = (doc: SloydDocument, id: string, dy: number) =>
  patched(doc, id, (b) => ({ ...b, position: [b.position[0], b.position[1] + dy, b.position[2]] }));

/** One upright side and a flat shelf whose end butts its inner face (the carcass without its right side): nothing else holds
 *  the shelf, so it hangs unless the joint holds it. */
function cantilever(): SloydDocument {
  const { doc } = carcass();
  return { ...doc, boards: doc.boards.filter((b) => b.id !== 'right') };
}
const joinedCantilever = () => { const d = cantilever(); return apply(d, planOf(d, ['shelf', 'left'])); };
const shelfFaults = (doc: SloydDocument) => checkDesign(flatDocument(doc), LIMITS).filter((v) => v.parts.includes('Shelf'));
const isAlready = (doc: SloydDocument, ids: [string, string], a: string, b: string) => camJointPlan(doc, ids, null, null) === CAM_JOINT_ALREADY(a, b);

describe('camJoints: THE recogniser', () => {
  it('a reamed B bore is not the planned bore (fu 449): the joint is not recognised', () => {
    const d = joinedCantilever();
    expect(camJoints(d)).toEqual([{ a: 'shelf', b: 'left' }]);
    const reamed = mapWorld(d, (w) => w.map((b) => (b.id === 'left' ? { ...b, holes: b.holes.map((r) => ({ ...r, taper: 6 })) } : b)));
    expect(camJoints(reamed)).toEqual([]);
  });
  it('none on a document with no cam pair, and none on a Cam lock whose side was never bored', () => {
    expect(camJoints(cantilever())).toEqual([]);
    const d = cantilever();
    const p = planOf(d, ['shelf', 'left']);
    const aOnly = mapWorld(d, (w) => w.map((b) => (b.id === 'shelf' ? { ...b, holes: p.writes.find((x) => x.id === 'shelf')!.holes } : b)));
    expect(camJoints(aOnly)).toEqual([]);
  });

  it('a made joint: A the shelf (its end carries the lock), B the side', () => {
    expect(camJoints(joinedCantilever())).toEqual([{ a: 'shelf', b: 'left' }]);
  });

  it('stale (the shelf moved 1/16" up after the joint): not a joint, never by proximity', () => {
    expect(camJoints(movedY(joinedCantilever(), 'shelf', 1 / 16))).toEqual([]);
  });

  it('one of two bores missing: not a joint', () => {
    const d = cantilever();
    const p = camJointPlan(d, ['shelf', 'left'], 2, null);
    if (typeof p === 'string') throw new Error(p);
    const both = apply(d, p);
    expect(camJoints(both)).toEqual([{ a: 'shelf', b: 'left' }]);
    const one = patched(both, 'left', (b) => ({ ...b, holes: b.holes.slice(0, -1) }));
    expect(camJoints(one)).toEqual([]);
  });

  it('a leaning side is never joined (its box is pre-lean)', () => {
    const doc = patched(joinedCantilever(), 'left', (b) => ({ ...b, lean: { x: 0.1, z: 0, face: chooseFace(b, 0.1, 0) } }));
    expect(camJoints(doc)).toEqual([]);
  });

  it('inside an assembly: the FlatDocument\'s board ids are the world ids the cam code reads, and the joint is found on both', () => {
    const g = groupItems(joinedCantilever(), null, ['left', 'shelf'])!;
    const ids = worldParts(g.doc).map((b) => b.id);
    const flat = flatDocument(g.doc);
    expect(flat.boards.map((b) => b.id)).toEqual(ids);
    const shelf = ids.find((id) => id.endsWith('shelf'))!;
    const left = ids.find((id) => id.endsWith('left'))!;
    expect(camJoints(g.doc)).toEqual([{ a: shelf, b: left }]);
    expect(camJoints(flat)).toEqual(camJoints(g.doc));
  });
});

describe('camJoints agrees with the planner\'s CAM_JOINT_ALREADY', () => {
  /** On every pair the planner reaches `ALREADY` for: in `camJoints` exactly when the planner says already joined. */
  function agree(doc: SloydDocument, pairs: [string, string, string, string][]) {
    const found = camJoints(flatDocument(doc));
    for (const [a, b, na, nb] of pairs) {
      const recognised = found.some((j) => j.a === a && j.b === b);
      expect(recognised, `${a} → ${b}`).toBe(isAlready(doc, [a, b], na, nb));
    }
  }
  const pair: [string, string, string, string] = ['shelf', 'left', 'Shelf', 'Left side'];

  it('joined, stale, one missing, never joined', () => {
    const joined = joinedCantilever();
    agree(joined, [pair]);
    expect(isAlready(joined, ['shelf', 'left'], 'Shelf', 'Left side')).toBe(true);
    agree(movedY(joined, 'shelf', 1 / 16), [pair]);
    agree(patched(joined, 'left', (b) => ({ ...b, holes: b.holes.slice(0, -1) })), [pair]);
    agree(cantilever(), [pair]);
  });

  it('refused (a leaning side): the planner refuses before ALREADY and the recogniser finds nothing', () => {
    const doc = patched(joinedCantilever(), 'left', (b) => ({ ...b, lean: { x: 0.1, z: 0, face: chooseFace(b, 0.1, 0) } }));
    expect(camJointPlan(doc, ['shelf', 'left'], null, null)).toBe(CAM_JOINT_LEAN('Left side'));
    expect(camJoints(doc)).toEqual([]);
  });

  it('a mirror-linked carcass: the left joint (its bore reaching the right side through the link), then both', () => {
    const { doc: base } = carcass();
    const left = base.boards.find((b) => b.id === 'left') as Board;
    const shape: Record<string, unknown> = { id: 's1' };
    for (const k of SHARED_KEYS) if (k in left) shape[k] = (left as unknown as Record<string, unknown>)[k];
    const user = (id: string, name: string, x: number, rotation: 90 | 270, mirrored: boolean): ShapedBoard => ({
      id, name, position: [x, 0, 0], rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}),
    } as ShapedBoard);
    const shelf = createBoard({ id: 'shelf', name: 'Shelf', posture: 'flat', rotation: 0, length: 22.5, width: 12, thickness: 0.75, position: [0.75, 10, 0] });
    const doc0 = migrateDocument({
      ...createDocument('Mirrored'), shapes: [shape as never],
      boards: [user('left', 'Left side', 0, 90, false), user('right', 'Right side', 23.25, 270, true), shelf],
    });
    const right: [string, string, string, string] = ['shelf', 'right', 'Shelf', 'Right side'];
    const one = apply(doc0, planOf(doc0, ['shelf', 'left']));
    agree(one, [pair, right]);
    expect(camJoints(one)).toEqual([{ a: 'shelf', b: 'left' }]);
    const both = apply(one, planOf(one, ['shelf', 'right']));
    agree(both, [pair, right]);
    expect(camJoints(both)).toEqual([{ a: 'shelf', b: 'left' }, { a: 'shelf', b: 'right' }]);
  });
});

describe('checkDesign: a cam joint holds (inv 39 (d))', () => {
  it('unjoined, the shelf hangs off the side', () => {
    expect(shelfFaults(cantilever()).map((v) => v.kind)).toEqual(['hangs']);
  });

  it('joined, the shelf is held (the piece may still tip: one fault, one report, not the shelf\'s)', () => {
    expect(shelfFaults(joinedCantilever())).toEqual([]);
  });

  it('the stale twin (moved 1/16" after the joint) hangs', () => {
    expect(shelfFaults(movedY(joinedCantilever(), 'shelf', 1 / 16)).map((v) => v.kind)).toEqual(['hangs']);
  });

  it('only a Cam lock on the shelf (the side never bored) hangs', () => {
    const d = cantilever();
    const p = planOf(d, ['shelf', 'left']);
    const aOnly = mapWorld(d, (w) => w.map((b) => (b.id === 'shelf' ? { ...b, holes: p.writes.find((x) => x.id === 'shelf')!.holes } : b)));
    expect(shelfFaults(aOnly).map((v) => v.kind)).toEqual(['hangs']);
  });

  it('only toward the floor: a joined pair lifted off the floor is held by nothing (both reported)', () => {
    const doc = movedY(movedY(joinedCantilever(), 'left', 5), 'shelf', 5);
    expect(camJoints(doc)).toEqual([{ a: 'shelf', b: 'left' }]);
    const v = checkDesign(flatDocument(doc), LIMITS);
    // Two parts never hold each other up off the ground: neither reaches the floor, so both are reported.
    expect(v.filter((x) => x.kind === 'hangs' || x.kind === 'unsupported').map((x) => [x.kind, x.parts]))
      .toEqual([['unsupported', ['Left side']], ['unsupported', ['Shelf']]]);
  });
});
