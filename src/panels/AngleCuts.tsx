import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import {
  CHAMFER_EDGES, angleCutRemovesNothing, bevelAcross, bevelCut, bevelFields, chamferCut, chamferFields, defaultBevel, defaultChamfer, defaultRaisedPanel,
  defaultMiter, defaultMiterPair, defaultTaper, defaultTaperFaces, miterDegrees, miterFields, miterRatio, taperCut, taperFields, compoundCut, compoundFields, deepestCorner, TAPER_FOUR, TAPER_TWO,
} from '../document/document';
import { angleLine, LONG_CORNER_TO_END, longCornerOff, TILT_LONG, tiltLabel, STOP_CHAMFER_BUTTON, stopChamferTitle, stopChamferWithheld } from '../document/angleText';
import { stoppedChamferOf } from '../document/profiles';
import { optionReason, profileAddRefusal } from './curveRefusal';
import { mirrorAngleCut } from '../document/angleCuts';
import { leans } from '../document/lean';
import { clearPlacement, jointDims } from '../document/jointOverlap';
import type { AngleCut, BevelFields, Board, ChamferFields, CutFrom, Dimension, CompoundFields, MiterFields } from '../document/document';
import { DimensionField } from './DimensionField';
import { AngleField } from './AngleField';
import { Popover, type PopoverItem } from './Popover';
import { cutEndToFit as endToFit, cutEndToFitText, endMiterWords } from '../document/rectTenonText';
import { displayNames } from '../document/tree';
import { formatLength } from '../units/length';
import { cap } from '../document/textCase';

const FACES: { value: string; label: string; face: 'width' | 'thickness'; from: CutFrom }[] = [
  { value: 'width|min', label: 'Width face — min side', face: 'width', from: 'min' },
  { value: 'width|max', label: 'Width face — max side', face: 'width', from: 'max' },
  { value: 'thickness|min', label: 'Thickness face — min side', face: 'thickness', from: 'min' },
  { value: 'thickness|max', label: 'Thickness face — max side', face: 'thickness', from: 'max' },
];

/**
 * One angle cut (angle-cuts spec §7). Its `kind` picks the controls, so an
 * edit never swaps them under the user. Every kind is edited; a stored cut the row cannot represent
 * (a hand-edited file; a compound miter on a part off the world axes, which a planner cut to its neighbours) shows its bench
 * line and a remove button only. Any other compound miter is edited (fu 470): a miter's `Tilt` is its second slope.
 */
/**
 * fu 296 (holes' and curves' precedent): a cut a later RESIZE pushed past its part is KEPT and noted ("… at this
 * size."), never clamped; an edit is refused only when it would overrun by MORE than the stored cut does. So a shortened
 * rail's miter can still change its long point or end, or be reduced, but never deepened past the part. `excess` is how
 * far a cut's depth passes what it may remove (≤ 0: it fits).
 */
const worse = (next: number, stored: number) => next > 1e-9 && next > stored + 1e-9;

