import { describe, expect, it } from 'vitest';
import { addedBiscuitSlotFaults, biscuitSlotFaults, biscuitSlotInStock } from './biscuitSlotFaults';
import { miterSlotFaults } from './miterSlotFaults';
import { miterKeyFaults } from './miterKeyFaults';
import { faceBiscuitLens } from './biscuitSlots';
import { slotFace, withMiterSlots } from './miterSlots';
import { biscuitSpec } from './biscuitModel';
import { miterCut } from './angleCuts';
import { HOLE_EPS } from './holes';
import { checkDesign } from './designCheck';
import { createBoard, createDocument } from './document';
import { biscuitSlotFaultNote, biscuitSlotFaultSentence, faceSlotCheckNote } from './biscuitText';
import type { AngleCut, BandType, Cut, BiscuitSize, BiscuitSlot, Board, CutFrom, Dimension, HoleRow, MiterKey, MiterSlot, Mortise } from './types';

/*
 * Butt biscuits Task 3 (spec §3.2): `biscuitSlotFaults`, THE face slot decider, the stopped miter biscuit slot's rules over
 * `stockFace` and the JUDGED lens; every judged vertex a FLOOR vertex (BI-R5). Each clause on three frames: a 3/4" x 11 1/4"
 * carcase side's END, a top's UNDERSIDE (a broad face) and a rail's EDGE; each at its least failing case, beside a neighbour
 * 1/64" away that the clause passes.
 */

const SP = biscuitSpec('20');
const STEP = 1 / 64;
/** Past a bound by more than the deciders' HOLE_EPS (the least failing case on a tested bound). */
const PAST = 2 * HOLE_EPS;

interface Frame { name: string; part: () => Board; face: Dimension; from: CutFrom; along: Dimension }
const FRAMES: Frame[] = [
  { name: 'a side\'s end', part: () => createBoard({ id: 'a', name: 'Side', length: 30, width: 11.25, thickness: 0.75 }), face: 'length', from: 'min', along: 'width' },
  { name: 'a top\'s underside', part: () => createBoard({ id: 'a', name: 'Top', length: 36, width: 11.25, thickness: 0.75 }), face: 'thickness', from: 'min', along: 'length' },
  { name: 'a rail\'s edge', part: () => createBoard({ id: 'a', name: 'Rail', length: 30, width: 3.5, thickness: 0.75 }), face: 'width', from: 'max', along: 'length' },
];
const third = (f: Frame): Dimension => (['length', 'width', 'thickness'] as Dimension[]).find((d) => d !== f.face && d !== f.along)!;

/** A face slot on `f`'s face at `biscuitSpec(size)`'s numbers, centred on the face unless `station`/`inset` say otherwise. */
function slotOn(f: Frame, o: Partial<BiscuitSlot> & { size?: BiscuitSize } = {}): BiscuitSlot {
  const b = f.part();
  const sp = biscuitSpec(o.size ?? '20');
  const long = o.long ?? sp.long, short = o.short ?? sp.short;
  return {
    id: 'f1', face: f.face, from: f.from, along: f.along, alongFrom: o.alongFrom ?? 'min', station: o.station ?? (b[f.along] - long) / 2, long,
    acrossFrom: o.acrossFrom ?? 'min', inset: o.inset ?? (b[third(f)] - short) / 2, short, depth: o.depth ?? sp.depth, biscuit: o.size ?? '20',
  };
}
const withSlots = (b: Board, ss: BiscuitSlot[]): Board => ({ ...b, biscuitSlots: ss });

