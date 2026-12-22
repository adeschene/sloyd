import { describe, expect, it } from 'vitest';
import { createDocument, flatDocument, worldParts, type Board, type CurveCut, type MiterKey, type MiterSlot, type ProfileCut, type SloydDocument } from './document';
import { boardBodies, clipConvex } from './bodies';
import { kerfLineSet, kerfPieces, kerfSnaps, kerfWood } from './keySolids';
import { applyKeys, keyFills, keyHalves, keyJoints, keyPlan } from './keyedMiters';
import { keyPlanes, keyVolume, miterKeyLineSet, miterKeysOf } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { miterSlotFaults } from './miterSlotFaults';
import { BOX, boxParts } from './splineFixtures';
import { miterKeyDrawingSegments } from './holeDrawing';
import { boardSnapPoints } from './snapPoints';
import { miterCut } from './angleCuts';
import { keyAgainPlan, KEEP } from './miterAgain';
import { createBoard } from './document';
import { useStore } from '../store/store';

/*
 * Keys through an eased corner (fu 804). A case side: length 12 on x, width 4 on y, thickness 3/4 on z, the min end mitered at 45°
 * with its long point on z 0, so the corner's edge is x 0, z 0, running along y.
 */
const AUTO = { count: null, kerf: null, depth: null, material: null };
const KEY: MiterKey = { id: 'k', end: 'min', line: 'width', from: 'min', at: 1, kerf: 0.125, depth: 0.375 };
const S2 = Math.SQRT2;
function side(over: Partial<Board> = {}): Board {
  const b = createBoard({ id: 'p', name: 'Side', length: 12, width: 4, thickness: 0.75, position: [0, 0, 0] });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: 'min', across: 'thickness', longSide: 'min', ratio: 1 }, b) }], miterKeys: [KEY], ...over };
}
const along = { across: 'length', from: 'min' } as const;
const ease = (kind: string, size: number, face: 'min' | 'max' = 'min', run?: ProfileCut['run']): ProfileCut =>
  ({ id: 'e', face, kind, size, facing: 'face', run: run ?? { start: { side: along, through: 'min' }, end: { side: along, through: 'max' } }, ...(kind === 'chamfer' ? {} : { fillet: 0 }) }) as ProfileCut;
/** A chamfer stopped just inside both width faces (a whole-length one belongs to Angles). */
const chamfer = (leg: number) => ease('chamfer', leg, 'min', { start: { side: along, from: 'min', at: 0.25 }, end: { side: along, from: 'min', at: 3.75 } });
const eased = (p: ProfileCut) => side({ profiles: [p] });
const near = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]!) <= 1e-6);

