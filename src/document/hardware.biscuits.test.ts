import { describe, expect, it, vi } from 'vitest';
import { createDocument, migrateDocument } from './document';
import { useStore } from '../store/store';
import { visibleBoards } from '../store/visibility';
import type { Board, Definition, HardwareType, SloydDocument } from './types';
import { biscuitFrame } from './biscuitFixtures';
import { hardwareTotals, hardwareUsedBy, hardwareUseText } from './hardware';
import { buildCutList } from './cutlist';
import { buildPurchase, defaultShop } from './purchase';
import { flatDocument } from './tree';
import * as splines from './splines';
import * as tree from './tree';

// Biscuits spec §7 (Task 6): a marked hardware type counts ONE biscuit per joint pair, read now off the flat document (inv 55).

const TEN: HardwareType = { id: 'b10', name: '#10 biscuit', packSize: 100, pricePerPack: 12, biscuit: '10' };
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, hardwareTypes: [TEN], ...over });
const line = { holder: 'Biscuit joints', each: 4, times: 1, fromHoles: 0 };

describe('biscuits counted from the joints (spec §7; inv 55)', () => {
  it('the frame with a #10 type: total 4, the line `Biscuit joints: 4`', () => {
    const t = hardwareTotals(docOf(biscuitFrame('10')))[0]!;
    expect(t.total).toBe(4);
    expect(t.uses).toEqual([line]);
    expect(hardwareUseText(t)).toBe('Biscuit joints: 4');
  });

  it('typed placements of the same type sum with the derived count, the derived line after the stored ones', () => {
    const boards = biscuitFrame('10');
    boards[0] = { ...boards[0]!, hardware: [{ type: 'b10', count: 3 }] };
    const t = hardwareTotals(docOf(boards))[0]!;
    expect(t.total).toBe(7);
    expect(t.uses).toEqual([{ holder: 'Left', each: 3, times: 1, fromHoles: 0 }, line]);
  });

  it('a #20 type counts nothing for #10 slots (its size only), and no line is made for zero', () => {
    expect(hardwareTotals(docOf(biscuitFrame('10'), { hardwareTypes: [{ ...TEN, biscuit: '20' }] }))).toEqual([]);
  });

  it('Review Focus 3: the frame as a definition placed three times: 12, and Buying follows (1 pack of 100, price x 1)', () => {
    const d: Definition = { id: 'd', boards: biscuitFrame('10'), instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Three'), hardwareTypes: [TEN], definitions: [d],
      instances: [0, 1, 2].map((i) => ({ id: `i${i}`, name: `Frame ${i}`, definition: 'd', position: [i * 20, 0, 0] as [number, number, number], rotation: 0 as const })) });
    const totals = hardwareTotals(doc);
    expect(totals[0]!.total).toBe(12);
    expect(totals[0]!.uses).toEqual([{ ...line, each: 12 }]);
    const flat = flatDocument(doc);
    const p = buildPurchase(flat, buildCutList(flat), defaultShop(), totals);
    expect(p.hardware).not.toBeNull();
    expect(p.hardware!.lines).toHaveLength(1);
    expect(p.hardware!.lines[0]).toMatch(/^#10 biscuit: 12, buy 1 pack of 100 · /);
    expect(p.hardware!.cost).toBe(12);
  });

  it('hidden parts count (inv 43): a rail hidden through the store leaves the total unchanged', () => {
    // Hidden-ness is store view state (inv 43), never in the document: hide through the ONE writer, then read the store's document.
    useStore.setState({ hiddenIds: [] });
    useStore.getState().replaceDocument(docOf(biscuitFrame('10')));
    useStore.getState().setHidden('T', true);
    const s = useStore.getState();
    expect(s.hiddenIds).toEqual(['T']);
    expect(visibleBoards(tree.worldParts(s.doc), s.hiddenIds).map((b) => b.id)).not.toContain('T');   // really hidden from the viewport
    expect(hardwareTotals(s.doc)[0]!.total).toBe(4);
  });

  it('the count is per PAIR, not per slot: a joint with two pairs of #10 counts two, the slots eight', () => {
    // Four joints, one pair each, eight slots: the total is the pairs (4), never the slots (8).
    const doc = docOf(biscuitFrame('10'));
    const slots = flatDocument(doc).boards.reduce((n, b) => n + (b.miterSlots?.length ?? 0), 0);
    const pairs = splines.biscuitJoints(flatDocument(doc)).reduce((n, j) => n + j.pairs.length, 0);
    expect([slots, pairs]).toEqual([8, 4]);
    expect(hardwareTotals(doc)[0]!.total).toBe(pairs);
  });

  it('hardwareUsedBy: 1 while joints exist; 0 once every slot is gone', () => {
    expect(hardwareUsedBy(docOf(biscuitFrame('10')), 'b10')).toBe(1);
    const bare = biscuitFrame('10').map((b) => { const { miterSlots: _m, ...rest } = b; return rest as Board; });
    expect(hardwareUsedBy(docOf(bare), 'b10')).toBe(0);
    expect(hardwareTotals(docOf(bare))).toEqual([]);
    const typed = biscuitFrame('10'); typed[0] = { ...typed[0]!, hardware: [{ type: 'b10', count: 2 }] };
    expect(hardwareUsedBy(docOf(typed), 'b10')).toBe(2);   // one holder + the joints
  });

  it('ruling R17: a separated pair still uses the type (the gate is the slots): Left and Top moved apart count 0 but are used by 1', () => {
    const [L, , T] = biscuitFrame('10');
    const apart = { ...T!, position: [T!.position[0] + 50, T!.position[1], T!.position[2]] as [number, number, number] };
    const together = docOf([L!, T!]);
    expect(hardwareTotals(together)[0]!.total).toBe(1);
    const separated = docOf([L!, apart]);
    expect(splines.biscuitJoints(flatDocument(separated))).toEqual([]);
    expect(hardwareTotals(separated)).toEqual([]);   // the count is still the joined pairs
    expect(hardwareUsedBy(separated, 'b10')).toBe(1);
    // One slot left anywhere keeps it: on a lone part, on an UNPLACED definition's part, on a Shape (slots are shared there).
    expect(hardwareUsedBy(docOf([L!]), 'b10')).toBe(1);
    const bare = (b: Board) => { const { miterSlots: _m, ...rest } = b; return rest as Board; };
    const unplaced: Definition = { id: 'd', boards: [L!], instances: [], hardware: [] };
    expect(hardwareUsedBy(docOf([bare(T!)], { definitions: [unplaced] }), 'b10')).toBe(1);
    const { id: _id, name: _n, position: _p, rotation: _r, ...shared } = L!;
    const shaped = docOf([{ id: 'L', name: 'Left', position: L!.position, rotation: L!.rotation, shape: 's' } as unknown as Board],
      { shapes: [{ id: 's', ...shared } as unknown as SloydDocument['shapes'][number]] });
    expect(hardwareUsedBy(shaped, 'b10')).toBe(1);
    // A slot of another size does not hold it; with none left it is free.
    expect(hardwareUsedBy(docOf(biscuitFrame('20')), 'b10')).toBe(0);
    expect(hardwareUsedBy(docOf([bare(L!), bare(apart)]), 'b10')).toBe(0);
  });

  it('memoised per document object', () => {
    const doc = docOf(biscuitFrame('10'));
    expect(hardwareTotals(doc)).toBe(hardwareTotals(doc));
  });

  it('the gate: with no marked type, neither flatDocument nor biscuitJoints is ever called', () => {
    const flat = vi.spyOn(tree, 'flatDocument');
    const joints = vi.spyOn(splines, 'biscuitJoints');
    const doc = docOf(biscuitFrame('10'), { hardwareTypes: [{ ...TEN, biscuit: undefined } as unknown as HardwareType].map(({ biscuit: _b, ...t }) => t as HardwareType) });
    hardwareTotals(doc);
    hardwareUsedBy(doc, 'b10');
    expect(flat).not.toHaveBeenCalled();
    expect(joints).not.toHaveBeenCalled();
    hardwareTotals(docOf(biscuitFrame('10')));   // control: the spies are live, a marked type does call them
    expect(joints).toHaveBeenCalled();
    flat.mockRestore(); joints.mockRestore();
  });

  it('a biscuit-free document\'s totals are exactly as before', () => {
    const doc = docOf([{ ...biscuitFrame('10')[0]!, miterSlots: undefined, hardware: [{ type: 'h', count: 2 }] }], { hardwareTypes: [{ id: 'h', name: 'Hinge', packSize: 1, pricePerPack: null }] });
    expect(hardwareTotals(doc)).toStrictEqual([{ type: doc.hardwareTypes[0], total: 2, uses: [{ holder: 'Left', each: 2, times: 1, fromHoles: 0 }] }]);
  });
});
