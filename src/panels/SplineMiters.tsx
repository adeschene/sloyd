import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useStore } from '../store/store';
import type { Board } from '../document/document';
import { flatDocument, worldParts } from '../document/tree';
import { isBiscuitSlot } from '../document/biscuitModel';
import { KEEP, removableSplineCount } from '../document/miterAgain';
import { COUNT_MAX, miterCorners } from '../document/splines';
import { biscuitPlace, miterSlotsOf } from '../document/miterSlots';
import { miterSlotFaults } from '../document/miterSlotFaults';
import { biscuitSlotRow } from '../document/biscuitText';
import {
  MITER_SLOTS_HEADING, MITER_SLOT_REMOVE, SPLINE_BUTTON, SPLINE_COUNT, SPLINE_FIELD_COUNT, SPLINE_FIELD_DEPTH, SPLINE_FIELD_KERF,
  SPLINE_FIELD_ACROSS, SPLINE_FIELD_MATERIAL, SPLINE_FIELD_SLOTS, SPLINE_FIELD_STOP_FIRST, SPLINE_FIELD_STOP_SECOND, SPLINE_HEADING, SPLINE_MATERIAL_SAME, SPLINE_NO_CORNER, SPLINE_PARSE_LENGTH, SPLINE_PLACEHOLDER,
  SPLINE_AGAIN_BUTTON, SPLINE_FIELD_ROWS, SPLINE_AS_NOW, SPLINE_REMOVE_BUTTON, SPLINE_SLOTS_STOPPED, SPLINE_SLOTS_THROUGH, SPLINE_STOPS_NOTE, miterSlotPropertiesLine, splineCornersLine, splinedNote, splinedThroughNote, splineSlotsCount, splinesRemovedNote,
} from '../document/splineText';
import { catalogOf, woodIds } from '../document/materials';
import { formatLength, parseLength } from '../units/length';
import { useRefusal } from './useRefusal';

/** The `As now` option's value (fu 792, 793): the select's own string for `null` / KEEP. */
export const KEEP_VALUE = '__keep';

/**
 * One Auto-or-typed field (spec §7.2): blank is Auto (null), else `parse` of the text; a refusal is the field's own error
 * (`onErrorChange` disables the section's button). Inv 5's draft rules: commit on blur or Enter only when typed in; an
 * untouched blur resyncs from `value`; Escape reverts. As Dovetails' `LengthField`, over an injected parse.
 */
export function AutoField({ label, value, show, parse, error: errorText, onCommit, onErrorChange, blank = SPLINE_PLACEHOLDER }: {
  label: string; value: number | null; show: (v: number) => string; parse: (text: string) => number | null; error: string;
  onCommit: (n: number | null) => void; onErrorChange: (bad: boolean) => void;
  /** What a blank field means, as its placeholder (`Auto` but where a caller says otherwise). */
  blank?: string;
}) {
  const id = useId();
  const shown = (v: number | null) => (v === null ? '' : show(v));
  const [text, setText] = useState(() => shown(value));
  const [error, setError] = useState<string | null>(null);
  const dirty = useRef(false);
  const settled = useRef(false);
  const editing = useRef(false);
  const fail = (m: string | null) => { setError(m); onErrorChange(m !== null); };
  // Adopt a change of the SHOWN value (a units switch: `show` is the caller's formatter) unless mid-edit, as DimensionField
  // (inv 5; code review R13, P10). Keyed on the text itself: `show` is a new function every render.
  const display = shown(value);
  useEffect(() => { if (!editing.current) { setText(display); dirty.current = false; } }, [display]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = (): boolean => {
    const t = text.trim();
    const n = t === '' ? null : parse(t);
    if (t !== '' && n === null) { fail(errorText); return false; }
    fail(null);
    setText(shown(n));
    dirty.current = false;
    if (n !== value) onCommit(n);
    return true;
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className={error ? 'input invalid' : 'input'} value={text} placeholder={blank}
        aria-invalid={error ? 'true' : 'false'}
        onFocus={() => { editing.current = true; }}
        onChange={(e) => { dirty.current = true; setText(e.target.value); }}
        onBlur={() => {
          editing.current = false;
          if (settled.current) { settled.current = false; return; }
          if (!dirty.current) { setText(shown(value)); fail(null); return; }
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            if (dirty.current && !commit()) return;
            settled.current = true;
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            settled.current = true;
            dirty.current = false;
            fail(null);
            setText(shown(value));
            (e.target as HTMLInputElement).blur();
          }
        }} />
      {error && <span role="alert" className="field-error">{error}</span>}
    </div>
  );
}

