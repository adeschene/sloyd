import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Board, FlatDocument, Mortise, SloydDocument } from './types';
import { createBoard, createDocument } from './document';
import { flatDocument } from './tree';
import { TOUCH } from './checkTolerances';
import { mortiseFaults, mortiseFrame } from './mortises';
import { mortiseJoints } from './mortiseJoints';
import { toWorld } from './snapPoints';
import { addTenonApron, linkedTableDocument } from './apronTenonsFixture';
import { doorFrame, rawPair, withBoardPatch, withMortisePatch } from './looseTenonFixtures';
import { hasLooseCandidates, looseTenonJoints, looseTenonOf } from './looseTenons';

// The gate's spy (the `slotJointKeys.test.ts` precedent): `mortiseFaults` counted, behaviour unchanged.
const counted = vi.hoisted(() => ({ mortiseFaults: 0 }));
vi.mock('./mortises', async (importOriginal) => {
  const real = await importOriginal<typeof import('./mortises')>();
  return { ...real, mortiseFaults: (...a: Parameters<typeof real.mortiseFaults>) => { counted.mortiseFaults += 1; return real.mortiseFaults(...a); } };
});
beforeEach(() => { counted.mortiseFaults = 0; });

const RAW = [{ a: 0, b: 1, pairs: [{ ma: 'rb-0', mb: 'sl-b' }] }];
const mortiseOf = (flat: FlatDocument, i: number, id: string): Mortise => flat.boards[i]!.mortises!.find((m) => m.id === id)!;
/** Every mortise of `flat` fault-free (each "→ []" below must be decided by the condition under test, not the candidate filter). */
const allSound = (flat: FlatDocument) => flat.boards.every((b) => (b.mortises ?? []).every((m) => mortiseFaults(b, m, flat.bandTypes).length === 0));
const worldMouth = (b: Board, m: Mortise) =>
  mortiseFrame(b, m).mouth.map((p) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! }));

describe('the fixtures', () => {
  it('rawPair: the two mouths coincide in the world (as sets) and every mortise is sound', () => {
    const f = rawPair();
    expect(allSound(f)).toBe(true);
    const x = worldMouth(f.boards[0]!, mortiseOf(f, 0, 'rb-0'));
    const y = worldMouth(f.boards[1]!, mortiseOf(f, 1, 'sl-b'));
    for (const p of x) expect(y.some((q) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!) < 1e-12)).toBe(true);
    // On the left stile's edge, x = 2 1/2", the section 2" up the rail's width and 1/4" across the thickness.
    expect(x.every((p) => p[0] === 2.5)).toBe(true);
  });
  it('doorFrame: four pairs, every mortise sound, imperial and metric', () => {
    expect(allSound(doorFrame())).toBe(true);
    expect(allSound(doorFrame({ display: 'metric-mm', precision: 16 }))).toBe(true);
  });
});

