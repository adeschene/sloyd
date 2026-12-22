import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store/store';
import { isSheetGood, pocketCells, cutShape, storedAsShape, cutRemovesNothing, findTenons, positionAxisOf, linkPlan, postureRefusal, turnRefusal, heightRefusal, storageKey, mirroredAt, worldParts, catalogOf, pickerLibrary, materialKind, instanceAt, parentPath, placementsOf, instanceRefs, containerAt, partAt, isShaped, flatDocument, selectionWeight } from '../document/document';
import { degreesOf, planAngle } from '../document/lean';
import { looseJointsOf } from '../document/looseTenons';
import { weightSentence } from '../document/cutlist';
import { selectionHardwareWeight, withHardware } from '../document/weight';
import { DimensionField } from './DimensionField';
import { NameField } from './NameField';
import { AngleField } from './AngleField';
import { ActionBar, COPY_IN_ROW } from './ActionBar';
import { EditLock } from './EditLock';
import { formatLength } from '../units/length';
import type { Units } from '../units/length';
import { NOMINAL_SECTIONS, nominalName } from '../units/nominal';
import { AngleCuts } from './AngleCuts';
import { Holes } from './Holes';
import { RoundTenons } from './RoundTenons';
import { RectTenons } from './RectTenons';
import { Lean } from './Lean';
import { GlueUp } from './GlueUp';
import { BoxJointMisfitNotes, BoxJointOverlapNotes, BoxJointsSection } from './BoxJoints';
import { DovetailsPart, DovetailsSection } from './Dovetails';
import { MiterSlotsPart, SplineMiters } from './SplineMiters';
import { KeyMiters, MiterKeysPart } from './KeyMiters';
import { DowelMiters } from './DowelMiters';
import { BiscuitMiters } from './BiscuitMiters';
import { BiscuitJoints, FaceSlotsPart } from './BiscuitJoints';
import { LooseTenons } from './LooseTenons';
import { PanelFrame } from './PanelFrame';
import { SlidingDovetails, SlidingHalfNotes } from './SlidingDovetails';
import { undercutWords } from '../document/slidingDovetailText';
import { CamJointReadout, CamJointSection } from './CamJoint';
import { StretcherReadout, StretcherSection } from './Stretcher';
import type { AddedStretcher } from './Stretcher';
import { ApronReadout, ApronSection } from './Apron';
import { FalseFront } from './FalseFront';
import type { AddedApron } from './Apron';
import { Curves } from './Curves';
import { Profiles } from './Profiles';
import { Banding } from './Banding';
import { Hardware, SelectionHardware } from './Hardware';
import { AlignSection } from './AlignSection';
import { StretchSection } from './StretchSection';
import { railsPair } from '../document/stretchers';
import type { BandType, CustomMaterial, HardwareType, MaterialKind, Rotation, Posture, Grain, Board, Cut, Dimension, Region } from '../document/document';

const NO_NOTES: readonly string[] = [];

const DIMENSION_LABEL: Record<Dimension, string> = {
  length: 'Length',
  width: 'Width',
  thickness: 'Thickness',
};

