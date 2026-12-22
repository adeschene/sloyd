import { useId, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { panelFrameDefaults, panelFrameOf, type PanelFrameFields } from '../document/panelFrames';
import {
  PF_FIELD_BEVEL, PF_FIELD_GROOVE, PF_FIELD_HELD, PF_FIELD_JOINTS, PF_FIELD_LIP, PF_FIELD_MATERIAL, PF_FIELD_OTHER, PF_FIELD_PANEL, PF_FIELD_RABBET, PF_FIELD_RAISE_OTHER, PF_FIELD_ROOM, PF_FIELD_SHAPE, PF_FIELD_STOPS, PF_FIELD_TENON, PF_FIELD_WIDTH, PF_HEADING, PF_HELD, PF_JOINTS, PF_PARSE_LENGTH, PF_SHAPES, PF_STOPS, pfButton, pfCount, pfMade, type PanelHeld, type PanelJoints, type PanelShape, type PanelStops,
} from '../document/panelFrameText';
import { catalogOf } from '../document/materials';
import { worldParts } from '../document/tree';
import { formatLength, parseLength } from '../units/length';
import { useDocBound } from './docBound';
import { AutoField } from './SplineMiters';
import { DimensionField } from './DimensionField';

/**
 * The Frame and panel section (fu 1223), in the multi-selection panel (the caller wraps it in `EditLock`, inv 47): shown when the selected parts are two
 * stiles, the rails butted between them and any muntins, upright or across (fu 1226 (a), 1230 (b)), and nothing else. Every refusal is the store's, verbatim. Once framed, the note
 * stands in the section's place until the document next changes, for those parts alone; butted parts are then no frame any more, and mitered ones (fu 1226 (d)) refuse a second panel.
 */
export function PanelFrame({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const { units } = doc;
  const framePanel = useStore((s) => s.framePanel);
  const frame = useMemo(() => panelFrameOf(doc, ids), [doc, ids]);
  const heldId = useId();
  const materialId = useId();
  const stopsId = useId();
  const jointsId = useId();
  const shapeId = useId();
  const [held, setHeld] = useState<PanelHeld>('grooves');
  const [typed, setTyped] = useState<Partial<PanelFrameFields>>({});
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [error, setError] = useDocBound<string | null>(null);
  const [note, setNote] = useDocBound<{ text: string; of: string } | null>(null);
  const of = [...ids].sort().join('\n');
  // The fields go with the section, and their refusals with them (as Sliding dovetails').
  if (frame === null && Object.keys(bad).length > 0) setBad({});
  if (note?.of === of) return <p className="link-note">{note.text}</p>; // a mitered frame is still one when made; another selection has its own form
  if (frame === null) return null;
  const f: PanelFrameFields = { ...panelFrameDefaults(units, held), ...typed };
  const catalog = catalogOf(doc);
  // As the plan reads it: the first rail's when none is picked, or when the project no longer carries the one that was.
  const material = f.material !== null && catalog.get(f.material) ? f.material : worldParts(doc).find((b) => b.id === frame.rails[0])!.material;
  const change = (p: Partial<PanelFrameFields>) => { setTyped((t) => ({ ...t, ...p })); setError(null); };
  const flag = (k: string) => (r: boolean) => setBad((b) => (b[k] === r ? b : { ...b, [k]: r }));
  // The defaults go with the choice (R2): nothing typed for the one is carried to the other.
  const choose = (h: PanelHeld) => { setHeld(h); setTyped({}); setBad({}); setError(null); };
  const mitered = frame.mitered === true;
  const uprights = frame.bars.filter((b) => b.upright).length;
  const raised = f.shape === 'raised'; // never with rabbets: `choose` puts the defaults back
  const length = (label: string, key: 'tenon' | 'stock' | 'bevel') => (
    <AutoField label={label} value={f[key]} show={(v) => formatLength(v, units)} parse={(t) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; }}
      error={PF_PARSE_LENGTH} onCommit={(v) => change({ [key]: v })} onErrorChange={flag(key)} />
  );
  const make = () => {
    const r = framePanel(ids, f);
    if (r === null) return;
    if (typeof r === 'string') setError(r);
    else setNote({ of, text: pfMade(r.panels, r.tenons, r.length, r.muntins, r.crosses, held, f.groove, r.stops, held === 'grooves' && f.joints === 'stub', r.raised, units) });
  };
  return (
    <>
      <h3>{PF_HEADING}</h3>
      <p className="field-note">{pfCount(frame.rails.length, uprights, frame.bars.length - uprights, frame.openings.length, mitered)}</p>
      <div className="field">
        <label htmlFor={heldId}>{PF_FIELD_HELD}</label>
        <select id={heldId} className="input" value={held} onChange={(e) => choose(e.target.value as PanelHeld)}>
          {(Object.keys(PF_HELD) as PanelHeld[]).map((h) => <option key={h} value={h}>{PF_HELD[h]}</option>)}
        </select>
      </div>
      {held === 'grooves' && !mitered && (
        <div className="field">
          <label htmlFor={jointsId}>{PF_FIELD_JOINTS}</label>
          <select id={jointsId} className="input" value={f.joints} onChange={(e) => { change({ joints: e.target.value as PanelJoints, tenon: null }); setBad(({ tenon: _, ...b }) => b); }}>
            {(Object.keys(PF_JOINTS) as PanelJoints[]).map((k) => <option key={k} value={k}>{PF_JOINTS[k]}</option>)}
          </select>
        </div>
      )}
      {held === 'grooves' && (
        <div className="field">
          <label htmlFor={shapeId}>{PF_FIELD_SHAPE}</label>
          <select id={shapeId} className="input" value={f.shape} onChange={(e) => { change({ shape: e.target.value as PanelShape, stock: null, bevel: null, other: false }); setBad(({ stock: _s, bevel: _b, ...b }) => b); }}>
            {(Object.keys(PF_SHAPES) as PanelShape[]).map((k) => <option key={k} value={k}>{PF_SHAPES[k]}</option>)}
          </select>
        </div>
      )}
      <div className="field-grid field-grid-2" key={held}>
        <DimensionField label={raised ? PF_FIELD_WIDTH : PF_FIELD_PANEL} value={f.panel} units={units} commitUnchanged onCommit={(panel) => change({ panel })} onErrorChange={flag('panel')} />
        <DimensionField label={held === 'grooves' ? PF_FIELD_GROOVE : PF_FIELD_RABBET} value={f.groove} units={units} commitUnchanged onCommit={(groove) => change({ groove })} onErrorChange={flag('groove')} />
        {!mitered && !(held === 'grooves' && f.joints === 'stub') && length(PF_FIELD_TENON, 'tenon')}
        <DimensionField label={PF_FIELD_ROOM} value={f.room} units={units} commitUnchanged min={0} onCommit={(room) => change({ room })} onErrorChange={flag('room')} />
        {raised && length(PF_FIELD_PANEL, 'stock')}
        {raised && length(PF_FIELD_BEVEL, 'bevel')}
        {held === 'rabbets' && <DimensionField label={PF_FIELD_LIP} value={f.lip} units={units} commitUnchanged onCommit={(lip) => change({ lip })} onErrorChange={flag('lip')} />}
      </div>
      {(held === 'rabbets' || raised) && (
        <label className="checkbox">
          <input type="checkbox" checked={f.other} onChange={(e) => change({ other: e.target.checked })} />
          <span>{raised ? PF_FIELD_RAISE_OTHER : PF_FIELD_OTHER}</span>
        </label>
      )}
      <div className="field">
        <label htmlFor={materialId}>{PF_FIELD_MATERIAL}</label>
        <select id={materialId} className="input" value={material} onChange={(e) => change({ material: e.target.value })}>
          {catalog.ids.map((m) => <option key={m} value={m}>{catalog.label(m)}</option>)}
        </select>
      </div>
      {held === 'rabbets' && (
        <div className="field">
          <label htmlFor={stopsId}>{PF_FIELD_STOPS}</label>
          <select id={stopsId} className="input" value={f.stops} onChange={(e) => change({ stops: e.target.value as PanelStops })}>
            {(Object.keys(PF_STOPS) as PanelStops[]).map((k) => <option key={k} value={k}>{PF_STOPS[k]}</option>)}
          </select>
        </div>
      )}
      <button className="add-cut" disabled={Object.values(bad).some(Boolean)} onClick={make}>{pfButton(frame.openings.length)}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}
