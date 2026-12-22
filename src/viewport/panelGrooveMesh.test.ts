import { describe, expect, it } from 'vitest';
import { createBoard, defaultArch, partGeometry, stockChecks } from '../document/document';
import type { Board, Cut, Mortise } from '../document/types';
import { axisFrame, boardExtents } from '../document/geometry';
import type { Region } from '../document/types';
import { mortiseFaults, mortiseGroove } from '../document/mortises';
import { geometryBoard, shapedPart } from '../document/profiles';
import { bodyMesh, drawsAsBox, holesMesh, mortisesMesh, partMesh } from './grainTiling';

/**
 * A mortise in a groove's floor (fu 759, panel grooves spec §3) leaves a CLOSED mesh. A cut part's cells meet at T-junctions, so the criterion is not
 * matched edges (`mortiseWatertight.test.ts`) but the net signed cover of every line: each stretch of every triangle edge is run as often one way as
 * the other. The mortised cell drops its seams against cells drawn as whole boxes, which draw their own, so a groove WIDER than its mortise reads
 * open along those seams with or without the mortise's groove: the same part with the mortise on its other face is the reference there.
 */
function openLength(board: Board): number {
  const { bodies, holes, mortises } = partGeometry(board);
  const meshes: ArrayLike<number>[] = shapedPart(geometryBoard(board)) ? [partMesh(board, bodies, holes).positions]
    : bodies.map((b) => (drawsAsBox(board, b, holes) ? boxPositions(board, b.box) : bodyMesh(board, b, holes, bodies).positions));
  const h = holesMesh(board, holes, bodies, stockChecks(board));
  if (h) meshes.push(h.positions);
  const m = mortisesMesh(board, mortises, bodies);
  if (m) meshes.push(m.positions);
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4 + 0;
  const lines = new Map<string, [number, number][]>();
  for (const p of meshes) for (let t = 0; t < p.length / 9; t += 1) {
    const v = [0, 1, 2].map((k) => [p[9 * t + 3 * k]!, p[9 * t + 3 * k + 1]!, p[9 * t + 3 * k + 2]!]);
    for (let e = 0; e < 3; e += 1) {
      const a = v[e]!, b = v[(e + 1) % 3]!;
      const d = [0, 1, 2].map((i) => b[i]! - a[i]!);
      const l = Math.hypot(...d);
      if (l < 1e-6) continue;
      const s = Math.sign(d.find((x) => Math.abs(x) > 1e-4 * l)!);
      const u = d.map((x) => (x * s) / l);
      const at = (q: number[]) => q.reduce((n, x, i) => n + x * u[i]!, 0);
      const key = [...u, ...a.map((x, i) => x - at(a) * u[i]!)].map(r4).join(',');
      lines.set(key, [...(lines.get(key) ?? []), [at(a), 1], [at(b), -1]]);
    }
  }
  let open = 0;
  for (const marks of lines.values()) {
    marks.sort((x, y) => x[0] - y[0]);
    let n = 0;
    for (let i = 0; i + 1 < marks.length; i += 1) { n += marks[i]![1]; const gap = marks[i + 1]![0] - marks[i]![0]; if (n !== 0 && gap > 1e-3) open += gap; }
  }
  return r4(open);
}
/** A cell drawn as a box, its two triangles a side, centred as the meshes are. */
function boxPositions(board: Board, box: Region): number[] {
  const ex = boardExtents(board);
  const [lo, hi] = axisFrame(board).map((x, i) => {
    const [a, b] = box[x.dim];
    const [p, q] = x.reversed ? [board[x.dim] - b, board[x.dim] - a] : [a, b];
    return [p - ex[i]! / 2, q - ex[i]! / 2];
  }).reduce<[number[], number[]]>((o, [p, q]) => { o[0].push(p!); o[1].push(q!); return o; }, [[], []]);
  const out: number[] = [];
  for (let a = 0; a < 3; a += 1) for (const s of [0, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    const at = (x: number, y: number) => { const p = [0, 0, 0]; p[a] = s ? hi[a]! : lo[a]!; p[u] = x ? hi[u]! : lo[u]!; p[v] = y ? hi[v]! : lo[v]!; return p; };
    const q = s ? [at(0, 0), at(1, 0), at(1, 1), at(0, 1)] : [at(0, 0), at(0, 1), at(1, 1), at(1, 0)];
    out.push(...q[0]!, ...q[1]!, ...q[2]!, ...q[0]!, ...q[2]!, ...q[3]!);
  }
  return out;
}

const groove = (o: Partial<Cut> = {}): Cut => ({ id: 'g', face: 'width', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.375, stopMin: 0, stopMax: 0, ...o });
const mortise = (o: Partial<Mortise> = {}): Mortise => ({ id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'max', station: 1.25, acrossFrom: 'min', inset: 0.375, long: 1.5, short: 0.25, depth: 1.5625, ...o } as Mortise);
const size = { length: 24, width: 2.5, thickness: 0.75 };
const stile = (cuts: Cut[], mortises: Mortise[], o: Partial<Board> = {}) => createBoard({ id: 's', ...size, posture: 'upright', cuts, mortises, ...o });
const step = { haunchSide: 'min', haunchLong: 0.5, haunchDepth: 0.75 } as const;
const wide = { width: 0.375, offset: 0.1875 };
const arch = { curves: [{ id: 'a', ...defaultArch(size)! }] };

describe('a mortise in a groove leaves the mesh closed', () => {
  it('the measure sees a hole: the same part without its mortise\'s walls', () => {
    const b = stile([groove()], [mortise()]);
    expect(openLength(b)).toBe(0);
    expect(openLength(stile([], [mortise()]))).toBe(0);
  });
  it.each<[string, Board]>([
    ['as wide as the groove', stile([groove()], [mortise()])],
    ['the groove stopping at the mouth', stile([groove({ stopMax: 0.5 })], [mortise()])],
    ['through', stile([groove()], [mortise({ depth: undefined, through: true })])],
    ['flared, blind (fu 753)', stile([groove()], [mortise({ flare: 0.125 })])],
    ['flared, through (fu 750)', stile([groove()], [mortise({ depth: undefined, through: true, flare: 0.125 })])],
    ['a haunch the groove takes', stile([groove()], [mortise({ ...step, haunchDepth: 0.375 })])],
    ['a deeper slot, flush out through the end', stile([groove()], [mortise(step)])],
    ['a deeper slot, past the end', stile([groove()], [mortise({ ...step, haunchLong: 0.8 })])],
    ['a deeper slot inside the stock', stile([groove()], [mortise({ ...step, station: 3 })])],
    ['one at each end', stile([groove()], [mortise(), mortise({ id: 'n', alongFrom: 'min' })])],
    ['a groove and a mortise in each edge', stile([groove(), groove({ id: 'h', from: 'min' })], [mortise({ depth: 0.9 }), mortise({ id: 'n', from: 'min', depth: 0.9 })])],
    ['a shaped stile', stile([groove()], [mortise()], arch)],
    ['a shaped stile, the groove wider', stile([groove(wide)], [mortise()], arch)],
  ])('%s', (_n, b) => {
    for (const m of b.mortises!) { expect(mortiseFaults(b, m)).toEqual([]); expect(mortiseGroove(b, m)).not.toBeNull(); }
    expect(openLength(b)).toBe(0);
  });
  it('a groove wider than the mortise opens nothing the cells\' own seams do not', () => {
    const reference = openLength(stile([groove(wide)], [mortise({ from: 'min' })]));
    expect(openLength(stile([groove(wide)], [mortise()]))).toBe(reference);
    expect(openLength(stile([groove(wide)], [mortise(step)]))).toBe(reference);
  });
});
