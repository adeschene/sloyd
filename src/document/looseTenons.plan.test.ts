import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { BiscuitSlot, Board, Definition, Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { looseAgainPlan } from './looseAgain';
import { looseTenonJoints } from './looseTenons';
import { mortiseFaults, mortiseFrame, mortisesOf } from './mortises';
import { biscuitSpec } from './biscuitModel';
import { rectTenonFaults } from './rectTenons';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { buttAlreadyJoined, buttLeaning } from './biscuitText';
import { linksToShapes } from './linksToShapes';
import { flatDocument, worldParts } from './tree';
import { gluedTop, looseCarcase, plainDoorFrame, plumbTable } from './looseTenonFixtures';
import {
  LOOSE_COUNT, LOOSE_NO_JOINT, looseAlreadyJoined, looseFaultReason, looseFeatureFaultReason, looseInTheWay, looseLeaning, looseOutsideDefinition, looseTenonedNote,
} from './looseTenonText';
import { mm } from './holes';
import { toWorld } from './snapPoints';

/*
 * Loose tenons Task 5 (spec §7): Loose tenon the joints' planner. Expected numbers are the MEASURED record
 * (`looseTenons.measure.test.ts`, the report's "Measured" table), never the planner's own output read back here.
 */

const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const T = 0.75;
const g16 = (n: number) => n / 16;
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Plan'), boards, ...over });
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
type Plan = Exclude<ReturnType<typeof looseTenonPlan>, string>;

function plan(doc: SloydDocument, f: Partial<LooseFields> = {}, ids = ALL(doc)): Plan {
  const p = looseTenonPlan(doc, ids, { ...AUTO, ...f });
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
/** The NEW mortises the plan writes on world part `id`. */
function fresh(doc: SloydDocument, p: Plan, id: string): readonly Mortise[] {
  const before = new Set(mortisesOf(worldParts(doc).find((b) => b.id === id)!).map((m) => m.id));
  return mortisesOf(p.parts.get(id) ?? {}).filter((m) => !before.has(m.id));
}
/** Written: every mortise fault-free, and every planned mortise half of a recognised loose pair. */
function sound(doc: SloydDocument, p: Plan): SloydDocument {
  const after = applyLooseTenons(doc, p);
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
  const paired = new Set(looseTenonJoints(flat).flatMap((j) => j.pairs.flatMap((x) => [`${flat.boards[j.a]!.id}/${x.ma}`, `${flat.boards[j.b]!.id}/${x.mb}`])));
  const planned = [...p.parts.keys()].flatMap((id) => fresh(doc, p, id).map((m) => `${id}/${m.id}`));
  expect(planned.length).toBeGreaterThan(0);
  for (const k of planned) expect(paired.has(k)).toBe(true);
  return after;
}
/** Fu 938: a union's plan, written: fault-free everywhere (a union mortise on a link-mate with no joint there pairs nothing, so
 *  `sound`'s every-planned-mortise-paired check does not apply). */
function unionSound(doc: SloydDocument, p: Plan): SloydDocument {
  const after = applyLooseTenons(doc, p);
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
  return after;
}
const skips = (p: Plan) => p.skipped.map((s) => `${s.a} – ${s.b}: ${s.reason}`);

describe('Loose tenon the joints: a door frame (the happy path)', () => {
  it('four joints, each ONE pair (T 1/4", W 2", h 1" each side), recognised; the note', () => {
    const doc = plainDoorFrame();
    const p = plan(doc);
    expect(p.joints).toBe(4);
    expect(p.skipped).toEqual([]);
    expect(p.skippedIds).toEqual([]);
    const after = sound(doc, p);
    expect(looseTenonJoints(flatDocument(after)).map((j) => j.pairs.length)).toEqual([1, 1, 1, 1]);
    expect(looseTenonedNote(p.joints, p.skipped)).toBe('Loose-tenoned 4 joints.');
  });

  it('applyLooseTenons of a plan with no parts is the document itself', () => {
    const doc = plainDoorFrame();
    expect(applyLooseTenons(doc, { parts: new Map(), joints: 0, skipped: [], skippedIds: [], newTypes: [], doubled: 0 })).toBe(doc);
  });
});

describe('typed fields (spec §7.2)', () => {
  it('a typed Count outside 1..24 refuses', () => {
    const doc = plainDoorFrame();
    for (const count of [0, 25, 1.5]) expect(looseTenonPlan(doc, ALL(doc), { ...AUTO, count })).toBe(LOOSE_COUNT);
  });

  it('typed T 3/8" on 3/4" stock FITS (3/8" of walls ≥ 2 × 1/8": the brief\'s "skips" was wrong arithmetic, measured); 9/16" skips as too thin', () => {
    const doc = plainDoorFrame();
    const ok = plan(doc, { thickness: 3 / 8 });
    expect(ok.joints).toBe(4);
    for (const m of fresh(doc, ok, 'rail-b')) expect([m.short, m.inset]).toEqual([3 / 8, T / 2]);
    sound(doc, ok);
    const thin = plan(doc, { thickness: 9 / 16 });
    expect(thin.joints).toBe(0);
    expect(thin.parts.size).toBe(0);
    expect(thin.skipped.map((s) => s.reason)).toEqual(Array(4).fill('the joint is too thin for a 9/16" loose tenon (needs 13/16")'));
  });

  it('Auto too thin: two 1/4" boards edge to edge (T 1/4" leaves no walls)', () => {
    const g = (id: string, z: number) => createBoard({ id, name: `Board ${id}`, length: 20, width: 6, thickness: 0.25, position: [0, 0, z] });
    const p = plan(docOf([g('1', 0), g('2', 6)]));
    expect(skips(p)).toEqual(['Board 1 – Board 2: the joint is too thin for a 1/4" loose tenon (needs 1/2")']);
  });

  it('a typed Depth is h on both sides (stored h + 1/16")', () => {
    const doc = plainDoorFrame();
    const p = plan(doc, { depth: 3 / 4 });
    for (const id of ['rail-b', 'stile-l']) for (const m of fresh(doc, p, id)) expect(m.depth).toBe(3 / 4 + 1 / 16);
    sound(doc, p);
  });

  it('Ruling 2: Count typed 6 on a 4" apron skips as too short (W = (3 1/2 − 5 × 1/4)/6 = 3/8" < 2T); a typed W 4" too', () => {
    const doc = docOf(plumbTable(false));
    const six = plan(doc, { count: 6 });
    expect(six.joints).toBe(0);
    expect(six.skipped.map((s) => s.reason)).toEqual(Array(8).fill('too short for 6 loose tenons'));
    expect(plan(doc, { count: 5 }).joints).toBe(8);   // control: W = (3.5 − 1)/5 = 1/2" = 2T fits
    expect(plan(doc, { width: 4 }).skipped.map((s) => s.reason)).toEqual(Array(8).fill('the joint is 4" long, and a loose tenon needs 4-1/2"'));
  });
});

describe('per-joint skips, each named', () => {
  it('too shallow: a shelf between the Left side and a 1/2" divider (h = 1/2 − 1/8 − 1/16 = 5/16" < 3/8" on the divider\'s face)', () => {
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: 18 - 0.25 - T, width: 11.25, thickness: T, position: [T, 15, 0] });
    const doc = docOf([...looseCarcase({ divider: true }), shelf]);
    const p = plan(doc);
    expect(skips(p)).toEqual(['Shelf – Divider: Divider is too thin to take a loose tenon (needs 9/16")']);
    // A typed Depth under 3/8" names the number, not a part (fu 906 B).
    expect(plan(docOf(looseCarcase()), { depth: 1 / 4 }).skipped.map((s) => s.reason)[0]).toBe('a 1/4" deep loose tenon is too shallow (needs 3/8")');
    expect(fresh(doc, p, 'S').map((m) => [m.from, m.depth])).toEqual([['min', 17 / 16], ['min', 17 / 16]]);
    sound(doc, p);
  });

  it('already loose-tenoned: a second run skips every joint with ITS sentence (before faceBlocked\'s "already joined") and writes nothing', () => {
    const doc = plainDoorFrame();
    const once = applyLooseTenons(doc, plan(doc));
    const again = plan(once);
    expect(again.joints).toBe(0);
    expect(again.parts.size).toBe(0);
    expect(again.skipped.map((s) => s.reason)).toEqual(Array(4).fill(looseAlreadyJoined));
    expect(again.skippedIds).toEqual([['rail-b', 'stile-l'], ['rail-t', 'stile-l'], ['rail-b', 'stile-r'], ['rail-t', 'stile-r']]);
    expect(applyLooseTenons(once, again)).toBe(once);
    expect(looseTenonedNote(again.joints, again.skipped.slice(0, 1))).toBe(`Nothing loose-tenoned. Skipped Bottom rail – Left stile: ${looseAlreadyJoined}.`);
  });

  it('already joined (not loose): one hand mortise in the stile at the bottom rail keeps faceBlocked\'s sentence', () => {
    const base = plainDoorFrame();
    const m: Mortise = { id: 'hand', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 4.25, acrossFrom: 'min', inset: T / 2, long: 2, short: 0.25, depth: 1 };
    const doc = { ...base, boards: base.boards.map((b) => (b.id === 'stile-l' ? { ...b, mortises: [m] } : b)) };
    const p = plan(doc);
    expect(skips(p)).toEqual([`Bottom rail – Left stile: ${buttAlreadyJoined('Left stile', 'width', 'max')}`]);
    expect(p.joints).toBe(3);
  });

  it('head-on, too shallow once split: shelves into both faces of a 3/4" side at one height — the corner tiers join both', () => {
    // By ruling (fu 950, head-on pairs take fu 947's corner tiers). Old value (master): 1 joint, skipped `Right shelf – Middle:
    // looseWouldMeet('Left shelf – Middle')`, the side keeping the earlier joint's two mortises at 10/16". Now tier 3 narrows both joints to
    // 1-3/4" and moves the later one 1-13/16" along the shelves' run (`looseTenons.singleRowTiers.test.ts` gate 2 (a) derives it),
    // both at full depth on the side (9/16" + 1/16").
    const side = createBoard({ id: 'M', name: 'Middle', length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [18, 0, 0] });
    const shelf = (id: string, name: string, x: number) => createBoard({ id, name, length: 12, width: 11.25, thickness: T, position: [x, 15, 0] });
    const doc = docOf([side, shelf('A', 'Left shelf', 6), shelf('B', 'Right shelf', 18 + T)]);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(skips(p)).toEqual([]);
    expect(fresh(doc, p, 'M').map((m) => [m.from, m.station, m.long, m.depth])).toEqual([
      ['min', 133 / 16, 7 / 4, 10 / 16], ['min', 47 / 16, 7 / 4, 10 / 16], ['max', 162 / 16, 7 / 4, 10 / 16], ['max', 76 / 16, 7 / 4, 10 / 16],
    ]);
    sound(doc, p);
  });

  it('head-on (fu 907): shelves into both faces of a 2" post — both shortened evenly to 7/8"', () => {
    // h0 = 1" each side; 2 × (1 + 1/16) > 2", so they meet head-on. The even split: (2 − 2/16 − 1/32) / 2 = 0.922 → 7/8, stored 15/16"
    // each, 1/8" of post between them. (Before fu 907 the later joint was skipped.)
    const post = createBoard({ id: 'M', name: 'Post', length: 30, width: 11.25, thickness: 2, posture: 'upright', rotation: 90, position: [18, 0, 0] });
    const shelf = (id: string, name: string, x: number) => createBoard({ id, name, length: 12, width: 11.25, thickness: T, position: [x, 15, 0] });
    const doc = docOf([post, shelf('A', 'Left shelf', 6), shelf('B', 'Right shelf', 20)]);
    const p = plan(doc);
    expect(skips(p)).toEqual([]);
    expect(p.joints).toBe(2);
    expect(new Set(fresh(doc, p, 'M').map((m) => m.depth))).toEqual(new Set([15 / 16]));
    sound(doc, p);
  });

  it('would meet (square, too shallow once cleared): 1" legs, centred 1/2" aprons — h falls to 1/4"; the corner tiers join all 8', () => {
    // By ruling (fu 949, single rows take fu 947's corner tiers). Old value (master): 4 joints, each leg's later joint skipped
    // `would meet the … joint's mortise`, each leg keeping ONE mortise at full depth (13/16" + 1/16"). Now tier 3 narrows both joints
    // to 1-1/8" and moves the side one 1-3/16" up (`looseTenons.singleRowTiers.test.ts` (a) derives it; T is 1/4" here too), both
    // at full depth.
    const doc = docOf(plumbTable(true, { leg: 1, apron: 0.5 }));
    const p = plan(doc);
    expect(p.joints).toBe(8);
    expect(p.skipped).toEqual([]);
    for (const leg of ['FL', 'FR', 'BL', 'BR']) {
      expect(fresh(doc, p, leg).map((m) => [m.face, m.station, m.long, m.depth])).toEqual([['width', 26, 9 / 8, 14 / 16], ['thickness', 26 + 19 / 16, 9 / 8, 14 / 16]]);
    }
    sound(doc, p);
  });

  it('an ADDED fault on an existing feature (C11): a face biscuit slot in the rail\'s broad face, clear of the end, inside the mortise\'s reach', () => {
    const base = plainDoorFrame();
    const sp = biscuitSpec('0');
    // Across the rail's width (2 1/2"), centred; 0.6" in from its min end, so the contact probe (1/8" deep) never sees it; its
    // floor reaches 0.31" into the 3/4" thickness, past the planned mortise's 1/4" near wall (1/4"..1/2" of the thickness).
    const slot: BiscuitSlot = { id: 'fs', face: 'thickness', from: 'min', along: 'width', alongFrom: 'min', station: (2.5 - sp.long) / 2, long: sp.long, acrossFrom: 'min', inset: 0.6, short: sp.short, depth: sp.depth, biscuit: '0' };
    const doc = { ...base, boards: base.boards.map((b) => (b.id === 'rail-b' ? { ...b, biscuitSlots: [slot] } : b)) };
    const rail = worldParts(doc).find((b) => b.id === 'rail-b')!;
    expect(biscuitSlotFaults(rail, slot, doc.bandTypes)).toEqual([]);
    const p = plan(doc);
    expect(skips(p)).toEqual([`Bottom rail – Left stile: ${looseFeatureFaultReason('Bottom rail', 'length', 'min', 'biscuit slot', 'meets')}`]);
    expect(looseFeatureFaultReason('Bottom rail', 'length', 'min', 'biscuit slot', 'meets')).toBe('its mortise in Bottom rail\'s length min end would meet a biscuit slot in Bottom rail');
    expect(p.joints).toBe(3);
    expect(fresh(doc, p, 'rail-b').map((m) => m.from)).toEqual(['max']);
    sound(doc, p);
  });
});