/** A sliding dovetail's socket (sliding dovetails spec S6): what it is, and Remove. Its numbers are its tail's, so none is edited here. */
function SocketRow({ board, cut, units, solids }: { board: Board; cut: Cut; units: Units; solids: Region[] }) {
  const removeSlidingHalf = useStore((s) => s.removeSlidingHalf);
  const [error, setError] = useState<string | null>(null);
  const word = cutShape(board, cut, solids).word;
  const f = (n: number) => formatLength(n, units);
  return (
    <div className="cut">
      <div className="cut-head">
        <span className="cut-label">{word}</span>
        <button className="cut-remove" aria-label={`Remove cut (${word}, offset ${f(cut.offset)})`} onClick={() => setError(removeSlidingHalf(board.id, cut.id))}>✕</button>
      </div>
      <p className="field-note">{`${f(cut.width)} wide at the face, ${f(cut.depth)} deep, ${undercutWords(cut.undercut!)}`}</p>
      <SlidingHalfNotes boardId={board.id} featureId={cut.id} />
      {error !== null && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

/**
 * One cut's controls. A component of its own — rather than an inline `.map`
 * body in `Properties` — so its "would remove the whole board" error lives in
 * state keyed to the cut's own lifetime via `key={cut.id}`: it is cleared by
 * unmount whenever the cut is removed or the board changes (Properties
 * remounts via `key={board.id}`), so a stale error can never resurface on a
 * different cut, or on this one after a selection round-trip.
 */
function CutRow({ board, cut, units, solids }: { board: Board; cut: Cut; units: Units; solids: Region[] }) {
  const updateCut = useStore((s) => s.updateCut);
  const removeCut = useStore((s) => s.removeCut);
  const [error, setError] = useState<string | null>(null);
  const tenon = findTenons(board).some((t) => t.cutIds.includes(cut.id));
  const shape = cutShape(board, cut, solids);
  const word = tenon ? 'tenon shoulder' : shape.word;
  // Cut-storage spec §3.3: offered only where the sheet prints THIS cut's own
  // line (not a tenon's shoulder) and reads it running the other way.
  // And only where the re-store is accepted: `storedAsShape` hands back the
  // same object when the sheet would read the result differently, and a button
  // that changes nothing would leave an undo entry that does nothing (inv 4).
  // Nor where only the tie's final default chose the direction (fu 198).
  const restored = !tenon && !cutRemovesNothing(board, cut) && cut.across !== shape.run && !shape.runByDefault
    ? storedAsShape(board, cut, solids)
    : cut;
  const sideways = restored !== cut;
  // Ruling R7, applied to the cut rows (code review R13, P10 (g); the user's ruling 2026-11-24): a TYPED field owns its
  // refusal — `field()` returns the sentence to DimensionField, which shows it as the field's own error and keeps the typed
  // text and focus, until that field's next successful commit, an external change of its value, or Escape; no sibling's
  // success clears it. A select or button shows its refusal on the row (`set()`; the control stays on the stored value).
  // The fields were once keyed on a refusal counter and remounted, discarding the typed text.

  const pos = positionAxisOf(cut.face, cut.across);
  const posDim = board[pos];
  const faceDim = board[cut.face];
  const acrossDim = board[cut.across];

  // Computed from the POST-patch cut. Nothing clamps a cut (the loader keeps
  // one a shrink left out of range, code review R4 (C)), so a cut can be out of
  // range (e.g. shrinking `face` after adding the cut). `>=`/`<=` therefore
  // refuses everything the loader's own removes-all-stock test would drop, on
  // the clipped box, not just the exact edge.
  const wouldRemoveAll = (patch: Partial<Cut>) => {
    const next = { ...cut, ...patch };
    const p = positionAxisOf(next.face, next.across);
    return next.depth >= board[next.face] &&
           next.offset <= 0 &&
           next.width >= board[p] &&
           next.stopMin <= 0 &&
           next.stopMax <= 0;
  };

  // A stop pair meeting or passing across the whole `across` dimension leaves
  // no cut. Each stop field's max refuses a sum OVER the length, but equality
  // is a value DimensionField allows — so this is needed beside it, not
  // instead of it. Post-patch, like wouldRemoveAll, and for the same reason.
  const wouldLeaveNoCut = (patch: Partial<Cut>) => {
    const next = { ...cut, ...patch };
    return next.stopMin + next.stopMax >= board[next.across];
  };

  // The error is cleared eagerly on any accepted patch (below), but that only
  // covers changes that go through THIS row's own `set()`. An undo, or a
  // board dimension growing via the Dimensions section above, changes `cut`
  // or `board` without ever calling `set()` here — with no invalidation path
  // of its own, a stale error would otherwise outlive the condition it
  // describes indefinitely, survivable only by unmounting (removing the cut,
  // or switching boards and back). Keyed on exactly what `wouldRemoveAll` and
  // `wouldLeaveNoCut` read, so it re-checks whenever any of that changes.
  useEffect(() => {
    if (error && !wouldRemoveAll({}) && !wouldLeaveNoCut({})) setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cut.face, cut.across, cut.offset, cut.width, cut.depth, cut.stopMin, cut.stopMax,
      board.length, board.width, board.thickness]);

  const acrossRef = useRef<HTMLSelectElement>(null);

  /** The patch's refusal, or null once it is stored. */
  const attempt = (patch: Partial<Cut>): string | null => {
    if (wouldRemoveAll(patch)) return 'That would remove the whole board.';
    // Only a transition INTO the no-cut state is refused. A board shrink can
    // leave a cut with no length already; refusing every edit then would lock
    // the row, since even stopMax -> 0 still leaves the pair crossing.
    if (wouldLeaveNoCut(patch) && !wouldLeaveNoCut({})) return 'That would leave no cut.';
    // The store's own refusal (dovetails spec §3.6: a cut reaching a dovetailed end), as the two refusals above.
    return updateCut(board.id, cut.id, patch);
  };
  /** A select or button: its refusal is the row's (the control stays on the stored value); an accepted patch clears it. */
  const set = (patch: Partial<Cut>) => setError(attempt(patch));
  /** A typed field: its refusal is the FIELD's own (R7); an accepted patch clears the row's. */
  const field = (patch: Partial<Cut>): string | undefined => {
    const refused = attempt(patch);
    if (refused === null) setError(null);
    return refused ?? undefined;
  };

  /**
   * Adjust offset/width/depth for a new face/across pair, changing only what
   * the new axis actually makes illegal. A prior version of this function
   * recomputed all three unconditionally from addCut's formula, which fixed
   * the unsatisfiable-field bug (below) but introduced a worse one: it threw
   * away perfectly legal numbers on every face/across change, even when
   * nothing about them was actually wrong — silently overwriting what the
   * user typed, which is precisely what refusing-rather-than-clamping and
   * DimensionField's `dirty` guard both exist to avoid elsewhere in this
   * panel.
   *
   * So: clamp only when a value is no longer legal, and prefer a clamp over
   * a reset — a clamped number is closer to the user's intent than a
   * recomputed default. Clamp order: offset into [0, newPosDim] first, then
   * width into [0, newPosDim - offset]; clamping width first would let an
   * already-out-of-range offset eat into it twice. (This is the panel's own
   * clamp, on an axis change; the loader clamps nothing since R4 (C).)
   *
   * The one case that is NOT a clamp: if offset was clamped all the way to
   * newPosDim (the old offset was at or past the new axis's full length),
   * there is zero room left for ANY positive width — clamping alone cannot
   * produce a legal cut here, only a fresh position can. That is exactly
   * the unsatisfiable-field bug this function was first written to fix
   * (switching `face` from `thickness` to `length` on the default cut moves
   * the position axis from 24" down to 0.75", and the old offset of 6" has
   * nowhere left to go). Falling back to addCut's own quarter-of-the-axis
   * formula there is deliberate and narrow, not the general rule.
   *
   * The stops are the exception that resets rather than clamps (see the return).
   */
  const repositionForAxes = (face: Dimension, across: Dimension): Partial<Cut> => {
    const newPosDim = board[positionAxisOf(face, across)];
    const newFaceDim = board[face];

    let offset = Math.min(cut.offset, newPosDim);
    let width = Math.min(cut.width, newPosDim - offset);
    if (width <= 0) {
      offset = newPosDim / 4;
      width = Math.min(0.75, newPosDim / 4);
    }
    const depth = Math.min(cut.depth, newFaceDim);

    // The stops measure along `across`. A new `across` makes them numbers
    // along a different dimension that describe nothing, so they RESET —
    // unlike offset/width/depth, which keep meaning on their own axes and are
    // clamped. Same `across`: kept, and still legal.
    return {
      face, across, offset, width, depth,
      ...(across === cut.across ? {} : { stopMin: 0, stopMax: 0 }),
    };
  };

  // Changing `face` to whatever `across` currently holds would leave
  // `across` naming the same dimension twice, so it moves in the same
  // edit — the select is never rendered holding a value it has no option
  // for (the rule follow-up 46 arrived at for grain on sheet goods).
  const setFace = (face: Dimension) => {
    const across = face === cut.across ? positionAxisOf(face, cut.face) : cut.across;
    set(repositionForAxes(face, across));
  };

  return (
    <div className="cut">
      <div className="cut-head">
        <span className="cut-label">{word}</span>
        <button
          className="cut-remove"
          aria-label={`Remove cut (${word}, offset ${formatLength(cut.offset, units)})`}
          onClick={() => removeCut(board.id, cut.id)}
        >
          ✕
        </button>
      </div>

      {/* Kept rather than dropped, so growing the board back restores the
          joint; the cut list leaves it out meanwhile (follow-up 178). The loader
          keeps it too (code review R4 (C)), so the note says it stays. */}
      {cutRemovesNothing(board, cut) && (
        <p className="field-note" role="status">
          This cut no longer fits the part and removes nothing. It comes back if the part grows
          back to fit it.
        </p>
      )}

      {sideways && (
        <div className="field-note" role="status">
          <p>The cut list reads this cut as running across the {shape.run}.</p>
          {/* The button unmounts once the cut matches, so focus moves to the
              field the click just changed rather than dropping to <body>. */}
          <button onClick={() => { set(restored); acrossRef.current?.focus(); }}>
            Match the cut list
          </button>
        </div>
      )}

      <div className="field-grid field-grid-2">
      <div className="field">
        <label htmlFor={`face-${cut.id}`}>Cut into</label>
        <select id={`face-${cut.id}`} className="input" value={cut.face}
          onChange={(e) => setFace(e.target.value as Dimension)}>
          <option value="thickness">Face</option>
          <option value="width">Edge</option>
          <option value="length">End</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor={`from-${cut.id}`}>From</label>
        <select id={`from-${cut.id}`} className="input" value={cut.from}
          onChange={(e) => set({ from: e.target.value as Cut['from'] })}>
          <option value="min">Near side</option>
          <option value="max">Far side</option>
        </select>
      </div>

      {/* Full row, so the two stops share the next one (spec §4.4). */}
      <div className="field field-wide">
        <label htmlFor={`across-${cut.id}`}>Runs across</label>
        <select id={`across-${cut.id}`} ref={acrossRef} className="input" value={cut.across}
          onChange={(e) => set(repositionForAxes(cut.face, e.target.value as Dimension))}>
          {(['length', 'width', 'thickness'] as Dimension[])
            .filter((d) => d !== cut.face)
            .map((d) => (
              <option key={d} value={d}>{DIMENSION_LABEL[d]}</option>
            ))}
        </select>
      </div>

      <DimensionField label="Stop short — near end" units={units}
        value={cut.stopMin} min={0} max={Math.max(0, acrossDim - cut.stopMax)}
        onCommit={(v) => field({ stopMin: v })} />
      <DimensionField label="Stop short — far end" units={units}
        value={cut.stopMax} min={0} max={Math.max(0, acrossDim - cut.stopMin)}
        onCommit={(v) => field({ stopMax: v })} />

      {/* offset + width <= posDim, refused from either field (fu 53): an offset past `posDim - width` would leave the
          width field's max at 0, refusing every value until the offset came back. */}
      <DimensionField label="From the end" units={units} value={cut.offset}
        min={0} max={Math.max(0, posDim - cut.width)} onCommit={(v) => field({ offset: v })} />
      <DimensionField label="Cut width" units={units} value={cut.width}
        max={Math.max(0, posDim - cut.offset)} onCommit={(v) => field({ width: v })} />
      <DimensionField label="Depth" units={units} value={cut.depth}
        max={faceDim} onCommit={(v) => field({ depth: v })} />
      </div>

      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

/**
 * The Posture select. Its own component so its refusal lives in state tied to
 * the selected part's lifetime: Properties' root div is keyed on the part, so a
 * selection change remounts this and the message cannot outlive its part, as
 * with CutRow's error. The store refuses the same patch through the same
 * decider (`postureRefusal`), so the two cannot disagree; the select is
 * controlled, so a refused choice snaps back to the stored posture. The
 * message is shown only while the attempted posture is still refused, so an
 * Unlink or an undo clears it without an effect.
 */
function PostureField({ board }: { board: Board }) {
  const updateBoard = useStore((s) => s.updateBoard);
  const [attempt, setAttempt] = useState<Posture | null>(null);
  const error = useStore((s) => (attempt === null ? null : postureRefusal(s.doc, [board.id], attempt)));
  return (
    <>
      <div className="field">
        <label htmlFor="posture">Posture</label>
        <select id="posture" className="input" value={board.posture}
          onChange={(e) => {
            const next = e.target.value as Posture;
            if (postureRefusal(useStore.getState().doc, [board.id], next) !== null) { setAttempt(next); return; }
            setAttempt(null);
            updateBoard(board.id, { posture: next });
          }}>
          <option value="flat">Flat</option>
          <option value="on-edge">On edge</option>
          <option value="upright">Upright</option>
        </select>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}

/**
 * The Position fields (fu 1125, linked-height spec D3): shaped as `TurnField`. A typed move of a linked, seated leg with fitted ends
 * is refused (`heightRefusal`, the store's own decider): nothing is written, so the field settles on the STORED value (inv 5), and
 * the sentence shows under the fields while the attempt is still refused.
 */
function PositionFields({ board, units }: { board: Board; units: Units }) {
  const updateBoard = useStore((s) => s.updateBoard);
  const [attempt, setAttempt] = useState<[number, number, number] | null>(null);
  const error = useStore((s) => (attempt === null ? null : heightRefusal(s.doc, [board.id], attempt)));
  const setPos = (axis: 0 | 1 | 2) => (v: number) => {
    const position = [...board.position] as [number, number, number];
    position[axis] = v;
    if (heightRefusal(useStore.getState().doc, [board.id], position) !== null) { setAttempt(position); return; }
    setAttempt(null);
    updateBoard(board.id, { position });
  };
  return (
    <>
      <div className="field-grid field-grid-3">
      <DimensionField label="X" units={units} allowNegative value={board.position[0]} onCommit={setPos(0)} />
      <DimensionField label="Y" units={units} allowNegative value={board.position[1]} onCommit={setPos(1)} />
      <DimensionField label="Z" units={units} allowNegative value={board.position[2]} onCommit={setPos(2)} />
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}

/**
 * The Turn select (fu 1120 (c)): shaped as `PostureField`, for the same reasons. A linked leaning part's Turn is refused
 * (`turnRefusal`, the store's own decider), the select snapping back, the sentence shown while the attempt is still refused.
 */
function TurnField({ board }: { board: Board }) {
  const updateBoard = useStore((s) => s.updateBoard);
  const [attempt, setAttempt] = useState<Rotation | null>(null);
  const error = useStore((s) => (attempt === null ? null : turnRefusal(s.doc, [board.id], attempt)));
  return (
    <>
      <div className="field">
        <label htmlFor="turn">Turn</label>
        <select id="turn" className="input" value={board.rotation}
          onChange={(e) => {
            const next = Number(e.target.value) as Rotation;
            if (turnRefusal(useStore.getState().doc, [board.id], next) !== null) { setAttempt(next); return; }
            setAttempt(null);
            updateBoard(board.id, { rotation: next });
          }}>
          <option value={0}>0°</option>
          <option value={90}>90°</option>
          <option value={180}>180°</option>
          <option value={270}>270°</option>
        </select>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}

/**
 * A level part's angle in plan past its Turn (diagonal stretchers spec D7), the same way round. Past 45° the part takes the next
 * quarter turn and stores the rest (`planAngle`), so the two fields always read back as one angle. The part turns about its centre.
 */
function PlanAngleField({ board }: { board: Board }) {
  const updateBoard = useStore((s) => s.updateBoard);
  return (
    <>
      <AngleField label="Angle in plan" value={board.swing === undefined ? 0 : degreesOf(board.swing)} min={-90} max={90}
        invalid="Type an angle between −90° and 90°."
        onCommit={(deg) => {
          const to = planAngle(board.rotation + deg);
          if (to.rotation === board.rotation && to.swing === board.swing) return;
          updateBoard(board.id, to);
        }} />
      {board.swing !== undefined && <p className="field-note">Position is the part before this angle; it turns about its centre.</p>}
    </>
  );
}

/**
 * The value every part holds, or null when they differ. EXACT comparison of
 * stored values: two thicknesses that both display 11/16" but are stored as
 * 0.7 and 0.6875 are mixed, because showing "11/16" would claim they agree
 * when they do not (stored values are exact; display rounds — invariant 5).
 */
function shared<T>(boards: Board[], read: (b: Board) => T): T | null {
  const first = read(boards[0]!);
  return boards.every((b) => read(b) === first) ? first : null;
}

/**
 * Properties for two or more selected parts (multi-select spec §4.4): Length,
 * Width, Thickness, Grain and Material, plus Duplicate and Delete. No name,
 * position, posture, turn or cuts.
 *
 * Every edit is ONE `updateBoards` call — one undo entry, each part through
 * the same per-board rules a single edit uses (its own min corner, its own
 * sheet-good grain reset).
 *
 * THE TRAP is invariant 5's: a mixed field (null value) must never write on an
 * untouched blur. DimensionField's dirty guard holds that for the text fields;
 * the selects write only from onChange, never on blur.
 *
 * The root is keyed on the selection, so ANY selection change remounts the
 * fields and they resync from the new parts — the rule invariant 5 states for
 * an external change. Without it a mixed field (null -> null) would keep a
 * stale draft across a selection change, since its value never changed.
 */
const NEW_MATERIAL = '__new__';
type NewMaterialHandler = (ids: string[], kind: MaterialKind) => void;

/**
 * The Nominal size select (custom materials spec §5.3): only when every part's material is sold in nominal sizes.
 * Shows the shared section, `Custom`, or `mixed`; choosing a section sets thickness and width in ONE edit (the
 * normal reorient path, invariant 2). `Custom` changes nothing.
 */
function NominalSize({ ids, boards }: { ids: string[]; boards: Board[] }) {
  const doc = useStore((s) => s.doc);
  const catalog = catalogOf(doc);
  if (boards.length === 0 || !boards.every((b) => catalog.get(b.material)?.nominal)) return null;
  const names = new Set(boards.map((b) => nominalName(b.thickness, b.width, doc.units) ?? 'custom'));
  const value = names.size === 1 ? [...names][0]! : '';
  return (
    <div className="field">
      <label htmlFor="nominal-size">Nominal size</label>
      <select id="nominal-size" className="input" value={value} onChange={(e) => {
        const s = NOMINAL_SECTIONS.find((x) => x.name === e.target.value);
        if (!s) return;
        // Keep the parts' stored order when they all share it, so a board stored thicker-than-wide does not turn
        // over (spec §5.3, amended); a selection mixing orders takes the thinner side as thickness.
        const reversed = boards.every((b) => b.thickness > b.width);
        useStore.getState().updateBoards(ids, reversed ? { thickness: s.width, width: s.thickness } : { thickness: s.thickness, width: s.width });
      }}>
        {value === '' && <option value="" disabled>mixed</option>}
        <option value="custom">Custom</option>
        {NOMINAL_SECTIONS.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
      </select>
    </div>
  );
}

/** The Material select (custom materials spec §4.2): built-ins, this project's, the library's (one label each), New material…. */
function MaterialSelect({ ids, value, library, onNewMaterial }: {
  ids: string[]; value: string | null; library: CustomMaterial[]; onNewMaterial?: NewMaterialHandler;
}) {
  const doc = useStore((s) => s.doc);
  const catalog = catalogOf(doc);
  const fromLibrary = pickerLibrary(doc.materials, library);
  const pick = (id: string) => {
    if (id === NEW_MATERIAL) {
      // A sheet selection starts a sheet of its kind (one kind for all, else solid): the kind cannot change once saved.
      const world = worldParts(doc).filter((b) => ids.includes(b.id));
      const kinds = new Set(world.map((b) => materialKind(b.material)));
      const only: MaterialKind = kinds.size === 1 ? [...kinds][0]! : 'solid';
      onNewMaterial?.(ids, only);
      return;
    }
    const adopt = fromLibrary.find((m) => m.id === id);
    useStore.getState().updateBoards(ids, { material: id }, adopt ? [adopt] : undefined);
  };
  return (
    <select id="material" className="input" value={value ?? ''} onChange={(e) => pick(e.target.value)}>
      {value === null && <option value="" disabled>mixed</option>}
      {catalog.ids.filter((id) => catalog.get(id)!.builtIn).map((id) => <option key={id} value={id}>{catalog.label(id)}</option>)}
      {doc.materials.length > 0 && (
        <optgroup label="This project">
          {doc.materials.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </optgroup>
      )}
      {fromLibrary.length > 0 && (
        <optgroup label="Your library">
          {fromLibrary.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </optgroup>
      )}
      {onNewMaterial && <option value={NEW_MATERIAL}>New material…</option>}
    </select>
  );
}

/** `+ Add cut` and the store's refusal of it (dovetails spec §3.6: the default cut would reach a dovetailed end), shown as
 *  an alert that belongs to the part AS IT WAS (RoundTenons' TenonEnd): any change to the part object retires it. */
function AddCut({ board }: { board: Board }) {
  const addCut = useStore((s) => s.addCut);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [board]);
  return (
    <>
      <button className="add-cut" onClick={() => setError(addCut(board.id))}>+ Add cut</button>
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}

/**
 * The selection's weight (weight spec §5.2): read-only, one line. The selector returns the document and the ids — never an
 * array built from them (inv 43) — and the memo maps the selection to flat parts: a part's own id, or every part under a
 * selected assembly's path.
 */
function SelectionWeight() {
  const doc = useStore((s) => s.doc);
  const selectedIds = useStore((s) => s.selectedIds);
  const text = useMemo(() => {
    const flat = flatDocument(doc);
    const ids = new Set(flat.boards.filter((b) => selectedIds.some((id) => b.id === id || b.id.startsWith(`${id}/`))).map((b) => b.id));
    // The loose joints from `looseJointsOf`, recognised once per document and shared with the Viewport's halves (fu 910).
    // Plus the hardware the selection's OWN holders carry (fu 522), read off the STORED doc; never the derived joint lines.
    const wood = selectionWeight(flat, ids, looseJointsOf(doc));
    return weightSentence(withHardware(wood, selectionHardwareWeight(doc, new Set(selectedIds))), catalogOf(doc), doc.units);
  }, [doc, selectedIds]);
  return <p className="props-weight">Weight <span aria-label="Weight">{text}</span></p>;
}

function GroupProperties({ library, bandLibrary, hardwareLibrary, onNewMaterial, onNewBandType, onNewHardwareType, onStretcherAdded, onApronAdded }: { library: CustomMaterial[]; bandLibrary: BandType[]; hardwareLibrary: HardwareType[]; onNewMaterial?: NewMaterialHandler; onNewBandType?: () => void; onNewHardwareType: () => void; onStretcherAdded: (added: AddedStretcher) => void; onApronAdded: (added: AddedApron) => void }) {
  const doc = useStore((s) => s.doc);
  const allBoards = useStore((s) => worldParts(s.doc));
  const selectedIds = useStore((s) => s.selectedIds);
  const units = useStore((s) => s.doc.units);
  const updateBoards = useStore((s) => s.updateBoards);
  const deleteBoards = useStore((s) => s.deleteBoards);
  const duplicateBoards = useStore((s) => s.duplicateBoards);
  const hideUnselected = useStore((s) => s.hideUnselected);
  const linkBoards = useStore((s) => s.linkBoards);
  const unlinkBoards = useStore((s) => s.unlinkBoards);
  const boards = useMemo(
    () => selectedIds.flatMap((id) => allBoards.filter((b) => b.id === id)),
    [allBoards, selectedIds],
  );
  // A selection that includes an assembly is mixed: no shared size fields, no Link.
  const allParts = boards.length === selectedIds.length;
  const plan = useMemo(() => (allParts ? linkPlan(allBoards, selectedIds, (p) => storageKey(doc, p), (p) => mirroredAt(doc, p)) : null), [allParts, allBoards, selectedIds, doc]);
  const anyAssembly = useStore((s) => selectedIds.some((id) => instanceAt(s.doc, id) !== null));
  // H stretchers spec §4.1: two stretchers (rails) a middle rung may join.
  const rails = useMemo(() => boards.length === 2 && railsPair(allBoards, boards[0]!, boards[1]!), [boards, allBoards]);
  if (selectedIds.length === 0) return null;

  const set = (patch: Partial<Board>) => updateBoards(selectedIds, patch);
  const grain = allParts ? shared(boards, (b) => b.grain) : null;
  const material = allParts ? shared(boards, (b) => b.material) : null;
  // A sheet good has no 'thickness' grain (isSheetGood's comment), so the
  // option is offered only when it would be legal for EVERY selected part.
  const anySheetGood = boards.some((b) => isSheetGood(b.material));

  return (
    <div className="properties" key={selectedIds.join('|')}>
      <h3 className="props-title">{allParts ? `${boards.length} parts selected` : `${selectedIds.length} items selected`}</h3>
      <ActionBar
        actions={[
          ...(plan && !('refused' in plan) ? [{ label: 'Link', run: () => linkBoards(selectedIds) }] : []),
          { label: 'Duplicate', run: () => duplicateBoards(selectedIds) },
          { label: 'Group', run: () => useStore.getState().groupSelected() },
          { label: 'Hide others', run: hideUnselected, view: true },
          ...(allParts && boards.some((b) => b.shape) ? [{ label: 'Unlink', run: () => unlinkBoards(selectedIds) }] : []),
          ...(anyAssembly ? [{ label: 'Ungroup', run: () => useStore.getState().ungroupSelected() }] : []),
          COPY_IN_ROW,
        ]}
        onDelete={() => deleteBoards(selectedIds)}
      />
      <SelectionWeight />
      {/* Align and space evenly (align spec §6): disabled while exploded, as every editing region is (inv 47). */}
      <EditLock><AlignSection /></EditLock>
      <EditLock><StretchSection /></EditLock>
      <EditLock>
      {plan && 'refused' in plan && <p className="field-error" role="status">{plan.refused}</p>}
      {plan && !('refused' in plan) && plan.changing.length > 0 && (
        <p className="link-note">
          Linking makes {plan.changing.length} {plan.changing.length === 1 ? 'part' : 'parts'} match {plan.source.name}: size, material, grain, posture and cuts.
        </p>
      )}

      {allParts && <>
      <h3>Size</h3>
      <div className="field-grid field-grid-3">
      <DimensionField label="Length" units={units} value={shared(boards, (b) => b.length)}
        onCommit={(v) => set({ length: v })} />
      <DimensionField label="Width" units={units} value={shared(boards, (b) => b.width)}
        onCommit={(v) => set({ width: v })} />
      <DimensionField label="Thickness" units={units} value={shared(boards, (b) => b.thickness)}
        onCommit={(v) => set({ thickness: v })} />
      </div>
      <NominalSize ids={selectedIds} boards={boards} />

      <h3>Stock</h3>
      <div className="field-grid field-grid-2">
      <div className="field">
        <label htmlFor="grain">Grain runs</label>
        <select id="grain" className="input" value={grain ?? ''}
          onChange={(e) => set({ grain: e.target.value as Grain })}>
          {grain === null && <option value="" disabled>mixed</option>}
          <option value="length">Along length</option>
          <option value="width">Across width</option>
          {!anySheetGood && <option value="thickness">Through thickness</option>}
        </select>
      </div>

      <div className="field">
        <label htmlFor="material">Material</label>
        <MaterialSelect ids={selectedIds} value={material} library={library} onNewMaterial={onNewMaterial} />
      </div>
      </div>
      <Lean boards={boards} />
      {/* Stretchers spec §4: exactly two upright parts (leaning or not); or two rails (H stretchers spec §4.1). */}
      {boards.length === 2 && (boards.every((b) => b.posture === 'upright') || rails) && (
        <StretcherSection legIds={[boards[0]!.id, boards[1]!.id]} onAdded={onStretcherAdded} />
      )}
      {/* Aprons spec §4: beside Stretcher, the same gate. */}
      {boards.length === 2 && boards.every((b) => b.posture === 'upright') && (
        <ApronSection legIds={[boards[0]!.id, boards[1]!.id]} onAdded={onApronAdded} />
      )}
      {/* Frame and panel (fu 1223): two stiles and the rails between them; renders nothing for anything else. */}
      {boards.length >= 4 && <PanelFrame ids={selectedIds} />}
      {/* Box-joints spec §4: two or more parts (all parts, no assemblies). */}
      {boards.length >= 2 && <BoxJointsSection ids={selectedIds} />}
      {/* Dovetails spec §4: beside Box joints, two or more parts. */}
      {boards.length >= 2 && <DovetailsSection ids={selectedIds} />}
      {/* Splined miters spec §7.2: beside Dovetails; renders nothing without a mitered corner. */}
      {boards.length >= 1 && <SplineMiters ids={selectedIds} />}
      {/* Keyed miters spec §7.2: directly below Spline the miters; renders nothing without a mitered corner. */}
      {boards.length >= 1 && <KeyMiters ids={selectedIds} />}
      {/* Dowelled miters spec §7.3: directly below Key the miters; renders nothing without a mitered corner. */}
      {boards.length >= 2 && <DowelMiters ids={selectedIds} />}
      {/* Biscuit again / Remove (spec §6): mounted for one part too; each panel shows only its Again / Remove row when it holds a slot and no joint is offered. */}
      {boards.length >= 1 && <BiscuitMiters ids={selectedIds} />}
      {/* Butt biscuits spec §8.1: below Biscuit the miters; renders nothing when no butt, edge or T joint is offered. */}
      {boards.length >= 1 && <BiscuitJoints ids={selectedIds} />}
      {/* Loose tenons spec §7.2: below Biscuit the joints; renders nothing for one part or with no offered joint. */}
      {boards.length >= 2 && <LooseTenons ids={selectedIds} />}
      {/* Sliding dovetails spec S5: an end on a face; renders nothing without one. */}
      {boards.length >= 2 && <SlidingDovetails ids={selectedIds} />}
      {/* Cam-and-bolt joint spec §4: exactly two parts. */}
      {boards.length === 2 && <CamJointSection ids={[boards[0]!.id, boards[1]!.id]} />}
      <Banding boards={boards} onNewBandType={onNewBandType} bandLibrary={bandLibrary} materialLibrary={library} />
      </>}
      {/* fu 407; fu 1030: any 2+ selection, an assembly taking the hardware on its OWN list. */}
      <SelectionHardware ids={selectedIds} onNewHardwareType={onNewHardwareType} hardwareLibrary={hardwareLibrary} />
      </EditLock>
    </div>
  );
}

/** The panel for one selected assembly (assemblies spec §10): name, turn and the item actions. */
function InstanceProperties({ path, onNewHardwareType, hardwareLibrary }: { path: string; onNewHardwareType: () => void; hardwareLibrary: HardwareType[] }) {
  const inst = useStore((s) => instanceAt(s.doc, path));
  const duplicateBoards = useStore((s) => s.duplicateBoards);
  const deleteBoards = useStore((s) => s.deleteBoards);
  const hideUnselected = useStore((s) => s.hideUnselected);
  const turnAssembly = useStore((s) => s.turnAssembly);
  // Numbers and a boolean only (inv 43): a Map or array here would re-render on every set().
  const copies = useStore((s) => { const d = instanceAt(s.doc, path); return d ? placementsOf(s.doc).get(d.definition) ?? 0 : 0; });
  const refs = useStore((s) => { const d = instanceAt(s.doc, path); return d ? instanceRefs(s.doc).get(d.definition) ?? 0 : 0; });
  const copyHere = useStore((s) => {
    const me = instanceAt(s.doc, path);
    const c = containerAt(s.doc, parentPath(path));
    return !!me && !!c && c.instances.some((i) => i.definition === me.definition && i.id !== me.id);
  });
  const selectCopies = useStore((s) => s.selectCopies);
  const makeUnique = useStore((s) => s.makeUnique);
  if (!inst) return null;
  return (
    <div className="properties" key={path}>
      <EditLock>
      <div className="props-name">
        <NameField value={inst.name} onCommit={(typed) => useStore.getState().renameItem(path, typed)} />
        <span className="kind-chip">Assembly</span>
      </div>
      </EditLock>
      <ActionBar
        actions={[
          { label: 'Duplicate', run: () => duplicateBoards([path]) },
          { label: 'Ungroup', run: () => useStore.getState().ungroupSelected() },
          { label: 'Hide others', run: hideUnselected, view: true },
          { label: 'Copy mirrored', run: () => useStore.getState().copyMirrored(path) },
          COPY_IN_ROW,
          ...(copies >= 2 && copyHere ? [{ label: 'Select copies', run: () => selectCopies(path), view: true }] : []),
          ...(refs >= 2 ? [{ label: 'Make Unique', run: () => makeUnique(path) }] : []),
          { label: 'Group', run: () => useStore.getState().groupSelected() },
        ]}
        onDelete={() => deleteBoards([path])}
      />
      <SelectionWeight />
      <EditLock>
      <p className="assembly-note">Double-click it in the view to edit its parts.</p>
      {copies >= 2 && <p className="link-note">Shared by {copies} copies: edits inside change all of them.</p>}
      <h3>Orientation</h3>
      <div className="field-grid field-grid-2">
      <div className="field">
        <label htmlFor="turn">Turn</label>
        <select id="turn" className="input" value={inst.rotation}
          onChange={(e) => turnAssembly(path, Number(e.target.value) as Rotation)}>
          <option value={0}>0°</option>
          <option value={90}>90°</option>
          <option value={180}>180°</option>
          <option value={270}>270°</option>
        </select>
      </div>
      <label className="checkbox field-grid-checkbox">
        <input type="checkbox" checked={inst.mirrored === true}
          onChange={(e) => useStore.getState().mirrorAssembly(path, e.target.checked)} />
        Mirrored
      </label>
      </div>
      </EditLock>
      <EditLock><StretchSection /></EditLock>
      <Hardware target={{ kind: 'assembly', path }} heading="Hardware" onNewHardwareType={onNewHardwareType} hardwareLibrary={hardwareLibrary} />
    </div>
  );
}

export function Properties({ library = [], bandLibrary = [], hardwareLibrary = [], onNewMaterial, onNewBandType, onNewHardwareType }: {
  library?: CustomMaterial[]; onNewMaterial?: NewMaterialHandler;
  /** The browser's band library (fu 399), offered in the Banding menus; `[]` when it could not be read. */
  bandLibrary?: BandType[];
  /** The browser's hardware library (fu 405), offered in the Add hardware menus; `[]` when it could not be read. */
  hardwareLibrary?: HardwareType[];
  /** "New solid edging…" in the Banding section: App opens Materials & prices with a new Solid band type row. */
  onNewBandType?: () => void;
  /** "New hardware type…" in the Hardware section: App opens Materials & prices (Task 8: on a new Hardware row). */
  onNewHardwareType?: () => void;
} = {}) {
  const noNewHardware = () => {};
  const newHardware = onNewHardwareType ?? noNewHardware;
  const openPath = useStore((s) => s.openPath);
  const openName = useStore((s) => (s.openPath ? instanceAt(s.doc, s.openPath)?.name ?? null : null));
  const board = useStore((s) =>
    s.selectedIds.length === 1 ? worldParts(s.doc).find((b) => b.id === s.selectedIds[0]) : undefined);
  const instPath = useStore((s) => (s.selectedIds.length === 1 && instanceAt(s.doc, s.selectedIds[0]!) ? s.selectedIds[0]! : null));
  const groupSize = useStore((s) => s.selectedIds.length);
  const units = useStore((s) => s.doc.units);
  const updateBoard = useStore((s) => s.updateBoard);
  const deleteBoard = useStore((s) => s.deleteBoard);
  const duplicateBoard = useStore((s) => s.duplicateBoard);
  const hideUnselected = useStore((s) => s.hideUnselected);
  const unlinkBoards = useStore((s) => s.unlinkBoards);
  const selectLinked = useStore((s) => s.selectLinked);
  // OTHER parts using this one's shape (its link); a number, so it re-renders only when the count moves.
  const linkedCount = useStore((s) => {
    const sel = s.selectedIds.length === 1 ? worldParts(s.doc).find((b) => b.id === s.selectedIds[0]) : undefined;
    return sel?.shape ? worldParts(s.doc).filter((b) => b.shape === sel.shape).length - 1 : 0;
  });
  // Whether any OTHER member of this part's link is a VISIBLE direct child of the
  // open level: Select linked can only select those (selectionPatch drops hidden
  // ids and other levels), so the button is shown only then. A boolean, so it
  // re-renders only when it flips (inv 43).
  const linkedHere = useStore((s) => {
    const sel = s.selectedIds.length === 1 ? worldParts(s.doc).find((b) => b.id === s.selectedIds[0]) : undefined;
    return !!sel?.shape && worldParts(s.doc).some((b) => b.shape === sel.shape && b.id !== sel.id && parentPath(b.id) === s.openPath && !s.hiddenIds.includes(b.id));
  });
  // The selected part's OWN mirror flag (fu 432), read off its STORED part: null when it uses no Shape (no checkbox).
  const ownMirrored = useStore((s) => {
    const p = s.selectedIds.length === 1 ? partAt(s.doc, s.selectedIds[0]!) : null;
    return p !== null && isShaped(p) ? p.mirrored === true : null;
  });
  const lengthRef = useRef<HTMLInputElement>(null);
  const guidesSelected = useStore((s) => s.selectedGuideIds.length);
  // `angle` when it is one: its arc cannot be dragged (fu 616).
  const dimensionSelected = useStore((s) => (s.selectedDimension === null ? null : s.doc.dimensions.some((d) => d.id === s.selectedDimension && d.axis === 'angle') ? 'angle' : 'length'));
  // The last Add stretcher's link notes (spec §4): the Add selects the new rung, which unmounts the multi-selection panel
  // that made it, so they are held here and shown in the rung's own panel while it is selected and the document is the
  // one the Add made (another selection, an edit or an undo retires them).
  const [added, setAdded] = useState<AddedStretcher | null>(null);
  // A boolean (inv 43): the panel re-renders only when it flips, never on every document change.
  const sameDoc = useStore((s) => added !== null && s.doc === added.doc);
  const addedNotes = added && board?.id === added.rung && sameDoc ? added.notes : NO_NOTES;
  useEffect(() => { if (added && addedNotes === NO_NOTES) setAdded(null); }, [added, addedNotes]);
  // The same for the last Add apron (aprons spec §4, as ruling T5a).
  const [addedApron, setAddedApron] = useState<AddedApron | null>(null);
  const sameApronDoc = useStore((s) => addedApron !== null && s.doc === addedApron.doc);
  const apronNotes = addedApron && board?.id === addedApron.apron && sameApronDoc ? addedApron.notes : NO_NOTES;
  useEffect(() => { if (addedApron && apronNotes === NO_NOTES) setAddedApron(null); }, [addedApron, apronNotes]);

  const boardId = board?.id;
  const oneId = useMemo(() => (boardId === undefined ? [] : [boardId]), [boardId]);
  // This component remounts (`key={board.id}` below) on every selection
  // change, including a plain click in the parts list or viewport. Only
  // honor a focus request that addBoard() actually made — consuming it here
  // clears the flag so a later remount (e.g. selecting a different board)
  // does not steal focus again.
  useEffect(() => {
    if (board && useStore.getState().consumeLengthFocus()) {
      lengthRef.current?.focus();
    }
  }, [board?.id]);

  if (groupSize >= 2) return <GroupProperties library={library} bandLibrary={bandLibrary} hardwareLibrary={hardwareLibrary} onNewMaterial={onNewMaterial} onNewBandType={onNewBandType} onNewHardwareType={newHardware} onStretcherAdded={setAdded} onApronAdded={setAddedApron} />;
  if (instPath) return <InstanceProperties path={instPath} onNewHardwareType={newHardware} hardwareLibrary={hardwareLibrary} />;
  if (!board) return (
    <>
      <p className="empty">Select a part to edit it.</p>
      {guidesSelected > 0 && (
        <p className="empty">
          {guidesSelected === 1
            ? '1 guide selected \u2014 Delete removes it, H hides it.'
            : `${guidesSelected} guides selected \u2014 Delete removes them, H hides them.`}
        </p>
      )}
      {dimensionSelected && <p className="empty">{dimensionSelected === 'angle' ? '1 dimension selected — Delete removes it.' : '1 dimension selected — drag it to move its line. Delete removes it.'}</p>}
      {/* Spec §5.1: the project's hardware, or the OPEN assembly's own (an open assembly cannot be selected from inside). */}
      {openPath && openName !== null
        ? <Hardware key={openPath} target={{ kind: 'assembly', path: openPath }} heading={`${openName} hardware`} onNewHardwareType={newHardware} hardwareLibrary={hardwareLibrary} />
        : <Hardware target={{ kind: 'project' }} heading="Project hardware" onNewHardwareType={newHardware} hardwareLibrary={hardwareLibrary} />}
    </>
  );

  // Once per render, shared by every CutRow's label (no memo key to go stale — inv 15).
  const solids = pocketCells(board);

  /**
   * Store a renamed part and report the name that was actually stored, so the
   * field can show it. `renameItem` is the one home of the rule: it dedupes
   * among the part's siblings and writes nothing (no undo entry) when the
   * deduplicated name is the current one.
   */
  const commitName = (typed: string) => useStore.getState().renameItem(board.id, typed);

  return (
    <div className="properties" key={board.id}>
      <EditLock>
      <div className="props-name">
        <NameField value={board.name} onCommit={commitName} />
        <span className="kind-chip">Part</span>
      </div>
      </EditLock>
      <ActionBar
        actions={[
          { label: 'Duplicate', run: () => duplicateBoard(board.id) },
          { label: 'Group', run: () => useStore.getState().groupSelected() },
          { label: 'Hide others', run: hideUnselected, view: true },
          COPY_IN_ROW,
        ]}
        onDelete={() => deleteBoard(board.id)}
      />
      <SelectionWeight />
      {linkedCount > 0 && (
        <div className="link-block">
          <p>Linked with {linkedCount} other {linkedCount === 1 ? 'part' : 'parts'}: every edit but name, position, turn, angle in plan and Mirrored changes all {linkedCount + 1}.</p>
          <div className="row">
            {linkedHere && <button onClick={() => selectLinked(board.id)}>Select linked</button>}
            <EditLock><button onClick={() => unlinkBoards([board.id])}>Unlink</button></EditLock>
          </div>
        </div>
      )}
      <EditLock>

      <h3>Size</h3>
      <div className="field-grid field-grid-3">
      <DimensionField ref={lengthRef} label="Length" units={units} value={board.length}
        onCommit={(v) => updateBoard(board.id, { length: v })} />
      <DimensionField label="Width" units={units} value={board.width}
        onCommit={(v) => updateBoard(board.id, { width: v })} />
      <DimensionField label="Thickness" units={units} value={board.thickness}
        onCommit={(v) => updateBoard(board.id, { thickness: v })} />
      </div>
      <NominalSize ids={[board.id]} boards={[board]} />

      <h3>Position</h3>
      <PositionFields board={board} units={units} />
      {/* A stretch line for this one part (fu 545); already inside this block's EditLock (inv 47). */}
      <StretchSection />

      <h3>Orientation &amp; stock</h3>
      {/* Posture names which of the board's dimensions points up, and that is
          the whole model: it picks the vertical dimension, Turn orders the other
          two. Upright is what v2 could not express — a leg, a post, a stile.
          "Turn" rather than "Rotation" because with three postures it is no
          longer the only thing that rotates the board. */}
      <div className="field-grid field-grid-2">
      <PostureField board={board} />
      <TurnField board={board} />
      {board.posture !== 'upright' && <PlanAngleField board={board} />}
      {/* A LINKED part only (fu 432, spec §5.2): its mirror image left to right, in place — this part alone. */}
      {ownMirrored !== null && (
        <label className="checkbox field-grid-checkbox">
          <input type="checkbox" checked={ownMirrored}
            onChange={(e) => useStore.getState().mirrorLinkedPart(board.id, e.target.checked)} />
          Mirrored
        </label>
      )}

      {/* Grain is a property of the part, not of the world: it names which of
          the board's own dimensions the fibres follow, so it turns with the
          board the way real stock does. Across the width is what makes two
          parts meeting at a right angle share one grain direction; through the
          thickness is an end-grain board. */}
      <div className="field">
        <label htmlFor="grain">Grain runs</label>
        <select id="grain" className="input" value={board.grain}
          onChange={(e) => updateBoard(board.id, { grain: e.target.value as Grain })}>
          <option value="length">Along length</option>
          <option value="width">Across width</option>
          {!isSheetGood(board.material) && <option value="thickness">Through thickness</option>}
        </select>
      </div>

      <div className="field">
        <label htmlFor="material">Material</label>
        <MaterialSelect ids={[board.id]} value={board.material} library={library} onNewMaterial={onNewMaterial} />
      </div>
      </div>

      <Lean boards={[board]} />
      {/* fu 556: the stored glue-up, one part only. */}
      <GlueUp board={board} />

      {/* Joinery. One primitive — a rectangular through-cut — so a dado and a
          rabbet are the same control with different numbers, and the label
          is derived from the geometry rather than chosen by the user. */}
      <h3>Cuts{board.cuts.length > 0 && <span className="h3-count"> · {board.cuts.length}</span>}</h3>
      <BoxJointOverlapNotes board={board} />
      <BoxJointMisfitNotes board={board} />
      {board.cuts.map((cut) => (cut.undercut !== undefined
        ? <SocketRow key={cut.id} board={board} cut={cut} units={units} solids={solids} />
        : <CutRow key={cut.id} board={board} cut={cut} units={units} solids={solids} />
      ))}
      <AddCut board={board} />

      <AngleCuts board={board} />
      <Holes board={board} hardwareLibrary={hardwareLibrary} />
      <RoundTenons board={board} />
      <RectTenons board={board} />
      <DovetailsPart board={board} />
      <MiterSlotsPart board={board} />
      {/* Spline again / Remove splines for ONE part (R3): only the Again / Remove row, while the part holds a spline slot. */}
      <SplineMiters ids={oneId} />
      {/* Remove dowels / Dowel again for ONE part (fu 818): only the Again / Remove row, while the part holds a dowel row at an end (a lone orphaned half). */}
      <DowelMiters ids={oneId} />
      <FaceSlotsPart board={board} />
      {/* Biscuit again / Remove for ONE part (spec §6): only the Again / Remove row, while the part holds a slot of the kind. */}
      <BiscuitMiters ids={oneId} />
      <BiscuitJoints ids={oneId} />
      <MiterKeysPart board={board} />
      {/* Key again / Remove keys for ONE part (R3): only the Again / Remove row, while the part holds a kerf. */}
      <KeyMiters ids={oneId} />
      <StretcherReadout board={board} notes={addedNotes} />
      <ApronReadout board={board} notes={apronNotes} />
      <CamJointReadout board={board} />
      {/* fu 641: renders nothing unless the part has a decidable outside face (collapsed when it shows). */}
      <FalseFront id={board.id} />
      <Curves board={board} />
      <Profiles board={board} />
      <Banding boards={[board]} onNewBandType={onNewBandType} bandLibrary={bandLibrary} materialLibrary={library} />
      </EditLock>
      <Hardware target={{ kind: 'part', id: board.id }} heading="Hardware" onNewHardwareType={newHardware} hardwareLibrary={hardwareLibrary} />
    </div>
  );
}
