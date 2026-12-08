import { createBoard, createDocument } from '../../document/document';
import type { Board, SloydDocument } from '../../document/types';
import { BOX, FRAME, boxParts, frameParts } from '../../document/splineFixtures';
import { biscuitFrame } from '../../document/biscuitFixtures';
import { applySplines, splinePlan } from '../../document/splines';
import type { SplineFields } from '../../document/splines';
import { applyKeys, keyPlan } from '../../document/keyedMiters';
import { applyBiscuits, applyButtBiscuits, biscuitPlan, buttBiscuitPlan } from '../../document/biscuits';
import { applyLooseTenons, looseTenonPlan } from '../../document/looseTenonPlan';

// TEST-ONLY (never import it from a module): fu 970's slotted projects, each slot, kerf and face slot made by the real planner
// and applied through its apply function, each with plain parts added for joinery to join (spec "What was measured").

const ok = <T,>(p: T | string): T => {
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
};
const docOf = (name: string, boards: Board[]): SloydDocument => ({ ...createDocument(name), boards });
const withParts = (doc: SloydDocument, ...parts: Board[]): SloydDocument => ({ ...doc, boards: [...doc.boards, ...parts] });
/** One stopped spline per corner, Auto sizes. */
const SPLINE: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };

const splinedBox = () => {
  const d = docOf('Splined box', boxParts(0.75));
  return applySplines(d, ok(splinePlan(d, BOX, SPLINE)));
};
/** A 1/2" bottom (`THIN_PANEL`, the thickest a rabbet site takes) under the box's four walls, flush with their outside. */
const bottomUnder = () => createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', length: 12, width: 16, thickness: 0.5, position: [0, -0.5, 0] });

/** `splineFixtures` `frameParts()` (Left, Right, Top, Bottom; 12" square, 1 1/2" wide, 3/4" thick), one spline per corner, plus
 *  `Panel`: a plain 1/4" panel filling the frame's 9" opening, its ends on the Top and Bottom rails' inner edges (2 sites,
 *  Panel entering; its edges meet the stiles edge to edge, no site). */
export function splinedFrameWithPanel(): SloydDocument {
  const d = docOf('Splined frame', frameParts());
  return withParts(applySplines(d, ok(splinePlan(d, FRAME, SPLINE))),
    createBoard({ id: 'P', name: 'Panel', posture: 'upright', length: 9, width: 9, thickness: 0.25, position: [1.5, 1.5, 0.25] }));
}

/** `boxParts(0.75)` (Front, Back, Side left, Side right; 12 × 16 outside, 4" tall), one spline per corner, plus `Bottom`: a
 *  plain 1/2" bottom under all four walls (4 rabbet sites, Bottom entering each wall). */
export function splinedBoxBottomUnder(): SloydDocument {
  return withParts(splinedBox(), bottomUnder());
}

/** The same box keyed (`keyPlan`, Auto) instead of splined, with the same `Bottom` under the walls (4 rabbet sites). */
export function keyedBoxBottomUnder(): SloydDocument {
  const d = docOf('Keyed box', boxParts(0.75));
  return withParts(applyKeys(d, ok(keyPlan(d, BOX, { count: null, kerf: null, depth: null, material: null }))), bottomUnder());
}

/** The splined box with `Bottom`, a plain 3/4" bottom BETWEEN the walls (its ends into Side left and Side right), and
 *  `Divider`, a plain 3/4" divider standing on it from Front to Back (its ends into both): 4 end-into-face sites. */
export function splinedBoxWithDivider(): SloydDocument {
  return withParts(splinedBox(), ...dividerParts());
}
const dividerParts = () => [
  createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', length: 10.5, width: 14.5, thickness: 0.75, position: [0.75, 0, 0.75] }),
  createBoard({ id: 'dv', name: 'Divider', posture: 'on-edge', rotation: 90, length: 14.5, width: 3.25, thickness: 0.75, position: [5.625, 0.75, 0.75] }),
];

/** The same box keyed (`keyPlan`, Auto) with `splinedBoxWithDivider`'s `Bottom` and `Divider` (4 end-into-face sites). */
export function keyedBoxWithDivider(): SloydDocument {
  const d = docOf('Keyed box', boxParts(0.75));
  return withParts(applyKeys(d, ok(keyPlan(d, BOX, { count: null, kerf: null, depth: null, material: null }))), ...dividerParts());
}

/** `biscuits.butt.test.ts`' carcase (Bottom, Left, Right, Top; 36" wide, 11 1/4" deep, 3/4" stock, the sides between top and
 *  bottom) biscuited by `buttBiscuitPlan` (Auto: two face pairs per joint), plus `Shelf`, a plain shelf between the sides, and
 *  `Divider`, a plain divider from the bottom up to the shelf: 8 end-into-face sites (Left/Right into Bottom/Top, then Shelf
 *  into Left/Right, Divider into Bottom/Shelf). */
