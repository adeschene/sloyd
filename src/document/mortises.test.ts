import { createBoard } from './document';
import type { BandType, Board, Dimension, HoleRow, Mortise, Posture, RoundTenon } from './types';
import { holeFaults } from './holeFaults';
import { holeFaultText, socketFaultWords } from './holeText';
import type { V3 } from './angleCuts';
import { chiralPart } from './turnFixtures';
import { mirrorPart } from './frames';
import { toWorld } from './snapPoints';
import { tenonFaults } from './roundTenons';
import { resizeEnd } from './resizeEnd';
import { squareStoolLegs } from './stoolFixture';
import { boardEdges, partGeometry } from './bodies';
import { axisDimensions, endFacing, toWorldOffset } from './geometry';
import { mortiseShapes, mortiseLines, stepLeavesStock } from './mortises';
import { DIMENSION_ORDER } from './geometry';
import { MORTISE_FIELDS, isThrough, mortiseDepth, addedMortiseFaults, builtMortises, insideMortise, mortiseAxis, mortiseFaults, mortiseFrame, copyMortise, hasMortises, lowerMortises, mirrorMortise, mirrorMortises, mortiseValues, mortisesOf, sameMortise, withMortises, hasStep, stepCentre, inMortiseAir, mortiseInStock, mortisePrism, mortiseRegion, shapeRegion, stepPrism } from './mortises';

const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const m1: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 1 };
const m2: Mortise = { ...m1, id: 'm2', tiltAlong: 0.25, tiltAcross: -0.5, twist: 0.125 };

describe('mortises: the stored form (apron tenons spec §3.3)', () => {
  it('lists every field but id in the table', () => {
    expect(Object.keys(MORTISE_FIELDS).sort()).toEqual(['along', 'alongFrom', 'acrossFrom', 'depth', 'face', 'from', 'inset', 'long', 'short', 'station', 'through', 'haunchSide', 'haunchLong', 'haunchDepth', 'tiltAcross', 'tiltAlong', 'twist', 'domino', 'ends', 'material', 'flare', 'pinDiameter', 'pinAt', 'pinFrom', 'pinOffset', 'pinDepth', 'pinSpacing', 'pinStagger', 'pegMaterial'].sort());
  });
  it('a Domino-free mortise keeps its comparable string; the domino tells apart', () => {
    expect(mortiseValues(m1)).toBe('width|min|length|max|3|min|0.5|2|0.25|1|undefined|undefined|undefined');
    expect(sameMortise(m1, { ...m1, domino: '5x30' })).toBe(false);
    expect(sameMortise({ ...m1, domino: '5x30' }, { ...m1, domino: '5x30' })).toBe(true);
  });
  it('a part with no key reads as none; withMortises(b, []) has no key', () => {
    const b = createBoard({ name: 'Leg' });
    expect(mortisesOf(b)).toEqual([]);
    expect(hasMortises(b)).toBe(false);
    const withIt = withMortises(b, [m1, m2]);
    expect(withIt.mortises).toEqual([m1, m2]);
    expect('mortises' in withMortises(withIt, [])).toBe(false);
    expect('mortises' in withMortises(b, [])).toBe(false);
  });
  it('sameMortise tells apart every field (twist and the tilts included) and ignores id', () => {
    expect(sameMortise(m2, { ...m2, id: 'z' } as Mortise)).toBe(true);
    for (const k of Object.keys(MORTISE_FIELDS) as (keyof typeof MORTISE_FIELDS)[]) {
      const v = m2[k];
      const changed = { ...m2, [k]: typeof v === 'number' ? v + 1 : k === 'through' ? true : k === 'face' ? 'thickness' : k === 'along' ? 'width' : v === 'min' ? 'max' : 'min' } as Mortise;
      expect(sameMortise(m2, changed), k).toBe(false);
    }
    expect(sameMortise(m1, { ...m1, twist: 0.5 })).toBe(false);
    expect(copyMortise(m2)).not.toBe(m2);
    expect(mortiseValues(m2)).toBe(mortiseValues(copyMortise(m2)));
  });
});

describe('mortises: mirrors (apron tenons spec §3.3, inv 44)', () => {
  it('mirror along each dimension is its own inverse, exactly', () => {
    for (const d of DIMS) {
      const m = mirrorMortises([m1, m2], d);
      expect(m, d).not.toEqual([m1, m2]);
      expect(mirrorMortises(m, d), d).toEqual([m1, m2]);
    }
  });
  it('flips the flag of d\'s role only; the numbers stay', () => {
    expect(mirrorMortise(m2, 'width')).toEqual({ ...m2, from: 'max' });
    expect(mirrorMortise(m2, 'length')).toEqual({ ...m2, alongFrom: 'min' });
    expect(mirrorMortise(m2, 'thickness')).toEqual({ ...m2, acrossFrom: 'max' });
  });
  it('a drawbore pin\'s pinFrom flips exactly when acrossFrom does (spec D8, fu 711); diameter and pinAt stay; no pin adds no key', () => {
    const pinned: Mortise = { ...m1, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' };
    expect(mirrorMortise(pinned, 'width')).toEqual({ ...pinned, from: 'max' });
    expect(mirrorMortise(pinned, 'length')).toEqual({ ...pinned, alongFrom: 'min' });
    expect(mirrorMortise(pinned, 'thickness')).toEqual({ ...pinned, acrossFrom: 'max', pinFrom: 'max' });
    expect(Object.keys(mirrorMortise(pinned, 'thickness'))).toEqual(Object.keys(pinned));
    for (const d of DIMS) expect(mirrorMortise(mirrorMortise(pinned, d), d), d).toEqual(pinned);
    for (const d of DIMS) expect('pinFrom' in mirrorMortise(m1, d), d).toBe(false);
  });
  it('every face × along pairing: the mirrored part\'s mortise is the world reflection of the original\'s (fu 728; was width/length only)', () => {
    // mirrorPart reflects the world about x = 0 (frames.test); a mortise's prism must follow, corner for corner, whatever role
    // each dimension plays. Off-centre on both axes, so a wrong flag moves it. Tilted and twisted too (the flags' signs).
    const corners = (b: Board) => {
      const s0 = partGeometry(b).mortises[0]!;
      return [...s0.mouth, ...s0.bottom].map((p) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! }));
    };
    let n = 0;
    for (const face of DIMS) for (const along of DIMS.filter((d) => d !== face)) {
      for (const tilt of [{}, { tiltAlong: 0.125, tiltAcross: -0.25, twist: 0.1 }]) {
        const m: Mortise = { id: 'm', face, from: 'max', along, alongFrom: 'min', station: 1.5, acrossFrom: 'min', inset: 1.25, long: 1, short: 0.5, depth: 0.75, ...tilt };
        for (const posture of POSTURES) for (const rotation of [0, 90] as const) {
          const b: Board = { ...createBoard({ id: 'p', length: 20, width: 6, thickness: 4, posture, position: [2, 1, 3] }), rotation, mortises: [m] };
          expect(mortiseFaults(b, m), `${face}/${along} ${posture} ${rotation}`).toEqual([]);
          const want = corners(b).map(([x, y, z]) => [-x, y, z]);
          expect(sameSetTo(corners(mirrorPart(b)), want, 1e-9), `${face}/${along} ${posture} ${rotation} ${'twist' in tilt ? 'tilted' : 'square'}`).toBe(true);
          n += 1;
        }
      }
    }
    expect(n).toBe(6 * 2 * 3 * 2);
  });
  it('an empty list comes back as the same array', () => {
    const e: Mortise[] = [];
    expect(mirrorMortises(e, 'width')).toBe(e);
  });
  it('lowerMortises returns the stored array when nothing changed', () => {
    const stored = [m1, m2];
    for (const d of DIMS) expect(lowerMortises(stored, { mortises: mirrorMortises(stored, d) }, d).mortises, d).toBe(stored);
  });
  it('lowerMortises maps an edit back through the mirror, and a draft with none adds no key', () => {
    const stored = [m1];
    const draft = { mortises: mirrorMortises([{ ...m1, long: 3 }], 'length') };
    expect(lowerMortises(stored, draft, 'length').mortises).toEqual([{ ...m1, long: 3 }]);
    expect('mortises' in lowerMortises(stored, {}, 'length')).toBe(false);
  });
});

// ---- Task 2: geometry and faults (apron tenons spec §3.3, §3.4) ----

