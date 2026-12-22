import { describe, expect, it } from 'vitest';
import { keyPrism, miterKeyLineSet, miterKeySignature } from './miterKeys';
import { miterKeyFaults, miterKeyInStock } from './miterKeyFaults';
import { keptHalfSpace, miterCut, type MiterFields, type V3 } from './angleCuts';
import { dot } from './hulls';
import { createBoard } from './document';
import { holeDrawingSegments, miterKeyDrawingSegments } from './holeDrawing';
import { drawView, type View } from './drawing';
import { boardSnapPoints, toWorld } from './snapPoints';
import { sectionCaps, type Section } from './section';
import { buildDiagrams } from './diagram';
import { partFeatures } from './featureKeys';
import { miterKeyKeyText, miterKeyLine } from './keyText';
import { slotFace } from './miterSlots';
import { IMPERIAL } from '../units/length';
import type { Board, MiterKey } from './types';

const miterKeyLines = (...a: Parameters<typeof miterKeyLineSet>) => miterKeyLineSet(...a).map((l) => l.seg);

/**
 * Keyed miters Task 5 (spec §5): a kerf's lines (`miterKeyLines`), its drawing segments, section void, snap points, the part
 * diagram's note and the Plans key row. A flat case side: length on x, thickness on y, width on z (position 0), the max end
 * mitered across the thickness at 45°, long point on the min face, so the corner's edge runs along the WIDTH.
 */
const CASE = { length: 20, width: 10, thickness: 0.75 };
const MITER: MiterFields = { end: 'max', across: 'thickness', longSide: 'min', ratio: 1 };
const KEY: MiterKey = { id: 'k1', end: 'max', line: 'width', from: 'min', at: 3, kerf: 0.125, depth: 0.3125 };
const OFF: MiterKey = { ...KEY, id: 'k2', at: 9.95, kerf: 0.2 };   // runs past the width face (L = 10)
function mitered(over: Partial<Board> = {}): Board {
  const b = createBoard({ id: 'side', name: 'Side', ...CASE, position: [0, 0, 0] });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(MITER, b) }], ...over };
}
const keyed = (k: MiterKey = KEY, over: Partial<Board> = {}) => mitered({ miterKeys: [k], ...over });
const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const close = (a: readonly number[], b: readonly number[], tol = 1e-9) => a.every((x, i) => Math.abs(x - b[i]!) <= tol);
const inStock = (b: Board, p: V3, tol = 1e-9) => {
  const h = keptHalfSpace(b, b.angleCuts[0]!)!;
  return p[0] >= -tol && p[0] <= b.length + tol && p[1] >= -tol && p[1] <= b.width + tol && p[2] >= -tol && p[2] <= b.thickness + tol && dot(h.n, p) + h.d >= -tol;
};

describe('fixtures are what the tests say', () => {
  it('KEY is fault-free, OFF runs off its face', () => {
    expect(miterKeyFaults(keyed(), KEY)).toEqual([]);
    expect(miterKeyFaults(keyed(OFF), OFF)).toContain('off-face');
  });
});

describe('miterKeyLines (spec §5)', () => {
  it('a clean kerf has 9 segments: two triangles and three edges along `line`, every endpoint a keyPrism vertex', () => {
    const b = keyed();
    const lines = miterKeyLines(b, KEY, true);
    expect(lines).toHaveLength(9);
    const p = keyPrism(b, KEY)!;
    const verts = [...p.near, ...p.far];
    for (const [A, E] of lines) for (const q of [A, E]) expect(verts.some((v) => close(v, q, 0))).toBe(true);
    // Three edges are parallel to `line` (the width axis) and as long as the kerf.
    const along = lines.filter(([A, E]) => Math.abs(E[1] - A[1]) > 1e-9);
    expect(along).toHaveLength(3);
    for (const [A, E] of along) { expect(Math.abs(E[1] - A[1])).toBeCloseTo(KEY.kerf, 12); expect(A[0]).toBeCloseTo(E[0], 12); }
    // The six others are the two triangles' sides, lying in the planes width = at and at + kerf.
    expect(lines.filter(([A, E]) => A[1] === p.near[0][1] && E[1] === p.near[0][1])).toHaveLength(3);
    expect(lines.filter(([A, E]) => A[1] === p.far[0][1] && E[1] === p.far[0][1])).toHaveLength(3);
  });
  it('a faulted kerf draws only segments clipped to the stock: no endpoint outside it, and fewer than a clean one whole', () => {
    const b = keyed(OFF);
    expect(miterKeyInStock(b, OFF)).toBe(false);
    const lines = miterKeyLines(b, OFF, false);
    expect(lines.length).toBeGreaterThan(0);
    // Fewer than the 9 a clean kerf draws: the segments wholly past the width face are dropped, not clipped to a point.
    expect(lines.length).toBeLessThan(miterKeyLines(b, OFF, true).length);
    expect(miterKeyLines(b, OFF, true)).toHaveLength(9);
    for (const [A, E] of lines) { expect(inStock(b, A)).toBe(true); expect(inStock(b, E)).toBe(true); }
    // The unclipped prism has points past the width face.
    const raw = miterKeyLines(b, OFF, true).flat();
    expect(raw.some((q) => !inStock(b, q))).toBe(true);
  });
  it('no usable miter: no lines', () => {
    const b = createBoard({ id: 'p', ...CASE });
    expect(miterKeyLines({ ...b, angleCuts: [] }, KEY, true)).toEqual([]);
  });
  it('outside tags: the edge, the outside-face bottom and the triangles\' P–S sides lie ON the outside face ', () => {
    const b = keyed();
    const p = keyPrism(b, KEY)!;
    const set = miterKeyLineSet(b, KEY, true);
    expect(set.filter((l) => l.outside)).toHaveLength(4);
    // An outside line has both ends on the outside face: the long point's face, thickness = 0 (longSide 'min').
    for (const l of set.filter((x) => x.outside)) { expect(l.seg[0][2]).toBeCloseTo(0, 9); expect(l.seg[1][2]).toBeCloseTo(0, 9); }
    for (const l of set.filter((x) => !x.outside)) expect(l.seg.some((q) => Math.abs(q[2]) > 1e-6)).toBe(true);
    expect(p.near[0][2]).toBeCloseTo(0, 9);
  });
});

