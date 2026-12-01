import { describe, expect, it } from 'vitest';
import type { Board, Mortise, SloydDocument } from './types';
import { createBoard, createDocument, flatDocument } from './document';
import { looseCarcase, plainDoorFrame } from './looseTenonFixtures';
import { applyLooseTenons, looseTenonPlan, type LooseFields, type LoosePlan } from './looseTenonPlan';
import { looseTenonJoints } from './looseTenons';
import { looseAgainPlan } from './looseAgain';
import { mortisesOf } from './mortises';
import { linkByRole } from './roleLinks';
import { worldParts } from './tree';
import { LOOSE_AGAIN_KEPT, LOOSE_AGAIN_NOTHING, looseAgainLinked, looseAgainShared } from './looseTenonText';

/*
 * Loose tenon again Task 3 (fu 901; spec §4): re-plan the selection's loose-tenoned joints. Thickness Auto KEEPS the old; Width,
 * Count and Depth Auto re-derive; a skipped joint keeps its old mortises (the fixed point); refusals before any planning.
 */
const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null };
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(`refused: ${p}`); return p; };
const tenon = (doc: SloydDocument, f: Partial<LooseFields> = {}) => applyLooseTenons(doc, ok(looseTenonPlan(doc, ALL(doc), { ...AUTO, ...f })));
const again = (doc: SloydDocument, f: Partial<LooseFields> = {}, ids = ALL(doc)): LoosePlan => ok(looseAgainPlan(doc, ids, { ...AUTO, ...f }));
const byName = (doc: SloydDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
/** A part's mortises without ids, sorted by station: what Again must reproduce. */
const shape = (ms: readonly Mortise[]) => ms.map(({ id: _id, ...m }) => m).sort((a, b) => a.station - b.station || a.inset - b.inset);
const pairs = (doc: SloydDocument) => looseTenonJoints(flatDocument(doc)).reduce((n, j) => n + j.pairs.length, 0);

describe('looseAgainPlan (fu 901, spec §4)', () => {
  it('an untouched door frame: every new mortise equals its old one but the id (Again is idempotent)', () => {
    const doc = tenon(plainDoorFrame());
    const p = again(doc);
    expect([p.joints, p.skipped]).toEqual([4, []]);
    const after = applyLooseTenons(doc, p);
    for (const b of worldParts(doc)) expect(shape(mortisesOf(byName(after, b.name)))).toEqual(shape(mortisesOf(b)));
    expect(pairs(after)).toBe(4);
  });

  it('a rail made 1" wider: the row re-centred on the new contact, the old thickness kept, every pair recognised', () => {
    const doc0 = tenon(plainDoorFrame(), { thickness: 5 / 16 });
    const doc: SloydDocument = { ...doc0, boards: (doc0.boards as Board[]).map((b) => (b.name === 'Bottom rail' ? { ...b, width: b.width + 1 } : b)) };
    // The rail grows from its width-min edge, so its old mortises (and the stiles') sit 1/2" off its new centre.
    for (const m of mortisesOf(byName(doc, 'Bottom rail'))) expect(m.station).toBeCloseTo(1.25, 9);
    const after = applyLooseTenons(doc, again(doc));
    expect(pairs(after)).toBe(4);
    const rail = byName(after, 'Bottom rail');
    for (const m of mortisesOf(rail)) {
      expect(Math.min(m.long, m.short)).toBe(5 / 16);
      expect(m.station).toBeCloseTo(rail.width / 2, 9);
    }
  });

  it('a carcase whose corners the corner rule shortened: Again twice leaves the same depths', () => {
    const doc = tenon({ ...createDocument('Case'), boards: looseCarcase({ divider: true }) });
    const depths = (d: SloydDocument) => worldParts(d).map((b) => mortisesOf(b).map((m) => m.depth).sort());
    const once = applyLooseTenons(doc, again(doc));
    const twice = applyLooseTenons(once, again(once));
    expect(depths(once)).toEqual(depths(doc));
    expect(depths(twice)).toEqual(depths(once));
  });

  it('a joint the re-plan must skip keeps its old mortises byte for byte and is named; the others are re-planned', () => {
    const doc0 = tenon(plainDoorFrame());
    // The bottom-left joint's two halves made 9/16" thick by hand: the kept thickness leaves under two 1/8" walls in 3/4" stock.
    const flat0 = flatDocument(doc0);
    const lj = looseTenonJoints(flat0).find((j) => [j.a, j.b].some((i) => flat0.boards[i]!.name === 'Bottom rail') && [j.a, j.b].some((i) => flat0.boards[i]!.name === 'Left stile'))!;
    const fat = new Map([[flat0.boards[lj.a]!.id, lj.pairs[0]!.ma], [flat0.boards[lj.b]!.id, lj.pairs[0]!.mb]]);
    const doc: SloydDocument = { ...doc0, boards: (doc0.boards as Board[]).map((b) => (fat.has(b.id)
      ? { ...b, mortises: mortisesOf(b).map((m) => (m.id === fat.get(b.id) ? { ...m, short: m.short === 0.25 ? 9 / 16 : m.short, long: m.long === 0.25 ? 9 / 16 : m.long, inset: 0.375 } : m)) }
      : b)) };
    const p = again(doc);
    expect(p.joints).toBe(3);
    expect(p.skipped).toHaveLength(1);
    expect([p.skipped[0]!.a, p.skipped[0]!.b].sort()).toEqual(['Bottom rail', 'Left stile']);
    expect(p.skipped[0]!.reason.endsWith(LOOSE_AGAIN_KEPT)).toBe(true);
    const after = applyLooseTenons(doc, p);
    for (const [id, mid] of fat) {
      const was = mortisesOf(worldParts(doc).find((b) => b.id === id)!).find((m) => m.id === mid)!;
      expect(mortisesOf(worldParts(after).find((b) => b.id === id)!).find((m) => m.id === mid)).toEqual(was);
    }
  });

  it('nothing loose in the selection refuses; an unrelated part elsewhere is untouched', () => {
    expect(looseAgainPlan(plainDoorFrame(), ALL(plainDoorFrame()), AUTO)).toBe(LOOSE_AGAIN_NOTHING);
    const doc0 = tenon(plainDoorFrame());
    const far = createBoard({ id: 'far', name: 'Far', length: 10, width: 4, thickness: 0.75, position: [100, 0, 0],
      mortises: [{ id: 'fm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 2, long: 2, short: 0.25, depth: 0.5 }] });
    const doc: SloydDocument = { ...doc0, boards: [...doc0.boards, far] };
    const after = applyLooseTenons(doc, again(doc));
    expect(after.boards.find((b) => b.id === 'far')).toEqual(far);
  });

  it('one old stile mortise spanning two rails\' contacts refuses the whole action', () => {
    const plain = plainDoorFrame();
    const rb = plain.boards.find((b) => b.name === 'Bottom rail') as Board;
    const above = { ...rb, id: 'rail-m', name: 'Middle rail', position: [rb.position[0], rb.position[1] + rb.width, rb.position[2]] as Board['position'] };
    const seam = rb.position[1] + rb.width;
    const boards = [...(plain.boards as Board[]).map((b) => (b.name === 'Left stile'
      ? { ...b, mortises: [{ id: 'span', face: 'width' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: seam, acrossFrom: 'min' as const, inset: 0.375, long: 2, short: 0.25, depth: 1 }] }
      : b)), above];
    const doc: SloydDocument = { ...plain, boards };
    expect(looseAgainPlan(doc, ALL(doc), AUTO)).toBe(looseAgainShared('Left stile', 'Bottom rail', 'Middle rail'));
  });

  it('a Shape user outside the selection refuses; with every user selected the users stay in agreement', () => {
    const doc0 = tenon(plainDoorFrame());
    const doc = linkByRole(doc0, new Map((doc0.boards as Board[]).filter((b) => b.name.includes('stile')).map((b) => [b.id, 'stile'])));
    const stiles = worldParts(doc).filter((b) => b.name.includes('stile'));
    expect(stiles.every((b) => b.shape !== undefined)).toBe(true);
    const some = ALL(doc).filter((id) => id !== stiles[1]!.id);
    const r = looseAgainPlan(doc, some, AUTO);
    expect(r).toBe(looseAgainLinked(stiles[0]!.name, stiles[1]!.name));
    const after = applyLooseTenons(doc, again(doc));
    // The stiles' mortises are stored ONCE, on their Shape (inv 45): two of them, both re-planned, every pair recognised.
    expect(after.shapes).toHaveLength(1);
    expect(mortisesOf(after.shapes[0] as unknown as Board)).toHaveLength(2);
    expect(pairs(after)).toBe(4);
  });
});
