import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { defaultBoltAndNut, exitDefault, hasExitHead, headProblem, holeRowValues, mirrorHoleRow, mm, sameHoleRow } from './holes';
import { MAX_MAGNITUDE } from './geometry';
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
    for (const d of [0, NaN, -1, Infinity]) expect(headProblem({ ...RX, exitHeadDiameter: d }), String(d)).toBe('malformed');
  });
  it('an exit number past MAX_MAGNITUDE is malformed; exactly MAX_MAGNITUDE is not', () => {
    // The bound itself, not finiteness: MAX_MAGNITUDE * 2 is finite and positive.
    expect(headProblem({ ...RX, exitHeadDiameter: MAX_MAGNITUDE * 2 })).toBe('malformed');
    expect(headProblem({ ...RX, exitHeadDepth: MAX_MAGNITUDE * 2 })).toBe('malformed');
    expect(headProblem({ ...RX, exitHeadDiameter: MAX_MAGNITUDE })).not.toBe('malformed');
    expect(headProblem({ ...RX, exitHeadDepth: MAX_MAGNITUDE })).not.toBe('malformed');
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
  it('the version is 66', () => expect(CURRENT_VERSION).toBe(83));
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
    expect(() => load(RX, 84)).toThrow(/newer version of Sloyd/i);
  });
});

describe('exitDefault and defaultBoltAndNut', () => {
  const SINK: Row = { ...R, head: 'countersink', headDiameter: 3 / 8, headDepth: undefined, headAngle: 82 };
  it('a counterbore entry in 1-1/2" takes the entry diameter and depth', () => {
    expect(exitDefault({ ...R, headDiameter: 7 / 8 }, 1.5, false)).toEqual({ exitHeadDiameter: 7 / 8, exitHeadDepth: 3 / 8 });
  });
  it('in 3/4" the depth is half what the entry leaves, floored to 1/16"', () => {
    expect(exitDefault({ ...R, headDiameter: 7 / 8 }, 0.75, false)).toEqual({ exitHeadDiameter: 7 / 8, exitHeadDepth: 3 / 16 });
  });
  it('a countersink entry takes 3/8" (metric 10 mm)', () => {
    expect(exitDefault(SINK, 0.75, false)).toEqual({ exitHeadDiameter: 3 / 8, exitHeadDepth: 3 / 8 });
    expect(exitDefault(SINK, 3, true)?.exitHeadDepth).toBeCloseTo(10 / 25.4, 12);
  });
  it('a metric clamp lands on exactly mm(n), the value a typed n mm stores (inv 40)', () => {
    // n * mm(1) differs from mm(n) in the last bit for n = 5 and 6 (mm()'s doc comment), so these pin the form.
    expect(exitDefault({ ...R, headDiameter: mm(24), headDepth: mm(10) }, mm(20), true)?.exitHeadDepth).toBe(mm(5));
    expect(exitDefault({ ...R, headDiameter: mm(24), headDepth: mm(12) }, mm(24), true)?.exitHeadDepth).toBe(mm(6));
  });
  it('null within 1/16" of the far face, for a blind row and for a headless row', () => {
    expect(exitDefault({ ...R, headDepth: 11 / 16 }, 0.75, false)).toBeNull();
    expect(exitDefault({ ...R, headDepth: 0.7 }, 0.75, false)).toBeNull();
    expect(exitDefault({ ...R, depth: 0.5 }, 3, false)).toBeNull();
    expect(exitDefault(without(R, 'head', 'headDiameter', 'headDepth'), 3, false)).toBeNull();
  });
  it('Bolt and nut: the exact sizes, no plug', () => {
    const b = createBoard({ id: 'b', name: 'B', length: 30, width: 11.25, thickness: 1.5 });
    const i = defaultBoltAndNut(b, false);
    expect(i).toMatchObject({ depth: 'through', diameter: 11 / 32, headDiameter: 7 / 8, headDepth: 3 / 8, exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2 });
    expect(i).not.toHaveProperty('plug');
    const m = defaultBoltAndNut(b, true);
    expect(m.diameter).toBeCloseTo(9 / 25.4, 12);
    expect(m.exitHeadDepth).toBeCloseTo(12 / 25.4, 12);
    expect(headProblem(i)).toBeNull();
  });
});
