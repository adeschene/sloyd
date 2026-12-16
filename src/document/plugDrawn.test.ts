import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import { cutHoleRims, holeInStock, holeVoid, openPieces, pluggedEnds } from './holeFaults';
import { holePieces, holeRims, pieceRole, type Hole } from './holes';
import { snapPointsFor, toWorld } from './snapPoints';
import { lineFaceHits } from './lineFaces';
import { stockProbe } from './cuts';
import { sectionCaps, type Section } from './section';
import { chooseFace, slopeOf } from './lean';
import { sharedOf } from './links';
import { resolveBoard } from './shapes';
import type { Board, HoleRow, Shape } from './types';

// fu 1085, plug-drawn spec: THE one decider of which counterbores are drawn plugged, and the X-ray void it changes.
// 30 x 12 x 3/4 side, 3/16 through, 3/8 x 3/8 counterbore from the top (plugs.test.ts's ROW); an exit row adds a far-side one.
const ROW: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 2, count: 2, pitch: 4, acrossFrom: 'min', inset: 1, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8 };
const EXIT: HoleRow = { ...ROW, exitHead: 'counterbore', exitHeadDiameter: 3 / 8, exitHeadDepth: 1 / 8 };
const side = (rows: HoleRow[]): Board => createBoard({ id: 's', name: 'Side', length: 30, width: 12, thickness: 0.75, holes: rows });
const holesOf = (b: Board): Hole[] => [...partGeometry(b).holes];
const first = (rows: HoleRow[]) => { const b = side(rows); return { b, h: holesOf(b)[0]! }; };
const roles = (ps: readonly Hole[]) => ps.map(pieceRole);

describe('pluggedEnds (spec §3)', () => {
  it('a plugged mouth counterbore: head only', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    expect(pluggedEnds(b, h)).toEqual({ head: true, exit: false });
  });
  it('an unplugged row: neither', () => {
    const { b, h } = first([ROW]);
    expect(pluggedEnds(b, h)).toEqual({ head: false, exit: false });
  });
  it('exitPlug alone: exit only; both: both', () => {
    const e = first([{ ...EXIT, exitPlug: true }]);
    expect(pluggedEnds(e.b, e.h)).toEqual({ head: false, exit: true });
    const both = first([{ ...EXIT, plug: true, exitPlug: true }]);
    expect(pluggedEnds(both.b, both.h)).toEqual({ head: true, exit: true });
  });
  it('a countersunk mouth (even with a stray plug) with a plugged exit counterbore: exit only', () => {
    const { b, h } = first([{ ...EXIT, head: 'countersink', headDepth: undefined, headAngle: 82, plug: true, exitPlug: true }]);
    expect(pluggedEnds(b, h)).toEqual({ head: false, exit: true });
  });
  it('a hole whose row id matches nothing: neither', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    expect(pluggedEnds(b, { ...h, row: 'pin:x' })).toEqual({ head: false, exit: false });
    expect(pluggedEnds(b, { ...h, row: '' })).toEqual({ head: false, exit: false });
  });
  it('a plugged hole outside the stock: neither (the ghost draws only clean holes)', () => {
    const { b, h } = first([{ ...ROW, plug: true, inset: -1 }]);
    expect(holeInStock(b, h)).toBe(false);
    expect(pluggedEnds(b, h)).toEqual({ head: false, exit: false });
  });
  it('a Definition copy of a plugged part reads its Shape\'s rows', () => {
    const src = side([{ ...ROW, plug: true }]);
    const shape = { id: 'sh', ...sharedOf(src) } as Shape;
    const user = { id: 'u', name: 'U', position: [0, 0, 0] as [number, number, number], rotation: 0 as const, shape: 'sh' };
    const copy = resolveBoard(new Map([['sh', shape]]), user)!;
    expect(pluggedEnds(copy, holesOf(copy)[0]!)).toEqual({ head: true, exit: false });
  });
});

describe('openPieces (spec §3)', () => {
  it('a plugged head: no head piece, the bore kept', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    expect(roles(holePieces(h))).toEqual(['head', 'bore']);
    expect(roles(openPieces(b, h))).toEqual(['bore']);
  });
  it('a plugged exit: no exit piece', () => {
    const { b, h } = first([{ ...EXIT, exitPlug: true }]);
    expect(roles(holePieces(h))).toContain('exit');
    expect(roles(openPieces(b, h))).toEqual(['head', 'bore']);
  });
  it('unplugged: the very pieces of holePieces', () => {
    const { b, h } = first([EXIT]);
    const open = openPieces(b, h);
    expect(open).toEqual(holePieces(h));
    open.forEach((p, i) => expect(p).toBe(holePieces(h)[i]));
  });
});

