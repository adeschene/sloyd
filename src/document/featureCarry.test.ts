import { describe, expect, it } from 'vitest';
import { NONE_CARRIED, carriedFeatures, carriedKinds, carryFromOriginal, featureTurned, featuredKinds, hasFrameFeatures, twoSideRun } from './featureCarry';
import { flatDocument } from './tree';
import { designToDocument, parseDesign } from './generated';
import type { GeneratedDesign, GeneratedPart } from './generated';
import { SHAKER_TABLE_JSON } from './shakerTableFixture';
import { axisDimensions, boardExtents, createBoard } from './document';
import { linksToShapes } from './linksToShapes';
import { ARCH, CARRIED_ARCH } from './curveFixtures';
import { deriveCurveKind } from './curves';
import { worldCurves } from './curveWorld';
import type { Board, HoleRow, ProfileCut, SloydDocument, StoredBoard } from './types';

const v = (x: number, y: number, z: number) => ({ x, y, z });
const part = (name: string, at: [number, number, number], size: [number, number, number], role = ''): GeneratedPart =>
  ({ name, role, material: 'oak', at: v(...at), size: v(...size) });

const HOLE: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 };
const PROFILE: ProfileCut = { id: 'p1', face: 'max', kind: 'roundover', size: 0.25, facing: 'face', run: { start: { side: { across: 'width', from: 'min' }, through: 'min' }, end: { side: { across: 'width', from: 'min' }, through: 'max' } } };
/** A run on two sides (the width-min side round the length-max corner): its profiles are CARRIED (AI-profiles spec §4.2, R6.3). */
const TWO_SIDE: ProfileCut = { id: 'p2s', face: 'max', kind: 'roundover', size: 0.25, facing: 'face',
  run: { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 12 }, end: { side: { across: 'length', from: 'max' }, from: 'min', at: 1 } } };
const FEATURES: Partial<Board> = {
  holes: [HOLE], curves: [ARCH], profiles: [PROFILE], bands: [{ side: { across: 'width', from: 'min' }, type: 'band-1' }],
  cornerRule: 'ends', hardware: [{ type: 'hw-1', count: 4 }],
};
const withFeatures = (doc: SloydDocument, id: string, extra: Partial<Board>): SloydDocument =>
  ({ ...doc, boards: doc.boards.map((b) => (b.id === id ? ({ ...b, ...extra } as StoredBoard) : b)) });

