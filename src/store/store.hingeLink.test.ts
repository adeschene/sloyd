import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument, worldParts } from '../document/document';
import type { Board, HardwareType, SloydDocument } from '../document/document';
import { defaultHingeCup } from '../document/holes';

/*
 * R2 (fu 665, spec §6): the Hinge cup link. `addHoleRows`' optional link writes the row, its `HardwareUse` (count 1 per hole,
 * `row` the row's id) and any new Hinge type in ONE edit (one undo entry); a link to a type that is not there writes nothing.
 */
const s = () => useStore.getState();
const door = (id: string, x: number): Board => ({ id, name: id, length: 24, width: 15, thickness: 0.75,
  position: [x, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [],
  curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] });
const HINGE: HardwareType = { id: 'h-hinge', name: 'Hinge', packSize: 1, pricePerPack: 2 };
const base = (types: HardwareType[] = []): SloydDocument => ({ ...createDocument('Doors'), hardwareTypes: types, boards: [door('a', 0), door('b', 30)] });
const at = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const cup = () => defaultHingeCup(at('a'));

beforeEach(() => s().replaceDocument(base()));

describe('addHoleRows with a hinge link (fu 665)', () => {
  it('no link: the row alone, as before', () => {
    expect(s().addHoleRows('a', [cup()])).toBeNull();
    expect(at('a').holes).toHaveLength(1);
    expect(at('a').hardware).toEqual([]);
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('a link to an existing type: the row and its link (count 1 per hole) in ONE undo entry; undo takes both', () => {
    s().replaceDocument(base([HINGE]));
    const before = s().doc;
    const past = s().past.length;
    expect(s().addHoleRows('a', [cup()], { type: 'h-hinge' })).toBeNull();
    const row = at('a').holes[0]!;
    expect(at('a').hardware).toEqual([{ type: 'h-hinge', count: 1, row: row.id }]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('a new Hinge type: made from the preset (name made unique, pack 1, no price) with the row and link, in ONE undo entry', () => {
    s().replaceDocument(base([{ ...HINGE, id: 'h-old' }]));
    const past = s().past.length;
    expect(s().addHoleRows('a', [cup()], { type: 'h-new', create: true })).toBeNull();
    expect(s().past.length).toBe(past + 1);
    expect(s().doc.hardwareTypes).toEqual([{ ...HINGE, id: 'h-old' }, { id: 'h-new', name: 'Hinge (1)', packSize: 1, pricePerPack: null }]);
    expect(at('a').hardware).toEqual([{ type: 'h-new', count: 1, row: at('a').holes[0]!.id }]);
  });

  it('refusals write nothing: a type not in the project; a new type whose id is taken', () => {
    s().replaceDocument(base([HINGE]));
    const before = s().doc;
    expect(s().addHoleRows('a', [cup()], { type: 'h-gone' })).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().addHoleRows('a', [cup()], { type: 'h-hinge', create: true })).toBeNull();
    expect(s().doc).toBe(before);
  });

  it('on a Shape user the row and its link land on the Shape: every user has both', () => {
    s().replaceDocument(base([HINGE]));
    s().linkBoards(['a', 'b']);
    expect(s().doc.shapes).toHaveLength(1);
    expect(s().addHoleRows('a', [cup()], { type: 'h-hinge' })).toBeNull();
    const row = s().doc.shapes[0]!.holes[0]!;
    expect(s().doc.shapes[0]!.hardware).toEqual([{ type: 'h-hinge', count: 1, row: row.id }]);
    expect(worldParts(s().doc).map((b) => b.hardware)).toEqual([[{ type: 'h-hinge', count: 1, row: row.id }], [{ type: 'h-hinge', count: 1, row: row.id }]]);
  });
});
