import { describe, expect, it } from 'vitest';
import type { Board, Definition, Mortise, SloydDocument } from './types';
import { createDocument, migrateDocument } from './document';
import { looseCarcase, plainDoorFrame } from './looseTenonFixtures';
import { applyLooseTenons, looseTenonPlan, type LooseFields, type LoosePlan } from './looseTenonPlan';
import { looseTenonJoints, looseTenonOf } from './looseTenons';
import { looseAgainPlan } from './looseAgain';
import { mortisesOf } from './mortises';
import { linksToShapes } from './linksToShapes';
import { flatDocument, worldParts } from './tree';
import { LOOSE_AGAIN_KEPT } from './looseTenonText';

/*
 * A picked loose-tenon material (fu 900, spec §5): the planner writes `material` on BOTH halves of every pair it plans, never a key
 * when the pick is `Same as the part`; Again keeps a joint's stored material unless the panel picks one.
 */
const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(`refused: ${p}`); return p; };
const tenon = (doc: SloydDocument, f: Partial<LooseFields> = {}) => applyLooseTenons(doc, ok(looseTenonPlan(doc, ALL(doc), { ...AUTO, ...f })));
const again = (doc: SloydDocument, f: Partial<LooseFields> = {}): LoosePlan => ok(looseAgainPlan(doc, ALL(doc), { ...AUTO, ...f }));
const allMortises = (doc: SloydDocument): Mortise[] => flatDocument(doc).boards.flatMap((b) => mortisesOf(b));
/** Every recognised pair's tenon material, over the world (flat) parts. */
const tenonMaterials = (doc: SloydDocument): string[] => {
  const flat = flatDocument(doc);
  return looseTenonJoints(flat).flatMap((j) => j.pairs.map((_, k) => looseTenonOf(flat, j, k).material));
};
/** `doc` with world part `name`'s mortises patched (root parts only). */
const patchPart = (doc: SloydDocument, name: string, f: (m: Mortise) => Mortise): SloydDocument =>
  ({ ...doc, boards: (doc.boards as Board[]).map((b) => (b.name === name ? { ...b, mortises: mortisesOf(b).map(f) } : b)) });

