import { describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import { useStore } from '../store/store';
import { visibleBoards } from '../store/visibility';
import type { BiscuitSlot, Board, Definition, HardwareType, SloydDocument } from './types';
import { biscuitSpec } from './biscuitModel';
import { biscuitFrame } from './biscuitFixtures';
import { hardwareTotals, hardwareUsedBy } from './hardware';
import * as splines from './splines';
import * as tree from './tree';

/*
 * Butt biscuits Task 5 (spec §7; inv 55): a marked type's `Biscuit joints` line counts that size's pairs of BOTH kinds, every copy
 * and hidden part included; `hardwareUsedBy` (BI-R17) holds the type while any biscuit slot of its size is stored, face slots too.
 * The carcase: an upright side (turned 90) under a flat top, the side's top END slot against the top's UNDERSIDE slot (the joint
 * test's fixture, `biscuits.faceJoints.test.ts`), chiral along the chord (2" from the back).
 */

const T = 0.75;
const TWENTY: HardwareType = { id: 'b20', name: '#20 biscuit', packSize: 100, pricePerPack: 15, biscuit: '20' };
const TEN: HardwareType = { id: 'b10', name: '#10 biscuit', packSize: 100, pricePerPack: 12, biscuit: '10' };
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Carcase'), boards, hardwareTypes: [TWENTY, TEN], ...over });

const SP = biscuitSpec('20');
const centre = (T - SP.short) / 2;
const base = { long: SP.long, short: SP.short, depth: SP.depth, biscuit: '20' as const, station: 2, inset: centre };
const endSlot = (id: string): BiscuitSlot => ({ id, face: 'length', from: 'max', along: 'width', alongFrom: 'min', station: base.station, long: base.long,
  acrossFrom: 'min', inset: base.inset, short: base.short, depth: base.depth, biscuit: base.biscuit });
const underSlot = (id: string, acrossFrom: 'min' | 'max'): BiscuitSlot => ({ id, face: 'thickness', from: 'min', along: 'width', alongFrom: 'max',
  station: base.station, long: base.long, acrossFrom, inset: base.inset, short: base.short, depth: base.depth, biscuit: base.biscuit });
const side = (id: string, name: string, x: number) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, 0, 0], biscuitSlots: [endSlot('e')] });
/** Two sides under a top: two #20 face pairs. */
const carcase = (): Board[] => [side('L', 'Left', 0), side('R', 'Right', 36 - T),
  createBoard({ id: 'T', name: 'Top', length: 36, width: 11.25, thickness: T, position: [0, 30, 0], biscuitSlots: [underSlot('ul', 'min'), underSlot('ur', 'max')] })];
const bare = (b: Board): Board => { const { biscuitSlots: _s, ...rest } = b; return rest as Board; };
const totalOf = (doc: SloydDocument, id: string) => hardwareTotals(doc).find((t) => t.type.id === id)?.total ?? 0;

