import { describe, expect, it } from 'vitest';
import {
  faceBiscuitLens, faceSlotFace, faceSlotHull, faceSlotLines, faceSlotPlanes, faceSlotPrism, faceSlotVoid, stockFace, withBiscuitSlots,
} from './biscuitSlots';
import { lensHullOf, lensPlanesOf } from './miterSlots';
import { prismPlanes } from './hulls';
import { biscuitSpec } from './biscuitModel';
import { DIMENSION_ORDER } from './geometry';
import { mirrorPart } from './frames';
import { toWorld } from './snapPoints';
import { chiralPart, sameSet } from './turnFixtures';
import type { V3 } from './angleCuts';
import type { BiscuitSize, BiscuitSlot, Board, CutFrom, Dimension, Posture, Rotation } from './types';

/*
 * Butt biscuits Task 2 (spec §3, "The face frame" and "The lens stays ONE reader"; biscuits spec §3.1): `stockFace`, the face
 * slot's prism, and its lens over the ONE lens core (`lensOn`), judged (circumscribed) and drawn (inscribed).
 */

const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const SIDES: CutFrom[] = ['min', 'max'];
const SIZES: BiscuitSize[] = ['0', '10', '20'];
const TOL = 1e-9;
/** The joiner's blade, 50 mm, as a literal (never `BLADE_RADIUS` or `biscuitArcRadius`, the code under test's numbers). */
const R50 = 50 / 25.4;

const box: Pick<Board, Dimension | 'angleCuts'> = { length: 20, width: 6, thickness: 1.5, angleCuts: [] };
const idx = (d: Dimension) => DIMENSION_ORDER.indexOf(d);
const third = (face: Dimension, along: Dimension) => DIMS.find((d) => d !== face && d !== along)!;
const axis = (d: Dimension, sign = 1): V3 => { const e: V3 = [0, 0, 0]; e[idx(d)] = sign; return e; };

function frames(): { face: Dimension; from: CutFrom; along: Dimension }[] {
  const out: { face: Dimension; from: CutFrom; along: Dimension }[] = [];
  for (const face of DIMS) for (const from of SIDES) for (const along of DIMS) if (along !== face) out.push({ face, from, along });
  return out;
}

/** A slot at `size`'s numbers on (face, from, along), its mouth at `a0`, `b0` from the min sides (encoded min/min). */
function slot(face: Dimension, from: CutFrom, along: Dimension, size: BiscuitSize, a0: number, b0: number, id = 's'): BiscuitSlot {
  const sp = biscuitSpec(size);
  return { id, face, from, along, alongFrom: 'min', station: a0, long: sp.long, acrossFrom: 'min', inset: b0, short: sp.short, depth: sp.depth, biscuit: size };
}

/** The same slot encoded from the max sides of `along` and the third dimension. */
function maxEncoded(b: Pick<Board, Dimension>, s: BiscuitSlot): BiscuitSlot {
  const t = third(s.face, s.along);
  return { ...s, alongFrom: 'max', station: b[s.along] - s.station - s.long, acrossFrom: 'max', inset: b[t] - s.inset - s.short };
}

const close = (p: readonly number[], q: readonly number[]) => p.every((x, i) => Math.abs(x - q[i]!) <= TOL);

describe('stockFace (spec §3: the face frame, part-local)', () => {
  it.each(frames())('$face from $from along $along: u, v, n, o, U and V', ({ face, from, along }) => {
    const f = stockFace(box, face, from, along);
    const t = third(face, along);
    const want = { u: axis(along), v: axis(t), n: axis(face, from === 'min' ? 1 : -1) };
    for (const k of ['u', 'v', 'n'] as const) {
      for (let i = 0; i < 3; i += 1) {
        // Exactly 0 or ±1, and a 0 is +0 (Object.is tells −0 apart).
        expect(Object.is(f[k][i], want[k][i]), `${k}[${i}] = ${Object.is(f[k][i], -0) ? '-0' : f[k][i]}`).toBe(true);
      }
    }
    const o: V3 = [0, 0, 0];
    o[idx(face)] = from === 'min' ? 0 : box[face];
    for (let i = 0; i < 3; i += 1) expect(Object.is(f.o[i], o[i]), `o[${i}]`).toBe(true);
    expect(f.U).toBe(box[along]);
    expect(f.V).toBe(box[t]);
  });

  it('n points into the wood: a step along n from o stays inside the box', () => {
    for (const { face, from, along } of frames()) {
      const f = stockFace(box, face, from, along);
      const p = f.o[idx(face)]! + 0.5 * f.n[idx(face)]!;
      expect(p > 0 && p < box[face], `${face} ${from}`).toBe(true);
    }
  });
});

