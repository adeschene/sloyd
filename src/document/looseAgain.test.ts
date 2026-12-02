import { describe, expect, it } from 'vitest';
import type { Board, Mortise, SloydDocument } from './types';
import { createBoard, createDocument, flatDocument } from './document';
import { plainDoorFrame, plumbTable, thickRail } from './looseTenonFixtures';
import { IMPERIAL } from '../units/length';
import { applyLooseTenons, looseTenonPlan, type LooseFields, type LoosePlan } from './looseTenonPlan';
import { looseLockedMortises, looseTenonJoints } from './looseTenons';
import { applyRemoveLoose, looseAgainPlan, looseJointsInSelection, removeLoosePlan } from './looseAgain';
import { buttJoints } from './biscuits';
import { mortiseAcrossPlace, mortisesOf, withMortises } from './mortises';
import { linkByRole } from './roleLinks';
import { worldParts } from './tree';
import { LOOSE_AGAIN_KEPT, LOOSE_AGAIN_NOTHING, LOOSE_REMOVE_NOTHING, looseAgainLinked, looseAgainShared, looseTooThinRows } from './looseTenonText';

/*
 * Loose tenon again Task 3 (fu 901; spec §4): re-plan the selection's loose-tenoned joints. Thickness Auto KEEPS the old; Width,
 * Count and Depth Auto re-derive; a skipped joint keeps its old mortises (the fixed point); refusals before any planning.
 */
const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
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

  it('a table whose leg corners the corner rule shortened: Again twice leaves the same depths', () => {
    // `plumbTable(true)`: centred aprons, so each leg's two mortises meet square and the corner rule shortens them (final review M1:
    // the carcase had no corner, so it could not test this).
    const doc = tenon({ ...createDocument('Table'), boards: plumbTable(true) });
    const depths = (d: SloydDocument) => worldParts(d).map((b) => mortisesOf(b).map((m) => m.depth).sort());
    const legs = worldParts(doc).filter((b) => b.posture === 'upright');
    const fresh = Math.max(...worldParts(doc).filter((b) => b.posture !== 'upright').flatMap((b) => mortisesOf(b).map((m) => m.depth as number)));
    expect(legs.flatMap((b) => mortisesOf(b)).some((m) => (m.depth as number) < fresh - 1e-9)).toBe(true);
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
    expect(looseAgainPlan(doc, ALL(doc), AUTO)).toBe(looseAgainShared('Bottom rail', 'Middle rail', 'Left stile'));
    expect(looseAgainShared('Bottom rail', 'Middle rail', 'Left stile')).toBe('Bottom rail and Middle rail both meet the same mortise in Left stile. Remove it, then loose-tenon again.');
  });

  it('a Shape user outside the selection refuses; with every user selected the users stay in agreement', () => {
    const doc0 = tenon(plainDoorFrame());
    const doc = linkByRole(doc0, new Map((doc0.boards as Board[]).filter((b) => b.name.includes('stile')).map((b) => [b.id, 'stile'])));
    const stiles = worldParts(doc).filter((b) => b.name.includes('stile'));
    expect(stiles.every((b) => b.shape !== undefined)).toBe(true);
    const some = ALL(doc).filter((id) => id !== stiles[1]!.id);
    const r = looseAgainPlan(doc, some, AUTO);
    expect(r).toBe(looseAgainLinked(stiles[0]!.name, stiles[1]!.name));
    expect(r).toBe(`${stiles[0]!.name} is linked to ${stiles[1]!.name}, which isn't selected — select it too.`);
    const after = applyLooseTenons(doc, again(doc));
    // The stiles' mortises are stored ONCE, on their Shape (inv 45): two of them, both re-planned, every pair recognised.
    expect(after.shapes).toHaveLength(1);
    expect(mortisesOf(after.shapes[0] as unknown as Board)).toHaveLength(2);
    expect(pairs(after)).toBe(4);
  });
});

