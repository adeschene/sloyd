import { useEffect, useMemo, useRef } from 'react';
import { useStore } from '../store/store';
import { displayNames, worldParts } from '../document/document';
import type { DimAnchor, DimView } from '../document/types';
import { angleOf, angleText, dimensionShown, dimensionValue, dimensionViews, printView, takesRow } from '../document/placedDims';
import { formatLength } from '../units/length';
import { PLACED_ROWS_MAX } from './planLayout';

/**
 * The placed dimensions a project carries (placed-dimensions spec §5), in stored order. A row reads
 * `Y 29"`, then what it spans by `flatDocument`'s path names (inv 46; `displayNames` is their one builder) or `a point`
 * for a world-fixed end. A detached row says `(part deleted)`, a row on a hidden part `(hidden)`; both stay deletable.
 * A row's text selects it (fu 618), as the viewport's click does; one that is not drawn cannot be selected.
 * The selected row also offers the sheet view it prints in (fu 615), when it can print in more than one.
 * and (fu 616) the sheet row it asks for, `Row 1` the nearest the drawing, and a button that puts a line dragged off its points back on them.
 * An angle (fu 1204) reads `Angle 84.3°`, then its part, or its two sides and its corner; one whose points an edit lined up says so.
 * Hover sets the store's `hoveredDimension` (view state) so the viewport emphasises it.
 */
const VIEW_NAME: Record<DimView, string> = { front: 'Front', side: 'Side', top: 'Plan' };

export function DimensionsList() {
  const doc = useStore((s) => s.doc);
  const hiddenIds = useStore((s) => s.hiddenIds);
  const removeDimension = useStore((s) => s.removeDimension);
  const setHovered = useStore((s) => s.setHoveredDimension);
  const selected = useStore((s) => s.selectedDimension);
  const select = useStore((s) => s.selectDimension);
  const setView = useStore((s) => s.setDimensionView);
  const setRow = useStore((s) => s.setDimensionRow);
  const setOffset = useStore((s) => s.setDimensionOffset);
  // The selected row in view, as the Guides list does.
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (selected === null) return;
    const li = Array.from(listRef.current?.children ?? []).find((el) => (el as HTMLElement).dataset.dimensionId === selected);
    // jsdom has no scrollIntoView.
    if (li && typeof li.scrollIntoView === 'function') li.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const rows = useMemo(() => {
    const parts = worldParts(doc);
    const names = displayNames(doc);
    const hidden = new Set(hiddenIds);
    const end = (a: DimAnchor) => ('part' in a ? names.get(a.part) ?? 'a deleted part' : 'a point');
    return doc.dimensions.map((d) => {
      if (d.axis === 'angle') {
        const read = angleOf(parts, d);
        const shown = dimensionShown(parts, d, hidden);
        const [corner, a, b] = [end(d.apex), end(d.a), end(d.b)];
        return {
          id: d.id, shown, views: [], view: null, rowed: false, row: undefined, off: false,
          text: typeof read === 'string' ? 'Angle' : `Angle ${angleText(read.deg)}`,
          span: corner === a && corner === b ? corner : `${a} to ${b}, corner on ${corner}`,
          state: read === 'detached' ? '(part deleted)' : read === 'flat' ? '(its points are in one line)' : shown ? '' : '(hidden)',
        };
      }
      const value = dimensionValue(parts, d);
      const shown = dimensionShown(parts, d, hidden);
      const state = value === null ? '(part deleted)' : shown ? '' : '(hidden)';
      const along = d.axis === 'aligned' ? 'Straight' : d.axis.toUpperCase();
      const text = value === null ? along : `${along} ${formatLength(value, doc.units)}`;
      const views = dimensionViews(parts, d);
      return { id: d.id, shown, text, views, view: printView(d, views), rowed: takesRow(parts, d), row: d.row, off: d.offset !== undefined, span: `${end(d.a)} to ${end(d.b)}`, state };
    });
  }, [doc, hiddenIds]);

  return (
    <ul className="guides dimensions" ref={listRef}>
      {rows.map((r) => (
        <li key={r.id} data-dimension-id={r.id} className={r.id === selected ? 'guide-row dimension-row selected' : 'guide-row dimension-row'}
          onMouseEnter={() => setHovered(r.id)} onMouseLeave={() => setHovered(null)}>
          <button className="guide-coords dimension-text" aria-pressed={r.id === selected} disabled={!r.shown} onClick={() => select(r.id)}>
            {r.text} <span className="dimension-span">{r.span}</span>
            {r.state && <span className="dimension-state"> {r.state}</span>}
          </button>
          {r.id === selected && r.view !== null && r.views.length > 1 && (
            <select className="input dimension-view" aria-label="View it prints in" title="The Plans view it prints in" value={r.view} onChange={(e) => setView(r.id, e.target.value as DimView)}>
              {r.views.map((v) => <option key={v} value={v}>{VIEW_NAME[v]}</option>)}
            </select>
          )}
          {r.id === selected && r.rowed && (
            <select className="input dimension-view" aria-label="Row on the sheet" title="How far out it asks to be on Plans" value={r.row === undefined ? '' : String(Math.min(r.row, PLACED_ROWS_MAX - 1))}
              onChange={(e) => setRow(r.id, e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">Row: Auto</option>
              {Array.from({ length: PLACED_ROWS_MAX }, (_, k) => <option key={k} value={k}>{`Row ${k + 1}`}</option>)}
            </select>
          )}
          {r.id === selected && r.off && <button className="dimension-back" title="Put its line back on the points it measures" onClick={() => setOffset(r.id, null)}>Put back</button>}
          <button className="guide-remove" aria-label={`Delete dimension ${r.text} ${r.span}`} onClick={() => removeDimension(r.id)}>✕</button>
        </li>
      ))}
    </ul>
  );
}
