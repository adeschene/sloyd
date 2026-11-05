import { describe, expect, it } from 'vitest';
import { lowerMiterSlots, mirrorMiterSlots, withMiterSlots } from './miterSlots';
import { mirrorFeatures, mirrorPart } from './frames';
import { chiralAngled } from './turnFixtures';
import type { Board, Dimension, MiterSlot } from './types';

/**
 * Splined miters Task 2 (spec §3 "Mirrors", inv 44): a slot reflects by ONE flag flip per dimension, re-sorted canonically
 * (C13), and `lowerMiterSlots` is its exact inverse. On `chiralAngled` (its miter `a2` is at the length MAX end), never a
 * symmetric fixture.
 */
const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const slot: MiterSlot = { id: 's1', end: 'max', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.375, short: 0.125, depth: 0.25 };
const part = (): Board => withMiterSlots(chiralAngled('flat'), [slot]);
const FLAG: Record<Dimension, keyof MiterSlot> = { length: 'end', width: 'stationFrom', thickness: 'insetFrom' };
const flip = (f: unknown) => (f === 'min' ? 'max' : 'min');

describe('mirrorMiterSlots / lowerMiterSlots (inv 44, by flag flips)', () => {
  it.each(DIMS)('along %s flips exactly its own flag; every number and the id stay', (d) => {
    const [m] = mirrorMiterSlots(part().miterSlots!, d);
    expect(m).toEqual({ ...slot, [FLAG[d]]: flip(slot[FLAG[d]]) });
    expect(m).not.toBe(slot);
  });

  it.each(DIMS)('mirror along %s then lower returns the stored list exactly (the SAME array, the same objects)', (d) => {
    const b = part();
    const stored = b.miterSlots!;
    const lowered = lowerMiterSlots(stored, { miterSlots: mirrorMiterSlots(stored, d) }, d);
    expect(lowered.miterSlots).toBe(stored);
    expect(lowered.miterSlots).toEqual([slot]);
  });

  it('an end flip re-sorts canonically (C13: min end first, then station), and lowering restores the stored order', () => {
    const a: MiterSlot = { ...slot, id: 'a', end: 'min', station: 3 };
    const z: MiterSlot = { ...slot, id: 'z', end: 'max', station: 1 };
    const stored = withMiterSlots(chiralAngled('flat'), [z, a]).miterSlots!;
    expect(stored.map((s) => s.id)).toEqual(['a', 'z']);
    const m = mirrorMiterSlots(stored, 'length');
    expect(m.map((s) => [s.id, s.end])).toEqual([['z', 'min'], ['a', 'max']]);
    expect(lowerMiterSlots(stored, { miterSlots: m }, 'length').miterSlots).toBe(stored);
    // Width and thickness flips keep the order.
    expect(mirrorMiterSlots(stored, 'width').map((s) => s.id)).toEqual(['a', 'z']);
  });

  it('the SAME array when empty; an edited draft lowers to a fresh slot, an untouched one to its stored object', () => {
    const none: MiterSlot[] = [];
    expect(mirrorMiterSlots(none, 'length')).toBe(none);
    const a: MiterSlot = { ...slot, id: 'a', end: 'min' };
    const stored = withMiterSlots(chiralAngled('flat'), [a, slot]).miterSlots!;
    const draft = mirrorMiterSlots(stored, 'width').map((s) => (s.id === 's1' ? { ...s, depth: 0.5 } : s));
    const out = lowerMiterSlots(stored, { miterSlots: draft }, 'width').miterSlots!;
    expect(out).not.toBe(stored);
    expect(out[0]).toBe(stored[0]);
    expect(out[1]).toEqual({ ...slot, depth: 0.5 });
  });

  it('a draft with none adds no key', () => {
    const stored = part().miterSlots!;
    expect('miterSlots' in lowerMiterSlots(stored, {}, 'length')).toBe(false);
    expect('miterSlots' in lowerMiterSlots(stored, { miterSlots: [] }, 'length')).toBe(false);
  });
});

