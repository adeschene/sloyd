import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import { sameHardwareType, withHardwareTypes } from './hardwareModel';
import { initialHardwareRows, planHardwareTypes } from '../panels/hardwareTypesDraft';
import type { Board, Definition, HardwareType, SloydDocument } from './types';
import { createBoard } from './document';
import { buildCutList, plansWeightLine, weightSentence } from './cutlist';
import { hardwareWeight, selectionHardwareWeight, selectionWeight, weightOf, withHardware } from './weight';
import { selectionHardware, unmarkedBiscuitNames } from './hardware';
import { flatDocument } from './tree';
import { catalogOf } from './materials';
import { biscuitFrame } from './biscuitFixtures';
import { IMPERIAL } from '../units/length';

/*
 * Hardware weight (fu 522, hardware weight spec §1, §3, §4; schema 53): a hardware type's per-piece `weight` (POUNDS), loaded; the
 * hardware term and the totals that add it.
 */

describe('schema 53: HardwareType.weight (fu 522)', () => {
  const raw = (list: object[], version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, hardwareTypes: list }));
  const type = (over: object = {}) => ({ id: 't1', name: 'Hinge', packSize: 1, pricePerPack: null, ...over });
  it('this build writes 60', () => expect(CURRENT_VERSION).toBe(88));
  it('keeps a finite weight > 0, in pounds, beside the markers', () => {
    const got = migrateDocument(raw([type({ weight: 0.125 }), type({ id: 't2', name: '#20 biscuits', packSize: 100, biscuit: '20', weight: 0.004 })])).hardwareTypes;
    expect(got[0]).toEqual({ id: 't1', name: 'Hinge', packSize: 1, pricePerPack: null, weight: 0.125 });
    expect(got[1]).toMatchObject({ biscuit: '20', weight: 0.004 });
  });
  it.each([0, -0.5, Number.NaN, Number.POSITIVE_INFINITY, '2 oz', null, true])('a weight of %j drops the FIELD, the type kept', (w) => {
    const got = migrateDocument(raw([type({ weight: w })])).hardwareTypes;
    expect(got).toHaveLength(1);
    expect('weight' in got[0]!).toBe(false);
  });
  it('a v52 file loads with no weight anywhere', () => {
    expect(JSON.stringify(migrateDocument(raw([type()], 52)))).not.toContain('weight"');
  });
  it('a v54 file is refused by the newer-version gate', () => {
    expect(() => migrateDocument(raw([type({ weight: 1 })], 88))).toThrow(/newer version of Sloyd/i);
  });
});

describe('every copy site carries `weight` (fu 522)', () => {
  const hinge: HardwareType = { id: 't1', name: 'Hinge', packSize: 1, pricePerPack: null, weight: 0.125 };
  it('sameHardwareType tells two types apart by weight alone, so a weight edit is never a no-op', () => {
    expect(sameHardwareType(hinge, { ...hinge })).toBe(true);
    expect(sameHardwareType(hinge, { ...hinge, weight: 0.25 })).toBe(false);
    const { weight: _w, ...none } = hinge;
    expect(sameHardwareType(hinge, none)).toBe(false);
    const doc = { ...createDocument('T'), hardwareTypes: [hinge] };
    expect(withHardwareTypes(doc, [{ ...hinge, weight: 0.25 }])).not.toBe(doc);
  });
  it('a Save of an untouched row keeps the stored weight (no change at all)', () => {
    expect(planHardwareTypes(initialHardwareRows([hinge]), [hinge], { usedBy: () => 0 })).toBeNull();
  });
  it('a Save that renames a row keeps its weight', () => {
    const rows = initialHardwareRows([hinge]).map((r) => ({ ...r, draft: { ...r.draft, name: 'Butt hinge' } }));
    expect(planHardwareTypes(rows, [hinge], { usedBy: () => 0 })).toEqual([{ ...hinge, name: 'Butt hinge' }]);
  });
});

/*
 * The hardware term (hardware weight spec §3, §4). Fixture: oak parts (a density) carrying hinges; a twice-placed assembly; Domino and
 * dowel types that must never be weighed or named.
 */
