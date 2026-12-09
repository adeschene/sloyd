import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { designToDocument, frameFor, orient } from './generated';
import type { GeneratedDesign, GeneratedPart } from './generated';
import { carryFromOriginal } from './featureCarry';
import { carriedSummary } from './carryText';
import { designValues, documentToDesign } from './refineDesign';
import { angleRatiosOf } from './angleWorld';
import { axisDimensions, boardExtents, endFacing } from './geometry';
import { boardHoles } from './holes';
import { toWorld } from './snapPoints';
import { worldBodies } from './drawing';
import { chamferCut, taperCut } from './angleCuts';
import { BUILT_IN_BAND } from './bandModel';
import { chiralCurved, chiralHoled, sameSet } from './turnFixtures';
import { chiralTwoSide } from './sweepFixtures';
import { sortHoleRows, worldHoles as designHoles } from './holeWorld';
import { holeDesignFaults } from './holeDesignFaults';
import { worldBands as designBands } from './bandWorld';
import { localToDir } from './taperWorld';
import { profilesFor, sortProfiles, worldProfiles as designProfiles } from './profileWorld';
import { apronArch, twoSide } from './sweepFixtures';
import type { WorldCurve, WorldProfile } from './generated';
import { archCurve, archFields, bowCurve, bowFields, cornerCurve, cornerFields, curveFaults } from './curves';
import { curvesFor, sortCurves, worldCurves } from './curveWorld';
import { CARRIED_ARCH } from './curveFixtures';
import type { Band, BandType, Board, CurveCut, Definition, HoleRow, Posture, ProfileCut, ProfileEnd, ProfileSide, Rotation, SloydDocument } from './types';

const POSTURES: Posture[] = ['flat', 'on-edge', 'upright'];
const TURNS: Rotation[] = [0, 90, 180, 270];
const MAX = { distinct: 100, placed: 100 };

/** A loose-part project through the load gate, as a saved file would be. */
const project = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument =>
  migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards, ...over })));

/** Refine's conversion path without the model: documentToDesign → (the model's edit) → carryFromOriginal → designToDocument. */
function refineThrough(original: SloydDocument, edit: (d: GeneratedDesign) => GeneratedDesign = (d) => d, typed = true) {
  const r = documentToDesign(original, MAX);
  if ('refused' in r) throw new Error(r.refused.message);
  const design = carryFromOriginal(edit(r.design), original);
  return designToDocument(design, {
    centre: false, exact: designValues(r.design), exactAngles: angleRatiosOf(flatDocument(original).boards), materials: original.materials,
    ...(typed ? { bandTypes: original.bandTypes, hardwareTypes: original.hardwareTypes } : {}),
  });
}

// --- World readings of board-local features, every crossing through the helpers (toWorld, axisDimensions, endFacing).
const local = (c: readonly number[]) => ({ length: c[0]!, width: c[1]!, thickness: c[2]! });
/** World hole centre and drill direction (+1/-1 along the world axis carrying the hole's axis). Bodies cannot see holes (inv 50). */
const worldHoles = (b: Board): number[][] => boardHoles(b).map((h) => {
  const k = axisDimensions(b).indexOf(h.axis);
  const entersFromWorldMin = endFacing(b, k, -1) === (h.dir === 1 ? 'min' : 'max');
  const dir = [0, 0, 0];
  dir[k] = entersFromWorldMin ? 1 : -1;
  return [...toWorld(b, local(h.centre)), ...dir];
});
/** World band sides: the world axis and side (-1/+1) the banded edge faces. Bodies cannot see bands (inv 54). */
const worldBands = (b: Board): string[] => b.bands.map((band) => {
  const k = axisDimensions(b).indexOf(band.side.across);
  return `${k}${endFacing(b, k, -1) === band.side.from ? '-' : '+'}:${band.type}`;
}).sort();
/** Every world point of the part's bodies (curves and profiles show here). */
const worldBodyPoints = (b: Board): number[][] => worldBodies(b).flatMap((w) => (w.box ? [w.box.min as number[], w.box.max as number[]] : w.verts as number[][]));

const byName = (doc: SloydDocument) => new Map(flatDocument(doc).boards.map((b) => [b.name, b] as const));

/** The world geometry is unchanged: holes (centre + direction), band sides and (curves, profiles) bodies. */
function expectSameWorld(original: SloydDocument, refined: SloydDocument) {
  const before = byName(original);
  const after = byName(refined);
  expect([...after.keys()].sort()).toEqual([...before.keys()].sort());
  for (const [name, o] of before) {
    const r = after.get(name)!;
    expect.soft(sameSet(worldHoles(r), worldHoles(o)), `${name}: world holes`).toBe(true);
    expect.soft(worldBands(r), `${name}: world band sides`).toEqual(worldBands(o));
    if (o.curves.length > 0 || o.profiles.length > 0) expect.soft(sameSet(worldBodyPoints(r), worldBodyPoints(o)), `${name}: world bodies`).toBe(true);
  }
}

/** A band on the length-min end: a straight side none of the fixtures' curves or profiles touch (and one-handed). */
const END_BAND: Band = { side: { across: 'length', from: 'min' }, type: BUILT_IN_BAND.id };
/** The chiral fixtures without their rectangular cuts (Refine refuses cuts; the hand survives in the features). */
const featured = (posture: Posture, rotation: Rotation): Board[] => {
  const holed = chiralHoled(posture);
  const curved = chiralCurved(posture);
  const profiled = chiralTwoSide(posture);
  return [
    { ...holed, name: 'Holed', cuts: [], rotation, bands: [END_BAND] },
    { ...curved, name: 'Curved', cuts: [], rotation, bands: [END_BAND], position: [0, 0, 30] },
    { ...profiled, name: 'Profiled', cuts: [], rotation, bands: [END_BAND], position: [0, 0, 60] },
  ];
};

describe('frameFor', () => {
  it.each(POSTURES.flatMap((posture) => TURNS.map((rotation) => [posture, rotation] as const)))('reproduces the box (%s %i)', (posture, rotation) => {
    for (const s of [[20, 6, 1.5], [1.5, 30, 6], [6, 1.5, 20], [1.5, 1.5, 30], [4, 4, 4]] as [number, number, number][]) {
      const f = frameFor(s, { posture, rotation });
      expect(f.posture).toBe(posture);
      expect(f.rotation).toBe(rotation);
      expect(boardExtents(createBoard({ ...f }))).toEqual(s);
    }
  });
});