describe('Loose tenon the joints with a picked material (fu 900)', () => {
  it('a pick writes material on both halves of every pair', () => {
    const doc = tenon(plainDoorFrame(), { material: 'maple' });
    const ms = allMortises(doc);
    expect(ms).toHaveLength(8);
    expect(ms.every((m) => m.material === 'maple')).toBe(true);
    expect(tenonMaterials(doc)).toEqual(['maple', 'maple', 'maple', 'maple']);
  });
  it('no pick writes no material key', () => {
    const ms = allMortises(tenon(plainDoorFrame()));
    expect(ms).toHaveLength(8);
    expect(ms.some((m) => 'material' in m)).toBe(false);
  });
  it('a Domino plan with a pick writes both domino and material', () => {
    const ms = allMortises(tenon(plainDoorFrame(), { domino: '5x30', material: 'maple' }));
    expect(ms.length).toBeGreaterThan(0);
    expect(ms.every((m) => m.domino === '5x30' && m.material === 'maple')).toBe(true);
  });
  it("a mirrored instance's tenons read the same material as the plain one's (Review Focus 2)", () => {
    const d: Definition = { id: 'd', boards: looseCarcase(), instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) => ({ id, name: `Case ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true as const } : {}) });
    const doc0: SloydDocument = { ...createDocument('Plan'), boards: [], definitions: [d], instances: [inst('i1', 100, true), inst('i2', 0, false)] };
    const doc = tenon(doc0, { material: 'maple' });
    const mats = tenonMaterials(doc);
    expect(mats).toHaveLength(16);   // 8 joints, two tenons each
    expect(mats.every((m) => m === 'maple')).toBe(true);
  });
  it("linked rails (a Shape): every user's tenons read the pick (Review Focus 2)", () => {
    const base = plainDoorFrame();
    const doc0 = migrateDocument(linksToShapes(base, new Map([[base.boards[2]!, 'X'], [base.boards[3]!, 'X']])));
    expect(doc0.shapes).toHaveLength(1);
    const doc = tenon(doc0, { material: 'maple' });
    expect(mortisesOf(doc.shapes[0]!).every((m) => m.material === 'maple')).toBe(true);
    expect(tenonMaterials(doc)).toEqual(['maple', 'maple', 'maple', 'maple']);
  });
});

describe('Loose tenon again keeps or replaces the material (fu 900, spec §5, C7)', () => {
  it('Same as the part keeps a stored maple', () => {
    const doc = tenon(plainDoorFrame(), { material: 'maple' });
    const after = applyLooseTenons(doc, again(doc));
    expect(allMortises(after).every((m) => m.material === 'maple')).toBe(true);
  });
  it('a pick replaces it', () => {
    const doc = tenon(plainDoorFrame(), { material: 'maple' });
    const after = applyLooseTenons(doc, again(doc, { material: 'ash' }));
    expect(allMortises(after).every((m) => m.material === 'ash')).toBe(true);
  });
  it('a joint whose halves disagree (hand-edited) re-plans with none; the others keep maple', () => {
    const doc = patchPart(tenon(plainDoorFrame(), { material: 'maple' }), 'Left stile', (m) => ({ ...m, material: 'ash' }));
    const after = applyLooseTenons(doc, again(doc));
    const flat = flatDocument(after);
    const left = flat.boards.find((b) => b.name === 'Left stile')!;
    expect(mortisesOf(left).some((m) => 'material' in m)).toBe(false);
    expect(mortisesOf(flat.boards.find((b) => b.name === 'Right stile')!).every((m) => m.material === 'maple')).toBe(true);
    expect(tenonMaterials(after).sort()).toEqual(['maple', 'maple', 'pine', 'pine']);
  });
  it('a kept (skipped) joint keeps its old material untouched', () => {
    const doc0 = tenon(plainDoorFrame(), { material: 'maple' });
    // The bottom-left joint's halves made 9/16" thick by hand (looseAgain.test.ts' fixture): the re-plan skips it and keeps them.
    const flat0 = flatDocument(doc0);
    const lj = looseTenonJoints(flat0).find((j) => [j.a, j.b].some((i) => flat0.boards[i]!.name === 'Bottom rail') && [j.a, j.b].some((i) => flat0.boards[i]!.name === 'Left stile'))!;
    const fat = new Map([[flat0.boards[lj.a]!.id, lj.pairs[0]!.ma], [flat0.boards[lj.b]!.id, lj.pairs[0]!.mb]]);
    const doc: SloydDocument = { ...doc0, boards: (doc0.boards as Board[]).map((b) => (fat.has(b.id)
      ? { ...b, mortises: mortisesOf(b).map((m) => (m.id === fat.get(b.id) ? { ...m, short: m.short === 0.25 ? 9 / 16 : m.short, long: m.long === 0.25 ? 9 / 16 : m.long, inset: 0.375 } : m)) }
      : b)) };
    const p = again(doc, { material: 'ash' });
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0]!.reason.endsWith(LOOSE_AGAIN_KEPT)).toBe(true);
    const after = applyLooseTenons(doc, p);
    for (const [id, mid] of fat) expect(mortisesOf(worldParts(after).find((b) => b.id === id)!).find((m) => m.id === mid)!.material).toBe('maple');
    expect(tenonMaterials(after).sort()).toEqual(['ash', 'ash', 'ash', 'maple']);
  });
  it('linked rails whose joints would re-plan with different materials: Again plans the union (fu 941) and keeps what the Shape cannot hold twice', () => {
    const base = plainDoorFrame();
    const doc0 = migrateDocument(linksToShapes(base, new Map([[base.boards[2]!, 'X'], [base.boards[3]!, 'X']])));
    const tenoned = tenon(doc0, { material: 'maple' });
    // The left stile's bottom half re-marked ash: the bottom-left joint re-plans with none, the top-left keeps maple; both write the
    // one Shape's min-end mortise, so the two placements disagree only in material.
    const doc = patchPart(tenoned, 'Left stile', (m) => (m.station < 10 ? { ...m, material: 'ash' } : m));
    const r = looseAgainPlan(doc, ALL(doc), AUTO);
    if (typeof r === 'string') throw new Error(r);
    expect({ joints: r.joints, kept: r.skipped.map((x) => `${x.a} – ${x.b}: ${x.reason}`) }).toMatchInlineSnapshot(`
      {
        "joints": 2,
        "kept": [
          "Bottom rail – Left stile: its mortise in Bottom rail also serves Top rail – Left stile, which is kept — its old loose tenons are kept",
          "Top rail – Left stile: would meet the Bottom rail – Left stile joint's mortise — its old loose tenons are kept",
        ],
      }
    `);
    const after = applyLooseTenons(doc, r);
    expect(after.shapes).toHaveLength(1);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(4);
  });
});
