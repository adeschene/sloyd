import { describe, expect, it } from 'vitest';
import { hardwareRowRefusal, newHardwareRow, planHardwareTypes, rebaseHardwareRows } from './hardwareTypesDraft';
import { hardwareRowNotes, initialRowsWithLibrary, planHardwareLibrary, libraryVersionOfHardware, withAddedHardwareRow } from './hardwareLibraryDraft';
import type { HardwareType } from '../document/types';
import { IMPERIAL } from '../units/length';

const hinge: HardwareType = { id: 'h', name: 'Hinge', packSize: 2, pricePerPack: 3.5 };
const pull: HardwareType = { id: 'p', name: 'Pull', packSize: 1, pricePerPack: 4, weight: 0.25 };
const dowelT: HardwareType = { id: 'd', name: 'Dowel 8', packSize: 50, pricePerPack: 6, dowel: 8 };
const none = { usedBy: () => 0 };
const edit = (rows: ReturnType<typeof initialRowsWithLibrary>, id: string, patch: Record<string, string>) =>
  rows.map((r) => (r.id === id ? { ...r, draft: { ...r.draft, ...patch } } : r));
const clashText = (n: string) => `Your library already has a hardware type called "${n}" — rename one first.`;

describe('the hardware library rows (hardware library spec §2)', () => {
  it('rows: the project\'s, then library-only types by id', () => {
    const rows = initialRowsWithLibrary([hinge], [pull, hinge]);
    expect(rows.map((r) => [r.id, r.source])).toEqual([['h', 'project'], ['p', 'library']]);
  });

  it('notes: not in library, differs, same name as project, library clash', () => {
    const rows = initialRowsWithLibrary([hinge], [pull]);
    expect(hardwareRowNotes(rows[0]!, rows, [pull])).toEqual({ notInLibrary: true, differs: false, sameNameAsProject: false, libraryClash: false });
    expect(hardwareRowNotes(rows[0]!, rows, [{ ...hinge, pricePerPack: 5 }]).differs).toBe(true);
    expect(hardwareRowNotes(rows[0]!, rows, [hinge]).differs).toBe(false);
    const same = initialRowsWithLibrary([hinge], [{ ...pull, name: 'hinge' }]);
    expect(hardwareRowNotes(same[1]!, same, [{ ...pull, name: 'hinge' }]).sameNameAsProject).toBe(true);
    expect(hardwareRowNotes(same[0]!, same, [{ ...pull, name: 'hinge' }]).libraryClash).toBe(true);
    expect(hardwareRowNotes(same[1]!, same, [{ ...pull, name: 'hinge' }]).libraryClash).toBe(false);
  });

  it('a marked row has no hardware-library notes and is never in the hardware library plan', () => {
    const rows = initialRowsWithLibrary([dowelT], []);
    // The hardware library never notes a marked row: its remembered price is the joint store's (jointHardwareDraft.test.ts).
    expect(hardwareRowNotes(rows[0]!, rows, [], IMPERIAL, [dowelT])).toEqual({ notInLibrary: false, differs: false, sameNameAsProject: false, libraryClash: false });
    expect(planHardwareLibrary(edit(rows, 'd', { pricePerPack: '9' }).map((r) => ({ ...r, addToLibrary: true })), [], [dowelT])).toBeNull();
  });

  it('editing a project row\'s price updates the library', () => {
    const rows = edit(initialRowsWithLibrary([hinge], [hinge]), 'h', { pricePerPack: '5' });
    expect(planHardwareLibrary(rows, [hinge], [hinge])).toEqual([{ ...hinge, pricePerPack: 5 }]);
  });

  it('a new project row is appended to the library', () => {
    const rows = [...initialRowsWithLibrary([hinge], [hinge]), newHardwareRow({ name: 'Pull', packSize: 1 }, [])];
    expect(planHardwareLibrary(rows, [hinge], [hinge])).toEqual([hinge, { id: rows[1]!.id, name: 'Pull', packSize: 1, pricePerPack: null }]);
  });

  it('a new row named like a different library entry is skipped (not refused); Add to library refuses', () => {
    const rows = [...initialRowsWithLibrary([], [pull]), newHardwareRow({ name: 'Pull', packSize: 1 }, [])];
    expect(hardwareRowNotes(rows[1]!, rows, [pull]).libraryClash).toBe(true);
    expect(planHardwareLibrary(rows, [pull], [])).toBeNull();
    const flagged = rows.map((r, i) => (i === 1 ? { ...r, addToLibrary: true } : r));
    expect(planHardwareLibrary(flagged, [pull], [])).toEqual({ refused: clashText('Pull') });
  });

  it('Add to library on a project row writes it', () => {
    const rows = initialRowsWithLibrary([hinge], []).map((r) => ({ ...r, addToLibrary: true }));
    expect(planHardwareLibrary(rows, [], [hinge])).toEqual([hinge]);
  });

  it('editing a library row updates the library and leaves the project plan alone', () => {
    const rows = edit(initialRowsWithLibrary([hinge], [pull]), 'p', { pricePerPack: '6' });
    expect(planHardwareLibrary(rows, [pull], [hinge])).toEqual([{ ...pull, pricePerPack: 6 }]);
    expect(planHardwareTypes(rows, [hinge], none)).toBeNull();
  });

  it('deleting a library row removes it; two entries sharing a name refuse', () => {
    const rows = initialRowsWithLibrary([], [pull, hinge]);
    expect(planHardwareLibrary(rows.map((r) => (r.id === 'p' ? { ...r, deleted: true } : r)), [pull, hinge], [])).toEqual([hinge]);
    expect(planHardwareLibrary(edit(rows, 'p', { name: 'HINGE' }), [pull, hinge], [])).toEqual({ refused: clashText('Hinge') });
  });

  it('nothing changed, or a failed read, plans nothing', () => {
    expect(planHardwareLibrary(initialRowsWithLibrary([hinge], [hinge, pull]), [hinge, pull], [hinge])).toBeNull();
    const rows = edit(initialRowsWithLibrary([], [pull]), 'p', { pricePerPack: '9' });
    expect(planHardwareLibrary(rows, [pull], [], { readFailed: true })).toBeNull();
  });

  it('a library row\'s own field refusal is reported', () => {
    const rows = edit(initialRowsWithLibrary([], [pull]), 'p', { packSize: '0' });
    expect(planHardwareLibrary(rows, [pull], [])).toEqual({ refused: hardwareRowRefusal(rows[0]!, [rows[0]!], none) });
  });

  it('library rows stay out of the project\'s list, even when they clash by name', () => {
    const rows = initialRowsWithLibrary([hinge], [{ ...pull, name: 'Hinge' }]);
    expect(planHardwareTypes(rows, [hinge], none)).toBeNull();
  });

  it('an untouched library row writes its stored numbers back exactly (inv 5)', () => {
    const odd: HardwareType = { id: 'o', name: 'Odd', packSize: 3, pricePerPack: 1.23456789, weight: 0.123456789 };
    const rows = edit(initialRowsWithLibrary([], [odd]), 'o', { name: 'Odd two' });
    expect(planHardwareLibrary(rows, [odd], [])).toEqual([{ ...odd, name: 'Odd two' }]);
  });

  it('Use library version keeps the project original, takes the entry exactly, and writes the project', () => {
    const lib: HardwareType = { ...hinge, name: 'Hinge L', pricePerPack: 1.23456789 };
    const rows = initialRowsWithLibrary([hinge], [lib]).map((r) => libraryVersionOfHardware(r, [lib]));
    expect(rows[0]!.original).toBe(hinge);
    expect(planHardwareTypes(rows, [hinge], none)).toEqual([lib]);
    expect(planHardwareLibrary(rows, [lib], [hinge])).toBeNull();
  });

  it('rebase: a written library delete leaves, a written library row takes its new original, a project row the library lacks keeps its intent', () => {
    const fresh = newHardwareRow({ name: 'Glide', packSize: 4 }, []);
    const rows = [...initialRowsWithLibrary([hinge], [pull]), fresh];
    const stored = { id: fresh.id, name: 'Glide', packSize: 4, pricePerPack: null };
    expect(rebaseHardwareRows(rows, [hinge, stored], []).map((r) => r.id)).toEqual(['h', fresh.id]);
    const lib2 = { ...pull, packSize: 9 };
    const next = rebaseHardwareRows(rows, [hinge, stored], [lib2]);
    expect(next[1]).toMatchObject({ source: 'library', original: lib2 });
    expect(next[2]).toMatchObject({ source: 'project', original: stored, addToLibrary: true });
    expect(next[0]!.addToLibrary).toBe(false);
  });
});

