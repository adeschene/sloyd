import { describe, expect, it } from 'vitest';
import { FRONT, SIDE, TOP, drawView, type Drawing, type Seg2 } from '../document/drawing';
import { partFeatures, type PartFeature } from '../document/featureKeys';
import { topCorners } from '../document/sweepFixtures';
import { IMPERIAL } from '../units/length';
import { trioDrawings } from './PlanFigure';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../document/document';
import { FRAME, frameParts } from '../document/splineFixtures';
import { applyKeys, keyPlan } from '../document/keyedMiters';
import type { BandType, Board, Definition, Instance, Mortise, RectTenon, SloydDocument } from '../document/types';
import { trioMortiseTenons } from '../document/mortiseJoints';
import { sharedOf } from '../document/links';
import { fingerCorners } from '../document/boxJoints';
import { plainKey, trioPlainWood } from '../document/plainWood';
import { unevenBoxDrawer } from '../document/boxJointsUnevenFixtures';
import { planFingerSets, type FingerSetOf } from '../document/fingerCornerKeys';
import { planAssemblies } from '../document/plans';
import { toSvg } from './planLayout';
import { KEY_LEADER, chooseView, letterOf, planKeys, type KeyView } from './planKeys';
import { boxJointedDrawer, dovetailedDrawer, tenonedLeg } from '../document/jointCalloutFixtures';
import { worldParts } from '../document/tree';
import { biscuitSpec } from '../document/biscuitModel';
import { slotFace } from '../document/miterSlots';
import { miterCut } from '../document/angleCuts';

const seg = (a: [number, number], b: [number, number], part: string, feature?: string): Seg2 => (feature ? { a, b, part, feature } : { a, b, part });
const drawing = (visible: Seg2[], hidden: Seg2[] = []): Drawing => ({ visible, hidden, bounds: { min: [0, 0], max: [10, 10] } });
// A part's outline (untagged) 0..10 square, and a feature segment.
const box = (part: string) => [seg([0, 0], [10, 0], part), seg([10, 0], [10, 10], part), seg([10, 10], [0, 10], part), seg([0, 10], [0, 0], part)];
const views = (plan: Drawing, front: Drawing, side: Drawing): KeyView[] => [
  { view: TOP, d: plan, at: { x: 0, y: 0 } }, { view: FRONT, d: front, at: { x: 0, y: 200 } }, { view: SIDE, d: side, at: { x: 200, y: 200 } },
];
const hole = (key: string, text = 'Hole 1/4" dia × 3/8" deep', part = 'p'): PartFeature =>
  ({ key, tags: [key], part, text, trueAxis: [0, 1, 0], trueNormal: null });
const empty = drawing([]);

describe('letterOf', () => {
  it('A…Z then AA, AB', () => {
    expect([0, 25, 26, 27, 51, 52].map(letterOf)).toEqual(['A', 'Z', 'AA', 'AB', 'AZ', 'BA']);
  });
});

describe('chooseView (spec §2.3, ruling P2)', () => {
  const f = hole('p:hole:r');                     // true in Plan (looks down Y)
  const tagged = (hidden: boolean) => (hidden ? drawing(box('p'), [seg([2, 2], [3, 3], 'p', 'p:hole:r')]) : drawing([...box('p'), seg([2, 2], [3, 3], 'p', 'p:hole:r')]));
  it('1: true and visible beats visible elsewhere', () => {
    expect(chooseView(f, views(tagged(false), tagged(false), empty))).toEqual({ i: 0, hidden: false });
  });
  it('2: visible elsewhere beats true but hidden', () => {
    expect(chooseView(f, views(tagged(true), tagged(false), empty))).toEqual({ i: 1, hidden: false });
  });
  it('3: true and hidden when no view shows it visible (R4: shelf pins inside a case)', () => {
    expect(chooseView(f, views(tagged(true), tagged(true), empty))).toEqual({ i: 0, hidden: true });
  });
  it('P2: no true view, hidden only: the first hidden view in tie order Front, Side, Plan', () => {
    const k = 1 / Math.sqrt(3);   // sloped in all three axes: no elevation looks along its plane
    const compound = { ...f, trueAxis: null, trueNormal: [k, k, k] as [number, number, number] };
    expect(chooseView(compound, views(tagged(true), empty, tagged(true)))).toEqual({ i: 2, hidden: true });
  });
  it('4: drawn nowhere is null', () => {
    expect(chooseView(f, views(empty, empty, empty))).toBeNull();
  });
  it('an angle cut is true where the view direction lies in its plane; ties go Front, Side, Plan', () => {
    const miter: PartFeature = { key: 'p:angle:m', tags: ['p:angle:m'], part: 'p', text: 'Miter 45.0°', trueAxis: null, trueNormal: [Math.SQRT1_2, Math.SQRT1_2, 0] };
    const vis = drawing([...box('p'), seg([2, 2], [3, 3], 'p', 'p:angle:m')]);
    // normal ⟂ Z (Front) only: Front is its true view even though Plan also draws it.
    expect(chooseView(miter, views(vis, vis, vis))).toEqual({ i: 1, hidden: false });
  });
});

