import { memo, useId, useMemo } from 'react';
import { stubTenonsOf } from '../document/stubTenons';
import { trioMortiseTenons, type MortiseTenonOf, type ThroughRelation, type TrioMortiseTenon } from '../document/mortiseJoints';
import type { SlotFamily, SlotJoint } from '../document/slotJointKeys';
import type { AnyLine, BandType, Board, PlacedDimension, SloydDocument } from '../document/types';
import { worldParts } from '../document/tree';
import { drawView, FRONT, ISO, SIDE, TOP, type Drawing, type P2, type Seg2, type View } from '../document/drawing';
import type { FingerSetOf } from '../document/fingerCornerKeys';
import { fingerCorners } from '../document/boxJoints';
import { plainKey, trioPlainWood } from '../document/plainWood';
import { planLines } from '../document/planLines';
import { dimensionView, type DimLine } from '../document/dimensions';
import type { Units } from '../units/length';
import { explodeOffsets, type ExplodeMode } from '../document/explode';
import { DIM_LABEL_PAD, EXT_GAP, fitChain, noRoomNote, offDrawingNote, packPlaced, runningNote, type PackedLine, type PlacedLabel } from './planDims';
import { DIM_BAND, DIM_ROW, ISO_MARGIN, PLACED_ROWS_MAX, PLAN_WIDTH, VIEW_GAP, layoutTrio, toSvg, type Placement, type Rect2, type TrioLayout, type TrioRows } from './planLayout';
import { detachedNote, flatNote, placedDimLines, skewAngleNote, skewNote, type PlacedAngle, type PlacedLine, type PlacedLines, type ViewLines } from '../document/placedDims';
import type { Section } from '../document/section';
import { insertDrawings, type InsertHalf } from '../document/insertCaps';
import { cuttingLine, hatchPatterns, HATCHES, plugHatches, markedView, sectionTitle, sectionViewOf, type CuttingLine } from '../document/sectionView';
import { buildCutList, flatDocument } from '../document/document';
import { anchorsFor, balloonNotes, keyAnchorsFor, layoutBalloons, type PlacedBalloon, type PlacedKey } from './planBalloons';
import { hardwareKeys, hardwarePlacements } from '../document/hardware';
import { leanNotes, partFeatures } from '../document/featureKeys';
import { planKeys, type KeyTag } from './planKeys';
import { LABEL_ASCENT, LABEL_DESCENT, LABEL_SIZE, labelWidth } from './diagramLabels';

const TICK = 6;

/**
 * A figure's on-page width: its share of PLAN_WIDTH. CSS draws `.plans-figure` at 100% width, which
 * would stretch a narrower, height-capped figure back to full width — and back off the page (fu 254).
 */
const pageWidth = (width: number) => ({ width: `${(Math.min(width, PLAN_WIDTH) / PLAN_WIDTH) * 100}%` });

type ToSvg = ReturnType<typeof toSvg>;

/** Inches, in drawing coordinates: a segment starting where the previous one ended continues its subpath. */
const CHAIN_EPS = 1e-9;

/**
 * One SVG path for `segs`. Consecutive segments of ONE part that meet (the next starts where the previous ended, within CHAIN_EPS
 * before mapping) are ONE subpath, `M…L…L…`: SVG restarts the dash pattern at every `M`, so a hole's 96-chord rim drawn
 * as 96 subpaths would read solid on the sheet (ruling R2). Joining moves no line; it only carries the dash phase on.
 */
export const pathOf = (segs: Seg2[], map: ToSvg) => {
  let out = '';
  let prev: Seg2 | null = null;
  for (const s of segs) {
    const [ax, ay] = map(s.a);
    const [bx, by] = map(s.b);
    const joined = prev !== null && prev.part === s.part && Math.abs(s.a[0] - prev.b[0]) <= CHAIN_EPS && Math.abs(s.a[1] - prev.b[1]) <= CHAIN_EPS;
    if (!joined) out += `M${ax.toFixed(2)} ${ay.toFixed(2)}`;
    out += `L${bx.toFixed(2)} ${by.toFixed(2)}`;
    prev = s;
  }
  return out;
};

/** Hidden beneath visible (spec §2.4), so a hidden line coinciding with a visible one is covered; a glued part's seams
 *  (glue seams spec §6, fu 562) between them, so an edge covers a seam it coincides with. */
function Lines({ d, map, hidden }: { d: Drawing; map: ToSvg; hidden: boolean }) {
  return (
    <>
      {hidden && d.hidden.length > 0 && <path className="plan-hidden" d={pathOf(d.hidden, map)} />}
      {d.seams && <path className="plan-seam" d={pathOf(d.seams, map)} />}
      <path className="plan-visible" d={pathOf(d.visible, map)} />
    </>
  );
}

/** One dimension line between SVG points a and b, label centred; `vertical` rotates the label. A placed dimension's label
 *  too wide for its span (placed-dimensions spec §6.2, Amended rulings 1, 3) starts just beyond `b` (`past`, the span's far
 *  end) or ends just before `a` (`before`); on a running line (fu 623) it ends just short of `b` (`atTo`) or starts just
 *  beyond `a` (`atFrom`), inside the span. */
function Dim({ a, b, label, vertical, at = 'centre' }: { a: P2; b: P2; label: string; vertical: boolean; at?: PlacedLabel }) {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const tick = (p: P2) => <line x1={p[0] - TICK / 2} y1={p[1] + TICK / 2} x2={p[0] + TICK / 2} y2={p[1] - TICK / 2} />;
  return (
    <g className="plan-dim">
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
      {tick(a)}
      {tick(b)}
      {at === 'past' ? (vertical ? (
        <text className="plan-dim-label" x={b[0] - EXT_GAP} y={b[1] - EXT_GAP} textAnchor="start" transform={`rotate(-90 ${b[0] - EXT_GAP} ${b[1] - EXT_GAP})`}>{label}</text>
      ) : (
        <text className="plan-dim-label" x={b[0] + EXT_GAP} y={b[1] - EXT_GAP} textAnchor="start">{label}</text>
      )) : at === 'before' ? (vertical ? (
        <text className="plan-dim-label" x={a[0] - EXT_GAP} y={a[1] + EXT_GAP} textAnchor="end" transform={`rotate(-90 ${a[0] - EXT_GAP} ${a[1] + EXT_GAP})`}>{label}</text>
      ) : (
        <text className="plan-dim-label" x={a[0] - EXT_GAP} y={a[1] - EXT_GAP} textAnchor="end">{label}</text>
      )) : at === 'atTo' ? (vertical ? (
        <text className="plan-dim-label" x={b[0] - EXT_GAP} y={b[1] + EXT_GAP} textAnchor="end" transform={`rotate(-90 ${b[0] - EXT_GAP} ${b[1] + EXT_GAP})`}>{label}</text>
      ) : (
        <text className="plan-dim-label" x={b[0] - EXT_GAP} y={b[1] - EXT_GAP} textAnchor="end">{label}</text>
      )) : at === 'atFrom' ? (vertical ? (
        <text className="plan-dim-label" x={a[0] - EXT_GAP} y={a[1] - EXT_GAP} textAnchor="start" transform={`rotate(-90 ${a[0] - EXT_GAP} ${a[1] - EXT_GAP})`}>{label}</text>
      ) : (
        <text className="plan-dim-label" x={a[0] + EXT_GAP} y={a[1] - EXT_GAP} textAnchor="start">{label}</text>
      )) : vertical ? (
        <text className="plan-dim-label" x={mx - EXT_GAP} y={my} textAnchor="middle" transform={`rotate(-90 ${mx - EXT_GAP} ${my})`}>{label}</text>
      ) : (
        <text className="plan-dim-label" x={mx} y={my - EXT_GAP} textAnchor="middle">{label}</text>
      )}
    </g>
  );
}