/*
 * Loose tenon again Task 4 (fu 901; spec §5): Remove loose tenons. The recognised pairs touching the selection (both halves) and,
 * when the finder does not refuse, the contact candidates on the selected parts; a joint counted once.
 */
describe('removeLoosePlan and looseJointsInSelection (fu 901, spec §5)', () => {
  const remove = (doc: SloydDocument, ids = ALL(doc)) => ok(removeLoosePlan(doc, ids));
  const idOf = (doc: SloydDocument, name: string) => byName(doc, name).id;

  it('the whole door frame: 8 mortises from 4 joints; no part keeps a `mortises` key; one count for the panel', () => {
    const doc = tenon(plainDoorFrame());
    const p = remove(doc);
    expect([p.mortises, p.joints]).toEqual([8, 4]);
    const after = applyRemoveLoose(doc, p);
    for (const b of worldParts(after)) expect('mortises' in b).toBe(false);
    expect(looseJointsInSelection(doc, ALL(doc))).toBe(4);
  });

  it('one rail selected: its two pairs go, the stiles\' halves too', () => {
    const doc = tenon(plainDoorFrame());
    const ids = [idOf(doc, 'Bottom rail')];
    const p = remove(doc, ids);
    expect([p.mortises, p.joints]).toEqual([4, 2]);
    const after = applyRemoveLoose(doc, p);
    expect(mortisesOf(byName(after, 'Bottom rail'))).toEqual([]);
    expect(mortisesOf(byName(after, 'Left stile'))).toHaveLength(1);
    expect(pairs(after)).toBe(2);
    expect(looseJointsInSelection(doc, ids)).toBe(2);
  });

  it('a leaning stile in the selection (the finder refuses): the recognised pairs are still removed', () => {
    const doc0 = tenon(plainDoorFrame());
    const doc: SloydDocument = { ...doc0, boards: (doc0.boards as Board[]).map((b) => (b.name === 'Left stile' ? { ...b, lean: { x: 0.05, z: 0, face: 'width' as const } } : b)) };
    expect(typeof buttJoints(flatDocument(doc), ALL(doc))).toBe('string');
    const after = applyRemoveLoose(doc, remove(doc));
    expect(mortisesOf(byName(after, 'Right stile'))).toEqual([]);
    expect(mortisesOf(byName(after, 'Top rail')).length).toBeLessThan(2);
  });

  it('a lone half (its partner removed by hand) in a contact is removed', () => {
    const doc0 = tenon(plainDoorFrame());
    const doc: SloydDocument = { ...doc0, boards: (doc0.boards as Board[]).map((b) => (b.name === 'Bottom rail' ? withMortises(b, []) : b)) };
    const p = remove(doc);
    expect(p.mortises).toBe(6);
    const after = applyRemoveLoose(doc, p);
    for (const b of worldParts(after)) expect(mortisesOf(b)).toEqual([]);
  });

  it('the accepted limit (C7): a rail moved 3" along its stiles takes its own halves; the stiles\' stranded halves stay, unlocked', () => {
    const doc0 = tenon(plainDoorFrame());
    const doc: SloydDocument = { ...doc0, boards: (doc0.boards as Board[]).map((b) => (b.name === 'Bottom rail' ? { ...b, position: [b.position[0], b.position[1] + 3, b.position[2]] as Board['position'] } : b)) };
    const after = applyRemoveLoose(doc, remove(doc));
    expect(mortisesOf(byName(after, 'Bottom rail'))).toEqual([]);
    expect(mortisesOf(byName(after, 'Left stile'))).toHaveLength(1);
    expect(looseLockedMortises(after, idOf(after, 'Left stile')).size).toBe(0);
  });

  it('nothing loose: LOOSE_REMOVE_NOTHING and a zero count; a far part with its own mortise is untouched', () => {
    expect(removeLoosePlan(plainDoorFrame(), ALL(plainDoorFrame()))).toBe(LOOSE_REMOVE_NOTHING);
    expect(looseJointsInSelection(plainDoorFrame(), ALL(plainDoorFrame()))).toBe(0);
  });

  it('a Shape user outside the selection refuses; the panel count still shows the joints', () => {
    const doc0 = tenon(plainDoorFrame());
    const doc = linkByRole(doc0, new Map((doc0.boards as Board[]).filter((b) => b.name.includes('stile')).map((b) => [b.id, 'stile'])));
    const stiles = worldParts(doc).filter((b) => b.name.includes('stile'));
    const some = ALL(doc).filter((id) => id !== stiles[1]!.id);
    expect(removeLoosePlan(doc, some)).toBe(looseAgainLinked(stiles[0]!.name, stiles[1]!.name));
    expect(looseJointsInSelection(doc, some)).toBeGreaterThan(0);
  });
});