describe('a carried part converts in the original frame (refine-features spec §3.2)', () => {
  const cases = POSTURES.flatMap((posture) => TURNS.map((rotation) => [posture, rotation] as const));

  it('the fixtures are what they claim: a hole row, a curve, a profile and a band each survive the load', () => {
    const b = byName(project(featured('flat', 0)));
    expect(b.get('Holed')!.holes.length).toBeGreaterThan(0);
    expect(b.get('Curved')!.curves.length).toBeGreaterThan(0);
    expect(b.get('Profiled')!.profiles.length).toBeGreaterThan(0);
    for (const p of b.values()) expect(p.bands).toEqual([END_BAND]);
  });

  it.each(cases)('an untouched featured part keeps its features on the same wood (world: %s %i)', (posture, rotation) => {
    const original = project(featured(posture, rotation));
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    expectSameWorld(original, out.doc);
  });

  it.each(cases)('…and keeps its encoding (%s %i)', (posture, rotation) => {
    const original = project(featured(posture, rotation));
    const after = byName(refineThrough(original).doc);
    for (const [name, o] of byName(original)) {
      const r = after.get(name)!;
      const pick = (b: Board) => ({ posture: b.posture, rotation: b.rotation, length: b.length, width: b.width, thickness: b.thickness });
      expect(pick(r), name).toEqual(pick(o));
      // Untouched rows come back exactly, ids included (the exact-row map), in the ORIGINAL stored order (final review M3).
      expect(r.holes, name).toEqual(o.holes);
      expect(r.curves, name).toEqual(o.curves);
      expect(r.profiles, name).toEqual(o.profiles);
      expect(r.bands, name).toEqual(o.bands);
    }
  });

  const LEG_HOLES: HoleRow = { id: 'h1', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 5, count: 3, pitch: 2, acrossFrom: 'min', inset: 0.5 };
  const leg = (rotation: Rotation) => createBoard({
    name: 'Leg', length: 30, width: 1.5, thickness: 1.5, posture: 'upright', rotation, holes: [LEG_HOLES],
    angleCuts: [{ id: 'a1', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.25, legAlong: 0.25 }, { length: 30, width: 1.5, thickness: 1.5 }) }],
  });
  it.each(TURNS)('a square-section leg does not swap sides (world: turn %i)', (rotation) => {
    const original = project([leg(rotation)]);
    expect(byName(original).get('Leg')!.angleCuts).toHaveLength(1);
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    expectSameWorld(original, out.doc);
    // The chamfer is world-described; its body must be where it was.
    expect(sameSet(worldBodyPoints(byName(out.doc).get('Leg')!), worldBodyPoints(byName(original).get('Leg')!))).toBe(true);
    const r = byName(out.doc).get('Leg')!;
    expect([r.posture, r.rotation, r.length, r.width, r.thickness]).toEqual(['upright', rotation, 30, 1.5, 1.5]);
  });

  it('two linked holed copies at rotations 0 and 180 still link', () => {
    const a = { ...chiralHoled('flat'), id: 'sa', name: 'Side A', cuts: [], rotation: 0 as Rotation };
    const b = { ...chiralHoled('flat'), id: 'sb', name: 'Side B', cuts: [], rotation: 180 as Rotation, position: [0, 0, 30] as [number, number, number] };
    const { holes, ...shared } = a;
    const original = project([], {
      shapes: [{ id: 'S1', length: shared.length, width: shared.width, thickness: shared.thickness, posture: 'flat', grain: 'length', material: shared.material, cuts: [], angleCuts: [], holes, curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] }],
      boards: [a, b].map((x) => ({ id: x.id, name: x.name, position: x.position, rotation: x.rotation, shape: 'S1' })) as unknown as Board[],
    });
    expect(original.shapes).toHaveLength(1);
    expect(flatDocument(original).boards.map((x) => x.holes.length)).toEqual([2, 2]);
    const out = refineThrough(original);
    const stored = out.doc.boards as unknown as { shape?: string }[];
    expect(stored.map((x) => x.shape)).toEqual([expect.any(String), expect.any(String)]);
    expect(stored[0]!.shape).toBe(stored[1]!.shape);
    expectSameWorld(original, out.doc);
  });

  it('two same-role copies with DIFFERENT holes do not link (the carry is on before linking)', () => {
    const a = { ...chiralHoled('flat'), name: 'Side A', cuts: [] };
    const b = { ...chiralHoled('flat'), name: 'Side B', cuts: [], holes: [chiralHoled('flat').holes[0]!], position: [0, 0, 30] as [number, number, number] };
    const original = project([a, b]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, role: 'side' })) }));
    expect(out.doc.shapes).toEqual([]);
    expectSameWorld(original, out.doc);
  });

  // --- types through the load gate (spec §3.3) ---
  const WENGE = { id: 'm-s-wenge', kind: 'solid' as const, label: 'Wenge', color: '#3a2a20' };
  const EDGING: BandType = { id: 'e1', name: 'Wenge edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'm-s-wenge', widthAllowance: 0.0625 };
  const HINGE = { id: 'hw1', name: 'Hinge', packSize: 2, pricePerPack: 5 };
  const banded = createBoard({ name: 'Shelf', length: 30, width: 11, thickness: 0.75, material: 'plywood',
    bands: [{ side: { across: 'width', from: 'min' }, type: 'e1' }], hardware: [{ type: 'hw1', count: 2 }] });
  const typed = { materials: [WENGE], bandTypes: [BUILT_IN_BAND, EDGING], hardwareTypes: [HINGE] };

  it('bands and hardware survive the load gate', () => {
    const original = project([banded], typed);
    expect(byName(original).get('Shelf')!.bands).toHaveLength(1);
    const out = refineThrough(original).doc;
    const r = byName(out).get('Shelf')!;
    expect(r.bands).toEqual(banded.bands);
    expect(r.hardware).toEqual(banded.hardware);
    expect(out.bandTypes).toEqual([BUILT_IN_BAND, EDGING]);
    expect(out.hardwareTypes).toEqual([HINGE]);
    expect(out.materials).toEqual([WENGE]);
  });

  it('…and vanish without the types (the opts are what keeps them)', () => {
    const original = project([banded], typed);
    const r = byName(refineThrough(original, undefined, false).doc).get('Shelf')!;
    expect(r.bands).toEqual([]);
    expect(r.hardware).toEqual([]);
  });

  it('a hardware-only part is encoded by orient as today, and keeps its hardware', () => {
    const plain = createBoard({ name: 'Door', length: 20, width: 12, thickness: 0.75, rotation: 180, hardware: [{ type: 'hw1', count: 2 }] });
    const r = byName(refineThrough(project([plain], typed)).doc).get('Door')!;
    expect([r.posture, r.rotation]).toEqual(['flat', 0]);
    expect(r.hardware).toEqual([{ type: 'hw1', count: 2 }]);
  });

  it('the band survives on an assembly part, and the definition keeps its hardware', () => {
    const def: Definition = { id: 'D1', boards: [{ ...banded, position: [0, 0, 0] }], instances: [], hardware: [{ type: 'hw1', count: 4 }] };
    const original = project([], { ...typed, definitions: [def], instances: [{ id: 'I1', name: 'Unit', definition: 'D1', position: [0, 0, 0], rotation: 0 }] });
    const out = refineThrough(original).doc;
    const r = byName(out).get('Unit › Shelf')!;
    expect(r.bands).toEqual(banded.bands);
    expect(r.hardware).toEqual(banded.hardware);
    expect(out.definitions[0]!.hardware).toEqual([{ type: 'hw1', count: 4 }]);
    expect(out.bandTypes).toEqual([BUILT_IN_BAND, EDGING]);
    expect(out.materials).toEqual([WENGE]);
  });

  // --- resized parts (spec §4; AI-holes spec §3.3, the user's ruling: the model's hole positions win) ---
  it.each(TURNS)('resized: length +6 on the same world axis; the model keeps its holes, rows not measured from the grown end restored exactly (turn %i)', (rotation) => {
    const holed = { ...chiralHoled('flat'), name: 'Side', cuts: [], rotation };
    const original = project([holed]);
    const o = byName(original).get('Side')!;
    const k = axisDimensions(o).indexOf('length');
    const face = `+${'xyz'[k]}`;
    let model: GeneratedPart[] = [];
    const out = refineThrough(original, (d) => ({ ...d, parts: model = d.parts.map((p): GeneratedPart => {
      const size = [p.size.x, p.size.y, p.size.z];
      size[k] = size[k]! + 6;
      // A hole in the end that moved moves with it; every other hole stays where it was in the box.
      const holes = (p.holes ?? []).map((h) => (h.face === face ? { ...h, offset: { ...h.offset, [`${'xyz'[k]}`]: h.offset[('xyz'[k]) as 'x'] + 6 } } : h));
      return { ...p, size: { x: size[0]!, y: size[1]!, z: size[2]! }, holes };
    }) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Side')!;
    const asSet = (hs: readonly unknown[]) => hs.map((h) => JSON.stringify(h)).sort();
    expect(asSet(designHoles(r))).toEqual(asSet(model[0]!.holes!));
    expect(r.holes).toHaveLength(2);
    // The grown end is the length MAX end iff it faces world max: then no row is measured from it (h1 from min, h2 in
    // that end face, measured across it) and both come back as stored; else h1's stations moved and it is re-derived.
    if (endFacing(o, k, 1) === 'max') expect(r.holes).toEqual(o.holes);   // every row restored: the original order (M3)
    else {
      expect(r.holes.map((h) => h.id)).toContain('h2');
      expect(r.holes.map((h) => h.id)).not.toContain('h1');
    }
    expect(r.length).toBe(o.length + 6);
    expect(axisDimensions(r).indexOf('length')).toBe(k);
    expect([r.posture, r.rotation, r.width, r.thickness]).toEqual([o.posture, o.rotation, o.width, o.thickness]);
  });

  // Residual R1 (ruling (a), 2026-10-23): widening past the length swaps two extents' rank — indistinguishable from a turn in
  // plan — so a HOLES-ONLY part is oriented like its plain twin and the taper's `along` fault goes back to the model. (The
  // refine-features §3.2 "taper kept" guarantee now covers only parts with curves, profiles or bands.)
  it('a holes-only tapered part resized past its width is oriented like its plain twin: the taper fault is fed back', () => {
    const taper = { id: 'a1', ...taperCut({ face: 'width', from: 'min', end: 'min', amount: 1.25, start: 14 }) };
    const holed = { ...chiralHoled('flat'), name: 'Side', cuts: [], angleCuts: [taper] };
    const twin = { ...chiralHoled('flat'), id: 'twin', name: 'Twin', cuts: [], holes: [], angleCuts: [{ ...taper, id: 'a2' }], position: [0, 0, 40] as [number, number, number] };
    const original = project([holed, twin]);
    const o = byName(original).get('Side')!;
    const kw = axisDimensions(o).indexOf('width');
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p): GeneratedPart => {
      const size = [p.size.x, p.size.y, p.size.z];
      size[kw] = 25; // wider than the 20" length
      return { ...p, size: { x: size[0]!, y: size[1]!, z: size[2]! } };
    }) }));
    const fault = (name: string) => `${name} has a taper toward -x, which is not along its length (Z); a taper runs along a part's longest side.`;
    expect(out.rejected).toEqual([
      { name: 'Side', reason: 'taper', detail: fault('Side') },
      { name: 'Twin', reason: 'taper', detail: fault('Twin') },
    ]);
    expect(byName(out.doc).get('Side')).toBeUndefined();
  });
});

