import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { holeFaults } from './holeFaults';
import { headsRunText, holeFaultText, holeSizeText } from './holeText';
import { IMPERIAL } from '../units/length';
import type { HoleRow } from './types';

// fu 572, far-side counterbore spec §6 and §8: the heads-meet fault, its words, the bench line.
const board = (thickness: number, holes: HoleRow[] = []) => createBoard({ id: 'b', length: 12, width: 4, thickness, holes });
const R: HoleRow = {
  id: 'x1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min',
  station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5,
  head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8,
};
const RX: HoleRow = { ...R, exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2 };
const kinds = (b: ReturnType<typeof board>, r: HoleRow) => holeFaults(b, r).map((f) => f.kind);

describe('too-deep on an exit row', () => {
  it('1 1/2" stock: no faults, with or without the exit', () => {
    expect(kinds(board(1.5, [RX]), RX)).toEqual([]);
    expect(kinds(board(1.5, [R]), R)).toEqual([]);
  });
  it('3/4" stock: 3/8 + 3/8 touching is too-deep (the exit alone would not be)', () => {
    const r = { ...RX, exitHeadDepth: 3 / 8 };
    expect(kinds(board(0.75, [r]), r)).toEqual(['too-deep']);
    expect(kinds(board(0.75, [R]), R)).toEqual([]);
  });
  it('3/4" stock with the 1/2" exit: too-deep, and just short of touching is not', () => {
    expect(kinds(board(0.75, [RX]), RX)).toEqual(['too-deep']);
    const short = { ...RX, exitHeadDepth: 3 / 8 - 1 / 64 };
    expect(kinds(board(0.75, [short]), short)).toEqual([]);
  });
});

describe('the words', () => {
  const f = { index: 0, kind: 'too-deep' as const };
  it('fault text', () => {
    expect(holeFaultText(f, RX)).toBe('the counterbores meet inside the thickness');
    expect(holeFaultText(f, { ...RX, head: 'countersink', headAngle: 82 })).toBe('the countersink and counterbore meet inside the thickness');
    expect(holeFaultText(f, R)).toBe('the counterbore runs through the thickness');
    expect(holeFaultText(f, { ...R, head: 'countersink', headAngle: 82 })).toBe('the countersink runs through the thickness');
  });
  it('headsRunText: the four sentences', () => {
    expect(headsRunText(RX)).toBe('The counterbores would meet inside the thickness.');
    expect(headsRunText({ ...RX, head: 'countersink', headAngle: 82 })).toBe('The countersink and counterbore would meet inside the thickness.');
    expect(headsRunText(R)).toBe('The counterbore would run through the thickness.');
    expect(headsRunText({ ...R, head: 'countersink', headAngle: 82 })).toBe('The countersink would run through the thickness.');
  });
  it('the bench line', () => {
    expect(holeSizeText(RX, IMPERIAL)).toBe('3/8" dia × through, 7/8" counterbore × 3/8" deep, far side 7/8" counterbore × 1/2" deep');
    expect(holeSizeText({ ...RX, plug: true }, IMPERIAL)).toBe('3/8" dia × through, 7/8" counterbore × 3/8" deep, plugged, far side 7/8" counterbore × 1/2" deep');
    expect(holeSizeText(R, IMPERIAL)).toBe('3/8" dia × through, 7/8" counterbore × 3/8" deep');
  });
  it('the bench line after a COUNTERSINK entry: the far-side clause follows the angle', () => {
    const sink: HoleRow = { ...RX, head: 'countersink', headDepth: undefined, headAngle: 82 };
    expect(holeSizeText(sink, IMPERIAL)).toBe('3/8" dia × through, 7/8" countersink at 82°, far side 7/8" counterbore × 1/2" deep');
  });
});

describe('the exit piece is judged', () => {
  it('meets-hole: a second row overlapping only the exit piece', () => {
    // Exit disc radius 7/16 at the far face, 1/2 deep; a 1/4" hole 0.6" over reaches it only there (entry head 3/8 deep ends well before).
    const b = board(1.5);
    const other: HoleRow = { ...R, id: 'x2', head: undefined, headDiameter: undefined, headDepth: undefined, diameter: 1 / 4, depth: 1 / 4, from: 'min', inset: 1.5 + 0.5, station: 2 };
    expect(kinds({ ...b, holes: [RX, other] }, RX)).toContain('meets-hole');
    expect(kinds({ ...b, holes: [R, other] }, R)).not.toContain('meets-hole');
  });
  it('breaks-out: the exit radius alone passes an edge', () => {
    // Entry head radius 7/16, exit radius 1/2 (1" wide): 0.47 in from the edge clears the head, not the exit.
    const r = { ...RX, exitHeadDiameter: 1, inset: 0.47 };
    expect(kinds(board(1.5, [r]), r)).toContain('breaks-out');
    const plain = { ...R, inset: 0.47 };
    expect(kinds(board(1.5, [plain]), plain)).not.toContain('breaks-out');
  });
});
