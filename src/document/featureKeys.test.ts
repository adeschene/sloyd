import { describe, expect, it } from 'vitest';
import { archCurve, bowCurve, chamferCut, createBoard, defaultBevel, defaultHingeCup, defaultHole, defaultShelfPinRow, miterCut, taperCut } from './document';
import { cornerCurve, defaultCorners } from './curves';
import { mirrorPart } from './frames';
import { formatLength, IMPERIAL } from '../units/length';
import { canonicalRun, profileCurve, profileFromFields } from './profiles';
import { ARCH } from './curveFixtures';
import { apronArch, frontAndEnds, frontOnly, loop, plainLoop, stopOnArch, stopOnCorner, topCorners, twoSide, twoSideSharp } from './sweepFixtures';
import { FAULT_SUFFIX, featureTag, partFeatures } from './featureKeys';
import type { BandType, Board } from './types';
import { BUILT_IN_BAND, BUILT_IN_BAND_ID } from './banding';
import { squareStoolLegs } from './stoolFixture';
import { boxJointedDrawer, dovetailedDrawer, tenonedLeg } from './jointCalloutFixtures';
import { worldParts } from './tree';
import { toWorld } from './snapPoints';
import { dovetailsOf } from './dovetailModel';
import { dovetailFaults } from './dovetails';
import { fingerSets } from './boxJoints';
import { tenonFaults } from './roundTenons';
import { mortiseFaults } from './mortises';
import type { SloydDocument } from './types';
import { createDocument } from './document';
import { FRAME, frameParts } from './splineFixtures';
import { applySplines, splinePlan } from './splines';
import { miterSlotFaults } from './miterSlotFaults';
import { biscuitSpec } from './biscuitModel';
import { slotFace } from './miterSlots';
import { faceSlotFace } from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import type { BiscuitSlot } from './types';

const MM = { display: 'metric-mm' as const, precision: 16 };
const side = createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75 });
const texts = (b: Board, u = IMPERIAL) => partFeatures(b, u).map((f) => f.text);

describe('partFeatures: key lines (spec §3)', () => {
  it('a hole row, imperial and metric (ruling P1)', () => {
    const b = { ...side, holes: [{ id: 'r', ...defaultShelfPinRow(side)! }] };
    expect(texts(b)).toEqual(['Row of 21 holes, 1/4" dia × 3/8" deep, every 1-17/64" (32 mm)']);
    expect(texts(b, MM)).toEqual(['Row of 21 holes, 6.4 mm dia × 10 mm deep, every 32 mm']);
  });
  it('a single hole and a hinge cup keep the mm aside; a through hole', () => {
    expect(texts({ ...side, holes: [{ id: 'h', ...defaultHingeCup(side) }] })).toEqual(['Hole 1-3/8" (35 mm) dia × 1/2" deep']);
    expect(texts({ ...side, holes: [{ id: 'o', ...defaultHole(side), depth: 'through' }] })).toEqual(['Hole 1/4" dia × through']);
  });
  it('miter, bevel, chamfer (equal and unequal legs), taper (runs out, and does not)', () => {
    const rail = createBoard({ id: 'r', length: 20, width: 3, thickness: 0.75 });
    const cuts = [
      { id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, rail) },
      { id: 'v', ...defaultBevel(rail) },
      { id: 't', ...taperCut({ face: 'width', from: 'min', end: 'min', start: 18, amount: 0.5 }) },
      { id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.25, legAlong: 0.25 }, rail) },
      { id: 'u', ...chamferCut({ face: 'width', from: 'min', along: 'thickness', alongFrom: 'max', legFace: 0.25, legAlong: 0.5 }, rail) },
    ];
    expect(texts({ ...rail, angleCuts: cuts })).toEqual(['Miter 45.0°', 'Bevel 15.0°', 'Taper 1/2" over 18"', 'Chamfer 1/4"', 'Chamfer 1/4" × 1/2"']);
    const both = { id: 'b', kind: 'taper' as const, face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, points: [[0, 0.25], [20, 0.5]] as [[number, number], [number, number]] };
    expect(texts({ ...rail, angleCuts: [both] })).toEqual(['Taper 1/4" to 1/2"']);
  });
  it('a compound miter keys both angles, so it never shares a plain miter\'s letter (square-set legs §4)', () => {
    const fr = squareStoolLegs()[0]!;
    expect(texts(fr)).toEqual(['Compound miter 12.0° × 8.0°', 'Compound miter 12.0° × 8.0°']);
    const plain = { ...fr, angleCuts: fr.angleCuts.map(({ across: _a, ...c }) => c) };
    expect(texts(plain)).toEqual(['Miter 12.0°', 'Miter 12.0°']);
  });
  it('arch, half-round notch, bow, one corner, four corners collapsed (one feature, four tags)', () => {
    const apron = createBoard({ id: 'a', length: 30, width: 5, thickness: 0.75 });
    expect(texts({ ...apron, curves: [ARCH] })).toEqual(['Arch, 24" span, 1-1/2" rise (radius 48-3/4")']);
    const notch = { id: 'n', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 14, span: 2, rise: 1 }) };
    expect(texts({ ...apron, curves: [notch] })).toEqual(['Half-round notch, 2" wide']);
    const rail = createBoard({ id: 'r', length: 18, width: 3, thickness: 0.75 });
    const bow = { id: 'w', ...bowCurve({ through: 'width', along: 'length', side: 'min', span: 18, rise: 0.5 }) };
    expect(texts({ ...rail, curves: [bow] })).toEqual(['Bow 1/2" over 18" (radius 81-1/4")']);
    const top = createBoard({ id: 'p', length: 36, width: 20, thickness: 0.75 });
    const four = defaultCorners(top).map((c, i) => ({ id: `k${i}`, ...c }));
    const fs = partFeatures({ ...top, curves: four }, IMPERIAL);
    expect(fs).toHaveLength(1);
    expect(fs[0]!.text).toMatch(/^Four rounded corners, \S+ radius$/);
    expect(fs[0]!.tags).toEqual(four.map((c) => featureTag('p', 'curve', c.id)));
    expect(texts({ ...top, curves: [four[0]!] })[0]).toMatch(/^Rounded corner, \S+ radius$/);
  });
  it('no position words, no through words (R1)', () => {
    const b = { ...side, holes: [{ id: 'r', ...defaultShelfPinRow(side)! }], curves: [] };
    for (const t of texts(b)) expect(t).not.toMatch(/ from | in from | side|face|cut through/);
  });
  it('a faulted hole and an overrunning angle cut end with the suffix', () => {
    const off = { ...side, holes: [{ id: 'o', ...defaultHole(side), inset: 50 }] };
    expect(texts(off)[0]!.endsWith(FAULT_SUFFIX)).toBe(true);
    const short = createBoard({ id: 'q', length: 2, width: 3, thickness: 0.75 });
    const deep = { id: 'm', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'width' as const, alongFrom: 'min' as const, points: [[0, 0], [3, 3]] as [[number, number], [number, number]] };
    expect(texts({ ...short, angleCuts: [deep] })[0]!.endsWith(FAULT_SUFFIX)).toBe(true);
  });
});

