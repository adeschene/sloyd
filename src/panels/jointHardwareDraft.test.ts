import { describe, expect, it } from 'vitest';
import type { HardwareType } from '../document/types';
import { hardwareRowNotes, initialRowsWithLibrary, libraryVersionOfHardware, planJointHardware } from './hardwareLibraryDraft';
import { fromDraft, rebaseHardwareRows, type HardwareRow } from './hardwareTypesDraft';
import { IMPERIAL } from '../units/length';

const bis: HardwareType = { id: 'b', name: '#20 biscuits', packSize: 100, pricePerPack: 12, biscuit: '20', weight: 0.01 };
const remBis: HardwareType = { id: 'rb', name: '#20', packSize: 50, pricePerPack: 9, biscuit: '20', weight: 0.02 };
const remDom: HardwareType = { id: 'rd', name: 'Domino 8x40', packSize: 30, pricePerPack: 15, domino: '8x40' };
const remDowel: HardwareType = { id: 'rw', name: 'Dowel 8', packSize: 50, pricePerPack: 6, dowel: 8 };
const edit = (rows: HardwareRow[], id: string, patch: Record<string, string>) =>
  rows.map((r) => (r.id === id ? { ...r, draft: { ...r.draft, ...patch } } : r));
const plan = (rows: HardwareRow[], fresh: HardwareType[], project: HardwareType[]) => planJointHardware(rows, fresh, project, { units: IMPERIAL });

