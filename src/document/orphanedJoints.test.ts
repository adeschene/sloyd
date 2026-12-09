// fu 979 (orphaned joints spec): a dovetail or finger set whose partner was moved away or deleted is ORPHANED (`dovetailOrphans`,
// `boxJointOrphans`, over `meetsEnd`). The misfit fixtures' mutual exclusion lives beside them (misfitPlacements, misfitNeighbours).
import { describe, expect, it } from 'vitest';
import { performance } from 'node:perf_hooks';
import { createBoard, createDocument } from './document';
import { applyDovetails, dovetailFaults, dovetailOrphans, dovetailPlan } from './dovetails';
import { applyBoxJoints, boxJointOrphans, boxJointPlan, fingerSets } from './boxJoints';
import { dovetailsOf, withDovetails } from './dovetailModel';
import { endFacing } from './geometry';
import { worldParts } from './tree';
import type { Board, Instance, SloydDocument } from './types';

type Joint = 'through' | 'half-blind' | 'lipped' | 'box';
const JOINTS: Joint[] = ['through', 'half-blind', 'lipped', 'box'];

/** A planned drawer (sides 1/2", Front and Back 3/4", inside 12 × 16, 6" tall), ids suffixed `tag`, min corner at `x0`. */
function drawerDoc(joint: Joint, tag = '', x0 = 0, tS = 0.5): SloydDocument {
  const fb = (i: string, name: string, z: number) => createBoard({
    id: i + tag, name: name + tag, posture: 'on-edge', rotation: 0, length: 13 - 2 * tS, width: 6, thickness: 0.75, position: [x0 + tS, 0, z],
  });
  const side = (i: string, name: string, x: number) => createBoard({
    id: i + tag, name: name + tag, posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: tS, position: [x, 0, 0],
  });
  const doc = { ...createDocument('D'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.75), side('l', 'Side left', x0), side('r', 'Side right', x0 + 13 - tS)] };
  const ids = ['f', 'b', 'l', 'r'].map((i) => i + tag);
  if (joint === 'box') {
    const p = boxJointPlan(doc, ids, { width: 0.5, swap: false });
    if (typeof p === 'string') throw new Error(p);
    return applyBoxJoints(doc, p);
  }
  const p = dovetailPlan(doc, ids, { slope: 8, count: 3, swap: false, joint });
  if (typeof p === 'string') throw new Error(p);
  return applyDovetails(doc, p);
}
const drawer = (joint: Joint, tag = '', x0 = 0, tS = 0.5) => worldParts(drawerDoc(joint, tag, x0, tS)) as Board[];

/** Orphans as `part@end` (the end a joint is at, world-axis free: `length max`), sorted. */
function orphans(joint: Joint, boards: readonly Board[]): string[] {
  const byId = new Map(boards.map((b) => [b.id, b]));
  if (joint === 'box') return boxJointOrphans(boards).map((o) => `${o.part}@${o.dim} ${o.end}`).sort();
  return dovetailOrphans(boards).map((o) => {
    const d = dovetailsOf(byId.get(o.part)!).find((x) => x.id === o.dovetail)!;
    return `${o.part}@${d.dim} ${d.end}`;
  }).sort();
}
/** The end of side `s` that meets z = `z`, as `part@length end`. */
const sideEnd = (boards: readonly Board[], s: string, atBack: boolean) => {
  const b = boards.find((x) => x.id === s)!;
  return `${s}@length ${endFacing(b, 2, atBack ? 1 : -1)}`;
};

