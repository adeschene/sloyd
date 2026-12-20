import { applyBoxJoints, boxJointPlan, segment, type FingerSet } from './boxJoints';
import { createBoard, createDocument } from './document';
import type { Board, CutFrom, SloydDocument } from './types';
import type { Units } from '../units/length';

/**
 * TEST-ONLY (never import it from a module): the uneven-corners box-joint oracle (spec §4.3, plan Task 7), moved verbatim
 * out of boxJoints.uneven.test.ts so the planner's tests (Task 8, boxJoints.test.ts) recognise every planned part with
 * the same oracle. Built from the INPUTS (a layout's count, width, odd and odd end, and the margins), never through the
 * recogniser.
 */

const EPS = 1e-9;

/** The planned segment widths, in order from the shared span's min, straight from the layout's numbers. */
export function plannedWidths(count: number, w: number, odd: number, oddEnd: CutFrom): number[] {
  const out = Array.from({ length: count }, () => w);
  if (odd !== w) out[oddEnd === 'min' ? 0 : count - 1] = odd;
  return out;
}

/** The planned notches, part-local on J: `below +` each segment's start, its planned width. Hi is notched at ODD `k`
 *  (`first` 0, every even index); `first` 1 gives the other part's notches (Lo, fingered at both ends). */
export function plannedNotches(H: number, widths: number[], below: number, first: 0 | 1 = 0): [number, number][] {
  const out: [number, number][] = [];
  let starts = 0;
  // A running sum is fine in the ORACLE: it is compared at 1e-9, and it is not the code under test's arithmetic.
  widths.forEach((width, i) => {
    if (i % 2 === first) out.push([below + starts, i === widths.length - 1 ? below + H : below + starts + width]);
    starts += width;
  });
  return out;
}

export type Branch = 'pass 1' | 'pass 2';

/** Which reading applies, from the inputs: today's end-segment rule over the full sequence. */
export function branchOf(widths: number[], w: number, below: number, above: number): { branch: Branch; full: number[] } {
  const full = [...(below > EPS ? [below] : []), ...widths, ...(above > EPS ? [above] : [])];
  const N = full.length;
  const inner = full.slice(1, N - 1).every((s) => Math.abs(s - w) <= EPS);
  const off = [full[0], full[N - 1]].filter((s) => Math.abs(s - w) > EPS);
  const shaped = N >= 4 && inner && off.length <= 1 && off.every((s) => s > 0 && s < 1.25 * w - EPS);
  return { branch: shaped ? 'pass 1' : 'pass 2', full };
}

/** The notch regions a reading rebuilds from its own layout, odd end, phase and span (part-local on J). */
export function rebuilt(set: FingerSet): [number, number][] {
  const base = set.span?.[0] ?? 0;
  const out: [number, number][] = [];
  for (let k = set.fingerAtMin ? 2 : 1; k <= set.layout.count; k += 2) {
    const [lo, hi] = segment(set.layout, k, set.oddEnd ?? 'max');
    out.push([base + lo, base + hi]);
  }
  return out;
}

/**
 * An uneven box-jointed drawer, planned (never by hand): the sides `h` tall, the Front `below` past them under and `above`
 * past them over (world Y), the Back as tall as the sides; stock `t` thick, inside `iw` × `id`; ids f b l r. Fingers `w`.
 * The defaults are the brief's: sides 5 1/4", Front 1" taller (1/2" each way), 3/4" fingers (7 over the 5 1/4" span, which
 * pass 2 reads as a set with a span on the Front). Imperial unless `units` says otherwise (the numbers are inches).
 */
export function unevenBoxDrawer(o: { h?: number; below?: number; above?: number; t?: number; iw?: number; id?: number; w?: number; units?: Units } = {}): SloydDocument {
  const { h = 5.25, below = 0.5, above = 0.5, t = 0.5, iw = 12, id = 16, w = 0.75 } = o;
  const fb = (id_: string, name: string, z: number, tall: boolean): Board => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 0, length: iw, width: tall ? h + below + above : h, thickness: t, position: [t, tall ? -below : 0, z],
  });
  const side = (id_: string, name: string, x: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 90, length: id + 2 * t, width: h, thickness: t, position: [x, 0, 0],
  });
  const doc: SloydDocument = {
    ...createDocument('Drawer'), ...(o.units ? { units: o.units } : {}),
    boards: [fb('f', 'Front', 0, true), fb('b', 'Back', id + t, false), side('l', 'Side left', 0), side('r', 'Side right', iw + t)],
  };
  const plan = boxJointPlan(doc, ['f', 'b', 'l', 'r'], { width: w, swap: false });
  if (typeof plan === 'string') throw new Error(`refused: ${plan}`);
  return applyBoxJoints(doc, plan);
}
