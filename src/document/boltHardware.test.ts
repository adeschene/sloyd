import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { defaultBoltAndNut } from './holes';
import { boltHardwarePlan } from './boltHardware';
import type { HardwareType } from './types';
import { imperialAt } from '../units/length';

const imperial = () => createDocument('T');
const names = (p: ReturnType<typeof boltHardwarePlan>) => p!.types.map((t) => t.name);
const boltFor = (T: number, tweak: object = {}) => {
  const row = { ...defaultBoltAndNut(createBoard({ thickness: T }), false), ...tweak };
  return names(boltHardwarePlan(imperial(), row, T, false))[0];
};

describe('boltHardwarePlan (fu 1090)', () => {
  it('plans a bolt, nut and washer for 1-1/2" stock', () => {
    const b = createBoard({ thickness: 1.5 });
    const plan = boltHardwarePlan(imperial(), defaultBoltAndNut(b, false), 1.5, false)!;
    expect(names(plan)).toEqual(['5/16" × 1" hex bolts', '5/16" nuts', '5/16" washers']);
    for (const t of plan.types) {
      expect(t.packSize).toBe(1);
      expect(t.pricePerPack).toBeNull();
      for (const k of ['biscuit', 'domino', 'dowel', 'cam', 'weight']) expect(k in t).toBe(false);
    }
    expect(plan.links).toEqual(plan.types.map((t) => ({ type: t.id, count: 1 })));
  });

  it('picks the longest stock length in the window, by thickness', () => {
    expect(boltFor(1.75)).toBe('5/16" × 1-1/4" hex bolts');
    expect(boltFor(2)).toBe('5/16" × 1-1/2" hex bolts');
    expect(boltFor(4)).toBe('5/16" × 3-1/2" hex bolts');
  });

  it('several stock lengths in the window: the longest', () => {
    // T = 3, hd = 3/8, ed = 1: Lmin = 1.625 + 1/16 + 17/64 = 1.953, Lmax = 2.625; 2, 2-1/4 and 2-1/2 fit: 2-1/2 (never proud).
    expect(boltFor(3, { exitHeadDepth: 1 })).toBe('5/16" × 2-1/2" hex bolts');
  });

  it('past the table: the next whole inch, proud', () => {
    // T = 14: g = 13.125, Lmin ~ 13.453, Lmax = 13.625: no whole inch in the window, 14 >= Lmin.
    expect(boltFor(14)).toBe('5/16" × 14" hex bolts');
  });

  it('an empty window inside the table: the shortest length >= Lmin (proud)', () => {
    // T = 3.25, hd = ed = 3/8: g = 2.5, Lmin = 2.5 + 1/16 + 17/64 = 2.828, Lmax = 2.875; 2-3/4 < Lmin, 3 > Lmax.
    expect(boltFor(3.25, { headDepth: 0.375, exitHeadDepth: 0.375 })).toBe('5/16" × 3" hex bolts');
  });

  it('metric: M8 words and mm stock', () => {
    const row = defaultBoltAndNut(createBoard({ thickness: 38 / 25.4 }), true);
    const plan = boltHardwarePlan(imperial(), row, 38 / 25.4, true);
    // Document in metric units prints mm; an imperial doc would print fractions.
    const doc = { ...imperial(), units: { display: 'metric-mm' as const, precision: 16 } };
    const m = boltHardwarePlan(doc, row, 38 / 25.4, true)!;
    expect(names(m)).toEqual(['M8 × 25 mm hex bolts', 'M8 nuts', 'M8 washers']);
    expect(plan).not.toBeNull();
  });

  it('writes the length through the document units', () => {
    const doc = { ...imperial(), units: imperialAt(4) };
    const row = defaultBoltAndNut(createBoard({ thickness: 1.5 }), false);
    expect(names(boltHardwarePlan(doc, row, 1.5, false))[0]).toBe('5/16" × 1" hex bolts');
  });

  it('reuses an unmarked type of the same name', () => {
    const doc = imperial();
    const nut: HardwareType = { id: 'n1', name: '5/16" nuts', packSize: 1, pricePerPack: 2 };
    doc.hardwareTypes = [nut];
    const plan = boltHardwarePlan(doc, defaultBoltAndNut(createBoard({ thickness: 1.5 }), false), 1.5, false)!;
    expect(plan.types).toHaveLength(2);
    expect(plan.links[1]!.type).toBe('n1');
  });

  it('never reuses a marked type: a new one is uniquely named', () => {
    const doc = imperial();
    doc.hardwareTypes = [{ id: 'c1', name: '5/16" nuts', packSize: 1, pricePerPack: null, cam: true }];
    const plan = boltHardwarePlan(doc, defaultBoltAndNut(createBoard({ thickness: 1.5 }), false), 1.5, false)!;
    expect(plan.types).toHaveLength(3);
    expect(plan.types[1]!.name).not.toBe('5/16" nuts');
    expect(plan.links[1]!.type).toBe(plan.types[1]!.id);
  });

  it('is null without an exit head, and for a blind row', () => {
    const row = defaultBoltAndNut(createBoard({ thickness: 1.5 }), false);
    const { exitHead: _e, ...noExit } = row;
    expect(boltHardwarePlan(imperial(), noExit, 1.5, false)).toBeNull();
    expect(boltHardwarePlan(imperial(), { ...row, depth: 1 }, 1.5, false)).toBeNull();
  });
});
