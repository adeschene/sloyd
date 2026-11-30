import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument } from '../document/document';
import { CAPS, capEditSentence } from '../document/caps';

// Code review R7 (D3, the user's ruling 2026-11-23): the loader refuses a project past a size limit, so the store refuses
// an edit that would cross one — whole, with no undo entry (inv 4), and in words — or Sloyd would save what it cannot open.

const s = () => useStore.getState();
beforeEach(() => { s().replaceDocument({ ...createDocument('Caps'), boards: [createBoard({ id: 'a', name: 'Side', length: 30, width: 12, thickness: 0.75 })] }); });

describe('an edit past a size limit is refused (code review R7)', () => {
  it('a typed 20,000" length: nothing changes, no undo entry, and the banner says why; the next edit clears it', () => {
    const before = s().doc;
    const past = s().past.length;
    s().updateBoard('a', { length: 20_000 });
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(past);
    expect(s().capRefused).toBe(capEditSentence({ kind: 'magnitude' }));
    s().updateBoard('a', { length: CAPS.magnitude });
    expect((s().doc.boards[0] as { length: number }).length).toBe(CAPS.magnitude);
    expect(s().capRefused).toBeNull();
  });

  it('the part past the parts limit is refused; the one at it is made', () => {
    const many = Array.from({ length: CAPS.parts - 1 }, (_, i) => createBoard({ id: `p${i}`, name: `P${i}`, length: 10, width: 2, thickness: 1, position: [0, 0, 3 * i] }));
    s().replaceDocument({ ...createDocument('Caps'), boards: many });
    s().addBoard();
    expect(s().doc.boards.length).toBe(CAPS.parts);
    expect(s().capRefused).toBeNull();
    s().addBoard();
    expect(s().doc.boards.length).toBe(CAPS.parts);
    expect(s().capRefused).toBe(capEditSentence({ kind: 'parts' }));
    // What the store keeps, the loader opens.
    expect(() => migrateDocument(JSON.parse(JSON.stringify(s().doc)))).not.toThrow();
  });

  it('fu 878: Add cut on a part at the cut limit is refused whole, and the banner names the part', () => {
    const cuts = Array.from({ length: CAPS.cutsPerPart }, (_, i) => ({ id: `c${i}`, face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 2, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 }));
    s().replaceDocument({ ...createDocument('Caps'), boards: [{ ...createBoard({ id: 'a', name: 'Side', length: 30, width: 12, thickness: 0.75 }), cuts }] });
    const before = s().doc;
    const past = s().past.length;
    s().addCut('a');
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(past);
    expect(s().capRefused).toBe(capEditSentence({ kind: 'cuts-part', name: 'Side' }));
  });

  it('dismissing clears the banner, and a new document clears it too', () => {
    s().updateBoard('a', { width: 1e6 });
    expect(s().capRefused).not.toBeNull();
    s().dismissCapRefused();
    expect(s().capRefused).toBeNull();
    s().updateBoard('a', { width: 1e6 });
    s().replaceDocument(createDocument('Other'));
    expect(s().capRefused).toBeNull();
  });
});