describe('planKeys (spec §4.2–4.6)', () => {
  const size = { width: 400, height: 400 };
  it('letters by identical key line, in reading order Plan, Front, Side; counts every instance', () => {
    const plan = drawing([...box('p'), seg([9, 9], [10, 10], 'p', 'p:hole:r'), ...box('q'), seg([1, 1], [0, 0], 'q', 'q:hole:r')]);
    const front = drawing([...box('p'), seg([1, 1], [2, 2], 'p', 'p:angle:m')]);
    const fs: PartFeature[] = [
      { key: 'p:angle:m', tags: ['p:angle:m'], part: 'p', text: 'Miter 45.0°', trueAxis: null, trueNormal: [Math.SQRT1_2, Math.SQRT1_2, 0] },
      hole('p:hole:r'), hole('q:hole:r', undefined, 'q'),
    ];
    const k = planKeys(fs, views(plan, front, empty), 1, size);
    expect(k.lines.map((l) => [l.letter, l.text, l.count, l.shown])).toEqual([
      ['A', 'Hole 1/4" dia × 3/8" deep', 2, 'Hole 1/4" dia × 3/8" deep (2×)'],
      ['B', 'Miter 45.0°', 1, 'Miter 45.0°'],
    ]);
  });
  it('a faulted line never shares a letter with a clean one', () => {
    const plan = drawing([...box('p'), seg([9, 9], [10, 10], 'p', 'p:hole:a'), seg([1, 1], [0, 0], 'p', 'p:hole:b')]);
    const k = planKeys([hole('p:hole:a'), hole('p:hole:b', 'Hole 1/4" dia × 3/8" deep — check the cut list')], views(plan, empty, empty), 1, size);
    expect(k.lines.map((l) => l.letter)).toEqual(['A', 'B']);
  });
  it('the anchor is the feature point farthest from its part centre; the leader runs outward', () => {
    const plan = drawing([...box('p'), seg([6, 6], [9, 9], 'p', 'p:hole:r')]);
    // The plan view placed at (100, 100), clear of the figure's edges, so the clamp does not touch the leader.
    const vs = views(plan, empty, empty).map((v, i) => (i === 0 ? { ...v, at: { x: 100, y: 100 } } : v));
    const k = planKeys([hole('p:hole:r')], vs, 10, size);
    const t = k.tags[0]!;
    // drawing (9,9) → SVG (190, 110) at scale 10 (y flips about bounds.max = 10); the part centre (5,5) → (150, 150).
    expect(t.anchor).toEqual([190, 110]);
    expect(Math.hypot(t.centre[0] - 190, t.centre[1] - 110)).toBeCloseTo(KEY_LEADER + k.radius, 6);
    expect(t.centre[0]).toBeGreaterThan(190);
    expect(t.centre[1]).toBeLessThan(110);
  });
  it('same-letter tags closer than a diameter merge (lined-up pin rows)', () => {
    const front = drawing([...box('p'), seg([9, 5], [10, 5], 'p', 'p:hole:r'), ...box('q'), seg([9, 5], [10, 5.001], 'q', 'q:hole:r')]);
    const fs = [hole('p:hole:r'), hole('q:hole:r', undefined, 'q')].map((f) => ({ ...f, trueAxis: [0, 0, 1] as [number, number, number] }));
    const k = planKeys(fs, views(empty, front, empty), 10, size);
    expect(k.tags).toHaveLength(1);
    expect(k.lines[0]!.count).toBe(2);
  });
  it('different letters never overlap: pushed out along their leaders (mutate the push to see it fail)', () => {
    const plan = drawing([...box('p'), seg([10, 10], [10, 10.0001], 'p', 'p:hole:a'), seg([10, 10], [9.9999, 10], 'p', 'p:angle:b')]);
    const fs: PartFeature[] = [hole('p:hole:a'), { key: 'p:angle:b', tags: ['p:angle:b'], part: 'p', text: 'Miter 45.0°', trueAxis: null, trueNormal: [0, 1, 0] }];
    const k = planKeys(fs, views(plan, empty, empty), 10, size);
    for (const [i, a] of k.tags.entries()) for (const b of k.tags.slice(i + 1)) {
      expect(Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1])).toBeGreaterThanOrEqual(2 * k.radius - 1e-9);
    }
    // There is room to push outward (a 400 × 400 figure), so both are placed, none dropped to the note.
    expect(k.tags).toHaveLength(2);
    expect(k.unkeyed).toEqual([]);
  });
  it('with no room to push clear, the later letter is not drawn and is listed as not keyed (§4.6)', () => {
    const plan = drawing([...box('p'), seg([10, 10], [10, 10.0001], 'p', 'p:hole:a'), seg([10, 10], [9.9999, 10], 'p', 'p:angle:b')]);
    const fs: PartFeature[] = [hole('p:hole:a'), { key: 'p:angle:b', tags: ['p:angle:b'], part: 'p', text: 'Miter 45.0°', trueAxis: null, trueNormal: [0, 1, 0] }];
    // A figure barely wider than one tag: the clamp pins both tags to the same spot.
    const k = planKeys(fs, views(plan, empty, empty), 1, { width: 30, height: 30 });
    expect(k.tags.map((t) => t.letter)).toEqual(['A']);
    expect(k.unkeyed).toEqual(['B']);
    expect(k.lines.map((l) => l.letter)).toEqual(['A', 'B']);
  });
  it('a tag never leaves the figure (Review Focus 4)', () => {
    const plan = drawing([...box('p'), seg([0, 10], [0, 10.0001], 'p', 'p:hole:r')]);   // the top-left corner
    const k = planKeys([hole('p:hole:r')], views(plan, empty, empty), 10, { width: 120, height: 120 });
    const t = k.tags[0]!;
    expect(t.centre[0]).toBeGreaterThanOrEqual(k.radius);
    expect(t.centre[1]).toBeGreaterThanOrEqual(k.radius);
  });
  it('a feature drawn nowhere is listed as not shown, once per key line', () => {
    const k = planKeys([hole('p:hole:a'), hole('q:hole:a', undefined, 'q')], views(empty, empty, empty), 1, size);
    expect(k.notShown).toEqual(['Hole 1/4" dia × 3/8" deep']);
    expect(k.tags).toEqual([]);
  });
  it('a densely drilled part (160k segments) does not overflow the stack (final review #1)', () => {
    // ~190 segments per hole looking down its axis: 444 shelf-pin holes on one side panel gave 85k segments, and spreading
    // every endpoint into Math.min/max threw RangeError, blanking the app.
    const many: Seg2[] = [...box('p')];
    for (let i = 0; i < 160_000; i += 1) many.push(seg([i % 10, 1], [i % 10, 2], 'p', 'p:hole:r'));
    const k = planKeys([hole('p:hole:r')], views(drawing(many), empty, empty), 1, size);
    expect(k.tags).toHaveLength(1);
  });
  it('no features: an empty plan', () => {
    expect(planKeys([], views(empty, empty, empty), 1, size)).toMatchObject({ tags: [], lines: [], notShown: [], unkeyed: [] });
  });
});