describe('the decider is the backstop (step 8)', () => {
  it('a blind bore from the top\'s upper face, clear of the contact probe, where the Right side\'s second mortise goes: that joint skipped', () => {
    // 1/2" bore 0.6" deep from the top face (its bottom 0.15" above the underside: the 1/8" probe never sees it), over the Right
    // side's centre at the second mortise's station (133/16"); the planned top mortise (9/16" + 1/16" deep) meets it.
    const bore = { id: 'h', face: 'thickness' as const, from: 'max' as const, diameter: 0.5, depth: 0.6, along: 'width' as const, alongFrom: 'min' as const, station: 133 / 16, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 36 - T / 2 };
    const doc = docOf(looseCarcase({ T: { holes: [bore] } }));
    const p = plan(doc);
    expect(skips(p)).toEqual([`Right – Top: ${looseFaultReason('Top', 'thickness', 'min', 'meets')}`]);
    expect(p.joints).toBe(3);
    sound(doc, p);
  });
});

describe('a cut no stop clears (spec §7.2: BB\'s cut stops)', () => {
  it('a panel groove the whole length of the left stile\'s inner edge, under both mortises: those two joints skipped, in the way', () => {
    const base = plainDoorFrame();
    const groove = { id: 'g', face: 'width' as const, from: 'max' as const, across: 'length' as const, offset: 0.3, width: 0.15, depth: 0.5, stopMin: 0, stopMax: 0 };
    const doc = { ...base, boards: base.boards.map((b) => (b.id === 'stile-l' ? { ...b, cuts: [groove] } : b)) };
    const p = plan(doc);
    expect(skips(p)).toEqual(['Bottom rail', 'Top rail'].map((r) => `${r} – Left stile: ${looseInTheWay('Left stile')}`));
    expect(p.joints).toBe(2);
    sound(doc, p);
  });
});

