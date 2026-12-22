import { useEffect, useId, useMemo, useState } from 'react';
import { useDocBound } from './docBound';
import { useStore } from '../store/store';
import { displayNames, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { STRETCHER_MIN_DEPTH, defaultHeight, rungSize, rungTenon, stretcherEnds, stretcherOf, stretcherOverlapNotes, stretcherPlan } from '../document/stretchers';
import {
  ADD_STRETCHER, FIT_STRETCHER, STRETCHER_FIELDS, STRETCHER_HEADING, STRETCHER_SHOULDER_OPTIONS, STRETCHER_SHOULDERS, STRETCHER_TO_AXIS, stretcherDepthLabel, stretcherFittedReadout, stretcherReadout, stretcherStale,
  stretcherToAxisLabel,
} from '../document/stretcherText';
import { RUNG_SHAPE, RUNG_SHAPE_OPTIONS } from '../document/roundStockText';
import { holeLengthText } from '../document/holeText';
import { DimensionField } from './DimensionField';

/** The link notes of the last successful Add (spec §4): shown in the rung's own panel while that rung is selected and the
 *  document is the one the Add made. Held by `Properties`, which outlives the switch from the multi-selection panel (the
 *  Add selects the rung) to the single-part one. */
export interface AddedStretcher { rung: string; doc: SloydDocument; notes: string[] }

/**
 * The Stretcher section (stretchers spec §4), in the multi-selection panel when exactly two upright parts are selected
 * (the caller decides; inside its `EditLock`, inv 47). Height defaults through `defaultHeight` for this pair and diameter
 * until a Height is typed; Rung size and Tenon diameter to `rungSize` / `rungTenon`. Every refusal is the store's
 * (`addStretcher`, over the ONE planner), shown verbatim as the section's alert, cleared by any field change; the caller
 * remounts the section on a selection change (GroupProperties' key), which clears it too.
 *
 * The link notes come from the planner's own `notes`: `stretcherPlan` over the SAME document object the store then reads,
 * called in the same tick, so they cannot disagree with what the store wrote (the store's return stays `string | null`).
 */
/**
 * What the Height default reads of the document, as ONE string (a primitive, inv 43): the two world legs, each with its
 * position taken relative to the first leg's X and Z (its Y kept: the default is a third of the lower top). A common
 * horizontal move of the pair (a gizmo drag of the two selected legs, which edits the document every frame) leaves the
 * default where it is, so it is not recomputed; any change to either leg's own fields, its height or the two legs'
 * offset from each other is (ruling T5c: inv 34 forbids a component reading `gesturing`, so the memo is keyed on what
 * the default depends on instead).
 */
function pairSignature(world: readonly Board[], a: string, b: string): string {
  const legs = [a, b].map((id) => world.find((p) => p.id === id));
  if (!legs[0] || !legs[1]) return '';
  const [x0, , z0] = legs[0].position;
  return JSON.stringify(legs.map((l) => ({ ...l, position: [l!.position[0] - x0, l!.position[1], l!.position[2] - z0] })));
}

type Shoulders = keyof typeof STRETCHER_SHOULDER_OPTIONS;
type RungShape = keyof typeof RUNG_SHAPE_OPTIONS;

/** The Shoulders select (fu 478, fitted shoulders spec F8), Add's and a found stretcher's. */
function ShouldersField({ value, onChange }: { value: Shoulders; onChange: (v: Shoulders) => void }) {
  const id = useId();
  return (
    <div className="field field-wide">
      <label htmlFor={id}>{STRETCHER_SHOULDERS}</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as Shoulders)}>
        {(Object.keys(STRETCHER_SHOULDER_OPTIONS) as Shoulders[]).map((k) => <option key={k} value={k}>{STRETCHER_SHOULDER_OPTIONS[k]}</option>)}
      </select>
    </div>
  );
}

