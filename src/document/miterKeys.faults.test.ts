import { describe, expect, it } from 'vitest';
import { addedMiterKeyFaults, miterKeyFaults, miterKeyInStock } from './miterKeyFaults';
import { miterSlotFaults } from './miterSlotFaults';
import { keyEdge, keyPrism } from './miterKeys';
import { keptHalfSpace, miterCut, miterRatio, type MiterFields, type V3 } from './angleCuts';
import { dot } from './hulls';
import { createBoard } from './document';
import { keyFaultNote, keyFaultSentence } from './keyText';
import type { AngleCut, CurveCut, BandType, Board, Cut, Dovetail, HoleRow, MiterKey, MiterSlot, Mortise, ProfileCut, Region } from './types';

/**
 * Keyed miters Task 4 (spec §4): `miterKeyFaults`, THE kerf decider, CONSERVATIVE; faults in the order `size`, `no-miter`,
 * `off-face`, `breaks-out`, `meets`. Each kind fires on a minimal case and is absent on its neighbour. C11: no zero-skin rule,
 * plain containment at HOLE_EPS. C12: the slot decider sees kerfs, gated on their presence.
 */
const FRAME = { length: 20, width: 2.5, thickness: 0.75 };
const CASE = { length: 20, width: 10, thickness: 0.75 };
function mitered(dims: typeof FRAME, f: MiterFields, over: Partial<Board> = {}): Board {
  const b = createBoard({ name: 'Side', ...dims });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(f, b) }], ...over };
}
const FRAME_MITER: MiterFields = { end: 'max', across: 'width', longSide: 'min', ratio: 1 };
const CASE_MITER: MiterFields = { end: 'max', across: 'thickness', longSide: 'min', ratio: 1 };
/** A frame kerf mid-edge (the edge runs along thickness, at length 20, width 0), fault-free (asserted below). */
const KEY: MiterKey = { id: 'k1', end: 'max', line: 'thickness', from: 'min', at: 0.3125, kerf: 0.125, depth: 0.5 };
const frame = (over: Partial<Board> = {}) => mitered(FRAME, FRAME_MITER, over);
const faults = (b: Board, k: MiterKey = KEY, types?: readonly BandType[]) => miterKeyFaults(b, k, types);

const boxOf = (ps: readonly V3[]): Region => {
  const r = (i: number): [number, number] => [Math.min(...ps.map((p) => p[i]!)), Math.max(...ps.map((p) => p[i]!))];
  return { length: r(0), width: r(1), thickness: r(2) };
};
const prismBox = (b: Board, k: MiterKey = KEY) => { const p = keyPrism(b, k)!; return boxOf([...p.near, ...p.far]); };
const centre = (b: Board, k: MiterKey = KEY): V3 => {
  const p = keyPrism(b, k)!;
  const all = [...p.near, ...p.far];
  return [0, 1, 2].map((i) => all.reduce((a, q) => a + q[i]!, 0) / all.length) as V3;
};

describe('miterKeyFaults — the base cases are fault-free', () => {
  it('the frame kerf, a kerf at the min end, and a case kerf have no fault', () => {
    expect(faults(frame())).toEqual([]);
    expect(miterKeyInStock(frame(), KEY)).toBe(true);
    expect(faults(mitered(FRAME, { ...FRAME_MITER, end: 'min' }), { ...KEY, end: 'min' })).toEqual([]);
    expect(faults(mitered(CASE, CASE_MITER), { ...KEY, line: 'width', at: 4 })).toEqual([]);
  });
});

describe('size', () => {
  it('kerf NaN: size, and nothing after it (no prism to judge)', () => {
    expect(faults(frame(), { ...KEY, kerf: NaN })).toEqual(['size']);
    // A NaN prism never separates from a hull: without the stop a far bore would read as `meets`.
    const far: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 3, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 };
    expect(faults(frame({ holes: [far] }), { ...KEY, kerf: NaN })).toEqual(['size']);
    expect(faults(frame(), { ...KEY, at: Infinity })).toEqual(['size']);
    expect(faults(frame(), { ...KEY, depth: NaN })).toEqual(['size']);
  });
  it('a non-positive kerf or depth, a negative at; at 0 is not size', () => {
    expect(faults(frame(), { ...KEY, kerf: 0 })).toContain('size');
    expect(faults(frame(), { ...KEY, depth: 0 })).toContain('size');
    expect(faults(frame(), { ...KEY, depth: -0.1 })).toContain('size');
    expect(faults(frame(), { ...KEY, at: -0.1 })).toContain('size');
    expect(faults(frame(), { ...KEY, at: 0 })).toEqual([]);
  });
});

