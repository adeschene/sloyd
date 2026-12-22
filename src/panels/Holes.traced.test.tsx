import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { applyDowels, dowelPlan } from '../document/dowelledMiters';
import { createBoard, createDocument, type AngleCut, type Board, type HoleRow } from '../document/document';
import { boxParts } from '../document/splineFixtures';
import { worldParts } from '../document/tree';
import { Properties } from './Properties';

// fu 820: a bore entering a cut at an angle says why its First at and In from differ from the line's place on the cut.
const DEPTH_ONLY = /^Depth is measured from the square end/;
const NOTE = /Depth, First at and In from are measured from the square end/;
const open = (boards: Board[], id: string) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards });
  useStore.getState().selectBoard(id);
  render(<Properties />);
};
afterEach(cleanup);

it('a dowelled miter: one note per bore, under a line that gives the place on the cut', () => {
  const doc = { ...createDocument('T'), boards: boxParts(0.75) };
  const p = dowelPlan(doc, worldParts(doc).map((b) => b.id), { diameter: null, count: null, depth: null });
  if (typeof p === 'string') throw new Error(p);
  const after = applyDowels(doc, p).boards as Board[];
  open(after, after[0]!.id);
  expect(after[0]!.holes.length).toBeGreaterThan(0);
  expect(screen.getAllByText(NOTE)).toHaveLength(after[0]!.holes.length);
  expect(screen.getAllByText(/from the long point/)).toHaveLength(after[0]!.holes.length);
});
it('a bore square to the end through a cut: Depth alone; a tilted one in a plain face: no note', () => {
  const T12 = Math.tan((12 * Math.PI) / 180);
  const miter: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
  const row: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1.5, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
  // Its place is true at the cut, its depth is not.
  open([createBoard({ id: 'r', length: 20, width: 3, thickness: 0.75, angleCuts: [miter], holes: [row] })], 'r');
  expect(screen.queryByText(NOTE)).toBeNull();
  expect(screen.getAllByText(DEPTH_ONLY)).toHaveLength(1);
  expect(screen.getByText(/deep from the end cut/)).toBeInTheDocument();
  cleanup();
  open([createBoard({ id: 's', length: 20, width: 3, thickness: 1.5, holes: [{ ...row, face: 'thickness', along: 'length', station: 8, inset: 1.5, depth: 0.5, tiltAlong: 0.2 }] })], 's');
  expect(screen.queryByText(NOTE)).toBeNull();
  expect(screen.queryByText(DEPTH_ONLY)).toBeNull();
});
