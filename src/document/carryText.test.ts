import { describe, expect, it } from 'vitest';
import { carriedSummary } from './carryText';
import { BUILT_IN_BAND, BUILT_IN_BAND_ID } from './bandModel';
import { bandDesignFaults } from './bandDesignFaults';
import { carriedFeatures } from './featureCarry';
import { flatDocument } from './document';
import { bandFaults } from './banding';
import { ARCH, CARRIED_ARCH } from './curveFixtures';
import { designToDocument } from './generated';
import type { GeneratedPart } from './generated';
import type { Board, BandType, CurveCut, ProfileCut, HoleRow, SloydDocument, StoredBoard } from './types';

const v = (x: number, y: number, z: number) => ({ x, y, z });
const part = (name: string, at: [number, number, number], size: [number, number, number]): GeneratedPart =>
  ({ name, role: '', material: 'oak', at: v(...at), size: v(...size) });
const HOLE: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 };
const docOf = (parts: GeneratedPart[], holed: string[] = []): SloydDocument => {
  const d = designToDocument({ name: 'G', parts }).doc;
  return { ...d, boards: d.boards.map((b) => (holed.includes(b.name) ? ({ ...b, holes: [HOLE] } as StoredBoard) : b)) };
};
/** The carried profile in these tests: a run on two sides (the front from 15 round the length-max corner), so it is CARRIED
 *  without a curve (AI-profiles spec §4.2, R6.3). Clean at 20 long; at 10 or 11 its start is past the end (`stop-off`). */
const PROFILE: ProfileCut = { id: 'p1', face: 'max', kind: 'roundover', size: 0.25, facing: 'face',
  run: { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 15 }, end: { side: { across: 'length', from: 'max' }, from: 'min', at: 1 } } };
/** A one-side stop: authored in the design, never carried (R6.3). */
const ONE_SIDE: ProfileCut = { id: 'p9', face: 'max', kind: 'roundover', size: 0.25, facing: 'face',
  run: { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 8 }, end: { side: { across: 'width', from: 'min' }, from: 'min', at: 15 } } };
const MAPLE: BandType = { id: 'e1', name: 'Maple', kind: 'solid', thickness: 1.5, lengthAllowance: 0, material: 'oak', widthAllowance: 0 };
const BANDS = [{ side: { across: 'width', from: 'min' }, type: 'e1' }, { side: { across: 'width', from: 'max' }, type: 'e1' }];
const withHole = (d: SloydDocument): SloydDocument => ({ ...d, boards: d.boards.map((b) => ({ ...b, holes: [HOLE] }) as StoredBoard) });
// A part's carried feature in the Side tests below: an edge profile (holes are no longer carried, AI-holes spec §4).
const withProf = (d: SloydDocument): SloydDocument => ({ ...d, boards: d.boards.map((b) => ({ ...b, profiles: [PROFILE] }) as StoredBoard) });
const withExtra = (d: SloydDocument, extra: Partial<Board>): SloydDocument =>
  ({ ...d, bandTypes: [MAPLE], boards: d.boards.map((b) => ({ ...b, ...extra }) as StoredBoard) });

describe('carriedSummary: a resize that causes a new fault, per kind', () => {
  // [kind, features, original size, resized size that causes the fault, still-broken size, words]
  const cases: [string, Partial<Board>, [number, number, number], [number, number, number], [number, number, number], string][] = [
    ['curve', { curves: [CARRIED_ARCH] }, [30, 5, 1], [20, 5, 1], [21, 5, 1], 'curve'],
    ['edge profile', { profiles: [PROFILE] }, [20, 4, 1], [10, 4, 1], [11, 4, 1], 'edge profile'],
  ];
  for (const [kind, extra, a, b, c, noun] of cases) {
    it(`${kind}: a resize that breaks it reads "no longer fits"; resized again, still broken, reads "stays measured"`, () => {
      const o = withExtra(docOf([part('Side', [0, 0, 0], a)]), extra);
      const broken = withExtra(docOf([part('Side', [0, 0, 0], b)]), extra);
      const again = withExtra(docOf([part('Side', [0, 0, 0], c)]), extra);
      expect(carriedSummary(o, broken).check).toEqual([`Side was resized — its ${noun} no longer fits; see Properties.`]);
      expect(carriedSummary(broken, again).check).toEqual([`Side was resized — its ${noun} stays measured from where it was placed; check it.`]);
    });
  }
});

