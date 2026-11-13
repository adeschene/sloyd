import { describe, expect, it } from 'vitest';
import type { MiterKey } from './types';
import { keyedMiterKeyText } from './keyText';
import { IMPERIAL, formatLength, type Units } from '../units/length';

const MM: Units = { display: 'metric-mm', precision: 16 } as Units;
const k = (id: string): MiterKey => ({ id, kerf: 0.125, depth: 0.375 } as unknown as MiterKey);

describe('keyedMiterKeyText (slot joint callouts §4.1)', () => {
  it('imperial', () => {
    expect(keyedMiterKeyText([k('a'), k('b'), k('c')], IMPERIAL)).toBe('Keyed miter, 3 keys 1/8", 3/8" deep');
    expect(keyedMiterKeyText([k('a')], IMPERIAL)).toBe('Keyed miter, 1 key 1/8", 3/8" deep');
  });
  it('metric', () => {
    expect(keyedMiterKeyText([k('a'), k('b')], MM)).toBe(`Keyed miter, 2 keys ${formatLength(0.125, MM)}, ${formatLength(0.375, MM)} deep`);
  });
});