/** SVG units a slanted dimension stands off the points it measures (fu 617): inside DIM_BAND, so the paper always has it. */
const SLANT_OFF = 24;

/** A slanted placed dimension (fu 617): its line parallel to the two points on the side away from `from`, the middle of the drawing, an
 *  extension line from each point, and the label along it, above the line and never upside down. */
function Slanted({ a, b, label, from }: { a: P2; b: P2; label: string; from: P2 }) {
  const [p, q] = a[0] <= b[0] ? [a, b] : [b, a];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const u: P2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  const up: P2 = [u[1], -u[0]];   // across the line, toward the top of the page (u runs left to right)
  const out = ((p[0] + q[0]) / 2 - from[0]) * up[0] + ((p[1] + q[1]) / 2 - from[1]) * up[1] < -1e-6 ? -1 : 1;
  const at = (c: P2, off: number): P2 => [c[0] + up[0] * out * off, c[1] + up[1] * out * off];
  const [p1, q1] = [at(p, SLANT_OFF), at(q, SLANT_OFF)];
  const x = (p1[0] + q1[0]) / 2 + up[0] * EXT_GAP;
  const y = (p1[1] + q1[1]) / 2 + up[1] * EXT_GAP;
  const ext = (c: P2) => { const e = at(c, SLANT_OFF + TICK); return <line className="plan-ext" x1={c[0]} y1={c[1]} x2={e[0]} y2={e[1]} />; };
  const tick = (c: P2) => { const k = [(u[0] + up[0]) * TICK / 2, (u[1] + up[1]) * TICK / 2] as const; return <line x1={c[0] - k[0]} y1={c[1] - k[1]} x2={c[0] + k[0]} y2={c[1] + k[1]} />; };
  return (
    <g className="plan-dim-placed plan-dim-slanted">
      {ext(p)}
      {ext(q)}
      <g className="plan-dim">
        <line x1={p1[0]} y1={p1[1]} x2={q1[0]} y2={q1[1]} />
        {tick(p1)}
        {tick(q1)}
        <text className="plan-dim-label" x={x} y={y} textAnchor="middle" transform={`rotate(${(Math.atan2(u[1], u[0]) * 180) / Math.PI} ${x} ${y})`}>{label}</text>
      </g>
    </g>
  );
}

/** SVG units: an angle's arc (fu 1204), and how much wider each further one at the same corner is drawn. */
const ANGLE_R = 34;
const ANGLE_STEP = 30;

/** An angle (fu 1204): its arc at the corner the short way round, a line from the corner along each side to just past it, and the label
 *  beyond the arc, level, held on the page. */
function Angle({ apex, a, b, label, ring, page }: { apex: P2; a: P2; b: P2; label: string; ring: number; page: { width: number; height: number } }) {
  const r = ANGLE_R + ring * ANGLE_STEP;
  const way = (p: P2) => Math.atan2(p[1] - apex[1], p[0] - apex[0]);
  const from = way(a);
  const turn = Math.atan2(Math.sin(way(b) - from), Math.cos(way(b) - from));
  const at = (t: number, off: number): P2 => [apex[0] + Math.cos(t) * off, apex[1] + Math.sin(t) * off];
  const [p, q] = [at(from, r), at(from + turn, r)];
  const mid = from + turn / 2;
  const half: P2 = [labelWidth(label) / 2, (LABEL_ASCENT + LABEL_DESCENT) / 2];
  const c = at(mid, r + EXT_GAP + Math.abs(Math.cos(mid)) * half[0] + Math.abs(Math.sin(mid)) * half[1]);
  const on = (v: number, h: number, size: number) => Math.min(size - h, Math.max(h, v));
  const ext = (t: number) => { const e = at(t, r + TICK); return <line className="plan-ext" x1={apex[0]} y1={apex[1]} x2={e[0]} y2={e[1]} />; };
  const tick = (t: P2) => <line x1={t[0] - TICK / 2} y1={t[1] + TICK / 2} x2={t[0] + TICK / 2} y2={t[1] - TICK / 2} />;
  return (
    <g className="plan-dim-placed plan-dim-angle">
      {ext(from)}
      {ext(from + turn)}
      <g className="plan-dim">
        <path d={`M${p[0]} ${p[1]}A${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${q[0]} ${q[1]}`} />
        {tick(p)}
        {tick(q)}
        <text className="plan-dim-label" x={on(c[0], half[0], page.width)} y={on(c[1], half[1], page.height) + (LABEL_ASCENT - LABEL_DESCENT) / 2} textAnchor="middle">{label}</text>
      </g>
    </g>
  );
}

interface Fitted { overall: DimLine | null; chain: DimLine[] }

/** Placed dimensions packed into rows (`packPlaced`). */
type Packed = readonly PackedLine[];
/** One view's placed dimensions as laid out: its rows below it, its column beside it, the slanted ones (fu 617), and the SVG units of paper
 *  between the view's own edge and its bands (`pastEdges`, fu 624), 0 when every anchor is on the piece. */
interface ViewFit { h: Packed; v: Packed; slanted: readonly PlacedLine[]; angles: readonly PlacedAngle[]; below: number; right: number }
interface PlacedFit { lay: TrioLayout; front: ViewFit; side: ViewFit; top: ViewFit; notes: string[] }
const NO_FIT: ViewFit = { h: [], v: [], slanted: [], angles: [], below: 0, right: 0 };
type Placed = PlacedLine | PlacedAngle;
const allOf = (l: ViewLines): Placed[] => [...l.h, ...l.v, ...l.slanted, ...l.angles];
/** Where it is anchored on the drawing, an angle's corner included. */
const endsOf = (l: Placed): P2[] => ('apex' in l ? [l.apex, l.a, l.b] : [l.a, l.b]);
const rowsOf = (p: Packed) => p.reduce((n, x) => Math.max(n, x.row + 1), 0);

/** Overhang room is reserved in steps of this many SVG units, so the fit below settles in finitely many passes. */
const OVERHANG_STEP = 8;
const FIT_PASSES = 64;
const reserve = (held: number, asked: number) => (asked > 0 ? held + Math.ceil(asked / OVERHANG_STEP) * OVERHANG_STEP : held);

/** Inches: what counts as on the drawing. */
const ON_DRAWING_EPS = 1e-9;
/** How far off the piece an anchor may be and still be drawn, in the piece's own largest sizes (fu 624): a wall cabinet's height above the
 *  floor is; a point across the room is not, for the paper it needs would shrink every view to nothing. */
const PLACED_REACH = 2;
const withinReach = (l: Placed, d: Drawing, reach: number) => endsOf(l).every((p) => [0, 1].every((k) =>
  p[k]! >= d.bounds.min[k]! - reach - ON_DRAWING_EPS && p[k]! <= d.bounds.max[k]! + reach + ON_DRAWING_EPS));

