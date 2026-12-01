import { describe, expect, it, vi } from 'vitest';
import { createDocument, migrateDocument } from './document';
import { useStore } from '../store/store';
import { visibleBoards } from '../store/visibility';
import type { Board, Definition, HardwareType, Mortise, SloydDocument } from './types';
import { dominoDoorFrame, doorFrame } from './looseTenonFixtures';
import { hardwareTotals, hardwareUsedBy, hardwareUseText } from './hardware';
import { flatDocument } from './tree';
import { DOMINO_JOINTS_HOLDER } from './looseTenonText';
import * as looseTenons from './looseTenons';
import * as tree from './tree';

// Dominos Task 4 (fu 899, Dominos spec §7; inv 55 widened): a marked type counts ONE Domino per recognised Domino pair, read now
// off the flat document (every copy, hidden parts too), gated and memoised; `hardwareUsedBy` holds it while any mortise of its size
// is stored.

const D530: HardwareType = { id: 'd530', name: 'Dominos 5 × 30', packSize: 100, pricePerPack: null, domino: '5x30' };
const docOf = (boards: readonly Board[], over: Partial<SloydDocument> = {}): SloydDocument =>
  ({ ...createDocument('Frame'), boards: boards as Board[], hardwareTypes: [D530], ...over });
const frame = (marked?: readonly string[]) => dominoDoorFrame('5x30', marked).boards as Board[];
const without = (boards: readonly Board[], id: string) =>
  boards.map((b) => ({ ...b, mortises: (b.mortises ?? []).filter((m) => m.id !== id) }));

