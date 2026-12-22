import { useId, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { flatDocument, worldParts } from '../document/tree';
import { miterSlotsOf } from '../document/miterSlots';
import { biscuitCorners, removableBiscuitCount } from '../document/biscuits';
import { COUNT_MAX } from '../document/splines';
import { BISCUIT_SIZES, isBiscuitSlot } from '../document/biscuitModel';
import type { BiscuitSize } from '../document/types';
import {
  BISCUIT_AGAIN_BUTTON, BISCUIT_BUTTON, BISCUIT_COUNT, BISCUIT_FIELD_COUNT, BISCUIT_FIELD_ROWS, BISCUIT_ROWS_LABEL, BISCUIT_FIELD_SIZE, BISCUIT_HEADING, BISCUIT_SIZE_AUTO, BISCUIT_REMOVE_BUTTON, BISCUIT_SIZE_LABEL, biscuitedNote, biscuitSlotsCount, biscuitsRemovedNote,
} from '../document/biscuitText';
import { splineCornersLine } from '../document/splineText';
import type { RowCount } from '../document/biscuitRows';
import { AutoField } from './SplineMiters';
import { SmallBiscuits, useSmallBiscuits } from './SmallBiscuits';
import { useRefusal } from './useRefusal';

/**
 * The Biscuit the miters section (biscuits spec §8.1), in the multi-selection panel below Dowel the miters (the caller gates on
 * two or more parts and wraps it in `EditLock`, inv 47). Not rendered with no mitered corner among the selection; a refusal of
 * `biscuitCorners` shows its sentence with a disabled button. The store's refusal is shown verbatim; on success the note is
 * `Biscuited N corners, M biscuits each` (no `M` when Auto gave the corners different counts). Any field change clears notes.
 */
export function BiscuitMiters({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const biscuitMiters = useStore((s) => s.biscuitMiters);
  const biscuitMitersAgain = useStore((s) => s.biscuitMitersAgain);
  const removeBiscuits = useStore((s) => s.removeBiscuits);
  const corners = useMemo(() => (ids.length < 2 ? [] : biscuitCorners(flatDocument(doc), ids)), [doc, ids]);
  // Again and Remove are offered while a selected part holds a miter biscuit slot (a cheap read of the parts, not the finder).
  const held = useMemo(() => worldParts(doc).reduce((n, b) => n + (ids.includes(b.id) ? miterSlotsOf(b).filter(isBiscuitSlot).length : 0), 0), [doc, ids]);
  // The number beside Again / Remove is what Remove would take, partners included (fu 861); the selection-only count when it refuses.
  const removable = useMemo(() => (held === 0 ? 0 : removableBiscuitCount(doc, ids, 'miter') ?? held), [doc, ids, held]);
  const small = useSmallBiscuits((s) => s.small);
  const [size, setSize] = useState<BiscuitSize | null>(null);
  const [rows, setRows] = useState<RowCount | null>(null);
  const rowsId = useId();
  const [count, setCount] = useState<number | null>(null);
  const [bad, setBad] = useState(false);
  const sizeId = useId();
  const [error, setError] = useRefusal(doc);
  const [note, setNote] = useState<string | null>(null);
  const clear = () => { setError(null); setNote(null); };
  // One part, or no joint offered: only the Again / Remove row can show (spec §6), and only while a slot is held.
  const hidden = ids.length < 2 || (Array.isArray(corners) && corners.length === 0);
  // Hidden, the Count field unmounts and its draft goes, so its parse error goes too (as Key the miters).
  if (hidden && bad) setBad(false);
  if (hidden && held === 0 && !error && !note) return null;
  const refusal = typeof corners === 'string' ? corners : null;
  const parseCount = (t: string) => (/^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= COUNT_MAX ? Number(t) : null);
  const run = () => {
    const r = biscuitMiters(ids, { size, count, rows, small });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? biscuitedNote(r.corners, r.perCorner, r.size, r.rows) : null);
  };
  const again = () => {
    const r = biscuitMitersAgain(ids, { size, count, rows, small });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? biscuitedNote(r.corners, r.perCorner, r.size, r.rows) : null);
  };
  const remove = () => {
    const r = removeBiscuits(ids, 'miter');
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? biscuitsRemovedNote(r.slots) : null);
  };
  const row = held > 0 && (
    <div className="row">
      <button className="add-cut" disabled={bad} onClick={again}>{BISCUIT_AGAIN_BUTTON}</button>
      <button onClick={remove}>{BISCUIT_REMOVE_BUTTON}</button>
      <span className="field-note">{biscuitSlotsCount(removable)}</span>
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
      <h3>{BISCUIT_HEADING}</h3>
      {refusal ? <p className="field-error" role="alert">{refusal}</p> : <p className="field-note">{splineCornersLine((corners as unknown[]).length)}</p>}
      <div className="field-grid field-grid-3">
        <div className="field">
          <label htmlFor={sizeId}>{BISCUIT_FIELD_SIZE}</label>
          <select id={sizeId} className="input" value={size ?? ''} onChange={(e) => { setSize(e.target.value === '' ? null : (e.target.value as BiscuitSize)); clear(); }}>
            <option value="">{BISCUIT_SIZE_AUTO}</option>
            {[...BISCUIT_SIZES].reverse().map((z) => <option key={z} value={z}>{BISCUIT_SIZE_LABEL[z]}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={rowsId}>{BISCUIT_FIELD_ROWS}</label>
          <select id={rowsId} className="input" value={rows === null ? 'auto' : String(rows)}
            onChange={(e) => { setRows(e.target.value === 'auto' ? null : (Number(e.target.value) as RowCount)); clear(); }}>
            {(['auto', '1', '2', '3'] as const).map((k) => <option key={k} value={k}>{BISCUIT_ROWS_LABEL[k]}</option>)}
          </select>
        </div>
        <AutoField label={BISCUIT_FIELD_COUNT} value={count} show={String} parse={parseCount} error={BISCUIT_COUNT}
          onCommit={(n) => { setCount(n); clear(); }} onErrorChange={setBad} />
      </div>
      {size === null && <SmallBiscuits onChange={clear} />}
      <button className="add-cut" disabled={refusal !== null || bad} onClick={run}>{BISCUIT_BUTTON}</button>
      {row}
      {error && <p className="field-error" role="alert">{error}</p>}
      {note && <p className="link-note">{note}</p>}
    </>
  );
}
