import { useId } from 'react';
import type { DiagramCut, DiagramOpening, DiagramView, Span } from '../document/document';
import { bandOn, fitView, DRAW_WIDTH } from './diagramScale';
import { labelWidth, labelHeight, packRow, LABEL_ASCENT, LABEL_SIZE } from './diagramLabels';

/**
 * Stroke clearance above the figure. On an unflipped view nothing is drawn above
 * the outline; on a `vUp` view a leader column's labels can reach above it, and
 * the whole figure is lifted (`lift`) so they start no higher than TOP (fu 246).
 */
const TOP = 4;
/** Clearance between the outline and the leader stack. */
const GAP = 16;
/** One stacked leader row per row leader (a horizontal-axis cut's position, or a stopped vertical-axis cut's stops). */
const ROW = 26;
/** The overall-length run along the bottom. */
const BOTTOM = 34;
/** Room to the right of the outline for the overall-width label. */
const RIGHT = 90;
/** Minimum clearance between two labels in a row (or column), and band-to-depth-label. */
const GAP_X = 8;
/** Half-length of a run's end tick. Runs abut, so without these the offset run
 *  and the band run fuse into one line and the offset label appears to measure
 *  to the far side of the cut. */
export const TICK = 4;
/** Clearance between a rotated column label's own box and its leader line. */
const COL_GAP = 6;
/** Clearance between the last leader column's tick marks and the outline. */
export const LEFT_PAD = 12;
/** Half-length, in px, of a hole's centre cross. */
const HOLE_MARK = 3;
/** Points on a tilted bore's drawn ellipse (a multiple of 4, so both axes' tips are vertices). */
export const TILT_ELLIPSE_POINTS = 64;
/**
 * One leader column's width, DERIVED rather than hard-coded.
 *
 * A rotated label's box is `labelHeight()` wide (see the module doc comment on
 * `labelHeight` for why: ascent + descent become the ROTATED extent). A fixed
 * COL narrower than `labelHeight() + 2 * TICK + COL_GAP` would clip the very
 * thing it exists to hold — the tick marks need `2 * TICK`, the label needs
 * `labelHeight()`, and COL_GAP is the breathing room between the label and its
 * own line. (A first draft hard-coded COL = 26, which is less than
 * `labelHeight()` alone at 25 plus the ticks — the same "plan-supplied
 * constant that doesn't fit the geometry" shape as follow-up 64 and joinery's
 * lesson about code supplied verbatim.)
 */
const COL = labelHeight() + 2 * TICK + COL_GAP;
/** The full drawable interval — the viewBox, not the outline. */
/** The full-width diagram's base viewBox width across the row (the dovetail bench sizes its figures from it). */
export const VIEW_W = DRAW_WIDTH + RIGHT;

/**
 * One measured run beside the outline. A cut's POSITION leader (offset run,
 * band, then depth with no run of its own) or, for a stopped cut, its STOP
 * leader in the other orientation (near-stop run, band, far-stop run) — the
 * stops measure along the cut's RUN axis, perpendicular to the position.
 *
 * Every string arrives from `buildDiagrams`; this formats nothing.
 */
interface Leader {
  key: string;
  /** Board inches along this leader's own axis. */
  span: Span;
  /** Labels the run from the outline's near edge to the band. Absent: no run is drawn. */
  before?: string;
  band: string;
  /** Labels the run from the band to the outline's far edge. Absent: no run is drawn. */
  after?: string;
  /** A label just past the band with no run of its own (depth). */
  trailing?: string;
}

/**
 * The ONE place a vUp view's vertical flip lives (fu 215). Geometry stays in
 * board inches with v growing from the min end; a vUp view draws that end at
 * the BOTTOM, so a vertical span [a, b] is drawn at [V - b, V - a] and a column
 * leader reads bottom-to-top: the label measured from the min end becomes the
 * one after the band, and the depth label (just past the band in reading order)
 * sits before it. Strings are untouched (inv 19): the same text, other end.
 */
const drawnSpan = (view: DiagramView, span: Span): Span =>
  view.vUp ? [view.v - span[1], view.v - span[0]] : span;

/**
 * A column leader as DRAWN: the runs swap ends (before/after) and the span flips. The depth label is
 * dropped here on purpose: a vUp column's labels are not placed from this drawn leader but from the
 * UNFLIPPED one, packed in mirrored coordinates (see `columnLabels`), so depth stays "past the band"
 * in the mirrored sense and the pack grows the way the unflipped pack does.
 */
const orientColumn = (view: DiagramView, l: Leader): Leader =>
  view.vUp
    ? {
        key: l.key, band: l.band, span: drawnSpan(view, l.span),
        ...(l.after !== undefined ? { before: l.after } : {}),
        ...(l.before !== undefined ? { after: l.before } : {}),
      }
    : l;

const positionLeader = (cut: DiagramCut, span: Span): Leader => ({
  key: cut.id, span, before: cut.offsetLabel, band: cut.widthLabel, trailing: cut.depthLabel,
});

/** Null for a cut that is not stopped — `lengthLabel` is present exactly when it is. */
const stopLeader = (cut: DiagramCut, span: Span): Leader | null =>
  cut.lengthLabel === undefined
    ? null
    : { key: `${cut.id}-stop`, span, before: cut.stopMinLabel, band: cut.lengthLabel, after: cut.stopMaxLabel };

/** An opening's leader along one axis (opening dimensions spec D2, D3): edge to opening, the opening, opening to edge; no depth
 *  (a pocket's stays in its bench line). */
const openingLeader = (o: DiagramOpening, axis: 'h' | 'v'): Leader => {
  const [before, band, after] = axis === 'h' ? o.hLabels : o.vLabels;
  return { key: `${o.id}-open-${axis}`, span: o[axis], before, band, after };
};

const present = <T,>(x: T | null): x is T => x !== null;

