import { describe, expect, it } from 'vitest';
import workbenchRaw from '../../document/fixtures/simple-workbench.sloyd?raw';
import { EXPLODE_INNER, explodeOffsets } from '../../document/explode';
import { housedDirections, housings, type WayOut } from '../../document/housings';
import { flatDocument, worldParts } from '../../document/tree';
import { groupItems, setMirrored, turnInstance } from '../../document/treeOps';
import { createBoard, migrateDocument } from '../../document/document';
import { designToDocument } from '../../document/generated';
import { partBounds } from '../../document/worldBounds';
import { checkDesign } from '../../document/designCheck';
import type { SloydDocument } from '../../document/types';
import { raisedEdges } from '../../document/angleCuts';
import { endFacing } from '../../document/geometry';
import { findSites } from './sites';
import { applyJoints } from './recipes';
import { defaultChoice } from './choose';
import { pocketFor } from './pocket';

// Explode every joint spec X5, X6 (fu 1142): the HOUSINGS, on what Add joinery makes and on hand-cut pockets. Here and not under
// `document/`: that layer may not import the joinery that cuts them.
type V = readonly number[];
type P = [name: string, at: [number, number, number], size: [number, number, number]];
/** The parts at the coordinates given (`designToDocument` centres a design; the shift is undone, so `carve`'s boxes land). */
const design = (...ps: P[]) => {
  const flat = flatDocument(designToDocument({ name: 'T', parts: ps.map(([name, at, size]) => ({
    name, material: 'pine', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] },
  })) }).doc);
  const by = ps[0]![1].map((v, k) => v - flat.boards[0]!.position[k]!);
  return { ...flat, boards: flat.boards.map((b) => ({ ...b, position: b.position.map((v, k) => v + by[k]!) as [number, number, number] })) };
};
type Flat = ReturnType<typeof design>;
const joined = (doc: Flat, choose: Partial<Record<string, object>> = {}) => {
  const sites = findSites(doc);
  return applyJoints(doc, sites, sites.map((s) => ({ ...defaultChoice(s, doc, sites), ...choose[s.kind] }))).doc;
};
/** Cuts a world box out of the named part (`pocketFor`, the ONE converter). */
const carve = (doc: Flat, name: string, min: [number, number, number], max: [number, number, number]): Flat =>
  ({ ...doc, boards: doc.boards.map((b) => (b.name === name ? { ...b, cuts: [...b.cuts, pocketFor(b, { min, max })] } : b)) });

const extent = (d: SloydDocument) => {
  const bs = worldParts(d).map(partBounds);
  return Math.max(...[0, 1, 2].map((k) => Math.max(...bs.map((b) => b.max[k]!)) - Math.min(...bs.map((b) => b.min[k]!))));
};
/** Every part's move in reaches (0.3 × the piece's largest extent), the floor lift taken off through a part known not to rise. */
const moves = (d: SloydDocument, level: string): Record<string, V> => {
  const o = explodeOffsets(d, 1, 'joints');
  const parts = worldParts(d);
  const lift = o.get(parts.find((b) => b.name === level)!.id)![1];
  const r = 0.3 * extent(d);
  return Object.fromEntries(parts.map((b) => { const v = o.get(b.id)!; return [b.name, [v[0] / r, (v[1] - lift) / r, v[2] / r].map((x) => Math.round(x * 1e6) / 1e6 + 0)]; }));
};
const noOverlap = (d: Flat) => expect(checkDesign(d, { width: null, depth: null, height: null, maxParts: 99 }).filter((v) => v.kind === 'overlap')).toEqual([]);

const BOOKCASE: P[] = [
  ['Back', [0, 0, -0.25], [31.5, 72, 0.25]], ['Left side', [0, 0, 0], [0.75, 72, 11.25]], ['Right side', [30.75, 0, 0], [0.75, 72, 11.25]],
  ['Bottom', [0.75, 0, 0], [30, 0.75, 11.25]], ['Top', [0.75, 71.25, 0], [30, 0.75, 11.25]], ['Shelf', [0.75, 24, 0], [30, 0.75, 11.25]],
];

