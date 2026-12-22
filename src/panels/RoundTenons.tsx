import { useMemo, useEffect, useId, useState } from 'react';
import { useStore } from '../store/store';
import { displayNames, flatDocument, mm, worldParts } from '../document/document';
import type { Board, RoundTenon } from '../document/document';
import { defaultTenon, hasRoundPin, slopedShoulder, tenonAt, tenonFaults } from '../document/roundTenons';
import { tenonJoints } from '../document/tenonJoints';
import { kerfOffSquare, relationKey, roundWedgeGrainRisks, wedgeSquareTo } from '../document/mortiseJoints';
import { catalogOf, woodIds } from '../document/materials';
import { floorToGrid, stretcherOf } from '../document/stretchers';
import { DRAWBORE_TEXT as DT, TENON_FIELDS as TF, WEDGES_NONE, WEDGE_FAT_ERROR, WEDGE_WOOD_SAME, drawborePinOption, pegSheetNote } from '../document/rectTenonText';
import { materialKind } from '../document/types';
import { ROUND_PIN_TEXT as PT, roundPinSideOption, roundPinText, roundWedgeAcrossGrainNote, SQUARE_THE_SHOULDER, shoulderFromFarEnd, shoulderSlopeWords, squareButtonText, squareNoteText, tenonDiameterText, tenonFaultText, WEDGE_SPREAD_LABEL, WEDGE_SPREAD_OPTION, WEDGE_TURN_BOUND, WEDGE_TURN_LABEL } from '../document/tenonText';
import { formatLength, isMetric, parseLength, type Units } from '../units/length';
import { defaultRoundPin, roundPinView, suggestedRoundPin, type RoundPinSpec } from '../document/roundPinPlan';
import { cap } from '../document/textCase';
import { EPS } from '../document/tolerance';
import { AutoField } from './SplineMiters';
import { DimensionField } from './DimensionField';
import { AngleField } from './AngleField';

type End = RoundTenon['end'];
const ENDS: readonly End[] = ['min', 'max'];

/**
 * The end words (round tenons spec §4): an upright part's length runs up the world Y, never reversed (`axisFrame`'s Y
 * entry), so its min end is the bottom and its max end the top; any other part's ends are named as the Holes panel names
 * them (`Length min end`). `title` heads the row; `phrase` follows "from the" in the readout.
 */
function endWords(b: Board, end: End): { title: string; phrase: string } {
  if (b.posture === 'upright') return end === 'min' ? { title: 'Bottom', phrase: 'bottom' } : { title: 'Top', phrase: 'top' };
  return { title: `Length ${end} end`, phrase: `length ${end} end` };
}
const other = (end: End): End => (end === 'min' ? 'max' : 'min');

type Squareness = { off: number; receiver: string };

/** The Pin select's diameters (fu 1099 (d), spec R7), in the project's units: 1/8" to 3/8", or 3 to 10 mm. Stored in inches. */
const roundPinDiameters = (units: Units): readonly number[] =>
  isMetric(units) ? [mm(3), mm(4), mm(5), mm(6), mm(8), mm(10)] : [1 / 8, 3 / 16, 1 / 4, 5 / 16, 3 / 8];

/**
 * The Pin block on a SEATED round tenon's row (fu 1099 (d), round pins spec R7; the rect Drawbore pin block's pattern): `Pin` (None
 * or a diameter), and while pinned `In from the face` (from the face the tenon enters, builder check Q3), `Draw` (not on a reamed
 * joint) and `Bored from` (the socket part's sides square to the socket, shortest bore first, Q4). Every write is the store's
 * `setRoundPin` over the closure (one undo entry); from None the rest are `defaultRoundPin`'s, read at the click. A select's
 * refusal shows under the block, a field's at the field; both belong to the joint as it was (any change to the tenon retires
 * them). The joint's state is noted (`roundPinText`).
 */