describe('remembered joint hardware in Materials & prices (fu 1032)', () => {
  it('a remembered entry the project has a type for is not a row', () => {
    expect(initialRowsWithLibrary([bis], [], IMPERIAL, [remBis]).map((r) => r.id)).toEqual(['b']);
  });

  it('an entry the project lacks is a library row after the library rows', () => {
    const lib: HardwareType = { id: 'l', name: 'Hinge', packSize: 1, pricePerPack: 2 };
    const rows = initialRowsWithLibrary([bis], [lib], IMPERIAL, [remDom, remBis]);
    expect(rows.map((r) => [r.id, r.source])).toEqual([['b', 'project'], ['l', 'library'], ['rd', 'library']]);
  });

  it('notes: Not in your library, Differs by price, none when equal; the name never differs', () => {
    const rows = initialRowsWithLibrary([bis], [], IMPERIAL, []);
    expect(hardwareRowNotes(rows[0]!, rows, [], IMPERIAL, []).notInLibrary).toBe(true);
    const joint = (e: HardwareType) => hardwareRowNotes(rows[0]!, rows, [], IMPERIAL, [e]);
    expect(joint({ ...remBis, packSize: 100, pricePerPack: 13, weight: 0.01 })).toMatchObject({ notInLibrary: false, differs: true });
    expect(joint({ ...remBis, packSize: 100, pricePerPack: 12, weight: 0.01 })).toMatchObject({ notInLibrary: false, differs: false });
    expect(joint({ ...remBis, name: 'Something else', packSize: 100, pricePerPack: 12, weight: 0.01 }).differs).toBe(false);
    expect(joint({ ...remBis, packSize: 100, pricePerPack: 12, weight: 0.03 }).differs).toBe(true);
  });

  it('a remembered row has no notes', () => {
    const rows = initialRowsWithLibrary([], [], IMPERIAL, [remDom]);
    expect(hardwareRowNotes(rows[0]!, rows, [], IMPERIAL, [remDom])).toEqual({ notInLibrary: false, differs: false, sameNameAsProject: false, libraryClash: false });
  });

  it('Use library version keeps the name and takes pack, price and weight (a biscuit)', () => {
    const rows = initialRowsWithLibrary([{ ...bis, name: 'My biscuits' }], [], IMPERIAL, []);
    const r = libraryVersionOfHardware(rows[0]!, [], IMPERIAL, [remBis]);
    expect(fromDraft(r, IMPERIAL)).toMatchObject({ name: 'My biscuits', packSize: 50, pricePerPack: 9, weight: 0.02, biscuit: '20' });
  });

  it('Use library version never gives a dowel a weight', () => {
    const proj = { ...remDowel, id: 'x', packSize: 10, pricePerPack: 1 };
    const rows = initialRowsWithLibrary([proj], [], IMPERIAL, []);
    const r = libraryVersionOfHardware(rows[0]!, [], IMPERIAL, [{ ...remDowel, weight: 0.5 }]);
    const t = fromDraft(r, IMPERIAL)!;
    expect(t).toMatchObject({ packSize: 50, pricePerPack: 6 });
    expect(t.weight).toBeUndefined();
  });

  it('planJointHardware: a changed project row writes by marker onto the FRESH entry id', () => {
    const rows = edit(initialRowsWithLibrary([bis], [], IMPERIAL, []), 'b', { pricePerPack: '14' });
    const fresh = [{ ...remBis, id: 'fresh-id' }];
    expect(plan(rows, fresh, [bis])).toEqual([{ id: 'fresh-id', name: '#20 biscuits', packSize: 100, pricePerPack: 14, biscuit: '20', weight: 0.01 }]);
  });

  it('planJointHardware: an unchanged project row writes only with Add to library; a new marker gets a new id', () => {
    const rows = initialRowsWithLibrary([bis], [], IMPERIAL, []);
    expect(plan(rows, [], [bis])).toBeNull();
    const added = plan(rows.map((r) => ({ ...r, addToLibrary: true })), [], [bis]) as HardwareType[];
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ name: '#20 biscuits', packSize: 100, pricePerPack: 12, biscuit: '20', weight: 0.01 });
    expect(added[0]!.id).toBeTruthy();
  });

  it('planJointHardware: deleting a remembered row removes it; readFailed and no change give null', () => {
    const rows = initialRowsWithLibrary([], [], IMPERIAL, [remDom, remBis]).map((r) => (r.id === 'rd' ? { ...r, deleted: true } : r));
    expect(plan(rows, [remDom, remBis], [])).toEqual([remBis]);
    expect(planJointHardware(rows, [remDom, remBis], [], { readFailed: true })).toBeNull();
    expect(plan(initialRowsWithLibrary([], [], IMPERIAL, [remDom]), [remDom], [])).toBeNull();
  });

  it('planJointHardware: an edited remembered row updates by marker, appended when gone; a bad price is refused', () => {
    const rows = edit(initialRowsWithLibrary([], [], IMPERIAL, [remDom]), 'rd', { pricePerPack: '16' });
    expect(plan(rows, [{ ...remDom, id: 'other' }], [])).toEqual([{ ...remDom, id: 'other', pricePerPack: 16 }]);
    expect(plan(rows, [], [])).toEqual([{ ...remDom, pricePerPack: 16 }]);
    const bad = edit(initialRowsWithLibrary([], [], IMPERIAL, [remDom]), 'rd', { pricePerPack: 'abc' });
    expect(plan(bad, [remDom], [])).toEqual({ refused: expect.any(String) });
  });

  it('rebase keeps a remembered row while stored, drops it once its entry is gone', () => {
    const rows = initialRowsWithLibrary([], [], IMPERIAL, [remDom]);
    expect(rebaseHardwareRows(rows, [], [], [remDom]).map((r) => r.id)).toEqual(['rd']);
    expect(rebaseHardwareRows(rows, [], [], [])).toEqual([]);
  });

  it('rebase after a failed Save: a rename-only marked row does not switch Add to library on (no entry, or a different entry)', () => {
    const renamed = { ...bis, name: 'My biscuits' };
    const rows = initialRowsWithLibrary([bis], [], IMPERIAL, []);
    expect(rebaseHardwareRows(rows, [renamed], [], [])[0]!.addToLibrary).toBe(false);
    const other = { ...remBis, id: 'rb2', packSize: 50, pricePerPack: 9 };
    expect(rebaseHardwareRows(rows, [renamed], [], [other])[0]!.addToLibrary).toBe(false);
  });

  it('rebase after a failed Save: a changed price keeps its retry until the entry holds it', () => {
    const rows = edit(initialRowsWithLibrary([bis], [], IMPERIAL, []), 'b', { pricePerPack: '14' });
    const saved = { ...bis, pricePerPack: 14 };
    expect(rebaseHardwareRows(rows, [saved], [], [])[0]!.addToLibrary).toBe(true);
    expect(rebaseHardwareRows(rows, [saved], [], [{ ...remBis, packSize: 100, pricePerPack: 14, weight: 0.01 }])[0]!.addToLibrary).toBe(false);
  });
});
