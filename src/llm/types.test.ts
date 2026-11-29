import { describe, expect, it } from 'vitest';
import { ZERO_USAGE, addUsage, spentAny } from './types';

const t = (i: number, o = 0) => ({ inputTokens: i, outputTokens: o, cacheReadTokens: 0, cacheWriteTokens: 0 });

describe('LlmUsage across models (R16)', () => {
  it('a usage with nothing elsewhere stays without the key, exactly as before', () => {
    expect(addUsage(t(1), t(2))).toEqual(t(3));
    expect('elsewhere' in addUsage(t(1), t(2))).toBe(false);
  });
  it('merges tokens elsewhere by model, keeping each model apart', () => {
    const a = { ...t(1), elsewhere: [{ model: 'claude-opus-4-8', tokens: t(10, 1) }] };
    const b = { ...t(2), elsewhere: [{ model: 'claude-opus-4-8', tokens: t(5) }, { model: 'claude-opus-5', tokens: t(7) }] };
    expect(addUsage(a, b)).toEqual({ ...t(3), elsewhere: [
      { model: 'claude-opus-4-8', tokens: t(15, 1) },
      { model: 'claude-opus-5', tokens: t(7) },
    ] });
    expect(addUsage(ZERO_USAGE, b)).toEqual(b);
  });
  it('spent counts tokens on any model', () => {
    expect(spentAny(ZERO_USAGE)).toBe(false);
    expect(spentAny({ ...ZERO_USAGE, elsewhere: [{ model: 'm', tokens: t(0, 1) }] })).toBe(true);
    expect(spentAny(t(0, 1))).toBe(true);
  });
});