describe('orphaned joints (fu 979)', () => {
  for (const joint of JOINTS) {
    describe(joint, () => {
      it('a fitting drawer: none', () => {
        expect(orphans(joint, drawer(joint))).toEqual([]);
      });
      it('the Back deleted: both sides\' Back ends', () => {
        const w = drawer(joint).filter((b) => b.id !== 'b');
        expect(orphans(joint, w)).toEqual([sideEnd(w, 'l', true), sideEnd(w, 'r', true)].sort());
      });
      it('the Back moved 6" away: both sides\' Back ends, and the Back\'s own two ends (it meets nothing either)', () => {
        const all = drawer(joint);
        const w = all.map((b) => (b.id === 'b' ? { ...b, position: [b.position[0], b.position[1], b.position[2] + 6] as [number, number, number] } : b));
        expect(orphans(joint, w)).toEqual(['b@length max', 'b@length min', sideEnd(all, 'l', true), sideEnd(all, 'r', true)].sort());
      });
      it('Side left deleted: the Front\'s and the Back\'s left ends', () => {
        const w = drawer(joint).filter((b) => b.id !== 'l');
        const got = orphans(joint, w);
        expect(got.map((g) => g.split('@')[0])).toEqual(['b', 'f']);
        expect(got).toHaveLength(2);
      });
      it('a flush neighbour beside a deleted Back is no partner (the engagement test)', () => {
        const A = drawer(joint);
        const W = Math.max(...A.map((b) => b.position[0] + (b.rotation === 90 ? b.thickness : b.length)));
        const B = drawer(joint, '2', W).filter((b) => b.id !== 'b2');
        expect(orphans(joint, [...A, ...B])).toEqual([sideEnd(B, 'l2', true), sideEnd(B, 'r2', true)].sort());
      });
    });
  }

  // fu 979 review: a restored twin grown on the face AWAY from the other part (into its run) engaged, so a flush neighbour of
  // different stock hid a real orphan. `restoredToward` keeps only the face toward the other part.
  for (const joint of ['through', 'half-blind', 'box'] as const) {
    it(`${joint}: beside a drawer of 3/8" sides, B's Front deleted: both of B's sides (an A Front twin hid one)`, () => {
      const A = drawer(joint);
      const B = drawer(joint, '2', 13, 0.375).filter((b) => b.id !== 'f2');
      expect(orphans(joint, B).map((g) => g.split('@')[0])).toEqual(['l2', 'r2']);
      expect(orphans(joint, [...A, ...B]).map((g) => g.split('@')[0])).toEqual(['l2', 'r2']);
    });
    it(`${joint}: beside a drawer of 3/8" sides, A's Side right deleted: A's Front and Back right ends`, () => {
      const A = drawer(joint).filter((b) => b.id !== 'r');
      const B = drawer(joint, '2', 13, 0.375);
      expect(orphans(joint, [...A, ...B]).map((g) => g.split('@')[0])).toEqual(['b', 'f']);
    });
  }

  it('a half-removed corner (the Back\'s own dovetail at one end removed) is silent: the Back still meets the side', () => {
    const w = drawer('through').map((b) => (b.id === 'b' ? withDovetails(b, dovetailsOf(b).slice(1)) as Board : b));
    expect(dovetailsOf(w.find((b) => b.id === 'b')!)).toHaveLength(1);
    expect(orphans('through', w)).toEqual([]);
  });

  it('a faulted dovetail with its partner gone is not reported (its fault note says it builds nothing)', () => {
    const w = drawer('through').filter((b) => b.id !== 'b')
      .map((b) => (b.id === 'l' ? withDovetails(b, dovetailsOf(b).map((d) => ({ ...d, slope: 13 }))) as Board : b));
    const l = w.find((b) => b.id === 'l')!;
    expect(dovetailsOf(l).every((d) => dovetailFaults(l, d).includes('slope'))).toBe(true);
    expect(orphans('through', w)).toEqual([sideEnd(w, 'r', true)]);
  });

  for (const joint of ['through', 'box'] as const) {
    it(`${joint}: a definition placed twice, one copy's Side right (outside the definition) gone: only that copy's ends`, () => {
      const d = drawerDoc(joint);
      const at = (id: string, x: number): Instance => ({ id, name: id, definition: 'd1', position: [x, 0, 0], rotation: 0 });
      const doc: SloydDocument = {
        ...d, boards: d.boards.filter((b) => b.id === 'r'), instances: [at('a', 0), at('c', 40)],
        definitions: [{ id: 'd1', boards: d.boards.filter((b) => b.id !== 'r'), instances: [], hardware: [] }],
      };
      const got = orphans(joint, worldParts(doc) as Board[]);
      expect(got.map((g) => g.split('@')[0])).toEqual(['c/b', 'c/f']);
    });
  }

  it('box: a part whose finger sets read at both ends reports each end on its own', () => {
    const w = drawer('box').filter((b) => b.id !== 'l' && b.id !== 'r');
    const f = w.find((b) => b.id === 'f')!;
    expect(fingerSets(f)).toHaveLength(2);
    expect(orphans('box', w)).toEqual(['b@length max', 'b@length min', 'f@length max', 'f@length min']);
  });

  // Perf (orphaned joints spec D5): 20 drawers 30" apart, every Back deleted (each side's Back end scans every part: the worst
  // case) and the fitting twenty. The MINIMUM of 9 after 10 warm-ups (inv 50: lowered only). Bounds: 3 × the slower quiet
  // minimum measured 2026-12-09.
  for (const joint of ['through', 'box'] as const) {
    it(`perf, ${joint}: 20 drawers, Backs deleted and fitting`, () => {
      const many = (drop: boolean) => Array.from({ length: 20 }, (_, i) => drawer(joint, `-${i}`, 30 * i)).flat()
        .filter((b) => !(drop && /^b-/.test(b.id)));
      const run = (bs: Board[]) => (joint === 'box' ? boxJointOrphans(bs) : dovetailOrphans(bs));
      const time = (bs: Board[]) => {
        for (let i = 0; i < 10; i++) run(bs);
        const t: number[] = [];
        for (let i = 0; i < 9; i++) {
          const s = performance.now();
          run(bs);
          t.push(performance.now() - s);
        }
        return Math.min(...t);
      };
      const orphaned = many(true);
      expect(run(orphaned)).toHaveLength(40);
      const tOrphaned = time(orphaned);
      const tFitting = time(many(false));
      process.stdout.write(`\nPERF ${joint} orphaned ${tOrphaned.toFixed(2)} ms, fitting ${tFitting.toFixed(2)} ms`);
      // Measured quiet (2026-12-09): through 3.9 / 5.9 ms, box 6.9 / 8.9 ms (orphaned / fitting).
      const bound = joint === 'box' ? 27 : 18;
      expect(tOrphaned).toBeLessThan(bound);
      expect(tFitting).toBeLessThan(bound);
    });
  }
});