// --- hole rows: authored by the model, restored exactly (AI-holes spec §3.1, §3.3) ---
describe('hole rows through conversion (AI-holes spec §3)', () => {
  const cases = POSTURES.flatMap((posture) => TURNS.map((rotation) => [posture, rotation] as const));
  /** A 30 x 12 x 3/4 side; its rows on the thickness max face, along the length. */
  const side = (posture: Posture, rotation: Rotation, holes: HoleRow[], over: Partial<Board> = {}) => createBoard({
    name: 'Side', length: 30, width: 12, thickness: 0.75, posture, rotation, holes, ...over,
  });
  /** Measured from the length MAX end and the FARTHER width side (centre 2in from max): re-derivation would store neither. */
  const FAR: HoleRow = { id: 'hF', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'max', station: 3, count: 5, pitch: 1.25, acrossFrom: 'min', inset: 10 };
  /** The 32 mm system, 5 mm pins, from the max end: every number a non-dyadic float. */
  const MM: HoleRow = { id: 'hM', face: 'thickness', from: 'max', diameter: 5 / 25.4, depth: 10 / 25.4, along: 'length', alongFrom: 'max', station: 37 / 25.4, count: 8, pitch: 32 / 25.4, acrossFrom: 'max', inset: 37 / 25.4 };
  const moved = (dx: number, dz: number) => (d: GeneratedDesign): GeneratedDesign => ({ ...d, parts: d.parts.map((p) => ({ ...p, at: { ...p.at, x: p.at.x + dx, z: p.at.z + dz } })) });

  it('Generate: a design row converts to a stored row (canonical: from the min end, the nearer side)', () => {
    const out = designToDocument({ name: 'G', parts: [{ name: 'Side', material: 'pine', at: { x: 0, y: 0, z: 0 }, size: { x: 30, y: 0.75, z: 12 },
      holes: [{ face: '+y', diameter: 0.25, depth: 0.375, through: false, offset: { x: 7, y: 0.75, z: 10 }, toward: '-x', count: 3, pitch: 1.25 }] }], assemblies: [] });
    expect(out.rejected).toEqual([]);
    const b = out.doc.boards[0]! as Board;
    expect(b.holes).toEqual([{ id: expect.any(String), face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 4.5, count: 3, pitch: 1.25, acrossFrom: 'max', inset: 2 }]);
  });

  it('a shape fault rejects the part with reason hole, fed back in the converter\'s words', () => {
    const out = designToDocument({ name: 'G', parts: [{ name: 'Side', material: 'pine', at: { x: 0, y: 0, z: 0 }, size: { x: 30, y: 0.75, z: 12 },
      holes: [{ face: '+y', diameter: 0.25, depth: 0.375, through: false, offset: { x: 7, y: 0.75, z: 10 }, toward: '-y', count: 3, pitch: 1.25 }] }], assemblies: [] });
    expect(out.doc.boards).toEqual([]);
    expect(out.rejected).toEqual([{ name: 'Side', reason: 'hole', detail: 'Side has a hole row on +y running toward -y, along the drill axis; a row runs across its face.' }]);
  });

  it.each(cases)('Refine: an untouched row from the max end and the far side comes back identical, id included (%s %i)', (posture, rotation) => {
    const original = project([side(posture, rotation, [FAR])]);
    expect(byName(original).get('Side')!.holes).toEqual([FAR]);
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    expect(byName(out.doc).get('Side')!.holes).toEqual([FAR]);
  });

  it.each(cases)('…and so does it on a part that only moved (%s %i)', (posture, rotation) => {
    const original = project([side(posture, rotation, [FAR])]);
    const out = refineThrough(original, moved(2.5, -1.25));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Side')!;
    expect(r.position[0]).toBe(byName(original).get('Side')!.position[0] + 2.5);
    expect(r.holes).toEqual([FAR]);
  });

  it.each(cases)('a metric 32 mm row comes back exact (%s %i)', (posture, rotation) => {
    const original = project([side(posture, rotation, [MM])]);
    expect(byName(original).get('Side')!.holes).toEqual([MM]);
    expect(byName(refineThrough(original).doc).get('Side')!.holes).toEqual([MM]);
  });

  it('two rows drilling the SAME holes, stored two ways, each keep their own id (the first UNUSED original is taken)', () => {
    // FAR's holes measured from the min end and the nearer side: loader-legal (they meet; a strict fault, kept).
    const twin: HoleRow = { ...FAR, id: 'hG', alongFrom: 'min', station: 22, acrossFrom: 'max', inset: 2 };
    const original = project([side('flat', 0, [FAR, twin])]);
    const r = byName(refineThrough(original).doc).get('Side')!;
    expect([...r.holes].sort((a, b) => a.id.localeCompare(b.id))).toEqual([FAR, twin]);
  });

  it.each(TURNS)('resized at the row\'s measured end: the model\'s holes win, re-derived from the min end (the user\'s ruling; turn %i)', (rotation) => {
    const original = project([side('flat', rotation, [FAR])]);
    const o = byName(original).get('Side')!;
    const k = axisDimensions(o).indexOf('length');
    // The end the row is measured from (length max) faces world min or max; grow the part THERE, so the stored row moves.
    const maxAtWorldMax = endFacing(o, k, 1) === 'max';
    let model: GeneratedDesign | null = null;
    const out = refineThrough(original, (d) => {
      model = { ...d, parts: d.parts.map((p): GeneratedPart => {
        const at = [p.at.x, p.at.y, p.at.z];
        const size = [p.size.x, p.size.y, p.size.z];
        size[k] = size[k]! + 6;
        if (!maxAtWorldMax) at[k] = at[k]! - 6;
        // The holes stay where they were in the box: their offsets are from `at`, so a grown min side shifts them by 6.
        const holes = (p.holes ?? []).map((h) => {
          const off = [h.offset.x, h.offset.y, h.offset.z];
          if (!maxAtWorldMax) off[k] = off[k]! + 6;
          return { ...h, offset: { x: off[0]!, y: off[1]!, z: off[2]! } };
        });
        return { ...p, at: { x: at[0]!, y: at[1]!, z: at[2]! }, size: { x: size[0]!, y: size[1]!, z: size[2]! }, holes };
      }) };
      return model;
    });
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Side')!;
    expect(r.length).toBe(36);
    expect(r.holes).toHaveLength(1);
    expect(r.holes[0]!.alongFrom).toBe('min');
    expect(r.holes[0]!.id).not.toBe('hF');
    expect(designHoles(r)).toEqual(model!.parts[0]!.holes);
    // …and in the world, where they were.
    expect(sameSet(worldHoles(r), worldHoles(o))).toBe(true);
  });

  it('an assembly part\'s row round-trips through documentToDesign and conversion (Review Focus 5)', () => {
    const def: Definition = { id: 'D1', boards: [{ ...side('upright', 90, [FAR]), position: [0, 0, 0] }], instances: [], hardware: [] };
    const original = project([], { definitions: [def], instances: [{ id: 'I1', name: 'Unit', definition: 'D1', position: [5, 0, 3], rotation: 0 }] });
    const r = documentToDesign(original, MAX);
    if ('refused' in r) throw new Error(r.refused.message);
    expect(r.design.assemblies![0]!.parts[0]!.holes).toEqual(designHoles(byName(original).get('Unit › Side')!));
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    expect(byName(out.doc).get('Unit › Side')!.holes).toEqual([FAR]);
  });

  it('a breaking-out row is STORED (not rejected) and raises one hole-fault', () => {
    const out = designToDocument({ name: 'G', parts: [{ name: 'Side', material: 'pine', at: { x: 0, y: 0, z: 0 }, size: { x: 30, y: 0.75, z: 12 },
      holes: [{ face: '+y', diameter: 0.25, depth: 0.375, through: false, offset: { x: 27.5, y: 0.75, z: 2 }, toward: '+x', count: 3, pitch: 1.25 }] }], assemblies: [] });
    expect(out.rejected).toEqual([]);
    expect((out.doc.boards[0] as Board).holes).toHaveLength(1);
    const flat = flatDocument(out.doc);
    expect(holeDesignFaults(flat, flat.units)).toEqual([{ kind: 'hole-fault', parts: ['Side'],
      message: "Side's hole row on +y starting at 27.5, 0.75, 2in breaks out of its face.", shown: "Side's hole row on the thickness face (max side) breaks out of its face." }]);
  });

  it('holeDesignFaults: one violation per (row, fault kind), each kind in its own words', () => {
    // count 3 at pitch 0: every hole meets the others (meets-hole); too deep for 3/4in; breaking out past the length max end.
    const rows: HoleRow[] = [
      { id: 'a', face: 'thickness', from: 'max', diameter: 0.25, depth: 1, along: 'length', alongFrom: 'min', station: 5, count: 3, pitch: 0, acrossFrom: 'min', inset: 2 },
      { id: 'b', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'max', station: 0, count: 2, pitch: 1, acrossFrom: 'min', inset: 2 },
    ];
    const flat = flatDocument(project([side('flat', 0, rows)]));
    expect(holeDesignFaults(flat, flat.units).map((v) => v.message)).toEqual([
      "Side's hole row on +y starting at 5, 0.75, 2in meets another hole.",
      "Side's hole row on +y starting at 5, 0.75, 2in is deeper than the part.",
      "Side's hole row on -y starting at 29, 0, 2in breaks out of its face.",
    ]);
  });
});

