import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument, flatDocument, worldParts } from '../document/document';
import type { Board, Definition, SloydDocument } from '../document/document';
import { rail, stile } from '../document/splineFixtures';
import type { BiscuitFields } from '../document/biscuits';
import {
  BISCUIT_COUNT, biscuitAlready, biscuitCutInTheWay, biscuitLinkedDisagree, biscuitLinkSplit, biscuitOutsideDefinition, biscuitTooSmall,
} from '../document/biscuitText';

/**
 * Biscuits Task 7: the store action (spec §8.3, ruling R4: `keyMiters`' signature and return). `biscuitPlan` decides every refusal
 * before `edit()` (the document object unchanged, nothing pushed); the slots and a created hardware type are ONE `edit` (one undo
 * entry); exploded is a silent no-op (SM-R8).
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const frame = (w: number) => [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
const FR = ['L', 'R', 'T', 'B'];
const AUTO: BiscuitFields = { size: null, count: null };
const stored = () => s().doc.boards as Board[];

function refuses(ids: string[], f: BiscuitFields, sentence: string | null) {
  const before = s().doc;
  const past = s().past.length;
  expect(s().biscuitMiters(ids, f)).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(past);
}

beforeEach(() => setup(docOf(frame(2))));

describe('biscuitMiters (spec §8.3)', () => {
  it('ONE undo entry removes the slots and the created type together; redo restores both', () => {
    const before = s().doc;
    expect(s().biscuitMiters(FR, AUTO)).toEqual({ corners: 4, perCorner: 1, size: '10', rows: 1 });
    expect(s().past.length).toBe(1);
    expect(stored().every((b) => b.miterSlots!.length === 2 && b.miterSlots!.every((x) => x.biscuit === '10'))).toBe(true);
    expect(s().doc.hardwareTypes.map((t) => [t.name, t.biscuit])).toEqual([['#10 biscuits', '10']]);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(stored().some((b) => 'miterSlots' in b)).toBe(false);
    expect(s().doc.hardwareTypes).toEqual([]);
    s().redo();
    expect(stored().every((b) => b.miterSlots!.length === 2)).toBe(true);
    expect(s().doc.hardwareTypes).toHaveLength(1);
  });

  it('two rows (doubled biscuits spec §7): a 1 1/2" thick frame on Auto adds exactly ONE undo entry; undo removes both rows', () => {
    // 2 1/2" wide, 1 1/2" thick (thick): two rows of #20 at c = 1/2", one biscuit per row per corner (the miterRows table).
    const thick = [stile('L', 'Left', 0, -1, { width: 2.5, thickness: 1.5 }), stile('R', 'Right', 9.5, 1, { width: 2.5, thickness: 1.5 }),
      rail('T', 'Top', true, { width: 2.5, thickness: 1.5 }), rail('B', 'Bottom', false, { width: 2.5, thickness: 1.5 })];
    setup(docOf(thick));
    const before = s().doc;
    expect(s().biscuitMiters(FR, AUTO)).toEqual({ corners: 4, perCorner: 1, size: '20', rows: 2 });
    expect(s().past.length).toBe(1);
    // Two rows at one station: 4 slots on every part (2 ends × 2 rows).
    expect(stored().every((b) => b.miterSlots!.length === 4)).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(s().past.length).toBe(0);
  });

  it('a second run on other corners reuses the type: still one type', () => {
    expect(s().biscuitMiters(['L', 'T'], AUTO)).toEqual({ corners: 1, perCorner: 1, size: '10', rows: 1 });
    expect(s().biscuitMiters(['R', 'B'], AUTO)).toEqual({ corners: 1, perCorner: 1, size: '10', rows: 1 });
    expect(s().doc.hardwareTypes).toHaveLength(1);
    expect(s().past.length).toBe(2);
  });

  it('exploded: a silent no-op (null, nothing written)', () => {
    useStore.setState({ explode: 0.5 });
    refuses(FR, AUTO, null);
  });

  it('a stale id: null, nothing written', () => refuses([...FR, 'nope'], AUTO, null));

  it('every refusal leaves the document object identical and pushes nothing', () => {
    refuses(FR, { size: null, count: 0 }, BISCUIT_COUNT);
    refuses(FR, { size: '20', count: null }, biscuitTooSmall('Left', 'Top', '20'));
    expect(s().biscuitMiters(['L', 'T'], AUTO)).toEqual({ corners: 1, perCorner: 1, size: '10', rows: 1 });
    refuses(FR, AUTO, biscuitAlready('Left', 'max'));
  });
});

describe('the shared refusals in biscuit words, end to end (fu 844(1)): each before edit()', () => {
  const DONE = { corners: expect.any(Number), perCorner: expect.any(Number), size: expect.any(String), rows: 1 };

  it('a rectangular cut no stop clears (the back cut away 3/8" deep across the full width): the cut names its part', () => {
    const boards = frame(2).map((b) => (b.id === 'L'
      ? { ...b, cuts: [{ id: 'g', face: 'thickness' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 2, depth: 0.375, stopMin: 0, stopMax: 0 }] }
      : b));
    setup(docOf(boards));
    // A typed size, so the sentence is that size's (Auto would report the last size it tried).
    refuses(FR, { size: '10', count: null }, biscuitCutInTheWay('Left'));
    expect(biscuitCutInTheWay('Left')).toBe('A cut in Left sits where the biscuit slots would go — move or remove the cut first.');
  });

  it('a corner across a definition boundary (C14), unless every copy\'s corner is biscuited', () => {
    const d: Definition = { id: 'd', boards: [rail('T', 'Top', true, { width: 2 })], instances: [], hardware: [] };
    const inst = (id: string, y: number) => ({ id, name: `Rail ${id}`, definition: 'd', position: [0, y, 0] as [number, number, number], rotation: 0 as const });
    const left = (id = 'L', name = 'Left') => stile(id, name, 0, -1, { width: 2 });
    setup(docOf([left()], { definitions: [d], instances: [inst('i1', 0)] }));
    expect(s().biscuitMiters(['L', 'i1/T'], AUTO)).toEqual(DONE);   // one copy: every copy's corner is biscuited
    const twice = docOf([left()], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] });
    setup(twice);
    const name = flatDocument(twice).boards.find((b) => b.id === 'i1/T')!.name;
    refuses(['L', 'i1/T'], AUTO, biscuitOutsideDefinition(name, 'Rail i1'));
    // Both copies met by their own stile, biscuited by the same plan: allowed.
    const L2 = { ...left('L2', 'Left 2'), position: [0, 40, 0] as [number, number, number] };
    setup(docOf([left(), L2], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] }));
    expect(s().biscuitMiters(['L', 'L2', 'i1/T', 'i2/T'], AUTO)).toEqual(DONE);
  });

  describe('links', () => {
    /** Two corners (a stile and a top rail each, 2" wide), the second 50 to the right, its stile `t2` thick; the rails linked. */
    function twoCorners(t2 = 0.75) {
      const far = (b: Board, id: string, name: string): Board => ({ ...b, id, name, position: [b.position[0] + 50, b.position[1], b.position[2]] });
      setup(docOf([stile('L1', 'Left 1', 0, -1, { width: 2 }), rail('T1', 'Top 1', true, { width: 2 }),
        far(stile('x', 'x', 0, -1, { width: 2, thickness: t2 }), 'L2', 'Left 2'), far(rail('x', 'x', true, { width: 2 }), 'T2', 'Top 2')]));
      s().linkBoards(['T1', 'T2']);
      expect(s().doc.shapes).toHaveLength(1);
      useStore.setState({ past: [], future: [] });
    }

    it('a Shape whose two corners agree: one Shape still, both users slotted', () => {
      twoCorners();
      expect(s().biscuitMiters(['L1', 'T1', 'L2', 'T2'], AUTO)).toEqual(DONE);
      expect(s().doc.shapes).toHaveLength(1);
      expect(worldParts(s().doc).filter((b) => b.id.startsWith('T')).every((b) => b.miterSlots!.length === 1)).toBe(true);
    });

    it('a Shape whose two corners plan different slots (a 1/2" stile at the second): refused', () => {
      twoCorners(0.5);
      refuses(['L1', 'T1', 'L2', 'T2'], AUTO, biscuitLinkedDisagree(['Top 1', 'Top 2']));
    });

    it('a Shape user with no corner here would split the link: refused', () => {
      twoCorners();
      refuses(['L1', 'T1'], AUTO, biscuitLinkSplit(['Top 1', 'Top 2']));
    });
  });
});