describe('holeVoid with plugged ends (spec §5)', () => {
  const ringOf = (v: ReturnType<typeof holeVoid>[number], i: 0 | 1) => v.walls[i];
  // Geometry worked out from the row, not read from holeVoid: a ring's radius is its vertices' mean distance from their centroid,
  // a piece's depth the distance between its two rings' centroids.
  const centroid = (r: readonly (readonly number[])[]) => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k]!, 0) / r.length);
  const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const radius = (r: readonly (readonly number[])[]) => { const c = centroid(r); return r.reduce((s, p) => s + dist([...p], c), 0) / r.length; };
  const depth = (w: readonly [readonly (readonly number[])[], readonly (readonly number[])[]]) => dist(centroid(w[0]), centroid(w[1]));
  it('an unplugged exit row: head, bore and exit pieces, as before (literal geometry and caps)', () => {
    const { b, h } = first([EXIT]);
    const v = holeVoid(b, h);
    expect(v).toHaveLength(3);
    const [hd, bo, ex] = v as [typeof v[number], typeof v[number], typeof v[number]];
    // head: 3/8 wide counterbore 3/8 deep; bore 3/16 wide, 3/4 - 3/8 - 1/8 = 1/4 deep; exit 3/8 wide, 1/8 deep.
    expect([radius(hd.walls[0]), radius(hd.walls[1]), depth(hd.walls)].map((x) => +x.toFixed(4))).toEqual([0.1875, 0.1875, 0.375]);
    expect([radius(bo.walls[0]), radius(bo.walls[1]), depth(bo.walls)].map((x) => +x.toFixed(4))).toEqual([0.0938, 0.0938, 0.25]);
    expect([radius(ex.walls[0]), radius(ex.walls[1]), depth(ex.walls)].map((x) => +x.toFixed(4))).toEqual([0.1875, 0.1875, 0.125]);
    // head: a disc at the mouth, an annulus at the step opening onto the bore's mouth ring.
    expect(hd.caps).toEqual([{ outer: hd.walls[0] }, { outer: hd.walls[1], inner: bo.walls[0] }]);
    // bore: open at both ends (into the head and into the exit).
    expect(bo.caps).toEqual([]);
    // exit: a disc at the far face, an annulus at its step opening onto the bore's far ring.
    expect(ex.caps).toEqual([{ outer: ex.walls[0] }, { outer: ex.walls[1], inner: bo.walls[1] }]);
  });
  it('a plugged head (no exit): one piece, the bore, capped at mouth and far end', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    const v = holeVoid(b, h);
    expect(v).toHaveLength(1);
    expect(v[0]!.caps).toEqual([{ outer: ringOf(v[0]!, 0) }, { outer: ringOf(v[0]!, 1) }]);
    expect(v[0]!.walls[0]).toEqual(holeVoid({ ...b, holes: [ROW] }, h)[1]!.walls[0]);
    expect(depth(v[0]!.walls)).toBeCloseTo(0.375, 4); // 3/4 - the 3/8 counterbore: the bore alone
  });
  it('a plugged exit only: the head piece unchanged, the bore ends in a disc, no exit piece', () => {
    const open = first([EXIT]);
    const plugged = first([{ ...EXIT, exitPlug: true }]);
    const o = holeVoid(open.b, open.h);
    const v = holeVoid(plugged.b, plugged.h);
    expect(v).toHaveLength(2);
    expect(v[0]).toEqual(o[0]);
    expect(v[1]!.walls).toEqual(o[1]!.walls);
    expect(v[1]!.caps).toEqual([{ outer: v[1]!.walls[1] }]);
  });
  it('both plugged: the bore alone, capped at both ends', () => {
    const { b, h } = first([{ ...EXIT, plug: true, exitPlug: true }]);
    const v = holeVoid(b, h);
    expect(v).toHaveLength(1);
    expect(v[0]!.caps).toEqual([{ outer: v[0]!.walls[0] }, { outer: v[0]!.walls[1] }]);
  });
});

