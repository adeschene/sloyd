import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { defaultBoltAndNut, mm } from './holes';
import { boltFit, boltHardwarePlan, boltPick, boltRelinkPlan } from './boltHardware';
import type { Board, BoltDeclaration, HardwareType, HoleRow } from './types';

// fu 1093 (bolt length spec §2-§4). 5/16" preset: hd 3/8, ed 1/2, w 1/16, n 17/64: Lmin = T - 7/8 + 21/64, Lmax = T - 3/8.
const row = (T: number, tweak: Partial<HoleRow> = {}) => ({ ...defaultBoltAndNut(createBoard({ thickness: T }), false), ...tweak });
const in516 = (length: number): BoltDeclaration => ({ size: '5/16', length });
const imperial = () => createDocument('T');
const metricUnits = { display: 'metric-mm' as const, precision: 16 };
const t = (id: string, name: string, more: Partial<HardwareType> = {}): HardwareType => ({ id, name, packSize: 1, pricePerPack: null, ...more });

describe('boltFit and boltPick (fu 1093 §2)', () => {
  it('reads the face axis size: the row is on the thickness face', () => expect(row(1.5).face).toBe('thickness'));

  it('1-1/2": the preset picks 1", and a 1" bolt fits', () => {
    expect(boltPick(row(1.5), 1.5, '5/16')).toBe(1);
    expect(boltFit(row(1.5), 1.5, in516(1))).toBeNull();
  });

  it('2": the 1" bolt is short; the pick is 1-1/2"', () => {
    expect(boltFit(row(2), 2, in516(1))).toBe('short');
    expect(boltPick(row(2), 2, '5/16')).toBe(1.5);
  });

  it('1-1/4": the 1" bolt stands out; the pick is 3/4"', () => {
    expect(boltFit(row(1.25), 1.25, in516(1))).toBe('long');
    expect(boltPick(row(1.25), 1.25, '5/16')).toBe(0.75);
  });

  it('a bolt still in its window after a thickness change says nothing (no nagging)', () => {
    // From 1-1/2" to 1-7/16": Lmin 0.8906, Lmax 1.0625; the 1" bolt is still in the window.
    expect(boltFit(row(1.4375), 1.4375, in516(1))).toBeNull();
  });

  it('exactly at Lmin fits (the boundary is inclusive)', () => {
    // Lmin = 1 at T = 1 + 7/8 - 21/64 = 1.546875.
    expect(boltFit(row(1.546875), 1.546875, in516(1))).toBeNull();
    expect(boltFit(row(1.546875 + 1 / 64), 1.546875 + 1 / 64, in516(1))).toBe('short');
  });

  it('longer than the pick but inside the window fits (the long clause needs BOTH halves)', () =>
    expect(boltFit(row(1.5), 1.5, in516(1.1))).toBeNull()); // Lmax 1.125, pick 1

  it('exactly at Lmax fits, though longer than the pick', () => expect(boltFit(row(1.5), 1.5, in516(1.125))).toBeNull()); // Lmax 1-1/8, pick 1

  it('an empty window: the proud pick, and anything no longer than it, is not flagged; longer is', () => {
    // T 3.25, hd = ed = 3/8: Lmin 2.828, Lmax 2.875; the pick is 3 (proud). 3 > Lmax but not > pick: null.
    const r = row(3.25, { headDepth: 0.375, exitHeadDepth: 0.375 });
    expect(boltPick(r, 3.25, '5/16')).toBe(3);
    expect(boltFit(r, 3.25, in516(3))).toBeNull();
    expect(boltFit(r, 3.25, in516(3.25))).toBe('long');
  });

  it('is null on a row that is no longer a bolt row', () => {
    expect(boltFit(row(2, { exitHead: undefined, exitHeadDepth: undefined, exitHeadDiameter: undefined }), 2, in516(1))).toBeNull();
    expect(boltFit(row(2, { depth: 1 }), 2, in516(1))).toBeNull();
    expect(boltPick(row(2, { head: 'countersink' }), 2, '5/16')).toBeNull();
  });

  it('judges in the DECLARED size\'s table, whatever the row was drawn for', () => {
    // M8 allowances: w 1.6 mm, n 6.5 mm. T 38 mm, hd 3/8 (9.525 mm), ed 1/2 (12.7 mm): Lmin = 23.875 mm, Lmax = 28.475 mm: 25 fits.
    const T = mm(38);
    expect(boltFit(row(T), T, { size: 'M8', length: mm(25) })).toBeNull();
    expect(boltFit(row(T), T, { size: 'M8', length: mm(20) })).toBe('short');
    expect(boltFit(row(T), T, { size: 'M8', length: mm(30) })).toBe('long');
  });
});

