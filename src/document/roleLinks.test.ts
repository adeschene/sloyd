import { describe, expect, it } from 'vitest';
import { designToDocument } from './generated';
import type { GeneratedAssembly, GeneratedDesign, GeneratedPart } from './generated';
import { isShaped } from './shapes';
import { createBoard, createDocument, migrateDocument } from './document';
import { flatDocument, worldParts } from './tree';
import { worldTapers } from './taperWorld';
import { worldAngles } from './angleWorld';
import { bandsFor, bandTypeOfKey, worldBands } from './bandWorld';
import { holeRowsFor, sortHoleRows, worldHoles } from './holeWorld';
import { boardHoles } from './holes';
import { axisDimensions, boardExtents, toWorldOffset } from './geometry';
import { miterCut, miterDegrees, taperCut } from './angleCuts';
import { turnCandidates, alignedTo, followRows, linkByRole, mirrorCandidates } from './roleLinks';
import { mirrorFeatures, mirrorInPlace } from './frames';
import { chiralCurved } from './turnFixtures';
import type { SloydDocument } from './types';
import { sameShared } from './links';
import type { BandType, Board } from './types';
import { ARCH, CARRIED_ARCH } from './curveFixtures';
import { curvesFor, worldCurves } from './curveWorld';
import { archCurve } from './curves';
import type { WorldCurve } from './generated';
import { BUILT_IN_BAND_ID } from './bandModel';
import { profilesFor, worldProfiles } from './profileWorld';
import { partGeometry } from './bodies';
import { toWorld } from './snapPoints';
import { strips } from './banding';
import { woodVolume } from './weight';
import { designValues, documentToDesign } from './refineDesign';

const v = (x: number, y: number, z: number) => ({ x, y, z });
const part = (name: string, role: string, at: [number, number, number], size: [number, number, number]): GeneratedPart =>
  ({ name, role, material: 'oak', at: v(...at), size: v(...size) });
const d = (parts: GeneratedPart[], assemblies: GeneratedAssembly[] = []): GeneratedDesign => ({ name: 'T', parts, assemblies });
const LEG: [number, number, number] = [1.75, 28, 1.75];
const legs = (role = 'leg') => [
  part('Leg 1', role, [0, 0, 0], LEG), part('Leg 2', role, [20, 0, 0], LEG),
  part('Leg 3', role, [0, 0, 20], LEG), part('Leg 4', role, [20, 0, 20], LEG),
];
/** Every hole centre in world coordinates, sorted: what the part drills, however it is stored. */
const worldHoleCentres = (b: Board) => boardHoles(b).map((h) => {
  const local = { length: h.centre[0], width: h.centre[1], thickness: h.centre[2] };
  return axisDimensions(b).map((dim, i) => b.position[i]! + toWorldOffset(b, i, local[dim]));
}).sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]! || p[2]! - q[2]!);
const shapedNames = (doc: ReturnType<typeof designToDocument>['doc']) =>
  [...doc.boards, ...doc.definitions.flatMap((x) => x.boards)].filter(isShaped).map((b) => b.name).sort();