const POSTURES: Posture[] = ['flat', 'on-edge', 'upright'];
type P3 = readonly number[];
const sub = (a: P3, b: P3): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const dot = (a: P3, b: P3) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: P3, b: P3): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const norm = (a: P3) => Math.hypot(a[0]!, a[1]!, a[2]!);
/** Two point sets equal to `tol`, each point matched to a distinct nearest partner (sameSet rounds at 1e-9: too coarse). */
function sameSetTo(a: readonly P3[], b: readonly P3[], tol: number): boolean {
  if (a.length !== b.length) return false;
  const used = new Set<number>();
  return a.every((p) => {
    const j = b.findIndex((q, k) => !used.has(k) && norm(sub(p, q)) <= tol);
    if (j < 0) return false;
    used.add(j);
    return true;
  });
}
const solid = (id: string, thickness: number): BandType => ({ id, name: id, kind: 'solid', thickness, lengthAllowance: 0.5, material: 'oak', widthAllowance: 0.0625 });
const tape = (id: string): BandType => ({ id, name: id, kind: 'tape', thickness: 0, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: null });
const corners = (b: Board, m: Mortise) => { const f = mortiseFrame(b, m); return [...f.mouth, ...f.bottom]; };

/** A 28" leg, 1.5" square. */
const post = (over: Partial<Board> = {}) => createBoard({ name: 'Leg', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', ...over });
/** A square mortise into the leg's thickness=0 face, near the max end, centred across. */
const sq: Mortise = { id: 'q', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 25, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const tw: Mortise = { id: 'w', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 7, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.5, depth: 1.25, tiltAlong: 0.3, tiltAcross: -0.2, twist: 0.4 };

describe('mortiseFrame (apron tenons spec §3.3)', () => {
  it('a square mortise on an unleaned post is an axis-aligned box', () => {
    const f = mortiseFrame(post(), sq);
    expect(f.axis).toEqual([0, 0, 1]);
    expect(mortiseAxis(post(), sq)).toEqual([0, 0, 1]);
    expect(f.centre).toEqual([25, 0.75, 0]);
    // −long−short, +long−short, +long+short, −long+short: long along +length, short = axis × long = +width.
    expect(f.mouth).toEqual([[24, 0.625, 0], [26, 0.625, 0], [26, 0.875, 0], [24, 0.875, 0]]);
    expect(f.bottom).toEqual([[24, 0.625, 1], [26, 0.625, 1], [26, 0.875, 1], [24, 0.875, 1]]);
    // From the max face, measured from the max end: the same box mirrored.
    const g = mortiseFrame(post(), { ...sq, from: 'max', alongFrom: 'max', station: 3 });
    expect(sameSetTo([...g.mouth, ...g.bottom], [[24, 0.625, 1.5], [26, 0.625, 1.5], [26, 0.875, 1.5], [24, 0.875, 1.5], [24, 0.625, 0.5], [26, 0.625, 0.5], [26, 0.875, 0.5], [24, 0.875, 0.5]], 0)).toBe(true);
  });
  it('the bottom is parallel to the face: every generator is depth along the axis', () => {
    const b = chiralPart('flat');
    for (const m of [tw, { ...tw, from: 'max' as const, alongFrom: 'max' as const, acrossFrom: 'max' as const }]) {
      const f = mortiseFrame(b, m);
      expect(Math.abs(norm(f.axis) - 1)).toBeLessThan(1e-15);
      f.mouth.forEach((p, i) => {
        expect(p[1]).toBe(m.from === 'min' ? 0 : b.width); // the mouth lies ON the face plane, exactly
        const g = sub(f.bottom[i]!, p);
        for (let k = 0; k < 3; k += 1) expect(Math.abs(g[k]! - m.depth! * f.axis[k]!)).toBeLessThan(1e-12);
      });
    }
  });
  it('twist turns the section about the axis by atan(twist)', () => {
    const b = chiralPart('flat');
    const f = mortiseFrame(b, tw);
    // e0: the flag-relative along direction (+length here) made square to the axis; e1 = axis × e0.
    const ea: V3 = [1, 0, 0];
    const e0raw = sub(ea, f.axis.map((x) => x * dot(ea, f.axis)));
    const e0 = e0raw.map((x) => x / norm(e0raw)) as V3;
    const e1 = cross(f.axis, e0);
    expect(Math.abs(dot(f.long, f.axis))).toBeLessThan(1e-15);
    expect(Math.abs(norm(f.long) - 1)).toBeLessThan(1e-15);
    expect(Math.abs(Math.atan2(Math.abs(dot(f.long, e1)), dot(f.long, e0)) - Math.atan(0.4))).toBeLessThan(1e-12);
    const s = cross(f.axis, f.long);
    for (let k = 0; k < 3; k += 1) expect(Math.abs(f.short[k]! - s[k]!)).toBeLessThan(1e-15);
    // The mouth's sides follow the section: corner 1 − corner 0 is long slid onto the face, so square to short.
    expect(Math.abs(dot(cross(sub(f.mouth[1]!, f.mouth[0]!), f.long), f.axis))).toBeLessThan(1e-12);
  });
  it('mirror equivariance on chiralPart: reflecting along d is mirrorMortise(m, d)', () => {
    const allMax: Mortise = { ...tw, from: 'max', alongFrom: 'max', acrossFrom: 'max' };
    for (const posture of POSTURES) {
      const b = chiralPart(posture);
      for (const m of [tw, allMax]) {
        for (const d of DIMS) {
          const i = DIMS.indexOf(d);
          const want = corners(b, m).map((p) => { const q = [...p]; q[i] = b[d] - q[i]!; return q; });
          const got = corners(b, mirrorMortise(m, d));
          expect(sameSetTo(got, want, 1e-12), `${posture} ${m.from} ${d}`).toBe(true);
        }
      }
    }
  });
  it('insideMortise is the strict interior', () => {
    const b = post();
    const f = mortiseFrame(b, sq);
    expect(insideMortise(b, sq, [25, 0.75, 0.5])).toBe(true);
    expect(insideMortise(b, sq, [25, 0.75, 0])).toBe(false); // on the mouth
    expect(insideMortise(b, sq, [25, 0.75, 1])).toBe(false); // on the bottom
    expect(insideMortise(b, sq, [26, 0.75, 0.5])).toBe(false); // on a short side
    expect(insideMortise(b, sq, [25, 0.875, 0.5])).toBe(false); // on a long side
    expect(insideMortise(b, sq, f.centre)).toBe(false); // the mouth's centre, on the face
    expect(insideMortise(chiralPart('flat'), tw, mortiseFrame(chiralPart('flat'), tw).centre)).toBe(false);
    const ft = mortiseFrame(chiralPart('flat'), tw);
    const mid = [...ft.mouth, ...ft.bottom].reduce<number[]>((s, p) => s.map((x, k) => x + p[k]! / 8), [0, 0, 0]) as V3;
    expect(insideMortise(chiralPart('flat'), tw, mid)).toBe(true);
  });
});

describe('mortiseFaults (apron tenons spec §3.4)', () => {
  it('a sound mortise has none, and builtMortises keeps every mortise', () => {
    const b = post({ mortises: [sq] });
    expect(mortiseFaults(b, sq)).toEqual([]);
    const bad = { ...sq, id: 'bad', long: 0 };
    const c = post({ mortises: [sq, bad] });
    expect(builtMortises(c)).toEqual([sq, bad]);
  });
  it('size: a zero long, short or depth', () => {
    expect(mortiseFaults(post(), { ...sq, long: 0 })).toEqual(['size']);
    expect(mortiseFaults(post(), { ...sq, short: 0 })).toEqual(['size']);
    expect(mortiseFaults(post(), { ...sq, depth: 0 })).toEqual(['size']);
  });
  it('tilt: past 45°', () => {
    const block = createBoard({ name: 'Block', length: 28, width: 4, thickness: 4 });
    const m: Mortise = { ...sq, inset: 2, long: 1, depth: 0.5, station: 14 };
    expect(mortiseFaults(block, { ...m, tiltAlong: Math.tan((44 * Math.PI) / 180) })).toEqual([]);
    expect(mortiseFaults(block, { ...m, tiltAlong: Math.tan((46 * Math.PI) / 180) })).toEqual(['tilt']);
  });
  it('off-flat: a mouth past the face\'s edge (and so out of the stock: breaks-out too)', () => {
    expect(mortiseFaults(post(), { ...sq, inset: 0.125 })).toEqual([]); // tangent to the edge
    expect(mortiseFaults(post(), { ...sq, inset: 0.1 })).toEqual(['off-flat', 'breaks-out']);
  });
  it('off-flat: a mouth on an angle cut\'s removed side, or reaching a rectangular cut', () => {
    // An end miter on the max end: 3" of waste at the thickness=0 face, none at the back (length > 25 is gone at the mouth).
    const mitred = post({ angleCuts: [{ id: 'a', kind: 'miter', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, 3], [1.5, 0]] }] });
    expect(mortiseFaults(mitred, { ...sq, station: 22 })).toEqual([]);
    expect(mortiseFaults(mitred, sq)).toEqual(['off-flat', 'breaks-out']);
    // A dado across the back face reaching the mortise's bottom from below: the prism meets its air.
    const dado = (depth: number) => post({ cuts: [{ id: 'c', face: 'thickness', from: 'max', across: 'width', offset: 24.5, width: 1, depth, stopMin: 0, stopMax: 0 }] });
    expect(mortiseFaults(dado(0.25), sq)).toEqual([]);
    expect(mortiseFaults(dado(0.5), sq)).toEqual(['off-flat']); // its floor ON the bottom: zero skin (holes' rule R3)
    expect(mortiseFaults(dado(0.75), sq)).toEqual(['off-flat']);
  });
  it('breaks-out: a depth past the far face (zero skin breaks out)', () => {
    expect(mortiseFaults(post(), { ...sq, depth: 1.25 })).toEqual([]);
    expect(mortiseFaults(post(), { ...sq, depth: 1.5 })).toEqual(['breaks-out']);
    expect(mortiseFaults(post(), { ...sq, depth: 1.6 })).toEqual(['breaks-out']);
  });
  it('meets: two mortises from adjacent faces overlapping by 1/32" meet; 1/32" apart they do not', () => {
    const a: Mortise = { id: 'a', face: 'thickness', from: 'min', along: 'length', alongFrom: 'max', station: 2, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 1 };
    const b = (depth: number): Mortise => ({ id: 'b', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 2, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth });
    const over = post({ mortises: [a, b(0.375 + 1 / 32)] });
    expect(mortiseFaults(over, a)).toEqual(['meets']);
    expect(mortiseFaults(over, b(0.375 + 1 / 32))).toEqual(['meets']);
    const apart = post({ mortises: [a, b(0.375 - 1 / 32)] });
    expect(mortiseFaults(apart, a)).toEqual([]);
    expect(mortiseFaults(apart, b(0.375 - 1 / 32))).toEqual([]);
  });
  it('meets: a pair separated only across an edge-edge axis does not meet (the SAT\'s cross-product axes)', () => {
    // Found by search: no face normal of either prism separates them, but a cross product of one edge from each does.
    const a: Mortise = { id: 'a', face: 'thickness', from: 'min', along: 'length', alongFrom: 'max', station: 2, acrossFrom: 'min', inset: 0.5625, long: 0.9375, short: 0.25, depth: 0.578125, tiltAlong: -0.109375, tiltAcross: -0.296875, twist: -0.5 };
    const b: Mortise = { id: 'b', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 1.71875, acrossFrom: 'min', inset: 0.859375, long: 1.15625, short: 0.25, depth: 0.328125, tiltAlong: 0.4375, tiltAcross: -0.40625, twist: -0.390625 };
    const leg = post({ mortises: [a, b] });
    const [ca, cb] = [corners(leg, a), corners(leg, b)];
    const edges = (m: Mortise) => { const f = mortiseFrame(leg, m); return [f.axis, sub(f.mouth[1], f.mouth[0]), sub(f.mouth[3], f.mouth[0])]; };
    const separates = (n: V3) => {
      const pa = ca.map((p) => dot(p, n)); const pb = cb.map((p) => dot(p, n));
      return Math.max(...pa) < Math.min(...pb) - 1e-9 || Math.max(...pb) < Math.min(...pa) - 1e-9;
    };
    const [ea, eb] = [edges(a), edges(b)];
    const faceNormals = [ea, eb].flatMap((es) => [cross(es[0]!, es[1]!), cross(es[0]!, es[2]!), cross(es[1]!, es[2]!)]);
    expect(faceNormals.some(separates)).toBe(false);
    expect(ea.some((x) => eb.some((y) => separates(cross(x, y))))).toBe(true); // disjoint: a separating plane exists
    expect(mortiseFaults(leg, a)).toEqual([]);
    expect(mortiseFaults(leg, b)).toEqual([]);
  });
  it('meets: a tilted blind bore reaching a mortise only past its bottom disc\'s centre plane (reach + r·sin θ)', () => {
    // r 1/4, bit (0.75, 1, 0): sin θ 0.6, reach 0.5 / 1.25 = 0.4; the disc's deepest point is width 0.55 at length 10.1.
    const bore = { id: 'h', face: 'width' as const, from: 'min' as const, diameter: 0.5, depth: 0.5, along: 'length' as const, alongFrom: 'min' as const, station: 10, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.75, tiltAlong: 0.75 };
    const m = (depth: number): Mortise => ({ id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 10.1, acrossFrom: 'min', inset: 0.75, long: 1, short: 0.25, depth });
    expect(mortiseFaults(post({ holes: [bore] }), m(1.5 - 0.6))).toEqual([]); // bottom at width 0.6
    expect(mortiseFaults(post({ holes: [bore] }), m(1.5 - 0.5))).toEqual(['meets']); // bottom at width 0.5 < 0.55
  });
  it('meets: a hole\'s bore (square or tilted), judged as its bounding prism along the bit', () => {
    const hole = (inset: number, tilt?: number) => ({ id: 'h', face: 'width' as const, from: 'min' as const, diameter: 0.25, depth: 0.75, along: 'length' as const, alongFrom: 'min' as const, station: 25, count: 1, pitch: 0, acrossFrom: 'min' as const, inset, ...(tilt ? { tiltAcross: tilt } : {}) });
    // The mortise spans thickness [0, 1] and width [0.625, 0.875]; the bore runs in along width to 0.75 at thickness `inset`.
    expect(mortiseFaults(post({ holes: [hole(1.25)] }), sq)).toEqual([]);
    expect(mortiseFaults(post({ holes: [hole(1)] }), sq)).toEqual(['meets']);
    // Tilted toward the mortise's thickness range: square at 1.375 it clears; tilted down it reaches.
    expect(mortiseFaults(post({ holes: [hole(1.375)] }), sq)).toEqual([]);
    expect(mortiseFaults(post({ holes: [hole(1.375, -0.6)] }), sq)).toEqual(['meets']);
  });
  it('off-flat: a mortise reaching a round tenon\'s zone, and tenonFaults names the mortise', () => {
    const t: RoundTenon = { id: 't', end: 'max', diameter: 0.75, length: 1.5 };
    const m: Mortise = { ...sq, station: 26 };
    const b = post({ tenons: [t], mortises: [m] });
    expect(mortiseFaults(b, m)).toEqual(['off-flat']);
    expect(tenonFaults(b, t)).toEqual([{ kind: 'meets-feature', feature: 'mortise' }]);
    // Clear of the zone [26.5, 28]: neither side faults.
    const clear = { ...sq, station: 25.5 - 1e-6 };
    const c = post({ tenons: [t], mortises: [clear] });
    expect(mortiseFaults(c, clear)).toEqual([]);
    expect(tenonFaults(c, t)).toEqual([]);
  });
  it('off-flat: a mortise entering through a banded side', () => {
    const m: Mortise = { ...sq, face: 'width', acrossFrom: 'min', inset: 0.75 };
    const banded = post({ bands: [{ side: { across: 'width', from: 'min' }, type: 'x' }] });
    expect(mortiseFaults(post(), m)).toEqual([]);
    expect(mortiseFaults(banded, m)).toEqual(['off-flat']);
    expect(mortiseFaults(banded, m, [solid('x', 0.25)])).toEqual(['off-flat']);
    expect(mortiseFaults(banded, m, [tape('x')])).toEqual(['off-flat']); // tape has no strip; the mouth is still in it
  });
  it('off-flat: a band strip on an adjacent side reached by the prism (with types: by its strip; without: any band)', () => {
    // sq spans width [0.625, 0.875]; a 1/2" strip on the width=0 side is [0, 0.5]; moved to inset 0.5 it spans [0.375, 0.625].
    const banded = post({ bands: [{ side: { across: 'width', from: 'min' }, type: 'x' }] });
    const near: Mortise = { ...sq, inset: 0.5 };
    expect(mortiseFaults(banded, sq, [solid('x', 0.5)])).toEqual([]);
    expect(mortiseFaults(banded, near, [solid('x', 0.5)])).toEqual(['off-flat']);
    expect(mortiseFaults(banded, { ...sq, inset: 0.625 }, [solid('x', 0.5)])).toEqual([]); // tangent to the strip in-plane
    // Without types the strip is unknown: any band faults (never an under-report), even the clear one.
    expect(mortiseFaults(banded, sq)).toEqual(['off-flat']);
    // A band whose type is not among those passed: unknown strip, so it faults too.
    expect(mortiseFaults(banded, sq, [solid('other', 0.5)])).toEqual(['off-flat']);
  });
  it('off-flat: a bottom reaching a banded far side (touching is zero skin)', () => {
    // Into the width=0 face; a 1/4" strip on the width=1.5 side is [1.25, 1.5].
    const m = (depth: number): Mortise => ({ ...sq, face: 'width', inset: 0.75, depth });
    const banded = post({ bands: [{ side: { across: 'width', from: 'max' }, type: 'x' }] });
    expect(mortiseFaults(banded, m(1), [solid('x', 0.25)])).toEqual([]);
    expect(mortiseFaults(banded, m(1.25), [solid('x', 0.25)])).toEqual(['off-flat']);
    expect(mortiseFaults(banded, m(1.3), [solid('x', 0.25)])).toEqual(['off-flat']);
    expect(mortiseFaults(banded, m(1))).toEqual(['off-flat']);
  });
  it('size: a non-finite placement is a fault, never a silent []', () => {
    for (const k of ['station', 'inset', 'twist', 'tiltAlong', 'tiltAcross'] as const) {
      const f = mortiseFaults(post(), { ...sq, [k]: Number.NaN });
      expect(f[0], k).toBe('size');
    }
    expect(mortiseFaults(post(), { ...sq, station: Number.POSITIVE_INFINITY })).toEqual(['size']);
  });
});

describe('holeFaults faults a bore meeting a mortise (apron tenons spec §6, inv 50: the ONE strict hole decider)', () => {
  // A 1.5" leg, 28 long; a 1/4" x 1-1/2" mortise 1" deep into its +X (width max) face, centred 20 up and on the thickness.
  const M: Mortise = { id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 20, acrossFrom: 'min', inset: 0.75, long: 1.5, short: 0.25, depth: 1 };
  const leg = createBoard({ name: 'Leg', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', mortises: [M] });
  /** A 1/4" blind bore `depth` deep into the leg's thickness-min face at `station` up and centred across the width (the
   *  mortise's thickness span is 0.625–0.875). */
  const bore = (station: number, depth = 0.75): HoleRow => ({ id: 'h', face: 'thickness', from: 'min', diameter: 0.25, depth, along: 'length', alongFrom: 'min', station, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 });
  const kinds = (r: HoleRow) => holeFaults({ ...leg, holes: [r] }, r).map((f) => f.kind);

  it('a bore into the mortise\'s prism: `meets-mortise`; one clear of it: no fault; touching meets (conservative)', () => {
    expect(mortiseFaults(leg, M)).toEqual([]);
    expect(kinds(bore(20))).toEqual(['meets-mortise']);
    expect(kinds(bore(10))).toEqual([]);
    // A bore whose bottom lies exactly on the mortise's side wall touches it; one stopping short does not.
    expect(kinds(bore(20, 0.625))).toEqual(['meets-mortise']);
    expect(kinds(bore(20, 0.5))).toEqual([]);
  });

  it('the words: the cut-list line, a socket\'s verb and the store\'s refusal', () => {
    const f = holeFaults({ ...leg, holes: [bore(20)] }, bore(20))[0]!;
    expect(holeFaultText(f, bore(20))).toBe('hole 1 meets a mortise');
    expect(socketFaultWords(f)).toBe('meet a mortise');
  });
});

describe('resizeEnd keeps mortises (fu 721)', () => {
  /** Part-local point → world, through the axis helpers (inv 44). */
  const world = (b: Board, p: V3): V3 => [0, 1, 2].map((k) => {
    const d = axisDimensions(b)[k]!;
    return b.position[k]! + toWorldOffset(b, k, p[['length', 'width', 'thickness'].indexOf(d)]!);
  }) as V3;
  const worldVerts = (b: Board) => mortiseShapes(b).map((s) => [...s.mouth, ...s.bottom].map((p) => world(b, p)));

  it("resizeEnd keeps every mortise's world prism (square, tilted, twisted) to 1e-9", () => {
    const a: Mortise = { ...sq, id: 'a', station: 3, alongFrom: 'min' };
    const c: Mortise = { ...tw, id: 'c', alongFrom: 'max', station: 5 };
    const e: Mortise = { ...tw, id: 'e', acrossFrom: 'max', station: 12, inset: 0.5, tiltAlong: -0.25, twist: -0.2 };
    for (const side of [-1, 1] as const) for (let k = 0; k < 3; k++) {
      const b = post({ rotation: 90, mortises: [a, c, e] });
      // A mortise entering the moving end face moves with it (it is in a tenon's zone; Task 3 refuses before it); skip it.
      const d = axisDimensions(b)[k]!;
      const end = endFacing(b, k, side);
      const kept = [a, c, e].map((m) => !(m.face === d && m.from === end));
      const before = worldVerts(b).filter((_, i) => kept[i]);
      resizeEnd(b, k, side, 0.5);
      const after = worldVerts(b).filter((_, i) => kept[i]);
      expect(after.length).toBeGreaterThanOrEqual(1);
      after.forEach((vs, i) => vs.forEach((p, j) => p.forEach((x, n) => expect(Math.abs(x - before[i]![j]![n]!)).toBeLessThan(1e-9))));
    }
  });
});

describe('addedMortiseFaults (hand-placed tenons spec §4: an edit is refused only for what it adds)', () => {
  it('a mortise new in `after` has all its faults added; a kept fault is not added again; a new kind is', () => {
    const bad: Mortise = { ...sq, inset: 0.1 };
    expect(addedMortiseFaults(post(), post({ mortises: [bad] }), 'q')).toEqual(['off-flat', 'breaks-out']);
    const kept = post({ mortises: [bad] });
    expect(addedMortiseFaults(kept, post({ mortises: [{ ...bad, station: 22 }] }), 'q')).toEqual([]);
    expect(addedMortiseFaults(kept, post({ mortises: [{ ...bad, long: 0 }] }), 'q')).toEqual(['size']);
    expect(addedMortiseFaults(kept, post(), 'q')).toEqual([]);
  });
});

describe('through mortises (through-tenons spec §4.1, schema 38)', () => {
  const thr = (m: Mortise): Mortise => { const { depth: _d, ...rest } = m; return { ...rest, through: true }; };
  const face = (_b: Board, m: Mortise) => DIMENSION_ORDER.indexOf(m.face) as 0 | 1 | 2;
  const leg = (): Board => createBoard({ name: 'Leg', length: 29, width: 3.5, thickness: 1.5 });

  it('a blind mortise reads its stored depth; a square through one reads the face-to-face distance, exactly', () => {
    const b = leg();
    const sq: Mortise = { ...m1, face: 'thickness', along: 'length', alongFrom: 'max' };
    expect(mortiseDepth(b, sq)).toBe(1);
    const t = thr(sq);
    expect(isThrough(t)).toBe(true);
    expect(isThrough(sq)).toBe(false);
    expect(mortiseDepth(b, t)).toBe(1.5);
  });
  it('a tilted through mortise: b[face] / |axis[face]|, and every mouth-to-bottom edge that long', () => {
    const b = leg();
    const t = thr({ ...m2, face: 'thickness', along: 'length', alongFrom: 'max' });
    const d = mortiseDepth(b, t);
    expect(d).toBe(b.thickness / Math.abs(mortiseAxis(b, t)[face(b, t)]!));
    expect(d).toBeGreaterThan(b.thickness);
    const fr = mortiseFrame(b, t);
    for (let i = 0; i < 4; i += 1) expect(Math.hypot(...fr.bottom[i]!.map((x, k) => x - fr.mouth[i]![k]!) as V3)).toBeCloseTo(d, 9);
    // the bottom lies on the opposite face's plane
    for (const p of fr.bottom) expect(p[face(b, t)]).toBeCloseTo(t.from === 'min' ? b.thickness : 0, 9);
  });
  it('the mortise frame of a through mortise equals a blind one of the derived depth', () => {
    const b = leg();
    const t = thr({ ...m1, face: 'thickness', along: 'length', alongFrom: 'max' });
    expect(mortiseFrame(b, t)).toEqual(mortiseFrame(b, { ...t, through: undefined, depth: 1.5 } as Mortise));
  });
  it('the old strings are unchanged for a field-free entry; through is appended by name only when present', () => {
    expect(mortiseValues(m1)).toBe('width|min|length|max|3|min|0.5|2|0.25|1|undefined|undefined|undefined');
    expect(mortiseValues(m2)).toBe('width|min|length|max|3|min|0.5|2|0.25|1|0.25|-0.5|0.125');
    expect(mortiseValues(thr(m1))).toBe('width|min|length|max|3|min|0.5|2|0.25|undefined|undefined|undefined|undefined|through=true');
    expect(sameMortise(m1, { ...m1, through: true })).toBe(false);
  });
  it('mirrors keep through and never add a depth; lower is the exact inverse', () => {
    const t = thr(m2);
    for (const d of DIMS) {
      const mm = mirrorMortise(t, d);
      expect(mm.through, d).toBe(true);
      expect('depth' in mm, d).toBe(false);
      expect(mirrorMortise(mm, d), d).toEqual(t);
      const draft = { mortises: mirrorMortises([t], d) };
      expect(lowerMortises([t], draft, d).mortises, d).toEqual([t]);
    }
  });
});

describe('a through mortise\'s exit and faults (through-tenons spec §4.1, §7.1)', () => {
  const thr = (m: Mortise): Mortise => { const { depth: _d, ...rest } = m; return { ...rest, through: true }; };
  const t = thr(sq);
  const mitreMax = (): Board => post({ angleCuts: [{ id: 'a', kind: 'miter', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, 3], [1.5, 0]] }] });

  it('a square through mortise is fault-free; its exit lies exactly on the opposite plane', () => {
    expect(mortiseFaults(post(), t)).toEqual([]);
    const f = mortiseFrame(post(), t);
    f.bottom.forEach((p) => expect(Object.is(p[2], 1.5)).toBe(true));
    const g = mortiseFrame(post(), { ...t, from: 'max' });
    g.bottom.forEach((p) => expect(Object.is(p[2], 0)).toBe(true));
    expect(mortiseFaults(post(), { ...t, from: 'max' })).toEqual([]);
  });
  it('the same mortise blind at depth = the thickness still breaks out (zero skin unchanged)', () => {
    expect(mortiseFaults(post(), { ...sq, depth: 1.5 })).toEqual(['breaks-out']);
  });
  it('an exit mouth past the opposite face\'s edge is off-flat (the entry being inside)', () => {
    // Tilt across the width so the entry stays inside while the exit runs out past width = 1.5.
    const w = thr({ ...sq, tiltAcross: 0.5, inset: 0.75, short: 0.25 });
    const b = post();
    const fr = mortiseFrame(b, w);
    expect(fr.mouth.every((p) => p[1]! >= 0 && p[1]! <= 1.5)).toBe(true);
    expect(fr.bottom.some((p) => p[1]! < 0 || p[1]! > 1.5)).toBe(true);
    expect(mortiseFaults(b, w)).toContain('off-flat');
  });
  it('an exit corner on an end miter\'s removed side is off-flat', () => {
    // From the back face (thickness = 1.5) the entry is on kept wood (the cut is at length 28 there) while the exit, on the
    // thickness = 0 face, is slid past the cut's line at length 25.
    const m = thr({ ...sq, from: 'max', station: 23.5, long: 1, tiltAlong: 1 });
    const b = mitreMax();
    const fr = mortiseFrame(b, m);
    expect(fr.mouth.every((p) => p[0]! < 25)).toBe(true);
    expect(fr.bottom.some((p) => p[0]! > 25)).toBe(true);
    expect(mortiseFaults(b, m)).toContain('off-flat');
  });
  it('a prism leaving through a SIDE face still breaks out (only the opposite plane is exempt)', () => {
    const b = post();
    expect(mortiseFaults(b, { ...t, inset: 0.1 })).toContain('breaks-out');
    expect(mortiseFaults(b, { ...t, tiltAcross: 0.5 })).toContain('breaks-out');
  });
  it('a tilted through mortise inside the stock is fault-free; its exit is on the opposite plane', () => {
    const leg = createBoard({ name: 'Leg', length: 29, width: 3.5, thickness: 1.5 });
    const m = thr({ ...m2, face: 'thickness', along: 'length', alongFrom: 'max', station: 10, inset: 1.75, long: 1, short: 0.25, tiltAlong: 0.15, tiltAcross: 0.1, twist: 0 });
    expect(mortiseFaults(leg, m)).toEqual([]);
    mortiseFrame(leg, m).bottom.forEach((p) => expect(Object.is(p[2], 1.5)).toBe(true));
    // Exact (assigned, not computed) over many slopes, from either face.
    const slopes = Array.from({ length: 60 }, (_, i) => [Math.sin(i * 1.7) * 0.4, Math.cos(i * 2.3) * 0.4] as const);
    for (const [ta, tc] of slopes) {
      for (const from of ['min', 'max'] as const) {
        const q = { ...m, from, tiltAlong: ta, tiltAcross: tc, short: 0.1, long: 0.5, inset: 1.75, station: 14 };
        mortiseFrame(leg, q).bottom.forEach((p) => expect(Object.is(p[2], from === 'min' ? 1.5 : 0), `${ta} ${tc} ${from}`).toBe(true));
      }
    }
  });
  it('insideMortise: just short of the exit plane is inside, beyond it is not', () => {
    const b = post();
    expect(insideMortise(b, t, [25, 0.75, 1.5 - 1e-3])).toBe(true);
    expect(insideMortise(b, t, [25, 0.75, 1.5 + 1e-3])).toBe(false);
    expect(insideMortise(b, t, [25, 0.75, 1.5])).toBe(false);
  });
  it('shapes and lines: a through mortise has an exit outline and no bottom; a blind one the reverse', () => {
    const bt = post({ mortises: [t] });
    const s = mortiseShapes(bt)[0]!;
    expect(s.through).toBe(true);
    const l = mortiseLines(bt, s, true);
    expect(l.bottom).toEqual([]);
    expect(l.exit).toHaveLength(4);
    expect(l.walls).toHaveLength(4);
    const bb = post({ mortises: [sq] });
    const lb = mortiseLines(bb, mortiseShapes(bb)[0]!, true);
    expect(mortiseShapes(bb)[0]!.through).toBe(false);
    expect(lb.exit).toEqual([]);
    expect(lb.bottom).toHaveLength(4);
  });
});

describe('stepped mortises (through-tenons spec §4.3, schema 38)', () => {
  const step: Mortise = { ...tw, haunchSide: 'max', haunchLong: 0.75, haunchDepth: 0.5 };
  it('the old string is unchanged for a step-free entry; each step key is appended by name only when present', () => {
    expect(mortiseValues(m1)).toBe('width|min|length|max|3|min|0.5|2|0.25|1|undefined|undefined|undefined');
    expect(mortiseValues({ ...m1, haunchSide: 'min', haunchLong: 0.5, haunchDepth: 0.25 })).toBe('width|min|length|max|3|min|0.5|2|0.25|1|undefined|undefined|undefined|haunchSide=min|haunchLong=0.5|haunchDepth=0.25');
    expect(mortiseValues({ ...m1, through: true, depth: undefined })).toContain('|through=true');
  });
  it('sameMortise tells apart every step field; the table lists all six new keys', () => {
    const a = { ...m1, haunchSide: 'min' as const, haunchLong: 0.5, haunchDepth: 0.25 };
    expect(sameMortise(m1, a)).toBe(false);
    for (const patch of [{ haunchSide: 'max' }, { haunchLong: 0.75 }, { haunchDepth: 0.5 }]) expect(sameMortise(a, { ...a, ...patch } as Mortise), JSON.stringify(patch)).toBe(false);
    expect(Object.keys(MORTISE_FIELDS)).toEqual(expect.arrayContaining(['haunchSide', 'haunchLong', 'haunchDepth', 'pinDiameter', 'pinAt', 'pinFrom', 'pinOffset']));
  });
  it('hasStep reads the group', () => {
    expect(hasStep(m1)).toBe(false);
    expect(hasStep(step)).toBe(true);
    expect(stepCentre(post(), sq)).toBeNull();
  });
  it('stepCentre is the main centre moved (long + haunchLong)/2 along long and haunchDepth/2 along the axis', () => {
    const b = post();
    const m: Mortise = { ...sq, haunchSide: 'max', haunchLong: 1, haunchDepth: 0.5 };
    const f = mortiseFrame(b, m);
    expect(stepCentre(b, m)).toEqual([f.centre[0] + 1.5 * f.long[0], f.centre[1] + 1.5 * f.long[1], f.centre[2] + 1.5 * f.long[2] + 0.25]);
    const lo = stepCentre(b, { ...m, haunchSide: 'min' })!;
    expect(lo[0]).toBeCloseTo(f.centre[0] - 1.5 * f.long[0], 12);
  });
  it('stepCentre against HAND-COMPUTED board-local points: haunchSide is relative to the frame\'s long: toward +length for alongFrom min, toward -length for alongFrom max', () => {
    // sq: centre at length 25 (station 25 from min, or 3 from max), width 0.75, on the thickness=0 face (so z = 0 at the mouth); long 2 (±1 about the centre).
    // A step of haunchLong 1, haunchDepth 0.5: its centroid is 1 + 0.5 = 1.5 along long from the centre, and 0.25 into the stock.
    const at = (alongFrom: 'min' | 'max', station: number, side: 'min' | 'max'): V3 => stepCentre(post(), { ...sq, alongFrom, station, haunchSide: side, haunchLong: 1, haunchDepth: 0.5 })!;
    const close = (got: readonly number[], want: readonly number[]) => want.forEach((w, i) => expect(Math.abs(got[i]! - w)).toBeLessThan(1e-12));
    close(at('min', 25, 'max'), [26.5, 0.75, 0.25]);
    close(at('min', 25, 'min'), [23.5, 0.75, 0.25]);
    // alongFrom max measures the station from the far end, so the frame's long runs toward -length: `max` is now the low end.
    close(at('max', 3, 'max'), [23.5, 0.75, 0.25]);
    close(at('max', 3, 'min'), [26.5, 0.75, 0.25]);
  });
  it('mirror equivariance on chiralPart: the step centre reflects with the part, along every dimension (pins haunchSide)', () => {
    const allMax: Mortise = { ...step, from: 'max', alongFrom: 'max', acrossFrom: 'max' };
    for (const posture of POSTURES) {
      const b = chiralPart(posture);
      for (const m0 of [step, allMax]) for (const side of ['min', 'max'] as const) {
        const m = { ...m0, haunchSide: side };
        for (const d of DIMS) {
          const i = DIMS.indexOf(d);
          const c = stepCentre(b, m)!;
          const want = [...c]; want[i] = b[d] - want[i]!;
          const got = stepCentre(b, mirrorMortise(m, d))!;
          for (let k = 0; k < 3; k += 1) expect(Math.abs(got[k]! - want[k]!), `${posture} ${m.from} ${side} ${d}`).toBeLessThan(1e-12);
        }
      }
    }
  });
  it('mirrors keep the step numbers; lower is the exact inverse', () => {
    for (const d of DIMS) {
      const mm = mirrorMortise(step, d);
      expect(mm.haunchLong, d).toBe(0.75);
      expect(mm.haunchDepth, d).toBe(0.5);
      expect(mirrorMortise(mm, d), d).toEqual(step);
      const draft = { mortises: mirrorMortises([step], d) };
      expect(lowerMortises([step], draft, d).mortises, d).toEqual([step]);
    }
  });
});

// ---- Haunched tenons chunk 2, Task 3: the mortise's step (spec §4.3, §7.1, §7.2) ----

describe('the mortise\'s step: its piece (spec §4.3)', () => {
  // sq on the 28" post: the thickness-min face, length 24..26 (long = +length), width 0.625..0.875, 1 deep.
  const st = (over: Partial<Mortise> = {}): Mortise => ({ ...sq, haunchSide: 'max', haunchLong: 0.75, haunchDepth: 0.5, ...over });
  const shapeOf = (m: Mortise, over: Partial<Board> = {}) => mortiseShapes(post({ mortises: [m], ...over }))[0]!;
  it('shares the main section\'s long-end face: its inner corners ARE the main mouth\'s, its mouth on the face, its bottom parallel', () => {
    const s = shapeOf(st());
    const h = s.haunch!;
    expect(h.mouth[0]).toBe(s.mouth[1]);
    expect(h.mouth[3]).toBe(s.mouth[2]);
    expect(h.mouth[1]).toEqual([26.75, 0.625, 0]);
    expect(h.mouth[2]).toEqual([26.75, 0.875, 0]);
    expect(h.bottom).toEqual(h.mouth.map((p) => [p[0], p[1], 0.5]));
    const lo = shapeOf(st({ haunchSide: 'min' }));
    expect(lo.haunch!.mouth[1]).toBe(lo.mouth[0]);
    expect(lo.haunch!.mouth[2]).toBe(lo.mouth[3]);
    expect(lo.haunch!.mouth[0]).toEqual([23.25, 0.625, 0]);
    expect(lo.haunch!.mouth[3]).toEqual([23.25, 0.875, 0]);
  });
  it('a step-free mortise\'s shape is as before: no haunch key', () => {
    const s = shapeOf(sq);
    expect('haunch' in s).toBe(false);
    expect(Object.keys(s).sort()).toEqual(['bottom', 'id', 'mouth', 'through']);
  });
  it('on a tilted, twisted mortise the step follows the frame: on the main\'s short-side planes, its bottom haunchDepth along the axis', () => {
    for (const m0 of [{ ...tw, twist: 0 }, tw]) for (const side of ['min', 'max'] as const) {
      const m: Mortise = { ...m0, haunchSide: side, haunchLong: 0.75, haunchDepth: 0.5 };
      const b = post({ mortises: [m] });
      const s = mortiseShapes(b)[0]!;
      const fr = mortiseFrame(b, m);
      const h = s.haunch!;
      for (const p of h.mouth) expect(p[1]).toBe(0);   // the width-min face, assigned exactly
      for (let i = 0; i < 4; i += 1) for (let k = 0; k < 3; k += 1) expect(h.bottom[i]![k]).toBeCloseTo(h.mouth[i]![k]! + 0.5 * fr.axis[k]!, 12);
      // The −short corners on the main's −short side plane (side 0), the +short ones on side 2.
      const [p0, , p2] = mortisePrism(s);
      const g = (q: { n: V3; d: number }, p: V3) => dot(q.n, p) + q.d;
      for (const p of [...h.mouth, ...h.bottom]) expect(Math.min(Math.abs(g(p0!, p)), Math.abs(g(p2!, p)))).toBeLessThan(1e-12);
      // The outer corners haunchLong along `long` past the main section, measured square to the axis.
      const outer = side === 'max' ? [1, 2] : [0, 3];
      const inner = side === 'max' ? [0, 3] : [1, 2];
      for (let k = 0; k < 2; k += 1) {
        const d = sub(h.mouth[outer[k]!]!, h.mouth[inner[k]!]!);
        expect(dot(d, fr.long) * (side === 'max' ? 1 : -1)).toBeCloseTo(0.75, 12);
      }
    }
  });
  it('stepCentre is the centroid of the built step piece\'s 8 corners (plain, tilted, twisted)', () => {
    for (const m0 of [sq, { ...tw, twist: 0 }, tw]) for (const side of ['min', 'max'] as const) {
      const m: Mortise = { ...m0, haunchSide: side, haunchLong: 0.75, haunchDepth: 0.5 };
      const b = post({ mortises: [m] });
      const h = mortiseShapes(b)[0]!.haunch!;
      const ps = [...h.mouth, ...h.bottom];
      const c = [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k]!, 0) / 8);
      const got = stepCentre(b, m)!;
      for (let k = 0; k < 3; k += 1) expect(Math.abs(got[k]! - c[k]!)).toBeLessThan(1e-12);
    }
  });
  it('a step running out through the end is trimmed onto it (flush, overshoot); a blind one carries no trim', () => {
    expect('end' in shapeOf(st()).haunch!).toBe(false);
    const flush = shapeOf(st({ haunchLong: 2 })).haunch!;
    expect(flush.end!.mouth).toEqual([[28, 0.625, 0], [28, 0.875, 0]]);
    expect(flush.end!.bottom).toEqual([[28, 0.625, 0.5], [28, 0.875, 0.5]]);
    const over = shapeOf(st({ haunchLong: 3 })).haunch!;
    expect(over.mouth[1]).toEqual([29, 0.625, 0]);
    expect(over.end!.mouth).toEqual([[28, 0.625, 0], [28, 0.875, 0]]);
    expect(over.end!.bottom).toEqual([[28, 0.625, 0.5], [28, 0.875, 0.5]]);
  });
  it('mortiseRegion and shapeRegion cover both pieces', () => {
    const b = post({ mortises: [st()] });
    expect(mortiseRegion(b, b.mortises![0]!)).toEqual({ length: [24, 26.75], width: [0.625, 0.875], thickness: [0, 1] });
    expect(shapeRegion(mortiseShapes(b)[0]!)).toEqual({ length: [24, 26.75], width: [0.625, 0.875], thickness: [0, 1] });
  });
  it('the step is air: insideMortise and inMortiseAir read it, the shared face\'s interior over [0, haunchDepth] included', () => {
    const m = st();
    const b = post({ mortises: [m] });
    const s = mortiseShapes(b)[0]!;
    expect(insideMortise(b, m, [26.4, 0.75, 0.25])).toBe(true);    // in the step
    expect(insideMortise(b, m, [26, 0.75, 0.25])).toBe(true);      // on the shared face, above the step's floor
    expect(insideMortise(b, m, [26, 0.75, 0.75])).toBe(false);     // on the main's end wall, below the step's floor
    expect(insideMortise(b, m, [26.4, 0.75, 0.75])).toBe(false);   // below the step's floor
    expect(insideMortise(b, m, [26.8, 0.75, 0.25])).toBe(false);   // past the step's outer end
    expect(inMortiseAir(s, [26.4, 0.75, 0.25])).toBe(true);
    expect(inMortiseAir(s, [26, 0.75, 0.25])).toBe(true);
    expect(inMortiseAir(s, [26.4, 0.75, 0])).toBe(true);           // the mouth's plane over the step's opening
    expect(inMortiseAir(s, [26.4, 0.75, 0.75])).toBe(false);
    expect(inMortiseAir(s, [26.8, 0.75, 0.25])).toBe(false);
    expect(inMortiseAir(mortiseShapes(post({ mortises: [sq] }))[0]!, [26.4, 0.75, 0.25])).toBe(false);
  });
  it('stepPrism: the step piece\'s half-spaces (null without a step), memoised per shape', () => {
    const s = shapeOf(st());
    const q = stepPrism(s)!;
    expect(q).toHaveLength(6);
    expect(stepPrism(s)).toBe(q);
    const g = (p: V3) => q.map((x) => dot(x.n, p) + x.d);
    expect(g([26.4, 0.75, 0.25]).every((v) => v > 0)).toBe(true);
    expect(g([26.8, 0.75, 0.25]).some((v) => v < 0)).toBe(true);
    expect(stepPrism(shapeOf(sq))).toBeNull();
  });
});

