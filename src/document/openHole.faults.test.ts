import { describe, expect, it } from 'vitest';
import { createBoard, defaultCamLock } from './document';
import { holeFaults, holeInStock, openNotch } from './holeFaults';
import { holeInstances } from './holes';
import type { AngleCut, Board, HoleRow } from './types';

// fu 331, open holes spec §4: an open hole may cross ONE edge of its face without `breaks-out`.
// An 18 x 6 x 3/4 drawer front; a 1-1/2" finger pull 3/8" deep into the top face, centre 1/4" in from the width max side.
const PULL: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 0.25, open: true,
};
const part = (holes: HoleRow[], extra: Partial<Board> = {}): Board => ({
  ...createBoard({ id: 'P', name: 'Front', material: 'maple', length: 18, width: 6, thickness: 0.75, posture: 'flat', position: [0, 0, 0], holes }),
  ...extra,
});
const faultsOf = (r: HoleRow, extra: Partial<Board> = {}) => holeFaults(part([r], extra), r);
const WIDTH_MAX = { dim: 'width', side: 'max' };

describe('the open notch (spec §4)', () => {
  it('a finger pull across the width max side: no fault, and openNotch names the edge', () => {
    expect(faultsOf(PULL)).toEqual([]);
    const b = part([PULL]);
    expect(openNotch(b, holeInstances(b, PULL)[0]!)).toEqual(WIDTH_MAX);
  });
  it('the same row closed still breaks out, and is no notch', () => {
    const { open: _o, ...closed } = PULL;
    expect(faultsOf(closed)).toEqual([{ index: 0, kind: 'breaks-out', edge: WIDTH_MAX }]);
    const b = part([closed]);
    expect(openNotch(b, holeInstances(b, closed)[0]!)).toBeNull();
  });
  it('a half-hole (centre ON the edge) and a through notch: no fault', () => {
    expect(faultsOf({ ...PULL, inset: 0 })).toEqual([]);
    expect(faultsOf({ ...PULL, depth: 'through' })).toEqual([]);
  });
  it('an open row that crosses nothing is just a hole', () => {
    const r = { ...PULL, inset: 2 };
    expect(faultsOf(r)).toEqual([]);
    const b = part([r]);
    expect(openNotch(b, holeInstances(b, r)[0]!)).toBeNull();
  });
  it('a centre past the edge (a sliver) breaks out', () => {
    expect(faultsOf({ ...PULL, inset: -0.1 })).toEqual([{ index: 0, kind: 'breaks-out', edge: WIDTH_MAX }]);
  });
  it('a centre exactly on a NEAR-min edge: the centre test is two-sided', () => {
    expect(faultsOf({ ...PULL, acrossFrom: 'min', inset: 0 })).toEqual([]);
    expect(faultsOf({ ...PULL, acrossFrom: 'min', inset: -0.1 })).toEqual([{ index: 0, kind: 'breaks-out', edge: { dim: 'width', side: 'min' } }]);
  });
  it('a corner (two edges) breaks out, and openNotch is null', () => {
    const r = { ...PULL, station: 0.25 };
    expect(faultsOf(r).map((f) => f.kind)).toEqual(['breaks-out']);
    const b = part([r]);
    expect(openNotch(b, holeInstances(b, r)[0]!)).toBeNull();
  });
  it('a banded crossed side is a notch too (fu 1098 (b): band first, then bore), tape or solid, stopped or through', () => {
    const band = (across: 'length' | 'width', from: 'min' | 'max', type = 't') => ({ bands: [{ side: { across, from }, type }] });
    for (const type of ['t', 's']) {
      expect(faultsOf(PULL, band('width', 'max', type))).toEqual([]);
      expect(faultsOf({ ...PULL, depth: 'through' }, band('width', 'max', type))).toEqual([]);
    }
    const b = part([PULL], band('width', 'max'));
    expect(openNotch(b, holeInstances(b, PULL)[0]!)).toEqual(WIDTH_MAX);
    expect(faultsOf(PULL, band('width', 'min'))).toEqual([]);
    expect(faultsOf(PULL, band('length', 'max'))).toEqual([]);
  });
  it('on a banded side a corner and a sliver still break out', () => {
    const band = { bands: [{ side: { across: 'width' as const, from: 'max' as const }, type: 't' }] };
    expect(faultsOf({ ...PULL, station: 0.25 }, band).map((f) => f.kind)).toEqual(['breaks-out']);
    expect(faultsOf({ ...PULL, inset: -0.1 }, band)).toEqual([{ index: 0, kind: 'breaks-out', edge: WIDTH_MAX }]);
  });
  it('a row of three where only one crosses: only that one is a notch, none faults', () => {
    const r = { ...PULL, along: 'width' as const, alongFrom: 'min' as const, station: 2, count: 3, pitch: 2, acrossFrom: 'min' as const, inset: 9 };
    const b = part([r]);
    expect(holeInstances(b, r).map((h) => openNotch(b, h))).toEqual([null, null, WIDTH_MAX]);
    expect(holeFaults(b, r)).toEqual([]);
  });
  it('holeInStock is false for an open notch (every renderer keeps the clipped path)', () => {
    const b = part([PULL]);
    expect(holeInStock(b, holeInstances(b, PULL)[0]!)).toBe(false);
  });
  it('a bore entering through an end miter takes no exemption (its mouth is slid onto the cut)', () => {
    const T12 = Math.tan((12 * Math.PI) / 180);
    const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
    const b = createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER] });
    const r: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1, along: 'width', alongFrom: 'min',
      station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0, open: true };
    expect(holeFaults({ ...b, holes: [r] }, r).map((f) => f.kind)).toContain('breaks-out');
  });
  it('a cam-paired open row keeps its breaks-out; the same cam row alone is exempt', () => {
    const b = part([]);
    const [cam, bolt] = defaultCamLock(b, 'min')!;
    const c: HoleRow = { ...cam!, id: 'c', count: 1, station: 0.2, open: true };
    const t: HoleRow = { ...bolt!, id: 'b', count: 1, station: 0.2 };
    expect(holeFaults(part([c, t]), c).map((f) => f.kind)).toContain('breaks-out');
    expect(holeFaults(part([c, t]), c, { camPairs: false }).map((f) => f.kind)).toContain('breaks-out');
    expect(holeFaults(part([c]), c)).toEqual([]);
  });
});
