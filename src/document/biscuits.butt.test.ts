import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { BandType, BiscuitSlot, Board, Definition, HoleRow, Mortise, SloydDocument } from './types';
import { chamferCut } from './angleCuts';
import { BUILT_IN_BAND } from './bandModel';
import { biscuitSpec } from './biscuitModel';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitSlotsOf, faceSlotPrism } from './biscuitSlots';
import { hardwareTotals } from './hardware';
import { toWorld } from './snapPoints';
import { biscuitJoints } from './splines';
import { flatDocument, worldParts } from './tree';
import {
  applyButtBiscuits, buttBiscuitPlan, buttJoints, type BiscuitFields, type ButtPlan,
} from './biscuits';
import {
  BUTT_COUNT, BUTT_NO_JOINT, buttAlreadyBiscuited, buttAlreadyJoined, buttBiscuitedNote, buttFaultReason, buttInTheWay, buttLeaning,
  buttOutsideDefinition, buttPartTooThin, buttShaped, buttTooNarrow, buttTooShortFor, buttTooThin,
} from './biscuitText';

/*
 * Butt biscuits Task 6 (spec §8): Biscuit the joints. Every expected number is the MEASURED table (the plan's "Measured Auto
 * values", Step 1), never the planner's own output. The carcase: a bottom (y 0..3/4), two upright sides turned 90 (thickness
 * along X, width along Z), a top (y 30 3/4..31 1/2); 36" wide, 11 1/4" deep, 3/4" stock.
 */

const T = 0.75;
const AUTO: BiscuitFields = { size: null, count: null };
const g16 = (n: number) => n / 16;
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Carcase'), boards, ...over });
const side = (id: string, name: string, x: number, o: Partial<Board> = {}) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0], ...o });
const flatP = (id: string, name: string, y: number, o: Partial<Board> = {}) =>
  createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0], ...o });
const carcase = (o: { L?: Partial<Board>; T?: Partial<Board> } = {}) =>
  [flatP('B', 'Bottom', 0), side('L', 'Left', 0, o.L), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T, o.T)];
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);

function plan(doc: SloydDocument, f: BiscuitFields = AUTO, ids = ALL(doc)): ButtPlan {
  const p = buttBiscuitPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
/** The NEW face slots the plan writes on world part `id` (the plan's part minus the part as it was). */
function fresh(doc: SloydDocument, p: ButtPlan, id: string): readonly BiscuitSlot[] {
  const before = new Set(biscuitSlotsOf(worldParts(doc).find((b) => b.id === id)!).map((s) => s.id));
  return biscuitSlotsOf(p.parts.get(id) ?? { }).filter((s) => !before.has(s.id));
}
/** A slot's mouth corners in the world. */
const mouthWorld = (b: Board, s: BiscuitSlot) => faceSlotPrism(b, s).mouth.map((q) => toWorld(b, { length: q[0], width: q[1], thickness: q[2] }));
/** Every slot of the written document fault-free, and every planned slot in a FACE pair of `biscuitJoints` (one pair per slot). */
function sound(doc: SloydDocument, p: ButtPlan) {
  const after = applyButtBiscuits(doc, p);
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const s of biscuitSlotsOf(b)) expect(biscuitSlotFaults(b, s, after.bandTypes)).toEqual([]);
  const paired = new Set(biscuitJoints(flat).flatMap((j) => j.pairs.filter((x) => x.kind === 'face')
    .flatMap((x) => [`${flat.boards[j.a]!.id}/${x.sa}`, `${flat.boards[j.b]!.id}/${x.sb}`])));
  const planned = [...p.parts.keys()].flatMap((id) => fresh(doc, p, id).map((s) => `${id}/${s.id}`));
  expect(planned.length).toBeGreaterThan(0);
  for (const k of planned) expect(paired.has(k)).toBe(true);
  return after;
}
/** Every NEW slot on world part `a` has a slot on world part `b` whose world mouth corners coincide with its own to 1e-9 (both
 *  ways round: the same four corners). */
function mouthsCoincide(doc: SloydDocument, p: ButtPlan, after: SloydDocument, a: string, b: string) {
  const flat = flatDocument(after);
  const [A, B] = [flat.boards.find((x) => x.id === a)!, flat.boards.find((x) => x.id === b)!];
  const near = (q: number[], r: number[]) => Math.hypot(q[0]! - r[0]!, q[1]! - r[1]!, q[2]! - r[2]!) <= 1e-9;
  const mine = new Set(fresh(doc, p, a).map((x) => x.id));
  const slots = biscuitSlotsOf(A).filter((x) => mine.has(x.id));
  expect(slots.length).toBeGreaterThan(0);
  for (const x of slots) {
    const m = mouthWorld(A, x);
    expect(biscuitSlotsOf(B).some((y) => { const n = mouthWorld(B, y); return m.every((q) => n.some((r) => near(q, r))) && n.every((q) => m.some((r) => near(q, r))); })).toBe(true);
  }
}
const stations = (doc: SloydDocument, p: ButtPlan, id: string) => fresh(doc, p, id).map((s) => s.station);
const sizes = (doc: SloydDocument, p: ButtPlan, id: string) => [...new Set(fresh(doc, p, id).map((s) => s.biscuit))];

