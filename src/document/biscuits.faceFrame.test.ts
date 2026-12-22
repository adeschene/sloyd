import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { BiscuitSize, Board, SloydDocument } from './types';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitSlotsOf } from './biscuitSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { hardwareTotals } from './hardware';
import { AUTO_IMPERIAL, AUTO_METRIC, allowanceFor, biscuitJoints } from './splines';
import { flatDocument } from './tree';
import { applyBiscuits, applyButtBiscuits, biscuitPlan, buttBiscuitPlan, type BiscuitFields, type ButtPlan } from './biscuits';
import { biscuitTooSmall, buttPickSmall, buttTooShortFor } from './biscuitText';
import { rail, stile } from './splineFixtures';

/*
 * Face-frame biscuits Task 3 (spec §5): FF and H9 in both planners. Expected numbers are spec §5.2's table, re-derived by hand
 * (never read off the planner): an FF's chord 1.358" (34.49 mm), an H9's 1.6975" (43.12 mm); the small sizes' stop allowance the
 * wall, 1/16" (metric 1 mm), and on this stile edge the stop need before the allowance is 0 (measured, Step 1: with the 1/8"
 * allowance both stops read exactly 1/8"), so each stop is 1/16" (1 mm).
 *   FF at 1 1/2": 1.358 + 2/16 = 1.483" ≤ 1.5 (metric 34.49 + 2 = 36.49 ≤ 38.1): one FF.
 *   H9 at 1 1/2": 1.6975 + 2/16 = 1.8225" → 1-7/8" (metric 43.12 + 2 = 45.12 → 46 mm): too narrow.
 */

const T = 0.75;
const AUTO: BiscuitFields = { size: null, count: null };
const METRIC = { units: { display: 'metric-mm', precision: 16 } } as const;
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
/** `biscuits.butt.test.ts`' face-frame pair: a rail `w` wide on edge, its end on a 1 1/2" × 3/4" stile's edge; `z` moves both. */
const pairParts = (w: number, z = 0, tag = '') => [
  createBoard({ id: `S${tag}`, name: `Left stile${tag}`, length: 30, width: 1.5, thickness: T, posture: 'upright', position: [0, 0, z] }),
  createBoard({ id: `R${tag}`, name: `Top rail${tag}`, length: 20, width: w, thickness: T, posture: 'on-edge', position: [1.5, 30 - w, z] }),
];
const pair = (w: number, over: Partial<SloydDocument> = {}) => docOf(pairParts(w), over);

function plan(doc: SloydDocument, f: BiscuitFields, ids = ['S', 'R']): ButtPlan {
  const p = buttBiscuitPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
/** The written document: every face slot fault-free, and `biscuitJoints` one face pair per joint of `size` (`want` pairs). */
function joinedFace(doc: SloydDocument, p: ButtPlan, size: BiscuitSize, want: number) {
  const after = applyButtBiscuits(doc, p);
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const s of biscuitSlotsOf(b)) expect(biscuitSlotFaults(b, s, after.bandTypes)).toEqual([]);
  const pairs = biscuitJoints(flat).flatMap((j) => j.pairs).filter((x) => x.kind === 'face');
  expect(pairs.length).toBe(want);
  expect(pairs.every((x) => x.size === size)).toBe(true);
  return after;
}

describe('allowanceFor (spec §5.2, C4, C8)', () => {
  it('the standard sizes keep rules.allowance; FF and H9 take the wall (imperial) or 1 mm (metric)', () => {
    for (const z of ['0', '10', '20'] as const) {
      expect(allowanceFor(AUTO_IMPERIAL, z)).toBe(2 / 16);
      expect(allowanceFor(AUTO_METRIC, z)).toBe(3 / 25.4);
    }
    for (const z of ['FF', 'H9'] as const) {
      expect(allowanceFor(AUTO_IMPERIAL, z)).toBe(1 / 16);
      expect(allowanceFor(AUTO_METRIC, z)).toBe(1 / 25.4);
    }
  });
});

