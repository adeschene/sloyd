import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { DominoSize, HardwareType, Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { dominoOf, looseFills, looseTenonHalves, looseTenonJoints } from './looseTenons';
import { mortiseClearance, mortiseFaults, mortisesOf } from './mortises';
import { dominoDims } from './dominos';
import { uniqueName } from './names';
import { flatDocument, worldParts } from './tree';
import { plumbTable } from './looseTenonFixtures';
import { dominoAcrossTooThin, dominoTooShortFor, dominoTooThin, dominoTypeName, dominoWouldMeet, looseMeetsDomino, looseWouldMeet } from './looseTenonText';
import { TOUCH } from './checkTolerances';

/*
 * Dominos Task 3 (fu 899, Dominos spec §6, C11, C12): Loose tenon the joints with a Domino size. Expected numbers are the TABLE's
 * (mm / 25.4) and the clearance, never the planner's output read back.
 */

const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const docOf = (boards: SloydDocument['boards'], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Dominos'), boards, ...over });
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
type Plan = Exclude<ReturnType<typeof looseTenonPlan>, string>;
function plan(doc: SloydDocument, f: Partial<LooseFields> = {}, ids = ALL(doc)): Plan {
  const p = looseTenonPlan(doc, ids, { ...AUTO, ...f });
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
const fresh = (doc: SloydDocument, p: Plan, id: string): readonly Mortise[] => {
  const before = new Set(mortisesOf(worldParts(doc).find((b) => b.id === id)!).map((m) => m.id));
  return mortisesOf(p.parts.get(id) ?? {}).filter((m) => !before.has(m.id));
};
const allFresh = (doc: SloydDocument, p: Plan) => [...p.parts.keys()].flatMap((id) => fresh(doc, p, id));
const noIds = (ms: readonly Mortise[]) => ms.map(({ id: _id, ...rest }) => rest);
const skips = (p: Plan) => p.skipped.map((s) => `${s.a} – ${s.b}: ${s.reason}`);
const C = mortiseClearance(createDocument('x').units);
const WALL = 1 / 8;

/** A 3/4" × 4" apron end-butted into a 1-3/4" leg (the plumb table's front left corner): one end ↔ face joint. */
const oneJoint = () => docOf(plumbTable(true).filter((b) => ['FL', 'AF'].includes(b.id)));

describe('a Domino size (Dominos spec §6)', () => {
  it('5x30: every planned mortise is marked, its section and half-depth the table\'s EXACTLY, on both parts; recognised as 5x30', () => {
    const doc = oneJoint();
    const p = plan(doc, { domino: '5x30' });
    expect(p.joints).toBe(1);
    expect(p.skipped).toEqual([]);
    const ms = allFresh(doc, p);
    expect(ms).toHaveLength(2);
    expect(fresh(doc, p, 'FL')).toHaveLength(1);
    expect(fresh(doc, p, 'AF')).toHaveLength(1);
    for (const m of ms) {
      expect(m.domino).toBe('5x30');
      expect(m.short).toBe(5 / 25.4);
      expect(m.long).toBe(19 / 25.4);
      expect(m.depth).toBe(15 / 25.4 + C);
    }
    const after = applyLooseTenons(doc, p);
    const flat = flatDocument(after);
    for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
    const joints = looseTenonJoints(flat);
    expect(joints.map((j) => j.pairs.length)).toEqual([1]);
    for (const j of joints) j.pairs.forEach((_, k) => expect(dominoOf(flat, j, k)).toBe('5x30'));
  });

  it('typed Thickness, Width and Depth are IGNORED (the same mortises, ids aside)', () => {
    const doc = oneJoint();
    const plain = allFresh(doc, plan(doc, { domino: '5x30' }));
    const typed = allFresh(doc, plan(doc, { domino: '5x30', thickness: 3 / 8, width: 1, depth: 0.5 }));
    expect(noIds(typed)).toEqual(noIds(plain));
  });

  it('a typed Count is honoured: 2 → two marked pairs', () => {
    const doc = oneJoint();
    const p = plan(doc, { domino: '5x30', count: 2 });
    expect(fresh(doc, p, 'FL')).toHaveLength(2);
    expect(fresh(doc, p, 'AF')).toHaveLength(2);
    const flat = flatDocument(applyLooseTenons(doc, p));
    const [j] = looseTenonJoints(flat);
    expect(j!.pairs).toHaveLength(2);
    j!.pairs.forEach((_, k) => expect(dominoOf(flat, j!, k)).toBe('5x30'));
  });

  it('the hardware type: one new marked `Dominos 5 × 30` (pack 100, no price), appended in the same document', () => {
    expect(dominoTypeName('10x50')).toBe('Dominos 10 × 50');
    const doc = oneJoint();
    const p = plan(doc, { domino: '5x30' });
    expect(p.newTypes).toHaveLength(1);
    const { id, ...rest } = p.newTypes[0]!;
    expect(typeof id).toBe('string');
    expect(rest).toEqual({ name: 'Dominos 5 × 30', packSize: 100, pricePerPack: null, domino: '5x30' });
    const after = applyLooseTenons(doc, p);
    expect(after.hardwareTypes).toEqual([...doc.hardwareTypes, p.newTypes[0]]);
  });

  it('a type already marked 5x30 is reused (no new type); an unmarked name clash is uniqueName\'d', () => {
    const marked: HardwareType = { id: 'hd', name: 'My dominos', packSize: 50, pricePerPack: 20, domino: '5x30' };
    const withMarked = docOf(oneJoint().boards, { hardwareTypes: [marked] });
    const p = plan(withMarked, { domino: '5x30' });
    expect(p.newTypes).toEqual([]);
    expect(applyLooseTenons(withMarked, p).hardwareTypes).toEqual([marked]);

    const clash: HardwareType = { id: 'hc', name: 'Dominos 5 × 30', packSize: 10, pricePerPack: null };
    const withClash = docOf(oneJoint().boards, { hardwareTypes: [clash] });
    const q = plan(withClash, { domino: '5x30' });
    expect(q.newTypes).toHaveLength(1);
    expect(q.newTypes[0]!.name).toBe(uniqueName('Dominos 5 × 30', [clash]));
    expect(q.newTypes[0]!.name).not.toBe('Dominos 5 × 30');
    expect(q.newTypes[0]!.domino).toBe('5x30');
  });
});

describe('too thin for the Domino (C11): its own check, before any decider', () => {
  it('a 1/2" panel taking a shelf\'s end, 8x50: skipped, dominoTooThin with the need l/2 + c + wall', () => {
    // Upright turned 90: thickness along X. The shelf's min end on the panel's max-thickness face.
    const panel = createBoard({ id: 'P', name: 'Panel', length: 30, width: 11.25, thickness: 0.5, posture: 'upright', rotation: 90, position: [0, 0, 0] });
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: 20, width: 11.25, thickness: 0.75, position: [0.5, 10, 0] });
    const doc = docOf([panel, shelf]);
    const p = plan(doc, { domino: '8x50' });
    expect(p.joints).toBe(0);
    expect(p.parts.size).toBe(0);
    expect(p.newTypes).toEqual([]);
    const need = 25 / 25.4 + C + WALL;
    expect(skips(p)).toEqual([`Shelf – Panel: ${dominoTooThin('Panel', '8x50', need, doc.units)}`]);
    expect(dominoTooThin('Panel', '8x50', need, doc.units)).toBe('Panel is too thin to take a Domino 8 × 50 (needs 1-3/16")');
  });
});

describe('a corner (C12): the corner rule never shortens a Domino', () => {
  // One 2-1/4" leg taking two centred 3/4" aprons at one height (the plumb table's front left corner). The aprons' centres sit on
  // the leg's centre, so the crossing mortise's near wall is legW − (legW/2 + T/2) from each inner face.
  const LEG = 2.25;
  const corner = () => docOf(plumbTable(true, { leg: LEG }).filter((b) => ['FL', 'AF', 'AL'].includes(b.id)));
  const near = (size: DominoSize) => LEG - (LEG / 2 + dominoDims(size).thickness / 2);
  const deep = (size: DominoSize) => dominoDims(size).length / 2 + C;

  it('the fixture splits the two sizes: 8x40 clears the crossing mortise by more than TOUCH, 8x50 reaches into it', () => {
    expect(deep('8x40')).toBeLessThan(near('8x40') - TOUCH);
    expect(deep('8x50')).toBeGreaterThan(near('8x50') + TOUCH);
  });

  it('8x50: the later joint skipped, dominoWouldMeet; the earlier planned at FULL depth (never shortened)', () => {
    const doc = corner();
    const p = plan(doc, { domino: '8x50' });
    expect(p.joints).toBe(1);
    expect(p.skipped).toHaveLength(1);
    const s = p.skipped[0]!;
    const earlier = ['Front apron – Front left leg', 'Front left leg – Front apron', 'Left apron – Front left leg', 'Front left leg – Left apron']
      .find((n) => s.reason === dominoWouldMeet(n, 'Front left leg'));
    expect(earlier).toBeDefined();
    expect(s.reason).not.toBe(looseWouldMeet(earlier!));
    const ms = allFresh(doc, p);
    expect(ms).toHaveLength(2);
    for (const m of ms) {
      expect(m.domino).toBe('8x50');
      expect(m.depth!).toBeGreaterThanOrEqual(25 / 25.4 + C);
    }
    expect(dominoWouldMeet('Front apron – Front left leg', 'Front left leg'))
      .toBe('its Dominos would meet the Front apron – Front left leg joint\'s Dominos inside Front left leg (try a shorter size)');
  });

  it('8x40: both joints planned at full depth, nothing skipped', () => {
    const doc = corner();
    const p = plan(doc, { domino: '8x40' });
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(2);
    const ms = allFresh(doc, p);
    expect(ms).toHaveLength(4);
    for (const m of ms) expect(m.depth).toBe(20 / 25.4 + C);
    const after = applyLooseTenons(doc, p);
    const flat = flatDocument(after);
    for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
  });

  it('dominoFor: a null answer is shop-made, `undefined` the field\'s (5x30 and a shop-made tenon into one leg, clear of each other)', () => {
    // The 5x30 (15 mm + c deep) stops short of the shop-made mortise's prism, so the two do not meet: no corner, nothing shortened.
    const doc = corner();
    const p = looseTenonPlan(doc, ALL(doc), { ...AUTO, domino: '5x30' }, { dominoFor: (j) => ([j.a, j.b].includes('AL') ? null : undefined) });
    if (typeof p === 'string') throw new Error(p);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(2);
    const leg = fresh(doc, p, 'FL');
    expect(leg.filter((m) => m.domino !== undefined).map((m) => [m.domino, m.depth])).toEqual([['5x30', 15 / 25.4 + C]]);
    expect(leg.filter((m) => !('domino' in m)).map((m) => m.depth)).toEqual([1 + C]);
    expect(fresh(doc, p, 'AL').every((m) => !('domino' in m))).toBe(true);
    expect(fresh(doc, p, 'AF').map((m) => m.domino)).toEqual(['5x30']);
    expect(p.newTypes.map((t) => t.domino)).toEqual(['5x30']);
  });

  it('a MIXED corner (10x50 and a shop-made tenon meeting in the leg): the Domino is not shortened; the later joint skipped (its sentence: the next test)', () => {
    // 10x50 reaches 25 mm + c past the face; the shop-made (Auto 1" + c, 1/4" thick) reaches past the Domino's near wall too.
    const doc = corner();
    expect(deep('10x50')).toBeGreaterThan(LEG - (LEG / 2 + 1 / 8) + TOUCH);
    expect(1 + C).toBeGreaterThan(LEG - (LEG / 2 + dominoDims('10x50').thickness / 2) + TOUCH);
    const p = looseTenonPlan(doc, ALL(doc), { ...AUTO, domino: '10x50' }, { dominoFor: (j) => ([j.a, j.b].includes('AL') ? null : undefined) });
    if (typeof p === 'string') throw new Error(p);
    expect(p.joints).toBe(1);
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0]!.reason).toMatch(/^(its Dominos would meet the .* joint's Dominos inside Front left leg \(try a shorter size\)|would meet the .* joint's Dominos inside Front left leg)$/);
    // Whichever joint is kept keeps its full depth: a 10x50 at l/2 + c, a shop-made one at Auto 1" + c.
    for (const m of fresh(doc, p, 'FL')) expect(m.depth).toBe(m.domino === '10x50' ? 25 / 25.4 + C : 1 + C);
  });

  it('final review #4: the skipped LATER joint\'s sentence follows its own kind, either way round', () => {
    // The same mixed corner, the shop-made joint chosen once as each apron's: whichever is later is skipped, and a shop-made later
    // joint (no Dominos of its own) reads `looseMeetsDomino`, a Domino later joint `dominoWouldMeet`.
    const doc = corner();
    const reasons = new Map<string, string>();
    for (const shop of ['AL', 'AF']) {
      const p = looseTenonPlan(doc, ALL(doc), { ...AUTO, domino: '10x50' }, { dominoFor: (j) => ([j.a, j.b].includes(shop) ? null : undefined) });
      if (typeof p === 'string') throw new Error(p);
      expect(p.joints).toBe(1);
      expect(p.skipped).toHaveLength(1);
      const s = p.skipped[0]!;
      const skippedShop = [s.a, s.b].some((n) => n === (shop === 'AL' ? 'Left apron' : 'Front apron'));
      // The EARLIER joint is the one planned: the apron that was not skipped.
      const other = [[s.a, s.b].includes('Left apron') ? 'Front apron' : 'Left apron', 'Front left leg'];
      const names = [`${other[0]} – ${other[1]}`, `${other[1]} – ${other[0]}`];
      const want = names.flatMap((n) => [skippedShop ? looseMeetsDomino(n, 'Front left leg') : dominoWouldMeet(n, 'Front left leg')]);
      expect(want).toContain(s.reason);
      reasons.set(skippedShop ? 'shop' : 'domino', s.reason);
    }
    // Both kinds of later joint occur across the two runs (the test reaches both branches).
    expect([...reasons.keys()].sort()).toEqual(['domino', 'shop']);
    expect(reasons.get('shop')).not.toMatch(/its Dominos|try a shorter size/);
    expect(looseMeetsDomino('Front apron – Front left leg', 'Front left leg'))
      .toBe('would meet the Front apron – Front left leg joint\'s Dominos inside Front left leg');
  });

  it('control: shop-made Auto on the same corner is shortened, not skipped (the corner rule still runs for a cut tenon)', () => {
    const doc = corner();
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(p.skipped).toEqual([]);
    // Auto h is 1" (+ c); the leg's two are shortened below it.
    expect(fresh(doc, p, 'FL').every((m) => m.depth! < 1 + C - 1e-9)).toBe(true);
  });
});

