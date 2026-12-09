// fu 983: the misfit deciders across FLUSH NEIGHBOURING drawers (side by side, back to back). Before `engagedCorner`, a part only
// touching a neighbour's end face was a candidate corner: its notes could name the neighbour's Back (a false note), and a
// restored twin found across the shared plane could outvote the real corner and drop its note (a missing note).
import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { applyDovetails, dovetailMisfits, dovetailOrphans, dovetailPlan } from './dovetails';
import { endFacing } from './geometry';
import { applyBoxJoints, boxJointMisfits, boxJointOrphans, boxJointPlan } from './boxJoints';
import { worldParts } from './tree';
import type { Board } from './types';

type Joint = 'through' | 'half-blind' | 'lipped' | 'box';

/** A planned drawer (sides 1/2", Front 3/4", Back `tB`, inside 12 × 16, 6" tall), ids suffixed `tag`, its min corner at x0, z0;
 *  `flip` puts the Back at the min z (a drawer set back to back with another). Jointed by the real planner. */
function drawer(tag: string, x0: number, z0: number, tB: number, flip: boolean, joint: Joint, lap?: number): Board[] {
  const h = 6, tS = 0.5, tF = 0.75, iw = 12, id = 16;
  const D = tF + id + tB;
  const fb = (i: string, name: string, z: number, t: number) => createBoard({
    id: i + tag, name: name + tag, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: t, position: [x0 + tS, 0, z],
  });
  const side = (i: string, name: string, x: number) => createBoard({
    id: i + tag, name: name + tag, posture: 'on-edge', rotation: 90, length: D, width: h, thickness: tS, position: [x, 0, z0],
  });
  const doc = { ...createDocument('D'), boards: [
    fb('f', 'Front', flip ? z0 + D - tF : z0, tF), fb('b', 'Back', flip ? z0 : z0 + tF + id, tB),
    side('l', 'Side left', x0), side('r', 'Side right', x0 + iw + tS),
  ] };
  const ids = ['f', 'b', 'l', 'r'].map((i) => i + tag);
  if (joint === 'box') {
    const p = boxJointPlan(doc, ids, { width: 0.5, swap: false });
    if (typeof p === 'string') throw new Error(p);
    return worldParts(applyBoxJoints(doc, p)) as Board[];
  }
  const p = dovetailPlan(doc, ids, { slope: 8, count: 3, swap: false, joint, ...(lap === undefined ? {} : { lap }) });
  if (typeof p === 'string') throw new Error(p);
  return worldParts(applyDovetails(doc, p)) as Board[];
}

/** Drawer A (Back planned 3/4") with drawer B (Back planned 5/8") flush beside it (`side`, B to A's right) or behind it, back to
 *  back (`back`); then Properties-style thickness edits (min corner kept) of A's Back to `ta` and B's Back to `tb`. */
function pair(joint: Joint, lay: 'side' | 'back', ta: number, tb: number): Board[] {
  const A = drawer('', 0, 0, 0.75, false, joint);
  const ext = (k: 0 | 2) => Math.max(...A.map((b) => b.position[k] + (k === 0 ? (b.rotation === 90 ? b.thickness : b.length) : (b.rotation === 90 ? b.length : b.thickness))));
  const B = lay === 'side' ? drawer('2', ext(0), 0, 0.625, false, joint) : drawer('2', 0, ext(2), 0.625, true, joint);
  return [...A.map((b) => (b.id === 'b' ? { ...b, thickness: ta } : b)), ...B.map((b) => (b.id === 'b2' ? { ...b, thickness: tb } : b))];
}

/** The misfit notes, after asserting no ORPHAN (fu 979: every end here is met, by its partner or a restored twin of it). */
const notes = (joint: Joint, boards: Board[]): string[] => {
  expect(joint === 'box' ? boxJointOrphans(boards) : dovetailOrphans(boards)).toEqual([]);
  return misfitNotes(joint, boards);
};
const misfitNotes = (joint: Joint, boards: Board[]): string[] => (joint === 'box'
  ? boxJointMisfits(boards).map((m) => `${m.part}@${m.partner}${m.pastPartner ? ' past' : ''}`)
  : dovetailMisfits(boards).map((m) => `${m.part}@${m.partner}${m.pastPartner ? ' past' : ''}`)).sort();

