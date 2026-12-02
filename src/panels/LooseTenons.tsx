import { useId, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { flatDocument } from '../document/tree';
import { buttJoints } from '../document/biscuits';
import { LOOSE_COUNT_MAX, type LooseFields } from '../document/looseTenonPlan';
import { looseJointsInSelection } from '../document/looseAgain';
import {
  LOOSE_FIELD_MATERIAL, LOOSE_MATERIAL_SAME, LOOSE_AGAIN_BUTTON, LOOSE_REMOVE_BUTTON, LOOSE_BUTTON, LOOSE_COUNT, LOOSE_FIELD_COUNT, LOOSE_FIELD_DEPTH, LOOSE_FIELD_TENON, LOOSE_FIELD_THICKNESS, LOOSE_SHOP_MADE, LOOSE_GROUP_DF500, LOOSE_GROUP_DF700, dominoName, LOOSE_FIELD_WIDTH, LOOSE_HEADING, LOOSE_PARSE_LENGTH,
  looseJointsCount, LOOSE_FIELD_ROWS, LOOSE_ROWS_LABEL, LOOSE_FIELD_ENDS, LOOSE_ENDS_SQUARE, LOOSE_ENDS_ROUND,
} from '../document/looseTenonText';
import { formatLength, parseLength } from '../units/length';
import { DOMINO_SIZES, dominoMachine } from '../document/dominos';
import type { DominoSize } from '../document/types';
import { AutoField } from './SplineMiters';
import { catalogOf } from '../document/materials';

/**
 * The Loose tenons section (loose tenons spec §7.2), below Biscuit the joints in the multi-selection panel (the caller wraps it in
 * `EditLock`, inv 47). Not rendered for one part or with no offered joint; a whole-action refusal of the finder shows its sentence
 * with a disabled button. The store's refusal is shown verbatim, on success its note. Any field change clears notes. Every field
 * is an `AutoField`, which keeps `DimensionField`'s draft contract (inv 5).
 */
export function LooseTenons({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const tenonId = useId();
  const materialId = useId();
  const endsId = useId();
  const rowsId = useId();
  const units = doc.units;
  const looseTenonButts = useStore((s) => s.looseTenonButts);
  const looseTenonAgain = useStore((s) => s.looseTenonAgain);
  const removeLooseTenons = useStore((s) => s.removeLooseTenons);
  // Again and Remove (fu 901) show only while the selection holds loose-tenoned joints (Remove's own walk, no list written).
  const loose = useMemo(() => (ids.length < 1 ? 0 : looseJointsInSelection(doc, ids)), [doc, ids]);
  const joints = useMemo(() => (ids.length < 2 ? [] : buttJoints(flatDocument(doc), ids)), [doc, ids]);
  const [f, setF] = useState<LooseFields>({ thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null });
  const catalog = catalogOf(doc);
  // A picked material that has left the catalog (pruned with its last user, inv 49) resets to Same as the part, during render, so no
  // render submits or shows the stale id (SplineMiters' rule, fu 900).
  if (f.material !== null && !catalog.ids.includes(f.material)) setF((p) => ({ ...p, material: null }));
  const [bad, setBad] = useState<[boolean, boolean, boolean, boolean]>([false, false, false, false]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const clear = () => { setError(null); setNote(null); };
  const flag = (i: number) => (b: boolean) => setBad((p) => (p[i] === b ? p : (p.map((x, j) => (j === i ? b : x)) as typeof p)));
  const hidden = ids.length < 2 || (Array.isArray(joints) && joints.length === 0);
  // Hidden, the fields unmount and their parse errors go too.
  if (hidden && bad.some(Boolean)) setBad([false, false, false, false]);
  // Hidden, a pending refusal or note still shows (BiscuitJoints' rule), so a success never vanishes with the section.
  if (hidden) return error || note ? <>{error && <p className="field-error" role="alert">{error}</p>}{note && <p className="link-note">{note}</p>}</> : null;
  // With a Domino the three length fields are hidden (unmounted; their committed values stay in `f`), so their parse errors no longer block.
  const blocked = f.domino !== null ? bad[3] : bad.some(Boolean);
  const refusal = typeof joints === 'string' ? joints : null;
  const parseLen = (t: string) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; };
  const parseCount = (t: string) => (/^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= LOOSE_COUNT_MAX ? Number(t) : null);
  const show = (v: number) => formatLength(v, units);
  const set = (k: Exclude<keyof LooseFields, 'domino' | 'material' | 'rows' | 'ends'>) => (n: number | null) => { setF((p) => ({ ...p, [k]: n })); clear(); };
  const show_ = (r: { note: string } | string | null) => {
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? r.note : null);
  };
  const run = () => show_(looseTenonButts(ids, f));
  return (
    <>
      <h3>{LOOSE_HEADING}</h3>
      {refusal ? <p className="field-error" role="alert">{refusal}</p> : <p className="field-note">{looseJointsCount((joints as unknown[]).length)}</p>}
      <div className="field-grid field-grid-2">
        <div className="field">
          <label htmlFor={tenonId}>{LOOSE_FIELD_TENON}</label>
          <select id={tenonId} className="input" value={f.domino ?? ''} onChange={(e) => {
            const domino = (e.target.value || null) as DominoSize | null;
            setF((p) => ({ ...p, domino }));
            // The three length fields unmount under a Domino and remount clean, so their stale parse-error flags go now.
            if (domino !== null) setBad((p) => [false, false, false, p[3]]);
            clear();
          }}>
            <option value="">{LOOSE_SHOP_MADE}</option>
            {([['DF 500', LOOSE_GROUP_DF500], ['DF 700', LOOSE_GROUP_DF700]] as const).map(([machine, label]) => (
              <optgroup key={machine} label={label}>
                {DOMINO_SIZES.filter((d) => dominoMachine(d) === machine).map((d) => <option key={d} value={d}>{dominoName(d)}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={materialId}>{LOOSE_FIELD_MATERIAL}</label>
          <select id={materialId} className="input" value={f.material ?? ''} onChange={(e) => { const material = e.target.value || null; setF((p) => ({ ...p, material })); clear(); }}>
            <option value="">{LOOSE_MATERIAL_SAME}</option>
            {catalog.ids.map((m) => <option key={m} value={m}>{catalog.label(m)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={endsId}>{LOOSE_FIELD_ENDS}</label>
          {/* A Domino is always round (fu 898, C2): shown Round and disabled; the shop-made choice stays in `f.ends`. */}
          <select id={endsId} className="input" value={f.domino !== null ? 'round' : f.ends ?? 'square'} disabled={f.domino !== null}
            onChange={(e) => { const ends = e.target.value === 'round' ? 'round' as const : null; setF((p) => ({ ...p, ends })); clear(); }}>
            <option value="square">{LOOSE_ENDS_SQUARE}</option>
            <option value="round">{LOOSE_ENDS_ROUND}</option>
          </select>
        </div>
        {f.domino === null && (
          <>
          <AutoField label={LOOSE_FIELD_THICKNESS} value={f.thickness} show={show} parse={parseLen} error={LOOSE_PARSE_LENGTH} onCommit={set('thickness')} onErrorChange={flag(0)} />
          <AutoField label={LOOSE_FIELD_WIDTH} value={f.width} show={show} parse={parseLen} error={LOOSE_PARSE_LENGTH} onCommit={set('width')} onErrorChange={flag(1)} />
          <AutoField label={LOOSE_FIELD_DEPTH} value={f.depth} show={show} parse={parseLen} error={LOOSE_PARSE_LENGTH} onCommit={set('depth')} onErrorChange={flag(2)} />
          </>
        )}
        <AutoField label={LOOSE_FIELD_COUNT} value={f.count} show={String} parse={parseCount} error={LOOSE_COUNT} onCommit={set('count')} onErrorChange={flag(3)} />
        <div className="field">
          <label htmlFor={rowsId}>{LOOSE_FIELD_ROWS}</label>
          <select id={rowsId} className="input" value={f.rows == null ? 'auto' : String(f.rows)}
            onChange={(e) => { setF((p) => ({ ...p, rows: e.target.value === 'auto' ? null : (Number(e.target.value) as 1 | 2) })); clear(); }}>
            {(['auto', '1', '2'] as const).map((k) => <option key={k} value={k}>{LOOSE_ROWS_LABEL[k]}</option>)}
          </select>
        </div>
      </div>
      <button className="add-cut" disabled={refusal !== null || blocked} onClick={run}>{LOOSE_BUTTON}</button>
      {loose > 0 && (
        <>
          <button className="add-cut" disabled={blocked} onClick={() => show_(looseTenonAgain(ids, f))}>{LOOSE_AGAIN_BUTTON}</button>
          <button className="add-cut" onClick={() => show_(removeLooseTenons(ids))}>{LOOSE_REMOVE_BUTTON}</button>
        </>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {note && <p className="link-note">{note}</p>}
    </>
  );
}
