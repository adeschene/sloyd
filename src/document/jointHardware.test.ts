import { describe, expect, it } from 'vitest';
import { rememberedFor } from './hardwareModel';
import { validateJointHardware } from './document';
import type { HardwareType } from './types';

const sameMarker = (a: HardwareType, b: HardwareType) => rememberedFor(a, [b]) !== undefined;
const t = (extra: Partial<HardwareType>, id = 'a'): HardwareType => ({ id, name: 'N' + id, packSize: 10, pricePerPack: 3, ...extra });

describe('joint-hardware marker matching and validation (fu 1032)', () => {
  it('sameMarker matches dowels within 1e-9 and not 1e-6', () => {
    expect(sameMarker(t({ dowel: 0.375 }), t({ dowel: 0.375 + 5e-10 }))).toBe(true);
    expect(sameMarker(t({ dowel: 0.375 }), t({ dowel: 0.375 + 1e-6 }))).toBe(false);
  });
  it('sameMarker is false across kinds and for unmarked types', () => {
    expect(sameMarker(t({ biscuit: '20' }), t({ domino: '5x30' }))).toBe(false);
    expect(sameMarker(t({ biscuit: '20' }), t({ biscuit: '20' }))).toBe(true);
    expect(sameMarker(t({ cam: true }), t({ cam: true }))).toBe(true);
    expect(sameMarker(t({}), t({}))).toBe(false);
  });
  it('rememberedFor returns the first match', () => {
    const list = [t({ biscuit: '10' }, 'x'), t({ biscuit: '20' }, 'y')];
    expect(rememberedFor(t({ biscuit: '20' }, 'z'), list)?.id).toBe('y');
    expect(rememberedFor(t({ cam: true }), list)).toBeUndefined();
  });
  it('validateJointHardware keeps the first entry per marker', () => {
    const out = validateJointHardware([t({ biscuit: '20', pricePerPack: 1 }, 'first'), t({ biscuit: '20', pricePerPack: 9 }, 'second')]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'first', pricePerPack: 1 });
  });
  it('validateJointHardware drops an unmarked entry and a doubly marked one', () => {
    expect(validateJointHardware([t({}), t({ biscuit: '20', cam: true }, 'b'), t({ domino: '5x30', dowel: 0.25 }, 'c'), 5, null])).toEqual([]);
  });
  it('validateJointHardware keeps a cam entry\'s weight', () => {
    expect(validateJointHardware([t({ cam: true, weight: 0.05 })])[0]).toMatchObject({ cam: true, weight: 0.05 });
  });
});