describe('Biscuit the joints at FF and H9 (spec §5.1–5.3)', () => {
  for (const [label, over] of [['imperial', {}], ['metric', METRIC]] as const) {
    for (const w of [1.5, 2, 2.5]) {
      it(`FF on a ${w}" rail (${label}): one FF, slots fault-free, the pair recognised`, () => {
        const doc = pair(w, over);
        const p = plan(doc, { size: 'FF', count: null });
        expect(p.skipped).toEqual([]);
        expect(p.joints).toBe(1);
        expect(p.sizes).toEqual(['FF']);
        expect(biscuitSlotsOf(p.parts.get('R')!).map((s) => s.biscuit)).toEqual(['FF']);
        joinedFace(doc, p, 'FF', 1);
      });
    }
    for (const w of [2, 2.5]) {
      it(`H9 on a ${w}" rail (${label}): one H9, fault-free, recognised`, () => {
        const doc = pair(w, over);
        const p = plan(doc, { size: 'H9', count: null });
        expect(p.skipped).toEqual([]);
        expect(p.sizes).toEqual(['H9']);
        joinedFace(doc, p, 'H9', 1);
      });
    }
  }

  it('H9 on 1 1/2": skipped too narrow, the need printed (1-7/8", 46 mm), and NO tail (a typed size)', () => {
    expect(plan(pair(1.5), { size: 'H9', count: null }).skipped).toEqual([
      { a: 'Top rail', b: 'Left stile', reason: 'the joint is 1-1/2" long, and an H9 biscuit needs 1-7/8"' },
    ]);
    expect(plan(pair(1.5, METRIC), { size: 'H9', count: null }).skipped.map((x) => x.reason)).toEqual(['the joint is 38 mm long, and an H9 biscuit needs 46 mm']);
  });

  it('Auto on 1 1/2" and 2": skipped with the tail naming what fits; Auto never plans FF or H9; on 2 1/2" Auto picks #0', () => {
    // By hand (chord = 2·sqrt(2·r·d − d²)): FF r 25.4 d 6.75 → 34.49 mm = 1.358"; H9 r 39 d 6.5 → 43.12 mm = 1.6975"; each + two 1/16" stops.
    //   1 1/2": FF 1.483" fits; H9 1.8225" does not  -> only FF.     2": both fit -> H9 then FF.
    for (const [w, run, tail] of [[1.5, '1-1/2"', ' — an FF biscuit fits; pick it in Size'], [2, '2"', ' — H9 and FF biscuits fit; pick one in Size']] as const) {
      const p = plan(pair(w), AUTO);
      expect(p.joints).toBe(0);
      expect(p.parts.size).toBe(0);
      expect(p.newTypes).toEqual([]);
      expect(p.skipped.map((x) => x.reason)).toEqual([`the joint is ${run} long, and a #0 biscuit needs 2-7/16"${tail}`]);
    }
    expect(plan(pair(1.5, METRIC), AUTO).skipped.map((x) => x.reason)).toEqual(['the joint is 38 mm long, and a #0 biscuit needs 61 mm — an FF biscuit fits; pick it in Size']);
    const p = plan(pair(2.5), AUTO);
    expect(p.sizes).toEqual(['0']);
  });

  it('no tail when neither small size fits (1 1/4": FF needs 1.483"), nor on a typed Rows 2; the four buttPickSmall forms', () => {
    const r = plan(pair(1.25), AUTO).skipped.map((x) => x.reason);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/needs 2-7\/16"$/);
    // Typed Rows 2 on Size Auto: the last try (#0, two rows) is never followed by a tail, even where one row would fit FF.
    const two = plan(pair(1.5), { size: null, count: null, rows: 2 }).skipped.map((x) => x.reason);
    expect(two).toHaveLength(1);
    expect(two[0]).not.toContain('pick');
    expect(buttPickSmall([])).toBe('');
    expect(buttPickSmall(['FF'])).toBe(' — an FF biscuit fits; pick it in Size');
    expect(buttPickSmall(['H9'])).toBe(' — an H9 biscuit fits; pick it in Size');
    expect(buttPickSmall(['H9', 'FF'])).toBe(' — H9 and FF biscuits fit; pick one in Size');
  });

  it('the tail only for too narrow: a part too thin, a joint too thin, a typed count too long take none', () => {
    // A 3/4" shelf into a 3/8" divider's face (biscuits.butt.test.ts' fixture): `buttPartTooThin`.
    const div = createBoard({ id: 'D', name: 'Divider', length: 30, width: 11.25, thickness: 0.375, posture: 'upright', rotation: 90, position: [18, T, 0] });
    const shelf = createBoard({ id: 'H', name: 'Shelf', length: 18 - T, width: 11.25, thickness: T, position: [T, 15, 0] });
    expect(plan(docOf([div, shelf]), AUTO, ['H', 'D']).skipped.map((x) => x.reason)).toEqual(['Divider is too thin for a #0 biscuit (needs 7/16")']);
    // A glue-up of 1/4" boards: `buttTooThin`.
    const g = (id: string, z: number) => createBoard({ id, name: `Board ${id}`, length: 30, width: 6, thickness: 0.25, position: [0, 0, z] });
    expect(plan(docOf([g('1', 0), g('2', 6)]), AUTO, ['1', '2']).skipped.map((x) => x.reason)).toEqual(['the joint is too thin for a #0 biscuit (needs 5/16")']);
    // A typed count 2 on the 2 1/2" rail: #0 fits once, never twice (`buttTooShortFor`, the last tried).
    expect(plan(pair(2.5), { size: null, count: 2 }).skipped.map((x) => x.reason)).toEqual([buttTooShortFor(2, '0')]);
  });

  it('the marked type: an FF plan makes one "FF biscuits" (biscuit FF, pack 100), counted; beside a #0 joint, two lines', () => {
    const doc = pair(1.5);
    const p = plan(doc, { size: 'FF', count: null });
    expect(p.newTypes.map((t) => [t.name, t.biscuit, t.packSize, t.pricePerPack])).toEqual([['FF biscuits', 'FF', 100, null]]);
    const ff = hardwareTotals(applyButtBiscuits(doc, p));
    expect(ff.map((t) => [t.type.biscuit, t.total])).toEqual([['FF', 1]]);
    expect(ff[0]!.uses.map((u) => u.holder)).toEqual(['Biscuit joints']);
    // Review Focus 4: a #0 joint (2 1/2" rail) and a two-FF joint (3 1/2" rail) in one document: two lines, each its own count.
    const two = docOf([...pairParts(2.5), ...pairParts(3.5, 10, '2')]);
    const d1 = applyButtBiscuits(two, plan(two, AUTO, ['S', 'R']));
    const d2 = applyButtBiscuits(d1, plan(d1, { size: 'FF', count: 2 }, ['S2', 'R2']));
    expect(hardwareTotals(d2).map((t) => [t.type.biscuit, t.total])).toEqual([['0', 1], ['FF', 2]]);
  });
});

