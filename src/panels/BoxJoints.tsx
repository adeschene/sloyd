import { useMemo, useState } from 'react';
import { NO_NOTES, useDocBound } from './docBound';
import { useStore } from '../store/store';
import { worldParts } from '../document/document';
import { displayNames } from '../document/tree';
import type { Board } from '../document/document';
import { boxOverlapNotes } from '../document/jointOverlap';
import { sharedOutsideSelection } from '../document/biscuits';
import { boxJointMisfits, boxJointOrphans, defaultFingerWidth, boxJointPlan, fingerSets } from '../document/boxJoints';
import { BOX_BUTTON, BOX_FIELD_WIDTH, BOX_HEADING, BOX_SWAP, boxJointMisfitNote, boxJointOrphanNote } from '../document/boxJointText';
import { DimensionField } from './DimensionField';
import { boxPinPlan, defaultPinDiameter } from '../document/boxPins';
import { BOX_PIN_BUTTON, BOX_PIN_FIELD } from '../document/boxPinText';

/**
 * The Box joints section (box-joints spec §4), in the multi-selection panel when two or more parts are selected (the
 * caller decides; inside its `EditLock`, inv 47). Finger width defaults through `defaultFingerWidth` of the thinnest
 * selected part until one is typed; the button is disabled only while the field shows a parse error. The refusal is the
 * store's (`boxJointCorners`, over the ONE planner), shown verbatim as the section's alert. On success the notes are the
 * planner's own: `boxJointPlan` over the SAME document object the store then reads, in the same tick, so they cannot
 * disagree with what the store wrote (as `StretcherSection`). They are held here, not in the store (plan Spec
 * difference 2); any field change clears them and the alert, and the caller's remount on a selection change does too.
 */
export function BoxJointsSection({ ids }: { ids: string[] }) {
  const units = useStore((s) => s.doc.units);
  // A primitive (inv 43): the thinnest selected part's thickness.
  const thinnest = useStore((s) => Math.min(...worldParts(s.doc).filter((b) => ids.includes(b.id)).map((b) => b.thickness)));
  const boxJointCorners = useStore((s) => s.boxJointCorners);
  const [typed, setTyped] = useState<number | null>(null);
  const [swap, setSwap] = useState(false);
  const [error, setError] = useDocBound<string | null>(null);
  const [notes, setNotes] = useDocBound<readonly string[]>(NO_NOTES);
  const [refused, setRefused] = useState(false);
  const width = typed ?? defaultFingerWidth(thinnest, units);
  const clear = () => { setError(null); setNotes([]); };
  const run = () => {
    const before = useStore.getState().doc;
    const plan = boxJointPlan(before, ids, { width, swap });
    const r = boxJointCorners(ids, width, swap);
    setError(r);
    setNotes(r === null && typeof plan !== 'string' && useStore.getState().doc !== before ? plan.notes : []);
  };
  return (
    <>
      <h3>{BOX_HEADING}</h3>
      <div className="field-grid">
        <DimensionField label={BOX_FIELD_WIDTH} value={width} units={units}
          onCommit={(v) => { setTyped(v); clear(); }} onErrorChange={setRefused} />
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={swap} onChange={(e) => { setSwap(e.target.checked); clear(); }} />
        {BOX_SWAP}
      </label>
      <button className="add-cut" disabled={refused} onClick={run}>{BOX_BUTTON}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
      {notes.map((n, i) => <p key={i} className="link-note">{n}</p>)}
      <BoxPinsRow ids={ids} thinnest={thinnest} />
    </>
  );
}

/**
 * Pin the corners (fu 490, pinned box joints spec D7), under Box joint the corners: Pin diameter defaults through
 * `defaultPinDiameter` of the thinnest selected part until one is typed; the refusal is the store's (`pinBoxCorners`, over the
 * ONE planner), shown verbatim; on success the planner's own notes, as the section above (same document object, same tick).
 */