describe('what an easing leaves of a kerf (fu 804)', () => {
  it('a chamfer takes a triangle off a triangle: the wood is exact', () => {
    const b = eased(chamfer(0.125));
    expect(miterKeyFaults(b, KEY)).toEqual([]);
    // In section the kerf is the triangle (0,0), (d/√2, d/√2), (d√2, 0): area d²/2. The chamfer x + z = 1/8 cuts off the half
    // under z = x of the corner triangle: legs along the wedge, area (1/8)²/4.
    expect(kerfWood(b, KEY)).toBeCloseTo((KEY.depth ** 2 / 2 - 0.125 ** 2 / 4) * KEY.kerf, 9);
    expect(kerfPieces(b, KEY).reduce((s, p) => s + p.volume, 0)).toBeCloseTo(kerfWood(b, KEY), 12);
  });

  it('a cove leaves a hollow wedge, less wood than a roundover of the same size', () => {
    const round = kerfWood(eased(ease('roundover', 0.25)), KEY), cove = kerfWood(eased(ease('cove', 0.25)), KEY), whole = keyVolume(side(), KEY);
    // The half quarter-circle: a cove takes πr²/8 of the wedge, a roundover r²/2 − πr²/8.
    expect((whole - cove) / KEY.kerf).toBeCloseTo((Math.PI * 0.0625) / 8, 2);
    expect((whole - round) / KEY.kerf).toBeCloseTo(0.0625 / 2 - (Math.PI * 0.0625) / 8, 2);
    expect(cove).toBeLessThan(round);
  });

  it('the pieces lie in the kerf and in the wood, and fill both', () => {
    for (const p of [ease('roundover', 0.25), ease('cove', 0.25), chamfer(0.1875), ease('ogee', 0.25)]) {
      const b = eased(p);
      const planes = keyPlanes(b, KEY, 0)!;
      for (const piece of kerfPieces(b, KEY)) for (const v of piece.verts) {
        for (const q of planes) expect(q.n[0] * v[0] + q.n[1] * v[1] + q.n[2] * v[2] + q.d).toBeGreaterThan(-1e-7);
        expect(boardBodies(b).some((x) => x.faces.every((f) => f.n.reduce((s, n, i) => s + n * (v[i]! - f.verts[0]![i]!), 0) < 1e-7))).toBe(true);
      }
      // Every scrap of body inside the prism is in the pieces.
      const inside = boardBodies(b).filter((x) => planes.reduce((fs, h) => (fs.length < 4 ? [] : clipConvex(fs, h)), x.faces).length >= 4).length;
      expect(kerfPieces(b, KEY).length).toBeLessThanOrEqual(inside);
      expect(kerfPieces(b, KEY).length).toBeGreaterThan(0);
    }
  });

  it('a kerf nothing eases keeps its nine lines, its one piece and its snaps', () => {
    const b = side();
    expect(kerfLineSet(b, KEY, true)).toEqual(miterKeyLineSet(b, KEY, true));
    expect(kerfWood(b, KEY)).toBe(keyVolume(b, KEY));
    expect(kerfPieces(b, KEY)).toHaveLength(1);
    expect(kerfSnaps(b, KEY)).toHaveLength(4);
  });
});