describe('a holes-only part the model turned (final review C1) and the stored row order (M3)', () => {
  const cases = POSTURES.flatMap((posture) => TURNS.map((rotation) => [posture, rotation] as const));
  const PIN: HoleRow = { id: 'p1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 6, count: 9, pitch: 1.25, acrossFrom: 'min', inset: 2 };
  /** The probe: an upright Side 0.75 (x) x 30 (y) x 11.25 (z), one pin row. */
  const upright = () => createBoard({ name: 'Side', ...orient([0.75, 30, 11.25]), holes: [PIN] });
  const UNIT: Record<string, [number, number, number]> = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };

  it('the probe: returned lying 11.25 x 30 x 0.75 with its pins on +z, it is stored by orient (thickness 0.75), the holes at the model\'s world centres', () => {
    const original = project([upright()]);
    const o = byName(original).get('Side')!;
    expect([o.thickness, boardExtents(o)]).toEqual([0.75, [0.75, 30, 11.25]]);
    let model: GeneratedPart | undefined;
    const pins = { face: '+z' as const, diameter: 0.25, depth: 0.375, through: false, offset: { x: 2, y: 6, z: 0.75 }, toward: '+y' as const, count: 9, pitch: 1.25 };
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => (model = { ...p, size: { x: 11.25, y: 30, z: 0.75 }, holes: [pins] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Side')!;
    expect(boardExtents(r)).toEqual([11.25, 30, 0.75]);
    expect([r.length, r.width, r.thickness]).toEqual([30, 11.25, 0.75]);
    // The model's world centres (position + offset + k·pitch·toward), against the independent oracle (toWorld).
    const want = Array.from({ length: 9 }, (_, k) => [0, 1, 2].map((i) => r.position[i]! + [2, 6, 0.75][i]! + k * 1.25 * UNIT['+y']![i]!));
    const got = boardHoles(r).map((h) => toWorld(r, local(h.centre)));
    expect(sameSet(got, want)).toBe(true);
    // The exact-row swap is skipped: a fresh row, not the original's.
    expect(r.holes.map((h) => h.id)).not.toContain('p1');
    expect(model!.holes).toEqual([pins]);
  });

  // Residual R1 (re-review): the frame is kept only when EVERY world extent keeps its rank, not just the thickness axis.
  it('R1: a holes-only shelf the model turned in plan (30 and 12 swapped) is encoded like its plain twin, holes at the model\'s centres', () => {
    const SHELF_ROW: HoleRow = { id: 's1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 4, count: 5, pitch: 2, acrossFrom: 'min', inset: 3 };
    const shelf = createBoard({ name: 'Shelf', ...orient([30, 0.75, 12]), holes: [SHELF_ROW] });
    const twin = createBoard({ name: 'Twin', ...orient([30, 0.75, 12]), position: [0, 0, 40] });
    const original = project([shelf, twin]);
    expect(boardExtents(byName(original).get('Shelf')!)).toEqual([30, 0.75, 12]);
    const row = { face: '+y' as const, diameter: 0.25, depth: 0.375, through: false, offset: { x: 3, y: 0.75, z: 4 }, toward: '+z' as const, count: 5, pitch: 2 };
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: 12, y: 0.75, z: 30 }, holes: p.name === 'Shelf' ? [row] : [] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Shelf')!;
    const t = byName(out.doc).get('Twin')!;
    const pick = (b: Board) => [b.posture, b.rotation, b.length, b.width, b.thickness];
    expect(pick(t)).toEqual(['flat', 90, 30, 12, 0.75]);
    expect(pick(r)).toEqual(pick(t));
    const want = Array.from({ length: 5 }, (_, k) => [0, 1, 2].map((i) => r.position[i]! + [3, 0.75, 4][i]! + k * 2 * UNIT['+z']![i]!));
    expect(sameSet(boardHoles(r).map((h) => toWorld(r, local(h.centre))), want)).toBe(true);
    expect(r.holes.map((h) => h.id)).not.toContain('s1');
  });

  // Ties are allowed BOTH ways (residual R1 ruling): a tie in the original may come back ordered either way, and a strict
  // order may come back tied; only a strict inversion re-orients.
  it('R1 ties: a tie in the original or in the result is not a turn — the part keeps its frame and its row exactly', () => {
    const ROW: HoleRow = { id: 't1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 2, count: 2, pitch: 2, acrossFrom: 'min', inset: 2 };
    const cases: [[number, number, number], [number, number, number]][] = [
      [[12, 0.75, 12], [14, 0.75, 12]],   // tied in the original, x now longer
      [[12, 0.75, 12], [12, 0.75, 14]],   // tied in the original, z now longer
      [[20, 0.75, 12], [12, 0.75, 12]],   // strictly ordered in the original, tied in the result
    ];
    for (const [before, after] of cases) {
      const original = project([createBoard({ name: 'Panel', ...orient(before), holes: [ROW] })]);
      const o = byName(original).get('Panel')!;
      const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: after[0], y: after[1], z: after[2] } })) }));
      expect(out.rejected).toEqual([]);
      const r = byName(out.doc).get('Panel')!;
      expect([r.posture, r.rotation], `${before} → ${after}`).toEqual([o.posture, o.rotation]);
      expect(boardExtents(r)).toEqual(after);
      expect(r.holes, `${before} → ${after}`).toEqual(o.holes);
    }
  });

  // Re-review (tie clause): an original TIED at its smallest extent lets the rank rule through, so the frame is also kept only
  // when the thickness's world axis is still a smallest extent of the result (or the original's thickness was not a smallest).
  it.each([
    ['a 4 x 4 x 4 block (on-edge) returned 0.75 x 20 x 4', { length: 4, width: 4, thickness: 4, posture: 'on-edge' as const }, [0.75, 20, 4]],
    ['a 4 x 4 x 4 block (on-edge) returned 0.75 x 4 x 4', { length: 4, width: 4, thickness: 4, posture: 'on-edge' as const }, [0.75, 4, 4]],
    ['a 4 x 4 x 4 block (on-edge) returned 4 x 0.75 x 4', { length: 4, width: 4, thickness: 4, posture: 'on-edge' as const }, [4, 0.75, 4]],
    ['a 1.5 x 30 x 1.5 leg returned 1.25 x 30 x 1.5', { length: 30, width: 1.5, thickness: 1.5, posture: 'upright' as const }, [1.25, 30, 1.5]],
  ] as const)('tie clause: %s is encoded like its plain twin', (_name, dims, after) => {
    const ROW: HoleRow = { id: 'b1', face: 'width', from: 'min', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min', station: 0.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.5 };
    const holed = createBoard({ name: 'Block', ...dims, holes: [ROW] });
    const twin = createBoard({ name: 'Twin', ...dims, position: [0, 0, 40] });
    const original = project([holed, twin]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: after[0], y: after[1], z: after[2] }, holes: [] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Block')!;
    const t = byName(out.doc).get('Twin')!;
    const pick = (b: Board) => [b.posture, b.rotation, b.length, b.width, b.thickness];
    expect(boardExtents(r)).toEqual([...after]);
    expect(pick(r)).toEqual(pick(t));
    expect(r.thickness).toBe(Math.min(...after));
  });

  /** Residual (9): flat 20 x 1 x 3 — its stored thickness (3) is NOT its smallest extent. */
  const odd = () => createBoard({ name: 'Odd', length: 20, width: 1, thickness: 3, holes: [{ id: 'q1', face: 'width', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 }] });
  it('(9): echoed, a holes-only part whose stored thickness is not its smallest extent keeps its encoding and its row exactly', () => {
    const original = project([odd()]);
    const o = byName(original).get('Odd')!;
    expect([o.thickness, boardExtents(o)]).toEqual([3, [20, 3, 1]]);
    const r = byName(refineThrough(original).doc).get('Odd')!;
    expect([r.posture, r.rotation, r.length, r.width, r.thickness]).toEqual([o.posture, o.rotation, 20, 1, 3]);
    expect(r.holes).toEqual(o.holes);
  });
  // fu 433: a custom band type whose id IS an edging key form (`veneer`, `solid <m>`, or the escape form `type <id>`) comes back
  // on an untouched echo as itself, never as the built-in or a minted solid type.
  it('fu 433: band types with ids `veneer`, `solid oak` and `type x` survive an echo exactly', () => {
    const tape = (id: string, name: string) => ({ id, name, kind: 'tape', thickness: 0.02, lengthAllowance: 1, tapeWidth: 0.875, pricePerFoot: null });
    const bands = [
      { side: { across: 'width', from: 'min' }, type: 'veneer' },
      { side: { across: 'width', from: 'max' }, type: 'solid oak' },
      { side: { across: 'length', from: 'min' }, type: 'type x' },
      { side: { across: 'length', from: 'max' }, type: BUILT_IN_BAND.id },
    ] as Board['bands'];
    const shelf = createBoard({ name: 'Shelf', length: 30, width: 12, thickness: 0.75, material: 'plywood', bands });
    const original = project([shelf], { bandTypes: [BUILT_IN_BAND, tape('veneer', 'Odd A'), tape('solid oak', 'Odd B'), tape('type x', 'Odd C')] as SloydDocument['bandTypes'] });
    const o = byName(original).get('Shelf')!;
    expect(o.bands.map((b) => b.type).sort()).toEqual([BUILT_IN_BAND.id, 'solid oak', 'type x', 'veneer'].sort());
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Shelf')!;
    expect(r.bands).toEqual(o.bands);
    expect(out.doc.bandTypes.map((t) => t.id)).toEqual(original.bandTypes.map((t) => t.id));
  });
  /** fu 429: flat L3 W1 T3 — world [3, 3, 1], its thickness (y, 3) TIED with its length (x, 3) and not its smallest extent. */
  const tied = () => createBoard({ name: 'Tied', length: 3, width: 1, thickness: 3, holes: [{ id: 'q2', face: 'width', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 1, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 }] });
  it('fu 429: a tied thickness the model GREW past its tie partner (3 x 20 x 1) is encoded like its plain twin, not as 20" stock', () => {
    const twin = createBoard({ name: 'Twin', length: 3, width: 1, thickness: 3, position: [0, 0, 40] });
    const original = project([tied(), twin]);
    expect(boardExtents(byName(original).get('Tied')!)).toEqual([3, 3, 1]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: 3, y: 20, z: 1 }, holes: [] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Tied')!;
    const t = byName(out.doc).get('Twin')!;
    const pick = (b: Board) => [b.posture, b.rotation, b.length, b.width, b.thickness];
    expect(boardExtents(r)).toEqual([3, 20, 1]);
    expect(pick(r)).toEqual(pick(t));
    expect(r.thickness).toBe(1);
  });
  it('fu 429: the same tied part echoed, or grown on its tie PARTNER (20 x 3 x 1), keeps its encoding and its row exactly', () => {
    for (const after of [[3, 3, 1], [20, 3, 1]] as const) {
      const original = project([tied()]);
      const o = byName(original).get('Tied')!;
      const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: after[0], y: after[1], z: after[2] } })) }));
      expect(out.rejected).toEqual([]);
      const r = byName(out.doc).get('Tied')!;
      expect([r.posture, r.rotation, r.width, r.thickness], `${after}`).toEqual([o.posture, o.rotation, 1, 3]);
      expect(r.holes, `${after}`).toEqual(o.holes);
    }
  });
  it('(9): the same part really turned (3 x 20 x 1) is not kept in the frame', () => {
    const original = project([odd()]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: 3, y: 20, z: 1 },
      holes: [{ face: '+x' as const, diameter: 0.25, depth: 0.5, through: false, offset: { x: 3, y: 2, z: 0.5 }, toward: '+y' as const, count: 1, pitch: 0 }] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Odd')!;
    expect(boardExtents(r)).toEqual([3, 20, 1]);
    expect([r.length, r.width, r.thickness]).toEqual([20, 3, 1]);
    expect(r.holes.map((h) => h.id)).not.toContain('q1');
  });

  it('…a holes-only part the model left the same way round keeps the frame, and its rows come back exactly', () => {
    for (const [posture, rotation] of cases) {
      const holed = { ...chiralHoled(posture), name: 'Side', cuts: [], rotation };
      const original = project([holed]);
      const o = byName(original).get('Side')!;
      const r = byName(refineThrough(original).doc).get('Side')!;
      const pick = (b: Board) => [b.posture, b.rotation, b.length, b.width, b.thickness];
      expect(pick(r), `${posture} ${rotation}`).toEqual(pick(o));
      expect(r.holes, `${posture} ${rotation}`).toEqual(o.holes);
    }
  });

  // AI-curves spec §5.1, B2: CARRIED curves keep the frame always; an authored arch alone follows the rank rule (its own test
  // is in the curves describe below). chiralCurved's arch and corner both have a design form, so its curves are swapped for
  // CARRIED_ARCH's outline (no preset reads it) to keep this test about carried curves.
  it('…while a part with CARRIED curves the model turned still keeps the frame (carried curves, profiles and bands keep it always)', () => {
    const curved = { ...chiralCurved('upright'), name: 'Side', cuts: [], curves: [CARRIED_ARCH] };
    const original = project([curved]);
    const o = byName(original).get('Side')!;
    expect(o.curves).toEqual([CARRIED_ARCH]);
    const k = axisDimensions(o).indexOf('thickness');
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => {
      const e = [p.size.x, p.size.y, p.size.z];
      const j = (k + 1) % 3;
      [e[k], e[j]] = [e[j]!, e[k]!];
      return { ...p, size: { x: e[0]!, y: e[1]!, z: e[2]! } };
    }) }));
    const r = byName(out.doc).get('Side')!;
    expect([r.posture, r.rotation]).toEqual([o.posture, o.rotation]);
    expect(r.curves).toEqual(o.curves);
  });

  it('M3: a no-op Refine keeps the ORIGINAL stored row order (Plans letters stay put)', () => {
    const holed = { ...chiralHoled('flat'), name: 'Side', cuts: [] };
    const original = project([holed]);
    const o = byName(original).get('Side')!;
    // The fixture is NOT in canonical order, or this test could not fail.
    expect(o.holes.map((h) => h.id)).toEqual(['h1', 'h2']);
    expect(sortHoleRows(o.holes).map((h) => h.id)).toEqual(['h2', 'h1']);
    const r = byName(refineThrough(original).doc).get('Side')!;
    expect(r.holes).toEqual(o.holes);
  });

  it('M3: a Refine that DROPS a row keeps only the rest (the counts must agree before the original order is kept)', () => {
    const holed = { ...chiralHoled('flat'), name: 'Side', cuts: [] };
    const original = project([holed]);
    const r = byName(refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, holes: p.holes!.filter((h) => h.count > 1) })) })).doc).get('Side')!;
    expect(r.holes.map((h) => h.id)).toEqual(['h1']);
  });

  it('M3: a Refine that changes one row sorts canonically', () => {
    const holed = { ...chiralHoled('flat'), name: 'Side', cuts: [] };
    const original = project([holed]);
    const r = byName(refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, holes: p.holes!.map((h, i) => (i === 0 ? { ...h, diameter: 0.3125 } : h)) })) })).doc).get('Side')!;
    expect(r.holes).toEqual(sortHoleRows(r.holes));
  });
});