/**
 * The Spline the miters section (spec §7.2), in the multi-selection panel (the caller gates on two or more parts and
 * wraps it in `EditLock`, inv 47). Not rendered with no mitered corner among the selection. When `miterCorners` REFUSES (a
 * miter meeting two parts, ...), the section shows with that sentence and a disabled button. The store's refusal is shown
 * verbatim; on success the note is `Splined N corners, M splines each` from the counts the store's plan used.
 * Any field change clears the notes.
 */
export function SplineMiters({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const units = doc.units;
  const catalog = catalogOf(doc);
  const splineMiters = useStore((s) => s.splineMiters);
  const splineMitersAgain = useStore((s) => s.splineMitersAgain);
  const removeSplines = useStore((s) => s.removeSplines);
  const corners = useMemo(() => miterCorners(flatDocument(doc), ids), [doc, ids]);
  // Spline again (fu 771) is offered while a selected part holds a spline slot (a cheap read of the parts, not the finder).
  const held = useMemo(() => worldParts(doc).reduce((n, b) => n + (ids.includes(b.id) ? miterSlotsOf(b).filter((x) => !isBiscuitSlot(x)).length : 0), 0), [doc, ids]);
  // The number beside Again / Remove is what Remove would take, partners included; the selection-only count when it refuses.
  const removable = useMemo(() => (held === 0 ? 0 : removableSplineCount(doc, ids) ?? held), [doc, ids, held]);
  const [count, setCount] = useState<number | null>(null);
  /** Null: As now, while Again is offered (fu 798). */
  const [rows, setRows] = useState<1 | 2 | null>(null);
  const [kerf, setKerf] = useState<number | null>(null);
  const [depth, setDepth] = useState<number | null>(null);
  const [across, setAcross] = useState<number | null>(null);
  const [stops, setStops] = useState<[number | null, number | null]>([null, null]);
  const [bad, setBad] = useState<[boolean, boolean, boolean, boolean, boolean, boolean]>([false, false, false, false, false, false]);
  // As now (fu 792, 793): while Again is offered the drafts start at `null` / KEEP (each corner keeps its own kind and material).
  const offered = held > 0;
  const [through, setThrough] = useState<boolean | null>(null);
  const [material, setMaterial] = useState<string | null | typeof KEEP>(KEEP);
  // A picked material that has left the catalog (a custom material deleted, or pruned with its last user, inv 49) resets, adjusted
  // during render, so no render submits or shows the stale id (final review fix 6): to As now while Again is offered, else to
  // Same as the part. As now itself is only a draft while Again is offered, so it resets when Again goes (the draft is `false` /
  // `null` then: Spline the miters has no As now).
  if (typeof material === 'string' && !catalog.ids.includes(material)) setMaterial(offered ? KEEP : null);
  if (!offered && through === null) setThrough(false);
  if (!offered && material === KEEP) setMaterial(null);
  if (!offered && rows === null) setRows(1);
  // The panel stays mounted through an Undo, so when Again is offered AGAIN the drafts go back to As now (the spec: it is the default
  // while shown), or a press would convert through slots to stopped and strip the material. Adjusted during render.
  const [wasOffered, setWasOffered] = useState(offered);
  if (offered !== wasOffered) {
    setWasOffered(offered);
    if (offered) { setThrough(null); setMaterial(KEEP); setRows(null); }
  }
  const slotsId = useId();
  const materialId = useId();
  const rowsId = useId();
  const [error, setError] = useRefusal(doc);
  const [note, setNote] = useState<string | null>(null);
  const clear = () => { setError(null); setNote(null); };
  const flag = (i: number) => (b: boolean) => setBad((p) => (p[i] === b ? p : (p.map((x, j) => (j === i ? b : x)) as typeof p)));
  const hidden = (Array.isArray(corners) && corners.length === 0) || corners === SPLINE_NO_CORNER;
  // Hidden, the fields unmount and their drafts go, so their parse errors go too (final review; Through's own reset of the fields
  // it hides is the same rule): adjusted during render, as the material above, or a stale flag would keep the button disabled
  // with no error shown once the corners come back.
  if (hidden && bad.some(Boolean)) setBad([false, false, false, false, false, false]);
  if (hidden && held === 0 && !error && !note) return null;
  const refusal = typeof corners === 'string' ? corners : null;
  const parseLen = (t: string) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; };
  const parseCount = (t: string) => (/^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= COUNT_MAX ? Number(t) : null);
  const showLen = (v: number) => formatLength(v, units);
  const run = () => {
    const r = splineMiters(ids, { count: count ?? 1, kerf, depth, stops, through: through ?? false, material: material === KEEP ? null : material, across, rows: rows ?? 1 });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? (through === true ? splinedThroughNote(r.corners, r.rows) : splinedNote(r.corners, r.perCorner, r.rows)) : null);
  };
  // Spline again: blank Count keeps each corner's count (Spline the miters reads it as 1), every blank field keeps the corner's own.
  const again = () => {
    const r = splineMitersAgain(ids, { count, kerf, depth, stops, through, material, across, rows });
    setError(typeof r === 'string' ? r : null);
    // A Through choice converted every corner to through slots: say so, as Spline the miters does.
    setNote(r !== null && typeof r === 'object' ? (through === true ? splinedThroughNote(r.corners, r.rows) : splinedNote(r.corners, r.perCorner, r.rows)) : null);
  };
  const remove = () => {
    const r = removeSplines(ids);
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? splinesRemovedNote(r.slots) : null);
  };
  const row = held > 0 && (
    <div className="row">
      <button className="add-cut" disabled={bad.some(Boolean)} onClick={again}>{SPLINE_AGAIN_BUTTON}</button>
      <button onClick={remove}>{SPLINE_REMOVE_BUTTON}</button>
      <span className="field-note">{splineSlotsCount(removable)}</span>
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
      <h3>{SPLINE_HEADING}</h3>
      {refusal ? <p className="field-error" role="alert">{refusal}</p> : <p className="field-note">{splineCornersLine((corners as unknown[]).length)}</p>}
      <div className="field-grid field-grid-2">
        <div className="field">
          <label htmlFor={slotsId}>{SPLINE_FIELD_SLOTS}</label>
          <select id={slotsId} className="input" value={through === null ? KEEP_VALUE : through ? 'through' : 'stopped'} onChange={(e) => { setThrough(e.target.value === KEEP_VALUE ? null : e.target.value === 'through'); setBad((p) => [false, p[1], p[2], false, false, p[5]]); clear(); }}>
            {offered && <option value={KEEP_VALUE}>{SPLINE_AS_NOW}</option>}
            <option value="stopped">{SPLINE_SLOTS_STOPPED}</option>
            <option value="through">{SPLINE_SLOTS_THROUGH}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={materialId}>{SPLINE_FIELD_MATERIAL}</label>
          <select id={materialId} className="input" value={material === KEEP ? KEEP_VALUE : material ?? ''} onChange={(e) => { setMaterial(e.target.value === KEEP_VALUE ? KEEP : e.target.value === '' ? null : e.target.value); clear(); }}>
            {offered && <option value={KEEP_VALUE}>{SPLINE_AS_NOW}</option>}
            <option value="">{SPLINE_MATERIAL_SAME}</option>
            {woodIds(catalog).map((m) => <option key={m} value={m}>{catalog.label(m)}</option>)}
          </select>
        </div>
      </div>
      <div className="field-grid field-grid-2">
        {through !== true && <AutoField label={SPLINE_FIELD_COUNT} value={count} show={String} parse={parseCount} error={SPLINE_COUNT}
          onCommit={(n) => { setCount(n); clear(); }} onErrorChange={flag(0)} />}
        <AutoField label={SPLINE_FIELD_KERF} value={kerf} show={showLen} parse={parseLen} error={SPLINE_PARSE_LENGTH}
          onCommit={(n) => { setKerf(n); clear(); }} onErrorChange={flag(1)} />
        <div className="field">
          <label htmlFor={rowsId}>{SPLINE_FIELD_ROWS}</label>
          <select id={rowsId} className="input" value={rows ?? KEEP_VALUE} onChange={(e) => {
            const next = e.target.value === KEEP_VALUE ? null : e.target.value === '2' ? 2 : 1;
            setRows(next);
            // Two rows take no Across: its field goes, and its draft and parse error with it (as Through's).
            if (next === 2) { setAcross(null); setBad((p) => [p[0], p[1], p[2], p[3], p[4], false]); }
            clear();
          }}>
            {offered && <option value={KEEP_VALUE}>{SPLINE_AS_NOW}</option>}
            <option value="1">1</option>
            <option value="2">2</option>
          </select>
        </div>
        <AutoField label={SPLINE_FIELD_DEPTH} value={depth} show={showLen} parse={parseLen} error={SPLINE_PARSE_LENGTH}
          onCommit={(n) => { setDepth(n); clear(); }} onErrorChange={flag(2)} />
        {rows !== 2 && <AutoField label={SPLINE_FIELD_ACROSS} value={across} show={showLen} parse={parseLen} error={SPLINE_PARSE_LENGTH}
          onCommit={(n) => { setAcross(n); clear(); }} onErrorChange={flag(5)} />}
      </div>
      {through !== true && <div className="field-grid field-grid-2">
        <AutoField label={SPLINE_FIELD_STOP_FIRST} value={stops[0]} show={showLen} parse={parseLen} error={SPLINE_PARSE_LENGTH}
          onCommit={(n) => { setStops([n, stops[1]]); clear(); }} onErrorChange={flag(3)} />
        <AutoField label={SPLINE_FIELD_STOP_SECOND} value={stops[1]} show={showLen} parse={parseLen} error={SPLINE_PARSE_LENGTH}
          onCommit={(n) => { setStops([stops[0], n]); clear(); }} onErrorChange={flag(4)} />
      </div>}
      {through !== true && <p className="field-note">{SPLINE_STOPS_NOTE}</p>}
      <button className="add-cut" disabled={refusal !== null || bad.some(Boolean)} onClick={run}>{SPLINE_BUTTON}</button>
      {row}
      {out}
    </>
  );
}

