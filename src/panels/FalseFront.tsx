import { useMemo, useState } from 'react';
import { useDocBound } from './docBound';
import { useStore } from '../store/store';
import { falseFrontFace } from '../document/falseFront';
import { DimensionField } from './DimensionField';

/** Add false front's defaults (spec "Fields"), inches. */
const DEFAULTS = { sides: 0.5, ends: 0.5, thickness: 0.75 };

/**
 * Properties' False front section (fu 641): shown for one part with a decidable outside face (`falseFrontFace`), COLLAPSED,
 * because that is every outer panel of a box, not only a drawer front (ruling, Task 1). Opened: the two overlaps, the
 * thickness, Screw it on, and Add false front, which adds through the store's `addFalseFront` (one undo entry, selected).
 */
export function FalseFront({ id }: { id: string }) {
  const doc = useStore((s) => s.doc);
  const units = doc.units;
  const addFalseFront = useStore((s) => s.addFalseFront);
  const isFace = useMemo(() => falseFrontFace(doc, id) !== null, [doc, id]);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<{ sides?: number; ends?: number; thickness?: number }>({});
  const [screws, setScrews] = useState(true);
  const [refused, setRefused] = useState<Record<string, boolean>>({});
  const [error, setError] = useDocBound<string | null>(null);
  if (!isFace) return null;
  const v = { ...DEFAULTS, ...typed };
  const commit = (k: keyof typeof DEFAULTS) => (n: number) => { setTyped((t) => ({ ...t, [k]: n })); setError(null); };
  const flag = (k: string) => (r: boolean) => setRefused((f) => (f[k] === r ? f : { ...f, [k]: r }));
  const add = () => setError(addFalseFront(id, { ...v, screws }));
  return (
    <>
      <h3>
        <button className="guides-toggle" aria-expanded={open} aria-controls="false-front-body" onClick={() => setOpen((o) => !o)}>
          False front
          <span className="guides-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
      </h3>
      {open && (
        <div id="false-front-body">
          <div className="field-grid field-grid-3">
            <DimensionField label="Overlap at the sides" value={v.sides} units={units} commitUnchanged min={0}
              onCommit={commit('sides')} onErrorChange={flag('sides')} />
            <DimensionField label="Overlap at top and bottom" value={v.ends} units={units} commitUnchanged min={0}
              onCommit={commit('ends')} onErrorChange={flag('ends')} />
            <DimensionField label="Thickness" value={v.thickness} units={units} commitUnchanged
              onCommit={commit('thickness')} onErrorChange={flag('thickness')} />
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={screws} onChange={(e) => { setScrews(e.target.checked); setError(null); }} />
            Screw it on (4 screws)
          </label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="add-cut" disabled={Object.values(refused).some(Boolean)} onClick={add}>Add false front</button>
        </div>
      )}
    </>
  );
}