describe('carriedSummary: person-facing nouns', () => {
  const resized = (extra: Partial<Board>) => carriedSummary(
    withExtra(docOf([part('Apron', [0, 0, 0], [30, 5, 1])]), extra), withExtra(docOf([part('Apron', [0, 0, 0], [30, 6, 1])]), extra)).check[0];
  const gone = (extra: Partial<Board>) => carriedSummary(withExtra(docOf([part('Apron', [0, 0, 0], [30, 5, 1])]), extra), docOf([])).notKept[0];
  const two = { curves: [CARRIED_ARCH, { ...CARRIED_ARCH, id: 'c9' }] };
  it('a single curve, a single edge profile and edging alone are singular', () => {
    expect(resized({ curves: [CARRIED_ARCH] })).toBe('Apron was resized — its curve stays measured from where it was placed; check it.');
    expect(resized({ profiles: [PROFILE] })).toBe('Apron was resized — its edge profile stays measured from where it was placed; check it.');
    expect(resized({ curves: [CARRIED_ARCH], bands: [BANDS[0]] as Board['bands'] })).toBe('Apron was resized — its curve and edging stay measured from where they were placed; check them.');
    expect(gone({ curves: [CARRIED_ARCH] })).toBe("Apron's curve — no part named Apron in the result.");
    // An AUTHORED curve is not carried (AI-curves spec §5.1), so it is not named; a carried band beside it still is.
    expect(resized({ curves: [ARCH] })).toBeUndefined();
    expect(resized({ curves: [ARCH], bands: [BANDS[0]] as Board['bands'] })).toBe('Apron was resized — its edging stays measured from where it was placed; check it.');
  });
  it('several curves, or two or three kinds, are plural with "and" before the last', () => {
    expect(resized(two)).toBe('Apron was resized — its curves stay measured from where they were placed; check them.');
    expect(resized({ curves: [CARRIED_ARCH], profiles: [PROFILE] })).toBe('Apron was resized — its curve and edge profile stay measured from where they were placed; check them.');
    expect(resized({ holes: [HOLE], curves: [CARRIED_ARCH], profiles: [PROFILE] })).toBe('Apron was resized — its curve and edge profile stay measured from where they were placed; check them.');
    expect(gone({ curves: [CARRIED_ARCH], profiles: [PROFILE], bands: [BANDS[0]] as Board['bands'] })).toBe("Apron's curve, edge profile and edging — no part named Apron in the result.");
  });
});