function RoundPin({ board, tenon }: { board: Board; tenon: RoundTenon }) {
  const doc = useStore((s) => s.doc);
  const units = doc.units;
  const setRoundPin = useStore((s) => s.setRoundPin);
  const pinId = useId();
  const fromId = useId();
  const pegId = useId();
  const runsId = useId();
  const catalog = useMemo(() => catalogOf(doc), [doc]);
  const [refusal, setRefusal] = useState<string | null>(null);
  useEffect(() => setRefusal(null), [doc]);
  const view = useMemo(() => roundPinView(doc, board.id, tenon.id), [doc, board.id, tenon.id]);
  const suggested = suggestedRoundPin(tenon, units); // the tenon alone: nothing planned per render (fu 1110 (f))
  if (view === null) return null;
  const stored = view.stored;
  const send = (patch: Partial<RoundPinSpec>) => (stored === null ? null : setRoundPin(board.id, tenon.id, { ...stored, ...patch }));
  const fromNone = (diameter: number) => {
    const d = defaultRoundPin(useStore.getState().doc, board.id, tenon.id, units);
    return d === null ? null : setRoundPin(board.id, tenon.id, { ...d, diameter });
  };
  // A pin on the tenon half alone (fu 1110 (e)) shows its size, so None is a change that clears it.
  const current = stored?.diameter ?? tenon.pinDiameter;
  const list = roundPinDiameters(units);
  const listed = current === undefined || list.some((d) => Math.abs(d - current) <= EPS) ? [...list] : [...list, current].sort((x, y) => x - y);
  const shown = current === undefined ? '' : String(listed.find((d) => Math.abs(d - current) <= EPS));
  // A stopped pin (fu 1106, staked pins spec K9) shows each side's stop for the STORED pin (fu 1116 (b): its diameter and place,
  // `roundPinView`'s sides); a through pin, the part's length.
  const stopped = stored?.depth !== undefined;
  // fu 1115 (A3): the CURRENT side's option shows the stored (typed) stop; every other side, its stop for the stored pin.
  const isCurrent = (s: (typeof view.sides)[number]) => stored !== null && s.across === stored.across && s.from === stored.from;
  const lengthOf = (s: (typeof view.sides)[number]) => formatLength(!stopped ? s.length
    : isCurrent(s) ? stored!.depth! : s.stoppedLength ?? s.length, units);
  const sideOf = (across: RoundPinSpec['across'], from: RoundPinSpec['from']) => view.sides.find((s) => s.across === across && s.from === from);
  // `Pin runs` on a joint whose current side can stop, or whose pin is stopped already.
  const canStop = stored !== null && (stopped || sideOf(stored.across, stored.from)?.stoppedLength !== undefined);
  return (
    <div className="field-grid field-grid-2" role="group" aria-label={PT.heading}>
      <div className="field field-wide">
        <label htmlFor={pinId}>{PT.pin}</label>
        <select id={pinId} className="input" value={shown}
          onChange={(e) => setRefusal(e.target.value === '' ? setRoundPin(board.id, tenon.id, null)
            : stored === null ? fromNone(Number(e.target.value)) : send({ diameter: Number(e.target.value) }))}>
          <option value="">{PT.none}</option>
          {listed.map((d) => <option key={d} value={String(d)}>{drawborePinOption(formatLength(d, units), Math.abs(d - suggested) <= EPS)}</option>)}
        </select>
      </div>
      {stored !== null && <DimensionField label={PT.at} value={stored.at} units={units} onCommit={(at) => send({ at }) ?? undefined} />}
      {stored !== null && !view.noDraw && <DimensionField label={PT.draw} value={stored.draw} units={units} onCommit={(draw) => send({ draw }) ?? undefined} />}
      {stored !== null && (
        <div className="field field-wide">
          <label htmlFor={fromId}>{PT.from}</label>
          <select id={fromId} className="input" value={`${stored.across} ${stored.from}`}
            onChange={(e) => {
              const [across, from] = e.target.value.split(' ') as [RoundPinSpec['across'], RoundPinSpec['from']];
              // A stopped pin moved to another side takes that side's stop for the stored pin (through where it has no room).
              setRefusal(send(stopped ? { across, from, depth: sideOf(across, from)?.stoppedLength } : { across, from }));
            }}>
            {view.sides.map((s) => <option key={`${s.across} ${s.from}`} value={`${s.across} ${s.from}`}>{roundPinSideOption(s.across, s.from, lengthOf(s), stopped && (isCurrent(s) || s.stoppedLength !== undefined))}</option>)}
          </select>
        </div>
      )}
      {stored !== null && canStop && (
        <div className="field">
          <label htmlFor={runsId}>{DT.runs}</label>
          <select id={runsId} className="input" value={stopped ? 'stopped' : 'through'}
            onChange={(e) => setRefusal(send({ depth: e.target.value === 'stopped' ? sideOf(stored.across, stored.from)?.stoppedLength : undefined }))}>
            <option value="through">{DT.through}</option>
            <option value="stopped">{DT.stopped}</option>
          </select>
        </div>
      )}
      {stored !== null && stored.depth !== undefined && <DimensionField label={DT.depth} value={stored.depth} units={units} onCommit={(depth) => send({ depth }) ?? undefined} />}
      {/* Fu 1108 (spec D4): the pegs' wood, stored on the socket row; `send` carries it on every re-pin. */}
      {stored !== null && (
        <div className="field field-wide">
          <label htmlFor={pegId}>{PT.pegWood}</label>
          <select id={pegId} className="input" value={stored.pegMaterial !== undefined && catalog.ids.includes(stored.pegMaterial) ? stored.pegMaterial : ''}
            onChange={(e) => setRefusal(send({ pegMaterial: e.target.value === '' ? undefined : e.target.value }))}>
            <option value="">{PT.pegSame}</option>
            {catalog.ids.filter((id) => materialKind(id) === 'solid').map((id) => <option key={id} value={id}>{catalog.label(id)}</option>)}
          </select>
        </div>
      )}
      {/* fu 1072's note, as the rect block: unpicked pegs take the socketed part's wood, and a sheet cannot be split into pegs. */}
      {stored !== null && stored.pegMaterial === undefined && materialKind(view.socketMaterial) !== 'solid' && (
        <p className="field-note field-wide" role="status">{pegSheetNote(catalog.label(view.socketMaterial))}</p>
      )}
      {refusal && <p className="field-error field-wide" role="alert">{refusal}</p>}
      {view.state !== null && <p className="field-note field-wide" role={view.state.state === 'pinned' || view.state.state === 'drawbored' ? undefined : 'status'}>{`${cap(roundPinText(view.state, units))}.`}</p>}
    </div>
  );
}