describe('the mortise\'s step: faults per piece, and the ONE exemption (spec §7.1)', () => {
  const st = (over: Partial<Mortise> = {}): Mortise => ({ ...sq, haunchSide: 'max', haunchLong: 0.75, haunchDepth: 0.5, ...over });
  it('a step inside the stock faults nothing: the two pieces of one mortise never meet each other', () => {
    expect(mortiseFaults(post(), st())).toEqual([]);
    expect(mortiseFaults(post(), st({ haunchSide: 'min' }))).toEqual([]);
  });
  it('a step leaving through a SIDE face breaks out and runs off the flat: no exemption there', () => {
    const across: Mortise = { ...sq, along: 'width', alongFrom: 'min', station: 0.75, inset: 25, long: 0.5 };
    expect(mortiseFaults(post(), across)).toEqual([]);
    expect(mortiseFaults(post(), { ...across, haunchSide: 'max', haunchLong: 0.6, haunchDepth: 0.5 })).toEqual(['off-flat', 'breaks-out']);
  });
  it('leaving through the part\'s END (square): flush and an overshoot fault nothing', () => {
    expect(mortiseFaults(post(), st({ haunchLong: 2 }))).toEqual([]);
    expect(mortiseFaults(post(), st({ haunchLong: 3 }))).toEqual([]);
    // The bottom end too: the step toward length min, out through 0.
    expect(mortiseFaults(post(), { ...st({ haunchSide: 'min', haunchLong: 30 }) })).toEqual([]);
  });
  it('leaving through the end\'s ONE end miter: no fault; a bevel beside it still faults', () => {
    const mitred = post({ angleCuts: [{ id: 'a', kind: 'miter', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, 0.5], [1.5, 0]] }] });
    expect(mortiseFaults(mitred, sq)).toEqual([]);
    expect(mortiseFaults(mitred, st({ haunchLong: 2 }))).toEqual([]);
    expect(mortiseFaults(mitred, st({ haunchLong: 3 }))).toEqual([]);
    // Any other cut at that end: endCutOf's 'other', no exemption — even where only the box's end plane is passed (a small
    // bevel off the far corner, its plane clear of the step at 28.375 there; the step out to 28.2).
    const other = post({ angleCuts: [{ id: 'b', kind: 'bevel', face: 'length', from: 'max', along: 'width', alongFrom: 'max', points: [[0, 0.25], [0.25, 0]] }] });
    expect(mortiseFaults(other, st({ haunchLong: 2 }))).toEqual([]);
    expect(mortiseFaults(other, st({ haunchLong: 2.2 }))).toEqual(['off-flat', 'breaks-out']);
    expect(mortiseFaults(post(), st({ haunchLong: 2.2 }))).toEqual([]);
    const twoCuts = post({ angleCuts: [...mitred.angleCuts, ...other.angleCuts] });
    expect(mortiseFaults(twoCuts, st({ haunchLong: 3 }))).toContain('breaks-out');
  });
  it('R15 (M2 MO1; inv 67 PROHIBITION): a step past its end AND out of a side face still faults: the exemption is the end plane only', () => {
    // Twisted, the step runs out through the end (exempt) and drifts across, past a side face (never exempt).
    expect(mortiseFaults(post(), st({ haunchLong: 3 }))).toEqual([]);
    expect(mortiseFaults(post(), st({ haunchLong: 3, twist: 0.2 }))).toEqual(['off-flat', 'breaks-out']);
  });
  it('the MAIN piece leaving through that same end breaks out (no exemption for it)', () => {
    expect(mortiseFaults(post(), st({ station: 27.5, haunchLong: 0.5 }))).toEqual(['off-flat', 'breaks-out']);
    expect(mortiseFaults(post(), { ...sq, station: 27.5 })).toEqual(['off-flat', 'breaks-out']);
  });
  it('a tilted step leaving through a raked leg\'s unlevelled top, and overshooting it: no fault', () => {
    const leg0 = squareStoolLegs()[0]!;
    const leg = { ...leg0, angleCuts: leg0.angleCuts.filter((c) => !(c.face === 'length' && c.from === 'max')) };
    const m: Mortise = { id: 'w', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 2.5, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.375, depth: 0.75, tiltAlong: 0.1, tiltAcross: -0.15, twist: 0.2 };
    expect(mortiseFaults(leg, m)).toEqual([]);
    // long = −length here (alongFrom max): the `min` side steps toward the top.
    for (const haunchLong of [1.5, 1.75]) {
      expect(mortiseFaults(leg, { ...m, haunchSide: 'min', haunchLong, haunchDepth: 0.4 }), String(haunchLong)).toEqual([]);
    }
    // Toward the foot, past the main piece's room on the face: well inside, no fault either.
    expect(mortiseFaults(leg, { ...m, haunchSide: 'max', haunchLong: 1, haunchDepth: 0.4 })).toEqual([]);
  });
  it('meets is judged per piece: a bore or a mortise reaching only the step meets it, and the bore says so', () => {
    const pin: HoleRow = { id: 'h', face: 'thickness', from: 'min', diameter: 0.125, depth: 0.25, along: 'length', alongFrom: 'min', station: 26.4, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 };
    expect(mortiseFaults(post({ holes: [pin] }), sq)).toEqual([]);
    expect(mortiseFaults(post({ holes: [pin] }), st())).toEqual(['meets']);
    expect(holeFaults(post({ holes: [pin], mortises: [st()] }), pin).map((f) => f.kind)).toEqual(['meets-mortise']);
    expect(holeFaults(post({ holes: [pin], mortises: [sq] }), pin).map((f) => f.kind)).toEqual([]);
    const other: Mortise = { ...sq, id: 'o', station: 27.25, long: 0.5 };
    const b = post({ mortises: [st({ haunchLong: 1.25 }), other] });
    expect(mortiseFaults(b, b.mortises![0]!)).toEqual(['meets']);
    expect(mortiseFaults(b, other)).toEqual(['meets']);
    const clear = post({ mortises: [st(), other] });
    expect(mortiseFaults(clear, other)).toEqual([]);
  });
  it('size: a step not positive, or as deep as the mortise (blind or through), is a size fault', () => {
    expect(mortiseFaults(post(), st({ haunchDepth: 1 }))).toContain('size');
    expect(mortiseFaults(post(), st({ haunchLong: 0 }))).toContain('size');
    const { depth: _d, ...rest } = st({ haunchDepth: 1.5 });
    expect(mortiseFaults(post(), { ...rest, through: true })).toContain('size');
    expect(mortiseFaults(post(), { ...rest, through: true, haunchDepth: 1 })).toEqual([]);
  });
  it('mortiseInStock: a fault-free step that runs out through the end is NOT in the stock (it is drawn trimmed, never whole)', () => {
    expect(mortiseInStock(post({ mortises: [st()] }), 'q')).toBe(true);
    expect(mortiseInStock(post({ mortises: [st({ haunchLong: 2 })] }), 'q')).toBe(false);
    expect(mortiseInStock(post({ mortises: [st({ haunchLong: 3 })] }), 'q')).toBe(false);
  });
});