describe.each(FRAMES)('size, on $name', (f) => {
  const b = f.part();
  const base = slotOn(f);

  it('the planned #20 numbers, centred: no fault, in stock', () => {
    expect(biscuitSlotFaults(b, base)).toEqual([]);
    expect(biscuitSlotInStock(b, base)).toBe(true);
  });

  it('long < L: size; L − 2e-9 + 1/64 is not', () => {
    const at = (long: number) => slotOn(f, { long });
    expect(biscuitSlotFaults(b, at(SP.L - PAST))).toEqual(['size']);
    expect(biscuitSlotFaults(b, at(SP.L - PAST + STEP))).toEqual([]);
  });

  it('depth < W/2: size; W/2 − 2e-9 + 1/64 is not', () => {
    expect(biscuitSlotFaults(b, { ...base, depth: SP.W / 2 - PAST })).toEqual(['size']);
    expect(biscuitSlotFaults(b, { ...base, depth: SP.W / 2 - PAST + STEP })).toEqual([]);
  });

  it('short < T: size; T − 2e-9 + 1/64 is not', () => {
    expect(biscuitSlotFaults(b, slotOn(f, { short: SP.T - PAST }))).toEqual(['size']);
    expect(biscuitSlotFaults(b, slotOn(f, { short: SP.T - PAST + STEP }))).toEqual([]);
  });

  it('depth ≥ long/2 (a half circle): size; 1/64 shallower is not size', () => {
    // A 3/4" top cannot hold a half-circle #20 (1.29" deep): it breaks out as well there, at both depths.
    const deep = b[f.face] < 2 ? ['breaks-out'] : [];
    expect(biscuitSlotFaults(b, { ...base, depth: base.long / 2 })).toEqual(['size', ...deep]);
    expect(biscuitSlotFaults(b, { ...base, depth: base.long / 2 - STEP })).toEqual(deep);
  });

  it('a non-finite number: size, and nothing after it (no lens to judge)', () => {
    for (const k of ['station', 'long', 'inset', 'short', 'depth'] as const) expect(biscuitSlotFaults(b, { ...base, [k]: NaN }), k).toEqual(['size']);
    expect(biscuitSlotFaults(b, { ...base, station: Infinity })).toEqual(['size']);
  });
});

describe.each(FRAMES)('off-face, on $name', (f) => {
  const b = f.part();
  const U = b[f.along], V = b[third(f)];

  it('the mouth past U (both encodings): off-face; 1/64 back is clean', () => {
    for (const alongFrom of ['min', 'max'] as const) {
      expect(biscuitSlotFaults(b, slotOn(f, { alongFrom, station: U - SP.long + PAST })), alongFrom).toEqual(['off-face', 'breaks-out']);
      expect(biscuitSlotFaults(b, slotOn(f, { alongFrom, station: U - SP.long + PAST - STEP })), alongFrom).toEqual([]);
    }
  });

  it('the mouth past V (both encodings): off-face; 1/64 back is clean', () => {
    for (const acrossFrom of ['min', 'max'] as const) {
      expect(biscuitSlotFaults(b, slotOn(f, { acrossFrom, inset: V - SP.short + PAST })), acrossFrom).toEqual(['off-face', 'breaks-out']);
      expect(biscuitSlotFaults(b, slotOn(f, { acrossFrom, inset: V - SP.short + PAST - STEP })), acrossFrom).toEqual([]);
    }
  });

  it('a negative inset (both encodings): size and off-face; 1/64 in is clean', () => {
    for (const acrossFrom of ['min', 'max'] as const) {
      expect(biscuitSlotFaults(b, slotOn(f, { acrossFrom, inset: -PAST })), acrossFrom).toEqual(['size', 'off-face', 'breaks-out']);
      expect(biscuitSlotFaults(b, slotOn(f, { acrossFrom, inset: -PAST + STEP })), acrossFrom).toEqual([]);
    }
  });

  it('a negative station: size and off-face', () => {
    expect(biscuitSlotFaults(b, slotOn(f, { station: -PAST }))).toEqual(['size', 'off-face', 'breaks-out']);
  });
});

describe.each(FRAMES)('breaks-out, on $name', (f) => {
  const b = f.part();
  const U = b[f.along], V = b[third(f)];

  it('BI-R5: a chord end exactly ON the face\'s edge breaks out (station 0, or the far end at U); 1/64 in is clean', () => {
    for (const alongFrom of ['min', 'max'] as const) {
      expect(biscuitSlotFaults(b, slotOn(f, { alongFrom, station: 0 })), alongFrom).toEqual(['breaks-out']);
      expect(biscuitSlotFaults(b, slotOn(f, { alongFrom, station: STEP })), alongFrom).toEqual([]);
      expect(biscuitSlotFaults(b, slotOn(f, { alongFrom, station: U - SP.long })), alongFrom).toEqual(['breaks-out']);
    }
  });

  it('zero skin across: inset 0, or the mouth\'s far side ON V, breaks out; 1/64 in is clean', () => {
    for (const acrossFrom of ['min', 'max'] as const) {
      expect(biscuitSlotFaults(b, slotOn(f, { acrossFrom, inset: 0 })), acrossFrom).toEqual(['breaks-out']);
      expect(biscuitSlotFaults(b, slotOn(f, { acrossFrom, inset: STEP })), acrossFrom).toEqual([]);
      expect(biscuitSlotFaults(b, slotOn(f, { acrossFrom, inset: V - SP.short })), acrossFrom).toEqual(['breaks-out']);
    }
  });

  it('the mouth lies ON its entry face, which is no skin: every planned slot is clean (the entry clause is the mouth plane)', () => {
    const lens = faceBiscuitLens(b, slotOn(f), 'judged');
    const i = ['length', 'width', 'thickness'].indexOf(f.face);
    expect(lens.mouth.every((p) => p[i] === (f.from === 'min' ? 0 : b[f.face]))).toBe(true);
    expect(biscuitSlotFaults(b, slotOn(f))).toEqual([]);
  });
});

