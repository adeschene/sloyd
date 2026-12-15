import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { holeFaults, TAPER_CLOSES } from './holeFaults';
import { closingRadius, farRadius, holeInstances } from './holes';
import { holeFaultText, socketFaultWords } from './holeText';
import type { Board, HoleRow } from './types';

// fu 449, tapered sockets spec §4: a reamed bore's own fault (the cone closes), and the mouth cylinder for every other.
const seat = (holes: HoleRow[], thickness = 2): Board =>
  createBoard({ id: 'S', name: 'Seat', material: 'maple', length: 18, width: 12, thickness, posture: 'flat', position: [0, 0, 0], holes });
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 6, taper: 6,
};
const faults = (r: HoleRow, t = 2) => { const b = seat([r], t); return holeFaults(b, r, createDocument('T').units as never); };
const closes = (r: HoleRow, t = 2) => faults(r, t).some((f) => f.kind === 'too-deep' && f.taper === true);

describe('the cone closes (spec §4)', () => {
  it('the bound is 1/64"', () => expect(TAPER_CLOSES).toBe(1 / 64));
  it('1/4" at 20° through 2" closes; 1" at 6° through 1-1/2" does not', () => {
    expect(closes({ ...ROW, diameter: 0.25, taper: 20 })).toBe(true);
    expect(closes(ROW, 1.5)).toBe(false);
    expect(faults(ROW, 1.5)).toEqual([]);
  });
  it('a blind bore closes at its bottom, in the bottom\'s words', () => {
    const r: HoleRow = { ...ROW, diameter: 0.25, taper: 20, depth: 1 };
    expect(closes(r)).toBe(true);
    const f = faults(r).find((x) => x.taper)!;
    expect(holeFaultText(f, r)).toBe('the taper closes before the bottom — reduce the taper or the depth');
  });
  it('the words, through; the socket form', () => {
    const r: HoleRow = { ...ROW, diameter: 0.25, taper: 20 };
    const f = faults(r).find((x) => x.taper)!;
    expect(holeFaultText(f, r)).toBe('the taper closes before the far face — reduce the taper or the depth');
    expect(socketFaultWords(f)).toBe('close before the far face');
  });
  it('a tilted through bore that stays open on the axis but closes downhill is a fault', () => {
    // Search the diameter where the axis keeps more than the bound but the downhill side does not.
    const tilt: HoleRow = { ...ROW, tiltAlong: 0.5, taper: 12 };
    let found: HoleRow | null = null;
    for (let d = 0.2; d < 1.2 && !found; d += 0.0025) {
      const r = { ...tilt, diameter: d };
      const h = holeInstances(seat([r]), r)[0]!;
      if (farRadius(h) > TAPER_CLOSES + 1e-4 && closingRadius(h) < TAPER_CLOSES - 1e-4) found = r;
    }
    expect(found).not.toBeNull();
    expect(closes(found!)).toBe(true);
  });
  it('the mouth judged as its cylinder: a tapered bore past an edge breaks out exactly as the straight one', () => {
    const near: HoleRow = { ...ROW, inset: 0.25 };
    const { taper: _t, ...straight } = near;
    const kinds = (r: HoleRow) => faults(r).map((f) => `${f.kind}:${f.edge?.dim ?? ''}:${f.edge?.side ?? ''}`);
    expect(kinds(near)).toEqual(kinds(straight));
    expect(kinds(near).some((k) => k.startsWith('breaks-out'))).toBe(true);
  });
});