describe('Auto with the small sizes the shop has (fu 860)', () => {
  const auto = (small: BiscuitSize[]): BiscuitFields => ({ size: null, count: null, small });

  it('takes the largest that fits: H9 on 2", FF where only it fits or only it is ticked; never one where a standard size fits', () => {
    const at = (w: number, small: BiscuitSize[]) => plan(pair(w), auto(small));
    expect(at(2, ['H9', 'FF']).sizes).toEqual(['H9']);
    expect(at(2, ['FF', 'H9']).sizes).toEqual(['H9']); // the order ticked is not the order tried
    expect(at(2, ['FF']).sizes).toEqual(['FF']);
    expect(at(1.5, ['H9', 'FF']).sizes).toEqual(['FF']);
    expect(at(2.5, ['H9', 'FF']).sizes).toEqual(['0']);
    const doc = pair(1.5);
    const p = plan(doc, auto(['FF']));
    expect(p.newTypes.map((t) => t.biscuit)).toEqual(['FF']);
    joinedFace(doc, p, 'FF', 1);
  });

  it('none ticked is exactly Auto as before', () => {
    expect(plan(pair(1.5), auto([])).skipped).toEqual(plan(pair(1.5), AUTO).skipped);
  });

  it('a joint still skipped names the smallest size tried, and offers only a size not ticked that fits', () => {
    // 1 1/2": H9 needs 1.8225"; FF fits but is not ticked.
    expect(plan(pair(1.5), auto(['H9'])).skipped.map((x) => x.reason)).toEqual(['the joint is 1-1/2" long, and an H9 biscuit needs 1-7/8" — an FF biscuit fits; pick it in Size']);
    // 1 1/4": nothing fits, and both were tried.
    const none = plan(pair(1.25), auto(['H9', 'FF'])).skipped.map((x) => x.reason);
    expect(none).toHaveLength(1);
    expect(none[0]).toContain('an FF biscuit needs');
    expect(none[0]).not.toContain('pick');
    // A Count too long for every size: H9 was tried and must not be offered.
    expect(plan(pair(2), { ...auto(['H9', 'FF']), count: 3 }).skipped.map((x) => x.reason).join()).not.toContain('pick');
  });

  it('a typed size is that size whatever is ticked', () => {
    expect(plan(pair(2), { ...auto(['H9']), size: 'FF' }).sizes).toEqual(['FF']);
    expect(plan(pair(1.5), { ...auto(['FF']), size: 'H9' }).joints).toBe(0);
  });
});