/** `d`'s bounds taking in the lines' anchors; the SAME bounds when all are on it. */
function taking(d: Drawing, lines: readonly Placed[]): Rect2 {
  const pts = lines.flatMap(endsOf);
  if (pts.every((p) => [0, 1].every((k) => p[k]! >= d.bounds.min[k]! - ON_DRAWING_EPS && p[k]! <= d.bounds.max[k]! + ON_DRAWING_EPS))) return d.bounds;
  const lo = (k: 0 | 1) => Math.min(d.bounds.min[k], ...pts.map((p) => p[k]));
  const hi = (k: 0 | 1) => Math.max(d.bounds.max[k], ...pts.map((p) => p[k]));
  return { min: [lo(0), lo(1)], max: [hi(0), hi(1)] };
}

/**
 * The paper each view needs (fu 624): its drawing, and the anchors of the placed dimensions drawn on it that lie off the piece. The views
 * stay in line: Front and Plan share the way along, Front and Side the way up. No drawing's own bounds move, so what hugs the piece (the
 * chains, the overall dimensions, the tags) stays by it.
 */
function paperFor([f, s, t]: readonly [Drawing, Drawing, Drawing], front: readonly Placed[], side: readonly Placed[], top: readonly Placed[]): readonly [Rect2, Rect2, Rect2] {
  const pf = taking(f, front);
  const ps = taking(s, side);
  const pt = taking(t, top);
  if (pf === f.bounds && ps === s.bounds && pt === t.bounds) return [f.bounds, s.bounds, t.bounds];
  const up: P2 = [Math.min(pf.min[1], ps.min[1]), Math.max(pf.max[1], ps.max[1])];
  const along: P2 = pt === t.bounds ? [pf.min[0], pf.max[0]] : [Math.min(pf.min[0], pt.min[0]), Math.max(pf.max[0], pt.max[0])];
  return [
    { min: [along[0], up[0]], max: [along[1], up[1]] },
    { min: [ps.min[0], up[0]], max: [ps.max[0], up[1]] },
    { min: [along[0], pt.min[1]], max: [along[1], pt.max[1]] },
  ];
}
/**
 * How far past its view's edge each band of rows begins (fu 624), SVG units. A band clears its OWN lines' ends and no more, so a width on
 * the piece stays by the piece though a height beside it runs to the floor. A view's two bands meet at its lower right corner, and there one
 * gives way, onto paper always reserved for it: the column goes past any end off the right; the rows go below every end when a height runs
 * below the view and they would reach its column, or a height's extension line would run through them.
 */
function pastEdges(d: Drawing, hs: readonly PlacedLine[], vs: readonly PlacedLine[], packed: Packed, sc: number): { below: number; right: number } {
  // An end on the piece but for rounding is on it, as `taking` reads it: no paper, and no row moved by a hair.
  const px = (off: number) => (off > ON_DRAWING_EPS ? off * sc : 0);
  const below = (ls: readonly PlacedLine[]) => ls.flatMap((l) => [l.a, l.b]).map((p) => px(d.bounds.min[1] - p[1]));
  const own = Math.max(0, ...below(hs));
  const levels = below(vs);
  const right = Math.max(0, ...[...hs, ...vs].flatMap((l) => [l.a, l.b]).map((p) => px(p[0] - d.bounds.max[0])));
  const top = own + DIM_BAND;
  const reach = Math.max(-Infinity, ...packed.map((p) => p.line.to * sc + (p.label === 'past' ? EXT_GAP + labelWidth(p.line.label) : 0)));
  const column = d.bounds.max[0] * sc + right + DIM_BAND;
  const clash = levels.some((y) => y > top && reach > column - DIM_LABEL_PAD) || levels.some((y) => y > top - EXT_GAP && y < top + rowsOf(packed) * DIM_ROW);
  return { below: clash ? Math.max(own, ...levels) : own, right };
}
/** Where a drawing's own corner goes on paper laid out for `paper`. */
const within = (at: Placement, d: Drawing, paper: Rect2, scale: number): Placement => (paper === d.bounds ? at
  : { x: at.x + (d.bounds.min[0] - paper.min[0]) * scale, y: at.y + (paper.max[1] - d.bounds.max[1]) * scale });

/**
 * The trio's layout with room for its placed dimensions (placed-dimensions spec §6.2), the ONE fit behind both `PlanTrio`
 * and `trioScale` (so the section block keeps the piece trio's scale): lay out, pack at that scale, lay out again with what
 * packing asked for, until it asks for no more.
 * First, a dimension with an anchor off the piece is given the paper it needs (`paperFor`, fu 624, for Amended ruling 4), up to
 * PLACED_REACH; one farther off is NOT drawn, and its view's note says so. It is then never packed, so it is reported once, never
 * also as over the row cap.
 * Each band's label room (Amended ruling 3), toward the next thing on the paper, rows and reserves included:
 * - front-H: after `to`, the front–side gap up to the side's own left band, less DIM_LABEL_PAD; before `from`, the
 *   viewBox's left edge;
 * - side-H: after `to`, the viewBox's right edge; before `from`, back to the side's left band (so a front-H label and a
 *   side-H label at their limits are DIM_LABEL_PAD apart);
 * - front-V and side-V: after `to` (up), the plan–front gap, less the plan's own lower band when it has rows; before `from` (down), the
 *   viewBox's bottom edge, or not at all when the plan has rows;
 * - plan-H (fu 615): as front-H, the plan's column in the way; plan-V: after `to` (up), the viewBox's top edge; never before `from`,
 *   where the plan's rows are.
 * A label fitting neither side overhangs past `to`, and the layout reserves that overhang (`overGap`, `overRight`,
 * `overTop`, `overPlan`), so no label is clipped.
 * Termination: what is reserved only grows (rows keep the larger of reserved and asked, per band; an overhang adds whole
 * OVERHANG_STEPs). Rows are capped at PLACED_ROWS_MAX (ruling 2). An overhang is bounded: every drawn anchor lies on its
 * view's paper (ruling 4, fu 624), so `to` never passes its edge and a label never reaches more than `EXT_GAP +
 * labelWidth` beyond its band; it grows as the scale falls (spans shorten, labels are fixed width) but never past that.
 * So finitely many passes grow anything, and the next one holds; on it, packing at the layout's own scale fits everything
 * it reserves. FIT_PASSES guards the render against a flaw in this argument: reaching it throws in development, and
 * otherwise lays out once more with what was asked, so no overhang is ever left unreserved. No lines: exactly
 * `layoutTrio` without rows.
 */