describe('carriedSummary', () => {
  const orig = withProf(docOf([part('Side', [0, 0, 0], [20, 4, 1])]));

  it('lists a renamed holed part as not kept, with the exact line', () => {
    const refined = withProf(docOf([part('Panel', [0, 0, 0], [20, 4, 1])]));
    expect(carriedSummary(orig, refined)).toEqual({ notKept: ["Side's edge profile — no part named Side in the result."], check: [] });
  });

  it('names every kind in the line, hardware included', () => {
    const o = { ...orig, boards: orig.boards.map((b) => ({ ...b, hardware: [{ type: 'hw-1', count: 1 }] }) as StoredBoard) };
    const out = carriedSummary(o, docOf([part('Panel', [0, 0, 0], [20, 4, 1])]));
    expect(out.notKept).toEqual(["Side's edge profile and hardware — no part named Side in the result."]);
  });

  it('lists a side made taller under check with the stay-measured line', () => {
    const refined = withProf(docOf([part('Side', [0, 0, 0], [20, 6, 1])]));
    expect(carriedSummary(orig, refined)).toEqual({ notKept: [], check: ["Side was resized — its edge profile stays measured from where it was placed; check it."] });
  });

  it('says no longer fit when a resize makes a row break out', () => {
    const refined = withProf(docOf([part('Side', [0, 0, 0], [5, 4, 1])]));
    expect(carriedSummary(orig, refined).check).toEqual(['Side was resized — its edge profile no longer fits; see Properties.']);
  });

  it('does not list an untouched part whose row already broke out', () => {
    const broken = withProf(docOf([part('Side', [0, 0, 0], [5, 4, 1])]));
    expect(carriedSummary(broken, broken)).toEqual({ notKept: [], check: [] });
    // resized again, still broken the same way: "stay measured", not "no longer fit"
    const again = withProf(docOf([part('Side', [0, 0, 0], [6, 4, 1])]));
    expect(carriedSummary(broken, again).check[0]).toContain('stays measured');
  });

  it('never names a holes-only part: not kept, resized or with other kinds', () => {
    const holed = withHole(docOf([part('Side', [0, 0, 0], [20, 4, 1])]));
    expect(carriedSummary(holed, docOf([part('Panel', [0, 0, 0], [20, 4, 1])]))).toEqual({ notKept: [], check: [] });
    expect(carriedSummary(holed, withHole(docOf([part('Side', [0, 0, 0], [5, 6, 1])])))).toEqual({ notKept: [], check: [] });
    const both = { ...holed, boards: holed.boards.map((b) => ({ ...b, profiles: [PROFILE] }) as StoredBoard) };
    expect(carriedSummary(both, docOf([])).notKept).toEqual(["Side's edge profile — no part named Side in the result."]);
  });

  it('does not list a part that only moved', () => {
    const refined = withProf(docOf([part('Side', [3, 2, 1], [20, 4, 1])]));
    expect(carriedSummary(orig, refined)).toEqual({ notKept: [], check: [] });
  });

  it('a hardware-only resized part is not a check line', () => {
    const o = docOf([part('Side', [0, 0, 0], [20, 4, 1])]);
    const hw = { ...o, boards: o.boards.map((b) => ({ ...b, hardware: [{ type: 'hw-1', count: 1 }] }) as StoredBoard) };
    const r = { ...docOf([part('Side', [0, 0, 0], [20, 6, 1])]) };
    r.boards = r.boards.map((b) => ({ ...b, hardware: [{ type: 'hw-1', count: 1 }] }) as StoredBoard);
    expect(carriedSummary(hw, r)).toEqual({ notKept: [], check: [] });
  });

  it('lists an assembly with hardware and no surviving placement', () => {
    const o = designToDocument({ name: 'G', parts: [], assemblies: [{ name: 'D', parts: [part('Front', [0, 0, 0], [10, 4, 1])], placements: [{ name: 'Top drawer', at: v(0, 5, 0) }] }] }).doc;
    const hw = { ...o, definitions: o.definitions.map((d) => ({ ...d, hardware: [{ type: 'hw-1', count: 2 }] })) } as SloydDocument;
    expect(carriedSummary(hw, docOf([])).notKept).toEqual(["Top drawer's hardware — no part named Top drawer in the result."]);
    expect(carriedSummary(hw, o).notKept).toEqual([]);
  });
});

describe('carriedSummary: a plain part\'s edging is not carried (AI-bands spec §4.1)', () => {
  const plain = (extra: Partial<Board>) => withExtra(docOf([part('Apron', [0, 0, 0], [30, 5, 1])]), extra);
  const bigger = (extra: Partial<Board>) => withExtra(docOf([part('Apron', [0, 0, 0], [30, 6, 1])]), extra);
  it('a banded plain part that is resized, or that the model removed, is neither "check" nor "not kept"', () => {
    const banded = { bands: BANDS as Board['bands'] };
    expect(carriedSummary(plain(banded), bigger(banded))).toEqual({ notKept: [], check: [] });
    expect(carriedSummary(plain(banded), docOf([]))).toEqual({ notKept: [], check: [] });
    // …and its edging never joins a carried kind's words.
    expect(carriedSummary(plain({ ...banded, profiles: [PROFILE] }), bigger({ ...banded, profiles: [PROFILE] })).check).toEqual(
      ['Apron was resized — its edge profile stays measured from where it was placed; check it.']);
    expect(carriedSummary(plain({ ...banded, profiles: [PROFILE] }), docOf([])).notKept).toEqual(["Apron's edge profile — no part named Apron in the result."]);
  });
});

