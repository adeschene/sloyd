import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useStore } from '../store/store';
import {
  archCurve, archFields, curveKindChoice, bowFields, cornerFields, curveFaults, defaultArch,
  defaultNotch, deriveCurveKind, uvDims,
} from '../document/document';
import type { Board, CurveCut, CurveKindChoice, CutFrom, Dimension } from '../document/document';
import { curveFaultText, curveLine } from '../document/curveText';
import { FREE_OFFSETS_MAX, defaultFree, defaultCutout, defaultHandhold, defaultPocket, defaultRecess, cutoutCurve, cutoutFields, cutoutFits, freeCurve, freeFields, handholdCurve, handholdFields, mirrorCurveCut, tracedCurve, tracedTwin, type CutoutFields, type FreeFields, type HandholdFields } from '../document/curves';
import { bowOnRun, bowPlace, cornerOnRun, curveAsOnRun, defaultBowOnRun, defaultCornerOnRun, defaultCornersOnRun } from '../document/curvePlace';
import { clearPlacement, jointDims } from '../document/jointOverlap';
import { edgeName, endWord, faceOptionText } from '../document/holeText';
import { formatLength } from '../units/length';
import { DimensionField } from './DimensionField';
import { Popover } from './Popover';
import { bandCurveRefusal, holeRefusal, mortiseRefusal, profileFaultsBefore, profileRefusal, refusalFor, optionReason, traceRefusal } from './curveRefusal';
import type { Control, Draft } from './curveRefusal';
import { cap } from '../document/textCase';

const DIMS: Dimension[] = ['length', 'width', 'thickness'];

/** The in-face dimension of `through` that is not `d`. */
const otherDim = (through: Dimension, d: Dimension): Dimension => uvDims(through).find((x) => x !== d)!;

/** The Kind select's options (fu 367); "Rounded corners" is four curves, a menu item only. */
const KIND_OPTIONS: { value: CurveKindChoice; label: string }[] = [
  { value: 'arch', label: 'Arch' }, { value: 'notch', label: 'Half-round notch' }, { value: 'bow', label: 'Bow' }, { value: 'corner', label: 'Rounded corner' },
  { value: 'free', label: 'Free curve' },
];

/** A Through change keeps `along` unless it is the new through, which takes the old through's place. */
const reseat = (along: Dimension, from: Dimension, to: Dimension): Dimension => (along === to ? from : along);

/** fu 364 (free curves spec F3): an offsets edit's own refusal, before any fault — each station strictly inside the span and
 *  past the one before (the stored form's reader, `freeFields`, takes nothing else), each depth more than zero. */
function freeOffsetsRefusal(fr: FreeFields): string | null {
  let last = fr.start;
  for (const o of fr.offsets) {
    if (!(o.depth > 0)) return 'An offset needs some depth — set it more than zero.';
    if (!(o.at > last)) return o.at <= fr.start ? 'An offset must be past the Start — move it along first.' : 'Offsets go in order along the curve — move it past the one before.';
    last = o.at;
  }
  return last < fr.start + fr.span ? null : 'An offset must be short of the curve\'s end — move it back first.';
}
/** Start moves the whole curve (its offsets with it); Span stretches the stations from the Start, depths kept (F3). */
const freeStart = (fr: FreeFields, start: number): FreeFields => ({ ...fr, start, offsets: fr.offsets.map((o) => ({ ...o, at: o.at + start - fr.start })) });
const freeSpan = (fr: FreeFields, span: number): FreeFields => ({ ...fr, span, offsets: fr.offsets.map((o) => ({ ...o, at: fr.start + ((o.at - fr.start) * span) / fr.span })) });
/** A new offset in the widest gap (the span's ends count as depth 0), at its middle, its depth the mean of its neighbours'. */
function withOffset(fr: FreeFields): FreeFields {
  const pts = [{ at: fr.start, depth: 0 }, ...fr.offsets, { at: fr.start + fr.span, depth: 0 }];
  let k = 0;
  for (let i = 1; i + 1 < pts.length; i += 1) if (pts[i + 1]!.at - pts[i]!.at > pts[k + 1]!.at - pts[k]!.at) k = i;
  const a = pts[k]!, b = pts[k + 1]!;
  const depth = a.depth > 0 && b.depth > 0 ? (a.depth + b.depth) / 2 : Math.max(a.depth, b.depth) / 2;
  const offsets = [...fr.offsets];
  offsets.splice(k, 0, { at: (a.at + b.at) / 2, depth });
  return { ...fr, offsets };
}

