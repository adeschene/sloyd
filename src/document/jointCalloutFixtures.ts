// TEST-ONLY. The joint callouts round's jointed parts (joint callouts spec §9): a dovetailed drawer, a box-jointed drawer and a
// tenoned leg, each built through its own planner (never by hand), so the tags and key lines are read off what a user gets.
// The drawers copy the planners' own fixtures (`dovetailPlan.test.ts`' and `boxJoints.test.ts`' `drawerParts`), left there
// unedited. Never import a test module instead.
import { createBoard, createDocument } from './document';
import { applyDovetails, dovetailPlan, type DovetailOptions } from './dovetails';
import { applyBoxJoints, boxJointPlan } from './boxJoints';
import type { Board, SloydDocument } from './types';

const ok = <T>(p: T | string): T => {
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
};
const DRAWER_IDS = ['f', 'b', 'l', 'r'];

/** The dovetails planner's butt drawer (h 6, sides 1/2", front and back 3/4", inside 12 × 16; ids f b l r), dovetailed with
 *  `{ slope: 8, count: 3, swap: false, ...opts }`. */
export function dovetailedDrawer(opts: Partial<DovetailOptions> = {}): SloydDocument {
  const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
  const fb = (id_: string, name: string, z: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z],
  });
  const side = (id_: string, name: string, x: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0],
  });
  const doc = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', id + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)] };
  return applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { slope: 8, count: 3, swap: false, ...opts })));
}

/** The box-joint planner's butt drawer (1/2" stock, `h` tall, inside 12 × 16; ids f b l r), jointed with 1/2" fingers. */
export function boxJointedDrawer(h = 4): SloydDocument {
  const t = 0.5, iw = 12, id = 16;
  const fb = (id_: string, name: string, z: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: t, position: [t, 0, z],
  });
  const side = (id_: string, name: string, x: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 90, length: id + 2 * t, width: h, thickness: t, position: [x, 0, 0],
  });
  const doc = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', id + t), side('l', 'Side left', 0), side('r', 'Side right', iw + t)] };
  return applyBoxJoints(doc, ok(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false })));
}

const miter = (from: 'min' | 'max') => ({ id: `m${from}`, kind: 'miter' as const, face: 'length' as const, from, along: 'width' as const,
  alongFrom: 'min' as const, points: [[0, 0.25], [2, 0.75]] as [[number, number], [number, number]] });

/** `drawing.test.ts`' leg: id `L`, upright 2 × 2 × 20 at the origin (length on Y), a tenon `t` at the top, 3" long; `mitered`
 *  cuts both ends with that test's miters. */
export function tenonedLeg(o: { mitered?: boolean; diameter?: number } = {}): Board {
  const leg = createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, posture: 'upright', position: [0, 0, 0],
    ...(o.mitered ? { angleCuts: [miter('min'), miter('max')] } : {}) });
  return { ...leg, tenons: [{ id: 't', end: 'max', diameter: o.diameter ?? 1, length: 3 }] };
}