describe('shop-made is byte for byte as before (domino null)', () => {
  it('no planned mortise carries a `domino` key, and newTypes is []', () => {
    const doc = oneJoint();
    const p = plan(doc);
    const ms = allFresh(doc, p);
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) expect('domino' in m).toBe(false);
    expect(p.newTypes).toEqual([]);
    expect(applyLooseTenons(doc, p).hardwareTypes).toBe(doc.hardwareTypes);
  });
});

/*
 * Final review #2 (Dominos spec §5: "a Domino's length is the table's, never the depths'"): the drawn halves and the fill read the
 * half-length l / 2 for a pair `dominoOf` names, so a units switch (1/16" vs 2 mm clearance, inv 52: no stored number moves)
 * changes nothing drawn or weighed. A shop-made pair keeps `depth − c`.
 */
describe('a Domino pair\'s halves and fill are l / 2 whatever the units (spec §5)', () => {
  const METRIC: SloydDocument['units'] = { display: 'metric-mm', precision: 16 };
  /** One joint planned in IMPERIAL (depths l/2 + 1/16"), the apron another material (so B carries a fill), then `units`. */
  const planned = (units: SloydDocument['units'] | null, domino: DominoSize | null = '5x30') => {
    const doc = oneJoint();
    const after = applyLooseTenons(doc, plan(doc, { domino }));
    const swapped: SloydDocument = { ...after, boards: after.boards.map((b) => (b.id === 'AF' ? { ...b, material: 'walnut' } : b)) };
    return flatDocument(units ? { ...swapped, units } : swapped);
  };
  const halfVolumes = (flat: ReturnType<typeof flatDocument>) => [...looseTenonHalves(flat).values()].flat().map((h) => h.pieces[0]!.volume);
  const fillVolumes = (flat: ReturnType<typeof flatDocument>) => [...looseFills(flat).values()].flat().map((f) => f.volume);

  it('planned in imperial, switched to metric: each half and the fill are the round section × l/2', () => {
    // A Domino is round-ended (fu 898, C2): the fill weighs the exact stadium (W − T)·T + π·T²/4; the drawn half is the inscribed
    // stadium (HOLE_SEGMENTS / 2 = 24 chords per end), a regular 48-gon of radius T/2 plus the straight run.
    const d = dominoDims('5x30');
    const fill = ((d.width - d.thickness) * d.thickness + (Math.PI * d.thickness ** 2) / 4) * (d.length / 2);
    const drawn = ((d.width - d.thickness) * d.thickness + 24 * (d.thickness / 2) ** 2 * Math.sin(Math.PI / 24)) * (d.length / 2);
    for (const units of [null, METRIC]) {
      const flat = planned(units);
      const hs = halfVolumes(flat);
      expect(hs).toHaveLength(2);
      for (const v of hs) expect(v).toBeCloseTo(drawn, 12);
      expect(fillVolumes(flat)).toHaveLength(1);
      expect(fillVolumes(flat)[0]).toBeCloseTo(fill, 15);
    }
  });

  it('a shop-made pair keeps depth − c of the CURRENT units (byte for byte as before)', () => {
    const flat = planned(METRIC, null);
    const j = looseTenonJoints(flat)[0]!;
    const mb = mortisesOf(flat.boards[j.b]!).find((m) => m.id === j.pairs[0]!.mb)!;
    const t = Math.min(mb.long, mb.short), w = Math.max(mb.long, mb.short);
    expect(fillVolumes(flat)).toEqual([t * w * ((mb.depth as number) - mortiseClearance(METRIC))]);
  });
});

