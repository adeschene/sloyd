import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { hasExitHead, headProblem, holeRowValues, mirrorHoleRow, sameHoleRow } from './holes';
import type { Board, HoleRow } from './types';

// fu 572, far-side counterbore spec §3: the three exit keys, their legality, the loader and the mirror.
type Row = Omit<HoleRow, 'id'>;
const R: Row = {
  face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min',
  station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5,
  head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8,
};
const EXIT = { exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2 } as const;
const RX: Row = { ...R, ...EXIT };
const without = (r: Row, ...ks: string[]): Row => { const o = { ...r } as Record<string, unknown>; for (const k of ks) delete o[k]; return o as unknown as Row; };

describe('headProblem on an exit row', () => {
  it('a legal exit is null; hasExitHead reads the kind', () => {
    expect(headProblem(RX)).toBeNull();
    expect(hasExitHead(RX)).toBe(true);
    expect(hasExitHead(R)).toBe(false);
  });
  it('partly present keys, a countersink kind and a bad number are malformed', () => {
    for (const ks of [['exitHead'], ['exitHeadDiameter'], ['exitHeadDepth'], ['exitHead', 'exitHeadDiameter'], ['exitHeadDiameter', 'exitHeadDepth'], ['exitHead', 'exitHeadDepth']]) {
      expect(headProblem(without(RX, ...ks)), ks.join()).toBe('malformed');
    }
    expect(headProblem({ ...RX, exitHead: 'countersink' } as unknown as Row)).toBe('malformed');
    for (const d of [0, NaN, -1, Infinity]) expect(headProblem({ ...RX, exitHeadDepth: d }), String(d)).toBe('malformed');
    for (const d of [0, NaN, -1]) expect(headProblem({ ...RX, exitHeadDiameter: d }), String(d)).toBe('malformed');
  });
  it('an equal diameter is exit-not-wider; a blind row is exit-blind; no entry head is exit-headless', () => {
    expect(headProblem({ ...RX, exitHeadDiameter: 3 / 16 })).toBe('exit-not-wider');
    expect(headProblem({ ...RX, depth: 1 })).toBe('exit-blind');
    expect(headProblem(without(RX, 'head', 'headDiameter', 'headDepth'))).toBe('exit-headless');
  });
  it('an entry-head problem still wins', () => {
    expect(headProblem({ ...RX, headDiameter: 1 / 8 })).toBe('not-wider');
  });
  it('a headless row with PARTLY present exit keys is malformed, not headless', () => {
    expect(headProblem(without(RX, 'head', 'headDiameter', 'headDepth', 'exitHead'))).toBe('malformed');
  });
});

describe('inv 40 and the mirror', () => {
  it('a row without exit keys has the same values as before', () => {
    expect(holeRowValues(R)).toEqual(['thickness', 'max', 3 / 16, 'through', 'length', 'min', 2, 1, 0, 'min', 1.5, 'head', 'counterbore', 'headDiameter', 3 / 8, 'headDepth', 3 / 8]);
  });
  it('sameHoleRow sees the exit keys', () => {
    expect(sameHoleRow(RX, { ...RX, exitHeadDepth: 5 / 8 })).toBe(false);
    expect(sameHoleRow(R, RX)).toBe(false);
    expect(sameHoleRow(RX, { ...RX })).toBe(true);
  });
  it('mirroring along the face flips from and keeps the exit keys', () => {
    const m = mirrorHoleRow({ ...RX, id: 'h' }, 'thickness');
    expect(m.from).toBe('min');
    expect([m.exitHead, m.exitHeadDiameter, m.exitHeadDepth]).toEqual(['counterbore', 7 / 8, 1 / 2]);
  });
});

describe('schema 65 loader', () => {
  const load = (row: Record<string, unknown>, version = CURRENT_VERSION): Board => {
    const b = { ...createBoard({ id: 'p', length: 30, width: 11.25, thickness: 0.75 }), holes: [{ id: 'h', ...row }] };
    return migrateDocument({ ...createDocument('T'), version, boards: [b] }).boards[0] as Board;
  };
  it('the version is 65', () => expect(CURRENT_VERSION).toBe(65));
  it('keeps a legal exit row exactly', () => {
    expect(load(RX).holes).toEqual([{ id: 'h', ...RX }]);
  });
  it('drops the ROW (keeps the part) for each illegal variant', () => {
    const bad: Record<string, unknown>[] = [
      without(RX, 'exitHead'), without(RX, 'exitHeadDiameter'), without(RX, 'exitHeadDepth'), { ...RX, exitHead: 'countersink' },
      { ...RX, exitHeadDepth: 0 }, { ...RX, exitHeadDepth: -1 }, { ...RX, exitHeadDiameter: 3 / 16 }, { ...RX, depth: 0.5 },
      without(RX, 'head', 'headDiameter', 'headDepth'),
    ];
    for (const r of bad) { const b = load(r); expect(b.id).toBe('p'); expect(b.holes, JSON.stringify(r)).toEqual([]); }
  });
  it('a v64 document loads unchanged; a v66 one is refused', () => {
    expect(load(R, 64).holes).toEqual([{ id: 'h', ...R }]);
    expect(() => load(RX, 66)).toThrow(/newer version of Sloyd/i);
  });
});