function CurveRowView({ board, curve }: { board: Board; curve: CurveCut }) {
  const units = useStore((s) => s.doc.units);
  const updateCurve = useStore((s) => s.updateCurve);
  const removeCurve = useStore((s) => s.removeCurve);
  const addCurves = useStore((s) => s.addCurves);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const [error, setError] = useState<string | null>(null);
  const f = (n: number) => formatLength(n, units);
  const line = curveLine(board, curve, units);
  const stored = curveFaults(board, curve);
  /** The refusal for `next` (nothing stored), or null: the curve's own (`refusalFor`), then a fault it would ADD to a profile
   *  on this part (profile runs b1, Review Focus 2: a corner shrunk under a roundover's reach). */
  const refuse = (next: Draft, control: Control | null): string | null => {
    const after: Board = { ...board, curves: board.curves.map((c) => (c.id === curve.id ? { ...next, id: curve.id } : c)) };
    return refusalFor(board, curve, next, control) ?? profileRefusal(board, after) ?? bandCurveRefusal(board, after, bandTypes) ?? mortiseRefusal(board, after, bandTypes);
  };
  /** Tries the edit: the refusal text when it is refused (nothing stored), else null. */
  const attempt = (next: Draft, control: Control | null): string | null => {
    const refused = refuse(next, control);
    if (refused) return refused;
    setError(null);
    return updateCurve(board.id, curve.id, next); // the store's joint refusal (spec §4.2), or null
  };
  // Holes chunk 1 R7: a typed field owns its refusal (DimensionField shows the returned text as ITS error, keeps the
  // text and focus). A select shows its refusal on the row (it stays on the stored value).
  const field = (next: Draft, control: Control): string | undefined => attempt(next, control) ?? undefined;
  const set = (next: Draft) => { const r = attempt(next, null); if (r) setError(r); };

  const arch = archFields(curve);
  const bow = arch ? null : bowFields(curve, board);
  const corner = arch || bow ? null : cornerFields(curve);
  const free = arch || bow || corner ? null : freeFields(curve);
  const hold = arch || bow || corner || free ? null : handholdFields(curve);
  const cut = arch || bow || corner || free || hold ? null : cutoutFields(curve);
  /** fu 1146 (b) (handholds spec H4): a handhold edit's own refusal first (longer than wide; the field itself refuses a width
   *  of zero), then the curve's. */
  const holdField = (next: HandholdFields, control: Control, recess: CurveCut['recess'] | null = curve.recess ?? null): string | undefined =>
    (!(next.length > next.width) ? 'A handhold is longer than it is wide — make the Slot length more than the Slot width first.' : null)
    // fu 365 (recesses spec R9): every edit keeps the recess (or the Cut select's new one); absent, it runs through.
    ?? field({ ...handholdCurve(next), ...(recess ? { recess } : {}) }, control);
  /** fu 1150 (c) (cut-outs spec C5): a cut-out edit's own refusal first (corners that meet), then the curve's; the recess kept as
   *  the handhold's. `cutoutFits` is the reader's own bound, so nothing accepted here is dropped on load. */
  const cutField = (next: CutoutFields, control: Control, recess: CurveCut['recess'] | null = curve.recess ?? null): string | undefined =>
    (!cutoutFits(next) ? (control === 'Corner radius'
      ? `The corners meet — make the Corner radius less than half the Opening ${next.width <= next.length ? 'width' : 'length'} first.`
      : 'The corners meet — reduce the Corner radius first.') : null)
    ?? field({ ...cutoutCurve(next), ...(recess ? { recess } : {}) }, control);
  /** An offsets edit: its own refusal first (F3), then the curve's. */
  const freeField = (next: FreeFields, control: Control): string | undefined => freeOffsetsRefusal(next) ?? field(freeCurve(next), control);
  const kind = deriveCurveKind(curve, board);
  // fu 367: a kind change keeps the curve's placement and id and takes the new kind's preset sizes (`curveAs`). An option
  // whose result would be refused is disabled and its label says why (presets minors 2: the refusal's own words, up to its
  // dash); the change still goes through `set`, so a stale list refuses in the row's own words and the select stays on the
  // stored kind. Presets minors 1: the options are judged only while the select has FOCUS — never on a plain render, which
  // every edit frame (a resize drag included) is — and re-judged when the curve or part changes under the focused select.
  const choice = curveKindChoice(curve, board);
  // A Rounded corner is a corner row only through the thickness; through the length or width it is a Roundover (Profiles).
  const kindOptions = KIND_OPTIONS.filter((o) => o.value !== 'corner' || curve.through === 'thickness');
  const [kindFocused, setKindFocused] = useState(false);
  // fu 1154 (d) (square corners spec S4): the corner radius a cut-out had when the Ends select left Rounded corners, so coming
  // back takes it again. The row's memory, never the document's.
  const lastRadius = useRef<number | null>(null);
  const [judged, setJudged] = useState<{ curve: CurveCut; board: Board; reasons: Partial<Record<CurveKindChoice, string>> } | null>(null);
  useEffect(() => {
    if (!kindFocused || !choice || (judged && judged.curve === curve && judged.board === board)) return;
    const reasons: Partial<Record<CurveKindChoice, string>> = {};
    for (const o of kindOptions) {
      if (o.value === choice) continue;
      const next = curveAsOnRun(o.value, curve, board);
      const refused = next ? refuse(next, null) : 'No room for it on this part';
      if (refused) reasons[o.value] = optionReason(refused);
    }
    setJudged({ curve, board, reasons });
  }, [kindFocused, choice, curve, board, judged]);
  const reasons = kindFocused && judged && judged.curve === curve && judged.board === board ? judged.reasons : {};
  const kindSelect = choice && (
    <div className="field">
      <label htmlFor={`curve-kind-${curve.id}`}>Kind</label>
      <select id={`curve-kind-${curve.id}`} className="input" value={choice}
        onFocus={() => setKindFocused(true)} onBlur={() => { setKindFocused(false); setJudged(null); }}
        onChange={(e) => {
          const next = curveAsOnRun(e.target.value as CurveKindChoice, curve, board);
          if (next) set(next);
        }}>
        {kindOptions.map((o) => {
          const why = reasons[o.value];
          return <option key={o.value} value={o.value} disabled={why !== undefined}>{why ? `${o.label} — ${why}` : o.label}</option>;
        })}
      </select>
    </div>
  );
  // fu 366 (compound curves spec C1, C5): an Arch, notch or Free curve traces onto the next face (a cabriole's second face);
  // once the part holds that twin exactly, the row says so instead.
  // A trace that would fault on this part (a thin apron's) is withheld, not offered and refused (the Add presets' rule); judged
  // once per stored part and curve. Its other refusals (holes, profiles, bands, mortises, the store's) stay on the click.
  const shaped = arch ?? free;
  const { trace, twin, fits } = useMemo(() => {
    const t = tracedCurve(curve);
    return { trace: t, twin: t ? tracedTwin(board, curve) : undefined, fits: !!t && curveFaults(board, t).length === 0 };
  }, [board, curve]);
  const twinFields = twin ? archFields(twin) ?? freeFields(twin) : null;
  const traceEdge = edgeName({ dim: curve.through, side: twinFields?.side ?? shaped?.side ?? 'min' });
  const label = arch ? (arch.rise === arch.span / 2 ? 'Half-round notch' : 'Arch') : bow ? 'Bow' : corner ? 'Rounded corner' : free ? 'Free curve' : hold ? (curve.recess ? 'Recess' : 'Handhold') : cut ? (curve.recess ? 'Pocket' : 'Cut-out') : 'Curve cut';

  const throughSelect = (onThrough: (to: Dimension) => void) => (
    <div className="field">
      <label htmlFor={`curve-through-${curve.id}`}>Through</label>
      <select id={`curve-through-${curve.id}`} className="input" value={curve.through} onChange={(e) => onThrough(e.target.value as Dimension)}>
        {DIMS.map((d) => <option key={d} value={d}>{cap(d)}</option>)}
      </select>
    </div>
  );
  const sideSelect = (edge: Dimension, value: CutFrom, onSide: (side: CutFrom) => void) => (
    <div className="field">
      <label htmlFor={`curve-side-${curve.id}`}>Side</label>
      <select id={`curve-side-${curve.id}`} className="input" value={value} onChange={(e) => onSide(e.target.value as CutFrom)}>
        {(['min', 'max'] as const).map((s) => <option key={s} value={s}>{`${cap(edge)} ${s} ${endWord(edge)}`}</option>)}
      </select>
    </div>
  );

  let fields: ReactNode = null;
  let note: string | null = null;
  if (arch) {
    const edge = otherDim(curve.through, arch.along);
    fields = (
      <div className="field-grid field-grid-2">
        {kindSelect}
        {throughSelect((to) => set(archCurve({ ...arch, through: to, along: reseat(arch.along, curve.through, to) })))}
        {sideSelect(edge, arch.side, (side) => set(archCurve({ ...arch, side })))}
        <div className="field">
          <label htmlFor={`curve-from-${curve.id}`}>From</label>
          <select id={`curve-from-${curve.id}`} className="input" value={arch.from} onChange={(e) => set(archCurve({ ...arch, from: e.target.value as CutFrom }))}>
            {(['min', 'max'] as const).map((s) => <option key={s} value={s}>{`${cap(arch.along)} ${s} ${endWord(arch.along)}`}</option>)}
          </select>
        </div>
        <DimensionField label="Start" value={arch.start} min={0} units={units} onCommit={(start) => field(archCurve({ ...arch, start }), 'Start')} />
        <DimensionField label="Span" value={arch.span} units={units} onCommit={(span) => field(archCurve({ ...arch, span }), 'Span')} />
        {/* An arc past a half circle is refused in refusalFor's own words, not the field's "Must be at most". */}
        <DimensionField label="Rise" value={arch.rise} units={units} onCommit={(rise) => field(archCurve({ ...arch, rise }), 'Rise')} />
      </div>
    );
  } else if (bow) {
    // Every Bow edit writes it over the run (fu 417; the whole edge on a part with no shoulder: P2). A resize never stretches
    // it; an edit refits it. A literal Bow keeps its place; its place is judged on the stored fields, not the edited ones.
    const refit = (b: typeof bow) => bowOnRun(b, board, bow);
    const edge = otherDim(curve.through, bow.along);
    // The bench line's own test (curveText.ts: `bowPlace`), so the note and the line agree (fu 417, D5).
    const place = bowPlace(bow, board);
    if (place === 'short') note = `Spans ${f(bow.span)} of this ${f(board[bow.along])} ${bow.along} — change the Rise to refit it.`;
    else if (place === 'shoulders') note = 'Runs between the shoulders.';
    else if (place === 'across') note = 'Runs past the shoulders — change the Rise to refit it between them.';
    else if (place === 'literal') note = `Starts ${f(bow.start ?? 0)} from the ${bow.along} ${bow.from ?? 'min'} ${endWord(bow.along)} — not on a shoulder; edits keep its place.`;
    fields = (
      <div className="field-grid field-grid-2">
        {kindSelect}
        {throughSelect((to) => set(refit({ ...bow, through: to, along: reseat(bow.along, curve.through, to) })))}
        {sideSelect(edge, bow.side, (side) => set(refit({ ...bow, side })))}
        <DimensionField label="Rise" value={bow.rise} units={units} onCommit={(rise) => field(refit({ ...bow, rise }), 'Rise')} />
      </div>
    );
  } else if (corner) {
    const [u, v] = uvDims(curve.through);
    fields = (
      <div className="field-grid field-grid-2">
        {kindSelect}
        <div className="field field-wide">
          <label htmlFor={`curve-corner-${curve.id}`}>Corner</label>
          <select id={`curve-corner-${curve.id}`} className="input" value={`${corner.uFrom}|${corner.vFrom}`} onChange={(e) => {
            const [uFrom, vFrom] = e.target.value.split('|') as [CutFrom, CutFrom];
            set(cornerOnRun({ ...corner, uFrom, vFrom }, board, corner));
          }}>
            {(['min', 'max'] as const).flatMap((uf) => (['min', 'max'] as const).map((vf) => (
              <option key={`${uf}|${vf}`} value={`${uf}|${vf}`}>{`${cap(u)} ${uf} ${endWord(u)} / ${v} ${vf} ${endWord(v)}`}</option>
            )))}
          </select>
        </div>
        <DimensionField label="Radius" value={corner.radius} units={units} onCommit={(radius) => field(cornerOnRun({ ...corner, radius }, board, corner), 'Radius')} />
      </div>
    );
  }
  else if (free) {
    const edge = otherDim(curve.through, free.along);
    const setOffset = (i: number, o: { at?: number; depth?: number }) => ({ ...free, offsets: free.offsets.map((x, k) => (k === i ? { ...x, ...o } : x)) });
    fields = (
      <>
        <div className="field-grid field-grid-2">
          {kindSelect}
          {throughSelect((to) => set(freeCurve({ ...free, through: to, along: reseat(free.along, curve.through, to) })))}
          {sideSelect(edge, free.side, (side) => set(freeCurve({ ...free, side })))}
          <div className="field">
            <label htmlFor={`curve-from-${curve.id}`}>From</label>
            <select id={`curve-from-${curve.id}`} className="input" value={free.from} onChange={(e) => set(freeCurve({ ...free, from: e.target.value as CutFrom }))}>
              {(['min', 'max'] as const).map((s) => <option key={s} value={s}>{`${cap(free.along)} ${s} ${endWord(free.along)}`}</option>)}
            </select>
          </div>
          <DimensionField label="Start" value={free.start} min={0} units={units} onCommit={(start) => freeField(freeStart(free, start), 'Start')} />
          <DimensionField label="Span" value={free.span} units={units} onCommit={(span) => freeField(freeSpan(free, span), 'Span')} />
        </div>
        <p className="field-note">Offsets: each station from the {free.along} {free.from} {endWord(free.along)}, and how far in from the edge the curve passes there.</p>
        {free.offsets.map((o, i) => (
          <div className="field-grid field-grid-2 free-offset" key={i}>
            <DimensionField label={`At ${i + 1}`} value={o.at} units={units} onCommit={(at) => freeField(setOffset(i, { at }), 'Offsets')} />
            <DimensionField label={`Depth ${i + 1}`} value={o.depth} units={units} onCommit={(depth) => freeField(setOffset(i, { depth }), 'Offsets')} />
            {free.offsets.length > 1 && (
              <button type="button" className="link-button" aria-label={`Remove offset ${i + 1}`} onClick={() => set(freeCurve({ ...free, offsets: free.offsets.filter((_, k) => k !== i) }))}>Remove offset</button>
            )}
          </div>
        ))}
        {free.offsets.length < FREE_OFFSETS_MAX && (
          <button type="button" className="link-button" onClick={() => set(freeCurve(withOffset(free)))}>+ Add offset</button>
        )}
      </>
    );
  }
  else if (hold || cut) {
    // fu 1150 (c) (cut-outs spec C4): ONE row for the openings — a handhold (round ends) or a cut-out (rounded corners), each
    // through or recessed. `o` is the opening's fields; a handhold's radius is its ends', never written.
    const o: CutoutFields = hold ? { ...hold, radius: hold.width / 2 } : cut!;
    const write = (next: CutoutFields, control: Control, recess: CurveCut['recess'] | null = curve.recess ?? null): string | undefined => {
      if (cut) return cutField(next, control, recess);
      const { radius: _r, ...h } = next;
      return holdField(h, control, recess);
    };
    const lenLabel: Control = hold ? 'Slot length' : 'Opening length', widLabel: Control = hold ? 'Slot width' : 'Opening width';
    const edge = otherDim(curve.through, o.along);
    // A select change names Inset as its control, so a select that runs it off the part says "move it in".
    const setHold = (next: CutoutFields) => { const r = write(next, 'Inset'); if (r) setError(r); };
    const centreNote = `The centre is measured from the ${o.along} ${o.from} ${endWord(o.along)} and the ${edge} ${o.side} ${endWord(edge)}.`;
    const square = cut?.radius === 0;
    note = hold ? `Round ends, ${f(o.width / 2)} radius. ${centreNote}` : square ? `Square corners. ${centreNote}` : `Corners ${f(o.radius)} radius. ${centreNote}`;
    const ends = hold ? 'round' : square ? 'square' : 'corners';
    // Round ends or square corners → rounded corners keeps every number and takes the radius the row last had (fu 1154 (d)) when
    // it still fits, else a quarter of the shorter side, at most 1/4"; → round ends drops the radius, and a handhold must be
    // longer than it is wide; → square corners (fu 1154 (a), spec S3, S6) keeps every number, and a round floor refuses it.
    const setEnds = (next: string) => {
      if (next === ends) return;
      if (ends === 'corners') lastRadius.current = o.radius;
      const quarter = Math.min(0.25, Math.min(o.length, o.width) / 4);
      const kept = lastRadius.current;
      const r = next === 'corners'
        ? cutField({ ...o, radius: kept !== null && cutoutFits({ ...o, radius: kept }) ? kept : quarter }, 'Corner radius')
        : next === 'square'
          ? (curve.recess?.floor !== undefined
            ? 'A round floor needs rounded corners — set the Floor radius to 0 first.'
            : cutField({ ...o, radius: 0 }, 'Inset'))
          : !(o.length > o.width)
            ? 'Round ends need the Opening length to be more than the Opening width — change it first.'
            : holdField((({ radius: _r, ...h }) => h)(o), 'Slot width');
      if (r) setError(r);
    };
    fields = (
      <div className="field-grid field-grid-2">
        {throughSelect((to) => setHold({ ...o, through: to, along: reseat(o.along, curve.through, to) }))}
        <div className="field">
          <label htmlFor={`curve-along-${curve.id}`}>Along</label>
          <select id={`curve-along-${curve.id}`} className="input" value={o.along} onChange={(e) => setHold({ ...o, along: e.target.value as Dimension })}>
            {uvDims(curve.through).map((d) => <option key={d} value={d}>{cap(d)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`curve-from-${curve.id}`}>From</label>
          <select id={`curve-from-${curve.id}`} className="input" value={o.from} onChange={(e) => setHold({ ...o, from: e.target.value as CutFrom })}>
            {(['min', 'max'] as const).map((s) => <option key={s} value={s}>{`${cap(o.along)} ${s} ${endWord(o.along)}`}</option>)}
          </select>
        </div>
        {sideSelect(edge, o.side, (side) => setHold({ ...o, side }))}
        <DimensionField label="Centre" value={o.at} min={0} units={units} onCommit={(at) => write({ ...o, at }, 'Centre')} />
        <DimensionField label="Inset" value={o.inset} min={0} units={units} onCommit={(inset) => write({ ...o, inset }, 'Inset')} />
        <DimensionField label={lenLabel} value={o.length} units={units} onCommit={(length) => write({ ...o, length }, lenLabel)} />
        <DimensionField label={widLabel} value={o.width} units={units} onCommit={(width) => write({ ...o, width }, widLabel)} />
        {cut && !square && <DimensionField label="Corner radius" value={o.radius} units={units} onCommit={(radius) => write({ ...o, radius }, 'Corner radius')} />}
        <div className="field">
          <label htmlFor={`curve-ends-${curve.id}`}>Ends</label>
          <select id={`curve-ends-${curve.id}`} className="input" value={ends} onChange={(e) => setEnds(e.target.value)}>
            <option value="round">Round</option>
            <option value="corners">Rounded corners</option>
            <option value="square">Square corners</option>
          </select>
        </div>
        {/* fu 365 (recesses spec R9): right through, or a recess routed to a depth from one face. */}
        <div className="field">
          <label htmlFor={`curve-cut-${curve.id}`}>Cut</label>
          <select id={`curve-cut-${curve.id}`} className="input" value={curve.recess ? 'recess' : 'through'} onChange={(e) => {
            const r = write(o, 'Depth', e.target.value === 'recess' ? { face: 'max', depth: Math.min(0.25, board[curve.through] / 3) } : null);
            if (r) setError(r);
          }}>
            <option value="through">Right through</option>
            <option value="recess">Recess</option>
          </select>
        </div>
        {curve.recess && (
          <div className="field">
            <label htmlFor={`curve-face-${curve.id}`}>Face</label>
            <select id={`curve-face-${curve.id}`} className="input" value={curve.recess.face} onChange={(e) => {
              const r = write(o, 'Depth', { ...curve.recess!, face: e.target.value as CutFrom });
              if (r) setError(r);
            }}>
              {(['min', 'max'] as const).map((s) => <option key={s} value={s}>{faceOptionText(curve.through, s)}</option>)}
            </select>
          </div>
        )}
        {curve.recess && <DimensionField label="Depth" value={curve.recess.depth} units={units} onCommit={(depth) => write(o, 'Depth', { ...curve.recess!, depth })} />}
        {/* fu 1158 (a) (pocket floors spec F10): the floor's radius; 0 is a flat floor (no key stored). */}
        {/* fu 1154 (a) (spec S6): a square pocket takes no round floor, so it shows no Floor radius (a stored one faults). */}
        {curve.recess && (!square || curve.recess.floor !== undefined) && <DimensionField label="Floor radius" value={curve.recess.floor ?? 0} min={0} units={units} onCommit={(floor) => {
          const { floor: _f, ...flat } = curve.recess!;
          return write(o, 'Floor radius', floor > 0 ? { ...flat, floor } : flat);
        }} />}
      </div>
    );
  }
  return (
    <div className="cut" data-kind={kind ?? 'curve'}>
      <div className="cut-head">
        <span className="cut-label curve-label">{label}</span>
        <button className="cut-remove" aria-label={`Remove curve (${line})`} onClick={() => {
          // A removal can change a profile's path too (b1): refused, on the row, when it would ADD a profile fault.
          const r = profileRefusal(board, { ...board, curves: board.curves.filter((c) => c.id !== curve.id) });
          if (r) setError(r); else removeCurve(board.id, curve.id);
        }}>✕</button>
      </div>
      <p className="field-note">{line}</p>
      {note && <p className="field-note">{note}</p>}
      {stored.length > 0 && <p className="field-note" role="status">{cap(curveFaultText(stored[0]!))} at this size.</p>}
      {fields}
      {twin
        ? <p className="field-note">{`Traced on ${traceEdge} too.`}</p>
        : trace && fits && <button type="button" className="link-button" onClick={() => setError(traceRefusal(board, trace, bandTypes) ?? addCurves(board.id, [trace]))}>{`Trace on ${traceEdge}`}</button>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

/** The Curves section (curves spec §8): one row per stored curve, and + Add curve ▾. */
export function Curves({ board }: { board: Board }) {
  const addCurves = useStore((s) => s.addCurves);
  const units = useStore((s) => s.doc.units);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  // The store's refusal of an Add (dovetails spec §3.6), the section's alert; retired by any change to the part (TenonEnd).
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [board]);
  // A preset whose default would fault on this part — a curve fault, a hole it would put into the waste, or a fault it would
  // ADD to a profile on the part (profile runs b1) — is withheld, not added and refused (the AngleCuts/Holes precedent).
  // Judged once per stored part and units, not per render (a resize drag renders every frame).
  const items = useMemo(() => {
    // The profiles' faults before any preset, judged once, not once per preset (final review M1).
    const before = profileFaultsBefore(board);
    // `profiles`: false judges everything but the faults the preset would add to a profile (fu 1156 (d), R6's trigger).
    const fitsAll = (cs: Draft[], profiles = true): boolean => {
      if (cs.some((c) => curveFaults(board, c).length > 0)) return false;
      const after: Board = { ...board, curves: [...board.curves, ...cs.map((c, i) => ({ ...c, id: `__preset${i}` }))] };
      return holeRefusal(board, after) === null && (!profiles || profileRefusal(board, after, before) === null)
        && bandCurveRefusal(board, after, bandTypes) === null && mortiseRefusal(board, after, bandTypes) === null;
    };
    const fits = (cs: Draft[] | null): cs is Draft[] => !!cs && fitsAll(cs);
    // On a corner-jointed part (JF-SD14): the default placement, or else the first of its mirrors along a jointed dim (the
    // other corner, the arch from the other end) that fits and that the store would take (`clearPlacement`, the store's own
    // decider); none clear, the default (refused on Add as before). A plain part has no jointed dim: exactly as before.
    const dims = jointDims(board);
    const placed = (cs: Draft[] | null): Draft[] | null => (!cs || dims.length === 0 ? cs : clearPlacement(board, bandTypes,
      [cs, ...dims.map((d) => cs.map((c) => mirrorCurveCut(c as CurveCut, d) as Draft)).filter(fits)],
      (b, xs) => ({ ...b, curves: [...b.curves, ...xs.map((c, i) => ({ ...c, id: `__preset${i}` }))] })));
    const one = (c: Draft | null) => (c ? [c] : null);
    const arch = placed(one(defaultArch(board)));
    const notch = placed(one(defaultNotch(board)));
    const bow = placed(one(defaultBowOnRun(board)));
    // On a shouldered run the preset lands between the shoulders (`bowPlace` of its own result), and its detail says so.
    const bowFits = bow?.[0] ? bowFields(bow[0], board) : null;
    const bowDetail = bowFits && bowPlace(bowFits, board) === 'shoulders' ? 'The width min side bowed between the shoulders' : 'The whole width min side bowed';
    const corner = placed(one(defaultCornerOnRun(board)));
    const corners = placed(defaultCornersOnRun(board));
    const freeC = placed(one(defaultFree(board)));
    // fu 1156 (d) (opening runs meet spec R6): an opening preset whose centred default is stopped ONLY by a profile (one round an
    // opening already there would run into it) slides along its length to a quarter from either end, the first that fits; its
    // detail then names where. Otherwise the centred default, offered or withheld as before.
    const quartered = (cs: Draft[] | null): { cs: Draft[] | null; at: string | null } => {
      // Only when a profile is ALL that stops it: a preset over a hole (or any other fault) is withheld as before (spec C6).
      if (!cs || fitsAll(cs) || !fitsAll(cs, false)) return { cs, at: null };
      const c = cs[0]!;
      const f = cutoutFields(c) ?? handholdFields(c);
      if (!f) return { cs, at: null };
      for (const q of [0.25, 0.75]) {
        const at = board[f.along] * q;
        const cf = cutoutFields(c);
        const moved: Draft = { ...(cf ? cutoutCurve({ ...cf, at }) : handholdCurve({ ...handholdFields(c)!, at })), ...(c.recess ? { recess: c.recess } : {}) };
        if (fitsAll([moved])) return { cs: [moved], at: `${formatLength(f.from === 'min' ? at : board[f.along] - at, units)} from the ${f.along} min end` };
      }
      return { cs, at: null };
    };
    const holdQ = quartered(one(defaultHandhold(board)));
    const recQ = quartered(one(defaultRecess(board)));
    const cutQ = quartered(one(defaultCutout(board)));
    const pocQ = quartered(one(defaultPocket(board)));
    const where = (q: { at: string | null }) => q.at ?? 'centred';
    const holdC = holdQ.cs;
    const holdF = holdC ? handholdFields(holdC[0]!) : null;
    const recC = recQ.cs;
    const cutC = cutQ.cs;
    const cutF = cutC ? cutoutFields(cutC[0]!) : null;
    const pocC = pocQ.cs;
    return [
      ...(fits(arch) ? [{ label: 'Arch', detail: 'An arch along the width min side', run: () => setError(addCurves(board.id, arch)) }] : []),
      ...(fits(notch) ? [{ label: 'Half-round notch', detail: `A half circle ${formatLength(2, units)} wide, centred`, run: () => setError(addCurves(board.id, notch)) }] : []),
      ...(fits(bow) ? [{ label: 'Bow', detail: bowDetail, run: () => setError(addCurves(board.id, bow)) }] : []),
      ...(fits(corner) ? [{ label: 'Rounded corner', detail: 'One corner', run: () => setError(addCurves(board.id, corner)) }] : []),
      ...(fits(corners) ? [{ label: 'Rounded corners', detail: 'All four corners', run: () => setError(addCurves(board.id, corners)) }] : []),
      // fu 364 (free curves spec F3): the Arch's place and span, through offsets.
      ...(fits(freeC) ? [{ label: 'Free curve', detail: 'A curve through offsets along the width min side', run: () => setError(addCurves(board.id, freeC)) }] : []),
      // fu 1146 (b) (handholds spec H5): a slot with round ends, centred on the face, through the thickness.
      ...(fits(holdC) && holdF ? [{ label: 'Handhold', detail: `A ${formatLength(holdF.length, units)} × ${formatLength(holdF.width, units)} slot through the thickness, ${where(holdQ)}`, run: () => setError(addCurves(board.id, holdC)) }] : []),
      // fu 365 (recesses spec R10): the same slot routed to a depth in the thickness max face.
      ...(fits(recC) && holdF && recC ? [{ label: 'Recess', detail: `A ${formatLength(holdF.length, units)} × ${formatLength(holdF.width, units)} recess, ${formatLength(recC[0]!.recess!.depth, units)} deep in the thickness max face, ${where(recQ)}`, run: () => setError(addCurves(board.id, recC)) }] : []),
      // fu 1150 (c) (cut-outs spec C6): a rounded rectangle through the thickness, centred; and the same routed to a depth.
      ...(fits(cutC) && cutF ? [{ label: 'Cut-out', detail: `A ${formatLength(cutF.length, units)} × ${formatLength(cutF.width, units)} opening through the thickness, ${formatLength(cutF.radius, units)} corners, ${where(cutQ)}`, run: () => setError(addCurves(board.id, cutC)) }] : []),
      ...(fits(pocC) && cutF && pocC ? [{ label: 'Pocket', detail: `A ${formatLength(cutF.length, units)} × ${formatLength(cutF.width, units)} pocket, ${formatLength(pocC[0]!.recess!.depth, units)} deep in the thickness max face, ${where(pocQ)}`, run: () => setError(addCurves(board.id, pocC)) }] : []),
    ];
  }, [board, units, addCurves, bandTypes]);
  const shown = board.curves;
  return (
    <>
      <h3>Curves{shown.length > 0 && <span className="h3-count"> · {shown.length}</span>}</h3>
      {shown.map((c) => <CurveRowView key={c.id} board={board} curve={c} />)}
      {items.length > 0
        ? <Popover className="add-curve" label={<>+ Add curve<span aria-hidden="true"> ▾</span></>} title="Add a curve" items={items} />
        : <p className="field-note">No curve preset fits this part.</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}