describe('an added fault that is NOT a meet (Ruling 11: named by the feature and its kind)', () => {
  it('a 2" block with a rect tenon on its far end, its near end on a stile: the block\'s 1 1/16" mortise reaches the tenon\'s clear zone', () => {
    // On-edge block: length → x (2"), width → y (2 1/2"), thickness → z (3/4"); its min end on the stile's max-width edge. The rect
    // tenon on its max end, 1" long, so its clear zone is length 1..2; the block's planned mortise runs 0..1 1/16" (h 1" + 1/16").
    // mortiseFaults never reads a rect tenon (only round tenon zones), so only the tenon's own decider sees it: `clear`.
    const stile = createBoard({ id: 'S', name: 'Stile', posture: 'upright', length: 30, width: 2.5, thickness: T, position: [0, 0, 0] });
    const tenon = { id: 't', end: 'max' as const, length: 1, width: 2, widthFrom: 'min' as const, widthInset: 0.25, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 };
    const block = createBoard({ id: 'K', name: 'Block', posture: 'on-edge', length: 2, width: 2.5, thickness: T, position: [2.5, 10, 0], rectTenons: [tenon] });
    const doc = docOf([stile, block]);
    expect(rectTenonFaults(worldParts(doc).find((b) => b.id === 'K')!, tenon)).toEqual([]);
    const p = plan(doc);
    expect(p.joints).toBe(0);
    expect(skips(p)).toEqual([`Block – Stile: ${looseFeatureFaultReason('Block', 'length', 'min', 'tenon', 'clear')}`]);
    expect(looseFeatureFaultReason('Block', 'length', 'min', 'tenon', 'clear')).toBe('its mortise in Block\'s length min end would cut into the wood around a tenon in Block');
    // Control: typed Depth 3/4" (mortise 0..13/16", short of the zone) is cut and recognised.
    sound(doc, plan(doc, { depth: 3 / 4 }));
  });
});

