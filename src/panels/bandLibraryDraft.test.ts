import { describe, expect, it } from 'vitest';
import { BUILT_IN_BAND } from '../document/banding';
import type { BandType, CustomMaterial } from '../document/types';
import { bandRowRefusal, fromDraft, initialBandRows, newBandRow, planBandTypes, type BandRow } from './bandTypesDraft';
import {
  bandRowNotes, initialBandRowsWithLibrary, libraryVersionOfBand, planBandLibrary, rebaseBandRowsWithLibrary, withAddedBandRow,
} from './bandLibraryDraft';

const maple: BandType = { id: 'm', name: 'Maple', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const oak: BandType = { id: 'o', name: 'Oak', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'oak', widthAllowance: 0.0625 };
const tape: BandType = { id: 't', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.4 };
const solids = ['maple', 'oak', 'pine'];
const opts = { solids };
const edit = (r: BandRow, draft: Record<string, string>): BandRow => ({ ...r, draft: { ...r.draft, ...draft } });
const rowsOf = (project: BandType[], library: BandType[]) => initialBandRowsWithLibrary(project, library);
const byId = (rows: BandRow[], id: string) => rows.find((r) => r.id === id)!;
const wood = (id: string): CustomMaterial => ({ id, label: 'x' } as CustomMaterial);

describe('band library rows (fu 399)', () => {
  it('orders project rows, then library-only entries in library order', () => {
    const rows = rowsOf([BUILT_IN_BAND, maple], [oak, maple, tape]);
    expect(rows.map((r) => [r.id, r.source])).toEqual([[BUILT_IN_BAND.id, 'project'], ['m', 'project'], ['o', 'library'], ['t', 'library']]);
    expect(rows.every((r) => !r.addToLibrary)).toBe(true);
    expect(newBandRow('tape', rows).source).toBe('new');
  });
  it('withAddedBandRow lands before the first library row, or last when there is none', () => {
    const rows = rowsOf([maple], [oak]);
    const added = newBandRow('tape', rows);
    expect(withAddedBandRow(rows, added).map((r) => r.id)).toEqual(['m', added.id, 'o']);
    expect(withAddedBandRow(initialBandRows([maple]), added).map((r) => r.id)).toEqual(['m', added.id]);
  });
  it('planBandTypes ignores library rows', () => {
    const rows = rowsOf([maple], [oak]);
    expect(planBandTypes(rows, [maple], { parts: [], solids: new Set(solids) })).toBeNull();
    const edited = rows.map((r) => (r.id === 'm' ? edit(r, { thickness: '3/8' }) : r));
    expect(planBandTypes(edited, [maple], { parts: [], solids: new Set(solids) })).toEqual([{ ...maple, thickness: 0.375 }]);
  });
  it('planBandTypes: a new project row named like a library row is not refused', () => {
    const rows = rowsOf([maple], [oak]);
    const added = edit(newBandRow('tape', rows), { name: 'Oak' });
    const all = withAddedBandRow(rows, added);
    expect(planBandTypes(all, [maple], { parts: [], solids: new Set(solids) })).toEqual([maple, fromDraft(added)]);
  });
  it('libraryVersionOfBand writes the entry exact numbers back (inv 5)', () => {
    const lib: BandType = { ...maple, thickness: 0.2501, widthAllowance: 0.0626 };
    const r = libraryVersionOfBand(rowsOf([maple], [lib])[0]!, [lib]);
    expect(r.original).toBe(maple);
    expect(r.from).toBe(lib);
    expect(fromDraft(r)).toEqual(lib);
    expect(bandRowRefusal(r, [r], { parts: [], solids: new Set(solids) })).toBeNull();
    const t = libraryVersionOfBand(rowsOf([tape], [])[0]!, [{ ...tape, pricePerFoot: 0.4049 }]);
    expect(fromDraft(t)).toEqual({ ...tape, pricePerFoot: 0.4049 });
  });
  it('libraryVersionOfBand leaves a row the library lacks', () => {
    const r = rowsOf([maple], [])[0]!;
    expect(libraryVersionOfBand(r, [oak])).toBe(r);
  });

  describe('notes', () => {
    it('notInLibrary and differs', () => {
      const rows = rowsOf([maple], []);
      expect(bandRowNotes(rows[0]!, rows, [], null)).toMatchObject({ notInLibrary: true, differs: false });
      const lib = rowsOf([maple], [maple]);
      expect(bandRowNotes(lib[0]!, lib, [maple], null)).toMatchObject({ notInLibrary: false, differs: false });
      const priced = rowsOf([tape], [tape]).map((r) => edit(r, { price: '0.55' }));
      expect(bandRowNotes(priced[0]!, priced, [tape], null)).toMatchObject({ differs: true });
    });
    // fu 1039 (ruling: was "the built-in row says nothing, even edited"): the built-in row is a project row like any other, but an
    // UNTOUCHED one never reads Not in your library.
    it('the built-in row: notes as any project row once edited; untouched, no Not in your library', () => {
      const edited = rowsOf([BUILT_IN_BAND], []).map((r) => edit(r, { price: '9', name: 'Maple' }));
      expect(bandRowNotes(edited[0]!, edited, [{ ...maple, id: 'z' }], [])).toEqual({ notInLibrary: true, differs: false, sameNameAsProject: false, libraryClash: true, woodMissing: false, libraryVersionUsable: false });
      const untouched = rowsOf([BUILT_IN_BAND], []);
      expect(bandRowNotes(untouched[0]!, untouched, [], []).notInLibrary).toBe(false);
      const remembered = { ...BUILT_IN_BAND, pricePerFoot: 0.35 };
      expect(bandRowNotes(untouched[0]!, untouched, [remembered], [])).toMatchObject({ differs: true, libraryVersionUsable: true });
      expect(bandRowNotes(untouched[0]!, untouched, [{ ...BUILT_IN_BAND }], []).differs).toBe(false);
    });
    it('libraryVersionUsable: a tape or a wood in solids, not a wood the project lacks', () => {
      const note = (project: BandType, lib: BandType) => {
        const rows = rowsOf([project], [lib]);
        return bandRowNotes(rows[0]!, rows, [lib], null, solids).libraryVersionUsable;
      };
      expect(note(maple, { ...maple, material: 'm-s-x' })).toBe(false);
      expect(note(tape, { ...tape, pricePerFoot: 1 })).toBe(true);
      expect(note(oak, { ...maple, id: 'o', material: 'maple' })).toBe(true);
      expect(note(oak, { ...maple, id: 'o', material: 'm-s-y' })).toBe(false);
      const rows = rowsOf([maple], [{ ...maple, material: 'm-s-y' }]);
      expect(bandRowNotes(rows[0]!, rows, [{ ...maple, material: 'm-s-y' }], null, [...solids, 'm-s-y']).libraryVersionUsable).toBe(true);
    });
    it('sameNameAsProject (case-insensitive, after cleanName) and libraryClash', () => {
      const rows = rowsOf([{ ...maple, id: 'p', name: 'Maple' }], [{ ...oak, name: 'MAPLE' }]);
      expect(bandRowNotes(rows[1]!, rows, [rows[1]!.original!], null).sameNameAsProject).toBe(true);
      expect(bandRowNotes(rows[0]!, rows, [rows[1]!.original!], null).libraryClash).toBe(true);
      expect(bandRowNotes(rows[0]!, rows, [rows[1]!.original!], null).sameNameAsProject).toBe(false);
      const arrow = rowsOf([{ ...maple, id: 'p', name: 'A>B' }], [{ ...oak, name: 'a›b' }]);
      expect(bandRowNotes(arrow[1]!, arrow, [arrow[1]!.original!], null).sameNameAsProject).toBe(true);
    });
    it('woodMissing: a custom solid absent from a readable wood library', () => {
      const custom = { ...maple, material: 'm-s-x' };
      const rows = rowsOf([custom], []);
      expect(bandRowNotes(rows[0]!, rows, [], []).woodMissing).toBe(true);
      expect(bandRowNotes(rows[0]!, rows, [], [wood('m-s-x')]).woodMissing).toBe(false);
      expect(bandRowNotes(rows[0]!, rows, [], null).woodMissing).toBe(false);
      const plain = rowsOf([maple], []);
      expect(bandRowNotes(plain[0]!, plain, [], []).woodMissing).toBe(false);
      expect(bandRowNotes(edit(rows[0]!, { material: 'maple' }), rows, [], []).woodMissing).toBe(false);
    });
  });

  describe('planBandLibrary', () => {
    it('unchanged and readFailed plan nothing', () => {
      expect(planBandLibrary(rowsOf([maple], [maple, oak]), [maple, oak], [maple], opts)).toBeNull();
      const rows = rowsOf([maple], []);
      expect(planBandLibrary(rows, [], [maple], { ...opts, readFailed: true })).toBeNull();
    });
    it('a new project row is appended; an edited project row updates in place; Add to library writes', () => {
      const added = newBandRow('tape', rowsOf([maple], [oak]));
      expect(planBandLibrary([...rowsOf([maple], [oak]), added], [oak], [maple], opts)).toEqual([oak, fromDraft(added)]);
      const rows = rowsOf([oak, maple], [oak]).map((r) => (r.id === 'o' ? edit(r, { thickness: '3/8' }) : r));
      expect(planBandLibrary(rows, [oak], [oak, maple], opts)).toEqual([{ ...oak, thickness: 0.375 }]);
      const add = rowsOf([maple], []).map((r) => ({ ...r, addToLibrary: true }));
      expect(planBandLibrary(add, [], [maple], opts)).toEqual([maple]);
    });
    // fu 1039 (ruling: was "the built-in is never written"): an edited built-in is remembered under its own id.
    it('an edited built-in is written under its id; an untouched one is not', () => {
      const edited = rowsOf([BUILT_IN_BAND], []).map((r) => edit(r, { price: '1.25' }));
      expect(planBandLibrary(edited, [], [BUILT_IN_BAND], opts)).toEqual([{ ...BUILT_IN_BAND, pricePerFoot: 1.25 }]);
      expect(planBandLibrary(rowsOf([BUILT_IN_BAND], []), [], [BUILT_IN_BAND], opts)).toBeNull();
      const priced = { ...BUILT_IN_BAND, pricePerFoot: 0.5 };
      const taken = rowsOf([priced], []).map((r) => ({ ...r, addToLibrary: true }));
      expect(planBandLibrary(taken, [], [priced], opts)).toEqual([priced]);
    });
    it('an edited project row clashing with a different entry is skipped; with Add to library it is refused', () => {
      const clashing: BandType = { ...oak, id: 'o2', name: 'Maple' };
      const rows = rowsOf([oak], [clashing]).map((r) => (r.id === 'o' ? edit(r, { name: 'Maple', thickness: '3/8' }) : r));
      expect(planBandLibrary(rows, [clashing], [oak], opts)).toBeNull();
      const add = rows.map((r) => ({ ...r, addToLibrary: true }));
      expect(planBandLibrary(add, [clashing], [oak], opts)).toEqual({ refused: 'Your library already has a band type called "Maple" — rename one first.' });
    });
    it('a library row edited is upserted, deleted is removed', () => {
      const rows = rowsOf([maple], [oak, tape]);
      const edited = rows.map((r) => (r.id === 'o' ? edit(r, { thickness: '3/8' }) : r));
      expect(planBandLibrary(edited, [oak, tape], [maple], opts)).toEqual([{ ...oak, thickness: 0.375 }, tape]);
      const gone = rows.map((r) => (r.id === 'o' ? { ...r, deleted: true } : r));
      expect(planBandLibrary(gone, [oak, tape], [maple], opts)).toEqual([tape]);
    });
    it('a library row with an empty name is refused', () => {
      const rows = rowsOf([maple], [oak]).map((r) => (r.id === 'o' ? edit(r, { name: ' ' }) : r));
      expect(planBandLibrary(rows, [oak], [maple], opts)).toEqual({ refused: 'Give the band type a name.' });
    });
    it('a library row of a wood no project knows is judged with its original wood allowed', () => {
      const custom = { ...oak, material: 'm-s-x' };
      const rows = rowsOf([maple], [custom]).map((r) => (r.id === 'o' ? edit(r, { thickness: '3/8' }) : r));
      expect(planBandLibrary(rows, [custom], [maple], opts)).toEqual([{ ...custom, thickness: 0.375 }]);
      const swapped = rows.map((r) => (r.id === 'o' ? edit(r, { material: 'm-s-y' }) : r));
      expect(planBandLibrary(swapped, [custom], [maple], opts)).toEqual({ refused: 'Edging comes from solid wood.' });
    });
    it('rename swap: a library row renamed onto another entry is refused', () => {
      const other: BandType = { ...maple, id: 'b', name: 'B' };
      const a: BandType = { ...oak, id: 'a', name: 'A' };
      const rows = rowsOf([other], [other, a]).map((r) => (r.id === 'a' ? edit(r, { name: 'B' }) : r));
      expect(planBandLibrary(rows, [other, a], [other], opts)).toEqual({ refused: 'Your library already has a band type called "B" — rename one first.' });
    });
    it('stored case variants untouched are not refused', () => {
      const lower = { ...oak, id: 'l', name: 'tape' };
      const rows = rowsOf([maple], [tape, lower]);
      expect(planBandLibrary(rows, [tape, lower], [maple], opts)).toBeNull();
      const priced = rows.map((r) => (r.id === 't' ? edit(r, { price: '0.5' }) : r));
      expect(planBandLibrary(priced, [tape, lower], [maple], opts)).toEqual({ refused: 'Your library already has a band type called "tape" — rename one first.' });
    });
  });

  describe('rebase', () => {
    it('a row the project took but the library lacks keeps Add to library', () => {
      const rows = rowsOf([], []).concat([{ ...newBandRow('tape', []), addToLibrary: true }]);
      const t = fromDraft(rows[0]!)!;
      const out = rebaseBandRowsWithLibrary(rows, [t], []);
      expect(out[0]).toMatchObject({ source: 'project', original: t, addToLibrary: true });
    });
    it('Add to library clears once the library holds the same entry', () => {
      const rows = rowsOf([maple], []).map((r) => ({ ...r, addToLibrary: true }));
      expect(rebaseBandRowsWithLibrary(rows, [maple], [maple])[0]!.addToLibrary).toBe(false);
    });
    it('a library row whose entry is gone leaves', () => {
      const rows = rowsOf([maple], [oak]);
      expect(rebaseBandRowsWithLibrary(rows, [maple], []).map((r) => r.id)).toEqual(['m']);
    });
    it('a deleted project row whose id the library holds becomes a library row, not deleted', () => {
      const rows = rowsOf([maple], [maple]).map((r) => ({ ...r, deleted: true }));
      const out = rebaseBandRowsWithLibrary(rows, [], [maple]);
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ source: 'library', original: maple, deleted: false, addToLibrary: false });
    });
    it('a library row whose entry changed takes the stored entry as its original', () => {
      const changed = { ...oak, thickness: 0.375 };
      const out = rebaseBandRowsWithLibrary(rowsOf([maple], [oak]), [maple], [maple, changed]);
      expect(byId(out, 'o')).toMatchObject({ source: 'library', original: changed });
    });
    it('an unsaved new row stays', () => {
      const n = newBandRow('solid', []);
      expect(rebaseBandRowsWithLibrary([n], [], [])).toEqual([n]);
    });
  });
});
