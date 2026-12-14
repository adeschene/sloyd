import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument } from './document';
import type { HoleRow } from './document';
import { holeDesignFaults } from './holeDesignFaults';
import { IMPERIAL } from '../units/length';

// fu 1078 (design-form-point spec §6): a pointed row whose TIP alone breaks through says so, to the model and to a person.
const pin: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.4375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
const facts = (row: HoleRow, thickness = 0.5) => {
  const b = createBoard({ id: 's', name: 'Side', length: 30, width: 11.25, thickness, holes: [row] });
  return holeDesignFaults(flatDocument({ ...createDocument('T'), boards: [b] }), IMPERIAL);
};

describe('holeDesignFaults and the point', () => {
  it('a pointed row whose tip alone breaks through: "has a point that runs through the part"', () => {
    const v = facts({ ...pin, point: true });
    expect(v).toHaveLength(1);
    expect(v[0]!.message).toMatch(/^Side's hole row on .* has a point that runs through the part\.$/);
    expect(v[0]!.shown).toMatch(/has a point that runs through the part\.$/);
  });
  it('the same row flat is not faulted, and a flat too-deep row keeps its words', () => {
    expect(facts(pin)).toEqual([]);
    const v = facts({ ...pin, depth: 0.625 });
    expect(v.map((x) => x.message.endsWith('is deeper than the part.'))).toEqual([true]);
  });
});
