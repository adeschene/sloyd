import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { GLUE_TAG, glueStrips, glueUpStrips, stockFace } from './glueStrips';
import type { Board } from './types';

/** fu 556 (stored glue-up spec §2): the ONE strip geometry. Hand values: a 40 × 22 × 3/4 part, allowances 1/8 (width) and 1 (length),
 *  4 strips → each 22/4 + 1/8 = 5-5/8 wide, 40 + 1 = 41 long, 3/4 thick. */
const ALLOW = { glueWidth: 0.125, glueLength: 1 };
const top = (over: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'p', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75 }), ...over });

describe('glueStrips (fu 556)', () => {
  it('N equal strips across the width, sized with the allowances', () => {
    const s = glueStrips(top(), 4, ALLOW);
    expect(s.map((b) => [b.id, b.name, b.thickness, b.width, b.length])).toEqual([1, 2, 3, 4].map((i) => [`p${GLUE_TAG}${i}`, `Top strip ${i} of 4`, 0.75, 5.625, 41]));
    expect(s.every((b) => b.material === 'pine' && b.grain === 'length' && b.posture === 'flat')).toBe(true);
  });
  it('grain across the width swaps the footprint', () => {
    const s = glueStrips(top({ length: 22, width: 40, grain: 'width' }), 4, ALLOW);
    expect(s.map((b) => [b.width, b.length])).toEqual(Array(4).fill([5.625, 41]));
  });
});

describe('glueUpStrips (fu 556): where a stored glue-up applies', () => {
  it('absent → null', () => expect(glueUpStrips(top())).toBeNull());
  it('a solid long-grain part → N', () => {
    expect(glueUpStrips(top({ glueUp: { strips: 4 } }))).toBe(4);
    expect(glueUpStrips(top({ grain: 'width', glueUp: { strips: 3 } }))).toBe(3);
  });
  it('end grain → null', () => expect(glueUpStrips(top({ grain: 'thickness', glueUp: { strips: 4 } }))).toBeNull());
  it('a sheet good → null', () => expect(glueUpStrips(top({ material: 'plywood', glueUp: { strips: 4 } }))).toBeNull());
});

describe('stockFace (fu 556): the face area bought', () => {
  it('the strips when a glue-up applies', () => expect(stockFace(top({ glueUp: { strips: 4 } }), ALLOW)).toBe(4 * 5.625 * 41));
  it('the part otherwise', () => {
    expect(stockFace(top(), ALLOW)).toBe(880);
    expect(stockFace(top({ grain: 'thickness', glueUp: { strips: 4 } }), ALLOW)).toBe(880);
  });
});