describe('section caps over a plugged counterbore (spec §4)', () => {
  type P3 = readonly [number, number, number];
  const area = (poly: readonly P3[]) => {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return Math.hypot(x, y, z) / 2;
  };
  const capArea = (b: Board, s: Section): number => {
    const cap = sectionCaps(b, s);
    return cap ? (cap.pieces as P3[][]).reduce((t, p) => t + area(p), 0) : 0;
  };
  // The 30 x 12 x 0.75 side lies flat (length X, thickness Y); its first hole is at x = 2, bored down from the top face. The
  // plane x = 2 is square to the row's `along` axis and passes through the hole's centre.
  const AT: Section = { axis: 'side', at: 2, flip: false };
  const SLAB = 12 * 0.75;
  const BORE = (3 / 16) * 0.375;      // bore: 3/16 wide, 3/8 deep (0.75 - the 3/8 counterbore)
  const HEAD = (3 / 8) * 0.375;       // counterbore: 3/8 wide, 3/8 deep
  it('unplugged: the head and the bore are both cut out of the cap, as today', () => {
    expect(capArea(side([ROW]), AT)).toBeCloseTo(SLAB - BORE - HEAD, 6);
  });
  it('plugged head: the cap keeps the wood over the step, only the bore (3/16) is cut below it', () => {
    expect(capArea(side([{ ...ROW, plug: true }]), AT)).toBeCloseTo(SLAB - BORE, 6);
  });
  it('a plugged exit counterbore: the far-side piece is solid too (head open, bore 1/4 deep)', () => {
    expect(capArea(side([EXIT]), AT)).toBeCloseTo(SLAB - (3 / 16) * 0.25 - HEAD - (3 / 8) * 0.125, 6);
    expect(capArea(side([{ ...EXIT, exitPlug: true }]), AT)).toBeCloseTo(SLAB - (3 / 16) * 0.25 - HEAD, 6);
    expect(capArea(side([{ ...EXIT, plug: true, exitPlug: true }]), AT)).toBeCloseTo(SLAB - (3 / 16) * 0.25, 6);
  });
  it('a toggle of plug gives a different cap on the same board id (the slice cache keys on the flag)', () => {
    const a = capArea(side([ROW]), AT), b = capArea(side([{ ...ROW, plug: true }]), AT), c = capArea(side([ROW]), AT);
    expect(b).toBeGreaterThan(a + HEAD / 2);
    expect(c).toBeCloseTo(a, 12);
  });
  it('a plug over a hole that is not in stock draws open, as today (a plug never hides a fault)', () => {
    // the 3/8 counterbore sits 0.1 from the edge of the part: the head breaks out of the stock.
    const row: HoleRow = { ...ROW, inset: 0.1, station: 2 };
    const b = side([row]);
    expect(holeInStock(b, holesOf(b)[0]!)).toBe(false);
    const plugged = side([{ ...row, plug: true }]);
    expect(holeInStock(plugged, holesOf(plugged)[0]!)).toBe(false);
    // the open cap (head cut through): the board is the fixture's, so the area is the open row's own, not the plugged formula's
    expect(capArea(plugged, AT)).toBeCloseTo(capArea(b, AT), 12);
    expect(capArea(plugged, AT)).toBeLessThan(SLAB - BORE - HEAD / 2);
  });
  it('a plugged head over a POINTED blind bore: the point still cuts the cap below the bore', () => {
    const pointed: HoleRow = { ...ROW, depth: 0.6, point: true };
    const open = capArea(side([pointed]), AT);
    const plugged = capArea(side([{ ...pointed, plug: true }]), AT);
    expect(plugged).toBeCloseTo(open + HEAD, 6);               // exactly the head's rectangle is wood again; the bore and cone stay cut
    expect(capArea(side([{ ...pointed, point: undefined, plug: true }]), AT)).not.toBeCloseTo(plugged, 6);
  });
  it('plugged head: no cap vertex at the head radius from the face to the step (inclusive); the unplugged cap has one', () => {
    // the plane x = 2 holds (y, z); the axis is z = 1, the mouth y = 0.75, the step y = 0.375
    const nearHeadWall = (b: Board) => (sectionCaps(b, AT)!.pieces as P3[][]).flat()
      .filter((p) => Math.abs(Math.abs(p[2] - 1) - 3 / 16) < 1e-3 && p[1] >= 0.375 - 1e-6 && p[1] <= 0.75 + 1e-6);
    expect(nearHeadWall(side([ROW])).length).toBeGreaterThan(0);
    expect(nearHeadWall(side([{ ...ROW, plug: true }]))).toEqual([]);
  });
  describe('a leaning part (buildLeaningPieces)', () => {
    const T12 = slopeOf(12), T8 = slopeOf(8);
    const leg = (rows: HoleRow[]): Board => {
      const base = createBoard({ id: 'lean-leg', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [1.25, 0.5, -2.75], holes: rows });
      return { ...base, lean: { x: T12, z: T8, face: chooseFace(base, T12, T8) } };
    };
    const rowOf = (over: Partial<HoleRow>): HoleRow => ({ id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 10, count: 1, pitch: 4, acrossFrom: 'min', inset: 0.75, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8, ...over });
    // The head-only void as its own headless blind bore: an independent input for what the plug removes from the void.
    const headOnly = rowOf({ head: undefined, headDiameter: undefined, headDepth: undefined, diameter: 3 / 8, depth: 3 / 8 });
    it('the plugged cap equals the unplugged cap plus the head void, on sections that cut the hole', () => {
      // sections swept over the hole's height; the cap must differ from the unplugged one (guard) on at least one
      let cut = 0;
      for (let at = 10.8; at <= 11.4; at += 0.05) {
        const s: Section = { axis: 'top', at, flip: false };
        const none = capArea(leg([]), s), open = capArea(leg([rowOf({})]), s), plugged = capArea(leg([rowOf({ plug: true })]), s), head = capArea(leg([headOnly]), s);
        // unplugged void = head void + bore void (disjoint), so plugged = open + (none - head)
        expect(plugged).toBeCloseTo(open + (none - head), 6);
        if (plugged > open + 1e-6) cut += 1;
      }
      expect(cut).toBeGreaterThan(0);
    });
  });
});