/**
 * A leader's labels in packing order (increasing distance from the leader's own origin edge), each centred on what it measures. `lo`
 * and `hi` are the outline's edges on the leader's axis, `b` its band. The
 * position leader's three centres are exactly the ones this file used before
 * stops existed — the characterisation test pins that.
 */
const labelItems = (l: Leader, lo: number, hi: number, b: { start: number; size: number }) => {
  const items: { text: string; centre: number; width: number }[] = [];
  if (l.before !== undefined) {
    items.push({ text: l.before, centre: (lo + b.start) / 2, width: labelWidth(l.before) });
  }
  items.push({ text: l.band, centre: b.start + b.size / 2, width: labelWidth(l.band) });
  if (l.after !== undefined) {
    items.push({ text: l.after, centre: (b.start + b.size + hi) / 2, width: labelWidth(l.after) });
  }
  if (l.trailing !== undefined) {
    const w = labelWidth(l.trailing);
    items.push({ text: l.trailing, centre: b.start + b.size + GAP_X + w / 2, width: w });
  }
  return items;
};

/**
 * One view of a part, as a schematic.
 *
 * Formats NOTHING — every string arrives from `buildDiagrams`, which is the
 * rule `CutList.tsx` already follows and the reason display rounding lives in
 * one place.
 *
 * SVG rather than canvas: it prints as vectors at printer resolution, and both
 * fills — the hatch for an ordinary cut cell and the cross-hatch for a cell
 * where two cuts of differing depth overlap — are SVG `<pattern>` fills, which
 * are FOREGROUND content. A CSS background would be dropped whenever Chrome's
 * "Background graphics" is off — the existing print block already carries a
 * comment about that — and the crossing distinction would silently vanish on
 * a default print.
 *
 * NO TEXT HANGS OFF THE OUTLINE'S TOP OR BOTTOM EDGE THE WAY IT DID IN THE OLD
 * TOP/FAR BANDS. The leader rows and the overall-length run are still drawn
 * below the outline — that geometry is the point — but every number a cut
 * owns now lives in that cut's own stacked leader row (horizontal-axis cuts)
 * or leader column (vertical-axis cuts), which is what makes a collision
 * BETWEEN cuts impossible by construction — rows are ROW units apart
 * vertically and columns are COL units apart horizontally, so no arithmetic is
 * involved. Only the three labels WITHIN a row or column can collide, and
 * `packRow` settles those (follow-up 59).
 *
 * One exception since the posture-handedness round (fu 215): on a `vUp` view
 * the vertical axis grows UPWARD, so a column packs as the mirror of an
 * unflipped one and its labels can sit ABOVE the outline's top edge. The figure
 * is lifted by the worst such overhang, so they still start at TOP or below.
 *
 * A row's labels pack along X, bounded by the viewBox width, which is already
 * generous (DRAW_WIDTH + RIGHT). A column's labels pack along Y instead, and
 * there is no equivalent headroom to assume — a sliver-clamped view can be as
 * short as the MIN_WIDTH floor. So a column's three labels are packed
 * UNBOUNDED (`packRow(..., top, Infinity, GAP_X)`) and the figure's overall
 * height grows to fit the deepest column (and, on a vUp view, lifts to fit
 * the highest), the same principle the
 * overall-width label already uses on the other axis (see the comment by
 * `viewW` below): the label overlapping something is a worse failure than the
 * figure being taller than its nominal size.
 *
 * Depth moved into the row (and, now, the column) for a better reason than the
 * collision that prompted it: depth runs PERPENDICULAR to this view. It has no
 * position on the page, so centring it on its band was never spatially
 * meaningful — placing it beside the band is honest about that.
 *
 * A STOPPED cut adds a second leader in the OTHER orientation — its stops
 * measure along the cut's run axis, which is perpendicular to its position — so a
 * stopped horizontal-axis cut gets a column and a stopped vertical-axis cut a
 * row. Leaders, not cuts, are what get a row or a column now; position leaders
 * come first, so a diagram with no stopped cut draws exactly as it did before
 * (pinned by the characterisation test, by layout hash).
 */
/**
 * A band's two walls with their pin-crossing breaks left out (fu 1122 D6, pin crossings drawn spec E3), in screen coordinates:
 * each wall is split where its AXIAL coordinate (x for an `h` band, y for a `v` one; a slanted `quad` wall runs monotone in
 * it) meets a break's ends, and the pieces between breaks kept; a piece of no length is dropped. Wall 0's pieces, then wall 1's.
 */
function cutWalls(w0: [number, number, number, number], w1: [number, number, number, number], s: DiagramView['holeSides'][number], X: (h: number) => number, Y: (v: number) => number): [number, number, number, number][] {
  const toScreen = (x: number) => (s.axis === 'h' ? X(x) : Y(x));
  return [w0, w1].flatMap((l, wall) => {
    const a1 = s.axis === 'h' ? l[0] : l[1], a2 = s.axis === 'h' ? l[2] : l[3];
    if (Math.abs(a2 - a1) <= 1e-12) return [l];
    const cuts = (s.breaks ?? []).filter((b) => b.wall === wall)
      .map((b) => [(toScreen(b.from) - a1) / (a2 - a1), (toScreen(b.to) - a1) / (a2 - a1)].sort((p, q) => p - q))
      .map(([t0, t1]) => [Math.max(0, t0!), Math.min(1, t1!)] as [number, number]).filter(([t0, t1]) => t1 > t0)
      .sort((p, q) => p[0] - q[0]);
    const at = (t: number): [number, number] => [l[0] + t * (l[2] - l[0]), l[1] + t * (l[3] - l[1])];
    const out: [number, number, number, number][] = [];
    let t = 0;
    for (const [t0, t1] of cuts) { if (t0 > t) out.push([...at(t), ...at(t0)]); t = Math.max(t, t1); }
    if (t < 1) out.push([...at(t), ...at(1)]);
    return out.filter((p) => Math.hypot(p[2] - p[0], p[3] - p[1]) > 1e-9);
  });
}