describe('linkByRole (through designToDocument)', () => {
  it('links equal parts of one role', () => {
    const { doc } = designToDocument(d(legs()));
    expect(doc.shapes).toHaveLength(1);
    expect(shapedNames(doc)).toEqual(['Leg 1', 'Leg 2', 'Leg 3', 'Leg 4']);
  });

  it('leaves a differing part of the role plain', () => {
    const ps = legs();
    ps[3] = part('Leg 4', 'leg', [20, 0, 20], [1.75, 27, 1.75]);
    const { doc } = designToDocument(d(ps));
    expect(shapedNames(doc)).toEqual(['Leg 1', 'Leg 2', 'Leg 3']);
  });

  it('links each class of equal parts within one role separately', () => {
    const { doc } = designToDocument(d([
      part('Case L', 'side', [0, 0, 0], [0.75, 30, 12]), part('Case R', 'side', [20, 0, 0], [0.75, 30, 12]),
      part('Drawer L', 'side', [2, 0, 0], [0.5, 4, 10]), part('Drawer R', 'side', [10, 0, 0], [0.5, 4, 10]),
    ]));
    expect(doc.shapes).toHaveLength(2);
    expect(shapedNames(doc)).toHaveLength(4);
  });

  it('does not link equal parts with different roles', () => {
    const { doc } = designToDocument(d([
      part('Top', 'top', [0, 30, 0], [30, 0.75, 11]), part('Shelf', 'shelf', [0, 10, 0], [30, 0.75, 11]),
    ]));
    expect(doc.shapes).toHaveLength(0);
  });

  it('does not link parts with no role', () => {
    const { doc } = designToDocument(d(legs('')));
    expect(doc.shapes).toHaveLength(0);
  });

  it("treats role spelling drift as one role (review focus 3)", () => {
    const ps = legs();
    ps[0] = { ...ps[0], role: 'Leg' };
    ps[1] = { ...ps[1], role: ' leg ' };
    const { doc } = designToDocument(d(ps));
    expect(shapedNames(doc)).toHaveLength(4);
  });

  it('counts a part in a definition placed 3× as ONE user, so alone it stays plain', () => {
    const { doc } = designToDocument(d([], [{
      name: 'Drawer', parts: [part('Side', 'side', [0, 0, 0], [0.5, 4, 10])],
      placements: [{ name: 'A', at: v(0, 0, 0) }, { name: 'B', at: v(0, 5, 0) }, { name: 'C', at: v(0, 10, 0) }],
    }]));
    expect(doc.shapes).toHaveLength(0);
  });

  it('links a loose part with an equal assembly part of the same role', () => {
    const { doc } = designToDocument(d([part('Leg', 'leg', [30, 0, 0], LEG)], [{
      name: 'Frame', parts: [part('Leg', 'leg', [0, 0, 0], LEG)], placements: [{ name: 'F', at: v(0, 0, 0) }],
    }]));
    expect(doc.shapes).toHaveLength(1);
    expect(isShaped(doc.boards[0])).toBe(true);
    expect(isShaped(doc.definitions[0].boards[0])).toBe(true);
  });

  it('links equal shelves running along X and along Z (rotation is own)', () => {
    const { doc } = designToDocument(d([
      part('Shelf A', 'shelf', [0, 0, 0], [30, 0.75, 11]), part('Shelf B', 'shelf', [0, 5, 0], [11, 0.75, 30]),
    ]));
    expect(doc.shapes).toHaveLength(1);
    const [a, b] = worldParts(doc);
    expect([a.length, a.width, a.thickness, a.posture]).toEqual([b.length, b.width, b.thickness, b.posture]);
  });

  it('never stores a role', () => {
    const { doc } = designToDocument(d(legs(), [{
      name: 'Drawer', parts: [part('Side', 'side', [0, 0, 0], [0.5, 4, 10]), part('Side 2', 'side', [5, 0, 0], [0.5, 4, 10])],
      placements: [{ name: 'A', at: v(0, 30, 0) }],
    }]));
    const keys = new Set<string>();
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (typeof x === 'object' && x !== null) for (const [k, val] of Object.entries(x)) { keys.add(k); walk(val); }
    };
    walk(doc);
    expect(keys.has('role')).toBe(false);
    expect(JSON.stringify(doc)).not.toMatch(/#\d/); // no class label leaked into a name or id
  });

  it('a linked generated document survives migrateDocument unchanged', () => {
    const { doc } = designToDocument(d(legs()));
    expect(migrateDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
});

describe('turned links (fu 301)', () => {
  type Dir = '+x' | '-x' | '+z' | '-z';
  const tapered = (name: string, at: [number, number, number], size: [number, number, number], faces: Dir[], role = 'leg'): GeneratedPart =>
    ({ ...part(name, role, at, size), miters: [], bevels: [], chamfers: [], tapers: [{ faces, toward: '-y', start: 20, amount: 0.5 }] });
  // The prompt's corner rule: each leg tapers its two INSIDE faces.
  const inside = (size: [number, number, number] = LEG, role = 'leg') => [
    tapered('Leg FL', [0, 0, 0], size, ['+x', '+z'], role), tapered('Leg FR', [20, 0, 0], size, ['-x', '+z'], role),
    tapered('Leg BL', [0, 0, 20], size, ['+x', '-z'], role), tapered('Leg BR', [20, 0, 20], size, ['-x', '-z'], role),
  ];
  const stored = (doc: ReturnType<typeof designToDocument>['doc']) => [...doc.boards, ...doc.definitions.flatMap((x) => x.boards)];
  const shapeIds = (doc: ReturnType<typeof designToDocument>['doc']) => new Set(stored(doc).filter(isShaped).map((b) => b.shape));
  const world = (doc: ReturnType<typeof designToDocument>['doc']) => flatDocument(doc).boards
    .map((b) => ({ name: b.name, box: boardExtents(b), at: b.position, tapers: worldTapers(b) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  it('identical tapered parts link (the angle-cut id fix)', () => {
    const { doc } = designToDocument(d([0, 20, 40].map((x, i) => tapered(`Leg ${i + 1}`, [x, 0, 0], LEG, ['+x']))));
    expect(doc.shapes).toHaveLength(1);
    expect(shapedNames(doc)).toEqual(['Leg 1', 'Leg 2', 'Leg 3']);
  });

  it('four inside-tapered square legs become ONE component, each world leg unchanged', () => {
    const unlinked = designToDocument(d(inside(LEG, ''))).doc;   // no role: today's encoding, never linked
    const { doc } = designToDocument(d(inside()));
    expect(doc.shapes).toHaveLength(1);
    expect(shapedNames(doc)).toEqual(['Leg BL', 'Leg BR', 'Leg FL', 'Leg FR']);
    expect(world(doc)).toEqual(world(unlinked));
    expect(stored(doc).map((b) => b.rotation).sort((a, b) => a - b)).toEqual([0, 90, 180, 270]);
  });

  it('an outside-tapered set links the same way', () => {
    const outside: GeneratedPart[] = [
      tapered('Leg FL', [0, 0, 0], LEG, ['-x', '-z']), tapered('Leg FR', [20, 0, 0], LEG, ['+x', '-z']),
      tapered('Leg BL', [0, 0, 20], LEG, ['-x', '+z']), tapered('Leg BR', [20, 0, 20], LEG, ['+x', '+z']),
    ];
    expect(designToDocument(d(outside)).doc.shapes).toHaveLength(1);
  });

  it('legs tapered on different numbers of faces do not link', () => {
    const ps = inside();
    ps[3] = tapered('Leg BR', [20, 0, 20], LEG, ['-x']);
    const { doc } = designToDocument(d(ps));
    expect(shapedNames(doc)).toEqual(['Leg BL', 'Leg FL', 'Leg FR']);
  });

  it('a non-square leg set pairs by 180° and the other pair by mirror: one component (fu 432)', () => {
    // A non-square leg turns only by 180°, which pairs FL with BR and FR with BL; FR is FL's mirror image, so FR and BL
    // join FL's Shape as mirrored users (before fu 432: two components).
    const unlinked = designToDocument(d(inside([1.5, 28, 2.5], ''))).doc;
    const { doc } = designToDocument(d(inside([1.5, 28, 2.5])));
    expect(shapeIds(doc).size).toBe(1);
    expect(stored(doc).filter(isShaped).map((b) => [b.name, b.mirrored === true]))
      .toEqual([['Leg FL', false], ['Leg FR', true], ['Leg BL', true], ['Leg BR', false]]);
    expect(world(doc)).toEqual(world(unlinked));
  });

  it('four inside-tapered square legs link by turns, never mirrored (unmirrored candidates come first)', () => {
    const { doc } = designToDocument(d(inside()));
    expect(stored(doc).some((b) => 'mirrored' in b)).toBe(false);
  });

  it('a square flat panel is never turned 90° (its figure would run crosswise)', () => {
    const b = createBoard({ length: 12, width: 12, thickness: 0.75, posture: 'flat', rotation: 0, grain: 'length' });
    expect(turnCandidates(b).map((c) => c.rotation)).toEqual([180]);
  });

  it('a leaning part is never turned (final review M1): its stored turn-0 lean would re-aim under a new rotation', () => {
    const square = createBoard({ length: 16, width: 1.5, thickness: 1.5, posture: 'upright', rotation: 0 });
    expect(turnCandidates(square).map((c) => c.rotation)).toEqual([90, 180, 270]);
    expect(turnCandidates({ ...square, lean: { x: 0.2, z: 0.1, face: 'width' } })).toEqual([]);
  });

  it('a part with a compound end cut is never turned (square-set legs spec §4, through `keepsExactly`)', () => {
    // A miter in the shape worldAngles reads (through station 0 at depth 0), so only keepsExactly stands between it and a turn
    // that would re-store the cut without its `across`.
    const square = createBoard({ length: 16, width: 1.5, thickness: 1.5, posture: 'upright', rotation: 0 });
    const miter = { id: 'm', ...miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: 0.2 }, square) };
    expect(turnCandidates({ ...square, angleCuts: [miter] }).length).toBeGreaterThan(0);
    expect(turnCandidates({ ...square, angleCuts: [{ ...miter, across: { rise: 0.1, from: 'min' } }] })).toEqual([]);
  });

  it('a part with a tilted hole row is never turned (angled holes spec §9)', () => {
    const square = createBoard({ length: 16, width: 1.5, thickness: 1.5, posture: 'upright', rotation: 0 });
    const row = { id: 'h', face: 'width' as const, from: 'min' as const, diameter: 0.5, depth: 0.5, along: 'length' as const, alongFrom: 'min' as const,
      station: 8, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.75 };
    expect(turnCandidates({ ...square, holes: [row] }).length).toBeGreaterThan(0);
    expect(turnCandidates({ ...square, holes: [{ ...row, tiltAlong: 0.2 }] })).toEqual([]);
    expect(turnCandidates({ ...square, holes: [{ ...row, tiltAcross: 0.2 }] })).toEqual([]);
  });

  it('turnCandidates of a headed part is empty (counterbores spec §9, through `keepsExactly`)', () => {
    // `worldHoles` → `holeRowsFor` re-store rows with no head, so only keepsExactly stands between a headed row and a turn
    // that would drop its head.
    const square = createBoard({ length: 16, width: 1.5, thickness: 1.5, posture: 'upright', rotation: 0 });
    const row = { id: 'h', face: 'width' as const, from: 'min' as const, diameter: 0.25, depth: 0.75, along: 'length' as const, alongFrom: 'min' as const,
      station: 8, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.75 };
    expect(turnCandidates({ ...square, holes: [row] }).length).toBeGreaterThan(0);
    expect(turnCandidates({ ...square, holes: [{ ...row, head: 'counterbore', headDiameter: 0.5, headDepth: 0.25 }] })).toEqual([]);
    expect(turnCandidates({ ...square, holes: [{ ...row, head: 'countersink', headDiameter: 0.5, headAngle: 82 }] })).toEqual([]);
  });

  it('a part with rectangular cuts is never turned', () => {
    const b = createBoard({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright',
      cuts: [{ id: 'c', face: 'width', from: 'max', across: 'length', offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 }] });
    expect(turnCandidates(b)).toEqual([]);
  });

  it('candidates keep the world box, position and tapered faces', () => {
    const b: Board = { ...createBoard({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright', rotation: 0, position: [3, 0, 4] }),
      angleCuts: [{ id: 'a1', ...taperCut({ face: 'width', from: 'max', end: 'min', start: 20, amount: 0.5 }) }] };
    const cs = turnCandidates(b);
    expect(cs.map((c) => c.rotation)).toEqual([90, 180, 270]);
    for (const c of cs) {
      expect(boardExtents(c)).toEqual(boardExtents(b));
      expect(c.position).toEqual(b.position);
      expect(worldTapers(c)).toEqual(worldTapers(b));
    }
  });

  it('alignedTo takes the representative\'s ids only when the angle cuts match by geometry', () => {
    const t = (id: string, start: number) => ({ id, ...taperCut({ face: 'width', from: 'max', end: 'min', start, amount: 0.5 }) });
    const rep: Board = { ...createBoard({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright' }), angleCuts: [t('r1', 20)] };
    const same: Board = { ...rep, id: 'other', angleCuts: [t('x9', 20)] };
    expect(alignedTo(rep, same)?.angleCuts.map((c) => c.id)).toEqual(['r1']);
    expect(alignedTo(rep, { ...same, angleCuts: [t('x9', 19)] })).toBeNull();
    const plain = createBoard({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright' });
    expect(alignedTo({ ...plain, id: 'p0' }, plain)).toBe(plain);   // no angle cuts: the same object, as today
  });

  it('an untapered design links exactly as before: the same stored objects and turns', () => {
    const { doc } = designToDocument(d(legs()));
    expect(stored(doc).map((b) => b.rotation)).toEqual([0, 0, 0, 0]);
    expect(doc.shapes).toHaveLength(1);
  });
});

describe('turned links with chamfers (AI-angles spec §7)', () => {
  type Dir = '+x' | '-x' | '+z' | '-z';
  const chamfered = (name: string, at: [number, number, number], edge: [Dir, Dir], role = 'leg'): GeneratedPart =>
    ({ ...part(name, role, at, LEG), chamfers: [{ edge, legs: [0.25, 0.25] }] });
  // Each leg chamfered on its OUTSIDE vertical corner: four different stored parts until turned.
  const outside = (role = 'leg') => [
    chamfered('Leg FL', [0, 0, 0], ['-x', '-z'], role), chamfered('Leg FR', [20, 0, 0], ['+x', '-z'], role),
    chamfered('Leg BL', [0, 0, 20], ['-x', '+z'], role), chamfered('Leg BR', [20, 0, 20], ['+x', '+z'], role),
  ];
  it('four legs chamfered on their outside corners become ONE component, each world leg unchanged', () => {
    const unlinked = designToDocument(d(outside(''))).doc;
    const { doc } = designToDocument(d(outside()));
    expect(doc.shapes).toHaveLength(1);
    const w = (x: typeof doc) => flatDocument(x).boards.map((b) => ({ name: b.name, box: boardExtents(b), at: b.position, a: worldAngles(b) })).sort((p, q) => p.name.localeCompare(q.name));
    expect(w(doc)).toEqual(w(unlinked));
  });
  it("legs beveled at a Refine-kept slope link through turns (the exact-angle map re-stores the slope)", () => {
    // 0.7 is no 0.1° step: only the exact-angle map (as Refine passes it) stores it; turned candidates must keep it too.
    const deg = miterDegrees(0.7);
    type Dir = '+x' | '-x' | '+z' | '-z';
    const beveled = (name: string, at: [number, number, number], face: Dir, longPoint: Dir): GeneratedPart =>
      ({ ...part(name, 'leg', at, LEG), bevels: [{ face, longPoint, angle: deg }] });
    const { doc } = designToDocument(d([
      // Each leg the front-left one turned about Y (no mirror pair): outside face, long point turned with it.
      beveled('Leg FL', [0, 0, 0], '-x', '-z'), beveled('Leg FR', [20, 0, 0], '-z', '+x'),
      beveled('Leg BL', [0, 0, 20], '+z', '-x'), beveled('Leg BR', [20, 0, 20], '+x', '+z'),
    ]), { exactAngles: new Map([[deg, 0.7]]) });
    expect(doc.shapes).toHaveLength(1);
  });
  it('a leg with a rectangular cut is not turned (fu 314)', () => {
    const b = flatDocument(designToDocument(d([chamfered('Leg', [0, 0, 0], ['-x', '-z'])])).doc).boards[0]!;
    expect(turnCandidates({ ...b, cuts: [{ id: 'k', face: 'width', from: 'min', across: 'length', offset: 2, width: 1, depth: 0.25, stopMin: 0, stopMax: 0 }] })).toEqual([]);
  });
});

describe('turned candidates and holes', () => {
  it('re-stores a holed part per turn, every hole centre where it was (AI-holes spec §5)', () => {
    const leg: Board = { ...createBoard({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright', position: [3, 0, 4] }),
      holes: [{ id: 'h1', face: 'width', from: 'max', diameter: 0.375, depth: 1, along: 'length', alongFrom: 'max', station: 2, count: 3, pitch: 1.25, acrossFrom: 'min', inset: 0.5 },
        { id: 'h0', face: 'thickness', from: 'min', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'max', inset: 0.75 },
        // Metric, 9 mm from a MAX side: its world offset (1.75in − 9 mm) is on neither hole grid, so it must not be snapped.
        { id: 'hm', face: 'width', from: 'min', diameter: 5 / 25.4, depth: 12 / 25.4, along: 'length', alongFrom: 'min', station: 37 / 25.4, count: 4, pitch: 32 / 25.4, acrossFrom: 'max', inset: 9 / 25.4 }] };
    const cs = turnCandidates(leg);
    expect(cs.map((c) => c.rotation)).toEqual([90, 180, 270]);
    // Ids by index from the ORIGINAL's rows sorted canonically: positional only (the turned frame's canonical order may pair
    // an id with another row; alignedTo overwrites them), so this pins the id SET and order, not which row holds which.
    const ids = sortHoleRows(leg.holes).map((r) => r.id);
    for (const c of cs) {
      expect(boardExtents(c)).toEqual(boardExtents(leg));
      expect(worldHoleCentres(c)).toEqual(worldHoleCentres(leg));
      expect(worldHoles(c)).toEqual(worldHoles(leg));
      expect(c.holes.map((r) => r.id)).toEqual(ids);
      expect(sortHoleRows(c.holes)).toEqual(c.holes);
    }
  });

  it('offers turned candidates for an arched-only part, its arch on the same world edge (AI-curves spec B4; was: none, curves spec §7)', () => {
    const leg: Board = { ...createBoard({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright' }), curves: [{ ...ARCH, start: [3, 0], segments: [{ type: 'arc', to: [6, 0], side: 'left', rise: 0.5 }, { type: 'line', to: [3, 0] }] }] };
    const cs = turnCandidates(leg);
    expect(cs.length).toBeGreaterThan(0);
    for (const c of cs) expect(worldCurves(c)).toEqual(worldCurves(leg));
  });

  it('still offers none for a part with a rectangular cut beside its bands (AI-bands spec §5)', () => {
    const edged: Board = { ...createBoard({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright' }),
      bands: [{ side: { across: 'width', from: 'min' }, type: BUILT_IN_BAND_ID }] };
    expect(turnCandidates(edged).length).toBeGreaterThan(0);
    expect(turnCandidates({ ...edged, cuts: [{ id: 'k', face: 'width', from: 'min', across: 'length', offset: 2, width: 1, depth: 0.25, stopMin: 0, stopMax: 0 }] })).toEqual([]);
  });
});

describe('linking banded parts (AI-bands spec §5)', () => {
  const stored = (doc: ReturnType<typeof designToDocument>['doc']) => [...doc.boards, ...doc.definitions.flatMap((x) => x.boards)];
  const shelf = (name: string, x: number, role = 'shelf'): GeneratedPart =>
    ({ ...part(name, role, [x, 0, 0], [20, 0.75, 10]), bands: [{ edge: '-z', edging: 'veneer' }] });

  it('two equal edged shelves link as ONE Shape', () => {
    const { doc } = designToDocument(d([shelf('Shelf A', 0), shelf('Shelf B', 30)]));
    expect(doc.shapes).toHaveLength(1);
    expect(shapedNames(doc)).toEqual(['Shelf A', 'Shelf B']);
    expect(flatDocument(doc).boards.every((b) => b.bands.length === 1)).toBe(true);
  });

  it('a turned banded part is re-stored per turn on the same world edge, and links to its twin', () => {
    // A square flat panel turns only by 180° (its figure would run crosswise at 90°), and the band follows its world edge.
    const leg: Board = { ...createBoard({ length: 12, width: 12, thickness: 0.75, posture: 'flat', rotation: 0, grain: 'length', position: [3, 0, 4] }),
      bands: [{ side: { across: 'width', from: 'max' }, type: BUILT_IN_BAND_ID }] };
    const cs = turnCandidates(leg);
    expect(cs.map((c) => c.rotation)).toEqual([180]);
    expect(cs[0]!.bands).not.toEqual(leg.bands);   // stored on the opposite side: the world edge is what is kept
    for (const c of cs) {
      expect(c.bands).toHaveLength(1);
      expect(worldBands(c)).toEqual(worldBands(leg));
    }
    // A twin stored at another turn (its band re-stored there) is not the same stored part, yet links through a turn.
    const twin = { ...cs[0]!, id: 'twin' };
    expect(sameShared(leg, twin)).toBe(false);
    expect(alignedTo(leg, twin)).toBeNull();
    const back = turnCandidates(twin).map((c) => alignedTo(leg, c)).find((x) => x !== null);
    expect(back).toBeDefined();
    expect(worldBands(back!)).toEqual(worldBands(leg));
  });

  it('a part whose bands differ in type or edge does not link', () => {
    const { doc } = designToDocument(d([shelf('Shelf A', 0), { ...shelf('Shelf B', 30), bands: [{ edge: '+x', edging: 'veneer' }] }]));
    expect(doc.shapes).toHaveLength(0);
  });

  // Follow-up 432 (was a recorded limit): mirrored case sides with shelf-pin rows on their inside faces AND edging on
  // their front edges. No turn links them (the 180° turn that mirrors the pin rows moves the band to the other stored
  // face), so the right side becomes the left's Shape's MIRRORED user, every world feature where it was.
  it('mirrored sides with pins inside AND edging on the front edge link as ONE Shape, one user mirrored (fu 432)', () => {
    const pins = (face: '+x' | '-x', z: number) =>
      ({ face, diameter: 0.25, depth: 0.375, through: false, offset: v(face === '+x' ? 0.75 : 0, 10, z), toward: '+y' as const, count: 9, pitch: 1.25 });
    const side = (name: string, x: number, inside: '+x' | '-x', role = 'side'): GeneratedPart =>
      ({ ...part(name, role, [x, 0, 0], [0.75, 30, 12]), holes: [pins(inside, 2), pins(inside, 10)], bands: [{ edge: '-z', edging: 'veneer' }] });
    const world = (doc: ReturnType<typeof designToDocument>['doc']) => flatDocument(doc).boards
      .map((b) => ({ name: b.name, box: boardExtents(b), at: b.position, holes: worldHoleCentres(b), bands: worldBands(b) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const unlinked = designToDocument(d([side('Side L', 0, '+x', ''), side('Side R', 20, '-x', '')])).doc;
    const { doc } = designToDocument(d([side('Side L', 0, '+x'), side('Side R', 20, '-x')]));
    expect(doc.shapes).toHaveLength(1);
    const users = stored(doc).filter(isShaped);
    expect(users.map((b) => [b.name, b.mirrored === true])).toEqual([['Side L', false], ['Side R', true]]);
    expect('mirrored' in users[0]!).toBe(false);   // stored only when true
    expect(world(doc)).toEqual(world(unlinked));
    expect(world(doc).every((p) => p.holes.length === 18 && p.bands.length === 1)).toBe(true);
    // The link survives the loader (schema 21: the flag is an own field of a shaped part).
    expect(migrateDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
});

describe('linking holed parts (AI-holes spec §5)', () => {
  const row = (face: '+x' | '-x', z: number) =>
    ({ face, diameter: 0.25, depth: 0.375, through: false, offset: v(face === '+x' ? 0.75 : 0, 10, z), toward: '+y' as const, count: 9, pitch: 1.25 });
  const side = (name: string, x: number, inside: '+x' | '-x', role = 'side'): GeneratedPart =>
    ({ ...part(name, role, [x, 0, 0], [0.75, 30, 12]), holes: [row(inside, 2), row(inside, 10)] });
  // A case's two sides, shelf-pin rows on their INSIDE faces: mirror images, the same part turned 180°.
  const sides = (role = 'side') => [side('Side L', 0, '+x', role), side('Side R', 20, '-x', role)];
  const stored = (doc: ReturnType<typeof designToDocument>['doc']) => [...doc.boards, ...doc.definitions.flatMap((x) => x.boards)];
  const world = (doc: ReturnType<typeof designToDocument>['doc']) => flatDocument(doc).boards
    .map((b) => ({ name: b.name, box: boardExtents(b), at: b.position, holes: worldHoleCentres(b) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  it('alignedTo takes the representative\'s hole ids only when the rows match by geometry', () => {
    const r = (id: string, station: number) => ({ id, face: 'width' as const, from: 'max' as const, diameter: 0.25, depth: 0.375 as number | 'through',
      along: 'length' as const, alongFrom: 'min' as const, station, count: 4, pitch: 1.25, acrossFrom: 'min' as const, inset: 2 });
    const rep: Board = { ...createBoard({ length: 30, width: 12, thickness: 0.75, posture: 'upright' }), holes: [r('r1', 2), r('r2', 8)] };
    const same: Board = { ...rep, id: 'other', holes: [r('x1', 2), r('x2', 8)] };
    expect(alignedTo(rep, same)?.holes.map((h) => h.id)).toEqual(['r1', 'r2']);
    expect(alignedTo(rep, { ...same, holes: [r('x1', 2), r('x2', 9)] })).toBeNull();
    expect(alignedTo(rep, { ...same, holes: [r('x1', 2)] })).toBeNull();
    expect(alignedTo(rep, { ...same, holes: [r('x1', 2), r('x2', 8), r('x3', 14)] })).toBeNull();
  });

  it('two equal holed parts of one role link (the hole-id alignment)', () => {
    const { doc } = designToDocument(d([side('Side A', 0, '+x'), side('Side B', 20, '+x')]));
    expect(doc.shapes).toHaveLength(1);
    expect(shapedNames(doc)).toEqual(['Side A', 'Side B']);
  });

  it('mirrored case sides (pins on their inside faces) link as ONE Shape, each world side unchanged', () => {
    const unlinked = designToDocument(d(sides(''))).doc;   // no role: never linked
    expect(unlinked.shapes).toHaveLength(0);
    const plain = unlinked.boards.filter((b): b is Board => !isShaped(b));   // no shapes: every part is plain
    expect(plain).toHaveLength(2);
    expect(sameShared(plain[0]!, plain[1]!)).toBe(false);   // they differ as stored: only a turn can link them
    const { doc } = designToDocument(d(sides()));
    expect(doc.shapes).toHaveLength(1);
    const users = stored(doc).filter(isShaped);
    expect(users.map((b) => b.name).sort()).toEqual(['Side L', 'Side R']);
    expect(new Set(users.map((b) => b.shape))).toEqual(new Set([doc.shapes[0]!.id]));
    expect(world(doc)).toEqual(world(unlinked));
    expect(world(doc).every((p) => p.holes.length === 18)).toBe(true);
  });

  for (const D of [10, 11.8125]) {
    it(`metric mirrored case sides (D = ${D}, rows 37 mm from the front and the back) link as ONE Shape (final review I1)`, () => {
      const MM = (n: number) => n / 25.4;
      const metricRow = (face: '+x' | '-x', z: number) =>
        ({ face, diameter: MM(5), depth: MM(12), through: false, offset: v(face === '+x' ? 0.75 : 0, MM(64), z), toward: '+y' as const, count: 9, pitch: MM(32) });
      const metricSide = (name: string, x: number, inside: '+x' | '-x', role: string): GeneratedPart =>
        ({ ...part(name, role, [x, 0, 0], [0.75, 30, D]), holes: [metricRow(inside, MM(37)), metricRow(inside, D - MM(37))] });
      const both = (role: string) => [metricSide('Side L', 0, '+x', role), metricSide('Side R', 20, '-x', role)];
      const unlinked = designToDocument(d(both(''))).doc;
      const { doc } = designToDocument(d(both('side')));
      expect(doc.shapes).toHaveLength(1);
      expect(stored(doc).filter(isShaped).map((b) => b.name).sort()).toEqual(['Side L', 'Side R']);
      // Each world side unchanged; a metric centre read through another stored form may differ by an ulp.
      const near = (x: ReturnType<typeof world>) => x.map((p) => ({ ...p, holes: p.holes.map((h) => h.map((c) => Math.round(c * 1e9) / 1e9)) }));
      expect(near(world(doc))).toEqual(near(world(unlinked)));
      expect(world(doc).every((p) => p.holes.length === 18)).toBe(true);
      // Every row stores 37 mm from its side, exactly.
      for (const b of flatDocument(doc).boards) expect(b.holes.map((h) => h.inset)).toEqual([MM(37), MM(37)]);
    });
  }

  it('sides whose rows differ do not link', () => {
    const ps = sides();
    ps[1] = { ...ps[1]!, holes: [row('-x', 2), row('-x', 9)] };
    expect(designToDocument(d(ps)).doc.shapes).toHaveLength(0);
  });
});

describe('linking profiled parts (AI-profiles spec §5)', () => {
  const top = (name: string, x: number, role = 'top'): GeneratedPart =>
    ({ ...part(name, role, [x, 0, 0], [20, 0.75, 10]),
      profiles: [{ edge: ['+y', '+z'], kind: 'roundover', size: 0.25, fillet: 0, depth: 0, facing: 'face', allRound: false, start: 0, end: 20 }] });

  it('two equal profiled tops link as ONE Shape and keep their profile', () => {
    const { doc } = designToDocument(d([top('Top A', 0), top('Top B', 30)]));
    expect(doc.shapes).toHaveLength(1);
    expect(flatDocument(doc).boards.every((b) => b.profiles.length === 1)).toBe(true);
  });

  it('tops whose profiles differ do not link', () => {
    const b = top('Top B', 30);
    const { doc } = designToDocument(d([top('Top A', 0), { ...b, profiles: [{ ...b.profiles![0]!, size: 0.375 }] }]));
    expect(doc.shapes).toHaveLength(0);
  });

  it('a quarter-turned square profiled part is re-stored per turn on the same world edge, ids by index, and links to its twin', () => {
    const base = createBoard({ length: 12, width: 12, thickness: 0.75, posture: 'flat', rotation: 0, grain: 'length', position: [3, 0, 4] });
    const leg: Board = { ...base, profiles: [{ id: 'pa', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face',
      run: { start: { side: { across: 'width', from: 'max' }, from: 'max', at: 2 }, end: { side: { across: 'width', from: 'max' }, from: 'min', at: 2 } } } as never] };
    const w = worldProfiles(leg);
    expect(w).not.toBeNull();
    const cs = turnCandidates(leg);
    expect(cs.length).toBeGreaterThan(0);   // the guard no longer refuses a profiled part
    for (const c of cs) {
      expect(c.profiles).toHaveLength(1);
      expect(worldProfiles(c)).toEqual(w);
    }
    const twin = { ...cs[0]!, id: 'twin', profiles: cs[0]!.profiles.map((p) => ({ ...p, id: 'zz' })) };
    expect(alignedTo(leg, twin)).toBeNull();   // stored at another turn: not the same stored part
    const back = turnCandidates(twin).map((c) => alignedTo(leg, c)).find((x) => x !== null);
    expect(back).toBeDefined();
    expect(back!.profiles.map((p) => p.id)).toEqual(['pa']);   // the representative's id is adopted
  });

  it.each([2.0123456, 1 / 3, 2 + 1 / 3])('a turn never moves an off-grid stop (the exact set), at %s', (AT) => {
    const base = createBoard({ length: 12, width: 12, thickness: 0.75, posture: 'flat', rotation: 0, grain: 'length', position: [3, 0, 4] });
    const leg: Board = { ...base, profiles: [{ id: 'pa', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face',
      run: { start: { side: { across: 'width', from: 'max' }, from: 'max', at: AT }, end: { side: { across: 'width', from: 'max' }, from: 'min', at: 2 } } } as never] };
    const w = worldProfiles(leg)!;
    const cs = turnCandidates(leg);
    expect(cs.length).toBeGreaterThan(0);
    for (const c of cs) expect(worldProfiles(c)).toEqual(w);
    // The turn and back returns the original station exactly, and the turned twin links.
    const back = turnCandidates({ ...cs[0]!, id: 'twin' }).map((c) => alignedTo(leg, c)).find((x) => x !== null);
    expect(back).toBeDefined();
    expect((back!.profiles[0]!.run as never as { start: { at: number } }).start.at).toBe(AT);
  });

  it('a part with a two-side run never turns', () => {
    const base = createBoard({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright' });
    const mkEnd = (from: 'min' | 'max', across: 'width' | 'length', at: number) =>
      ({ side: { across, from }, from: 'min', at }) as never;
    const two: Board = { ...base, profiles: [{ id: 'q', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face',
      run: { start: mkEnd('min', 'width', 1), end: mkEnd('min', 'length', 1) } } as never] };
    expect(turnCandidates({ ...two, profiles: [] }).length).toBeGreaterThan(0);
    expect(turnCandidates(two)).toEqual([]);
  });
});

describe('mirror twins (fu 432, mirrored-links spec §5.1)', () => {
  const stored = (doc: SloydDocument) => [...doc.boards, ...doc.definitions.flatMap((x) => x.boards)];
  const features = (b: Board) => ({ name: b.name, box: boardExtents(b), at: b.position, holes: worldHoleCentres(b), bands: worldBands(b),
    angles: worldAngles(b), tapers: worldTapers(b), profiles: worldProfiles(b) });
  const pins = (face: '+x' | '-x', z: number) =>
    ({ face, diameter: 0.25, depth: 0.375, through: false, offset: v(face === '+x' ? 0.75 : 0, 10, z), toward: '+y' as const, count: 9, pitch: 1.25 });
  // Case sides, pins on their inside faces, edging on the front: only a TURNED mirror candidate links them.
  const edged = (name: string, x: number, inside: '+x' | '-x', role = 'side'): GeneratedPart =>
    ({ ...part(name, role, [x, 0, 0], [0.75, 30, 12]), holes: [pins(inside, 2), pins(inside, 10)], bands: [{ edge: '-z', edging: 'veneer' }] });
  const caseSides = () => {
    const doc = designToDocument(d([edged('Side L', 0, '+x', ''), edged('Side R', 20, '-x', '')])).doc;
    return doc.boards as Board[];
  };
  const docOf = (boards: Board[], definitions: SloydDocument['definitions'] = []): SloydDocument =>
    ({ ...createDocument('T'), boards, definitions });

  it('mirrorCandidates: the part and each turn, features mirrored, flagged; each resolves to the part\'s own world', () => {
    const [, right] = caseSides();
    const cs = mirrorCandidates(right!);
    expect(cs.map((c) => [c.rotation, c.mirrored])).toEqual([[90, true], [270, true]]);
    // A flagged candidate as a stored user draws mirrorFeatures of its stored features: the part itself, exactly.
    for (const c of cs) expect(features(mirrorFeatures(c))).toEqual(features(right!));
  });

  it('pins-only case sides still link by the 180° turn, unmirrored (unmirrored candidates come first)', () => {
    // Mutation check: trying mirror candidates before turns stores Side R mirrored at 270 — this fails then.
    const row = (face: '+x' | '-x', z: number) => pins(face, z);
    const side = (name: string, x: number, inside: '+x' | '-x'): GeneratedPart =>
      ({ ...part(name, 'side', [x, 0, 0], [0.75, 30, 12]), holes: [row(inside, 2), row(inside, 10)] });
    const { doc } = designToDocument(d([side('Side L', 0, '+x'), side('Side R', 20, '-x')]));
    expect(doc.shapes).toHaveLength(1);
    expect(stored(doc).filter(isShaped).map((b) => [b.name, 'mirrored' in b])).toEqual([['Side L', false], ['Side R', false]]);
  });

  for (const [posture, rotation] of [['upright', 0], ['flat', 90], ['on-edge', 270]] as const) {
    it(`a curved mirror pair (chiralCurved, ${posture} at ${rotation}°) links by the UNTURNED mirror candidate`, () => {
      const left: Board = { ...chiralCurved(posture), id: 'L', name: 'Left', rotation, position: [0, 0, 0] };
      const right: Board = { ...mirrorInPlace(left), id: 'R', name: 'Right', position: [30, 0, 0] };
      expect(turnCandidates(right)).toEqual([]);
      expect(mirrorCandidates(right)).toHaveLength(1);
      const before = docOf([left, right]);
      const doc = linkByRole(before, new Map([['L', 'side'], ['R', 'side']]));
      expect(doc.shapes).toHaveLength(1);
      expect(doc.boards.map((b) => [b.id, isShaped(b), b.mirrored === true])).toEqual([['L', true, false], ['R', true, true]]);
      // The world parts are the input's, field for field (curves and rectangular cuts included).
      const strip = (b: Board) => { const { shape: _s, mirrored: _m, ...rest } = b; return rest; };
      expect(worldParts(doc).map(strip)).toEqual(worldParts(before).map(strip));
    });
  }

  it('a part with no twin (a near-miss of a mirror image) is stored exactly as input, no flag', () => {
    // Side R with its rows a little off (9 not 10 from the front): no candidate, mirrored or not, matches Side L.
    const [left] = caseSides();
    const near = designToDocument(d([{ ...edged('Side R', 20, '-x', ''), holes: [pins('-x', 2), pins('-x', 9)] }])).doc.boards[0] as Board;
    expect(mirrorCandidates(near).length).toBeGreaterThan(0);
    const doc = linkByRole(docOf([left!, near]), new Map([[left!.id, 'side'], [near.id, 'side']]));
    expect(doc.shapes).toHaveLength(0);
    expect(doc.boards).toEqual([left, near]);   // a one-user Shape dissolves to an equal copy, as for any part
    expect(stored(doc).some((b) => 'mirrored' in b)).toBe(false);
  });

  // In `stored` order (loose parts, then each definition's) the first is the representative and the second the mirror
  // candidate. A definition nothing places is never seen by linksToShapes, which judges worldParts.
  it('a mirror candidate linksToShapes leaves plain is replaced by the ORIGINAL part (never stored)', () => {
    // Loose Side R is the representative (it builds a Shape alone and dissolves); Side L, its mirror twin, sits in a
    // definition nothing places, so its candidate is never converted. Mutation check: without the restore, Side L is
    // stored as the plain candidate with reflected features and the flag.
    const [left, right] = caseSides();
    const def = { id: 'D', boards: [left!], instances: [], hardware: [] };
    const doc = linkByRole(docOf([right!], [def]), new Map([[left!.id, 'side'], [right!.id, 'side']]));
    expect(doc.shapes).toHaveLength(0);
    expect(doc.definitions[0]!.boards[0]).toBe(left);
    expect(doc.boards[0]).toEqual(right);   // a one-user Shape dissolves to an equal copy, as for any part
    expect(stored(doc).some((b) => 'mirrored' in b)).toBe(false);
  });

  it('a mirror candidate left the ONLY user of its Shape is replaced by the ORIGINAL part (never stored)', () => {
    // Side R, the representative, sits in an UNPLACED definition; Side L, in a placed one, is its mirror candidate and
    // alone builds the Shape. Mutation check: without the restore, dissolveShapes stores it at the candidate's turn.
    const [left, right] = caseSides();
    const unplaced = { id: 'D1', boards: [right!], instances: [], hardware: [] };
    const placed = { id: 'D2', boards: [left!], instances: [], hardware: [] };
    const doc0: SloydDocument = { ...docOf([], [unplaced, placed]),
      instances: [{ id: 'I', name: 'Case', definition: 'D2', position: [0, 0, 0], rotation: 0 }] };
    const doc = linkByRole(doc0, new Map([[left!.id, 'side'], [right!.id, 'side']]));
    expect(doc.shapes).toHaveLength(0);
    expect(doc.definitions[1]!.boards[0]).toBe(left);
    expect(doc.definitions[0]!.boards[0]).toBe(right);
  });
});

describe('round tenons in linkByRole (round tenons spec §3.1)', () => {
  // A plain flat rung, chiral by its tenon alone: one on the max end only.
  const T = { id: 't1', end: 'max' as const, diameter: 0.75, length: 1 };
  const rung = (): Board => ({ ...createBoard({ id: 'L', name: 'Left', length: 18, width: 1.5, thickness: 1.25, posture: 'flat' }), tenons: [T] });
  const strip = (b: Board) => { const { shape: _s, mirrored: _m, ...rest } = b; return rest; };
  const world = (doc: SloydDocument) => worldParts(doc).map(strip).map(({ tenons, ...rest }) => ({ ...rest, tenons: tenons?.map(({ id: _id, ...t }) => t) }));

  it('linkByRole\'s mirror candidate mirrors the tenon', () => {
    const left = rung();
    const right: Board = { ...mirrorInPlace(left), id: 'R', name: 'Right', position: [30, 0, 0], tenons: [{ ...T, id: 't9', end: 'min' }] };
    expect(mirrorCandidates(right).map((c) => c.tenons)).toEqual([[{ ...T, id: 't9', end: 'max' }]]);
    const before: SloydDocument = { ...createDocument('T'), boards: [left, right] };
    const doc = linkByRole(before, new Map([['L', 'rung'], ['R', 'rung']]));
    expect(doc.shapes).toHaveLength(1);
    expect(doc.boards.map((b) => [b.id, isShaped(b), b.mirrored === true])).toEqual([['L', true, false], ['R', true, true]]);
    expect(doc.shapes[0]!.tenons).toEqual([T]);
    // Each world part keeps its tenon on its own end.
    expect(world(doc)).toEqual(world(before));
  });

  it('turnCandidates(tenoned) = [] (a turn would carry the stored end to the other world end)', () => {
    const left = rung();
    expect(turnCandidates(left)).toEqual([]);
    // The same rung turned 180°: its tenon on the other world end. Linked by a turn, it would move.
    const turned: Board = { ...left, id: 'R', name: 'Right', rotation: 180, position: [30, 0, 0], tenons: [{ ...T, id: 't9' }] };
    const before: SloydDocument = { ...createDocument('T'), boards: [left, turned] };
    const doc = linkByRole(before, new Map([['L', 'rung'], ['R', 'rung']]));
    expect(world(doc)).toEqual(world(before));
  });
});

describe('linking arched parts (AI-curves spec B4, B11)', () => {
  // An arch's stations are world offsets from the part's own `at` (curvesFor).
  const apron = (name: string, x: number, role = 'apron', curves: WorldCurve[] = [{ kind: 'arch', dirs: ['-y', '+z'], values: [3, 27, 1.5] }]): GeneratedPart =>
    ({ ...part(name, role, [x, 0, 0], [30, 5, 0.75]), curves });
  /** An on-edge 30 × 5 apron at `rotation`, its arch (world stations `ws`..`we` from its min corner) stored through curvesFor. */
  const turnedApron = (id: string, rotation: 0 | 180, x: number, ws: number, we: number): Board => {
    const b: Board = { ...createBoard({ id, name: id, length: 30, width: 5, thickness: 0.75, posture: 'on-edge', rotation, position: [x, 0, 0] }) };
    const made = curvesFor(b, [{ kind: 'arch', dirs: ['-y', '+z'], values: [ws, we, 1.5] }]);
    if ('fault' in made) throw new Error(made.fault);
    return { ...b, curves: made.curves.map((c, i) => ({ id: `${id}-c${i}`, ...c })) };
  };

  it('two equal arched aprons link (alignedTo re-keys the curve ids)', () => {
    const { doc } = designToDocument(d([apron('Apron A', 0), apron('Apron B', 40)]));
    expect(doc.shapes).toHaveLength(1);
    expect(shapedNames(doc)).toEqual(['Apron A', 'Apron B']);
    expect(flatDocument(doc).boards.map((b) => b.curves.length)).toEqual([1, 1]);
  });

  it('alignedTo takes the representative\'s curve ids only when the curves match field for field', () => {
    const a = turnedApron('A', 0, 0, 3, 27);
    const b = { ...turnedApron('B', 0, 40, 3, 27) };
    expect(b.curves[0]!.id).not.toBe(a.curves[0]!.id);
    expect(alignedTo(a, b)!.curves.map((c) => c.id)).toEqual(a.curves.map((c) => c.id));
    expect(alignedTo(a, turnedApron('C', 0, 40, 3, 26))).toBeNull();
    expect(alignedTo(a, { ...b, curves: [] })).toBeNull();
  });

  it('aprons whose arches differ do not link', () => {
    const { doc } = designToDocument(d([apron('Apron A', 0), apron('Apron B', 40, 'apron', [{ kind: 'arch', dirs: ['-y', '+z'], values: [3, 27, 1.25] }])]));
    expect(doc.shapes).toHaveLength(0);
  });

  it('linked aprons at turns 0 and 180 stay linked once both are arched (B11)', () => {
    // An arch off-centre (2..25 on 30): stored from MIN at 0, from MAX at 180, so only the turn's re-store can pair them.
    const a = turnedApron('A', 0, 0, 2, 25);
    const b = turnedApron('B', 180, 40, 2, 25);
    expect(worldCurves(b)).toEqual(worldCurves(a));
    expect(alignedTo(a, b)).toBeNull();
    const before: SloydDocument = { ...createDocument('T'), boards: [a, b] };
    const doc = linkByRole(before, new Map([['A', 'apron'], ['B', 'apron']]));
    expect(doc.shapes).toHaveLength(1);
    expect(doc.boards.map((x) => [x.id, isShaped(x), x.mirrored === true])).toEqual([['A', true, false], ['B', true, false]]);
    // Each world part keeps its arch where it was.
    for (const [p, q] of worldParts(doc).map((w, i) => [w, worldParts(before)[i]!] as const)) {
      expect(boardExtents(p)).toEqual(boardExtents(q));
      expect(worldCurves(p)).toEqual(worldCurves(q));
    }
  });

  // A SHORT arch near one end (its far station under half the length) is the case `known`'s far-end entries exist for:
  // L − (L − t) is then inexact, and with only `start` and `dim − start` in `known` the turn back drifts (controller ruling).
  it.each([
    [2.0123456, 22.7 - 2.0123456 / 7], [1 / 3, 22.7 - 1 / 21], [2 + 1 / 3, 22.7 - 1 / 3], [0.1, 22.7 - 0.1 / 7],
    [0.1047, 0.55159], [1 / 3, 5 / 7], [0.0261, 0.50737],
  ])('a turn and back never moves an off-grid arch (the exact set and `known`), at %s over %s', (S, span) => {
    const base = createBoard({ id: 'A', length: 30, width: 5, thickness: 0.75, posture: 'on-edge', position: [3, 0, 4] });
    const a: Board = { ...base, curves: [{ id: 'ka', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: S, span, rise: Math.min(1.5, span / 3) }) }] };
    const w = worldCurves(a)!;
    const cs = turnCandidates(a);
    expect(cs.map((c) => c.rotation)).toEqual([180]);
    expect(cs[0]!.curves.map((c) => c.id)).toEqual(['ka']);
    // The world reading crosses L − d once more, so it may differ by an ulp (sameWorldCurve's 1e-9); the STORED round trip is exact.
    worldCurves(cs[0]!)!.forEach((x, i) => x.values.forEach((y, j) => expect(Math.abs(y - w[i]!.values[j]!)).toBeLessThanOrEqual(1e-9)));
    const back = turnCandidates({ ...cs[0]!, id: 'twin', curves: cs[0]!.curves.map((c) => ({ ...c, id: 'zz' })) })
      .map((c) => alignedTo(a, c)).find((x) => x !== null);
    expect(back).toBeDefined();
    expect(back!.curves).toEqual(a.curves);
  });

  it('a part with a carried curve takes no turn', () => {
    const b: Board = { ...createBoard({ length: 30, width: 5, thickness: 0.75, posture: 'on-edge' }), curves: [CARRIED_ARCH] };
    expect(turnCandidates({ ...b, curves: [ARCH] }).length).toBeGreaterThan(0);   // the guard refuses, not the box
    expect(worldCurves(b)).toBeNull();
    expect(turnCandidates(b)).toEqual([]);
  });

  // fu 634 (the user's pick 2026-12-10; B4 kept these unturned): a curved part with a band or a profile turns, and the turned
  // part builds the SAME wood: its world features, its volume, its drawn edges and its solid-edging strips.
  const EDGING: BandType = { id: 'm', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  /** World edges of a part, each segment's two ends as rounded world points, as a sorted list (what the drawings draw). */
  const worldEdges = (x: Board) => partGeometry(x).edges.map((e) => [e[0], e[1]].map((q) => toWorld(x, q)
    .map((v) => (Math.round(v * 1e6) / 1e6 + 0).toFixed(6)).join(',')).sort().join('|')).sort();
  /** A CHIRAL on-edge 30 × 5 apron at `rotation`: an off-centre arch (world 2..25 on `archDir`), a round-over on world 0..20 of
   *  `profileDir`'s edge, and solid edging on `profileDir`'s edge and on the −X end, each stored through its world form. */
  const featured = (id: string, rotation: 0 | 180, x: number, edge: '+y' | '-y'): Board => {
    let b: Board = createBoard({ id, name: id, length: 30, width: 5, thickness: 0.75, posture: 'on-edge', rotation, position: [x, 0, 0] });
    const c = curvesFor(b, [{ kind: 'arch', dirs: ['-y', '+z'], values: [2, 25, 1.5] }]);
    if ('fault' in c) throw new Error(c.fault);
    b = { ...b, curves: c.curves.map((q, i) => ({ id: `${id}-c${i}`, ...q })) };
    const p = profilesFor(b, [{ edge: [edge, '+z'], kind: 'roundover', size: 0.25, fillet: 0, depth: 0, facing: 'face', allRound: false, start: 0, end: 20 }]);
    if ('fault' in p) throw new Error(p.fault);
    b = { ...b, profiles: p.profiles.map((q, i) => ({ id: `${id}-p${i}`, ...q })) };
    const e = bandsFor(b, [{ edge, edging: 'm' }, { edge: '-x', edging: 'm' }], bandTypeOfKey);
    if ('fault' in e) throw new Error(e.fault);
    return { ...b, bands: e.bands };
  };
  it.each([['+y', 'the straight edge'], ['-y', 'the arched edge']] as const)(
    'fu 634: a curved part with a profile and solid edging on %s (%s) turns, and the turn builds the same part', (edge, _where) => {
      for (const rotation of [0, 180] as const) {
        const b = featured('A', rotation, 0, edge);
        const cs = turnCandidates(b);
        expect(cs.map((t) => t.rotation)).toEqual([rotation === 0 ? 180 : 0]);
        const t = cs[0]!;
        expect(t.curves.length + t.profiles.length + t.bands.length).toBe(4);
        expect(worldCurves(t)).toEqual(worldCurves(b));
        expect(worldProfiles(t)).toEqual(worldProfiles(b));
        expect(worldBands(t)).toEqual(worldBands(b));
        expect(Math.abs(woodVolume(t) - woodVolume(b))).toBeLessThanOrEqual(1e-9);
        expect(worldEdges(t)).toEqual(worldEdges(b));
        expect(worldEdges(b).length).toBeGreaterThan(40);
        expect(worldEdges(b).join().includes('NaN')).toBe(false);
        expect(strips(t, [EDGING]).map((q) => [q.finished, q.length])).toEqual(strips(b, [EDGING]).map((q) => [q.finished, q.length]));
        expect(strips(b, [EDGING]).length).toBeGreaterThan(0);
      }
    });

  it('fu 634: two such aprons at turns 0 and 180 link, and each world part keeps its features where they were', () => {
    const a = featured('A', 0, 0, '-y');
    const b = featured('B', 180, 40, '-y');
    expect(alignedTo(a, b)).toBeNull();
    const before: SloydDocument = { ...createDocument('T'), boards: [a, b], bandTypes: [EDGING] };
    const doc = linkByRole(before, new Map([['A', 'apron'], ['B', 'apron']]));
    expect(doc.shapes).toHaveLength(1);
    for (const [p, q] of worldParts(doc).map((w, i) => [w, worldParts(before)[i]!] as const)) {
      expect(boardExtents(p)).toEqual(boardExtents(q));
      expect(worldCurves(p)).toEqual(worldCurves(q));
      expect(worldProfiles(p)).toEqual(worldProfiles(q));
      expect(worldBands(p)).toEqual(worldBands(q));
      expect(worldEdges(p)).toEqual(worldEdges(q));
    }
  });
});

describe('hardware links in linkByRole (hardware-from-holes spec §6, Amended A5)', () => {
  const HW = [{ id: 'S', name: 'Screw', packSize: 100, pricePerPack: null }, { id: 'W', name: 'Washer', packSize: 100, pricePerPack: null }];
  const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('T'), boards, hardwareTypes: HW });
  /** A row's world reading alone: what it drills, however the part stores it. */
  const rowWorld = (b: Board, id: string) => JSON.stringify(worldHoles({ ...b, holes: b.holes.filter((r) => r.id === id) })[0]);
  /** Per world part, each link as type, per-hole count and the WORLD row it names: what a link means, ids aside. */
  const linkWorld = (doc: SloydDocument) => worldParts(doc).map((b) => [b.name,
    b.hardware.map((u) => `${u.type} ${u.count} ${u.row === undefined ? '-' : rowWorld(b, u.row)}`).sort()] as const)
    .sort((p, q) => p[0].localeCompare(q[0]));
  const shapedIds = (doc: SloydDocument) => doc.boards.filter(isShaped).map((b) => b.id).sort();
  const r = (id: string, station: number, count: number) => ({ id, face: 'width' as const, from: 'max' as const, diameter: 0.25, depth: 0.375 as number | 'through',
    along: 'length' as const, alongFrom: 'min' as const, station, count, pitch: 1.25, acrossFrom: 'min' as const, inset: 2 });
  const panel = (id: string, x: number, ids: [string, string], hardware: Board['hardware']): Board =>
    ({ ...createBoard({ id, name: id, length: 30, width: 12, thickness: 0.75, posture: 'upright', position: [x, 0, 0] }),
      holes: [r(ids[0], 2, 4), r(ids[1], 8, 1)], hardware });

  it('plain twins, each linked to its OWN equal row, link as ONE Shape and keep every link on its row', () => {
    const a = panel('A', 0, ['r1', 'r2'], [{ type: 'S', count: 1, row: 'r1' }, { type: 'W', count: 2, row: 'r2' }]);
    const b = panel('B', 20, ['x1', 'x2'], [{ type: 'S', count: 1, row: 'x1' }, { type: 'W', count: 2, row: 'x2' }]);
    const before = docOf([a, b]);
    const doc = linkByRole(before, new Map([['A', 'side'], ['B', 'side']]));
    expect(doc.shapes).toHaveLength(1);
    expect(shapedIds(doc)).toEqual(['A', 'B']);
    expect(linkWorld(doc)).toEqual(linkWorld(before));
  });

  it('twins whose ids sort the other way round still link (the remapped links are re-sorted canonically)', () => {
    const a = panel('A', 0, ['r1', 'r2'], [{ type: 'S', count: 1, row: 'r1' }, { type: 'S', count: 2, row: 'r2' }]);
    // B's first row is `x2`: canonical order (by row id) lists its links the other way round from A's.
    const b = panel('B', 20, ['x2', 'x1'], [{ type: 'S', count: 2, row: 'x1' }, { type: 'S', count: 1, row: 'x2' }]);
    const before = docOf([a, b]);
    const doc = linkByRole(before, new Map([['A', 'side'], ['B', 'side']]));
    expect(doc.shapes).toHaveLength(1);
    expect(linkWorld(doc)).toEqual(linkWorld(before));
  });

  // fu 669: a linked row the candidate does not carry refuses the candidate (null), never keeps the old id, which would name
  // another row of a permutation. Unreachable through turnCandidates (the per-row conversion equals the batch), so driven here
  // with a candidate list missing the linked row; an unlinked row missing is no refusal.
  it('followRows: a linked row not found refuses (null); found, it is remapped; an unlinked row missing is ignored', () => {
    const a = panel('A', 0, ['r1', 'r2'], [{ type: 'S', count: 1, row: 'r1' }]);
    const t: Board = { ...a, rotation: 180 };
    const exact = new Set(worldHoles(a).flatMap((w) => [w.diameter, w.depth, w.pitch, w.offset.x, w.offset.y, w.offset.z]));
    const all = holeRowsFor(t, worldHoles(a), exact);
    if ('fault' in all) throw new Error('fixture');
    const one = (id: string) => { const x = holeRowsFor(t, worldHoles({ ...a, holes: a.holes.filter((r) => r.id === id) }), exact); if ('fault' in x) throw new Error('fixture'); return x.rows[0]!; };
    // r1 re-stored on the candidate as `n1`, r2 as `n2`.
    expect(followRows(a, t, [{ id: 'n1', ...one('r1') }, { id: 'n2', ...one('r2') }], exact)).toEqual([{ type: 'S', count: 1, row: 'n1' }]);
    expect(followRows(a, t, [{ id: 'n2', ...one('r2') }], exact)).toBeNull();          // the linked row is gone
    expect(followRows(a, t, [{ id: 'n1', ...one('r1') }], exact)).toEqual([{ type: 'S', count: 1, row: 'n1' }]);
    expect(all.rows).toHaveLength(2);
  });

  it('twins whose links name NON-corresponding rows do not link', () => {
    const a = panel('A', 0, ['r1', 'r2'], [{ type: 'S', count: 1, row: 'r1' }]);
    const b = panel('B', 20, ['x1', 'x2'], [{ type: 'S', count: 1, row: 'x2' }]);
    expect(linkByRole(docOf([a, b]), new Map([['A', 'side'], ['B', 'side']])).shapes).toHaveLength(0);
  });

  it('twins whose links differ in the per-hole count do not link', () => {
    const a = panel('A', 0, ['r1', 'r2'], [{ type: 'S', count: 1, row: 'r1' }]);
    const b = panel('B', 20, ['x1', 'x2'], [{ type: 'S', count: 2, row: 'x1' }]);
    expect(linkByRole(docOf([a, b]), new Map([['A', 'side'], ['B', 'side']])).shapes).toHaveLength(0);
  });

  /** A square leg with a row on each of its four long faces, stored canonically (as Generate stores one), each row a
   *  different count, so a link on the wrong row counts wrong. A quarter turn re-sorts the rows: every positional id lands
   *  on another row (the trap; asserted below). */
  const fourFaced = (): Board => {
    const base: Board = { ...createBoard({ id: 'A', name: 'A', length: 28, width: 1.75, thickness: 1.75, posture: 'upright' }) };
    const row = (face: 'width' | 'thickness', from: 'min' | 'max', station: number, count: number, diameter: number) =>
      ({ id: '', face, from, diameter, depth: 0.5, along: 'length' as const, alongFrom: 'min' as const, station, count, pitch: 1, acrossFrom: 'min' as const, inset: 0.875 });
    const raw = [row('width', 'max', 2, 3, 0.25), row('thickness', 'min', 5, 1, 0.375), row('width', 'min', 9, 2, 0.5), row('thickness', 'max', 12, 4, 0.3125)];
    const canon = holeRowsFor(base, worldHoles({ ...base, holes: raw.map((x, i) => ({ ...x, id: `q${i}` })) }));
    if ('fault' in canon) throw new Error(canon.fault);
    const holes = canon.rows.map((x, i) => ({ ...x, id: `h${i}` }));
    return { ...base, holes, hardware: [{ type: 'S', count: 1, row: 'h0' }, { type: 'S', count: 2, row: 'h2' }, { type: 'W', count: 1, row: 'h1' }] };
  };

  it('a TURNED twin links and each link follows its ROW, not the positional id (the trap)', () => {
    const leg = fourFaced();
    const cs = turnCandidates(leg);
    expect(cs.map((c) => c.rotation)).toEqual([90, 180, 270]);
    for (const c of cs) {
      // The twin: the leg stored at this turn, its own ids, its links on the same WORLD rows as the leg's.
      const holes = c.holes.map((h, i) => ({ ...h, id: `b${i}` }));
      const twin0: Board = { ...c, id: 'B', name: 'B', position: [10, 0, 0], holes, hardware: [] };
      const idOf = (aid: string) => holes.find((h) => rowWorld(twin0, h.id) === rowWorld({ ...leg, position: [10, 0, 0] }, aid))!.id;
      const twin: Board = { ...twin0, hardware: leg.hardware.map((u) => ({ ...u, row: idOf(u.row!) })) };
      // The trap is live: turned back to the leg's frame, every positional id sits on another row than in the twin.
      const back = turnCandidates(twin).find((t) => t.rotation === leg.rotation)!;
      expect(back.holes.every((h) => rowWorld(back, h.id) !== rowWorld(twin, h.id))).toBe(true);
      const before = docOf([leg, twin]);
      const doc = linkByRole(before, new Map([['A', 'leg'], ['B', 'leg']]));
      expect(doc.shapes).toHaveLength(1);
      expect(shapedIds(doc)).toEqual(['A', 'B']);
      expect(linkWorld(doc)).toEqual(linkWorld(before));
    }
  });

  it('a turned candidate\'s links name its own rows, each the same world row as the original\'s', () => {
    const leg: Board = { ...createBoard({ id: 'A', name: 'A', length: 28, width: 1.75, thickness: 1.75, posture: 'upright' }),
      holes: [{ id: 'h1', face: 'width', from: 'max', diameter: 0.375, depth: 1, along: 'length', alongFrom: 'max', station: 2, count: 3, pitch: 1.25, acrossFrom: 'min', inset: 0.5 },
        { id: 'h0', face: 'thickness', from: 'min', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'max', inset: 0.75 }],
      hardware: [{ type: 'S', count: 1, row: 'h0' }, { type: 'S', count: 2, row: 'h1' }] };
    const cs = turnCandidates(leg);
    expect(cs.length).toBeGreaterThan(0);
    const want = leg.hardware.map((u) => `${u.type} ${u.count} ${rowWorld(leg, u.row!)}`).sort();
    for (const c of cs) expect(c.hardware.map((u) => `${u.type} ${u.count} ${rowWorld(c, u.row!)}`).sort()).toEqual(want);
  });

  it('MIRRORED case sides, each linked on its own front and back rows, link as ONE Shape and keep every link on its row', () => {
    const pins = (face: '+x' | '-x', z: number, count: number) =>
      ({ face, diameter: 0.25, depth: 0.375, through: false, offset: v(face === '+x' ? 0.75 : 0, 10, z), toward: '+y' as const, count, pitch: 1.25 });
    const edged = (name: string, x: number, inside: '+x' | '-x'): GeneratedPart =>
      ({ ...part(name, '', [x, 0, 0], [0.75, 30, 12]), holes: [pins(inside, 2, 9), pins(inside, 10, 5)], bands: [{ edge: '-z', edging: 'veneer' }] });
    const [left, right] = designToDocument(d([edged('Side L', 0, '+x'), edged('Side R', 20, '-x')])).doc.boards as Board[];
    const at = (b: Board, z: number) => b.holes.find((h) => worldHoles({ ...b, holes: [h] })[0]!.offset.z === z)!.id;
    const linked = (b: Board): Board => ({ ...b, hardware: [{ type: 'S', count: 1, row: at(b, 2) }, { type: 'W', count: 3, row: at(b, 10) }] });
    const before = docOf([linked(left!), linked(right!)]);
    const doc = linkByRole(before, new Map([[left!.id, 'side'], [right!.id, 'side']]));
    expect(doc.shapes).toHaveLength(1);
    expect(doc.boards.filter(isShaped)).toHaveLength(2);
    expect(doc.boards.some((b) => b.mirrored === true)).toBe(true);
    expect(linkWorld(doc)).toEqual(linkWorld(before));
  });
});

describe('a twin re-stored an ulp off still links (fu 877 F1)', () => {
  const MM = (n: number) => n / 25.4;
  // A turned on-edge rail with a metric dowel row (the probe's reproduction): stored from the far end in one part and the
  // near end in its twin, so each re-store computes `L − u` in its own frame.
  const rail = (station = 4.1732283464566935, inset = 0.375, alongFrom: 'min' | 'max' = 'max'): Board => ({ ...createBoard({ length: 16, width: 12, thickness: 0.75, posture: 'on-edge' }), id: 'a', name: 'A',
    holes: [{ id: 'h0', face: 'width', from: 'min', diameter: MM(10), depth: MM(10), along: 'length', alongFrom,
      station, count: 2, pitch: MM(32), acrossFrom: 'min', inset }] });
  // Off every hole grid, so no re-store snaps it back (a whole-mm station within 1e-9 of the grid is snapped by holeRowsFor),
  // and stored canonically (from the min end), as every converted part is.
  const offGrid = () => rail(16 - MM(106) - MM(32), 0.25, 'min');
  const linkedPair = (): SloydDocument => {
    const rep = rail();
    const twin = { ...turnCandidates(rep).find((c) => c.rotation === 180)!, id: 'b', name: 'B', position: [40, 0, 0] as [number, number, number] };
    const doc = linkByRole({ ...createDocument(), boards: [rep, twin] }, new Map([['a', 'x'], ['b', 'x']]));
    expect(doc.boards.every(isShaped)).toBe(true);
    return doc;
  };
  const roles = new Map([['a', 'x'], ['b', 'x']]);
  const ulp = (v: number) => v + Math.abs(v) * Number.EPSILON;

  it('a Refine echo of a linked turned metric pair comes back ONE Shape, each world part within 1e-9', () => {
    const before = linkedPair();
    const r = documentToDesign(before, { distinct: 1000, placed: 1000 });
    if ('refused' in r) throw new Error(r.refused.message);
    const { doc } = designToDocument(r.design, { centre: false, exact: designValues(r.design) });
    expect(doc.shapes).toHaveLength(1);
    expect(doc.boards.every(isShaped)).toBe(true);
    const centres = (d: SloydDocument) => flatDocument(d).boards.sort((p, q) => p.name.localeCompare(q.name)).map(worldHoleCentres);
    const got = centres(doc).flat(2);
    const want = centres(before).flat(2);
    expect(got).toHaveLength(want.length);
    got.forEach((x, i) => expect(Math.abs(x - want[i]!)).toBeLessThanOrEqual(1e-9));
  });

  it('a part whose station is one ulp off the representative\'s takes the representative\'s numbers and links', () => {
    const rep = offGrid();
    const off: Board = { ...rep, id: 'b', name: 'B', position: [40, 0, 0], holes: rep.holes.map((h) => ({ ...h, id: 'hb', station: ulp(h.station) })) };
    expect(alignedTo(rep, off)).toBeNull();   // exact comparison says no
    const doc = linkByRole({ ...createDocument(), boards: [rep, off] }, roles);
    expect(doc.shapes).toHaveLength(1);
    expect(doc.boards.every(isShaped)).toBe(true);
    expect(doc.shapes[0]!.holes.map((h) => h.station)).toEqual([rep.holes[0]!.station]);
    expect(doc.shapes[0]!.holes.map((h) => h.id)).toEqual(['h0']);
  });

  it.each([['station', 2e-9], ['inset', 2e-9], ['diameter', 1e-6]] as const)('a part whose %s is %s off does not link', (field, by) => {
    const rep = offGrid();
    const off: Board = { ...rep, id: 'b', name: 'B', position: [40, 0, 0], holes: rep.holes.map((h) => ({ ...h, [field]: h[field] + by })) };
    const doc = linkByRole({ ...createDocument(), boards: [rep, off] }, roles);
    expect(doc.shapes).toHaveLength(0);
    expect(doc.boards).toEqual([rep, off]);
  });

  it('a mirror twin an ulp off links as a MIRRORED user (a chiral pin layout no turn reaches)', () => {
    const one = offGrid();
    const row = one.holes[0]!;
    // Two rows on one face, one near each long edge at different stations: chiral, so only the mirror candidate reaches it.
    const rep: Board = { ...one, holes: [row, { ...row, id: 'h1', station: row.station - 3.0123, acrossFrom: 'max', inset: 0.25, count: 1, pitch: 0 }] };
    const m = mirrorCandidates(rep)[0]!;
    const { mirrored: _flag, ...unflagged } = m;
    const plain: Board = { ...unflagged, id: 'b', name: 'B', position: [40, 0, 0] };
    const exact = linkByRole({ ...createDocument(), boards: [rep, plain] }, roles);
    expect(exact.boards.filter((b) => b.mirrored === true)).toHaveLength(1);   // the exact mirror links: the fixture is sound
    expect([plain, ...turnCandidates(plain)].some((c) => alignedTo(rep, c) !== null)).toBe(false);   // and no turn reaches it
    const twin: Board = { ...plain, holes: plain.holes.map((h) => ({ ...h, station: ulp(h.station) })) };
    const doc = linkByRole({ ...createDocument(), boards: [rep, twin] }, roles);
    expect(doc.boards.every(isShaped)).toBe(true);
    expect(doc.boards.filter((b) => b.mirrored === true)).toHaveLength(1);
    expect(doc.shapes[0]!.holes).toEqual(rep.holes);
    // With two end miters the twin lists the other way round, the mirror candidate's angle cuts are put in the representative's
    // order first (`inOrderOf`, exact), its holes then paired by nearness.
    const ends = (b: Board): Board => ({ ...b, angleCuts: [{ id: 'm0', ...miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: 0.2 }, b) },
      { id: 'm1', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 0.3 }, b) }] });
    const mRep = ends(rep);
    const mPlain = (() => { const { mirrored: _f, ...u } = mirrorCandidates(mRep)[0]!; return { ...u, id: 'b', name: 'B', position: [40, 0, 0] as [number, number, number] }; })();
    const mTwin: Board = { ...mPlain, angleCuts: [...mPlain.angleCuts].reverse(), holes: mPlain.holes.map((h) => ({ ...h, station: ulp(h.station) })) };
    expect(linkByRole({ ...createDocument(), boards: [mRep, { ...mTwin, holes: mPlain.holes }] }, roles).boards.every(isShaped)).toBe(true);   // exact: sound
    const mDoc = linkByRole({ ...createDocument(), boards: [mRep, mTwin] }, roles);
    expect(mDoc.boards.every(isShaped)).toBe(true);
    expect(mDoc.boards.filter((b) => b.mirrored === true)).toHaveLength(1);
    // The same twin with its rows listed the other way round (a mirror keeps a list's order): paired by nearness, not index.
    const reversed = linkByRole({ ...createDocument(), boards: [rep, { ...twin, holes: [...twin.holes].reverse() }] }, roles);
    expect(reversed.boards.every(isShaped)).toBe(true);
    expect(reversed.shapes[0]!.holes).toEqual(rep.holes);
  });

  it('each of the twin\'s rows pairs once: one row near two of the representative\'s never stands in for both', () => {
    const one = offGrid();
    const row = one.holes[0]!;
    const rep: Board = { ...one, holes: [row, { ...row, id: 'h1' }] };   // the same row twice (as stored, not as drilled)
    const off: Board = { ...rep, id: 'b', name: 'B', position: [40, 0, 0], holes: [{ ...row, id: 'x0', station: ulp(row.station) }, { ...row, id: 'x1', station: row.station - 2 }] };
    expect(linkByRole({ ...createDocument(), boards: [rep, off] }, roles).shapes).toHaveLength(0);
  });

  it.each([['diameter', 1e-10], ['depth', 1e-10], ['pitch', 1e-10]] as const)('only station and inset settle: a %s %s off never links', (field, by) => {
    const rep = offGrid();
    const off: Board = { ...rep, id: 'b', name: 'B', position: [40, 0, 0], holes: rep.holes.map((h) => ({ ...h, [field]: (h[field] as number) + by, station: ulp(h.station) })) };
    expect(linkByRole({ ...createDocument(), boards: [rep, off] }, roles).shapes).toHaveLength(0);
  });

  it('an inset an ulp off settles too', () => {
    const rep = offGrid();
    const off: Board = { ...rep, id: 'b', name: 'B', position: [40, 0, 0], holes: rep.holes.map((h) => ({ ...h, inset: ulp(h.inset) })) };
    const doc = linkByRole({ ...createDocument(), boards: [rep, off] }, roles);
    expect(doc.boards.every(isShaped)).toBe(true);
    expect(doc.shapes[0]!.holes).toEqual(rep.holes);
  });

  it('a hardware link follows its ROW through the nearness pairing (inv 55)', () => {
    const one = offGrid();
    const row = one.holes[0]!;
    const rep: Board = { ...one, holes: [row, { ...row, id: 'h1', station: row.station - 3.0123, count: 1, pitch: 0 }],
      hardware: [{ type: 'S', count: 1, row: 'h0' }, { type: 'W', count: 2, row: 'h1' }] };
    const drifted = rep.holes.map((h) => ({ ...h, station: ulp(h.station) }));
    // The twin lists its rows the other way round, under its own ids.
    const twin: Board = { ...rep, id: 'b', name: 'B', position: [40, 0, 0], holes: [{ ...drifted[1]!, id: 'x1' }, { ...drifted[0]!, id: 'x0' }],
      hardware: [{ type: 'S', count: 1, row: 'x0' }, { type: 'W', count: 2, row: 'x1' }] };
    const doc = linkByRole({ ...createDocument(), boards: [rep, twin] }, roles);
    expect(doc.boards.every(isShaped)).toBe(true);
    expect(doc.shapes[0]!.hardware).toEqual(rep.hardware);
    // The same twin with its links on the OTHER rows is another part: never linked.
    const crossed: Board = { ...twin, hardware: [{ type: 'S', count: 1, row: 'x1' }, { type: 'W', count: 2, row: 'x0' }] };
    expect(linkByRole({ ...createDocument(), boards: [rep, crossed] }, roles).shapes).toHaveLength(0);
  });

  it('a single bore settles whatever its pitch says (a single bore\'s pitch is not geometry, fu 338)', () => {
    const one = offGrid();
    const rep: Board = { ...one, holes: one.holes.map((h) => ({ ...h, count: 1, pitch: 0 })) };
    const off: Board = { ...rep, id: 'b', name: 'B', position: [40, 0, 0], holes: rep.holes.map((h) => ({ ...h, pitch: 1.25, station: ulp(h.station) })) };
    const doc = linkByRole({ ...createDocument(), boards: [rep, off] }, roles);
    expect(doc.shapes).toHaveLength(1);
    expect(doc.boards.every(isShaped)).toBe(true);
  });

  it.each([['depth', 'through'], ['count', 3]] as const)('a row whose %s differs is never settled, however close the other numbers', (field, value) => {
    const rep = offGrid();
    const off: Board = { ...rep, id: 'b', name: 'B', position: [40, 0, 0], holes: rep.holes.map((h) => ({ ...h, [field]: value, station: ulp(h.station) })) };
    expect(linkByRole({ ...createDocument(), boards: [rep, off] }, roles).shapes).toHaveLength(0);
  });

  it('a turned twin an ulp off links through its turn candidate', () => {
    const rep = offGrid();
    const t = turnCandidates(rep).find((c) => c.rotation === 180)!;
    const twin: Board = { ...t, id: 'b', name: 'B', position: [40, 0, 0], holes: t.holes.map((h) => ({ ...h, station: ulp(h.station) })) };
    expect([twin, ...turnCandidates(twin)].some((c) => alignedTo(rep, c) !== null)).toBe(false);
    const doc = linkByRole({ ...createDocument(), boards: [rep, twin] }, roles);
    expect(doc.shapes).toHaveLength(1);
    expect(doc.boards.every(isShaped)).toBe(true);
    expect(doc.shapes[0]!.holes).toEqual(rep.holes);
  });
});
