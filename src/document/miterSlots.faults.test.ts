import { describe, expect, it } from 'vitest';
import { addedMiterSlotFaults, floorBreaksBox, miterSlotFaults, throughSlotPieces } from './miterSlotFaults';
import { slotFace, slotPrism } from './miterSlots';
import { keptHalfSpace, miterCut, miterRatio, type MiterFields, type V3 } from './angleCuts';
import { HOLE_EPS } from './holes';
import { boxParts, frameParts, rabbetedFrameParts, rail, scarf, stile } from './splineFixtures';
import { dot } from './hulls';
import { createBoard } from './document';
import { slotFaultSentence } from './splineText';
import type { AngleCut, CurveCut, BandType, Board, Cut, Dovetail, HoleRow, MiterSlot, Mortise, ProfileCut, Region } from './types';

/**
 * Splined miters Task 4 (spec §4): `miterSlotFaults`, THE decider, CONSERVATIVE; faults in the order `size`, `no-miter`,
 * `off-face`, `breaks-out`, `meets`. Each kind fires on a minimal case and is absent on its neighbour.
 */
const FRAME = { length: 20, width: 2.5, thickness: 0.75 };
const CASE = { length: 20, width: 10, thickness: 0.75 };
function mitered(dims: typeof FRAME, f: MiterFields, over: Partial<Board> = {}): Board {
  const b = createBoard({ name: 'Side', ...dims });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(f, b) }], ...over };
}
const FRAME_MITER: MiterFields = { end: 'max', across: 'width', longSide: 'min', ratio: 1 };
const CASE_MITER: MiterFields = { end: 'max', across: 'thickness', longSide: 'min', ratio: 1 };
/** A frame slot near the face's middle, fault-free (asserted below). */
const SLOT: MiterSlot = { id: 's1', end: 'max', stationFrom: 'max', station: 1, long: 0.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.25 };
const frame = (over: Partial<Board> = {}) => mitered(FRAME, FRAME_MITER, over);
const faults = (b: Board, s: MiterSlot = SLOT, types?: readonly BandType[]) => miterSlotFaults(b, s, types);

const boxOf = (ps: readonly V3[]): Region => {
  const r = (i: number): [number, number] => [Math.min(...ps.map((p) => p[i]!)), Math.max(...ps.map((p) => p[i]!))];
  return { length: r(0), width: r(1), thickness: r(2) };
};
const prismBox = (b: Board, s: MiterSlot = SLOT) => { const p = slotPrism(b, s)!; return boxOf([...p.mouth, ...p.floor]); };
const centre = (b: Board, s: MiterSlot = SLOT): V3 => {
  const p = slotPrism(b, s)!;
  const all = [...p.mouth, ...p.floor];
  return [0, 1, 2].map((i) => all.reduce((a, q) => a + q[i]!, 0) / all.length) as V3;
};

describe('miterSlotFaults — the base cases are fault-free', () => {
  it('the frame slot and a case slot have no fault', () => {
    expect(faults(frame())).toEqual([]);
    const c = mitered(CASE, CASE_MITER);
    expect(faults(c, { ...SLOT, station: 3, long: 2, inset: 0.4 })).toEqual([]);
  });
});

describe('size', () => {
  it('long NaN: size, and nothing after it (no prism to judge)', () => {
    expect(faults(frame(), { ...SLOT, long: NaN })).toEqual(['size']);
    // A NaN prism never separates from a hull: without the stop a far bore would read as `meets`.
    const far: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 3, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 };
    expect(faults(frame({ holes: [far] }), { ...SLOT, long: NaN })).toEqual(['size']);
  });
  it('a non-positive long, short or depth, a negative station or inset; 0 station and inset are not size', () => {
    for (const k of ['long', 'short', 'depth'] as const) {
      expect(faults(frame(), { ...SLOT, [k]: 0 }), k).toContain('size');
    }
    expect(faults(frame(), { ...SLOT, station: -0.1 })).toContain('size');
    expect(faults(frame(), { ...SLOT, inset: -0.1 })).toContain('size');
    expect(faults(frame(), { ...SLOT, station: 0 })).not.toContain('size');
    expect(faults(frame(), { ...SLOT, inset: 0 })).not.toContain('size');
  });
});

