import { describe, expect, it } from 'vitest';
import type { Board, MiterSlot } from './types';
import { miterSlotKeyText, miterSlotLine, miterSlotPropertiesLine, slotFaultNote, splineRowLine, splinedMiterKeyText } from './splineText';
import { IMPERIAL, imperialAt, formatLength, type Units } from '../units/length';

// Through splines Task 9: the through words, hard-coded; the stopped lines are byte for byte as before.
const through: MiterSlot = { id: 't', end: 'max', through: true, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.375 };
const stopped: MiterSlot = { id: 's', end: 'min', stationFrom: 'min', station: 0.5, long: 1.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.375 };
// A bare part has no end miter, so every slot line carries the `no-miter` check: asserted whole (the base text is the claim).
const CHECK = ' — check: has no single miter to sit in';
const part = (s: MiterSlot[]): Board => ({ id: 'P', name: 'Rail', length: 10, width: 3, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'pine',
  cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [], miterSlots: s } as unknown as Board);

describe('through slot words', () => {
  it('the bench line', () => {
    expect(miterSlotLine(part([]), through, IMPERIAL)).toBe(`Through spline slot 1/8", 3/8" deep, in the miter at the length max end${CHECK}`);
  });
  it('the Plans key', () => { expect(miterSlotKeyText(through, IMPERIAL)).toBe('Through spline slot 1/8", 3/8" deep'); });
  it('Properties, with and without a picked material', () => {
    expect(miterSlotPropertiesLine(part([]), through, IMPERIAL, undefined, undefined)).toBe(`Through spline slot 1/8", 3/8" deep, in the miter at the length max end${CHECK}`);
    expect(miterSlotPropertiesLine(part([]), { ...through, material: 'walnut' }, IMPERIAL, undefined, 'Walnut')).toBe(`Through spline slot 1/8", 3/8" deep, in the miter at the length max end, Walnut spline${CHECK}`);
  });
  it('Properties: a stopped slot is unchanged without a material, and names one with it', () => {
    expect(miterSlotPropertiesLine(part([]), stopped, IMPERIAL, undefined, undefined)).toBe(miterSlotLine(part([]), stopped, IMPERIAL));
    expect(miterSlotPropertiesLine(part([]), { ...stopped, material: 'walnut' }, IMPERIAL, undefined, 'Walnut')).toBe(`${miterSlotLine(part([]), stopped, IMPERIAL).replace(CHECK, '')}, Walnut spline${CHECK}`);
  });
  it('the stopped lines are unchanged', () => {
    expect(miterSlotLine(part([]), stopped, IMPERIAL)).toBe('Spline slot 1-1/2" × 1/8", 3/8" deep, in the miter at the length min end' + CHECK);
    expect(miterSlotKeyText(stopped, IMPERIAL)).toBe('Spline slot 1-1/2" × 1/8", 3/8" deep');
  });
  it('a kept fault on a through slot', () => {
    const p = part([through]);
    expect(slotFaultNote('Rail', p, through, 'meets')).toBe("Rail's through spline slot in the miter at the length max end runs into another cut, hole or joint.");
  });
});

describe('a through spline blank never prints short (C9)', () => {
  const row = (long: number, units = IMPERIAL) => splineRowLine(1, { long, width: 0.75, short: 0.125, through: true }, 'Pine', units);
  it('rounds the long UP at the display precision', () => {
    expect(row(4.01)).toBe('1 × 4-1/16" × 3/4" × 1/8", Pine, grain across the joint, trim flush');
    expect(row(4.01, imperialAt(4))).toBe('1 × 4-1/4" × 3/4" × 1/4", Pine, grain across the joint, trim flush');
  });
  it('a stopped row prints the nearest, as before', () => {
    expect(splineRowLine(1, { long: 4.01, width: 0.75, short: 0.125 }, 'Pine', IMPERIAL)).toBe('1 × 4" × 3/4" × 1/8", Pine, grain across the joint');
  });
});

describe('splinedMiterKeyText (slot joint callouts §4.1)', () => {
  const st = (id: string): MiterSlot => ({ ...stopped, id, long: 2, depth: 0.5 });
  const th = (id: string): MiterSlot => ({ ...through, id, depth: 0.5 });
  const MM: Units = { display: 'metric-mm', precision: 16 } as Units;
  it('imperial', () => {
    expect(splinedMiterKeyText([st('a'), st('b')], IMPERIAL)).toBe('Splined miter, 2 slots 2" × 1/8", 1/2" deep');
    expect(splinedMiterKeyText([st('a')], IMPERIAL)).toBe('Splined miter, 1 slot 2" × 1/8", 1/2" deep');
    expect(splinedMiterKeyText([th('a')], IMPERIAL)).toBe('Splined miter, through slot 1/8", 1/2" deep');
    expect(splinedMiterKeyText([th('a'), th('b')], IMPERIAL)).toBe('Splined miter, 2 through slots 1/8", 1/2" deep');
  });
  it('metric', () => {
    const f = (n: number) => formatLength(n, MM);
    expect(splinedMiterKeyText([st('a'), st('b')], MM)).toBe(`Splined miter, 2 slots ${f(2)} × ${f(0.125)}, ${f(0.5)} deep`);
    expect(splinedMiterKeyText([th('a')], MM)).toBe(`Splined miter, through slot ${f(0.125)}, ${f(0.5)} deep`);
  });
});
