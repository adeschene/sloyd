import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './document';
import { BOX, boxParts, FRAME, frameParts, rail, scarf, stile } from './splineFixtures';
import { flatDocument } from './tree';
import { createBoard, createDocument } from './document';
import { miterCut } from './angleCuts';
import { endFacing } from './geometry';
import { dowelCorners, type DowelCorner } from './dowelledMiters';
import { dowelCompound, dowelLeaning, dowelOffset, dowelRatios, dowelScarf, dowelSteep, dowelTwoParts } from './dowelText';

// Dowelled miters spec §7.1, §3.3 (Task 4): the corner finder, on `splineFixtures.ts`.

const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const find = (boards: Board[], ids: readonly string[]) => dowelCorners(flatDocument(docOf(boards)), ids);
const cornersOf = (boards: Board[], ids: readonly string[]): DowelCorner[] => {
  const m = find(boards, ids);
  if (typeof m === 'string') throw new Error(m);
  return m;
};
/** The left stile modelled with its thickness (1.5, along X) larger than its width (3/4, along Z): a CASE miter on the same
 *  plane as the top rail's FRAME miter (keys.plan.test.ts' fixture). */
function caseStile(): Board {
  const b = createBoard({ id: 'L', name: 'Left', posture: 'upright', rotation: 90, position: [0, 0, 0], length: 12, width: 0.75, thickness: 1.5 });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(b, 1, 1), across: 'thickness', longSide: endFacing(b, 0, -1), ratio: 1 }, b) }] };
}
const ANGLE = (cut: Board['angleCuts']) => cut![0]!;

describe('dowelCorners (spec §7.1)', () => {
  it('the 4 corners of a frame and of a box, each end in one', () => {
    expect(cornersOf(frameParts(), FRAME).map((c) => `${c.a}.${c.endA}-${c.b}.${c.endB}`))
      .toEqual(['L.max-T.min', 'L.min-B.min', 'R.max-T.max', 'R.min-B.max']);
    expect(cornersOf(boxParts(0.75), BOX)).toHaveLength(4);
  });

  it('the run is the shared run along a\'s face u, exact: a narrower partner clamps it; a thinner one does not', () => {
    const S2 = Math.SQRT2;
    // Both 1 1/2" wide: a's whole face diagonal, [0, 1.5·s2] (u from the stile's long point at width 0).
    const full = cornersOf([stile('L', 'Left', 0, -1), rail('T', 'Top', true)], ['L', 'T'])[0]!;
    expect(full.run[0]).toBe(0);
    expect(full.run[1]).toBeCloseTo(1.5 * S2, 12);
    // A 1/2"-thick stile: on a frame miter the thickness is the face's v, so the u run is unchanged (the plan's "half <
    // full" does not hold: thickness narrows v only).
    const thin = cornersOf([stile('L', 'Left', 0, -1, { thickness: 0.5 }), rail('T', 'Top', true)], ['L', 'T'])[0]!;
    expect(thin.run[0]).toBe(0);
    expect(thin.run[1]).toBeCloseTo(1.5 * S2, 12);
    // A 1"-wide rail (its outer edge on the frame's): the shared run along the 1 1/2" stile's face is the rail's diagonal,
    // [0, 1·s2], not the stile's 1.5·s2 (mutated: `run` = a's whole face, red).
    const narrow = cornersOf([stile('L', 'Left', 0, -1), rail('T', 'Top', true, { width: 1 })], ['L', 'T'])[0]!;
    expect(narrow.a).toBe('L');
    expect(narrow.run[0]).toBeCloseTo(0, 12);
    expect(narrow.run[1]).toBeCloseTo(S2, 12);
  });

  it('a mixed frame/case corner is ONE corner (no u-parallel refusal)', () => {
    const c = cornersOf([caseStile(), rail('T', 'Top', true)], ['L', 'T']);
    expect(c).toHaveLength(1);
    expect(`${c[0]!.a}.${c[0]!.endA}-${c[0]!.b}.${c[0]!.endB}`).toBe('L.max-T.min');
  });

  it('a collinear scarf gives dowelScarf (mutated: dropped, red)', () => {
    expect(find(scarf(1), ['A', 'B'])).toBe(dowelScarf('A', 'B'));
    expect(dowelScarf('A', 'B')).toBe('A and B don\'t share an outside corner edge, so there\'s no corner to dowel.');
  });

  it('an end meeting two parts refuses', () => {
    const boards = [...frameParts(), { ...rail('T', 'Top', true), id: 'T2', name: 'Top copy' }];
    expect(find(boards, [...FRAME, 'T2'])).toBe(dowelTwoParts('Left', 'max'));
  });

  it('a leaning part refuses', () => {
    const [L, , T] = frameParts();
    expect(find([{ ...L!, lean: { x: 1e-12, z: 0, face: 'width' as const } }, T!], ['L', 'T'])).toBe(dowelLeaning('Left'));
  });

  it('a compound miter refuses', () => {
    const [L, , T] = frameParts();
    const cut = ANGLE(L!.angleCuts);
    const compound = { ...L!, angleCuts: [{ ...cut, across: { rise: 1e-12, from: 'min' as const } }, ...L!.angleCuts!.slice(1)] };
    expect(find([compound, T!], ['L', 'T'])).toBe(dowelCompound('Left', 'max'));
  });

  it('an offset miter refuses', () => {
    const [L, , T] = frameParts();
    const cut = ANGLE(L!.angleCuts);
    const offset = { ...L!, angleCuts: [{ ...cut, points: cut.points.map(([s, q]) => [s, q + 1e-6]) as typeof cut.points }, ...L!.angleCuts!.slice(1)] };
    expect(find([offset, T!], ['L', 'T'])).toBe(dowelOffset('Left', 'max'));
  });

  it('miters at different angles refuse (a stile at 0.8 against a rail at 1/0.8 lie on one plane)', () => {
    expect(find([stile('L', 'Left', 0, -1, { ratio: 0.8 }), rail('T', 'Top', true, { ratio: 1 / 0.8 })], ['L', 'T'])).toBe(dowelRatios('Left', 'Top'));
  });

  it('a collinear STEEP pair is named a scarf, not steep (copy review fu 824 item E; mutated: steep test before the scarf test, red)', () => {
    const t60 = Math.tan(Math.PI / 3);
    // Equal ratios on a square corner are always 45°, so a steep pair is a collinear one (the scarf fixture): the scarf wins.
    expect(find(scarf(t60), ['A', 'B'])).toBe(dowelScarf('A', 'B'));
    expect(find(scarf(1 + 1e-6), ['A', 'B'])).toBe(dowelScarf('A', 'B'));
    expect(dowelSteep('A')).toBe('A\'s miter is more than 45° off square, so a dowel square to it can\'t be bored from the end.');
    expect(find(scarf(1), ['A', 'B'])).toBe(dowelScarf('A', 'B'));   // 45° exactly
    expect(find(scarf(Math.tan(Math.PI / 6)), ['A', 'B'])).toBe(dowelScarf('A', 'B'));
  });
});