describe('faceSlotPrism (the mouth from station / inset, the floor depth along n)', () => {
  it.each(frames())('$face from $from along $along: the mouth by hand, and the max encoding gives the same quad', ({ face, from, along }) => {
    const t = third(face, along);
    const s = slot(face, from, along, '0', 0.3125, 0.25);
    const p = faceSlotPrism(box, s);
    expect(faceSlotFace(box, s)).toEqual(stockFace(box, face, from, along));
    const signs: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    signs.forEach(([su, sv], i) => {
      const m: number[] = [0, 0, 0];
      m[idx(face)] = from === 'min' ? 0 : box[face];
      m[idx(along)] = su < 0 ? 0.3125 : 0.3125 + s.long;
      m[idx(t)] = sv < 0 ? 0.25 : 0.25 + s.short;
      expect(close(p.mouth[i], m), `mouth ${i}`).toBe(true);
      const fl = [...m];
      fl[idx(face)] = from === 'min' ? s.depth : box[face] - s.depth;
      expect(close(p.floor[i], fl), `floor ${i}`).toBe(true);
    });
    const q = faceSlotPrism(box, maxEncoded(box, s));
    q.mouth.forEach((c, i) => expect(close(c, p.mouth[i]), `max-encoded mouth ${i}`).toBe(true));
    q.floor.forEach((c, i) => expect(close(c, p.floor[i]), `max-encoded floor ${i}`).toBe(true));
  });
});

/** A point's (along, into-the-wood) coordinates on the slot's blade plane, by hand from the stored fields. */
function bladeCoords(s: BiscuitSlot) {
  return (p: V3): [number, number] => {
    const face0 = s.from === 'min' ? 0 : box[s.face];
    return [p[idx(s.along)]!, Math.abs(p[idx(s.face)]! - face0)];
  };
}

describe('faceBiscuitLens (biscuits spec §3.1 over the face frame)', () => {
  const lensCases = () => frames().flatMap(({ face, from, along }) => SIZES.map((size) => ({ face, from, along, size })));

  it.each(lensCases())('$face from $from along $along #$size: the drawn lens through the chord ends, depth at the middle, radius 50 mm', ({ face, from, along, size }) => {
    const s = slot(face, from, along, size, 0.375, 0.5);
    const { mouth } = faceSlotPrism(box, s);
    const d = faceBiscuitLens(box, s, 'drawn');
    expect(d.mouth).toEqual(mouth);
    expect(d.near[0]).toEqual(mouth[0]);
    expect(d.near[d.near.length - 1]).toEqual(mouth[1]);
    expect(d.far[0]).toEqual(mouth[3]);
    expect(d.far[d.far.length - 1]).toEqual(mouth[2]);
    const bc = bladeCoords(s);
    for (const poly of [d.near, d.far]) {
      const mid = poly[(poly.length - 1) / 2]!;
      const [mx, my] = bc(mid);
      expect(mx).toBeCloseTo(0.375 + s.long / 2, 9);
      expect(Math.abs(my - s.depth)).toBeLessThanOrEqual(TOL);
      // The circle through the chord's two ends and the middle sample, by hand: centre on the middle line.
      const half = s.long / 2;
      const c = (my * my - half * half) / (2 * my);
      const radius = my - c;
      expect(Math.abs(radius - R50)).toBeLessThanOrEqual(TOL);
      for (const q of poly) {
        const [x, y] = bc(q);
        expect(Math.abs(Math.hypot(x - mx, y - c) - R50), 'every drawn vertex on the 50 mm arc').toBeLessThanOrEqual(TOL);
      }
    }
  });

  it.each(lensCases())('$face from $from along $along #$size: the judged lens contains the drawn one, the box contains the judged one', ({ face, from, along, size }) => {
    const s = slot(face, from, along, size, 0.375, 0.5);
    const { mouth, floor } = faceSlotPrism(box, s);
    const j = faceBiscuitLens(box, s, 'judged');
    const d = faceBiscuitLens(box, s, 'drawn');
    const inside = (planes: { n: V3; d: number }[], p: V3) => planes.every((pl) => pl.n[0] * p[0] + pl.n[1] * p[1] + pl.n[2] * p[2] + pl.d >= -TOL);
    for (const p of [...d.near, ...d.far]) expect(inside(lensPlanesOf(j, 0), p)).toBe(true);
    for (const p of [...j.near, ...j.far]) expect(inside(prismPlanes(mouth, floor), p)).toBe(true);
    // Circumscribed: every judged vertex but the chord ends lies strictly OUTSIDE the 50 mm circle (the drawn ones lie on it).
    const bc = bladeCoords(s);
    const centreY = s.depth - R50;
    const cx = 0.375 + s.long / 2;
    for (const poly of [j.near, j.far]) {
      poly.slice(1, -1).forEach((q) => {
        const [x, y] = bc(q);
        expect(Math.hypot(x - cx, y - centreY) - R50).toBeGreaterThan(1e-6);
      });
    }
  });

  it('the hull and the planes are the JUDGED lens, the void the DRAWN lens', () => {
    for (const { face, from, along } of frames()) {
      const s = slot(face, from, along, '20', 0.375, 0.5);
      const j = faceBiscuitLens(box, s, 'judged');
      const d = faceBiscuitLens(box, s, 'drawn');
      expect(faceSlotHull(box, s)).toEqual(lensHullOf(j));
      expect(faceSlotPlanes(box, s)).toEqual(lensPlanesOf(j));
      expect(faceSlotPlanes(box, s)).not.toEqual(lensPlanesOf(d));
      const v = faceSlotVoid(box, s);
      expect(v.planes).toEqual(lensPlanesOf(d));
      expect(v.verts).toEqual([...d.near, ...d.far]);
    }
  });
});