export function biscuitCarcase(): SloydDocument {
  const T = 0.75;
  const side = (id: string, name: string, x: number) =>
    createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
  const flatPart = (id: string, name: string, y: number) => createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0] });
  const d = docOf('Biscuit carcase', [flatPart('B', 'Bottom', 0), side('L', 'Left', 0), side('R', 'Right', 36 - T), flatPart('T', 'Top', 30 + T)]);
  const plan = ok(buttBiscuitPlan(d, ['B', 'L', 'R', 'T'], { size: null, count: null }));
  if (plan.skipped.length > 0) throw new Error('biscuitCarcase: a joint was skipped');
  return withParts(applyButtBiscuits(d, plan),
    createBoard({ id: 'S', name: 'Shelf', length: 34.5, width: 11.25, thickness: T, position: [T, 15, 0] }),
    createBoard({ id: 'D', name: 'Divider', length: 14.25, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [17.625, T, 0] }));
}

/** `biscuitFixtures` `biscuitFrame()` (Left, Right, Top, Bottom; 12" square, 2" wide, a centred #10 per end) plus `Panel`, a
 *  plain 1/4" panel filling the 8" opening, its ends on the Top and Bottom rails (2 sites, Panel entering). */
export function biscuitMiterFrameWithPanel(): SloydDocument {
  return withParts(docOf('Biscuit frame', biscuitFrame()),
    createBoard({ id: 'P', name: 'Panel', posture: 'upright', length: 8, width: 8, thickness: 0.25, position: [2, 2, 0.25] }));
}

/** fu 978 (a): `boxParts(0.75, 2)`, a 2" tall box, keyed with TWO keys per corner (`keyPlan`, count 2, other fields Auto), plus
 *  `bottomUnder()`: the lower kerf reaches the bottom rabbet's region, so the rabbet is ruled out by `key kerfs` (measured
 *  2026-12-08; the 4" `keyedBoxBottomUnder`'s kerfs, and this box's single key, stay clear of it). */
export function keyedLowBoxBottomUnder(): SloydDocument {
  const d = docOf('Low keyed box', boxParts(0.75, 2));
  return withParts(applyKeys(d, ok(keyPlan(d, BOX, { count: 2, kerf: null, depth: null, material: null }))), bottomUnder());
}

/** fu 978 (a): `boxParts(0.75, 3)`, a 3" tall box, one #10 biscuit per corner (`biscuitPlan`, a CASE run), plus `bottomUnder()`:
 *  the slot's judged lens reaches the bottom rabbet's region, so the rabbet is ruled out by `biscuit slots` (measured 2026-12-08). A
 *  miter FRAME cannot show this: its lens lies inside the miter face's span, never under the opening a panel's dado runs in. */
export function biscuitBoxBottomUnder(): SloydDocument {
  const d = docOf('Biscuit box', boxParts(0.75, 3));
  return withParts(applyBiscuits(d, ok(biscuitPlan(d, BOX, { size: '10', count: 1 }))), bottomUnder());
}

/** fu 978 (k): `Left` standing on `Bottom` (the carcase's corner, 3/4" stock), the ONE contact carrying BOTH a loose tenon pair and
 *  a face biscuit pair. Neither planner makes this (each skips a contact the other joined, measured 2026-12-08), but a loaded file
 *  can hold it; so it is built from two real plans on the same plain pair, merged: the loose plan's mortises (one, 1" wide, centred)
 *  and the biscuit plan's face slots (two #0), clear of each other along the joint. */
export function looseAndBiscuitedContact(): SloydDocument {
  const T = 0.75;
  const plain = docOf('Both', [
    createBoard({ id: 'B', name: 'Bottom', length: 36, width: 11.25, thickness: T, position: [0, 0, 0] }),
    createBoard({ id: 'L', name: 'Left', length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [0, T, 0] }),
  ]);
  const loose = applyLooseTenons(plain, ok(looseTenonPlan(plain, ['L', 'B'],
    { thickness: null, width: 1, depth: null, count: 1, domino: null, material: null, rows: null, ends: null })));
  const biscuited = applyButtBiscuits(plain, ok(buttBiscuitPlan(plain, ['L', 'B'], { size: '0', count: 2 })));
  return { ...loose, hardware: biscuited.hardware, boards: loose.boards.map((b) => ({ ...b, biscuitSlots: (biscuited.boards.find((x) => x.id === b.id) as Board).biscuitSlots! })) };
}