describe('breaks-out — the far face and the angle cuts', () => {
  const top = FRAMES[1]!;
  const b = top.part();

  it('depth reaching the FAR face (zero skin, within HOLE_EPS) breaks out; 2e-9 short of it does not; 1/64 short is clean', () => {
    expect(biscuitSlotFaults(b, slotOn(top, { depth: 0.75 - HOLE_EPS / 2 }))).toEqual(['breaks-out']);
    expect(biscuitSlotFaults(b, slotOn(top, { depth: 0.75 }))).toEqual(['breaks-out']);
    expect(biscuitSlotFaults(b, slotOn(top, { depth: 0.75 + PAST }))).toEqual(['breaks-out']);
    expect(biscuitSlotFaults(b, slotOn(top, { depth: 0.75 - PAST }))).toEqual([]);
    expect(biscuitSlotFaults(b, slotOn(top, { depth: 0.75 - STEP }))).toEqual([]);
  });

  it('the same depth from the top face (from max) breaks out at the floor\'s far face, thickness 0', () => {
    const t = { ...top, from: 'max' as const };
    expect(biscuitSlotFaults(b, slotOn(t, { depth: 0.75 - HOLE_EPS / 2 }))).toEqual(['breaks-out']);
    expect(biscuitSlotFaults(b, slotOn(t, { depth: 0.75 - STEP }))).toEqual([]);
  });

  // A 1/4" chamfer along the underside's width-min edge: removes width + thickness < 1/4 (the plane's normal (1, 1)/√2).
  const chamfer: AngleCut = { id: 'c', kind: 'chamfer', face: 'thickness', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0.25], [0.25, 0]] };
  const chamfered: Board = { ...b, angleCuts: [chamfer] };

  it('a mouth over the chamfer\'s removed wood breaks out (no plane is exempted on a stock face); its edge 1/64 clear is clean', () => {
    // The mouth's near side at width 0.25 − 3e-9 is 2.1e-9 below the plane (past HOLE_EPS); ON the plane (0.25) is tangent.
    expect(biscuitSlotFaults(chamfered, slotOn(top, { inset: 0.25 - 3e-9 }))).toEqual(['breaks-out']);
    expect(biscuitSlotFaults(chamfered, slotOn(top, { inset: 0.25 - 3e-9 + STEP }))).toEqual([]);
    expect(biscuitSlotFaults(chamfered, slotOn(top, { inset: 0.25 }))).toEqual([]);
    // The same slot on the plain top is clean: the chamfer is the fault.
    expect(biscuitSlotFaults(b, slotOn(top, { inset: 0.25 - 3e-9 }))).toEqual([]);
    expect(biscuitSlotInStock(chamfered, slotOn(top, { inset: 0.25 - 3e-9 }))).toBe(false);
  });
});