/** One stored tenon's controls (every hook above every branch: AngleCuts' crash class). */
function TenonControls({ board, tenon, seatedIn, acrossGrain, squareness }: { board: Board; tenon: RoundTenon; seatedIn: string | null; acrossGrain: string | null; squareness: Squareness | null }) {
  const doc = useStore((s) => s.doc);
  const units = doc.units;
  const updateTenon = useStore((s) => s.updateTenon);
  const removeTenon = useStore((s) => s.removeTenon);
  // Every refusal is the store's (decided before edit(): refused only when the edit ADDS a fault), returned to the field
  // as ITS error, the typed text and focus kept (DimensionField's contract, holes ruling R7). Every stored key rides the edit
  // (fu 1099 (b): a stretcher's typed depth and the wedge group were dropped by a diameter edit); a patch's `undefined` clears one.
  const attempt = (patch: Partial<Omit<RoundTenon, 'id' | 'end'>>): string | undefined => {
    const { id: _id, ...stored } = tenon;
    return updateTenon(board.id, tenon.id, { ...stored, ...patch }) ?? undefined;
  };
  const [wedgeError, setWedgeError] = useState<string | null>(null);
  useEffect(() => setWedgeError(null), [board]);
  const [pinError, setPinError] = useState<string | null>(null);
  useEffect(() => setPinError(null), [board]);
  const wedgesId = useId();
  const spreadId = useId();
  const woodId = useId();
  const catalog = useMemo(() => catalogOf(doc), [doc]);
  const wedged = tenon.wedges !== undefined;
  // Fu 1099 (b) (spec §9): a new wedge's defaults, the rect tenon's (kerf depth 3/4 of the tenon rounded DOWN to the grid, kerf
  // 1/16" or 2 mm), spreading along the seated through receiver's grain (`wedgeSquareTo`).
  const addWedge = () => attempt({
    wedges: 1, wedgeDepth: floorToGrid(tenon.length * 0.75, units), wedgeKerf: isMetric(units) ? mm(2) : 1 / 16,
    ...(wedgeSquareTo(flatDocument(doc).boards, board, tenon) ?? { wedgeSpread: 'width' }),
  });
  // Fu 1099 (h) (spec §9): square to the receiver's grain: BOTH keys in ONE write (one undo step); a square result drops the turn.
  const squareUp = () => setWedgeError(((): string | undefined => {
    const sq = wedgeSquareTo(flatDocument(doc).boards, board, tenon);
    return sq === null ? undefined : attempt({ wedgeAngle: undefined, ...sq });
  })() ?? null);
  const clearWedge = () => attempt({ wedges: undefined, wedgeDepth: undefined, wedgeKerf: undefined, wedgeSpread: undefined, wedgeMaterial: undefined, wedgeFat: undefined });
  const kerf = tenon.wedgeKerf ?? 0;
  const parseFat = (t: string) => { const n = parseLength(t, units); return n !== null && n > kerf ? n : null; };
  // A fault the stored tenon already has (a later resize, or a feature added in its zone, caused it): KEPT, noted, and the
  // tenon builds nothing until it is fixed (spec §7) — this note is what says so.
  const kept = useMemo(() => tenonFaults(board, tenon), [board, tenon]);
  // Fu 478 (fitted shoulders spec F11): a sloped shoulder on a part that is no stretcher now. On a stretcher the Shoulders select
  // re-fits it instead: squaring it here would run it into the leg.
  const loose = useMemo(() => slopedShoulder(tenon) && stretcherOf(worldParts(doc), board) === null, [doc, board, tenon]);
  return (
    <>
      <div className="field-grid field-grid-2">
        {/* Fu 449 (tapered sockets spec §8): a tapered tenon's diameter is the shoulder's. */}
        <DimensionField label={tenon.taper !== undefined ? 'Diameter at the shoulder' : 'Diameter'} value={tenon.diameter} units={units} format={(v) => tenonDiameterText(tenon, v, units)}
          onCommit={(diameter) => attempt({ diameter })} />
        <DimensionField label="Length" value={tenon.length} units={units} onCommit={(length) => attempt({ length })} />
        {/* Fu 449: a reamed tenon's included angle; 0 (or blank) is straight (the store writes no key). */}
        <AngleField label="Taper" value={tenon.taper ?? 0} min0 onCommit={(taper) => attempt({ taper })} />
        <div className="field">
          <label htmlFor={wedgesId}>{TF.wedges}</label>
          <select id={wedgesId} className="input" value={wedged ? 1 : 0}
            onChange={(e) => setWedgeError((Number(e.target.value) === 0 ? clearWedge() : addWedge()) ?? null)}>
            <option value={0}>{WEDGES_NONE}</option>
            <option value={1}>1</option>
          </select>
        </div>
        {wedged && (
          <>
            <DimensionField label={TF.wedgeDepth} value={tenon.wedgeDepth!} units={units} onCommit={(wedgeDepth) => attempt({ wedgeDepth })} />
            <DimensionField label={TF.wedgeKerf} value={tenon.wedgeKerf!} units={units} onCommit={(wedgeKerf) => attempt({ wedgeKerf })} />
            <div className="field">
              <label htmlFor={spreadId}>{WEDGE_SPREAD_LABEL}</label>
              <select id={spreadId} className="input" value={tenon.wedgeSpread}
                onChange={(e) => setWedgeError(attempt({ wedgeSpread: e.target.value as 'width' | 'thickness', wedgeAngle: undefined }) ?? null)}>
                {(['width', 'thickness'] as const).map((s) => <option key={s} value={s}>{WEDGE_SPREAD_OPTION[s]}</option>)}
              </select>
            </div>
            <AngleField label={WEDGE_TURN_LABEL} value={tenon.wedgeAngle ?? 0} min={-90} max={90} invalid={WEDGE_TURN_BOUND}
              onCommit={(wedgeAngle) => attempt({ wedgeAngle })} />
            <div className="field">
              <label htmlFor={woodId}>{TF.wedgeMaterial}</label>
              <select id={woodId} className="input" value={tenon.wedgeMaterial !== undefined && catalog.ids.includes(tenon.wedgeMaterial) ? tenon.wedgeMaterial : ''}
                onChange={(e) => setWedgeError(attempt({ wedgeMaterial: e.target.value === '' ? undefined : e.target.value }) ?? null)}>
                <option value="">{WEDGE_WOOD_SAME}</option>
                {woodIds(catalog).map((m) => <option key={m} value={m}>{catalog.label(m)}</option>)}
              </select>
            </div>
            <AutoField label={TF.wedgeFat} value={tenon.wedgeFat ?? null} show={(v) => formatLength(v, units)} parse={parseFat} error={WEDGE_FAT_ERROR}
              onCommit={(n) => setWedgeError(attempt({ wedgeFat: n ?? undefined }) ?? null)} onErrorChange={() => {}} />
          </>
        )}
      </div>
      {wedgeError && <p className="field-error" role="alert">{wedgeError}</p>}
      {acrossGrain !== null && <p className="field-note">{roundWedgeAcrossGrainNote(acrossGrain)}</p>}
      {wedged && squareness !== null && (squareness.off <= 0.5
        ? <p className="field-note">{squareNoteText(squareness.receiver)}</p>
        : <div className="row"><button onClick={squareUp}>{squareButtonText(squareness.receiver)}</button></div>)}
      <p className="field-note">{`Shoulder ${formatLength(shoulderFromFarEnd(board, tenon), units)} from the ${endWords(board, other(tenon.end)).phrase}${shoulderSlopeWords(tenon)}`}</p>
      {seatedIn !== null && <p className="field-note">{`Seated in ${seatedIn}'s socket.`}</p>}
      {seatedIn !== null && <RoundPin board={board} tenon={tenon} />}
      {/* Fu 1110 (d): a pin left on an unseated tenon is cleared here (the Pin block shows only on a seated one). */}
      {seatedIn === null && hasRoundPin(tenon) && (
        <div className="row"><button onClick={() => setPinError(attempt({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined }) ?? null)}>{PT.remove}</button></div>
      )}
      {loose && <div className="row"><button onClick={() => setPinError(attempt({ slopeWidth: undefined, slopeThickness: undefined }) ?? null)}>{SQUARE_THE_SHOULDER}</button></div>}
      {pinError && <p className="field-error" role="alert">{pinError}</p>}
      {kept.length > 0 && (
        <p className="field-note" role="status">{tenonFaultText(kept[0]!)}{kept.length > 1 ? ` (and ${kept.length - 1} more)` : ''}</p>
      )}
      <div className="row">
        <button onClick={() => removeTenon(board.id, tenon.id)}>Remove</button>
      </div>
    </>
  );
}