describe('the mortise\'s step: lines (spec §7.2, inv 16)', () => {
  const st = (over: Partial<Mortise> = {}): Mortise => ({ ...sq, haunchSide: 'max', haunchLong: 0.75, haunchDepth: 0.5, ...over });
  const same = (a: [V3, V3], b: [V3, V3]) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
  const eq = (p: V3, q: V3) => p.every((v, i) => Math.abs(v - q[i]!) < 1e-12);
  it('a step-free mortise\'s lines deep-equal its corners\' own loops (as before); its step list is empty', () => {
    const b = post({ mortises: [sq] });
    const s = mortiseShapes(b)[0]!;
    const l = mortiseLines(b, s, true);
    expect(l.step).toEqual([]);
    expect(l.mouth).toEqual(s.mouth.map((p, i) => [p, s.mouth[(i + 1) % 4]]));
    expect(l.walls).toEqual(s.mouth.map((p, i) => [p, s.bottom[i]]));
    expect(l.bottom).toEqual(s.bottom.map((p, i) => [p, s.bottom[(i + 1) % 4]]));
  });
  for (const side of ['max', 'min'] as const) {
    it(`the combined mouth outline (main + step), the shared edge never drawn; walls at the real creases; both floors (${side})`, () => {
      const b = post({ mortises: [st({ haunchSide: side })] });
      const s = mortiseShapes(b)[0]!;
      const h = s.haunch!;
      const l = mortiseLines(b, s, true);
      const shared: [V3, V3] = side === 'max' ? [s.mouth[1], s.mouth[2]] : [s.mouth[3], s.mouth[0]];
      expect(l.mouth).toHaveLength(3);
      expect(l.step).toHaveLength(3);
      for (const seg of [...l.mouth, ...l.step, ...l.walls, ...l.bottom]) expect(same(seg, shared)).toBe(false);
      // The six outline segments chain into one loop through the combined mouth's 4 corners and the 2 shared ones.
      const ends = [...l.mouth, ...l.step].flat();
      for (const p of [...s.mouth, ...h.mouth]) expect(ends.filter((q) => q === p).length).toBe(2);
      // Walls: the main's two far corners from the mouth; the two shared corners from the step's floor; the step's two outer.
      expect(l.walls).toHaveLength(6);
      const floor = side === 'max' ? [h.bottom[0], h.bottom[3]] : [h.bottom[1], h.bottom[2]];
      for (const k of floor) expect(l.walls.some(([a]) => a === k)).toBe(true);
      expect(l.walls.some(([a]) => a === shared[0] || a === shared[1])).toBe(false);
      // Both floors: the main's 4 edges and the step's 4 (its inner edge is a crease against the main's end wall).
      expect(l.bottom).toHaveLength(8);
      expect(l.bottom.some((seg) => same(seg, [floor[0]!, floor[1]!] as [V3, V3]))).toBe(true);
    });
  }
  it('a step run out through the end: its outline and walls stop on the end plane (trimmed), nothing past it', () => {
    const b = post({ mortises: [st({ haunchLong: 3 })] });
    const s = mortiseShapes(b)[0]!;
    const l = mortiseLines(b, s, false);
    for (const [a, e] of [...l.mouth, ...l.step, ...l.walls, ...l.bottom]) expect(Math.max(a[0], e[0])).toBeLessThanOrEqual(28 + 1e-12);
    const e = s.haunch!.end!;
    const pts = [...l.step, ...l.walls, ...l.bottom].flat();
    for (const p of [...e.mouth, ...e.bottom]) expect(pts.some((q) => eq(q, p))).toBe(true);
  });
});

