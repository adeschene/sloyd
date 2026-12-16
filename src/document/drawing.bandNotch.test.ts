import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { drawView, TOP, type Seg2 } from './drawing';
import type { Board, BandType, Cut, HoleRow } from './types';

// fu 1098 (b), banded notch spec §2.2, §4: on Plans a solid band's glue line stops at a notch (inv 16), it never crosses air.
// An 18 x 6 x 3/4 front lying flat, a 1/4" maple band on its width-max side; the view onto its top face.
const MAPLE: BandType = { id: 's', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const THROUGH: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1.5, depth: 'through', along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 0.25, open: true,
};
const NOTCH: Cut = { id: 'c1', face: 'width', from: 'max', across: 'thickness', offset: 8, width: 2, depth: 0.5, stopMin: 0, stopMax: 0 };
const front = (extra: Partial<Board>): Board => ({
  ...createBoard({ id: 'F', name: 'Front', material: 'birch-ply', length: 18, width: 6, thickness: 0.75, posture: 'flat', position: [0, 0, 0] }),
  bands: [{ side: { across: 'width', from: 'max' }, type: 's' }],
  ...extra,
});
// The band's tag rides its outer edge (width 6) too; the glue line is the one at width 5.75 (y = -5.75 in this view).
const bandLines = (b: Board) => drawView([b], TOP, undefined, { hiddenLines: false, bandTypes: [MAPLE] }).visible
  .filter((s) => s.feature === 'F:band:s' && Math.abs(s.a[1] + 5.75) < 1e-6 && Math.abs(s.b[1] + 5.75) < 1e-6);
const len = (s: Seg2) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
const total = (segs: Seg2[]) => segs.reduce((a, s) => a + len(s), 0);

describe('Plans: a band glue line over a notch (fu 1098 (b))', () => {
  it('an un-notched part: the full 18" line', () => expect(total(bandLines(front({})))).toBeCloseTo(18, 6));
  it('a through open pull: the line stops at the notch (18 - 1-1/2)', () => expect(total(bandLines(front({ holes: [THROUGH] })))).toBeCloseTo(16.5, 6));
  it('a mid-run rect notch: the line stops at the notch (18 - 2)', () => expect(total(bandLines(front({ cuts: [NOTCH] })))).toBeCloseTo(16, 6));
});