describe('a swept profile on real drawings (profile runs b1, Task 8)', () => {
  // A roundover loop draws no crease (its band meets the face tangent): only its silhouettes, which vary by view. chooseView
  // copes with views where it has nothing tagged; here the Plan view draws its contour round the top, so it is keyed there,
  // true (looking down the thickness) and visible.
  it('a roundover loop on the 2" corner top is lettered in the Plan view, true and visible', () => {
    const b = { ...topCorners(2), id: 't' };
    const kv: KeyView[] = [TOP, FRONT, SIDE].map((view, i) => ({ view, d: drawView([b], view), at: { x: 0, y: i * 300 } }));
    const fs = partFeatures(b, IMPERIAL);
    const w = fs.find((f) => f.text === 'Roundover 1/4", all round')!;
    expect(kv.map((v) => v.d.visible.some((s) => s.feature === w.key))).toEqual([true, true, true]);
    expect(chooseView(w, kv)).toEqual({ i: 0, hidden: false });
    const k = planKeys(fs, kv, 1, { width: 2000, height: 2000 });
    expect(k.notShown).toEqual([]);
    expect(k.lines.map((l) => l.text)).toContain('Roundover 1/4", all round');
  });
});

describe('trioDrawings: cached per band types too (edge banding chunk 2)', () => {
  it('one parts array under two band type arrays draws two different trios; the same pair hits the cache', () => {
    const maple = (thickness: number): BandType =>
      ({ id: 'maple', name: 'Maple edging', kind: 'solid', thickness, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 });
    const parts: Board[] = [{ ...createBoard({ id: 'p', length: 36, width: 20, thickness: 0.75 }),
      bands: [{ side: { across: 'width', from: 'min' }, type: 'maple' }], cornerRule: 'long', hardware: [] }];
    const thin = [maple(0.25)];
    const thick = [maple(0.5)];
    const a = trioDrawings(parts, thin);
    const b = trioDrawings(parts, thick);
    expect(b).not.toBe(a);
    expect(b).not.toEqual(a);
    expect(trioDrawings(parts, thin)).toBe(a);
  });
});

describe('a tenoned leg with a mitered tip (round tenons spec §8; ruling T6a)', () => {
  const miter = (from: 'min' | 'max') => ({ id: `m${from}`, kind: 'miter' as const, face: 'length' as const, from, along: 'width' as const,
    alongFrom: 'min' as const, points: [[0, 0.25], [2, 0.75]] as [[number, number], [number, number]] });
  const leg = createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, posture: 'upright', position: [0, 0, 0],
    angleCuts: [miter('min'), miter('max')], tenons: [{ id: 't', end: 'max', diameter: 1, length: 3 }] });
  it('keys both miters, the tip\'s included, and the tenon (joint callouts spec §3): nothing is listed as not shown', () => {
    const fs = partFeatures(leg, IMPERIAL);
    expect(fs.map((f) => f.key)).toEqual(['L:angle:mmin', 'L:angle:mmax', 'L:tenon:t']);
    const kv = views(drawView([leg], TOP), drawView([leg], FRONT), drawView([leg], SIDE));
    for (const f of fs) expect(chooseView(f, kv), f.key).not.toBeNull();
    expect(planKeys(fs, kv, 10, { width: 1000, height: 1000 }).notShown).toEqual([]);
  });
});