describe('no-miter', () => {
  it('the miter removed: no-miter and nothing after it', () => {
    expect(faults(frame({ angleCuts: [] }))).toEqual(['no-miter']);
  });
  it('a second cut on that end (not ONE end miter): no-miter; the miter at the OTHER end only: no-miter', () => {
    const b = frame();
    const bevel: AngleCut = { ...b.angleCuts[0]!, id: 'b2', kind: 'bevel', points: [[0, 0.1], [2.5, 0.2]] };
    expect(faults({ ...b, angleCuts: [...b.angleCuts, bevel] })).toEqual(['no-miter']);
    expect(faults(mitered(FRAME, { ...FRAME_MITER, end: 'min' }))).toEqual(['no-miter']);
  });
});

describe('off-face', () => {
  it('station + long > U is off the face; exactly U is tangent, not off-face', () => {
    const b = frame();
    const U = slotFace(b, 'max')!.U;
    expect(faults(b, { ...SLOT, station: U - 0.4 })).toContain('off-face');
    expect(faults(b, { ...SLOT, station: U - SLOT.long! })).not.toContain('off-face');
  });
  it('inset + short > V is off the face', () => {
    expect(faults(frame(), { ...SLOT, inset: 0.7 })).toContain('off-face');
  });
  it('a mouth corner under a chamfer on that end (an OTHER angle cut) is off the face; the slot clear of it is not', () => {
    const chamfer: AngleCut = { id: 'c', kind: 'chamfer', face: 'thickness', from: 'max', along: 'length', alongFrom: 'max', points: [[0, 0.6], [2.5, 0]] };
    const b = frame();
    const withChamfer = { ...b, angleCuts: [...b.angleCuts, chamfer] };
    const high: MiterSlot = { ...SLOT, insetFrom: 'max', inset: 0.0625 };
    expect(faults(withChamfer, high)).toContain('off-face');
    expect(faults(b, high)).not.toContain('off-face');
    expect(faults(withChamfer, { ...SLOT, inset: 0.0625 })).not.toContain('off-face');
  });
});