describe('the measured rows (spec §8.2; the plan\'s "Measured Auto values")', () => {
  it('a 3/4" carcase: four end-face joints, #20, two each, stations 25/16 and 113/16 on each side, centred across, unrounded', () => {
    const doc = docOf(carcase());
    expect((buttJoints(flatDocument(doc), ALL(doc)) as { kind: string; a: string; b: string }[]).map((j) => `${j.a}-${j.b}:${j.kind}`))
      .toEqual(['L-B:end-face', 'R-B:end-face', 'L-T:end-face', 'R-T:end-face']);
    const p = plan(doc);
    expect(p.joints).toBe(4);
    expect(p.sizes).toEqual(['20']);
    expect(p.skipped).toEqual([]);
    for (const id of ['L', 'R']) {
      expect(stations(doc, p, id)).toEqual([g16(25), g16(113), g16(25), g16(113)]);
      // Centred EXACTLY across the 3/4" end (C4): no slide, no rounding.
      for (const s of fresh(doc, p, id)) expect(s.inset).toBe((T - biscuitSpec('20').short) / 2);
    }
    expect(fresh(doc, p, 'T')).toHaveLength(4);
    const after = sound(doc, p);
    // The mouths coincide bit for bit to 1e-9 (B's slot written from A's world mouth).
    const flat = flatDocument(after);
    const L = flat.boards.find((b) => b.id === 'L')!;
    const Top = flat.boards.find((b) => b.id === 'T')!;
    for (const s of biscuitSlotsOf(L).filter((x) => x.from === 'max')) {
      const m = mouthWorld(L, s);
      const partner = biscuitSlotsOf(Top).find((t) => mouthWorld(Top, t).every((q) => m.some((r) => Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]) <= 1e-9)));
      expect(partner).toBeDefined();
    }
  });

  it('a 1/2" divider\'s END into the top takes #20 (its extent along its normal is its length); a shelf INTO the divider takes #10', () => {
    const div = side('D', 'Divider', 18 - 0.25, { thickness: 0.5 });
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: 18 - 0.25 - T, width: 11.25, thickness: T, position: [T, 15, 0] });
    const doc = docOf([...carcase(), div, shelf]);
    const p = plan(doc);
    expect(p.joints).toBe(8);
    expect(p.sizes).toEqual(['20', '10']);   // Auto per joint (C3): two sizes in one action, largest first
    expect(sizes(doc, p, 'D')).toEqual(['20', '10']);
    expect(fresh(doc, p, 'S').filter((s) => s.from === 'max').map((s) => [s.biscuit, s.station])).toEqual([['10', g16(27)], ['10', g16(115)]]);
    expect(fresh(doc, p, 'S').filter((s) => s.from === 'min').map((s) => [s.biscuit, s.station])).toEqual([['20', g16(25)], ['20', g16(113)]]);
    expect(p.newTypes.map((t) => t.name)).toEqual(['#20 biscuits', '#10 biscuits']);
    sound(doc, p);
  });

  it('a 30" glued-up top of three 6" boards, the middle 2" over: two edge-edge joints over the 28" overlap, three #20 each', () => {
    const g = (id: string, z: number, x: number) => createBoard({ id, name: `Board ${id}`, length: 30, width: 6, thickness: T, position: [x, 0, z] });
    const doc = docOf([g('1', 0, 0), g('2', 6, 2), g('3', 12, 0)]);
    expect((buttJoints(flatDocument(doc), ALL(doc)) as { kind: string }[]).map((j) => j.kind)).toEqual(['edge-edge', 'edge-edge']);
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(stations(doc, p, '1')).toEqual([87, 235, 383].map(g16));
    // Board 3 sits back at x = 0: the same world mouths as board 1's (the overlap runs x 2..30 on both).
    expect(stations(doc, p, '3')).toEqual([87, 235, 383].map(g16));
    expect(stations(doc, p, '2')).toEqual([55, 203, 351, 55, 203, 351].map(g16));
    const after = sound(doc, p);
    mouthsCoincide(doc, p, after, '1', '2');
    mouthsCoincide(doc, p, after, '3', '2');
  });

  describe('face-frame rails into 1 1/2" stiles (end-edge)', () => {
    const pair = (w: number) => docOf([
      createBoard({ id: 'S', name: 'Left stile', length: 30, width: 1.5, thickness: T, posture: 'upright', position: [0, 0, 0] }),
      createBoard({ id: 'R', name: 'Top rail', length: 20, width: w, thickness: T, posture: 'on-edge', position: [1.5, 30 - w, 0] }),
    ]);
    it('3": one #20 at 3/16"', () => {
      const doc = pair(3);
      const p = plan(doc);
      expect(fresh(doc, p, 'R').map((s) => [s.biscuit, s.station])).toEqual([['20', g16(3)]]);
      sound(doc, p);
    });
    it('2 1/2": one #0 at 3/16"', () => {
      const doc = pair(2.5);
      const p = plan(doc);
      expect(fresh(doc, p, 'R').map((s) => [s.biscuit, s.station])).toEqual([['0', g16(3)]]);
      sound(doc, p);
    });
    // Tails (fu 861, by hand, one row, chord 2·sqrt(2·r·d − d²), stops 1/16" each): H9 43.12 mm = 1.6975" + 1/8" = 1.8225"; FF 34.49 mm
    // = 1.358" + 1/8" = 1.483". A 2" run (and 2-5/16", and 50 mm = 45.12 / 36.49 needed) holds both, so every tail below names both.
    it('2": skipped, too narrow for a #0, nothing changes', () => {
      const doc = pair(2);
      const p = plan(doc);
      expect(p.joints).toBe(0);
      expect(p.parts.size).toBe(0);
      expect(p.skipped).toEqual([{ a: 'Top rail', b: 'Left stile', reason: 'the joint is 2" long, and a #0 biscuit needs 2-7/16" — H9 and FF biscuits fit; pick one in Size' }]);
      expect(applyButtBiscuits(doc, p)).toBe(doc);
      expect(buttBiscuitedNote(p.joints, p.sizes, p.skipped)).toBe('Nothing biscuited. Skipped Top rail – Left stile: the joint is 2" long, and a #0 biscuit needs 2-7/16" — H9 and FF biscuits fit; pick one in Size.');
    });
    it('a typed #20 on the 2 1/2" rail: skipped and named', () => {
      const doc = pair(2.5);
      expect(plan(doc, { size: '20', count: null }).skipped).toEqual([{ a: 'Top rail', b: 'Left stile', reason: 'the joint is 2-1/2" long, and a #20 biscuit needs 2-7/8"' }]);
    });
    // fu 847 C: the run is FLOORED to the grid, the need CEILED, so a skipped joint never reads at or above its need. A typed #10
    // on a 2.6" rail: the real need is 2.362 + 2 × 1/8 = 2.612" (> 2.6, skipped), ceiled 2-5/8"; the run ROUNDED would read
    // 2-5/8" too, floored it reads 2-9/16". (A 2.43" rail, the ruling's example, takes a #0: its need is 2.386".)
    it('a typed #10 on a 2.6" rail: the run floored (2-9/16"), the need ceiled (2-5/8"); a 2.37" rail reads 2-5/16" against 2-7/16"', () => {
      expect(biscuitSpec('10').long + 2 / 8).toBeGreaterThan(2.6);
      expect(plan(pair(2.6), { size: '10', count: null }).skipped.map((x) => x.reason)).toEqual(['the joint is 2-9/16" long, and a #10 biscuit needs 2-5/8"']);
      expect(plan(pair(2.37)).skipped.map((x) => x.reason)).toEqual(['the joint is 2-5/16" long, and a #0 biscuit needs 2-7/16" — H9 and FF biscuits fit; pick one in Size']);
      expect(plan(pair(2.43)).joints).toBe(1);
    });
    it('metric: a 50 mm rail into a 38 mm stile: the joint is 50 mm long, and a #0 needs 61 mm (54.26 + 2 × 3, ceiled)', () => {
      const mm = (x: number) => x / 25.4;
      const doc = docOf([
        createBoard({ id: 'S', name: 'Left stile', length: mm(760), width: mm(38), thickness: mm(18), posture: 'upright', position: [0, 0, 0] }),
        createBoard({ id: 'R', name: 'Top rail', length: mm(500), width: mm(50), thickness: mm(18), posture: 'on-edge', position: [mm(38), mm(760 - 50), 0] }),
      ], { units: { display: 'metric-mm', precision: 16 } });
      expect(plan(doc).skipped.map((x) => x.reason)).toEqual(['the joint is 50 mm long, and a #0 biscuit needs 61 mm — H9 and FF biscuits fit; pick one in Size']);
    });
  });

  it('face-frame stiles on the sides\' front edges (edge-face): four #20 each, centred on the side\'s 3/4" edge', () => {
    const fs = (id: string, name: string, x: number) => createBoard({ id, name, length: 30, width: 1.5, thickness: T, posture: 'upright', position: [x, T, 11.25] });
    const doc = docOf([...carcase(), fs('FL', 'Left stile', 0), fs('FR', 'Right stile', 36 - 1.5)]);
    expect((buttJoints(flatDocument(doc), ['L', 'R', 'FL', 'FR']) as { kind: string }[]).map((j) => j.kind)).toEqual(['edge-face', 'edge-face']);
    const p = plan(doc, AUTO, ['L', 'R', 'FL', 'FR']);
    expect(p.joints).toBe(2);
    expect(p.sizes).toEqual(['20']);
    expect(fresh(doc, p, 'L').map((s) => [s.face, s.station])).toEqual([41, 160, 279, 398].map((n) => ['width', g16(n)]));
    const after = sound(doc, p);
    mouthsCoincide(doc, p, after, 'L', 'FL');
    mouthsCoincide(doc, p, after, 'R', 'FR');
  });

  it('a 1/2" back on the back edges is not offered (THIN_PANEL); a back 1/64" thicker is', () => {
    const back = (t: number) => createBoard({ id: 'K', name: 'Back', length: 30, width: 36, thickness: t, posture: 'upright', position: [0, T, -t] });
    const kinds = (t: number) => {
      const doc = docOf([...carcase(), back(t)]);
      return (buttJoints(flatDocument(doc), ['L', 'R', 'K']) as { kind: string }[]).map((j) => j.kind);
    };
    expect(kinds(0.5)).toEqual([]);
    expect(kinds(0.5 + 1 / 64)).toEqual(['edge-face', 'edge-face']);
  });

  // BB-R25: an edge ↔ broad-face contact is not offered when EITHER part is THIN_PANEL or thinner (by role, as the joinery's
  // sites.ts): an INSET back between the sides (its EDGES on the sides' broad faces) is never biscuited unasked. Its top and bottom
  // ENDS into the bottom and top stay offered (end classes are ungated, BB-R15's divider) — the residual, awaiting the user.
  describe('an INSET back between the sides (BB-R25)', () => {
    const inset = (t: number) => createBoard({ id: 'K', name: 'Back', length: 30, width: 36 - 2 * T, thickness: t, posture: 'upright', position: [T, T, 0] });
    const offered = (t: number) => {
      const doc = docOf([...carcase(), inset(t)]);
      return (buttJoints(flatDocument(doc), ALL(doc)) as { kind: string; a: string; b: string }[]).map((j) => `${j.a}-${j.b}:${j.kind}`);
    };
    for (const t of [0.5, 0.25]) {
      it(`${t}": no edge ↔ face joint for the back's edges; the carcase's four joints and the back's two ends only`, () => {
        expect(offered(t)).toEqual(['L-B:end-face', 'R-B:end-face', 'K-B:end-face', 'L-T:end-face', 'R-T:end-face', 'K-T:end-face']);
      });
    }
    it('the control: a back 1/64" thicker than THIN_PANEL is offered on its edges', () => {
      expect(offered(0.5 + 1 / 64).filter((k) => k.endsWith('edge-face'))).toHaveLength(2);
    });
    it('the plan: the carcase biscuited as before; a 1/4" back\'s ends skipped as TOO THIN (its 1/4" short side), never too narrow', () => {
      const doc = docOf([...carcase(), inset(0.25)]);
      const p = plan(doc);
      expect(p.joints).toBe(4);
      expect(p.sizes).toEqual(['20']);
      for (const id of ['L', 'R']) expect(stations(doc, p, id)).toEqual([g16(25), g16(113), g16(25), g16(113)]);
      expect(fresh(doc, p, 'K')).toEqual([]);
      expect(p.skipped).toEqual([
        { a: 'Back', b: 'Bottom', reason: 'the joint is too thin for a #0 biscuit (needs 5/16")' },
        { a: 'Back', b: 'Top', reason: 'the joint is too thin for a #0 biscuit (needs 5/16")' },
      ]);
    });
  });

  it('a banded side (3/4" solid edging on its front edge) into the top: the band end stops at 15/16" (the strip, the allowance, CLEAR\'s step), fault-free', () => {
    const edging: BandType = { id: 'e', name: 'Edging', kind: 'solid', thickness: 0.75, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    const L = side('L', 'Left', 0);
    const doc = docOf([flatP('T', 'Top', 30 + T), { ...L, bands: [{ side: { across: 'width', from: 'max' }, type: 'e' }] }], { bandTypes: [edging] });
    const p = plan(doc);
    expect(stations(doc, p, 'L')).toEqual([g16(22), g16(104)]);
    expect((buttJoints(flatDocument(doc), ALL(doc)) as { kind: string }[]).map((j) => j.kind)).toEqual(['end-face']);
    sound(doc, p);
    // A typed Count of 3 reaches toward the band: with the strip as a stop (avail 163/16) the last slot ends clear of it
    // (width 10.5) and the plan is fault-free; without the stop (avail 11") it would run into the edging and the decider refuse.
    const p3 = plan(doc, { size: null, count: 3 });
    const last = fresh(doc, p3, 'L').reduce((m, x) => Math.max(m, x.station + x.long), 0);
    expect(11.25 - last).toBeGreaterThan(0.75);
    expect(sizes(doc, p3, 'L')).toEqual(['20']);
    expect(11.25 - last).toBeLessThan(0.75 + 0.75);   // the slot is near the strip: the stop is what keeps it off
    sound(doc, p3);
  });

  // fu 847 C (the controller's ruling 1): the need is long + the stops the planner USED, so a raised stop (here the 3/4" edging's,
  // 15/16") is in it: a 3" banded side takes nothing, and its sentence's need (2.136 + 15/16 + 1/8 → 3-1/4") exceeds its run.
  // Tail (by hand): H9 1.6975 + 15/16 raised stop + 1/16 = 2.70" and FF 1.358 + 15/16 + 1/16 = 2.36", both within the 3" run: both named.
  it('a 3" banded side into the top: too narrow, the printed need includes the raised stop and exceeds the printed run', () => {
    const edging: BandType = { id: 'e', name: 'Edging', kind: 'solid', thickness: 0.75, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    const L = side('L', 'Left', 0, { width: 3 });
    const doc = docOf([flatP('T', 'Top', 30 + T), { ...L, bands: [{ side: { across: 'width', from: 'max' }, type: 'e' }] }], { bandTypes: [edging] });
    const p = plan(doc);
    expect(p.joints).toBe(0);
    expect(p.skipped.map((x) => x.reason)).toEqual(['the joint is 3" long, and a #0 biscuit needs 3-1/4" — H9 and FF biscuits fit; pick one in Size']);
  });

  it('a metric carcase (18 mm): #20, two each at 44 mm and 191 mm, stops 3 mm', () => {
    const mm = (x: number) => x / 25.4;
    const mT = mm(18);
    const mside = (id: string, name: string, x: number) => createBoard({ id, name, length: mm(720), width: mm(300), thickness: mT, posture: 'upright', rotation: 90, position: [x, mT, 0] });
    const mflat = (id: string, name: string, y: number) => createBoard({ id, name, length: mm(900), width: mm(300), thickness: mT, position: [0, y, 0] });
    const doc = docOf([mflat('B', 'Bottom', 0), mside('L', 'Left', 0), mside('R', 'Right', mm(900) - mT), mflat('T', 'Top', mm(720) + mT)],
      { units: { display: 'metric-mm', precision: 16 } });
    expect((buttJoints(flatDocument(doc), ALL(doc)) as { kind: string }[]).map((j) => j.kind)).toEqual(Array(4).fill('end-face'));
    const p = plan(doc);
    expect(p.joints).toBe(4);
    expect(p.sizes).toEqual(['20']);
    expect(stations(doc, p, 'L')).toEqual([44, 191, 44, 191].map((x) => x / 25.4));
    sound(doc, p);
  });

  it('Review Focus 2: one side turned a quarter turn the other way (rotation 270): the slots land on the touching faces and pair', () => {
    const doc = docOf(carcase({ L: { rotation: 270 } }));
    const p = plan(doc);
    expect(p.joints).toBe(4);
    expect((buttJoints(flatDocument(doc), ALL(doc)) as { kind: string }[]).map((j) => j.kind)).toEqual(Array(4).fill('end-face'));
    expect(p.sizes).toEqual(['20']);
    expect(fresh(doc, p, 'L').map((s) => s.face)).toEqual(['length', 'length', 'length', 'length']);
    expect(stations(doc, p, 'L')).toEqual([g16(25), g16(113), g16(25), g16(113)]);
    sound(doc, p);
  });
});