describe('joint callouts on the trio (joint callouts spec §3, §6, §9)', () => {
  const NO_BANDS: BandType[] = [];
  const trio = (parts: readonly Board[]) => {
    const [front, side, plan] = trioDrawings(parts, NO_BANDS);
    return views(plan, front, side);
  };
  const keyOf = (parts: readonly Board[]) => {
    const fs = parts.flatMap((b) => partFeatures(b, IMPERIAL));
    return { fs, kv: trio(parts), plan: planKeys(fs, trio(parts), 10, { width: 2000, height: 2000 }) };
  };

  it('a dovetailed drawer keys its dovetails under one letter', () => {
    const { plan } = keyOf(worldParts(dovetailedDrawer()));
    const lines = plan.lines.filter((l) => l.text.startsWith('Through dovetails'));
    expect(lines.map((l) => [l.text, l.count])).toEqual([['Through dovetails, 3 tails, 1:8', 8]]);
    expect(plan.tags.filter((t) => t.letter === lines[0]!.letter).length).toBeGreaterThan(0);
    expect(plan.notShown).toEqual([]);
  });

  it('a box-jointed drawer keys its box joints under one letter', () => {
    const { plan } = keyOf(worldParts(boxJointedDrawer()));
    const lines = plan.lines.filter((l) => l.text.startsWith('Box joint'));
    expect(lines.map((l) => [l.text, l.count])).toEqual([['Box joint, 8 fingers 1/2" wide', 8]]);
    expect(plan.notShown).toEqual([]);
  });

  it('a tenon buried in a seat is keyed on hidden lines, in FRONT', () => {
    // The tenon runs y 17–20; the seat's top is at y 21, so the tenon is hidden in every view, the tip included.
    const leg = tenonedLeg();
    const seat = createBoard({ id: 'S', name: 'Seat', length: 14, width: 14, thickness: 4, posture: 'flat', position: [-6, 17, -6] });
    const { fs, kv, plan } = keyOf([leg, seat]);
    const tenon = fs.find((f) => f.key === 'L:tenon:t')!;
    for (const v of kv) expect(v.d.visible.some((s) => s.feature === 'L:tenon:t'), v.view.title).toBe(false);
    expect(kv.some((v) => v.d.hidden.some((s) => s.feature === 'L:tenon:t'))).toBe(true);
    // FRONT is index 1 (views: Plan, Front, Side); true and hidden (callouts §2.3 step 3), ties Front first.
    expect(chooseView(tenon, kv)).toEqual({ i: 1, hidden: true });
    expect(plan.lines.map((l) => l.text)).toContain('Round tenon 1" dia × 3" long');
    expect(plan.notShown).toEqual([]);
  });

  it('a buried tenon on a rung along Z is keyed in its true view, SIDE, not the fallback Front', () => {
    // On edge turned 90: length on Z (0..20), reversed, so the max-end tenon sits at z 0..3; a flat block x −6..8, y −6..8,
    // z −1..3 buries it. The
    // tenon is true across its axis: SIDE and Plan, never Front; with no true direction step 4 would fall to Front.
    const rung = { ...createBoard({ id: 'R', name: 'Rung', length: 20, width: 2, thickness: 2, posture: 'on-edge', rotation: 90, position: [0, 0, 0] }),
      tenons: [{ id: 't', end: 'max' as const, diameter: 1, length: 3 }] };
    const block = createBoard({ id: 'K', name: 'Block', length: 14, width: 4, thickness: 14, posture: 'flat', position: [-6, -6, -1] });
    const { fs, kv } = keyOf([rung, block]);
    for (const v of kv) expect(v.d.visible.some((s) => s.feature === 'R:tenon:t'), v.view.title).toBe(false);
    expect(chooseView(fs.find((f) => f.key === 'R:tenon:t')!, kv)).toEqual({ i: 2, hidden: true });
  });

  it('a faulted tenon is listed as not shown, with the suffix', () => {
    const { plan } = keyOf([tenonedLeg({ diameter: 3 })]);
    expect(plan.notShown).toEqual(['Round tenon 3" dia × 3" long — check the cut list']);
    expect(plan.lines.map((l) => l.text)).not.toContain('Round tenon 3" dia × 3" long — check the cut list');
  });
});

describe('the Plans key\'s Miter key row (keyed miters spec §5)', () => {
  const trio = (parts: readonly Board[]) => {
    const [front, side, plan] = trioDrawings(parts, []);
    return views(plan, front, side);
  };
  const linesOf = (parts: readonly Board[]) =>
    planKeys(parts.flatMap((b) => partFeatures(b, IMPERIAL)), trio(parts), 10, { width: 2000, height: 2000 });
  it('a keyed frame keys its eight kerfs under one `Miter key` letter; the unkeyed frame has no such row', () => {
    const doc = { ...createDocument('F'), boards: frameParts() };
    const p = keyPlan(doc, FRAME, { count: 1, kerf: 0.125, depth: 0.5, material: null });
    if (typeof p === 'string') throw new Error(p);
    const keyed = linesOf(worldParts(applyKeys(doc, p)));
    expect(keyed.lines.filter((l) => l.text.startsWith('Miter key')).map((l) => [l.text, l.count])).toEqual([['Miter key 1/8", 1/2" deep', 8]]);
    expect(keyed.notShown).toEqual([]);
    expect(linesOf(frameParts()).lines.some((l) => l.text.startsWith('Miter key'))).toBe(false);
  });
});