describe('partFeatures: identity and true views', () => {
  it('keys and tags are featureTag of the drawn part', () => {
    const b = { ...side, holes: [{ id: 'r', ...defaultShelfPinRow(side)! }] };
    const [f] = partFeatures(b, IMPERIAL);
    expect(f!.key).toBe('s:hole:r');
    expect(f!.tags).toEqual(['s:hole:r']);
    expect(f!.part).toBe('s');
  });
  it('a hole in the thickness face of a flat part shows true looking down world Y', () => {
    const [f] = partFeatures({ ...side, holes: [{ id: 'r', ...defaultShelfPinRow(side)! }] }, IMPERIAL);
    expect(f!.trueAxis!.map((x) => Math.abs(Math.round(x)))).toEqual([0, 1, 0]);
    expect(f!.trueNormal).toBeNull();
  });
  it('a tilted row is true in no orthographic view: trueAxis null (angled holes spec §8)', () => {
    const row = { id: 'r', ...defaultShelfPinRow(side)!, tiltAlong: 0.25 };
    const [f] = partFeatures({ ...side, holes: [row] }, IMPERIAL);
    expect(f!.trueAxis).toBeNull();
    expect(f!.trueNormal).toBeNull();
    const [g] = partFeatures({ ...side, holes: [{ ...row, tiltAlong: undefined, tiltAcross: -0.25 }] }, IMPERIAL);
    expect(g!.trueAxis).toBeNull();
  });
  it('a mirrored copy has the same true directions up to sign (Review Focus 1)', () => {
    const b = { ...side, holes: [{ id: 'r', ...defaultShelfPinRow(side)! }], angleCuts: [{ id: 't', ...taperCut({ face: 'width', from: 'min', end: 'min', start: 18, amount: 0.5 }) }] };
    const a = partFeatures(b, IMPERIAL);
    const m = partFeatures(mirrorPart(b), IMPERIAL);
    const abs = (v: number[] | null) => v && v.map((x) => Math.abs(x).toFixed(9));
    expect(m.map((f) => [abs(f.trueAxis), abs(f.trueNormal), f.text])).toEqual(a.map((f) => [abs(f.trueAxis), abs(f.trueNormal), f.text]));
  });
  it('an angle cut that removes nothing is not a feature (final review #2: the cut list ignores it too)', () => {
    const rail = createBoard({ id: 'r', length: 20, width: 3, thickness: 0.75 });
    const none = { id: 'z', kind: 'taper' as const, face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, points: [[0, 0], [20, 0]] as [[number, number], [number, number]] };
    expect(partFeatures({ ...rail, angleCuts: [none] }, IMPERIAL)).toEqual([]);
  });
  it('a featureless part has no features', () => {
    expect(partFeatures(side, IMPERIAL)).toEqual([]);
  });
});

it('profile key lines are short words (edge profiles spec §4)', () => {
  const top = createBoard({ id: 't', length: 36, width: 20, thickness: 0.75 });
  const p = (id: string, through: 'length' | 'width', uFrom: 'min' | 'max') =>
    ({ id, ...profileCurve({ through, uFrom, vFrom: 'max', facing: 'v', kind: 'ogee', size: 0.5 }) });
  const one = partFeatures({ ...top, curves: [p('a', 'length', 'max')] }, IMPERIAL).find((f) => f.tags[0]!.includes('curve'))!;
  expect(one.text).toBe('Roman ogee 1/2"');
  const four = partFeatures({ ...top, curves: [p('a', 'length', 'min'), p('b', 'length', 'max'), p('c', 'width', 'min'), p('d', 'width', 'max')] }, IMPERIAL);
  expect(four.filter((f) => f.tags[0]!.includes('curve')).map((f) => f.text)).toEqual(['Roman ogee 1/2" (4×)']);
});