describe('no-miter', () => {
  it('the miter removed: no-miter and nothing after it', () => {
    expect(faults(frame({ angleCuts: [] }))).toEqual(['no-miter']);
    // Nothing after it: a band (which meets any kerf without band types) is not judged.
    expect(faults(frame({ angleCuts: [], bands: [{ side: { across: 'width', from: 'min' }, type: 't' }] }))).toEqual(['no-miter']);
  });
  it('`line` flipped (not its edge\'s dimension): no-miter; the miter at the other end only: no-miter', () => {
    expect(faults(frame(), { ...KEY, line: 'width' })).toEqual(['no-miter']);
    expect(faults(mitered(CASE, CASE_MITER), { ...KEY, line: 'thickness' })).toEqual(['no-miter']);
    expect(faults(mitered(FRAME, { ...FRAME_MITER, end: 'min' }))).toEqual(['no-miter']);
  });
});

describe('off-face', () => {
  it('the run past the edge (at + kerf > L), from either side; exactly L is tangent, and at 0 is tangent', () => {
    const L = keyEdge(frame(), 'max')!.L;
    expect(faults(frame(), { ...KEY, at: L - 0.1 })).toContain('off-face');
    expect(faults(frame(), { ...KEY, from: 'max', at: L - 0.1 })).toContain('off-face');
    expect(faults(frame(), { ...KEY, at: L - KEY.kerf })).toEqual([]);
    expect(faults(frame(), { ...KEY, from: 'max', at: L - KEY.kerf })).toEqual([]);
    expect(faults(frame(), { ...KEY, at: 0 })).toEqual([]);
    expect(faults(frame(), { ...KEY, from: 'max', at: 0 })).toEqual([]);
  });
  it('depth = R (the bottom reaches the face\'s far edge) is off the face; just under R is not off-face', () => {
    const c = mitered(CASE, CASE_MITER);
    const k: MiterKey = { ...KEY, line: 'width', at: 4 };
    const R = keyEdge(c, 'max')!.R;
    expect(faults(c, { ...k, depth: R })).toContain('off-face');
    expect(faults(c, { ...k, depth: R + 0.1 })).toContain('off-face');
    expect(faults(c, { ...k, depth: R - 0.01 })).not.toContain('off-face');
  });
  it('a miter-face vertex on another angle cut\'s removed side (a chamfer across the end, clipping Q); clear of it is not', () => {
    // On the thickness max face along length from the max end: it removes the wood above thickness 0.75 − 0.6·(1 − s/2.5)…
    const chamfer: AngleCut = { id: 'c', kind: 'chamfer', face: 'thickness', from: 'max', along: 'length', alongFrom: 'max', points: [[0, 0.5], [2, 0]] };
    const b = { ...frame(), angleCuts: [...frame().angleCuts, chamfer] };
    const high: MiterKey = { ...KEY, from: 'max', at: 0 };
    expect(faults(b, high)).toContain('off-face');
    expect(faults(frame(), high)).toEqual([]);
    expect(faults(b, { ...KEY, at: 0 })).not.toContain('off-face');
  });
});