describe('fix round 1 (review)', () => {
  it('a added row lands before the library rows', () => {
    const rows = initialRowsWithLibrary([hinge], [pull]);
    const fresh = newHardwareRow({ name: 'Glide', packSize: 4 }, rows);
    expect(withAddedHardwareRow(rows, fresh).map((r) => r.source)).toEqual(['project', 'new', 'library']);
    expect(withAddedHardwareRow(withAddedHardwareRow(rows, fresh), newHardwareRow({ name: 'Screw', packSize: 1 }, rows)).map((r) => r.source)).toEqual(['project', 'new', 'new', 'library']);
  });
  it('a deleted project row the library holds becomes a live library row on rebase; a retry leaves the library entry', () => {
    const rows = initialRowsWithLibrary([hinge], [hinge]).map((r) => ({ ...r, deleted: true }));
    const next = rebaseHardwareRows(rows, [], [hinge]);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ source: 'library', deleted: false });
    expect(planHardwareLibrary(next, [hinge], [])).toBeNull();
  });
  it('a library row\'s own failed delete stays deleted on rebase', () => {
    const rows = initialRowsWithLibrary([], [pull]).map((r) => ({ ...r, deleted: true }));
    expect(rebaseHardwareRows(rows, [], [pull])[0]!.deleted).toBe(true);
  });
});