it('a filleted profile keys apart from a plain one (final review F2): the fillet words are in the key line', () => {
  const top = createBoard({ id: 't', length: 36, width: 20, thickness: 0.75 });
  const p = (id: string, through: 'length' | 'width', uFrom: 'min' | 'max', fillet: number) =>
    ({ id, ...profileCurve({ through, uFrom, vFrom: 'max', facing: 'v', kind: 'roundover', size: 0.25, fillet }) });
  const curveTexts = (b: Board) => partFeatures(b, IMPERIAL).filter((f) => f.tags[0]!.includes('curve')).map((f) => f.text);
  const plain = curveTexts({ ...top, curves: [p('a', 'length', 'max', 0)] });
  const filleted = curveTexts({ ...top, curves: [p('a', 'length', 'max', 0.0625)] });
  expect(plain).toEqual(['Roundover 1/4"']);
  // The bench line's own words (`filletWords`, curveText.ts): planKeys letters by identical key line, so these two differ.
  expect(filleted).toEqual(['Roundover 1/4", with a 1/16" fillet']);
  // Both on one part: two lines, two letters.
  expect(curveTexts({ ...top, curves: [p('a', 'length', 'max', 0), p('b', 'length', 'min', 0.0625)] }))
    .toEqual(['Roundover 1/4"', 'Roundover 1/4", with a 1/16" fillet']);
  // The four-edge collapse still reads (4×), after the fillet words.
  const four = (['length', 'width'] as const).flatMap((t) => (['min', 'max'] as const).map((u) => p(`${t}${u}`, t, u, 0.0625)));
  expect(curveTexts({ ...top, curves: four })).toEqual(['Roundover 1/4", with a 1/16" fillet (4×)']);
});

it('a stopped profile keys `, stopped`; a full one on another edge keeps its words, so the two take two letters (profile runs a2, P15)', () => {
  const B = { length: 30, width: 10, thickness: 0.75 };
  const side = { across: 'width', from: 'max' } as const;
  const base = profileFromFields({ through: 'length', uFrom: 'max', vFrom: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'v' });
  const full = profileFromFields({ through: 'length', uFrom: 'min', vFrom: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'v' });
  const run = canonicalRun(B, base.face, { start: { side, from: 'min', at: 3 }, end: { side, from: 'min', at: 27 } });
  const b = createBoard({ id: 'b', ...B, profiles: [{ id: 's', ...base, run }, { id: 'f', ...full }] });
  const curves = partFeatures(b, IMPERIAL).filter((f) => f.tags[0]!.includes('curve'));
  // planKeys letters by identical key line: two different lines are two letters.
  expect(curves.map((f) => f.text)).toEqual(['Roundover 1/4", stopped', 'Roundover 1/4"']);
  // A stored profile's fault keys with the suffix, as its bench line carries the check (P12).
  const stacked = createBoard({ id: 'b', ...B, profiles: [{ id: 'f', ...full }, { id: 'g', ...full }] });
  expect(partFeatures(stacked, IMPERIAL).map((f) => f.text)).toEqual([`Roundover 1/4"${FAULT_SUFFIX}`, `Roundover 1/4"${FAULT_SUFFIX}`]);
});

describe('swept profiles (profile runs b1, Q7)', () => {
  const sweptKeys = (b: Board) => partFeatures(b, IMPERIAL).filter((f) => f.tags.some((t) => t.endsWith(':curve:p1') || t.endsWith(':curve:w1')));
  it('a loop keys `, all round`; an End to end run round the corners keys `, round the corners`; one following an arch keys as a straight one', () => {
    expect(sweptKeys(topCorners(2)).map((f) => f.text)).toEqual(['Roundover 1/4", all round']);
    expect(sweptKeys(frontOnly).map((f) => f.text)).toEqual(['Roundover 1/4", round the corners']);
    expect(sweptKeys(apronArch).map((f) => f.text)).toEqual(['Roundover 1/4"']);
    // The fillet words sit before the clause (`<profileName><fillet>, all round`).
    expect(sweptKeys(topCorners(2, { ...loop('p1', 0.375, 'cove'), fillet: 0.0625 })).map((f) => f.text)).toEqual(['Cove 3/8", with a 1/16" fillet, all round']);
  });
  it('the corners keep their own key; the swept profile is tagged by its own id', () => {
    const fs = partFeatures({ ...topCorners(2), id: 't' }, IMPERIAL);
    expect(fs.map((f) => f.text)).toEqual(['Four rounded corners, 2" radius', 'Roundover 1/4", all round']);
    expect(fs[1]!.tags).toEqual([featureTag('t', 'curve', 'p1')]);
    expect(fs[1]!.key).toBe(featureTag('t', 'curve', 'p1'));
  });
  it('a faulted swept profile keys with the suffix', () => {
    expect(sweptKeys(topCorners(0.125)).map((f) => f.text)).toEqual([`Roundover 1/4", all round${FAULT_SUFFIX}`]);
  });
  it('a swept-only part does not throw, and its true axis is the thickness axis', () => {
    const fs = partFeatures(plainLoop, IMPERIAL);
    expect(fs.map((f) => f.text)).toEqual(['Roundover 1/4", all round']);
    expect(fs[0]!.trueAxis).toEqual([0, 1, 0]);   // a flat part: its thickness runs up world Y
    expect(fs[0]!.trueNormal).toBeNull();
  });
});

describe('swept profile keys, fix round 1', () => {
  it('keys carry no facing; one corner arc keys `, round the corner`', () => {
    for (const facing of ['face', 'edge'] as const) {
      const b = topCorners(2, { ...loop('p1', 0.5, 'ogee'), facing });
      expect(partFeatures(b, IMPERIAL).map((f) => f.text).at(-1)).toBe('Roman ogee 1/2", all round');
    }
    const one = createBoard({ length: 36, width: 20, thickness: 0.75,
      curves: [{ id: 'k', ...cornerCurve({ through: 'thickness', uFrom: 'max', vFrom: 'min', radius: 2 }) }],
      profiles: [{ id: 'p1', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: { side: { across: 'width', from: 'min' }, through: 'min' }, end: { side: { across: 'width', from: 'min' }, through: 'max' } } }] });
    expect(partFeatures(one, IMPERIAL).map((f) => f.text)).toEqual(['Rounded corner, 2" radius', 'Roundover 1/4", round the corner']);
  });
});