describe('Loose tenon again keeps a joint\'s rows (fu 902, spec §4 C4)', () => {
  const rail = (t: number) => ({ ...createDocument('Doubled'), boards: thickRail({ t }) });
  const placesOn = (p: LoosePlan, id: string) => {
    const b = p.parts.get(id)!;
    return [...new Set(mortisesOf(b).map((m) => mortiseAcrossPlace(b, m)))].sort((x, y) => x - y);
  };

  it('a doubled joint, Rows Auto: two rows again, 3/8" kept, at 7/16"', () => {
    const doc = tenon(rail(1.5));
    const p = again(doc);
    expect(p.doubled).toBe(1);
    expect(placesOn(p, 'AF')).toEqual([7 / 16, 17 / 16]);
  });

  it('typed Rows 1: one centred row, the kept 3/8"', () => {
    const doc = tenon(rail(1.5));
    const p = again(doc, { rows: 1 });
    expect(p.doubled).toBe(0);
    expect(placesOn(p, 'AF')).toEqual([0.75]);
    for (const m of mortisesOf(p.parts.get('AF')!)) expect(m.short).toBe(3 / 8);
  });

  it('a single row on thick stock stays single on Rows Auto (kept, not re-decided)', () => {
    const doc = tenon(rail(1.5), { rows: 1 });
    const p = again(doc);
    expect(p.doubled).toBe(0);
    expect(placesOn(p, 'AF')).toEqual([0.75]);
  });

  it('a kept 2 that no longer fits (a typed 9/16" on 1 1/2") skips and keeps the old mortises', () => {
    // c in [9/32 + 1/8, (1 1/2 − 9/16 − 1/8)/2] = [13/32, 13/32]: no 1/16" step. need: c = ceil(6.5)/16 = 7/16, 7/8 + 9/16 + 1/8 = 1 9/16.
    const doc = tenon(rail(1.5));
    const p = again(doc, { thickness: 9 / 16 });
    expect(p.joints).toBe(0);
    expect(p.skipped.map((s) => s.reason)).toEqual([looseTooThinRows(9 / 16, 25 / 16, IMPERIAL) + LOOSE_AGAIN_KEPT]);
  });
});

/* Round-ended mortises Task 6 (spec §7, C5): Again keeps each joint's ends, whatever the panel's Ends says. */
describe('Again keeps the ends (fu 898, C5)', () => {
  const ends = (doc: SloydDocument) => worldParts(doc).flatMap((b) => mortisesOf(b).map((m) => m.ends ?? 'square'));
  it('a round joint re-planned with the panel at Square stays round', () => {
    const doc = tenon(plainDoorFrame(), { ends: 'round' });
    const after = applyLooseTenons(doc, again(doc, { ends: null }));
    expect(new Set(ends(after))).toEqual(new Set(['round']));
    expect(pairs(after)).toBe(4);
  });
  it('a square joint re-planned with the panel at Round stays square', () => {
    const doc = tenon(plainDoorFrame());
    const after = applyLooseTenons(doc, again(doc, { ends: 'round' }));
    expect(new Set(ends(after))).toEqual(new Set(['square']));
  });
});