describe('looseTenonJoints: THE recogniser (spec §6)', () => {
  it('rawPair: one joint, one pair, a < b, ids as written', () => {
    expect(looseTenonJoints(rawPair())).toEqual(RAW);
  });

  it('the door frame: four joints in world order, stored order within a part', () => {
    expect(looseTenonJoints(doorFrame())).toEqual([
      { a: 0, b: 2, pairs: [{ ma: 'sl-b', mb: 'rb-0' }] },
      { a: 0, b: 3, pairs: [{ ma: 'sl-t', mb: 'rt-0' }] },
      { a: 1, b: 2, pairs: [{ ma: 'sr-b', mb: 'rb-1' }] },
      { a: 1, b: 3, pairs: [{ ma: 'sr-t', mb: 'rt-1' }] },
    ]);
    expect(looseTenonJoints(doorFrame({ display: 'metric-mm', precision: 16 }))).toHaveLength(4);
  });

  it('the turned pairing: the stile\'s mortise stored long ↔ short, along turned to the thickness, still pairs', () => {
    const m = mortiseOf(rawPair(), 1, 'sl-b');
    const turned = withMortisePatch(rawPair(), 1, 'sl-b', { along: 'thickness', station: m.inset, inset: m.station, long: m.short, short: m.long });
    expect(allSound(turned)).toBe(true);
    // The same world rectangle: the mouths still coincide as sets.
    const x = worldMouth(turned.boards[0]!, mortiseOf(turned, 0, 'rb-0'));
    const y = worldMouth(turned.boards[1]!, mortiseOf(turned, 1, 'sl-b'));
    for (const p of x) expect(y.some((q) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!) < 1e-12)).toBe(true);
    expect(looseTenonJoints(turned)).toEqual(RAW);
  });

  it('condition 2: `long` off by 1e-6 is no pair (sizes equal to 1e-9), though the mouths still cover within TOUCH', () => {
    const off = withMortisePatch(rawPair(), 1, 'sl-b', { long: 2 + 1e-6 });
    expect(allSound(off)).toBe(true);
    expect(looseTenonJoints(off)).toEqual([]);
  });

  it('condition 3: mouths offset along the run by TOUCH + 1e-6 → none; by TOUCH / 2 → paired', () => {
    const at = (d: number) => withMortisePatch(rawPair(), 1, 'sl-b', { station: mortiseOf(rawPair(), 1, 'sl-b').station + d });
    expect(allSound(at(TOUCH + 1e-6))).toBe(true);
    expect(looseTenonJoints(at(TOUCH + 1e-6))).toEqual([]);
    expect(looseTenonJoints(at(TOUCH / 2))).toEqual(RAW);
  });

  it('condition 1: axes parallel the SAME way → none', () => {
    // The brief's case: the stile's mortise moved to its far edge (x = 0); its mouth leaves the rail's too.
    const far = withMortisePatch(rawPair(), 1, 'sl-b', { from: 'min' });
    expect(allSound(far)).toBe(true);
    expect(looseTenonJoints(far)).toEqual([]);
    // The case only condition 1 decides: the stile slid over the rail (x 2 1/2 .. 5) so its far-edge mortise's mouth sits ON the
    // rail's (x = 2 1/2), both axes running +x into the stile and into the rail alike.
    const same = withBoardPatch(far, 1, { position: [2.5, 0, 0] });
    expect(allSound(same)).toBe(true);
    const x = worldMouth(same.boards[0]!, mortiseOf(same, 0, 'rb-0'));
    const y = worldMouth(same.boards[1]!, mortiseOf(same, 1, 'sl-b'));
    for (const p of x) expect(y.some((q) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!) < 1e-12)).toBe(true);
    expect(looseTenonJoints(same)).toEqual([]);
  });

  it('condition 4: a depth of only the clearance (1/16") is no half; a hair more is', () => {
    const shallow = withMortisePatch(rawPair(), 1, 'sl-b', { depth: 1 / 16 });
    expect(allSound(shallow)).toBe(true);
    expect(looseTenonJoints(shallow)).toEqual([]);
    expect(looseTenonJoints(withMortisePatch(rawPair(), 0, 'rb-0', { depth: 1 / 16 }))).toEqual([]);
    expect(looseTenonJoints(withMortisePatch(rawPair(), 1, 'sl-b', { depth: 1 / 16 + 1e-6 }))).toEqual(RAW);
  });

  it('a through mortise, a stepped one and a faulted one are never a half', () => {
    const through = withMortisePatch(rawPair(), 1, 'sl-b', { depth: undefined, through: true });
    expect(allSound(through)).toBe(true);
    expect(looseTenonJoints(through)).toEqual([]);
    const stepped = withMortisePatch(rawPair(), 1, 'sl-b', { haunchSide: 'max', haunchLong: 0.25, haunchDepth: 0.5 });
    expect(allSound(stepped)).toBe(true);
    expect(looseTenonJoints(stepped)).toEqual([]);
    // depth past the stile's 2 1/2" width: breaks out.
    const faulted = withMortisePatch(rawPair(), 1, 'sl-b', { depth: 3 });
    const f = faulted.boards[1]!;
    expect(mortiseFaults(f, mortiseOf(faulted, 1, 'sl-b'))).not.toEqual([]);
    expect(looseTenonJoints(faulted)).toEqual([]);
    // The same on the rail's side.
    expect(looseTenonJoints(withMortisePatch(rawPair(), 0, 'rb-0', { depth: undefined, through: true }))).toEqual([]);
  });

  it('conditions 1 and 2 at 1e-9: a twist or a tilt of 1e-6 (mouths still within TOUCH) is no pair', () => {
    const twisted = withMortisePatch(rawPair(), 1, 'sl-b', { twist: 1e-6 });
    expect(allSound(twisted)).toBe(true);
    expect(looseTenonJoints(twisted)).toEqual([]);
    const tilted = withMortisePatch(rawPair(), 1, 'sl-b', { tiltAlong: 1e-6 });
    expect(allSound(tilted)).toBe(true);
    expect(looseTenonJoints(tilted)).toEqual([]);
  });

  it('past the gate (the door frame\'s other pairs stand): a through, a stepped or a faulted stile mortise drops only its pair', () => {
    const rest = looseTenonJoints(doorFrame()).slice(1);
    for (const patch of [
      { depth: undefined, through: true as const },
      { haunchSide: 'max' as const, haunchLong: 0.25, haunchDepth: 0.5 },
      { depth: 3 },
    ]) {
      const f = withMortisePatch(doorFrame(), 0, 'sl-b', patch);
      expect(hasLooseCandidates(f)).toBe(true);
      expect(looseTenonJoints(f)).toEqual(rest);
    }
  });

  it('each mortise is used once: three coincident mouths make ONE pair, the first in world order', () => {
    const f = rawPair();
    const twin = { ...f.boards[0]!, id: 'rail-2', name: 'Rail twin' };
    // [rail, twin, stile]: rail ↔ twin face the same way (condition 1); rail ↔ stile pairs first; the twin finds the stile taken.
    expect(looseTenonJoints({ ...f, boards: [f.boards[0]!, twin, f.boards[1]!] })).toEqual([{ a: 0, b: 2, pairs: [{ ma: 'rb-0', mb: 'sl-b' }] }]);
    // [stile, rail, twin]: the stile scans the rail first.
    expect(looseTenonJoints({ ...f, boards: [f.boards[1]!, f.boards[0]!, twin] })).toEqual([{ a: 0, b: 1, pairs: [{ ma: 'sl-b', mb: 'rb-0' }] }]);
  });

  it('a plain and a mirrored instance of the door frame: every pair found in both (keys per part, never by id alone)', () => {
    const d = doorFrame();
    const doc: SloydDocument = {
      ...createDocument('Doors'),
      definitions: [{ id: 'd', boards: d.boards, instances: [], hardware: [] }],
      instances: [
        { id: 'i1', name: 'Door', definition: 'd', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Door (1)', definition: 'd', position: [30, 0, 0], rotation: 0, mirrored: true },
      ],
    };
    const flat = flatDocument(doc);
    expect(flat.boards).toHaveLength(8);
    const joints = looseTenonJoints(flat);
    const four = [[0, 2, 'sl-b', 'rb-0'], [0, 3, 'sl-t', 'rt-0'], [1, 2, 'sr-b', 'rb-1'], [1, 3, 'sr-t', 'rt-1']] as const;
    expect(joints).toEqual([0, 4].flatMap((o) => four.map(([a, b, ma, mb]) => ({ a: a + o, b: b + o, pairs: [{ ma, mb }] }))));
    // The mirrored copy alone, too.
    const mirrored = flatDocument({ ...doc, instances: [doc.instances[1]!] });
    expect(looseTenonJoints(mirrored)).toHaveLength(4);
  });
});