describe('the mortise\'s step: a run-out slot draws no line in air (inv 16; Task 3 review fix 1)', () => {
  const st = (over: Partial<Mortise> = {}): Mortise => ({ ...sq, haunchSide: 'max', haunchLong: 0.75, haunchDepth: 0.5, ...over });
  const mitred = post({ angleCuts: [{ id: 'a', kind: 'miter', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, 0.5], [1.5, 0]] }] });
  const cases: [string, Board, number][] = [
    ['flush', post({ mortises: [st({ haunchLong: 2 })] }), 28],
    ['overshoot', post({ mortises: [st({ haunchLong: 3 })] }), 28],
    ['an end miter', { ...mitred, mortises: [st({ haunchLong: 2 })] }, 27.5],
  ];
  const mid = (a: { length: number; width: number; thickness: number }, b: typeof a) => [(a.length + b.length) / 2, (a.width + b.width) / 2, (a.thickness + b.thickness) / 2];
  it.each(cases)('%s: no edge midpoint in the slot\'s air; the stock edge either side kept, cut at the slot\'s walls', (_n, b, top) => {
    const s = mortiseShapes(b)[0]!;
    expect(s.haunch!.end).toBeDefined();
    for (const edges of [boardEdges(b), partGeometry(b).edges]) {
      for (const [p, q] of edges) expect(inMortiseAir(s, mid(p, q)), `${JSON.stringify([p, q])}`).toBe(false);
      // The stock edge on the entry face (thickness 0) at the end (length `top`), across the width: two pieces, to 0.625 and from 0.875.
      const onTop = edges.filter(([p, q]) => [p, q].every((x) => Math.abs(x.thickness) < 1e-9 && Math.abs(x.length - top) < 1e-9));
      const ws = onTop.map(([p, q]) => [Math.min(p.width, q.width), Math.max(p.width, q.width)]).sort((x, y) => x[0]! - y[0]!);
      expect(ws).toHaveLength(2);
      expect(ws[0]![0]).toBeCloseTo(0, 12);
      expect(Math.abs(ws[0]![1]! - 0.625)).toBeLessThan(1e-9);
      expect(Math.abs(ws[1]![0]! - 0.875)).toBeLessThan(1e-9);
      expect(ws[1]![1]).toBeCloseTo(1.5, 12);
    }
    // The step's outline omits its trimmed outer edge (on the stock edge across the slot, in air).
    const l = mortiseLines(b, s, false);
    expect(l.step).toHaveLength(2);
    const [e0, e1] = s.haunch!.end!.mouth;
    expect([...l.mouth, ...l.step].some(([a, c]) => (a === e0 && c === e1) || (a === e1 && c === e0))).toBe(false);
  });
  it('a part with no run-out step keeps its edges exactly (a blind step, a step-free mortise, none)', () => {
    const plain = boardEdges(post());
    expect(boardEdges(post({ mortises: [sq] }))).toEqual(plain);
    expect(boardEdges(post({ mortises: [st()] }))).toEqual(plain);
    expect(partGeometry(post({ mortises: [st()] })).edges).toEqual(plain);
  });
});