describe('a curved part\'s carried bands (AI-bands final review)', () => {
  // Veneer (7/8in wide) on a part that grows from 3/4in to 1in thick becomes tape-narrow; the ARCH is untouched by thickness.
  const withVeneer = (t: number): SloydDocument => {
    const d = withExtra(docOf([part('Apron', [0, 0, 0], [30, 5, t])]),
      { curves: [ARCH], bands: [{ side: { across: 'width', from: 'min' }, type: BUILT_IN_BAND_ID }] as Board['bands'] });
    return { ...d, bandTypes: [BUILT_IN_BAND] };
  };
  const o = withVeneer(0.75);
  const r = withVeneer(1);
  it('a resize that faults the carried edging reads "no longer fits" (faultKeys judges bands on a curved part)', () => {
    // The arch is authored (AI-curves spec §5.1), so only the carried edging is named.
    expect(carriedSummary(o, r).check).toEqual(['Apron was resized — its edging no longer fits; see Properties.']);
  });
  it('the same faulted band is NOT fed back to the model as a band-fault (carriedSummary reports it instead)', () => {
    const flat = flatDocument(r);
    expect(flat.boards[0]!.bands).toHaveLength(1);
    expect(bandFaults(flat.boards[0]!, flat.bandTypes).length).toBeGreaterThan(0);   // faulted, so the empty list is the skip's doing
    // Carried because the ORIGINAL was curved (AI-curves spec B1, B10), decided on it once; with no original (Generate) the
    // same band on an arched part is authored and fed back.
    expect(bandDesignFaults(flat, flat.units, carriedFeatures(o))).toEqual([]);
    expect(bandDesignFaults(flat, flat.units)).toHaveLength(1);
  });
  it('a plain (uncurved) part\'s newly faulted edging is NOT counted: the profile alone is carried, so it only "stays measured" (faultKeys gate)', () => {
    const plainVeneer = (t: number): SloydDocument => ({ ...withExtra(docOf([part('Apron', [0, 0, 0], [30, 5, t])]),
      { profiles: [PROFILE], bands: [{ side: { across: 'width', from: 'min' }, type: BUILT_IN_BAND_ID }] as Board['bands'] }), bandTypes: [BUILT_IN_BAND] });
    const b = flatDocument(plainVeneer(1)).boards[0]!;
    expect(bandFaults(b, [BUILT_IN_BAND]).length).toBeGreaterThan(0);
    expect(carriedSummary(plainVeneer(0.75), plainVeneer(1)).check)
      .toEqual(['Apron was resized — its edge profile stays measured from where it was placed; check it.']);
  });
});

describe('carriedSummary: a part\'s authored profiles are not carried (AI-profiles spec R6.3; Ruling 1)', () => {
  const side = (size: [number, number, number], extra: Partial<Board>) => withExtra(docOf([part('Side', [0, 0, 0], size)]), extra);
  it('a one-side-profiled part resized into a fault, or not kept, is neither "check" nor "not kept"', () => {
    expect(carriedSummary(side([20, 4, 1], { profiles: [ONE_SIDE] }), side([10, 4, 1], { profiles: [ONE_SIDE] }))).toEqual({ notKept: [], check: [] });
    expect(carriedSummary(side([20, 4, 1], { profiles: [ONE_SIDE] }), docOf([]))).toEqual({ notKept: [], check: [] });
  });
  it('with hardware the not-kept line names only the hardware (carriedView\'s profile gate)', () => {
    expect(carriedSummary(side([20, 4, 1], { profiles: [ONE_SIDE], hardware: [{ type: 'hw-1', count: 1 }] }), docOf([])).notKept)
      .toEqual(["Side's hardware — no part named Side in the result."]);
  });
  it('beside a two-side run every profile is carried and named', () => {
    expect(carriedSummary(side([20, 4, 1], { profiles: [ONE_SIDE, PROFILE] }), docOf([])).notKept)
      .toEqual(["Side's edge profiles — no part named Side in the result."]);
  });
});

