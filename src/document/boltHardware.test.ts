import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { defaultBoltAndNut, mm } from './holes';
import { boltHardwarePlan, isBoltPresetType } from './boltHardware';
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

  const metricDoc = () => ({ ...imperial(), units: { display: 'metric-mm' as const, precision: 16 } });
  const metricBolt = (Tmm: number, tweak: object = {}) => {
    const T = mm(Tmm);
    const row = { ...defaultBoltAndNut(createBoard({ thickness: T }), true), ...tweak };
    return names(boltHardwarePlan(metricDoc(), row, T, true))[0];
  };

  it('metric: M8 words and mm stock', () => {
    // A metric document prints mm; an imperial one would print fractions.
    const row = defaultBoltAndNut(createBoard({ thickness: 38 / 25.4 }), true);
    const m = boltHardwarePlan(metricDoc(), row, 38 / 25.4, true)!;
    expect(names(m)).toEqual(['M8 × 25 mm hex bolts', 'M8 nuts', 'M8 washers']);
  });

  it('metric, an empty window: the shortest length >= Lmin, proud', () => {
    // T = 34 mm, 10 and 12 mm counterbores: g = 12, Lmin = 12 + 1.6 + 6.5 = 20.1, Lmax = 24; 20 < 20.1 and 25 > 24.
    expect(metricBolt(34)).toBe('M8 × 25 mm hex bolts');
  });

  it('the added stock lengths: 6-1/2", 11" and 85 mm (final review)', () => {
    // hd = 3/8, ed = 1/2: Lmin = T - 7/8 + 1/16 + 17/64 = T - 35/64, Lmax = T - 3/8.
    // T = 7: [6.453, 6.625] holds only 6-1/2 (6 < Lmin, 7 > Lmax).
    expect(boltFor(7)).toBe('5/16" × 6-1/2" hex bolts');
    // T = 11-1/2: [10.953, 11.125] holds only 11 (10 < Lmin, 12 > Lmax); without 11 the fallback would be 12.
    expect(boltFor(11.5)).toBe('5/16" × 11" hex bolts');
    // Metric T = 95 mm: g = 73, Lmin = 73 + 8.1 = 81.1, Lmax = 85: only 85 (80 < Lmin, 90 > Lmax).
    expect(metricBolt(95)).toBe('M8 × 85 mm hex bolts');
  });

  it('is null for a countersink head, and for a counterbore row with no headDepth', () => {
    const row = defaultBoltAndNut(createBoard({ thickness: 1.5 }), false);
    expect(boltHardwarePlan(imperial(), { ...row, head: 'countersink' }, 1.5, false)).toBeNull();
    const { headDepth: _h, ...noDepth } = row;
    expect(boltHardwarePlan(imperial(), noDepth, 1.5, false)).toBeNull();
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

  it('a marked type holding the exact name: the first use mints a suffixed type, a second reuses it', () => {
    const doc = imperial();
    doc.hardwareTypes = [{ id: 'c1', name: '5/16" nuts', packSize: 1, pricePerPack: null, cam: true }];
    const row = defaultBoltAndNut(createBoard({ thickness: 1.5 }), false);
    const first = boltHardwarePlan(doc, row, 1.5, false)!;
    expect(first.types).toHaveLength(3);
    expect(first.types[1]!.name).toBe('5/16" nuts (1)');
    const doc2 = { ...doc, hardwareTypes: [...doc.hardwareTypes, ...first.types] };
    const second = boltHardwarePlan(doc2, row, 1.5, false)!;
    expect(second.types).toHaveLength(0);
    expect(second.links.map((l) => l.type)).toEqual(first.types.map((t) => t.id));
  });

  it('prefers the exact name over a suffixed one', () => {
    const doc = imperial();
    doc.hardwareTypes = [
      { id: 'n2', name: '5/16" nuts (2)', packSize: 1, pricePerPack: null },
      { id: 'n0', name: '5/16" nuts', packSize: 1, pricePerPack: null },
    ];
    const plan = boltHardwarePlan(doc, defaultBoltAndNut(createBoard({ thickness: 1.5 }), false), 1.5, false)!;
    expect(plan.links[1]!.type).toBe('n0');
  });

  it('is null without an exit head, and for a blind row', () => {
    const row = defaultBoltAndNut(createBoard({ thickness: 1.5 }), false);
    const { exitHead: _e, ...noExit } = row;
    expect(boltHardwarePlan(imperial(), noExit, 1.5, false)).toBeNull();
    expect(boltHardwarePlan(imperial(), { ...row, depth: 1 }, 1.5, false)).toBeNull();
  });
});