// --- bands authored by the model (AI-bands spec §3, §4; fu 430 chunk 1) ---
describe('bands through Refine conversion (AI-bands spec §3)', () => {
  const MAPLE: BandType = { id: 'e-maple', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  const shelf = () => createBoard({ name: 'Shelf', ...orient([30, 0.75, 12]), cornerRule: 'ends', bands: [
    { side: { across: 'width', from: 'max' }, type: 'e-maple' }, { side: { across: 'length', from: 'min' }, type: BUILT_IN_BAND.id },
  ] });
  const pick = (b: Board) => [b.posture, b.rotation, b.length, b.width, b.thickness];

  it('Review Focus 1: an echo of a project with a custom 1/4in Maple solid type mints nothing; types and bands identical', () => {
    const original = project([shelf()], { bandTypes: [BUILT_IN_BAND, MAPLE] });
    const o = byName(original).get('Shelf')!;
    expect(o.bands).toHaveLength(2);
    const r0 = documentToDesign(original, MAX);
    if ('refused' in r0) throw new Error(r0.refused.message);
    expect(r0.design.parts[0]!.bands).toEqual(designBands(o));
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    expect(out.doc.bandTypes).toEqual(original.bandTypes);
    const r = byName(out.doc).get('Shelf')!;
    expect(r.bands).toEqual(o.bands);
    expect(r.cornerRule).toBe('ends');
  });

  it('…and the model naming it "solid maple" reuses the Maple type (1/4in): nothing minted, the band the same', () => {
    const original = project([shelf()], { bandTypes: [BUILT_IN_BAND, MAPLE] });
    const o = byName(original).get('Shelf')!;
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p,
      bands: (p.bands ?? []).map((x) => (x.edging === 'e-maple' ? { ...x, edging: 'solid maple' } : x)) })) }));
    expect(out.doc.bandTypes).toEqual(original.bandTypes);
    expect(byName(out.doc).get('Shelf')!.bands).toEqual(o.bands);
  });

  it('a part without curves takes the MODEL\'s bands (a removed band is gone); a curved part keeps its carried bands and the model\'s are ignored', () => {
    const plain = { ...shelf(), bands: [END_BAND], cornerRule: 'long' as const };
    const curved = { ...chiralCurved('flat'), name: 'Curved', cuts: [], bands: [END_BAND], position: [0, 0, 40] as [number, number, number] };
    const original = project([plain, curved]);
    const c = byName(original).get('Curved')!;
    const r0 = documentToDesign(original, MAX);
    if ('refused' in r0) throw new Error(r0.refused.message);
    expect(r0.design.parts.find((p) => p.name === 'Curved')!.bands).toEqual([]);
    const edge = localToDir(c, 'width', 'max');
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, bands: p.name === 'Curved' ? [{ edge, edging: 'solid oak' }] : [] })) }));
    expect(out.rejected).toEqual([]);
    expect(byName(out.doc).get('Shelf')!.bands).toEqual([]);
    expect(byName(out.doc).get('Curved')!.bands).toEqual(c.bands);
    // An ignored edging mints nothing: no orphan type in the project's list.
    expect(out.doc.bandTypes).toEqual([BUILT_IN_BAND]);
  });

  it('a bands-only shelf the model turned in plan is encoded like its plain twin, its bands from the model\'s world words', () => {
    const banded = createBoard({ name: 'Shelf', ...orient([30, 0.75, 12]), bands: [{ side: { across: 'width', from: 'max' }, type: BUILT_IN_BAND.id }] });
    const twin = createBoard({ name: 'Twin', ...orient([30, 0.75, 12]), position: [0, 0, 40] });
    const original = project([banded, twin]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: 12, y: 0.75, z: 30 },
      bands: p.name === 'Shelf' ? [{ edge: '+x' as const, edging: 'veneer' }] : [] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Shelf')!;
    const t = byName(out.doc).get('Twin')!;
    expect(pick(t)).toEqual(['flat', 90, 30, 12, 0.75]);
    expect(pick(r)).toEqual(pick(t));
    expect(designBands(r)).toEqual([{ edge: '+x', edging: 'veneer' }]);
  });

  it('a curved banded part the model turned in plan keeps its frame and its bands', () => {
    const curved = { ...chiralCurved('flat'), name: 'Side', cuts: [], bands: [END_BAND] };
    const original = project([curved]);
    const o = byName(original).get('Side')!;
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: p.size.z, y: p.size.y, z: p.size.x } })) }));
    const r = byName(out.doc).get('Side')!;
    expect([r.posture, r.rotation]).toEqual([o.posture, o.rotation]);
    expect(r.bands).toEqual(o.bands);
  });
});