describe('whole-action refusals (before any edit)', () => {
  it('no offered joint', () => {
    const doc = plainDoorFrame();
    expect(looseTenonPlan(doc, ['stile-l', 'stile-r'], AUTO)).toBe(LOOSE_NO_JOINT);
  });

  it('a leaning part in an offered joint: refused in THIS action\'s words (Ruling 9), never buttJoints\' biscuit sentence', () => {
    const doc = docOf(looseCarcase({ L: { lean: { x: 0.05, z: 0, face: 'thickness' } } }));
    const before = structuredClone(doc);
    const r = looseTenonPlan(doc, ALL(doc), AUTO);
    expect(r).toBe(looseLeaning('Left'));
    expect(r).toBe('Left leans — clear the lean before loose-tenoning its joints.');
    expect(r).not.toBe(buttLeaning('Left'));
    expect(doc).toEqual(before);
  });

  it('a joint across a definition boundary whose other copy is not planned', () => {
    const top = createBoard({ id: 'T', name: 'Top', length: 36, width: 11.25, thickness: T, position: [0, 0, 0] });
    const d: Definition = { id: 'd', boards: [top], instances: [], hardware: [] };
    const inst = (id: string, x: number) => ({ id, name: `Top ${id}`, definition: 'd', position: [x, 30 + T, 0] as [number, number, number], rotation: 0 as const });
    const side = looseCarcase()[1]!;
    const doc = docOf([side], { definitions: [d], instances: [inst('i1', 0), inst('i2', 100)] });
    const before = structuredClone(doc);
    const name = flatDocument(doc).boards.find((b) => b.id === 'i1/T')!.name;
    expect(looseTenonPlan(doc, ['L', 'i1/T'], AUTO)).toBe(looseOutsideDefinition(name, 'Top i1'));
    expect(doc).toEqual(before);
  });
});

