import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Board, CutFrom, Dimension, Mortise, RectTenon } from '../document/document';
import { acrossOf, displayNames, mm, worldParts } from '../document/document';
import { useStore } from '../store/store';
import { flatDocument } from '../document/tree';
import { drawbore, mortiseJoints, pinAtShoulder, pinSense, relationKey, throughRelations, wedgeGrainRisks, type ThroughRelation } from '../document/mortiseJoints';
import { rectTenonAt, rectTenonsOf, tenonOffset, tenonPinFaults, tenonPlace } from '../document/rectTenons';
import { looseLockedMortises, type LooseLock } from '../document/looseTenons';
import { catalogOf, woodIds } from '../document/materials';
import { materialKind } from '../document/types';
import { dominoMortiseRow, dominoUnpairedRow, LOOSE_ENDS_ROUND, LOOSE_ENDS_SQUARE, looseMortiseRow } from '../document/looseTenonText';
import { hasStep, mortiseClearance, mortiseDepth, mortiseFaults, mortiseGroove, mortisePinFaults, mortisesOf } from '../document/mortises';
import { defaultTenon, wedgeDefaults } from '../document/aprons';
import { floorToGrid } from '../document/stretchers';
import { axisFrame, snapStep, snapToGrid } from '../document/geometry';
import { endWord, faceOptionText } from '../document/holeText';
import {
  ADD_MORTISE, ADD_TENON, ENDS_HAUNCHED, HAUNCH_NONE, HAUNCH_ROUND, FLARE_ERROR, MORTISE_ENDS_LOCKED, MORTISE_FIELDS_TEXT as MF, CUT_TO_FIT, cutToFitText, MORTISE_REFIT, MORTISE_TO_FIT, TENON_FIELDS as TF, WEDGES_NONE, mortiseFitText, mortiseRefitText, mortiseKept, mortiseLine,
  rectTenonFaultWords, rectTenonGrows, rectTenonKept, rectTenonLine, haunchOption, rectTenonShoulders, throughRelationText, tenonEndOption, tenonOffsetLabel,
  wedgesAcrossGrainNote, WEDGE_FAT_ERROR, WEDGE_WOOD_SAME, DRAWBORE_TEXT as DT, pegSheetNote, drawboreText, drawborePinOption, mortisePinFaultText, pinCoverNote, pinKept, tenonPinFaultText,
} from '../document/rectTenonText';
import { formatLength, isMetric, parseLength, type Units } from '../units/length';
import { AutoField } from './SplineMiters';
import { SlidingHalfNotes } from './SlidingDovetails';
import { DimensionField } from './DimensionField';
import { mayFlare } from '../document/mortiseFit';
import { cap } from '../document/textCase';
import { EPS } from '../document/tolerance';
import { defaultPairOffset, defaultPinOffset, defaultPinSpacing } from '../document/drawbore';
import { pinMouthCover, stoppedPinDepth } from '../document/pinPlace';
import { defaultDrawborePlace } from '../document/drawborePlan';
import { angleLine } from '../document/angleText';

type End = RectTenon['end'];
const ENDS: readonly End[] = ['min', 'max'];
const DIMS: readonly Dimension[] = ['length', 'width', 'thickness'];
const SIDES: readonly CutFrom[] = ['min', 'max'];

/** The tenon fields as the store takes them (`RectTenonInput`): sizes and two SIGNED offsets, positive toward the max face. */
interface TenonDraft {
  length: number; width: number; thickness: number; widthOffset: number; thicknessOffset: number;
  wedges?: RectTenon['wedges']; wedgeDepth?: number; wedgeKerf?: number;
  /** fu 1053: the wedges' picked wood and typed fat end; absent: the part's own, Auto. */
  wedgeMaterial?: string; wedgeFat?: number;
  haunchFrom?: CutFrom; haunchInset?: number; haunchLength?: number;
  /** Round ends (fu 926): absent means square. */
  ends?: 'round';
}


/** The wedge fields all-or-none: none when `wedges` is unset (the other two dropped, the key absent, and the wood and fat end
 *  with them: fu 1053), else each unset one at its default (the wood and fat end stay absent: the part's own, Auto). */
function withWedgeDefaults(d: TenonDraft, units: Units): TenonDraft {
  const { wedges, wedgeDepth: _d, wedgeKerf: _k, wedgeMaterial, wedgeFat, ...rest } = d;
  if (wedges === undefined) return rest;
  const def = wedgeDefaults(d.length, units);
  return {
    ...rest, wedges, wedgeDepth: d.wedgeDepth ?? def.wedgeDepth, wedgeKerf: d.wedgeKerf ?? def.wedgeKerf,
    ...(wedgeMaterial !== undefined ? { wedgeMaterial } : {}), ...(wedgeFat !== undefined ? { wedgeFat } : {}),
  };
}

/** The haunch group all-or-none (haunched tenons spec §6.1): none when `haunchFrom` is unset (the other two dropped, the keys
 *  absent), else inset 0 (to the edge) and length a third of the tenon's, rounded DOWN to the grid, at least one grid step. */
function withHaunchDefaults(d: TenonDraft, units: Units): TenonDraft {
  const { haunchFrom, haunchInset, haunchLength, ...rest } = d;
  if (haunchFrom === undefined) return rest;
  return { ...rest, haunchFrom, haunchInset: haunchInset ?? 0, haunchLength: haunchLength ?? Math.max(floorToGrid(d.length / 3, units), snapStep(units)) };
}

/** The world PRE-lean direction in which dimension `d`'s local coordinate grows (`axisFrame`, inv 44). */
function worldDir(b: Board, d: Dimension): number[] {
  const frame = axisFrame(b);
  const i = frame.findIndex((a) => a.dim === d);
  return [0, 1, 2].map((j) => (j === i ? (frame[i]!.reversed ? -1 : 1) : 0));
}

/** The side the Haunch select offers first (spec §6.1's default): toward world-UP when the part's width runs within 45° of
 *  vertical, else the larger width shoulder (a tie: `max`). `d` is the draft whose shoulders decide the second case. */
function defaultHaunchSide(b: Board, d: TenonDraft): CutFrom {
  const up = worldDir(b, 'width')[1]!;
  if (up !== 0) return up > 0 ? 'max' : 'min';
  const w = tenonPlace(d.width, d.widthOffset, b.width);
  const far = b.width - d.width - w.inset;
  const [w0, w1] = w.from === 'min' ? [w.inset, far] : [far, w.inset];
  return w1 >= w0 ? 'max' : 'min';
}

/** The Add tenon defaults (spec §3.1): Thickness `defaultTenon`; Width the part's width less 1/2" (12 mm), rounded DOWN to
 *  the grid; Length 1" (25 mm), at most a third of the part's length, rounded down; both offsets 0 (centred). */
function tenonDefaults(b: Board, units: Units): TenonDraft {
  const metric = isMetric(units);
  return {
    thickness: defaultTenon(b.thickness, units),
    width: floorToGrid(b.width - (metric ? mm(12) : 0.5), units),
    length: floorToGrid(Math.min(metric ? mm(25) : 1, b.length / 3), units),
    widthOffset: 0, thicknessOffset: 0,
  };
}

/** The Add mortise size defaults (spec §4.1): 1" × 1/4" (25 × 6 mm), depth a default tenon's length plus the apron round's
 *  clearance (`mortiseClearance`), 1-1/16" (27 mm) — snapped so a metric depth is exactly `27 / 25.4` (`snapToGrid`'s note). */
function mortiseSizeDefaults(units: Units): Pick<Mortise, 'long' | 'short' | 'depth'> {
  const metric = isMetric(units);
  return {
    long: metric ? mm(25) : 1,
    short: metric ? mm(6) : 0.25,
    depth: snapToGrid((metric ? mm(25) : 1) + mortiseClearance(units), units),
  };
}