// --- edge profiles authored by the model (AI-profiles spec §3.4, §4, R6.3; fu 430 chunk 2) ---
describe('profiles through Refine conversion (AI-profiles spec §3.4, §4)', () => {
  const W_MIN: ProfileSide = { across: 'width', from: 'min' };
  const W_MAX: ProfileSide = { across: 'width', from: 'max' };
  const L_MAX: ProfileSide = { across: 'length', from: 'max' };
  const st = (side: ProfileSide, from: 'min' | 'max', at: number): ProfileEnd => ({ side: { ...side }, from, at });
  const thr = (side: ProfileSide, through: 'min' | 'max'): ProfileEnd => ({ side: { ...side }, through });
  /** Flat, turn 0: length 30 on +x, thickness 0.75 on +y, width 12 on +z. */
  const TOP_DIMS = { length: 30, width: 12, thickness: 0.75 };
  /** Stored NOT in canonical order (the loop, face min, sorts last), with a stop measured from its FARTHER (max) end — the
   *  converter would re-derive it from min — and stations at exactly 0 and exactly L, which read back as THROUGH ends. */
  const TOP_PROFILES: ProfileCut[] = [
    { id: 'pl', face: 'min', kind: 'bead', size: 0.125, fillet: 1 / 32, facing: 'face', run: { loop: true } },
    { id: 'pm', face: 'max', kind: 'cove', size: 0.375, fillet: 0, facing: 'face', run: { start: st(W_MIN, 'max', 20), end: st(W_MIN, 'max', 3) } },
    { id: 'p0', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: st(W_MAX, 'min', 0), end: st(W_MAX, 'min', 8) } },
    { id: 'pL', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: st(L_MAX, 'min', 4), end: st(L_MAX, 'min', 12) } },
  ];
  const top = () => createBoard({ name: 'Top', ...TOP_DIMS, profiles: TOP_PROFILES });
  /** A rail with a run on two sides (the width-min side round the length-max corner): carried, never shown (spec §4.2). */
  const rail = () => createBoard({ name: 'Rail', length: 30, width: 10, thickness: 0.75, position: [0, 0, 20],
    profiles: [twoSide('r1', W_MIN, 20, L_MAX, 5)] });
  const pick = (b: Board) => [b.posture, b.rotation, b.length, b.width, b.thickness];
  const ids = (b: Board) => b.profiles.map((p) => p.id);
  const design = (doc: SloydDocument) => { const r = documentToDesign(doc, MAX); if ('refused' in r) throw new Error(r.refused.message); return r.design; };

  it('the fixtures are what they claim: every profile survives the load, stored as written, not in canonical order', () => {
    const o = byName(project([top(), rail()]));
    const t = o.get('Top')!;
    expect(ids(t)).toEqual(['pl', 'pm', 'p0', 'pL']);
    expect(ids({ ...t, profiles: sortProfiles(t.profiles) })).not.toEqual(ids(t));
    const run = (id: string) => t.profiles.find((p) => p.id === id)!.run as { start: ProfileEnd; end: ProfileEnd };
    // The stop from the max end stays measured from max (position 10 is nearer min: the converter alone would pick min).
    expect([run('pm').start, run('pm').end].every((e) => 'from' in e && e.from === 'max')).toBe(true);
    // Stations at exactly 0 and exactly L are stations, not through ends.
    expect([run('p0').start, run('p0').end].some((e) => 'at' in e && e.at === 0)).toBe(true);
    expect([run('pL').start, run('pL').end].some((e) => 'at' in e && e.at === 12)).toBe(true);
    expect(o.get('Rail')!.profiles).toHaveLength(1);
  });

  it('Review Focus 1: an echo brings every profile back identical, ids and stored ends included; the two-side part untouched', () => {
    const original = project([top(), rail()]);
    const o = byName(original);
    const d = design(original);
    expect(d.parts.find((p) => p.name === 'Top')!.profiles).toEqual(designProfiles(o.get('Top')!));
    expect(d.parts.find((p) => p.name === 'Rail')!.profiles).toEqual([]);
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc);
    expect(r.get('Top')!.profiles).toEqual(o.get('Top')!.profiles);
    expect(r.get('Rail')!.profiles).toEqual(o.get('Rail')!.profiles);
    expect(pick(r.get('Top')!)).toEqual(pick(o.get('Top')!));
  });

  it('…the swap is what restores them: the converter alone reads the 0 and L stations as THROUGH ends and the max stop from min', () => {
    const original = project([top()]);
    const t = byName(original).get('Top')!;
    const ws = designProfiles(t)!;
    const made = profilesFor(t, ws, designValues(design(original)));
    if ('fault' in made) throw new Error(made.fault);
    const runs = made.profiles.filter((p) => !('loop' in p.run)).map((p) => p.run as { start: ProfileEnd; end: ProfileEnd });
    expect(runs.filter((r) => 'through' in r.start || 'through' in r.end)).toHaveLength(2);
    expect(runs.some((r) => 'from' in r.start && r.start.from === 'max' && r.start.at === 20)).toBe(false);
  });

  it('…and so they come back on a part that only moved', () => {
    const original = project([top()]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, at: { x: p.at.x + 5, y: p.at.y, z: p.at.z + 3 } })) }));
    expect(byName(out.doc).get('Top')!.profiles).toEqual(byName(original).get('Top')!.profiles);
  });

  it('a changed profile gets a fresh id and the list sorts canonically; the untouched ones keep theirs', () => {
    const original = project([top()]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p,
      profiles: p.profiles!.map((w) => (w.kind === 'cove' ? { ...w, size: 0.5 } : w)) })) }));
    const r = byName(out.doc).get('Top')!;
    expect(r.profiles).toEqual(sortProfiles(r.profiles));
    expect(ids(r).filter((id) => ['pl', 'p0', 'pL'].includes(id)).sort()).toEqual(['p0', 'pL', 'pl']);
    expect(ids(r)).not.toContain('pm');
    expect(r.profiles.find((p) => p.kind === 'cove')!.size).toBe(0.5);
  });

  it('Generate: a design profile converts to a stored one; a shape fault rejects the part with reason profile', () => {
    const W: WorldProfile = { edge: ['+y', '+z'], kind: 'roundover', size: 0.25, fillet: 0, depth: 0, facing: 'face', allRound: false, start: 0, end: 30 };
    const base = { name: 'Top', role: '', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 30, y: 0.75, z: 12 } };
    const ok = designToDocument({ name: 'G', parts: [{ ...base, profiles: [W] }] });
    expect(ok.rejected).toEqual([]);
    const b = flatDocument(ok.doc).boards[0]!;
    expect(b.profiles.map(({ id: _id, ...rest }) => rest)).toEqual([{ face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face',
      run: { start: thr(W_MAX, 'min'), end: thr(W_MAX, 'max') } }]);
    const bad = designToDocument({ name: 'G', parts: [{ ...base, profiles: [{ ...W, edge: ['+x', '+z'] }] }] });
    expect(flatDocument(bad.doc).boards).toEqual([]);
    expect(bad.rejected).toEqual([{ name: 'Top', reason: 'profile', detail: 'Top has a profile on +x/+z, but its broad faces are +y and -y.' }]);
  });

  it('Review Focus 4: an arched apron\'s profiles are carried exactly; the model\'s (even malformed) are ignored, nothing rejected', () => {
    const apron = { ...apronArch, name: 'Apron' };
    const original = project([apron, { ...rail(), name: 'Rail' }]);
    const o = byName(original);
    expect(o.get('Apron')!.profiles).toHaveLength(1);
    expect(o.get('Apron')!.curves).toHaveLength(1);
    const d = design(original);
    expect(d.parts.find((p) => p.name === 'Apron')!.profiles).toEqual([]);
    const junk: WorldProfile[] = [
      { edge: ['+y', '-y'], kind: 'cove', size: 0.25, fillet: 0, depth: 0, facing: 'face', allRound: false, start: 0, end: 30 },
      { edge: ['+y', '+z'], kind: 'roundover', size: 2, fillet: 0, depth: 0, facing: 'face', allRound: false, start: 0, end: 30 },
    ];
    const out = refineThrough(original, (x) => ({ ...x, parts: x.parts.map((p) => ({ ...p, profiles: junk })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc);
    expect(r.get('Apron')!.profiles).toEqual(o.get('Apron')!.profiles);
    expect(r.get('Rail')!.profiles).toEqual(o.get('Rail')!.profiles);
  });

  // The frame rule (inv 56, spec §4.1): profiles alone no longer hold the frame; curves or a two-side run still do.
  it('a profiled-only shelf the model turned in plan is encoded like its plain twin, its profile from the model\'s world words', () => {
    const shelf = createBoard({ name: 'Shelf', ...orient([30, 0.75, 12]), profiles: [{ id: 'q1', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face',
      run: { start: thr(W_MAX, 'min'), end: thr(W_MAX, 'max') } }] });
    const twin = createBoard({ name: 'Twin', ...orient([30, 0.75, 12]), position: [0, 0, 40] });
    const original = project([shelf, twin]);
    const W: WorldProfile = { edge: ['+y', '+x'], kind: 'roundover', size: 0.25, fillet: 0, depth: 0, facing: 'face', allRound: false, start: 0, end: 30 };
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: 12, y: 0.75, z: 30 },
      profiles: p.name === 'Shelf' ? [W] : [] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Shelf')!;
    const t = byName(out.doc).get('Twin')!;
    expect(pick(t)).toEqual(['flat', 90, 30, 12, 0.75]);
    expect(pick(r)).toEqual(pick(t));
    expect(designProfiles(r)).toEqual([W]);
    expect(ids(r)).not.toContain('q1');
  });

  it('a curved profiled part the model turned in plan keeps its frame and its profiles', () => {
    const original = project([{ ...apronArch, name: 'Apron' }]);
    const o = byName(original).get('Apron')!;
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: p.size.z, y: p.size.y, z: p.size.x } })) }));
    const r = byName(out.doc).get('Apron')!;
    expect([r.posture, r.rotation]).toEqual([o.posture, o.rotation]);
    expect(r.profiles).toEqual(o.profiles);
  });

  it('a two-side-run part (no curves) the model turned in plan keeps its frame and its profiles (keptFrame\'s carried-profiles clause)', () => {
    const original = project([rail()]);
    const o = byName(original).get('Rail')!;
    expect(o.curves).toEqual([]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: p.size.z, y: p.size.y, z: p.size.x } })) }));
    const r = byName(out.doc).get('Rail')!;
    expect([r.posture, r.rotation]).toEqual([o.posture, o.rotation]);
    expect(r.profiles).toEqual(o.profiles);
  });

  it('resized: a full-length run the model writes to the new extent stays full-length, restored with its id', () => {
    const full: ProfileCut = { id: 'f1', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: thr(W_MAX, 'min'), end: thr(W_MAX, 'max') } };
    const original = project([createBoard({ name: 'Top', ...TOP_DIMS, profiles: [full] })]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { ...p.size, x: 36 },
      profiles: p.profiles!.map((w) => ({ ...w, end: 36 })) })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Top')!;
    expect(r.length).toBe(36);
    expect(r.profiles).toEqual([full]);
  });

  // Controller Ruling 10 (spec §3.4, "a full-length run stays full-length"): an entry the model echoed with the OLD numbers
  // onto a resized part matches the original's world form on the ORIGINAL part, and is restored as stored.
  it('…and so does one the model echoed with the OLD extent (end 30 on a part now 36 long): restored as stored, id kept', () => {
    const full: ProfileCut = { id: 'f1', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: thr(W_MAX, 'min'), end: thr(W_MAX, 'max') } };
    const original = project([createBoard({ name: 'Top', ...TOP_DIMS, profiles: [full] })]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => {
      // The echo really is the old numbers: the end the model left is the old extent.
      expect(p.profiles!.map((w) => [w.start, w.end])).toEqual([[0, 30]]);
      return { ...p, size: { ...p.size, x: 36 } };
    }) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Top')!;
    expect(r.length).toBe(36);
    expect(r.profiles).toEqual([full]);
    expect(designProfiles(r)!.map((w) => [w.start, w.end])).toEqual([[0, 36]]);
  });

  it('…and an echoed stop measured from the max end stays measured from max (3in from the grown end, not at its old world place)', () => {
    const stop: ProfileCut = { id: 's1', face: 'max', kind: 'cove', size: 0.375, fillet: 0, facing: 'face', run: { start: st(W_MAX, 'max', 20), end: st(W_MAX, 'max', 3) } };
    const original = project([createBoard({ name: 'Top', ...TOP_DIMS, profiles: [stop] })]);
    const o = byName(original).get('Top')!;
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { ...p.size, x: 36 } })) }));
    const r = byName(out.doc).get('Top')!;
    expect(r.length).toBe(36);
    expect(r.profiles).toEqual(o.profiles);
    expect(designProfiles(r)!.map((w) => [w.start, w.end])).toEqual([[16, 33]]);
  });

  it('…but a profile the model MOVED on the resized part is the model\'s (its new numbers win): a fresh id', () => {
    const stop: ProfileCut = { id: 's1', face: 'max', kind: 'cove', size: 0.375, fillet: 0, facing: 'face', run: { start: st(W_MAX, 'max', 20), end: st(W_MAX, 'max', 3) } };
    const original = project([createBoard({ name: 'Top', ...TOP_DIMS, profiles: [stop] })]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { ...p.size, x: 36 },
      profiles: p.profiles!.map((w) => ({ ...w, start: 12, end: 30 })) })) }));
    const r = byName(out.doc).get('Top')!;
    expect(ids(r)).not.toContain('s1');
    expect(designProfiles(r)!.map((w) => [w.start, w.end])).toEqual([[12, 30]]);
  });

  it('designValues holds every profile number, so an echo keeps them unsnapped', () => {
    const odd: ProfileCut = { id: 'o1', face: 'max', kind: 'thumbnail', size: 0.6, depth: 0.31, facing: 'edge', run: { start: st(W_MAX, 'min', 3.3), end: st(W_MAX, 'max', 4.1) } };
    const original = project([createBoard({ name: 'Top', ...TOP_DIMS, profiles: [odd] })]);
    const d = design(original);
    const w = d.parts[0]!.profiles![0]!;
    const vals = designValues(d);
    for (const n of [w.size, w.fillet, w.depth, w.start, w.end]) expect(vals.has(n), String(n)).toBe(true);
    const o = byName(original).get('Top')!;
    expect(o.profiles).toHaveLength(1);
    expect(byName(refineThrough(original).doc).get('Top')!.profiles).toEqual(o.profiles);
  });
});