describe('breaks-out (C11: plain containment, no zero-skin rule)', () => {
  it('a chamfer along the corner\'s edge may take the corner (P); one that reaches the kerf\'s bottom breaks out (fu 1207 (a))', () => {
    // Along thickness at the corner (length 20, width 0): it takes `leg` off the outside face and `leg` off the end.
    const chamfer = (leg: number): AngleCut => ({ id: 'c', kind: 'chamfer', face: 'width', from: 'min', along: 'length', alongFrom: 'max', points: [[0, leg], [leg, 0]] });
    const b = (leg: number) => ({ ...frame(), angleCuts: [...frame().angleCuts, chamfer(leg)] });
    const bottom = KEY.depth * Math.SQRT2; // on the outside face, the miter 45°
    expect(faults(b(0.1))).toEqual([]);
    expect(faults(b(bottom - 0.01))).toEqual([]);
    expect(faults(b(bottom + 0.01))).toContain('breaks-out');
  });
  it('a 45° kerf whose outside vertex runs past a short part\'s far end breaks out; a shallower one does not', () => {
    // A case miter on 3/4" stock, the part 0.5 long: S is depth / cos 45° back along the length.
    const c = mitered({ length: 0.5, width: 4, thickness: 0.75 }, CASE_MITER);
    const k: MiterKey = { ...KEY, line: 'width', at: 1 };
    const deep = faults(c, { ...k, depth: 0.5 });
    expect(deep).toContain('breaks-out');
    expect(deep).not.toContain('no-miter');
    expect(deep).not.toContain('off-face');
    expect(faults(c, { ...k, depth: 0.3 })).toEqual([]);
  });
  it('C11: planner-style kerfs (grid at, 1/8" kerf, 1/16" depths) at end max are fault-free, the own miter judged at HOLE_EPS', () => {
    // Every kerf vertex ON the miter face lies on it only to rounding; a strict plane test would fault the planner's output.
    let found = 0;
    for (const [dims, f, line] of [[FRAME, FRAME_MITER, 'thickness'], [CASE, CASE_MITER, 'width']] as const) {
      for (const longSide of ['min', 'max'] as const) for (const ratio of [1, miterRatio(30)]) {
        const b = mitered(dims, { ...f, longSide, ratio });
        const own = keptHalfSpace(b, b.angleCuts[0]!)!;
        const g = keyEdge(b, 'max')!;
        for (let a = 0; a * 0.0625 + 0.125 <= g.L && a < 12; a += 1) for (let d = 1; d * 0.0625 < g.R - 0.125 && d <= 12; d += 1) {
          const k: MiterKey = { id: 'k', end: 'max', line, from: 'min', at: a * 0.0625, kerf: 0.125, depth: d * 0.0625 };
          const p = keyPrism(b, k)!;
          const least = Math.min(...[...p.near, ...p.far].map((q) => dot(own.n, q) + own.d));
          expect(faults(b, k), `${line} ${longSide} ${ratio} at ${k.at} depth ${k.depth}`).toEqual([]);
          if (least < 0) {
            // The case is real: a vertex is UNDER the miter by rounding only.
            expect(least).toBeGreaterThan(-1e-12);
            found += 1;
          }
        }
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('meets — one case each (touching counts)', () => {
  it('a bore through the kerf; the bore elsewhere does not meet', () => {
    const b = frame();
    const [cx, cy] = centre(b);
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.1, depth: 'through', along: 'length', alongFrom: 'min', station: cx, count: 1, pitch: 0, acrossFrom: 'min', inset: cy };
    expect(faults({ ...b, holes: [row] })).toEqual(['meets']);
    expect(faults({ ...b, holes: [{ ...row, station: 5 }] })).toEqual([]);
  });
  it('a mortise', () => {
    const b = frame();
    const [cx] = centre(b);
    const m: Mortise = { id: 'mo', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: cx - 0.25, acrossFrom: 'min', inset: 0.05, long: 0.5, short: 0.2, depth: 0.6 };
    expect(faults({ ...b, mortises: [m] })).toEqual(['meets']);
    expect(faults({ ...b, mortises: [{ ...m, station: 5 }] })).toEqual([]);
  });
  it('a miter slot on the same miter: one whose side touches the kerf\'s bottom meets; one a little past it does not', () => {
    // The kerf takes u ∈ [0, depth] of the face from the long point; the slot's walls are square to the face, as the bottom is.
    const slot: MiterSlot = { id: 's', end: 'max', stationFrom: 'min', station: KEY.depth, long: 0.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.25 };
    expect(miterSlotFaults(frame(), slot)).toEqual([]);
    expect(faults(frame({ miterSlots: [slot] }))).toEqual(['meets']);
    expect(faults(frame({ miterSlots: [{ ...slot, station: 0.6 }] }))).toEqual([]);
  });
  it('another kerf: overlapping meets, abutting TOUCHES and meets, a little apart does not; its own id is not another', () => {
    const b = frame();
    const other = (at: number): MiterKey => ({ ...KEY, id: 'k2', at });
    expect(faults({ ...b, miterKeys: [KEY, other(0.4)] })).toEqual(['meets']);
    expect(faults({ ...b, miterKeys: [KEY, other(0.4375)] })).toEqual(['meets']);
    expect(faults({ ...b, miterKeys: [KEY, other(0.55)] })).toEqual([]);
    expect(faults({ ...b, miterKeys: [KEY] })).toEqual([]);
  });
  it('a rectangular cut; one whose region ends exactly at the kerf\'s box TOUCHES and meets', () => {
    const b = frame();
    const box = prismBox(b);
    const dado: Cut = { id: 'd', face: 'thickness', from: 'max', across: 'width', offset: box.length[0] - 0.5, width: 0.5, depth: 0.5, stopMin: 0, stopMax: 0 };
    expect(faults({ ...b, cuts: [{ ...dado, offset: box.length[0] }] })).toEqual(['meets']);
    expect(faults({ ...b, cuts: [dado] })).toEqual(['meets']);
    expect(faults({ ...b, cuts: [{ ...dado, offset: box.length[0] - 0.51 }] })).toEqual([]);
  });
  it('a finger zone (its notches miss the kerf; the zone does not)', () => {
    const b = frame();
    // Five 0.5 fingers over the width, notched at k = 2, 4 ([0.5, 1], [1.5, 2]); the kerf's box lies in width [0, 0.36].
    expect(prismBox(b).width[1]).toBeLessThan(0.5);
    const notch = (offset: number): Cut => ({ id: `n${offset}`, face: 'length', from: 'max', across: 'thickness', offset, width: 0.5, depth: 1.5, stopMin: 0, stopMax: 0 });
    expect(faults({ ...b, cuts: [notch(0.5), notch(1.5)] })).toEqual(['meets']);
    // One notch is not a finger set: the cut regions alone miss the kerf.
    expect(faults({ ...b, cuts: [notch(1.5)] })).toEqual([]);
  });
  it('a dovetail zone', () => {
    const d: Dovetail = { id: 'dv', dim: 'length', end: 'max', role: 'tails', count: 3, slope: 1 / 8, pin: 0.25, depth: 1.5 };
    expect(faults(frame({ dovetails: [d] }))).toEqual(['meets']);
    expect(faults(frame({ dovetails: [{ ...d, end: 'min' }] }))).toEqual([]);
  });
  it('a round tenon zone', () => {
    expect(faults(frame({ tenons: [{ id: 't', end: 'max', diameter: 0.5, length: 1.5 }] }))).toEqual(['meets']);
    expect(faults(frame({ tenons: [{ id: 't', end: 'min', diameter: 0.5, length: 1.5 }] }))).toEqual([]);
  });
  it('a profile (a cove on the outside face\'s long edge reaching the kerf); the same cove on the other edge does not', () => {
    const b = frame();
    const box = prismBox(b);
    const cove = (from: 'min' | 'max'): ProfileCut => {
      const side = { across: 'width' as const, from };
      return { id: 'p', face: 'max', kind: 'cove', size: 0.5, fillet: 0, facing: 'face',
        run: { start: { side, from: 'min', at: box.length[0] - 1 }, end: { side, from: 'min', at: box.length[1] - 0.75 } } };
    };
    expect(faults({ ...b, profiles: [cove('min')] })).toEqual(['meets']);
    expect(faults({ ...b, profiles: [cove('max')] })).toEqual([]);
  });
  it('a band: without band types any band meets (conservative); with them, a far thin tape does not and a strip reaching the box does', () => {
    const b = frame({ bands: [{ side: { across: 'width', from: 'max' }, type: 't' }] });
    expect(faults(b)).toEqual(['meets']);
    const tape: BandType = { id: 't', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0, tapeWidth: 1, pricePerFoot: null };
    expect(faults(b, KEY, [tape])).toEqual([]);
    const box = prismBox(b);
    expect(faults(b, KEY, [{ ...tape, thickness: FRAME.width - box.width[1] }])).toEqual(['meets']);
    // An unknown band type meets; a band on the kerf's own end meets.
    expect(faults(b, KEY, [{ ...tape, id: 'other' }])).toEqual(['meets']);
    expect(faults(frame({ bands: [{ side: { across: 'length', from: 'max' }, type: 't' }] }), KEY, [tape])).toEqual(['meets']);
  });
});

describe('C12: the slot decider sees kerfs, gated on their presence', () => {
  const slot: MiterSlot = { id: 's', end: 'max', stationFrom: 'min', station: KEY.depth, long: 0.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.25 };
  it('a slot whose prism meets a kerf faults meets; the same slot on the key-free part is clean; clear of the kerf it is clean', () => {
    expect(miterSlotFaults(frame({ miterKeys: [KEY] }), slot)).toEqual(['meets']);
    expect(miterSlotFaults(frame(), slot)).toEqual([]);
    expect(miterSlotFaults(frame({ miterKeys: [KEY] }), { ...slot, station: 0.6 })).toEqual([]);
  });
  it('a kerf with a non-finite number adds no term (no NaN hull meeting everything)', () => {
    expect(miterSlotFaults(frame({ miterKeys: [{ ...KEY, kerf: NaN }] }), { ...slot, station: 2 })).toEqual([]);
  });
});

describe('addedMiterKeyFaults — the edit rule (what an edit ADDS)', () => {
  it('a fault the edit adds is named with its kerf; a fault already there is not added; key-free reads null', () => {
    const b = frame({ miterKeys: [KEY] });
    const [cx, cy] = centre(b);
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.1, depth: 'through', along: 'length', alongFrom: 'min', station: cx, count: 1, pitch: 0, acrossFrom: 'min', inset: cy };
    const holed = { ...b, holes: [row] };
    expect(addedMiterKeyFaults(b, holed)).toEqual({ id: 'k1', fault: 'meets' });
    expect(addedMiterKeyFaults(holed, { ...holed, holes: [row, { ...row, id: 'h2', station: cx + 0.01 }] })).toBeNull();
    expect(addedMiterKeyFaults(frame(), frame())).toBeNull();
    // A kerf absent from `before` has every fault added.
    expect(addedMiterKeyFaults(frame(), holed)).toEqual({ id: 'k1', fault: 'meets' });
  });
});

describe('miterKeyInStock', () => {
  it('false on off-face, breaks-out or no-miter; true on a kerf that only meets', () => {
    expect(miterKeyInStock(frame(), { ...KEY, at: 0.7 })).toBe(false);
    expect(miterKeyInStock(frame({ angleCuts: [] }), KEY)).toBe(false);
    expect(miterKeyInStock(frame({ bands: [{ side: { across: 'width', from: 'min' }, type: 't' }] }), KEY)).toBe(true);
  });
});

describe('the words (keyText.ts)', () => {
  it('keyFaultSentence names the part for every kind; keyFaultNote names the kerf\'s end, and its place when its end has more', () => {
    for (const f of ['size', 'no-miter', 'off-face', 'breaks-out', 'meets'] as const) expect(keyFaultSentence('Side', f)).toContain("Side's key kerf");
    const b = frame({ miterKeys: [KEY] });
    expect(keyFaultNote('Side', b, KEY, 'meets')).toBe("Side's key kerf in the miter at the length max end runs into another cut, hole or joint.");
    const two = frame({ miterKeys: [KEY, { ...KEY, id: 'k2', at: 0.55 }] });
    expect(keyFaultNote('Side', two, { ...KEY, id: 'k2' }, 'off-face')).toBe("Side's key kerf 2 of 2 in the miter at the length max end runs off its miter face.");
  });
});

/** fu 780: a plain curve through the thickness, a rectangular notch in from the width-min edge whose far side lies at length `at`
 *  and which reaches `w` across: at `at` = the feature box's near end it only TOUCHES the box (closed: meets). */
const notchTo = (at: number, w: number): CurveCut => ({ id: 'n', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [at - 1, 0],
  segments: [{ type: 'line', to: [at, 0] }, { type: 'line', to: [at, w] }, { type: 'line', to: [at - 1, w] }, { type: 'line', to: [at - 1, 0] }] });

describe('meets — a curve or profile TOUCHING the kerf\'s box meets (closed, fu 780)', () => {
  it('a notch whose side lies on the box\'s near end meets; one a hair clear does not', () => {
    const b = frame();
    const box = prismBox(b);
    expect(faults({ ...b, curves: [notchTo(box.length[0], box.width[1])] })).toEqual(['meets']);
    expect(faults({ ...b, curves: [notchTo(box.length[0] - 1e-6, box.width[1])] })).toEqual([]);
  });
});