describe('the Plans key\'s Biscuit slot row (butt biscuits spec §5)', () => {
  const sp = biscuitSpec('10');
  const trio = (parts: readonly Board[]) => {
    const [front, side, plan] = trioDrawings(parts, []);
    return views(plan, front, side);
  };
  const keyed = (parts: readonly Board[]) =>
    planKeys(parts.flatMap((b) => partFeatures(b, IMPERIAL)), trio(parts), 10, { width: 2000, height: 2000 });
  // A 30 x 11 1/4 x 3/4" top with a #10 on its thickness max face.
  const top = (): Board => ({
    ...createBoard({ id: 'top', name: 'Top', length: 30, width: 11.25, thickness: 0.75, position: [0, 0, 0] }),
    biscuitSlots: [{ id: 'f1', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 4, long: sp.long, acrossFrom: 'min', inset: (11.25 - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '10' }],
  });
  // A 20 x 2 x 3/4" rail, its max end frame-mitered, a #10 miter slot centred on the miter face, beside the top.
  const rail = (): Board => {
    const b = createBoard({ id: 'rail', name: 'Rail', length: 20, width: 2, thickness: 0.75, position: [0, 0, 20] });
    const withCut: Board = { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b) }] };
    const f = slotFace(withCut, 'max')!;
    return { ...withCut, miterSlots: [{ id: 'b9', end: 'max', stationFrom: 'min', station: (f.U - sp.long) / 2, long: sp.long, insetFrom: 'min', inset: (f.V - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '10' }] };
  };
  const rows = (p: ReturnType<typeof keyed>) => p.lines.filter((l) => l.text.startsWith('Biscuit slot'));

  it('face slots alone key one `Biscuit slot #10` row, the slot lettered on its mouth', () => {
    const plan = keyed([top()]);
    expect(rows(plan).map((l) => [l.text, l.count])).toEqual([['Biscuit slot #10', 1]]);
    expect(plan.notShown).toEqual([]);
    expect(plan.tags.some((t) => t.letter === rows(plan)[0]!.letter)).toBe(true);
  });
  it('face slots and miter slots of one size still key ONE row, counting both', () => {
    const plan = keyed([top(), rail()]);
    expect(rows(plan).map((l) => [l.text, l.count])).toEqual([['Biscuit slot #10', 2]]);
  });
  it('a part without a biscuit slot has no such row', () => {
    expect(rows(keyed([createBoard({ id: 'top', name: 'Top', length: 30, width: 11.25, thickness: 0.75, position: [0, 0, 0] })]))).toEqual([]);
  });
});

