import { describe, expect, it, vi } from 'vitest';
import type { BandType, Board, Mortise } from '../document/types';

// Code review R7: `curvedPart`'s cache is keyed on the frozen bodies, which every part with one `geometryKey` shares, but its
// merged planes read which mortises are CLEAN (`mortiseInStock`), and that reads the part's bands (and its faulted tenons and
// dovetails), none of them in the key. Two twins that differ only in a band shared one entry: whichever was drawn first fixed
// the other's triangulation, and a mouth crossing strip bodies was left with cracks against its own mortise walls (inv 50).

async function fresh() {
  vi.resetModules();
  return {
    gt: await import('./grainTiling'),
    doc: await import('../document/document'),
    bodies: await import('../document/bodies'),
    banding: await import('../document/banding'),
  };
}
type M = Awaited<ReturnType<typeof fresh>>;

/** Directed edges with no opposite partner (a closed mesh has none). */
function unmatched(ps: Float32Array[]): number {
  const count = new Map<string, number>();
  for (const p of ps) {
    const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
    for (let t = 0; t < p.length / 9; t += 1) {
      const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
      for (let e = 0; e < 3; e += 1) { const edge = `${k[e]}|${k[(e + 1) % 3]}`; count.set(edge, (count.get(edge) ?? 0) + 1); }
    }
  }
  let u = 0;
  for (const [edge, n] of count) { const [a, b] = edge.split('|'); if ((count.get(`${b}|${a}`) ?? 0) !== n) u += 1; }
  return u;
}

function draw(m: M, b: Board, types: readonly BandType[]) {
  const g = m.doc.partGeometry(b);
  const mesh = m.gt.partMesh(b, g.bodies, g.holes, { bandTypes: types });
  const walls = m.gt.mortisesMesh(b, g.mortises, g.bodies, types);
  return { positions: mesh.positions, cracks: unmatched([mesh.positions, ...(walls ? [walls.positions] : [])]) };
}

/** An arched apron with a broad-face mortise whose mouth crosses three strip bodies; B adds a solid edging that reaches it. */
function twins(m: M) {
  const apron = { length: 30, width: 5, thickness: 0.75 };
  const mt: Mortise = { id: 'm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 9, acrossFrom: 'max', inset: 0.5, long: 2, short: 0.25, depth: 0.375 };
  const A = m.doc.createBoard({ id: 'A', ...apron, curves: [{ id: 'a', ...m.doc.defaultArch(apron)! }], mortises: [mt] });
  const solid: BandType = { id: 'mp', name: 'Maple edging', kind: 'solid', thickness: 0.5, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  const B: Board = { ...A, id: 'B', bands: [{ side: { across: 'width', from: 'max' }, type: 'mp' }] };
  return { A, B, types: [m.banding.BUILT_IN_BAND, solid] };
}

describe('curvedPart: twins that differ only in what makes a mortise clean (code review R7)', () => {
  it.each([['A', 'B'], ['B', 'A']] as const)('%s drawn after %s is drawn exactly as it is alone', async (second, first) => {
    const alone = await fresh();
    const t0 = twins(alone);
    const expected = draw(alone, t0[second], t0.types);
    const m = await fresh();
    const t = twins(m);
    expect(m.bodies.geometryKey(t.A)).toBe(m.bodies.geometryKey(t.B)); // the premise: one cache entry for both
    draw(m, t[first], t.types);
    const got = draw(m, t[second], t.types);
    expect(got.cracks).toBe(expected.cracks);
    expect([...got.positions]).toEqual([...expected.positions]);
  });
});