// --- curves authored by the model (AI-curves spec §4.3, §5.1, B1, B2, B6; fu 363) ---
describe('curves through Refine conversion (AI-curves spec §4.3, §5.1)', () => {
  /** Flat, turn 0: length 30 on +x, thickness 0.75 on +y, width 5 on +z; the width-min edge is -z. */
  const APRON_DIMS = { length: 30, width: 5, thickness: 0.75 };
  const arch = (id: string, from: 'min' | 'max', start: number, span: number, rise: number): CurveCut =>
    ({ id, ...archCurve({ through: 'thickness', along: 'length', side: 'min', from, start, span, rise }) });
  const apron = (curves: CurveCut[], over: Partial<Board> = {}) => createBoard({ name: 'Apron', ...APRON_DIMS, curves, ...over });
  const pick = (b: Board) => [b.posture, b.rotation, b.length, b.width, b.thickness];
  const ids = (b: Board) => b.curves.map((c) => c.id);
  const design = (doc: SloydDocument) => { const r = documentToDesign(doc, MAX); if ('refused' in r) throw new Error(r.refused.message); return r.design; };
  const resize = (x: number) => (d: GeneratedDesign): GeneratedDesign => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { ...p.size, x } })) });
  const inPlan = (d: GeneratedDesign): GeneratedDesign => ({ ...d, parts: d.parts.map((p) => ({ ...p, size: { x: p.size.z, y: p.size.y, z: p.size.x } })) });
  /** A curve no preset reads (a triangle of lines): it has no design form, so it is CARRIED. */
  const TRIANGLE: CurveCut = { id: 't1', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [0, 0],
    segments: [{ type: 'line', to: [3, 0] }, { type: 'line', to: [0, 2] }, { type: 'line', to: [0, 0] }] };

  it('the design shows an authored part\'s curves in world words, and a carried part\'s not at all', () => {
    const original = project([apron([arch('a1', 'min', 3, 24, 1.25)]), apron([TRIANGLE], { name: 'Odd', position: [0, 0, 20] })]);
    const d = design(original);
    expect(d.parts.find((p) => p.name === 'Apron')!.curves).toEqual([{ kind: 'arch', dirs: ['-z', '+y'], values: [3, 27, 1.25] }]);
    expect(d.parts.find((p) => p.name === 'Odd')!.curves).toEqual([]);
  });

  it('an untouched arch measured from its max end comes back with its stored fields and id', () => {
    // From max at 20, span 7: the arch lies 3 to 10 from min, so the converter alone would measure it from min.
    const stored = arch('a1', 'max', 20, 7, 1);
    const original = project([apron([stored])]);
    const o = byName(original).get('Apron')!;
    const made = curvesFor(o, worldCurves(o)!, designValues(design(original)));
    if ('fault' in made) throw new Error(made.fault);
    expect(archFields(made.curves[0]!)!.from).toBe('min');
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    expect(byName(out.doc).get('Apron')!.curves).toEqual(o.curves);
    expect(byName(out.doc).get('Apron')!.curves[0]!.id).toBe('a1');
  });

  it('…and on a part that only moved', () => {
    const original = project([apron([arch('a1', 'max', 20, 7, 1)])]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, at: { x: p.at.x + 5, y: p.at.y, z: p.at.z + 3 } })) }));
    expect(byName(out.doc).get('Apron')!.curves).toEqual(byName(original).get('Apron')!.curves);
  });

  it('an echoed arch on a resized part stays measured from its stored end: 30 → 34 long, from min at 3 is unchanged', () => {
    const original = project([apron([arch('a1', 'min', 3, 24, 1.25)])]);
    const out = refineThrough(original, resize(34));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Apron')!;
    expect(r.length).toBe(34);
    expect(r.curves).toEqual(byName(original).get('Apron')!.curves);
  });

  it('…and one measured from max stays 3in from the GROWN end (matched on the original part, Ruling 10)', () => {
    const original = project([apron([arch('a1', 'max', 3, 10, 1)])]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => {
      // The echo really is the old numbers: the arch at its old world place.
      expect(p.curves!.map((c) => c.values)).toEqual([[17, 27, 1]]);
      return { ...p, size: { ...p.size, x: 34 } };
    }) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Apron')!;
    expect(r.curves).toEqual(byName(original).get('Apron')!.curves);
    expect(worldCurves(r)!.map((c) => c.values)).toEqual([[21, 31, 1]]);
  });

  it('…but an arch the model MOVED on the resized part is the model\'s: a fresh id', () => {
    const original = project([apron([arch('a1', 'max', 3, 10, 1)])]);
    const out = refineThrough(original, (d) => ({ ...resize(34)(d), parts: resize(34)(d).parts.map((p) => ({ ...p,
      curves: p.curves!.map((c) => ({ ...c, values: [12, 22, 1] })) })) }));
    const r = byName(out.doc).get('Apron')!;
    expect(ids(r)).not.toContain('a1');
    expect(worldCurves(r)!.map((c) => c.values)).toEqual([[12, 22, 1]]);
  });

  it('a bow on a lengthened part follows the length (B6: never matched on the original part)', () => {
    const bow: CurveCut = { id: 'b1', ...bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 30, rise: 0.5 }) };
    const original = project([apron([bow])]);
    expect(design(original).parts[0]!.curves).toEqual([{ kind: 'bow', dirs: ['-z', '+y'], values: [0.5] }]);
    // Untouched, it comes back exactly.
    expect(byName(refineThrough(original).doc).get('Apron')!.curves).toEqual([bow]);
    const out = refineThrough(original, resize(34));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Apron')!;
    expect(r.length).toBe(34);
    expect(r.curves).toHaveLength(1);
    expect(bowFields(r.curves[0]!, r)).toEqual({ through: 'thickness', along: 'length', side: 'min', span: 34, rise: 0.5 });
  });

  /** A 36 × 20 top's four 2in corners, stored NOT in canonical order. */
  const corner = (u: 'min' | 'max', v: 'min' | 'max'): CurveCut => ({ id: `c${u}${v}`, ...cornerCurve({ through: 'thickness', uFrom: u, vFrom: v, radius: 2 }) });
  const CORNERS: CurveCut[] = [corner('min', 'max'), corner('max', 'min'), corner('min', 'min'), corner('max', 'max')];
  const top = () => createBoard({ name: 'Top', length: 36, width: 20, thickness: 0.75, curves: CORNERS });

  it('four untouched rounded corners come back in the original\'s order', () => {
    expect(sortCurves(CORNERS).map((c) => c.id)).not.toEqual(CORNERS.map((c) => c.id));
    const original = project([top()]);
    expect(byName(original).get('Top')!.curves).toEqual(CORNERS);
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    expect(byName(out.doc).get('Top')!.curves).toEqual(CORNERS);
  });

  it('one changed corner re-sorts canonically; the three untouched keep their ids', () => {
    const original = project([top()]);
    let changed = false;
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, curves: p.curves!.map((c) => {
      if (changed) return c;
      changed = true;
      return { ...c, values: [3] };
    }) })) }));
    const r = byName(out.doc).get('Top')!;
    expect(r.curves).toHaveLength(4);
    expect(r.curves).toEqual(sortCurves(r.curves));
    expect(ids(r).filter((id) => CORNERS.some((c) => c.id === id))).toHaveLength(3);
    expect(r.curves.filter((c) => !CORNERS.some((o) => o.id === c.id)).map((c) => cornerFields(c)!.radius)).toEqual([3]);
  });

  it('an arched apron in an assembly used twice round-trips exactly and keeps one Shape', () => {
    const a = arch('a1', 'max', 20, 7, 1);
    const shape = { id: 'S1', ...APRON_DIMS, posture: 'flat' as const, grain: 'length' as const, material: 'oak', cuts: [], angleCuts: [], holes: [], curves: [a],
      profiles: [], bands: [], cornerRule: 'long' as const, hardware: [] };
    const def = { id: 'D1', boards: [{ id: 'f', name: 'Front', position: [0, 0, 0], rotation: 0, shape: 'S1' }, { id: 'b', name: 'Back', position: [0, 0, 10], rotation: 0, shape: 'S1' }],
      instances: [], hardware: [] } as unknown as Definition;
    const original = project([], { shapes: [shape], definitions: [def], instances: [
      { id: 'I1', name: 'Left', definition: 'D1', position: [0, 0, 0], rotation: 0 }, { id: 'I2', name: 'Right', definition: 'D1', position: [40, 0, 0], rotation: 0 }] });
    expect(original.shapes).toHaveLength(1);
    expect(flatDocument(original).boards.map((b) => b.curves)).toEqual([[a], [a], [a], [a]]);
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    expect(out.doc.shapes).toHaveLength(1);
    expect(out.doc.shapes[0]!.curves).toEqual([a]);
    expect(flatDocument(out.doc).boards.map((b) => b.curves)).toEqual([[a], [a], [a], [a]]);
  });

  it('a carried non-preset curve stands, its part keeps its frame, and returned curves for it are ignored', () => {
    const odd = apron([TRIANGLE, arch('a1', 'min', 3, 24, 1.25)]);
    const original = project([odd]);
    const o = byName(original).get('Apron')!;
    expect(o.curves).toEqual([TRIANGLE, arch('a1', 'min', 3, 24, 1.25)]);
    expect(worldCurves(o)).toBeNull();
    const junk: WorldCurve[] = [{ kind: 'arch', dirs: ['-z', '-z'], values: [1, 2, 3] }];
    const out = refineThrough(original, (d) => inPlan({ ...d, parts: d.parts.map((p) => ({ ...p, curves: junk })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Apron')!;
    expect([r.posture, r.rotation]).toEqual([o.posture, o.rotation]);
    expect(r.curves).toEqual(o.curves);
  });

  it('an arched-only part turned in plan is oriented like its plain twin, its arch from the model\'s world words', () => {
    const original = project([apron([arch('a1', 'min', 3, 24, 1.25)]), createBoard({ name: 'Twin', ...APRON_DIMS, position: [0, 0, 20] })]);
    const turned = { kind: 'arch' as const, dirs: ['-x', '+y'] as ['-x', '+y'], values: [3, 27, 1.25] };
    const out = refineThrough(original, (d) => ({ ...inPlan(d), parts: inPlan(d).parts.map((p) => ({ ...p, curves: p.name === 'Apron' ? [turned] : [] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Apron')!;
    const t = byName(out.doc).get('Twin')!;
    expect(pick(t)).toEqual(['flat', 90, 30, 5, 0.75]);
    expect(pick(r)).toEqual(pick(t));
    expect(worldCurves(r)).toEqual([turned]);
    expect(ids(r)).not.toContain('a1');
  });

  it('an arched part with carried bands keeps its frame (B2: the carried-bands clause)', () => {
    // A preset arch (authored) and a band, no profiles: only the bands clause can keep the frame.
    const original = project([apron([arch('a1', 'min', 3, 24, 1.25)], { bands: [END_BAND] })]);
    const o = byName(original).get('Apron')!;
    expect(o.profiles).toEqual([]);
    const out = refineThrough(original, inPlan);
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Apron')!;
    expect([r.posture, r.rotation]).toEqual([o.posture, o.rotation]);
    expect(r.bands).toEqual(o.bands);
    // The echoed arch (3 to 27 along x) lands on a part now 5 along x: a STRICT fault, so it is stored, and kept faulted.
    expect(r.length).toBe(5);
    expect(r.curves).toHaveLength(1);
    expect(curveFaults(r, r.curves[0]!).map((f) => f.kind)).toContain('runs-off');
  });

  it('rounding a banded top\'s corners keeps its edging authored (B1): both are stored', () => {
    const band: Band = { side: { across: 'width', from: 'min' }, type: BUILT_IN_BAND.id };
    const original = project([createBoard({ name: 'Top', length: 36, width: 20, thickness: 0.75, bands: [band] })]);
    const corners = (['-x', '+x'] as const).flatMap((p) => (['-z', '+z'] as const).map((q) => ({ kind: 'corner' as const, dirs: [p, q], values: [2] })));
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => {
      expect(p.bands).toEqual([{ edge: '-z', edging: 'veneer' }]);
      return { ...p, curves: corners };
    }) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Top')!;
    expect(r.curves).toHaveLength(4);
    expect(r.bands).toEqual([band]);
    // …and the model's bands are what is stored (authored): dropping it in the same response drops it.
    const dropped = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, curves: corners, bands: [] })) }));
    expect(byName(dropped.doc).get('Top')!.bands).toEqual([]);
    expect(byName(dropped.doc).get('Top')!.curves).toHaveLength(4);
  });

  it('an original with curves and a band: removing every arch keeps the band carried', () => {
    const original = project([apron([arch('a1', 'min', 3, 24, 1.25)], { bands: [END_BAND] })]);
    const o = byName(original).get('Apron')!;
    expect(design(original).parts[0]!.bands).toEqual([]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, curves: [], bands: [] })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Apron')!;
    expect(r.curves).toEqual([]);
    expect(r.bands).toEqual(o.bands);
  });

  it('a curve shape fault rejects the part with reason curve, in the converter\'s words', () => {
    const original = project([apron([arch('a1', 'min', 3, 24, 1.25)])]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, curves: [{ kind: 'arch', dirs: ['-z', '+y'], values: [10, 4, 1] }] })) }));
    expect(out.rejected).toEqual([{ name: 'Apron', reason: 'curve', detail: 'Apron has an arch whose end 4 is not past its start 10.' }]);
  });

  it('designValues holds every curve number, so an echo keeps them unsnapped', () => {
    const odd = arch('o1', 'min', 3.3, 7.1, 0.77);
    const original = project([apron([odd])]);
    const d = design(original);
    const vals = designValues(d);
    const w = d.parts[0]!.curves![0]!;
    expect(w.values.length).toBe(3);
    for (const n of w.values) expect(vals.has(n), String(n)).toBe(true);
    // An assembly part's too.
    const def: Definition = { id: 'D1', boards: [{ ...apron([odd]), position: [0, 0, 0] }], instances: [], hardware: [] };
    const inDef = design(project([], { definitions: [def], instances: [{ id: 'I1', name: 'Unit', definition: 'D1', position: [0, 0, 0], rotation: 0 }] }));
    for (const n of inDef.assemblies![0]!.parts[0]!.curves![0]!.values) expect(designValues(inDef).has(n), String(n)).toBe(true);
    // A changed rise (no exact entry): the stations still come back unsnapped.
    const out = refineThrough(original, (x) => ({ ...x, parts: x.parts.map((p) => ({ ...p, curves: p.curves!.map((c) => ({ ...c, values: [c.values[0]!, c.values[1]!, 0.5] })) })) }));
    const { id: _id, ...back } = byName(out.doc).get('Apron')!.curves[0]!;
    expect(back).toEqual(archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3.3, span: 7.1, rise: 0.5 }));
  });

  // `known` (controller ruling, task 7): on a reversed axis an off-grid station drifts by an ulp through world and back;
  // the original's stored distances pin it. The rise changes, so no exact entry restores the arch.
  it.each([1 / 3, 2 + 1 / 3, 2.0123456].flatMap((at) => [5 + 1 / 7, 1 / 3, 3.1].map((sp) => [at, sp])))('an off-grid arch at %s, span %s on a part turned 180 keeps its stored start and span exactly when only its rise changes', (AT, SPAN) => {
    const original = project([apron([arch('a1', 'min', AT, SPAN, 0.1)], { length: 20, rotation: 180 })]);
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, curves: p.curves!.map((c) => ({ ...c, values: [c.values[0]!, c.values[1]!, 0.125] })) })) }));
    expect(out.rejected).toEqual([]);
    const { id: _id, ...back } = byName(out.doc).get('Apron')!.curves[0]!;
    // Every stored number exactly: the start and the arc's end (`toEqual` compares numbers with Object.is).
    expect(back).toEqual(archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: AT, span: SPAN, rise: 0.125 }));
  });
});

