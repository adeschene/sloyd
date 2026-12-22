import { useId, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { flatDocument, worldParts } from '../document/tree';
import { dowelEndRows, removableDowelCount } from '../document/dowelAgain';
import { DOWEL_COUNT_MAX, DOWEL_COUNT_MIN, dowelCorners } from '../document/dowelledMiters';
import {
  DOWEL_AGAIN_BUTTON, DOWEL_BUTTON, DOWEL_REMOVE_BUTTON, dowelHolesCount, dowelsRemovedNote, DOWEL_COUNT, DOWEL_FIELD_COUNT, DOWEL_DEPTHS_LABEL, DOWEL_FIELD_DEPTH, DOWEL_FIELD_DEPTHS, DOWEL_FIELD_DIAMETER, DOWEL_HEADING, DOWEL_SIZE_POSITIVE,
  dowelCornersLine, dowelDone,
} from '../document/dowelText';
import { holeLengthText } from '../document/holeText';
import { formatLength, parseLength } from '../units/length';
import { AutoField } from './SplineMiters';
import { useRefusal } from './useRefusal';

/**
 * The Dowel the miters section (dowelled miters spec §7.3), in the multi-selection panel below Key the miters (the caller gates
 * on two or more parts and wraps it in `EditLock`, inv 47). Not rendered with no mitered corner among the selection; a refusal
 * of `dowelCorners` shows its sentence with a disabled button. The store's refusal is shown verbatim; on success the note is
 * `dowelDone` (pieces Auto made differ between corners are left out). Any field change clears notes.
 */
export function DowelMiters({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const units = doc.units;
  const dowelMiters = useStore((s) => s.dowelMiters);
  const dowelMitersAgain = useStore((s) => s.dowelMitersAgain);
  const removeDowels = useStore((s) => s.removeDowels);
  const corners = useMemo(() => dowelCorners(flatDocument(doc), ids), [doc, ids]);
  // Dowel again (fu 818) is offered while a selected part holds a dowel row at an end (a cheap read of the parts, not the finder).
  const held = useMemo(() => worldParts(doc).reduce((n, b) => n + (ids.includes(b.id) ? dowelEndRows(b, 'min').length + dowelEndRows(b, 'max').length : 0), 0), [doc, ids]);
  // The number beside Again / Remove is what Remove would take, partners included; the selection-only count when it refuses.
  const removable = useMemo(() => (held === 0 ? 0 : removableDowelCount(doc, ids) ?? held), [doc, ids, held]);
  const [count, setCount] = useState<number | null>(null);
  const [diameter, setDiameter] = useState<number | null>(null);
  const [depth, setDepth] = useState<number | null>(null);
  const [each, setEach] = useState<boolean | null>(null);
  const depthsId = useId();
  const [bad, setBad] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [error, setError] = useRefusal(doc);
  const [note, setNote] = useState<string | null>(null);
  const clear = () => { setError(null); setNote(null); };
  const flag = (i: number) => (b: boolean) => setBad((p) => (p[i] === b ? p : (p.map((x, j) => (j === i ? b : x)) as typeof p)));
  const hidden = Array.isArray(corners) && corners.length === 0;
  // Hidden, the fields unmount and their parse errors go too: adjusted during render (as Key the miters).
  if (hidden && bad.some(Boolean)) setBad([false, false, false]);
  if (hidden && held === 0 && !error && !note) return null;
  const refusal = typeof corners === 'string' ? corners : null;
  const parseLen = (t: string) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; };
  const parseCount = (t: string) => (/^\d+$/.test(t) && Number(t) >= DOWEL_COUNT_MIN && Number(t) <= DOWEL_COUNT_MAX ? Number(t) : null);
  const run = () => {
    const r = dowelMiters(ids, { count, diameter, depth, each });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? dowelDone(r.corners, r.perCorner, r.d, r.depth === null ? null : 2 * r.depth, units, r.span && [2 * r.span[0], 2 * r.span[1]]) : null);
  };
  const again = () => {
    const r = dowelMitersAgain(ids, { count, diameter, depth, each });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? dowelDone(r.corners, r.perCorner, r.d, r.depth === null ? null : 2 * r.depth, units, r.span && [2 * r.span[0], 2 * r.span[1]]) : null);
  };
  const remove = () => {
    const r = removeDowels(ids);
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? dowelsRemovedNote(r.slots) : null);
  };
  const row = held > 0 && (
    <div className="row">
      <button className="add-cut" disabled={bad.some(Boolean)} onClick={again}>{DOWEL_AGAIN_BUTTON}</button>
      <button onClick={remove}>{DOWEL_REMOVE_BUTTON}</button>
      <span className="field-note">{dowelHolesCount(removable)}</span>
    </div>
  );
  const out = (
    <>
      {error && <p className="field-error" role="alert">{error}</p>}
      {note && <p className="link-note">{note}</p>}
    </>
  );
  if (hidden) return <>{row}{out}</>;
  return (
    <>
      <h3>{DOWEL_HEADING}</h3>
      {refusal ? <p className="field-error" role="alert">{refusal}</p> : <p className="field-note">{dowelCornersLine((corners as unknown[]).length)}</p>}
      <div className="field-grid field-grid-2">
        <AutoField label={DOWEL_FIELD_COUNT} value={count} show={String} parse={parseCount} error={DOWEL_COUNT}
          onCommit={(n) => { setCount(n); clear(); }} onErrorChange={flag(0)} />
        <AutoField label={DOWEL_FIELD_DIAMETER} value={diameter} show={(v) => holeLengthText(v, units, 'diameter')} parse={parseLen} error={DOWEL_SIZE_POSITIVE}
          onCommit={(n) => { setDiameter(n); clear(); }} onErrorChange={flag(1)} />
      </div>
      <div className="field-grid field-grid-2">
        <AutoField label={DOWEL_FIELD_DEPTH} value={depth} show={(v) => formatLength(v, units)} parse={parseLen} error={DOWEL_SIZE_POSITIVE}
          onCommit={(n) => { setDepth(n); clear(); }} onErrorChange={flag(2)} />
        <div className="field">
          <label htmlFor={depthsId}>{DOWEL_FIELD_DEPTHS}</label>
          <select id={depthsId} className="input" value={each === null ? 'auto' : each ? 'each' : 'one'}
            onChange={(e) => { setEach(e.target.value === 'auto' ? null : e.target.value === 'each'); clear(); }}>
            {(['auto', 'one', 'each'] as const).map((k) => <option key={k} value={k}>{DOWEL_DEPTHS_LABEL[k]}</option>)}
          </select>
        </div>
      </div>
      <button className="add-cut" disabled={refusal !== null || bad.some(Boolean)} onClick={run}>{DOWEL_BUTTON}</button>
      {row}
      {out}
    </>
  );
}