describe('drawings (spec §5, inv 47)', () => {
  it('miterKeyDrawingSegments: a clean kerf\'s 9 lines tagged with it; visible-only keeps the 4 on the outside face; a key-free part\'s `[]`', () => {
    const b = keyed();
    const all = miterKeyDrawingSegments(b);
    expect(all).toHaveLength(9);
    expect(all.every((s) => s.id === 'k1')).toBe(true);
    expect(miterKeyDrawingSegments(b, true)).toHaveLength(4);
    expect(miterKeyDrawingSegments(mitered())).toEqual([]);
    expect(miterKeyDrawingSegments(mitered(), true)).toEqual([]);
  });
  it('a faulted kerf draws its clipped lines in either mode', () => {
    const b = keyed(OFF);
    const n = miterKeyLines(b, OFF, false).length;
    expect(miterKeyDrawingSegments(b)).toHaveLength(n);
    expect(miterKeyDrawingSegments(b, true)).toHaveLength(n);
  });
  it('holeDrawingSegments is unchanged by a kerf (drawView takes kerfs through miterKeyDrawingSegments, tagged), and by no kerf', () => {
    const toward = [0, 0, 1];
    expect(holeDrawingSegments(keyed(), toward)).toEqual(holeDrawingSegments(mitered(), toward));
  });
  it('drawView carries the kerf\'s lines tagged `side:key:k1`, and a key-free part carries none', () => {
    const toward: [number, number, number] = [1, 0, 0];
    const view: View = { toward, right: [0, 0, 1], up: [0, 1, 0], title: 'End', rightName: '', upName: '' };
    const b = keyed();
    const d = drawView([b], view);
    const mine = (s: { feature?: string }) => s.feature === 'side:key:k1';
    // From the mitered end (+x; right = z = width, up = y = thickness) the miter face is in view and the outside face is not:
    // the miter-face lines (each triangle's P–Q side, the corner edge P–P and the bottom Q–Q) are VISIBLE; the lines through
    // the wood behind it (each triangle's Q–S side and the outside-face bottom S–S) are HIDDEN. Each split pinned as a set.
    const p = keyPrism(b, KEY)!;
    const [Pn, Qn, Sn] = p.near;
    const [Pf, Qf, Sf] = p.far;
    const flat = (q: readonly number[]) => [q[1]!, q[2]!];   // part-local (length, width, thickness) -> (right, up)
    const same = (got: { a: readonly number[]; b: readonly number[] }[], want: [readonly number[], readonly number[]][]) => {
      expect(got).toHaveLength(want.length);
      const near = (x: readonly number[], y: readonly number[]) => close(x, y, 1e-5);
      for (const [A, E] of want) {
        const [a, e] = [flat(A), flat(E)];
        expect(got.some((g) => (near(g.a, a) && near(g.b, e)) || (near(g.a, e) && near(g.b, a))), JSON.stringify([a, e])).toBe(true);
      }
    };
    same(d.visible.filter(mine), [[Pn, Qn], [Pf, Qf], [Pn, Pf], [Qn, Qf]]);
    same(d.hidden.filter(mine), [[Qn, Sn], [Qf, Sf], [Sn, Sf]]);
    const plain = drawView([mitered()], view);
    expect([...plain.visible, ...plain.hidden].some((s) => s.feature?.includes(':key:'))).toBe(false);
  });
});