export function fitPlaced(drawings: readonly [Drawing, Drawing, Drawing], lines: PlacedLines | null): PlacedFit {
  const [f, s, t] = drawings;
  if (!lines) return { lay: layoutTrio(f.bounds, s.bounds, t.bounds), front: NO_FIT, side: NO_FIT, top: NO_FIT, notes: [] };
  const reach = PLACED_REACH * Math.max(...[0, 1].map((k) => f.bounds.max[k]! - f.bounds.min[k]!), s.bounds.max[0] - s.bounds.min[0]);
  const near = (ls: ViewLines, d: Drawing): ViewLines => {
    const keep = (l: Placed) => withinReach(l, d, reach);
    return { h: ls.h.filter(keep), v: ls.v.filter(keep), slanted: ls.slanted.filter(keep), angles: ls.angles.filter(keep) };
  };
  const [fl, sl, tl] = [near(lines.front, f), near(lines.side, s), near(lines.top, t)];
  const [pf, ps, pt] = paperFor(drawings, allOf(fl), allOf(sl), allOf(tl));
  const off = (ls: ViewLines, d: Drawing) => allOf(ls).filter((l) => !withinReach(l, d, reach));
  const attempt = (held: Held) => {
    const paper = layoutTrio(pf, ps, pt, held);
    const sc = paper.scale;
    const lay: TrioLayout = { ...paper, front: within(paper.front, f, pf, sc), side: within(paper.side, s, ps, sc), top: within(paper.top, t, pt, sc) };
    const pack = (ls: readonly PlacedLine[], lo: number, hi: number) => packPlaced(ls, sc, { lo, hi, maxRows: PLACED_ROWS_MAX });
    const below = Math.max(held.frontBelow, held.sideBelow) * DIM_ROW;
    // In each band's own scaled coordinates: SVG distances off the view's edge, the paper's edge at `bounds·scale`.
    const fh = pack(fl.h, pf.min[0] * sc - DIM_BAND,
      pf.max[0] * sc + DIM_BAND + held.frontRight * DIM_ROW + held.overGap + VIEW_GAP - DIM_LABEL_PAD);
    const upTo = (r: Rect2) => r.max[1] * sc + DIM_BAND + VIEW_GAP + (held.topBelow > 0 ? 0 : DIM_BAND) + held.overTop;
    // With rows under the plan a height's label may not reach their band, and never turns down into the rows below: the gap is widened.
    const downTo = (r: Rect2) => r.min[1] * sc - (held.topBelow > 0 ? 0 : DIM_BAND + below);
    const fv = pack(fl.v, downTo(pf), upTo(pf));
    const sh = pack(sl.h, ps.min[0] * sc - DIM_BAND, ps.max[0] * sc + DIM_BAND + held.sideRight * DIM_ROW + held.overRight);
    const sv = pack(sl.v, downTo(ps), upTo(ps));
    const th = pack(tl.h, pt.min[0] * sc - DIM_BAND, pt.max[0] * sc + DIM_BAND + held.topRight * DIM_ROW + held.overGap + VIEW_GAP - DIM_LABEL_PAD);
    const tv = pack(tl.v, pt.min[1] * sc, pt.max[1] * sc + DIM_BAND + held.overPlan);
    const fitOf = (d: Drawing, l: ViewLines, h: Packed, v: Packed): ViewFit => ({ h, v, slanted: l.slanted, angles: l.angles, ...pastEdges(d, l.h, l.v, h, sc) });
    const next: Held = {
      frontBelow: Math.max(held.frontBelow, rowsOf(fh.packed)),
      frontRight: Math.max(held.frontRight, rowsOf(fv.packed)),
      sideBelow: Math.max(held.sideBelow, rowsOf(sh.packed)),
      sideRight: Math.max(held.sideRight, rowsOf(sv.packed)),
      topBelow: Math.max(held.topBelow, rowsOf(th.packed)),
      topRight: Math.max(held.topRight, rowsOf(tv.packed)),
      overGap: reserve(held.overGap, Math.max(fh.overhang, th.overhang)),
      overRight: reserve(held.overRight, sh.overhang),
      overTop: reserve(held.overTop, Math.max(fv.overhang, sv.overhang)),
      overPlan: reserve(held.overPlan, tv.overhang),
    };
    const say = (view: View, all: ViewLines, d: Drawing, h: typeof fh, v: typeof fh) => [
      offDrawingNote(view.title, off(all, d)),
      noRoomNote(view.title, [...h.dropped, ...v.dropped]),
      runningNote(view.title, [...h.packed, ...v.packed]),
    ];
    const notes = [...say(FRONT, lines.front, f, fh, fv), ...say(SIDE, lines.side, s, sh, sv), ...say(TOP, lines.top, t, th, tv)].filter((n): n is string => n !== null);
    const settled = HELD_KEYS.every((k) => next[k] === held[k]);
    return { fit: { lay, front: fitOf(f, fl, fh.packed, fv.packed), side: fitOf(s, sl, sh.packed, sv.packed), top: fitOf(t, tl, th.packed, tv.packed), notes }, next, settled };
  };
  let held: Held = { frontBelow: 0, frontRight: 0, sideBelow: 0, sideRight: 0, topBelow: 0, topRight: 0, overGap: 0, overRight: 0, overTop: 0, overPlan: 0 };
  for (let pass = 1; ; pass++) {
    const r = attempt(held);
    if (r.settled) return r.fit;
    if (pass >= FIT_PASSES) {
      if (import.meta.env.DEV) throw new Error(`fitPlaced: no fit after ${FIT_PASSES} passes`);
      return attempt(r.next).fit;
    }
    held = r.next;
  }
}
type Held = Required<TrioRows>;
const HELD_KEYS: readonly (keyof Held)[] = ['frontBelow', 'frontRight', 'sideBelow', 'sideRight', 'topBelow', 'topRight', 'overGap', 'overRight', 'overTop', 'overPlan'];

/** The circle a running line is measured from (fu 623), in SVG units: inside EXT_GAP·√2, the nearest a label's corner comes. */
const DATUM_R = 5;

/** The leader's end dot, in SVG units. */
const DOT_R = 2.5;

/** One feature tag (feature callouts spec §4.3): a leader from a dot on the drawn line to the circle's edge, the circle
 *  filled with the paper so the lines beneath are masked, the letter centred. */
function KeyMark({ t, r }: { t: KeyTag; r: number }) {
  const dx = t.centre[0] - t.anchor[0];
  const dy = t.centre[1] - t.anchor[1];
  const l = Math.hypot(dx, dy) || 1;
  const ex = t.centre[0] - (dx / l) * r;
  const ey = t.centre[1] - (dy / l) * r;
  return (
    <g className="plans-key-mark" data-letter={t.letter}>
      <path className="plans-leader" d={`M${t.anchor[0]} ${t.anchor[1]}L${ex} ${ey}`} />
      <circle className="plans-leader-dot" cx={t.anchor[0]} cy={t.anchor[1]} r={DOT_R} />
      <circle className="plans-key-tag" cx={t.centre[0]} cy={t.centre[1]} r={r} />
      <text x={t.centre[0]} y={t.centre[1] + (LABEL_ASCENT - LABEL_DESCENT) / 2} textAnchor="middle">{t.letter}</text>
    </g>
  );
}

/** The sheet's construction lines (lines2 spec §6): one thin chain-line path per view, clipped to the drawing's bounds;
 *  nothing joins the dimensions, keys or bounds. Absent when the view shows none (all end-on or outside). */
function ConstructionLines({ lines, view, d, map }: { lines: readonly AnyLine[]; view: View; d: Drawing; map: ToSvg }) {
  const segs = planLines(lines, view, d.bounds);
  if (segs.length === 0) return null;
  return <path className="plan-construction" d={segs.map((s) => `M${map(s.a).map((n) => n.toFixed(2)).join(' ')}L${map(s.b).map((n) => n.toFixed(2)).join(' ')}`).join('')} />;
}