describe('isBoltPresetType (fu 1090)', () => {
  const t = (name: string, extra: object = {}): HardwareType => ({ id: 'x', name, packSize: 1, pricePerPack: null, ...extra });
  it('is true for the six preset names and a (2) variant', () => {
    for (const n of ['5/16" × 1" hex bolts', '5/16" nuts', '5/16" washers', 'M8 × 25 mm hex bolts', 'M8 nuts', 'M8 washers',
      '5/16" nuts (2)', '5/16" × 1" hex bolts (2)', 'M8 washers (2)']) expect(isBoltPresetType(t(n)), n).toBe(true);
  });
  it('is false for other names and for a marked type', () => {
    for (const n of ['Hinge', '5/16" nuts extra', 'Screws']) expect(isBoltPresetType(t(n)), n).toBe(false);
    expect(isBoltPresetType(t('5/16" nuts', { cam: true }))).toBe(false);
  });
});

describe('boltHardwarePlan with a library (fu 1094)', () => {
  const lib = (id: string, name: string, more: Partial<HardwareType> = {}): HardwareType => ({ id, name, packSize: 1, pricePerPack: null, ...more });
  const row = () => defaultBoltAndNut(createBoard({ thickness: 1.5 }), false);
  const nut = lib('lib-nut', '5/16" nuts', { packSize: 100, pricePerPack: 9.5, weight: 0.02 });
  it('a library entry by the planned name is the new type, whole (id, pack, price, weight); the rest as before', () => {
    const plan = boltHardwarePlan(imperial(), row(), 1.5, false, [lib('lib-w', 'Wood screws'), nut])!;
    expect(plan.types[1]).toEqual(nut);
    expect(plan.links[1]).toEqual({ type: 'lib-nut', count: 1 });
    expect(plan.types[0]!.pricePerPack).toBeNull();
    expect(plan.types[2]!.pricePerPack).toBeNull();
  });
  it('matches ignoring case: the library name is kept', () => {
    const plan = boltHardwarePlan(imperial(), row(), 1.5, false, [lib('lib-b', '5/16" × 1" Hex Bolts', { pricePerPack: 0.4 })])!;
    // fu 1093: an adopted bolt entry with no declaration gains the planned one.
    expect(plan.types[0]).toEqual(lib('lib-b', '5/16" × 1" Hex Bolts', { pricePerPack: 0.4, bolt: { size: '5/16', length: 1 } }));
  });
  it('a project type of the name is reused, never replaced by the library entry', () => {
    const own = lib('p-nut', '5/16" nuts', { pricePerPack: 0.1 });
    const plan = boltHardwarePlan({ ...imperial(), hardwareTypes: [own] }, row(), 1.5, false, [nut])!;
    expect(plan.types.map((t) => t.name)).toEqual(['5/16" × 1" hex bolts', '5/16" washers']);
    expect(plan.links[1]).toEqual({ type: 'p-nut', count: 1 });
  });
  it('an adopted entry under another case is found again by its id: a second use mints nothing', () => {
    const libBolt = lib('lib-b', '5/16" × 1" Hex Bolts', { pricePerPack: 0.4 });
    const doc = { ...imperial(), hardwareTypes: [libBolt] };
    const plan = boltHardwarePlan(doc, row(), 1.5, false, [libBolt])!;
    expect(plan.links[0]).toEqual({ type: 'lib-b', count: 1 });
    expect(plan.types.map((t) => t.name)).toEqual(['5/16" nuts', '5/16" washers']);
  });
});

describe('names ignoring case (fu 1094 review)', () => {
  const t = (id: string, name: string): HardwareType => ({ id, name, packSize: 1, pricePerPack: null });
  const row = () => defaultBoltAndNut(createBoard({ thickness: 1.5 }), false);
  it('isBoltPresetType ignores case: a library version keeps its own', () => {
    for (const n of ['5/16" × 1" Hex Bolts', 'M8 Nuts', 'm8 washers (2)', '5/16" NUTS']) expect(isBoltPresetType(t('x', n))).toBe(true);
    expect(isBoltPresetType(t('x', 'Hinge'))).toBe(false);
  });
  it('a project type named in another case is reused, never a key-duplicate minted beside it', () => {
    const plan = boltHardwarePlan({ ...imperial(), hardwareTypes: [t('p', '5/16" NUTS')] }, row(), 1.5, false)!;
    expect(plan.links[1]).toEqual({ type: 'p', count: 1 });
    expect(plan.types.map((x) => x.name)).toEqual(['5/16" × 1" hex bolts', '5/16" washers']);
  });
  it('a library entry renamed to the planned name never links the project type that holds its id under another name', () => {
    const lib = [t('X', '5/16" nuts')];
    const plan = boltHardwarePlan({ ...imperial(), hardwareTypes: [t('X', 'Wing nuts')] }, row(), 1.5, false, lib)!;
    expect(plan.links[1]!.type).not.toBe('X');
    expect(plan.types[1]!.name).toBe('5/16" nuts');
  });
});
