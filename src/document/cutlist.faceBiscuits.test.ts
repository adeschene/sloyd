import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument } from './document';
import type { BiscuitSlot, Board, SloydDocument } from './types';
import { biscuitSpec } from './biscuitModel';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { faceBiscuitCutLine } from './biscuitText';
import { faceSlotPlace } from './biscuitSlots';
import { flatDocument } from './tree';
import { IMPERIAL } from '../units/length';

/*
 * Butt biscuits Task 8 (spec §9, inv 18): the cut list's part lines name a part's face slots, one line per group of slots that
 * agree on every stored field but the station (they sit at different places along one run, so every centre is printed on the
 * line: nothing machined is hidden), their faults included; the ROW signature takes every face slot exactly, ids ignored; a
 * face-slot-free part is byte for byte as before (the identity pins elsewhere stay green unedited).
 */

const T = 0.75;
const SP = biscuitSpec('20');
const centre = (T - SP.short) / 2;
/** An end slot on the length max end, its chord along the width from the min side, its CENTRE at `c`, centred across. */
const endSlot = (id: string, c: number, over: Partial<BiscuitSlot> = {}): BiscuitSlot => ({
  id, face: 'length', from: 'max', along: 'width', alongFrom: 'min', station: c - SP.long / 2, long: SP.long,
  acrossFrom: 'min', inset: centre, short: SP.short, depth: SP.depth, biscuit: '20', ...over,
});
const sideOf = (name: string, slots?: BiscuitSlot[]): Board =>
  createBoard({ name, length: 30, width: 11.25, thickness: T, position: [0, 0, 0], ...(slots ? { biscuitSlots: slots } : {}) });
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Carcase'), boards });
const listOf = (doc: SloydDocument) => buildCutList(flatDocument(doc));
const rows = (doc: SloydDocument) => listOf(doc).groups.flatMap((g) => g.rows);
const rowOf = (doc: SloydDocument, name: string) => rows(doc).find((r) => r.names.includes(name))!;
const biscuitLines = (doc: SloydDocument, name: string) => rowOf(doc, name).setup.filter((l) => l.includes('biscuit'));

describe('face biscuit slots on the cut list (butt biscuits spec §9, inv 18)', () => {
  it('the fixture slots are fault-free', () => {
    const b = sideOf('Side', [endSlot('a', 3), endSlot('b', 8.25)]);
    for (const s of b.biscuitSlots!) expect(biscuitSlotFaults(b, s)).toEqual([]);
  });

  it('one line per group: two slots on one end, centred across, every centre printed', () => {
    const doc = docOf([sideOf('Side', [endSlot('a', 3), endSlot('b', 8.25)])]);
    expect(biscuitLines(doc, 'Side')).toEqual(['2 #20 biscuit slots in the length max end, centres 3" and 8-1/4" from the width min side']);
  });

  it('one slot reads in the singular', () => {
    const doc = docOf([sideOf('Side', [endSlot('a', 5)])]);
    expect(biscuitLines(doc, 'Side')).toEqual(['1 #20 biscuit slot in the length max end, centre 5" from the width min side']);
  });

  it('three centres are listed with commas and `and`; an off-centre group names its across place once', () => {
    const off = { inset: 0.125 };
    const doc = docOf([sideOf('Side', [endSlot('a', 2, off), endSlot('b', 5, off), endSlot('c', 9, off)])]);
    const across = 0.125 + SP.short / 2;
    expect(across).toBeCloseTo(0.2037, 4); // 3/16" at the display precision
    expect(across).toBeLessThan(T / 2);
    expect(biscuitLines(doc, 'Side')).toEqual([
      `3 #20 biscuit slots in the length max end, centres 2", 5" and 9" from the width min side, 3/16" from the thickness min side`,
    ]);
  });

  it('slots differing in any other stored field never share a line (inv 18): face, side, size, depth, inset', () => {
    const ten = biscuitSpec('10');
    const slots = [
      endSlot('a', 3),
      endSlot('b', 8.25, { from: 'min' }),
      endSlot('c', 3, { face: 'width', along: 'length' }),
      endSlot('d', 6, { biscuit: '10', long: ten.long, depth: ten.depth }),
      endSlot('e', 9, { depth: SP.depth + 1 / 64 }),
      endSlot('f', 3, { from: 'min', inset: centre + 1e-6 }), // apart from b only by inset (station is not in the key)
    ];
    const b = sideOf('Side', slots);
    // Every slot fault-free, so no split can pass for a fault in the group key (fix round 1, minor 3).
    for (const sl of b.biscuitSlots!) expect(biscuitSlotFaults(b, sl), sl.id).toEqual([]);
    const lines = biscuitLines(docOf([b]), 'Side');
    expect(lines).toHaveLength(6);
    for (const l of lines) {
      expect(l).toMatch(/^1 #(20|10) biscuit slot /);
      expect(l).not.toContain(' — check');
    }
  });

  it('a kept fault splits a group and is noted on the line, as the miter slot lines note theirs', () => {
    // A slot run off the 11-1/4" width: `off-face`.
    const b = sideOf('Side', [endSlot('a', 3), endSlot('b', 11.2)]);
    expect(biscuitSlotFaults(b, b.biscuitSlots![1]!)).toContain('off-face');
    const lines = biscuitLines(docOf([b]), 'Side');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('1 #20 biscuit slot in the length max end, centre 3" from the width min side');
    expect(lines[1]).toMatch(/^1 #20 biscuit slot in the length max end, centre 11-3\/16" from the width min side — check: runs off its face/);
  });

  it('the line builder alone (`faceBiscuitCutLine`), from `faceSlotPlace`', () => {
    const b = sideOf('Side', [endSlot('a', 3), endSlot('b', 8.25)]);
    const places = b.biscuitSlots!.map((s) => faceSlotPlace(b, s));
    expect(faceBiscuitCutLine(b.biscuitSlots![0]!, places, [], IMPERIAL))
      .toBe('2 #20 biscuit slots in the length max end, centres 3" and 8-1/4" from the width min side');
  });

  it('two parts identical but for their face slots never share a row; identical slots (ids aside) share one', () => {
    const doc = docOf([sideOf('Left', [endSlot('a', 3)]), sideOf('Right', [endSlot('z', 3)]), sideOf('Plain'), sideOf('Moved', [endSlot('a', 3.0625)])]);
    const r = rows(doc);
    expect(rowOf(doc, 'Left').names).toEqual(['Left', 'Right']);
    expect(rowOf(doc, 'Plain').names).toEqual(['Plain']);
    expect(rowOf(doc, 'Moved').names).toEqual(['Moved']);
    expect(r).toHaveLength(3);
  });

  it('a slot moved by less than the display precision still splits the row (machined, never rounded: inv 18)', () => {
    const doc = docOf([sideOf('Left', [endSlot('a', 3)]), sideOf('Right', [endSlot('a', 3 + 1e-6)])]);
    expect(rowOf(doc, 'Left').names).toEqual(['Left']);
  });

  it('a face-slot-free part prints no biscuit line and its row is as before', () => {
    const plain = docOf([sideOf('Side')]);
    expect(biscuitLines(plain, 'Side')).toEqual([]);
    const slotted = docOf([sideOf('Side', [endSlot('a', 3)])]);
    const strip = (doc: SloydDocument) => rowOf(doc, 'Side').setup.filter((l) => !l.includes('biscuit'));
    expect(strip(slotted)).toEqual(strip(plain));
  });
});