/** Packed placed dimensions, outermost row first, stored order kept within a row (a stable sort). */
const byRowOutermostFirst = (ps: Packed): PackedLine[] => [...ps].sort((p, q) => q.row - p.row);

/** One elevation with its dimensions: chain above/left, overall below/right (spec §5.4); placed dimensions in rows beyond
 *  the overall one, each extension line from its anchor (placed-dimensions spec §6.2). */
function Elevation({ d, at, scale, h, v, view, lines, placed, page }: {
  d: Drawing; at: Placement; scale: number; h: Fitted; v: Fitted; view: View; lines?: readonly AnyLine[]; placed: ViewFit; page: { width: number; height: number };
}) {
  const { h: placedH, v: placedV, below: pastBelow, right: pastRight } = placed;
  const map = toSvg(d, at, scale);
  const left = at.x;
  const right = at.x + (d.bounds.max[0] - d.bounds.min[0]) * scale;
  const top = at.y;
  const bottom = at.y + (d.bounds.max[1] - d.bounds.min[1]) * scale;
  const X = (r: number) => map([r, 0])[0];
  const Y = (u: number) => map([0, u])[1];
  const hDim = (line: DimLine, y: number, edge: number) => (
    <g key={`h${y}${line.from}`}>
      <line className="plan-ext" x1={X(line.from)} y1={edge} x2={X(line.from)} y2={y + (y > edge ? TICK : -TICK)} />
      <line className="plan-ext" x1={X(line.to)} y1={edge} x2={X(line.to)} y2={y + (y > edge ? TICK : -TICK)} />
      <Dim a={[X(line.from), y]} b={[X(line.to), y]} label={line.label} vertical={false} />
    </g>
  );
  const vDim = (line: DimLine, x: number, edge: number) => (
    <g key={`v${x}${line.from}`}>
      <line className="plan-ext" x1={edge} y1={Y(line.from)} x2={x + (x > edge ? TICK : -TICK)} y2={Y(line.from)} />
      <line className="plan-ext" x1={edge} y1={Y(line.to)} x2={x + (x > edge ? TICK : -TICK)} y2={Y(line.to)} />
      <Dim a={[x, Y(line.from)]} b={[x, Y(line.to)]} label={line.label} vertical />
    </g>
  );
  const datumMark = (p: P2, id: string) => <circle key={`pc${id}`} className="plan-dim-datum" cx={p[0]} cy={p[1]} r={DATUM_R} />;
  const hRow = (row: number) => bottom + pastBelow + DIM_BAND + (row + 1) * DIM_ROW - 8;
  const vRow = (row: number) => right + pastRight + DIM_BAND + (row + 1) * DIM_ROW - 8;
  const hPlaced = ({ line, row, label, span }: PackedLine) => {
    const y = hRow(row);
    const ext = (p: P2) => <line className="plan-ext" x1={X(p[0])} y1={Y(p[1])} x2={X(p[0])} y2={y + (y > Y(p[1]) ? TICK : -TICK)} />;
    return (
      <g className="plan-dim-placed" key={`ph${line.id}`}>
        {ext(line.a)}
        {ext(line.b)}
        <Dim a={[X(span[0]), y]} b={[X(span[1]), y]} label={line.label} vertical={false} at={label} />      </g>
    );
  };
  const vPlaced = ({ line, row, label, span }: PackedLine) => {
    const x = vRow(row);
    const ext = (p: P2) => <line className="plan-ext" x1={X(p[0])} y1={Y(p[1])} x2={x + (x > X(p[0]) ? TICK : -TICK)} y2={Y(p[1])} />;
    return (
      <g className="plan-dim-placed" key={`pv${line.id}`}>
        {ext(line.a)}
        {ext(line.b)}
        <Dim a={[x, Y(span[0])]} b={[x, Y(span[1])]} label={line.label} vertical at={label} />      </g>
    );
  };
  return (
    <g>
      <Lines d={d} map={map} hidden />
      {lines && <ConstructionLines lines={lines} view={view} d={d} map={map} />}
      {/* Placed dimensions first, the OUTERMOST row first (code review R9, the user's ruling 2026-11-24): a placed
          extension line runs from its anchor out through the overall dimension's band and every nearer row, so each label
          it passes is drawn after it and its halo (`.plan-dim-label`, styles.css) masks the line. No placed dimension: the
          markup is exactly as before (inv 65). */}
      {byRowOutermostFirst(placedH).map(hPlaced)}
      {byRowOutermostFirst(placedV).map(vPlaced)}
      {/* The circles last: every member's extension line runs through its running line's datum, and the circle masks them. */}
      {placedH.map((p) => p.datum !== undefined && datumMark([X(p.datum), hRow(p.row)], p.line.id))}
      {placedV.map((p) => p.datum !== undefined && datumMark([vRow(p.row), Y(p.datum)], p.line.id))}
      {placed.slanted.map((l) => <Slanted key={`ps${l.id}`} a={map(l.a)} b={map(l.b)} label={l.label} from={[(left + right) / 2, (top + bottom) / 2]} />)}
      {placed.angles.map((l) => <Angle key={`pa${l.id}`} apex={map(l.apex)} a={map(l.a)} b={map(l.b)} label={l.label} ring={l.ring} page={page} />)}
      {h.overall && hDim(h.overall, bottom + DIM_BAND / 2, bottom)}
      {h.chain.map((c) => hDim(c, top - DIM_BAND / 2, top))}
      {v.overall && vDim(v.overall, right + DIM_BAND / 2, right)}
      {v.chain.map((c) => vDim(c, left - DIM_BAND / 2, left))}
    </g>
  );
}

/** No band types: ONE stable array, so the trio cache and the memos below hold for a caller that passes none. */
const NO_BAND_TYPES: readonly BandType[] = Object.freeze([]);

/** The trio's three drawings, cached on the band types ARRAY then the parts ARRAY (worldParts and planAssemblies hand out
 *  stable arrays), so the section block reads the piece trio's scale without drawing it twice (section views spec §3.3, as
 *  amended). Two levels (edge banding chunk 2): a band type edit keeps `doc.boards` — and so a parts-only key — while it
 *  moves every glue line. */
const trioCache = new WeakMap<readonly BandType[], WeakMap<readonly Board[], readonly [Drawing, Drawing, Drawing]>>();
/** The same, a third level keyed on the printed-set lookup (`planFingerSets`, stable per document); no lookup is the cache above exactly. */
const trioCacheFingers = new WeakMap<FingerSetOf, typeof trioCache>();
export function trioDrawings(parts: readonly Board[], bandTypes: readonly BandType[], fingerSetOf?: FingerSetOf): readonly [Drawing, Drawing, Drawing] {
  let cache = trioCache;
  if (fingerSetOf) {
    let c = trioCacheFingers.get(fingerSetOf);
    if (!c) { c = new WeakMap(); trioCacheFingers.set(fingerSetOf, c); }
    cache = c;
  }
  let byParts = cache.get(bandTypes);
  if (!byParts) { byParts = new WeakMap(); cache.set(bandTypes, byParts); }
  const hit = byParts.get(parts);
  if (hit) return hit;
  const opts = fingerSetOf ? { bandTypes, fingerSetOf } : { bandTypes };
  const out = [drawView(parts, FRONT, undefined, opts), drawView(parts, SIDE, undefined, opts), drawView(parts, TOP, undefined, opts)] as const;
  byParts.set(parts, out);
  return out;
}
/** The trio's scale, as `PlanTrio` draws it: with `placed` (and the document's `units`, which size their labels) the
 *  rows they need are fitted too (`fitPlaced`); none, or `[]`, is exactly the scale without them. */