describe('faceSlotLines (the drawn lens; a faulted slot clipped to the stock)', () => {
  it('a clean slot: the mouth outline, the arc on each wall (open chains), no floor lines', () => {
    const s = slot('thickness', 'max', 'length', '10', 3, 1);
    const d = faceBiscuitLens(box, s, 'drawn');
    const l = faceSlotLines(box, s, true);
    const m = d.mouth;
    expect(l.mouth).toEqual(m.map((x, i) => [x, m[(i + 1) % 4]]));
    const chain = (q: V3[]) => q.slice(0, -1).map((x, i) => [x, q[i + 1]]);
    expect(l.walls).toEqual([...chain(d.near), ...chain(d.far)]);
    expect(l.floor).toEqual([]);
  });

  it('a slot run off the face: unclipped its lines leave the stock, clipped none does', () => {
    // Along the width (6): a #20 chord (about 2.3") from station 5 runs past the far edge.
    const s = slot('thickness', 'max', 'width', '20', 5, 1);
    const inBox = (p: V3) => DIMS.every((dim, i) => p[i]! >= -TOL && p[i]! <= box[dim] + TOL);
    const raw = faceSlotLines(box, s, true);
    expect([...raw.mouth, ...raw.walls].some(([A, E]) => !inBox(A) || !inBox(E))).toBe(true);
    const clipped = faceSlotLines(box, s, false);
    const segs = [...clipped.mouth, ...clipped.walls, ...clipped.floor];
    expect(segs.length).toBeGreaterThan(0);
    for (const [A, E] of segs) expect(inBox(A) && inBox(E)).toBe(true);
  });
});

describe('a mirrored part (inv 44: flag flips only): the world lens is the original world lens reflected', () => {
  const POSTURES: Posture[] = ['flat', 'on-edge', 'upright'];
  const TURNS: Rotation[] = [0, 90];
  // Off-centre on every axis, one slot per kind of flip (the face's `from`, `alongFrom`, `acrossFrom`, whichever dim mirrors).
  const slots: BiscuitSlot[] = [
    { ...slot('length', 'max', 'width', '10', 0.7, 0.3, 'a') },
    { ...slot('thickness', 'min', 'length', '10', 2.5, 1, 'b'), alongFrom: 'max' },
    { ...slot('thickness', 'max', 'width', '0', 0.5, 3, 'c'), acrossFrom: 'max' },
    { ...slot('width', 'min', 'length', '20', 6, 0.2, 'd') },
  ];
  const reflect = (p: number[]) => [0 - p[0]!, p[1]!, p[2]!];

  for (const posture of POSTURES) for (const rotation of TURNS) {
    it(`${posture}, turn ${rotation}: both kinds, every slot, point for point`, () => {
      const b = withBiscuitSlots({ ...chiralPart(posture), rotation, position: [0.5, 0.25, 1.25] as [number, number, number] }, slots);
      const m = mirrorPart(b);
      expect(m.biscuitSlots).not.toEqual(b.biscuitSlots);
      for (const s of b.biscuitSlots!) {
        const ms = m.biscuitSlots!.find((x) => x.id === s.id)!;
        for (const kind of ['judged', 'drawn'] as const) {
          const world = (part: Board, l: ReturnType<typeof faceBiscuitLens>) => [...l.near, ...l.far].map((p) => toWorld(part, { length: p[0], width: p[1], thickness: p[2] }) as number[]);
          const want = world(b, faceBiscuitLens(b, s, kind)).map(reflect);
          const got = world(m, faceBiscuitLens(m, ms, kind));
          expect(sameSet(got, want), `${s.id} ${kind}`).toBe(true);
          // And the original is not symmetric: unreflected it does not match.
          expect(sameSet(got, world(b, faceBiscuitLens(b, s, kind))), `${s.id} ${kind} not trivially`).toBe(false);
        }
      }
    });
  }
});