describe('one tag per box-joint corner (fu 638; joint callouts spec, Amended 2026-11-29, JC-1–JC-5)', () => {
  // Placed clear of the sheet's edges, so no tag is clamped back onto its drawing (the clamp is not under test here).
  const trio = (parts: readonly Board[]): KeyView[] => {
    const [front, side, plan] = trioDrawings(parts, []);
    return [{ view: TOP, d: plan, at: { x: 100, y: 100 } }, { view: FRONT, d: front, at: { x: 100, y: 400 } }, { view: SIDE, d: side, at: { x: 400, y: 400 } }];
  };
  /** `PlanTrio`'s binding, in the test: each paired end's corner key off the trio's OWN parts. */
  const cornerKeys = (parts: readonly Board[]) => {
    const m = new Map<string, string>();
    for (const c of fingerCorners(parts)) for (const e of c.ends) m.set(`${parts[e.part]!.id}|${e.dim}-${e.end}`, c.key);
    return m;
  };
  const featuresOf = (parts: readonly Board[], corners = true, fingerSetOf?: FingerSetOf) => {
    const m = cornerKeys(parts);
    const plains = trioPlainWood(parts, IMPERIAL, fingerSetOf);
    return parts.flatMap((b) => partFeatures(b, IMPERIAL, [], undefined, undefined, fingerSetOf && ((set) => fingerSetOf(b, set)),
      corners ? (dim, end) => m.get(`${b.id}|${dim}-${end}`) : undefined, undefined, (dim, end) => plains.get(plainKey(b.id, dim, end))));
  };
  const SIZE = { width: 2000, height: 2000 };
  const drawer = worldParts(boxJointedDrawer());

  it('the even drawer: four corners, four `A` tags, the key counting corners (decision 2 (a))', () => {
    const plan = planKeys(featuresOf(drawer), trio(drawer), 10, SIZE);
    expect(plan.lines.map((l) => l.shown)).toEqual(['Box joint, 8 fingers 1/2" wide (4×)']);
    expect(plan.tags.map((t) => t.letter)).toEqual(['A', 'A', 'A', 'A']);
    // Without corner keys (today's path) the same drawer reads eight part ends.
    expect(planKeys(featuresOf(drawer, false), trio(drawer), 10, SIZE).lines[0]!.count).toBe(8);
  });

  it('a box feature carries its corner only from a PAIRED end, and never carries an `undefined` corner key', () => {
    const fs = featuresOf(drawer);
    expect(fs.filter((f) => f.key.includes(':box:')).every((f) => typeof f.corner === 'string')).toBe(true);
    for (const f of fs.filter((x) => !x.key.includes(':box:'))) expect('corner' in f).toBe(false);
    expect(new Set(fs.map((f) => f.corner)).size).toBe(4);
  });

  /*
   * JC-2, the rule (R11): `chooseView`'s four steps over both parts' features. FRONT looks from +Z, so the two corners at the
   * fixture's `f` (z 0) are the FAR corners: hidden in Front, and step 2 ("drawn visible anywhere") outranks step 3 ("true but
   * hidden"). f–r lands in Side (the side face-on and visible: step 1), f–l in Plan (visible only there: step 2). The near two,
   * at `b`, land in Front. Derived once from the rule on this fixture, pinned as literals.
   */
  const EXPECTED_VIEW: Record<string, number> = {
    'b:length-min+l:length-min': 1, 'b:length-max+r:length-min': 1, 'f:length-max+r:length-max': 2, 'f:length-min+l:length-max': 0,
  };
  // Both part orders: reversed, each corner's FIRST feature is the other part's, whose own view and centre differ (b–r: `r`
  // alone keys in Side; `l` alone anchors from its own thin centre), so neither may stand in for the corner's.
  const ORDERS = [drawer, [...drawer].reverse()];
  const cornerCases = (parts: readonly Board[]) => fingerCorners(parts).map((c) => {
    const name = [...c.ends].sort((x, y) => parts[x.part]!.id.localeCompare(parts[y.part]!.id))
      .map((e) => `${parts[e.part]!.id}:${e.dim}-${e.end}`).join('+');
    const fs = featuresOf(parts).filter((f) => f.corner === c.key);
    return { name, fs, parts: c.ends.map((e) => parts[e.part]!.id) };
  });

  it('each corner keys in ONE view, the one the rule gives (near corners Front, far ones where JC-2 puts them)', () => {
    const kv = trio(drawer);
    for (const parts of ORDERS) for (const c of cornerCases(parts)) {
      expect(c.fs).toHaveLength(2);
      const plan = planKeys(c.fs, kv, 10, SIZE);
      expect(plan.tags, c.name).toHaveLength(1);
      const anchor = plan.tags[0]!.anchor;
      // The view whose owned endpoints, mapped, include the anchor.
      const hit = kv.map((v, i) => {
        const map = toSvg(v.d, v.at, 10);
        const own = [...v.d.visible, ...v.d.hidden].filter((s) => s.feature !== undefined && c.fs.some((f) => f.tags.includes(s.feature!)));
        return own.some((s) => [s.a, s.b].some((p) => Math.hypot(map(p)[0] - anchor[0], map(p)[1] - anchor[1]) < 1e-9)) ? i : -1;
      }).filter((i) => i >= 0);
      expect(hit, c.name).toEqual([EXPECTED_VIEW[c.name]]);
    }
    expect(cornerCases(drawer).map((c) => c.name).sort()).toEqual(Object.keys(EXPECTED_VIEW).sort());
  });

  it('each tag centre lies outside the two parts\' combined projected box (JC-3)', () => {
    const kv = trio(drawer);
    for (const parts of ORDERS) for (const c of cornerCases(parts)) {
      const v = kv[EXPECTED_VIEW[c.name]!]!;
      const map = toSvg(v.d, v.at, 10);
      const pts = [...v.d.visible, ...v.d.hidden].filter((s) => c.parts.includes(s.part)).flatMap((s) => [map(s.a), map(s.b)]);
      const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
      const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
      const tag = planKeys(c.fs, kv, 10, SIZE).tags[0]!;
      const t = tag.centre;
      expect(t[0] < x0 || t[0] > x1 || t[1] < y0 || t[1] > y1, c.name).toBe(true);
      // The anchor is the owned endpoint farthest from the COMBINED box's centre, and the leader runs out from that centre.
      const C = [(x0 + x1) / 2, (y0 + y1) / 2];
      const d = (p: readonly number[]) => Math.hypot(p[0]! - C[0]!, p[1]! - C[1]!);
      const owned = [...v.d.visible, ...v.d.hidden].filter((s) => s.feature !== undefined && c.fs.some((f) => f.tags.includes(s.feature!)))
        .flatMap((s) => [map(s.a), map(s.b)]);
      expect(d(tag.anchor), c.name).toBeCloseTo(Math.max(...owned.map(d)), 9);
      const cross = (tag.anchor[0] - C[0]!) * (t[1] - tag.anchor[1]) - (tag.anchor[1] - C[1]!) * (t[0] - tag.anchor[0]);
      expect(Math.abs(cross), c.name).toBeLessThan(1e-6);
    }
  });

  it('drawer D: four tags, one per corner, once the printed sets agree (fu 869); the front\'s two name their plain wood (fu 652)', () => {
    const doc = unevenBoxDrawer({ below: 0, above: 0.5 });
    const parts = worldParts(doc);
    const plan = planKeys(featuresOf(parts, true, planFingerSets(doc, null)), trio(parts), 10, SIZE);
    expect(plan.lines.map((l) => l.shown).sort()).toEqual(['Box joint, 7 fingers 3/4" wide (2×)', 'Box joint, 7 fingers 3/4" wide, 1/2" plain above (2×)']);
    expect(plan.tags).toHaveLength(4);
  });

  it('two corners with the same letter and a different corner key never merge: two drawers placed from one definition, stacked', () => {
    const doc = twoDrawers();
    const parts = worldParts(doc);
    const plan = planKeys(featuresOf(parts), trio(parts), 10, SIZE);
    expect(plan.lines.map((l) => l.shown)).toEqual(['Box joint, 8 fingers 1/2" wide (8×)']);
    expect(plan.tags).toHaveLength(8);
    // Eight corners, four per drawer: the trio-local keys tell the two copies' corners apart.
    const corners = new Set(featuresOf(parts).map((f) => f.corner).filter((k) => k !== undefined));
    expect(corners.size).toBe(8);
    const [a] = planAssemblies(doc);
    const own = planKeys(featuresOf(a!.parts), trio(a!.parts), 10, SIZE);
    expect(own.tags).toHaveLength(4);
    expect(own.lines.map((l) => l.shown)).toEqual(['Box joint, 8 fingers 1/2" wide (4×)']);
  });

  it('a dovetailed drawer: today\'s tags and count exactly (box joints only)', () => {
    const parts = worldParts(dovetailedDrawer());
    expect(featuresOf(parts)).toStrictEqual(featuresOf(parts, false));
    const plan = planKeys(featuresOf(parts), trio(parts), 10, SIZE);
    expect(plan).toEqual(planKeys(featuresOf(parts, false), trio(parts), 10, SIZE));
    expect(plan.lines.find((l) => l.text.startsWith('Through dovetails'))!.count).toBe(8);
  });

  it('R12 guard: a corner whose pushes run out beside a drawn tag of its OWN letter merges into it, never listed as not keyed', () => {
    // Seven corners of one key line drawn at one point (stacked drawers at a small scale): the pushes place five tags along the
    // leader (each 2r on), then run out; the last two lie within 2r of the first tag, unpushed, so they merge into it.
    const text = 'Box joint, 8 fingers 1/2" wide';
    const corner = (n: number): PartFeature[] => ['p', 'q'].map((part) => ({
      key: `${part}:box:${n}`, tags: [`${part}:box:${n}`], part, text, trueAxis: [0, 1, 0], trueNormal: null, corner: `c${n}`,
    }));
    const plan = drawing([...box('p'), ...box('q'), ...[0, 1, 2, 3, 4, 5, 6].flatMap((n) => [
      seg([10, 10], [10, 10.0001], 'p', `p:box:${n}`), seg([10, 10], [10, 10.0001], 'q', `q:box:${n}`)])]);
    const vs = views(plan, empty, empty).map((v, i) => (i === 0 ? { ...v, at: { x: 100, y: 100 } } : v));
    const fs = [0, 1, 2, 3, 4, 5, 6].flatMap(corner);
    const k = planKeys(fs, vs, 1, { width: 2000, height: 2000 });
    expect(k.lines.map((l) => l.shown)).toEqual([`${text} (7×)`]);
    expect(k.tags.length).toBeLessThan(7);
    expect(k.tags.every((t) => t.letter === 'A')).toBe(true);
    expect(k.unkeyed).toEqual([]);
    // The control: a DIFFERENT letter at the same point, with no room, is still listed (the fallback is letter-scoped).
    const other: PartFeature = { key: 'p:hole:x', tags: ['p:hole:x'], part: 'p', text: 'Hole 1/4" dia × 3/8" deep', trueAxis: [0, 1, 0], trueNormal: null };
    const crowded = drawing([...plan.visible, seg([10, 10], [10, 10.0001], 'p', 'p:hole:x')]);
    const k2 = planKeys([...fs, other], views(crowded, empty, empty), 1, { width: 30, height: 30 });
    expect(k2.unkeyed).toEqual(['B']);
  });

  it('JC-5: an unpaired box end (its partner not keyed here) and corner-free sheets key byte for byte as before', () => {
    const kv = trio(drawer);
    const onlyFront = featuresOf(drawer).filter((f) => f.part === 'f');
    const plain = featuresOf(drawer, false).filter((f) => f.part === 'f');
    expect(planKeys(onlyFront, kv, 10, SIZE)).toStrictEqual(planKeys(plain, kv, 10, SIZE));
    // A corner whose two ends print different strings keys each end alone (drawer D without the printed-set lookup): the
    // Front's two ends (8 fingers) and the sides' front ends stay part ends; only the two back corners merge, one each.
    const d = worldParts(unevenBoxDrawer({ below: 0, above: 0.5 }));
    expect(planKeys(featuresOf(d), trio(d), 10, SIZE).lines.map((l) => l.shown)).toEqual(expect.arrayContaining([
      'Box joint, 8 fingers 3/4" wide (one odd finger 1/2") (2×)', 'Box joint, 7 fingers 3/4" wide (4×)']));
    const leg = [tenonedLeg({ mitered: true })];
    expect(featuresOf(leg)).toStrictEqual(featuresOf(leg, false));
  });
});