const HINGE: HardwareType = { id: 'h', name: 'Hinge', packSize: 1, pricePerPack: null, weight: 0.25 };
const SCREW: HardwareType = { id: 's', name: 'Screw', packSize: 100, pricePerPack: null, weight: 0.01 };
const PULL: HardwareType = { id: 'p', name: 'Pull', packSize: 1, pricePerPack: null };
const KNOB: HardwareType = { id: 'k', name: 'Knob', packSize: 1, pricePerPack: null };
const DOMINO: HardwareType = { id: 'd', name: 'Dominos', packSize: 100, pricePerPack: null, domino: '5x30', weight: 1 };
const DOWEL: HardwareType = { id: 'w', name: 'Dowels', packSize: 100, pricePerPack: null, dowel: 0.375, weight: 1 };
const part = (id: string, name: string, x: number, hardware: Board['hardware'] = [], material = 'oak') =>
  ({ ...createBoard({ id, name, material, length: 20, width: 6, thickness: 0.75 }), position: [x, 0, 0] as [number, number, number], hardware });
/** A door (root part, 2 hinges), a drawer assembly placed TWICE (its front: 1 pull, the assembly itself: 4 screws), project: 10 screws. */
function cabinet(types: HardwareType[] = [HINGE, SCREW, PULL]): SloydDocument {
  const d: Definition = { id: 'dr', boards: [part('f', 'Front', 0, [{ type: 'p', count: 1 }])], instances: [], hardware: [{ type: 's', count: 4 }] };
  return migrateDocument({
    ...createDocument('Cabinet'), hardwareTypes: types, definitions: [d],
    boards: [part('door', 'Door', 0, [{ type: 'h', count: 2 }]), part('side', 'Side', 30)],
    instances: [{ id: 'i1', name: 'Drawer', definition: 'dr', position: [0, 10, 0], rotation: 0 }, { id: 'i2', name: 'Drawer 2', definition: 'dr', position: [0, 20, 0], rotation: 0 }],
    hardware: [{ type: 's', count: 10 }],
  });
}

describe('hardwareWeight (spec §3)', () => {
  it('Σ total × weight over the STORED document: an assembly placed twice counts twice, the project once', () => {
    // 2 hinges × 0.25 + (2 × 4 + 10) screws × 0.01; the pull has no weight and is named.
    const w = hardwareWeight(cabinet());
    expect(w.pounds).toBeCloseTo(0.5 + 18 * 0.01, 12);
    expect(w.unweighedHardware).toEqual(['Pull']);
    expect(w.unweighed).toEqual([]);
  });
  it('the assembly\'s hardware is NOT in a flat document: the caller must pass the stored one', () => {
    expect(hardwareWeight(flatDocument(cabinet())).pounds).toBeCloseTo(0.5 + 10 * 0.01, 12);
  });
  it('a type in use with no weight is named in doc.hardwareTypes order; one NOT in use is not', () => {
    const doc = cabinet([PULL, KNOB, { ...HINGE, weight: undefined }, SCREW]);
    expect(hardwareWeight(doc).unweighedHardware).toEqual(['Pull', 'Hinge']);
  });
  it('a Domino- or dowel-marked type is never weighed and never named, even when used by a holder', () => {
    const doc = migrateDocument({ ...createDocument('M'), hardwareTypes: [DOMINO, { ...DOWEL, weight: undefined }],
      boards: [part('a', 'A', 0, [{ type: 'd', count: 3 }, { type: 'w', count: 2 }])] });
    expect(hardwareWeight(doc)).toEqual({ pounds: 0, unweighed: [], unweighedHardware: [] });
  });
});

