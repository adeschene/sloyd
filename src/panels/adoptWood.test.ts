import { describe, expect, it } from 'vitest';
import type { BandType, CustomMaterial } from '../document/types';
import { BUILT_IN_BAND } from '../document/banding';
import { initialRows, type Row } from './materialsDraft';
import { initialBandRowsWithLibrary, adoptableWood, bandWoodsToAdopt, bandRowNotes, libraryVersionOfBand } from './bandLibraryDraft';
import { planBandTypes } from './bandTypesDraft';

// fu 1041: ONE rule decides which custom wood a Save brings in for an edging, read by the button gate and the Save alike.
const teak: CustomMaterial = { id: 'm-s-teak', label: 'Teak', color: '#996633', kind: 'solid' };
const ply: CustomMaterial = { id: 'm-v-ply1', label: 'Ply', color: '#ccbb99', kind: 'sheet-veneered', sheet: { length: 96, width: 48 } };
const teakEdging: BandType = { id: 'b-teak', name: 'Teak edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'm-s-teak', widthAllowance: 0.0625 };
const mine: BandType = { ...teakEdging, material: 'maple' };
const solids = ['pine', 'oak', 'maple', 'walnut', 'cherry'];

describe('adoptableWood', () => {
  it('a solid in the material library the project lacks is adoptable', () => {
    expect(adoptableWood('m-s-teak', initialRows([], [teak]))).toEqual(teak);
  });
  it('the dialog\'s own edit of the library row is what comes in', () => {
    const rows = initialRows([], [teak]).map((r): Row => ({ ...r, draft: { ...r.draft, label: 'Burmese teak' } }));
    expect(adoptableWood('m-s-teak', rows)?.label).toBe('Burmese teak');
  });
  it.each<[string, Row[]]>([
    ['already the project\'s', initialRows([teak], [])],
    ['not in the material library', initialRows([], [])],
    ['its library row deleted in this dialog', initialRows([], [teak]).map((r) => ({ ...r, deleted: true }))],
    ['a label clash with a project material', initialRows([{ ...teak, id: 'm-s-other' }], [teak])],
    ['a label clash with a built-in', initialRows([], [{ ...teak, label: 'maple' }])],
    ['an unparseable library row', initialRows([], [teak]).map((r): Row => ({ ...r, draft: { ...r.draft, label: '' } }))],
  ])('none when %s', (_, rows) => {
    expect(adoptableWood('m-s-teak', rows)).toBeNull();
  });
  it('none for a built-in or a sheet id', () => {
    expect(adoptableWood('maple', initialRows([], [teak]))).toBeNull();
    expect(adoptableWood(ply.id, initialRows([], [ply]))).toBeNull();
  });
});

describe('bandWoodsToAdopt', () => {
  it('a project edging taking its library version brings its wood in, once; library rows never do', () => {
    const lib = { ...teakEdging, thickness: 0.3 };
    const band = initialBandRowsWithLibrary([BUILT_IN_BAND, mine], [lib, { ...teakEdging, id: 'b-t2', name: 'Teak 2' }]);
    const taken = band.map((r) => (r.id === mine.id ? libraryVersionOfBand(r, [lib]) : r));
    expect(bandWoodsToAdopt(band, initialRows([], [teak]))).toEqual([]);
    expect(bandWoodsToAdopt(taken, initialRows([], [teak]))).toEqual([teak]);
  });
  it('whenever the gate offers the button, the clicked row plans with no refusal (the I1 regression guard)', () => {
    const lib = { ...teakEdging, thickness: 0.3 };
    const cases: Row[][] = [initialRows([], [teak]), initialRows([], []), initialRows([{ ...teak, id: 'm-s-other' }], [teak])];
    for (const materialRows of cases) {
      const band = initialBandRowsWithLibrary([BUILT_IN_BAND, mine], [lib]);
      const usable = [...solids, ...(adoptableWood(lib.material, materialRows) ? [lib.material] : [])];
      const row = band.find((r) => r.id === mine.id)!;
      const offered = bandRowNotes(row, band, [lib], [teak], usable).libraryVersionUsable;
      const taken = band.map((r) => (r.id === mine.id ? libraryVersionOfBand(r, [lib]) : r));
      const adopted = bandWoodsToAdopt(taken, materialRows).map((m) => m.id);
      const plan = planBandTypes(taken, [BUILT_IN_BAND, mine], { parts: [], solids: new Set([...solids, ...adopted]) });
      expect(offered).toBe(adopted.length === 1);
      if (offered) expect(plan).toEqual([BUILT_IN_BAND, lib]);
    }
  });
});