export function trioScale(parts: readonly Board[], bandTypes?: readonly BandType[]): number;
export function trioScale(parts: readonly Board[], bandTypes: readonly BandType[], placed: readonly PlacedDimension[], units: Units, fingerSetOf?: FingerSetOf): number;
export function trioScale(parts: readonly Board[], bandTypes: readonly BandType[] = NO_BAND_TYPES, placed?: readonly PlacedDimension[], units?: Units, fingerSetOf?: FingerSetOf): number {
  const lines = placed && placed.length > 0 && units ? placedDimLines(parts, placed, units) : null;
  return fitPlaced(trioDrawings(parts, bandTypes, fingerSetOf), lines).lay.scale;
}

/** Front, side and plan of `parts`, third-angle, one scale, dimensioned (spec §5.2), and, when `keyed`, the features of
 *  those parts as lettered tags with a key list (feature callouts spec §4). Memoised on its props (fu 263): a tick of the
 *  sheet's Explode slider re-renders the sheet, never these — so `keyed` must be a stable set. */
export const PlanTrio = memo(function PlanTrio({ parts, units, label, keyed, section, bandTypes = NO_BAND_TYPES, lines, placed, relationOf, slotJointOf, fingerSetOf }: {
  parts: readonly Board[]; units: Units; label: string; keyed?: ReadonlySet<string>; section?: Section | null;
  /** The key's through-tenon relation lookup (`planRelations`; stable per document), absent: no relation words. */
  relationOf?: (partId: string, tenonId: string) => ThroughRelation | undefined;
  /** The key's slot joint lookup (`planSlotJoints`; stable per document), absent: every slot keyed alone (slot joint callouts spec §3). */
  slotJointOf?: (partId: string, slotId: string, family: SlotFamily) => SlotJoint | undefined;
  /** The printed box-joint set lookup (`planFingerSets`; stable per document), absent: every set prints its own reading (uneven corners PR-3). */
  fingerSetOf?: FingerSetOf;
  /** The project's band types (`doc.bandTypes`): glue lines and band keys (edge banding chunk 2). */
  bandTypes?: readonly BandType[];
  /** The project's construction lines, when the sheet's box is ticked; absent or empty draws exactly as before. Keep it a stable array (the memo). */
  lines?: readonly AnyLine[];
  /** The project's placed dimensions (`doc.dimensions`), the PIECE trio only (placed-dimensions spec §6); absent or empty
   *  draws exactly as before. Keep it a stable array (the memo). */
  placed?: readonly PlacedDimension[];
}) {
  const views = useMemo(() => {
    const ds = trioDrawings(parts, bandTypes, fingerSetOf);
    return [FRONT, SIDE, TOP].map((view: View, i) => ({ view, d: ds[i]!, dims: dimensionView(parts, view, units) }));
  }, [parts, units, bandTypes, fingerSetOf]);
  const [front, side, top] = views as [typeof views[0], typeof views[0], typeof views[0]];
  const placedLines = useMemo(() => (placed && placed.length > 0 ? placedDimLines(parts, placed, units) : null), [parts, placed, units]);
  const fit = useMemo(() => fitPlaced(trioDrawings(parts, bandTypes, fingerSetOf), placedLines), [parts, bandTypes, placedLines, fingerSetOf]);
  const lay = fit.lay;
  const notes: string[] = [];
  const draw = (x: typeof front, at: Placement, placed: ViewFit) => {
    const h = fitChain(x.dims.horizontal, lay.scale);
    const v = fitChain(x.dims.vertical, lay.scale);
    for (const n of [h.note, v.note]) if (n) notes.push(`${x.view.title}: ${n}`);
    return <Elevation key={x.view.title} d={x.d} at={at} scale={lay.scale} view={x.view} lines={lines && lines.length > 0 ? lines : undefined}
      h={{ overall: x.dims.horizontal.overall, chain: h.chain }}
      v={{ overall: x.dims.vertical.overall, chain: v.chain }}
      placed={placed} page={lay} />;
  };
  const drawn = [draw(top, lay.top, fit.top), draw(front, lay.front, fit.front), draw(side, lay.side, fit.side)];
  const marked = section ? (markedView(section) === 'top' ? { x: top, at: lay.top } : { x: front, at: lay.front }) : null;
  const line = section && marked ? cuttingLine(section, marked.x.view, marked.x.d) : null;
  // Each paired box-joint end's corner (joint callouts spec, Amended 2026-11-29, JC-1), off the TRIO'S OWN parts, so a definition
  // placed twice never shares a key (its two copies are different indices). Keyed by the world part's id and its own set's end.
  const corners = useMemo(() => {
    const out = new Map<string, string>();
    if (keyed) for (const c of fingerCorners(parts)) for (const e of c.ends) out.set(`${parts[e.part]!.id}|${e.dim}-${e.end}`, c.key);
    return out;
  }, [parts, keyed]);
  // Each seated mortise and tenon off the TRIO'S OWN parts (fu 714, spec §3.1; the corners' precedent): one instance per world
  // joint. A part's lookup answers only when BOTH halves are keyed here (builder check 3); else its plain line.
  const mts = useMemo((): Map<string, TrioMortiseTenon> | null => (keyed ? trioMortiseTenons(parts, bandTypes) : null), [parts, bandTypes, keyed]);
  // The tongues a groove alone holds (stub frames spec ST3, fu 1226 (b)), off the trio's own parts, their groove's part keyed here too.
  const stubs = useMemo(() => new Set(keyed ? stubTenonsOf(parts).filter((s) => keyed.has(parts[s.groovePart]!.id)).map((s) => `${parts[s.tenonPart]!.id}|${s.tenon}`) : []), [parts, keyed]);
  // What an uneven corner leaves plain (fu 652), off the trio's own parts too: both parts of the corner say it, so they share a letter.
  const plains = useMemo(() => (keyed ? trioPlainWood(parts, units, fingerSetOf) : null), [parts, units, keyed, fingerSetOf]);
  const features = useMemo(() => {
    if (!keyed) return [];
    const mortiseTenonOf = (b: Board): MortiseTenonOf => (k, id) => {
      const j = mts?.get(`${b.id}|${k}:${id}`);
      return j && keyed.has(j.tenonBoard.id) && keyed.has(j.mortiseBoard.id) ? j : undefined;
    };
    return parts.filter((b) => keyed.has(b.id)).flatMap((b) => partFeatures(b, units, bandTypes,
      relationOf && ((id) => relationOf(b.id, id)), slotJointOf && ((id, fam) => slotJointOf(b.id, id, fam)), fingerSetOf && ((set) => fingerSetOf(b, set)),
      (dim, end) => corners.get(`${b.id}|${dim}-${end}`), mortiseTenonOf(b),
      (dim, end) => plains?.get(plainKey(b.id, dim, end)), (id) => stubs.has(`${b.id}|${id}`)));
  }, [parts, units, keyed, bandTypes, relationOf, slotJointOf, fingerSetOf, corners, mts, plains, stubs]);
  // `lay` is a pure function of `views` and `fit`.
  const keys = useMemo(() => planKeys(features,
    [{ view: TOP, d: top.d, at: lay.top }, { view: FRONT, d: front.d, at: lay.front }, { view: SIDE, d: side.d, at: lay.side }],
    lay.scale, lay), [features, views, fit]); // eslint-disable-line react-hooks/exhaustive-deps
  // Splayed legs §6.2: each keyed leaning part's note, once per sheet (the keying is the feature callouts'), built in the
  // document layer (inv 19); listed here only. Two same-named parts may read alike, so the list keys by position.
  const leaning = useMemo(() => leanNotes(parts, keyed), [parts, keyed]);
  notes.push(...leaning);
  if (keys.notShown.length > 0) notes.push(`Not shown in these views: ${keys.notShown.join('; ')}.`);
  if (keys.unkeyed.length > 0) notes.push(`Not lettered (no room): ${keys.unkeyed.join(', ')}.`);
  notes.push(...fit.notes);
  if (placedLines && placedLines.skew.length > 0) notes.push(skewNote(placedLines.skew));
  if (placedLines && placedLines.skewAngles.length > 0) notes.push(skewAngleNote(placedLines.skewAngles));
  if (placedLines && placedLines.flat > 0) notes.push(flatNote(placedLines.flat));
  if (placedLines && placedLines.detached > 0) notes.push(detachedNote(placedLines.detached));
  return (
    <figure className="plans-figure-wrap">
      <svg className="plans-figure" viewBox={`0 0 ${lay.width} ${lay.height}`} style={pageWidth(lay.width)} fontSize={LABEL_SIZE}
        role="img" aria-label={`${label}: front, side and plan`}>
        {drawn}
        {keys.tags.map((t, n) => <KeyMark key={n} t={t} r={keys.radius} />)}
        {line && marked && <CuttingMark line={line} map={toSvg(marked.x.d, marked.at, lay.scale)} view={marked.x.view.title} />}
      </svg>
      {keys.lines.length > 0 && (
        <ul className="plans-key">
          {keys.lines.map((l) => <li key={l.letter}><span className="plans-key-letter">{l.letter}</span> {l.shown}</li>)}
        </ul>
      )}
      {notes.length > 0 && <ul className="plans-notes">{notes.map((n, i) => <li key={`${i}:${n}`}>{n}</li>)}</ul>}
    </figure>
  );
});