describe('what Add joinery makes', () => {
  it('a bookcase (dados, rabbets, a rabbeted back): sides out sideways, the back straight off, the top up, the bottom down, the shelf stays', () => {
    const d = joined(design(...BOOKCASE));
    noOverlap(d);
    expect(moves(d, 'Shelf')).toEqual({
      'Back': [0, 0, -1], 'Left side': [-1, 0, 0], 'Right side': [1, 0, 0], 'Bottom': [0, -1, 0], 'Top': [0, 1, 0], 'Shelf': [0, 0, 0],
    });
  });
  it('stopped dados: open at the back, yet the shelf stays (its centre is level with the sides\')', () => {
    const plain = design(...BOOKCASE.filter(([n]) => n === 'Left side' || n === 'Right side' || n === 'Shelf'));
    const sites = findSites(plain);
    const d = applyJoints(plain, sites, sites.map((s) => {
      const at = s.stopEnds.find((e) => e.axis === 2 && e.end === 'max')!;
      return { site: s.id, joint: 'stopped-dado' as const, depth: 0.25, stopAt: at, inset: 0.75 };
    })).doc;
    noOverlap(d);
    // The premise: from one side alone the shelf has a second way out, the back.
    expect(worldParts(d).find((b) => b.name === 'Shelf')!.cuts.length).toBeGreaterThan(0);
    expect(moves(d, 'Shelf')).toEqual({ 'Left side': [-1, 0, 0], 'Right side': [1, 0, 0], 'Shelf': [0, 0, 0] });
  });
  it('the workbench (cut mortises and tenons): rails stay, each leg leaves along both its rails, the butted shelf and top as before', () => {
    const d = joined(flatDocument(migrateDocument(JSON.parse(workbenchRaw))));
    const m = moves(d, 'Front top rail');
    for (const n of Object.keys(m).filter((x) => x.includes('rail'))) expect(m[n], n).toEqual([0, 0, 0]);
    expect(m['Front left leg']).toEqual([-1, 0, -1]);
    expect(m['Back right leg']).toEqual([1, 0, 1]);
    const [j, c] = (['joints', 'centre'] as const).map((mode) => explodeOffsets(d, 1, mode));
    const id = worldParts(d).find((b) => b.name === 'Benchtop')!.id;
    expect(j!.get(id)![0]).toBeCloseTo(c!.get(id)![0]!, 9);
    expect(j!.get(id)![2]).toBeCloseTo(c!.get(id)![2]!, 9);
  });
  it('a tenon set off centre in its rail: still straight out along the tenon, never off its cheeks or shoulders', () => {
    const d = joined(design(['Leg', [0, 0, 0], [1.75, 28, 1.75]], ['Rail', [1.75, 23.5, 1], [18, 3.5, 0.75]]), { 'end-into-face': { joint: 'mortise-tenon', tenonLength: 1, depth: undefined } });
    expect(worldParts(d).find((b) => b.name === 'Rail')!.cuts.length).toBeGreaterThanOrEqual(4);
    expect(housings(worldParts(d), () => false)).toEqual([{ a: 0, b: 1, ways: [{ k: 0, sign: -1 }] }]);
  });
});