export function PartDiagram({ view }: { view: DiagramView }) {
  // A `<pattern>` id must be unique in the document: two diagrams sharing one
  // would leave the second silently reusing the first's fill.
  //
  // Stripped of punctuation on purpose. `useId` returns a value wrapped in
  // reserved characters (`:r0:`, and `«r0»` in React 19), and BOTH are unsafe
  // inside a `url(#...)` reference — the fragment stops parsing at the
  // punctuation and the fill silently resolves to nothing. jsdom will not
  // catch this: the attribute still starts with `url(#`, so a naive test
  // passes while a real browser draws an unhatched rect. Do not simplify this
  // back to a bare `useId()`. The cross-hatch pattern gets the same treatment
  // for the same reason.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const hatch = `hatch${uid}`;
  const cross = `cross${uid}`;
  const notchMask = `notch${uid}`;
  const outlineClip = `outline${uid}`;
  const fit = fitView(view.h, view.v);

  const hCuts = view.cuts.filter((c) => c.axis === 'h');
  const vCuts = view.cuts.filter((c) => c.axis === 'v');
  // Position leaders first, in their existing order, so every unstopped
  // diagram draws exactly as before; a stopped cut's stop leader is appended
  // in the OTHER orientation (its stops run along the cut's run axis).
  // fu 1154 (e) (opening dimensions spec D2, D5): each opening's row and column come AFTER every existing leader, so a
  // diagram with no opening draws exactly as before and an existing cut keeps its row.
  const openings = view.openings ?? [];
  const rowLeaders: Leader[] = [
    ...hCuts.map((c) => positionLeader(c, c.h)),
    ...vCuts.map((c) => stopLeader(c, c.h)).filter(present),
    ...openings.map((o) => openingLeader(o, 'h')),
  ];
  const rawColumns: Leader[] = [
    ...vCuts.map((c) => positionLeader(c, c.v)),
    ...hCuts.map((c) => stopLeader(c, c.v)).filter(present),
    ...openings.map((o) => openingLeader(o, 'v')),
  ];
  const colLeaders = rawColumns.map((l) => orientColumn(view, l));
  // The left gutter: one COL-wide column per vertical leader, plus a fixed
  // pad separating the last column's tick marks from the outline. Zero when
  // there are none, so a board with no vertical leaders draws exactly as it
  // did before this round.
  const left = COL * colLeaders.length + (colLeaders.length ? LEFT_PAD : 0);

  /**
   * Column labels, packed UNBOUNDED (see the module doc comment for why no upper bound is assumed),
   * for an outline whose top edge is at `top`.
   *
   * An unflipped column packs top-down from `top`, growing DOWN past the outline. A vUp column is its
   * exact mirror (fu 215): the UNFLIPPED leader is packed in mirrored coordinates m = bottom - y,
   * from the bottom edge, growing UP, and mapped back, so a cut near the vertical max end of a flipped
   * view (drawn at the top) lays out as the mirror of the same cut unflipped. Its labels may reach above
   * `top`; the caller lifts the whole figure by that overhang. DOM order stays top to bottom.
   */
  const layoutColumns = (top: number) => {
    const bottom = top + fit.drawnV;
    return colLeaders.map((l, i) => {
      const b = bandOn(l.span, fit.sy, top, fit.drawnV);
      let items: ReturnType<typeof labelItems>;
      let ys: number[];
      if (view.vUp) {
        const raw = rawColumns[i]!;
        const items0 = labelItems(raw, 0, fit.drawnV, bandOn(raw.span, fit.sy, 0, fit.drawnV));
        const ms = packRow(items0, 0, Infinity, GAP_X);
        items = items0.reverse();
        ys = ms.map((m) => bottom - m).reverse();
      } else {
        items = labelItems(l, top, bottom, b);
        ys = packRow(items, top, Infinity, GAP_X);
      }
      return {
        l, b, items, ys,
        // Anchored at `fit.offsetX`, not 0 — under the shrink branch (a tall
        // narrow board) `offsetX` can be several hundred units, and the gutter
        // has to sit immediately left of the OUTLINE, not left of the viewBox's
        // own left edge, or the leader line points at empty space instead of
        // the board (found by mutation review: a 450-unit gap on a 24" x
        // 100-15/16" panel).
        x: fit.offsetX + COL * (i + 1) - TICK,
        labelX: fit.offsetX + COL * i + LABEL_ASCENT,
      };
    });
  };
  // A vUp column's labels can reach above the outline; lift the figure by the worst overhang past TOP
  // (zero for any unflipped view, so those draw exactly as before).
  const lift = view.vUp
    ? Math.max(0, ...layoutColumns(TOP).flatMap((c) => c.items.map((it, k) => TOP - (c.ys[k]! - it.width / 2))))
    : 0;

  const top = TOP + lift;
  const bottom = top + fit.drawnV;
  // A hole's centre in the figure, and the open notches (open holes spec §5, fu 331) whose circles break the outline.
  const holeX = (c: DiagramView['holes'][number]) => left + fit.offsetX + c.h * fit.sx;
  const holeY = (c: DiagramView['holes'][number]) => top + (view.vUp ? view.v - c.v : c.v) * fit.sy;
  const notches = view.holes.filter((c) => c.open);
  // A centre ON the outline (a half-hole) counts as on the part; past it (never an exempt notch) it does not.
  const onPart = (x: number, y: number) => x >= left + fit.offsetX - 1e-6 && x <= left + fit.offsetX + fit.drawnH + 1e-6 && y >= top - 1e-6 && y <= bottom + 1e-6;
  const leaders = bottom + GAP;
  const columns = layoutColumns(top);
  // The figure grows to fit whichever column's deepest label runs lowest (the order of an unflipped
  // column's items is its top-to-bottom order, so that is its last; a vUp column's is its first).
  const maxColumnBottom = columns.length
    ? Math.max(...columns.flatMap((c) => c.items.map((it, k) => c.ys[k]! + it.width / 2)))
    : 0;

  const height = Math.max(leaders + ROW * rowLeaders.length + BOTTOM, maxColumnBottom + BOTTOM);
  const baseline = height - BOTTOM / 2;

  // The overall-width label always sits BESIDE the outline, never pulled back
  // across it. When the RIGHT gutter cannot hold the label, the viewBox grows
  // to make room rather than the label moving inward — the label overlapping
  // the drawing is a worse failure than the figure rendering slightly smaller,
  // and pulling it left satisfied the viewBox bound by violating the thing the
  // bound existed to protect.
  const vw = labelWidth(view.vLabel);
  const right = left + fit.offsetX + fit.drawnH;
  const viewW = Math.max(VIEW_W + left, right + 12 + vw);
  const vx = right + 12;

  // The overall-length label is a one-item row, so it clamps into the viewBox
  // by the same rule as everything else rather than by being assumed to fit.
  const [hx] = packRow(
    [{ centre: left + fit.offsetX + fit.drawnH / 2, width: labelWidth(view.hLabel) }],
    left + fit.offsetX, viewW, GAP_X,
  );

  return (
    <figure className="cutlist-diagram">
      <figcaption className="cutlist-diagram-head">{view.heading}</figcaption>

      <svg
        viewBox={`0 0 ${viewW} ${height}`}
        fontSize={LABEL_SIZE}
        role="img"
        aria-label={view.heading}
      >
        <defs>
          <pattern
            id={hatch}
            patternUnits="userSpaceOnUse"
            width="8"
            height="8"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke="currentColor" strokeWidth="1.5" />
          </pattern>
          <pattern
            id={cross}
            patternUnits="userSpaceOnUse"
            width="8"
            height="8"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke="currentColor" strokeWidth="1.5" />
            <line x1="0" y1="0" x2="8" y2="0" stroke="currentColor" strokeWidth="1.5" />
          </pattern>
        </defs>

        {notches.length > 0 && (
          <defs>
            {/* Open holes spec §5 (fu 331): an open notch breaks the outline across its chord, and its circle stays on the part. */}
            <mask id={notchMask} maskUnits="userSpaceOnUse" x={left + fit.offsetX - 1} y={top - 1} width={fit.drawnH + 2} height={fit.drawnV + 2}>
              <rect x={left + fit.offsetX - 1} y={top - 1} width={fit.drawnH + 2} height={fit.drawnV + 2} fill="white" />
              {notches.map((c) => <ellipse key={`${c.row}:${c.index}`} cx={holeX(c)} cy={holeY(c)} rx={c.r * fit.sx} ry={c.r * fit.sy} fill="black" />)}
            </mask>
            <clipPath id={outlineClip}>
              <rect x={left + fit.offsetX} y={top} width={fit.drawnH} height={fit.drawnV} />
            </clipPath>
          </defs>
        )}
        <rect
          className="cutlist-diagram-outline"
          x={left + fit.offsetX}
          y={top}
          width={fit.drawnH}
          height={fit.drawnV}
          {...(notches.length > 0 ? { mask: `url(#${notchMask})` } : {})}
        />

        {view.cells.map((cell, i) => {
          const hb = bandOn(cell.h, fit.sx, left + fit.offsetX, fit.drawnH);
          const vb = bandOn(drawnSpan(view, cell.v), fit.sy, top, fit.drawnV);
          return (
            <rect
              key={i}
              className={
                cell.crossing
                  ? 'cutlist-diagram-cell cutlist-diagram-cross'
                  : 'cutlist-diagram-cell'
              }
              x={hb.start}
              y={vb.start}
              width={hb.size}
              height={vb.size}
              fill={cell.crossing ? `url(#${cross})` : `url(#${hatch})`}
            />
          );
        })}

        {view.angles.map((a) => (
          <polygon
            key={a.id}
            className="cutlist-diagram-angle"
            points={a.poly.map(([h, v]) => {
              const x = left + fit.offsetX + h * fit.sx;
              const y = top + (view.vUp ? view.v - v : v) * fit.sy;
              return `${x},${y}`;
            }).join(' ')}
            fill={`url(#${hatch})`}
          />
        ))}

        {view.curves.map((c) => (
          <polygon
            key={c.id}
            className="cutlist-diagram-curve"
            points={c.poly.map(([h, v]) => {
              const x = left + fit.offsetX + h * fit.sx;
              const y = top + (view.vUp ? view.v - v : v) * fit.sy;
              return `${x},${y}`;
            }).join(' ')}
            fill={`url(#${hatch})`}
          />
        ))}

        {(view.mortises ?? []).map((m) => (
          // A mortise's mouth (apron tenons spec §5.2): its outline on the entry face, drawn as a hole's rim.
          <polygon
            key={`mortise:${m.id}`}
            className="cutlist-diagram-hole"
            points={m.poly.map(([h, v]) => `${left + fit.offsetX + h * fit.sx},${top + (view.vUp ? view.v - v : v) * fit.sy}`).join(' ')}
          />
        ))}

        {(view.sweeps ?? []).map((w) => {
          // A swept profile's inner line (profile runs b1, Q8): where the profile leaves the face, thin and solid.
          const points = w.pts.map(([h, v]) => `${left + fit.offsetX + h * fit.sx},${top + (view.vUp ? view.v - v : v) * fit.sy}`).join(' ');
          return w.closed
            ? <polygon key={w.id} className="cutlist-diagram-sweep" points={points} />
            : <polyline key={w.id} className="cutlist-diagram-sweep" points={points} />;
        })}

        {(view.bands ?? []).map((b) => (
          // A band's heavy mark (edge banding 2, Q1): the side's stretch of the finished outline, over the outline.
          <polyline
            key={`band:${b.side.across}-${b.side.from}`}
            className="cutlist-diagram-band"
            points={b.points.map(([h, v]) => `${left + fit.offsetX + h * fit.sx},${top + (view.vUp ? view.v - v : v) * fit.sy}`).join(' ')}
          />
        ))}

        {(view.mitres ?? []).map((m, i) => (
          // A strip's mitre waste (edge banding 2, Q7): hatched like an angle cut's, not to scale.
          <polygon
            key={`mitre:${i}`}
            className="cutlist-diagram-angle"
            points={m.poly.map(([h, v]) => `${left + fit.offsetX + h * fit.sx},${top + (view.vUp ? view.v - v : v) * fit.sy}`).join(' ')}
            fill={`url(#${hatch})`}
          />
        ))}

        {view.curveLines.map((l, i) => {
          const X = (h: number) => left + fit.offsetX + h * fit.sx;
          const Y = (v: number) => top + (view.vUp ? view.v - v : v) * fit.sy;
          // A stopped profile's line covers [lo, hi] along its axis only (P16); otherwise it runs end to end.
          const [x1, y1, x2, y2] = l.along === 'v'
            ? [X(l.at), Y(l.lo ?? 0), X(l.at), Y(l.hi ?? view.v)]
            : [X(l.lo ?? 0), Y(l.at), X(l.hi ?? view.h), Y(l.at)];
          return <line key={`${l.id}:${i}`} className="cutlist-diagram-curve-line" x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}

        {(view.tenons ?? []).map((t) => {
          // A round tenon (round tenons spec §8), board inches through the view's map (v flipped on a vUp view). Down the
          // length (an end view): a circle of the diameter at the section's centre. Across it (a side view, h the length):
          // the shoulder line across the section, then the tenon's two sides at V/2 ± r from the shoulder to the end.
          const X = (h: number) => left + fit.offsetX + h * fit.sx;
          const Y = (v: number) => top + (view.vUp ? view.v - v : v) * fit.sy;
          const r = t.diameter / 2;
          const key = `tenon:${t.end}`;
          // A wedged tenon's kerf (fu 1099 (i)): built in diagram.ts, mapped here as the tenon's lines are. Down the axis its
          // two walls are seen (solid); from the side it is inside the tenon (dashed, as a bore's sides).
          const kerf = (cls: string) => (t.kerf ?? []).map((pl, i) => (
            <polyline key={`kerf${i}`} className={cls} points={pl.map(([h, v]) => `${X(h)},${Y(v)}`).join(' ')} />
          ));
          if (view.face === 'length') {
            // A tapered tenon (fu 449): the tip's circle inside the shoulder's.
            const ring = (rr: number, k: string) => <ellipse key={k} className="cutlist-diagram-tenon" cx={X(view.h / 2)} cy={Y(view.v / 2)} rx={rr * fit.sx} ry={rr * fit.sy} />;
            if (t.kerf) return <g key={key}>{ring(r, 'shoulder')}{t.taper ? ring(t.taper.tip / 2, 'tip') : null}{kerf('cutlist-diagram-tenon')}</g>;
            return t.taper ? <g key={key}>{ring(r, 'shoulder')}{ring(t.taper.tip / 2, 'tip')}</g> : ring(r, key);
          }
          // Each side stops at the end: the part's end face, or on a mitered tip the miter line (`tip`, built in diagram.ts). A
          // tapered tenon's (fu 449) narrows from the shoulder's radius to its radius at that stop.
          const end = t.end === 'max' ? view.h : 0;
          const [lo, hi] = t.tip ?? [end, end];
          const at = (x: number) => r - (t.taper ? t.taper.slope * (t.end === 'max' ? x - t.shoulder : t.shoulder - x) : 0);
          // A sloped shoulder (fu 478): its line on the near face, and where each side leaves it.
          const line = t.slope?.line ?? [t.shoulder, t.shoulder], start = t.slope?.start ?? [t.shoulder, t.shoulder];
          const lines: [number, number, number, number][] = [
            [X(line[0]), Y(0), X(line[1]), Y(view.v)],
            [X(start[0]), Y(view.v / 2 - at(start[0])), X(lo), Y(view.v / 2 - at(lo))],
            [X(start[1]), Y(view.v / 2 + at(start[1])), X(hi), Y(view.v / 2 + at(hi))],
          ];
          return (
            <g key={key}>
              {lines.map(([x1, y1, x2, y2], i) => <line key={i} className="cutlist-diagram-tenon" x1={x1} y1={y1} x2={x2} y2={y2} />)}
              {kerf('cutlist-diagram-kerf')}
            </g>
          );
        })}

        {(view.rectTenons ?? []).map((t) => {
          // A rect tenon (fu 1104): its lines built in diagram.ts in board inches, mapped through the view (v flipped on a vUp
          // view) as the round kerf's are. Solid what is seen; dashed what is inside the tenon (a kerf's bottom from the edge).
          const X = (h: number) => left + fit.offsetX + h * fit.sx;
          const Y = (v: number) => top + (view.vUp ? view.v - v : v) * fit.sy;
          const pts = (pl: [number, number][]) => pl.map(([h, v]) => `${X(h)},${Y(v)}`).join(' ');
          return (
            <g key={`rect:${t.end}`}>
              {t.lines.map((pl, i) => <polyline key={`l${i}`} className="cutlist-diagram-tenon" points={pts(pl)} />)}
              {(t.hidden ?? []).map((pl, i) => <polyline key={`h${i}`} className="cutlist-diagram-kerf" points={pts(pl)} />)}
            </g>
          );
        })}

        {view.holes.map((c) => {
          const x = holeX(c);
          const y = holeY(c);
          const k = HOLE_MARK;
          // A tilted bore's ellipse (angled holes spec §8): TILT_ELLIPSE_POINTS points ON it, mapped through the view
          // like the outline (v flipped on a vUp view), so it stays exact under the sliver clamp (sx ≠ sy) and its
          // stroke scales with the viewBox like every other hole line — no transform, no vector-effect.
          const ellipse = () => {
            const phi = ((c.rot ?? 0) * Math.PI) / 180;
            const f = view.vUp ? -fit.sy : fit.sy;
            // A reamed bore's ellipse may sit off the axis crossing (fu 1099 (f)): drawn about its own centre, the mark stays.
            const ex = c.eh !== undefined ? holeX({ ...c, h: c.eh }) : x;
            const ey = c.ev !== undefined ? holeY({ ...c, v: c.ev }) : y;
            const pts = Array.from({ length: TILT_ELLIPSE_POINTS }, (_, i) => {
              const t = (2 * Math.PI * i) / TILT_ELLIPSE_POINTS;
              const [a, b] = [c.rx! * Math.cos(t), c.ry! * Math.sin(t)];
              return `${ex + fit.sx * (a * Math.cos(phi) - b * Math.sin(phi))} ${ey + f * (a * Math.sin(phi) + b * Math.cos(phi))}`;
            });
            return `M${pts.join('L')}Z`;
          };
          return (
            <g key={`${c.row}:${c.index}`}>
              {c.rx !== undefined
                ? <path className="cutlist-diagram-hole" d={ellipse()} />
                : <ellipse className="cutlist-diagram-hole" cx={x} cy={y} rx={c.r * fit.sx} ry={c.r * fit.sy} {...(c.open ? { clipPath: `url(#${outlineClip})` } : {})} />}
              {c.headR !== undefined && <ellipse className="cutlist-diagram-hole" cx={x} cy={y} rx={c.headR * fit.sx} ry={c.headR * fit.sy} />}
              {(!c.open || onPart(x, y)) && <path className="cutlist-diagram-hole-centre" d={`M${x - k} ${y}H${x + k}M${x} ${y - k}V${y + k}`} />}
            </g>
          );
        })}

        {view.holeSides.flatMap((s, si) => {
          const X = (h: number) => left + fit.offsetX + h * fit.sx;
          const Y = (v: number) => top + (view.vUp ? view.v - v : v) * fit.sy;
          // A tilted bore's slanted band (angled holes spec §8): its two walls, and the bottom (blind only) between the
          // far corners.
          if (s.quad) {
            const [m1, f1, f2, m2] = s.quad;
            const band: [number, number, number, number][] = [[X(m1[0]), Y(m1[1]), X(f1[0]), Y(f1[1])], [X(m2[0]), Y(m2[1]), X(f2[0]), Y(f2[1])]];
            // A pin crossing (fu 1122 D6): each wall open over its breaks, split where its axial coordinate meets them.
            if (s.breaks) band.splice(0, 2, ...cutWalls(band[0]!, band[1]!, s, X, Y));
            if (s.bottomAt) band.push([X(f1[0]), Y(f1[1]), X(f2[0]), Y(f2[1])]);
            // A tilted point (fu 1079): two lines from its base points to the apex; the bottom line stays (the crease).
            if (s.pointTri) { const [b1, b2, ap] = s.pointTri; band.push([X(b1[0]), Y(b1[1]), X(ap[0]), Y(ap[1])], [X(b2[0]), Y(b2[1]), X(ap[0]), Y(ap[1])]); }
            return band.map(([x1, y1, x2, y2], i) => (
              <line key={`${s.row}:${s.index}:${si}:${i}`} className="cutlist-diagram-hole-side" x1={x1} y1={y1} x2={x2} y2={y2} />
            ));
          }
          // A POINTED hole (pointed bottoms spec §7): two lines from the point box's base corners (the bottom's for a twist bit;
          // the spur's ±D/8 for a brad point, brad-point spec §7) to the apex, its far end on the axis. The bottom line stays.
          const cone: [number, number, number, number][] = [];
          if (s.point && s.bottomAt) {
            const P = s.point;
            if (s.axis === 'h') {
              const atMax = s.bottomAt === 'hmax';
              const [base, apex, mid] = [atMax ? s.h[1] : s.h[0], atMax ? P.h[1] : P.h[0], (s.v[0] + s.v[1]) / 2];
              cone.push([X(base), Y(P.v[0]), X(apex), Y(mid)], [X(base), Y(P.v[1]), X(apex), Y(mid)]);
            } else {
              const atMax = s.bottomAt === 'vmax';
              const [base, apex, mid] = [atMax ? s.v[1] : s.v[0], atMax ? P.v[1] : P.v[0], (s.h[0] + s.h[1]) / 2];
              cone.push([X(P.h[0]), Y(base), X(mid), Y(apex)], [X(P.h[1]), Y(base), X(mid), Y(apex)]);
            }
          }
          const coneLines = cone.map(([x1, y1, x2, y2], i) => (
            <line key={`${s.row}:${s.index}:${si}:p${i}`} className="cutlist-diagram-hole-side" x1={x1} y1={y1} x2={x2} y2={y2} />
          ));
          // A HEADED hole (counterbores spec §8): stepped, R walls over the head and r walls past it, or for a countersink the
          // head box's mouth corners joined to the bore's. Drawn in (axial, lateral) and mapped; the mouth is the box end the
          // head opens on (`head.mouth`, from the hole's direction).
          if (s.head && s.meet && s.exit) {
            // Heads that MEET (fu 1091, heads-meet spec §3): the head's walls from its mouth to the junction (a countersink's to
            // its radius there, `meet.end`), the exit's from the far face back to it, and the step there (head side to exit
            // side) when the radii differ. Nothing in either head's air; a box with no length draws nothing.
            const h = s.head, x = s.exit;
            const ax = (b: { h: [number, number]; v: [number, number] }) => (s.axis === 'h' ? b.h : b.v);
            const lat = (b: { h: [number, number]; v: [number, number] }) => (s.axis === 'h' ? b.v : b.h);
            const [b0, b2] = ax(s), [e0, e1] = ax(h);
            const mouthMin = h.mouth.endsWith('min');
            const a0 = mouthMin ? b0 : b2, a2 = mouthMin ? b2 : b0;
            const a1 = mouthMin ? e1 : e0;
            const [L0, L1] = lat(h), [M0, M1] = lat(x);
            const [n0, n1] = s.meet.end ? lat(s.meet.end) : [L0, L1];
            const pt = (a: number, l: number): [number, number] => (s.axis === 'h' ? [X(a), Y(l)] : [X(l), Y(a)]);
            const seg: [[number, number], [number, number]][] = [
              [pt(a0, L0), pt(a1, n0)], [pt(a0, L1), pt(a1, n1)], [pt(a2, M0), pt(a1, M0)], [pt(a2, M1), pt(a1, M1)],
            ];
            if (s.meet.step) seg.push([pt(a1, n0), pt(a1, M0)], [pt(a1, n1), pt(a1, M1)]);
            return seg.filter(([[x1, y1], [x2, y2]]) => Math.hypot(x2 - x1, y2 - y1) > 1e-9).map(([[x1, y1], [x2, y2]], i) => (
              <line key={`${s.row}:${s.index}:${si}:m${i}`} className="cutlist-diagram-hole-side" x1={x1} y1={y1} x2={x2} y2={y2} />
            ));
          }
          if (s.head) {
            const h = s.head;
            const ax = (b: { h: [number, number]; v: [number, number] }) => (s.axis === 'h' ? b.h : b.v);
            const lat = (b: { h: [number, number]; v: [number, number] }) => (s.axis === 'h' ? b.v : b.h);
            const [b0, b2] = ax(s), [e0, e1] = ax(h);
            const mouthMin = h.mouth.endsWith('min');
            const a0 = mouthMin ? b0 : b2, a2 = mouthMin ? b2 : b0;
            const a1 = mouthMin ? e1 : e0;
            const [l0, l1] = lat(s), [L0, L1] = lat(h);
            const pt = (a: number, l: number): [number, number] => (s.axis === 'h' ? [X(a), Y(l)] : [X(l), Y(a)]);
            const seg: [[number, number], [number, number]][] = [
              [pt(a0, L0), pt(a1, h.cone ? l0 : L0)], [pt(a0, L1), pt(a1, h.cone ? l1 : L1)],
            ];
            // A far-side counterbore (fu 572, spec §7) is drawn as a counterbore head at the far mouth: R₂ walls from the far end
            // to its step, then the step in to r. The bore's walls end at that step.
            const x = s.exit;
            const [x0, x1] = x ? ax(x) : [0, 0];
            const xStep = x ? (x.mouth.endsWith('min') ? x1 : x0) : a2;
            // A head that outruns a through bore leaves no bore wall (a1 = a2): nothing to draw there. Heads that meet are the
            // branch above (fu 1091); the exit test stays as a guard.
            if (!x ? a1 !== a2 : (xStep - a1) * (a2 - a0) > 0) seg.push([pt(a1, l0), pt(xStep, l0)], [pt(a1, l1), pt(xStep, l1)]);
            if (!h.cone) seg.push([pt(a1, L0), pt(a1, l0)], [pt(a1, L1), pt(a1, l1)]);
            if (x) {
              const [M0, M1] = lat(x);
              seg.push([pt(a2, M0), pt(xStep, M0)], [pt(a2, M1), pt(xStep, M1)], [pt(xStep, M0), pt(xStep, l0)], [pt(xStep, M1), pt(xStep, l1)]);
            }
            if (s.bottomAt) seg.push([pt(a2, l0), pt(a2, l1)]);
            return [...seg.map(([[x1, y1], [x2, y2]], i) => (
              <line key={`${s.row}:${s.index}:${si}:${i}`} className="cutlist-diagram-hole-side" x1={x1} y1={y1} x2={x2} y2={y2} />
            )), ...coneLines];
          }
          // The two walls run along the hole's axis; the bottom (blind only) closes its far end.
          const lines: [number, number, number, number][] = s.axis === 'h'
            ? [[X(s.h[0]), Y(s.v[0]), X(s.h[1]), Y(s.v[0])], [X(s.h[0]), Y(s.v[1]), X(s.h[1]), Y(s.v[1])]]
            : [[X(s.h[0]), Y(s.v[0]), X(s.h[0]), Y(s.v[1])], [X(s.h[1]), Y(s.v[0]), X(s.h[1]), Y(s.v[1])]];
          if (s.bottomAt === 'hmin') lines.push([X(s.h[0]), Y(s.v[0]), X(s.h[0]), Y(s.v[1])]);
          if (s.bottomAt === 'hmax') lines.push([X(s.h[1]), Y(s.v[0]), X(s.h[1]), Y(s.v[1])]);
          if (s.bottomAt === 'vmin') lines.push([X(s.h[0]), Y(s.v[0]), X(s.h[1]), Y(s.v[0])]);
          if (s.bottomAt === 'vmax') lines.push([X(s.h[0]), Y(s.v[1]), X(s.h[1]), Y(s.v[1])]);
          // A paired cam's wall on the bolt's side is open across the bolt's window: two pieces either side of it.
          if (s.gap) {
            const g = s.gap;
            const i = g.wall.endsWith('min') ? 0 : 1;   // the two walls come first, min then max
            const [x1, y1, x2, y2] = lines[i]!;
            const alongV = g.wall.startsWith('h');      // an h wall is a vertical line: the gap runs in v
            const [e0, e1] = alongV ? [y1, y2] : [x1, x2];
            const [g0, g1] = [alongV ? Y(g.from) : X(g.from), alongV ? Y(g.to) : X(g.to)].sort((p, q) => p - q) as [number, number];
            const [lo, hi] = e0 < e1 ? [e0, e1] : [e1, e0];
            const piece = (u0: number, u1: number): [number, number, number, number] => (alongV ? [x1, u0, x2, u1] : [u0, y1, u1, y2]);
            const pieces = [piece(lo, Math.max(lo, g0)), piece(Math.min(hi, g1), hi)].filter((l) => Math.abs(alongV ? l[3] - l[1] : l[2] - l[0]) > 1e-9);
            lines.splice(i, 1, ...pieces);
          }
          // A pin crossing (fu 1122 D6): each wall open over its breaks (never beside a cam's `gap`).
          if (s.breaks && !s.gap) lines.splice(0, 2, ...cutWalls(lines[0]!, lines[1]!, s, X, Y));
          // An open notch seen from the side it opens through (open holes spec §5): its opening is visible, drawn solid.
          return [...lines.map(([x1, y1, x2, y2], i) => (
            <line key={`${s.row}:${s.index}:${si}:${i}`} className={s.open ? 'cutlist-diagram-hole-side cutlist-diagram-hole-side-open' : 'cutlist-diagram-hole-side'} x1={x1} y1={y1} x2={x2} y2={y2} />
          )), ...coneLines];
        })}

        {rowLeaders.map((l, i) => {
          const lo = left + fit.offsetX;
          const hi = lo + fit.drawnH;
          const b = bandOn(l.span, fit.sx, lo, fit.drawnH);
          const end = b.start + b.size;
          const y = leaders + ROW * i + ROW / 2;
          const items = labelItems(l, lo, hi, b);
          // Bound at the board's left edge, not the viewBox's. A label centred
          // on a run shorter than itself would otherwise start left of the
          // board — harmless in isolation, but the row's leader LINE already
          // starts at `left + fit.offsetX`, so a label drifting left of its own
          // line's origin reads as belonging to nothing.
          const xs = packRow(items, lo, viewW, GAP_X);
          return (
            <g className="cutlist-diagram-leader" key={l.key}>
              {l.before !== undefined && <line x1={lo} y1={y} x2={b.start} y2={y} />}
              <line x1={b.start} y1={y} x2={end} y2={y} />
              {l.before !== undefined && <line x1={lo} y1={y - TICK} x2={lo} y2={y + TICK} />}
              <line x1={b.start} y1={y - TICK} x2={b.start} y2={y + TICK} />
              <line x1={end} y1={y - TICK} x2={end} y2={y + TICK} />
              {l.after !== undefined && <line x1={end} y1={y} x2={hi} y2={y} />}
              {l.after !== undefined && <line x1={hi} y1={y - TICK} x2={hi} y2={y + TICK} />}
              {items.map((it, k) => (
                <text key={k} x={xs[k]} y={y - 6} textAnchor="middle">{it.text}</text>
              ))}
            </g>
          );
        })}

        {columns.map(({ l, b, items, ys, x, labelX }) => {
          const end = b.start + b.size;
          return (
            <g className="cutlist-diagram-leader cutlist-diagram-leader-v" key={l.key}>
              {l.before !== undefined && <line x1={x} y1={top} x2={x} y2={b.start} />}
              <line x1={x} y1={b.start} x2={x} y2={end} />
              {l.before !== undefined && <line x1={x - TICK} y1={top} x2={x + TICK} y2={top} />}
              <line x1={x - TICK} y1={b.start} x2={x + TICK} y2={b.start} />
              <line x1={x - TICK} y1={end} x2={x + TICK} y2={end} />
              {l.after !== undefined && <line x1={x} y1={end} x2={x} y2={bottom} />}
              {l.after !== undefined && <line x1={x - TICK} y1={bottom} x2={x + TICK} y2={bottom} />}
              {items.map((it, k) => (
                <text key={k} x={labelX} y={ys[k]} textAnchor="middle" transform={`rotate(-90 ${labelX} ${ys[k]})`}>
                  {it.text}
                </text>
              ))}
            </g>
          );
        })}

        <g className="cutlist-diagram-leader">
          <line x1={left + fit.offsetX} y1={baseline} x2={left + fit.offsetX + fit.drawnH} y2={baseline} />
          <line x1={left + fit.offsetX} y1={baseline - TICK} x2={left + fit.offsetX} y2={baseline + TICK} />
          <line
            x1={left + fit.offsetX + fit.drawnH}
            y1={baseline - TICK}
            x2={left + fit.offsetX + fit.drawnH}
            y2={baseline + TICK}
          />
          <text x={hx} y={baseline - 6} textAnchor="middle">{view.hLabel}</text>
        </g>

        <text
          className="cutlist-diagram-overall"
          x={vx}
          y={top + fit.drawnV / 2}
          dominantBaseline="middle"
        >
          {view.vLabel}
        </text>
      </svg>

      <p className="cutlist-diagram-note">Schematic — not to scale</p>
      {view.crossings.map((line) => (
        <p className="cutlist-diagram-crossings" key={line}>{line}</p>
      ))}
      {view.angles.map((a) => (
        <p className="cutlist-diagram-angle-note" key={a.id}>{a.label}</p>
      ))}
      {view.holeNotes.map((n) => (
        <p className="cutlist-diagram-hole-note" key={n.row}>{n.text}</p>
      ))}
      {view.curveNotes.map((n) => (
        <p className="cutlist-diagram-curve-note" key={n.key}>{n.text}</p>
      ))}
      {(view.fingerNotes ?? []).map((n) => (
        <p className="cutlist-diagram-curve-note" key={n.key}>{n.text}</p>
      ))}
      {(view.slotNotes ?? []).map((n) => (
        <p className="cutlist-diagram-hole-note" key={n.key}>{n.text}</p>
      ))}
      {(view.keyNotes ?? []).map((n) => (
        <p className="cutlist-diagram-hole-note" key={n.key}>{n.text}</p>
      ))}
      {(view.bandNotes ?? []).map((text, i) => (
        <p className="cutlist-diagram-band-note" key={i}>{text}</p>
      ))}
    </figure>
  );
}
