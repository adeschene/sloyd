import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { flatDocument, migrateDocument, snapPointsFor, worldParts } from '../document/document';
import type { Definition, SloydDocument } from '../document/document';
import { checkDesign, type DesignLimits } from '../document/designCheck';
import { dowelJoints } from '../document/dowelJoints';
import { squareStoolDocument } from '../document/stoolFixture';
import { apronOf, apronOverlapNotes, apronPlan, type ApronOptions, type ApronPlan } from '../document/aprons';
import { apronLinkedDisagree, apronOverlapNote } from '../document/apronText';
import { mortiseJoints } from '../document/mortiseJoints';
import { mortisesOf } from '../document/mortises';
import { rectTenonsOf } from '../document/rectTenons';
import { createBoard, createDocument } from '../document/document';
import type { Dovetail } from '../document/types';
import { withDovetails } from '../document/dovetailModel';
import { dovetailMoveClear } from '../document/dovetailText';
import { linkedTableDocument, STOOL_TENONS, tenonStoolDocument } from '../document/apronTenonsFixture';
import { LOOSE_TABLE, placedTwiceTableDocument, quarterTurnedLinkedTableDocument } from '../document/apronLooseFixture';
import type { Board } from '../document/types';
import { mapWorld } from '../document/treeEdit';
import { worldBodyFaces } from '../document/leanContacts';