describe('mirrorFeatures / mirrorPart carry the slots (frames.ts, the mirrored-instance step)', () => {
  it('a flat part mirrors along length (end flips); an upright one along width (stationFrom flips)', () => {
    expect(mirrorFeatures(part()).miterSlots).toEqual([{ ...slot, end: 'min' }]);
    expect(mirrorPart(part()).miterSlots).toEqual([{ ...slot, end: 'min' }]);
    const up = withMiterSlots(chiralAngled('upright'), [slot]);
    expect(mirrorFeatures(up).miterSlots).toEqual([{ ...slot, stationFrom: 'max' }]);
  });

  it('a slot-free part gains no key (G5)', () => {
    expect('miterSlots' in mirrorFeatures(chiralAngled('flat'))).toBe(false);
    expect('miterSlots' in mirrorPart(chiralAngled('upright'))).toBe(false);
  });
});

describe('withMiterSlots (Task 1 minor)', () => {
  it('does not mutate its input list and keeps equal-key ties in their given order', () => {
    const x: MiterSlot = { ...slot, id: 'x', end: 'max', station: 1 };
    const y: MiterSlot = { ...slot, id: 'y', end: 'min', station: 2 };
    const t1: MiterSlot = { ...slot, id: 't1', end: 'min', station: 1 };
    const t2: MiterSlot = { ...slot, id: 't2', end: 'min', station: 1 };
    const input = [x, y, t2, t1];
    const frozen = [...input];
    const out = withMiterSlots(chiralAngled('flat'), input).miterSlots!;
    expect(input).toEqual(frozen);
    expect(input.map((s) => s.id)).toEqual(['x', 'y', 't2', 't1']);
    expect(out).not.toBe(input);
    expect(out.map((s) => s.id)).toEqual(['t2', 't1', 'y', 'x']);
  });
});

describe('a THROUGH slot and a material (schema 40, inv 44)', () => {
  const through: MiterSlot = { id: 't1', end: 'max', through: true, insetFrom: 'min', inset: 0.375, short: 0.125, depth: 0.25, material: 'oak' };
  const tpart = (): Board => withMiterSlots(chiralAngled('flat'), [through]);
  it('along width it is unchanged and gains no stationFrom key', () => {
    const [m] = mirrorMiterSlots(tpart().miterSlots!, 'width');
    expect(m).toEqual(through);
    expect('stationFrom' in m!).toBe(false);
    expect('station' in m!).toBe(false);
  });
  it.each(['length', 'thickness'] as const)('along %s it flips its flag, carrying material and through', (d) => {
    const [m] = mirrorMiterSlots(tpart().miterSlots!, d);
    const flag = d === 'length' ? 'end' : 'insetFrom';
    expect(m).toEqual({ ...through, [flag]: flip(through[flag]) });
    expect(m!.material).toBe('oak');
    expect(m!.through).toBe(true);
  });
  it.each(DIMS)('mirror along %s then lower returns the stored list exactly', (d) => {
    const stored = tpart().miterSlots!;
    const lowered = lowerMiterSlots(stored, { miterSlots: mirrorMiterSlots(stored, d) }, d);
    expect(lowered.miterSlots).toBe(stored);
    expect(lowered.miterSlots![0]!.material).toBe('oak');
  });
});

describe('schema 42: a biscuit slot mirrors by the same flag flips and keeps its size (inv 44)', () => {
  const biscuit: MiterSlot = { ...slot, biscuit: '10' };
  it.each(DIMS)('along %s: flips its own flag only, keeps biscuit, lower returns the stored list', (d) => {
    const stored = withMiterSlots(chiralAngled('flat'), [biscuit]).miterSlots!;
    const [m] = mirrorMiterSlots(stored, d);
    expect(m).toEqual({ ...biscuit, [FLAG[d]]: flip(biscuit[FLAG[d]]) });
    expect(m!.biscuit).toBe('10');
    expect(lowerMiterSlots(stored, { miterSlots: mirrorMiterSlots(stored, d) }, d).miterSlots).toBe(stored);
  });
});
