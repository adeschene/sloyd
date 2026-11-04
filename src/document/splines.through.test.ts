import { describe, expect, it } from 'vitest';
import { checkDesign } from './designCheck';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, CutFrom, Definition, MiterSlot, SloydDocument } from './document';
import { miterCut, miterRatio, type V3 } from './angleCuts';
import { slotFace, slotPrism } from './miterSlots';
import { miterSlotFaults, throughSlotPieces } from './miterSlotFaults';
import { TOUCH } from './checkTolerances';
import { endFacing } from './geometry';
import { flatDocument } from './tree';
import { mirroredCopy } from './treeOps';
import { boxParts, frameParts, rabbetedFrameParts, rail, scarf, stile } from './splineFixtures';
import { splineFills, splineJoints, splineOf, throughSplineHalves, throughSplineSpan } from './splines';

/*
 * Through splines Task 6 (spec §5, §5.1, §5.2, §6a; C9, C10, C13, C16): the joint's condition 0, the through blank (the
 * own-frame union, rounded UP), the spline material, the drawn halves and the per-part fills. Through slots are placed BY HAND
 * (the planner writes them in Task 7): one per mitered end, the kerf centred, 3/8 deep.
 */

const DEPTH = 0.375;
const KERF = 0.125;
const lim = { width: null, depth: null, height: null, maxParts: 20 };
const reports = (doc: SloydDocument) => checkDesign(flatDocument(doc), lim).map((v) => `${v.kind}:${v.parts.join(',')}`);
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Through'), boards, ...over });
const flatOf = (boards: Board[]) => flatDocument(docOf(boards));

function through(b: Board, end: CutFrom, over: Partial<MiterSlot> = {}): MiterSlot {
  const f = slotFace(b, end)!;
  return { id: `t${end}`, end, through: true, insetFrom: 'min', inset: (f.V - KERF) / 2, short: KERF, depth: DEPTH, ...over };
}
/** Every mitered end of every part gets a through slot (the part's ends with a usable miter only). */
const slotted = (parts: Board[], over: Partial<MiterSlot> = {}): Board[] => parts.map((b) => {
  const ends = (['min', 'max'] as const).filter((e) => slotFace(b, e));
  return { ...b, miterSlots: ends.map((e) => through(b, e, over)) };
});
const allClean = (parts: Board[]) => {
  for (const b of parts) for (const s of b.miterSlots ?? []) expect(miterSlotFaults(b, s), `${b.id}.${s.id}`).toEqual([]);
};
const ceil16 = (x: number) => Math.ceil(x * 16) / 16;

describe('condition 0: both slots through, or neither (spec §5)', () => {
  // The box (case miters: no shear) so a STOPPED slot can share a through slot's mouth to within TOUCH and still be fault-free:
  // station ε, long U − 2ε (ε = TOUCH/2), its floor clear of the width faces. Front f's min end meets the left side l.
  const box = () => slotted(boxParts(0.75));
  const eps = TOUCH / 2;
  const stoppedOnFront = (parts: Board[]): Board[] => parts.map((b) => {
    if (b.id !== 'f') return b;
    const U = slotFace(b, 'min')!.U;
    const t = b.miterSlots!.find((s) => s.end === 'min')!;
    const { through: _t, ...rest } = t;
    const stopped: MiterSlot = { ...rest, stationFrom: 'min', station: eps, long: U - 2 * eps };
    return { ...b, miterSlots: [stopped, ...b.miterSlots!.filter((s) => s.end !== 'min')] };
  });
  const frontLeft = (flat: ReturnType<typeof flatOf>) => splineJoints(flat).filter((j) =>
    [flat.boards[j.a]!.id, flat.boards[j.b]!.id].sort().join() === 'f,l');

  it('a through and a stopped slot with mouths equal to TOUCH are no joint; both fault-free (so condition 1 is not why)', () => {
    const parts = stoppedOnFront(box());
    allClean(parts);
    expect(frontLeft(flatOf(parts))).toEqual([]);
    // The other three corners stay through joints.
    expect(splineJoints(flatOf(parts))).toHaveLength(3);
  });

  it('two through slots there are a joint (the fixture is not what keeps it apart)', () => {
    const parts = box();
    allClean(parts);
    expect(frontLeft(flatOf(parts))).toHaveLength(1);
    expect(splineJoints(flatOf(parts))).toHaveLength(4);
  });
});