describe('Biscuit the miters at FF (spec §5.1, §5.3 C9)', () => {
  const frame = (w: number) => [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
  const FR = ['L', 'R', 'T', 'B'];

  it('a 1 1/2" × 3/4" frame at FF: 4 corners, every slot fault-free, 4 miter pairs of FF', () => {
    const doc = docOf(frame(1.5));
    const p = biscuitPlan(doc, FR, { size: 'FF', count: null });
    if (typeof p === 'string') throw new Error(p);
    expect(p.corners).toBe(4);
    expect(p.size).toBe('FF');
    expect(p.newType?.name).toBe('FF biscuits');
    const after = applyBiscuits(doc, p);
    const flat = flatDocument(after);
    for (const b of flat.boards) for (const s of b.miterSlots ?? []) expect(miterSlotFaults(b, s, after.bandTypes)).toEqual([]);
    const pairs = biscuitJoints(flat).flatMap((j) => j.pairs);
    expect(pairs.length).toBe(4);
    expect(pairs.every((x) => x.kind === 'miter' && x.size === 'FF')).toBe(true);
  });

  it('Auto never plans FF on the miters: the same frame refuses naming #0, the smallest Auto size', () => {
    expect(biscuitPlan(docOf(frame(1.5)), FR, AUTO)).toBe(biscuitTooSmall('Left', 'Top', '0'));
  });

  it('Auto with FF ticked plans it there, and a standard size where one fits (fu 860)', () => {
    const p = biscuitPlan(docOf(frame(1.5)), FR, { ...AUTO, small: ['FF'] });
    expect(typeof p === 'string' ? p : [p.size, p.corners]).toEqual(['FF', 4]);
    const wide = biscuitPlan(docOf(frame(3)), FR, { ...AUTO, small: ['H9', 'FF'] });
    const plain = biscuitPlan(docOf(frame(3)), FR, AUTO);
    if (typeof wide === 'string' || typeof plain === 'string') throw new Error('refused');
    expect(wide.size).toBe(plain.size);
    expect(['20', '10', '0']).toContain(wide.size);
  });
});
