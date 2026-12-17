import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/types';
import { useStore } from './store';

/** The refusal's words, verbatim (approved 2026-12-17; the store keeps them private). */
const POINT_ANGLE_NOT_TWIST = 'Only a twist-bit point takes a point angle.';

// fu 1082, bit angle spec §5: the store refuses an angle that is not 135 or 90, or one beside a point that is not a twist
// point; an angle the stored row had goes with its twist point when the edit makes the point flat or brad.
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 0.5, depth: 0.5, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 3, point: true,
};
const part = (holes: HoleRow[]) =>
  createBoard({ id: 'P', name: 'Seat', material: 'maple', length: 18, width: 12, thickness: 1.5, posture: 'flat', position: [0, 0, 0], holes });

describe('the store and a point angle (spec §5)', () => {
  const s = () => useStore.getState();
  const setup = (rows: HoleRow[]) => s().replaceDocument({ ...createDocument('Angle'), boards: [part(rows)] });
  const row = () => (s().doc.boards[0] as Board).holes[0]!;
  const bare = (r: HoleRow | Record<string, unknown>) => { const { id: _id, ...x } = r as Record<string, unknown>; return x as never; };

  it('added and edited on a twist point; undefined leaves no key', () => {
    setup([]);
    expect(s().addHoleRows('P', [bare({ ...ROW, pointAngle: 135 })])).toBeNull();
    expect(row().pointAngle).toBe(135);
    expect(s().updateHoleRow('P', row().id, bare({ ...ROW, pointAngle: 90 }))).toBeNull();
    expect(row().pointAngle).toBe(90);
    expect(s().updateHoleRow('P', row().id, bare({ ...ROW, pointAngle: undefined }))).toBeNull();
    expect('pointAngle' in row()).toBe(false);
  });
  it.each([
    ['118 (never stored)', { pointAngle: 118 }],
    ['120', { pointAngle: 120 }],
    ['on a brad point', { point: 'brad', pointAngle: 135 }],
    ['on a flat row', { point: undefined, pointAngle: 135 }],
  ])('refused when added: %s', (_n, extra) => {
    setup([]);
    expect(s().addHoleRows('P', [bare({ ...ROW, ...extra })])).toBe(POINT_ANGLE_NOT_TWIST);
    expect((s().doc.boards[0] as Board).holes).toEqual([]);
  });
  it('refused when an edit puts an angle on a row that had none and is not a twist point', () => {
    setup([{ ...ROW, point: 'brad' }]);
    const before = s().doc;
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, point: 'brad', pointAngle: 90 }))).toBe(POINT_ANGLE_NOT_TWIST);
    expect(s().doc).toBe(before);
  });
  it.each([
    ['brad', { point: 'brad' }],
    ['flat', { point: undefined }],
  ])('the stored angle goes with the twist point when the point becomes %s', (_n, extra) => {
    setup([{ ...ROW, pointAngle: 135 }]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, pointAngle: 135, ...extra }))).toBeNull();
    expect('pointAngle' in row()).toBe(false);
  });
  it('a DIFFERENT angle on a flat row is refused even when the stored row had one', () => {
    setup([{ ...ROW, pointAngle: 135 }]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, point: undefined, pointAngle: 90 }))).toBe(POINT_ANGLE_NOT_TWIST);
    expect(row().pointAngle).toBe(135);
  });
});