describe('Refine keeps a hardware link only on its own row (hardware-from-holes spec §6)', () => {
  const PIN = { id: 'hw-1', name: 'Shelf pin', packSize: 20, pricePerPack: null };
  const NEAR: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 3, count: 2, pitch: 2, acrossFrom: 'min', inset: 1.5 };
  const FAR: HoleRow = { ...NEAR, id: 'r2', station: 22 };
  const shelf = () => project([createBoard({ name: 'Shelf', ...orient([30, 0.75, 12]), holes: [NEAR, FAR],
    hardware: [{ type: 'hw-1', count: 1, row: 'r1' }, { type: 'hw-1', count: 1, row: 'r2' }] })], { hardwareTypes: [PIN] });

  it('the fixture is what it claims: both links survive the load', () => {
    expect(byName(shelf()).get('Shelf')!.hardware).toEqual([{ type: 'hw-1', count: 1, row: 'r1' }, { type: 'hw-1', count: 1, row: 'r2' }]);
  });

  it('linkByRole keeps a link on its row: two linked copies at rotations 0 and 180, linked to h2, still link and still name h2\'s wood', () => {
    const a = { ...chiralHoled('flat'), id: 'sa', name: 'Side A', cuts: [], rotation: 0 as Rotation };
    const b = { ...chiralHoled('flat'), id: 'sb', name: 'Side B', cuts: [], rotation: 180 as Rotation, position: [0, 0, 30] as [number, number, number] };
    const { holes, ...shared } = a;
    const original = project([], { hardwareTypes: [PIN],
      shapes: [{ id: 'S1', length: shared.length, width: shared.width, thickness: shared.thickness, posture: 'flat', grain: 'length', material: shared.material, cuts: [], angleCuts: [], holes, curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [{ type: 'hw-1', count: 1, row: 'h2' }] }],
      boards: [a, b].map((x) => ({ id: x.id, name: x.name, position: x.position, rotation: x.rotation, shape: 'S1' })) as unknown as Board[],
    });
    expect(flatDocument(original).boards.map((x) => x.hardware)).toEqual([[{ type: 'hw-1', count: 1, row: 'h2' }], [{ type: 'hw-1', count: 1, row: 'h2' }]]);
    const out = refineThrough(original);
    const stored = out.doc.boards as unknown as { shape?: string }[];
    expect(stored[0]!.shape).toEqual(expect.any(String));
    expect(stored[0]!.shape).toBe(stored[1]!.shape);
    const before = byName(original);
    for (const [name, r] of byName(out.doc)) {
      expect(r.hardware, name).toHaveLength(1);
      const { id: _a, ...linkedRow } = r.holes.find((h) => h.id === r.hardware[0]!.row)!;
      const { id: _b, ...originalRow } = before.get(name)!.holes.find((h) => h.id === 'h2')!;
      expect(linkedRow, name).toEqual(originalRow);
    }
    expect(carriedSummary(original, out.doc)).toEqual({ notKept: [], check: [] });
  });

  it('a refined part whose linked row comes back unchanged keeps the link', () => {
    const original = shelf();
    const out = refineThrough(original);
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Shelf')!;
    expect(r.holes.map((h) => h.id)).toEqual(['r1', 'r2']);
    expect(r.hardware).toEqual([{ type: 'hw-1', count: 1, row: 'r1' }, { type: 'hw-1', count: 1, row: 'r2' }]);
    expect(carriedSummary(original, out.doc)).toEqual({ notKept: [], check: [] });
  });

  it('a refined part whose linked row moved loses the link and carriedSummary names it', () => {
    const original = shelf();
    // The model moves the near row 1in along the length (world x); the far row is untouched.
    const out = refineThrough(original, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p,
      holes: p.holes!.map((h) => (h.offset.x < 10 ? { ...h, offset: { ...h.offset, x: h.offset.x + 1 } } : h)) })) }));
    expect(out.rejected).toEqual([]);
    const r = byName(out.doc).get('Shelf')!;
    expect(r.holes).toHaveLength(2);
    expect(r.holes.map((h) => h.id)).toContain('r2');
    expect(r.holes.map((h) => h.id)).not.toContain('r1');
    expect(r.hardware).toEqual([{ type: 'hw-1', count: 1, row: 'r2' }]);
    expect(carriedSummary(original, out.doc).check)
      .toEqual(["Shelf's Shelf pin link to a hole row was dropped — the row changed; link it again in Holes."]);
  });
});