describe('splineOf, a through pair: the blank (spec §5.1, C9, C10)', () => {
  const joint0 = (parts: Board[]) => {
    const flat = flatOf(parts);
    const js = splineJoints(flat);
    return { flat, js };
  };

  it('the box (case miters): long is the part\'s width exactly, width 3/8 + 3/8, the kerf, through', () => {
    const parts = slotted(boxParts(0.75));
    allClean(parts);
    const { flat, js } = joint0(parts);
    expect(js).toHaveLength(4);
    for (const j of js) {
      for (let k = 0; k < j.pairs.length; k += 1) expect(splineOf(flat, j, k)).toEqual({ long: 4, width: 0.75, short: 0.125, material: 'pine', through: true });
    }
  });

  it('the 45° frame: long = ceil(U + depth) = 2-1/2" on all four corners (both floors shear toward the short point)', () => {
    const parts = slotted(frameParts());
    allClean(parts);
    const { flat, js } = joint0(parts);
    expect(js).toHaveLength(4);
    const U = 1.5 * Math.SQRT2;
    expect(ceil16(U + DEPTH)).toBe(2.5);
    for (const j of js) expect(splineOf(flat, j, 0)).toEqual({ long: 2.5, width: 0.75, short: 0.125, material: 'pine', through: true });
  });

  it('the 45° frame, UNROUNDED: the own-frame union is one number bit for bit on all four corners (world corners read three)', () => {
    const flat = flatOf(slotted(frameParts()));
    const spans = splineJoints(flat).map((j) => throughSplineSpan(flat, j, 0));
    expect(spans).toHaveLength(4);
    // The design review's measurement of the own-frame formula, bit for bit.
    expect(new Set(spans)).toEqual(new Set([2.496320343559643]));
    expect(Math.abs(spans[0]! - (1.5 * Math.SQRT2 + DEPTH))).toBeLessThanOrEqual(1e-12);
  });

  it('a scarf at ratio 1: the floors shear OPPOSITE ways, long = ceil(U + 2d) (2.8713 unrounded → 2-7/8")', () => {
    const parts = slotted(scarf(1));
    allClean(parts);
    const { flat, js } = joint0(parts);
    expect(js).toHaveLength(1);
    const unrounded = 1.5 * Math.SQRT2 + 2 * DEPTH;
    expect(unrounded).toBeCloseTo(2.8713, 4);
    expect(ceil16(unrounded)).toBe(2.875);
    expect(splineOf(flat, js[0]!, 0).long).toBe(2.875);
  });

  it('a scarf at tan 30°: each floor shears d·tan 30° along u (derived from the angle), long = ceil(U + 2·d·tan 30°)', () => {
    const r = Math.tan(Math.PI / 6);
    expect(miterRatio(30)).toBeCloseTo(r, 12);
    const parts = slotted(scarf(r));
    allClean(parts);
    const { flat, js } = joint0(parts);
    expect(js).toHaveLength(1);
    // The face is the miter's diagonal: W along the width, W·r along the length.
    const unrounded = 1.5 * Math.hypot(1, r) + 2 * DEPTH * r;
    expect(ceil16(unrounded)).toBe(2.1875);
    expect(splineOf(flat, js[0]!, 0).long).toBe(2.1875);
  });

  it('a metric project rounds UP to a whole mm', () => {
    const parts = slotted(frameParts());
    const flat = flatDocument(docOf(parts, { units: { display: 'metric-mm', precision: 16 } }));
    const js = splineJoints(flat);
    const mm = Math.ceil((1.5 * Math.SQRT2 + DEPTH) * 25.4) / 25.4;
    for (const j of js) expect(splineOf(flat, j, 0).long).toBe(mm);
  });

  it('a stopped pair is unchanged, with through: false', () => {
    // Splines.joints.test.ts holds the stopped numbers; here only that the key reads false.
    const parts = boxParts(0.75).map((b) => ({ ...b, miterSlots: (['min', 'max'] as const).map((e) => {
      const f = slotFace(b, e)!;
      return { id: `s${e}`, end: e, stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: (f.V - KERF) / 2, short: KERF, depth: DEPTH } as MiterSlot;
    }) }));
    allClean(parts);
    const { flat, js } = joint0(parts);
    expect(js).toHaveLength(4);
    expect(splineOf(flat, js[0]!, 0)).toEqual({ long: 2, width: 0.75, short: 0.125, material: 'pine', through: false });
  });
});