describe('meets', () => {
  const top = FRAMES[1]!;
  const b = top.part();
  const s = slotOn(top, { station: 3, inset: 5 });
  /** A through-thickness bore of radius `r` whose square hull's min-width side is at `w` (the bore's centre at w + r). */
  const bore = (w: number, r = 0.125): HoleRow => ({
    id: 'h', face: 'thickness', from: 'max', diameter: 2 * r, depth: 'through', along: 'length', alongFrom: 'min', station: 3 + SP.long / 2,
    count: 1, pitch: 0, acrossFrom: 'min', inset: w + r,
  });

  it('the base slot is clean', () => {
    expect(biscuitSlotFaults(b, s)).toEqual([]);
  });

  it('a hole row touching the slot\'s wall meets it; 1/64 clear does not', () => {
    const wall = s.inset + s.short;
    expect(biscuitSlotFaults({ ...b, holes: [bore(wall)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, holes: [bore(wall + STEP)] }, s)).toEqual([]);
  });

  it('a mortise beside the slot meets it touching; 1/64 clear does not', () => {
    // A mortise's station and inset place its CENTRE: its 1/4" side at `w` puts the centre at w + 1/8.
    const m = (w: number): Mortise => ({ id: 'm', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 4, acrossFrom: 'min', inset: w + 0.125, long: 2, short: 0.25, depth: 0.5 });
    const wall = s.inset + s.short;
    expect(biscuitSlotFaults({ ...b, mortises: [m(wall)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, mortises: [m(wall + STEP)] }, s)).toEqual([]);
  });

  it('a rectangular cut (a dado) touching the slot\'s judged box meets it; 1/64 clear does not', () => {
    const dado = (offset: number): Cut => ({ id: 'd', face: 'thickness', from: 'min', across: 'width', offset, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 });
    expect(biscuitSlotFaults({ ...b, cuts: [dado(3 + SP.long)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, cuts: [dado(3 + SP.long + STEP)] }, s)).toEqual([]);
  });

  it('another face slot on the same face: chord ends touching meets (both ways); 1/64 apart does not', () => {
    const next = (gap: number): BiscuitSlot => ({ ...s, id: 'f2', station: s.station + s.long + gap });
    expect(biscuitSlotFaults(withSlots(b, [s, next(0)]), s)).toEqual(['meets']);
    expect(biscuitSlotFaults(withSlots(b, [s, next(0)]), next(0))).toEqual(['meets']);
    expect(biscuitSlotFaults(withSlots(b, [s, next(STEP)]), s)).toEqual([]);
    expect(biscuitSlotFaults(withSlots(b, [s, next(STEP)]), next(STEP))).toEqual([]);
    // A slot never meets itself (the id self-exclusion).
    expect(biscuitSlotFaults(withSlots(b, [s]), s)).toEqual([]);
  });

  it('a band strip on the broad face\'s edge (by box): touching meets; 1/64 clear does not; without bandTypes ANY band meets', () => {
    const tape: BandType = { id: 'bt', name: 'Edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    const banded: Board = { ...b, bands: [{ side: { across: 'width', from: 'min' }, type: 'bt' }] };
    expect(biscuitSlotFaults(banded, slotOn(top, { inset: 0.25 }), [tape])).toEqual(['meets']);
    expect(biscuitSlotFaults(banded, slotOn(top, { inset: 0.25 + STEP }), [tape])).toEqual([]);
    expect(biscuitSlotFaults(banded, slotOn(top, { inset: 0.25 + STEP }))).toEqual(['meets']);
  });

  it('a band ON the slot\'s own edge or end meets it, even a 0-thick tape (no strip to touch); a band on the opposite one does not', () => {
    const tape: BandType = { id: 'bt', name: 'Edging', kind: 'tape', thickness: 0, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: null };
    for (const f of [FRAMES[0]!, FRAMES[2]!]) {
      const own = { across: f.face as 'length' | 'width', from: f.from };
      const opp = { across: own.across, from: (f.from === 'min' ? 'max' : 'min') as CutFrom };
      expect(biscuitSlotFaults({ ...f.part(), bands: [{ side: own, type: 'bt' }] }, slotOn(f), [tape]), f.name).toEqual(['meets']);
      expect(biscuitSlotFaults({ ...f.part(), bands: [{ side: opp, type: 'bt' }] }, slotOn(f), [tape]), f.name).toEqual([]);
    }
  });
});

/*
 * Both ways (spec §3.2): a miter slot and a face slot on one part are each other's features. A 6" x 3" case piece, its max end
 * mitered across the thickness (45°, long point at thickness 0, so the top face ends at length 17); a #20 miter biscuit slot
 * near the top of the miter, and a #20 face slot in the top face just behind the miter, both centred across the width.
 */
describe('miter slots, kerfs and face slots see each other', () => {
  const base = createBoard({ id: 'a', name: 'Case', length: 20, width: 6, thickness: 3 });
  const cased: Board = { ...base, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'thickness', longSide: 'min', ratio: 1 }, base) }] };
  const f = slotFace(cased, 'max')!;
  const miterSlot: MiterSlot = {
    id: 'm1', end: 'max', stationFrom: 'min', station: (f.U - SP.long) / 2, long: SP.long, insetFrom: 'max', inset: 0.0625, short: SP.short, depth: SP.depth, biscuit: '20',
  };
  const topFrame: Frame = { name: 'top', part: () => cased, face: 'thickness', from: 'max', along: 'width' };
  /** The face slot's mouth ending (toward the miter) at length `lengthMax`; the top face ends at 17. */
  const faceAt = (lengthMax: number): BiscuitSlot => slotOn(topFrame, { acrossFrom: 'max', inset: 20 - lengthMax });

  it('each alone is clean', () => {
    expect(miterSlotFaults(withMiterSlots(cased, [miterSlot]), miterSlot)).toEqual([]);
    expect(biscuitSlotFaults(cased, faceAt(17 - 0.1))).toEqual([]);
  });

  it('a face slot crossing the miter slot: the miter slot meets it, and it meets the miter slot; moved clear, neither', () => {
    const near = faceAt(17 - 0.1);
    const both = withSlots(withMiterSlots(cased, [miterSlot]), [near]);
    expect(miterSlotFaults(both, miterSlot)).toEqual(['meets']);
    expect(biscuitSlotFaults(both, near)).toEqual(['meets']);
    const clear = faceAt(17 - 1);
    const apart = withSlots(withMiterSlots(cased, [miterSlot]), [clear]);
    expect(miterSlotFaults(apart, miterSlot)).toEqual([]);
    expect(biscuitSlotFaults(apart, clear)).toEqual([]);
  });

  // A frame kerf at the outside corner of a 2 1/2" frame's max-end miter (miterKeys.faults.test.ts' KEY), and a #0 face slot in
  // the outside edge (width min) running to 1/16" short of the long point.
  const frame0 = createBoard({ id: 'a', name: 'Frame', length: 20, width: 2.5, thickness: 0.75 });
  const frame: Board = { ...frame0, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, frame0) }] };
  const KEY: MiterKey = { id: 'k1', end: 'max', line: 'thickness', from: 'min', at: 0.3125, kerf: 0.125, depth: 0.5 };
  const edge: Frame = { name: 'edge', part: () => frame, face: 'width', from: 'min', along: 'length' };
  const edgeSlot = (station: number) => slotOn(edge, { size: '0', alongFrom: 'max', station, inset: 0.3 });

  it('a kerf and a face slot over it: the kerf meets it, and it meets the kerf; moved clear, neither', () => {
    expect(miterKeyFaults({ ...frame, miterKeys: [KEY] }, KEY)).toEqual([]);
    expect(biscuitSlotFaults(frame, edgeSlot(0.0625))).toEqual([]);
    const over = { ...frame, miterKeys: [KEY], biscuitSlots: [edgeSlot(0.0625)] };
    expect(miterKeyFaults(over, KEY)).toEqual(['meets']);
    expect(biscuitSlotFaults(over, edgeSlot(0.0625))).toEqual(['meets']);
    const clear = { ...frame, miterKeys: [KEY], biscuitSlots: [edgeSlot(2)] };
    expect(miterKeyFaults(clear, KEY)).toEqual([]);
    expect(biscuitSlotFaults(clear, edgeSlot(2))).toEqual([]);
  });
});

