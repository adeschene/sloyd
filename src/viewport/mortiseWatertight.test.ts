import { createBoard, defaultArch, defaultShelfPinRow, holeInStock, holeTouches, partGeometry, stockChecks } from '../document/document';
import type { Board, HoleRow, Mortise } from '../document/types';
import { geometryBoard, shapedPart } from '../document/profiles';
import { mortiseFaults, mortiseTouches } from '../document/mortises';
import { leans } from '../document/lean';
import { squareStoolLegs, stoolLegs } from '../document/stoolFixture';
import { tenonFaults } from '../document/roundTenons';
import { bodyMesh, boardUVSignature, drawsAsBox, holesMesh, mortisesMesh, partMesh } from './grainTiling';
import { geometryKey } from '../document/bodies';

/**
 * A mortised part's mesh is WATERTIGHT (apron tenons spec §5.2; curvesWatertight.test.ts's criterion, inv 50): every
 * DIRECTED edge of every triangle, its vertices compared as the Float32 numbers the GPU receives, is matched by as many
 * copies of its reverse. The meshes are exactly what BoardMesh draws for the part: its bodies (each through bodyMesh, as
 * no mortised body draws as a box), its holes' mesh and its mortises' mesh (walls and bottom).
 */
function unmatchedEdges(board: Board): { triangles: number; unmatched: number; mortiseTriangles: number } {
  const { bodies, holes, mortises } = partGeometry(board);
  for (const body of bodies) expect(drawsAsBox(board, body, holes)).toBe(false);
  const meshes = shapedPart(geometryBoard(board)) ? [partMesh(board, bodies, holes).positions] : bodies.map((body) => bodyMesh(board, body, holes, bodies).positions);
  const h = holesMesh(board, holes, bodies, stockChecks(board));
  if (h) meshes.push(h.positions);
  const m = mortisesMesh(board, mortises, bodies);
  if (m) meshes.push(m.positions);
  const count = new Map<string, number>();
  let triangles = 0;
  for (const p of meshes) {
    const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
    for (let t = 0; t < p.length / 9; t += 1) {
      triangles += 1;
      const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
      for (let e = 0; e < 3; e += 1) {
        const edge = `${k[e]}|${k[(e + 1) % 3]}`;
        count.set(edge, (count.get(edge) ?? 0) + 1);
      }
    }
  }
  let unmatched = 0;
  for (const [edge, n] of count) {
    const [a, b] = edge.split('|');
    if ((count.get(`${b}|${a}`) ?? 0) !== n) unmatched += 1;
  }
  return { triangles, unmatched, mortiseTriangles: m ? m.positions.length / 9 : 0 };
}