describe('face biscuits counted (spec §7; inv 55)', () => {
  it('a face-only carcase: the #20 line is its two face pairs; the #10 type counts nothing', () => {
    const t = hardwareTotals(docOf(carcase()));
    expect(t).toHaveLength(1);
    expect(t[0]!.type.id).toBe('b20');
    expect(t[0]!.uses).toEqual([{ holder: 'Biscuit joints', each: 2, times: 1, fromHoles: 0 }]);
  });

  it('miter pairs plus face pairs of that size: a #20 frame (4) beside the carcase (2) is 6, on ONE line', () => {
    const frame = biscuitFrame('20').map((b) => ({ ...b, position: [b.position[0] + 100, b.position[1], b.position[2]] as [number, number, number] }));
    const t = hardwareTotals(docOf([...frame, ...carcase()]));
    expect(t).toHaveLength(1);
    expect(t[0]!.uses).toEqual([{ holder: 'Biscuit joints', each: 6, times: 1, fromHoles: 0 }]);
    // And of another size: a #10 frame beside the #20 carcase splits by size, one line per type.
    const ten = biscuitFrame('10').map((b) => ({ ...b, position: [b.position[0] + 100, b.position[1], b.position[2]] as [number, number, number] }));
    const d = docOf([...ten, ...carcase()]);
    expect([totalOf(d, 'b20'), totalOf(d, 'b10')]).toEqual([2, 4]);
  });

  it('hidden parts count (inv 43): the top hidden through the store leaves the total at 2', () => {
    // Hidden-ness is store view state (inv 43), never in the document: hide through the ONE writer, then read the store's document.
    useStore.setState({ hiddenIds: [] });
    useStore.getState().replaceDocument(docOf(carcase()));
    useStore.getState().setHidden('T', true);
    const s = useStore.getState();
    expect(s.hiddenIds).toEqual(['T']);
    expect(visibleBoards(tree.worldParts(s.doc), s.hiddenIds).map((b) => b.id)).not.toContain('T');   // really hidden from the viewport
    expect(totalOf(s.doc, 'b20')).toBe(2);
  });

  it('Review Focus 1: the carcase as a definition placed plain and MIRRORED: 2 per copy, 4', () => {
    const d: Definition = { id: 'd', boards: carcase(), instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) =>
      ({ id, name: id, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true } : {}) });
    const doc = migrateDocument({ ...createDocument('Two'), hardwareTypes: [TWENTY], definitions: [d], instances: [inst('i', 0, false), inst('m', 50, true)] });
    expect(totalOf(doc, 'b20')).toBe(4);
    // An L (one side, the top's one slot over it): the mirrored copy pairs only through both flags' flips. 1 per copy.
    const [L, , Top] = carcase();
    const l: Definition = { id: 'd', boards: [L!, { ...Top!, biscuitSlots: [Top!.biscuitSlots![0]!] }], instances: [], hardware: [] };
    const ldoc = migrateDocument({ ...createDocument('L'), hardwareTypes: [TWENTY], definitions: [l], instances: [inst('i', 0, false), inst('m', 50, true)] });
    expect(totalOf(ldoc, 'b20')).toBe(2);
  });

  it('the gate: with no marked type, a face-only carcase never builds the flat document or calls biscuitJoints', () => {
    const flat = vi.spyOn(tree, 'flatDocument');
    const joints = vi.spyOn(splines, 'biscuitJoints');
    const plain: HardwareType = { id: 'h', name: 'Hinge', packSize: 1, pricePerPack: null };
    const doc = docOf(carcase(), { hardwareTypes: [plain] });
    hardwareTotals(doc);
    hardwareUsedBy(doc, 'h');
    expect(flat).not.toHaveBeenCalled();
    expect(joints).not.toHaveBeenCalled();
    hardwareTotals(docOf(carcase()));   // control: the spies are live
    expect(joints).toHaveBeenCalled();
    flat.mockRestore(); joints.mockRestore();
  });

  it('BI-R17: a face slot alone holds its type from delete, on a project part, an unplaced definition\'s part and a Shape', () => {
    const [L, R, Top] = carcase();
    const apart = { ...L!, position: [200, 0, 0] as [number, number, number] };
    expect(totalOf(docOf([apart, bare(R!), bare(Top!)]), 'b20')).toBe(0);   // joined nothing
    expect(hardwareUsedBy(docOf([apart, bare(R!), bare(Top!)]), 'b20')).toBe(1);
    expect(hardwareUsedBy(docOf([apart]), 'b10')).toBe(0);   // only its own size
    expect(hardwareUsedBy(docOf([bare(L!)]), 'b20')).toBe(0);   // none stored: free
    const unplaced: Definition = { id: 'd', boards: [L!], instances: [], hardware: [] };
    expect(hardwareUsedBy(docOf([bare(R!)], { definitions: [unplaced] }), 'b20')).toBe(1);
    const { id: _id, name: _n, position: _p, rotation: _r, ...shared } = L!;
    const shaped = docOf([{ id: 'L', name: 'Left', position: L!.position, rotation: L!.rotation, shape: 's' } as unknown as Board],
      { shapes: [{ id: 's', ...shared } as unknown as SloydDocument['shapes'][number]] });
    expect(hardwareUsedBy(shaped, 'b20')).toBe(1);
  });
});