describe('Dominos counted from the joints (spec §7; inv 55)', () => {
  it('a marked 5x30 type and the frame cut for 4 Dominos, ONE half-marked pair: 3, one line `Domino joints: 3`', () => {
    // sl-t ↔ rt-0 has only the stile's half marked: a shop-made loose tenon (C4), never counted.
    const marked = ['sl-b', 'rb-0', 'sr-b', 'rb-1', 'sr-t', 'rt-1', 'sl-t'];
    const t = hardwareTotals(docOf(frame(marked)))[0]!;
    expect(t.total).toBe(3);
    expect(t.uses).toEqual([{ holder: 'Domino joints', each: 3, times: 1, fromHoles: 0 }]);
    expect(DOMINO_JOINTS_HOLDER).toBe('Domino joints');
    expect(hardwareUseText(t)).toBe('Domino joints: 3');
  });

  it('every pair marked: 4 (per PAIR, never per mortise: 8 mortises)', () => {
    const doc = docOf(frame());
    expect(flatDocument(doc).boards.reduce((n, b) => n + (b.mortises?.length ?? 0), 0)).toBe(8);
    expect(hardwareTotals(doc)[0]!.total).toBe(4);
  });

  it('a type marked with another size counts nothing for 5x30 pairs, and no line is made for zero', () => {
    expect(hardwareTotals(docOf(frame(), { hardwareTypes: [{ ...D530, domino: '6x40' }] }))).toEqual([]);
  });

  it('typed placements of the same type sum with the derived count, the derived line after the stored ones', () => {
    const boards = frame();
    boards[0] = { ...boards[0]!, hardware: [{ type: 'd530', count: 2 }] };
    const t = hardwareTotals(docOf(boards))[0]!;
    expect(t.total).toBe(6);
    expect(t.uses).toEqual([{ holder: 'Left stile', each: 2, times: 1, fromHoles: 0 }, { holder: 'Domino joints', each: 4, times: 1, fromHoles: 0 }]);
  });

  it('the frame as a Definition placed twice: 8 (every copy)', () => {
    const d: Definition = { id: 'd', boards: frame(), instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Two'), hardwareTypes: [D530], definitions: [d],
      instances: [0, 1].map((i) => ({ id: `i${i}`, name: `Frame ${i}`, definition: 'd', position: [i * 30, 0, 0] as [number, number, number], rotation: 0 as const })) });
    const totals = hardwareTotals(doc);
    expect(totals[0]!.total).toBe(8);
    expect(totals[0]!.uses).toEqual([{ holder: 'Domino joints', each: 8, times: 1, fromHoles: 0 }]);
  });

  it('a Definition placed once plain and once MIRRORED: 8, and every pair of both copies is a 5x30 by dominoOf', () => {
    const d: Definition = { id: 'd', boards: frame(), instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Mirror'), hardwareTypes: [D530], definitions: [d], instances: [
      { id: 'i0', name: 'Plain', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i1', name: 'Mirrored', definition: 'd', position: [40, 0, 0], rotation: 0, mirrored: true },
    ] } as unknown as SloydDocument);
    const flat = flatDocument(doc);
    const joints = looseTenons.looseTenonJoints(flat);
    const sizes = joints.flatMap((j) => j.pairs.map((_, k) => [flat.boards[j.a]!.id.split('/')[0], looseTenons.dominoOf(flat, j, k)]));
    expect(sizes.filter(([c]) => c === 'i0').map(([, z]) => z)).toEqual(['5x30', '5x30', '5x30', '5x30']);
    expect(sizes.filter(([c]) => c === 'i1').map(([, z]) => z)).toEqual(['5x30', '5x30', '5x30', '5x30']);
    expect(hardwareTotals(doc)[0]!.total).toBe(8);
  });

  it('Review Focus 3: a Definition holding THREE Domino pairs (one shop-made), placed twice: 6', () => {
    const marked = ['sl-b', 'rb-0', 'sr-b', 'rb-1', 'sr-t', 'rt-1'];
    const d: Definition = { id: 'd', boards: frame(marked), instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Two'), hardwareTypes: [D530], definitions: [d],
      instances: [0, 1].map((i) => ({ id: `i${i}`, name: `Frame ${i}`, definition: 'd', position: [i * 30, 0, 0] as [number, number, number], rotation: 0 as const })) });
    expect(hardwareTotals(doc)[0]!.total).toBe(6);
  });

  it('hidden parts count (inv 43): a rail hidden through the store leaves the total unchanged', () => {
    // Hidden-ness is store view state (inv 43), never in the document: hide through the ONE writer, then read the store's document.
    useStore.setState({ hiddenIds: [] });
    useStore.getState().replaceDocument(docOf(frame()));
    useStore.getState().setHidden('rail-b', true);
    const s = useStore.getState();
    expect(s.hiddenIds).toEqual(['rail-b']);
    expect(visibleBoards(tree.worldParts(s.doc), s.hiddenIds).map((b) => b.id)).not.toContain('rail-b');   // really hidden from the viewport
    expect(hardwareTotals(s.doc)[0]!.total).toBe(4);
  });

  it('Review Focus 4: removing ONE half drops that Domino; with every pair broken the line is gone but the type is still used', () => {
    expect(hardwareTotals(docOf(without(frame(), 'rb-0')))[0]!.total).toBe(3);
    const lone = frame().filter((b) => b.id === 'stile-l');   // two Domino mortises, no partner
    expect(hardwareTotals(docOf(lone))).toEqual([]);
    expect(hardwareUsedBy(docOf(lone), 'd530')).toBeGreaterThanOrEqual(1);
    // One half of one pair: no line, still used.
    const one = docOf(without(frame(['sl-b', 'rb-0']), 'rb-0'));
    expect(hardwareTotals(one)).toEqual([]);
    expect(hardwareUsedBy(one, 'd530')).toBe(1);
  });

  it('hardwareUsedBy: 1 while any 5x30 mortise is stored (on a part, an unplaced Definition\'s part, a Shape); 0 once none is', () => {
    expect(hardwareUsedBy(docOf(frame()), 'd530')).toBe(1);
    const unmark = (b: Board): Board => ({ ...b, mortises: b.mortises?.map((m) => { const { domino: _d, ...r } = m; return r as Mortise; }) });
    const bare = frame().map(unmark);
    expect(hardwareUsedBy(docOf(bare), 'd530')).toBe(0);
    expect(hardwareTotals(docOf(bare))).toEqual([]);
    const typed = frame(); typed[0] = { ...typed[0]!, hardware: [{ type: 'd530', count: 2 }] };
    expect(hardwareUsedBy(docOf(typed), 'd530')).toBe(2);   // one holder + the mortises
    const [L] = frame();
    const unplaced: Definition = { id: 'd', boards: [L!], instances: [], hardware: [] };
    expect(hardwareUsedBy(docOf(bare.slice(1), { definitions: [unplaced] }), 'd530')).toBe(1);
    const { id: _id, name: _n, position: _p, rotation: _r, ...shared } = L!;
    const shaped = docOf([{ id: 'L', name: 'Left', position: L!.position, rotation: L!.rotation, shape: 's' } as unknown as Board],
      { shapes: [{ id: 's', ...shared } as unknown as SloydDocument['shapes'][number]] });
    expect(hardwareUsedBy(shaped, 'd530')).toBe(1);
    // A mortise of another size does not hold it.
    expect(hardwareUsedBy(docOf(dominoDoorFrame('6x40').boards as Board[]), 'd530')).toBe(0);
  });

  it('memoised per document object', () => {
    const doc = docOf(frame());
    expect(hardwareTotals(doc)).toBe(hardwareTotals(doc));
  });

  it('the gate: with no marked type, neither flatDocument nor looseTenonJoints is ever called', () => {
    const flat = vi.spyOn(tree, 'flatDocument');
    const joints = vi.spyOn(looseTenons, 'looseTenonJoints');
    const { domino: _d, ...plain } = D530;
    const doc = docOf(frame(), { hardwareTypes: [plain] });
    hardwareTotals(doc);
    hardwareUsedBy(doc, 'd530');
    expect(flat).not.toHaveBeenCalled();
    expect(joints).not.toHaveBeenCalled();
    hardwareTotals(docOf(frame()));   // control: the spies are live, a marked type does call them
    expect(flat).toHaveBeenCalled();
    expect(joints).toHaveBeenCalled();
    flat.mockRestore(); joints.mockRestore();
  });

  it('a Domino-free document\'s totals are exactly as before (a shop-made loose frame with a plain type)', () => {
    const boards = doorFrame().boards as Board[];
    boards[0] = { ...boards[0]!, hardware: [{ type: 'h', count: 2 }] };
    const doc = docOf(boards, { hardwareTypes: [{ id: 'h', name: 'Hinge', packSize: 1, pricePerPack: null }] });
    expect(hardwareTotals(doc)).toStrictEqual([{ type: doc.hardwareTypes[0], total: 2, uses: [{ holder: 'Left stile', each: 2, times: 1, fromHoles: 0 }] }]);
  });
});