describe('the edit rule (addedBiscuitSlotFaults)', () => {
  const top = FRAMES[1]!;
  const b = top.part();
  const s = slotOn(top, { station: 3, inset: 5 });

  it('an edit that ADDS a fault kind names the slot and the kind; one that keeps a fault adds nothing', () => {
    const before = withSlots(b, [s]);
    const hole: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 3 + SP.long / 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 5 };
    expect(addedBiscuitSlotFaults(before, { ...before, holes: [hole] })).toEqual({ id: 'f1', fault: 'meets' });
    const met = { ...before, holes: [hole] };
    expect(addedBiscuitSlotFaults(met, { ...met, holes: [hole, { ...hole, id: 'h2', station: 3.2 }] })).toBeNull();
  });

  it('a slot absent from before has every fault added; a clean edit adds none', () => {
    expect(addedBiscuitSlotFaults(b, withSlots(b, [slotOn(top, { station: 0 })]))).toEqual({ id: 'f1', fault: 'breaks-out' });
    expect(addedBiscuitSlotFaults(withSlots(b, [s]), withSlots(b, [s]))).toBeNull();
  });
});

describe('identity (G5): a part with no face slot judges its miter slots and kerfs exactly as before', () => {
  it('the case slot and the frame kerf: the same lists with no key and with a far, clean face slot present', () => {
    const base = createBoard({ id: 'a', name: 'Case', length: 20, width: 6, thickness: 3 });
    const cased: Board = { ...base, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'thickness', longSide: 'min', ratio: 1 }, base) }] };
    const f = slotFace(cased, 'max')!;
    const ms: MiterSlot = { id: 'm1', end: 'max', stationFrom: 'min', station: (f.U - SP.long) / 2, long: SP.long, insetFrom: 'max', inset: 0.0625, short: SP.short, depth: SP.depth, biscuit: '20' };
    const plain = withMiterSlots(cased, [ms]);
    expect('biscuitSlots' in plain).toBe(false);
    const far = slotOn({ name: 'x', part: () => cased, face: 'thickness', from: 'min', along: 'width' }, { acrossFrom: 'min', inset: 2 });
    expect(miterSlotFaults({ ...plain, biscuitSlots: [far] }, ms)).toEqual(miterSlotFaults(plain, ms));
  });
});