describe('hand-cut housings', () => {
  const crossing = () => {
    let d = design(['A', [0, 0, 4], [10, 1, 2]], ['B', [4, 0, 0], [2, 1, 10]]);
    d = carve(d, 'A', [4, 0.5, 4], [6, 1, 6]);      // A keeps its lower half, B its upper
    return carve(d, 'B', [4, 0, 4], [6, 0.5, 6]);
  };
  it('a crossing half-lap lifts apart though the two centres coincide', () => {
    const d = crossing();
    noOverlap(d);
    expect(housings(worldParts(d), () => false)).toEqual([{ a: 0, b: 1, ways: [{ k: 1, sign: -1 }] }]);
    const m = moves(d, 'A');
    expect(m['B']).toEqual([0, 2, 0]);               // A one reach down, B one up, then the floor lift
  });
  it('a drawer bottom grooved into four sides stays; grooved into three and run under the back, it comes out the back', () => {
    const box = (bottomTo: number): Flat => {
      let d = design(['Left', [0, 0, 0], [0.5, 4, 16]], ['Right', [11.5, 0, 0], [0.5, 4, 16]], ['Front', [0.5, 0, 0], [11, 4, 0.5]],
        ['Back', [0.5, bottomTo > 15.75 ? 0.75 : 0, 15.5], [11, bottomTo > 15.75 ? 3.25 : 4, 0.5]], ['Bottom', [0.25, 0.5, 0.25], [11.5, 0.25, bottomTo - 0.25]]);
      for (const [n, x0, x1] of [['Left', 0.25, 0.5], ['Right', 11.5, 11.75]] as const) d = carve(d, n, [x0, 0.5, 0.25], [x1, 0.75, bottomTo]);
      d = carve(d, 'Front', [0.5, 0.5, 0.25], [11.5, 0.75, 0.5]);
      return bottomTo > 15.75 ? d : carve(d, 'Back', [0.5, 0.5, 15.5], [11.5, 0.75, bottomTo]);
    };
    const four = box(15.75);
    noOverlap(four);
    expect(moves(four, 'Bottom')).toEqual({ Left: [-1, 0, 0], Right: [1, 0, 0], Front: [0, 0, -1], Back: [0, 0, 1], Bottom: [0, 0, 0] });
    const three = box(16);
    noOverlap(three);
    expect(moves(three, 'Bottom')['Bottom']).toEqual([0, 0, 1]);
  });
  it('a short cleat at the end of a through dado comes out of it, never along it', () => {
    const d = carve(design(['Side', [0, 0, 0], [0.75, 20, 12]], ['Cleat', [0.5, 8, 11], [10, 0.75, 1]]), 'Side', [0.5, 8, 0], [0.75, 8.75, 12]);
    noOverlap(d);
    expect(housings(worldParts(d), () => false)).toEqual([{ a: 0, b: 1, ways: [{ k: 0, sign: -1 }] }]);
  });
  it.each([
    ['1/4" in 3/4"', 0.75, 0.25, 0], ['3/8" in 3/4"', 0.75, 0.375, 0], ['1/2" in 3/4"', 0.75, 0.5, 0],
    ['6 mm in 18 mm, off the grid', 18 / 25.4, 6 / 25.4, 0.1], ['1/2" in 3/4", off the grid', 0.75, 0.5, 1 / 3],
  ])('a panel rabbeted into a frame on four sides comes straight off the back, however thick: %s', (_n, T, t, o) => {
    const [W, H, w, r] = [16, 20, 2, 0.375];
    let d = design(['L', [o, o, o], [w, H, T]], ['R', [o + W - w, o, o], [w, H, T]], ['Top', [o + w, o + H - w, o], [W - 2 * w, w, T]],
      ['Low', [o + w, o, o], [W - 2 * w, w, T]], ['Panel', [o + w - r, o + w - r, o], [W - 2 * w + 2 * r, H - 2 * w + 2 * r, t]]);
    const pocket: [[number, number, number], [number, number, number]] = [[o + w - r, o + w - r, o], [o + W - w + r, o + H - w + r, o + t]];
    for (const n of ['L', 'R', 'Top', 'Low']) d = carve(d, n, ...pocket);
    noOverlap(d);
    const m = moves(d, 'Panel');
    expect(m['Panel']).toEqual([0, 0, -1]);
    expect([m['L'], m['R'], m['Top']]).toEqual([[-1, 0, 0], [1, 0, 0], [0, 1, 0]]);
  });
  it.each([[2, 1], [3.5, 0.75]])('a frame lapped at its corners pulls apart in its own plane: %s" stiles, %s" thick', (w, t) => {
    let d = design(['L', [0, 0, 0], [w, 20, t]], ['R', [16 - w, 0, 0], [w, 20, t]], ['T', [0, 20 - w, 0], [16, w, t]], ['B', [0, 0, 0], [16, w, t]]);
    for (const [s, x] of [['L', 0], ['R', 16 - w]] as const) for (const [r, y] of [['T', 20 - w], ['B', 0]] as const) {
      d = carve(carve(d, s, [x, y, 0], [x + w, y + w, t / 2]), r, [x, y, t / 2], [x + w, y + w, t]);
    }
    noOverlap(d);
    const o = moves(d, 'L');
    expect([o['L'], o['R'], o['T'], o['B']]).toEqual([[-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0]]);
  });
});