it('a stopped run on a turned path or across two sides keys `, stopped` with no run words (profile runs b2, Q22)', () => {
  const curveKeys = (b: Board) => partFeatures(b, IMPERIAL).filter((f) => f.tags[0]!.includes('curve')).map((f) => f.text);
  const lastKey = (b: Board) => { const t = curveKeys(b); expect(t).toHaveLength((b.curves.length === 4 ? 1 : b.curves.length) + 1); return t.slice(-1); };
  expect(lastKey(stopOnCorner())).toEqual(['Roundover 1/4", stopped']);
  expect(lastKey(stopOnArch)).toEqual(['Roundover 1/4", stopped']);
  expect(lastKey(frontAndEnds())).toEqual(['Roundover 1/4", stopped']);
  expect(lastKey(twoSideSharp)).toEqual(['Roundover 1/4", stopped']);
  expect(lastKey(stopOnCorner('cove', 0.375))).toEqual(['Cove 3/8", stopped']);
  expect(lastKey({ ...twoSideSharp, profiles: [{ ...twoSide('t', { across: 'width', from: 'min' }, 20, { across: 'length', from: 'max' }, 5, 0.375, 'cove'), fillet: 1 / 16 }] })).toEqual(['Cove 3/8", with a 1/16" fillet, stopped']);
});

describe('partFeatures: band keys (edge banding chunk 2, Q6)', () => {
  const maple: BandType = { id: 'maple', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  const types: BandType[] = [BUILT_IN_BAND, maple];
  const W0 = { across: 'width' as const, from: 'min' as const };
  const W1 = { across: 'width' as const, from: 'max' as const };
  const L0 = { across: 'length' as const, from: 'min' as const };
  const L1 = { across: 'length' as const, from: 'max' as const };
  const panel = (bands: Board['bands'], over: Partial<Board> = {}): Board =>
    ({ ...createBoard({ id: 'p', length: 36, width: 20, thickness: 0.75 }), bands, cornerRule: 'long', hardware: [], ...over });
  it('one key per band type: its name, its thickness, its sides in canonical order', () => {
    expect(partFeatures(panel([{ side: W0, type: 'maple' }, { side: W1, type: 'maple' }]), IMPERIAL, types).map((f) => f.text))
      .toEqual(['Maple edging 1/4": width min side, width max side']);
    const tape = partFeatures(panel([{ side: L0, type: BUILT_IN_BAND_ID }]), IMPERIAL, types);
    expect(tape.map((f) => f.text)).toEqual(['Iron-on veneer: length min end']);
    expect(tape[0]!.tags).toEqual([featureTag('p', 'band', BUILT_IN_BAND_ID)]);
    expect(tape[0]!.key).toBe('p:band:band-iron-on');
    expect(tape[0]!.trueAxis).toEqual([0, 1, 0]);   // flat: seen true looking down the thickness
    expect(tape[0]!.trueNormal).toBeNull();
  });
  it('two types on one part: two features, in canonical order of first use; metric thickness', () => {
    const b = panel([{ side: W1, type: 'maple' }, { side: L0, type: BUILT_IN_BAND_ID }, { side: L1, type: 'maple' }]);
    expect(partFeatures(b, IMPERIAL, types).map((f) => f.text)).toEqual(['Maple edging 1/4": width max side, length max end', 'Iron-on veneer: length min end']);
    expect(partFeatures(b, MM, types).map((f) => f.text)[0]).toBe('Maple edging 6 mm: width max side, length max end');
  });
  it('a name already carrying its thickness as a bounded token does not repeat it (final review 1)', () => {
    const key = (t: BandType, u = IMPERIAL) => partFeatures(panel([{ side: W0, type: t.id }]), u, [BUILT_IN_BAND, t]).map((f) => f.text);
    expect(key({ ...maple, name: 'Maple edging 1/4"' })).toEqual(['Maple edging 1/4": width min side']);
    expect(key({ ...maple, name: '1/4" maple' })).toEqual(['1/4" maple: width min side']);
    expect(key({ ...maple, name: 'Maple 1/4" edging' })).toEqual(['Maple 1/4" edging: width min side']);
    // Not a bounded token: `1/4"` inside `1-1/4"`, `6 mm` inside `16 mm`.
    expect(key({ ...maple, name: 'Edging 1-1/4"' })).toEqual(['Edging 1-1/4" 1/4": width min side']);
    expect(key({ ...maple, name: 'Maple 16 mm', thickness: 6 / 25.4 }, MM)).toEqual(['Maple 16 mm 6 mm: width min side']);
    expect(key({ ...maple, name: 'Maple 6 mm', thickness: 6 / 25.4 }, MM)).toEqual(['Maple 6 mm: width min side']);
    expect(key(maple)).toEqual(['Maple edging 1/4": width min side']);
  });
  it('tape on an arched side is keyed through the arch\'s chords too', () => {
    const arch = { id: 'c9', ...archCurve({ through: 'thickness', along: 'length', side: 'max', from: 'min', start: 6, span: 24, rise: 2 }) };
    const b = panel([{ side: W1, type: BUILT_IN_BAND_ID }], { curves: [arch] });
    const band = partFeatures(b, IMPERIAL, types).find((f) => f.key === 'p:band:band-iron-on')!;
    expect(band.text).toBe('Iron-on veneer: width max side');
    expect(band.tags).toEqual(['p:band:band-iron-on', 'p:curve:c9']);
    // A straight side lists only its band tag.
    expect(partFeatures(panel([{ side: W0, type: BUILT_IN_BAND_ID }], { curves: [arch] }), IMPERIAL, types)
      .find((f) => f.key === 'p:band:band-iron-on')!.tags).toEqual(['p:band:band-iron-on']);
  });
  it('a faulted band\'s key ends with the fault suffix', () => {
    const thick: BandType = { ...maple, id: 'thick', name: 'Thick', thickness: 18 };
    const b = panel([{ side: L0, type: 'thick' }, { side: L1, type: 'thick' }, { side: W0, type: BUILT_IN_BAND_ID }]);
    expect(partFeatures(b, IMPERIAL, [...types, thick]).map((f) => f.text))
      .toEqual(['Iron-on veneer: width min side', 'Thick 18": length min end, length max end — check the cut list']);
    expect(FAULT_SUFFIX).toBe(' — check the cut list');
  });
  it('without band types: what it returned before (no band feature)', () => {
    const holed = { ...side, holes: [{ id: 'h', ...defaultHole(side) }] };
    const b = { ...holed, bands: [{ side: W0, type: 'maple' }], cornerRule: 'long' as const, hardware: [] };
    expect(partFeatures(b, IMPERIAL)).toEqual(partFeatures(holed, IMPERIAL));
    expect(partFeatures(b, IMPERIAL, [])).toEqual(partFeatures(holed, IMPERIAL));
    expect(partFeatures(holed, IMPERIAL, types)).toEqual(partFeatures(holed, IMPERIAL));
  });
});

describe('a round tenon is keyed as a tenon, never as curves (joint callouts spec §3, superseding round tenons spec §8)', () => {
  const tenon = { id: 't', end: 'max' as const, diameter: 1, length: 3 };
  const leg = createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, tenons: [tenon] });
  it('its view curves are no curve feature: the tenon\'s own key is the only one', () => {
    expect(partFeatures(leg, IMPERIAL).map((f) => f.key)).toEqual(['L:tenon:t']);
  });
  it('a real curve on the tenoned part keeps its key', () => {
    // A corner round at the length max / width max corner of the far (min-end) tenon's part: outside the tenon's zone.
    const b = { ...leg, tenons: [{ ...tenon, end: 'min' as const }], curves: [{ id: 'k', ...cornerCurve({ through: 'thickness', uFrom: 'max', vFrom: 'max', radius: 0.5 }) }] };
    expect(partFeatures(b, IMPERIAL).map((f) => f.key)).toEqual(['L:curve:k', 'L:tenon:t']);
  });
});

