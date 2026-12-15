import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow, SloydDocument } from '../document/types';
import { worldParts } from '../document/tree';

// fu 572, far-side counterbore spec §3, §4: the store's refusals, each decided before edit().
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const R: HoleRow = {
  id: 'h', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min',
  station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8,
};
const EXIT = { exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2 } as const;
const RX: HoleRow = { ...R, ...EXIT };
const load = (row: HoleRow) => setup({ ...createDocument('T'), boards: [createBoard({ id: 'p', length: 30, width: 11.25, thickness: 1.5, holes: [row] })] });
const stored = () => (worldParts(s().doc).find((b) => b.id === 'p') as Board).holes[0]!;
const { id: _i, ...plain } = R;
const refused = (next: Omit<HoleRow, 'id'>, sentence: string) => {
  const before = s().doc;
  expect(s().updateHoleRow('p', 'h', next)).toBe(sentence);
  expect(s().doc).toBe(before);
};

describe('exit-head store refusals', () => {
  beforeEach(() => load(RX));
  it('making an exit row blind is refused', () => refused({ ...RX, depth: 1 }, 'Remove the far-side counterbore before making the hole blind.'));
  it('removing the head of an exit row is refused', () => {
    const { head: _h, headDiameter: _d, headDepth: _e, ...headless } = RX;
    refused({ ...headless, head: undefined, headDiameter: undefined, headDepth: undefined }, 'Remove the far-side counterbore before removing the head.');
  });
  it('a narrow exit diameter is refused', () => refused({ ...RX, exitHeadDiameter: 3 / 16 }, 'The far counterbore must be wider than the hole.'));
  it('changing the head to a countersink keeps the exit', () => {
    const { headDepth: _e, plug: _p, ...rest } = RX;
    expect(s().updateHoleRow('p', 'h', { ...rest, head: 'countersink', headAngle: 82 })).toBeNull();
    expect(stored().head).toBe('countersink');
    expect(stored().exitHead).toBe('counterbore');
  });
});

describe('adding exit keys', () => {
  it('on a blind headed row: EXIT_NOT_THROUGH', () => {
    load({ ...R, depth: 1 });
    refused({ ...R, depth: 1, ...EXIT }, 'Only a through hole can be counterbored on the far side.');
  });
  it('on a headless through row: EXIT_NEEDS_HEAD', () => {
    const { head: _h, headDiameter: _d, headDepth: _e, ...headless } = R;
    load(headless);
    refused({ ...headless, ...EXIT }, 'Add a counterbore or countersink at the mouth first, or drill from the other face.');
  });
  it('a legal exit is stored on a headed through row', () => {
    load(R);
    expect(s().updateHoleRow('p', 'h', { ...plain, ...EXIT })).toBeNull();
    expect(stored().exitHeadDepth).toBe(1 / 2);
  });
});

describe('addHoleRows', () => {
  beforeEach(() => load(R));
  it('stores a legal exit row', () => {
    expect(s().addHoleRows('p', [{ ...plain, station: 8, ...EXIT }])).toBeNull();
    const b = worldParts(s().doc).find((x) => x.id === 'p') as Board;
    expect(b.holes[1]!.exitHeadDiameter).toBe(7 / 8);
  });
  it('explicit undefined exit keys store no keys (storedHead)', () => {
    expect(s().addHoleRows('p', [{ ...plain, station: 8, exitHead: undefined, exitHeadDiameter: undefined, exitHeadDepth: undefined }])).toBeNull();
    const b = worldParts(s().doc).find((x) => x.id === 'p') as Board;
    expect(Object.keys(b.holes[1]!).some((k) => k.startsWith('exit'))).toBe(false);
  });
  it('an exit on a blind new row is refused', () => {
    const before = s().doc;
    expect(s().addHoleRows('p', [{ ...plain, depth: 1, ...EXIT }])).toBe('Only a through hole can be counterbored on the far side.');
    expect(s().doc).toBe(before);
  });
});

describe('Through off on a thin part (review fix)', () => {
  it('a seed depth equal to the entry reach reads the blind refusal, not too-deep', () => {
    setup({ ...createDocument('T'), boards: [createBoard({ id: 'p', length: 30, width: 11.25, thickness: 0.75, holes: [RX] })] });
    refused({ ...RX, depth: 0.375 }, 'Remove the far-side counterbore before making the hole blind.');
  });
});
