import { useId, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { SLIDING_ANGLES, removeSlidingHalfPlan, slidingAmong, slidingButts, type SlidingFields } from '../document/slidingDovetails';
import {
  SLIDING_BUTTON, SLIDING_FIELD_ANGLE, SLIDING_FIELD_DEPTH, SLIDING_FIELD_STOP, SLIDING_FIELD_STOP_BY, SLIDING_HALF_LOCKED, SLIDING_HEADING, SLIDING_PARSE_LENGTH,
  SLIDING_REMOVE_BUTTON, SLIDING_THROUGH, slidingJointsCount, slidingMade, slidingRemoved, slidingRemoveReach, slidingStopOption,
} from '../document/slidingDovetailText';
import { formatLength, isMetric, parseLength } from '../units/length';
import { AutoField } from './SplineMiters';
import { DimensionField } from './DimensionField';

/**
 * The Sliding dovetails section (fu 500, sliding dovetails spec S5), below Loose tenons in the multi-selection panel (the caller wraps it in
 * `EditLock`, inv 47). Not rendered with no end on a face and no sliding dovetail among the selected parts. Every refusal is the store's,
 * shown verbatim; any field change clears notes.
 */
export function SlidingDovetails({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const { units } = doc;
  const cutThem = useStore((s) => s.slidingDovetailButts);
  const removeThem = useStore((s) => s.removeSlidingDovetails);
  const angleId = useId();
  const stopId = useId();
  const butts = useMemo(() => slidingButts(doc, ids), [doc, ids]);
  const made = useMemo(() => slidingAmong(doc, ids).length, [doc, ids]);
  const [f, setF] = useState<SlidingFields>({ angle: SLIDING_ANGLES[0]!, depth: null, stop: null });
  const [bad, setBad] = useState(false);
  const [badStop, setBadStop] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const said = <>{error && <p className="field-error" role="alert">{error}</p>}{note && <p className="link-note">{note}</p>}</>;
  const refusal = typeof butts === 'string' ? butts : null;
  const offered = typeof butts === 'string' || butts.length > 0;
  if (!offered && bad) setBad(false);
  if ((!offered || f.stop === null) && badStop) setBadStop(false);
  // Hidden, a pending refusal or note still shows (the Loose tenons rule), so a success never vanishes with the section.
  if (!offered && made === 0) return error || note ? said : null;
  const change = (p: Partial<SlidingFields>) => { setF((x) => ({ ...x, ...p })); setError(null); setNote(null); };
  const show = (r: { joints: number } | string | null, words: (n: number) => string) => {
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? words(r.joints) : null);
  };
  const axes = new Set(typeof butts === 'string' ? [] : butts.map((j) => j.run));
  const parse = (t: string) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; };
  const firstStop = isMetric(units) ? 12 / 25.4 : 0.5;
  return (
    <>
      <h3>{SLIDING_HEADING}</h3>
      {offered && (
        <>
          {refusal ? <p className="field-error" role="alert">{refusal}</p> : <p className="field-note">{slidingJointsCount((butts as unknown[]).length)}</p>}
          <div className="field-grid field-grid-2">
            <div className="field">
              <label htmlFor={angleId}>{SLIDING_FIELD_ANGLE}</label>
              <select id={angleId} className="input" value={f.angle} onChange={(e) => change({ angle: Number(e.target.value) })}>
                {[...SLIDING_ANGLES].sort((a, b) => a - b).map((a) => <option key={a} value={a}>{a}°</option>)}
              </select>
            </div>
            <AutoField label={SLIDING_FIELD_DEPTH} value={f.depth} show={(v) => formatLength(v, units)} parse={parse} error={SLIDING_PARSE_LENGTH}
              onCommit={(depth) => change({ depth })} onErrorChange={setBad} />
            <div className="field">
              <label htmlFor={stopId}>{SLIDING_FIELD_STOP}</label>
              <select id={stopId} className="input" value={f.stop === null ? '' : String(f.stop.side)}
                onChange={(e) => change({ stop: e.target.value === '' ? null : { side: Number(e.target.value) as 1 | -1, by: f.stop?.by ?? firstStop } })}>
                <option value="">{SLIDING_THROUGH}</option>
                {axes.size > 0 && ([1, -1] as const).map((s) => <option key={s} value={s}>{slidingStopOption(axes, s)}</option>)}
              </select>
            </div>
            {f.stop !== null && (
              <DimensionField label={SLIDING_FIELD_STOP_BY} units={units} value={f.stop.by}
                onCommit={(by) => { change({ stop: { side: f.stop!.side, by } }); return undefined; }} onErrorChange={setBadStop} />
            )}
          </div>
          <button className="add-cut" disabled={refusal !== null || bad || badStop} onClick={() => show(cutThem(ids, f), slidingMade)}>{SLIDING_BUTTON}</button>
        </>
      )}
      {made > 0 && <button className="add-cut" onClick={() => show(removeThem(ids), slidingRemoved)}>{SLIDING_REMOVE_BUTTON}</button>}
      {said}
    </>
  );
}

/** The two lines under either half's row (spec S6): it is locked, and which other parts its Remove changes. */
export function SlidingHalfNotes({ boardId, featureId }: { boardId: string; featureId: string }) {
  const doc = useStore((s) => s.doc);
  const others = useMemo(() => { const p = removeSlidingHalfPlan(doc, boardId, featureId); return p === null || typeof p === 'string' ? [] : p.others; }, [doc, boardId, featureId]);
  return (
    <>
      <p className="field-note">{SLIDING_HALF_LOCKED}</p>
      {others.length > 0 && <p className="field-note">{slidingRemoveReach(others)}</p>}
    </>
  );
}
