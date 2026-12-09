import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { guideCoordinate, itemExtents, targetCoordinate, type AlignTarget, type Axis, type Edge } from '../document/align';
import {
  ALIGN_HEADING, ALIGN_TO, AXIS_WORDS, EQUAL_CENTRES, GAP, LOWEST_STAYS, MOVES_ALL, PITCH, SPACE_AT, SPACE_EVENLY, SPACING, SPACING_KIND,
  TO_FIRST, TO_FLOOR, TO_VALUE, VALUE_LABEL, alignLabel, alongWord, anchorNote, guideTargetText, pitchLabel, spaceAtLabel, spaceLabel,
} from '../document/alignText';
import { visibleGuides } from '../store/visibility';
import { DimensionField } from './DimensionField';

const AXES: Axis[] = [0, 1, 2];
const EDGES: Edge[] = ['min', 'centre', 'max'];

/**
 * The multi-selection panel's Align section (align spec §6): align to the item selected first, and space evenly with three or
 * more. Every string is `alignText.ts`'. The caller wraps it in `EditLock` (disabled while exploded, inv 47). A refusal is local
 * state, cleared when the selection or the document changes.
 */
export function AlignSection() {
  const doc = useStore((s) => s.doc);
  const selectedIds = useStore((s) => s.selectedIds);
  const alignItems = useStore((s) => s.alignItems);
  const distributeItems = useStore((s) => s.distributeItems);
  const pitchItems = useStore((s) => s.pitchItems);
  const spaceItems = useStore((s) => s.spaceItems);
  // A typed spacing (fu 536): its kind and its value in inches (0, a butt joint, is exact in either units).
  const [mode, setMode] = useState<'gap' | 'pitch'>('gap');
  const [spacing, setSpacing] = useState(0);
  const hiddenGuideIds = useStore((s) => s.hiddenGuideIds);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => setRefused(null), [doc, selectedIds]);
  // The target (fu 534): 'first', 'floor', 'value' or `g:<id>`; the typed value in inches.
  const [choice, setChoice] = useState('first');
  const [value, setValue] = useState(0);
  // The guides that can be a target: visible (inv 43), with a coordinate on at least one axis (an oblique line has none).
  const guides = useMemo(() => visibleGuides(doc.guides, hiddenGuideIds).filter((g) => AXES.some((a) => guideCoordinate(g, a) !== null)),
    [doc.guides, hiddenGuideIds]);
  // A guide that is gone or hidden is no longer a choice: back to the item selected first.
  const live = choice.startsWith('g:') && !guides.some((g) => `g:${g.id}` === choice) ? 'first' : choice;
  const to: AlignTarget = live === 'floor' ? { kind: 'floor' } : live === 'value' ? { kind: 'value', at: value }
    : live.startsWith('g:') ? { kind: 'guide', id: live.slice(2) } : { kind: 'first' };
  // The anchor's name, in a memo (inv 43: a selector never returns an array built from the document).
  const anchor = useMemo(() => (selectedIds.length > 0 ? itemExtents(doc, [selectedIds[0]!])[0]?.name ?? null : null), [doc, selectedIds]);
  if (selectedIds.length < 2 || anchor === null) return null;

  return (
    <div className="align-section">
      <div className="align-head">
        <h3>{ALIGN_HEADING}</h3>
        <select aria-label={ALIGN_TO} value={live} onChange={(e) => setChoice(e.target.value)}>
          <option value="first">{TO_FIRST}</option>
          <option value="floor">{TO_FLOOR}</option>
          <option value="value">{TO_VALUE}</option>
          {guides.map((g) => <option key={g.id} value={`g:${g.id}`}>{guideTargetText(g, doc.units)}</option>)}
        </select>
      </div>
      <span className="align-anchor">{to.kind === 'first' ? anchorNote(anchor) : MOVES_ALL}</span>
      {to.kind === 'value' && (
        <DimensionField label={VALUE_LABEL} value={value} units={doc.units} allowNegative onCommit={(v) => setValue(v)} />
      )}
      <div className="align-grid">
        {AXES.map((axis) => (
          <div className="align-row" key={axis}>
            <span className="align-axis">{AXIS_WORDS[axis].letter}</span>
            {EDGES.map((edge) => (
              <button key={edge} aria-label={alignLabel(axis, edge)} onClick={() => setRefused(alignItems(axis, edge, to))}
                disabled={to.kind !== 'first' && targetCoordinate(to, axis, guides) === null}>
                {AXIS_WORDS[axis][edge]}
              </button>
            ))}
          </div>
        ))}
        {selectedIds.length >= 3 && (
          <div className="align-row">
            <span className="align-axis">{SPACE_EVENLY}</span>
            {AXES.map((axis) => (
              <button key={axis} aria-label={spaceLabel(axis)} onClick={() => setRefused(distributeItems(axis))}>
                {alongWord(axis)}
              </button>
            ))}
          </div>
        )}
        {selectedIds.length >= 3 && (
          <div className="align-row">
            <span className="align-axis">{EQUAL_CENTRES}</span>
            {AXES.map((axis) => (
              <button key={axis} aria-label={pitchLabel(axis)} onClick={() => setRefused(pitchItems(axis))}>
                {alongWord(axis)}
              </button>
            ))}
          </div>
        )}
        <div className="align-row">
          <span className="align-axis">{SPACE_AT}</span>
          {AXES.map((axis) => (
            <button key={axis} aria-label={spaceAtLabel(axis, mode)} onClick={() => setRefused(spaceItems(axis, mode, spacing))}
              disabled={mode === 'pitch' && !(spacing > 0)}>
              {alongWord(axis)}
            </button>
          ))}
        </div>
      </div>
      <div className="align-spacing">
        <select aria-label={SPACING_KIND} value={mode} onChange={(e) => setMode(e.target.value as 'gap' | 'pitch')}>
          <option value="gap">{GAP}</option>
          <option value="pitch">{PITCH}</option>
        </select>
        <DimensionField label={SPACING} value={spacing} units={doc.units} min={0} onCommit={(v) => setSpacing(v)} />
        <span className="align-anchor">{LOWEST_STAYS}</span>
      </div>
      {refused && <p className="field-error" role="status">{refused}</p>}
    </div>
  );
}
