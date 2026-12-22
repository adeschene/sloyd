import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import { rail, sleeveParts, stile } from './splineFixtures';
import { miterCut } from './angleCuts';
import { flatDocument, worldParts } from './tree';
import { applyDowels, dowelPlan } from './dowelledMiters';
import { buildCutList } from './cutlist';
import { applySplines, splinePlan, type SplinePlan } from './splines';
import { applyKeys, keyPlan, type KeyPlan } from './keyedMiters';
import { applyBiscuits, biscuitPlan, type BiscuitPlan } from './biscuits';
import { useStore } from '../store/store';
import type { Board, SloydDocument } from './types';

/**
 * Code review R5 (M1): the four miter planners over LINKED corners. Four mitered members in a pinwheel (a frame flat, a case
 * on edge), every part order, every link subset, the link plain or with one member mirrored. Each planner plans or refuses;
 * none throws, and Dowel answers as Spline and Key do (it built its trial parts before `oneTargetPerGroup` rewrote a group to
 * its representative's rows: the output assertion threw, or every mirrored link refused as split).
 */
function pinwheel(w: number, kind: 'frame' | 'case', off: [number, number, number]): Board[] {
  const t = 0.75;
  const mk = (id: string, rotation: 0 | 90 | 180 | 270, p: [number, number, number]): Board => {
    const b = createBoard({ id, name: id, posture: kind === 'frame' ? 'flat' : 'on-edge', rotation, position: [p[0] + off[0], p[1] + off[1], p[2] + off[2]], length: 12, width: w, thickness: t });
    return { ...b, angleCuts: (['min', 'max'] as const).map((end, i) => ({ id: `m${i}`, ...miterCut({ end, across: kind === 'frame' ? 'width' : 'thickness', longSide: 'min', ratio: 1 }, b) })) };
  };
  const e = kind === 'frame' ? w : t;
  return kind === 'frame'
    ? [mk('P0', 0, [0, 0, 0]), mk('P1', 90, [0, 0, 0]), mk('P2', 180, [0, 0, 12 - e]), mk('P3', 270, [12 - e, 0, 0])]
    : [mk('P0', 0, [0, 0, 12 - e]), mk('P1', 90, [12 - e, 0, 0]), mk('P2', 180, [0, 0, 0]), mk('P3', 270, [0, 0, 0])];
}
const perms = <T,>(xs: T[]): T[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p])));
const s = () => useStore.getState();
const verdict = (f: () => unknown): string => {
  try { const r = f(); return typeof r === 'string' ? 'refused' : 'planned'; } catch (e) { return `THREW ${(e as Error).message}`; }
};
/** A refusal's own sentence, where which one it is matters. */
const said = (f: () => unknown): string => { const r = f(); return typeof r === 'string' ? r : 'planned'; };
const SUBSETS = [['P0', 'P1', 'P2', 'P3'], ['P0', 'P2'], ['P1', 'P3'], ['P0', 'P1']];