describe('the mortise\'s step: a PARTIAL run-out draws no stock edge in the step\'s air (final review; fu 761)', () => {
  const st = (over: Partial<Mortise> = {}): Mortise => ({ ...sq, haunchSide: 'max', haunchLong: 0.75, haunchDepth: 0.5, ...over });
  // An end miter slanting along the WIDTH: its plane crosses the step's outer face diagonally (one outer corner in, one out).
  const slant = post({ angleCuts: [{ id: 'a', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0.5], [1.5, 0]] }] });
  const mid = (a: { length: number; width: number; thickness: number }, b: typeof a) => [(a.length + b.length) / 2, (a.width + b.width) / 2, (a.thickness + b.thickness) / 2];
  it('the end plane crosses the outer face diagonally: no trim, still leaves the stock; no edge midpoint in the step\'s air; the rest kept', () => {
    // Find a haunchLong whose outer face straddles the slanted end.
    const cases = Array.from({ length: 100 }, (_, i) => 1 + i * 0.02).map((haunchLong) => ({ haunchLong, b: { ...slant, mortises: [st({ haunchLong })] } }));
    const partial = cases.filter(({ b }) => { const s = mortiseShapes(b)[0]!; return s.haunch && !s.haunch.end && stepLeavesStock(b, s); });
    expect(partial.length).toBeGreaterThan(0);
    for (const { b } of partial) {
      const s = mortiseShapes(b)[0]!;
      const plain = boardEdges({ ...b, mortises: [] });
      for (const edges of [boardEdges(b), partGeometry(b).edges]) {
        for (const [p, q] of edges) expect(inMortiseAir(s, mid(p, q)), `${JSON.stringify([p, q])}`).toBe(false);
      }
      // Every plain edge the step's air does not cross is still there, the same object-for-value.
      const mine = boardEdges(b);
      let kept = 0;
      for (const [p, q] of plain) {
        const crosses = Array.from({ length: 41 }, (_, i) => i / 40).some((t) => inMortiseAir(s, [p.length + t * (q.length - p.length), p.width + t * (q.width - p.width), p.thickness + t * (q.thickness - p.thickness)]));
        if (crosses) continue;
        kept++;
        expect(mine.some(([a, c]) => JSON.stringify([a, c]) === JSON.stringify([p, q]))).toBe(true);
      }
      expect(kept).toBeGreaterThan(plain.length / 2);
    }
  });
});

describe('the mortise\'s step: ONE existence test (Task 3 review fix 2)', () => {
  it('a step as deep as its mortise is a kept size fault and nowhere else: not inside, not in the box or the hulls, not drawn', () => {
    const deep: Mortise = { ...sq, haunchSide: 'max', haunchLong: 0.75, haunchDepth: 1 };
    const b = post({ mortises: [deep] });
    expect(mortiseFaults(b, deep)).toEqual(['size']);
    expect(insideMortise(b, deep, [26.4, 0.75, 0.25])).toBe(false);
    expect(mortiseRegion(b, deep)).toEqual(mortiseRegion(b, sq));
    expect('haunch' in mortiseShapes(b)[0]!).toBe(false);
    // Not in the hulls: a bore where the step would be meets nothing.
    const pin: HoleRow = { id: 'h', face: 'thickness', from: 'min', diameter: 0.125, depth: 0.25, along: 'length', alongFrom: 'min', station: 26.4, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 };
    expect(holeFaults(post({ holes: [pin], mortises: [deep] }), pin).map((f) => f.kind)).toEqual([]);
    expect(mortiseFaults(post({ holes: [pin] }), deep)).toEqual(['size']);
  });
});