/** The DF 700 sizes (fu 916): table-driven through the same planner; a big Domino on thin stock and in a corner skips as before. */
describe('the DF 700 sizes (fu 916)', () => {
  const big = () => docOf(plumbTable(true, { leg: 4, apron: 1.75 }).filter((b) => ['FL', 'AF'].includes(b.id)));
  it('14x100 on 1-3/4" stock: marked, the table\'s section, l/2 + c deep, recognised as 14x100, its type made', () => {
    const doc = big();
    const p = plan(doc, { domino: '14x100' });
    expect(p.skipped).toEqual([]);
    const ms = allFresh(doc, p);
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) {
      expect(m.domino).toBe('14x100');
      expect(m.short).toBe(14 / 25.4);
      expect(m.long).toBe(28 / 25.4);
      expect(m.depth).toBe(50 / 25.4 + C);
    }
    const flat = flatDocument(applyLooseTenons(doc, p));
    const j = looseTenonJoints(flat);
    expect(j.flatMap((x) => x.pairs.map((_, k) => dominoOf(flat, x, k)))).toEqual(ms.slice(0, ms.length / 2).map(() => '14x100'));
    expect(p.newTypes.map((t) => t.name)).toEqual([dominoTypeName('14x100')]);
  });
  it('14x100 on a 3/4" apron: skipped too thin (the across), nothing planned', () => {
    const doc = oneJoint();
    const p = plan(doc, { domino: '14x100' });
    expect(p.joints).toBe(0);
    expect(p.skipped).toHaveLength(1);
    // fu 919: the Domino is named, never its thickness as a fraction; the need is T + two walls, ceiled to the tick.
    expect(p.skipped[0]!.reason).toBe(dominoAcrossTooThin('14x100', 14 / 25.4 + 2 * WALL, doc.units));
    expect(dominoAcrossTooThin('14x100', 14 / 25.4 + 2 * WALL, doc.units)).toBe('the joint is too thin for a Domino 14 × 100 (needs 13/16")');
  });
  it('a typed Count that does not fit names the Dominos (too short for 4 Dominos 14 × 100)', () => {
    const doc = big();
    const p = plan(doc, { domino: '14x100', count: 4 });
    expect(p.joints).toBe(0);
    expect(p.skipped.map((x) => x.reason)).toEqual([dominoTooShortFor(4, '14x100')]);
    expect(dominoTooShortFor(4, '14x100')).toBe('too short for 4 Dominos 14 × 100');
    expect(dominoTooShortFor(1, '5x30')).toBe('too short for 1 Domino 5 × 30');
  });
  it('a run too short for one Domino names it: the run, and the Domino\'s need (stops plus its width)', () => {
    // A 1" × 1-1/2" rail end: the across (1") takes 14 mm and two walls; the run (1-1/2") is short of 28 mm plus the two stops.
    const doc = docOf(plumbTable(true, { leg: 4, apron: 1 }).filter((b) => ['FL', 'AF'].includes(b.id))
      .map((b) => (b.id === 'AF' ? { ...b, width: 1.5, position: [b.position[0], b.position[1] + 2.5, b.position[2]] as [number, number, number] } : b)));
    const p = plan(doc, { domino: '14x100' });
    expect(p.joints).toBe(0);
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0]!.reason).toMatch(/^the joint is 1-1\/2" long, and a Domino 14 × 100 needs \d/);
    expect(p.skipped[0]!.reason).not.toMatch(/loose tenon/);
  });
  it('two 14x140s into one 4" leg at one height: the later joint skipped with dominoWouldMeet', () => {
    const doc = docOf(plumbTable(true, { leg: 4, apron: 1.75 }).filter((b) => ['FL', 'AF', 'AL'].includes(b.id)));
    const p = plan(doc, { domino: '14x140' });
    expect(p.joints).toBe(1);
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0]!.reason).toMatch(/^its Dominos would meet the .* joint's Dominos inside Front left leg \(try a shorter size\)$/);
  });
});
