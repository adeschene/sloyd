import { useId, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import type { Board } from '../document/document';
import { flatDocument, worldParts } from '../document/tree';
import { KEY_COUNT_MAX, keyCorners } from '../document/keyedMiters';
import { miterKeysOf } from '../document/miterKeys';
import { KEEP, removableKeyCount } from '../document/miterAgain';
import {
  KEY_AGAIN_BUTTON, KEY_AS_NOW, KEY_REMOVE_BUTTON, KEY_BUTTON, KEY_COUNT, KEY_FIELD_COUNT, KEY_FIELD_DEPTH, KEY_FIELD_KERF, KEY_FIELD_MATERIAL, KEY_HEADING, KEY_MATERIAL_SAME,
  KEY_PARSE_LENGTH, MITER_KEYS_HEADING, MITER_KEY_REMOVE, keyCornersLine, keyKerfsCount, keyedNote, keysRemovedNote, miterKeyLine,
} from '../document/keyText';
import { catalogOf, woodIds } from '../document/materials';
import { formatLength, parseLength } from '../units/length';
import { AutoField, KEEP_VALUE } from './SplineMiters';
import { useRefusal } from './useRefusal';

/**
 * The Key the miters section (keyed miters spec §7.2), in the multi-selection panel below Spline the miters (the caller gates
 * on two or more parts and wraps it in `EditLock`, inv 47). Not rendered with no mitered corner among the selection; a
 * refusal of `keyCorners` shows its sentence with a disabled button. The store's refusal is shown verbatim; on success the
 * note is `Keyed N corners, M keys each` (no `M` when Auto gave the corners different counts). Any field change clears notes.
 */
export function KeyMiters({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const units = doc.units;
  const catalog = catalogOf(doc);
  const keyMiters = useStore((s) => s.keyMiters);
  const keyMitersAgain = useStore((s) => s.keyMitersAgain);
  const removeKeys = useStore((s) => s.removeKeys);
  const corners = useMemo(() => keyCorners(flatDocument(doc), ids), [doc, ids]);
  // Key again (fu 806) is offered while a selected part holds a kerf (a cheap read of the parts, not the finder).
  const held = useMemo(() => worldParts(doc).reduce((n, b) => n + (ids.includes(b.id) ? miterKeysOf(b).length : 0), 0), [doc, ids]);
  // The number beside Again / Remove is what Remove would take, partners included; the selection-only count when it refuses.
  const removable = useMemo(() => (held === 0 ? 0 : removableKeyCount(doc, ids) ?? held), [doc, ids, held]);
  const [count, setCount] = useState<number | null>(null);
  const [kerf, setKerf] = useState<number | null>(null);
  const [depth, setDepth] = useState<number | null>(null);
  const [bad, setBad] = useState<[boolean, boolean, boolean]>([false, false, false]);
  // As now (fu 792): while Again is offered the draft starts at KEEP; it resets to Same as the part when Again goes, and a picked
  // material that has left the catalog resets to As now while Again is offered, else Same as the part (as Spline the miters).
  const offered = held > 0;
  const [material, setMaterial] = useState<string | null | typeof KEEP>(KEEP);
  if (typeof material === 'string' && !catalog.ids.includes(material)) setMaterial(offered ? KEEP : null);
  if (!offered && material === KEEP) setMaterial(null);
  // Offered AGAIN (an Undo of Remove keeps the panel mounted): back to As now, or Key again would strip the key materials.
  const [wasOffered, setWasOffered] = useState(offered);
  if (offered !== wasOffered) {
    setWasOffered(offered);
    if (offered) setMaterial(KEEP);
  }
  const materialId = useId();
  const [error, setError] = useRefusal(doc);
  const [note, setNote] = useState<string | null>(null);
  const clear = () => { setError(null); setNote(null); };
  const flag = (i: number) => (b: boolean) => setBad((p) => (p[i] === b ? p : (p.map((x, j) => (j === i ? b : x)) as typeof p)));
  const hidden = Array.isArray(corners) && corners.length === 0;
  // Hidden, the fields unmount and their drafts go, so their parse errors go too (final review): adjusted during render, as the
  // material above, or a stale flag would keep the button disabled with no error shown once the corners come back.
  if (hidden && bad.some(Boolean)) setBad([false, false, false]);
  if (hidden && held === 0 && !error && !note) return null;
  const refusal = typeof corners === 'string' ? corners : null;
  const parseLen = (t: string) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; };
  const parseCount = (t: string) => (/^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= KEY_COUNT_MAX ? Number(t) : null);
  const showLen = (v: number) => formatLength(v, units);
  const run = () => {
    const r = keyMiters(ids, { count, kerf, depth, material: material === KEEP ? null : material });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? keyedNote(r.corners, r.perCorner) : null);
  };
  const again = () => {
    const r = keyMitersAgain(ids, { count, kerf, depth, material });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? keyedNote(r.corners, r.perCorner) : null);
  };
  const remove = () => {
    const r = removeKeys(ids);
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? keysRemovedNote(r.slots) : null);
  };
  const row = held > 0 && (
    <div className="row">
      <button className="add-cut" disabled={bad.some(Boolean)} onClick={again}>{KEY_AGAIN_BUTTON}</button>
      <button onClick={remove}>{KEY_REMOVE_BUTTON}</button>
      <span className="field-note">{keyKerfsCount(removable)}</span>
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
      <h3>{KEY_HEADING}</h3>
      {refusal ? <p className="field-error" role="alert">{refusal}</p> : <p className="field-note">{keyCornersLine((corners as unknown[]).length)}</p>}
      <div className="field-grid field-grid-2">
        <AutoField label={KEY_FIELD_COUNT} value={count} show={String} parse={parseCount} error={KEY_COUNT}
          onCommit={(n) => { setCount(n); clear(); }} onErrorChange={flag(0)} />
        <AutoField label={KEY_FIELD_KERF} value={kerf} show={showLen} parse={parseLen} error={KEY_PARSE_LENGTH}
          onCommit={(n) => { setKerf(n); clear(); }} onErrorChange={flag(1)} />
      </div>
      <div className="field-grid field-grid-2">
        <AutoField label={KEY_FIELD_DEPTH} value={depth} show={showLen} parse={parseLen} error={KEY_PARSE_LENGTH}
          onCommit={(n) => { setDepth(n); clear(); }} onErrorChange={flag(2)} />
        <div className="field">
          <label htmlFor={materialId}>{KEY_FIELD_MATERIAL}</label>
          <select id={materialId} className="input" value={material === KEEP ? KEEP_VALUE : material ?? ''} onChange={(e) => { setMaterial(e.target.value === KEEP_VALUE ? KEEP : e.target.value === '' ? null : e.target.value); clear(); }}>
            {offered && <option value={KEEP_VALUE}>{KEY_AS_NOW}</option>}
            <option value="">{KEY_MATERIAL_SAME}</option>
            {woodIds(catalog).map((m) => <option key={m} value={m}>{catalog.label(m)}</option>)}
          </select>
        </div>
      </div>
      <button className="add-cut" disabled={refusal !== null || bad.some(Boolean)} onClick={run}>{KEY_BUTTON}</button>
      {row}
      {out}
    </>
  );
}

/** The single-part Miter keys list (spec §7.3): one read-only row per kerf (`miterKeyLine`) with Remove only. Not shown on a key-free part. */
export function MiterKeysPart({ board }: { board: Board }) {
  const units = useStore((s) => s.doc.units);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const removeMiterKey = useStore((s) => s.removeMiterKey);
  const list = miterKeysOf(board);
  if (list.length === 0) return null;
  return (
    <>
      <h3>{MITER_KEYS_HEADING}<span className="h3-count"> · {list.length}</span></h3>
      {list.map((k) => {
        const line = miterKeyLine(board, k, units, bandTypes);
        return (
          <div key={k.id} className="cut" role="group" aria-label={line}>
            <p className="field-note">{line}</p>
            <div className="row"><button onClick={() => removeMiterKey(board.id, k.id)}>{MITER_KEY_REMOVE}</button></div>
          </div>
        );
      })}
    </>
  );
}
