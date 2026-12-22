import { useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { panelFrameDefaults, panelFrameOf, type PanelFrameFields } from '../document/panelFrames';
import { PF_FIELD_GROOVE, PF_FIELD_PANEL, PF_FIELD_ROOM, PF_FIELD_TENON, PF_HEADING, PF_PARSE_LENGTH, pfButton, pfCount, pfMade } from '../document/panelFrameText';
import { formatLength, parseLength } from '../units/length';
import { useDocBound } from './docBound';
import { AutoField } from './SplineMiters';
import { DimensionField } from './DimensionField';

/**
 * The Frame and panel section (fu 1223), in the multi-selection panel (the caller wraps it in `EditLock`, inv 47): shown when the selected parts are two
 * stiles, the rails butted between them and any muntins between two rails (fu 1226 (a)), and nothing else. Every refusal is the store's, verbatim. Once framed the parts butt no more, so the
 * section goes and its note stays until the document next changes.
 */
export function PanelFrame({ ids }: { ids: string[] }) {
  const doc = useStore((s) => s.doc);
  const { units } = doc;
  const framePanel = useStore((s) => s.framePanel);
  const frame = useMemo(() => panelFrameOf(doc, ids), [doc, ids]);
  const [typed, setTyped] = useState<Partial<PanelFrameFields>>({});
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [error, setError] = useDocBound<string | null>(null);
  const [note, setNote] = useDocBound<string | null>(null);
  // The fields go with the section, and their refusals with them (as Sliding dovetails').
  if (frame === null && Object.keys(bad).length > 0) setBad({});
  if (frame === null) return note ? <p className="link-note">{note}</p> : null;
  const f: PanelFrameFields = { ...panelFrameDefaults(units), ...typed };
  const change = (p: Partial<PanelFrameFields>) => { setTyped((t) => ({ ...t, ...p })); setError(null); };
  const flag = (k: string) => (r: boolean) => setBad((b) => (b[k] === r ? b : { ...b, [k]: r }));
  const make = () => {
    const r = framePanel(ids, f);
    if (r === null) return;
    if (typeof r === 'string') setError(r);
    else setNote(pfMade(r.panels, r.tenons, r.length, r.muntins, f.groove, units));
  };
  return (
    <>
      <h3>{PF_HEADING}</h3>
      <p className="field-note">{pfCount(frame.rails.length, frame.openings - frame.rows.length, frame.openings)}</p>
      <div className="field-grid field-grid-2">
        <DimensionField label={PF_FIELD_PANEL} value={f.panel} units={units} commitUnchanged onCommit={(panel) => change({ panel })} onErrorChange={flag('panel')} />
        <DimensionField label={PF_FIELD_GROOVE} value={f.groove} units={units} commitUnchanged onCommit={(groove) => change({ groove })} onErrorChange={flag('groove')} />
        <AutoField label={PF_FIELD_TENON} value={f.tenon} show={(v) => formatLength(v, units)} parse={(t) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; }}
          error={PF_PARSE_LENGTH} onCommit={(tenon) => change({ tenon })} onErrorChange={flag('tenon')} />
        <DimensionField label={PF_FIELD_ROOM} value={f.room} units={units} commitUnchanged min={0} onCommit={(room) => change({ room })} onErrorChange={flag('room')} />
      </div>
      <button className="add-cut" disabled={Object.values(bad).some(Boolean)} onClick={make}>{pfButton(frame.openings)}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}