describe('the cut list and Plans lines (spec §4)', () => {
  const lineOf = (doc: SloydDocument) => buildCutList(flatDocument(doc), hardwareWeight(doc)).weight;
  it('the project line adds the hardware; `pounds` stays the wood, the sum of the groups', () => {
    const doc = cabinet([HINGE, SCREW]);
    const flat = flatDocument(doc);
    const wood = weightOf(flat).pounds;
    const list = buildCutList(flat, hardwareWeight(doc));
    expect(list.pounds).toBeCloseTo(wood, 9);
    expect(list.groups.reduce((s, g) => s + (g.pounds ?? 0), 0)).toBeCloseTo(list.pounds, 12);
    expect(lineOf(doc)).toBe(buildCutList(flat, { pounds: 0, unweighed: [] }).weight!.replace(/about [\d.]+ lb/, `about ${(wood + 0.68).toFixed(1)} lb`));
  });
  it('with only hardware unweighed: `not counting Pull (no weight)`', () => {
    expect(lineOf(cabinet())).toMatch(/^Weight: about [\d.]+ lb, not counting Pull \(no weight\)$/);
  });
  it('with a material and hardware unweighed: `… Ash (no density) and Pull and Knob (no weight)`', () => {
    const ash = { id: 'm-s-ash1', kind: 'solid', label: 'Ash', color: '#ccbb99' };
    const doc = migrateDocument({ ...cabinet([HINGE, SCREW, PULL, KNOB]), materials: [ash],
      boards: [part('door', 'Door', 0, [{ type: 'h', count: 2 }, { type: 'k', count: 1 }]), part('side', 'Side', 30, [], 'm-s-ash1')] });
    expect(lineOf(doc)).toMatch(/^Weight: about [\d.]+ lb, not counting Ash \(no density\) and Pull and Knob \(no weight\)$/);
  });
  it('`not known` only when NOTHING at all is weighed', () => {
    const ash = { id: 'm-s-ash1', kind: 'solid', label: 'Ash', color: '#ccbb99' };
    const doc = migrateDocument({ ...createDocument('N'), materials: [ash], hardwareTypes: [PULL], boards: [part('a', 'A', 0, [{ type: 'p', count: 1 }], 'm-s-ash1')] });
    expect(lineOf(doc)).toBe('Weight: not known (Ash has no density and Pull has no weight)');
    // A weighed hinge on an unweighed part: something is weighed, so it is a partial total, never `not known`.
    const hinged = migrateDocument({ ...doc, hardwareTypes: [PULL, HINGE], boards: [part('a', 'A', 0, [{ type: 'h', count: 1 }], 'm-s-ash1')] });
    expect(lineOf(hinged)).toBe('Weight: about 0.3 lb, not counting Ash (no density)');
  });
  it('no wood at all and only hardware left out reads `not known`, never `under 0.1 lb`', () => {
    const empty = migrateDocument({ ...createDocument('E'), hardwareTypes: [PULL], hardware: [{ type: 'p', count: 2 }] });
    expect(plansWeightLine(flatDocument(empty), hardwareWeight(empty))).toBe('Weight: not known (Pull has no weight)');
  });
  it('a hardware-free project reads exactly as before', () => {
    const doc = migrateDocument({ ...createDocument('F'), boards: [part('a', 'A', 0)] });
    expect(lineOf(doc)).toBe(buildCutList(flatDocument(doc)).weight);
  });
  it('Plans reads the cut list\'s own line', () => {
    for (const doc of [cabinet(), cabinet([HINGE, SCREW])]) expect(plansWeightLine(flatDocument(doc), hardwareWeight(doc))).toBe(lineOf(doc));
  });
});