// The plug's own wood in the cap (fu 1100 (a), plug-cap spec §2).
describe('section caps: a picked plug wood (fu 1100 (a))', () => {
  type P3 = readonly [number, number, number];
  const area = (poly: readonly P3[]) => {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return Math.hypot(x, y, z) / 2;
  };
  const sum = (ps: readonly (readonly P3[])[]) => ps.reduce((t, p) => t + area(p), 0);
  const capArea = (b: Board, s: Section) => { const c = sectionCaps(b, s); return c ? sum(c.pieces as P3[][]) : 0; };
  const plugArea = (b: Board, s: Section, wood?: string) => {
    const c = sectionCaps(b, s);
    return sum((c?.plugs ?? []).filter((g) => wood === undefined || g.material === wood).flatMap((g) => g.pieces) as P3[][]);
  };
  const AT: Section = { axis: 'side', at: 2, flip: false };      // x = 2: through the first hole's axis
  const ACROSS: Section = { axis: 'top', at: 0.6, flip: false };  // y = 0.6: across both holes, inside the 3/8 head depth
  const HEAD = (3 / 8) * 0.375;
  const WALNUT: HoleRow = { ...ROW, plug: true, plugMaterial: 'walnut' };

  it('an axial plane: the plug is exactly the head rectangle, in walnut; pieces and outline as the unpicked plug\'s', () => {
    const cap = sectionCaps(side([WALNUT]), AT)!;
    expect(cap.plugs!.map((g) => g.material)).toEqual(['walnut']);
    expect(plugArea(side([WALNUT]), AT)).toBeCloseTo(HEAD, 6);
    const own = sectionCaps(side([{ ...ROW, plug: true }]), AT)!;
    expect(cap.pieces).toEqual(own.pieces);
    expect(cap.outline).toEqual(own.outline);
  });
  it('a plane across the head: the plugs are the head discs the unpicked plug fills (both holes)', () => {
    const filled = capArea(side([{ ...ROW, plug: true }]), ACROSS) - capArea(side([ROW]), ACROSS);
    expect(filled).toBeGreaterThan(0.2);
    expect(plugArea(side([WALNUT]), ACROSS)).toBeCloseTo(filled, 6);
    expect(sectionCaps(side([WALNUT]), ACROSS)!.plugs![0]!.pieces.length).toBeGreaterThanOrEqual(2);
  });
  it('an exit plug, and both: each plugged piece, one wood', () => {
    const exit: HoleRow = { ...EXIT, exitPlug: true, plugMaterial: 'cherry' };
    expect(plugArea(side([exit]), AT, 'cherry')).toBeCloseTo((3 / 8) * 0.125, 6);
    expect(plugArea(side([{ ...exit, plug: true }]), AT, 'cherry')).toBeCloseTo(HEAD + (3 / 8) * 0.125, 6);
  });
  it('two rows in two woods: two groups', () => {
    const b = side([WALNUT, { ...ROW, id: 'r2', inset: 6, plug: true, plugMaterial: 'cherry' }]);
    expect(sectionCaps(b, AT)!.plugs!.map((g) => g.material).sort()).toEqual(['cherry', 'walnut']);
    expect(plugArea(b, AT, 'walnut')).toBeCloseTo(HEAD, 6);
    expect(plugArea(b, AT, 'cherry')).toBeCloseTo(HEAD, 6);
  });
  it('no `plugs` key: no plug, a plug in the part\'s own wood (unpicked or picked), a picked wood on an unplugged row, a faulted row', () => {
    const none = (rows: HoleRow[]) => 'plugs' in sectionCaps(side(rows), AT)!;
    expect(none([ROW])).toBe(false);
    expect(none([{ ...ROW, plug: true }])).toBe(false);
    expect(none([{ ...ROW, plug: true, plugMaterial: 'pine' }])).toBe(false);
    expect(none([{ ...ROW, plugMaterial: 'walnut' }])).toBe(false);
    const faulted: HoleRow = { ...WALNUT, inset: 0.1 };
    expect(holeInStock(side([faulted]), holesOf(side([faulted]))[0]!)).toBe(false);
    expect(none([faulted])).toBe(false);
    expect(none([WALNUT])).toBe(true);    // guard: the fixture does take the key
  });
  it('a bore crossing the plug stays out of it (split off the FINAL pieces)', () => {
    // a 1/8 bore through the width at x = 2, y = 9/16: its axial slice is a 1/8 band across the plug's 3/8 head
    const cross: HoleRow = { id: 'x', face: 'width', from: 'min', diameter: 1 / 8, depth: 'through', along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 1, acrossFrom: 'min', inset: 9 / 16 };
    const b = side([WALNUT, cross]);
    expect(holeInStock(b, holesOf(b).find((h) => h.row === 'r1')!)).toBe(true);
    expect(plugArea(b, AT)).toBeCloseTo(HEAD - (3 / 8) * (1 / 8), 6);
  });
  it('a plane that misses the plug: no `plugs` key', () => {
    expect('plugs' in sectionCaps(side([WALNUT]), { axis: 'top', at: 0.2, flip: false })!).toBe(false);   // below the step
  });
  it('a wood change on the same part id is a new cap (the cache keys on it)', () => {
    expect(sectionCaps(side([WALNUT]), AT)!.plugs![0]!.material).toBe('walnut');
    expect(sectionCaps(side([{ ...WALNUT, plugMaterial: 'cherry' }]), AT)!.plugs![0]!.material).toBe('cherry');
    expect(sectionCaps(side([WALNUT]), AT)!.plugs![0]!.material).toBe('walnut');
  });
  it('the PART\'s material changing on the same id is a new cap (walnut plug: own wood, then not, then own again)', () => {
    const inWood = (m: string) => ({ ...side([WALNUT]), material: m });
    expect('plugs' in sectionCaps(inWood('walnut'), AT)!).toBe(false);
    expect(sectionCaps(inWood('maple'), AT)!.plugs!.map((g) => g.material)).toEqual(['walnut']);
    expect('plugs' in sectionCaps(inWood('walnut'), AT)!).toBe(false);
    // the leaning path's cache too
    const T12 = slopeOf(12), T8 = slopeOf(8);
    const leg = (m: string): Board => {
      const base = createBoard({ id: 'lean-leg-material', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', material: m, position: [1.25, 0.5, -2.75], holes: [{ id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 10, count: 1, pitch: 4, acrossFrom: 'min', inset: 0.75, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8, plug: true, plugMaterial: 'walnut' }] });
      return { ...base, lean: { x: T12, z: T8, face: chooseFace(base, T12, T8) } };
    };
    const at = [10.8, 10.9, 11, 11.1, 11.2, 11.3].find((y) => sectionCaps(leg('maple'), { axis: 'top', at: y, flip: false })?.plugs)!;
    expect(at).toBeDefined();
    const s: Section = { axis: 'top', at, flip: false };
    expect('plugs' in sectionCaps(leg('walnut'), s)!).toBe(false);
    expect(sectionCaps(leg('maple'), s)!.plugs).toBeDefined();
    expect('plugs' in sectionCaps(leg('walnut'), s)!).toBe(false);
  });
  it('a returned plug point mutated does not reach the next call', () => {
    const a = sectionCaps(side([WALNUT]), AT)!;
    const before = a.plugs![0]!.pieces[0]![0]![1];
    (a.plugs![0]!.pieces[0]![0] as number[])[1] = 999;
    expect(sectionCaps(side([WALNUT]), AT)!.plugs![0]!.pieces[0]![0]![1]).toBe(before);
  });
  it('a leaning part: the plug is the head void the plugged cap fills, on sections that cut it', () => {
    const T12 = slopeOf(12), T8 = slopeOf(8);
    const leg = (rows: HoleRow[]): Board => {
      const base = createBoard({ id: 'lean-leg-wood', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [1.25, 0.5, -2.75], holes: rows });
      return { ...base, lean: { x: T12, z: T8, face: chooseFace(base, T12, T8) } };
    };
    const rowOf = (over: Partial<HoleRow>): HoleRow => ({ id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 10, count: 1, pitch: 4, acrossFrom: 'min', inset: 0.75, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8, ...over });
    const headOnly = rowOf({ head: undefined, headDiameter: undefined, headDepth: undefined, diameter: 3 / 8, depth: 3 / 8 });
    let cut = 0;
    for (let at = 10.8; at <= 11.4; at += 0.05) {
      const s: Section = { axis: 'top', at, flip: false };
      const want = capArea(leg([]), s) - capArea(leg([headOnly]), s);
      expect(plugArea(leg([rowOf({ plug: true, plugMaterial: 'walnut' })]), s)).toBeCloseTo(want, 6);
      if (want > 1e-6) cut += 1;
    }
    expect(cut).toBeGreaterThan(0);
  });
});

// The glue line round every plug on the cap (fu 1100 (a), the user's eye: a plug in the part's own wood vanished on the cut).
describe('section caps: the glue line round every plug (fu 1100 (a))', () => {
  type P3 = readonly [number, number, number];
  const len = (segs: readonly (readonly [P3, P3])[] | undefined) => (segs ?? []).reduce((t, [a, b]) => t + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 0);
  const lines = (b: Board, s: Section) => sectionCaps(b, s)!.plugLines as (readonly [P3, P3])[] | undefined;
  const AT: Section = { axis: 'side', at: 2, flip: false };
  const ACROSS: Section = { axis: 'top', at: 0.6, flip: false };
  const OWN: HoleRow = { ...ROW, plug: true };
  it('an axial plane: the head rectangle\'s perimeter, own wood and picked wood alike', () => {
    expect(len(lines(side([OWN]), AT))).toBeCloseTo(4 * (3 / 8), 5);
    expect(lines(side([{ ...OWN, plugMaterial: 'walnut' }]), AT)).toEqual(lines(side([OWN]), AT));
    expect(lines(side([{ ...OWN, plugMaterial: 'pine' }]), AT)).toEqual(lines(side([OWN]), AT));
  });
  it('a plane across the heads: one ring per plug (both holes)', () => {
    const ring = 48 * 2 * (3 / 16) * Math.sin(Math.PI / 48);
    expect(len(lines(side([OWN]), ACROSS))).toBeCloseTo(2 * ring, 6);
  });
  it('an exit plug and a head plug: a rectangle each', () => {
    expect(len(lines(side([{ ...EXIT, plug: true, exitPlug: true }]), AT))).toBeCloseTo(4 * (3 / 8) + 2 * (3 / 8 + 1 / 8), 5);
  });
  it('the pieces and outline are untouched by it (no new snap source)', () => {
    const own = sectionCaps(side([OWN]), AT)!;
    expect(own.outline.length).toBeGreaterThan(0);
    expect(own.pieces.length).toBeGreaterThan(0);
    const keys = Object.keys(own).sort();
    expect(keys).toEqual(['outline', 'pieces', 'plugLines', 'plugPieces']);
  });
  it('a bore crossing the plug: the line goes round what is left of the plug', () => {
    const cross: HoleRow = { id: 'x', face: 'width', from: 'min', diameter: 1 / 8, depth: 'through', along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 1, acrossFrom: 'min', inset: 9 / 16 };
    expect(len(lines(side([OWN, cross]), AT))).toBeCloseTo(2 * 2 * (3 / 8 + 1 / 8), 5);
  });
  it('no `plugLines` key: no plug, a picked wood on an unplugged row, a faulted row, a plane that misses the plug', () => {
    const has = (rows: HoleRow[], s: Section = AT) => 'plugLines' in sectionCaps(side(rows), s)!;
    expect(has([ROW])).toBe(false);
    expect(has([{ ...ROW, plugMaterial: 'walnut' }])).toBe(false);
    expect(has([{ ...OWN, inset: 0.1 }])).toBe(false);
    expect(has([OWN], { axis: 'top', at: 0.2, flip: false })).toBe(false);
    expect(has([OWN])).toBe(true);
  });
  it('a returned line point mutated does not reach the next call', () => {
    const a = sectionCaps(side([OWN]), AT)!;
    const before = a.plugLines![0]![0][1];
    (a.plugLines![0]![0] as number[])[1] = 999;
    expect(sectionCaps(side([OWN]), AT)!.plugLines![0]![0][1]).toBe(before);
  });
  it('a leaning part: the line closes round the plug\'s cut, on every section that cuts it', () => {
    const T12 = slopeOf(12), T8 = slopeOf(8);
    const leg = (rows: HoleRow[]): Board => {
      const base = createBoard({ id: 'lean-leg-line', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [1.25, 0.5, -2.75], holes: rows });
      return { ...base, lean: { x: T12, z: T8, face: chooseFace(base, T12, T8) } };
    };
    const row: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 10, count: 1, pitch: 4, acrossFrom: 'min', inset: 0.75, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8, plug: true };
    let cut = 0;
    for (let at = 10.8; at <= 11.4; at += 0.05) {
      const c = sectionCaps(leg([row]), { axis: 'top', at, flip: false })!;
      const fill = (sectionCaps(leg([{ ...row, plugMaterial: 'walnut' }]), { axis: 'top', at, flip: false })!.plugs ?? []).length > 0;
      expect('plugLines' in c).toBe(fill);
      if (!c.plugLines) continue;
      cut += 1;
      // closed: every endpoint is met an even number of times
      const count = new Map<string, number>();
      for (const [a, b] of c.plugLines) for (const p of [a, b]) { const k = p.map((v) => v.toFixed(6)).join(); count.set(k, (count.get(k) ?? 0) + 1); }
      expect([...count.values()].every((n) => n % 2 === 0)).toBe(true);
      // on the plane
      expect(c.plugLines.every(([a, b]) => Math.abs(a[1] - at) < 1e-9 && Math.abs(b[1] - at) < 1e-9)).toBe(true);
    }
    expect(cut).toBeGreaterThan(0);
  });
});

// Rims and snaps (spec §3, §7). The hole's axis is thickness (index 2); the mouth is at thickness 0.75, `dir` -1.
describe('cutHoleRims and the floor snaps (plug-drawn spec §3, §7)', () => {
  type Seg = [readonly number[], readonly number[]];
  // The segments lying on the plane `depth` in from the mouth, on a circle of radius `r` about the hole's axis: independent of the
  // helpers under test (the geometry is read from the stored row: centre, dir, and the radii).
  const ringAt = (rims: readonly Seg[], h: Hole, depth: number, r: number): Seg[] => rims.filter(([a, b]) =>
    [a, b].every((p) => Math.abs(p[2]! - (h.centre[2]! + h.dir * depth)) < 1e-9
      && Math.abs(Math.hypot(p[0]! - h.centre[0]!, p[1]! - h.centre[1]!) - r) < 1e-9));
  const R = 3 / 16, r = 3 / 32;
  it('an unplugged row: exactly holeRims', () => {
    const { b, h } = first([EXIT]);
    expect(cutHoleRims(b, h)).toEqual(holeRims(h));
  });
  it('a plugged head: the step ring (R at the head depth) goes; the mouth ring and both bore rings stay', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    const rims = cutHoleRims(b, h);
    expect(ringAt(rims, h, 3 / 8, R)).toEqual([]);
    expect(ringAt(rims, h, 0, R)).toHaveLength(48);
    expect(ringAt(rims, h, 3 / 8, r)).toHaveLength(48);
    expect(ringAt(rims, h, 0.75, r)).toHaveLength(48);
    expect(rims).toHaveLength(holeRims(h).length - 48);
    // the open row has the ring (the filter is not vacuous)
    const open = first([ROW]);
    expect(ringAt(cutHoleRims(open.b, open.h), open.h, 3 / 8, R)).toHaveLength(48);
  });
  it('a plugged exit: the exit step ring goes; the far mouth ring and the head\'s rings stay', () => {
    const { b, h } = first([{ ...EXIT, exitPlug: true }]);
    const rims = cutHoleRims(b, h);
    expect(ringAt(rims, h, 0.625, R)).toEqual([]);
    expect(ringAt(rims, h, 0.75, R)).toHaveLength(48);
    expect(ringAt(rims, h, 0, R)).toHaveLength(48);
    expect(ringAt(rims, h, 3 / 8, R)).toHaveLength(48);
    expect(ringAt(rims, h, 0.625, r)).toHaveLength(48);
    expect(rims).toHaveLength(holeRims(h).length - 48);
  });
  it('both plugged: both step rings go', () => {
    const { b, h } = first([{ ...EXIT, plug: true, exitPlug: true }]);
    expect(cutHoleRims(b, h)).toHaveLength(holeRims(h).length - 96);
  });
  it('a plugged hole outside the stock draws its rims open, as today', () => {
    const { b, h } = first([{ ...ROW, plug: true, inset: -1 }]);
    expect(cutHoleRims(b, h)).toEqual(holeRims(h));
  });

  // Is there a face-center snap `t` in from the mouth on this hole's axis? The world point is built from the stored hole alone.
  const hasSnap = (b: Board, h: Hole, t: number): boolean => {
    const c = [...h.centre];
    c[2] = c[2]! + h.dir * t;
    const want = toWorld(b, { length: c[0]!, width: c[1]!, thickness: c[2]! });
    return snapPointsFor(b).some((p) => p.kind === 'face-center' && p.at.every((v, i) => Math.abs(v - want[i]!) < 1e-9));
  };
  it('a plugged head: no snap at the head depth; the mouth and the far face centres stay', () => {
    const open = first([ROW]);
    const plugged = first([{ ...ROW, plug: true }]);
    expect([0, 3 / 8, 0.75].map((t) => hasSnap(open.b, open.h, t))).toEqual([true, true, true]);
    expect([0, 3 / 8, 0.75].map((t) => hasSnap(plugged.b, plugged.h, t))).toEqual([true, false, true]);
  });
  it('a plugged hole outside the stock keeps its floor snap (drawn open)', () => {
    const { b, h } = first([{ ...ROW, plug: true, inset: -1 }]);
    expect(holeInStock(b, h)).toBe(false);
    expect(hasSnap(b, h, 3 / 8)).toBe(true);
  });
  it('a plugged exit: no exit floor snap; the far face centre and the head floor stay', () => {
    const open = first([EXIT]);
    const plugged = first([{ ...EXIT, exitPlug: true }]);
    const at = [0, 3 / 8, 0.625, 0.75];
    expect(at.map((t) => hasSnap(open.b, open.h, t))).toEqual([true, true, true, true]);
    expect(at.map((t) => hasSnap(plugged.b, plugged.h, t))).toEqual([true, true, false, true]);
  });
});