/** SVG units: the line's run past the view at each end, the arrow's length, its head. */
const CUT_OVERRUN = 12;
const CUT_ARROW = 22;
const CUT_HEAD = 6;

/** The cutting-plane line (section views spec §2.4): a heavy chain line past the view, an arrow at each end pointing in
 *  the direction of sight, "A" beyond each arrow. Not a feature tag: tags may sit over it (fu 381's ruling). */
function CuttingMark({ line, map, view }: { line: CuttingLine; map: ToSvg; view: string }) {
  const a = map(line.a);
  const b = map(line.b);
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const A: P2 = [a[0] - u[0] * CUT_OVERRUN, a[1] - u[1] * CUT_OVERRUN];
  const B: P2 = [b[0] + u[0] * CUT_OVERRUN, b[1] + u[1] * CUT_OVERRUN];
  const s: P2 = [line.sight[0], -line.sight[1]]; // SVG y runs down
  const end = (p: P2, key: string) => {
    const tip: P2 = [p[0] + s[0] * CUT_ARROW, p[1] + s[1] * CUT_ARROW];
    const back: P2 = [tip[0] - s[0] * CUT_HEAD, tip[1] - s[1] * CUT_HEAD];
    const label: P2 = [tip[0] + s[0] * LABEL_SIZE * 0.8, tip[1] + s[1] * LABEL_SIZE * 0.8 + (LABEL_ASCENT - LABEL_DESCENT) / 2];
    return (
      <g key={key}>
        <path className="plans-cut-arrow" d={`M${p[0]} ${p[1]}L${tip[0]} ${tip[1]}M${back[0] - s[1] * CUT_HEAD} ${back[1] + s[0] * CUT_HEAD}L${tip[0]} ${tip[1]}L${back[0] + s[1] * CUT_HEAD} ${back[1] - s[0] * CUT_HEAD}`} />
        <text x={label[0]} y={label[1]} textAnchor="middle">A</text>
      </g>
    );
  };
  return (
    <g className="plans-cut-mark" data-view={view}>
      <path className="plans-cut-line" d={`M${A[0]} ${A[1]}L${B[0]} ${B[1]}`} />
      {end(A, 'a')}
      {end(B, 'b')}
    </g>
  );
}

const polysPath = (polys: P2[][], map: ToSvg) =>
  polys.map((p) => `M${p.map((q) => map(q).map((n) => n.toFixed(2)).join(' ')).join('L')}Z`).join('');

/** Section A–A (section views spec §2.3): the assembled piece cut by the viewport's plane, at the piece trio's scale —
 *  hatched caps over a paper ground, the visible lines beyond, the cap outlines heavy. No dimensions, tags or hidden lines. */
