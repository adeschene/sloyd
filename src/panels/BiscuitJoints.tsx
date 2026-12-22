import { useId, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import type { Board } from '../document/document';
import { flatDocument, worldParts } from '../document/tree';
import { BUTT_COUNT_MAX, buttJoints, removableBiscuitCount, type ButtJoint } from '../document/biscuits';
import { BISCUIT_SIZES } from '../document/biscuitModel';
import { biscuitSlotsOf, faceSlotPlace } from '../document/biscuitSlots';
import { biscuitSlotFaults } from '../document/biscuitSlotFaults';
import type { BiscuitSize } from '../document/types';
import {
  BISCUIT_AGAIN_BUTTON, BISCUIT_FIELD_COUNT, BISCUIT_FIELD_ROWS, BISCUIT_ROWS_LABEL, BISCUIT_FIELD_SIZE, BISCUIT_REMOVE_BUTTON, biscuitSlotsCount, biscuitsRemovedNote, BISCUIT_SIZE_AUTO, BISCUIT_SIZE_LABEL, BUTT_BUTTON, BUTT_COUNT, BUTT_HEADING, FACE_SLOTS_HEADING,
  buttJointsCount, faceBiscuitNote,
} from '../document/biscuitText';
import { MITER_SLOT_REMOVE } from '../document/splineText';
import type { RowCount } from '../document/biscuitRows';
import { AutoField } from './SplineMiters';
import { SmallBiscuits, useSmallBiscuits } from './SmallBiscuits';

/**
 * The Biscuit the joints section (butt biscuits spec §8.1, §8.2), below Biscuit the miters in the multi-selection panel (the
 * caller gates on two or more parts and wraps it in `EditLock`, inv 47). Not rendered unless `buttJoints` offers at least one
 * joint; a whole-action refusal shows its sentence with a disabled button. The count names OFFERED joints (skips are known only
 * after planning). The store's refusal is shown verbatim; on success the store's note (which names every skipped joint). Any
 * field change clears notes.
 */
export function BiscuitJoints({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const biscuitButts = useStore((s) => s.biscuitButts);
  const biscuitButtsAgain = useStore((s) => s.biscuitButtsAgain);
  const removeBiscuits = useStore((s) => s.removeBiscuits);
  const joints = useMemo(() => (ids.length < 2 ? [] : buttJoints(flatDocument(doc), ids)), [doc, ids]);
  // Again and Remove are offered while a selected part holds a face slot (a cheap read of the parts, not the finder).
  const held = useMemo(() => worldParts(doc).reduce((n, b) => n + (ids.includes(b.id) ? biscuitSlotsOf(b).length : 0), 0), [doc, ids]);
  // The number beside Again / Remove is what Remove would take, partners included (fu 861); the selection-only count when it refuses.
  const removable = useMemo(() => (held === 0 ? 0 : removableBiscuitCount(doc, ids, 'face') ?? held), [doc, ids, held]);
  const small = useSmallBiscuits((s) => s.small);
  const [size, setSize] = useState<BiscuitSize | null>(null);
  const [rows, setRows] = useState<RowCount | null>(null);
  const rowsId = useId();
  const [count, setCount] = useState<number | null>(null);
  const [bad, setBad] = useState(false);
  const sizeId = useId();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const clear = () => { setError(null); setNote(null); };
  // One part, or no joint offered: only the Again / Remove row can show (spec §6), and only while a slot is held.
  const hidden = ids.length < 2 || (Array.isArray(joints) && joints.length === 0);
  // Hidden, the Count field unmounts and its draft goes, so its parse error goes too.
  if (hidden && bad) setBad(false);
  if (hidden && held === 0 && !error && !note) return null;
  const refusal = typeof joints === 'string' ? joints : null;
  const parseCount = (t: string) => (/^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= BUTT_COUNT_MAX ? Number(t) : null);
  const run = () => {
    const r = biscuitButts(ids, { size, count, rows, small });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? r.note : null);
  };
  const again = () => {
    const r = biscuitButtsAgain(ids, { size, count, rows, small });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? r.note : null);
  };
  const remove = () => {
    const r = removeBiscuits(ids, 'face');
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
      <h3>{BUTT_HEADING}</h3>
      {refusal ? <p className="field-error" role="alert">{refusal}</p> : <p className="field-note">{buttJointsCount((joints as ButtJoint[]).map((j) => j.kind))}</p>}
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
        <AutoField label={BISCUIT_FIELD_COUNT} value={count} show={String} parse={parseCount} error={BUTT_COUNT}
          onCommit={(n) => { setCount(n); clear(); }} onErrorChange={setBad} />
      </div>
      {size === null && <SmallBiscuits onChange={clear} />}
      <button className="add-cut" disabled={refusal !== null || bad} onClick={run}>{BUTT_BUTTON}</button>
      {row}
      {error && <p className="field-error" role="alert">{error}</p>}
      {note && <p className="link-note">{note}</p>}
    </>
  );
}

/**
 * The single-part Biscuit slots list (butt biscuits spec §8.4): one read-only row per FACE slot (`faceBiscuitNote`, with any KEPT
 * fault noted) with Remove only (a slot's pair on the other part is found by the recogniser, never edited here). Not shown on a
 * part with no face slot.
 */
export function FaceSlotsPart({ board }: { board: Board }) {
  const units = useStore((s) => s.doc.units);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const removeBiscuitSlot = useStore((s) => s.removeBiscuitSlot);
  const list = biscuitSlotsOf(board);
  if (list.length === 0) return null;
  return (
    <>
      <h3>{FACE_SLOTS_HEADING}<span className="h3-count"> · {list.length}</span></h3>
      {list.map((s) => {
        const line = faceBiscuitNote(s, faceSlotPlace(board, s), biscuitSlotFaults(board, s, bandTypes), units);
        return (
          <div key={s.id} className="cut" role="group" aria-label={line}>
            <p className="field-note">{line}</p>
            <div className="row"><button onClick={() => removeBiscuitSlot(board.id, s.id)}>{MITER_SLOT_REMOVE}</button></div>
          </div>
        );
      })}
    </>
  );
}