// fu 1100 (e): a plug is wood to the "is this point air?" readers too: guide-line face hits (`lineFaces.ts`) and the lattice's
// stock probe (`cuts.ts` `stockProbe`). The same decider as the views (`pluggedEnds`): a hole not in the stock stays air.
describe('a plug is wood to guide hits and the stock probe (fu 1100 (e))', () => {
  // A guide ray down the hole's axis (or `off` from it along the length), from 1" above the top face to 1" below the bottom,
  // built from the stored hole alone; the hits are reported as depths `t` in from the mouth.
  const depthsOn = (b: Board, h: Hole, off = 0): number[] => {
    const at = (t: number) => toWorld(b, { length: h.centre[0]! + off, width: h.centre[1]!, thickness: h.centre[2]! + h.dir * t });
    const hits = lineFaceHits({ id: 'R', at: at(-1), to: at(1.75) }, b);
    return hits.map((p) => [0, 0.75].find((t) => at(t).every((v, i) => Math.abs(v - p.at[i]!) < 1e-9)) ?? NaN);
  };
  it('a line down the axis: an open row meets neither face; a plugged head gives back the top face', () => {
    const open = first([ROW]);
    const plugged = first([{ ...ROW, plug: true }]);
    expect(depthsOn(open.b, open.h)).toEqual([]);
    expect(depthsOn(plugged.b, plugged.h)).toEqual([0]);
  });
  it('a plugged exit gives back the bottom face; both plugged, both faces', () => {
    const exit = first([{ ...EXIT, exitPlug: true }]);
    const both = first([{ ...EXIT, plug: true, exitPlug: true }]);
    expect(depthsOn(first([EXIT]).b, first([EXIT]).h)).toEqual([]);
    expect(depthsOn(exit.b, exit.h)).toEqual([0.75]);
    expect(depthsOn(both.b, both.h)).toEqual([0, 0.75]);
  });
  it('a line through the counterbore beside the bore: the top face is air open, wood plugged; the bottom is wood either way', () => {
    const open = first([ROW]);
    const plugged = first([{ ...ROW, plug: true }]);
    expect(depthsOn(open.b, open.h, 0.15)).toEqual([0.75]);
    expect(depthsOn(plugged.b, plugged.h, 0.15)).toEqual([0, 0.75]);
  });
  it('a plugged hole outside the stock stays air (drawn open): beside the bore, the top face is no hit', () => {
    const { b, h } = first([{ ...ROW, plug: true, inset: 0.1 }]);
    expect(holeInStock(b, h)).toBe(false);
    expect(depthsOn(b, h, 0.15)).toEqual([0.75]);
  });

  const probeAt = (b: Board, h: Hole, t: number, off = 0) =>
    stockProbe(b)({ length: h.centre[0]! + off, width: h.centre[1]!, thickness: h.centre[2]! + h.dir * t });
  it('the stock probe: the plug\'s face and body are stock, the bore below it is air', () => {
    const open = first([ROW]);
    const plugged = first([{ ...ROW, plug: true }]);
    expect([0, 0.2].map((t) => probeAt(open.b, open.h, t, 0.15))).toEqual([false, false]);
    expect([0, 0.2].map((t) => probeAt(plugged.b, plugged.h, t, 0.15))).toEqual([true, true]);
    expect(probeAt(plugged.b, plugged.h, 0)).toBe(true);
    expect(probeAt(plugged.b, plugged.h, 0.5)).toBe(false);
  });
  it('the stock probe: a plugged exit is stock, its bore above stays air; a hole outside the stock stays air', () => {
    const { b, h } = first([{ ...EXIT, exitPlug: true }]);
    expect(probeAt(b, h, 0.75)).toBe(true);
    expect(probeAt(b, h, 0.7, 0.15)).toBe(true);
    expect(probeAt(b, h, 0.5)).toBe(false);
    expect(probeAt(b, h, 0, 0.15)).toBe(false);
    const out = first([{ ...ROW, plug: true, inset: 0.1 }]);
    expect(probeAt(out.b, out.h, 0, 0.15)).toBe(false);
  });
});


