import { describe, expect, it } from 'vitest';
import { writeBackFlat } from './treeEdit';
import { flatDocument } from './tree';
import { createBoard, createDocument } from './document';
import { makeUniqueItem, ungroupItem } from './treeOps';
import { useStore } from '../store/store';
import type { Board, Mortise, RectTenon, SloydDocument } from './types';

/**
 * Apron tenons Task 1's plumbing chains (fu 728): every copy of a part owns its `rectTenons` and `mortises` (equal values, never
 * the source's array or objects), as `treeEdit.miterSlots.test.ts` pins for slots. Each path spreads the part first, so dropping
 * its explicit copy still carries the key, SHARED: before this file, removing any of the four copies below failed no test
 * (mutation probe 2026-12-07). Duplicate also re-mints their ids (inv 33, as tenons).
 */
const RT: RectTenon = { id: 'rt', end: 'min', length: 0.5625, width: 2.25, widthFrom: 'min', widthInset: 0.375, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const MO: Mortise = { id: 'mo', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 7, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.5, depth: 1.25 };
const PART = (): Board => createBoard({ id: 'p', name: 'Rail', length: 20, width: 3, thickness: 1, position: [0, 0, 0], rectTenons: [RT], mortises: [MO] });

const twice = (): SloydDocument => ({
  ...createDocument('T'),
  instances: [0, 1].map((k) => ({ id: `i${k}`, name: `D${k}`, definition: 'd1', position: [k * 30, 0, 0] as [number, number, number], rotation: 0 as const })),
  definitions: [{ id: 'd1', boards: [PART()], instances: [], hardware: [] }],
});
const d1Part = (doc: SloydDocument) => doc.definitions.find((d) => d.id === 'd1')!.boards[0] as Board;

/** `copy` owns both keys: the same values as `source`, never its arrays or its objects. */
function owns(copy: Board, source: Board) {
  for (const k of ['rectTenons', 'mortises'] as const) {
    expect(copy[k]).toEqual(source[k]);
    expect(copy[k]).not.toBe(source[k]);
    expect(copy[k]![0]).not.toBe(source[k]![0]);
  }
}

describe('copies never share a rect tenon or mortise array (fu 728, Task 1)', () => {
  it('Ungroup: the lifted part owns them', () => {
    const r = ungroupItem(twice(), 'i0')!;
    owns(r.doc.boards[0] as Board, d1Part(r.doc));
  });

  it('Make Unique: the copy\'s part owns them', () => {
    const out = makeUniqueItem(twice(), 'i1')!;
    owns(out.definitions.find((d) => d.id === out.instances[1]!.definition)!.boards[0] as Board, d1Part(out));
  });

  it('a split definition (writeBackFlat) owns them', () => {
    const doc = twice();
    const before = flatDocument(doc).boards;
    const out = writeBackFlat(doc, before, before.map((b, k) => (k === 1 ? { ...b, material: 'oak' } : b)));
    expect(out.instances[1]!.definition).not.toBe('d1');
    owns(out.definitions.find((d) => d.id === out.instances[1]!.definition)!.boards[0] as Board, d1Part(out));
  });

  it('Duplicate: the copy owns them under FRESH ids, every other field equal (inv 33)', () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [PART()] });
    useStore.getState().duplicateBoard('p');
    const [src, copy] = useStore.getState().doc.boards as Board[];
    for (const k of ['rectTenons', 'mortises'] as const) {
      expect(copy![k]).not.toBe(src![k]);
      expect(copy![k]![0]!.id).not.toBe(src![k]![0]!.id);
      expect({ ...copy![k]![0]!, id: 'x' }).toEqual({ ...src![k]![0]!, id: 'x' });
    }
  });
});