/** The door frame with two of its parts linked as one Shape (inv 45: mortises SHARED): `ids` by board index; `offset` moves the
 *  top rail back (z) that far first. */
function linked(ids: [number, number], offset = 0): SloydDocument {
  const base = plainDoorFrame();
  const raw = { ...base, boards: base.boards.map((b) => (b.id === 'rail-t' ? { ...b, position: [b.position[0], b.position[1], offset] as [number, number, number] } : b)) };
  const doc = migrateDocument(linksToShapes(raw, new Map([[raw.boards[ids[0]]!, 'X'], [raw.boards[ids[1]]!, 'X']])));
  expect(doc.shapes).toHaveLength(1);
  return doc;
}

describe('linked rails (inv 45)', () => {
  it('two linked rails that agree: ONE target (the Shape holds the two end mortises), every joint recognised', () => {
    const doc = linked([2, 3]);
    const p = plan(doc);
    expect(p.joints).toBe(4);
    const after = sound(doc, p);
    expect(after.shapes).toHaveLength(1);
    expect(mortisesOf(after.shapes[0]!)).toHaveLength(2);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(4);
  });

  it('two linked STILES (their mortises on opposite edges; fu 938, was a refusal): the UNION, both edges on each, every joint recognised', () => {
    const doc = linked([0, 1]);
    const before = structuredClone(doc);
    const p = plan(doc);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(4);
    const after = unionSound(doc, p);
    expect(after.shapes).toHaveLength(1);
    // Each stile's two own mortises and its mate's two, on the opposite edge.
    expect(mortisesOf(after.shapes[0]!)).toHaveLength(4);
    expect(new Set(mortisesOf(after.shapes[0]!).map((m) => `${m.face}/${m.from}`)).size).toBe(2);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(4);
    expect(doc).toEqual(before);
  });

  it('linked rails, the top one 1/4" proud of the stiles (no joint; fu 938, was the link post-condition): the unplanned mate takes the union', () => {
    const doc = linked([2, 3], 0.25);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    const after = unionSound(doc, p);
    expect(after.shapes).toHaveLength(1);
    expect(mortisesOf(after.shapes[0]!)).toHaveLength(2);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(2);
  });
});