describe('breaks-out', () => {
  it('depth past the far thickness face (a case miter, whose n has a thickness component); a shallow one does not', () => {
    const c = mitered(CASE, CASE_MITER);
    const s: MiterSlot = { ...SLOT, station: 3, long: 2, inset: 0.4 };
    expect(faults(c, { ...s, depth: 1 })).toContain('breaks-out');
    expect(faults(c, s)).not.toContain('breaks-out');
  });
  it('C9: a planner-style slot (end max, longSide min, stationFrom max) whose mouth corner lies −1.8e-15 under its OWN miter is fault-free', () => {
    const b = frame();
    const k = keptHalfSpace(b, b.angleCuts[0]!)!;
    let found = 0;
    for (const station of [0.3, 0.5, 0.375, 1, 1.25]) for (const inset of [0.25, 0.3125, 0.0625]) {
      const s: MiterSlot = { ...SLOT, station, inset };
      const least = Math.min(...slotPrism(b, s)!.mouth.map((p) => dot(k.n, p) + k.d));
      if (!(least < 0)) continue;
      // The case is real: a mouth corner is UNDER the miter by rounding only.
      expect(least).toBeGreaterThan(-1e-12);
      expect(faults(b, s), `station ${station}, inset ${inset}`).toEqual([]);
      found += 1;
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('meets — one case each (touching counts)', () => {
  it('a bore through the slot\'s prism; the bore elsewhere does not meet', () => {
    const b = frame();
    const [cx, cy] = centre(b);
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: cx, count: 1, pitch: 0, acrossFrom: 'min', inset: cy };
    expect(faults({ ...b, holes: [row] })).toEqual(['meets']);
    expect(faults({ ...b, holes: [{ ...row, station: 5 }] })).toEqual([]);
  });
  it('a mortise', () => {
    const b = frame();
    const [cx, cy] = centre(b);
    const m: Mortise = { id: 'mo', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: cx - 0.25, acrossFrom: 'min', inset: cy - 0.1, long: 0.5, short: 0.2, depth: 0.6 };
    expect(faults({ ...b, mortises: [m] })).toEqual(['meets']);
    expect(faults({ ...b, mortises: [{ ...m, station: 5 }] })).toEqual([]);
  });
  it('a second slot; one abutting it end to end TOUCHES and meets; one a little apart does not', () => {
    const b = frame();
    const over: MiterSlot = { ...SLOT, id: 's2', station: 1.25 };
    expect(faults({ ...b, miterSlots: [SLOT, over] })).toEqual(['meets']);
    expect(faults({ ...b, miterSlots: [SLOT, { ...over, station: 1.5 }] })).toEqual(['meets']);
    expect(faults({ ...b, miterSlots: [SLOT, { ...over, station: 1.6 }] })).toEqual([]);
  });
  it('a rectangular cut; one whose region ends exactly at the prism\'s box TOUCHES and meets', () => {
    const b = frame();
    const box = prismBox(b);
    const dado: Cut = { id: 'd', face: 'thickness', from: 'max', across: 'width', offset: box.length[0] - 0.5, width: 0.5, depth: 0.5, stopMin: 0, stopMax: 0 };
    expect(faults({ ...b, cuts: [{ ...dado, offset: box.length[0] }] })).toEqual(['meets']);
    expect(faults({ ...b, cuts: [dado] })).toEqual(['meets']);
    expect(faults({ ...b, cuts: [{ ...dado, offset: box.length[0] - 0.51 }] })).toEqual([]);
  });
  it('a finger zone (its notches miss the prism; the zone does not)', () => {
    const b = frame();
    const box = prismBox(b, { ...SLOT, station: 1.5, long: 0.2 });
    // Five 0.5 fingers over the width, notched at k = 2, 4 ([0.5, 1], [1.5, 2]); the slot box lies in [1, 1.5].
    expect(box.width[0]).toBeGreaterThan(1);
    expect(box.width[1]).toBeLessThan(1.5);
    const notch = (offset: number): Cut => ({ id: `n${offset}`, face: 'length', from: 'max', across: 'thickness', offset, width: 0.5, depth: 1.5, stopMin: 0, stopMax: 0 });
    const s: MiterSlot = { ...SLOT, station: 1.5, long: 0.2 };
    const fingered = { ...b, cuts: [notch(0.5), notch(1.5)] };
    expect(faults(fingered, s)).toEqual(['meets']);
    // One notch is not a finger set: the cut regions alone miss the prism.
    expect(faults({ ...b, cuts: [notch(0.5)] }, s)).toEqual([]);
  });
  it('a dovetail zone', () => {
    const d: Dovetail = { id: 'dv', dim: 'length', end: 'max', role: 'tails', count: 3, slope: 1 / 8, pin: 0.25, depth: 1.5 };
    expect(faults(frame({ dovetails: [d] }))).toEqual(['meets']);
    expect(faults(frame({ dovetails: [{ ...d, end: 'min' }] }))).toEqual([]);
  });
  it('a round tenon zone (and a rect tenon\'s, the same `tenonZone`)', () => {
    expect(faults(frame({ tenons: [{ id: 't', end: 'max', diameter: 0.5, length: 1.5 }] }))).toEqual(['meets']);
    expect(faults(frame({ tenons: [{ id: 't', end: 'min', diameter: 0.5, length: 1.5 }] }))).toEqual([]);
  });
  it('a profile (a cove on the long edge reaching the prism); the same cove on the other edge does not', () => {
    const b = frame();
    const reach = { ...SLOT, station: 2.6, inset: 0.0625 };
    const box = prismBox(b, reach);
    const cove = (from: 'min' | 'max'): ProfileCut => {
      const side = { across: 'width' as const, from };
      return { id: 'p', face: 'min', kind: 'cove', size: 0.5, fillet: 0, facing: 'face',
        run: { start: { side, from: 'min', at: box.length[0] - 1 }, end: { side, from: 'min', at: box.length[1] - 0.05 } } };
    };
    expect(prismBox(b, reach).width[0]).toBeLessThan(0.5);
    expect(faults({ ...b, profiles: [cove('min')] }, reach)).toEqual(['meets']);
    expect(faults({ ...b, profiles: [cove('max')] }, reach)).toEqual([]);
  });
  it('a band: without band types any band meets (conservative); with them, a far thin tape does not and a strip reaching the box does', () => {
    const b = frame({ bands: [{ side: { across: 'width', from: 'max' }, type: 't' }] });
    expect(faults(b)).toEqual(['meets']);
    const tape: BandType = { id: 't', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0, tapeWidth: 1, pricePerFoot: null };
    expect(faults(b, SLOT, [tape])).toEqual([]);
    const box = prismBox(b);
    expect(faults(b, SLOT, [{ ...tape, thickness: FRAME.width - box.width[1] }])).toEqual(['meets']);
    // An unknown band type meets, as a mortise's does.
    expect(faults(b, SLOT, [{ ...tape, id: 'other' }])).toEqual(['meets']);
  });
});

describe('addedMiterSlotFaults — the edit rule (what an edit ADDS)', () => {
  it('a fault the edit adds is named with its slot; a fault already there is not added; slot-free reads null', () => {
    const b = frame({ miterSlots: [SLOT] });
    const [cx, cy] = centre(b);
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: cx, count: 1, pitch: 0, acrossFrom: 'min', inset: cy };
    const holed = { ...b, holes: [row] };
    expect(addedMiterSlotFaults(b, holed)).toEqual({ id: 's1', fault: 'meets' });
    expect(addedMiterSlotFaults(holed, { ...holed, holes: [row, { ...row, id: 'h2', station: cx + 0.01 }] })).toBeNull();
    expect(addedMiterSlotFaults(frame(), frame())).toBeNull();
  });
});

describe('slotFaultSentence', () => {
  it('names the part for every kind', () => {
    for (const f of ['size', 'no-miter', 'off-face', 'breaks-out', 'meets'] as const) expect(slotFaultSentence('Side', f)).toContain("Side's spline slot");
  });
});

/*
 * Through splines Task 4 (spec §4, §4a): a THROUGH slot's faults. `size` and `off-face` read no stored run; `breaks-out` exempts
 * a floor corner ON a width face (the slot exits there) and nothing else; `meets` waives rectangular cut regions (the rabbeted
 * frame) but faults a region that leaves no mouth in wood.
 */
const THROUGH_KERF = 0.125;
const THROUGH_DEPTH = 0.375;
/** A centred through slot on `end` (a copy of miterSlots.through.test.ts' helper: a test module is never imported). */
function through(b: Board, end: 'min' | 'max', o: { depth?: number; kerf?: number; inset?: number } = {}): MiterSlot {
  const f = slotFace(b, end)!;
  const short = o.kerf ?? THROUGH_KERF;
  return { id: 'th', end, through: true, insetFrom: 'min', inset: o.inset ?? (f.V - short) / 2, short, depth: o.depth ?? THROUGH_DEPTH };
}
const T30 = miterRatio(30);
/** Every mitered end of the planner's fixtures: the 45° and 30° frames, the box (case miters), the scarf at ratio 1 and tan 30°. */
function* throughEnds(): Generator<[string, Board, 'min' | 'max']> {
  const frame30 = [stile('L', 'Left', 0, -1, { ratio: T30 }), stile('R', 'Right', 10.5, 1, { ratio: T30 }),
    rail('T', 'Top', true, { ratio: T30 }), rail('B', 'Bottom', false, { ratio: T30 })];
  for (const [name, parts] of [['frame 45', frameParts()], ['frame 30', frame30], ['box', boxParts(0.75)]] as const) {
    for (const b of parts) for (const end of ['min', 'max'] as const) yield [`${name} ${b.id}.${end}`, b, end];
  }
  for (const r of [1, Math.tan(Math.PI / 6)]) {
    const [A, B] = scarf(r);
    yield [`scarf ${r} A.max`, A!, 'max'];
    yield [`scarf ${r} B.min`, B!, 'min'];
  }
}

describe('a through slot — the planned shape is fault-free', () => {
  it('a centred 1/8" kerf 3/8" deep on every mitered end of the frame (45°, 30°), box and scarf: no fault', () => {
    for (const [l, b, end] of throughEnds()) expect(faults(b, through(b, end)), l).toEqual([]);
  });
  it('and on the test frame part, at its max end', () => {
    expect(faults(frame(), through(frame(), 'max'))).toEqual([]);
  });
});

describe('a through slot — each kind', () => {
  it('size: a non-positive short or depth, a negative inset, a non-finite number (no stored run read)', () => {
    const b = frame();
    const s = through(b, 'max');
    expect(faults(b, { ...s, short: 0 })).toContain('size');
    expect(faults(b, { ...s, depth: 0 })).toContain('size');
    expect(faults(b, { ...s, inset: -0.1 })).toContain('size');
    expect(faults(b, { ...s, depth: NaN })).toEqual(['size']);
    expect(faults(b, { ...s, inset: Infinity })).toEqual(['size']);
    expect(faults(b, { ...s, inset: 0 })).not.toContain('size');
  });
  it('off-face: inset + short > V; exactly V is tangent', () => {
    const b = frame();
    const V = slotFace(b, 'max')!.V;
    expect(faults(b, through(b, 'max', { inset: V - THROUGH_KERF + 0.01 }))).toContain('off-face');
    expect(faults(b, through(b, 'max', { inset: V - THROUGH_KERF }))).not.toContain('off-face');
  });
  it('off-face: a chamfer on that end that leaves under 1/4" of the run whole (fu 790); a little more is clean, and so is no chamfer', () => {
    // It clears the slot, 1/16" in, where it is under 1/16" deep: past 2.33" from the end (a 2.5" miter: 0.17" left), or 2.24".
    const chamfer = (to: number): AngleCut => ({ id: 'c', kind: 'chamfer', face: 'thickness', from: 'max', along: 'length', alongFrom: 'max', points: [[0, 0.6], [to, 0]] });
    const b = frame();
    const high: MiterSlot = { ...through(b, 'max'), insetFrom: 'max', inset: 0.0625 };
    expect(faults({ ...b, angleCuts: [...b.angleCuts, chamfer(2.6)] }, high)).toContain('off-face');
    expect(faults({ ...b, angleCuts: [...b.angleCuts, chamfer(2.5)] }, high)).toEqual([]);
    expect(faults(b, high)).not.toContain('off-face');
  });
  it('breaks-out: depth past the part (a case miter, n with a thickness component); the planned depth does not', () => {
    const [f] = boxParts(0.75);
    expect(faults(f!, through(f!, 'max', { depth: 1 }))).toContain('breaks-out');
    expect(faults(f!, through(f!, 'max'))).not.toContain('breaks-out');
  });
  it('meets: a bore across the kerf; the bore elsewhere does not', () => {
    const b = frame();
    const s = through(b, 'max');
    const [cx, cy] = centre(b, s);
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: cx, count: 1, pitch: 0, acrossFrom: 'min', inset: cy };
    expect(faults({ ...b, holes: [row] }, s)).toEqual(['meets']);
    expect(faults({ ...b, holes: [{ ...row, station: 5 }] }, s)).toEqual([]);
  });
  it('meets: a stopped slot and a through slot on one end each meet the other (a through slot is an OTHER slot too)', () => {
    const b = frame();
    const t = through(b, 'max');
    const both = { ...b, miterSlots: [t, SLOT] };
    expect(faults(both, SLOT)).toEqual(['meets']);
    expect(faults(both, t)).toEqual(['meets']);
  });
});

describe('a through slot — the width-face exemption (breaks-out)', () => {
  it('a floor corner ON a width face is exempt, through slots only; 2·EPS past either width face breaks out', () => {
    const b = frame();
    for (const w of [0, b.width]) {
      const out = w === 0 ? -1 : 1;
      const p = (dw: number): V3 => [b.length - 1, w + out * dw, 0.3];
      expect(floorBreaksBox(b, p(0), true), `${w} on`).toBe(false);
      expect(floorBreaksBox(b, p(0.5 * HOLE_EPS), true), `${w} half EPS`).toBe(false);
      expect(floorBreaksBox(b, p(-0.5 * HOLE_EPS), true), `${w} half EPS inside`).toBe(false);
      expect(floorBreaksBox(b, p(2 * HOLE_EPS), true), `${w} 2 EPS past`).toBe(true);
      // A stopped slot keeps SM-R3: on the width face is zero skin.
      expect(floorBreaksBox(b, p(0), false), `${w} stopped`).toBe(true);
    }
    // The exemption is the width faces only: on a thickness or length face still breaks out.
    expect(floorBreaksBox(b, [b.length - 1, 0, 0], true)).toBe(true);
    expect(floorBreaksBox(b, [b.length - 1, 1, b.thickness], true)).toBe(true);
    expect(floorBreaksBox(b, [b.length, 1, 0.3], true)).toBe(true);
    expect(floorBreaksBox(b, [b.length - 1, 1, 0.3], true)).toBe(false);
  });
  it('a through floor corner ON a thickness face (inset 0 on a frame miter, whose v is the thickness) still breaks out', () => {
    const b = frame();
    expect(slotPrism(b, through(b, 'max', { inset: 0 }))!.floor[0][2]).toBe(0);
    expect(faults(b, through(b, 'max', { inset: 0 }))).toContain('breaks-out');
  });
  it('SM-R3 intact: a STOPPED slot over the whole case-miter face (station 0, long U: its floor exactly ON the width faces) breaks out', () => {
    const [f] = boxParts(0.75);
    const t = through(f!, 'max');
    const { through: _t, ...rest } = t;
    const stopped: MiterSlot = { ...rest, stationFrom: 'min', station: 0, long: slotFace(f!, 'max')!.U };
    expect(slotPrism(f!, stopped)!.floor[0][1]).toBe(0);
    expect(faults(f!, stopped)).toContain('breaks-out');
  });
});

describe('a through slot — rectangular cut regions (§4a)', () => {
  it('a through slot across the rabbeted frame\'s rabbet has no fault (and the rabbet does take part of its mouth)', () => {
    for (const b of rabbetedFrameParts()) for (const end of ['min', 'max'] as const) {
      const s = through(b, end);
      expect(throughSlotPieces(b, s).length, `${b.id}.${end}`).toBeGreaterThan(1);
      expect(faults(b, s), `${b.id}.${end}`).toEqual([]);
    }
  });
  it('a STOPPED slot across the rabbet still meets it; on the plain frame the same slot does not', () => {
    const plain = frameParts();
    for (const b of rabbetedFrameParts()) for (const end of ['min', 'max'] as const) {
      const U = slotFace(b, end)!.U;
      const s: MiterSlot = { id: 'st', end, stationFrom: 'min', station: 0.2 * U, long: 0.6 * U, insetFrom: 'min', inset: (0.75 - THROUGH_KERF) / 2, short: THROUGH_KERF, depth: 0.25 };
      // The mouth runs over width 0.3..1.2 of 1.5: into the 3/8" rabbet at either edge.
      expect(faults(b, s), `${b.id}.${end}`).toContain('meets');
      expect(faults(plain.find((p) => p.id === b.id)!, s), `${b.id}.${end} plain`).toEqual([]);
    }
  });
  it('a region removing the whole mouth but leaving floor wood is meets', () => {
    const b = frame();
    const s = through(b, 'max');
    const mouth = boxOf(slotPrism(b, s)!.mouth);
    // A dado on the thickness min face, across the width, over the mouth's whole length run, deeper than the kerf's far wall.
    const notch: Cut = { id: 'n', face: 'thickness', from: 'min', across: 'width', offset: mouth.length[0], width: b.length - mouth.length[0], depth: s.inset + s.short + 0.05, stopMin: 0, stopMax: 0 };
    const cut = { ...b, cuts: [notch] };
    expect(throughSlotPieces(cut, s).length).toBeGreaterThan(0);
    expect(faults(cut, s)).toEqual(['meets']);
    // A shallower notch leaves a strip of mouth: no fault.
    expect(faults({ ...b, cuts: [{ ...notch, depth: s.inset + s.short / 2 }] }, s)).toEqual([]);
  });
  it('a region swallowing the whole prism (no pieces left) is meets', () => {
    const b = frame();
    const s = through(b, 'max');
    const box = prismBox(b, s);
    const notch: Cut = { id: 'n', face: 'thickness', from: 'min', across: 'width', offset: box.length[0] - 0.1, width: b.length, depth: s.inset + s.short + 0.05, stopMin: 0, stopMax: 0 };
    const cut = { ...b, cuts: [notch] };
    expect(throughSlotPieces(cut, s)).toEqual([]);
    expect(faults(cut, s)).toEqual(['meets']);
  });
});

/** fu 780: a plain curve through the thickness, a rectangular notch in from the width-min edge whose far side lies at length `at`
 *  and which reaches `w` across: at `at` = the feature box's near end it only TOUCHES the box (closed: meets). */
const notchTo = (at: number, w: number): CurveCut => ({ id: 'n', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [at - 1, 0],
  segments: [{ type: 'line', to: [at, 0] }, { type: 'line', to: [at, w] }, { type: 'line', to: [at - 1, w] }, { type: 'line', to: [at - 1, 0] }] });

describe('meets — a curve or profile TOUCHING the prism\'s box meets (closed, fu 780)', () => {
  it('a notch whose side lies on the box\'s near end meets; one a hair clear does not', () => {
    const b = frame();
    const box = prismBox(b);
    expect(faults({ ...b, curves: [notchTo(box.length[0], box.width[1])] })).toEqual(['meets']);
    expect(faults({ ...b, curves: [notchTo(box.length[0] - 1e-6, box.width[1])] })).toEqual([]);
  });
});