describe('X6: which way out a part takes', () => {
  const [L, R, U, F]: WayOut[] = [{ k: 0, sign: -1 }, { k: 0, sign: 1 }, { k: 1, sign: 1 }, { k: 2, sign: 1 }];
  const none = () => false;
  it('one way out speaks first, and a housing it serves adds nothing though that housing\'s own furthest is another', () => {
    expect(housedDirections([{ ways: [L!, F!], away: [-2, 0, 9] }, { ways: [L!], away: [-2, 0, 0] }], none)).toEqual([L]);
  });
  it('a named joint\'s direction serves a housing the same way', () => {
    const its = [{ ways: [L!, F!], away: [-2, 0, 9] }];
    expect(housedDirections(its, none)).toEqual([F]);
    expect(housedDirections(its, (w) => w.k === 0 && w.sign === -1)).toEqual([]);
  });
  it('of several ways open in every housing, the one furthest from the partners; with none, each its own furthest', () => {
    expect(housedDirections([{ ways: [L!, U!, F!], away: [-1, 5, 1] }, { ways: [L!, U!, F!], away: [-1, 5, 1] }], none)).toEqual([U]);
    expect(housedDirections([{ ways: [L!, F!], away: [-1, 0, 5] }, { ways: [R!, U!], away: [1, 5, 0] }], none)).toEqual([F, U]);
  });
  it('a rabbeted back on ONE side: it leaves sideways, the way it stands furthest from that side, and the side the other way', () => {
    const d = carve(design(['Side', [0, 0, 0], [0.75, 72, 11.25]], ['Back', [0.375, 0, 0], [31, 72, 0.25]]), 'Side', [0.375, 0, 0], [0.75, 72, 0.25]);
    noOverlap(d);
    expect(housings(worldParts(d), none)[0]!.ways).toHaveLength(2);
    expect(moves(d, 'Side')).toEqual({ Side: [-1, 0, 0], Back: [1, 0, 0] });
  });
  it('a strip in a step, open two ways: the way its centre stands off most', () => {
    const d = carve(design(['Step', [0, 0, 0], [10, 2, 2]], ['Strip', [0, 1, 0.5], [10, 1, 1.5]]), 'Step', [0, 1, 0.5], [10, 2, 2]);
    noOverlap(d);
    expect(housings(worldParts(d), none)[0]!.ways).toHaveLength(2);
    const m = moves(d, 'Step');
    expect(m['Strip']!.map((v, k) => v - m['Step']![k]!)).toEqual([0, 2, 0]);
  });
});