function AngleRow({ board, cut }: { board: Board; cut: AngleCut }) {
  const units = useStore((s) => s.doc.units);
  const updateAngleCut = useStore((s) => s.updateAngleCut);
  const removeAngleCut = useStore((s) => s.removeAngleCut);
  // Every hook sits above the kind branch below (rules of hooks): a row whose cut changes kind in place
  // must not change its hook count.
  const [error, setError] = useState<string | null>(null);
  const stopChamfer = useStore((s) => s.stopChamfer);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  // Stop it (fu 894): the stopped profile this row becomes (null: it does not convert, no button) and THE fit decider's
  // refusal on the part with this row gone (S5; fu 388: withheld with its reason). Judged once per part, not per render.
  const stop = useMemo(() => {
    const made = stoppedChamferOf(board, cut);
    if (!made) return null;
    const without: Board = { ...board, angleCuts: board.angleCuts.filter((c) => c.id !== cut.id) };
    const run = made.run as { start: { at: number }; end: { at: number } };
    return { inset: Math.min(run.start.at, run.end.at), refused: profileAddRefusal(without, { ...made, id: '__stop' }, bandTypes) };
  }, [board, cut, bandTypes]);
  const line = angleLine(board, cut, units);
  const head = (
    <div className="cut-head">
      <span className="cut-label">{cut.kind[0]!.toUpperCase() + cut.kind.slice(1)}</span>
      <button className="cut-remove" aria-label={`Remove angle cut (${line})`} onClick={() => removeAngleCut(board.id, cut.id)}>✕</button>
    </div>
  );
  const none = angleCutRemovesNothing(board, cut) && (
    <p className="field-note" role="status">{`This ${cut.kind} removes nothing at this size.`}</p>
  );
  const off = leans(board);
  const plain: MiterFields | null = cut.kind === 'miter' ? miterFields(cut, board) : null;
  const m: CompoundFields | null = plain ? { ...plain, tilt: 0, tiltLong: 'min', setIn: 0 } : off ? null : compoundFields(cut, board);
  if (m) {
    const over = m.across === 'width' ? 'thickness' : 'width'; // the dimension the tilt slopes across
    // Returns the refusal (fu 339): a select shows it in the row's alert (`pick`), a field as its own error.
    const mExcess = deepestCorner(cut, board) - board.length;
    const setM = (patch: Partial<CompoundFields>): string | void => {
      const made = compoundCut({ ...m, ...patch }, board); // no tilt left: the plain miter, back at its long point
      // A miter deeper than the part is refused, never written (spec §7) — it would consume the part — unless the stored
      // one already is, at this size, and this edit goes no deeper (fu 296).
      if (worse(deepestCorner(made as AngleCut, board) - board.length, mExcess)) return 'Removes more than the length — reduce the angle first.';
      setError(null);
      return updateAngleCut(board.id, cut.id, made) ?? undefined; // a joint refusal (spec §4.2)
    };
    const cornerOff = longCornerOff(m.setIn, units);
    const pickM = (patch: Partial<CompoundFields>) => { const r = setM(patch); if (r) setError(r); };
    // What each slope may still take of the length, the other's kept. The tilt's own bound is the file format's (45°).
    const maxDegrees = miterDegrees(Math.max(0, board.length - m.setIn - m.tilt * board[over]) / board[m.across]);
    const maxTilt = miterDegrees(Math.min(1, Math.max(0, board.length - m.setIn - m.ratio * board[m.across]) / board[over]));
    const acrossName = m.across === 'width' ? 'Width' : 'Thickness';
    return (
      <div className="cut">
        {head}
        <p className="field-note">{line}</p>
        {none}
        {mExcess > 1e-9 && <p className="field-note" role="status">This miter removes more than the length at this size.</p>}
        <div className="field-grid field-grid-2">
          <div className="field field-wide">
            <label htmlFor={`miter-end-${cut.id}`}>End</label>
            <select id={`miter-end-${cut.id}`} className="input" value={m.end} onChange={(e) => pickM({ end: e.target.value as CutFrom })}>
              <option value="min">Length min end</option>
              <option value="max">Length max end</option>
            </select>
          </div>
          <div className="field field-wide">
            <label htmlFor={`miter-across-${cut.id}`}>Across</label>
            <select id={`miter-across-${cut.id}`} className="input" value={m.across} onChange={(e) => pickM({ across: e.target.value as 'width' | 'thickness' })}>
              <option value="width">Width</option>
              <option value="thickness">Thickness</option>
            </select>
          </div>
          <div className="field field-wide">
            <label htmlFor={`miter-long-${cut.id}`}>Long point</label>
            <select id={`miter-long-${cut.id}`} className="input" value={m.longSide} onChange={(e) => pickM({ longSide: e.target.value as CutFrom })}>
              <option value="min">{`${acrossName} — min side`}</option>
              <option value="max">{`${acrossName} — max side`}</option>
            </select>
          </div>
          <AngleField label="Angle" value={miterDegrees(m.ratio)} max={maxDegrees}
            onCommit={(deg) => setM({ ratio: miterRatio(deg) })} />
          {!off && <AngleField label={tiltLabel(over)} value={miterDegrees(m.tilt)} max={maxTilt} min0
            onCommit={(deg) => setM({ tilt: miterRatio(deg) })} />}
          {m.tilt > 0 && <div className="field field-wide">
            <label htmlFor={`miter-tilt-${cut.id}`}>{TILT_LONG}</label>
            <select id={`miter-tilt-${cut.id}`} className="input" value={m.tiltLong} onChange={(e) => pickM({ tiltLong: e.target.value as CutFrom })}>
              <option value="min">{`${cap(over)} — min side`}</option>
              <option value="max">{`${cap(over)} — max side`}</option>
            </select>
          </div>}
        </div>
        {cornerOff && <>
          <p className="field-note" role="status">{cornerOff}</p>
          <button className="add-cut" onClick={() => pickM({ setIn: 0 })}>{LONG_CORNER_TO_END}</button>
        </>}
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
    );
  }
  const bevel = cut.kind === 'bevel' ? bevelFields(cut, board) : null;
  if (bevel) {
    const bExcess = board[bevelAcross(bevel.face)] * bevel.ratio - board[bevel.face];
    const setB = (patch: Partial<BevelFields>): string | void => {
      const next = { ...bevel, ...patch };
      // A bevel deeper than its face is refused, never written (spec §7) — it would consume the part — unless the stored
      // one already is, at this size, and this edit overruns no further (fu 296).
      if (worse(board[bevelAcross(next.face)] * next.ratio - board[next.face], bExcess)) return `Removes more than the ${next.face} — reduce the angle first.`;
      setError(null);
      return updateAngleCut(board.id, cut.id, bevelCut(next, board)) ?? undefined;
    };
    const pickB = (patch: Partial<BevelFields>) => { const r = setB(patch); if (r) setError(r); };
    const across = bevelAcross(bevel.face);
    const acrossName = across === 'width' ? 'Width' : 'Thickness';
    return (
      <div className="cut">
        {head}
        <p className="field-note">{line}</p>
        {none}
        {bExcess > 1e-9 && <p className="field-note" role="status">{`This bevel removes more than the ${bevel.face} at this size.`}</p>}
        <div className="field-grid field-grid-2">
          <div className="field field-wide">
            <label htmlFor={`bevel-face-${cut.id}`}>Face</label>
            <select id={`bevel-face-${cut.id}`} className="input" value={`${bevel.face}|${bevel.from}`} onChange={(e) => {
              const o = FACES.find((x) => x.value === e.target.value)!;
              pickB({ face: o.face, from: o.from });
            }}>
              {FACES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div className="field field-wide">
            <label htmlFor={`bevel-long-${cut.id}`}>Long point</label>
            <select id={`bevel-long-${cut.id}`} className="input" value={bevel.longSide} onChange={(e) => pickB({ longSide: e.target.value as CutFrom })}>
              <option value="min">{`${acrossName} — min side`}</option>
              <option value="max">{`${acrossName} — max side`}</option>
            </select>
          </div>
          <AngleField label="Angle" value={miterDegrees(bevel.ratio)} max={miterDegrees(board[bevel.face] / board[across])}
            onCommit={(deg) => setB({ ratio: miterRatio(deg) })} />
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
    );
  }
  const chamfer = cut.kind === 'chamfer' ? chamferFields(cut, board) : null;
  if (chamfer) {
    const setC = (patch: Partial<ChamferFields>): string | undefined => {
      setError(null);
      return updateAngleCut(board.id, cut.id, chamferCut({ ...chamfer, ...patch }, board)) ?? undefined;
    };
    const cExcess = Math.max(chamfer.legFace - board[chamfer.face], chamfer.legAlong - board[chamfer.along]);
    const edgeIndex = CHAMFER_EDGES.findIndex((x) => x.face === chamfer.face && x.from === chamfer.from && x.along === chamfer.along && x.alongFrom === chamfer.alongFrom);
    // fu 300: the bench vocabulary, short enough not to clip (fu 299) — a length side is an end; the through dimension is implied.
    const sideText = (d: Dimension, side: CutFrom) => `${d} ${side} ${d === 'length' ? 'end' : 'side'}`;
    const edgeText = (x: (typeof CHAMFER_EDGES)[number]) => cap(`${sideText(x.face, x.from)} · ${sideText(x.along, x.alongFrom)}`);
    return (
      <div className="cut">
        {head}
        <p className="field-note">{line}</p>
        {none}
        {cExcess > 1e-9 && <p className="field-note" role="status">This chamfer is bigger than its edge at this size.</p>}
        <div className="field-grid field-grid-2">
          <div className="field field-wide">
            <label htmlFor={`chamfer-edge-${cut.id}`}>Edge</label>
            <select id={`chamfer-edge-${cut.id}`} className="input" value={edgeIndex} onChange={(e) => {
              const x = CHAMFER_EDGES[Number(e.target.value)]!;
              // Changing the edge keeps the legs; a leg longer than the new edge's face is refused, never clamped — unless
              // the stored edge's legs already overrun as far, at this size (fu 296).
              const over = chamfer.legFace > board[x.face] ? x.face : chamfer.legAlong > board[x.along] ? x.along : null;
              const excess = Math.max(chamfer.legFace - board[x.face], chamfer.legAlong - board[x.along]);
              if (over && worse(excess, cExcess)) { setError(`Removes more than the ${over} — reduce the leg into the ${over} first.`); return; }
              const r = setC(x);
              if (r) setError(r);
            }}>
              {CHAMFER_EDGES.map((x, i) => <option key={i} value={i}>{edgeText(x)}</option>)}
            </select>
          </div>
          {/* fu 298: one field per leg, each its own stored value (never a mixed field), labelled as the bench line words
              it. A leg a resize pushed past its dimension may be reduced, never deepened (fu 296): the max is the larger of
              the dimension and the stored leg. */}
          <DimensionField label={`Into the ${chamfer.face}`} units={units}
            value={chamfer.legFace} max={Math.max(board[chamfer.face], chamfer.legFace)}
            onCommit={(v) => setC({ legFace: v })} />
          <DimensionField label={`Into the ${chamfer.along}`} units={units}
            value={chamfer.legAlong} max={Math.max(board[chamfer.along], chamfer.legAlong)}
            onCommit={(v) => setC({ legAlong: v })} />
        </div>
        {stop && <>
          <button className="add-cut" disabled={stop.refused !== null} title={stopChamferTitle(stop.inset, units)}
            onClick={() => { const r = stopChamfer(board.id, cut.id); setError(r); }}>{STOP_CHAMFER_BUTTON}</button>
          {stop.refused && <p className="field-note" role="status">{stopChamferWithheld(optionReason(stop.refused))}</p>}
        </>}
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
    );
  }
  if (cut.kind !== 'taper') {
    return <div className="cut">{head}<p className="field-note">{line}</p>{none}</div>;
  }
  const f = taperFields(cut, board);
  const set = (patch: Partial<typeof f>): string | undefined => {
    setError(null);
    return updateAngleCut(board.id, cut.id, taperCut({ ...f, ...patch })) ?? undefined;
  };
  const tExcess = f.amount - board[f.face];
  return (
    <div className="cut">
      {head}
      <p className="field-note">{line}</p>
      {none}
      {tExcess > 1e-9 && <p className="field-note" role="status">{`This taper removes more than the ${f.face} at this size.`}</p>}
      <div className="field-grid field-grid-2">
        <div className="field field-wide">
          <label htmlFor={`angle-face-${cut.id}`}>Face</label>
          <select id={`angle-face-${cut.id}`} className="input" value={`${f.face}|${f.from}`} onChange={(e) => {
            const o = FACES.find((x) => x.value === e.target.value)!;
            // A removal beyond the new face is refused, never written (spec §7); the select stays on the stored face —
            // unless the stored removal already passes its face as far, at this size (fu 296).
            if (worse(f.amount - board[o.face], tExcess)) { setError(`Removes more than the ${o.face} — reduce the removal first.`); return; }
            const r = set({ face: o.face, from: o.from });
            if (r) setError(r);
          }}>
            {FACES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="field field-wide">
          <label htmlFor={`angle-end-${cut.id}`}>From</label>
          <select id={`angle-end-${cut.id}`} className="input" value={f.end} onChange={(e) => { const r = set({ end: e.target.value as CutFrom }); if (r) setError(r); }}>
            <option value="min">Length min end</option>
            <option value="max">Length max end</option>
          </select>
        </div>
        {/* A start or removal a resize pushed past its dimension may be reduced, never pushed further (fu 296, as the
            chamfer legs; code review R13, P6): the max is the larger of the dimension and the stored value. */}
        <DimensionField label="Starts" units={units}
          value={Number.isFinite(f.start) ? f.start : null} max={Number.isFinite(f.start) ? Math.max(board.length, f.start) : board.length}
          onCommit={(v) => set({ start: v })} />
        <DimensionField label="Removes at that end" units={units}
          value={Number.isFinite(f.amount) ? f.amount : null} max={Number.isFinite(f.amount) ? Math.max(board[f.face], f.amount) : board[f.face]}
          onCommit={(v) => set({ amount: v })} />
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

/** The Angles section (spec §7): a single part's angle cuts. Taper, Miter, Bevel and Chamfer. */
export function AngleCuts({ board }: { board: Board }) {
  const addAngleCutsAction = useStore((s) => s.addAngleCuts);
  // The store's refusal of an Add (dovetails spec §3.6: a dovetailed part), shown as the section's alert. It belongs to the
  // part AS IT WAS (RoundTenons' TenonEnd): any change to the part object retires it; a refused Add leaves it untouched.
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [board]);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  // A preset on a corner-jointed part (JF-SD14): its default placement, or else its mirror along a jointed dim (the miter at
  // the free end) when that is the first the store would take (`clearPlacement`, the store's own decider); none clear, the
  // default, which the store refuses as before. Decided at click time; a plain part's presets are exactly as before.
  const addAngleCuts = (id: string, cuts: Parameters<typeof addAngleCutsAction>[1]) => setError(addAngleCutsAction(id, clearPlacement(board, bandTypes,
    [cuts, ...jointDims(board).map((d) => cuts.map((c) => mirrorAngleCut(c as AngleCut, d)))],
    (b, cs) => ({ ...b, angleCuts: [...b.angleCuts, ...cs.map((c, i) => ({ ...c, id: `__preset${i}` }) as AngleCut)] }))));
  const units = useStore((s) => s.doc.units);
  const cutEndToFit = useStore((s) => s.cutEndToFit);
  // Cut to fit (fu 1209 (b)): one item per end whose centre line meets a part's face; judged only while the menu is open.
  const fits = (): PopoverItem[] => (['min', 'max'] as const).flatMap((end) => {
    const { cutEndToFitCheck, doc } = useStore.getState();
    const plan = cutEndToFitCheck(board.id, end);
    if (plan === null) return [];
    const label = endToFit(end);
    if (typeof plan === 'string') return [{ label, detail: plan, disabled: true, run: () => {} }];
    const names = displayNames(doc);
    const nameOf = (id: string) => names.get(id) ?? id;
    return [{ label, detail: cutEndToFitText(plan, nameOf(board.id), nameOf(plan.targetId), plan.cut && endMiterWords(plan.cut), units), run: () => setError(cutEndToFit(board.id, end)) }];
  });
  const raised = defaultRaisedPanel(board);
  // The menu's lengths read the project's units (presets minors 3); imperial formats as written before, `1/4"`.
  const tongue = formatLength(0.25, units);
  return (
    <>
      <h3>Angles{board.angleCuts.length > 0 && <span className="h3-count"> · {board.angleCuts.length}</span>}</h3>
      {board.angleCuts.map((cut) => <AngleRow key={cut.id} board={board} cut={cut} />)}
      <Popover className="add-angle" label={<>+ Add<span aria-hidden="true"> ▾</span></>} title="Add an angle cut"
        items={() => [
          ...fits(),   // first: there only while an end meets a part
          { label: 'Taper', detail: 'Slope one face along the length', run: () => addAngleCuts(board.id, [defaultTaper(board)]) },
          // fu 278: independent rows in one undo entry; never withheld (each removes at most ¼ of either cross dimension).
          { label: 'Taper two faces', detail: "Slope two adjacent faces (a leg's inside faces)", run: () => addAngleCuts(board.id, defaultTaperFaces(board, TAPER_TWO)) },
          { label: 'Taper four faces', detail: 'Slope all four faces along the length', run: () => addAngleCuts(board.id, defaultTaperFaces(board, TAPER_FOUR)) },
          // A 45° miter across the width is as deep as the width; deeper than the length is refused on edit, so don't offer it (fu 296).
          ...(board.width > board.length ? [] : [
            { label: 'Miter', detail: '45° across the width at one end', run: () => addAngleCuts(board.id, [defaultMiter(board)]) },
            { label: 'Miter both ends', detail: 'A picture-frame rail, in one step', run: () => addAngleCuts(board.id, defaultMiterPair(board)) },
          ]),
          // The default 15° bevel is as deep as thickness × tan 15°; deeper than the width is refused on edit, so don't offer it.
          ...(board.thickness * miterRatio(15) > board.width ? [] : [
            { label: 'Bevel', detail: '15° along one edge', run: () => addAngleCuts(board.id, [defaultBevel(board)]) },
          ]),
          { label: 'Chamfer', detail: 'Knock off one edge at 45°', run: () => addAngleCuts(board.id, [defaultChamfer(board)]) },
          // Withheld under 1/2" thick (presets-batch spec §3.2): the 1/4" tongue would leave too shallow a bevel.
          ...(raised ? [{ label: 'Raised panel', detail: `Bevel the four front edges, leaving a ${tongue} tongue`, run: () => addAngleCuts(board.id, raised) }] : []),
        ]} />
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}