describe('section (inv 51)', () => {
  const at6: Section = { axis: 'front', at: 3.05, flip: false };
  const area = (pieces: readonly (readonly (readonly number[])[])[]) => pieces.reduce((s, poly) => {
    let a = 0, bb = 0, c = 0;
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i]!, q = poly[(i + 1) % poly.length]!;
      a += p[1]! * q[2]! - p[2]! * q[1]!; bb += p[2]! * q[0]! - p[0]! * q[2]!; c += p[0]! * q[1]! - p[1]! * q[0]!;
    }
    return s + Math.hypot(a, bb, c) / 2;
  }, 0);
  it('a section through the kerf has its void in the cap: the triangle ½·depth²·tanθ gone', () => {
    const plain = sectionCaps(mitered(), at6)!;
    const cut = sectionCaps(keyed(), at6)!;
    expect(area(plain.pieces) - area(cut.pieces)).toBeCloseTo(0.5 * 0.3125 * 0.3125, 6);
  });
  it('a plane beside the kerf leaves the cap as it was', () => {
    const s: Section = { axis: 'front', at: 6, flip: false };
    expect(area(sectionCaps(keyed(), s)!.pieces)).toBeCloseTo(area(sectionCaps(mitered(), s)!.pieces), 12);
  });
  it('the local cap cache reads the kerfs: an edited depth gives a new cap (same id, same geometryKey)', () => {
    const a = area(sectionCaps(keyed(), at6)!.pieces);
    const b = area(sectionCaps(keyed({ ...KEY, depth: 0.2 }), at6)!.pieces);
    expect(b).toBeGreaterThan(a);
  });
  it('miterKeySignature is \'\' key-free and exact otherwise', () => {
    expect(miterKeySignature(mitered())).toBe('');
    expect(miterKeySignature(keyed())).not.toBe(miterKeySignature(keyed({ ...KEY, depth: 0.31 })));
  });
});

describe('snap points (spec §5, inv 16)', () => {
  it('offers the outside-face and edge vertices (P and S, both ends), never the miter-face bottom Q', () => {
    const b = keyed();
    const p = keyPrism(b, KEY)!;
    const pts = boardSnapPoints(b);
    const has = (q: readonly number[]) => pts.some((s) => close(s.at, W(b, q), 1e-9));
    for (const t of [p.near, p.far]) { expect(has(t[0])).toBe(true); expect(has(t[2])).toBe(true); expect(has(t[1])).toBe(false); }
    expect(boardSnapPoints(mitered()).some((s) => close(s.at, W(b, p.near[2])))).toBe(false);
  });
  it('a faulted kerf offers none in air', () => {
    const b = keyed(OFF);
    const set = miterKeyLineSet(b, OFF, false);
    const pts = boardSnapPoints(b);
    const raw = keyPrism(b, OFF)!;
    for (const q of [...raw.near, ...raw.far].filter((x) => !inStock(b, x))) expect(pts.some((s) => close(s.at, W(b, q)))).toBe(false);
    for (const l of set.filter((x) => x.outside)) expect(pts.some((s) => close(s.at, W(b, l.seg[0])))).toBe(true);
  });
});

describe('the part diagram\'s note and the Plans key (spec §5, inv 19)', () => {
  it('the note\'s line equals miterKeyLine, on the view that draws the miter; a key-free part has no keyNotes key', () => {
    const b = keyed();
    const views = buildDiagrams(b, IMPERIAL);
    const noted = views.filter((v) => v.keyNotes);
    expect(noted).toHaveLength(1);
    expect(noted[0]!.angles.some((a) => a.id === 'm')).toBe(true);
    expect(noted[0]!.keyNotes).toEqual([{ key: 'k1', text: miterKeyLine(b, KEY, IMPERIAL) }]);
    expect(miterKeyLine(b, KEY, IMPERIAL)).toBe('Key 1/8" wide, 5/16" deep, 3" from the width min side, in the miter at the length max end');
    const plain = buildDiagrams(mitered(), IMPERIAL);
    expect(plain.every((v) => !('keyNotes' in v))).toBe(true);
    expect(views.map((v) => v.key)).toEqual(plain.map((v) => v.key));
  });
  it('a kept fault is noted on the bench line', () => {
    expect(miterKeyLine(keyed(OFF), OFF, IMPERIAL)).toContain(' — check: runs off its miter face');
  });
  it('partFeatures adds one `key` row per kerf, `Miter key <kerf>, <depth> deep`, true edge-on to the miter face; key-free adds none', () => {
    const b = keyed();
    const f = partFeatures(b, IMPERIAL).filter((x) => x.key === 'side:key:k1');
    expect(f).toHaveLength(1);
    expect(f[0]!.text).toBe(miterKeyKeyText(KEY, IMPERIAL));
    expect(f[0]!.text).toBe('Miter key 1/8", 5/16" deep');
    expect(f[0]!.tags).toEqual(['side:key:k1']);
    expect(f[0]!.trueNormal).not.toBeNull();
    expect(slotFace(b, 'max')).not.toBeNull();
    expect(partFeatures(mitered(), IMPERIAL).some((x) => x.key.includes(':key:'))).toBe(false);
    expect(partFeatures(keyed(OFF), IMPERIAL).find((x) => x.key === 'side:key:k2')!.text).toContain('check the cut list');
  });
});