/** The draft a stored tenon shows: its sizes and the signed offsets of its stored flags and insets (`tenonOffset`). */
const draftOf = (b: Board, t: RectTenon): TenonDraft => ({
  length: t.length, width: t.width, thickness: t.thickness,
  ...(t.wedges !== undefined ? { wedges: t.wedges, wedgeDepth: t.wedgeDepth, wedgeKerf: t.wedgeKerf } : {}),
  ...(t.wedgeMaterial !== undefined ? { wedgeMaterial: t.wedgeMaterial } : {}),
  ...(t.wedgeFat !== undefined ? { wedgeFat: t.wedgeFat } : {}),
  ...(t.haunchFrom !== undefined ? { haunchFrom: t.haunchFrom, haunchInset: t.haunchInset, haunchLength: t.haunchLength } : {}),
  ...(t.ends === 'round' ? { ends: 'round' as const } : {}),
  widthOffset: tenonOffset(t.width, t.widthFrom, t.widthInset, b.width),
  thicknessOffset: tenonOffset(t.thickness, t.thicknessFrom, t.thicknessInset, b.thickness),
});

/** The tenon a draft stores on `b` (the store's own conversion, `tenonPlace`), for the shoulders readout. */
const placed = (b: Board, d: TenonDraft) => {
  const w = tenonPlace(d.width, d.widthOffset, b.width);
  const th = tenonPlace(d.thickness, d.thicknessOffset, b.thickness);
  return { width: d.width, widthFrom: w.from, widthInset: w.inset, thickness: d.thickness, thicknessFrom: th.from, thicknessInset: th.inset };
};

const WEDGE_COUNTS = [1, 2, 3] as const;

