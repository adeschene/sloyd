import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { socketPinFaults, socketPinHole } from './socketPins';
import { holeFaults } from './holeFaults';
import type { Board, HoleRow, Mortise } from './types';

// fu 1099 (d), round pins spec R3, R5: the socket half. A 20 x 1-1/2 x 1-1/2 leg, a 3/4" blind socket 1-1/16" deep in its
// width-min face at length 10, centred on the thickness.
const ROW: HoleRow = {
  id: 's', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75,
};
const PIN = { pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min' } as const;
const leg = (r: Partial<HoleRow> = {}, extra: Partial<Board> = {}): Board =>
  createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, ...extra, holes: [{ ...ROW, ...PIN, ...r }, ...(extra.holes ?? [])] });
const faults = (r: Partial<HoleRow> = {}, extra: Partial<Board> = {}) => { const b = leg(r, extra); return socketPinFaults(b, b.holes[0]!); };

describe('the socket pin (round pins spec R3)', () => {
  it('a bore across the thickness from min, crossing the socket pinAt in from its mouth', () => {
    const b = leg();
    expect(socketPinHole(b, b.holes[0]!)).toEqual({
      row: 'pin:s', index: 0, axis: 'thickness', dir: 1, centre: [10, 0.5, 0], radius: 0.125, depth: 1.5, through: true,
      bit: [0, 0, 1], reach: 1.5,
    });
    expect(faults()).toEqual([]);
  });

  it('from the max side it enters the far face, bit reversed', () => {
    const b = leg({ pinFrom: 'max' });
    expect(socketPinHole(b, b.holes[0]!)).toMatchObject({ dir: -1, centre: [10, 0.5, 1.5], bit: [0, 0, -1] });
  });

  it('pinAt is measured from the ROW\'s own mouth (builder check Q3): a socket bored from max', () => {
    const b = leg({ from: 'max' });
    expect(socketPinHole(b, b.holes[0]!)).toMatchObject({ centre: [10, 1, 0] });
  });

  it('no pin, no bore', () => {
    const b = createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, holes: [ROW] });
    expect(socketPinHole(b, b.holes[0]!)).toBeNull();
    expect(socketPinFaults(b, b.holes[0]!)).toEqual([]);
  });
});

describe('socketPinFaults (spec R5)', () => {
  it('not-plain: two bores, a head, an open row', () => {
    expect(faults({ count: 2, pitch: 2 })).toContain('not-plain');
    expect(faults({ head: 'counterbore', headDiameter: 1, headDepth: 0.25 })).toContain('not-plain');
    expect(faults({ open: true })).toContain('not-plain');
  });

  // fu 1106 (staked pins spec K7): a tilted socket is no longer a fault; its pin is judged by its extent along the axis.
  it('a tilt alone is not a fault', () => expect(faults({ tiltAlong: 0.1 })).toEqual([]));

  it('bad-axis: across the socket\'s own face', () => expect(faults({ pinAcross: 'width' })).toContain('bad-axis'));

  it('leaves-socket at the mouth and at the floor', () => {
    expect(faults({ pinAt: 0.1 })).toEqual(['leaves-socket']);
    expect(faults({ pinAt: 1.0 })).toEqual(['leaves-socket']);
    expect(faults({ pinAt: 0.13 })).toEqual([]);
    expect(faults({ pinAt: 0.93 })).toEqual([]);
    expect(faults({ pinAt: Number.NaN })).toContain('leaves-socket');
  });

  it('too-wide against the socket, read at pinAt + r on a reamed row', () => {
    expect(faults({ pinDiameter: 0.75 })).toContain('too-wide');
    expect(faults({ pinDiameter: 0.74, pinAt: 0.6 })).not.toContain('too-wide');
    const k = Math.tan((6 * Math.PI) / 360);
    // d ≥ 0.75 − 2k(at + d/2): the threshold d* = (0.75 − 2k·at)/(1 + k).
    const star = (0.75 - 2 * k * 0.6) / (1 + k);
    expect(faults({ taper: 6, pinAt: 0.6, pinDiameter: star + 1e-6 })).toContain('too-wide');
    expect(faults({ taper: 6, pinAt: 0.6, pinDiameter: star - 1e-3 })).not.toContain('too-wide');
  });

  it('meets: another hole row, a mortise, another socket\'s pin', () => {
    const other: HoleRow = { ...ROW, id: 'o', face: 'thickness', inset: 0.55, depth: 0.5, diameter: 0.25 };
    expect(faults({}, { holes: [other] })).toContain('meets');
    const far: HoleRow = { ...other, station: 14 };
    expect(faults({}, { holes: [far] })).toEqual([]);
    const mortise = { id: 'm', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 9.5, acrossFrom: 'min',
      inset: 0.5, long: 1, short: 0.25, depth: 1 } as Mortise;
    expect(faults({}, { mortises: [mortise] })).toContain('meets');
    // A socket in the thickness-max face, its pin across the width, crossing ours at length 10.
    const twin: HoleRow = { ...ROW, ...PIN, id: 't', face: 'thickness', from: 'max', depth: 0.5, inset: 1.25, pinAt: 0.25, pinAcross: 'width' };
    expect(faults({}, { holes: [twin] })).toContain('meets');
  });

  it('a pin is never a hole fault (spec R5 anti-goal)', () => {
    const b = leg({ pinAt: 1.0 });
    expect(socketPinFaults(b, b.holes[0]!)).toEqual(['leaves-socket']);
    expect(holeFaults(b, b.holes[0]!)).toEqual(holeFaults(leg({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined, pinFrom: undefined }), ROW));
  });
});

describe('meets: a tenon pin\'s bore on the same part (fu 1110 (c))', () => {
  // A socket bored into a round tenon's own end (1-1/4" tenon, 3" long, at the length max end), its pin crossing the tenon's pin.
  const tenon = { id: 't', end: 'max' as const, diameter: 1.25, length: 3, pinDiameter: 0.25, pinAt: 1, pinAcross: 'thickness' as const };
  const endRow: Partial<HoleRow> = { face: 'length', from: 'max', diameter: 0.5, depth: 2.5, along: 'width', station: 0.75, inset: 0.75, pinAcross: 'width', pinAt: 2 };
  it('a round tenon\'s pin bore met: `meets`', () => {
    expect(faults(endRow, { tenons: [tenon] })).toContain('meets');
  });
  it('clear of it: no `meets`', () => {
    expect(faults({ ...endRow, pinAt: 1.25 }, { tenons: [tenon] })).not.toContain('meets');
  });
  it('a rect tenon\'s pin bore likewise (a 1 × 1 tenon 2" long, its pin at length 19 across the thickness)', () => {
    const rect = { id: 'r', end: 'max' as const, length: 2, width: 1, widthFrom: 'min' as const, widthInset: 0.25, thickness: 1, thicknessFrom: 'min' as const, thicknessInset: 0.25, pinDiameter: 0.25, pinAt: 1 };
    const row: Partial<HoleRow> = { face: 'length', from: 'max', diameter: 0.25, depth: 1.5, along: 'width', station: 0.75, inset: 0.75, pinAcross: 'width', pinDiameter: 0.125 };
    expect(faults({ ...row, pinAt: 1 }, { rectTenons: [rect] })).toContain('meets');
    expect(faults({ ...row, pinAt: 0.5 }, { rectTenons: [rect] })).not.toContain('meets');
  });
});
