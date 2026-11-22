import type { InterleavedBufferAttribute } from 'three';
import { LineGeometry } from 'three-stdlib';
import { writeLinePoints } from './DimLine';

// Review V6: the dimension lines' points are rewritten IN PLACE, so a drag step allocates nothing and the shader program
// survives. MUTATE: make writeLinePoints always return false — the "same buffer" test goes red.
describe('writeLinePoints', () => {
  it('refuses a geometry with no buffer of that size (the caller builds one)', () => {
    expect(writeLinePoints(new LineGeometry(), [[0, 0, 0], [1, 0, 0]])).toBe(false);
  });

  it('rewrites the same buffer in place, flagged for upload, with the bounds recomputed', () => {
    const g = new LineGeometry();
    g.setPositions([0, 0, 0, 1, 0, 0]);
    const start = () => g.attributes.instanceStart as InterleavedBufferAttribute;
    const buffer = start().data;
    const version = buffer.version;
    expect(writeLinePoints(g, [[2, 3, 4], [5, 6, 7]])).toBe(true);
    expect(start().data).toBe(buffer);
    expect(Array.from(buffer.array as Float32Array)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(buffer.version).toBeGreaterThan(version);
    expect(g.boundingBox!.min.toArray()).toEqual([2, 3, 4]);
    expect(g.boundingBox!.max.toArray()).toEqual([5, 6, 7]);
  });

  it('a different segment count is refused (built afresh)', () => {
    const g = new LineGeometry();
    g.setPositions([0, 0, 0, 1, 0, 0]);
    expect(writeLinePoints(g, [[0, 0, 0], [1, 0, 0], [2, 0, 0]])).toBe(false);
  });
});