describe('final review fixes', () => {
  const lower: HardwareType = { id: 'h2', name: 'hinge', packSize: 1, pricePerPack: null };
  it('stored case-variant library names do not refuse a Save; adding another variant does', () => {
    const lib = [hinge, lower];
    const rows = edit(initialRowsWithLibrary([], lib), 'p', {});
    expect(planHardwareLibrary(rows, lib, [])).toBeNull();
    const priced = edit(initialRowsWithLibrary([], [...lib, pull]), 'p', { pricePerPack: '9' });
    expect(planHardwareLibrary(priced, [...lib, pull], [])).toEqual([hinge, lower, { ...pull, pricePerPack: 9 }]);
    const added = [...initialRowsWithLibrary([], lib), { ...newHardwareRow({ name: 'HINGE', packSize: 1 }, []), addToLibrary: true }];
    expect(planHardwareLibrary(added, lib, [])).toEqual({ refused: clashText('HINGE') });
  });
  it('rebase keeps a deleted project row deleted when its type survives', () => {
    const rows = initialRowsWithLibrary([hinge], []).map((r) => ({ ...r, deleted: true }));
    expect(rebaseHardwareRows(rows, [hinge], [])[0]).toMatchObject({ source: 'project', deleted: true });
  });
});

describe('a bolt declaration is not a library difference (fu 1093 review)', () => {
  // The preset declares the bolt on a type it adopted from (or reused after) a library entry with no declaration: the library is a
  // price store, so the row must not read "Differs" for a field the dialog never shows, which "Use library version" cannot clear.
  const lib: HardwareType = { id: 'L1', name: '5/16" × 1" hex bolts', packSize: 10, pricePerPack: 5 };
  const proj: HardwareType = { ...lib, bolt: { size: '5/16', length: 1 } };
  it('no Differs note for the declaration alone', () => {
    const rows = initialRowsWithLibrary([proj], [lib]);
    expect(hardwareRowNotes(rows[0]!, rows, [lib]).differs).toBe(false);
  });
  it('a price difference still reads Differs', () => {
    const rows = initialRowsWithLibrary([{ ...proj, pricePerPack: 6 }], [lib]);
    expect(hardwareRowNotes(rows[0]!, rows, [lib]).differs).toBe(true);
  });
});