describe('carryFromOriginal', () => {
  const original = designToDocument({ name: 'G', parts: [{ ...part('Shelf', [0, 0, 0], [30, 0.75, 11]), grain: 'width' }],
    assemblies: [{ name: 'D', parts: [{ ...part('Front', [0, 0, 0], [10, 4, 0.75]), grain: 'width' }], placements: [{ name: 'Top drawer', at: v(0, 5, 0) }] }] }).doc;

  it('carries grain as carryGrain did', () => {
    const out = carryFromOriginal({ name: 'G', parts: [part('Shelf', [0, 0, 0], [30, 0.75, 11]), part('New', [0, 1, 0], [5, 1, 1])], assemblies: [] }, original);
    expect(out.parts.map((p) => p.grain)).toEqual(['width', undefined]);
    expect('grain' in out.parts[1]).toBe(false);
  });

  it('matches an assembly part through its placements (grain)', () => {
    const out = carryFromOriginal({ name: 'G', parts: [], assemblies: [{ name: 'Whatever', parts: [part('Front', [0, 0, 0], [10, 4, 0.75])],
      placements: [{ name: 'Top drawer', at: v(0, 5, 0) }] }] }, original);
    expect(out.assemblies![0].parts[0].grain).toBe('width');
  });

  it("carries a loose part's features by flat name", () => {
    const base = designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1])] }).doc;
    const doc = withFeatures(base, base.boards[0]!.id, { ...FEATURES, posture: 'on-edge', rotation: 180 });
    const out = carryFromOriginal({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1])], assemblies: [] }, doc);
    const c = out.parts[0]!.carry!;
    expect(c.frame).toEqual({ posture: 'on-edge', rotation: 180, extents: [20, 4, 1] });
    const o = doc.boards[0] as Board;
    expect(c.originalHoles).toEqual(o.holes); expect(c.originalHoles).not.toBe(o.holes); expect(c.originalHoles[0]).not.toBe(o.holes[0]);
    // ARCH has a design form, so it is AUTHORED (AI-curves spec §5.1): kept only for the exact-entry map, never carried.
    expect(c.originalCurves).toEqual(o.curves); expect(c.originalCurves[0]).not.toBe(o.curves[0]);
    expect(c.curves).toEqual([]);
    expect(c.hadCurves).toBe(true);
    expect(c.profiles).toEqual(o.profiles); expect(c.profiles[0]).not.toBe(o.profiles[0]);
    expect(c.bands).toEqual(o.bands); expect(c.bands[0]).not.toBe(o.bands[0]);
    expect(c.cornerRule).toBe('ends');
    expect(c.hardware).toEqual(o.hardware); expect(c.hardware[0]).not.toBe(o.hardware[0]);
  });

  it('bands are carried only for a curved part; cornerRule always, so a plain banded part still gets a carry (AI-bands spec §4.1)', () => {
    const base = designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1]), part('Arch', [0, 6, 0], [20, 4, 1])] }).doc;
    const banded = withFeatures(withFeatures(base, base.boards[0]!.id, { bands: FEATURES.bands, cornerRule: 'ends' }),
      base.boards[1]!.id, { bands: FEATURES.bands, curves: [ARCH], cornerRule: 'mitre' });
    const out = carryFromOriginal({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1]), part('Arch', [0, 6, 0], [20, 4, 1])], assemblies: [] }, banded);
    expect(out.parts[0]!.carry!.bands).toEqual([]);
    expect(out.parts[0]!.carry!.cornerRule).toBe('ends');
    expect(out.parts[0]!.carry!.frame).toBeDefined();
    expect(out.parts[1]!.carry!.bands).toEqual(FEATURES.bands);
    expect(out.parts[1]!.carry!.cornerRule).toBe('mitre');
    const [plainB, curvedB] = flatDocument(banded).boards;
    expect(carriedKinds(plainB!)).toEqual([]);
    expect(featuredKinds(plainB!)).toEqual(['bands']);
    // The arch itself is authored (AI-curves spec §5.1); its bands stay carried (B1).
    expect(carriedKinds(curvedB!)).toEqual(['bands']);
  });

  it('profiles are carried only for a part with curves or a run on two sides; every part keeps its originals for the exact-entry map (AI-profiles spec §3.4, R6.3)', () => {
    const base = designToDocument({ name: 'G', parts: [part('One', [0, 0, 0], [20, 4, 1]), part('Two', [0, 6, 0], [20, 4, 1]), part('Arch', [0, 12, 0], [20, 4, 1])] }).doc;
    const doc = withFeatures(withFeatures(withFeatures(base, base.boards[0]!.id, { profiles: [PROFILE] }),
      base.boards[1]!.id, { profiles: [PROFILE, TWO_SIDE] }), base.boards[2]!.id, { profiles: [PROFILE], curves: [ARCH] });
    const out = carryFromOriginal({ name: 'G', parts: ['One', 'Two', 'Arch'].map((n, i) => part(n, [0, 6 * i, 0], [20, 4, 1])), assemblies: [] }, doc);
    const [one, two, arch] = out.parts.map((p) => p.carry!);
    expect(one!.profiles).toEqual([]);
    expect(one!.originalProfiles).toEqual([PROFILE]);
    expect(one!.originalProfiles[0]).not.toBe(PROFILE);
    expect(one!.frame).toBeDefined();
    expect(two!.profiles).toEqual([PROFILE, TWO_SIDE]);
    expect(two!.originalProfiles).toEqual([PROFILE, TWO_SIDE]);
    expect(arch!.profiles).toEqual([PROFILE]);
  });

  it("a shaped part carries its Shape's features", () => {
    const base = designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1])] }).doc;
    const plain = withFeatures(base, base.boards[0]!.id, FEATURES);
    const shaped = linksToShapes(plain, new Map([[plain.boards[0]!, 'L']]));
    expect(shaped.shapes).toHaveLength(1);
    const out = carryFromOriginal({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1])], assemblies: [] }, shaped);
    const c = out.parts[0]!.carry!;
    expect(c.originalHoles).toEqual(shaped.shapes[0]!.holes);
    expect(c.originalCurves).toEqual(shaped.shapes[0]!.curves);
    expect(c.profiles).toEqual(shaped.shapes[0]!.profiles);
    expect(c.bands).toEqual(shaped.shapes[0]!.bands);
    expect(c.hardware).toEqual(shaped.shapes[0]!.hardware);
    expect(c.originalHoles).not.toBe(shaped.shapes[0]!.holes);
  });

  // Two definitions (A placed as Left, B as Right) with different features and hardware, so first-match is observable.
  const twoDefs = (): SloydDocument => {
    const base = designToDocument({ name: 'G', parts: [], assemblies: [
      { name: 'A', parts: [part('Front', [0, 0, 0], [10, 4, 0.75])], placements: [{ name: 'Left', at: v(0, 0, 0) }] },
      { name: 'B', parts: [part('Front', [0, 0, 0], [10, 4, 0.75])], placements: [{ name: 'Right', at: v(20, 0, 0) }] },
    ] }).doc;
    const defOf = (name: string) => base.instances.find((i) => i.name === name)!.definition;
    const mark = (id: string, hole: HoleRow, hw: number) => ({ ...base.definitions.find((d) => d.id === id)!,
      boards: base.definitions.find((d) => d.id === id)!.boards.map((b) => ({ ...b, ...FEATURES, holes: [hole] } as StoredBoard)),
      hardware: [{ type: 'hw-1', count: hw }] });
    return { ...base, definitions: [mark(defOf('Left'), { ...HOLE, id: 'hA' }, 2), mark(defOf('Right'), { ...HOLE, id: 'hB' }, 7)] };
  };
  const model = (names: string[]): GeneratedDesign => ({ name: 'G', parts: [], assemblies: [{ name: 'X', parts: [part('Front', [0, 0, 0], [10, 4, 0.75])],
    placements: names.map((n) => ({ name: n, at: v(0, 0, 0) })) }] });

  it('an assembly part tries each placement in order', () => {
    const doc = twoDefs();
    expect(carryFromOriginal(model(['Right', 'Left']), doc).assemblies![0]!.parts[0]!.carry!.originalHoles[0]!.id).toBe('hB');
    expect(carryFromOriginal(model(['Left', 'Right']), doc).assemblies![0]!.parts[0]!.carry!.originalHoles[0]!.id).toBe('hA');
    expect(carryFromOriginal(model(['Nope', 'Right']), doc).assemblies![0]!.parts[0]!.carry!.originalHoles[0]!.id).toBe('hB');
    expect(carryFromOriginal(model(['Right']), doc).assemblies![0]!.parts[0]!.carry!.frame).toBeDefined();
  });

  it('assembly hardware is carried by placement name (first match)', () => {
    const doc = twoDefs();
    const out = carryFromOriginal(model(['Right', 'Left']), doc);
    expect(out.assemblies![0]!.carry).toEqual({ hardware: [{ type: 'hw-1', count: 7 }] });
    expect(out.assemblies![0]!.carry!.hardware[0]).not.toBe(doc.definitions.flatMap((d) => d.hardware).find((h) => h.count === 7));
    expect(carryFromOriginal(model(['Left', 'Right']), doc).assemblies![0]!.carry).toEqual({ hardware: [{ type: 'hw-1', count: 2 }] });
    expect('carry' in carryFromOriginal(model(['Zed']), doc).assemblies![0]!).toBe(false);
  });

  it('hardware only: carry without frame', () => {
    const base = designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1])] }).doc;
    const doc = withFeatures(base, base.boards[0]!.id, { hardware: [{ type: 'hw-1', count: 4 }] });
    const out = carryFromOriginal({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1])], assemblies: [] }, doc);
    expect(out.parts[0]!.carry!.frame).toBeUndefined();
    expect(out.parts[0]!.carry!.hardware).toEqual([{ type: 'hw-1', count: 4 }]);
  });

  it('no match, or nothing to carry: no carry key', () => {
    const base = designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1]), part('Plain', [0, 5, 0], [20, 4, 1])] }).doc;
    const doc = withFeatures(base, base.boards[0]!.id, FEATURES);
    const out = carryFromOriginal({ name: 'G', parts: [part('Plain', [0, 5, 0], [20, 4, 1]), part('Unknown', [0, 9, 0], [1, 1, 1])], assemblies: [] }, doc);
    expect('carry' in out.parts[0]!).toBe(false);
    expect('carry' in out.parts[1]!).toBe(false);
  });

  it('featuredKinds and hasFrameFeatures read a resolved board', () => {
    const b = createBoard({ name: 'B', length: 10, width: 2, thickness: 1, position: [0, 0, 0] });
    expect(featuredKinds(b)).toEqual([]);
    expect(hasFrameFeatures(b)).toBe(false);
    const f = { ...b, ...FEATURES } as Board;
    expect(featuredKinds(f)).toEqual(['holes', 'curves', 'profiles', 'bands', 'hardware']);
    expect(hasFrameFeatures(f)).toBe(true);
    // ARCH has a design form: authored, not carried (AI-curves spec §5.1); its part's profiles and bands still are (B1).
    expect(carriedKinds(f)).toEqual(['profiles', 'bands', 'hardware']);
    expect(carriedKinds({ ...f, curves: [CARRIED_ARCH] })).toEqual(['curves', 'profiles', 'bands', 'hardware']);
    expect(carriedKinds({ ...b, holes: [HOLE] })).toEqual([]);
    // Profiles are carried only with curves or a run on two sides (AI-profiles spec R6.3); a one-side run or a loop is authored.
    expect(carriedKinds({ ...b, profiles: [PROFILE, { ...PROFILE, id: 'pl', run: { loop: true } }] })).toEqual([]);
    expect(carriedKinds({ ...b, profiles: [PROFILE, TWO_SIDE] })).toEqual(['profiles']);
    expect(carriedKinds({ ...b, curves: [ARCH], profiles: [PROFILE] })).toEqual(['profiles']);
    expect(carriedKinds({ ...b, curves: [CARRIED_ARCH], profiles: [PROFILE] })).toEqual(['curves', 'profiles']);
    // One carried curve carries them all (`curvesCarried`: worldCurves is null for the part).
    expect(carriedKinds({ ...b, curves: [ARCH, { ...CARRIED_ARCH, id: 'c9' }] })).toEqual(['curves']);
    expect(hasFrameFeatures({ ...b, holes: [HOLE] })).toBe(true);
    expect(featuredKinds({ ...b, hardware: [{ type: 'h', count: 1 }] })).toEqual(['hardware']);
    expect(hasFrameFeatures({ ...b, hardware: [{ type: 'h', count: 1 }] })).toBe(false);
  });

  it('parseDesign drops carry, on parts, assemblies and assembly parts', () => {
    const json = JSON.parse(JSON.stringify(SHAKER_TABLE_JSON)) as GeneratedDesign;
    const carry = { holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] };
    const withCarry = { ...json, parts: json.parts.map((p, i) => (i === 0 ? { ...p, carry } : p)),
      assemblies: [{ name: 'Asm', carry: { hardware: [] }, parts: [{ ...json.parts[0]!, carry }], placements: [{ name: 'P', at: { x: 0, y: 0, z: 0 } }] }] };
    expect((withCarry.assemblies as unknown[]).length).toBeGreaterThan(0);
    const out = parseDesign(withCarry)!;
    expect(out.parts.every((p) => !('carry' in p))).toBe(true);
    expect(out.assemblies!.every((a) => !('carry' in a) && a.parts.every((p) => !('carry' in p)))).toBe(true);
  });
});

