import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { flatDocument, migrateDocument, snapPointsFor, worldParts } from '../document/document';
import type { Definition, SloydDocument } from '../document/document';
import { checkDesign, type DesignLimits } from '../document/designCheck';
import { dowelJoints } from '../document/dowelJoints';
import { squareStoolDocument } from '../document/stoolFixture';
import { apronOf, apronPlan, type ApronOptions, type ApronPlan } from '../document/aprons';
import { apronClosureDisagrees } from '../document/apronText';
import type { Board } from '../document/types';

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
    expect(s().fitApron(front.id)).toBe(apronClosureDisagrees(['Apron', 'Apron (1)']));
    expect(s().fitApron(back.id)).toBe(apronClosureDisagrees(['Apron (1)', 'Apron']));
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