export function StretcherSection({ legIds, onAdded }: { legIds: [string, string]; onAdded: (added: AddedStretcher) => void }) {
  const units = useStore((s) => s.doc.units);
  const addStretcher = useStore((s) => s.addStretcher);
  const [typedHeight, setTypedHeight] = useState<number | null>(null);
  const [typedSize, setTypedSize] = useState<number | null>(null);
  const [typedDiameter, setTypedDiameter] = useState<number | null>(null);
  const [shoulders, setShoulders] = useState<Shoulders>('square');
  // Round stock (fu 477, R5): the rung turned round, or left square.
  const [shape, setShape] = useState<RungShape>('square');
  const shapeId = useId();
  const [error, setError] = useDocBound<string | null>(null);
  // One flag per field: while any field shows a refusal, Add does not act on the value behind it (fu 218's precedent).
  const [refused, setRefused] = useState({ height: false, size: false, diameter: false });
  const size = typedSize ?? rungSize(units);
  const diameter = typedDiameter ?? rungTenon(units);
  const [a, b] = legIds;
  // Up to 20 trial plans: a memo, never a selector, keyed on the pair's signature (ruling T5c), the units and the
  // diameter. It reads the document current when one of those changed.
  const signature = useStore((s) => pairSignature(worldParts(s.doc), a, b));
  const fallback = useMemo(() => defaultHeight(useStore.getState().doc, [a, b], diameter), [signature, units, a, b, diameter]);
  const height = typedHeight ?? fallback;
  const commit = (set: (v: number) => void) => (v: number) => { set(v); setError(null); };
  const flag = (k: keyof typeof refused) => (r: boolean) => setRefused((f) => (f[k] === r ? f : { ...f, [k]: r }));
  const add = () => {
    const before = useStore.getState().doc;
    const fitted = shoulders === 'fitted';
    const round = shape === 'round';
    const plan = stretcherPlan(before, [a, b], { height, size, diameter, fitted, round });
    const r = addStretcher([a, b], height, size, diameter, fitted, round);
    setError(r);
    const after = useStore.getState();
    if (r === null && typeof plan !== 'string' && after.doc !== before) {
      onAdded({ rung: after.selectedIds[0]!, doc: after.doc, notes: [...plan.notes, ...stretcherOverlapNotes(after.doc, after.selectedIds[0]!)] });
    }
  };
  return (
    <>
      <h3>{STRETCHER_HEADING}</h3>
      <div className="field-grid field-grid-3">
        <DimensionField label={STRETCHER_FIELDS.height} value={height} units={units} commitUnchanged
          onCommit={commit(setTypedHeight)} onErrorChange={flag('height')} />
        <DimensionField label={STRETCHER_FIELDS.size} value={size} units={units}
          onCommit={commit(setTypedSize)} onErrorChange={flag('size')} />
        <DimensionField label={STRETCHER_FIELDS.diameter} value={diameter} units={units} format={(v) => holeLengthText(v, units, 'diameter')}
          onCommit={commit(setTypedDiameter)} onErrorChange={flag('diameter')} />
        <div className="field field-wide">
          <label htmlFor={shapeId}>{RUNG_SHAPE}</label>
          <select id={shapeId} className="input" value={shape} onChange={(e) => { setShape(e.target.value as RungShape); setError(null); }}>
            {(Object.keys(RUNG_SHAPE_OPTIONS) as RungShape[]).map((k) => <option key={k} value={k}>{RUNG_SHAPE_OPTIONS[k]}</option>)}
          </select>
        </div>
        <ShouldersField value={shoulders} onChange={(v) => { setShoulders(v); setError(null); }} />
      </div>
      <button className="add-cut" disabled={refused.height || refused.size || refused.diameter} onClick={add}>{ADD_STRETCHER}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}

/**
 * The rung's readout (stretchers spec §4), under Round tenons in the single-part panel: shown only when `stretcherOf`
 * finds the part a stretcher (structurally, every time; nothing stored says so). `Between …` when both tenons are seated,
 * else the stale sentence and Fit the stretcher again, whose refusal is the store's (`fitStretcher`), shown as an alert
 * until the document or the part object changes. Lengths through `units/length.ts` with the document's units (inv 52); names as the
 * planner names them (`displayNames`). Derived in a memo over the document, never a selector returning an object (inv 43).
 */
export function StretcherReadout({ board, notes }: { board: Board; notes: readonly string[] }) {
  const doc = useStore((s) => s.doc);
  const fitStretcher = useStore((s) => s.fitStretcher);
  const setStretcherDepth = useStore((s) => s.setStretcherDepth);
  const setStretcherShoulders = useStore((s) => s.setStretcherShoulders);
  const [error, setError] = useState<string | null>(null);
  // Any document change retires a refused Fit's alert (a leg edit or an undo can fix it with the rung object unchanged).
  useEffect(() => setError(null), [doc, board]);
  const found = useMemo(() => {
    const f = stretcherOf(worldParts(doc), board);
    if (!f) return null;
    const names = displayNames(doc);
    const [a, b] = f.legs.map((l) => names.get(l.id) ?? l.name) as [string, string];
    // Each end's depth into its leg (fu 479), a seated rung only: typed when stored, else what the rung shows now.
    // Shoulders cut to legs that have since turned (fu 478, F8) no longer fit, though the tenons may still sit in their sockets.
    const seated = f.seated && f.fitted !== 'off';
    const ends = seated ? stretcherEnds(worldParts(doc), board) : null;
    return { seated, shoulders: seated && (f.fitted || f.slopes) ? (f.fitted ? 'fitted' as const : 'square' as const) : null,
      text: !seated ? stretcherStale(a, b) : f.fitted ? stretcherFittedReadout(a, b, f.height, doc.units) : stretcherReadout(a, b, f.height, f.gap, doc.units),
      ends: ends?.map((e) => ({ ...e, legName: names.get(e.leg.id) ?? e.leg.name })) ?? null };
  }, [doc, board]);
  if (!found) return null;
  return (
    <>
      <h3>{STRETCHER_HEADING}</h3>
      <p className="field-note" role={found.seated ? undefined : 'status'}>{found.text}</p>
      {notes.map((n) => <p key={n} className="link-note">{n}</p>)}
      {!found.seated && <button className="add-cut" onClick={() => setError(fitStretcher(board.id))}>{FIT_STRETCHER}</button>}
      {found.shoulders && (
        <div className="field-grid">
          <ShouldersField value={found.shoulders} onChange={(v) => setError(setStretcherShoulders(board.id, v))} />
        </div>
      )}
      {found.ends?.map((e) => (
        // A typed depth is written and the rung re-fit at once; a refusal is the field's own (inv 5). The button puts the
        // default (to the leg's axis) back the same way.
        <div className="stretcher-depth" key={e.end}>
          <DimensionField label={stretcherDepthLabel(e.legName)} value={e.depth} units={doc.units} min={STRETCHER_MIN_DEPTH}
            onCommit={(v) => setStretcherDepth(board.id, e.end, v) ?? undefined} />
          {e.typed && (
            <button className="link-button" aria-label={stretcherToAxisLabel(e.legName)}
              onClick={() => setError(setStretcherDepth(board.id, e.end, null))}>{STRETCHER_TO_AXIS}</button>
          )}
        </div>
      ))}
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}