describe('boltHardwarePlan declares the bolt (fu 1093 §3)', () => {
  it('a new bolt type carries its declaration; the nut and washer do not', () => {
    const plan = boltHardwarePlan(imperial(), row(1.5), 1.5, false)!;
    expect(plan.types[0]!.bolt).toEqual(in516(1));
    expect('bolt' in plan.types[1]!).toBe(false);
    expect('bolt' in plan.types[2]!).toBe(false);
    expect(plan.declare).toEqual([]);
  });

  it('metric: an M8 declaration', () => {
    const doc = { ...imperial(), units: metricUnits };
    const T = mm(38);
    const plan = boltHardwarePlan(doc, { ...defaultBoltAndNut(createBoard({ thickness: T }), true) }, T, true)!;
    expect(plan.types[0]!.bolt).toEqual({ size: 'M8', length: mm(25) });
  });

  it('a library entry keeps its own equal declaration, and its weight comes after', () => {
    const entry = t('lib-b', '5/16" × 1" hex bolts', { bolt: in516(1), weight: 0.05 });
    const plan = boltHardwarePlan(imperial(), row(1.5), 1.5, false, [entry])!;
    expect(plan.types[0]).toBe(entry);
  });

  it('a reused undeclared project type gains the declaration (declare), and is linked', () => {
    const doc = { ...imperial(), hardwareTypes: [t('p', '5/16" × 1" hex bolts')] };
    const plan = boltHardwarePlan(doc, row(1.5), 1.5, false)!;
    expect(plan.links[0]).toEqual({ type: 'p', count: 1 });
    expect(plan.declare).toEqual([{ id: 'p', bolt: in516(1) }]);
  });

  it('a reused type with the same declaration: nothing declared', () => {
    const doc = { ...imperial(), hardwareTypes: [t('p', '5/16" × 1" hex bolts', { bolt: in516(1) })] };
    const plan = boltHardwarePlan(doc, row(1.5), 1.5, false)!;
    expect(plan.links[0]!.type).toBe('p');
    expect(plan.declare).toEqual([]);
  });

  it('a type named the planned bolt but declaring ANOTHER is skipped: a fresh uniquely named type', () => {
    const doc = { ...imperial(), hardwareTypes: [t('p', '5/16" × 1" hex bolts', { bolt: in516(2) })] };
    const plan = boltHardwarePlan(doc, row(1.5), 1.5, false)!;
    expect(plan.links[0]!.type).not.toBe('p');
    expect(plan.types[0]).toMatchObject({ name: '5/16" × 1" hex bolts (1)', bolt: in516(1) });
  });

  it('a library entry declaring another bolt is skipped too', () => {
    const plan = boltHardwarePlan(imperial(), row(1.5), 1.5, false, [t('lib-b', '5/16" × 1" hex bolts', { bolt: in516(2) })])!;
    expect(plan.types[0]!.id).not.toBe('lib-b');
    expect(plan.types[0]!.bolt).toEqual(in516(1));
  });

  it('the type minted beside a skipped library entry does not take its name, in any case (fu 1096)', () => {
    for (const libName of ['5/16" × 1" hex bolts', '5/16" × 1" Hex Bolts']) {
      const plan = boltHardwarePlan(imperial(), row(1.5), 1.5, false, [t('lib-b', libName, { bolt: in516(2) })])!;
      expect(plan.types[0]!.name).toBe('5/16" × 1" hex bolts (1)');
    }
  });

  it('a library entry that is adopted, or none at all, leaves the name as planned (fu 1096)', () => {
    expect(boltHardwarePlan(imperial(), row(1.5), 1.5, false, [t('lib-b', '5/16" × 1" hex bolts', { bolt: in516(1) })])!.types[0]!.name)
      .toBe('5/16" × 1" hex bolts');
    expect(boltHardwarePlan(imperial(), row(1.5), 1.5, false, [t('lib-n', 'Wing nuts', { bolt: in516(2) })])!.types[0]!.name)
      .toBe('5/16" × 1" hex bolts');
  });
});