describe('carried curves, and the carried decision for result readers (AI-curves spec §4.2, §5.1, B1, B10)', () => {
  it('the fixtures are what they claim: ARCH has a design form, CARRIED_ARCH (the same waste) has none', () => {
    const b = createBoard({ name: 'B', length: 30, width: 5, thickness: 1 });
    expect(deriveCurveKind(ARCH, b)).toBe('arch');
    expect(worldCurves({ ...b, curves: [ARCH] })).not.toBeNull();
    expect(deriveCurveKind(CARRIED_ARCH, b)).toBeNull();
    expect(worldCurves({ ...b, curves: [CARRIED_ARCH] })).toBeNull();
  });

  it('carryOf: curves are carried only when one has no design form; every part keeps its originals and whether it had curves', () => {
    const base = designToDocument({ name: 'G', parts: [part('Authored', [0, 0, 0], [30, 5, 1]), part('Carried', [0, 6, 0], [30, 5, 1])] }).doc;
    const doc = withFeatures(withFeatures(base, base.boards[0]!.id, { curves: [ARCH] }), base.boards[1]!.id, { curves: [CARRIED_ARCH, { ...ARCH, id: 'c2' }] });
    const out = carryFromOriginal({ name: 'G', parts: [part('Authored', [0, 0, 0], [30, 5, 1]), part('Carried', [0, 6, 0], [30, 5, 1])], assemblies: [] }, doc);
    const [a, c] = out.parts.map((q) => q.carry!);
    expect(a!.curves).toEqual([]);
    expect(a!.originalCurves).toEqual([ARCH]);
    expect(a!.hadCurves).toBe(true);
    expect(a!.frame).toBeDefined();
    expect(c!.curves).toEqual([CARRIED_ARCH, { ...ARCH, id: 'c2' }]);
    expect(c!.curves[0]).not.toBe(CARRIED_ARCH);
    expect(c!.originalCurves).toEqual(c!.curves);
    expect(c!.hadCurves).toBe(true);
  });

  it('twoSideRun is a fact of the board: a run on two sides, never a loop or a one-side run', () => {
    expect(twoSideRun({ profiles: [] })).toBe(false);
    expect(twoSideRun({ profiles: [PROFILE, { ...PROFILE, id: 'pl', run: { loop: true } }] })).toBe(false);
    expect(twoSideRun({ profiles: [PROFILE, TWO_SIDE] })).toBe(true);
  });

  it('carriedFeatures names, by flat name, the parts whose curves, profiles and bands the ORIGINAL carries', () => {
    const band = FEATURES.bands!;
    const base = designToDocument({ name: 'G', parts: ['Plain', 'Arched', 'Odd', 'TwoSide', 'EdgedArch', 'Edged'].map((n, i) => part(n, [0, 6 * i, 0], [30, 5, 1])),
      assemblies: [{ name: 'D', parts: [part('Front', [0, 0, 0], [30, 5, 1])], placements: [{ name: 'Left', at: v(0, 60, 0) }, { name: 'Right', at: v(0, 70, 0) }] }] }).doc;
    const by = new Map(base.boards.map((b) => [b.name, b.id] as const));
    let doc = base;
    const set = (n: string, extra: Partial<Board>) => { doc = withFeatures(doc, by.get(n)!, extra); };
    set('Plain', { profiles: [PROFILE], holes: [HOLE] });
    set('Arched', { curves: [ARCH], profiles: [PROFILE] });
    set('Odd', { curves: [CARRIED_ARCH] });
    set('TwoSide', { profiles: [TWO_SIDE] });
    set('EdgedArch', { curves: [ARCH], bands: band });
    set('Edged', { bands: band });
    doc = { ...doc, definitions: doc.definitions.map((d) => ({ ...d, boards: d.boards.map((b) => ({ ...b, curves: [CARRIED_ARCH], bands: band }) as StoredBoard) })) };
    const out = carriedFeatures(doc);
    expect([...out.curves].sort()).toEqual(['Left › Front', 'Odd', 'Right › Front']);
    expect([...out.profiles].sort()).toEqual(['Arched', 'EdgedArch', 'Left › Front', 'Odd', 'Right › Front', 'TwoSide']);
    expect([...out.bands].sort()).toEqual(['EdgedArch', 'Left › Front', 'Right › Front']);
    expect([NONE_CARRIED.curves.size, NONE_CARRIED.profiles.size, NONE_CARRIED.bands.size]).toEqual([0, 0, 0]);
  });
});