describe('metric (spec §7.2)', () => {
  it('the metric door frame: T 6 mm, W 50 mm, depth 27 mm, recognised', () => {
    const doc = plainDoorFrame({ display: 'metric-mm', precision: 16 } as SloydDocument['units']);
    const p = plan(doc);
    expect(p.joints).toBe(4);
    for (const m of fresh(doc, p, 'rail-b')) {
      expect(m.short).toBeCloseTo(mm(6), 12);
      expect(m.long).toBeCloseTo(mm(50), 12);
      expect(m.depth).toBeCloseTo(mm(27), 12);
    }
    sound(doc, p);
  });
});

describe('a MIRRORED instance (Review Focus 1: flags, not arithmetic)', () => {
  it('a carcase placed mirrored and plain from one definition: every joint pairs; the stored starts on the grid, flags min', () => {
    const d: Definition = { id: 'd', boards: looseCarcase(), instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) => ({ id, name: `Case ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true as const } : {}) });
    const doc = docOf([], { definitions: [d], instances: [inst('i1', 100, true), inst('i2', 0, false)] });
    const p = plan(doc);
    expect(p.joints).toBe(8);
    const after = sound(doc, p);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
    for (const b of after.definitions[0]!.boards as Board[]) {
      for (const m of mortisesOf(b)) {
        expect(Number.isInteger((m.station - m.long / 2) * 16)).toBe(true);
        expect([m.alongFrom, m.acrossFrom]).toEqual(['min', 'min']);
      }
    }
    // The sides' stored mortises: the measured carcase's (47/16, 133/16 at each end).
    expect(mortisesOf((after.definitions[0]!.boards as Board[]).find((b) => b.id === 'L')!).map((m) => m.station)).toEqual([47, 133, 47, 133].map(g16));
  });
});

describe('a 30" glued-up top', () => {
  it('two edge joints, four tenons each, recognised', () => {
    const doc = docOf(gluedTop());
    const p = plan(doc);
    expect(p.joints).toBe(2);
    sound(doc, p);
  });
});

/* Loose tenon again Task 2 (fu 901; spec §6): the planner restricted to some joints (`only`) and a kept thickness (`thicknessFor`). */
describe('looseTenonPlan opts (fu 901)', () => {
  const door = () => plainDoorFrame();
  const nameOf = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!.name;

  it('only: keeping the two bottom-rail joints plans exactly those; the top rail is untouched', () => {
    const doc = door();
    const p = looseTenonPlan(doc, ALL(doc), AUTO, { only: (j) => j.sides.some((s) => s.b.name === 'Bottom rail') });
    if (typeof p === 'string') throw new Error(p);
    expect(p.joints).toBe(2);
    expect(p.skipped).toEqual([]);
    expect([...p.parts.keys()].map((id) => nameOf(doc, id)).sort()).toEqual(['Bottom rail', 'Left stile', 'Right stile']);
    sound(doc, p);
  });

  it('thicknessFor supplies T on Auto; a typed Thickness wins over it', () => {
    const doc = door();
    const kept = looseTenonPlan(doc, ALL(doc), AUTO, { thicknessFor: () => 5 / 16 });
    if (typeof kept === 'string') throw new Error(kept);
    for (const id of kept.parts.keys()) for (const m of fresh(doc, kept, id)) expect(Math.min(m.long, m.short)).toBe(5 / 16);
    const typed = looseTenonPlan(doc, ALL(doc), { ...AUTO, thickness: 3 / 8 }, { thicknessFor: () => 5 / 16 });
    if (typeof typed === 'string') throw new Error(typed);
    for (const id of typed.parts.keys()) for (const m of fresh(doc, typed, id)) expect(Math.min(m.long, m.short)).toBe(3 / 8);
    // A null from thicknessFor is Auto (1/4" on 3/4" stock).
    const auto = looseTenonPlan(doc, ALL(doc), AUTO, { thicknessFor: () => null });
    if (typeof auto === 'string') throw new Error(auto);
    for (const id of auto.parts.keys()) for (const m of fresh(doc, auto, id)) expect(Math.min(m.long, m.short)).toBe(1 / 4);
  });
});

/*
 * fu 903 (2026-12-02): a reveal. The across centre is the CONTACT's (`sharedOn`, the shared span), never the receiving face's, so a
 * rail set back from a leg's face is tenoned on the rail's centre and the leg's mortise lands set back with it: no offset field is
 * needed for a reveal. Measured on a leg and a front apron set back 1/4" (one row) and a 1 1/2" apron (two rows).
 */
describe('a reveal (fu 903): the row is centred on the contact, not on the receiving face', () => {
  const revealed = (legW: number, t: number, back: number) => docOf([
    createBoard({ id: 'L', name: 'Leg', length: 28, width: legW, thickness: legW, posture: 'upright', position: [0, 0, 0] }),
    createBoard({ id: 'A', name: 'Apron', length: 10, width: 4, thickness: t, posture: 'on-edge', position: [legW, 24, back] }),
  ]);
  /** Each new mortise's mouth centre on world part `id`, world z (the joint's across axis here). */
  const zs = (doc: SloydDocument, p: Plan, id: string) => fresh(doc, p, id).map((m) => {
    const b = p.parts.get(id)!;
    const c = mortiseFrame(b, m).centre;
    return toWorld(b, { length: c[0], width: c[1], thickness: c[2] })[2];
  });

  it('one row: a 3/4" apron set back 1/4" on a 1 3/4" leg — both mortises at z 5/8", not the leg face\'s 7/8"', () => {
    const doc = revealed(1.75, T, 0.25);
    const p = plan(doc);
    expect(p.joints).toBe(1);
    sound(doc, p);
    for (const id of ['L', 'A']) for (const z of zs(doc, p, id)) expect(z).toBeCloseTo(0.25 + T / 2, 9);
    expect(zs(doc, p, 'L')[0]).not.toBeCloseTo(1.75 / 2, 3);
  });

  it('two rows: a 1 1/2" apron set back 1/4" on a 2 1/2" leg — the rows symmetric about z 1", not the leg face\'s 1 1/4"', () => {
    const doc = revealed(2.5, 1.5, 0.25);
    const p = plan(doc, { rows: 2 });
    expect(p.joints).toBe(1);
    sound(doc, p);
    for (const id of ['L', 'A']) {
      const z = zs(doc, p, id).sort((a, b) => a - b);
      expect(z).toHaveLength(2);
      expect((z[0]! + z[1]!) / 2).toBeCloseTo(1, 9);
    }
  });
});

/*
 * Round-ended mortises Task 6 (spec §7, fu 898): `LooseFields.ends`. Shop-made joints planned with `ends: 'round'` store it on every
 * planned mortise, both sides; the default stores no key; a Domino never stores it (C9: round by its size).
 */
describe('Ends: Round (fu 898)', () => {
  const planned = (doc: SloydDocument, p: Plan) => [...p.parts.keys()].flatMap((id) => fresh(doc, p, id));
  it('the door frame planned round: every planned mortise, both sides, stores ends round; the plan pairs and is sound', () => {
    const doc = plainDoorFrame();
    const p = plan(doc, { ends: 'round' });
    expect(p.joints).toBe(4);
    const ms = planned(doc, p);
    expect(ms).toHaveLength(8);
    for (const m of ms) expect(m.ends).toBe('round');
    sound(doc, p);
  });
  it('the default (square) stores no ends key', () => {
    const doc = plainDoorFrame();
    for (const m of planned(doc, plan(doc))) expect('ends' in m).toBe(false);
    for (const m of planned(doc, plan(doc, { ends: null }))) expect('ends' in m).toBe(false);
  });
  it('a Domino plan with Ends round stores NO ends key (C9)', () => {
    const doc = plainDoorFrame();
    const ms = planned(doc, plan(doc, { ends: 'round', domino: '5x30' }));
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) { expect(m.domino).toBe('5x30'); expect('ends' in m).toBe(false); }
  });
  it('round pair across a mirrored instance: the definition stores ends on every mortise and every joint pairs', () => {
    const d: Definition = { id: 'd', boards: looseCarcase(), instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) => ({ id, name: `Case ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true as const } : {}) });
    const doc = docOf([], { definitions: [d], instances: [inst('i1', 100, true), inst('i2', 0, false)] });
    const p = plan(doc, { ends: 'round' });
    expect(p.joints).toBe(8);
    const after = sound(doc, p);
    expect(looseTenonJoints(flatDocument(after))).toHaveLength(8);
    for (const b of after.definitions[0]!.boards as Board[]) for (const m of mortisesOf(b)) expect(m.ends).toBe('round');
  });
});

