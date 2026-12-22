import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, SloydDocument } from './document';
import { BOX, boxParts, FRAME, frameParts, rail, stile } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import { applySplines, biscuitJoints, splineFills, splineJoints, splinePlan, writePlanned, type SplineFields } from './splines';
import { buildCutList } from './cutlist';
import { applyBiscuits, biscuitAgainPlan, biscuitPlan, type RemovePlan } from './biscuits';
import { applyKeys, keyFills, keyJoints, keyPlan, type KeyFields } from './keyedMiters';
import { KEEP, keyAgainPlan, removeKeysPlan, removeSplinesPlan, splineAgainPlan } from './miterAgain';
import { miterSlotFaults } from './miterSlotFaults';
import { miterKeyFaults } from './miterKeyFaults';
import { miterKeysOf } from './miterKeys';
import { miterSlotsOf } from './miterSlots';
import { slotBehindKerf } from './keySlots';
import { keyFault, keySlotInTheWay, splineKeysInTheWay } from './keyText';
import { biscuitKeysInTheWay } from './biscuitText';

// fu 802: keys together with a spline or biscuits on one miter. Numbers by hand on `splineFixtures.ts`: the 45° frame (1 1/2" x 3/4")
// and the case box (height 4").

const METRIC = { units: { display: 'metric-mm', precision: 16 } } as const;
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('T'), boards, ...over });
const KEYS: KeyFields = { count: null, kerf: null, depth: null, material: null };
const SPLINE: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const BISCUITS = { size: null, count: null };
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
const spline = (d: SloydDocument, ids: string[], f: Partial<SplineFields> = {}) => applySplines(d, ok(splinePlan(d, ids, { ...SPLINE, ...f })));
const key = (d: SloydDocument, ids: string[], f: Partial<KeyFields> = {}) => applyKeys(d, ok(keyPlan(d, ids, { ...KEYS, ...f })));
const biscuit = (d: SloydDocument, ids: string[], f = {}) => applyBiscuits(d, ok(biscuitPlan(d, ids, { ...BISCUITS, ...f })));
const splineAgain = (d: SloydDocument, ids: string[]) => applySplines(d, ok(splineAgainPlan(d, ids, { ...SPLINE, count: null, through: null, material: KEEP })));
const keyAgain = (d: SloydDocument, ids: string[]) => applyKeys(d, ok(keyAgainPlan(d, ids, { ...KEYS, material: KEEP })));
const slots = (d: SloydDocument) => worldParts(d).map((b) => miterSlotsOf(b).map(({ id: _, ...s }) => s));
const depths = (d: SloydDocument) => [...new Set(worldParts(d).flatMap((b) => miterKeysOf(b).map((k) => k.depth)))];

/** Both joints read at all four corners, and nothing faulted. */
function sound(d: SloydDocument, kind: 'spline' | 'biscuit') {
  const flat = flatDocument(d);
  expect(keyJoints(flat)).toHaveLength(4);
  expect((kind === 'spline' ? splineJoints(flat) : biscuitJoints(flat))).toHaveLength(4);
  for (const b of worldParts(d)) {
    expect(miterSlotsOf(b).flatMap((s) => miterSlotFaults(b, s, d.bandTypes))).toEqual([]);
    expect(miterKeysOf(b).flatMap((k) => miterKeyFaults(b, k, d.bandTypes))).toEqual([]);
  }
}