describe('the spline material (spec §6a, C16)', () => {
  it('part a\'s slot\'s material wins over part a\'s, part b\'s and part b\'s slot\'s; absent, part a\'s', () => {
    const base = slotted(frameParts()).map((b) => ({ ...b, material: b.id === 'L' ? 'oak' : 'maple' }));
    const flat0 = flatOf(base);
    const [j] = splineJoints(flat0).filter((x) => flat0.boards[x.a]!.id === 'L');
    expect(flat0.boards[j!.b]!.material).toBe('maple');
    expect(splineOf(flat0, j!, 0).material).toBe('oak');
    const picked = base.map((b) => ({ ...b, miterSlots: b.miterSlots!.map((s) => ({ ...s, material: b.id === 'L' ? 'walnut' : 'cherry' })) }));
    const flat = flatOf(picked);
    const [k] = splineJoints(flat).filter((x) => flat.boards[x.a]!.id === 'L');
    expect(splineOf(flat, k!, 0).material).toBe('walnut');
  });
});

describe('Review Focus 1: widening a through-splined frame', () => {
  /** The frame with stiles `sw` and rails `tw`, `bw` wide, outer edges on the 12 × 12 outline. */
  const frameOf = (sw: number, tw: number, bw: number) => [
    stile('L', 'Left', 0, -1, { width: sw }), stile('R', 'Right', 12 - sw, 1, { width: sw }),
    rail('T', 'Top', true, { width: tw }), rail('B', 'Bottom', false, { width: bw }),
  ];

  it('every part widened alike (2"): the slots stay through and fault-free, four joints, checks clean', () => {
    const parts = slotted(frameOf(2, 2, 2));
    allClean(parts);
    const flat = flatOf(parts);
    expect(splineJoints(flat)).toHaveLength(4);
    expect(reports(docOf(parts))).toEqual([]);
  });

  it('the top rail widened alone: its slots stay fault-free, its two corners are lost, and it reads unsupported', () => {
    const parts = slotted(frameParts()).map((b) => (b.id !== 'T' ? b : (() => {
      const w = rail('T', 'Top', true, { width: 2 });
      return { ...w, miterSlots: (['min', 'max'] as const).map((e) => through(w, e)) };
    })()));
    allClean(parts);
    const flat = flatOf(parts);
    const js = splineJoints(flat);
    expect(js).toHaveLength(2);
    expect(js.every((j) => flat.boards[j.a]!.id !== 'T' && flat.boards[j.b]!.id !== 'T')).toBe(true);
    const out = reports(docOf(parts));
    expect(out.some((v) => v.startsWith('overlap'))).toBe(false);
    expect(out).toContain('unsupported:Top');
  });
});

describe('Review Focus 2: a mirrored copy of a through-splined box keeps its joints', () => {
  it('copyMirrored (mirroredCopy): eight joints, four per copy, every one through', () => {
    const d: Definition = { id: 'd', boards: slotted(boxParts(0.75)), instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Box'), definitions: [d],
      instances: [{ id: 'i', name: 'Box', definition: 'd', position: [0, 0, 0], rotation: 0 }] });
    const r = mirroredCopy(doc, 'i')!;
    expect(r).not.toBeNull();
    const flat = flatDocument(r.doc);
    expect(flat.boards).toHaveLength(8);
    const js = splineJoints(flat);
    expect(js).toHaveLength(8);
    for (const j of js) expect(splineOf(flat, j, 0)).toMatchObject({ long: 4, through: true });
    const copyIds = new Set(flat.boards.filter((b) => b.id.startsWith(`${r.path}/`)).map((b) => b.id));
    expect(js.filter((j) => copyIds.has(flat.boards[j.a]!.id) && copyIds.has(flat.boards[j.b]!.id))).toHaveLength(4);
  });
});

