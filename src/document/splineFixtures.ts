import { createBoard } from './document';
import type { Board } from './document';
import { miterCut } from './angleCuts';
import { endFacing } from './geometry';

/*
 * TEST-ONLY (never import it from a module): the splined miters planner's fixtures (spec §7, Task 7). An upright mitered frame
 * in the X-Y plane (12 x 12 outside, 1.5 wide, 3/4 thick: splines.joints.test.ts' stiles and rail, closed with a bottom rail), a
 * mitered box of case miters, and collinear scarfs.
 */

export function stile(id: string, name: string, x: number, outer: -1 | 1, o: { ratio?: number; thickness?: number; width?: number } = {}): Board {
  const b = createBoard({ id, name, posture: 'upright', position: [x, 0, 0], length: 12, width: o.width ?? 1.5, thickness: o.thickness ?? 0.75 });
  return { ...b, angleCuts: ([1, -1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(b, 1, s), across: 'width', longSide: endFacing(b, 0, outer), ratio: o.ratio ?? 1 }, b) })) };
}
export function rail(id: string, name: string, top: boolean, o: { ratio?: number; width?: number; x?: number; thickness?: number } = {}): Board {
  // A narrower rail keeps its outer edge on the frame's (so its miters still lie on the stiles' diagonals).
  const w = o.width ?? 1.5;
  const b = createBoard({ id, name, posture: 'on-edge', position: [o.x ?? 0, top ? 12 - w : 0, 0], length: 12, width: w, thickness: o.thickness ?? 0.75 });
  return { ...b, angleCuts: ([-1, 1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(b, 0, s), across: 'width', longSide: endFacing(b, 1, top ? 1 : -1), ratio: o.ratio ?? 1 }, b) })) };
}
export const frameParts = (o: { railWidth?: number } = {}) =>
  [stile('L', 'Left', 0, -1), stile('R', 'Right', 10.5, 1), rail('T', 'Top', true, { width: o.railWidth }), rail('B', 'Bottom', false)];
export const FRAME = ['L', 'R', 'T', 'B'];

/** The frame rabbeted at the INSIDE BACK edge (SM-R14): 3/8" × 3/8" (`size`), run the full length, at the back (world z = 0:
 *  the stiles' thickness MIN face, the on-edge rails' thickness MAX face, their thickness running down world Z) and each part's
 *  own inside edge (the left stile's and bottom rail's width max, the right stile's and
 *  top rail's width min: the short points' side); `edge: 'outside'` puts it at the outside back edge (the long points' side)
 *  instead. `offset` is along the width (the cut enters the thickness face). */
export function rabbetedFrameParts(o: { size?: number; edge?: 'inside' | 'outside' } = {}): Board[] {
  const size = o.size ?? 0.375;
  const inside: Record<string, 'min' | 'max'> = { L: 'max', R: 'min', T: 'min', B: 'max' };
  const side = (id: string) => (o.edge === 'outside' ? (inside[id] === 'max' ? 'min' : 'max') : inside[id]!);
  return frameParts().map((b) => ({ ...b, cuts: [{
    id: 'rb', face: 'thickness' as const, from: (b.id === 'L' || b.id === 'R' ? 'min' : 'max') as 'min' | 'max', across: 'length' as const,
    offset: side(b.id) === 'max' ? b.width - size : 0, width: size, depth: size, stopMin: 0, stopMax: 0,
  }] }));
}

/** A box of case miters: Front/Back along X, the sides along Z, outside 12 x 16, `height` tall (4 by default), stock `t` thick. */
export function boxParts(t: number, height = 4): Board[] {
  const miters = (b: Board, axis: 0 | 2, thicknessAxis: 0 | 2, outer: -1 | 1): Board => ({ ...b, angleCuts: ([-1, 1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(b, axis, s), across: 'thickness', longSide: endFacing(b, thicknessAxis, outer), ratio: 1 }, b) })) });
  const fb = (id: string, name: string, z: number, outer: -1 | 1) =>
    miters(createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: height, thickness: t, position: [0, 0, z] }), 0, 2, outer);
  const side = (id: string, name: string, x: number, outer: -1 | 1) =>
    miters(createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 16, width: height, thickness: t, position: [x, 0, 0] }), 2, 0, outer);
  return [fb('f', 'Front', 0, -1), fb('k', 'Back', 16 - t, 1), side('l', 'Side left', 0, -1), side('r', 'Side right', 12 - t, 1)];
}
export const BOX = ['f', 'k', 'l', 'r'];

/** A collinear scarf along X: A's max end and B's min end on one plane, `ratio` the miter's slope; B `bWidth` wide, its extra
 *  width past A's width max edge (so A's face is the shared face, and B's face runs on past A's short point). */
export function scarf(ratio: number, bWidth = 1.5): Board[] {
  const A0 = createBoard({ id: 'A', name: 'A', posture: 'on-edge', position: [0, 0, 0], length: 10, width: 1.5, thickness: 0.75 });
  const A = { ...A0, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio }, A0) }] };
  const x0 = 10 - bWidth * ratio;
  const B0 = createBoard({ id: 'B', name: 'B', posture: 'on-edge', position: [x0, 0, 0], length: 20 - x0, width: bWidth, thickness: 0.75 });
  return [A, { ...B0, angleCuts: [{ id: 'm', ...miterCut({ end: 'min', across: 'width', longSide: 'max', ratio }, B0) }] }];
}

/** A case-miter SLEEVE standing in the X-Y plane (outside 12 x 12, 4 deep along Z, stock 3/4): a flat top and bottom (width
 *  along +Z) and two upright sides turned 90 (thickness along X, width along −Z), so the two kinds of part run their face u
 *  (toward +width) opposite ways along world Z. Every corner is case-type, its run along Z. */
export function sleeveParts(): Board[] {
  const t = 0.75;
  const miters = (b: Board, axis: 0 | 1, thicknessAxis: 0 | 1, outer: -1 | 1): Board => ({ ...b, angleCuts: ([-1, 1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(b, axis, s), across: 'thickness', longSide: endFacing(b, thicknessAxis, outer), ratio: 1 }, b) })) });
  const flat = (id: string, name: string, y: number, outer: -1 | 1) =>
    miters(createBoard({ id, name, posture: 'flat', rotation: 0, length: 12, width: 4, thickness: t, position: [0, y, 0] }), 0, 1, outer);
  const side = (id: string, name: string, x: number, outer: -1 | 1) =>
    miters(createBoard({ id, name, posture: 'upright', rotation: 90, length: 12, width: 4, thickness: t, position: [x, 0, 0] }), 1, 0, outer);
  return [flat('t', 'Top', 12 - t, 1), flat('b', 'Bottom', 0, -1), side('l', 'Left', 0, -1), side('r', 'Right', 12 - t, 1)];
}
export const SLEEVE = ['t', 'b', 'l', 'r'];
