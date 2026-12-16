import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { glueLines } from './banding';
import { bandGlueLines } from './glueSeams';
import type { Board, BandType, Cut, HoleRow } from './types';

// fu 1098 (b), banded notch spec §2.2: a solid band's glue lines are drawn only on wood (inv 16). `glueLines` stays the
// decision; `bandGlueLines` is what is drawn: each run line sliced through the part's own bodies at the seam plane.
// An 18 x 6 x 3/4 birch-ply drawer front, a 1/4" maple band on its width-max side: the seam plane is width = 5.75.
const MAPLE: BandType = { id: 's', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const TYPES = [MAPLE];
const PULL: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 0.25, open: true,
};
const NOTCH: Cut = { id: 'c1', face: 'width', from: 'max', across: 'thickness', offset: 8, width: 2, depth: 0.5, stopMin: 0, stopMax: 0 };
const front = (extra: Partial<Board> = {}): Board => ({
  ...createBoard({ id: 'P', name: 'Front', material: 'birch-ply', length: 18, width: 6, thickness: 0.75, posture: 'flat', position: [0, 0, 0] }),
  bands: [{ side: { across: 'width', from: 'max' }, type: 's' }],
  ...extra,
});
const T = 0.75;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
type Seg = ReturnType<typeof bandGlueLines>[number];
/** Does a segment cover length `x` on the face at thickness `th`? */
const covers = (s: Seg, th: number, x: number) =>
  near(s.a.thickness, th) && near(s.b.thickness, th) && Math.min(s.a.length, s.b.length) < x - 1e-6 && Math.max(s.a.length, s.b.length) > x + 1e-6;
/** A wall segment: one length, running through thickness. */
const walls = (lines: readonly Seg[]) => lines.filter((s) => near(s.a.length, s.b.length) && !near(s.a.thickness, s.b.thickness));
const onSeam = (lines: readonly Seg[]) => lines.every((s) => near(s.a.width, 5.75) && near(s.b.width, 5.75));

describe('band glue lines drawn only on wood (fu 1098 (b))', () => {
  it('an un-notched part: exactly the decided lines (ends, order, count)', () => {
    const b = front();
    expect(bandGlueLines(b, TYPES)).toEqual(glueLines(b, TYPES));
    const mitred: Board = { ...front(), bands: [{ side: { across: 'width', from: 'max' }, type: 's' }, { side: { across: 'length', from: 'max' }, type: 's' }], cornerRule: 'mitre' };
    expect(bandGlueLines(mitred, TYPES)).toEqual(glueLines(mitred, TYPES));
  });
  it.each(['long', 'ends', 'mitre'] as const)('four bands, corner rule %s (runs that stop at a core corner): exactly the decided lines', (cornerRule) => {
    const sides = [['width', 'min'], ['width', 'max'], ['length', 'min'], ['length', 'max']] as const;
    const b: Board = { ...front({ length: 17.3, width: 6.1 }), bands: sides.map(([across, from]) => ({ side: { across, from }, type: 's' })), cornerRule };
    expect(bandGlueLines(b, TYPES)).toEqual(glueLines(b, TYPES));
  });
  it('a dado across the bottom face: the bottom line stops at it and runs round it (wall, floor, wall)', () => {
    const lines = bandGlueLines(front({ cuts: [{ ...NOTCH, face: 'thickness', from: 'min', across: 'width', offset: 4, width: 1, depth: 0.25 }] }), TYPES);
    expect(lines.some((s) => covers(s, 0, 4.5))).toBe(false);
    expect(lines.some((s) => covers(s, 0.25, 4.5))).toBe(true);
    expect(walls(lines).map((s) => s.a.length).sort((x, y) => x - y)).toEqual([4, 5]);
    expect(lines.some((s) => covers(s, T, 4.5))).toBe(true);
  });
  it('a notch on the FAR side: exactly the decided lines', () => {
    const far = front({ cuts: [{ ...NOTCH, from: 'min', offset: 4, width: 1 }] });
    expect(bandGlueLines(far, TYPES)).toEqual(glueLines(far, TYPES));
  });
  it('a stopped open pull: the top line stops at the notch, runs down its walls and over its floor; the bottom is whole', () => {
    const lines = bandGlueLines(front({ holes: [PULL] }), TYPES);
    expect(onSeam(lines)).toBe(true);
    expect(lines.some((s) => covers(s, T, 9))).toBe(false);
    expect(lines.some((s) => covers(s, T, 2)) && lines.some((s) => covers(s, T, 16))).toBe(true);
    expect(lines.some((s) => covers(s, 0, 9))).toBe(true);
    expect(walls(lines).length).toBe(2);
    expect(lines.some((s) => covers(s, 0.375, 9))).toBe(true);
  });
  it('a through open pull: both faces stop at the notch, two walls, no floor', () => {
    const lines = bandGlueLines(front({ holes: [{ ...PULL, depth: 'through' }] }), TYPES);
    expect(lines.some((s) => covers(s, T, 9) || covers(s, 0, 9))).toBe(false);
    expect(walls(lines).length).toBe(2);
    expect(walls(lines).every((s) => near(s.b.thickness - s.a.thickness, T))).toBe(true);   // each runs UP its wall
  });
  it('a mid-run rect notch (accepted before this round, its line drawn through air): stops at the notch both faces, two walls', () => {
    const lines = bandGlueLines(front({ cuts: [NOTCH] }), TYPES);
    expect(lines.some((s) => covers(s, T, 9) || covers(s, 0, 9))).toBe(false);
    expect(walls(lines).map((s) => s.a.length).sort((x, y) => x - y)).toEqual([8, 10]);
  });
  it('a closed face hole whose mouth crosses the seam: the top line stops at its rim', () => {
    const lines = bandGlueLines(front({ holes: [{ ...PULL, open: undefined, inset: 0.75 }] }), TYPES);
    expect(lines.some((s) => covers(s, T, 9))).toBe(false);
    expect(lines.some((s) => covers(s, 0, 9))).toBe(true);
  });
  it('a band-free part and a tape band draw nothing', () => {
    expect(bandGlueLines(front({ bands: [] }), TYPES)).toEqual([]);
    const tape: BandType = { id: 't', name: 'Tape', kind: 'tape', thickness: 0, lengthAllowance: 1, tapeWidth: 0.875, pricePerFoot: null };
    expect(bandGlueLines(front({ bands: [{ side: { across: 'width', from: 'max' }, type: 't' }], holes: [PULL] }), [tape])).toEqual([]);
  });
});