describe('the through-splined pieces check clean', () => {
  it('the upright frame (the unsplined twin reports, so the through joints are what hold it) and the box', () => {
    const frame = slotted(frameParts());
    expect(reports(docOf(frame))).toEqual([]);
    expect(reports(docOf(frameParts()))).toContain('unsupported:Top');
    expect(reports(docOf(slotted(boxParts(0.75))))).toEqual([]);
  });
});

const sameSet = (p: readonly V3[], q: readonly V3[]) =>
  p.length === q.length && p.every((x) => q.some((y) => x.every((c, i) => Math.abs(c - y[i]!) <= 1e-9)))
  && q.every((y) => p.some((x) => x.every((c, i) => Math.abs(c - y[i]!) <= 1e-9)));

describe('throughSplineHalves (spec §5.2)', () => {
  it('empty for stopped pairs and for an unpaired through slot', () => {
    const stopped = boxParts(0.75).map((b) => ({ ...b, miterSlots: (['min', 'max'] as const).map((e) => {
      const f = slotFace(b, e)!;
      return { id: `s${e}`, end: e, stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: (f.V - KERF) / 2, short: KERF, depth: DEPTH } as MiterSlot;
    }) }));
    expect(splineJoints(flatOf(stopped))).toHaveLength(4);
    expect(throughSplineHalves(flatOf(stopped)).size).toBe(0);
    const lone = slotted(frameParts()).filter((b) => b.id === 'T');
    allClean(lone);
    expect(throughSplineHalves(flatOf(lone)).size).toBe(0);
  });

  it('two halves per through pair, each the part\'s prism (corners equal slotPrism\'s), in the spline\'s material', () => {
    const parts = slotted(frameParts()).map((b) => ({ ...b, material: b.id === 'L' ? 'oak' : 'pine' }));
    const flat = flatOf(parts);
    const halves = throughSplineHalves(flat);
    expect([...halves.keys()].sort()).toEqual(['B', 'L', 'R', 'T']);
    for (const b of flat.boards) {
      const hs = halves.get(b.id)!;
      expect(hs).toHaveLength(2);
      for (const h of hs) expect(h.pieces).toHaveLength(1);
      // Each half's corners are one of the part's slots' prism corners, and each slot is drawn once.
      const matched = b.miterSlots!.map((s) => hs.filter((h) => sameSet(h.pieces[0]!.verts, [...slotPrism(b, s)!.mouth, ...slotPrism(b, s)!.floor])).length);
      expect(matched).toEqual([1, 1]);
    }
    // The left corners' splines are oak (part a, the left stile, is first in world order); the rest pine.
    const j = splineJoints(flat);
    for (const x of j) {
      const m = flat.boards[x.a]!.id === 'L' ? 'oak' : 'pine';
      for (const id of [flat.boards[x.a]!.id, flat.boards[x.b]!.id]) expect(halves.get(id)!.some((h) => h.material === m)).toBe(true);
    }
    expect(halves.get('T')!.map((h) => h.material).sort()).toEqual(['oak', 'pine']);
  });

  it('keyed by the flat (world occurrence) id under an instance, mirrored or not, board-local to the world part', () => {
    const d: Definition = { id: 'd', boards: slotted(frameParts()), instances: [], hardware: [] };
    for (const mirrored of [false, true]) {
      const doc = migrateDocument({ ...createDocument('Mirror'), definitions: [d],
        instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true } : {}) }] });
      const flat = flatDocument(doc);
      const halves = throughSplineHalves(flat);
      expect([...halves.keys()].sort()).toEqual(['i/B', 'i/L', 'i/R', 'i/T']);
      for (const b of flat.boards) {
        const hs = halves.get(b.id)!;
        expect(hs).toHaveLength(2);
        const matched = b.miterSlots!.map((s) => hs.filter((h) => sameSet(h.pieces[0]!.verts, [...slotPrism(b, s)!.mouth, ...slotPrism(b, s)!.floor])).length);
        expect(matched, `${mirrored} ${b.id}`).toEqual([1, 1]);
      }
    }
  });
});