function BoxPinsRow({ ids, thinnest }: { ids: string[]; thinnest: number }) {
  const units = useStore((s) => s.doc.units);
  const pinBoxCorners = useStore((s) => s.pinBoxCorners);
  const [typed, setTyped] = useState<number | null>(null);
  const [error, setError] = useDocBound<string | null>(null);
  const [notes, setNotes] = useDocBound<readonly string[]>(NO_NOTES);
  const [refused, setRefused] = useState(false);
  const diameter = typed ?? defaultPinDiameter(thinnest, units);
  const run = () => {
    const before = useStore.getState().doc;
    const plan = boxPinPlan(before, ids, diameter);
    const r = pinBoxCorners(ids, diameter);
    setError(r);
    setNotes(r === null && typeof plan !== 'string' && useStore.getState().doc !== before ? plan.notes : []);
  };
  return (
    <>
      <div className="field-grid">
        <DimensionField label={BOX_PIN_FIELD} value={diameter} units={units}
          onCommit={(v) => { setTyped(v); setError(null); setNotes([]); }} onErrorChange={setRefused} />
      </div>
      <button className="add-cut" disabled={refused} onClick={run}>{BOX_PIN_BUTTON}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
      {notes.map((n, i) => <p key={i} className="link-note">{n}</p>)}
    </>
  );
}

/**
 * The box-joint kept-overlap notes (joints on featured parts spec §4.2, §6), in the single-part Cuts section above its list:
 * box joints have no single-part section, and a finger set IS cuts. A note per feature a later edit brought into a fingered
 * end (`boxOverlapNotes`); nothing when clear.
 */
export function BoxJointOverlapNotes({ board }: { board: Board }) {
  const bandTypes = useStore((s) => s.doc.bandTypes);
  // Computed here, never in a selector (a fresh array from a selector loops React, inv 55).
  const lines = useMemo(() => boxOverlapNotes(board, bandTypes), [board, bandTypes]);
  return <>{lines.map((line, i) => <p key={i} className="field-note" role="status">{line}</p>)}</>;
}

/**
 * The box-joint misfit notes (fu 980), in the single-part Cuts section beside the kept-overlap notes (box joints have no
 * single-part section; a finger set IS cuts, so each note names its end). A note per finger set of THIS world part whose depth
 * no longer matches its partner's thickness (`boxJointMisfits`, the ONE decider, over the WORLD parts); nothing when they all
 * fit, and nothing computed for a part with no finger set. After them, a note per finger set nothing meets (fu 979,
 * `boxJointOrphans`), naming its end.
 */
export function BoxJointMisfitNotes({ board }: { board: Board }) {
  const units = useStore((s) => s.doc.units);
  // The decider reads the WORLD parts, so the whole document; computed here, never in a selector (inv 43, inv 55).
  const doc = useStore((s) => s.doc);
  const misfits = useMemo(
    () => (fingerSets(board).length === 0 ? [] : boxJointMisfits(worldParts(doc)).filter((m) => m.part === board.id)),
    [doc, board],
  );
  // A finger set nothing meets (fu 979); whether deleting its notches would reach other parts, only when there is one.
  const orphans = useMemo(() => {
    const list = fingerSets(board).length === 0 ? [] : boxJointOrphans(worldParts(doc), board.id);
    return { list, shared: list.length > 0 && sharedOutsideSelection(doc, [board.id], [board.id]) !== null };
  }, [doc, board]);
  const names = useMemo(() => displayNames(doc), [doc]);
  return <>{misfits.map((m) => (
    <p key={`${m.dim}-${m.end}`} className="field-note" role="status">{boxJointMisfitNote(m, names.get(m.partner) ?? m.partner, units)}</p>
  ))}{orphans.list.map((o) => (
    <p key={`orphan-${o.dim}-${o.end}`} className="field-note" role="status">{boxJointOrphanNote(o, orphans.shared)}</p>
  ))}</>;
}