describe('an eased kerf is drawn on the wood that is there (fu 804)', () => {
  it('a chamfer: each wall loses the corner for the chamfer\'s line, and the corner\'s edge is gone', () => {
    const b = eased(chamfer(0.125));
    const lines = kerfLineSet(b, KEY, true);
    // Per wall: miter face, bottom, outside face, chamfer. Then the bottom's two edges.
    expect(lines).toHaveLength(10);
    const corner = [0, 0, 0];
    for (const { seg } of lines) for (const v of seg) expect(near([v[0], 0, v[2]], corner)).toBe(false);
    const cut = lines.filter((l) => l.outside && l.seg.every((v) => Math.abs(v[0] + v[2] - 0.125) < 1e-6));
    expect(cut).toHaveLength(2);
    // It runs from the miter face (x = z = 1/16) to the outside face (x = 1/8).
    for (const y of [1, 1.125]) expect(cut.some((l) => l.seg.some((v) => near(v, [0.0625, y, 0.0625])) && l.seg.some((v) => near(v, [0.125, y, 0])))).toBe(true);
  });

  it('every wall is a closed loop, on every easing', () => {
    for (const p of [ease('roundover', 0.25), ease('cove', 0.25), ease('ogee', 0.25), ease('roundover', 0.125, 'min', { loop: true })]) {
      const b = eased(p);
      for (const y of [1, 1.125]) {
        const wall = kerfLineSet(b, KEY, true).filter((l) => l.seg.every((v) => Math.abs(v[1] - y) < 1e-6)).flatMap((l) => l.seg);
        expect(wall.length).toBeGreaterThan(6);
        for (const v of wall) expect(wall.filter((q) => near(q, v))).toHaveLength(2);
      }
    }
  });

  it('snaps sit on the easing\'s two edges and the mouth, none at the corner that is gone and none on a facet joint', () => {
    const b = eased(ease('roundover', 0.25));
    const snaps = kerfSnaps(b, KEY);
    expect(snaps).toHaveLength(6);
    const at = (x: number, z: number) => snaps.filter((v) => Math.abs(v[0] - x) < 2e-3 && Math.abs(v[2] - z) < 2e-3);
    expect(at(0, 0)).toHaveLength(0);
    expect(at(0.25, 0)).toHaveLength(2);
    expect(at(KEY.depth * S2, 0)).toHaveLength(2);
    expect(at(0.25 * (1 - 1 / S2), 0.25 * (1 - 1 / S2))).toHaveLength(2);
    const offered = boardSnapPoints(b).map((p) => p.at);
    expect(offered.some((p) => near(p, [0, 1, 0]))).toBe(false);
  });

  it('an easing past the bottom (a kept fault) leaves no line and no snap in the air', () => {
    const leg = KEY.depth * S2 + 0.02;
    const b = eased(chamfer(leg));
    expect(miterKeyFaults(b, KEY)).toEqual(['meets']);
    for (const v of [...kerfLineSet(b, KEY, true).flatMap((l) => l.seg), ...kerfSnaps(b, KEY)]) expect(v[0] + v[2]).toBeGreaterThan(leg - 1e-6);
  });

  it('an easing that takes nothing leaves the nine lines', () => {
    const b = eased(ease('roundover', 0.25, 'max', { loop: true }));
    const text = (ls: readonly { seg: readonly (readonly number[])[]; outside: boolean }[]) => ls.map((l) => l.seg.map((v) => v.map((x) => (Math.round(x * 1e6) / 1e6 + 0).toFixed(6)).join()).sort().join(' ') + l.outside).sort();
    expect(text(kerfLineSet(b, KEY, true))).toEqual(text(miterKeyLineSet(b, KEY, true)));
    expect(kerfWood(b, KEY)).toBeCloseTo(keyVolume(b, KEY), 9);
  });

  it('a miter that is not 45°: closed walls, and the wood is the prism less the chamfer', () => {
    const ratio = Math.tan(Math.PI / 6);
    const flat = side({ profiles: [chamfer(0.125)] });
    const b: Board = { ...flat, angleCuts: [{ id: 'm', ...miterCut({ end: 'min', across: 'thickness', longSide: 'min', ratio }, flat) }] };
    expect(miterKeyFaults(b, KEY)).toEqual([]);
    for (const y of [1, 1.125]) {
      const wall = kerfLineSet(b, KEY, true).filter((l) => l.seg.every((v) => Math.abs(v[1] - y) < 1e-6)).flatMap((l) => l.seg);
      expect(wall).toHaveLength(8);
      for (const v of wall) expect(wall.filter((q) => near(q, v))).toHaveLength(2);
    }
    // The wedge of wood runs from the outside face to the miter face x = z·tan 30°: the chamfer x + z = c takes the triangle
    // (0,0), (c, 0), (c·r/(1+r), c/(1+r)), area c²/(2(1+r)).
    expect(keyVolume(b, KEY) - kerfWood(b, KEY)).toBeCloseTo((0.125 ** 2 / (2 * (1 + ratio))) * KEY.kerf, 9);
  });

  it('a corner an easing only crosses keeps the rest of its edge', () => {
    // A stop in the middle of the kerf: the chamfer takes the corner over part of the kerf's run.
    const b = side({ miterKeys: [{ ...KEY, kerf: 0.5 }], profiles: [ease('chamfer', 0.0625, 'min', { start: { side: along, from: 'min', at: 1.25 }, end: { side: along, from: 'min', at: 3.75 } })] });
    const edge = kerfLineSet(b, b.miterKeys![0]!, true).filter((l) => l.seg.every((v) => Math.abs(v[0]) < 1e-6 && Math.abs(v[2]) < 1e-6));
    expect(edge).toHaveLength(1);
    const ys = edge[0]!.seg.map((v) => v[1]).sort((x, y) => x - y);
    expect(ys[0]).toBe(1);
    expect(ys[1]!).toBeGreaterThan(1);
    expect(ys[1]!).toBeLessThanOrEqual(1.25 + 1e-6);
  });

  it('the Plans lines without hidden ones follow the easing', () => {
    const b = eased(chamfer(0.125));
    const shown = miterKeyDrawingSegments(b, true);
    expect(shown.length).toBe(kerfLineSet(b, KEY, true).filter((l) => l.outside).length);
  });
});