describe('linked copies must agree on ends (fu 898: agreeMortises compares ends)', () => {
  it('Again on two linked rails whose joints were left with different ends (a hand edit) keeps all four: the Shape cannot hold both', () => {
    const before = linked([2, 3]);
    const doc = applyLooseTenons(before, plan(before, { ends: 'round' }));
    // Hand edit: the stiles' halves of the BOTTOM rail's joints made square; the Shape's (both rails') and the top rail's stay round.
    const flat = flatDocument(doc);
    const square = new Set(looseTenonJoints(flat).flatMap((j) => {
      const [a, b] = [flat.boards[j.a]!, flat.boards[j.b]!];
      if (a.id !== 'rail-b' && b.id !== 'rail-b') return [];
      return j.pairs.map((p) => (a.id === 'rail-b' ? p.mb : p.ma));
    }));
    expect(square.size).toBe(2);
    const edited: SloydDocument = { ...doc, boards: (doc.boards as Board[]).map((b) => (b.id.startsWith('stile') ? { ...b, mortises: mortisesOf(b).map((m) => { if (!square.has(m.id)) return m; const { ends: _e, ...rest } = m; return rest; }) } : b)) };
    // Fu 941: Again plans the union now. The two joints at each rail end share ONE stored mortise in the Shape; the top rail's
    // (round) cannot join the bottom's (square) there, so it is kept, and the bottom's, whose mortise IS the kept joint's, with it.
    const r = looseAgainPlan(edited, ALL(edited), AUTO);
    if (typeof r === 'string') throw new Error(r);
    expect(r.joints).toBe(0);
    expect(r.skipped.map((x) => `${x.a} – ${x.b}: ${x.reason}`)).toMatchInlineSnapshot(`
      [
        "Bottom rail – Left stile: it shares a mortise with Top rail – Left stile, which stays as it is — its old loose tenons are kept",
        "Top rail – Left stile: would meet the Bottom rail – Left stile joint's mortise — its old loose tenons are kept",
        "Bottom rail – Right stile: it shares a mortise with Top rail – Right stile, which stays as it is — its old loose tenons are kept",
        "Top rail – Right stile: would meet the Bottom rail – Right stile joint's mortise — its old loose tenons are kept",
      ]
    `);
  });
});