describe('splineFills (spec §6a, C13)', () => {
  const sum = (b: Board, s: MiterSlot) => throughSlotPieces(b, s).reduce((t, p) => t + p.volume, 0);

  it('empty with no stored material (so weight is untouched), through or stopped', () => {
    expect(splineFills(flatOf(slotted(frameParts()))).size).toBe(0);
    expect(splineFills(flatOf(slotted(boxParts(0.75)))).size).toBe(0);
  });

  it('a stopped pair with a material: long · short · depth per slot, in the spline\'s material', () => {
    const parts = boxParts(0.75).map((b) => ({ ...b, miterSlots: (['min', 'max'] as const).map((e) => {
      const f = slotFace(b, e)!;
      return { id: `s${e}`, end: e, stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: (f.V - KERF) / 2, short: KERF, depth: DEPTH, material: 'walnut' } as MiterSlot;
    }) }));
    allClean(parts);
    const fills = splineFills(flatOf(parts));
    expect([...fills.keys()].sort()).toEqual(['f', 'k', 'l', 'r']);
    for (const v of fills.values()) expect(v).toEqual([{ volume: 2 * KERF * DEPTH, material: 'walnut' }, { volume: 2 * KERF * DEPTH, material: 'walnut' }]);
  });

  it('only pairs whose part-a slot carries a material: part b\'s slot\'s alone fills nothing', () => {
    const parts = slotted(boxParts(0.75)).map((b) => ({ ...b, miterSlots: b.miterSlots!.map((s) => ({ ...s, material: 'walnut' })) }));
    const full = splineFills(flatOf(parts));
    expect(full.size).toBe(4);
    const flat = flatOf(parts);
    const j = splineJoints(flat)[0]!;
    const a = flat.boards[j.a]!;
    const sa = j.pairs[0]!.sa;
    const bare = parts.map((b) => (b.id !== a.id ? b : { ...b, miterSlots: b.miterSlots!.map((s) => {
      if (s.id !== sa) return s;
      const { material: _m, ...rest } = s;
      return rest;
    }) }));
    const fills = splineFills(flatOf(bare));
    const count = [...fills.values()].reduce((t, v) => t + v.length, 0);
    expect(count).toBe(6);
  });

  it('a plain through fill is the prism\'s volume, U · short · depth (the shear keeps volume), on the frame and a 96" rail', () => {
    const plain = slotted(frameParts(), { material: 'walnut' });
    const long = slotted(frameParts().map((b) => (b.id === 'T' || b.id === 'B' ? railLong(b) : b.id === 'R' ? { ...b, position: [94.5, 0, 0] as Board['position'] } : b)), { material: 'walnut' });
    for (const parts of [plain, long]) {
      allClean(parts);
      const flat = flatOf(parts);
      expect(splineJoints(flat)).toHaveLength(4);
      const fills = splineFills(flat);
      expect(fills.size).toBe(4);
      for (const b of flat.boards) {
        const v = fills.get(b.id)!;
        expect(v).toHaveLength(2);
        for (const s of b.miterSlots!) {
          const f = slotFace(b, s.end)!;
          const want = f.U * KERF * DEPTH;
          expect(v.some((x) => Math.abs(x.volume - want) <= 1e-9 * want && x.material === 'walnut'), `${b.id}.${s.id}`).toBe(true);
        }
      }
    }
  });

  it('the rabbeted frame: each through fill is the sum of throughSlotPieces\' volumes, less than the prism\'s', () => {
    const parts = slotted(rabbetedFrameParts(), { material: 'walnut' });
    allClean(parts);
    const flat = flatOf(parts);
    expect(splineJoints(flat)).toHaveLength(4);
    const fills = splineFills(flat);
    for (const b of flat.boards) {
      const v = fills.get(b.id)!;
      expect(v).toHaveLength(2);
      for (const s of b.miterSlots!) {
        const prism = slotFace(b, s.end)!.U * KERF * DEPTH;
        expect(sum(b, s)).toBeLessThan(prism - 1e-6);
        expect(v.some((x) => x.volume === sum(b, s))).toBe(true);
      }
    }
  });
});

/** A frame rail lengthened to 96" (its miters follow the max end). */
function railLong(b: Board): Board {
  const r = createBoard({ id: b.id, name: b.name, posture: 'on-edge', position: b.position, length: 96, width: b.width, thickness: b.thickness });
  return { ...r, angleCuts: ([-1, 1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(r, 0, s), across: 'width', longSide: endFacing(r, 1, b.id === 'T' ? 1 : -1), ratio: 1 }, r) })) };
}
