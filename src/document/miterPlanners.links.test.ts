import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { miterCut } from './angleCuts';
import { worldParts } from './tree';
import { dowelPlan } from './dowelledMiters';
import { splinePlan } from './splines';
import { keyPlan } from './keyedMiters';
import { biscuitPlan } from './biscuits';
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
            const where = `${order.map((x) => x.id).join(',')} link ${sub.join('+')}`;
            for (const [k, x] of Object.entries(v)) if (x.startsWith('THREW')) bad.push(`${where}: ${k} ${x}`);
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