describe('C4: a mortise seating a cut rect tenon is never a loose half', () => {
  /** The plain table's front apron, tenoned, plus a block whose end mortise faces the front-left leg's seated mortise exactly. */
  function seatedPlusFacing(): { flat: FlatDocument; before: FlatDocument; leg: number; seated: string } {
    const before = flatDocument(addTenonApron(linkedTableDocument(false), 'Front left', 'Front right'));
    const joints = mortiseJoints(before);
    expect(joints.length).toBeGreaterThan(0);
    const j = joints[0]!;
    const leg = before.boards[j.mortisePart]!;
    const m = leg.mortises!.find((x) => x.id === j.mortise)!;
    const fr = mortiseFrame(leg, m);
    const w = (p: readonly number[]) => toWorld(leg, { length: p[0]!, width: p[1]!, thickness: p[2]! });
    const c = w(fr.centre);
    const ax = w([fr.centre[0] + fr.axis[0], fr.centre[1] + fr.axis[1], fr.centre[2] + fr.axis[2]]).map((v, k) => v - c[k]!);
    const lg = w([fr.centre[0] + fr.long[0], fr.centre[1] + fr.long[1], fr.centre[2] + fr.long[2]]).map((v, k) => v - c[k]!);
    // A flat block (length → x, thickness → y, width → z), 2 long, 3 × 3, on the far side of the leg's face along x.
    expect(Math.abs(ax[0]!)).toBeCloseTo(1, 12);
    const from: Mortise['from'] = ax[0]! < 0 ? 'min' : 'max'; // the leg's axis runs -x: the block lies at +x, entered at its min end
    const along: Mortise['along'] = Math.abs(lg[1]!) > 0.5 ? 'thickness' : 'width';
    const block: Board = createBoard({
      id: 'block', name: 'Block', length: 2, width: 3, thickness: 3,
      position: [from === 'min' ? c[0]! : c[0]! - 2, c[1]! - 1.5, c[2]! - 1.5],
      mortises: [{ id: 'bm', face: 'length', from, along, alongFrom: 'min', station: 1.5, acrossFrom: 'min', inset: 1.5, long: m.long, short: m.short, depth: 0.5 }],
    });
    const flat = { ...before, boards: [...before.boards, block] };
    expect(mortiseFaults(block, block.mortises![0]!)).toEqual([]);
    return { flat, before, leg: j.mortisePart, seated: m.id };
  }

  it('the seated mortise is not paired with the facing empty one; mortiseJoints unchanged', () => {
    const { flat, before } = seatedPlusFacing();
    expect(mortiseJoints(flat)).toEqual(mortiseJoints(before));
    expect(looseTenonJoints(flat)).toEqual([]);
  });

  it('control: with the apron\'s tenons gone, the same two mortises DO pair (the block is a true facing half)', () => {
    const { flat, leg, seated } = seatedPlusFacing();
    const bare = { ...flat, boards: flat.boards.map((b) => (b.rectTenons ? (({ rectTenons: _r, ...rest }) => rest as Board)(b) : b)) };
    expect(mortiseJoints(bare)).toEqual([]);
    expect(looseTenonJoints(bare)).toEqual([{ a: leg, b: bare.boards.length - 1, pairs: [{ ma: seated, mb: 'bm' }] }]);
  });
});