describe('how far an easing may go (fu 804)', () => {
  // The bottom runs from (d/√2, d/√2) to (d√2, 0) in section.
  const limit = KEY.depth * S2;
  it('up to the kerf\'s bottom on the outside face, and not to it', () => {
    expect(miterKeyFaults(eased(chamfer(limit - 0.04)), KEY)).toEqual([]);
    expect(miterKeyFaults(eased(chamfer(limit)), KEY)).toEqual(['meets']);
    expect(miterKeyFaults(eased(chamfer(limit + 0.02)), KEY)).toEqual(['meets']);
  });

  it('a shallow easing that reaches the bottom only at the outside face is refused', () => {
    const shallow = (size: number) => eased({ ...chamfer(size), depth: 0.1 });
    expect(miterKeyFaults(shallow(limit - 0.03), KEY)).toEqual([]);
    expect(miterKeyFaults(shallow(limit + 0.001), KEY)).toEqual(['meets']);
  });

  it('an easing on the inside corner that takes no wood is no fault', () => {
    expect(miterKeyFaults(eased(ease('roundover', 0.25, 'max')), KEY)).toEqual([]);
  });

  it('a curve across the bottom is still refused, one off the corner alone is not', () => {
    const round = (r: number): CurveCut => ({ id: 'c', through: 'width', start: { point: [0, 0] }, segments: [{ kind: 'line', to: [r, 0] }, { kind: 'line', to: [0, r] }, { kind: 'line', to: [0, 0] }] }) as unknown as CurveCut;
    expect(miterKeyFaults(side({ curves: [round(0.2)] }), KEY)).toEqual([]);
    expect(miterKeyFaults(side({ curves: [round(0.7)] }), KEY)).toEqual(['meets']);
  });

  it('a spline slot is judged as before: an easing at its box is refused', () => {
    // The cove touches the slot's box and not its bottom: a kerf's rule would pass it.
    const slot: MiterSlot = { id: 's', end: 'min', station: 1, stationFrom: 'min', long: 1, inset: 0.36, insetFrom: 'min', short: 0.125, depth: 0.1 } as unknown as MiterSlot;
    expect(miterSlotFaults(side({ miterKeys: undefined, miterSlots: [slot] } as Partial<Board>), slot)).toEqual([]);
    expect(miterSlotFaults(side({ miterKeys: undefined, miterSlots: [slot], profiles: [ease('cove', 0.33)] } as Partial<Board>), slot)).toContain('meets');
  });
});