describe('the miter planners over linked corners (R5, M1)', () => {
  for (const [kind, w, off] of [['frame', 2.5, [0, 0, 0]], ['case', 2.5, [0, 0, 0]], ['frame', 2.3, [3.3, 0, 2.1]], ['case', 4.1, [3.3, 0.7, 2.1]]] as const) {
    for (const mirror of [false, true]) {
      it(`${kind} ${w}${mirror ? ', one member mirrored' : ''}`, () => {
        const bad: string[] = [];
        let planned = 0;
        for (const order of perms(pinwheel(w, kind, off as [number, number, number]))) {
          for (const sub of SUBSETS) {
            useStore.setState({ doc: { ...createDocument('Frame'), boards: order } as SloydDocument, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
            s().linkBoards(sub);
            if (mirror) s().mirrorLinkedPart(sub[1]!, true);
            const doc = s().doc;
            const ids = worldParts(doc).map((x) => x.id);
            const v = {
              dowel: verdict(() => dowelPlan(doc, ids, { count: null, diameter: null, depth: null })),
              spline: verdict(() => splinePlan(doc, ids, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null })),
              key: verdict(() => keyPlan(doc, ids, { count: null, kerf: null, depth: null, material: null })),
              biscuit: verdict(() => biscuitPlan(doc, ids, { size: null, count: null })),
            };
            // fu 802: keys over a spline plan wherever it does (Auto's biscuit may leave too little), and nothing throws in either order.
            const K = { count: null, kerf: null, depth: null, material: null };
            const S = { count: 1, kerf: null, depth: null, stops: [null, null] as [null, null], through: false, material: null };
            const over = {
              ...(v.spline === 'planned' ? { splineKey: verdict(() => keyPlan(applySplines(doc, splinePlan(doc, ids, S) as SplinePlan), ids, K)) } : {}),
              ...(v.biscuit === 'planned' ? { biscuitKey: said(() => keyPlan(applyBiscuits(doc, biscuitPlan(doc, ids, { size: null, count: null }) as BiscuitPlan), ids, K)) } : {}),
              ...(v.key === 'planned' ? { keySpline: verdict(() => splinePlan(applyKeys(doc, keyPlan(doc, ids, K) as KeyPlan), ids, S)) } : {}),
              ...(v.key === 'planned' ? { keyBiscuit: verdict(() => biscuitPlan(applyKeys(doc, keyPlan(doc, ids, K) as KeyPlan), ids, { size: null, count: null })) } : {}),
            };
            const where = `${order.map((x) => x.id).join(',')} link ${sub.join('+')}`;
            for (const [k, x] of Object.entries(v)) if (x.startsWith('THREW')) bad.push(`${where}: ${k} ${x}`);
            for (const [k, x] of Object.entries(over)) if (x.startsWith('THREW') || (k === 'splineKey' && x !== 'planned') || (k === 'biscuitKey' && x !== 'planned' && !/^The biscuit slots in the miter at .* leave no room for the key kerfs/.test(x))) bad.push(`${where}: ${k} ${x}`);
            if (v.dowel !== v.spline || v.dowel !== v.key) bad.push(`${where}: ${JSON.stringify(v)}`);
            if (v.dowel === 'planned') planned += 1;
          }
        }
        expect(bad.slice(0, 5)).toEqual([]);
        expect(planned).toBeGreaterThan(0);
      });
    }
  }
});

/**
 * Code review R5 (M2, M4; D8 narrowed, the user's ruling 2026-11-22): two placements of ONE definition, the second turned 180°,
 * mirrored or both, plan the same stored numbers, so no planner refuses "linked, but their corners would give …". A frame rounds
 * from the long point (geometry); a case run and a world-referenced thickness from the nearer end or the exact centre.
 */
describe('two placements of one definition plan the same numbers (R5: M2, M4)', () => {
  const frame = (w: number, t: number): Board[] =>
    [stile('L', 'Left', 0, -1, { width: w, thickness: t }), stile('R', 'Right', 12 - w, 1, { width: w, thickness: t }), rail('T', 'Top', true, { width: w, thickness: t }), rail('B', 'Bottom', false, { width: w, thickness: t })];
  const METRIC = { display: 'metric-mm', precision: 16 } as const;
  const CASES: [string, Board[], boolean][] = [
    ['frame 2.5 x 23/32', frame(2.5, 23 / 32), false], ['frame 2.5 x 0.7', frame(2.5, 0.7), false], ['frame 2.5 x 3/4 mm', frame(2.5, 0.75), true],
    ['sleeve 4-1/32', sleeveParts().map((b) => ({ ...b, width: 4 + 1 / 32 })), false], ['sleeve 4.1', sleeveParts().map((b) => ({ ...b, width: 4.1 })), false],
    ['sleeve mm', sleeveParts(), true],
  ];
  for (const [name, boards, metric] of CASES) {
    for (const [how, second] of [['turned', { rotation: 180 }], ['mirrored', { rotation: 0, mirrored: true }], ['turned and mirrored', { rotation: 180, mirrored: true }]] as const) {
      it(`${name}, ${how}`, () => {
        const doc = migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('Two'), ...(metric ? { units: METRIC } : {}),
          definitions: [{ id: 'd', boards, instances: [], hardware: [] }],
          instances: [{ id: 'i', name: 'A', definition: 'd', position: [3, 0, 2], rotation: 0 }, { id: 'j', name: 'B', definition: 'd', position: [40, 0, 2], ...second }] })));
        const ids = worldParts(doc).map((b) => b.id);
        const answers = {
          dowel: dowelPlan(doc, ids, { count: null, diameter: null, depth: null }),
          spline: splinePlan(doc, ids, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null }),
          spline2: splinePlan(doc, ids, { count: 2, kerf: null, depth: null, stops: [null, null], through: false, material: null }),
          key: keyPlan(doc, ids, { count: null, kerf: null, depth: null, material: null }),
          biscuit: biscuitPlan(doc, ids, { size: null, count: null }),
        };
        for (const [k, a] of Object.entries(answers)) expect(typeof a === 'string' ? a : 'planned', k).not.toMatch(/linked, but their corners/);
      });
    }
  }
});

/** Inv 40 under D8: a dowel row centred across a 23/32" thickness is written as the exact centre on BOTH sides (`snapFace`), so two
 *  unlinked copies, one turned 180°, give ONE cut-list row per part (side b's centre carried a few ulps of world round trip). */
describe('a centred dowel row is written bitwise on both sides (R5, inv 40)', () => {
  it('two unlinked 23/32" frames, one turned: two cut-list rows (stiles, rails), four of each', () => {
    const frame = (): Board[] => [stile('L', 'Left', 0, -1, { width: 2.5, thickness: 23 / 32 }), stile('R', 'Right', 9.5, 1, { width: 2.5, thickness: 23 / 32 }),
      rail('T', 'Top', true, { width: 2.5, thickness: 23 / 32 }), rail('B', 'Bottom', false, { width: 2.5, thickness: 23 / 32 })];
    const doc = migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('Two'),
      definitions: [{ id: 'd', boards: frame(), instances: [], hardware: [] }, { id: 'e', boards: frame(), instances: [], hardware: [] }],
      instances: [{ id: 'i', name: 'A', definition: 'd', position: [3, 0, 2], rotation: 0 }, { id: 'j', name: 'B', definition: 'e', position: [40, 0, 2], rotation: 180 }] })));
    const p = dowelPlan(doc, worldParts(doc).map((b) => b.id), { count: null, diameter: null, depth: null });
    if (typeof p === 'string') throw new Error(p);
    const rows = buildCutList(flatDocument(applyDowels(doc, p))).groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.qty)).toEqual([4, 4]);
  });
});