/** Aprons Task 7: the store actions. Each decides every refusal before `edit()`, writes in ONE `edit` (inv 46), one undo entry. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const kindsOf = (doc: SloydDocument) => checkDesign(flatDocument(doc), NO_LIMITS).map((v) => `${v.kind}:${v.parts.join(',')}`);
const world = () => worldParts(s().doc);
const part = (name: string) => world().find((b) => b.name === name)!;
const legs = (a: string, b: string): [string, string] => [part(a).id, part(b).id];
const aprons = () => world().filter((b) => b.name.startsWith('Apron'));
const D: ApronOptions = { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 };
const apronJoints = (doc: SloydDocument) => dowelJoints(flatDocument(doc));

function bare(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(bare);
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'id' && k !== 'shape').map(([k, v]) => [k, bare(v)]));
  return x;
}
function expectClose(a: unknown, b: unknown, tol = 1e-9, path = '$'): void {
  if (typeof a === 'number' && typeof b === 'number') {
    expect(Math.abs(a - b), path).toBeLessThanOrEqual(tol);
  } else if (a && b && typeof a === 'object' && typeof b === 'object') {
    expect(Object.keys(a).sort(), path).toEqual(Object.keys(b).sort());
    for (const k of Object.keys(a)) expectClose((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], tol, `${path}.${k}`);
  } else {
    expect(a, path).toEqual(b);
  }
}
function planOf(doc: SloydDocument, ids: [string, string], o: ApronOptions = D): ApronPlan {
  const p = apronPlan(doc, ids, o);
  if (typeof p === 'string') throw new Error(p);
  return p;
}
function placed(position: [number, number, number], rotation: 0 | 90 | 180 | 270): SloydDocument {
  const doc = squareStoolDocument();
  const d: Definition = { id: 'd', boards: doc.boards, instances: [], hardware: [] };
  return migrateDocument({ ...doc, boards: [], definitions: [d], instances: [{ id: 'i1', name: 'Stool', definition: 'd', position, rotation }] });
}

beforeEach(() => setup(squareStoolDocument()));

describe('addApron', () => {
  it('the front apron: one undo entry; selected; undo restores exactly; redo re-applies; agrees with apronPlan', () => {
    const before = s().doc;
    const ids = legs('Front right', 'Front left');
    const p = planOf(before, ids);
    expect(s().addApron(ids, D)).toBeNull();
    expect(s().past.length).toBe(1);
    const after = s().doc;
    expect(aprons()).toHaveLength(1);
    expect(s().selectedIds).toEqual([aprons()[0]!.id]);
    expectClose(bare(aprons()[0]), bare(p.apron));
    expect(apronJoints(after).length).toBeGreaterThanOrEqual(2);
    expect(apronOf(world(), aprons()[0]!)!.seated).toBe(true);
    expect(kindsOf(after)).toEqual([]);
    s().undo();
    expect(s().doc).toEqual(before);
    s().redo();
    expect(s().doc).toEqual(after);
  });

  it('a refusal returns the planner\'s sentence and writes nothing', () => {
    const doc = s().doc;
    const ids = legs('Front right', 'Front left');
    const sentence = apronPlan(doc, ids, { ...D, top: 99 });
    expect(typeof sentence).toBe('string');
    expect(s().addApron(ids, { ...D, top: 99 })).toBe(sentence);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });

  it('a stale leg id does nothing and returns null', () => {
    const doc = s().doc;
    expect(s().addApron([part('Front right').id, 'gone'], D)).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });

  it('inside an assembly (the stool grouped): a sibling of the legs, the world result the same as at the root', () => {
    expect(s().addApron(legs('Front right', 'Front left'), D)).toBeNull();
    const rootWorld = world();
    setup(squareStoolDocument());
    s().selectAll();
    s().groupSelected();
    const path = s().selectedIds[0]!;
    s().openAssembly(path);
    const ids = legs('Front right', 'Front left');
    expect(s().addApron(ids, D)).toBeNull();
    expect(s().past.length).toBe(2);
    expect(s().doc.boards).toEqual([]);
    const a = aprons()[0]!;
    expect(a.id.startsWith(`${path}/`)).toBe(true);
    expect(s().selectedIds).toEqual([a.id]);
    expect(bare(world())).toEqual(bare(rootWorld));
    expect(kindsOf(s().doc)).toEqual([]);
  });

  it('inside an assembly placed away and TURNED: the world apron is the plan\'s, seated, clean', () => {
    setup(placed([3, 0, -2], 90));
    s().openAssembly('i1');
    const ids = legs('Front right', 'Front left');
    const before = s().doc;
    const p = planOf(before, ids);
    expect(s().addApron(ids, D)).toBeNull();
    const a = aprons()[0]!;
    expect(a.id.startsWith('i1/')).toBe(true);
    expectClose(bare(a), bare(p.apron));
    expect(apronOf(world(), a)!.seated).toBe(true);
    expect(kindsOf(s().doc)).toEqual([]);
  });

  it('refused while exploded and mid-gesture: null, nothing changed', () => {
    const doc = s().doc;
    const ids = legs('Front right', 'Front left');
    s().setExplode(0.5);
    expect(s().addApron(ids, D)).toBeNull();
    expect(s().doc).toBe(doc);
    s().setExplode(0);
    s().beginGesture();
    expect(s().addApron(ids, D)).toBeNull();
    s().endGesture();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });

  it('a held tape point on a leg, away from the bore, survives Add (inv 24)', () => {
    const top = snapPointsFor(part('Front right')).reduce((a, b) => (b.at[1] < a.at[1] ? b : a));
    useStore.setState({ tapeAnchor: top, tapeHover: top });
    expect(s().addApron(legs('Front right', 'Front left'), D)).toBeNull();
    expect(s().tapeAnchor).toBe(top);
    expect(s().tapeHover).toBe(top);
  });

  it('a held tape point a new leg bore swallows is dropped (inv 24: judgeHeld after the edit; fu 703, as the stretchers\' test)', () => {
    // A snap point of Front right present now and absent once the plan's leg rows are bored: found as one, not assumed.
    const leg = part('Front right');
    const ids = legs('Front right', 'Front left');
    const goneAt = (top: number) => {
      const p = planOf(s().doc, ids, { ...D, top });
      const e = p.legs.find((x) => x.id === leg.id)!;
      const after = snapPointsFor({ ...leg, holes: e.holes });
      return snapPointsFor(leg).find((q) => !after.some((r) => r.kind === q.kind && r.at.every((v, i) => Math.abs(v - q.at[i]!) <= 1e-9)));
    };
    // At the default top 16 no bore covers a snap point; at top 8 5/8 the upper dowel's leg bore (its axis at 7 7/8) covers the
    // inner face's centre (y ≈ 7.85) without being centred on it, so that point goes.
    expect(goneAt(16)).toBeUndefined();
    const gone = goneAt(8.625);
    expect(gone?.kind).toBe('face-center');
    useStore.setState({ tapeAnchor: gone!, tapeHover: gone! });
    expect(s().addApron(ids, { ...D, top: 8.625 })).toBeNull();
    expect(s().tapeAnchor).toBeNull();
    expect(s().tapeHover).toBeNull();
  });
});

describe('addApron, the tenon branch (apron tenons spec §4.1)', () => {
  const T = STOOL_TENONS;
  const counts = () => Object.fromEntries(world().filter((b) => b.posture === 'upright').map((b) => [b.name, mortisesOf(b).length]));

  it('the front apron: ONE undo entry; the apron the plan\'s (two rect tenons, no holes); each leg gains its mortise (the links\' mates too); seated, clean; undo exact', () => {
    const before = s().doc;
    const ids = legs('Front right', 'Front left');
    const p = apronPlan(before, ids, T);
    if (typeof p === 'string') throw new Error(p);
    expect(s().addApron(ids, T)).toBeNull();
    expect(s().past.length).toBe(1);
    const a = aprons()[0]!;
    expect(s().selectedIds).toEqual([a.id]);
    expectClose(bare(a), bare(p.apron));
    expect(rectTenonsOf(a)).toHaveLength(2);
    expect(a.holes).toEqual([]);
    expect(counts()).toEqual({ 'Front right': 1, 'Front left': 1, 'Back left': 1, 'Back right': 1 });
    // Holes untouched: each stored leg's (each Shape's) list is the same array as before (only the mortises were written).
    for (const sh of s().doc.shapes) expect(sh.holes).toBe(before.shapes.find((x) => x.id === sh.id)!.holes);
    expect(mortiseJoints(flatDocument(s().doc))).toHaveLength(2);
    expect(kindsOf(s().doc)).toEqual([]);
    const after = s().doc;
    s().undo();
    expect(s().doc).toEqual(before);
    s().redo();
    expect(s().doc).toEqual(after);
  });

  it('the back apron after the front reuses the linked mortises: the legs are left as they are (the same objects); four aprons as the fixture', () => {
    expect(s().addApron(legs('Front right', 'Front left'), T)).toBeNull();
    const shapes = s().doc.shapes;
    expect(s().addApron(legs('Back left', 'Back right'), T)).toBeNull();
    expect(s().doc.shapes).toBe(shapes);
    expect(s().addApron(legs('Front right', 'Back right'), T)).toBeNull();
    expect(s().addApron(legs('Front left', 'Back left'), T)).toBeNull();
    expect(s().past.length).toBe(4);
    expect(counts()).toEqual({ 'Front right': 2, 'Front left': 2, 'Back left': 2, 'Back right': 2 });
    expect(mortiseJoints(flatDocument(s().doc))).toHaveLength(8);
    expect(kindsOf(s().doc)).toEqual([]);
    expectClose(bare(world()), bare(worldParts(tenonStoolDocument())));
  });

  it('a NEW mortise touching a dovetail zone: refused by the zone check alone (closed, as a hole), nothing written', () => {
    // Post B dovetailed at its top (zone: length 29.25–30). Top 29.75 puts the mortise's top face (top − 1/2" shoulder) exactly
    // ON the zone's face: mortiseFaults' off-flat is open in-plane (tangent allowed), the zone check is closed.
    const tails: Dovetail = { id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 };
    const post = (id: string, name: string, x: number) =>
      createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, -0.75] });
    setup(migrateDocument({ ...createDocument('Posts'), boards: [post('a', 'Post A', -6), withDovetails(post('b', 'Post B', 6), [tails])] }));
    const o = { ...T, top: 29.75 };
    const p = apronPlan(s().doc, ['a', 'b'], o);
    if (typeof p === 'string') throw new Error(p);
    const doc = s().doc;
    expect(s().addApron(['a', 'b'], o)).toBe(dovetailMoveClear('Post B'));
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
    // Below the touch, it is added.
    expect(s().addApron(['a', 'b'], { ...o, top: 29.5 })).toBeNull();
  });

  it('a refusal returns the planner\'s sentence and writes nothing', () => {
    const doc = s().doc;
    const ids = legs('Front right', 'Front left');
    const sentence = apronPlan(doc, ids, { ...T, offset: 1 / 4 });
    expect(typeof sentence).toBe('string');
    expect(s().addApron(ids, { ...T, offset: 1 / 4 })).toBe(sentence);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });
});

describe('fitApron', () => {
  const two = () => {
    expect(s().addApron(legs('Front right', 'Front left'), D)).toBeNull();
    expect(s().addApron(legs('Back left', 'Back right'), D)).toBeNull();
  };

  it('a fitted apron is a no-op: null, the same document, no undo entry', () => {
    two();
    const doc = s().doc;
    const n = s().past.length;
    for (const a of aprons()) expect(s().fitApron(a.id)).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
  });

  it('fu 719: the re-raked tenoned stool: Fit shortens the front closure\'s tenons in ONE entry and says by how much; undo restores 1/2"', () => {
    s().replaceDocument(tenonStoolDocument());
    const all = ['Front left', 'Front right', 'Back left', 'Back right'].map((n) => part(n).id);
    expect(s().setLean(all, { rake: 10 }, { keepSign: true })).toBeNull();
    for (const n of ['Front right', 'Front left', 'Back left', 'Back right']) s().levelEnds(part(n).id);
    const front = aprons().find((a) => a.name === 'Apron')!;
    const n = s().past.length;
    expect(s().fitApron(front.id)).toEqual({ shortened: 7 / 16 });
    expect(s().past.length).toBe(n + 1);
    const lens = () => aprons().map((a) => [a.name, rectTenonsOf(a).map((t) => t.length)]);
    expect(lens()).toEqual([['Apron', [7 / 16, 7 / 16]], ['Apron (1)', [7 / 16, 7 / 16]], ['Apron (2)', [0.5, 0.5]], ['Apron (3)', [0.5, 0.5]]]);
    // The sides then fit at their own 1/2" (null: nothing shortened), and the piece checks clean.
    expect(s().fitApron(aprons().find((a) => a.name === 'Apron (2)')!.id)).toBeNull();
    expect(aprons().every((a) => apronOf(worldParts(s().doc), a, s().doc.bandTypes, s().doc)!.seated)).toBe(true);
    s().undo();
    s().undo();
    expect(lens().map(([, l]) => l)).toEqual([[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]]);
  });

  it('a stale id and a non-apron do nothing', () => {
    two();
    const doc = s().doc;
    expect(s().fitApron('gone')).toBeNull();
    expect(s().fitApron(part('Front right').id)).toBeNull();
    expect(s().doc).toBe(doc);
  });

  it('after a rake edit on all four legs and Level the ends: ONE entry re-fits, seated, clean; undo/redo exact', () => {
    two();
    const all = ['Front left', 'Front right', 'Back left', 'Back right'].map((n) => part(n).id);
    expect(s().setLean(all, { rake: 10 }, { keepSign: true })).toBeNull();
    expect(s().levelEnds(part('Front right').id)).toBeNull();
    expect(s().levelEnds(part('Front left').id)).toBeNull();
    for (const a of aprons()) expect(apronOf(world(), a)!.seated).toBe(false);
    const before = s().doc;
    const n = s().past.length;
    const front = aprons()[0]!;
    expect(s().fitApron(front.id)).toBeNull();
    expect(s().past.length).toBe(n + 1);
    const after = s().doc;
    for (const a of aprons()) expect(apronOf(world(), a)!.seated).toBe(true);
    expect(kindsOf(after)).toEqual([]);
    expect(s().fitApron(front.id)).toBeNull();
    expect(s().doc).toBe(after);
    s().undo();
    expect(s().doc).toEqual(before);
    s().redo();
    expect(s().doc).toEqual(after);
  });

  it('linked front and back aprons, all four legs raked to 10 and levelled: refused, naming both; nothing written, no entry', () => {
    // The final review's repro: before the refusal this threw `applyWorldEdits: disagreeing edits to shape …`.
    two();
    s().linkBoards(aprons().map((a) => a.id));
    const [front, back] = aprons() as [Board, Board];
    expect(back.shape).toBe(front.shape);
    const all = ['Front left', 'Front right', 'Back left', 'Back right'].map((n) => part(n).id);
    expect(s().setLean(all, { rake: 10 }, { keepSign: true })).toBeNull();
    expect(s().levelEnds(part('Front right').id)).toBeNull();
    expect(s().levelEnds(part('Front left').id)).toBeNull();
    const doc = s().doc;
    const n = s().past.length;
    expect(s().fitApron(front.id)).toBe(apronLinkedDisagree(['Apron', 'Apron (1)']));
    expect(s().fitApron(back.id)).toBe(apronLinkedDisagree(['Apron (1)', 'Apron']));
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
  });

  it('linked front and back aprons whose legs no longer lean: they agree; ONE entry re-fits both through the Shape, seated, 4 joints, no apron fault', () => {
    two();
    s().linkBoards(aprons().map((a) => a.id));
    const all = ['Front left', 'Front right', 'Back left', 'Back right'].map((n) => part(n).id);
    expect(s().setLean(all, null)).toBeNull();
    for (const a of aprons()) expect(apronOf(world(), a)!.seated).toBe(false);
    const n = s().past.length;
    expect(s().fitApron(aprons()[0]!.id)).toBeNull();
    expect(s().past.length).toBe(n + 1);
    for (const a of aprons()) expect(apronOf(world(), a)!.seated).toBe(true);
    expect(aprons()[1]!.shape).toBe(aprons()[0]!.shape);
    // Unleaned, the legs meet the seat (the stool's own geometry); nothing about the aprons is reported.
    expect(kindsOf(s().doc).filter((k) => k.includes('Apron'))).toEqual([]);
    expect(apronJoints(s().doc)).toHaveLength(4);
  });

  it('refused while exploded: null, nothing changed', () => {
    two();
    const doc = s().doc;
    s().setExplode(0.5);
    expect(s().fitApron(aprons()[0]!.id)).toBeNull();
    expect(s().doc).toBe(doc);
  });
});

describe('fitApron, the tenon branch (apron tenons spec §4.3)', () => {
  const T = STOOL_TENONS;
  /** World part `name` moved by `d` (through the write-back). */
  const movedBy = (doc: SloydDocument, name: string, d: [number, number, number]): SloydDocument => {
    const id = worldParts(doc).find((b) => b.name === name)!.id;
    return mapWorld(doc, (w) => w.map((b) => (b.id === id ? { ...b, position: [b.position[0] + d[0], b.position[1] + d[1], b.position[2] + d[2]] as Board['position'] } : b)));
  };

  it('a fitted tenoned apron is a no-op: null, the same document, no undo entry (each of the four)', () => {
    setup(tenonStoolDocument());
    const doc = s().doc;
    for (const a of aprons()) expect(s().fitApron(a.id)).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });

  it('moved 1/2" up: ONE entry moves both mortises in place (ids and depths kept, the links\' mates too), seated, clean; undo/redo exact', () => {
    expect(s().addApron(legs('Front right', 'Front left'), { ...T, top: 14 })).toBeNull();
    setup(movedBy(s().doc, 'Apron', [0, 0.5, 0]));
    const before = s().doc;
    const a = aprons()[0]!;
    expect(apronOf(world(), a, before.bandTypes)!.seated).toBe(false);
    const ms0 = world().filter((b) => b.posture === 'upright').map((b) => mortisesOf(b).map((m) => [m.id, m.depth]));
    expect(s().fitApron(a.id)).toBeNull();
    expect(s().past.length).toBe(1);
    const after = s().doc;
    expect(after).not.toBe(before);
    expect(apronOf(world(), aprons()[0]!, after.bandTypes)!.seated).toBe(true);
    expect(world().filter((b) => b.posture === 'upright').map((b) => mortisesOf(b).map((m) => [m.id, m.depth]))).toEqual(ms0);
    expect(rectTenonsOf(aprons()[0]!)).toEqual(rectTenonsOf(a));
    expect(mortiseJoints(flatDocument(after))).toHaveLength(2);
    expect(kindsOf(after)).toEqual([]);
    // Fitted now: a no-op.
    expect(s().fitApron(a.id)).toBeNull();
    expect(s().doc).toBe(after);
    s().undo();
    expect(s().doc).toEqual(before);
    s().redo();
    expect(s().doc).toEqual(after);
  });

  it('a MOVED mortise touching a dovetail zone: refused by the zone check alone, nothing written; below it, it fits', () => {
    // As addApron's twin: Post B dovetailed at its top (zone 29.25–30). Added at Top 29.5 (clear), the apron moved 1/4" up
    // (Top 29.75) puts the re-fitted mortise's top face exactly ON the zone's face: mortiseFaults' off-flat is open, the zone
    // check closed.
    const tails: Dovetail = { id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 };
    const post = (id: string, name: string, x: number) =>
      createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, -0.75] });
    setup(migrateDocument({ ...createDocument('Posts'), boards: [post('a', 'Post A', -6), withDovetails(post('b', 'Post B', 6), [tails])] }));
    expect(s().addApron(['a', 'b'], { ...T, top: 29.5 })).toBeNull();
    const added = s().doc;
    setup(movedBy(added, 'Apron', [0, 0.25, 0]));
    const doc = s().doc;
    expect(s().fitApron(aprons()[0]!.id)).toBe(dovetailMoveClear('Post B'));
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
    setup(movedBy(added, 'Apron', [0, -0.25, 0]));
    expect(s().fitApron(aprons()[0]!.id)).toBeNull();
    expect(s().past.length).toBe(1);
  });
});

