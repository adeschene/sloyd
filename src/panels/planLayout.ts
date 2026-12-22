import type { Drawing, P2 } from '../document/drawing';

/** SVG user units across a plans figure (cf. DRAW_WIDTH for the part diagrams). */
export const PLAN_WIDTH = 1000;
/** Room on each side of a view for one dimension level (line, ticks, label). */
export const DIM_BAND = 56;
export const VIEW_GAP = 24;
/** One row of placed dimensions beyond a view's overall dimension (placed-dimensions spec §6.2). */
export const DIM_ROW = 40;
/** At most this many rows of placed dimensions per band (front-below, front-right, side-below; spec Amended ruling 2):
 *  with every band full the trio still has room, so its scale stays positive. */
export const PLACED_ROWS_MAX = 6;
/** User units per inch, at most: a small piece is not blown up to fill the page. */
export const MAX_PLAN_SCALE = 24;
/**
 * SVG user units DOWN a front/side/plan figure, at most (fu 254). A figure is drawn at its share of the page
 * width (PLAN_WIDTH = the full width), so this is a height-to-width ratio: 1.25 fits US Letter's printable
 * area (about 7.7 x 10.2 in at browser-default margins) with room left for the section heading and notes.
 */
export const TRIO_MAX_HEIGHT = 1250;
export const ISO_MAX_HEIGHT = 640;
export const ISO_MARGIN = 16;

export interface Rect2 { min: [number, number]; max: [number, number] }
/** SVG position of a view's (min right, max up) corner. */
export interface Placement { x: number; y: number }
/** Rows of placed dimensions (spec §6.2): under the front, right of the front, under the side; and (fu 615) right of the side, under and
 *  right of the plan; and the room (SVG units) reserved for labels that overhang their band (Amended ruling 3): into the front–side gap,
 *  past the side's right band, between the plan and the front, and over the plan. Absent is 0. */
export interface TrioRows {
  frontBelow: number; frontRight: number; sideBelow: number;
  overGap?: number; overRight?: number; overTop?: number;
  sideRight?: number; topBelow?: number; topRight?: number; overPlan?: number;
}
const NO_ROWS: TrioRows = { frontBelow: 0, frontRight: 0, sideBelow: 0 };
export interface TrioLayout { scale: number; width: number; height: number; front: Placement; side: Placement; top: Placement }

const w = (r: Rect2) => r.max[0] - r.min[0];
const h = (r: Rect2) => r.max[1] - r.min[1];

/**
 * Third-angle: plan above front, side right of front, ONE scale so the views align (spec §5.2).
 * Each view has a DIM_BAND on all four sides (chain above/left, overall below/right). The scale fits
 * PLAN_WIDTH across and TRIO_MAX_HEIGHT down, whichever binds (fu 254): fitting the width alone sent a
 * tall piece off the printed page, and `break-inside: avoid` cannot split one figure.
 * `extra` rows of placed dimensions (spec §6.2) widen the front–side gap (`frontRight`) and the right margin (`sideRight`), add
 * `max(frontBelow, sideBelow)` rows under both and `topBelow` between plan and front; the plan's own column (`topRight`) stands in the
 * empty quarter above the side, so it binds only when it is wider than all that; the overhang room widens the gap, the right margin or the plan–front gap. Each counts in
 * its direction's band sum. Zero rows and zero overhang are exactly the layout without them.
 */
export function layoutTrio(front: Rect2, side: Rect2, top: Rect2, extra: TrioRows = NO_ROWS): TrioLayout {
  const right = extra.frontRight * DIM_ROW + (extra.overGap ?? 0);
  const below = Math.max(extra.frontBelow, extra.sideBelow) * DIM_ROW;
  const overRight = extra.overRight ?? 0;
  const overTop = extra.overTop ?? 0;
  const sideRight = (extra.sideRight ?? 0) * DIM_ROW;
  const topBelow = (extra.topBelow ?? 0) * DIM_ROW;
  const topRight = (extra.topRight ?? 0) * DIM_ROW;
  const overPlan = extra.overPlan ?? 0;
  const bands = 4 * DIM_BAND + VIEW_GAP;
  const across = w(front) + w(side);
  const down = h(top) + h(front);
  const byW = across > 0 ? (PLAN_WIDTH - bands - right - overRight - sideRight) / across : Infinity;
  const byH = down > 0 ? (TRIO_MAX_HEIGHT - bands - below - overTop - topBelow - overPlan) / down : Infinity;
  const byPlan = topRight > 0 && w(top) > 0 ? (PLAN_WIDTH - 2 * DIM_BAND - topRight) / w(top) : Infinity;
  const scale = Math.min(byW, byH, byPlan, MAX_PLAN_SCALE);
  const topAt = { x: DIM_BAND, y: DIM_BAND + overPlan };
  const frontAt = { x: DIM_BAND, y: topAt.y + h(top) * scale + DIM_BAND + topBelow + VIEW_GAP + DIM_BAND + overTop };
  const sideAt = { x: DIM_BAND + w(front) * scale + DIM_BAND + right + VIEW_GAP + DIM_BAND, y: frontAt.y };
  return {
    scale,
    width: Math.max(sideAt.x + w(side) * scale + DIM_BAND + sideRight + overRight, topRight > 0 ? topAt.x + w(top) * scale + DIM_BAND + topRight : 0),
    height: frontAt.y + h(front) * scale + DIM_BAND + below,
    front: frontAt, side: sideAt, top: topAt,
  };
}

/** One undimensioned figure (the exploded view): fit the width or ISO_MAX_HEIGHT, whichever binds. */
export function layoutSingle(r: Rect2): { scale: number; width: number; height: number; at: Placement } {
  const byW = w(r) > 0 ? (PLAN_WIDTH - 2 * ISO_MARGIN) / w(r) : Infinity;
  const byH = h(r) > 0 ? ISO_MAX_HEIGHT / h(r) : Infinity;
  const scale = Math.min(byW, byH, MAX_PLAN_SCALE);
  return { scale, width: 2 * ISO_MARGIN + w(r) * scale, height: 2 * ISO_MARGIN + h(r) * scale, at: { x: ISO_MARGIN, y: ISO_MARGIN } };
}

/** Drawing coordinates to SVG: x from the view's min right, y flipped about its max up (SVG y runs down). */
export const toSvg = (d: Drawing, at: Placement, scale: number) => (p: P2): P2 =>
  [at.x + (p[0] - d.bounds.min[0]) * scale, at.y + (d.bounds.max[1] - p[1]) * scale];
