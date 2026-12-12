import { describe, expect, it } from 'vitest';
import type { BandType, CustomMaterial, HardwareType } from '../document/types';
import { initialRows, planSave, rebaseRows, rowNotes, type Row } from './materialsDraft';
import { rebaseHardwareRows } from './hardwareTypesDraft';
import { hardwareRowNotes, initialRowsWithLibrary, planHardwareLibrary } from './hardwareLibraryDraft';
import { bandRowNotes, initialBandRowsWithLibrary, planBandLibrary, rebaseBandRowsWithLibrary } from './bandLibraryDraft';
import type { BandRow } from './bandTypesDraft';
import { libraryClash, plannedLibraryNames } from './libraryNames';

// fu 1042: Add to library is judged against the library as THIS dialog's library rows leave it, never the stored names alone.
// Each library: a library entry renamed (or deleted) in the dialog frees its old name for a project row's Add to library.

const key = (n: string) => n.trim().toLowerCase();

describe('plannedLibraryNames', () => {
  const lib = [{ id: 'a', name: 'Tape' }, { id: 'b', name: 'Edge' }];
  const rows = (over: Partial<{ id: string; source: string; deleted: boolean; name: string }>[]) =>
    over.map((o) => ({ id: 'a', source: 'library', deleted: false, name: '', ...o }));
  it('takes a library row\'s draft name, drops a deleted one, keeps a stored entry with no library row', () => {
    const planned = plannedLibraryNames(lib, rows([{ id: 'a', name: 'Tape 2' }, { id: 'b', deleted: true, name: 'Edge' }]), (e) => e.name, (r) => r.name);
    expect(planned).toEqual([{ id: 'a', name: 'Tape 2' }]);
    expect(plannedLibraryNames(lib, rows([]), (e) => e.name, (r) => r.name)).toEqual(lib);
  });
  it('ignores a project row of the same id (its write is conditional)', () => {
    const planned = plannedLibraryNames(lib, rows([{ id: 'a', source: 'project', name: 'Other' }]), (e) => e.name, (r) => r.name);
    expect(planned[0]).toEqual({ id: 'a', name: 'Tape' });
  });
  it('never clashes with itself or on an empty key', () => {
    expect(libraryClash([{ id: 'a', name: 'Tape' }], 'a', 'tape', key)).toBe(false);
    expect(libraryClash([{ id: 'a', name: '' }], 'x', '', key)).toBe(false);
    expect(libraryClash([{ id: 'a', name: 'Tape' }], 'x', 'tape', key)).toBe(true);
  });
});

describe('bands (fu 1042)', () => {
  const libTape: BandType = { id: 'lt', name: 'Maple tape', kind: 'tape', thickness: 0, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.3 };
  const projTape: BandType = { id: 'pt', name: 'Maple tape', kind: 'tape', thickness: 0, lengthAllowance: 0.5, tapeWidth: 0.75, pricePerFoot: 0.5 };
  const setup = () => {
    let rows = initialBandRowsWithLibrary([projTape], [libTape]);
    rows = rows.map((r): BandRow => (r.id === 'lt' ? { ...r, draft: { ...r.draft, name: 'Maple tape old' } } : r.id === 'pt' ? { ...r, addToLibrary: true } : r));
    return rows;
  };
  it('a library rename frees its name: no note, and the plan writes both', () => {
    const rows = setup();
    expect(bandRowNotes(rows.find((r) => r.id === 'pt')!, rows, [libTape], null).libraryClash).toBe(false);
    const next = planBandLibrary(rows, [libTape], [projTape], { solids: [] });
    expect(next).toEqual([{ ...libTape, name: 'Maple tape old' }, projTape]);
  });
  it('a library delete frees its name too', () => {
    const rows = setup().map((r): BandRow => (r.id === 'lt' ? { ...r, draft: { ...r.draft, name: 'Maple tape' }, deleted: true } : r));
    expect(planBandLibrary(rows, [libTape], [projTape], { solids: [] })).toEqual([projTape]);
  });
  it('with no rename the stored name still refuses', () => {
    const rows = initialBandRowsWithLibrary([projTape], [libTape]).map((r): BandRow => (r.id === 'pt' ? { ...r, addToLibrary: true } : r));
    expect(planBandLibrary(rows, [libTape], [projTape], { solids: [] })).toEqual({ refused: 'Your library already has a band type called "Maple tape" — rename one first.' });
  });
  it('a retry after a failed write keeps the Add to library intent (rebase reads the same view)', () => {
    const [out] = rebaseBandRowsWithLibrary(setup(), [projTape], [libTape]).filter((r) => r.id === 'pt');
    expect(out!.addToLibrary).toBe(true);
  });
});

describe('hardware (fu 1042)', () => {
  const libHinge: HardwareType = { id: 'lh', name: 'Hinge', packSize: 2, pricePerPack: 3 };
  const projHinge: HardwareType = { id: 'ph', name: 'Hinge', packSize: 4, pricePerPack: 5 };
  const setup = () => initialRowsWithLibrary([projHinge], [libHinge])
    .map((r) => (r.id === 'lh' ? { ...r, draft: { ...r.draft, name: 'Hinge old' } } : r.id === 'ph' ? { ...r, addToLibrary: true } : r));
  it('a library rename frees its name: no note, and the plan writes both', () => {
    const rows = setup();
    expect(hardwareRowNotes(rows.find((r) => r.id === 'ph')!, rows, [libHinge]).libraryClash).toBe(false);
    expect(planHardwareLibrary(rows, [libHinge], [projHinge])).toEqual([{ ...libHinge, name: 'Hinge old' }, projHinge]);
  });
  it('a retry after a failed write keeps the Add to library intent', () => {
    const out = rebaseHardwareRows(setup(), [projHinge], [libHinge]).find((r) => r.id === 'ph')!;
    expect(out.addToLibrary).toBe(true);
  });
});

describe('materials (fu 1042)', () => {
  const libAsh: CustomMaterial = { id: 'm-s-lib1', label: 'Ash', color: '#ccbb99', kind: 'solid' };
  const projAsh: CustomMaterial = { id: 'm-s-prj1', label: 'Ash', color: '#d8c8a8', kind: 'solid' };
  const setup = (): Row[] => initialRows([projAsh], [libAsh])
    .map((r) => (r.id === libAsh.id ? { ...r, draft: { ...r.draft, label: 'Ash old' } } : r.id === projAsh.id ? { ...r, addToLibrary: true } : r));
  it('a library rename frees its label: no note, and the plan writes both', () => {
    const rows = setup();
    expect(rowNotes(rows.find((r) => r.id === projAsh.id)!, rows, [libAsh]).libraryLabelClash).toBe(false);
    const out = planSave({ rows, library: [libAsh], libraryWritable: true, assignIds: null, locked: false });
    expect('refused' in out ? out.refused : out.library?.map((m) => m.label)).toEqual(['Ash old', 'Ash']);
  });
  it('with no rename the stored label still refuses', () => {
    const rows = initialRows([projAsh], [libAsh]).map((r) => (r.id === projAsh.id ? { ...r, addToLibrary: true } : r));
    const out = planSave({ rows, library: [libAsh], libraryWritable: true, assignIds: null, locked: false });
    expect(out).toEqual({ refused: 'Your library already has a material called "Ash" — rename one first.' });
  });
  it('a retry after a failed write keeps the Add to library intent', () => {
    const out = rebaseRows(setup(), [projAsh], [libAsh]).find((r) => r.id === projAsh.id)!;
    expect(out.addToLibrary).toBe(true);
  });
});