describe('a keyed box with its corners eased (fu 804)', () => {
  const easeAll = (doc: SloydDocument): SloydDocument => {
    useStore.getState().replaceDocument(doc);
    for (const id of BOX) for (const from of ['min', 'max'] as const) {
      const b = worldParts(useStore.getState().doc).find((x) => x.id === id)!;
      const s = { across: 'length', from } as const;
      const face = b.angleCuts[0]!.alongFrom;
      const p = ease('roundover', 0.125, face, { start: { side: s, through: 'min' }, end: { side: s, through: 'max' } }) as Omit<ProfileCut, 'id'>;
      expect(useStore.getState().addProfiles(id, [p])).toBeNull();
    }
    return useStore.getState().doc;
  };
  const box = (): SloydDocument => ({ ...createDocument('T'), boards: boxParts(0.5, 6) });
  const keyIt = (d: SloydDocument, material: string | null = null) => { const p = keyPlan(d, [...BOX], { ...AUTO, material }); if (typeof p === 'string') throw new Error(p); return applyKeys(d, p); };

  it('key then ease, and ease then key, end the same', () => {
    const a = easeAll(keyIt(box())), b = keyIt(easeAll(box()));
    for (const d of [a, b]) {
      expect(keyJoints(flatDocument(d)).map((j) => j.pairs.length)).toEqual([4, 4, 4, 4]);
      for (const p of worldParts(d)) for (const k of miterKeysOf(p)) { expect(miterKeyFaults(p, k)).toEqual([]); expect(kerfWood(p, k)).toBeLessThan(keyVolume(p, k)); }
    }
    const nums = (d: SloydDocument) => worldParts(d).map((p) => miterKeysOf(p).map(({ id: _id, ...k }) => k));
    expect(nums(a)).toEqual(nums(b));
  });

  it('a linked box: eased and keyed through the Shape, and Key again changes nothing', () => {
    const mk = (id: string, rotation: 0 | 90 | 180 | 270, position: [number, number, number]): Board => {
      const b = createBoard({ id, name: id, posture: 'on-edge', rotation, position, length: 12, width: 4.1, thickness: 0.75 });
      return { ...b, angleCuts: (['min', 'max'] as const).map((e, i) => ({ id: `m${i}`, ...miterCut({ end: e, across: 'thickness', longSide: 'min', ratio: 1 }, b) })) };
    };
    const S = () => useStore.getState();
    S().replaceDocument({ ...createDocument('T'), boards: [mk('P0', 0, [0, 0, 11.25]), mk('P1', 90, [11.25, 0, 0]), mk('P2', 180, [0, 0, 0]), mk('P3', 270, [0, 0, 0])] });
    S().linkBoards(['P0', 'P1', 'P2', 'P3']);
    for (const from of ['min', 'max'] as const) {
      const s = { across: 'length', from } as const;
      expect(S().addProfiles('P0', [ease('roundover', 0.25, 'min', { start: { side: s, through: 'min' }, end: { side: s, through: 'max' } })])).toBeNull();
    }
    const ids = worldParts(S().doc).map((p) => p.id);
    const plan = keyPlan(S().doc, ids, AUTO);
    if (typeof plan === 'string') throw new Error(plan);
    const keyed = applyKeys(S().doc, plan);
    expect(keyJoints(flatDocument(keyed)).map((j) => j.pairs.length)).toEqual([2, 2, 2, 2]);
    for (const p of worldParts(keyed)) for (const k of miterKeysOf(p)) expect(kerfWood(p, k)).toBeLessThan(keyVolume(p, k));
    const again = keyAgainPlan(keyed, ids, { ...AUTO, material: KEEP });
    if (typeof again === 'string') throw new Error(again);
    const nums = (d: SloydDocument) => worldParts(d).map((p) => miterKeysOf(p).map(({ id: _id, ...k }) => k));
    expect(nums(applyKeys(keyed, again))).toEqual(nums(keyed));
  });

  it('a part that only moved keeps its clipped pieces (a drag frame clips nothing)', () => {
    const b = eased(ease('cove', 0.25));
    const moved: Board = { ...b, position: [1, 2, 3] };
    expect(kerfPieces(moved, KEY)).toBe(kerfPieces(b, KEY));
    expect(kerfPieces({ ...b, miterKeys: [{ ...KEY, at: 2 }] }, { ...KEY, at: 2 })).not.toBe(kerfPieces(b, KEY));
  });

  it('the key halves and the key\'s weight are the eased ones', () => {
    const plain = flatDocument(keyIt(box(), 'walnut')), d = flatDocument(easeAll(keyIt(box(), 'walnut')));
    const sum = (f: typeof d) => [...keyFills(f).values()].flat().reduce((s, x) => s + x.volume, 0);
    expect(sum(d)).toBeLessThan(sum(plain));
    const halves = [...keyHalves(d).values()].flat().flatMap((h) => h.pieces).reduce((s, p) => s + p.volume, 0);
    expect(halves).toBeCloseTo(sum(d), 9);
  });
});
