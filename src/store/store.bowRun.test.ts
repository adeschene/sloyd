import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import { bowCurve, bowFields } from '../document/curves';
import { bowOnRun } from '../document/curvePlace';
import type { Board, Cut, CutFrom, Dimension } from '../document/document';

let n = 0;
const cut = (face: Dimension, from: CutFrom, across: Dimension, offset: number, width: number, depth: number): Cut =>
  ({ id: `k${++n}`, face, from, across, offset, width, depth, stopMin: 0, stopMax: 0 });
const tenon = (at: number): Cut[] => [
  cut('thickness', 'min', 'width', at, 1, 0.125), cut('thickness', 'max', 'width', at, 1, 0.125),
  cut('width', 'min', 'thickness', at, 1, 0.5), cut('width', 'max', 'thickness', at, 1, 0.5),
];
const FIELDS = { through: 'thickness', along: 'length', side: 'min', rise: 0.3 } as const;

describe('a Rise edit through the store (fu 417, Review Focus 5)', () => {
  it('re-committing the same Rise on a Bow already on the run pushes no undo entry', () => {
    const stored = bowCurve({ ...FIELDS, span: 17.3, start: 0.85 });
    const b: Board = { ...createBoard({ id: 'a', name: 'Rail', length: 19, width: 3.5, thickness: 0.75, material: 'oak' }), cuts: [...tenon(0).map((c) => ({ ...c, width: 0.85 })), ...tenon(18.15).map((c) => ({ ...c, width: 0.85 }))], curves: [{ id: 'cv', ...stored }] };
    useStore.setState({ doc: { ...createDocument('T'), boards: [b] }, selectedIds: [], past: [], future: [], gesturing: false, gestureSnapshotTaken: false });
    const board = worldParts(useStore.getState().doc)[0]!;
    const f = bowFields(board.curves[0]!, board)!;
    expect(useStore.getState().updateCurve('a', 'cv', bowOnRun({ ...f, rise: f.rise }, board, f))).toBeNull();
    expect(useStore.getState().past.length).toBe(0);
    // A real change still records one entry.
    useStore.getState().updateCurve('a', 'cv', bowOnRun({ ...f, rise: 0.4 }, board, f));
    expect(useStore.getState().past.length).toBe(1);
  });
});