describe('carriedSummary judges by the ORIGINAL\'s carried kinds (AI-curves spec B10)', () => {
  const apron = (size: [number, number, number], extra: Partial<Board>) =>
    ({ ...withExtra(docOf([part('Apron', [0, 0, 0], size)]), extra), bandTypes: [BUILT_IN_BAND] });
  const veneer = [{ side: { across: 'width', from: 'min' }, type: BUILT_IN_BAND_ID }] as Board['bands'];
  /** An L-shaped notch at the length-min / width-min corner: lines only, no preset reads it, so it is CARRIED. */
  const L_NOTCH: CurveCut = { id: 'n1', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [0, 0],
    segments: [{ type: 'line', to: [4, 0] }, { type: 'line', to: [4, 1] }, { type: 'line', to: [2, 1] }, { type: 'line', to: [2, 2] }, { type: 'line', to: [0, 2] }, { type: 'line', to: [0, 0] }] };

  it('an authored arch on a resized part makes no "check" line; a carried L-notch does', () => {
    expect(flatDocument(apron([30, 5, 1], { curves: [L_NOTCH] })).boards[0]!.curves).toHaveLength(1);
    expect(carriedSummary(apron([30, 5, 1], { curves: [ARCH] }), apron([30, 6, 1], { curves: [ARCH] })).check).toEqual([]);
    expect(carriedSummary(apron([30, 5, 1], { curves: [L_NOTCH] }), apron([30, 6, 1], { curves: [L_NOTCH] })).check)
      .toEqual(['Apron was resized — its curve stays measured from where it was placed; check it.']);
  });

  it('a plain banded part the model just arched: its edging is authored, so no "check" line, though the resize faults it', () => {
    const r = apron([30, 5, 1], { curves: [ARCH], bands: veneer });
    const b = flatDocument(r).boards[0]!;
    expect(bandFaults(b, [BUILT_IN_BAND]).length).toBeGreaterThan(0);   // the premise: the edging is faulted on the result
    expect(carriedSummary(apron([30, 5, 0.75], { bands: veneer }), r).check).toEqual([]);
  });

  it('an arched part\'s carried edging stays carried when the model drops the arch: still checked, and named', () => {
    expect(carriedSummary(apron([30, 5, 0.75], { curves: [ARCH], bands: veneer }), apron([30, 5, 1], { bands: veneer })).check)
      .toEqual(['Apron was resized — its edging no longer fits; see Properties.']);
  });
});

describe('carriedSummary: a dropped hardware link (hardware-from-holes spec §6)', () => {
  const PIN = { id: 'hw-1', name: 'Shelf pin', packSize: 20, pricePerPack: null };
  const linked = (d: SloydDocument, rowId: string, hardware: Board['hardware']): SloydDocument =>
    ({ ...d, hardwareTypes: [PIN], boards: d.boards.map((b) => ({ ...b, holes: [{ ...HOLE, id: rowId }], hardware }) as StoredBoard) });

  it('names a link whose (type, row) is not on the refined part, and only that', () => {
    const o = linked(docOf([part('Side', [0, 0, 0], [20, 4, 1])]), 'h1', [{ type: 'hw-1', count: 1 }, { type: 'hw-1', count: 1, row: 'h1' }]);
    const r = linked(docOf([part('Side', [0, 0, 0], [20, 4, 1])]), 'h7', [{ type: 'hw-1', count: 1 }]);
    expect(carriedSummary(o, r)).toEqual({ notKept: [], check: ["Side's Shelf pin link to a hole row was dropped — the row changed; link it again in Holes."] });
    // The same link on the refined part: no line.
    expect(carriedSummary(o, o)).toEqual({ notKept: [], check: [] });
  });

  it('a link-free refine names no dropped link: its only check line is the edge profile\'s resize line', () => {
    const o = withProf(docOf([part('Side', [0, 0, 0], [20, 4, 1])]));
    const r = withProf(docOf([part('Side', [0, 0, 0], [10, 4, 1])]));
    expect(carriedSummary(o, r)).toEqual({ notKept: [], check: ['Side was resized — its edge profile no longer fits; see Properties.'] });
  });
});