/** One end's row: its tenon's controls, or Add round tenon with the spec §4 default. */
function TenonEnd({ board, end, seatedIn, acrossGrain, squareness }: { board: Board; end: End; seatedIn: string | null; acrossGrain: string | null; squareness: Squareness | null }) {
  const units = useStore((s) => s.doc.units);
  const addTenon = useStore((s) => s.addTenon);
  const [error, setError] = useState<string | null>(null);
  // A refusal belongs to the part AS IT WAS when it was made: any change to the part object (another part, an edit, an
  // undo) retires it. A refused Add leaves the part object untouched, so its own alert stays.
  useEffect(() => setError(null), [board]);
  const tenon = tenonAt(board, end);
  const words = endWords(board, end);
  const metric = isMetric(units);
  // The default (spec §4); one the store would refuse on this part is withheld, not added and then refused (AngleCuts'
  // precedent), and the row says why with the ONE fault text. Memoised per part object and units: Properties re-renders
  // on every store change, and each step down is a full `tenonFaults`.
  const { proposal, withheld } = useMemo(() => {
    if (tenonAt(board, end)) return { proposal: null, withheld: null };
    const p = defaultTenon(board, end, metric);
    if (p === null) return { proposal: null, withheld: tenonFaultText({ kind: 'too-wide' }) };
    const f = tenonFaults(board, { id: '__default', ...p })[0];
    return { proposal: p, withheld: f ? tenonFaultText(f) : null };
  }, [board, end, metric]);
  return (
    <div className="cut" role="group" aria-label={`${words.title} tenon`}>
      <div className="cut-head"><span className="cut-label">{words.title}</span></div>
      {tenon
        ? <TenonControls board={board} tenon={tenon} seatedIn={seatedIn} acrossGrain={acrossGrain} squareness={squareness} />
        : withheld !== null
          ? <p className="field-note">{withheld}</p>
          : <button className="add-cut" onClick={() => setError(addTenon(board.id, end, proposal!.diameter, proposal!.length))}>Add round tenon</button>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

/**
 * The Round tenons section (round tenons spec §4), after Holes: one row per end of the part's length. Every decision is
 * the store's (`addTenon`, `updateTenon`, `removeTenon`) over the ONE fault decider (`tenonFaults`); the words are
 * `tenonText.ts`'. Seated comes from `tenonJoints` over the flat document, in a memo over the document (never a selector
 * returning an array, inv 43's lesson).
 */
export function RoundTenons({ board }: { board: Board }) {
  const doc = useStore((s) => s.doc);
  const seated = useMemo(() => {
    const out = new Map<string, string>();
    if (!board.tenons) return out;
    const flat = flatDocument(doc);
    for (const j of tenonJoints(flat)) {
      if (flat.boards[j.a]?.id === board.id) out.set(j.tenon, flat.boards[j.b]!.name);
    }
    return out;
  }, [doc, board]);
  // Fu 1099 (b) (spec §7): a wedge spreading across its through receiver's grain (`roundWedgeGrainRisks`, THE rule), the
  // receiver's display name per tenon; one scan per document, none on a part with no wedged tenon.
  const wedged = board.tenons?.some((t) => t.wedges !== undefined) ?? false;
  const acrossGrain = useMemo(() => {
    const out = new Map<string, string>();
    if (!wedged) return out;
    const boards = flatDocument(doc).boards;
    const names = displayNames(doc);
    for (const [k, i] of roundWedgeGrainRisks(boards)) out.set(k, names.get(boards[i]!.id) ?? boards[i]!.name);
    return out;
  }, [doc, wedged]);
  // Fu 1099 (h) (spec §9): how far each wedged tenon's kerf is from square to its seated through receiver's grain (`kerfOffSquare`).
  const squareness = useMemo(() => {
    const out = new Map<string, Squareness>();
    if (!wedged) return out;
    const boards = flatDocument(doc).boards;
    const names = displayNames(doc);
    // The part is always in the flat document here, so the fallback is only a type-level guard.
    const self = boards.find((b) => b.id === board.id) ?? board;
    for (const t of board.tenons ?? []) {
      if (t.wedges === undefined) continue;
      const k = kerfOffSquare(boards, self, t);
      if (k) out.set(relationKey(board.id, t.id), { off: k.off, receiver: names.get(boards[k.receiver]!.id) ?? boards[k.receiver]!.name });
    }
    return out;
  }, [doc, board, wedged]);
  const count = board.tenons?.length ?? 0;
  return (
    <>
      <h3>Round tenons{count > 0 && <span className="h3-count"> · {count}</span>}</h3>
      {ENDS.map((end) => {
        const t = tenonAt(board, end);
        return <TenonEnd key={end} board={board} end={end} seatedIn={t ? seated.get(t.id) ?? null : null} acrossGrain={t ? acrossGrain.get(relationKey(board.id, t.id)) ?? null : null} squareness={t ? squareness.get(relationKey(board.id, t.id)) ?? null : null} />;
      })}
    </>
  );
}
