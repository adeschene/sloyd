import { worldParts } from '../document/document';
import { DIM_EPS, angleOf, angleText, dimensionShown, dimensionValue, offsetOf, resolveAnchor, type AngleReading } from '../document/placedDims';
import { add, dot, len, scale, sub } from '../document/vec';
import type { SloydDocument } from '../document/types';
import { formatLength } from '../units/length';
import { TICK, tokenColor } from './dimDraw';
import type { Projector } from './snapPick';

type P = [number, number, number];

/** One placed dimension as drawn: its line (the segment A to A', stood off by its `offset`, fu 616; or an angle's arc), the dashed legs (A' to B, a
 *  stood-off line's from each point, or an angle's two sides), the
 *  end ticks, the label and where it sits. */
export interface DrawnDim {
  id: string;
  line: P[];
  legs: [P, P][];
  text: string;
  ticks: [P, P][];
  mid: P;
}

/**
 * The placed dimensions the viewport draws (placed-dimensions spec §4): the ONE derivation read by `PlacedDims` and by Save
 * image's capture (fu 622), so the screen and the saved image cannot disagree on which show. Skipped: a detached dimension
 * (an anchor that no longer resolves, or no value) and one whose anchor part is hidden (inv 43: `hiddenIds` is filtered here,
 * never in a selector).
 */
export function placedDimsDrawn(doc: SloydDocument, hiddenIds: readonly string[]): DrawnDim[] {
  const parts = worldParts(doc);
  const hidden = new Set(hiddenIds);
  const out: DrawnDim[] = [];
  for (const d of doc.dimensions) {
    if (!dimensionShown(parts, d, hidden)) continue;
    if (d.axis === 'angle') {
      const r = angleOf(parts, d);
      if (typeof r !== 'string') out.push(angleDim(d.id, r));
      continue;
    }
    const value = dimensionValue(parts, d);
    const a = resolveAnchor(parts, d.a);
    const b = resolveAnchor(parts, d.b);
    if (value === null || !a || !b) continue;
    const text = formatLength(value, doc.units);
    const off = offsetOf(d, a, b) ?? [0, 0, 0];
    if (d.axis === 'aligned') { out.push(alignedDim(d.id, a, b, off, text)); continue; }
    const i = d.axis === 'x' ? 0 : d.axis === 'y' ? 1 : 2;
    const a1 = add(a, off);
    const a2: P = [a1[0], a1[1], a1[2]];
    a2[i] = b[i];
    // A tick runs across the segment along a world axis other than its own.
    const j = i === 1 ? 0 : 1;
    const tick = (p: P): [P, P] => {
      const lo: P = [p[0], p[1], p[2]];
      const hi: P = [p[0], p[1], p[2]];
      lo[j] -= TICK / 2;
      hi[j] += TICK / 2;
      return [lo, hi];
    };
    out.push({
      id: d.id, line: [a1, a2], text,
      ticks: [tick(a1), tick(a2)],
      mid: midOf(a1, a2),
      legs: legsOf([a, a1], [a2, b]),
    });
  }
  return out;
}

const midOf = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** The legs that have a length. */
const legsOf = (...legs: [P, P][]) => legs.filter(([p, q]) => len(sub(q, p)) > DIM_EPS);

/** An aligned dimension (fu 617): the segment from point to point, a leg from each when it stands off them (fu 616), its ticks square to it (level, or along X on an upright one). */
function alignedDim(id: string, pa: P, pb: P, off: P, text: string): DrawnDim {
  const [a, b] = [add(pa, off), add(pb, off)];
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const flat = Math.hypot(dx, dz);
  const across: P = flat > DIM_EPS ? [dz / flat, 0, -dx / flat] : [1, 0, 0];
  const tick = (p: P): [P, P] => [-1, 1].map((k) => p.map((c, i) => c + (k * across[i]! * TICK) / 2) as P) as [P, P];
  return { id, line: [a, b], legs: legsOf([pa, a], [pb, b]), text, ticks: [tick(a), tick(b)], mid: midOf(a, b) };
}

/** An angle's arc: this much of its shorter side, and never more than so many inches (fu 1204). */
const ARC_OF_SIDE = 0.6;
const ARC_MAX = 3;
/** Chords in every arc, whatever its angle: `DimLine` rewrites a line's points in place only while their count holds, and a drawn line given
 *  another count draws the old number of segments. */
const ARC_CHORDS = 36;

/** An angle (fu 1204): the arc at its corner, a dashed line along each side, ticks across the arc's ends, the label at its middle. */
function angleDim(id: string, r: Exclude<AngleReading, string>): DrawnDim {
  const [ua, ub] = [sub(r.a, r.apex), sub(r.b, r.apex)];
  const radius = Math.min(ARC_MAX, ARC_OF_SIDE * Math.min(len(ua), len(ub)));
  const u = scale(ua, 1 / len(ua));
  // Square to `u`, in the angle's plane, on `b`'s side.
  const w0 = sub(ub, scale(u, dot(ub, u)));
  const w = scale(w0, 1 / len(w0));
  const turn = (r.deg * Math.PI) / 180;
  const at = (t: number, off: number): P => add(r.apex, add(scale(u, Math.cos(t) * off), scale(w, Math.sin(t) * off)));
  const tick = (t: number): [P, P] => [at(t, radius - TICK / 2), at(t, radius + TICK / 2)];
  return {
    id, text: angleText(r.deg),
    line: Array.from({ length: ARC_CHORDS + 1 }, (_, k) => at((turn * k) / ARC_CHORDS, radius)),
    legs: [[r.apex, r.a], [r.apex, r.b]], ticks: [tick(0), tick(turn)], mid: at(turn / 2, radius),
  };
}