describe('misfit notes across flush neighbouring drawers (fu 983)', () => {
  for (const joint of ['through', 'box'] as const) {
    describe(joint, () => {
      it('side by side, A\'s Back thickened: both of A\'s sides noted (one was dropped)', () => {
        expect(notes(joint, pair(joint, 'side', 0.875, 0.625))).toEqual(['l@b', 'r@b'].sort());
      });
      it('side by side, A\'s Back thinned and B\'s thickened: all four noted (B\'s left side was dropped)', () => {
        const past = ' past';
        expect(notes(joint, pair(joint, 'side', 0.5, 0.75))).toEqual([`l@b${past}`, 'l2@b2', `r@b${past}`, 'r2@b2'].sort());
      });
      it('back to back, A\'s Back thickened: A\'s sides name only A\'s Back (they named B\'s too)', () => {
        expect(notes(joint, pair(joint, 'back', 0.875, 0.625))).toEqual(['l@b', 'r@b'].sort());
        expect(notes(joint, pair(joint, 'back', 0.875, 0.875))).toEqual(['l2@b2', 'l@b', 'r2@b2', 'r@b'].sort());
      });
      it('flush neighbours with nothing changed: no notes', () => {
        expect(notes(joint, pair(joint, 'side', 0.75, 0.625))).toEqual([]);
        expect(notes(joint, pair(joint, 'back', 0.75, 0.625))).toEqual([]);
      });
    });
  }
  // Lapped corners were already right here (the pins end's flush rule settled them); the filter must not drop a lapped corner.
  for (const joint of ['half-blind', 'lipped'] as const) {
    it(`${joint}: lapped corners still pair beside a neighbour`, () => {
      expect(notes(joint, pair(joint, 'side', 0.5, 0.75))).toEqual(['l@b', 'l2@b2', 'r@b', 'r2@b2'].sort());
      expect(notes(joint, pair(joint, 'back', 0.875, 0.75))).toEqual(['l2@b2', 'l@b', 'r2@b2', 'r@b'].sort());
    });
  }
  // The least engagement a cut corner has: a half-blind lap 1/16" short of the pins part's thickness (the tails run 1/16" into it).
  it('a half-blind corner engaged by only 1/16" still pairs', () => {
    const A = drawer('', 0, 0, 0.75, false, 'half-blind', 0.6875);
    // Side left thickened (inward): the Front's pins were cut 1/2" deep for it; the Front still meets that side's run by 1/16".
    expect(notes('half-blind', A.map((b) => (b.id === 'l' ? { ...b, thickness: 0.625 } : b)))).toEqual(['b@l', 'f@l'].sort());
  });
  // fu 979 review: back to back, A's Back deleted, B's Back of other stock: a twin of B's Back grown away from B (into A's sides'
  // run) met A's sides' ends. Now orphaned, and no misfit either way.
  for (const joint of ['through', 'box'] as const) {
    for (const tb of [0.25, 0.5, 0.625]) {
      it(`${joint}: back to back, A's Back deleted beside B's ${tb}" Back: A's sides orphaned`, () => {
        const A = drawer('', 0, 0, 0.75, false, joint).filter((b) => b.id !== 'b');
        const ext = Math.max(...A.map((b) => b.position[2] + (b.rotation === 90 ? b.length : b.thickness)));
        const all = [...A, ...drawer('2', 0, ext, tb, true, joint)];
        const got = joint === 'box' ? boxJointOrphans(all).map((o) => `${o.part}@${o.end}`) : dovetailOrphans(all).map((o) => o.part);
        const back = (s: string) => `${s}@${endFacing(A.find((b) => b.id === s)!, 2, 1)}`;
        expect(got.sort()).toEqual(joint === 'box' ? [back('l'), back('r')] : ['l', 'r']);
        expect(misfitNotes(joint, all)).toEqual([]);
      });
    }
  }
  // Residue (recorded in fu 983): A's Back thickened INTO the neighbour (here 1/16" into B's lapped side) is a real overlap, which
  // the checks report; the corner engages, so B's sides may name A's Back too.
});