/**
 * The single-part Miter slots list (spec §7.3, C6): one read-only row per slot (`miterSlotLine`) with Remove only (editing one
 * side would break the pair silently). Not shown on a slot-free part.
 */
export function MiterSlotsPart({ board }: { board: Board }) {
  const units = useStore((s) => s.doc.units);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const materials = useStore((s) => s.doc.materials);
  const removeMiterSlot = useStore((s) => s.removeMiterSlot);
  const list = miterSlotsOf(board);
  if (list.length === 0) return null;
  return (
    <>
      <h3>{MITER_SLOTS_HEADING}<span className="h3-count"> · {list.length}</span></h3>
      {list.map((s) => {
        const line = s.biscuit !== undefined ? biscuitSlotRow({ ...s, biscuit: s.biscuit }, units, biscuitPlace(board, s), miterSlotFaults(board, s, bandTypes)) : miterSlotPropertiesLine(board, s, units, bandTypes, s.material === undefined ? undefined : catalogOf({ materials }).label(s.material));
        return (
          <div key={s.id} className="cut" role="group" aria-label={line}>
            <p className="field-note">{line}</p>
            <div className="row"><button onClick={() => removeMiterSlot(board.id, s.id)}>{MITER_SLOT_REMOVE}</button></div>
          </div>
        );
      })}
    </>
  );
}