describe('Add apron, Loose tenon (apron loose tenon spec §5.3)', () => {
  it('one undo entry restores the document before', () => {
    setup(linkedTableDocument(false));
    const before = s().doc;
    expect(s().addApron(legs('Front left', 'Front right'), LOOSE_TABLE)).toBeNull();
    expect(s().doc).not.toBe(before);
    s().undo();
    expect(s().doc).toBe(before);
  });
  it('the Domino type lands in the same edit; one undo removes the apron and the type', () => {
    setup(linkedTableDocument(false));
    const before = s().doc;
    expect(s().addApron(legs('Front left', 'Front right'), { ...LOOSE_TABLE, domino: '5x30' as const })).toBeNull();
    expect(s().doc.hardwareTypes.filter((t) => t.domino === '5x30')).toHaveLength(1);
    expect(aprons()).toHaveLength(1);
    s().undo();
    expect(s().doc).toBe(before);
  });
  it('a leg placed twice through a definition (fu 931, copies): one undo entry; the apron lands in the definition', () => {
    setup(placedTwiceTableDocument());
    const before = s().doc;
    expect(s().addApron(legs('Front left', 'Front right'), LOOSE_TABLE)).toBeNull();
    expect(s().doc.definitions[0]!.boards.filter((b) => b.name.startsWith('Apron'))).toHaveLength(1);
    s().undo();
    expect(s().doc).toBe(before);
  });
  it('a refusal writes nothing (legs through a mirrored placement)', () => {
    setup(placedTwiceTableDocument(0, true));
    const before = s().doc;
    const ids = worldParts(s().doc).filter((b) => b.id.startsWith('i2/') && (b.name === 'Front left' || b.name === 'Front right')).map((b) => b.id);
    expect(s().addApron([ids[0]!, ids[1]!], LOOSE_TABLE)).toMatch(/mirrored copy/);
    expect(s().doc).toBe(before);
  });
  it('linked legs (fu 931): one undo entry; the union lands in the Shape', () => {
    setup(quarterTurnedLinkedTableDocument());
    const before = s().doc;
    expect(s().addApron(legs('Front left', 'Front right'), LOOSE_TABLE)).toBeNull();
    expect(mortisesOf(part('Back left'))).toHaveLength(2);
    s().undo();
    expect(s().doc).toBe(before);
  });
  it('the new apron is selected', () => {
    setup(linkedTableDocument(false));
    s().addApron(legs('Front left', 'Front right'), LOOSE_TABLE);
    expect(s().selectedIds).toEqual([aprons()[0]!.id]);
    expect(mortisesOf(aprons()[0]!)).toHaveLength(2);
  });
});