/** The tenon fields, for the Add form and a stored tenon alike (the Wedges select, and its two fields while not None). `onCommit` returns a refusal for the field to show. */
function TenonFields({ board, draft, units, commitUnchanged, onCommit, onErrorChange, onRefused }: {
  board: Board; draft: TenonDraft; units: Units; commitUnchanged?: boolean;
  /** Where the Wedges select shows a refusal of its own edit (a field shows its own). */
  onRefused?: (r: string | null) => void;
  onCommit: (patch: Partial<TenonDraft>) => string | undefined; onErrorChange?: (k: keyof TenonDraft) => (r: boolean) => void;
}) {
  const field = (k: Exclude<keyof TenonDraft, 'wedges' | 'haunchFrom' | 'ends' | 'wedgeMaterial' | 'wedgeFat'>, label: string, signed = false) => (
    <DimensionField label={label} value={draft[k] ?? null} units={units} commitUnchanged={commitUnchanged} allowNegative={signed} min={k === 'haunchInset' ? 0 : undefined}
      onCommit={(v) => onCommit({ [k]: v })} onErrorChange={onErrorChange?.(k)} />
  );
  const wedgesId = useId();
  const woodId = useId();
  const haunchId = useId();
  const doc = useStore((s) => s.doc);
  const catalog = useMemo(() => catalogOf(doc), [doc]);
  // fu 1053 (W7): blank is Auto; a typed fat end must be a length thicker than the kerf (the `wedges` fault's W3 rule, said here).
  const kerf = draft.wedgeKerf ?? 0;
  const parseFat = (t: string) => { const n = parseLength(t, units); return n !== null && n > kerf ? n : null; };
  const endsId = useId();
  const first = defaultHaunchSide(board, draft);
  const haunched = draft.haunchFrom !== undefined;
  const round = draft.ends === 'round';
  return (
    <div className="field-grid field-grid-2">
      {field('thickness', TF.thickness)}
      {field('width', TF.width)}
      {field('length', TF.length)}
      {field('thicknessOffset', tenonOffsetLabel('thickness'), true)}
      {field('widthOffset', tenonOffsetLabel('width'), true)}
      <div className="field">
        <label htmlFor={wedgesId}>{TF.wedges}</label>
        <select id={wedgesId} className="input" value={draft.wedges ?? 0}
          onChange={(e) => { const n = Number(e.target.value); const r = onCommit(n === 0 ? { wedges: undefined, wedgeDepth: undefined, wedgeKerf: undefined, wedgeMaterial: undefined, wedgeFat: undefined } : { wedges: n as 1 | 2 | 3 }); onRefused?.(r ?? null); }}>
          <option value={0}>{WEDGES_NONE}</option>
          {WEDGE_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      {draft.wedges !== undefined && field('wedgeDepth', TF.wedgeDepth)}
      {draft.wedges !== undefined && field('wedgeKerf', TF.wedgeKerf)}
      {draft.wedges !== undefined && (
        <div className="field">
          <label htmlFor={woodId}>{TF.wedgeMaterial}</label>
          <select id={woodId} className="input" value={draft.wedgeMaterial !== undefined && catalog.ids.includes(draft.wedgeMaterial) ? draft.wedgeMaterial : ''}
            onChange={(e) => { const r = onCommit({ wedgeMaterial: e.target.value === '' ? undefined : e.target.value }); onRefused?.(r ?? null); }}>
            <option value="">{WEDGE_WOOD_SAME}</option>
            {woodIds(catalog).map((m) => <option key={m} value={m}>{catalog.label(m)}</option>)}
          </select>
        </div>
      )}
      {draft.wedges !== undefined && (
        <AutoField label={TF.wedgeFat} value={draft.wedgeFat ?? null} show={(v) => formatLength(v, units)} parse={parseFat} error={WEDGE_FAT_ERROR}
          onCommit={(n) => { const r = onCommit({ wedgeFat: n ?? undefined }); onRefused?.(r ?? null); }} onErrorChange={onErrorChange?.('wedgeFat') ?? (() => {})} />
      )}
      <div className="field">
        <label htmlFor={haunchId}>{TF.haunch}</label>
        <select id={haunchId} className="input" value={draft.haunchFrom ?? ''} disabled={round} title={round ? HAUNCH_ROUND : undefined}
          onChange={(e) => {
            const v = e.target.value as CutFrom | '';
            const r = onCommit(v === '' ? { haunchFrom: undefined, haunchInset: undefined, haunchLength: undefined } : { haunchFrom: v });
            onRefused?.(r ?? null);
          }}>
          <option value="">{HAUNCH_NONE}</option>
          {[first, first === 'min' ? 'max' : 'min'].map((s) => <option key={s} value={s}>{haunchOption(s as CutFrom, board)}</option>)}
        </select>
      </div>
      {draft.haunchFrom !== undefined && field('haunchLength', TF.haunchLength)}
      {draft.haunchFrom !== undefined && field('haunchInset', TF.haunchInset)}
      <div className="field">
        <label htmlFor={endsId}>{TF.ends}</label>
        <select id={endsId} className="input" value={round ? 'round' : 'square'} disabled={haunched} title={haunched ? ENDS_HAUNCHED : undefined}
          onChange={(e) => { const r = onCommit(e.target.value === 'round' ? { ends: 'round' } : { ends: undefined }); onRefused?.(r ?? null); }}>
          <option value="square">{LOOSE_ENDS_SQUARE}</option>
          <option value="round">{LOOSE_ENDS_ROUND}</option>
        </select>
      </div>
    </div>
  );
}

/** A seated tenon's mortise (`mortiseJoints`, world parts): the tenon's world part `a` and tenon `t`, the mortised part `b` and
 *  mortise `m`; `cover`, the covered-mouth note on a pinned mortise (`pinMouthCover`, stopped pin spec S5), or null. */
interface Seat { a: Board; t: RectTenon; b: Board; m: Mortise; cover: string | null }

/** The covered-mouth note of pinned mortise `m` of world part `b` (stopped pin spec S5): its covers by display name; null for none. */
function coverNote(parts: readonly Board[], b: Board, m: Mortise, tenonPartId: string | undefined, names: ReadonlyMap<string, string>): string | null {
  if (m.pinDiameter === undefined) return null;
  const c = pinMouthCover(parts, b, m, tenonPartId);
  const name = (id: string | null) => (id === null ? null : names.get(id) ?? parts.find((p) => p.id === id)?.name ?? id);
  return pinCoverNote(name(c.entry), name(c.exit), m.pinSpacing !== undefined);
}

/** The Pin select's diameters (drawbore pins spec D6, D7), in the project's units as the wedge and tenon defaults are: 3/16" to
 *  1/2", or 5 to 12 mm. Stored in inches (mm / 25.4 exact). */
const pinDiameters = (units: Units): readonly number[] =>
  isMetric(units) ? [mm(5), mm(6), mm(8), mm(10), mm(12)] : [3 / 16, 1 / 4, 5 / 16, 3 / 8, 1 / 2];
/** The default draw (spec D7): 1/16", or 1.5 mm. */
const defaultDraw = (units: Units): number => (isMetric(units) ? mm(1.5) : 1 / 16);
/** The default station (spec D7): half the tenon's length, at most 1/2" (12 mm); in a groove (fu 759, G11) measured from its floor. */
const defaultAt = (t: RectTenon, units: Units, groove: number): number => groove + Math.min((t.length - groove) / 2, isMetric(units) ? mm(12) : 0.5);

/** The diameter the Pin select suggests (spec D7): 1/4", 3/8" on a tenon 1/2" thick or more; never more than a third of the
 *  tenon's width (the largest listed one within it, else the smallest). */
function suggestedPin(t: RectTenon, units: Units): number {
  const metric = isMetric(units);
  const list = pinDiameters(units);
  const base = t.thickness >= (metric ? mm(12) : 0.5) - EPS ? (metric ? mm(10) : 3 / 8) : (metric ? mm(6) : 1 / 4);
  const most = t.width / 3 + EPS;
  return base <= most ? base : [...list].reverse().find((d) => d <= most) ?? list[0]!;
}

/**
 * The Drawbore pin block on a SEATED tenon's row (drawbore pins spec D6, D7): `Pin` (None or a diameter), and while pinned
 * `From the shoulder` (the mortise's `pinAt`, read from this tenon's shoulder, `pinAtShoulder`), `Draw` (that less the tenon's `pinAt`, derived, D2) and `Bored from` (the
 * mortise's across dimension's two sides, in the mortised part's face words). Every change sends the WHOLE spec to the store's
 * `setDrawbore` (the closure, one undo entry); a select's refusal shows on the section's alert, a field's at the field. Picking a
 * diameter from None takes the defaults (D7): From the shoulder half the tenon's length, at most 1/2"; Draw 1/16"; the min side.
 * `Along the mortise` (D11) edits the mortise pin's `pinOffset`, signed (away from the mortise's `alongFrom` end; the tenon's
 * own offset is computed by the store, never typed); from None it defaults through `defaultPinOffset` (0, else a quarter of the
 * mortise either way, so a corner leg's second pin clears the first).
 * `Pin runs` (stopped pin spec S8, fu 1058): `Right through` or `Stopped`, with `Bore depth` (the mortise's `pinDepth`) while stopped.
 * From None the side and depth are `defaultDrawborePlace`'s (S6 on the whole closure: an uncovered side, stopped when a far mouth is
 * covered, at the largest depth any member needs, never one the store refuses), decided after
 * the offset; switching to Stopped takes `stoppedPinDepth` for the current side, and (Claude's call) a side change on a stopped pin
 * takes it for the NEW side, since a depth is measured from the face it is bored from and the old number means another place;
 * likewise a diameter change on a stopped pin takes it for the NEW diameter (the bearing is one diameter: a fatter pin kept at the
 * old depth would stop short).
 * `Pins` (two pins spec T8, fu 1063): `One` or `Two`, after `Pin`, with `Spacing` (the pair's `pinSpacing`, centre to centre) while
 * two. From None the joint is pinned with ONE pin (nothing changes for a user who never asks for two); choosing Two takes the spacing
 * `defaultPinSpacing` (half the flat run on the grid) and the offset `defaultPairOffset` for that pair (T7), the stored side and depth
 * kept; One drops the spacing, the offset kept. Every other change sends the stored spacing with the rest of the spec, so editing
 * the draw, the side or the diameter never turns a pair back into one pin.
 * `Stagger` (pin stagger spec G8, fu 1064): while two, after `Spacing`, the mortise's `pinStagger` (signed, its `+` bore that much
 * farther in; 0 = in line), sent with the whole spec like the spacing; a tenon pinned alone shows its own times σ (`pinSense`), in
 * the mortise's frame. One → Two takes none (a new pair is in line); Two → One drops it.
 * A pin on one side only reads its side's numbers, the rest at the defaults. The joint's state is noted (`drawboreText`), and
 * under it which part covers a mouth of the bore (`seat.cover`, S5).
 */
function DrawborePin({ seat, units, onRefused }: { seat: Seat; units: Units; onRefused: (r: string | null) => void }) {
  const setDrawbore = useStore((s) => s.setDrawbore);
  const pinId = useId();
  const fromId = useId();
  const runsId = useId();
  const pegId = useId();
  const doc = useStore((s) => s.doc);
  const catalog = useMemo(() => catalogOf(doc), [doc]);
  const pinsId = useId();
  const { a, t, b, m } = seat;
  const diameter = t.pinDiameter ?? m.pinDiameter;
  const firstAt = defaultAt(t, units, mortiseGroove(b, m)?.depth ?? 0);
  const DEFAULT_DRAW = defaultDraw(units);
  const PIN_DIAMETERS = pinDiameters(units);
  // From THIS tenon's shoulder; the mortise's own number is from its mouth, which a tenon entering at the exit faces away from (fu 1131).
  const turn = (x: number) => pinAtShoulder(a, t, b, m, x);
  const at = m.pinAt !== undefined ? turn(m.pinAt) : t.pinAt !== undefined ? t.pinAt + DEFAULT_DRAW : firstAt;
  const draw = m.pinAt !== undefined && t.pinAt !== undefined ? at - t.pinAt : DEFAULT_DRAW;
  const from: CutFrom = m.pinFrom ?? 'min';
  const offset = m.pinOffset ?? 0;
  const depth = m.pinDepth;
  const spacing = m.pinSpacing ?? t.pinSpacing;
  // G8: the stagger in the MORTISE's frame (the spec's); a tenon's own is σ times it (σ is its own inverse).
  const stagger = m.pinStagger ?? (t.pinStagger !== undefined ? pinSense(a, t, b, m) * t.pinStagger : undefined);
  const across = acrossOf(m);
  // The WHOLE spec, the stored depth, spacing and stagger carried unless the patch names one (`depth: undefined` is right through,
  // `spacing: undefined` one pin, `stagger: undefined` in line).
  type Patch = Partial<{ diameter: number; at: number; draw: number; from: CutFrom; offset: number; depth: number | undefined; spacing: number | undefined; stagger: number | undefined; pegMaterial: string | undefined }>;
  // fu 1067: the stored peg wood is carried too (a re-pin without it strips it), unless the patch names `pegMaterial`
  // (`undefined` is Same as the mortised part). A stored pick that left the catalog is not carried (the store would refuse it).
  const send = (patch: Patch) => {
    const { depth: d, spacing: sp, stagger: g, pegMaterial: pw, ...rest } = { diameter: diameter ?? suggestedPin(t, units), at, draw, from, offset, depth, spacing, stagger, pegMaterial: m.pegMaterial !== undefined && catalog.ids.includes(m.pegMaterial) ? m.pegMaterial : undefined, ...patch };
    return setDrawbore(a.id, t.id, { ...rest, ...(pw !== undefined ? { pegMaterial: pw } : {}), ...(d !== undefined ? { depth: d } : {}), ...(sp !== undefined ? { spacing: sp } : {}),
      ...(sp !== undefined && g !== undefined ? { stagger: g } : {}) });
  };
  // T7: a pair's default spacing and the offset for it, judged with the stored pin's numbers.
  const pairFromOne = () => {
    const sp = defaultPinSpacing(m, units);
    const off = defaultPairOffset(b, m, { diameter: diameter ?? suggestedPin(t, units), at: turn(at), from, spacing: sp }, units);
    return send({ spacing: sp, offset: off, stagger: undefined });
  };
  // S6's stopped depth for side `side` (the stored pin's numbers, that side; diameter `d`, else the stored one).
  const stopAt = (side: CutFrom, d = diameter ?? suggestedPin(t, units)) => stoppedPinDepth(b, { ...m, pinDiameter: d, pinAt: turn(at), pinFrom: side }, units);
  const pinFromNone = (d: number) => {
    const off = defaultPinOffset(b, m, { diameter: d, at: turn(firstAt), from: 'min' });
    // The side and depth judged on the WHOLE closure through the store's own decision (`defaultDrawborePlace`), read at the click.
    const place = defaultDrawborePlace(useStore.getState().doc, a.id, t.id, { diameter: d, at: firstAt, draw: DEFAULT_DRAW, offset: off }, units);
    return send({ diameter: d, at: firstAt, draw: DEFAULT_DRAW, from: place.from, offset: off, depth: place.depth });
  };
  const suggested = suggestedPin(t, units);
  const listed = diameter === undefined || PIN_DIAMETERS.some((d) => Math.abs(d - diameter) <= EPS) ? [...PIN_DIAMETERS] : [...PIN_DIAMETERS, diameter].sort((x, y) => x - y);
  const state = drawbore(a, t, b, m);
  // fu 1066: a select's refusal shows under THAT select, in this block (not the section's line under the whole Tenons block,
  // often off-screen); it belongs to the joint AS IT WAS (`RectTenons`' rule): any change to either half retires it, and a
  // refused action leaves both untouched. Each answer also clears the section's line (the block now speaks for itself).
  type Control = 'pin' | 'pins' | 'from' | 'runs' | 'peg';
  const [refusal, setRefusal] = useState<{ at: Control; text: string } | null>(null);
  useEffect(() => { setRefusal(null); }, [t, m]);
  const answer = (at: Control) => (r: string | null) => { setRefusal(r === null ? null : { at, text: r }); onRefused(null); };
  const alertAt = (at: Control) => (refusal?.at === at ? <p className="field-error" role="alert">{refusal.text}</p> : null);
  return (
    <div className="field-grid field-grid-2" role="group" aria-label={DT.heading}>
      <div className="field field-wide">
        <label htmlFor={pinId}>{DT.pin}</label>
        <select id={pinId} className="input" value={diameter === undefined ? '' : String(listed.find((d) => Math.abs(d - diameter) <= EPS))}
          onChange={(e) => answer('pin')(e.target.value === '' ? setDrawbore(a.id, t.id, null)
            : diameter === undefined ? pinFromNone(Number(e.target.value))
              : send(depth === undefined ? { diameter: Number(e.target.value) }
                : { diameter: Number(e.target.value), depth: stopAt(from, Number(e.target.value)) }))}>
          <option value="">{DT.none}</option>
          {listed.map((d) => <option key={d} value={String(d)}>{drawborePinOption(formatLength(d, units), Math.abs(d - suggested) <= EPS)}</option>)}
        </select>
        {alertAt('pin')}
      </div>
      {diameter !== undefined && (
        <div className="field">
          <label htmlFor={pinsId}>{DT.pins}</label>
          <select id={pinsId} className="input" value={spacing === undefined ? 'one' : 'two'}
            onChange={(e) => answer('pins')(e.target.value === 'two' ? pairFromOne() : send({ spacing: undefined, stagger: undefined }))}>
            <option value="one">{DT.one}</option>
            <option value="two">{DT.two}</option>
          </select>
          {alertAt('pins')}
        </div>
      )}
      {diameter !== undefined && spacing !== undefined && <DimensionField label={DT.spacing} value={spacing} units={units} onCommit={(v) => send({ spacing: v }) ?? undefined} />}
      {diameter !== undefined && spacing !== undefined && <DimensionField label={DT.stagger} value={stagger ?? 0} units={units} allowNegative onCommit={(v) => send({ stagger: v }) ?? undefined} />}
      {diameter !== undefined && <DimensionField label={DT.at} value={at} units={units} onCommit={(v) => send({ at: v }) ?? undefined} />}
      {diameter !== undefined && <DimensionField label={DT.draw} value={draw} units={units} allowNegative onCommit={(v) => send({ draw: v }) ?? undefined} />}
      {diameter !== undefined && <DimensionField label={DT.along} value={offset} units={units} allowNegative onCommit={(v) => send({ offset: v }) ?? undefined} />}
      {diameter !== undefined && (
        <div className="field">
          <label htmlFor={fromId}>{DT.from}</label>
          <select id={fromId} className="input" value={from} onChange={(e) => {
            const side = e.target.value as CutFrom;
            answer('from')(send(depth === undefined ? { from: side } : { from: side, depth: stopAt(side) }));
          }}>
            {SIDES.map((side) => <option key={side} value={side}>{faceOptionText(across, side)}</option>)}
          </select>
          {alertAt('from')}
        </div>
      )}
      {diameter !== undefined && (
        <div className="field">
          <label htmlFor={runsId}>{DT.runs}</label>
          <select id={runsId} className="input" value={depth === undefined ? 'through' : 'stopped'}
            onChange={(e) => answer('runs')(send({ depth: e.target.value === 'stopped' ? stopAt(from) : undefined }))}>
            <option value="through">{DT.through}</option>
            <option value="stopped">{DT.stopped}</option>
          </select>
          {alertAt('runs')}
        </div>
      )}
      {diameter !== undefined && depth !== undefined && <DimensionField label={DT.depth} value={depth} units={units} onCommit={(v) => send({ depth: v }) ?? undefined} />}
      {diameter !== undefined && (
        <div className="field">
          <label htmlFor={pegId}>{DT.pegWood}</label>
          <select id={pegId} className="input" value={m.pegMaterial !== undefined && catalog.ids.includes(m.pegMaterial) ? m.pegMaterial : ''}
            onChange={(e) => answer('peg')(send({ pegMaterial: e.target.value === '' ? undefined : e.target.value }))}>
            <option value="">{DT.pegSame}</option>
            {catalog.ids.filter((id) => materialKind(id) === 'solid').map((id) => <option key={id} value={id}>{catalog.label(id)}</option>)}
          </select>
          {alertAt('peg')}
        </div>
      )}
      {/* fu 1072: unpicked pegs take the mortised part's wood (`pegsOf`); a sheet good cannot be split into pegs. Full width, below the select. */}
      {diameter !== undefined && (m.pegMaterial === undefined || !catalog.ids.includes(m.pegMaterial)) && materialKind(b.material) !== 'solid' && (
        <p className="field-note field-wide" role="status">{pegSheetNote(catalog.label(b.material))}</p>
      )}
      {state !== null && <p className="field-note field-wide" role={state.state === 'drawbored' ? undefined : 'status'}>{cap(drawboreText(state, units))}</p>}
      {seat.cover !== null && <p className="field-note field-wide" role="status">{seat.cover}</p>}
    </div>
  );
}

/** `Flare each end` (flared mortises spec M9, M15): blank is None. */
function FlareField({ value, units, onCommit, onErrorChange }: { value: number | null; units: Units; onCommit: (n: number | null) => void; onErrorChange?: (bad: boolean) => void }) {
  return (
    <AutoField label={MF.flare} value={value} show={(v) => formatLength(v, units)} parse={(t) => { const n = parseLength(t, units); return n !== null && n > 0 ? n : null; }}
      error={FLARE_ERROR} blank={WEDGES_NONE} onCommit={onCommit} onErrorChange={onErrorChange ?? (() => {})} />
  );
}

/** One stored tenon (every hook above every branch: AngleCuts' crash class). Edits are the store's `updateRectTenon` (the
 *  part grows or shrinks by a Length change; refused only when the edit ADDS a fault), returned to the field as its error. */
function StoredTenon({ board, tenon, relation, acrossGrain, seat, onRefused }: {
  board: Board; tenon: RectTenon; relation: ThroughRelation | null; acrossGrain: string | null;
  /** The mortise the tenon is seated in, or null: the Drawbore pin block shows only on a seated tenon (spec D6). */
  seat: Seat | null; onRefused: (r: string | null) => void;
}) {
  const units = useStore((s) => s.doc.units);
  const doc = useStore((s) => s.doc);
  const updateRectTenon = useStore((s) => s.updateRectTenon);
  const removeRectTenon = useStore((s) => s.removeRectTenon);
  const mortiseToFitCheck = useStore((s) => s.mortiseToFitCheck);
  const mortiseToFit = useStore((s) => s.mortiseToFit);
  const mortiseRefitCheck = useStore((s) => s.mortiseRefitCheck);
  const refitMortise = useStore((s) => s.refitMortise);
  const cutToFitCheck = useStore((s) => s.cutToFitCheck);
  const cutToFit = useStore((s) => s.cutToFit);
  // The flare Mortise to fit and Fit again cut (flared mortises spec M9): offered while a tenon that may have one is wedged and unseated.
  const [flare, setFlare] = useState<number | null>(null);
  const [flareBad, setFlareBad] = useState(false);
  const flareOffered = seat === null && mayFlare(tenon);
  const flared = flareOffered ? flare ?? undefined : undefined;
  // Hidden (the tenon seated, or no longer wedged), a typed flare or its refusal is forgotten: Fit again then keeps the mortise's own.
  useEffect(() => { if (!flareOffered) { setFlare(null); setFlareBad(false); } }, [flareOffered]);
  const draft = draftOf(board, tenon);
  const attempt = (patch: Partial<TenonDraft>) => updateRectTenon(board.id, tenon.id, withHaunchDefaults(withWedgeDefaults({ ...draft, ...patch }, units), units)) ?? undefined;
  // A fault the stored tenon already has (a later edit caused it) is KEPT and noted: it builds nothing (inv 67).
  const kept = useMemo(() => rectTenonFaultWords(board, tenon), [board, tenon]);
  // A faulted drawbore pin is KEPT and noted (spec D4): it draws no bore, the tenon still builds.
  const pinFaults = useMemo(() => tenonPinFaults(board, tenon).map((f) => tenonPinFaultText(f, tenon.pinSpacing !== undefined)), [board, tenon]);
  // A negative shoulder is never printed (fu 744): the kept fault's sentence says what is wrong.
  const shoulders = rectTenonShoulders(board, tenon, units);
  // Mortise to fit's readout and the button's state come from the ONE decision the click runs (`mortiseToFitCheck`, controller
  // ruling), recomputed per document in a memo (never a selector returning a fresh object, inv 43's rule).
  const fit = useMemo(() => {
    // The check throws for a stale part or tenon id; only that case (the part or tenon gone from the document this render
    // reads) is quiet. Anything else is a real error and is rethrown.
    let check: ReturnType<typeof mortiseToFitCheck>;
    let again: ReturnType<typeof mortiseRefitCheck>;
    try { check = mortiseToFitCheck(board.id, tenon.id, flared); again = mortiseRefitCheck(board.id, tenon.id, flared); } catch (e) {
      const live = worldParts(doc).find((b) => b.id === board.id);
      if (!live || !rectTenonsOf(live).some((t) => t.id === tenon.id)) return null;
      throw e;
    }
    const said = <P extends { receiverId: string }>(p: P, words: (p: P, name: string, units: typeof doc.units, on?: Board) => string) =>
      words(p, displayNames(doc).get(p.receiverId) ?? p.receiverId, doc.units, worldParts(doc).find((b) => b.id === p.receiverId));
    // Fit again (fu 738): its sentence stands in for Mortise to fit's refusal (that mortise is what is in the way), and beside its
    // readout when a second mortise could be cut too; a refused re-fit is said only when neither can be done.
    const refit = again !== null && typeof again !== 'string' ? said(again, mortiseRefitText) : null;
    if (typeof check !== 'string') return { ready: true, text: said(check, mortiseFitText), refit };
    return { ready: false, text: refit === null ? (typeof again === 'string' ? again : check) : null, refit };
  }, [doc, board.id, tenon.id, flared, mortiseToFitCheck, mortiseRefitCheck]);
  // Cut to fit (fu 739): offered only while the shoulder lies on no face; its readout and the click are the one decision.
  const cutTo = useMemo(() => {
    const plan = cutToFitCheck(board.id, tenon.id);
    if (plan === null || typeof plan === 'string') return plan;
    const names = displayNames(doc);
    const nameOf = (id: string) => names.get(id) ?? id;
    return { text: cutToFitText(plan, nameOf(board.id), nameOf(plan.targetId), plan.cut && angleLine(plan.after, plan.cut, doc.units), doc.units) };
  }, [doc, board.id, tenon.id, cutToFitCheck]);
  return (
    <div className="cut" role="group" aria-label={`Tenon at the length ${tenon.end} end`}>
      <div className="cut-head"><span className="cut-label">{tenonEndOption(tenon.end)}</span></div>
      <p className="field-note">{rectTenonLine(board, tenon, units)}{relation ? `, ${throughRelationText(relation, units)}` : ''}</p>
      {acrossGrain !== null && <p className="field-note">{wedgesAcrossGrainNote(acrossGrain)}</p>}
      <TenonFields board={board} draft={draft} units={units} onCommit={attempt} onRefused={onRefused} />
      {shoulders !== null && <p className="field-note">{shoulders}</p>}
      {kept.length > 0 && <p className="field-note" role="status">{rectTenonKept(kept)}</p>}
      {pinFaults.length > 0 && <p className="field-note" role="status">{pinKept(pinFaults, tenon.pinSpacing !== undefined)}</p>}
      {seat && <DrawborePin seat={seat} units={units} onRefused={onRefused} />}
      {flareOffered && (
        <div className="field-grid field-grid-2">
          <FlareField value={flare} units={units} onCommit={setFlare} onErrorChange={setFlareBad} />
        </div>
      )}
      {fit?.text && <p className="field-note">{fit.text}</p>}
      {fit?.refit && <p className="field-note">{fit.refit}</p>}
      {cutTo && <p className="field-note">{typeof cutTo === 'string' ? cutTo : cutTo.text}</p>}
      <div className="row">
        <button disabled={!fit?.ready || (flareOffered && flareBad)} onClick={() => onRefused(mortiseToFit(board.id, tenon.id, flared))}>{MORTISE_TO_FIT}</button>
        {fit?.refit && <button disabled={flareOffered && flareBad} onClick={() => onRefused(refitMortise(board.id, tenon.id, flared))}>{MORTISE_REFIT}</button>}
        {cutTo && typeof cutTo !== 'string' && <button onClick={() => onRefused(cutToFit(board.id, tenon.id))}>{CUT_TO_FIT}</button>}
        <button onClick={() => onRefused(removeRectTenon(board.id, tenon.id))}>Remove</button>
      </div>
    </div>
  );
}

/** A sliding dovetail's tail (sliding dovetails spec S6): its bench line and Remove, which shrinks the part back; no number is edited alone. */
function StoredTail({ board, tenon, onRefused }: { board: Board; tenon: RectTenon; onRefused: (r: string | null) => void }) {
  const units = useStore((s) => s.doc.units);
  const removeSlidingHalf = useStore((s) => s.removeSlidingHalf);
  return (
    <div className="cut" role="group" aria-label={`Sliding dovetail at the length ${tenon.end} end`}>
      <div className="cut-head"><span className="cut-label">{tenonEndOption(tenon.end)}</span></div>
      <p className="field-note">{rectTenonLine(board, tenon, units)}</p>
      <SlidingHalfNotes boardId={board.id} featureId={tenon.id} />
      <div className="row">
        <button onClick={() => onRefused(removeSlidingHalf(board.id, tenon.id))}>Remove</button>
      </div>
    </div>
  );
}

/** Add tenon (spec §3.1): an End select of the free ends and the five fields over `tenonDefaults` until typed. Every refusal
 *  is the store's, shown on the section's error line; Add is disabled while a field shows its own refusal (fu 218). The grow
 *  note and the button's state come from the ONE decision the click runs (`addRectTenonCheck`, fu 749: as Mortise to fit's
 *  readout): a refusal replaces the grow note and disables Add. */
function AddTenon({ board, onRefused }: { board: Board; onRefused: (r: string | null) => void }) {
  const units = useStore((s) => s.doc.units);
  const doc = useStore((s) => s.doc);
  const addRectTenon = useStore((s) => s.addRectTenon);
  const addRectTenonCheck = useStore((s) => s.addRectTenonCheck);
  const free = ENDS.filter((e) => !rectTenonAt(board, e));
  const [end, setEnd] = useState<End>(free[0] ?? 'min');
  const [typed, setTyped] = useState<Partial<TenonDraft>>({});
  const [refused, setRefused] = useState<Partial<Record<keyof TenonDraft, boolean>>>({});
  // The drafts belong to the part they were typed for: another part retires them.
  useEffect(() => { setTyped({}); setRefused({}); }, [board.id]);
  const at = free.includes(end) ? end : free[0]!;
  const drafted = withHaunchDefaults(withWedgeDefaults({ ...tenonDefaults(board, units), ...typed }, units), units);
  // A picked wedge wood that has left the catalog reads as Same as the part, in this form's own render (the Apron rule, fu 1053).
  const { wedgeMaterial: picked, ...unpicked } = drafted;
  const draft: TenonDraft = picked === undefined || catalogOf(doc).ids.includes(picked) ? drafted : unpicked;
  const { length, width, thickness, widthOffset, thicknessOffset, wedges, wedgeDepth, wedgeKerf, wedgeMaterial, wedgeFat, haunchFrom, haunchInset, haunchLength, ends } = draft;
  // Recomputed per document and per draft value (never a selector returning a fresh object, inv 43's rule).
  const check = useMemo(() => addRectTenonCheck(board.id, at, { length, width, thickness, widthOffset, thicknessOffset, wedges, wedgeDepth, wedgeKerf, wedgeMaterial, wedgeFat, haunchFrom, haunchInset, haunchLength, ends }),
    [doc, board.id, at, length, width, thickness, widthOffset, thicknessOffset, wedges, wedgeDepth, wedgeKerf, wedgeMaterial, wedgeFat, haunchFrom, haunchInset, haunchLength, ends, addRectTenonCheck]);
  // A draft wider or thicker than the part leaves no shoulders line (fu 744): the refusal below says so.
  const shoulders = rectTenonShoulders(board, placed(board, draft), units);
  const flag = (k: keyof TenonDraft) => (r: boolean) => setRefused((f) => (!!f[k] === r ? f : { ...f, [k]: r }));
  return (
    <div className="cut" role="group" aria-label={ADD_TENON}>
      <div className="field">
        <label htmlFor={`rect-tenon-end-${board.id}`}>{TF.end}</label>
        <select id={`rect-tenon-end-${board.id}`} className="input" value={at} onChange={(e) => setEnd(e.target.value as End)}>
          {free.map((e) => <option key={e} value={e}>{tenonEndOption(e)}</option>)}
        </select>
      </div>
      <TenonFields board={board} draft={draft} units={units} commitUnchanged onErrorChange={flag}
        onCommit={(patch) => { setTyped((t) => ({ ...t, ...patch })); onRefused(null); return undefined; }} />
      {shoulders !== null && <p className="field-note">{shoulders}</p>}
      <p className="field-note">{check ?? rectTenonGrows(draft.length, units)}</p>
      <button className="add-cut" disabled={check !== null || Object.entries(refused).some(([k, r]) => r && !(draft.wedges === undefined && (k === 'wedgeDepth' || k === 'wedgeKerf' || k === 'wedgeFat')) && !(draft.haunchFrom === undefined && (k === 'haunchInset' || k === 'haunchLength')))}
        onClick={() => { const r = addRectTenon(board.id, at, draft); onRefused(r); if (r === null) setTyped({}); }}>{ADD_TENON}</button>
    </div>
  );
}

/** One stored mortise: Station, Inset and the sizes editable (`updateMortise`, refused only for what the edit ADDS), its frame,
 *  tilt and twist read-only in the bench line (`mortiseLine`, the cut list's own string), a kept fault noted, Remove. Half of a
 *  loose pair, or any Domino mortise (Dominos spec §7, C5), is read-only: its row, the bench line and Remove. A paired row names a
 *  Domino only when the pair is one (`partner.domino`, from `dominoOf`), never from this mortise's own mark. */
function StoredMortise({ board, mortise, index, partner, cover, onRefused }: { board: Board; mortise: Mortise; index: number; partner: LooseLock | null;
  /** The covered-mouth note of a pinned mortise (stopped pin spec S5), or null. */
  cover: string | null; onRefused: (r: string | null) => void }) {
  const units = useStore((s) => s.doc.units);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const materials = useStore((s) => s.doc.materials);
  const updateMortise = useStore((s) => s.updateMortise);
  const removeMortise = useStore((s) => s.removeMortise);
  const kept = useMemo(() => mortiseFaults(board, mortise, bandTypes), [board, mortise, bandTypes]);
  // The pin is authored on the tenon's row (drawbore pins spec D6); here it is read-only: its line, and a faulted pin noted (D4).
  const pinFaults = useMemo(() => mortisePinFaults(board, mortise).map((f) => mortisePinFaultText(f, mortise.pinSpacing !== undefined)), [board, mortise]);
  const { station, inset, long, short, depth, through } = mortise;
  // A stepped, tilted or twisted mortise can't be round-ended (fu 926, the `round-shape` fault): its Ends select is disabled.
  const endsLocked = hasStep(mortise) || (mortise.tiltAlong ?? 0) !== 0 || (mortise.tiltAcross ?? 0) !== 0 || (mortise.twist ?? 0) !== 0;
  // The blind depth Through OFF restores (spec §6.1): the stored one, else the last typed, else the size defaults'. Never stored on a through mortise.
  // The mortise's own blind depth is remembered while it is through (the stored one is gone then), and a typed one replaces it
  // only once the store took it.
  const lastBlind = useRef<number | undefined>(depth);
  if (depth !== undefined) lastBlind.current = depth;
  const blindDepth = lastBlind.current ?? mortiseSizeDefaults(units).depth;
  const attempt = (patch: Partial<Pick<Mortise, 'station' | 'inset' | 'long' | 'short' | 'depth'>> & { through?: boolean }) => {
    const { through: asThrough = through === true, depth: asDepth = blindDepth, ...rest } = patch;
    return updateMortise(board.id, mortise.id, { station, inset, long, short, ...rest, ...(asThrough ? { through: true as const } : { depth: asDepth }) }) ?? undefined;
  };
  // A pair's PICKED tenon material (fu 900, C10) by its catalog label (a spline row's rule); none when it is part A's fallback.
  const pickedLabel = (p: LooseLock) => (p.material === undefined ? undefined : catalogOf({ materials }).label(p.material));
  if (partner !== null || mortise.domino !== undefined) {
    const row = partner === null ? dominoUnpairedRow(mortise.domino!)
      : partner.domino !== undefined ? dominoMortiseRow(partner.domino, partner.partner, partner.via, pickedLabel(partner))
        : looseMortiseRow(partner.partner, partner.via, pickedLabel(partner));
    return (
      <div className="cut" role="group" aria-label={`Mortise ${index + 1}`}>
        <p className="field-note">{row}</p>
        <p className="field-note">{mortiseLine(board, mortise, units, bandTypes)}</p>
        {partner === null && kept.length > 0 && <p className="field-note" role="status">{mortiseKept(kept, { board, mortise })}</p>}
        {pinFaults.length > 0 && <p className="field-note" role="status">{pinKept(pinFaults, mortise.pinSpacing !== undefined)}</p>}
        {cover !== null && <p className="field-note" role="status">{cover}</p>}
        <div className="row"><button onClick={() => removeMortise(board.id, mortise.id)}>Remove</button></div>
      </div>
    );
  }
  return (
    <div className="cut" role="group" aria-label={`Mortise ${index + 1}`}>
      <p className="field-note">{mortiseLine(board, mortise, units, bandTypes)}</p>
      {kept.length > 0 && <p className="field-note" role="status">{mortiseKept(kept, { board, mortise })}</p>}
      {pinFaults.length > 0 && <p className="field-note" role="status">{pinKept(pinFaults, mortise.pinSpacing !== undefined)}</p>}
      {cover !== null && <p className="field-note" role="status">{cover}</p>}
      <div className="field-grid field-grid-2">
        <DimensionField label={MF.station} value={station} min={0} units={units} onCommit={(v) => attempt({ station: v })} />
        <DimensionField label={MF.inset} value={inset} min={0} units={units} onCommit={(v) => attempt({ inset: v })} />
        <DimensionField label={MF.long} value={long} units={units} onCommit={(v) => attempt({ long: v })} />
        <DimensionField label={MF.short} value={short} units={units} onCommit={(v) => attempt({ short: v })} />
        <DimensionField label={MF.depth} value={through ? mortiseDepth(board, mortise) : depth ?? null} units={units} disabled={through === true}
          onCommit={(v) => { const r = attempt({ depth: v }); if (r === undefined) lastBlind.current = v; return r; }} />
        <div className="field">
          <label htmlFor={`mortise-through-${mortise.id}`}>{MF.through}</label>
          <input id={`mortise-through-${mortise.id}`} type="checkbox" checked={through === true}
            onChange={(e) => onRefused(attempt({ through: e.target.checked }) ?? null)} />
        </div>
        <div className="field">
          <label htmlFor={`mortise-ends-${mortise.id}`}>{MF.ends}</label>
          <select id={`mortise-ends-${mortise.id}`} className="input" value={mortise.ends === 'round' ? 'round' : 'square'} disabled={endsLocked}
            title={endsLocked ? MORTISE_ENDS_LOCKED : undefined}
            onChange={(e) => onRefused(updateMortise(board.id, mortise.id, { station, inset, long, short, ...(through ? { through: true as const } : { depth: depth ?? blindDepth }),
              ends: e.target.value === 'round' ? 'round' : null }) ?? null)}>
            <option value="square">{LOOSE_ENDS_SQUARE}</option>
            <option value="round">{LOOSE_ENDS_ROUND}</option>
          </select>
        </div>
        {(mortise.flare !== undefined || !(hasStep(mortise) || mortise.ends === 'round')) && (
          <FlareField value={mortise.flare ?? null} units={units}
            onCommit={(n) => onRefused(updateMortise(board.id, mortise.id, { station, inset, long, short, ...(through ? { through: true as const } : { depth: depth ?? blindDepth }), flare: n }) ?? null)} />
        )}
      </div>
      <div className="row"><button onClick={() => removeMortise(board.id, mortise.id)}>Remove</button></div>
    </div>
  );
}

type Frame = Pick<Mortise, 'face' | 'from' | 'along' | 'alongFrom' | 'acrossFrom'>;
type MortiseDraft = Pick<Mortise, 'station' | 'inset' | 'long' | 'short' | 'depth'>;
/** The Add mortise frame's default (spec §4.1): the width face's min side (a stile's edge), along the length, from the min end and side. */
const FRAME0: Frame = { face: 'width', from: 'min', along: 'length', alongFrom: 'min', acrossFrom: 'min' };

/** Add mortise (spec §4.1): Face (Holes' words and order; default the width face's min side, a stile's edge), Along, the
 *  station's end and the inset's side; Station and Inset follow the face's centre until typed; the sizes `mortiseSizeDefaults`.
 *  No tilt or twist: the new mortise is square to its face. */
function AddMortise({ board, onRefused }: { board: Board; onRefused: (r: string | null) => void }) {
  const units = useStore((s) => s.doc.units);
  const addMortise = useStore((s) => s.addMortise);
  const [frame, setFrame] = useState<Frame>(FRAME0);
  const [typed, setTyped] = useState<Partial<MortiseDraft>>({});
  const [refused, setRefused] = useState<Partial<Record<keyof MortiseDraft, boolean>>>({});
  const [through, setThrough] = useState(false);
  const [roundEnds, setRoundEnds] = useState(false);
  // Every draft, the frame included, belongs to the part it was chosen for: another part retires it.
  useEffect(() => { setFrame(FRAME0); setTyped({}); setRefused({}); setThrough(false); setRoundEnds(false); }, [board.id]);
  const across = acrossOf(frame);
  const draft: MortiseDraft = { station: board[frame.along] / 2, inset: board[across] / 2, ...mortiseSizeDefaults(units), ...typed };
  const set = (patch: Partial<Frame>) => {
    let next = { ...frame, ...patch };
    // A face onto the mortise's direction swaps the two (Holes' rule): it keeps running along the old face dimension.
    if (next.along === next.face) next = { ...next, along: frame.face };
    // Station and Inset are measured along new dimensions: back to the face's centre.
    if (next.face !== frame.face || next.along !== frame.along) setTyped(({ station: _s, inset: _i, ...rest }) => rest);
    setFrame(next);
    onRefused(null);
  };
  const commit = (k: keyof MortiseDraft) => (v: number) => { setTyped((t) => ({ ...t, [k]: v })); onRefused(null); };
  const flag = (k: keyof MortiseDraft) => (r: boolean) => setRefused((f) => (!!f[k] === r ? f : { ...f, [k]: r }));
  const id = (k: string) => `mortise-${k}-${board.id}`;
  const dim = (k: keyof MortiseDraft, min?: number) => (
    <DimensionField label={MF[k]} value={draft[k] ?? null} units={units} commitUnchanged min={min} onCommit={commit(k)} onErrorChange={flag(k)} />
  );
  // A new mortise is square to its face, so a through one is as deep as the part is along the face's dimension.
  const throughDepth = board[frame.face];
  return (
    <div className="cut" role="group" aria-label={ADD_MORTISE}>
      <div className="field-grid field-grid-2">
        <div className="field field-wide">
          <label htmlFor={id('face')}>{MF.face}</label>
          <select id={id('face')} className="input" value={`${frame.face}|${frame.from}`} onChange={(e) => {
            const [face, from] = e.target.value.split('|') as [Dimension, CutFrom];
            set({ face, from });
          }}>
            {DIMS.flatMap((d) => SIDES.map((s) => <option key={`${d}|${s}`} value={`${d}|${s}`}>{faceOptionText(d, s)}</option>))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={id('along')}>{MF.along}</label>
          <select id={id('along')} className="input" value={frame.along} onChange={(e) => set({ along: e.target.value as Dimension })}>
            {DIMS.filter((d) => d !== frame.face).map((d) => <option key={d} value={d}>{cap(d)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={id('from')}>{MF.alongFrom}</label>
          <select id={id('from')} className="input" value={frame.alongFrom} onChange={(e) => set({ alongFrom: e.target.value as CutFrom })}>
            {SIDES.map((s) => <option key={s} value={s}>{`${cap(frame.along)} ${s} ${endWord(frame.along)}`}</option>)}
          </select>
        </div>
        {dim('station', 0)}
        <div className="field">
          <label htmlFor={id('side')}>{MF.acrossFrom}</label>
          <select id={id('side')} className="input" value={frame.acrossFrom} onChange={(e) => set({ acrossFrom: e.target.value as CutFrom })}>
            {SIDES.map((s) => <option key={s} value={s}>{`${cap(across)} ${s} ${endWord(across)}`}</option>)}
          </select>
        </div>
        {dim('inset', 0)}
        {dim('long')}
        {dim('short')}
        {through
          ? <DimensionField label={MF.depth} value={throughDepth} units={units} disabled onCommit={() => undefined} />
          : dim('depth')}
        <div className="field">
          <label htmlFor={id('through')}>{MF.through}</label>
          <input id={id('through')} type="checkbox" checked={through} onChange={(e) => { setThrough(e.target.checked); onRefused(null); }} />
        </div>
        <div className="field">
          <label htmlFor={id('ends')}>{MF.ends}</label>
          <select id={id('ends')} className="input" value={roundEnds ? 'round' : 'square'} onChange={(e) => { setRoundEnds(e.target.value === 'round'); onRefused(null); }}>
            <option value="square">{LOOSE_ENDS_SQUARE}</option>
            <option value="round">{LOOSE_ENDS_ROUND}</option>
          </select>
        </div>
      </div>
      <button className="add-cut" disabled={Object.entries(refused).some(([k, r]) => r && !(through && k === 'depth'))}
        onClick={() => {
          const { depth, ...rest } = draft;
          const r = addMortise(board.id, { ...frame, ...rest, ...(through ? { through: true as const } : { depth }), ...(roundEnds ? { ends: 'round' as const } : {}) });
          onRefused(r); if (r === null) { setTyped({}); setThrough(false); setRoundEnds(false); }
        }}>{ADD_MORTISE}</button>
    </div>
  );
}

/**
 * The Tenons and Mortises sections (apron tenons spec §5.4; hand-placed tenons spec §3, §4, §5), after Round tenons, inside
 * Properties' `EditLock` (inv 47). Each stored feature shows its bench words, its fields (`DimensionField`, commit on blur or
 * Enter) and Remove; a tenon also shows its shoulders and Mortise to fit. An Add form for each (Add tenon only while an end of
 * the length is free). Every decision is the store's (`addRectTenon`, `updateRectTenon`, `mortiseToFit`, `addMortise`,
 * `updateMortise`, `removeRectTenon`, `removeMortise`); every word is `rectTenonText.ts`'. A refusal of a button shows on the
 * section's error line, a field's at the field; the Drawbore pin block's selects under their own select (fu 1066, `DrawborePin`).
 */
export function RectTenons({ board }: { board: Board }) {
  const tenons = rectTenonsOf(board);
  const mortises = mortisesOf(board);
  const [tenonError, setTenonError] = useState<string | null>(null);
  const [mortiseError, setMortiseError] = useState<string | null>(null);
  // A refusal belongs to the part AS IT WAS (RoundTenons' rule): any change to the part object retires it; a refused action
  // leaves the part object untouched, so its own alert stays.
  useEffect(() => { setTenonError(null); setMortiseError(null); }, [board]);
  const free = ENDS.some((e) => !rectTenonAt(board, e));
  // Where each tenon ends in a through mortise it is seated in (spec §7.3): this line and the Plans key only, never the cut
  // list. Computed ONCE per document here (a part with no tenon computes nothing), not per StoredTenon.
  const doc = useStore((s) => s.doc);
  const relations = useMemo(() => (tenons.length === 0 ? null : throughRelations(flatDocument(doc).boards, doc.bandTypes)), [doc, tenons.length]);
  // fu 752: a wedged tenon whose wedges spread across its through receiver's grain (`wedgeGrainRisks`, THE rule), the receiver
  // by display name. Once per document; a part with no wedged tenon computes nothing.
  // Drawbore pins spec D6: the mortise each of this part's tenons is seated in (THE recogniser, `mortiseJoints`), once per
  // document; a part with no tenon computes nothing.
  const seats = useMemo(() => {
    if (tenons.length === 0) return null;
    const f = flatDocument(doc);
    const out = new Map<string, Seat>();
    let names: ReadonlyMap<string, string> | null = null;
    for (const j of mortiseJoints(f)) {
      const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
      if (a.id !== board.id) continue;
      const m = mortisesOf(b).find((x) => x.id === j.mortise)!;
      // The covered-mouth note (stopped pin spec S5), on a pinned mortise only; display names read once, when one is needed.
      const cover = m.pinDiameter === undefined ? null : coverNote(f.boards, b, m, a.id, names ??= displayNames(doc));
      out.set(j.tenon, { a, t: rectTenonsOf(a).find((x) => x.id === j.tenon)!, b, m, cover });
    }
    return out;
  }, [doc, board.id, tenons.length]);
  const wedged = tenons.some((t) => t.wedges !== undefined);
  const acrossGrain = useMemo(() => {
    if (!wedged) return null;
    const boards = flatDocument(doc).boards;
    const names = displayNames(doc);
    return new Map([...wedgeGrainRisks(boards, doc.bandTypes)].map(([k, i]) => [k, names.get(boards[i]!.id) ?? boards[i]!.name]));
  }, [doc, wedged]);
  // Which mortises are half of a loose tenon (spec §8), on this part or any part sharing its storage (inv 71): the store gate's
  // own reader, so a row is read-only exactly when an edit would be refused. ONE scan per document here, never per row (a part
  // with no mortise scans nothing).
  const partners = useMemo(() => (mortises.length === 0 ? new Map<string, LooseLock>() : looseLockedMortises(doc, board.id)), [doc, board.id, mortises.length]);
  // The covered-mouth note on each of this part's PINNED mortises (stopped pin spec S5), the joint's own tenon part excluded; once per
  // document, nothing computed on a part with no pinned mortise.
  const pinnedMortise = mortises.some((m) => m.pinDiameter !== undefined);
  const covers = useMemo(() => {
    const out = new Map<string, string>();
    if (!pinnedMortise) return out;
    const f = flatDocument(doc);
    const b = f.boards.find((x) => x.id === board.id);
    if (!b) return out;
    const names = displayNames(doc);
    const own = new Map(mortiseJoints(f).filter((j) => f.boards[j.mortisePart]!.id === board.id).map((j) => [j.mortise, f.boards[j.tenonPart]!.id]));
    for (const m of mortisesOf(b)) {
      const note = coverNote(f.boards, b, m, own.get(m.id), names);
      if (note !== null) out.set(m.id, note);
    }
    return out;
  }, [doc, board.id, pinnedMortise]);
  return (
    <>
      <h3>Tenons{tenons.length > 0 && <span className="h3-count"> · {tenons.length}</span>}</h3>
      {tenons.map((t) => (t.flare !== undefined ? <StoredTail key={t.id} board={board} tenon={t} onRefused={setTenonError} /> : <StoredTenon key={t.id} board={board} tenon={t} relation={relations?.get(relationKey(board.id, t.id)) ?? null}
        acrossGrain={acrossGrain?.get(relationKey(board.id, t.id)) ?? null} seat={seats?.get(t.id) ?? null} onRefused={setTenonError} />))}
      {free && <AddTenon board={board} onRefused={setTenonError} />}
      {tenonError && <p className="field-error" role="alert">{tenonError}</p>}
      <h3>Mortises{mortises.length > 0 && <span className="h3-count"> · {mortises.length}</span>}</h3>
      {mortises.map((m, i) => <StoredMortise key={m.id} board={board} mortise={m} index={i} partner={partners.get(m.id) ?? null} cover={covers.get(m.id) ?? null} onRefused={setMortiseError} />)}
      <AddMortise board={board} onRefused={setMortiseError} />
      {mortiseError && <p className="field-error" role="alert">{mortiseError}</p>}
    </>
  );
}
