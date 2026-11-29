import { useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { flatDocument } from '../document/tree';
import { DOWEL_COUNT_MAX, DOWEL_COUNT_MIN, dowelCorners } from '../document/dowelledMiters';
import {
  DOWEL_BUTTON, DOWEL_COUNT, DOWEL_FIELD_COUNT, DOWEL_FIELD_DEPTH, DOWEL_FIELD_DIAMETER, DOWEL_HEADING, DOWEL_SIZE_POSITIVE,
  dowelCornersLine, dowelDone,
} from '../document/dowelText';
import { holeLengthText } from '../document/holeText';
import { formatLength, parseLength } from '../units/length';
import { AutoField } from './SplineMiters';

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
  const corners = useMemo(() => dowelCorners(flatDocument(doc), ids), [doc, ids]);
  const [count, setCount] = useState<number | null>(null);
  const [diameter, setDiameter] = useState<number | null>(null);
  const [depth, setDepth] = useState<number | null>(null);
  const [bad, setBad] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const clear = () => { setError(null); setNote(null); };
  const flag = (i: number) => (b: boolean) => setBad((p) => (p[i] === b ? p : (p.map((x, j) => (j === i ? b : x)) as typeof p)));
  const hidden = Array.isArray(corners) && corners.length === 0;
  // Hidden, the fields unmount and their parse errors go too: adjusted during render (as Key the miters).
  if (hidden && bad.some(Boolean)) setBad([false, false, false]);
  if (hidden) return null;
  const refusal = typeof corners === 'string' ? corners : null;
  const parseLen = (t: string) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; };
  const parseCount = (t: string) => (/^\d+$/.test(t) && Number(t) >= DOWEL_COUNT_MIN && Number(t) <= DOWEL_COUNT_MAX ? Number(t) : null);
  const run = () => {
    const r = dowelMiters(ids, { count, diameter, depth });
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? dowelDone(r.corners, r.perCorner, r.d, r.depth === null ? null : 2 * r.depth, units) : null);
  };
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
      </div>
      <button className="add-cut" disabled={refusal !== null || bad.some(Boolean)} onClick={run}>{DOWEL_BUTTON}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
      {note && <p className="link-note">{note}</p>}
    </>
  );
}
