import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import { buildPurchase, defaultShop } from './purchase';
import { labelsOf } from './labels';
import type { Board, FlatDocument, Grain } from './types';

/**
 * Code review R12 (N2, decision D13): the nominal tag is taken from the footprint Buying uses (`grainFootprint`), so the
 * two cannot disagree. A part's SECTION is its thickness and its extent ACROSS the grain: its width when the grain runs along
 * its length, its LENGTH when the grain runs across. End grain has no section Buying prices (it refuses), so no tag. The tag
 * once read thickness × width whatever the grain: a 24 × 3-1/2 pine part with grain across read `1×4` while Buying glued it
 * up from strips, and a 3-1/2 × 24 one (a length of 1×4) read nothing while Buying bought a 1×4.
 */
const doc = (b: Board): FlatDocument => ({ ...createDocument('T'), boards: [b] });
const pine = (length: number, width: number, grain: Grain) => createBoard({ id: 'p', name: 'P', material: 'pine', length, width, thickness: 0.75, grain });
const read = (b: Board) => {
  const d = doc(b);
  const list = buildCutList(d);
  return { row: list.groups[0]!.rows[0]!, label: labelsOf(d, list)[0]!, buy: buildPurchase(d, list, defaultShop()).entries[0]! };
};

describe('the nominal tag follows the grain (R12, N2)', () => {
  it('grain along: 24 × 3-1/2 is a 1×4, as Buying buys it', () => {
    const { row, label, buy } = read(pine(24, 3.5, 'length'));
    expect(row.nominal).toBe('1×4');
    expect(label.size).toBe('24" × 3-1/2" × 3/4" (1×4)');
    expect(buy.lines[0]).toMatch(/1×4/);
  });
  it('grain across: 3-1/2 × 24 is a length of 1×4, tagged so', () => {
    const { row, label, buy } = read(pine(3.5, 24, 'width'));
    expect(row.nominal).toBe('1×4');
    expect(label.size).toBe('3-1/2" × 24" × 3/4" (1×4)');
    expect(buy.lines[0]).toMatch(/1×4/);
    expect(buy.notes).toEqual([]);
  });
  it('grain across: 24 × 3-1/2 is 24" across the grain, no 1×4 (Buying glues it up)', () => {
    const { row, label, buy } = read(pine(24, 3.5, 'width'));
    expect(row.nominal).toBeNull();
    expect(label.size).toBe('24" × 3-1/2" × 3/4"');
    expect(buy.notes[0]).toMatch(/glue up/);
  });
  it('end grain: no tag (Buying does not price it)', () => {
    for (const [l, w] of [[24, 3.5], [3.5, 24]] as const) {
      const { row, buy } = read(pine(l, w, 'thickness'));
      expect(row.nominal, `${l} × ${w}`).toBeNull();
      expect(buy.notes[0]).toMatch(/end grain/);
    }
  });
  it('a row of two grain-across parts that are each a 1×4 keeps the tag; one that is not clears it', () => {
    const two = (w2: number) => {
      const d: FlatDocument = { ...createDocument('T'), boards: [
        createBoard({ id: 'a', name: 'A', material: 'pine', length: 3.5, width: 24, thickness: 0.75, grain: 'width' }),
        createBoard({ id: 'b', name: 'B', material: 'pine', length: 3.5 + w2, width: 24, thickness: 0.75, grain: 'width' }),
      ] };
      const rows = buildCutList(d).groups[0]!.rows;
      expect(rows).toHaveLength(1);
      return rows[0]!.nominal;
    };
    expect(two(0)).toBe('1×4');
    expect(two(1e-6)).toBeNull();
  });
});