function twoDrawers(): SloydDocument {
  const boards = flatDocument(boxJointedDrawer()).boards;
  const inst = (id: string, y: number): Instance => ({ id, name: id, definition: 'd', position: [0, y, 0], rotation: 0 });
  return { ...createDocument('Two drawers'), definitions: [{ id: 'd', boards, instances: [], hardware: [] } satisfies Definition],
    instances: [inst('i1', 0), inst('i2', 4)] };
}

describe('one instance per mortise-and-tenon joint on the trio (fu 714; mortise-and-tenon callouts spec §3.1, §5)', () => {
  // The plain fixture of `mortiseJoints.test.ts` (test files cannot be imported): two upright posts, one on-edge rail
  // tenoned at both ends, each tenon seated in its post's hand-written mortise.
  const TL = 1;
  const post = (name: string, x: number, z: number, mortises: Mortise[]): Board =>
    ({ ...createBoard({ name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, z - 0.75] }), mortises });
  const sqTenon = (id: string, end: 'min' | 'max'): RectTenon =>
    ({ id, end, length: TL, width: 0.5, widthFrom: 'min', widthInset: 1.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.125 });
  const RAIL = { name: 'Rail', posture: 'on-edge', rotation: 0, length: 10.5 + 2 * TL, width: 3, thickness: 0.75, rectTenons: [sqTenon('t0', 'min'), sqTenon('t1', 'max')] } as const satisfies Partial<Board>;
  const railAt = (z: number): Board => createBoard({ ...RAIL, rectTenons: [...RAIL.rectTenons], position: [-5.25 - TL, 10, z - 0.375] });
  const mA: Mortise = { id: 'ma', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 11.5, acrossFrom: 'min', inset: 0.75, long: 0.5, short: 0.5, depth: TL + 1 / 16 };
  const mB: Mortise = { ...mA, id: 'mb', from: 'min' };
  const frameAt = (z: number) => [post('Post A', -6, z, [mA]), post('Post B', 6, z, [mB])];
  const plain = () => flatDocument(migrateDocument({ ...createDocument('M&T'), boards: [...frameAt(0), railAt(0)] })).boards;
  /** Two frames 10" apart, their rails two users of ONE Shape (same stored tenon ids on two world parts; builder check 1). */
  const linked = () => {
    const shape = { id: 'rs', ...sharedOf(railAt(0)) };
    const user = (id: string, z: number) => ({ id, name: `Rail ${id}`, position: [-5.25 - TL, 10, z - 0.375], rotation: 0, shape: 'rs' }) as unknown as Board;
    const doc = migrateDocument({ ...createDocument('Linked M&T'), shapes: [shape as never], boards: [...frameAt(0), user('r1', 0), ...frameAt(10), user('r2', 10)] });
    return worldParts(doc);
  };
  const trio = (parts: readonly Board[]): KeyView[] => {
    const [front, side, plan] = trioDrawings(parts, []);
    return [{ view: TOP, d: plan, at: { x: 100, y: 100 } }, { view: FRONT, d: front, at: { x: 100, y: 400 } }, { view: SIDE, d: side, at: { x: 400, y: 400 } }];
  };
  /** `PlanTrio`'s binding, in the test (its `keyed` gate is pinned by rendering `PlanTrio`, in `PlansSheet.test.tsx`). */
  const featuresOf = (parts: readonly Board[], joined = true) => {
    const mts = trioMortiseTenons(parts);
    return parts.flatMap((b) => partFeatures(b, IMPERIAL, [], undefined, undefined, undefined, undefined,
      joined ? (k, id) => mts.get(`${b.id}|${k}:${id}`) : undefined));
  };
  const SIZE = { width: 2000, height: 2000 };
  const JOINT = 'Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise 1-1/16" deep';

  it('a rail seated in two posts: ONE line counting the two joints, two `A` tags; without the lookup, today\'s two lines', () => {
    const parts = plain();
    const plan = planKeys(featuresOf(parts), trio(parts), 10, SIZE);
    expect(plan.lines.map((l) => l.shown)).toEqual([`${JOINT} (2×)`]);
    expect(plan.tags.map((t) => t.letter)).toEqual(['A', 'A']);
    const before = planKeys(featuresOf(parts, false), trio(parts), 10, SIZE);
    expect(before.tags).toHaveLength(4);
    expect(before.lines.map((l) => l.shown)).toEqual([
      'Tenon 1/2" × 1/2", 1" long — length includes it (2×)',
      'Mortise 1/2" × 1/2" × 1-1/16" deep in the width face (min side), centred 11-1/2" from the length min end and 3/4" in from the thickness min side',
      'Mortise 1/2" × 1/2" × 1-1/16" deep in the width face (max side), centred 11-1/2" from the length min end and 3/4" in from the thickness min side',
    ]);
  });

  it('two frames whose rails are linked users of one Shape: four joints, four instances, never one per stored tenon', () => {
    const parts = linked();
    const fs = featuresOf(parts);
    const corners = new Set(fs.filter((f) => f.text === JOINT).map((f) => f.corner));
    expect(corners.size).toBe(4);
    expect(fs.filter((f) => f.text === JOINT)).toHaveLength(8);
    const plan = planKeys(fs, trio(parts), 10, SIZE);
    expect(plan.lines.map((l) => l.shown)).toEqual([`${JOINT} (4×)`]);
    expect(plan.tags.map((t) => t.letter)).toEqual(['A', 'A', 'A', 'A']);
  });
});