describe('keys on a splined or biscuited miter (fu 802)', () => {
  it('frame, stopped spline: the key stops 1/8" short of the slot, in inches and in mm', () => {
    for (const over of [{}, METRIC]) {
      const s = spline(docOf(frameParts(), over), FRAME);
      const at = (worldParts(s)[0]!.miterSlots![0]! as { station: number }).station;
      const d = key(s, FRAME);
      sound(d, 'spline');
      expect(depths(d)).toHaveLength(1);
      expect(depths(d)[0]).toBeCloseTo(at - ('units' in over ? 3 / 25.4 : 1 / 8), 9);
    }
  });

  it('3/4" box, stopped or through spline: 5/16" deep (the slot\'s near side 0.468" from the corner, less 1/8")', () => {
    for (const through of [false, true]) {
      const d = key(spline(docOf(boxParts(0.75)), BOX, { through }), BOX);
      sound(d, 'spline');
      expect(depths(d)).toEqual([5 / 16]);
    }
  });

  it('1/2" box: Auto would leave a 1/8" key, so it refuses; typed, it is cut', () => {
    const s = spline(docOf(boxParts(0.5)), BOX);
    expect(keyPlan(s, BOX, KEYS)).toMatch(/^The spline slots in the miter at .* leave no room for the key kerfs/);
    sound(key(s, BOX, { depth: 1 / 8 }), 'spline');
  });

  it('a frame\'s through spline is in line with one key at any depth, and clear of two', () => {
    const s = spline(docOf(frameParts()), FRAME, { through: true });
    expect(keyPlan(s, FRAME, KEYS)).toBe(keySlotInTheWay('Left', 'max', 'through'));
    const d = key(s, FRAME, { count: 2 });
    sound(d, 'spline');
    expect(depths(d)).toEqual([3 / 4]);
  });

  it('a typed depth that reaches the slot names the slot, not another cut', () => {
    expect(keyPlan(spline(docOf(frameParts()), FRAME), FRAME, { ...KEYS, depth: 1 })).toBe(keySlotInTheWay('Left', 'max', 'spline'));
  });

  it('biscuits, box and wide frame', () => {
    const box = biscuit(docOf(boxParts(0.75)), BOX);
    const d = key(box, BOX);
    sound(d, 'biscuit');
    expect(depths(d)[0]).toBeLessThan(0.47);
    expect(depths(d)[0]).toBeGreaterThanOrEqual(1 / 4);
  });
});

describe('a spline or biscuits on a keyed miter (fu 802)', () => {
  it('frame: the long point\'s stop is the key\'s depth and 1/8" (3 mm)', () => {
    for (const [over, depth, gap] of [[{}, 3 / 4, 1 / 8], [METRIC, 19 / 25.4, 3 / 25.4]] as const) {
      const k = key(docOf(frameParts(), over), FRAME);
      expect(depths(k)[0]).toBeCloseTo(depth, 9);
      const d = spline(k, FRAME);
      sound(d, 'spline');
      expect((worldParts(d)[0]!.miterSlots![0]! as { station: number }).station).toBeCloseTo(depth + gap, 9);
    }
  });

  it('a narrow frame has no run left past the key', () => {
    const k = key(docOf(frameParts()), FRAME, { depth: 1.75 });
    expect(splinePlan(k, FRAME, SPLINE)).toBe(splineKeysInTheWay('Left', 'max'));
  });

  it('box: deep keys run across the slot (refused, stopped or through); shallow ones clear it', () => {
    const deep = key(docOf(boxParts(0.75)), BOX);
    for (const through of [false, true]) expect(splinePlan(deep, BOX, { ...SPLINE, through })).toMatch(/^The key kerfs in the miter at .* leave no room for the spline/);
    expect(biscuitPlan(deep, BOX, BISCUITS)).toMatch(/^The key kerfs in the miter at .* leave no room for the biscuits/);
    const shallow = key(docOf(boxParts(0.75)), BOX, { depth: 1 / 4 });
    sound(spline(shallow, BOX), 'spline');
    sound(biscuit(shallow, BOX), 'biscuit');
  });

  it('Auto takes a smaller biscuit where the keys leave no run for the larger', () => {
    const sizes: string[] = [];
    for (let w = 1.5; w <= 4; w += 1 / 16) {
      const doc = docOf([stile('L', 'Left', 0, -1, { width: w }), rail('T', 'Top', true, { width: w })]);
      const [bare, keyed] = [biscuitPlan(doc, ['L', 'T'], BISCUITS), biscuitPlan(key(doc, ['L', 'T']), ['L', 'T'], BISCUITS)];
      if (typeof bare !== 'string' && typeof keyed !== 'string' && bare.size !== keyed.size) sizes.push(`${bare.size}>${keyed.size}`);
    }
    expect([...new Set(sizes)]).toEqual(['10>0', '20>10', '20>0'].filter((x) => sizes.includes(x)));
    expect(sizes.length).toBeGreaterThan(0);
  });

  it('a frame too small for a biscuit or a spline without its keys does not blame the keys', () => {
    const k = key(docOf(frameParts()), FRAME);
    for (const size of ['0', '10', '20'] as const) {
      const bare = biscuitPlan(docOf(frameParts()), FRAME, { size, count: null });
      if (typeof bare === 'string') expect(biscuitPlan(k, FRAME, { size, count: null })).toBe(bare);
    }
    expect(biscuitPlan(k, FRAME, { size: '20', count: null })).toMatch(/too small/);
    const many = { ...SPLINE, count: 8, stops: [null, 1.5] as [null, number] };
    expect(splinePlan(k, FRAME, many)).toBe(splinePlan(docOf(frameParts()), FRAME, many));
  });

  it('a frame too narrow for a biscuit past its keys names the keys', () => {
    const wide = docOf(frameParts());
    expect(biscuitPlan(key(wide, FRAME), FRAME, { size: 'FF', count: null })).toBe(biscuitKeysInTheWay('Left', 'max'));
  });
});