describe('fitApron, a loose apron (apron loose tenon spec §7.4)', () => {
  it('a fitted loose apron makes no undo entry', () => {
    setup(linkedTableDocument(false));
    s().addApron(legs('Front left', 'Front right'), LOOSE_TABLE);
    const before = s().doc;
    const past = s().past.length;
    expect(s().fitApron(aprons()[0]!.id)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(past);
  });
  it('a stale loose apron fits in one undo entry', () => {
    setup(linkedTableDocument(false));
    s().addApron(legs('Front left', 'Front right'), LOOSE_TABLE);
    const d = s().doc;
    useStore.setState({ doc: { ...d, boards: d.boards.map((b) => (b.name === 'Front right' ? { ...b, position: [b.position[0] + 0.5, b.position[1], b.position[2]] as Board['position'] } : b)) } });
    const before = s().doc;
    expect(s().fitApron(aprons()[0]!.id)).toBeNull();
    expect(aprons()[0]!.length).toBe(27.5);
    s().undo();
    expect(s().doc).toBe(before);
  });
});

describe('a linked dowelled apron is judged in the world, not on its stored flags (fu 705)', () => {
  it('linked side aprons, one mirrored back to its own shape: seated; linked front and back: the back is stale', () => {
    // Bounds from the geometry, never from the code under test (inv 23): each apron's world body corners before linking.
    const key = (b: Board) => worldBodyFaces(b).flat().flatMap((f) => f.verts.map((v) => v.map((x) => x.toFixed(6)).join(','))).sort().join(';');
    const seated = () => { const w = worldParts(s().doc); return aprons().map((a) => apronOf(w, a)?.seated); };
    s().replaceDocument(squareStoolDocument());
    expect(s().addApron(legs('Front right', 'Back right'), D)).toBeNull();
    expect(s().addApron(legs('Front left', 'Back left'), D)).toBeNull();
    const before = aprons().map(key);
    s().linkBoards(aprons().map((x) => x.id));
    expect(seated()).toEqual([true, false]);
    s().mirrorLinkedPart(aprons()[1]!.id, true);
    // The premise: mirrored, Apron (1)'s world wood is its own again, though it stores Apron's cuts with its own flag.
    expect(aprons()[1]!.mirrored).toBe(true);
    expect(aprons().map(key)).toEqual(before);
    expect(seated()).toEqual([true, true]);

    s().replaceDocument(squareStoolDocument());
    expect(s().addApron(legs('Front right', 'Front left'), D)).toBeNull();
    expect(s().addApron(legs('Back left', 'Back right'), D)).toBeNull();
    s().linkBoards(aprons().map((x) => x.id));
    expect(seated()).toEqual([true, false]);
  });
});

describe('Add apron\'s overlap note inside a definition placed twice (fu 704)', () => {
  it('the apron lands in the definition; the note names both parts by their paths in the copy the legs were picked in (as Checks does), once', () => {
    // The table's apron: world X -13.5 to 13.5, Y 25 to 28, Z 7.875 to 8.625 (the add's own placement, read in a probe). A flat
    // Stretcher in the definition, X -5 to 5, Y 26 to 26.75, Z 7.5 to 8.5, crosses it on every axis.
    const d0 = placedTwiceTableDocument();
    const stretcher = createBoard({ id: 'st', name: 'Stretcher', posture: 'flat', length: 10, width: 1, thickness: 0.75, position: [-5, 26, 7.5] });
    s().replaceDocument(migrateDocument({ ...d0, definitions: [{ ...d0.definitions[0]!, boards: [...d0.definitions[0]!.boards, stretcher] }] }));
    s().openAssembly('i1');
    const ids = world().filter((b) => b.id.startsWith('i1/') && (b.name === 'Front left' || b.name === 'Front right')).map((b) => b.id);
    expect(s().addApron([ids[0]!, ids[1]!], LOOSE_TABLE)).toBeNull();
    const apron = s().selectedIds[0]!;
    expect(apron.startsWith('i1/')).toBe(true);
    const copy = s().doc.instances.find((j) => j.id === 'i1')!.name;
    expect(apronOverlapNotes(s().doc, apron)).toEqual([apronOverlapNote(`${copy} › Apron`, `${copy} › Stretcher`)]);
  });
});