// Every plug's part of the cap, its wood regardless, for Plans' second hatch (fu 1100 (j)).
describe('section caps: every plug\'s pieces (fu 1100 (j))', () => {
  type P3 = readonly [number, number, number];
  const area = (poly: readonly P3[]) => {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return Math.hypot(x, y, z) / 2;
  };
  const sum = (ps: readonly (readonly P3[])[] | undefined) => (ps ?? []).reduce((t, p) => t + area(p), 0);
  const capArea = (b: Board, s: Section) => { const c = sectionCaps(b, s); return c ? sum(c.pieces as P3[][]) : 0; };
  const pieces = (b: Board, s: Section) => sectionCaps(b, s)!.plugPieces as P3[][] | undefined;
  const AT: Section = { axis: 'side', at: 2, flip: false };
  const ACROSS: Section = { axis: 'top', at: 0.6, flip: false };
  const OWN: HoleRow = { ...ROW, plug: true };
  const HEAD = (3 / 8) * (3 / 8);
  it('an axial plane: the head rectangle, own wood and picked wood alike', () => {
    expect(sum(pieces(side([OWN]), AT))).toBeCloseTo(HEAD, 6);
    expect(pieces(side([{ ...OWN, plugMaterial: 'walnut' }]), AT)).toEqual(pieces(side([OWN]), AT));
  });
  it('a picked wood: the same area as its `plugs` fill', () => {
    const c = sectionCaps(side([{ ...OWN, plugMaterial: 'walnut' }]), AT)!;
    expect(sum(c.plugPieces as P3[][])).toBeCloseTo(sum(c.plugs!.flatMap((g) => g.pieces) as P3[][]), 9);
  });
  it('a plane across the heads: both discs', () => {
    const disc = (48 / 2) * (3 / 16) ** 2 * Math.sin((2 * Math.PI) / 48);
    expect(sum(pieces(side([OWN]), ACROSS))).toBeCloseTo(2 * disc, 6);
  });
  it('present exactly when `plugLines` is: no plug, a picked wood unplugged, a faulted row, a plane that misses', () => {
    const cases: [HoleRow[], Section][] = [[[ROW], AT], [[{ ...ROW, plugMaterial: 'walnut' }], AT], [[{ ...OWN, inset: 0.1 }], AT],
      [[OWN], { axis: 'top', at: 0.2, flip: false }], [[OWN], AT], [[OWN], ACROSS]];
    for (const [rows, s] of cases) {
      const c = sectionCaps(side(rows), s)!;
      expect('plugPieces' in c).toBe('plugLines' in c);
    }
    expect('plugPieces' in sectionCaps(side([OWN]), AT)!).toBe(true);
  });
  it('a returned piece point mutated does not reach the next call', () => {
    const a = sectionCaps(side([OWN]), AT)!;
    const before = a.plugPieces![0]![0]![1];
    (a.plugPieces![0]![0] as number[])[1] = 999;
    expect(sectionCaps(side([OWN]), AT)!.plugPieces![0]![0]![1]).toBe(before);
  });
  it('a leaning part, own wood: the head void the plugged cap fills, on every section that cuts it', () => {
    const T12 = slopeOf(12), T8 = slopeOf(8);
    const leg = (rows: HoleRow[]): Board => {
      const base = createBoard({ id: 'lean-leg-pieces', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [1.25, 0.5, -2.75], holes: rows });
      return { ...base, lean: { x: T12, z: T8, face: chooseFace(base, T12, T8) } };
    };
    const rowOf = (over: Partial<HoleRow>): HoleRow => ({ id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 10, count: 1, pitch: 4, acrossFrom: 'min', inset: 0.75, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8, ...over });
    const headOnly = rowOf({ head: undefined, headDiameter: undefined, headDepth: undefined, diameter: 3 / 8, depth: 3 / 8 });
    let cut = 0;
    for (let at = 10.8; at <= 11.4; at += 0.05) {
      const s: Section = { axis: 'top', at, flip: false };
      const want = capArea(leg([]), s) - capArea(leg([headOnly]), s);
      const c = sectionCaps(leg([rowOf({ plug: true })]), s)!;
      expect(sum(c.plugPieces as P3[][] | undefined)).toBeCloseTo(want, 6);
      expect('plugPieces' in c).toBe('plugLines' in c);
      if (want > 1e-6) cut += 1;
    }
    expect(cut).toBeGreaterThan(0);
  });
});