describe('only what is in line counts (fu 802)', () => {
  it('two slots along the run: the nearer one limits the key', () => {
    const s = spline(docOf(frameParts()), FRAME, { count: 2 });
    const from = Math.min(...worldParts(s)[0]!.miterSlots!.filter((x) => x.end === 'max').map((x) => (x as { station: number }).station));
    const d = key(s, FRAME);
    sound(d, 'spline');
    expect(depths(d)).toEqual([from - 1 / 8]);
  });

  it('a wall under 1/16" beside the slot counts as in line', () => {
    // Two keys at 1/8" and 1/2" (1/8" wide), a through spline centred on 3/4": 1/8" wide it stands 1/16" off, 3/16" wide 1/32".
    expect(keyPlan(spline(docOf(frameParts()), FRAME, { through: true, kerf: 3 / 16 }), FRAME, { ...KEYS, count: 2 })).toBe(keySlotInTheWay('Left', 'max', 'through'));
  });

  it('keys on both sides of the spline leave its stops alone', () => {
    const plain = spline(docOf(frameParts()), FRAME);
    const d = spline(key(docOf(frameParts()), FRAME, { count: 2 }), FRAME);
    sound(d, 'spline');
    expect(slots(d)).toEqual(slots(plain));
  });

  it('box: one deep key between two slots', () => {
    const d = spline(key(docOf(boxParts(0.75)), BOX, { count: 1 }), BOX, { count: 2 });
    sound(d, 'spline');
    expect(slots(d)).toEqual(slots(spline(docOf(boxParts(0.75)), BOX, { count: 2 })));
  });

  it('a bore in the kerf\'s way is still named as one, slot or no slot', () => {
    const bored = frameParts().map((b) => (b.id !== 'L' ? b : { ...b, holes: [{ id: 'h', face: 'width' as const, from: 'min' as const, diameter: 0.25, depth: 0.25, along: 'length' as const, alongFrom: 'max' as const, station: 0.3125, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.375 }] }));
    const s = spline(docOf(frameParts()), FRAME);
    const d = { ...s, boards: s.boards.map((b) => (b.id === 'L' ? { ...b, holes: bored[0]!.holes } : b)) } as SloydDocument;
    expect(keyPlan(d, FRAME, { ...KEYS, depth: 1 / 4 })).toBe(keyFault('Left', 'max', 'meets'));
  });

  it('a typed stop is the user\'s: into the key it says which stop to raise, past it any length is cut', () => {
    const k = key(docOf(frameParts()), FRAME);
    expect(splinePlan(k, FRAME, { ...SPLINE, stops: [1 / 2, null] })).toMatch(/raise the stop at the long point/);
    sound(spline(k, FRAME, { stops: [1.8125, null] }), 'spline');
  });

  it('biscuits keep 1/8" past the key on every frame width they fit', () => {
    let fitted = 0;
    let least = Infinity;
    for (let w = 1.5; w <= 4; w += 1 / 16) {
      const parts = [stile('L', 'Left', 0, -1, { width: w }), rail('T', 'Top', true, { width: w })];
      const k = key(docOf(parts), ['L', 'T']);
      const p = biscuitPlan(k, ['L', 'T'], BISCUITS);
      if (typeof p === 'string') continue;
      fitted += 1;
      for (const b of p.parts.values()) for (const x of b.miterSlots!) least = Math.min(least, slotBehindKerf(b, x.end, 0.3125, 0.125, 1 / 16)!.from - b.miterKeys![0]!.depth);
    }
    expect(fitted).toBeGreaterThan(10);
    expect(least).toBeGreaterThanOrEqual(1 / 8 - 1 / 32);   // the station is rounded to the nearest 1/16"
    expect(least).toBeLessThan(1 / 4);
  });
});

