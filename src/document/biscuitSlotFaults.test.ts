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
import { BISCUIT_FAULT_PHRASE, biscuitSlotFaultNote, biscuitSlotFaultSentence, faceSlotCheckNote } from './biscuitText';
import type { AngleCut, CurveCut, BandType, Cut, BiscuitSize, BiscuitSlot, Board, CutFrom, Dimension, HoleRow, MiterKey, MiterSlot, Mortise } from './types';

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

  it('the minor-arc bound to its tolerance (1e-9): ON it is size, just past it inside is not', () => {
    const deep = b[f.face] < 2 ? ['breaks-out'] : [];
    // `depth ≥ long/2 − 1e-9` (biscuitMisfits' BISCUIT_FIT): the bound itself faults (a `>` would let it pass) ...
    expect(biscuitSlotFaults(b, { ...base, depth: base.long / 2 - 1e-9 })).toEqual(['size', ...deep]);
    // ... and 1e-9 further inside does not.
    expect(biscuitSlotFaults(b, { ...base, depth: base.long / 2 - 2e-9 })).toEqual(deep);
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

describe.each(FRAMES)('meets, on $name', (f) => {
  const b = f.part();
  const s = slotOn(f);
  const wall = s.inset + s.short;
  /** A bore square to the slot's own face, centred on the slot along `along`; its square hull's near side across at `w`. */
  const bore = (w: number, r = 0.0625): HoleRow => ({
    id: 'h', face: f.face, from: f.from, diameter: 2 * r, depth: 0.75, along: f.along, alongFrom: 'min', station: s.station + s.long / 2,
    count: 1, pitch: 0, acrossFrom: 'min', inset: w + r,
  });
  /** A mortise in the slot's own face (station and inset place its CENTRE): its near side across at `w`. */
  const mortise = (w: number): Mortise => ({
    id: 'm', face: f.face, from: f.from, along: f.along, alongFrom: 'min', station: s.station + s.long / 2, acrossFrom: 'min', inset: w + 0.0625,
    long: 1, short: 0.125, depth: 0.375,
  });

  it('the base slot is clean', () => {
    expect(biscuitSlotFaults(b, s)).toEqual([]);
  });

  it('a hole row 2e-9 into the slot\'s wall meets it, touching meets it; 1/64 clear does not', () => {
    expect(biscuitSlotFaults({ ...b, holes: [bore(wall - PAST)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, holes: [bore(wall)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, holes: [bore(wall + STEP)] }, s)).toEqual([]);
  });

  it('a mortise 2e-9 into the slot\'s wall meets it, touching meets it; 1/64 clear does not', () => {
    expect(biscuitSlotFaults({ ...b, mortises: [mortise(wall - PAST)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, mortises: [mortise(wall)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, mortises: [mortise(wall + STEP)] }, s)).toEqual([]);
  });

  it('another face slot on the same face: 2e-9 over, or chord ends touching, meets (both ways); 1/64 apart does not', () => {
    // Two #0 slots side by side along the face (a #20 pair would not fit the end's 11 1/4" twice off-centre on every frame).
    const a = slotOn(f, { size: '0', station: 0.25 });
    const next = (gap: number): BiscuitSlot => ({ ...a, id: 'f2', station: a.station + a.long + gap });
    for (const gap of [-PAST, 0]) {
      expect(biscuitSlotFaults(withSlots(b, [a, next(gap)]), a), String(gap)).toEqual(['meets']);
      expect(biscuitSlotFaults(withSlots(b, [a, next(gap)]), next(gap)), String(gap)).toEqual(['meets']);
    }
    expect(biscuitSlotFaults(withSlots(b, [a, next(STEP)]), a)).toEqual([]);
    expect(biscuitSlotFaults(withSlots(b, [a, next(STEP)]), next(STEP))).toEqual([]);
    // A slot never meets itself (the id self-exclusion).
    expect(biscuitSlotFaults(withSlots(b, [a]), a)).toEqual([]);
  });
});

describe('meets — cuts and bands', () => {
  const top = FRAMES[1]!;
  const b = top.part();
  const s = slotOn(top, { station: 3, inset: 5 });

  it('a rectangular cut (a dado) touching the slot\'s judged box meets it; 1/64 clear does not', () => {
    const dado = (offset: number): Cut => ({ id: 'd', face: 'thickness', from: 'min', across: 'width', offset, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 });
    expect(biscuitSlotFaults({ ...b, cuts: [dado(3 + SP.long - PAST)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, cuts: [dado(3 + SP.long)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, cuts: [dado(3 + SP.long + STEP)] }, s)).toEqual([]);
  });

  it('a band strip on the broad face\'s edge (by box): touching meets; 1/64 clear does not; without bandTypes ANY band meets', () => {
    const tape: BandType = { id: 'bt', name: 'Edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    const banded: Board = { ...b, bands: [{ side: { across: 'width', from: 'min' }, type: 'bt' }] };
    expect(biscuitSlotFaults(banded, slotOn(top, { inset: 0.25 - PAST }), [tape])).toEqual(['meets']);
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
 * Both ways (spec §3.2): a miter slot, a kerf and a face slot on one part are each other's features. A 2 1/2" x 3/4" frame rail,
 * its max end mitered across the width (45°, long point at width 0); a #0 face slot in the outside edge (width min) running to
 * 1/16" short of the long point. Over its run, a #0 miter biscuit slot near the long point and a kerf at the corner
 * (miterKeys.faults.test.ts' KEY) overlap it in plan, so only the thickness separates them: each wall is a thickness plane, and
 * each case slides the face slot across the thickness from 2e-9 into the obstacle to 1/64 clear.
 */
describe('miter slots, kerfs and face slots see each other', () => {
  const S0 = biscuitSpec('0');
  const frame0 = createBoard({ id: 'a', name: 'Frame', length: 20, width: 2.5, thickness: 0.75 });
  const frame: Board = { ...frame0, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, frame0) }] };
  const edge: Frame = { name: 'edge', part: () => frame, face: 'width', from: 'min', along: 'length' };
  /** The face slot with its thickness band starting at `inset`. */
  const edgeSlot = (inset: number) => slotOn(edge, { size: '0', alongFrom: 'max', station: 0.0625, inset });
  /** The miter slot: thickness band [0.1, 0.1 + T]. */
  const miterSlot: MiterSlot = {
    id: 'm1', end: 'max', stationFrom: 'min', station: 0.05, long: S0.long, insetFrom: 'min', inset: 0.1, short: S0.short, depth: S0.depth, biscuit: '0',
  };
  const mWall = miterSlot.inset + miterSlot.short;
  const KEY: MiterKey = { id: 'k1', end: 'max', line: 'thickness', from: 'min', at: 0.3125, kerf: 0.125, depth: 0.5 };
  const kWall = KEY.at + KEY.kerf;

  it('each alone is clean', () => {
    expect(miterSlotFaults(withMiterSlots(frame, [miterSlot]), miterSlot)).toEqual([]);
    expect(miterKeyFaults({ ...frame, miterKeys: [KEY] }, KEY)).toEqual([]);
    for (const w of [mWall - PAST, mWall + STEP, kWall - PAST, kWall + STEP]) expect(biscuitSlotFaults(frame, edgeSlot(w)), String(w)).toEqual([]);
  });

  it('a miter slot and a face slot 2e-9 into it, or touching: each meets the other; 1/64 clear, neither', () => {
    for (const w of [mWall - PAST, mWall]) {
      const both = withSlots(withMiterSlots(frame, [miterSlot]), [edgeSlot(w)]);
      expect(miterSlotFaults(both, miterSlot), String(w)).toEqual(['meets']);
      expect(biscuitSlotFaults(both, edgeSlot(w)), String(w)).toEqual(['meets']);
    }
    const apart = withSlots(withMiterSlots(frame, [miterSlot]), [edgeSlot(mWall + STEP)]);
    expect(miterSlotFaults(apart, miterSlot)).toEqual([]);
    expect(biscuitSlotFaults(apart, edgeSlot(mWall + STEP))).toEqual([]);
  });

  it('a kerf and a face slot 2e-9 into it, or touching: each meets the other; 1/64 clear, neither', () => {
    for (const w of [kWall - PAST, kWall]) {
      const over = { ...frame, miterKeys: [KEY], biscuitSlots: [edgeSlot(w)] };
      expect(miterKeyFaults(over, KEY), String(w)).toEqual(['meets']);
      expect(biscuitSlotFaults(over, edgeSlot(w)), String(w)).toEqual(['meets']);
    }
    const clear = { ...frame, miterKeys: [KEY], biscuitSlots: [edgeSlot(kWall + STEP)] };
    expect(miterKeyFaults(clear, KEY)).toEqual([]);
    expect(biscuitSlotFaults(clear, edgeSlot(kWall + STEP))).toEqual([]);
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
      expect(biscuitSlotFaultNote(f, 'thickness')).not.toContain('miter');
      expect(faceSlotCheckNote('Top', {}, { ...slotOn(top), biscuit: '10' }, f)).toBe(`Top's #10 biscuit slot in the thickness min face ${biscuitSlotFaultNote(f, 'thickness')}.`);
    }
    // fu 847 F: `off-face` names the slot's own face noun; the other phrases do not depend on it.
    expect(biscuitSlotFaultNote('off-face', 'length')).toBe('runs off its end');
    expect(biscuitSlotFaultNote('off-face', 'width')).toBe('runs off its edge');
    expect(biscuitSlotFaultNote('off-face', 'thickness')).toBe('runs off its face');
    expect(faceSlotCheckNote('Rail', {}, { ...slotOn(FRAMES[2]!), biscuit: '0' }, 'off-face')).toBe("Rail's #0 biscuit slot in the width max edge runs off its edge.");
    for (const d of ['length', 'width', 'thickness'] as const) {
      expect(biscuitSlotFaultNote('meets', d)).toBe('runs into another cut, hole or joint');
      expect(biscuitSlotFaultNote('size', d)).toBe('is the wrong size for its biscuit');
      expect(biscuitSlotFaultNote('breaks-out', d)).toBe('breaks out of the part');
    }
    // The miter biscuit slot's phrases are byte for byte as before.
    expect(BISCUIT_FAULT_PHRASE).toEqual({
      size: 'is the wrong size for its biscuit', 'no-miter': 'has no single miter to sit in', 'off-face': 'runs off its miter face',
      'breaks-out': 'breaks out of the part', meets: 'runs into another cut, hole or joint',
    });
    expect(biscuitSlotFaultSentence('Rail', 'meets')).toBe("This would run into Rail's biscuit slot — keep it clear or remove the slot first.");
    // A face slot has no miter: `no-miter` with a face slot does not typecheck (the overload takes BiscuitSlotFault).
    // @ts-expect-error — 'no-miter' is not a BiscuitSlotFault
    biscuitSlotFaultSentence('Top', 'no-miter', slotOn(top));
  });
});

/** fu 780: a plain curve through the thickness, a rectangular notch in from the width-min edge whose far side lies at length `at`
 *  and which reaches `w` across: at `at` = the feature box's near end it only TOUCHES the box (closed: meets). */
const notchTo = (at: number, w: number): CurveCut => ({ id: 'n', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [at - 1, 0],
  segments: [{ type: 'line', to: [at, 0] }, { type: 'line', to: [at, w] }, { type: 'line', to: [at - 1, w] }, { type: 'line', to: [at - 1, 0] }] });

describe('meets — a curve or profile TOUCHING the judged lens\'s box meets (closed, fu 780)', () => {
  it('on a top\'s underside: a notch whose side lies on the box\'s near end meets; one a hair clear does not', () => {
    const f = FRAMES[1]!;
    const b = f.part();
    const s = slotOn(f);
    const lens = faceBiscuitLens(b, s, 'judged');
    const ps = [...lens.near, ...lens.far];
    const l0 = Math.min(...ps.map((p) => p[0]!));
    const w1 = Math.max(...ps.map((p) => p[1]!));
    expect(biscuitSlotFaults(b, s)).toEqual([]);
    expect(biscuitSlotFaults({ ...b, curves: [notchTo(l0, w1)] }, s)).toEqual(['meets']);
    expect(biscuitSlotFaults({ ...b, curves: [notchTo(l0 - 1e-6, w1)] }, s)).toEqual([]);
  });
});