describe('a MIRRORED instance (inv 44: flags, not arithmetic)', () => {
  it('a carcase placed mirrored and plain from one definition: every joint pairs, and the STORED stations are on the grid', () => {
    const d: Definition = { id: 'd', boards: carcase(), instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) => ({ id, name: `Case ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true as const } : {}) });
    const doc = docOf([], { definitions: [d], instances: [inst('i1', 100, true), inst('i2', 0, false)] });
    const p = plan(doc);
    expect(p.joints).toBe(8);
    const after = sound(doc, p);
    // One storage target per group, the MIRRORED copy first (its world slots are the group's): the definition's sides (each
    // joint's part `a`, whose stations are rounded) carry the slots once, canonical, every station a whole 1/16" in the STORED
    // frame. (The tops' stations follow the same world mouths, unrounded.)
    for (const b of (after.definitions[0]!.boards as Board[]).filter((x) => x.id === 'L' || x.id === 'R')) {
      expect(biscuitSlotsOf(b)).toHaveLength(4);
      for (const x of biscuitSlotsOf(b)) {
        expect(Number.isInteger(x.station * 16)).toBe(true);
        expect([x.alongFrom, x.acrossFrom]).toEqual(['min', 'min']);
      }
    }
  });
});

describe('a mirrored definition whose mirror axis is the CONTACT NORMAL', () => {
  it('a side and a shelf (its end on the side\'s face, across X) placed plain and mirrored across X: both joints pair; the shelf ends flip', () => {
    const L = createBoard({ id: 'L', name: 'Side', length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [0, 0, 0] });
    const S = createBoard({ id: 'S', name: 'Shelf', length: 20, width: 11.25, thickness: T, position: [T, 15, 0] });
    const d: Definition = { id: 'd', boards: [L, S], instances: [], hardware: [] };
    const doc = docOf([], { definitions: [d], instances: [
      { id: 'i1', name: 'A', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'B', definition: 'd', position: [60, 0, 0], rotation: 0, mirrored: true }] });
    const p = plan(doc);
    expect(p.joints).toBe(2);
    const after = sound(doc, p);
    const flat = flatDocument(after);
    const js = biscuitJoints(flat).filter((j) => j.pairs.every((x) => x.kind === 'face'));
    expect(js.map((j) => [flat.boards[j.a]!.id, flat.boards[j.b]!.id, j.pairs.length])).toEqual([['i1/L', 'i1/S', 2], ['i2/L', 'i2/S', 2]]);
    const flags = (id: string) => biscuitSlotsOf(flat.boards.find((b) => b.id === id)!).map((x) => `${x.face} ${x.from} ${x.alongFrom}`);
    // The shelf's length runs along the mirror axis: its slotted END flips (min in the plain copy, max in the mirrored one). The
    // side's thickness runs along it too, but the mirror negates its turn (90 -> 270), so its face keeps `max` and its chord's
    // side flips instead (inv 44: flag flips only). Measured, fix round 1.
    expect(flags('i1/S')).toEqual(['length min min', 'length min min']);
    expect(flags('i2/S')).toEqual(['length max min', 'length max min']);
    expect(flags('i1/L')).toEqual(['thickness max min', 'thickness max min']);
    expect(flags('i2/L')).toEqual(['thickness max max', 'thickness max max']);
    mouthsCoincide(doc, p, after, 'i2/S', 'i2/L');
  });
});

describe('§8.1: which contacts are offered', () => {
  const kinds = (boards: Board[]) => {
    const doc = docOf(boards);
    return (buttJoints(flatDocument(doc), ALL(doc)) as { kind: string }[]).map((j) => j.kind);
  };
  it('end to end and broad face to broad face are not offered', () => {
    const a = createBoard({ id: 'a', name: 'A', length: 20, width: 4, thickness: T });
    expect(kinds([a, { ...a, id: 'b', name: 'B', position: [20, 0, 0] }])).toEqual([]);   // end to end
    expect(kinds([a, { ...a, id: 'b', name: 'B', position: [0, T, 0] }])).toEqual([]);    // lamination
  });
  it('an end not wholly in the contact is not offered (the top 1" short of the side\'s back)', () => {
    expect(kinds([side('L', 'Left', 0), flatP('T', 'Top', 30 + T, { width: 10.25, position: [0, 30 + T, 1] })])).toEqual([]);
    expect(kinds([side('L', 'Left', 0), flatP('T', 'Top', 30 + T)])).toEqual(['end-face']);   // the control
  });
  it('no offered joint: refused', () => {
    const a = createBoard({ id: 'a', name: 'A', length: 20, width: 4, thickness: T });
    expect(buttBiscuitPlan(docOf([a]), ['a'], AUTO)).toBe(BUTT_NO_JOINT);
  });
  it('a part not selected takes no joint', () => {
    const doc = docOf(carcase());
    expect((buttJoints(flatDocument(doc), ['L', 'T']) as { a: string; b: string }[]).map((j) => `${j.a}-${j.b}`)).toEqual(['L-T']);
  });
});

describe('§8.2: the count and the size', () => {
  it('a typed count outside 1..24 refuses', () => {
    const doc = docOf(carcase());
    for (const n of [0, 25, 1.5]) expect(buttBiscuitPlan(doc, ALL(doc), { size: null, count: n })).toBe(BUTT_COUNT);
  });
  it('Auto count is capped at 24: a 240" glue-up takes 24 (round(239.75/8) = 30)', () => {
    const g = (id: string, z: number) => createBoard({ id, name: id, length: 240, width: 6, thickness: T, position: [0, 0, z] });
    const doc = docOf([g('a', 0), g('b', 6)]);
    expect(fresh(doc, plan(doc), 'a')).toHaveLength(24);
  });
  it('fu 842: the gap is judged on the WRITTEN stations: Count 3 #20 on an 8 13/16" carcase (written 3.62/16") skips every joint; 8 7/8" plans, every written gap ≥ 1/4" (mutated: the written test dropped, red)', () => {
    const at = (d: number) => docOf(carcase({ L: { width: d }, T: { width: d } }).map((b) => ({ ...b, width: d })));
    const short = buttBiscuitPlan(at(8.8125), ALL(at(8.8125)), { size: '20', count: 3 });
    if (typeof short === 'string') throw new Error(short);
    expect(short.parts.size).toBe(0);
    expect(short.skipped.map((x) => x.reason)).toEqual(Array(4).fill(buttTooShortFor(3, '20')));
    const doc = at(8.875);
    const p = plan(doc, { size: '20', count: 3 });
    expect(p.skipped).toEqual([]);
    for (const b of p.parts.values()) {
      const runs = new Map<string, BiscuitSlot[]>();
      for (const s of b.biscuitSlots!) runs.set(`${s.face}|${s.from}|${s.inset}`, [...(runs.get(`${s.face}|${s.from}|${s.inset}`) ?? []), s]);
      for (const ss of runs.values()) {
        const st = ss.map((s) => s.station).sort((x, y) => x - y);
        expect(st).toHaveLength(3);
        for (let i = 1; i < st.length; i += 1) expect(st[i]! - st[i - 1]! - ss[0]!.long).toBeGreaterThanOrEqual(0.25 - 1e-9);
      }
    }
  });
  it('a typed count 4 on an 11" run: #20 misses the 1/4" gap (2.75 − 2.586), so Auto takes #10; a typed #20 skips it', () => {
    const doc = docOf(carcase());
    const p = plan(doc, { size: null, count: 4 });
    expect(p.joints).toBe(4);
    expect(p.sizes).toEqual(['10']);
    expect(plan(doc, { size: '20', count: 4 }).skipped.map((s) => s.reason)).toEqual(Array(4).fill(buttTooShortFor(4, '20')));
  });
  it('a typed count 5 fits no size (#0: 2.2 − 2.136 < 1/4"): every joint skipped and named', () => {
    const doc = docOf(carcase());
    const p = plan(doc, { size: null, count: 5 });
    expect(p.joints).toBe(0);
    expect(p.skipped.map((s) => `${s.a}–${s.b}: ${s.reason}`)).toEqual(['Left', 'Right', 'Left', 'Right'].map((n, i) => `${n}–${i < 2 ? 'Bottom' : 'Top'}: ${buttTooShortFor(5, '0')}`));
  });
  it('too thin: a 3/4" shelf into a 3/8" divider\'s face takes nothing (#0 needs 0.378")', () => {
    const div = side('D', 'Divider', 18, { thickness: 0.375 });
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: 18 - T, width: 11.25, thickness: T, position: [T, 15, 0] });
    const doc = docOf([...carcase(), div, shelf]);
    const p = plan(doc, AUTO, ['S', 'D']);
    expect(p.skipped).toEqual([{ a: 'Shelf', b: 'Divider', reason: 'Divider is too thin for a #0 biscuit (needs 7/16")' }]);
    // A typed #10 (10 mm + 1/16" = 0.456" → 1/2"): the same words for that size.
    expect(plan(doc, { size: '10', count: null }, ['S', 'D']).skipped.map((x) => x.reason)).toEqual(['Divider is too thin for a #10 biscuit (needs 1/2")']);
  });
  it('too thin, not too narrow: a glue-up of 1/4" boards (the contact\'s short side under 4 mm + two 1/16" walls) takes nothing', () => {
    const g = (id: string, z: number) => createBoard({ id, name: `Board ${id}`, length: 30, width: 6, thickness: 0.25, position: [0, 0, z] });
    const doc = docOf([g('1', 0), g('2', 6)]);
    expect(plan(doc).skipped).toEqual([{ a: 'Board 1', b: 'Board 2', reason: 'the joint is too thin for a #0 biscuit (needs 5/16")' }]);
    expect(plan(doc, { size: '20', count: null }).skipped).toEqual([{ a: 'Board 1', b: 'Board 2', reason: 'the joint is too thin for a #20 biscuit (needs 5/16")' }]);
    // The control: 5/16" boards (0.3125 ≥ 0.2825) take a slot.
    const h = (id: string, z: number) => createBoard({ id, name: `Board ${id}`, length: 30, width: 6, thickness: 0.3125, position: [0, 0, z] });
    expect(plan(docOf([h('1', 0), h('2', 6)])).joints).toBe(1);
  });
  it('too thin in metric: a part (#20: 12.3 + 2 = 14.3 → 15 mm) and the joint (4 + 2 × 2 = 8 mm)', () => {
    const mm = (x: number) => x / 25.4;
    const mside = (id: string, name: string, x: number, t: number) => createBoard({ id, name, length: mm(720), width: mm(300), thickness: mm(t), posture: 'upright', rotation: 90, position: [x, mm(18), 0] });
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: mm(400), width: mm(300), thickness: mm(18), position: [mm(14), mm(300), 0] });
    const metric = { units: { display: 'metric-mm' as const, precision: 16 } };
    const doc = docOf([mside('D', 'Divider', 0, 14), shelf], metric);
    expect(plan(doc, { size: '20', count: null }, ['S', 'D']).skipped.map((x) => x.reason)).toEqual(['Divider is too thin for a #20 biscuit (needs 15 mm)']);
    const g = (id: string, z: number) => createBoard({ id, name: `Board ${id}`, length: mm(760), width: mm(150), thickness: mm(7), position: [0, 0, z] });
    expect(plan(docOf([g('1', 0), g('2', mm(150))], metric)).skipped.map((x) => x.reason)).toEqual(['the joint is too thin for a #0 biscuit (needs 8 mm)']);
  });
});

describe('§8.1: skips, each named', () => {
  const sel = ['B', 'L', 'R', 'T'];
  it('already biscuited: a second run skips every joint and changes nothing', () => {
    const doc0 = docOf(carcase());
    const doc = applyButtBiscuits(doc0, plan(doc0));
    const p = plan(doc, AUTO, sel);
    expect(p.joints).toBe(0);
    expect(p.parts.size).toBe(0);
    expect(p.skipped.map((s) => s.reason)).toEqual(Array(4).fill(buttAlreadyBiscuited));
    expect(buttBiscuitedNote(p.joints, p.sizes, p.skipped)).toBe('Nothing biscuited. Already biscuited (remove the slots there first): Left – Bottom, Right – Bottom, Left – Top and Right – Top.');
  });
  it('already joined: a dowel bore into the Left side\'s top end skips Left – Top only', () => {
    const bore: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1, along: 'width', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
    const doc = docOf(carcase({ L: { holes: [bore] } }));
    const p = plan(doc);
    expect(p.joints).toBe(3);
    expect(p.skipped).toEqual([{ a: 'Left', b: 'Top', reason: buttAlreadyJoined('Left', 'length', 'max') }]);
  });
  const mortise = (inset: number): Mortise => ({ id: 'm', face: 'thickness', from: 'min', along: 'width', alongFrom: 'min', station: 4, acrossFrom: 'min', inset, long: 2, short: 0.25, depth: 0.5 });
  it('already joined: a mortise in the top\'s underside where the Right side meets skips Right – Top', () => {
    const doc = docOf(carcase({ T: { mortises: [mortise(36 - T + 0.25)] } }));
    expect(plan(doc).skipped).toEqual([{ a: 'Right', b: 'Top', reason: buttAlreadyJoined('Top', 'thickness', 'min') }]);
  });
  it('a mortise OUTSIDE the contact (mid-top) skips nothing (C8)', () => {
    const doc = docOf(carcase({ T: { mortises: [mortise(17)] } }));
    const p = plan(doc);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(4);
  });
  it('shaped: a chamfer on the top\'s underside front edge skips both joints into the top, and names the top\'s face', () => {
    const t0 = flatP('T', 'Top', 30 + T);
    const ch = { id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'min', legFace: 0.25, legAlong: 0.25 }, t0) };
    const doc = docOf(carcase({ T: { angleCuts: [ch] } }));
    const p = plan(doc);
    expect(p.joints).toBe(2);
    expect(p.skipped).toEqual(['Left', 'Right'].map((a) => ({ a, b: 'Top', reason: buttShaped('Top', 'thickness', 'min') })));
  });
  it('a solid band ON the contact face (the side\'s top end edged): skipped as in the way', () => {
    const edging: BandType = { id: 'e', name: 'Edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    const doc = docOf(carcase({ L: { bands: [{ side: { across: 'length', from: 'max' }, type: 'e' }] } }), { bandTypes: [edging] });
    expect(plan(doc).skipped).toEqual([{ a: 'Left', b: 'Top', reason: buttInTheWay('Left') }]);
  });
  it('iron-on tape (no thickness: no strip to stop at) ON the contact face: skipped as in the way, never the decider\'s refusal', () => {
    const doc = docOf(carcase({ L: { bands: [{ side: { across: 'length', from: 'max' }, type: BUILT_IN_BAND.id }] } }), { bandTypes: [BUILT_IN_BAND] });
    expect(plan(doc).skipped).toEqual([{ a: 'Left', b: 'Top', reason: buttInTheWay('Left') }]);
  });
  it('the note names the joints biscuited, the sizes when two, and every skip', () => {
    expect(buttBiscuitedNote(6, ['20', '10'], [{ a: 'Left', b: 'Top', reason: buttAlreadyBiscuited }]))
      .toBe('Biscuited 6 joints with #20 and #10 biscuits. Skipped Left – Top: already biscuited (remove the slots there first).');
    expect(buttBiscuitedNote(1, ['20'], [])).toBe('Biscuited 1 joint.');
  });
  // fu 847 B: an IDENTICAL reason given twice or more is one sentence, capitalised, its joints listed; a reason given once keeps
  // its own `Skipped …` sentence; groups in the order of their first skip.
  it('skips grouped by identical reason, in the order of the first skip; a single one stays a sentence', () => {
    const narrow = 'the joint is 2" long, and a #0 biscuit needs 2-7/16"';
    expect(buttBiscuitedNote(0, [], [
      { a: 'Left', b: 'Bottom', reason: buttAlreadyBiscuited },
      { a: 'Rail', b: 'Stile', reason: narrow },
      { a: 'Right', b: 'Bottom', reason: buttAlreadyBiscuited },
      { a: 'Divider', b: 'Bottom', reason: buttAlreadyBiscuited },
    ])).toBe('Nothing biscuited. Already biscuited (remove the slots there first): Left – Bottom, Right – Bottom and Divider – Bottom.'
      + ' Skipped Rail – Stile: the joint is 2" long, and a #0 biscuit needs 2-7/16".');
    expect(buttBiscuitedNote(2, ['20'], [
      { a: 'Rail', b: 'Stile', reason: narrow },
      { a: 'Left', b: 'Top', reason: buttAlreadyBiscuited },
      { a: 'Right', b: 'Top', reason: buttAlreadyBiscuited },
    ])).toBe('Biscuited 2 joints. Skipped Rail – Stile: the joint is 2" long, and a #0 biscuit needs 2-7/16". Already biscuited (remove the slots there first): Left – Top and Right – Top.');
  });
});

describe('whole-action refusals (before any edit)', () => {
  it('a leaning part in an offered joint', () => {
    const doc = docOf(carcase({ L: { lean: { x: 0.05, z: 0, face: 'thickness' } } }));
    expect(buttBiscuitPlan(doc, ALL(doc), AUTO)).toBe(buttLeaning('Left'));
  });
  it('a joint across a definition boundary whose other copy is not planned', () => {
    const top = flatP('T', 'Top', 0);
    const d: Definition = { id: 'd', boards: [top], instances: [], hardware: [] };
    const inst = (id: string, x: number) => ({ id, name: `Top ${id}`, definition: 'd', position: [x, 30 + T, 0] as [number, number, number], rotation: 0 as const });
    const doc = docOf([side('L', 'Left', 0)], { definitions: [d], instances: [inst('i1', 0), inst('i2', 100)] });
    const name = flatDocument(doc).boards.find((b) => b.id === 'i1/T')!.name;
    expect(buttBiscuitPlan(doc, ['L', 'i1/T'], AUTO)).toBe(buttOutsideDefinition(name, 'Top i1'));
  });
});

describe('the decider is the backstop (spec §8.3, C8)', () => {
  it('a blind bore from the top\'s upper face, clear of the contact face but where the top\'s slot goes: that joint SKIPPED and named by the fault, the others cut', () => {
    // 1/2" bore, 0.6" deep from the top face (reaches 0.15" above the underside), over the Right side's centre and the middle
    // of the run: nothing AT the contact (the probe is one wall deep), so no contact test skips it; the planned slot (0.484"
    // deep) meets it, and only the decider sees that (the controller's ruling, fix round 1: a planned fault skips, C11).
    const bore: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.5, depth: 0.6, along: 'width', alongFrom: 'min', station: 8.37, count: 1, pitch: 0, acrossFrom: 'min', inset: 36 - T / 2 };
    const doc = docOf(carcase({ T: { holes: [bore] } }));
    const p = plan(doc);
    expect(p.skipped).toEqual([{ a: 'Right', b: 'Top', reason: buttFaultReason('Top', 'thickness', 'min', 'meets') }]);
    expect(p.joints).toBe(3);
    expect(fresh(doc, p, 'R')).toHaveLength(2);   // Right – Bottom only
    expect(fresh(doc, p, 'T')).toHaveLength(2);   // Left – Top only
    sound(doc, p);
    expect(buttFaultReason('Top', 'thickness', 'min', 'meets')).toBe('its slot in Top\'s thickness min face would meet another slot, hole or cut in Top');
    expect(buttFaultReason('Top', 'thickness', 'min', 'size')).toBe('its slot in Top\'s thickness min face would be the wrong size for its biscuit');
    expect(buttFaultReason('Top', 'thickness', 'min', 'breaks-out')).toBe('its slot in Top\'s thickness min face would break out of the part');
    expect(buttFaultReason('Top', 'thickness', 'min', 'off-face')).toBe('its slot in Top\'s thickness min face would run off the face');
    expect(buttFaultReason('Rail', 'length', 'max', 'off-face')).toBe('its slot in Rail\'s length max end would run off the end');
    expect(buttFaultReason('Side', 'width', 'min', 'off-face')).toBe('its slot in Side\'s width min edge would run off the edge');
  });

  // The words floor the run and ceil the need again to the DISPLAY tick: a project shown to 1/4" never prints a need below the
  // real one, nor a run at or above it.
  it('the length words at a coarser display precision (1/4"): run floored, need ceiled to the tick', () => {
    const q = { display: 'imperial-fractional' as const, precision: 4 };
    expect(buttTooNarrow('0', 2.2, 2.3125, q)).toBe('the joint is 2" long, and a #0 biscuit needs 2-1/2"');
    expect(buttPartTooThin('Divider', '0', 0.3125, q)).toBe('Divider is too thin for a #0 biscuit (needs 1/2")');
    expect(buttTooThin('0', 0.3125, q)).toBe('the joint is too thin for a #0 biscuit (needs 1/2")');
  });

  it('the already-biscuited reason (fu 847 E)', () => {
    expect(buttAlreadyBiscuited).toBe('already biscuited (remove the slots there first)');
  });

  it('every joint faulted: nothing written, each named', () => {
    const bore = (id: string, inset: number): HoleRow => ({ id, face: 'thickness', from: 'max', diameter: 0.5, depth: 0.6, along: 'width', alongFrom: 'min', station: 8.37, count: 1, pitch: 0, acrossFrom: 'min', inset });
    const doc = docOf([side('L', 'Left', 0), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T, { holes: [bore('a', T / 2), bore('b', 36 - T / 2)] })]);
    const p = plan(doc);
    expect(p.joints).toBe(0);
    expect(p.parts.size).toBe(0);
    expect(p.newTypes).toEqual([]);
    expect(p.skipped.map((x) => x.a)).toEqual(['Left', 'Right']);
    expect(applyButtBiscuits(doc, p)).toBe(doc);
  });
});

describe('hardware (inv 55, BI-R12)', () => {
  it('the types are made once each, marked, pack 100, no price, and reused on a second run', () => {
    const div = side('D', 'Divider', 18 - 0.25, { thickness: 0.5 });
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: 18 - 0.25 - T, width: 11.25, thickness: T, position: [T, 15, 0] });
    const doc = docOf([...carcase(), div, shelf]);
    const p = plan(doc, AUTO, ['B', 'L', 'R', 'T']);
    expect(p.newTypes.map((t) => ({ ...t, id: '#' }))).toEqual([{ id: '#', name: '#20 biscuits', packSize: 100, pricePerPack: null, biscuit: '20' }]);
    const doc2 = applyButtBiscuits(doc, p);
    expect(doc2.hardwareTypes).toHaveLength(1);
    const p2 = plan(doc2, AUTO, ['D', 'S', 'T', 'B']);
    expect(p2.newTypes.map((t) => t.name)).toEqual(['#10 biscuits']);
    expect(applyButtBiscuits(doc2, p2).hardwareTypes.map((t) => t.biscuit)).toEqual(['20', '10']);
  });
  // BI-R12: the name passes through `uniqueName` (inv 8's house form, `Name (1)`; the ruling's example `#10 biscuits 2` was not
  // what `uniqueName` writes, for the miter planner either).
  it('an unmarked type named "#10 biscuits" is left alone; the new marked one is uniqueName\'s "#10 biscuits (1)"', () => {
    const div = side('D', 'Divider', 18 - 0.25, { thickness: 0.5 });
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: 18 - 0.25 - T, width: 11.25, thickness: T, position: [T, 15, 0] });
    const doc = docOf([...carcase(), div, shelf], { hardwareTypes: [{ id: 'x', name: '#10 biscuits', packSize: 50, pricePerPack: 3 }] });
    expect(plan(doc, AUTO, ['S', 'D']).newTypes.map((t) => [t.name, t.biscuit])).toEqual([['#10 biscuits (1)', '10']]);
  });
  it('Review Focus 3: a new shelf in a biscuited carcase: the old joints skipped by name, the count rises by the new biscuits only', () => {
    const doc0 = docOf(carcase());
    const doc1 = applyButtBiscuits(doc0, plan(doc0));
    const count = (d: SloydDocument) => hardwareTotals(d).find((t) => t.type.biscuit === '20')!.total;
    expect(count(doc1)).toBe(8);
    const shelf = createBoard({ id: 'S', name: 'Shelf', length: 36 - 2 * T, width: 11.25, thickness: T, position: [T, 15, 0] });
    const doc2 = { ...doc1, boards: [...doc1.boards, shelf] };
    const p = plan(doc2);
    expect(p.joints).toBe(2);
    expect(p.skipped.map((s) => `${s.a}–${s.b}: ${s.reason}`).sort()).toEqual(['Left–Bottom', 'Left–Top', 'Right–Bottom', 'Right–Top'].map((k) => `${k}: ${buttAlreadyBiscuited}`));
    expect(p.newTypes).toEqual([]);
    expect(count(applyButtBiscuits(doc2, p))).toBe(8 + 4);
  });
});


/*
 * fu 850 (2026-12-02): a reveal. The slot is centred on the CONTACT's across span (`sharedOn`), never the receiving face's, so a
 * rail set back from a stile's or leg's face is slotted on the rail's centre and the receiving slot lands set back with it.
 */
describe('a reveal (fu 850): the slot is centred on the contact, not on the receiving face', () => {
  it('a 3/4" rail set back 1/4" on a 1 3/4" post: both slots centred at z 5/8", not the post face\'s 7/8"', () => {
    const doc = docOf([
      createBoard({ id: 'P', name: 'Post', length: 28, width: 1.75, thickness: 1.75, posture: 'upright', position: [0, 0, 0] }),
      createBoard({ id: 'R', name: 'Rail', length: 10, width: 4, thickness: T, posture: 'on-edge', position: [1.75, 24, 0.25] }),
    ]);
    const p = plan(doc);
    expect(p.joints).toBe(1);
    for (const id of ['P', 'R']) {
      const slots = fresh(doc, p, id);
      expect(slots.length).toBeGreaterThan(0);
      for (const s of slots) {
        const z = mouthWorld(p.parts.get(id)!, s).map((q) => q[2]);
        expect((Math.min(...z) + Math.max(...z)) / 2).toBeCloseTo(0.25 + T / 2, 9);
      }
    }
  });
});