describe('joint key lines (joint callouts spec §3, §4, §6)', () => {
  const joint = (b: Board, kind: string, u = IMPERIAL) => partFeatures(b, u).filter((f) => f.key.includes(`:${kind}:`));
  const jointTexts = (b: Board, kind: string, u = IMPERIAL) => joint(b, kind, u).map((f) => f.text);
  const partsOf = (doc: SloydDocument) => worldParts(doc);
  /** The unit world direction of a part-local axis, by hand off `toWorld` (no featureKeys helper). */
  const worldAxis = (b: Board, dim: 'length' | 'width' | 'thickness') => {
    const o = toWorld(b, { length: 0, width: 0, thickness: 0 });
    const p = toWorld(b, { length: dim === 'length' ? 1 : 0, width: dim === 'width' ? 1 : 0, thickness: dim === 'thickness' ? 1 : 0 });
    return [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  };
  const expectAxis = (got: readonly number[] | null, want: number[]) => {
    expect(got).not.toBeNull();
    for (let i = 0; i < 3; i += 1) expect(got![i]).toBeCloseTo(want[i]!, 12);
  };
  const ROLE_OR_PLACE = /\b(end|edge|shoulder|from|tails on|pins on|finger at|notch|this part)\b/;

  it('round tenon key lines', () => {
    expect(jointTexts(tenonedLeg(), 'tenon')).toEqual(['Round tenon 1" dia × 3" long']);
    expect(jointTexts(tenonedLeg(), 'tenon', MM)).toEqual(['Round tenon 25.4 mm dia × 76 mm long']);
  });

  it('a faulted tenon keys with the suffix', () => {
    const leg = tenonedLeg({ diameter: 3 });
    expect(tenonFaults(leg, leg.tenons![0]!).length).toBeGreaterThan(0);
    expect(jointTexts(leg, 'tenon')).toEqual([`Round tenon 3" dia × 3" long${FAULT_SUFFIX}`]);
  });

  it('dovetail key lines; a corner\'s two parts print one string', () => {
    const texts = (doc: SloydDocument, u = IMPERIAL) => partsOf(doc).flatMap((b) => jointTexts(b, 'dovetail', u));
    const through = texts(dovetailedDrawer());
    expect(through.length).toBe(8);
    expect(new Set(through)).toEqual(new Set(['Through dovetails, 3 tails, 1:8']));
    const half = dovetailedDrawer({ joint: 'half-blind', lap: 0.25 });
    expect(new Set(texts(half))).toEqual(new Set(['Half-blind dovetails, 3 tails, 1:8, 1/4" lap']));
    expect(new Set(texts(half, MM))).toEqual(new Set(['Half-blind dovetails, 3 tails, 1:8, 6 mm lap']));
    expect(new Set(texts(dovetailedDrawer({ count: 1 })))).toEqual(new Set(['Through dovetails, 1 tail, 1:8']));
  });

  it('a lipped corner\'s two parts print one head: lipped fronts spec §5 (Global Constraints, verbatim)', () => {
    const texts = (doc: SloydDocument, u = IMPERIAL) => partsOf(doc).flatMap((b) => jointTexts(b, 'dovetail', u));
    const lipped = dovetailedDrawer({ joint: 'lipped', lap: 0.25, lip: 0.25 });
    expect(new Set(texts(lipped))).toEqual(new Set(['Lipped half-blind dovetails, 3 tails, 1:8, 1/4" lap, 1/4" lip']));
    expect(new Set(texts(lipped, MM))).toEqual(new Set(['Lipped half-blind dovetails, 3 tails, 1:8, 6 mm lap, 6 mm lip']));
  });

  it('a faulted dovetail keys with the suffix', () => {
    const f = partsOf(dovetailedDrawer()).find((b) => b.id === 'f')!;
    const ds = dovetailsOf(f);
    const bad = { ...f, dovetails: [{ ...ds[0]!, count: 100 }, ...ds.slice(1)] };
    expect(dovetailFaults(bad, bad.dovetails[0]!).length).toBeGreaterThan(0);
    expect(jointTexts(bad, 'dovetail')[0]).toBe(`Through dovetails, 100 tails, 1:8${FAULT_SUFFIX}`);
  });

  it('box joint key lines', () => {
    const texts = (doc: SloydDocument) => partsOf(doc).flatMap((b) => jointTexts(b, 'box'));
    const even = texts(boxJointedDrawer(4));
    expect(even.length).toBe(8);
    // fingerLayout(4, 0.5): 8 fingers of 1/2", no odd one (checked against the layout, 2026-10-31).
    expect(new Set(even)).toEqual(new Set(['Box joint, 8 fingers 1/2" wide']));
    // fingerLayout(4.25, 0.5): 9 fingers, one odd 1/4".
    expect(new Set(texts(boxJointedDrawer(4.25)))).toEqual(new Set(['Box joint, 9 fingers 1/2" wide (one odd finger 1/4")']));
  });

  it('joint keys: identities, order, true directions', () => {
    const [t] = joint(tenonedLeg(), 'tenon');
    expect(t!.key).toBe('L:tenon:t');
    expect(t!.tags).toEqual(['L:tenon:t']);
    expect(t!.trueAxis).toBeNull();
    expectAxis(t!.trueNormal, [0, 1, 0]);
    const f = partsOf(boxJointedDrawer()).find((b) => b.id === 'f')!;
    const boxes = joint(f, 'box');
    expect(boxes.map((x) => x.key)).toEqual(fingerSets(f).map((s) => `f:box:${s.dim}-${s.end}`));
    for (const x of boxes) { expectAxis(x.trueAxis, worldAxis(f, 'thickness')); expect(x.trueNormal).toBeNull(); }
    const roles = new Set<string>();
    for (const b of partsOf(dovetailedDrawer())) {
      const ds = dovetailsOf(b);
      const fs = joint(b, 'dovetail');
      expect(fs.map((x) => x.key)).toEqual(ds.map((d) => `${b.id}:dovetail:${d.id}`));
      fs.forEach((x, i) => {
        const d = ds[i]!;
        roles.add(d.role);
        expectAxis(x.trueAxis, worldAxis(b, d.role === 'tails' ? 'thickness' : d.dim));
        expect(x.trueNormal).toBeNull();
      });
    }
    expect(roles).toEqual(new Set(['tails', 'pins']));
  });

  it('no joint key line names a position or a role', () => {
    const all = [
      ...jointTexts(tenonedLeg(), 'tenon'),
      ...partsOf(dovetailedDrawer()).flatMap((b) => jointTexts(b, 'dovetail')),
      ...partsOf(dovetailedDrawer({ joint: 'half-blind', lap: 0.25 })).flatMap((b) => jointTexts(b, 'dovetail')),
      ...partsOf(boxJointedDrawer(4.25)).flatMap((b) => jointTexts(b, 'box')),
    ];
    expect(all.length).toBeGreaterThan(0);
    for (const s of all) expect(s).not.toMatch(ROLE_OR_PLACE);
  });

  it('a joint-free part\'s features are unchanged', () => {
    // Captured at the round's base commit (69fbc8ba): the plain side keys nothing; the arched apron one arch; the square-set
    // stool leg its two compound miters (ids are minted per run, so compared by kind and text).
    const shape = (b: Board) => partFeatures(b, IMPERIAL).map((x) => [x.key.split(':')[1], x.text, x.tags.length]);
    expect(partFeatures(side, IMPERIAL)).toEqual([]);
    const apron = { ...createBoard({ id: 'a', name: 'Apron', length: 30, width: 5, thickness: 0.75 }), curves: [ARCH] };
    expect(partFeatures(apron, IMPERIAL)).toEqual([{ key: 'a:curve:c1', tags: ['a:curve:c1'], part: 'a', text: 'Arch, 24" span, 1-1/2" rise (radius 48-3/4")', trueAxis: [0, 1, 0], trueNormal: null }]);
    expect(shape(squareStoolLegs()[0]!)).toEqual([['angle', 'Compound miter 12.0° × 8.0°', 1], ['angle', 'Compound miter 12.0° × 8.0°', 1]]);
  });
});

describe('partFeatures: rectangular tenons and mortises (apron tenons spec §5.3)', () => {
  const rt = { id: 't', end: 'min' as const, length: 0.5, width: 2, widthFrom: 'min' as const, widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 };
  const mo = { id: 'm', face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'max' as const, station: 3, acrossFrom: 'min' as const, inset: 0.5, long: 1, short: 0.25, depth: 0.625 };
  const b = createBoard({ id: 'q', length: 20, width: 3, thickness: 0.75, rectTenons: [rt], mortises: [mo] });
  it('a tenon keys under the tenon tag with its id, a mortise under the mortise tag', () => {
    const fs = partFeatures(b, IMPERIAL);
    expect(fs.find((f) => f.key === featureTag('q', 'tenon', 't'))!.text).toBe('Tenon 1/4" × 2", 1/2" long — length includes it');
    expect(fs.find((f) => f.key === featureTag('q', 'mortise', 'm'))!.text)
      .toBe('Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 3" from the length max end and 1/2" in from the thickness min side');
  });
  it('a faulted tenon or mortise carries the fault suffix', () => {
    const bad = { ...b, rectTenons: [{ ...rt, width: 9 }], mortises: [{ ...mo, long: 9 }] };
    for (const f of partFeatures(bad, IMPERIAL)) expect(f.text.endsWith(FAULT_SUFFIX)).toBe(true);
  });

  const flatPanel = (bands: Board['bands']) => ({ ...createBoard({ id: 'bp', length: 36, width: 20, thickness: 0.75 }), bands, cornerRule: 'long' as const, hardware: [],
    mortises: [{ id: 'mb', face: 'thickness' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, station: 10, acrossFrom: 'min' as const, inset: 10, long: 1, short: 0.25, depth: 0.5 }] });
  const maple = { id: 'maple', name: 'Maple edging', kind: 'solid' as const, thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  it('a far edge band does not fault the mortise when judged with the document\'s band types (and does without them)', () => {
    const b = flatPanel([{ side: { across: 'length', from: 'max' }, type: 'maple' }]);
    expect(mortiseFaults(b, b.mortises[0]!, [maple])).toEqual([]);
    expect(mortiseFaults(b, b.mortises[0]!)).toEqual(['off-flat']);
    const key = (types?: BandType[]) => partFeatures(b, IMPERIAL, types).find((f) => f.key === featureTag('bp', 'mortise', 'mb'))!.text;
    expect(key([maple]).endsWith(FAULT_SUFFIX)).toBe(false);
    expect(key().endsWith(FAULT_SUFFIX)).toBe(true);
  });
});


describe('partFeatures: the stepped mortise key line reads the world (copy review fu 756 wiring)', () => {
  it('an upright leg: the slot is at the top end', () => {
    const m = { id: 'm', face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'max' as const, station: 1.375, acrossFrom: 'min' as const, inset: 0.75, long: 1, short: 0.25, depth: 0.625, haunchSide: 'min' as const, haunchLong: 0.75, haunchDepth: 0.4375 };
    const leg = createBoard({ id: 'l', name: 'Leg', posture: 'upright', length: 16, width: 1.5, thickness: 1.5, mortises: [m] });
    expect(texts(leg).join('\n')).toMatch(/haunch slot at the top end, 7\/16" deep/);
  });
});

describe('partFeatures: a spline slot (splined miters spec §5)', () => {
  const AUTO = { count: 1, kerf: null, depth: null, stops: [null, null] as [null, null], through: false, material: null };
  const splined = () => {
    const doc = { ...createDocument('F'), boards: frameParts() };
    const p = splinePlan(doc, FRAME, AUTO);
    if (typeof p === 'string') throw new Error(p);
    return { boards: applySplines(doc, p).boards as Board[] };
  };

  it('one `Spline slot` key per slot, tagged `part:slot:id`, no end words (a corner\'s two parts share the line)', () => {
    const doc = splined();
    for (const b of doc.boards) {
      const fs = partFeatures(b, IMPERIAL).filter((f) => f.text.startsWith('Spline slot'));
      expect(fs.map((f) => f.key)).toEqual(b.miterSlots!.map((s) => featureTag(b.id, 'slot', s.id)));
      for (const [i, f] of fs.entries()) expect(f.text).toBe(`Spline slot ${formatLength(b.miterSlots![i]!.long!, IMPERIAL)} × 1/8", 3/8" deep`);
    }
  });

  it('only when slots exist: the unsplined frame has no slot key', () => {
    for (const b of frameParts()) expect(partFeatures(b, IMPERIAL).some((f) => f.text.startsWith('Spline slot') || f.key.includes(':slot:'))).toBe(false);
  });

  it('a faulted slot carries the fault suffix', () => {
    const b = splined().boards[0]!;
    const bad = { ...b, miterSlots: [{ ...b.miterSlots![0]!, depth: 5 }, ...b.miterSlots!.slice(1)] };
    expect(miterSlotFaults(bad, bad.miterSlots[0]!).length).toBeGreaterThan(0);
    expect(partFeatures(bad, IMPERIAL).find((f) => f.key === featureTag(b.id, 'slot', bad.miterSlots[0]!.id))!.text)
      .toBe(`Spline slot ${formatLength(b.miterSlots![0]!.long!, IMPERIAL)} × 1/8", 5" deep${FAULT_SUFFIX}`);
  });

  it('true edge-on to the miter face (as an angle cut): `trueNormal` is the face\'s world normal', () => {
    const b = splined().boards[0]!;
    const f = partFeatures(b, IMPERIAL).find((x) => x.key.includes(':slot:'))!;
    expect(f.trueAxis).toBeNull();
    expect(Math.hypot(...f.trueNormal!)).toBeCloseTo(1, 12);
    // The frame lies in the X-Y plane: every miter face's normal is square to Z (the Front view's sightline).
    expect(Math.abs(f.trueNormal![2])).toBeLessThan(1e-12);
  });
});

describe('partFeatures: a biscuit slot (biscuits spec §5)', () => {
  // A 20 × 2 × 3/4" rail, its max end frame-mitered at 45°, a #10 biscuit slot centred on the miter face (fault-free).
  const rail = (over: Partial<Board> = {}): Board => {
    const b = createBoard({ id: 'rail', name: 'Rail', length: 20, width: 2, thickness: 0.75 });
    return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b) }], ...over };
  };
  const slot = (size: '0' | '10' | '20' = '10') => {
    const sp = biscuitSpec(size);
    const f = slotFace(rail(), 'max')!;
    return { id: 'b1', end: 'max' as const, stationFrom: 'min' as const, station: (f.U - sp.long) / 2, long: sp.long, insetFrom: 'min' as const, inset: (f.V - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: size };
  };

  it('a biscuited part has one `biscuit` key, `Biscuit slot #10`, and no `slot` key', () => {
    const b = rail({ miterSlots: [slot()] });
    expect(miterSlotFaults(b, b.miterSlots![0]!)).toEqual([]);
    const fs = partFeatures(b, IMPERIAL);
    const k = fs.filter((f) => f.key.includes(':biscuit:'));
    expect(k.map((f) => [f.key, f.text])).toEqual([[featureTag(b.id, 'biscuit', 'b1'), 'Biscuit slot #10']]);
    expect(fs.some((f) => f.key.includes(':slot:'))).toBe(false);
    expect(partFeatures(rail({ miterSlots: [slot('20')] }), IMPERIAL).find((f) => f.key.includes(':biscuit:'))!.text).toBe('Biscuit slot #20');
  });

  it('the same in a metric project (a size, not a length)', () => {
    expect(partFeatures(rail({ miterSlots: [slot()] }), MM).find((f) => f.key.includes(':biscuit:'))!.text).toBe('Biscuit slot #10');
  });

  it('a faulted biscuit slot carries the fault suffix', () => {
    const bad = rail({ miterSlots: [{ ...slot(), depth: 0.05 }] });
    expect(miterSlotFaults(bad, bad.miterSlots![0]!).length).toBeGreaterThan(0);
    expect(partFeatures(bad, IMPERIAL).find((f) => f.key.includes(':biscuit:'))!.text).toBe(`Biscuit slot #10${FAULT_SUFFIX}`);
  });

  it('a slot-only (spline) part has no `biscuit` row; a biscuit-free part has neither', () => {
    const { biscuit: _b, ...plain } = slot();
    const fs = partFeatures(rail({ miterSlots: [plain] }), IMPERIAL);
    expect(fs.some((f) => f.key.includes(':biscuit:'))).toBe(false);
    expect(fs.filter((f) => f.key.includes(':slot:'))).toHaveLength(1);
    expect(partFeatures(rail(), IMPERIAL).some((f) => f.key.includes(':biscuit:') || f.key.includes(':slot:'))).toBe(false);
  });

  it('true edge-on to the miter face, as a spline slot\'s', () => {
    const b = rail({ miterSlots: [slot()] });
    const f = partFeatures(b, IMPERIAL).find((x) => x.key.includes(':biscuit:'))!;
    const { biscuit: _b, ...plain } = slot();
    const g = partFeatures(rail({ miterSlots: [plain] }), IMPERIAL).find((x) => x.key.includes(':slot:'))!;
    expect(f.trueAxis).toBeNull();
    expect(f.trueNormal).toEqual(g.trueNormal);
  });
});

