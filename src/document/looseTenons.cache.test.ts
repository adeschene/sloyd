import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { createDocument } from './document';
import { flatDocument, worldParts } from './tree';
import { insertItems } from './treeOps';
import { looseCarcase } from './looseTenonFixtures';
import { linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { LOOSE_TABLE } from './apronLooseFixture';
import { apronPlan } from './aprons';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { looseJointsOf, looseLockedMortises, looseTenonHalves, looseTenonJoints } from './looseTenons';
import { selectionWeight } from './weight';

/*
 * fu 910: `looseJointsOf`, the loose joints recognised once per STORED document object, read by the per-frame readers (the
 * Viewport's halves, Properties' locked mortises and selection weight). A hit must be that document's own joints: a new document
 * (every edit makes one) is recognised afresh, and every reader agrees with the uncached recogniser.
 */
const FIELDS: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null };

function joined(doc: SloydDocument): SloydDocument {
  const p = looseTenonPlan(doc, worldParts(doc).map((b) => b.id), FIELDS);
  if (typeof p === 'string') throw new Error(p);
  return applyLooseTenons(doc, p);
}
/** The carcase with a divider, loose-tenoned at Auto; the divider in walnut, so its fills weigh (a one-material document has none). */
const carcase = () => joined({ ...createDocument('Carcase'), boards: looseCarcase({ divider: true }).map((b) => (b.id === 'D' ? { ...b, material: 'walnut' } : b)) });
/** `doc` with stored part `id` moved `dx` along x: a new document object, as an edit makes. */
const moved = (doc: SloydDocument, id: string, dx: number): SloydDocument =>
  ({ ...doc, boards: (doc.boards as Board[]).map((b) => (b.id === id ? { ...b, position: [b.position[0] + dx, b.position[1], b.position[2]] as Board['position'] } : b)) });

/** A linked-leg table (one Shape: a TREE document) with four rails, loose-tenoned at Auto. */
function linkedTable(): SloydDocument {
  const base = linkedTableDocument(false);
  const pairs = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']] as const;
  const rails: Board[] = pairs.map(([a, b], i) => {
    const p = apronPlan(base, pairNamed(base, a, b), LOOSE_TABLE);
    if (typeof p === 'string') throw new Error(p);
    const x: Board = { ...p.apron, name: `Rail ${i}` };
    delete (x as Partial<Board>).mortises;
    return x;
  });
  return joined(insertItems(linkedTableDocument(true), null, { boards: rails }));
}

describe('looseJointsOf (fu 910)', () => {
  it('is the recogniser on the document\'s flatten, and one array per document object', () => {
    const doc = carcase();
    const got = looseJointsOf(doc);
    expect(got.length).toBe(6);
    expect(got).toEqual(looseTenonJoints(flatDocument(doc)));
    expect(looseJointsOf(doc)).toBe(got);
  });

  it('a TREE document (linked legs): indexed into its own flatten, as every reader flattens it', () => {
    const doc = linkedTable();
    expect(doc.shapes.length).toBe(1);
    const got = looseJointsOf(doc);
    expect(got.length).toBe(8);
    expect(got).toEqual(looseTenonJoints(flatDocument(doc)));
  });

  it('a new document is recognised afresh: a moved side breaks its pairs, and every reader sees it', () => {
    const doc = carcase();
    const before = looseJointsOf(doc);
    const lockedBefore = looseLockedMortises(doc, 'L');
    expect(lockedBefore.size).toBeGreaterThan(0);
    const after = moved(doc, 'L', -1);
    const got = looseJointsOf(after);
    expect(got).toEqual(looseTenonJoints(flatDocument(after)));
    expect(got.length).toBeLessThan(before.length);
    expect(looseLockedMortises(after, 'L').size).toBe(0);
    // The old document still reads its own joints.
    expect(looseJointsOf(doc)).toBe(before);
    expect(looseLockedMortises(doc, 'L')).toEqual(lockedBefore);
  });

  it('the readers agree with the uncached recogniser: the halves and the selection weight', () => {
    const doc = carcase();
    const flat = flatDocument(doc);
    expect(looseTenonHalves(flat, looseJointsOf(doc))).toEqual(looseTenonHalves(flat));
    const ids = new Set(['D', 'B']);
    const cached = selectionWeight(flat, ids, looseJointsOf(doc));
    expect(cached).toEqual(selectionWeight(flat, ids));
    // Precondition: the divider's fills weigh, so a wrong joints list would show.
    expect(cached).not.toEqual(selectionWeight(flat, ids, []));
  });
});
