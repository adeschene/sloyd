import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument, worldParts } from '../document/document';
import type { SloydDocument } from '../document/types';
import { documentToDesign } from '../document/refineDesign';
import { slidingJointsOf } from '../document/slidingJoints';
import { slidingDovetailPlan } from '../document/slidingDovetails';
import { slidingThroughJoints } from '../document/slidingDovetailText';
import { plainForRefine } from './refine';
import { claimFingerSets, firstBrokenSet } from './joints/fingerClaim';
import { applyJoints } from './joints/recipes';
import { findSites } from './joints/sites';

/** Two sides and two shelves; the upper shelf slides into both sides, the lower one butts them. */
function caseDoc(): SloydDocument {
  let n = 0;
  const side = (id: string, x: number, rotation: 90 | 270) => createBoard({ id, name: id, length: 24, width: 10, posture: 'upright', rotation, position: [x, 0, 0] });
  const doc = migrateDocument({ ...createDocument('Case'), boards: [side('Left', 0, 90), side('Right', 20.75, 270),
    createBoard({ id: 'Upper', name: 'Upper', length: 20, width: 10, position: [0.75, 16, 0] }),
    createBoard({ id: 'Lower', name: 'Lower', length: 20, width: 10, position: [0.75, 4, 0] })] });
  const p = slidingDovetailPlan(doc, ['Left', 'Right', 'Upper'], { angle: 14, depth: null, stop: null }, () => `m${(n += 1)}`);
  if (typeof p === 'string') throw new Error(p);
  return p.doc;
}
const part = (doc: SloydDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;

describe('Refine and sliding dovetails (spec S7)', () => {
  it('a project cut only by them is not joined: it comes to Refine as it is, and only the plain shelf is described', () => {
    const doc = caseDoc();
    expect(plainForRefine(doc)).toEqual({ plain: doc, joints: null });
    const d = documentToDesign(doc, { distinct: 40, placed: 80 });
    if ('refused' in d) throw new Error(d.refused.message);
    expect(d.design.parts.map((p) => p.name)).toEqual(['Lower']);
  });
  it('a dado elsewhere in the project is read back, and the sockets stay', () => {
    const doc = caseDoc();
    const flat = flatDocument(doc);
    const sites = findSites(flat).filter((s) => flat.boards[s.enter]!.name === 'Lower');
    expect(sites).toHaveLength(2);
    const joined = applyJoints(flat, sites, sites.map((s) => ({ site: s.id, joint: 'dado' as const, depth: 0.25 })));
    const jd = migrateDocument({ ...doc, boards: joined.doc.boards });
    expect(part(jd, 'Left').cuts).toHaveLength(2);
    const base = plainForRefine(jd);
    if ('refused' in base) throw new Error(base.refused.message);
    expect(base.joints).toHaveLength(2);
    expect(part(base.plain, 'Lower').length).toBeCloseTo(20, 9);
    expect(part(base.plain, 'Left').cuts.map((c) => c.undercut !== undefined)).toEqual([true]);
    expect(slidingJointsOf(worldParts(base.plain))).toHaveLength(2);
  });
  it('a read-back that resized a socketed part is refused by name', () => {
    const flat = flatDocument(caseDoc());
    const { claimed } = claimFingerSets(flat);
    expect([...claimed.values()].map((c) => c.length)).toEqual([1, 1]);
    expect(firstBrokenSet(flat.boards, flat.boards, claimed)).toBeNull();
    for (const d of ['length', 'width', 'thickness'] as const) {
      expect(firstBrokenSet(flat.boards, flat.boards.map((b) => (b.name === 'Right' ? { ...b, [d]: b[d] - 0.25 } : b)), claimed)).toBe('Right');
    }
    expect(firstBrokenSet(flat.boards, flat.boards.map((b) => (b.name === 'Upper' ? { ...b, length: 1 } : b)), claimed)).toBeNull();
    expect(slidingThroughJoints('Right')).toMatch(/sliding dovetail.*Right/);
  });
});