describe('partFeatures: a FACE biscuit slot (butt biscuits spec §5)', () => {
  // A 30 x 11 1/4 x 3/4" carcase top with a #10 on its thickness max face, centred.
  const sp = biscuitSpec('10');
  const top = (over: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'top', name: 'Top', length: 30, width: 11.25, thickness: 0.75 }), ...over });
  const slot = (o: Partial<BiscuitSlot> = {}): BiscuitSlot => ({
    id: 'f1', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 4, long: sp.long, acrossFrom: 'min',
    inset: (11.25 - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '10', ...o,
  });

  it('one `biscuit` key per slot, tagged `part:biscuit:id`, text `Biscuit slot #10` (a size, not a length; metric the same)', () => {
    const b = top({ biscuitSlots: [slot(), slot({ id: 'f2', station: 20, biscuit: '10' })] });
    expect(biscuitSlotFaults(b, b.biscuitSlots![0]!)).toEqual([]);
    for (const units of [IMPERIAL, MM]) {
      const k = partFeatures(b, units).filter((f) => f.key.includes(':biscuit:'));
      expect(k.map((f) => [f.key, f.text])).toEqual([[featureTag('top', 'biscuit', 'f1'), 'Biscuit slot #10'], [featureTag('top', 'biscuit', 'f2'), 'Biscuit slot #10']]);
    }
    expect(partFeatures(b, IMPERIAL).some((f) => f.key.includes(':slot:'))).toBe(false);
  });
  it('the same text as a MITER biscuit slot of that size, so the Plans key shares one row for either kind', () => {
    const rail = createBoard({ id: 'rail', name: 'Rail', length: 20, width: 2, thickness: 0.75 });
    const mitered: Board = { ...rail, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, rail) }] };
    const f = slotFace(mitered, 'max')!;
    const ms = { id: 'b9', end: 'max' as const, stationFrom: 'min' as const, station: (f.U - sp.long) / 2, long: sp.long, insetFrom: 'min' as const, inset: (f.V - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '10' as const };
    const a = partFeatures({ ...mitered, miterSlots: [ms] }, IMPERIAL).find((x) => x.key.includes(':biscuit:'))!;
    const c = partFeatures(top({ biscuitSlots: [slot()] }), IMPERIAL).find((x) => x.key.includes(':biscuit:'))!;
    expect(c.text).toBe(a.text);
  });
  it('true edge-on to the slot\'s face: the face normal, in world axes; no true axis', () => {
    const b = top({ biscuitSlots: [slot()] });
    const f = partFeatures(b, IMPERIAL).find((x) => x.key.includes(':biscuit:'))!;
    expect(f.trueAxis).toBeNull();
    const n = faceSlotFace(b, b.biscuitSlots![0]!).n;
    expect(n).toEqual([0, 0, -1]);   // a max face: inward is -thickness
    expect(f.trueNormal!.map(Math.abs)).toEqual([0, 1, 0]);   // thickness is world y
  });
  it('a faulted face slot carries the fault suffix; a clean one does not', () => {
    const bad = top({ biscuitSlots: [slot({ station: 29.9 })] });
    expect(biscuitSlotFaults(bad, bad.biscuitSlots![0]!).length).toBeGreaterThan(0);
    expect(partFeatures(bad, IMPERIAL).find((f) => f.key.includes(':biscuit:'))!.text).toBe(`Biscuit slot #10${FAULT_SUFFIX}`);
    expect(partFeatures(top({ biscuitSlots: [slot()] }), IMPERIAL).find((f) => f.key.includes(':biscuit:'))!.text).toBe('Biscuit slot #10');
  });
  it('a part without face slots has no `biscuit` key', () => {
    expect(partFeatures(top(), IMPERIAL).some((f) => f.key.includes(':biscuit:'))).toBe(false);
  });
});