/** Screen pixels: how near a dimension's line a click must come (fu 618). Less than a guide's: a dimension often runs along a part's edge,
 *  and the part beside it must stay easy to click. */
export const DIM_PICK_PX = 5;
/** Stretches a line is projected in, so one that runs behind the camera is still picked where it shows. */
const PICK_STEPS = 32;

/** The dimension whose drawn line (or dashed leg) passes nearest the cursor, within `radiusPx` (fu 618), or null. Drawn over
 *  everything, so nothing hides one. */
export function dimLineUnder(dims: readonly DrawnDim[], project: Projector, cursor: { x: number; y: number }, radiusPx: number): string | null {
  let best: string | null = null;
  let bestAt = radiusPx;
  const near = (p: P, q: P): number => {
    let min = Infinity;
    let last: { x: number; y: number } | null = null;
    for (let k = 0; k <= PICK_STEPS; k++) {
      const t = k / PICK_STEPS;
      const at = project([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
      if (at && last) {
        const dx = at.x - last.x;
        const dy = at.y - last.y;
        const len = dx * dx + dy * dy;
        const s = len === 0 ? 0 : Math.min(1, Math.max(0, ((cursor.x - last.x) * dx + (cursor.y - last.y) * dy) / len));
        min = Math.min(min, Math.hypot(last.x + dx * s - cursor.x, last.y + dy * s - cursor.y));
      }
      last = at;
    }
    return min;
  };
  for (const d of dims) {
    const at = Math.min(...d.line.slice(1).map((q, i) => near(d.line[i]!, q)), ...d.legs.map((l) => near(...l)));
    if (at <= bestAt && (best === null || at < bestAt)) { best = d.id; bestAt = at; }
  }
  return best;
}

/** `.dim-label`'s box (styles.css): `font: 600 12px/1.3`, `padding: 1px 5px`, a 1px border. CSS px; scaled by the ratio. */
const LABEL_FONT_PX = 12;
const LINE = 1.3;
const PAD_X = 5;
const PAD_Y = 1;
const BORDER = 1;

/** A label's box in DEVICE pixels of the canvas: `x`/`y` the top-left. */
interface LabelBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Each drawn dimension's label as a box on the capture (fu 622): its text as `placedDimsDrawn` built it,
 * centred on the projected midpoint (drei's `center`), everything × `ratio` (the renderer's pixel ratio; `project`
 * gives CSS px). `measure` is the text's width in device px at the scaled font. A midpoint the camera cannot see has no box.
 */
export function layoutDimLabels(
  dims: readonly DrawnDim[],
  project: Projector,
  ratio: number,
  measure: (text: string) => number,
): LabelBox[] {
  const out: LabelBox[] = [];
  for (const d of dims) {
    const p = project(d.mid);
    if (!p) continue;
    const { text } = d;
    const w = measure(text) + 2 * (PAD_X + BORDER) * ratio;
    const h = (LABEL_FONT_PX * LINE + 2 * (PAD_Y + BORDER)) * ratio;
    out.push({ text, x: p.x * ratio - w / 2, y: p.y * ratio - h / 2, w, h });
  }
  return out;
}

/**
 * Paints each label onto the capture's 2D context as `.dim-label` draws it on screen (fu 622): the `--surface` fill, a
 * `--dim-placed` border 1px × `ratio` wide with the `--radius` corners, and the value in `--dim-placed`, `600 12px` ×
 * `ratio` in `--font-num`, centred in the box. Tokens are read at paint time (`tokenColor`; a theme change is honoured).
 */
export function paintDimLabels(ctx: CanvasRenderingContext2D, boxes: readonly LabelBox[], ratio: number): void {
  const ink = tokenColor('--dim-placed', '#d9822b');
  const surface = tokenColor('--surface', '#ffffff');
  const radius = (Number.parseFloat(tokenColor('--radius', '0')) || 0) * ratio;
  ctx.font = labelFont(ratio);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = BORDER * ratio;
  for (const b of boxes) {
    // The border is centred on the path: inset half its width so it lies inside the box, as the CSS border does.
    const inset = (BORDER * ratio) / 2;
    ctx.beginPath();
    // `roundRect` is Chrome 99 / Safari 16 / Firefox 112: an older engine gets square corners rather than a capture that throws
    // (which would lose the whole image, where before this round it saved without the dimensions).
    if (typeof ctx.roundRect === 'function') ctx.roundRect(b.x + inset, b.y + inset, b.w - 2 * inset, b.h - 2 * inset, radius);
    else ctx.rect(b.x + inset, b.y + inset, b.w - 2 * inset, b.h - 2 * inset);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillText(b.text, b.x + b.w / 2, b.y + b.h / 2);
  }
}

/** The label font at `ratio`, for painting and for measuring the text before layout (one string, so the two agree). */
export function labelFont(ratio: number): string {
  return `600 ${LABEL_FONT_PX * ratio}px ${tokenColor('--font-num', 'monospace')}`;
}
