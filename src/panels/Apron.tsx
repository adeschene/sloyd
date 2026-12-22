import { useEffect, useMemo, useState } from 'react';
import { useDocBound } from './docBound';
import { useStore } from '../store/store';
import { displayNames, parentPath, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import {
  apronDepth, apronDowel, apronOf, apronOverlapNotes, apronPlan, apronTenonOffset, apronThickness, apronWidth, defaultLegDepth, defaultTenon,
  defaultTenonLength, defaultTenonOffset, defaultTop, APRON_DOWELS, apronBottomShoulder, apronTopShoulder,
} from '../document/aprons';
import {
  ADD_APRON, APRON_FIELDS, APRON_JOINTS, APRON_TENON_OFFSET_RANGE, APRON_HEADING, FIT_APRON, apronReadout, apronStale, apronTenonsShortened,
} from '../document/apronText';
import { holeLengthText } from '../document/holeText';
import { CountField } from './CountField';
import { LooseTenonPicks, prunedPick, type LoosePicks } from './LooseTenonPicks';
import { DimensionField } from './DimensionField';

/** The link notes of the last successful Add apron, as `AddedStretcher` (ruling T5a). */
export interface AddedApron { apron: string; doc: SloydDocument; notes: string[] }

/** What the Top and Depth in leg defaults read of the document, as ONE string (a primitive, inv 43; ruling T5c): the two
 *  world legs, the second's X and Z relative to the first's (Y kept), so a common horizontal move does not recompute. On a
 *  piece of exactly three uprights the defaults read the third leg too (diagonal aprons spec A6), so it joins the key. */
function pairSignature(world: readonly Board[], a: string, b: string): string {
  const legs = [a, b].map((id) => world.find((p) => p.id === id));
  if (!legs[0] || !legs[1]) return '';
  const [x0, , z0] = legs[0].position;
  const ups = world.filter((p) => p.posture === 'upright' && parentPath(p.id) === parentPath(a));
  if (ups.length === 3) legs.push(...ups.filter((p) => p.id !== a && p.id !== b));
  return JSON.stringify(legs.map((l) => ({ ...l, position: [l!.position[0] - x0, l!.position[1], l!.position[2] - z0] })));
}

/**
 * The Apron section (aprons spec §4), in the multi-selection panel when exactly two upright parts are selected (inside its
 * `EditLock`, inv 47). Top and Depth in leg default through `defaultTop` / `defaultLegDepth` (Offset and Tenon length
 * through `defaultTenonOffset` / `defaultTenonLength`), memoised on the pair's signature (ruling T5c) until typed. Every
 * refusal is the store's, shown as the alert, cleared by any field change. The link notes come from `apronPlan` over the
 * same document the store then reads, in the same tick (ruling T5a).
 */
export function ApronSection({ legIds, onAdded }: { legIds: [string, string]; onAdded: (added: AddedApron) => void }) {
  const units = useStore((s) => s.doc.units);
  const addApron = useStore((s) => s.addApron);
  const [typed, setTyped] = useState<{ top?: number; width?: number; thickness?: number; dowels?: number; diameter?: number;
    legDepth?: number; apronDepth?: number; tenon?: number; offset?: number; tenonLength?: number; setBack?: number;
    topShoulder?: number; bottomShoulder?: number }>({});
  const [haunched, setHaunched] = useState(false);
  // fu 755: Through (each tenon flush with its leg's far face; Tenon length is then derived, so its field is hidden) and Wedged.
  const [through, setThrough] = useState(false);
  const [wedged, setWedged] = useState(false);
  // The Loose tenon joint's three picks (apron loose tenon spec §5.4); everything else of the loose planner is Auto.
  const [picks, setPicks] = useState<LoosePicks>({ domino: null, material: null, ends: null });
  const materials = useStore((s) => s.doc.materials);
  // A picked material that has left the catalog resets to Same as the part, in this section's own render (final review I1).
  if (prunedPick(picks.material, { materials })) setPicks((p) => ({ ...p, material: null }));
  const [joint, setJoint] = useState<keyof typeof APRON_JOINTS>('dowels');
  const [error, setError] = useDocBound<string | null>(null);
  const [refused, setRefused] = useState<Record<string, boolean>>({});
  const [a, b] = legIds;
  const width = typed.width ?? apronWidth(units);
  const thickness = typed.thickness ?? apronThickness(units);
  const dowels = typed.dowels ?? APRON_DOWELS;
  const diameter = typed.diameter ?? apronDowel(units);
  const depthInApron = typed.apronDepth ?? apronDepth(units);
  const signature = useStore((s) => pairSignature(worldParts(s.doc), a, b));
  const fallbackTop = useMemo(() => defaultTop(useStore.getState().doc, [a, b]), [signature, units, a, b]);
  const top = typed.top ?? fallbackTop;
  // fu 676: absent until typed, so Add's options are byte for byte as before; fu 708: the shoulders likewise.
  const setBack = typed.setBack ?? 0;
  const back = setBack > 0 ? { setBack } : {};
  // fu 1009: the defaults judge the apron Add plans, so a typed set-back reaches them too.
  const fallbackLeg = useMemo(
    () => defaultLegDepth(useStore.getState().doc, [a, b], { top, width, thickness, dowels, diameter, ...back }),
    [signature, units, a, b, top, width, thickness, dowels, diameter, setBack]);
  const legDepth = typed.legDepth ?? fallbackLeg;
  const tenon = typed.tenon ?? defaultTenon(thickness, units);
  const topShoulder = typed.topShoulder ?? apronTopShoulder(units);
  const bottomShoulder = typed.bottomShoulder ?? apronBottomShoulder(units);
  const shoulders = typed.topShoulder !== undefined || typed.bottomShoulder !== undefined ? { shoulders: { top: topShoulder, bottom: bottomShoulder } } : {};
  // 0 when a linked mate's apron would need the shared mortise the other way (AT-SD10), memoised as the length.
  const fallbackOffset = useMemo(
    () => (joint === 'tenons'
      ? defaultTenonOffset(useStore.getState().doc, [a, b], { joint: 'tenons', top, width, thickness, tenon, ...shoulders, ...back })
      : apronTenonOffset(units)),
    [joint, signature, units, a, b, top, width, thickness, tenon, topShoulder, bottomShoulder, setBack]);
  const offset = typed.offset ?? fallbackOffset;
  const fallbackLength = useMemo(
    () => (joint === 'tenons'
      ? defaultTenonLength(useStore.getState().doc, [a, b], { joint: 'tenons', top, width, thickness, tenon, offset, ...shoulders, ...back })
      : 0),
    [joint, signature, units, a, b, top, width, thickness, tenon, offset, topShoulder, bottomShoulder, setBack]);
  const tenonLength = typed.tenonLength ?? fallbackLength;
  const commit = (k: keyof typeof typed) => (v: number) => { setTyped((t) => ({ ...t, [k]: v })); setError(null); };
  const flag = (k: string) => (r: boolean) => setRefused((f) => (f[k] === r ? f : { ...f, [k]: r }));
  // The offset is judged against the CURRENT tenon and thickness, not only when it is committed (a later Tenon or
  // Thickness edit can leave it without an outside shoulder).
  const offsetBad = joint === 'tenons' && !(offset < (thickness - tenon) / 2 - 1e-9);
  const add = () => {
    const before = useStore.getState().doc;
    const o = joint === 'tenons'
      ? { joint: 'tenons' as const, top, width, thickness, tenon, tenonLength, offset, ...(haunched ? { haunched: true as const } : {}),
        ...(through ? { through: true as const, ...(wedged ? { wedged: true as const } : {}) } : {}), ...back, ...shoulders }
      : joint === 'loose' ? { joint: 'loose' as const, top, width, thickness, domino: picks.domino, material: picks.material, ends: picks.ends ?? null, ...back }
        : { top, width, thickness, dowels, diameter, legDepth, apronDepth: depthInApron, ...back };
    const plan = apronPlan(before, [a, b], o);
    const r = addApron([a, b], o);
    setError(r);
    const after = useStore.getState();
    if (r === null && typeof plan !== 'string' && after.doc !== before) {
      const apron = after.selectedIds[0]!;
      // fu 704: an overlap with another part is noted after the add, never refused (the design check decides it).
      onAdded({ apron, doc: after.doc, notes: [...plan.notes, ...apronOverlapNotes(after.doc, apron)] });
    }
  };
  const dim = (key: 'top' | 'width' | 'thickness' | 'legDepth' | 'apronDepth' | 'tenon' | 'tenonLength', value: number) => (
    <DimensionField label={APRON_FIELDS[key]} value={value} units={units} commitUnchanged
      onCommit={commit(key)} onErrorChange={flag(key)} />
  );
  // fu 676, fu 708: at least 0 (a zero set-back is centred; a zero shoulder is flush).
  const atLeast0 = (key: 'setBack' | 'topShoulder' | 'bottomShoulder', value: number) => (
    <DimensionField label={APRON_FIELDS[key]} value={value} units={units} commitUnchanged min={0}
      onCommit={commit(key)} onErrorChange={flag(key)} />
  );
  return (
    <>
      <h3>{APRON_HEADING}</h3>
      <div className="field-grid field-grid-3">
        <div className="field">
          <label htmlFor="apron-joint">{APRON_FIELDS.joint}</label>
          <select id="apron-joint" className="input" aria-label="Apron joint" value={joint}
            onChange={(e) => { setJoint(e.target.value as keyof typeof APRON_JOINTS); setError(null);
              // Only the fields that unmount lose their refusal; Top, Width, Thickness and Set back stay mounted.
              setRefused((f) => ({ ...(f.top ? { top: true } : {}), ...(f.width ? { width: true } : {}),
                ...(f.thickness ? { thickness: true } : {}), ...(f.setBack ? { setBack: true } : {}) })); }}>
            {(Object.keys(APRON_JOINTS) as (keyof typeof APRON_JOINTS)[]).map((k) => (
              <option key={k} value={k}>{APRON_JOINTS[k]}</option>))}
          </select>
        </div>
        {dim('top', top)}
        {dim('width', width)}
        {dim('thickness', thickness)}
        {atLeast0('setBack', setBack)}
        {joint === 'dowels' ? (
          <>
            <CountField label={APRON_FIELDS.dowels} value={dowels} max={8} invalid="Enter a whole number, 1 to 8"
              onCommit={(n) => { commit('dowels')(n); }} onErrorChange={flag('dowels')} />
            <DimensionField label={APRON_FIELDS.diameter} value={diameter} units={units} commitUnchanged
              format={(v) => holeLengthText(v, units, 'diameter')} onCommit={commit('diameter')} onErrorChange={flag('diameter')} />
            {dim('legDepth', legDepth)}
            {dim('apronDepth', depthInApron)}
          </>
        ) : joint === 'loose' ? (
          <LooseTenonPicks value={picks} onChange={(next) => { setPicks(next); setError(null); }} />
        ) : (
          <>
            {dim('tenon', tenon)}
            <DimensionField label={APRON_FIELDS.offset} value={offset} units={units} commitUnchanged min={0}
              onCommit={(v) => {
                if (v >= (thickness - tenon) / 2 - 1e-9) return APRON_TENON_OFFSET_RANGE;
                commit('offset')(v);
              }} onErrorChange={flag('offset')} />
            {!through && dim('tenonLength', tenonLength)}
            {atLeast0('topShoulder', topShoulder)}
            {atLeast0('bottomShoulder', bottomShoulder)}
            <label className="checkbox">
              <input type="checkbox" checked={haunched} onChange={(e) => { setHaunched(e.target.checked); setError(null); }} />
              {APRON_FIELDS.haunched}
            </label>
            <label className="checkbox">
              <input type="checkbox" checked={through} onChange={(e) => { setThrough(e.target.checked);
                // The hidden Tenon length field's refusal goes with it, as a joint switch drops an unmounted field's.
                if (e.target.checked) setRefused(({ tenonLength: _t, ...f }) => f);
                setError(null); }} />
              {APRON_FIELDS.through}
            </label>
            {through && (
              <label className="checkbox">
                <input type="checkbox" checked={wedged} onChange={(e) => { setWedged(e.target.checked); setError(null); }} />
                {APRON_FIELDS.wedged}
              </label>
            )}
          </>
        )}
      </div>
      <button className="add-cut" disabled={offsetBad || Object.values(refused).some(Boolean)} onClick={add}>{ADD_APRON}</button>
      {offsetBad && <p className="field-error" role="alert">{APRON_TENON_OFFSET_RANGE}</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}

/**
 * The apron's readout (aprons spec §4), in the single-part panel: shown only when `apronOf` finds the part an apron. The
 * readout when seated, else the stale sentence and Fit the apron again, whose refusal is the store's (`fitApron`). Derived in a
 * memo over the document, never a selector returning an object (inv 43).
 */
export function ApronReadout({ board, notes }: { board: Board; notes: readonly string[] }) {
  const doc = useStore((s) => s.doc);
  const fitApron = useStore((s) => s.fitApron);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [doc, board]);
  // fu 719: Fit shortened the tenons; bound to the document it made, so an undo or any edit retires it.
  const [shortened, setShortened] = useDocBound<string | null>(null);
  const fit = () => {
    const r = fitApron(board.id);
    if (r !== null && typeof r === 'object') setShortened(apronTenonsShortened(r.shortened, doc.units));
    else setError(r);
  };
  const found = useMemo(() => {
    const f = apronOf(worldParts(doc), board, doc.bandTypes, doc);
    if (!f) return null;
    const names = displayNames(doc);
    const [a, b] = f.legs.map((l) => names.get(l.id) ?? l.name) as [string, string];
    return { seated: f.seated,
      text: f.seated ? apronReadout(a, b, f, doc.units) : apronStale(a, b) };
  }, [doc, board]);
  if (!found) return null;
  return (
    <>
      <h3>{APRON_HEADING}</h3>
      <p className="field-note" role={found.seated ? undefined : 'status'}>{found.text}</p>
      {notes.map((n) => <p key={n} className="link-note">{n}</p>)}
      {!found.seated && <button className="add-cut" onClick={fit}>{FIT_APRON}</button>}
      {shortened && <p className="field-note" role="status">{shortened}</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}
