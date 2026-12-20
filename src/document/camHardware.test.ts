import { describe, expect, it, vi } from 'vitest';
import * as camBolt from './camBolt';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import type { Board, Definition, HardwareType, Instance, SloydDocument } from './types';
import { hardwareTotals, hardwareUseText, hardwareUsedBy, newCamType, unmarkedCamNames } from './hardware';
import { CAM_LOCKS_HOLDER, CAM_TYPE_NAME, CAM_TYPE_NOTE } from './camJointText';
import { camPart, CAM, BOLT, hafele } from './camBoltFixtures';
import { sameHardwareType } from './hardwareModel';
import { hardwareWeight } from './weight';
import { buildCutList } from './cutlist';
import { buildPurchase, defaultShop } from './purchase';
import { flatDocument } from './tree';
import { initialHardwareRows, planHardwareTypes, weighsAsHardware } from '../panels/hardwareTypesDraft';

/*
 * Counted cam fittings (fu 600, the user's ruling R1; spec 2026-12-10 §7; schema 54): a marked cam type counts ONE set per drilled
 * fitting of every recognised cam pair, joined or not, every placement, hidden parts too; never stored.
 */

const CAM_T: HardwareType = { id: 'tc', name: 'Cam fittings', packSize: 100, pricePerPack: null, cam: true };
const HINGE: HardwareType = { id: 'th', name: 'Hinge', packSize: 1, pricePerPack: null };
/** A part carrying a whole cam pair of `n` fittings (the fixture's two, or one). */
const camBoard = (id: string, n: 1 | 2 = 2, over: Partial<Board> = {}): Board =>
  camPart({ id, name: id, holes: [{ ...CAM, count: n }, { ...BOLT, count: n }], ...over });
const docOf = (over: Partial<SloydDocument>): SloydDocument => ({ ...createDocument('Cams'), ...over });
const camLine = (doc: SloydDocument) => hardwareTotals(doc).find((t) => t.type.cam === true);
const inst = (id: string, definition: string, x = 0): Instance => ({ id, name: id, definition, position: [x, 0, 0], rotation: 0 });
const def = (id: string, boards: Board[], instances: Instance[] = []): Definition => ({ id, boards, instances, hardware: [] });

describe('schema 54: the HardwareType.cam marker (fu 600)', () => {
  const raw = (list: object[], version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, hardwareTypes: list }));
  const type = (over: object = {}) => ({ id: 't1', name: 'Cam fittings', packSize: 100, pricePerPack: null, ...over });
  it('this build writes 60', () => expect(CURRENT_VERSION).toBe(79));
  it('a 53 build would refuse this file: a v55 file is refused here', () => {
    expect(() => migrateDocument({ version: 80, name: 'x', boards: [] })).toThrow(/newer version/);
  });
  it('keeps `cam: true` on the FIRST marked type only; a later one is kept without it', () => {
    const got = migrateDocument(raw([type({ cam: true }), type({ id: 't2', name: 'More cams', cam: true })])).hardwareTypes;
    expect(got.map((t) => t.cam)).toEqual([true, undefined]);
    expect('cam' in got[1]!).toBe(false);
    expect(got[0]).toEqual({ id: 't1', name: 'Cam fittings', packSize: 100, pricePerPack: null, cam: true });
  });
  it.each([false, 1, 'true', null, {}])('a marker of %j is dropped, the type kept (and does not take the one mark)', (v) => {
    const got = migrateDocument(raw([type({ cam: v }), type({ id: 't2', name: 'Real', cam: true })])).hardwareTypes;
    expect(got).toHaveLength(2);
    expect('cam' in got[0]!).toBe(false);
    expect(got[1]!.cam).toBe(true);
  });
  it('a v53 file loads with no marker anywhere', () => {
    expect(JSON.stringify(migrateDocument(raw([type()], 53)))).not.toContain('"cam"');
  });
  it('the marker sits beside a weight', () => {
    expect(migrateDocument(raw([type({ cam: true, weight: 0.02 })])).hardwareTypes[0]).toMatchObject({ cam: true, weight: 0.02 });
  });
});

