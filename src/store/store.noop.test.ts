import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument } from '../document/document';
import { worldParts } from '../document/tree';
import type { CustomMaterial } from '../document/types';

/**
 * A no-op action pushes no undo entry and keeps the redo stack (invariant 4), for linked parts too (code review R3:
 * S1, S4, S6). Each case arranges one redo step first, so a wiped redo stack shows.
 */
const s = () => useStore.getState();

/** Two parts (optionally linked, optionally grouped into one assembly) and one step on the redo stack. */
function setup(opts: { linked: boolean; grouped?: boolean }): string[] {
  s().replaceDocument(createDocument('No-op'));
  s().addBoard();
  s().addBoard();
  const [a, b] = s().doc.boards.map((x) => x.id) as [string, string];
  s().updateBoards([b], { position: [10, 0, 0] });
  if (opts.linked) s().linkBoards([a, b]);
  if (opts.grouped) { s().selectAll(); s().groupSelected(); }
  const ids = worldParts(s().doc).map((p) => p.id);
  s().updateBoards([ids[1]!], { position: [20, 0.5, 0] });
  s().undo();
  return ids;
}

function expectNoOp(run: () => void): void {
  const doc = s().doc;
  const past = s().past.length;
  const future = s().future.length;
  expect(future).toBeGreaterThan(0);
  run();
  expect(s().doc).toBe(doc);
  expect(s().past.length).toBe(past);
  expect(s().future.length).toBe(future);
}

const ARRANGEMENTS = [
  { label: 'plain', linked: false },
  { label: 'linked', linked: true },
  { label: 'linked, in an assembly', linked: true, grouped: true },
];

describe('same-value updateBoards (S1)', () => {
  beforeEach(() => s().replaceDocument(createDocument('No-op')));
  for (const arr of ARRANGEMENTS) {
    describe(arr.label, () => {
      it('every scalar field, one part and both (a name on one only: two parts given one name is a rename)', () => {
        const ids = setup(arr);
        for (const which of [[ids[0]!], ids]) {
          const w = worldParts(s().doc).find((p) => p.id === which[0])!;
          for (const patch of [{ length: w.length }, { width: w.width, thickness: w.thickness }, ...(which.length === 1 ? [{ name: w.name }] : []), { material: w.material },
            { grain: w.grain }, { posture: w.posture }, { cornerRule: w.cornerRule }, { rotation: w.rotation }]) {
            expectNoOp(() => s().updateBoards(which, patch));
          }
        }
      });
      it('a still click on the gizmo (same position inside a gesture)', () => {
        const ids = setup(arr);
        const w = worldParts(s().doc).find((p) => p.id === ids[0])!;
        expectNoOp(() => {
          s().beginGesture();
          s().updateBoard(w.id, { position: [w.position[0], w.position[1], w.position[2]] });
          s().endGesture();
        });
      });
    });
  }
});

describe('same-value updateCut (S4)', () => {
  for (const arr of ARRANGEMENTS) {
    it(arr.label, () => {
      const ids = setup(arr);
      expect(s().addCut(ids[0]!)).toBeNull();
      // re-arm one redo step after the add
      s().updateBoards([ids[1]!], { position: [30, 0, 0] });
      s().undo();
      const cut = worldParts(s().doc).find((p) => p.id === ids[0])!.cuts[0]!;
      expectNoOp(() => { expect(s().updateCut(ids[0]!, cut.id, { depth: cut.depth })).toBeNull(); });
      expectNoOp(() => { expect(s().updateCut(ids[0]!, cut.id, { ...cut })).toBeNull(); });
      expectNoOp(() => { expect(s().updateCut(ids[0]!, cut.id, {})).toBeNull(); });
    });
  }
  it('a real change still writes', () => {
    const ids = setup({ linked: true });
    s().addCut(ids[0]!);
    const cut = worldParts(s().doc).find((p) => p.id === ids[0])!.cuts[0]!;
    const past = s().past.length;
    expect(s().updateCut(ids[0]!, cut.id, { depth: cut.depth / 2 })).toBeNull();
    expect(s().past.length).toBe(past + 1);
    for (const id of ids) expect(worldParts(s().doc).find((p) => p.id === id)!.cuts[0]!.depth).toBe(cut.depth / 2);
  });
});

describe('applyMaterials: an unchanged assignment with an unused copy (S6)', () => {
  const unused: CustomMaterial = { id: 'm-s-unused1', kind: 'solid', label: 'Unused', color: '#123456' } as CustomMaterial;
  for (const arr of ARRANGEMENTS) {
    it(arr.label, () => {
      const ids = setup(arr);
      const mat = worldParts(s().doc)[0]!.material;
      expectNoOp(() => s().applyMaterials([unused], { ids: [ids[0]!], material: mat }));
      expectNoOp(() => s().applyMaterials([unused]));
    });
  }
  it('an assigned new copy is still carried', () => {
    const ids = setup({ linked: false });
    s().applyMaterials([unused], { ids: [ids[0]!], material: unused.id });
    expect(worldParts(s().doc).find((p) => p.id === ids[0])!.material).toBe(unused.id);
    expect(s().doc.materials.map((m) => m.id)).toContain(unused.id);
  });
});