describe('what is NOT housed keeps its radial move', () => {
  const same = (d: SloydDocument) => { for (const [id, v] of explodeOffsets(d, 1, 'centre')) explodeOffsets(d, 1, 'joints').get(id)!.forEach((x, k) => expect(x).toBeCloseTo(v[k]!, 9)); };
  it('butted parts, cut or not', () => {
    same(design(...BOOKCASE));
    const d = carve(design(['Side', [0, 0, 0], [0.75, 20, 12]], ['Shelf', [0.75, 8, 0], [10, 0.75, 12]]), 'Side', [0.5, 2, 0], [0.75, 3, 12]);
    expect(housings(worldParts(d), () => false)).toEqual([]);
    same(d);
  });
  it('a part standing clear inside another\'s notch, touching nothing', () => {
    const d = carve(design(['Shelf', [0, 5, 0], [20, 1, 12]], ['Pipe', [8, 0, 0.5], [1, 20, 1]]), 'Shelf', [6, 5, 0], [11, 6, 3]);
    expect(housings(worldParts(d), () => false)).toEqual([]);
  });
  it('a tenon standing in a slot no mortise claims: its flat wood stops at the shoulder, so the two only butt (fu 1240)', () => {
    const post = createBoard({ id: 'p', name: 'Post', length: 20, width: 3, thickness: 1.5, posture: 'upright',
      cuts: [{ id: 'c', face: 'width', from: 'max', across: 'length', offset: 0.5, width: 0.5, depth: 1.5, stopMin: 5, stopMax: 5 }] });
    const rail = createBoard({ id: 'r', name: 'Rail', length: 12, width: 3, thickness: 1, posture: 'on-edge', position: [2, 8, 0.25],
      rectTenons: [{ id: 't', end: 'min', length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25 }] });
    expect(housings([post, rail], () => false)).toEqual([]);
  });
  it('a beveled panel too thick for its groove (a fault, not a joint), and the same one fitted (fu 1240)', () => {
    const side = (p: number) => carve(design(['Side', [0, 0, 0], [0.75, 20, 3]], ['Panel', [0.4375, 2, 0.25], [10, 16, 0.5]]), 'Side', [0.375, 0, 0.25], [0.75, 20, 0.5]).boards.map((b) =>
      (b.name === 'Panel' ? { ...b, angleCuts: raisedEdges(b, endFacing(b, 2, 1), 1.5, p).map((c, i) => ({ id: `a${i}`, ...c })) } : b));
    expect(housings(side(0.25), () => false)).toEqual([]);
    expect(housings(side((0.25 / 1.1875) * 1.5), () => false)).toEqual([{ a: 0, b: 1, ways: [{ k: 0, sign: -1 }] }]);
  });
  it('two parts whose wood overlaps (a fault, not a joint)', () => {
    const d = carve(design(['Side', [0, 0, 0], [0.75, 20, 12]], ['Shelf', [0.25, 8, 0], [10, 0.75, 12]]), 'Side', [0.5, 8, 0], [0.75, 8.75, 12]);
    expect(housings(worldParts(d), () => false)).toEqual([]);
  });
  it('a leaning part, and a pair a named joint claims', () => {
    const d = carve(design(['Side', [0, 0, 0], [0.75, 20, 12]], ['Shelf', [0.5, 8, 0], [10, 0.75, 12]]), 'Side', [0.5, 8, 0], [0.75, 8.75, 12]);
    const parts = worldParts(d);
    expect(housings(parts, () => false)).toHaveLength(1);
    expect(housings(parts, (a, b) => a === 0 && b === 1)).toEqual([]);
    expect(housings([{ ...parts[0]!, lean: { x: 0.1, z: 0, face: 'width' } }, parts[1]!], () => false)).toEqual([]);
  });
});

describe('in an assembly', () => {
  it('turned or mirrored, the joined bookcase comes apart its own way, at INNER weight', () => {
    const flat = joined(design(...BOOKCASE));
    const doc: SloydDocument = { ...migrateDocument(JSON.parse(JSON.stringify(flat))) };
    const post = { ...doc.boards[0]!, id: 'post', name: 'Post', cuts: [], position: [100, 0, 0] as [number, number, number] };
    const grouped = groupItems({ ...doc, boards: [...doc.boards, post] }, null, doc.boards.map((b) => b.id));
    const { doc: g, path } = grouped as { doc: SloydDocument; path: string };
    const own = (d: SloydDocument, n: string) => {
      const o = explodeOffsets(d, 1, 'joints');
      const at = (x: string) => o.get(worldParts(d).find((b) => b.name === x)!.id)!;
      const r = 0.3 * extent(d) * EXPLODE_INNER;
      return at(n).map((v, k) => Math.round(((v - at('Shelf')[k]!) / r) * 1e6) / 1e6 + 0);
    };
    expect(own(g, 'Back')).toEqual([0, 0, -1]);
    expect(own(g, 'Left side')).toEqual([-1, 0, 0]);
    const turned = turnInstance(g, path, 90);
    const [b, l, r] = ['Back', 'Left side', 'Right side'].map((n) => own(turned, n));
    expect(b!.map(Math.abs)).toEqual([1, 0, 0]);
    expect(l!.map(Math.abs)).toEqual([0, 0, 1]);
    expect(l!.map((v, k) => v + r![k]!)).toEqual([0, 0, 0]);
    const mirrored = setMirrored(g, path, true);
    // A mirror swaps the sides' places: each still moves away from the shelf's centre.
    const centreX = (n: string) => { const p = partBounds(worldParts(mirrored).find((x) => x.name === n)!); return (p.min[0]! + p.max[0]!) / 2; };
    expect(Math.sign(own(mirrored, 'Left side')[0]!)).toBe(Math.sign(centreX('Left side') - centreX('Shelf')));
    expect(own(mirrored, 'Left side').map(Math.abs)).toEqual([1, 0, 0]);
  });
});