export const SectionBlock = memo(function SectionBlock({ parts, section, units, scale, exploded, bandTypes = NO_BAND_TYPES, inserts }: {
  parts: readonly Board[]; section: Section; units: Units; scale: number; exploded: boolean; bandTypes?: readonly BandType[];
  /** What fills the joints' slots (`jointInserts`, fu 796, 805, 838). */
  inserts?: ReadonlyMap<string, readonly InsertHalf[]>;
}) {
  const pid = useId();
  const d = useMemo(() => drawView(parts, sectionViewOf(section), undefined, { hiddenLines: false, section, bandTypes }), [parts, section, bandTypes]);
  const caps = d.caps ?? [];
  const filled = useMemo(() => (inserts && inserts.size > 0 ? insertDrawings(parts, inserts, section) : []), [parts, inserts, section]);
  const hatch = useMemo(() => hatchPatterns(caps), [caps]);
  const plugHatch = useMemo(() => plugHatches(caps, hatch), [caps, hatch]);
  const title = sectionTitle(section, parts, units);
  const note = exploded && <ul className="plans-notes"><li>Cut through the assembled piece at the viewport's position.</li></ul>;
  if (caps.length === 0 && filled.length === 0) {
    return (
      <section className="plans-section">
        <p className="plans-notes">Section A–A: the cut meets no part of the assembled piece.</p>
        {note}
      </section>
    );
  }
  const width = (d.bounds.max[0] - d.bounds.min[0]) * scale + 2 * ISO_MARGIN;
  const height = (d.bounds.max[1] - d.bounds.min[1]) * scale + 2 * ISO_MARGIN;
  const map = toSvg(d, { x: ISO_MARGIN, y: ISO_MARGIN }, scale);
  return (
    <section className="plans-section">
      <h3>{title}</h3>
      <figure className="plans-figure-wrap">
        <svg className="plans-figure" viewBox={`0 0 ${width} ${height}`} style={pageWidth(width)} role="img" aria-label={title}>
          <defs>
            {HATCHES.map((h, n) => (
              <pattern key={n} id={`${pid}-h${n}`} patternUnits="userSpaceOnUse" width={h.gap} height={h.gap} patternTransform={`rotate(${h.angle})`}>
                <line className="plans-hatch-line" x1={0} y1={0} x2={0} y2={h.gap} />
              </pattern>
            ))}
          </defs>
          {caps.map((c) => <path key={`g${c.part}`} className="plans-cap-ground" d={polysPath(c.polys, map)} />)}
          {caps.map((c) => (
            <path key={`h${c.part}`} className="plans-cap" data-hatch={hatch.get(c.part)}
              style={{ fill: `url(#${CSS.escape(`${pid}-h${hatch.get(c.part)}`)})` }} d={polysPath(c.polys, map)} />
          ))}
          {/* Each plug hatched as its own piece (fu 1100 (j)): paper over the part's hatch, then the plug's own. */}
          {caps.map((c) => c.plugPolys && <path key={`pg${c.part}`} className="plans-plug-ground" d={polysPath(c.plugPolys, map)} />)}
          {caps.map((c) => c.plugPolys && (
            <path key={`ph${c.part}`} className="plans-cap plans-plug" data-hatch={plugHatch.get(c.part)}
              style={{ fill: `url(#${CSS.escape(`${pid}-h${plugHatch.get(c.part)}`)})` }} d={polysPath(c.plugPolys, map)} />
          ))}
          <Lines d={d} map={map} hidden={false} />
          {/* The joints' inserts (fu 796, 805, 838), a flat tone and one outline each (a 1/8" spline is thinner than any hatch's gap):
              over the lines beyond, which the part's void would show, and under the caps' heavy outlines. */}
          {filled.map((c) => <path key={`ig${c.part}`} className="plans-plug-ground" d={polysPath(c.polys, map)} />)}
          {filled.map((c) => (
            <path key={`ih${c.part}`} className="plans-insert" d={polysPath(c.polys, map)} />
          ))}
          {filled.map((c) => <path key={`il${c.part}`} className="plans-plug-line plans-insert-line" d={pathOf(c.outline, map)} />)}
          {/* The glue line round each plug (fu 1100 (h)): a part edge's weight over the hatch, under the heavy cap outline. */}
          {caps.map((c) => c.plugLines && <path key={`p${c.part}`} className="plans-plug-line" d={pathOf(c.plugLines, map)} />)}
          {caps.map((c) => <path key={`o${c.part}`} className="plans-cap-outline" d={pathOf(c.outline, map)} />)}
        </svg>
        {note}
      </figure>
    </section>
  );
});

/** One balloon (plans balloons spec §3.3): a leader level from the circle's edge to its elbow, then to the anchor
 *  (`PlacedBalloon`); a dot on the anchor; the circle; the number. */
function Balloon({ b, r }: { b: PlacedBalloon; r: number }) {
  const sx = b.centre[0] + Math.sign(b.elbow[0] - b.centre[0]) * r;
  return (
    <g className="plans-balloon" data-number={b.number}>
      <path className="plans-leader" d={`M${sx} ${b.centre[1]}L${b.elbow[0]} ${b.elbow[1]}L${b.anchor[0]} ${b.anchor[1]}`} />
      <circle className="plans-leader-dot" cx={b.anchor[0]} cy={b.anchor[1]} r={DOT_R} />
      <circle className="plans-balloon-ring" cx={b.centre[0]} cy={b.centre[1]} r={r} />
      <text x={b.centre[0]} y={b.centre[1] + (LABEL_ASCENT - LABEL_DESCENT) / 2} textAnchor="middle">{b.number}</text>
    </g>
  );
}

/** A hardware key balloon (hardware balloons spec §5, fu 667): a rounded SQUARE, so `H1` never reads as a part number, with one
 *  leader per visible placement from the same elbow, each ending in the leader dot. */
function KeyBalloon({ k, r }: { k: PlacedKey; r: number }) {
  const sx = k.centre[0] + Math.sign(k.elbow[0] - k.centre[0]) * r;
  return (
    <g className="plans-key-balloon" data-key={k.key}>
      {k.anchors.map((a, i) => (
        <path key={`l${i}`} className="plans-leader" d={`M${sx} ${k.centre[1]}L${k.elbow[0]} ${k.elbow[1]}L${a[0]} ${a[1]}`} />
      ))}
      {k.anchors.map((a, i) => <circle key={`d${i}`} className="plans-leader-dot" cx={a[0]} cy={a[1]} r={DOT_R} />)}
      <rect className="plans-key-box" x={k.centre[0] - r} y={k.centre[1] - r} width={2 * r} height={2 * r} rx={r * KEY_CORNER} />
      <text x={k.centre[0]} y={k.centre[1] + (LABEL_ASCENT - LABEL_DESCENT) / 2} textAnchor="middle">{k.key}</text>
    </g>
  );
}
/** A key balloon's corner radius, as a share of its half-side. */
const KEY_CORNER = 0.3;

/** The isometric exploded view, visible lines only (spec §5.2 item 1; drawn without hidden lines, fu 344). Memoised on its
 *  props (fu 263): the sheet passes it a DEFERRED amount, so the slider's urgent render leaves it alone. One numbered
 *  balloon per cut-list row, in columns beside the drawing (plans balloons spec §3–4), and one key balloon per keyed hardware
 *  type (fu 667), its keys and placements read once per document (`hardwareKeys`, the table's own). */
export const ExplodedFigure = memo(function ExplodedFigure({ doc, amount, mode = 'centre' }: { doc: SloydDocument; amount: number; mode?: ExplodeMode }) {
  const d = useMemo(() => drawView(worldParts(doc), ISO, explodeOffsets(doc, amount, mode), { hiddenLines: false, bandTypes: doc.bandTypes }), [doc, amount, mode]);
  // The cut list's own numbering (plans balloons spec §2): the sheet and the cut list cannot disagree.
  const rows = useMemo(() => buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows), [doc]);
  const keyRows = useMemo(() => {
    const placements = hardwarePlacements(doc);
    return [...hardwareKeys(doc)].map(([type, key]) => ({ key, placements: placements.get(type)! }));
  }, [doc]);
  const plan = useMemo(() => anchorsFor(d, rows), [d, rows]);
  const keyPlan = useMemo(() => keyAnchorsFor(d, keyRows), [d, keyRows]);
  const lay = useMemo(() => layoutBalloons(d, plan, keyPlan), [d, plan, keyPlan]);
  const notes = balloonNotes(plan.hidden, keyPlan.hidden, lay.unplaced, lay.unplacedKeys);
  return (
    <figure className="plans-figure-wrap">
      <svg className="plans-figure" viewBox={`0 0 ${lay.width} ${lay.height}`} style={pageWidth(lay.width)} role="img"
        aria-label="Exploded view" data-amount={amount} {...(lay.placed.length + lay.keys.length > 0 ? { fontSize: LABEL_SIZE } : {})}>
        <Lines d={d} map={toSvg(d, lay.at, lay.scale)} hidden={false} />
        {lay.placed.map((b) => <Balloon key={b.number} b={b} r={lay.radius} />)}
        {lay.keys.map((k) => <KeyBalloon key={k.key} k={k} r={lay.radius} />)}
      </svg>
      {notes.length > 0 && <ul className="plans-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
    </figure>
  );
});