describe('the gate (G5)', () => {
  it('mortises on only ONE part (two of them): [] and mortiseFaults never called', () => {
    const f = rawPair();
    const stile = f.boards[1]!;
    const lone: FlatDocument = { ...f, boards: [{ ...f.boards[0]!, mortises: undefined }, { ...stile, mortises: [stile.mortises![0]!, { ...stile.mortises![0]!, id: 'sl-x', station: 20 }] }] };
    delete (lone.boards[0] as { mortises?: unknown }).mortises;
    counted.mortiseFaults = 0;
    expect(hasLooseCandidates(lone)).toBe(false);
    expect(looseTenonJoints(lone)).toEqual([]);
    expect(counted.mortiseFaults).toBe(0);
  });

  it('control: on rawPair the spy counts (so the zero above is real)', () => {
    counted.mortiseFaults = 0;
    expect(looseTenonJoints(rawPair())).toEqual(RAW);
    expect(counted.mortiseFaults).toBeGreaterThan(0);
  });

  it('hasLooseCandidates: two different parts each with a blind, step-free mortise', () => {
    expect(hasLooseCandidates(rawPair())).toBe(true);
    expect(hasLooseCandidates(doorFrame())).toBe(true);
    expect(hasLooseCandidates(withMortisePatch(rawPair(), 1, 'sl-b', { depth: undefined, through: true }))).toBe(false);
    expect(hasLooseCandidates(withMortisePatch(rawPair(), 0, 'rb-0', { haunchSide: 'max', haunchLong: 0.25, haunchDepth: 0.5 }))).toBe(false);
    expect(hasLooseCandidates({ ...createDocument(), boards: [createBoard(), createBoard()] })).toBe(false);
  });
});

describe('looseTenonOf: the derived tenon (spec §5), unrounded', () => {
  it('rawPair with depths 1 1/16 and 1 1/16: 1/4 × 2 × 2, the rail\'s material (part A)', () => {
    const f = rawPair();
    expect(f.boards[0]!.material).toBe('oak');
    expect(f.boards[1]!.material).not.toBe('oak');
    expect(looseTenonOf(f, looseTenonJoints(f)[0]!, 0)).toEqual({ thickness: 0.25, width: 2, length: 2, material: 'oak', picked: false, round: false });
  });

  it('part A\'s mortise stored TURNED (long ↔ short): thickness is still the smaller size, width the larger (Ruling 4)', () => {
    const m = mortiseOf(doorFrame(), 0, 'sl-b');
    const f = withMortisePatch(doorFrame(), 0, 'sl-b', { along: 'thickness', station: m.inset, inset: m.station, long: m.short, short: m.long });
    expect(allSound(f)).toBe(true);
    const j = looseTenonJoints(f)[0]!;
    expect(j).toEqual({ a: 0, b: 2, pairs: [{ ma: 'sl-b', mb: 'rb-0' }] });
    expect(mortiseOf(f, 0, 'sl-b').long).toBe(0.25);
    expect(looseTenonOf(f, j, 0)).toEqual({ thickness: 0.25, width: 2, length: 2, material: 'pine', picked: false, round: false });
  });

  it('unequal depths: L = da + db − 2c, unrounded', () => {
    const f = withMortisePatch(rawPair(), 1, 'sl-b', { depth: 1.1 });
    const t = looseTenonOf(f, looseTenonJoints(f)[0]!, 0);
    expect(t.length).toBe(1.0625 + 1.1 - 2 / 16);
  });

  it('metric: c = 2 mm', () => {
    const f = doorFrame({ display: 'metric-mm', precision: 16 });
    const t = looseTenonOf(f, looseTenonJoints(f)[0]!, 0);
    expect(t.length * 25.4).toBeCloseTo(2 * 27 - 4, 9);
    expect(t.thickness * 25.4).toBeCloseTo(6, 9);
    expect(t.width * 25.4).toBeCloseTo(50, 9);
  });
});
