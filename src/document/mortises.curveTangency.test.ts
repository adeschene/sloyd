import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { mortiseFaults } from './mortises';
import type { Board, CurveCut, Mortise, ProfileCut } from './types';
import { endToEnd } from './sweepFixtures';

/*
 * fu 1023: a mortise's curve and profile term follows the decider's own contact rule (`boxMeets`, the holes' rule): CLOSED on
 * the face (depth) axis, a floor on the waste is zero skin; OPEN in the face's plane, a wall on the waste's edge passes, as a
 * rectangular cut in the same place does.
 * The mortise: from the top broad face (thickness max) of a 30 × 3 × 1-1/2 part, centred at length 10 and width 1 (`station` and
 * `inset` place the centre, as a hole row's), 2 × 1/4, depth 1/2: the prism's box is length 9..11, width 7/8..1-1/8, thickness 1..1-1/2.
 */
const part = (over: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'p', name: 'Post', length: 30, width: 3, thickness: 1.5 }), ...over });
const m: Mortise = { id: 'mo', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 1, long: 2, short: 0.25, depth: 0.5 };
const faults = (b: Board) => mortiseFaults({ ...b, mortises: [m] }, m);
/** A rectangle of waste [u0, u1] × [v0, v1] in the curve's (u, v) plane, through `through`. */
const rect = (through: CurveCut['through'], u0: number, u1: number, v0: number, v1: number): CurveCut => ({
  id: 'n', through, uFrom: 'min', vFrom: 'min', start: [u0, v0],
  segments: [{ type: 'line', to: [u1, v0] }, { type: 'line', to: [u1, v1] }, { type: 'line', to: [u0, v1] }, { type: 'line', to: [u0, v0] }],
});

describe('a mortise touching a curve (fu 1023)', () => {
  it('the clean mortise is clean', () => expect(faults(part())).toEqual([]));
  it('a notch from below whose top touches the FLOOR is off-flat (closed on the face axis); a hair lower is clean', () => {
    // through width: (u, v) = (length, thickness). The notch spans the mortise's length and rises to its floor.
    expect(faults(part({ curves: [rect('width', 8, 12, 0, 1)] }))).toEqual(['off-flat']);
    expect(faults(part({ curves: [rect('width', 8, 12, 0, 1 - 1e-6)] }))).toEqual([]);
  });
  it('a notch whose side lies on a mortise WALL passes (open in plane), as a rectangular cut there does; a hair over is off-flat', () => {
    // through thickness: (u, v) = (length, width). The notch ends on the mortise's near end, length 9, across the part.
    expect(faults(part({ curves: [rect('thickness', 5, 9, 0, 3)] }))).toEqual([]);
    expect(faults(part({ cuts: [{ id: 'c', face: 'thickness', from: 'max', across: 'width', offset: 5, width: 4, depth: 1.5, stopMin: 0, stopMax: 0 }] }))).toEqual([]);
    expect(faults(part({ curves: [rect('thickness', 5, 9 + 1e-6, 0, 3)] }))).toEqual(['off-flat']);
  });
  it('a LONG wall whose corner touches a steep Bow\'s end passes (the in-plane shrink outgrows the outline test\'s tolerance)', () => {
    // A 6" mortise on the part's near edge (width 0..1/4, length 16..22) and a Bow on that edge from length 10 to 16, rise 2-1/2
    // (its end leaves the edge at ~80°): they touch only at (16, 0). `segArcHits` admits a hit CURVE_EPS × a side's length past
    // its end, 6e-9 here, more than a fixed 4e-9 shrink.
    const lm: Mortise = { ...m, station: 19, long: 6, inset: 0.125 };
    const bow: CurveCut = { id: 'bow', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [10, 0],
      segments: [{ type: 'arc', to: [16, 0], side: 'left', rise: 2.5 }, { type: 'line', to: [10, 0] }] };
    const b = part({ curves: [bow] });
    expect(mortiseFaults({ ...b, mortises: [lm] }, lm)).toEqual([]);
    const over: Mortise = { ...lm, station: 19 - 1e-6 };
    expect(mortiseFaults({ ...b, mortises: [over] }, over)).toEqual(['off-flat']);
  });
  it('a stepped mortise whose mouth corner meets a thumbnail TANGENT to the face there passes (a lone float hit is no meeting)', () => {
    // Found by the fu 1023 scan (Add apron, haunched): a 1-1/2" leg with 5/16" × 1/16" thumbnails on all four arrises; the
    // mortise's wall lies on one thumbnail's reach, where its arc leaves the face tangentially. HEAD planned it; a closed
    // outline test faulted the step piece on a ~1e-8 near-tangent hit.
    const arrises: ['min' | 'max', 'min' | 'max'][] = [['max', 'min'], ['max', 'max'], ['min', 'min'], ['min', 'max']];
    const profiles = arrises.map(([face, from], i): ProfileCut => {
      const { fillet: _f, ...p } = { ...endToEnd(`p${i}`, { across: 'width', from }, 0.3125, 'thumbnail'), face, depth: 0.0625 };
      return p;
    });
    const step = { id: 'st', face: 'thickness', from: 'min', along: 'length', alongFrom: 'max', station: 2.625, acrossFrom: 'max', inset: 0.5,
      long: 2.25, short: 0.375, depth: 0.5625, haunchSide: 'min', haunchLong: 0.5, haunchDepth: 0.1875 } as Mortise;
    const leg: Board = { ...createBoard({ id: 'L', name: 'Leg', posture: 'upright', length: 28, width: 1.5, thickness: 1.5 }), profiles, mortises: [step] };
    expect(mortiseFaults(leg, step)).toEqual([]);
  });
});
