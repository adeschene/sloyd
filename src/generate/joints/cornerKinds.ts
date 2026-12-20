import type { FlatDocument, SloydDocument } from '../../document/document';
import { applyBoxJoints, boxJointPlan, defaultFingerWidth, type BoxJointPlan } from '../../document/boxJoints';
import { applyDovetails, DEFAULT_DOVETAIL_SLOPE, dovetailPlan, type DovetailPlan } from '../../document/dovetails';

/** A corner plan as joinery reads it: the corners it joints (two world ids each), its success lines, and its write (on the
 *  document it was planned on). */
export interface CornerPlanned { corners: readonly { a: string; b: string }[]; notes: readonly string[]; apply: () => SloydDocument }

/**
 * A corner joint kind joinery may choose (fu 488 box joints, fu 501 dovetails): its `joint` value, its repair-line words and THE
 * planner (inv 61, inv 62) called with joinery's fields; `parts` are flat indices into `flat` (`doc`'s world parts). The trial
 * (`alreadyJoined.ts` `cornerTrial`) and the build (`cornerBuild.ts` `buildCorners`) read only this.
 */
export interface CornerKind {
  joint: 'box-joint' | 'dovetail';
  words: string;
  plan: (doc: SloydDocument, flat: FlatDocument, parts: readonly number[]) => CornerPlanned | string;
}

/** The box planner's options for a set of parts (fu 488 D1): the default width of the thinnest (Box joint the corners' own default,
 *  `defaultFingerWidth`), the planner's phase (`swap: false`). */
function boxAuto(doc: SloydDocument, flat: FlatDocument, parts: readonly number[]): { width: number; swap: false } {
  return { width: defaultFingerWidth(Math.min(...parts.map((i) => flat.boards[i]!.thickness)), doc.units), swap: false };
}

const idsOf = (flat: FlatDocument, parts: readonly number[]) => parts.map((i) => flat.boards[i]!.id);
/** A planner's answer as joinery reads it: its refusal as it is, else its corners, notes and write. */
function planned<P extends BoxJointPlan | DovetailPlan>(p: P | string, write: (plan: P) => SloydDocument): CornerPlanned | string {
  return typeof p === 'string' ? p : { corners: p.corners, notes: p.notes, apply: () => write(p) };
}

/** Box joints (fu 488): `boxJointPlan` + `applyBoxJoints` with `boxAuto`. */
export const BOX: CornerKind = {
  joint: 'box-joint', words: 'box joint',
  plan: (doc, flat, parts) => planned(boxJointPlan(doc, idsOf(flat, parts), boxAuto(doc, flat, parts)), (p) => applyBoxJoints(doc, p)),
};

/** Joinery's dovetail options (fu 501 D1): Dovetail the corners' defaults (slope `DEFAULT_DOVETAIL_SLOPE`, Auto count, the planner's
 *  tails side), through corners only. */
const DOVETAIL_AUTO = { slope: DEFAULT_DOVETAIL_SLOPE, count: null, swap: false, joint: 'through' } as const;

/** Through dovetails (fu 501): `dovetailPlan` + `applyDovetails` with `DOVETAIL_AUTO`. */
export const DOVETAIL: CornerKind = {
  joint: 'dovetail', words: 'dovetail',
  plan: (doc, flat, parts) => planned(dovetailPlan(doc, idsOf(flat, parts), DOVETAIL_AUTO), (p) => applyDovetails(doc, p)),
};
