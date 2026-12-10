import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument, flatDocument } from './document';
import { designToDocument, parseDesign } from './generated';
import { SHAKER_TABLE_JSON } from './shakerTableFixture';
import { buildPurchase, defaultShop } from './purchase';
import { hardwareTotals, hardwareUseText } from './hardware';
import type { FlatDocument, HoleRow } from './types';
import { camPart } from './camBoltFixtures';

/** Hardware spec §4: a project with no hardware gives exactly today's cut list and Buying, with or without the new parameter
 *  and with hardware TYPES defined but never used (types are not entries). */
const shaker = (): FlatDocument => flatDocument(designToDocument(parseDesign(SHAKER_TABLE_JSON)!, { centre: false }).doc);
const sheets = (): FlatDocument => flatDocument({
  ...createDocument('S'),
  boards: [
    createBoard({ id: 'a', name: 'Side', material: 'plywood', length: 30, width: 23.25, thickness: 0.75 }),
    createBoard({ id: 'b', name: 'Rail', material: 'pine', length: 34.5, width: 3.5, thickness: 0.75 }),
  ],
});
const TYPES = [{ id: 'h1', name: 'Hinge', packSize: 1, pricePerPack: 2 }];

describe('a hardware-free document: the cut list and Buying are unchanged', () => {
  it.each([['shaker table', shaker], ['sheet goods', sheets]] as const)('%s', (_n, make) => {
    const d = make();
    const withTypes: FlatDocument = { ...d, hardwareTypes: TYPES };
    const shop = defaultShop();
    expect(buildCutList(withTypes)).toEqual(buildCutList(d));
    const list = buildCutList(d);
    const three = buildPurchase(d, list, shop);
    expect(buildPurchase(d, list, shop, [])).toEqual(three);
    expect(buildPurchase(withTypes, buildCutList(withTypes), shop, [])).toEqual(three);
    expect(three.hardware).toBeNull();
  });
});

describe('a link-free holed part: totals and where-used text are as before (hardware-from-holes spec §4.1; literal expected, inv 23)', () => {
  const holes: HoleRow[] = [{ id: 'r1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 1, count: 8, pitch: 1, acrossFrom: 'min', inset: 1 }];
  const doc = {
    ...createDocument('H'),
    hardwareTypes: [{ id: 'h3', name: 'Screw', packSize: 100, pricePerPack: null }],
    boards: [createBoard({ id: 'a', name: 'Side', length: 30, width: 10, thickness: 0.75, holes, hardware: [{ type: 'h3', count: 4 }] })],
  };
  it('count 4 on an 8-hole row is 4, not 32', () => {
    const t = hardwareTotals(doc)[0]!;
    expect(t.total).toBe(4);
    expect(hardwareUseText(t)).toBe('Side: 4');
    expect(JSON.stringify(t.uses)).toBe('[{"holder":"Side","each":4,"times":1,"fromHoles":0}]');
  });
});

describe('cam pairs with no marked cam type (fu 600): no Cam locks line, Buying unchanged (the gate builds nothing)', () => {
  it('a part carrying a whole cam pair, with and without an unmarked type defined', () => {
    const d = { ...createDocument('C'), boards: [camPart({ id: 'a', name: 'Side' })] };
    const withTypes = { ...d, hardwareTypes: TYPES };
    expect(hardwareTotals(d)).toEqual([]);
    expect(hardwareTotals(withTypes)).toEqual([]);
    const flat = flatDocument(d);
    const list = buildCutList(flat);
    expect(buildCutList(flatDocument(withTypes))).toEqual(list);
    expect(buildPurchase(flat, list, defaultShop(), hardwareTotals(withTypes)).hardware).toBeNull();
  });
});
