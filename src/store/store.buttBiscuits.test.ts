import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import type { BiscuitFields } from '../document/biscuits';
import { BUTT_COUNT, buttBiscuitedNote, buttLeaning, buttLinkSplit } from '../document/biscuitText';

/*
 * Butt biscuits Task 6: the store action `biscuitButts` (spec §8.3, `biscuitMiters`' gates). Every refusal before `edit()` (the
 * document object unchanged, nothing pushed); the slots and the created hardware types are ONE `edit` (one undo entry); a plan
 * that biscuits nothing (every joint skipped) writes nothing; exploded is a silent no-op.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const T = 0.75;
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Carcase'), boards });
const side = (id: string, name: string, x: number, o: Partial<Board> = {}) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0], ...o });
const flatP = (id: string, name: string, y: number) => createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0] });
const carcase = (o: { L?: Partial<Board> } = {}) => [flatP('B', 'Bottom', 0), side('L', 'Left', 0, o.L), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T)];
const ALL = ['B', 'L', 'R', 'T'];
const AUTO: BiscuitFields = { size: null, count: null };
const stored = () => s().doc.boards as Board[];

function refuses(ids: string[], f: BiscuitFields, sentence: string | null) {
  const before = s().doc;
  const past = s().past.length;
  expect(s().biscuitButts(ids, f)).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(past);
}

beforeEach(() => setup(docOf(carcase())));

describe('biscuitButts (spec §8.3)', () => {
  it('ONE undo entry removes the slots and the created type together; redo restores both', () => {
    const before = s().doc;
    expect(s().biscuitButts(ALL, AUTO)).toEqual({ joints: 4, skipped: 0, note: buttBiscuitedNote(4, ['20'], []) });
    expect(s().past.length).toBe(1);
    expect(stored().every((b) => b.biscuitSlots!.length === 4)).toBe(true);
    expect(s().doc.hardwareTypes.map((t) => [t.name, t.biscuit])).toEqual([['#20 biscuits', '20']]);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(stored().some((b) => 'biscuitSlots' in b)).toBe(false);
    expect(s().doc.hardwareTypes).toEqual([]);
    s().redo();
    expect(stored().every((b) => b.biscuitSlots!.length === 4)).toBe(true);
    expect(s().doc.hardwareTypes).toHaveLength(1);
  });

  it('a two-row joint (doubled biscuits spec §7): a 1 3/4" glue-up on Auto adds exactly ONE undo entry; undo removes both rows', () => {
    // Two boards 36" × 6" × 1 3/4", edge to edge: thick (≥ 1 1/2"), so Auto doubles: two rows at c = 9/16" (the buttRows table).
    const board = (id: string, z: number) => createBoard({ id, name: `Board ${id}`, length: 36, width: 6, thickness: 1.75, position: [0, 0, z] });
    setup(docOf([board('1', 0), board('2', 6)]));
    const before = s().doc;
    expect(s().biscuitButts(['1', '2'], AUTO)).toEqual({ joints: 1, skipped: 0, note: buttBiscuitedNote(1, ['20'], [], 1) });
    expect(s().past.length).toBe(1);
    // Two rows: two distinct insets on each board.
    for (const b of stored()) expect(new Set(b.biscuitSlots!.map((x) => x.inset)).size).toBe(2);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(s().past.length).toBe(0);
  });

  it('two sizes (a shelf into a 1/2" divider): ONE undo entry removes every slot and BOTH created types', () => {
    const div = side('D', 'Divider', 18 - 0.25, { thickness: 0.5 });
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: 18 - 0.25 - T, width: 11.25, thickness: T, position: [T, 15, 0] });
    setup(docOf([...carcase(), div, shelf]));
    const before = s().doc;
    expect(s().biscuitButts([...ALL, 'D', 'S'], AUTO)).toMatchObject({ joints: 8, skipped: 0 });
    expect(s().past.length).toBe(1);
    expect(s().doc.hardwareTypes.map((t) => t.biscuit)).toEqual(['20', '10']);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(stored().some((b) => 'biscuitSlots' in b)).toBe(false);
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('every joint skipped: nothing written, no undo entry, the note names them all', () => {
    setup(docOf([
      createBoard({ id: 'S', name: 'Left stile', length: 30, width: 1.5, thickness: T, posture: 'upright', position: [0, 0, 0] }),
      createBoard({ id: 'R', name: 'Top rail', length: 20, width: 2, thickness: T, posture: 'on-edge', position: [1.5, 28, 0] }),
    ]));
    const before = s().doc;
    const note = 'Nothing biscuited. Skipped Top rail – Left stile: the joint is 2" long, and a #0 biscuit needs 2-7/16" — H9 and FF biscuits fit; pick one in Size.';
    expect(s().biscuitButts(['S', 'R'], AUTO)).toEqual({ joints: 0, skipped: 1, note });
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('a second run skips the biscuited joints: no change, no undo entry', () => {
    s().biscuitButts(ALL, AUTO);
    const before = s().doc;
    expect(s().biscuitButts(ALL, AUTO)).toMatchObject({ joints: 0, skipped: 4 });
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(1);
  });

  it('exploded: a silent no-op (null, nothing written)', () => {
    useStore.setState({ explode: 0.5 });
    refuses(ALL, AUTO, null);
  });

  it('gesturing: null, nothing written', () => {
    useStore.setState({ gesturing: true });
    refuses(ALL, AUTO, null);
  });

  it('a stale id: null, nothing written', () => refuses([...ALL, 'nope'], AUTO, null));

  it('refusals leave the document object identical and push nothing', () => {
    refuses(ALL, { size: null, count: 0 }, BUTT_COUNT);
    setup(docOf(carcase({ L: { lean: { x: 0.05, z: 0, face: 'thickness' } } })));
    refuses(ALL, AUTO, buttLeaning('Left'));
  });

  it('a Shape user with no joint here would split the link: refused', () => {
    s().linkBoards(['L', 'R']);
    expect(s().doc.shapes).toHaveLength(1);
    useStore.setState({ past: [], future: [] });
    refuses(['L', 'T'], AUTO, buttLinkSplit(['Left', 'Right']));
    // The control: both users' joints selected, both get the same slots, one Shape still.
    expect(s().biscuitButts(ALL, AUTO)).toMatchObject({ joints: 4, skipped: 0 });
    expect(s().doc.shapes).toHaveLength(1);
  });
});