describe('what reads the two together (fu 802)', () => {
  const both = () => key(spline(docOf(frameParts()), FRAME, { material: 'walnut' }), FRAME, { material: 'oak' });

  it('the cut list has a Splines and a Keys block, four of each; the weight carries both woods', () => {
    const d = both();
    const list = buildCutList(flatDocument(d));
    const alone = buildCutList(flatDocument(spline(docOf(frameParts()), FRAME, { material: 'walnut' })));
    expect(list.splines).toEqual(alone.splines);
    expect(list.keys!.rows.reduce((n, r) => n + r.qty, 0)).toBe(4);
    const flat = flatDocument(d);
    expect(splineFills(flat).size).toBe(4);
    expect(keyFills(flat).size).toBe(4);
  });

  it('Remove splines leaves the keys, Remove keys the splines', () => {
    const d = both();
    const noSpline = writePlanned(d, (removeSplinesPlan(d, FRAME) as RemovePlan).parts);
    expect(splineJoints(flatDocument(noSpline))).toHaveLength(0);
    expect(keyJoints(flatDocument(noSpline))).toHaveLength(4);
    const noKeys = writePlanned(d, (removeKeysPlan(d, FRAME) as RemovePlan).parts);
    expect(keyJoints(flatDocument(noKeys))).toHaveLength(0);
    expect(splineJoints(flatDocument(noKeys))).toHaveLength(4);
  });

  it('in a mirrored assembly the stored numbers are the unmirrored one\'s', () => {
    const placed = (mirrored: boolean) => {
      const d0 = docOf([], { definitions: [{ id: 'd', boards: frameParts(), instances: [], hardware: [] }],
        instances: [{ id: 'i', name: 'F', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
      const ids = worldParts(d0).map((b) => b.id);
      const d = key(spline(d0, ids), ids);
      sound(d, 'spline');
      return (d.definitions[0]!.boards as Board[]).map((b) => [b.miterSlots!, b.miterKeys!].map((xs) => xs.map(({ id: _, ...x }) => x)));
    };
    const [a, b] = [placed(false), placed(true)];
    expect(JSON.stringify(b, (_k, v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v))).toBe(JSON.stringify(a, (_k, v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v)));
  });

  it('a case corner\'s off-centre slot: the key reads the slot\'s own place', () => {
    // Across 9/16" from the inside face puts the slot nearer the corner than centred, so the key is shallower than 5/16".
    const d = key(spline(docOf(boxParts(1)), BOX, { across: 3 / 4 }), BOX);
    const centred = key(spline(docOf(boxParts(1)), BOX), BOX);
    sound(d, 'spline');
    expect(depths(d)[0]).toBeLessThan(depths(centred)[0]!);
  });
});

describe('again does not drift (fu 802)', () => {
  it('spline, key, spline again, key again: every slot and depth where it was', () => {
    for (const over of [{}, METRIC]) for (const [parts, ids] of [[frameParts(), FRAME], [boxParts(0.75), BOX]] as const) {
      const s = spline(docOf([...parts], over), [...ids]);
      const k = key(s, [...ids]);
      const s2 = splineAgain(k, [...ids]);
      expect(slots(s2)).toEqual(slots(s));
      const k2 = keyAgain(s2, [...ids]);
      expect(depths(k2)).toEqual(depths(k));
      sound(k2, 'spline');
    }
  });

  it('biscuits, key, biscuit again, on every frame width, in inches and in mm', () => {
    const moved: string[] = [];
    let kept = 0;
    for (const over of [{}, METRIC]) for (let w = 1.5; w <= 6; w += 1 / 8) {
      const doc = docOf([stile('L', 'Left', 0, -1, { width: w }), rail('T', 'Top', true, { width: w })], over);
      const b0 = biscuitPlan(doc, ['L', 'T'], BISCUITS);
      if (typeof b0 === 'string') continue;
      const b = applyBiscuits(doc, b0);
      const p = keyPlan(b, ['L', 'T'], KEYS);
      if (typeof p === 'string') { expect(p).toBe(keySlotInTheWay('Left', 'max', 'biscuit')); continue; }
      const k = applyKeys(b, p);
      const again = biscuitAgainPlan(k, ['L', 'T'], BISCUITS);
      if (typeof again === 'string' || JSON.stringify(slots(applyBiscuits(k, again))) !== JSON.stringify(slots(b))) moved.push(`${w} ${Object.keys(over)} ${typeof again === 'string' ? again : 'moved'}`);
      else kept += 1;
    }
    expect(moved).toEqual([]);
    expect(kept).toBeGreaterThan(40);
  });

  it('biscuits, key, biscuit again on a box', () => {
    const b = biscuit(docOf(boxParts(0.75)), BOX);
    const again = applyBiscuits(key(b, BOX), ok(biscuitAgainPlan(key(b, BOX), BOX, { size: null, count: null })));
    expect(slots(again)).toEqual(slots(b));
  });
});