describe('words and the design check', () => {
  const top = FRAMES[1]!;
  const lim = { width: null, depth: null, height: null, maxParts: 20 };

  it('a faulted face slot gives ONE slot-fault per kind naming a biscuit slot by its face; two on one face are told apart', () => {
    const b = withSlots(top.part(), [slotOn(top, { station: 0 })]);
    const listed = checkDesign({ ...createDocument(), boards: [b] }, lim).filter((v) => v.kind === 'slot-fault');
    expect(listed.map((v) => v.message)).toEqual(["Top's #20 biscuit slot in the thickness min face breaks out of the part."]);
    expect(listed[0]!.parts).toEqual(['Top']);
    const two = withSlots(top.part(), [slotOn(top, { station: 0, inset: 1 }), { ...slotOn(top, { station: 0, inset: 1, acrossFrom: 'max' }), id: 'f2' }]);
    const msgs = checkDesign({ ...createDocument(), boards: [two] }, lim).filter((v) => v.kind === 'slot-fault').map((v) => v.message);
    expect(msgs).toEqual([
      "Top's #20 biscuit slot 1 of 2 in the thickness min face breaks out of the part.",
      "Top's #20 biscuit slot 2 of 2 in the thickness min face breaks out of the part.",
    ]);
  });

  it('a face-slot-free document lists no face slot fault', () => {
    const listed = checkDesign({ ...createDocument(), boards: [top.part()] }, lim).filter((v) => v.kind === 'slot-fault');
    expect(listed).toEqual([]);
  });

  it('the refusal names the face, never a miter; a miter biscuit slot\'s refusal is unchanged', () => {
    const s = slotOn(FRAMES[2]!);
    expect(biscuitSlotFaultSentence('Rail', 'meets', s)).toBe("This would run into Rail's biscuit slot in the width max edge — keep it clear or remove the slot first.");
    expect(biscuitSlotFaultSentence('Side', 'off-face', slotOn(FRAMES[0]!))).toBe("This would leave Side's biscuit slot in the length min end running off the end — move or remove the slot first.");
    for (const f of ['size', 'off-face', 'breaks-out', 'meets'] as const) {
      expect(biscuitSlotFaultSentence('Top', f, slotOn(top))).toContain("Top's biscuit slot in the thickness min face");
      expect(biscuitSlotFaultSentence('Top', f, slotOn(top))).not.toContain('miter');
      expect(biscuitSlotFaultNote(f)).not.toContain('miter');
      expect(faceSlotCheckNote('Top', {}, { ...slotOn(top), biscuit: '10' }, f)).toBe(`Top's #10 biscuit slot in the thickness min face ${biscuitSlotFaultNote(f)}.`);
    }
    expect(biscuitSlotFaultSentence('Rail', 'meets')).toBe("This would run into Rail's biscuit slot — keep it clear or remove the slot first.");
  });
});