describe('the Cam locks line (fu 600, ruling R1)', () => {
  it('one set per drilled fitting: two pairs of two fittings each count 4', () => {
    const doc = docOf({ hardwareTypes: [CAM_T], boards: [camBoard('a'), camBoard('b', 2, { position: [0, 20, 0] })] });
    const line = camLine(doc)!;
    expect(line.total).toBe(4);
    expect(line.uses).toEqual([{ holder: CAM_LOCKS_HOLDER, each: 4, times: 1, fromHoles: 0 }]);
  });

  it('joined or not: a lone part with a cam pair (no partner part anywhere) still counts', () => {
    expect(camLine(docOf({ hardwareTypes: [CAM_T], boards: [camBoard('a', 1)] }))!.total).toBe(1);
  });

  it('a lone cam row or a lone bolt row is no fitting', () => {
    const lone = (r: typeof CAM) => docOf({ hardwareTypes: [CAM_T], boards: [camPart({ id: 'a', holes: [{ ...r }] })] });
    expect(camLine(lone(CAM))).toBeUndefined();
    expect(camLine(lone(BOLT))).toBeUndefined();
    // A bolt whose centre line is past the cam's floor (the window admits a dip, not that): two plain holes, nothing counted.
    expect(camLine(docOf({ hardwareTypes: [CAM_T], boards: [camPart({ id: 'a', holes: [{ ...CAM }, { ...BOLT, inset: 0.1 }] })] }))).toBeUndefined();
  });

  it('every placement counts: a definition placed twice, its part with 2 fittings → 4; an unplaced one → 0', () => {
    const placed = docOf({ hardwareTypes: [CAM_T], instances: [inst('i1', 'd1'), inst('i2', 'd1', 40)], definitions: [def('d1', [camBoard('p')])] });
    expect(camLine(placed)!.total).toBe(4);
    // The oracle: the flat document's parts, one per copy.
    const flat = flatDocument(placed);
    expect(flat.boards.reduce((s, b) => s + camBolt.camPairRows(b).reduce((t, p) => t + p.cam.count, 0), 0)).toBe(4);
    const unplaced = docOf({ hardwareTypes: [CAM_T], definitions: [def('d1', [camBoard('p')])] });
    expect(camLine(unplaced)).toBeUndefined();
  });

  it('nested: an inner definition placed twice inside an outer placed twice counts 4 times', () => {
    const doc = docOf({
      hardwareTypes: [CAM_T], instances: [inst('o1', 'outer'), inst('o2', 'outer', 80)],
      definitions: [def('outer', [], [inst('n1', 'inner'), inst('n2', 'inner', 40)]), def('inner', [camBoard('p', 1)])],
    });
    expect(camLine(doc)!.total).toBe(4);
  });

  it('a Shape\'s rows count once per user', () => {
    const doc = migrateDocument({
      ...createDocument('S'), hardwareTypes: [CAM_T],
      shapes: [{ ...camBoard('x'), id: 's1', hardware: [] }],
      boards: [{ id: 'u1', name: 'U1', shape: 's1', position: [0, 0, 0] }, { id: 'u2', name: 'U2', shape: 's1', position: [0, 30, 0] }],
    } as unknown as SloydDocument);
    expect(doc.shapes).toHaveLength(1);
    expect(camLine(doc)!.total).toBe(4);
  });

  it('the per-part memo keys on the size too: the SAME holes array on a thicker part (the bolt now misses the cam) counts 0', () => {
    const a = camBoard('a');
    expect(camLine(docOf({ hardwareTypes: [CAM_T], boards: [a] }))!.total).toBe(2);
    expect(camLine(docOf({ hardwareTypes: [CAM_T], boards: [{ ...a, thickness: 1.5 }] }))).toBeUndefined();
  });

  it('hidden parts count (inv 43): view state is never read', () => {
    const doc = docOf({ hardwareTypes: [CAM_T], boards: [camBoard('a')] });
    expect(camLine({ ...doc, views: [{ id: 'v', name: 'V', hidden: ['a'] }] } as unknown as SloydDocument)!.total).toBe(2);
  });

  it('typed placements of the same type add to the derived line', () => {
    const doc = docOf({ hardwareTypes: [CAM_T], boards: [camBoard('a', 2, { hardware: [{ type: 'tc', count: 3 }] })] });
    expect(camLine(doc)!.total).toBe(5);
  });

  it('the gate: with no marked type, no part is walked and camPairRows is never called', () => {
    const doc = docOf({ hardwareTypes: [HINGE], boards: [camBoard('a')] });
    const spy = vi.spyOn(camBolt, 'camPairRows');
    expect(hardwareTotals(doc)).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
    hardwareTotals(docOf({ hardwareTypes: [CAM_T], boards: [camBoard('a')] })); // control: a marked type does call it
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('the Hardware list prints the line and Buying buys the packs', () => {
    const doc = docOf({ hardwareTypes: [{ ...CAM_T, pricePerPack: 12 }], boards: [camBoard('a')] });
    const flat = flatDocument(doc);
    const list = buildCutList(flat);
    const totals = hardwareTotals(doc);
    expect(hardwareUseText(camLine(doc)!)).toBe('Cam locks: 2');
    const buy = buildPurchase(flat, list, defaultShop(), totals);
    expect(buy.hardware).not.toBeNull();
    expect(JSON.stringify(buy.hardware)).toContain('Cam fittings');
  });
});

describe('newCamType and the delete gate (fu 600)', () => {
  it('newCamType: `Cam fittings`, pack 100, no price, marked; null once one is marked', () => {
    const doc = createDocument('T');
    expect(newCamType(doc)).toMatchObject({ name: CAM_TYPE_NAME, packSize: 100, pricePerPack: null, cam: true });
    expect(newCamType({ ...doc, hardwareTypes: [CAM_T] })).toBeNull();
    // An unmarked type of the same name: a fresh name through uniqueName.
    const t = newCamType({ ...doc, hardwareTypes: [{ ...HINGE, name: 'Cam fittings' }] })!;
    expect(t.name).not.toBe('Cam fittings');
    expect(t.cam).toBe(true);
  });

  it('in use while any cam pair is stored (joined or not), on a project part, a definition (placed or not) or a Shape', () => {
    expect(hardwareUsedBy(docOf({ hardwareTypes: [CAM_T], boards: [camBoard('a', 1)] }), 'tc')).toBe(1);
    expect(hardwareUsedBy(docOf({ hardwareTypes: [CAM_T], definitions: [def('d1', [camBoard('p')])] }), 'tc')).toBe(1);
    expect(hardwareUsedBy(docOf({ hardwareTypes: [CAM_T], boards: [camPart({ id: 'a', holes: [{ ...CAM }] })] }), 'tc')).toBe(0);
    expect(hardwareUsedBy(docOf({ hardwareTypes: [CAM_T], boards: [] }), 'tc')).toBe(0);
    // An unmarked type gets no +1 from the pairs.
    expect(hardwareUsedBy(docOf({ hardwareTypes: [CAM_T, HINGE], boards: [camBoard('a')] }), 'th')).toBe(0);
  });

  it('the dialog refuses deleting the marked type while a pair is stored', () => {
    const doc = docOf({ hardwareTypes: [CAM_T], boards: [camBoard('a')] });
    const rows = initialHardwareRows(doc.hardwareTypes).map((r) => ({ ...r, deleted: true }));
    const got = planHardwareTypes(rows, doc.hardwareTypes, { usedBy: (id) => hardwareUsedBy(doc, id) });
    expect(got).toEqual({ refused: 'Used by 1 — remove it from them first.' });
  });

  it('sameHardwareType reads the marker; a Save of an untouched marked row keeps it (fromDraft)', () => {
    expect(sameHardwareType(CAM_T, { ...CAM_T })).toBe(true);
    const { cam: _, ...bare } = CAM_T;
    expect(sameHardwareType(CAM_T, bare)).toBe(false);
    const rows = initialHardwareRows([CAM_T]).map((r) => ({ ...r, draft: { ...r.draft, name: 'Cams' } }));
    const got = planHardwareTypes(rows, [CAM_T], { usedBy: () => 0 }) as HardwareType[];
    expect(got).toEqual([{ ...CAM_T, name: 'Cams' }]);
  });

  it('a cam type IS weighed (shows Weight each); the note is the draft words', () => {
    expect(weighsAsHardware(initialHardwareRows([CAM_T])[0]!)).toBe(true);
    expect(CAM_TYPE_NOTE).toBe('Counted from the cam locks');
  });
});

describe('weight (inv 63, fu 600: never a silent undercount)', () => {
  it('a marked type with a weight: fittings × weight', () => {
    const doc = docOf({ hardwareTypes: [{ ...CAM_T, weight: 0.05 }], boards: [camBoard('a')] });
    const w = hardwareWeight(doc);
    expect(w.pounds).toBeCloseTo(0.1, 12);
    expect(w.unweighedHardware).toEqual([]);
  });
  it('a marked type with no weight is named by its own name', () => {
    expect(hardwareWeight(docOf({ hardwareTypes: [{ ...CAM_T, name: 'Cams' }], boards: [camBoard('a')] })).unweighedHardware).toEqual(['Cams']);
  });
  it('cam pairs with NO marked type are named `Cam fittings`', () => {
    const doc = docOf({ hardwareTypes: [], boards: [camBoard('a')] });
    expect(unmarkedCamNames(doc)).toEqual([CAM_TYPE_NAME]);
    expect(hardwareWeight(doc).unweighedHardware).toEqual([CAM_TYPE_NAME]);
  });
  it('no pair, or a pair only in an unplaced definition: nothing named (byte for byte as before)', () => {
    expect(unmarkedCamNames(docOf({ boards: [createBoard({ id: 'a' })] }))).toEqual([]);
    expect(unmarkedCamNames(docOf({ definitions: [def('d1', [camBoard('p')])] }))).toEqual([]);
    expect(hardwareWeight(docOf({ boards: [createBoard({ id: 'a' })] }))).toEqual({ pounds: 0, unweighed: [], unweighedHardware: [] });
  });
  it('a marked type: the unmarked name is never added', () => {
    expect(unmarkedCamNames(docOf({ hardwareTypes: [{ ...CAM_T, weight: 0.05 }], boards: [camBoard('a')] }))).toEqual([]);
  });
});

describe('the Cam locks line on touching and dipping pairs (fu 599 pins)', () => {
  it.each([['dipping 3/4"', 0.75], ['touching 19 mm', 19 / 25.4]] as const)('%s: two fittings count 2 sets', (_n, t) => {
    const doc = docOf({ hardwareTypes: [CAM_T], boards: [{ ...hafele(t), id: 'a', name: 'a' }] });
    expect(camLine(doc)!.total).toBe(2);
  });
});