describe('featureTurned', () => {
  const flat = (size: [number, number, number], extra?: Partial<Board>) => {
    const base = designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], size)] }).doc;
    return flatDocument(extra ? withFeatures(base, base.boards[0]!.id, extra) : base);
  };
  const orig = flat([20, 4, 1], { holes: [HOLE], profiles: [TWO_SIDE], bands: FEATURES.bands });
  const holed = flat([20, 4, 1], { holes: [HOLE] });

  it('sends back a featured side returned lying flat, in the exact words', () => {
    const out = featureTurned(flat([20, 1, 4]), orig);
    expect(out).toEqual([{ kind: 'feature-turned', parts: ['Side'],
      message: 'Side carries an edge profile Sloyd keeps on the part; keep it the same way round, 1in along z.',
      shown: 'Side was turned onto another face; its edge profile is now on the wrong faces.' }]);
  });
  it('a bands-only part turned onto another face is not a feature-turned fault: its bands are authored, not carried (AI-bands spec §4.1)', () => {
    const bandsOnly = flat([20, 4, 1], { bands: FEATURES.bands });
    expect(featureTurned(flat([20, 1, 4]), bandsOnly)).toEqual([]);
    // …but the same part with a curve is, and its words do not name the plain edging; a curved banded part names both.
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { curves: [CARRIED_ARCH], bands: FEATURES.bands }))[0]!.shown)
      .toBe('Side was turned onto another face; its curve and edging are now on the wrong faces.');
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { profiles: [TWO_SIDE], bands: FEATURES.bands }))[0]!.shown)
      .toBe('Side was turned onto another face; its edge profile is now on the wrong faces.');
  });
  it('the person-facing words agree in number: one curve or one profile is singular, a count above one plural', () => {
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { curves: [CARRIED_ARCH] }))[0]!.shown).toBe('Side was turned onto another face; its curve is now on the wrong faces.');
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { profiles: [TWO_SIDE] }))[0]!.shown).toBe('Side was turned onto another face; its edge profile is now on the wrong faces.');
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { curves: [CARRIED_ARCH, { ...CARRIED_ARCH, id: 'c2' }] }))[0]!.shown).toBe('Side was turned onto another face; its curves are now on the wrong faces.');
  });
  it('a part whose profiles are all one-side runs or loops is not judged (authored, AI-profiles spec R6.3: keptFrame re-orients it); a two-side run still is', () => {
    const LOOP: ProfileCut = { ...PROFILE, id: 'pl', run: { loop: true } };
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { profiles: [PROFILE, LOOP], bands: FEATURES.bands }))).toEqual([]);
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { profiles: [PROFILE, TWO_SIDE] }))[0]!.shown)
      .toBe('Side was turned onto another face; its edge profiles are now on the wrong faces.');
  });
  it('a tied original: only a turn that leaves every smallest axis is a fault (spec §4)', () => {
    const leg = flat([30, 1.5, 1.5], { holes: [HOLE], curves: [CARRIED_ARCH] });
    // thickened along the thickness axis only (z), then only along the width axis (y): a smallest axis remains
    expect(featureTurned(flat([30, 1.5, 2]), leg)).toEqual([]);
    expect(featureTurned(flat([30, 2, 1.5]), leg)).toEqual([]);
    // both thickened: the feature faces are no longer on a thin axis at all
    expect(featureTurned(flat([30, 2, 2]), leg)).toEqual([]);
    // turned so its smallest extent moved to the length axis
    expect(featureTurned(flat([1, 30, 30]), leg)).toHaveLength(1);
  });
  it('R15 (M3 F1; fixture blind spot 3): an original whose thickness is NOT its smallest extent is not judged, however it comes back', () => {
    // A stick thicker than it is wide: 20 long, 0.5 wide, 2 thick. Its smallest extent is its width, not its thickness.
    const base = designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 1])] }).doc;
    const stick = flatDocument(withFeatures(base, base.boards[0]!.id, { width: 0.5, thickness: 2, curves: [CARRIED_ARCH] }));
    const e = boardExtents(stick.boards[0]!);
    expect(axisDimensions(stick.boards[0]!).indexOf('thickness')).not.toBe(e.indexOf(Math.min(...e)));
    // Returned with its smallest extent on each world axis in turn: never a feature-turned fault.
    for (const size of [[1, 20, 4], [20, 1, 4], [20, 4, 1]] as [number, number, number][]) expect(featureTurned(flat(size), stick)).toEqual([]);
  });
  it('a flat 20 x 1 x 6 board returned on edge still faults', () => {
    expect(featureTurned(flat([20, 1, 6]), flat([20, 6, 1], { holes: [HOLE], curves: [CARRIED_ARCH] }))).toHaveLength(1);
  });
  it('a holes-only part is not judged; holes plus a curve still is, naming only the curve', () => {
    expect(featureTurned(flat([20, 1, 4]), holed)).toEqual([]);
    // An AUTHORED curve is not carried (AI-curves spec §5.1): the turn is a re-orient, not a fault, and a carried band beside
    // it is named alone.
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { holes: [HOLE], curves: [ARCH] }))).toEqual([]);
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { curves: [ARCH], bands: FEATURES.bands }))[0]!.shown)
      .toBe('Side was turned onto another face; its edging is now on the wrong faces.');
    const out = featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { holes: [HOLE], curves: [CARRIED_ARCH] }));
    expect(out).toHaveLength(1);
    expect(out[0]!.message).toContain('Side carries a curve Sloyd');
    expect(out[0]!.shown).toBe('Side was turned onto another face; its curve is now on the wrong faces.');
  });
  it('counts curves and profiles by how many the part has', () => {
    const two = flat([20, 4, 1], { curves: [CARRIED_ARCH, { ...CARRIED_ARCH, id: 'c2' }], profiles: [PROFILE, { ...PROFILE, id: 'p2' }] });
    expect(featureTurned(flat([20, 1, 4]), two)[0]!.message).toContain('Side carries curves, edge profiles Sloyd');
    const one = flat([20, 4, 1], { curves: [CARRIED_ARCH] });
    expect(featureTurned(flat([20, 1, 4]), one)[0]!.message).toContain('Side carries a curve Sloyd');
  });
  it('is silent for the same box on an unfeatured part, a hardware-only part, and an unturned result', () => {
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1]))).toEqual([]);
    expect(featureTurned(flat([20, 1, 4]), flat([20, 4, 1], { hardware: [{ type: 'hw-1', count: 1 }] }))).toEqual([]);
    expect(featureTurned(flat([22, 5, 1]), orig)).toEqual([]);
    expect(featureTurned(flat([20, 4, 1]), orig)).toEqual([]);
  });
  it('a refined box tied on the thickness axis is not a turn (the tie rule)', () => {
    expect(featureTurned(flat([20, 1, 1]), orig)).toEqual([]);
    expect(featureTurned(flat([4, 4, 4]), orig)).toEqual([]);
  });
  it('an original whose thickness is not its smallest extent is not judged', () => {
    const odd = flat([20, 1, 4], { holes: [HOLE] });
    const k = ['length', 'width', 'thickness'].indexOf('thickness');
    expect(k).toBe(2);
    // thickness axis carries the larger extent here: build it by a turn the converter does not make
    const turned = { ...odd, boards: odd.boards.map((b) => ({ ...b, length: 20, width: 1, thickness: 4 })) } as typeof odd;
    expect(featureTurned(flat([20, 4, 1]), turned)).toEqual([]);
  });
  it('ignores a refined part with no original of that name', () => {
    expect(featureTurned(flat([20, 1, 4]), { ...orig, boards: orig.boards.map((b) => ({ ...b, name: 'Other' })) })).toEqual([]);
  });
});


describe('featureTurned message floats', () => {
  it('rounds a computed extent to three places, as designCheck does', () => {
    const base = designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 4, 0.1 + 0.2])] }).doc;
    const orig = flatDocument(withFeatures(base, base.boards[0]!.id, { holes: [HOLE], curves: [CARRIED_ARCH], thickness: 0.1 + 0.2 }));
    const back = flatDocument(designToDocument({ name: 'G', parts: [part('Side', [0, 0, 0], [20, 0.1 + 0.2, 4])] }).doc);
    const out = featureTurned(back, orig);
    expect(out[0]!.message).toContain('keep it the same way round, 0.3in along z.');
  });
});