describe('the selection\'s hardware (spec §4: its own holders, each occurrence once)', () => {
  const doc = cabinet();
  const counts = (ids: string[]) => selectionHardware(doc, new Set(ids)).map((c) => [c.type.name, c.count]);
  it('a part: its own entries; one copy of a twice-placed assembly: its entries ONCE', () => {
    expect(counts(['door'])).toEqual([['Hinge', 2]]);
    expect(counts(['i1'])).toEqual([['Screw', 4], ['Pull', 1]]);
    expect(counts(['i1/f'])).toEqual([['Pull', 1]]);
    expect(counts(['i1', 'i2', 'door'])).toEqual([['Hinge', 2], ['Screw', 8], ['Pull', 2]]);
    // The project's own entries belong to no selection.
    expect(counts(['side'])).toEqual([]);
  });
  it('an assembly nested TWICE inside a selected one counts twice (its placements, as hardwareTotals counts them)', () => {
    const inner: Definition = { id: 'in', boards: [part('k', 'Knob block', 0)], instances: [], hardware: [{ type: 'p', count: 1 }] };
    const outer: Definition = { id: 'out', boards: [], hardware: [],
      instances: [{ id: 'j1', name: 'Pull A', definition: 'in', position: [0, 0, 0], rotation: 0 }, { id: 'j2', name: 'Pull B', definition: 'in', position: [5, 0, 0], rotation: 0 }] };
    const nested = migrateDocument({ ...createDocument('N'), hardwareTypes: [PULL], definitions: [outer, inner],
      instances: [{ id: 'o', name: 'Box', definition: 'out', position: [0, 0, 0], rotation: 0 }] });
    expect(selectionHardware(nested, new Set(['o'])).map((c) => c.count)).toEqual([2]);
    expect(selectionHardware(nested, new Set(['o/j2'])).map((c) => c.count)).toEqual([1]);
    expect(hardwareWeight(nested).unweighedHardware).toEqual(['Pull']);
  });
  it('an assembly and a part inside it are counted once', () => {
    expect(counts(['i1', 'i1/f'])).toEqual([['Screw', 4], ['Pull', 1]]);
  });
  it('a hole-linked count is the per-hole count × the row\'s holes', () => {
    const row = { id: 'r1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.5, along: 'length' as const, alongFrom: 'min' as const, station: 2, count: 3, pitch: 2, acrossFrom: 'min' as const, inset: 1 };
    const linked = migrateDocument({ ...createDocument('L'), hardwareTypes: [SCREW], boards: [{ ...part('a', 'A', 0), holes: [row], hardware: [{ type: 's', count: 2, row: 'r1' }] }] });
    expect(selectionHardware(linked, new Set(['a'])).map((c) => c.count)).toEqual([6]);
  });
  it('the Properties sentence: wood plus the hardware, a type with no weight named', () => {
    const flat = flatDocument(doc);
    const wood = selectionWeight(flat, new Set(['door']));
    const s = withHardware(wood, selectionHardwareWeight(doc, new Set(['door'])));
    expect(s.pounds).toBeCloseTo(wood.pounds + 0.5, 12);
    const front = withHardware(selectionWeight(flat, new Set(['i1/f'])), selectionHardwareWeight(doc, new Set(['i1/f'])));
    expect(weightSentence(front, catalogOf(flat), IMPERIAL)).toMatch(/^about [\d.]+ lb, not counting Pull \(no weight\)$/);
    // No hardware left out: the sentence as before.
    expect(weightSentence(s, catalogOf(flat), IMPERIAL)).toMatch(/^about [\d.]+ lb$/);
  });
  it('the DERIVED biscuit line never belongs to a selection', () => {
    const TEN: HardwareType = { id: 'b10', name: '#10 biscuits', packSize: 100, pricePerPack: null, biscuit: '10', weight: 0.005 };
    const framed = migrateDocument({ ...createDocument('F'), hardwareTypes: [TEN], boards: biscuitFrame('10') });
    expect(selectionHardware(framed, new Set(['L', 'R', 'T', 'B']))).toEqual([]);
    expect(hardwareWeight(framed).pounds).toBeCloseTo(4 * 0.005, 12);
  });
});

describe('a biscuit size with no marked type is named (spec §5, fu 835)', () => {
  it('the frame\'s #10 pairs with no #10 type: `#10 biscuits` in the total\'s unweighed hardware', () => {
    const framed = migrateDocument({ ...createDocument('F'), boards: biscuitFrame('10') });
    expect(unmarkedBiscuitNames(framed)).toEqual(['#10 biscuits']);
    expect(hardwareWeight(framed).unweighedHardware).toEqual(['#10 biscuits']);
    expect(buildCutList(flatDocument(framed), hardwareWeight(framed)).weight).toMatch(/not counting #10 biscuits \(no weight\)$/);
  });
  it('a marked type for the size names nothing (its own weight decides); a slot-free document scans nothing', () => {
    const TEN: HardwareType = { id: 'b10', name: '#10 biscuits', packSize: 100, pricePerPack: null, biscuit: '10' };
    const framed = migrateDocument({ ...createDocument('F'), hardwareTypes: [TEN], boards: biscuitFrame('10') });
    expect(unmarkedBiscuitNames(framed)).toEqual([]);
    expect(hardwareWeight(framed).unweighedHardware).toEqual(['#10 biscuits']);
    expect(unmarkedBiscuitNames(migrateDocument({ ...createDocument('E'), boards: [part('a', 'A', 0)] }))).toEqual([]);
  });
  it('unpaired slots name nothing (no pair, no biscuit)', () => {
    const one = biscuitFrame('10').slice(0, 1);
    expect(unmarkedBiscuitNames(migrateDocument({ ...createDocument('U'), boards: one }))).toEqual([]);
  });
});