describe('boltRelinkPlan (fu 1093 §4)', () => {
  const board = (T: number, r: HoleRow): Board => ({ ...createBoard({ id: 'b', thickness: T }), holes: [r] });
  const stale = t('s', '5/16" × 1" hex bolts', { bolt: in516(1) });

  it('a short bolt: plans the pick as a new declared type', () => {
    const p = boltRelinkPlan({ ...imperial(), hardwareTypes: [stale] }, board(2, { ...row(2), id: 'r' }), 'r', 's')!;
    expect(p.pick).toBe(1.5);
    expect(p.types[0]).toMatchObject({ name: '5/16" × 1-1/2" hex bolts', bolt: in516(1.5) });
    expect(p.to).toBe(p.types[0]!.id);
  });

  it('null while the bolt fits, for an undeclared type, and for an unknown row', () => {
    const doc = { ...imperial(), hardwareTypes: [stale, t('u', 'Bolts')] };
    expect(boltRelinkPlan(doc, board(1.5, { ...row(1.5), id: 'r' }), 'r', 's')).toBeNull();
    expect(boltRelinkPlan(doc, board(2, { ...row(2), id: 'r' }), 'r', 'u')).toBeNull();
    expect(boltRelinkPlan(doc, board(2, { ...row(2), id: 'r' }), 'x', 's')).toBeNull();
  });

  it('skips a type declaring another bolt: a renamed stale type is never its own replacement', () => {
    const renamed = t('s', '5/16" × 1-1/2" hex bolts', { bolt: in516(1) });
    const p = boltRelinkPlan({ ...imperial(), hardwareTypes: [renamed] }, board(2, { ...row(2), id: 'r' }), 'r', 's')!;
    expect(p.to).not.toBe('s');
    expect(p.types[0]).toMatchObject({ name: '5/16" × 1-1/2" hex bolts (1)', bolt: in516(1.5) });
  });

  it('after a units switch to mm, reuses the inch-named type the preset made', () => {
    const made = t('m', '5/16" × 1-1/2" hex bolts', { bolt: in516(1.5) });
    const doc = { ...imperial(), units: metricUnits, hardwareTypes: [stale, made] };
    const p = boltRelinkPlan(doc, board(2, { ...row(2), id: 'r' }), 'r', 's')!;
    expect(p.to).toBe('m');
    expect(p.types).toEqual([]);
  });
});

describe('the note reads in the bolt size\'s own system (fu 1095)', () => {
  it('both sentences and the button, either way round', async () => {
    const { boltFitText, boltUseLabel } = await import('./holeText');
    const inch = createDocument('T').units;
    expect(boltFitText('long', mm(30), inch, 'M8')).toBe('This 30 mm bolt now stands out past the far counterbore.');
    expect(boltFitText('short', mm(30), inch, 'M8')).toBe('This 30 mm bolt is now too short to take the washer and nut.');
    expect(boltUseLabel(mm(25), inch, 'M8')).toBe('Use 25 mm bolts');
    expect(boltFitText('long', 1.5, metricUnits, '5/16')).toBe('This 1-1/2" bolt now stands out past the far counterbore.');
    expect(boltUseLabel(1.25, metricUnits, '5/16')).toBe('Use 1-1/4" bolts');
  });
});
