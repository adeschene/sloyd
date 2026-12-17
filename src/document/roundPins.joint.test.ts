import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { roundPin, seatedIn } from './tenonJoints';
import type { Board, HoleRow, RoundTenon } from './types';

// fu 1099 (d), round pins spec R4: the recogniser. A 20 × 2 × 2 post lying along world x, a 1" socket 1-1/2" deep in its
// length-max end; a 10 × 2 × 2 rung beyond it on the same axis, its 1-1/4" tenon at its min end in the socket, the shoulder on
// the post's end (x 20). Both pins run along each part's width from 1/2" in: world x 19.5.
const ROW: HoleRow = {
  id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 1,
};
const SPIN = { pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width', pinFrom: 'min' } as const;
const T: RoundTenon = { id: 't', end: 'min', diameter: 1, length: 1.25 };
const TPIN = { pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width' } as const;
const post = (r: Partial<HoleRow> = {}): Board =>
  createBoard({ id: 'post', name: 'Post', length: 20, width: 2, thickness: 2, position: [0, 0, 0], holes: [{ ...ROW, ...r }] });
const rung = (t: Partial<RoundTenon> = {}, x = 18.75): Board =>
  createBoard({ id: 'rung', name: 'Rung', length: 10, width: 2, thickness: 2, position: [x, 0, 0], tenons: [{ ...T, ...t }] });
const judge = (t: Partial<RoundTenon>, r: Partial<HoleRow>, x?: number) => {
  const a = rung(t, x), b = post(r);
  return roundPin(a, a.tenons![0]!, b, b.holes[0]!);
};

describe('roundPin (spec R4)', () => {
  it('the fixture seats', () => {
    const a = rung(TPIN), b = post(SPIN);
    expect(seatedIn(a, a.tenons![0]!, b, b.holes[0]!)).toBe(true);
  });

  it('aligned: pinned', () => expect(judge(TPIN, SPIN)).toEqual({ state: 'pinned' }));

  it('the tenon\'s pin 1/16" nearer its shoulder: drawbored 1/16', () => {
    const p = judge({ ...TPIN, pinAt: 0.4375 }, SPIN);
    expect(p?.state).toBe('drawbored');
    expect((p as { draw: number }).draw).toBeCloseTo(0.0625, 12);
  });

  it('too much draw, or a draw the wrong way: misaligned', () => {
    expect(judge({ ...TPIN, pinAt: 0.3125 }, SPIN)).toEqual({ state: 'misaligned' });
    expect(judge({ ...TPIN, pinAt: 0.5625 }, SPIN)).toEqual({ state: 'misaligned' });
  });

  it('diameters differ, or the bores cross: misaligned', () => {
    expect(judge({ ...TPIN, pinDiameter: 0.3125 }, SPIN)).toEqual({ state: 'misaligned' });
    expect(judge({ ...TPIN, pinAcross: 'thickness' }, SPIN)).toEqual({ state: 'misaligned' });
  });

  it('one side only: half', () => {
    expect(judge(TPIN, {})).toEqual({ state: 'half' });
    expect(judge({}, SPIN)).toEqual({ state: 'half' });
  });

  it('a faulted half: misaligned', () => expect(judge({ ...TPIN, pinAt: 1.2 }, { ...SPIN, pinAt: 1.2 })).toEqual({ state: 'misaligned' }));

  it('a reamed joint: pinned aligned, never drawbored', () => {
    expect(judge({ ...TPIN, taper: 6 }, { ...SPIN, taper: 6 })).toEqual({ state: 'pinned' });
    expect(judge({ ...TPIN, taper: 6, pinAt: 0.4375 }, { ...SPIN, taper: 6 })).toEqual({ state: 'misaligned' });
  });

  it('not seated, or neither half pinned: null', () => {
    expect(judge(TPIN, SPIN, 25)).toBeNull();
    expect(judge({}, {})).toBeNull();
  });
});
