import { describe, expect, it } from 'vitest';
import { biscuitJointKeyText } from './biscuitText';

describe('biscuitJointKeyText (slot joint callouts §4.1)', () => {
  it.each([
    ['miter', '20', 3, 1, 'Biscuited miter, 3 #20 biscuits'],
    ['miter', '20', 1, 1, 'Biscuited miter, 1 #20 biscuit'],
    ['miter', '20', 6, 2, 'Biscuited miter, 2 rows of 3 #20 biscuits each'],
    ['face', 'FF', 4, 1, 'Biscuit joint, 4 FF biscuits'],
    ['face', '10', 4, 2, 'Biscuit joint, 2 rows of 2 #10 biscuits each'],
    ['face', '0', 2, 2, 'Biscuit joint, 2 rows of 1 #0 biscuit each'],
  ] as const)('%s %s %i %i', (kind, size, count, rows, want) => {
    expect(biscuitJointKeyText(kind, size, count, rows)).toBe(want);
  });
});