const square: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 2.5, acrossFrom: 'min', inset: 0.75, long: 2.5, short: 0.375, depth: 1 };
const post = createBoard({ id: 'P', name: 'Post', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', mortises: [square] });
// Two mortises from adjacent faces at different heights, and a pin row on the first face clear of its mortise.
const second: Mortise = { ...square, id: 'n', face: 'thickness', station: 6, long: 2 };
const pins: HoleRow = { id: 'r', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 3, count: 3, pitch: 2, acrossFrom: 'min', inset: 0.75 };
const busy = createBoard({ id: 'B', name: 'Busy', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', mortises: [square, second], holes: [pins] });
// The square-set stool leg (leaning, compound miters at both ends) with a tilted, twisted mortise near its top.
const twisted: Mortise = { id: 'w', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 2.5, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.375, depth: 0.75, tiltAlong: 0.1, tiltAcross: -0.15, twist: 0.2 };
const leg0 = squareStoolLegs()[0]!;
const leg = { ...leg0, mortises: [twisted] };

// A SHAPED part (round tenons spec §7: the tenon's waste is view curves): the staked stool's leg with a round tenon into the
// seat at its top and a mortise below the shoulder, through the curved path (conformedTriangles → faceTriangles).
const tenoned = { ...stoolLegs()[0]!, tenons: [{ id: 't', end: 'max' as const, diameter: 1, length: 1.5 }], mortises: [{ ...square, station: 4, long: 2 }] };

// Review fix 1: the same leg with a 1/4" pin on the mortised face too (each alone was clean; together they leaked 5 edges).
const pinBeside: HoleRow = { id: 'p', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'max', station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 };
const tenonedPinned = { ...tenoned, mortises: [{ ...square, station: 7, long: 2 }], holes: [pinBeside] };
// The reviewer's caveat: a split arch (its broad faces cut into strips) with a bore straddling a strip seam AND a mortise on the
// same plane, also straddling the strips. The plane is merged with both as holes.
const apron = { length: 30, width: 5, thickness: 0.75 };
const pinRow: HoleRow = { id: 'o', ...defaultShelfPinRow(createBoard(apron))!, count: 1, station: 15 };
const archMortise: Mortise = { id: 'am', face: pinRow.face, from: pinRow.from, along: 'length', alongFrom: 'min', station: 9, acrossFrom: pinRow.acrossFrom, inset: pinRow.inset, long: 2, short: 0.25, depth: 0.375 };
const arched = createBoard({ id: 'AR', ...apron, curves: [{ id: 'a', ...defaultArch(apron)! }], holes: [pinRow], mortises: [archMortise] });
const archedAlone = createBoard({ id: 'AM', ...apron, curves: [{ id: 'a', ...defaultArch(apron)! }], mortises: [archMortise] });

const cases: [string, Board][] = [
  ['a square mortise on a post', post],
  ['two mortises and a pin row on one post', busy],
  ['a tilted, twisted mortise on a leaning stool leg', leg],
  ['a mortise below a round tenon\'s shoulder on a leaning leg (a shaped part)', tenoned],
  ['a mortise and a pin on one face of a round-tenoned leg (review fix 1)', tenonedPinned],
  ['a mortise and a seam-straddling bore on a split arch\'s broad face', arched],
  ['a mortise alone straddling a split arch\'s strips', archedAlone],
];

describe('a mortised part\'s mesh is watertight (every directed edge matched, exact at Float32)', () => {
  it('the fixtures are what they claim: clean mortises, the leg leaning with compound end cuts', () => {
    for (const [, b] of cases) for (const m of b.mortises!) expect(mortiseFaults(b, m), m.id).toEqual([]);
    expect(leans(leg)).toBe(true);
    expect(tenonFaults(tenoned, tenoned.tenons[0]!)).toEqual([]);
    expect(shapedPart(geometryBoard(tenoned))).toBe(true);
    for (const b of [tenonedPinned, arched]) for (const h of partGeometry(b).holes) expect(holeInStock(b, h, stockChecks(b))).toBe(true);
    // The arch's mortise mouth and its bore each cross faces of more than one body (strips).
    const g = partGeometry(arched);
    expect(g.bodies.filter((body) => body.faces.some((f) => mortiseTouches(g.mortises[0]!, f.verts))).length).toBeGreaterThan(1);
    expect(g.bodies.filter((body) => body.faces.some((f) => holeTouches(g.holes[0]!, f.verts))).length).toBeGreaterThan(1);
    expect(leg.angleCuts.some((c) => c.across !== undefined)).toBe(true);
  });
  it.each(cases)('%s', (_name, board) => {
    const { triangles, unmatched, mortiseTriangles } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    // Four walls and a bottom per mortise, two triangles each.
    expect(mortiseTriangles).toBe(10 * board.mortises!.length);
    expect(unmatched).toBe(0);
  });
  // A THROUGH mortise (through-tenons spec §7.2): no bottom polygon; the exit plane's face is opened by the prism as the entry's.
  const thr = (m: Mortise): Mortise => { const { depth: _d, ...rest } = m; return { ...rest, through: true }; };
  const throughPost = { ...post, mortises: [thr(square)] };
  const throughLeg = { ...leg0, mortises: [thr(twisted)] };
  const throughArch = { ...archedAlone, mortises: [thr(archMortise)] };
  const throughCases: [string, Board][] = [
    ['a square through mortise on a post', throughPost],
    ['a tilted, twisted through mortise on a leaning stool leg', throughLeg],
    ['a through mortise on a split arch', throughArch],
    ['a through mortise and a pin row on one post', { ...busy, mortises: [thr(square), second] }],
  ];
  it.each(throughCases)('%s: a tunnel, watertight, no face inside the mouth on either plane', (_n, board) => {
    for (const m of board.mortises!) expect(mortiseFaults(board, m), m.id).toEqual([]);
    const { triangles, unmatched, mortiseTriangles } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    // Four walls (two triangles each) per through mortise; a blind one adds its bottom's two.
    const blind = board.mortises!.filter((m) => !m.through).length;
    expect(mortiseTriangles).toBe(8 * board.mortises!.length + 2 * blind);
    expect(unmatched).toBe(0);
  });
  it('a square through mortise leaves no body face triangle over either mouth (centred positions)', () => {
    const { bodies, holes, mortises } = partGeometry(throughPost);
    const ext = [16, 1.5, 1.5];
    const m = mortises[0]!;
    for (const ring of [m.mouth, m.bottom]) {
      const a = [0, 1, 2].find((k) => ring.every((p) => p[k] === ring[0]![k]))!;
      const lo = [0, 1, 2].map((k) => Math.min(...ring.map((p) => p[k]!)) - ext[k]! / 2);
      const hi = [0, 1, 2].map((k) => Math.max(...ring.map((p) => p[k]!)) - ext[k]! / 2);
      let over = 0;
      for (const body of bodies) {
        const p = bodyMesh(throughPost, body, holes, bodies).positions;
        for (let t = 0; t < p.length / 9; t += 1) {
          const c = [0, 1, 2].map((k) => (p[9 * t + k]! + p[9 * t + 3 + k]! + p[9 * t + 6 + k]!) / 3);
          const flat = [0, 3, 6].every((o) => Math.abs(p[9 * t + o + a]! - lo[a]!) < 1e-6);
          if (flat && [0, 1, 2].every((k) => k === a || (c[k]! > lo[k]! + 1e-6 && c[k]! < hi[k]! - 1e-6))) over += 1;
        }
      }
      expect(over).toBe(0);
    }
  });
  it('a mortise-free part draws as it did: boxes, and no mortise mesh', () => {
    const plain = createBoard({ length: 16, width: 1.5, thickness: 1.5, posture: 'upright' });
    const { bodies, holes, mortises } = partGeometry(plain);
    expect(mortises).toEqual([]);
    expect(bodies.every((b) => drawsAsBox(plain, b, holes))).toBe(true);
    expect(mortisesMesh(plain, mortises, bodies)).toBeNull();
  });
  it('the geometry key and the UV signature carry a mortise (inv 15), and only a mortised part\'s gains a term', () => {
    const { mortises: _m, ...bare } = post;
    expect(geometryKey(post)).not.toBe(geometryKey(bare));
    expect(geometryKey({ ...post, mortises: [{ ...square, depth: 0.9 }] })).not.toBe(geometryKey(post));
    expect(geometryKey({ ...post, mortises: [{ ...square, id: 'q' }] })).not.toBe(geometryKey(post));
    expect(boardUVSignature(post)).not.toBe(boardUVSignature(bare));
    expect(boardUVSignature({ ...post, mortises: [{ ...square, twist: 0.1 }] })).not.toBe(boardUVSignature(post));
    expect(geometryKey(bare)).not.toContain('mt:');
    expect(boardUVSignature(bare)).not.toContain('mt:');
  });
});
