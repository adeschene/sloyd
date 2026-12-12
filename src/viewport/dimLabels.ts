import { isCovered, worldParts } from '../document/document';
import { DIM_EPS, dimensionValue, resolveAnchor } from '../document/placedDims';
import type { SloydDocument } from '../document/types';
import { formatLength } from '../units/length';
import type { Units } from '../units/length';
import { TICK, tokenColor } from './dimDraw';
import type { Projector } from './snapPick';

type P = [number, number, number];

/** One placed dimension as drawn: the segment A to A', the dashed leg A' to B, the end ticks and the label's midpoint. */
export interface DrawnDim {
  id: string;
  seg: [P, P];
  legPts: [P, P];
  value: number;
  ticks: [P, P][];
  mid: P;
  leg: boolean;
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
    if (hidden.size > 0 && [d.a, d.b].some((x) => 'part' in x && isCovered(x.part, hidden))) continue;
    const value = dimensionValue(parts, d);
    const a = resolveAnchor(parts, d.a);
    const b = resolveAnchor(parts, d.b);
    if (value === null || !a || !b) continue;
    const i = d.axis === 'x' ? 0 : d.axis === 'y' ? 1 : 2;
    const a2: P = [a[0], a[1], a[2]];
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
      id: d.id, seg: [a, a2], legPts: [a2, b], value,
      ticks: [tick(a), tick(a2)],
      mid: [(a[0] + a2[0]) / 2, (a[1] + a2[1]) / 2, (a[2] + a2[2]) / 2],
      leg: Math.hypot(a2[0] - b[0], a2[1] - b[1], a2[2] - b[2]) > DIM_EPS,
    });
  }
  return out;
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
 * Each drawn dimension's label as a box on the capture (fu 622): the value through `formatLength` with the document's units
 * (inv 52), centred on the projected midpoint (drei's `center`), everything × `ratio` (the renderer's pixel ratio; `project`
 * gives CSS px). `measure` is the text's width in device px at the scaled font. A midpoint the camera cannot see has no box.
 */
export function layoutDimLabels(
  dims: readonly DrawnDim[],
  units: Units,
  project: Projector,
  ratio: number,
  measure: (text: string) => number,
): LabelBox[] {
  const out: LabelBox[] = [];
  for (const d of dims) {
    const p = project(d.mid);
    if (!p) continue;
    const text = formatLength(d.value, units);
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
