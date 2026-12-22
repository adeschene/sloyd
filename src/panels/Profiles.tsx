import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store/store';
import {
  curveFaults, defaultProfile, geometryBoard, profileAsymmetric, profileFields, profileFromFields,
  profileOf, profileToFields, uvDims, DEFAULT_PROFILE_EDGE, PROFILE_EDGES, PROFILE_KINDS,
} from '../document/document';
import type { Board, CutFrom, Dimension, ProfileCut, ProfileEdge, ProfileEnd, ProfileFields, ProfileKind, ProfileSide } from '../document/document';
import { PROFILE_KIND_LABEL, keptRunout, stoppedSeed, canonicalRun, endPos, endToEnd, fallbackCause, oneSide, profileFaults, runDim, runsStraight, travelSign, viewProfileFaults, type ProfileFault } from '../document/profiles';
import { openingCurve, openingWord, throughConsistent } from '../document/profilePath';
import { curveFaultText, curveLine, profileFaultNote, runsStraightNote, sweptLine } from '../document/curveText';
import { endWord } from '../document/holeText';
import { roundRefusal, roundStock, squaredAgain, turnedRound } from '../document/roundStock';
import { ROUND_DIAMETER, SQUARE_AGAIN, TURN_ROUND, roundLine } from '../document/roundStockText';
import { formatLength } from '../units/length';
import { DimensionField } from './DimensionField';
import { Popover } from './Popover';
import { curveEditRefusal, holeRefusal, mortiseRefusal, optionReason, profileAddRefusal, profileFaultKey, refusalFor, PROFILE_REFUSAL } from './curveRefusal';
import { clearPlacement, jointZones } from '../document/jointOverlap';
import type { Control, Draft } from './curveRefusal';
import { cap } from '../document/textCase';

const sideText = (d: Dimension, side: CutFrom) => `${d} ${side} ${endWord(d)}`;
const KIND_LABEL = PROFILE_KIND_LABEL;
const SIZE_LABEL: Record<ProfileKind, Control> = { roundover: 'Radius', cove: 'Radius', ogee: 'Size', bead: 'Radius', thumbnail: 'Reach', chamfer: 'Reach' };
/** The four sides a profile can run along, in the Chamfer row's words (`Width min side`, `Length max end`). */
const SIDES: readonly ProfileSide[] = [
  { across: 'width', from: 'min' }, { across: 'width', from: 'max' }, { across: 'length', from: 'min' }, { across: 'length', from: 'max' },
];
const sideLabel = (s: ProfileSide) => cap(sideText(s.across, s.from));
const sameSide = (a: ProfileSide, b: ProfileSide) => a.across === b.across && a.from === b.from;
const FACE_LABEL: Record<CutFrom, string> = { max: 'Top', min: 'Bottom' };
/** The side an edge runs along (the Side select's value for it: `withSide`'s inverse). */
const sideOfEdge = (e: ProfileEdge): ProfileSide => ({ across: uvDims(e.through)[0] as ProfileSide['across'], from: e.uFrom });
/** Where `+ Add profile ▾` tries a preset (spec I1, Amended (implementation, a2)): PROFILE_EDGES reordered — the top long
 *  edge (DEFAULT_PROFILE_EDGE) first, as before, then the other top sides, then the bottom's in the same order: by face,
 *  then the default's run dimension, then its side, each matching the default first (a stable sort). */
const PRESET_EDGES: readonly ProfileEdge[] = [...PROFILE_EDGES].sort((a, b) => {
  const rank = (e: ProfileEdge) => [e.vFrom !== DEFAULT_PROFILE_EDGE.vFrom, e.through !== DEFAULT_PROFILE_EDGE.through, e.uFrom !== DEFAULT_PROFILE_EDGE.uFrom];
  const ra = rank(a), rb = rank(b);
  for (let i = 0; i < 3; i += 1) if (ra[i] !== rb[i]) return ra[i] ? 1 : -1;
  return 0;
});
type RunKind = 'through' | 'stopped' | 'loop' | `around:${string}`;
const RUN_LABEL: Record<'through' | 'stopped' | 'loop', string> = { through: 'End to end', stopped: 'Stopped', loop: 'All round' };
/**
 * fu 1150 (b) (opening profiles spec O10): the part's openings a profile can run round (its handholds and cut-outs, by
 * `openingCurve`), in stored order, each with its Run label — `Round the handhold`, `Round the cut-out`, numbered in stored
 * order (`Round cut-out 2`) only when the part has more than one of that word — and the face it opens on (fu 1156 (a),
 * pocket-mouth spec M5: a recess's or pocket's own face, `Round the pocket`; a through one's preset face, the top).
 */
function openings(b: Board): { id: string; label: string; face: CutFrom }[] {
  const all = b.curves.filter((c) => openingCurve(b, c.id, c.recess?.face ?? 'max'))
    .map((c) => ({ id: c.id, word: openingWord(b, c.id), face: c.recess?.face ?? 'max' }));
  return all.map((o) => {
    const same = all.filter((x) => x.word === o.word);
    return { id: o.id, face: o.face, label: same.length > 1 ? `Round ${o.word} ${same.indexOf(o) + 1}` : `Round the ${o.word}` };
  });
}
/** fu 893 (ramp stops spec D8): a stopped chamfer's stop kinds. */
const STOPS_LABEL = { routed: 'Routed', ramp: 'Ramp', tongue: "Lamb's tongue" } as const;
type StationRun = { start: ProfileEnd; end: ProfileEnd };
/** The End to end run on `side` (the form `isSwept` judges a side by). */
const throughRun = (side: ProfileSide): StationRun => ({ start: { side: { ...side }, through: 'min' }, end: { side: { ...side }, through: 'max' } });
type Next = Omit<ProfileCut, 'id'>;

/** A symmetric profile is written at facing 'v' (`profileCurve` does not normalise): a roundover with no fillet is then
 *  byte-identical to `cornerCurve`, and reads back as the fields it was written from. */
const normal = (f: ProfileFields): ProfileFields => (profileAsymmetric(f) ? f : { ...f, facing: 'v' });

/** The fu 388 rule, one instance per select: an option whose result would be refused is disabled and says why, judged ONLY
 *  while the select has focus — every edit frame is a render — and afresh when the profile or part changes under it. */
function useReasons<K extends string>(curve: object, board: Board, keys: readonly K[], current: K, judge: (k: K) => string | null) {
  const [focused, setFocused] = useState(false);
  const [judged, setJudged] = useState<{ curve: object; board: Board; reasons: Partial<Record<K, string>> } | null>(null);
  useEffect(() => {
    if (!focused || (judged && judged.curve === curve && judged.board === board)) return;
    const reasons: Partial<Record<K, string>> = {};
    for (const k of keys) {
      if (k === current) continue;
      const refused = judge(k);
      if (refused) reasons[k] = optionReason(refused);
    }
    setJudged({ curve, board, reasons });
  }, [focused, curve, board, judged]); // eslint-disable-line react-hooks/exhaustive-deps -- keys, current and judge derive from curve and board (and the stored part, which board is a memoised function of)
  const reasons: Partial<Record<K, string>> = focused && judged && judged.curve === curve && judged.board === board ? judged.reasons : {};
  return { reasons, focus: { onFocus: () => setFocused(true), onBlur: () => { setFocused(false); setJudged(null); } } };
}

const faultKey = profileFaultKey;
const faultKeys = (b: Board, q: ProfileCut) => new Set(profileFaults(b, q).map(faultKey));
/**
 * The first fault `after` ADDS to a profile stored on `before` (`skip` excepted: the row's own, judged by its caller), with
 * that profile, or null (inv 53: an edit that adds a fault to ANY profile is refused). Read by a row's edit and by + Add
 * profile (R14: Add judged only the preset's own faults, so a stop that followed a bow fell back to straight unrefused).
 */
export function addedToStored(before: Board, after: Board, skip?: string): { hit: ProfileFault; q: ProfileCut } | null {
  for (const q of before.profiles) {
    if (q.id === skip) continue;
    const was = faultKeys(before, q);
    const now = after.profiles.find((x) => x.id === q.id);
    const hit = now && profileFaults(after, now).find((f) => !was.has(faultKey(f)));
    if (hit) return { hit, q };
  }
  return null;
}

function ProfileRow({ board: stored_, profile }: { board: Board; profile: ProfileCut }) {
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const units = useStore((s) => s.doc.units);
  const updateProfile = useStore((s) => s.updateProfile);
  const removeProfile = useStore((s) => s.removeProfile);
  // The geometry readers (faults, bench line, refusals) read the part through its view (spec P4); the stored part keeps the
  // profiles for the post-edit board. A STRAIGHT profile's row reads the view's own curve, so its words carry the stopped run
  // and the profile's faults (curveText reads them off that object); a SWEPT one (profile runs b1: a loop, or End to end
  // round a curve) is the view's own copy in `profiles` — each a stable object per view, for useReasons.
  const board = geometryBoard(stored_);
  const vp = board.profiles.find((x) => x.id === profile.id);
  const curve = vp ? null : board.curves.find((c) => c.id === profile.id)!;
  // fu 1150 (b): a run round an opening is read as a loop is (no side, no stations).
  const around = 'around' in profile.run ? profile.run.around : null;
  const loop = 'loop' in profile.run || around !== null;
  // The row's fields: chunk 1's, from the stored profile. A loop has no side, so its fields are read as the End to end run
  // on the default edge's side (never shown: Side is hidden, and `build` puts the loop back); a run on two sides (b2, B3) as
  // the End to end run on its START side (the Side select's value; `build` puts the stored run back).
  const p = useMemo(() => profileToFields(!('start' in profile.run) ? { ...profile, run: throughRun(sideOfEdge(DEFAULT_PROFILE_EDGE)) }
    : oneSide(profile.run) ? profile : { ...profile, run: throughRun((profile.run as unknown as StationRun).start.side) }), [profile]);
  const [error, setError] = useState<string | null>(null);
  const line = vp ? sweptLine(board, vp, units) : curveLine(board, curve!, units);
  // The first stored fault as a note: a curve fault reads " at this size." (a resize caused it), a profile fault through
  // profileFaultNote (an overlap does not: F5). A swept profile has no chunk-1 curve: its own faults only. A run the view
  // runs straight (final review I1; a saved stop too, Q10) has no fault — its straight form is clean — and says why, by the
  // cause that decided it (`fallbackCause`).
  const storedFaults = vp ? viewProfileFaults(vp).map(profileFaultNote)
    : [...curveFaults(board, curve!).map((x) => `${cap(curveFaultText(x))} at this size.`), ...viewProfileFaults(curve!).map(profileFaultNote),
      ...(runsStraight(curve!) ? [runsStraightNote(fallbackCause(curve!) ?? 'too-tight')] : [])];
  // A loop reads as its fields' side above. Side is Start's side; Stop side (b2, Q26) is End's.
  const run0: StationRun = loop ? throughRun(sideOfEdge(DEFAULT_PROFILE_EDGE)) : profile.run as StationRun;
  const side: ProfileSide = run0.start.side;
  const stopSide: ProfileSide = run0.end.side;
  const twoSides = !loop && !sameSide(side, stopSide);
  const dim = runDim(side);
  const L = stored_[dim];
  const stopped = !loop && !endToEnd(run0);
  /** The stored next profile for new fields: the run kept (a loop stays a loop), its ends re-sided and re-ordered (a Face
   *  or Side change keeps the stations; P11). A run on two sides is kept as stored — never re-sided (its Side select moves
   *  Start alone) or re-ordered (Q16) — except that a Face change swaps its ends, so the same sides stay profiled (Q26: the
   *  travel reverses on the other face, as `mirrorProfile`'s thickness mirror does). */
  const build = (nextFields: ProfileFields, run: ProfileCut['run'] = profile.run): Next => {
    const next = profileFromFields(normal(nextFields));
    if ('around' in run) return { ...next, run: { around: run.around } };
    if ('loop' in run) return { ...next, run: { loop: true } };
    if (endToEnd(run)) return next;
    if (!oneSide(run)) {
      const two = run as unknown as StationRun;   // oneSide's guard narrows its false branch to never: a station run's type is one shape
      return { ...next, run: next.face === profile.face ? two : { start: two.end, end: two.start } };
    }
    const ns = next.run as StationRun;
    const reSide = (e: ProfileEnd): ProfileEnd => ({ ...e, side: { ...ns.start.side } });
    return { ...next, run: canonicalRun(stored_, next.face, { start: reSide(run.start), end: reSide(run.end) }) };
  };
  /** fu 893 (ramp stops spec D7): every row edit is built from the chunk-1 fields, which know nothing of the Stops, so it
   *  carries the stored `runout` unless it sets one itself (the Stops select: 'ramp' or 'tongue', or the key set to undefined for Routed);
   *  `keptRunout` then drops a ramp the edit makes illegal (End to end, All round, another kind). */
  const carry = (next: Next): Next => keptRunout('runout' in next || profile.runout === undefined ? next : { ...next, runout: profile.runout });
  /** The refusal for `next` (nothing stored), or null: a profile fault it ADDS — its own first, in the row's words, then any
   *  other profile's on the part, named as Curves names it (`curveEditRefusal`; Task 3's ledger 3: a two-side run never
   *  falls back, so it could fault a neighbour) — then, for a straight next, chunk 1's curve and hole refusals, or, for a
   *  swept next, the hole refusal alone (a swept profile has no chunk-1 curve). Every profile is judged before and after,
   *  by fault (an overlap by which profile it overlaps, R14). */
  const refuse = (raw: Next, control: Control | null): string | null => {
    const next = carry(raw);
    const mine: ProfileCut = { ...next, id: profile.id };
    const after: Board = { ...stored_, profiles: stored_.profiles.map((x) => (x.id === profile.id ? mine : x)) };
    // In the order the sentences were chosen before R14: a new fault KIND of its own, then another profile's (named), and only
    // then an overlap moved onto a profile it did not overlap (R14, the user's ruling), so no earlier refusal changes words.
    const mineNow = profileFaults(after, mine);
    const hadKinds = new Set(profileFaults(stored_, profile).map((f) => f.kind));
    const added = mineNow.find((f) => !hadKinds.has(f.kind));
    if (added) return PROFILE_REFUSAL[added.kind];
    const other = addedToStored(stored_, after, profile.id);
    if (other) return curveEditRefusal(other.hit, other.q);
    const had = faultKeys(stored_, profile);
    const moved = mineNow.find((f) => !had.has(faultKey(f)));
    if (moved) return PROFILE_REFUSAL[moved.kind];
    const nextView = geometryBoard(after);
    if (nextView.profiles.some((x) => x.id === profile.id)) return holeRefusal(board, after) ?? mortiseRefusal(stored_, after, bandTypes);
    const nextCurve = nextView.curves.find((c) => c.id === profile.id)!;
    return refusalFor(board, curve, nextCurve, control, after) ?? mortiseRefusal(stored_, after, bandTypes);
  };
  /** Tries the edit: the refusal text when it is refused (nothing stored), else null. */
  const attempt = (raw: Next, control: Control | null): string | null => {
    const next = carry(raw);
    const refused = refuse(next, control);
    if (refused) return refused;
    setError(null);
    return updateProfile(stored_.id, profile.id, next); // the store's joint refusal (spec §4.2), or null
  };
  // A typed field owns its refusal (DimensionField shows it as ITS error); a select shows it on the row and stays on the
  // stored value.
  const field = (next: ProfileFields, control: Control): string | undefined => attempt(build(next), control) ?? undefined;
  const set = (next: Next) => { const r = attempt(next, null); if (r) setError(r); };
  const key: object = vp ?? curve!;

  const [u, v] = uvDims(p.through);
  const sizeLabel = SIZE_LABEL[p.kind];
  // The Kind-select rule: keep the edge (and the facing, for a kind that has one); take the kind's defaults.
  const asKind = (kind: ProfileKind): ProfileFields => profileFields(defaultProfile(board, kind, p, kind === 'roundover' || kind === 'cove' ? 'v' : p.facing))!;
  const withFace = (face: CutFrom): ProfileFields => ({ ...p, vFrom: face });
  const withSide = (s: ProfileSide): ProfileFields => ({ ...p, through: runDim(s), uFrom: s.from });
  /** Q26: `moved` re-sided onto `s`, keeping the number the row SHOWS for it (fix round 1, M1: a loaded end stored from the
   *  max end is written from the min end at its shown position). A through end has no number to keep: it counts as sitting at
   *  the corner its run leaves through, so it is always seeded (fix round 2, N2, the controller's ruling) — null. */
  const keptOn = (moved: ProfileEnd, s: ProfileSide): ProfileEnd | null =>
    ('through' in moved ? null : { side: { ...s }, from: 'min', at: endPos(stored_, moved) });
  /** True when `run` adds no fault KIND to this profile's own `profileFaults` (Q26: a moved end keeps its number). */
  const fitsAsIs = (base: Omit<ProfileCut, 'id'>, run: Next['run']): boolean => {
    const had = new Set(profileFaults(stored_, profile).map((f) => f.kind));
    const q: ProfileCut = { ...base, id: profile.id, run };
    const after: Board = { ...stored_, profiles: stored_.profiles.map((x) => (x.id === profile.id ? q : x)) };
    return profileFaults(after, q).every((f) => had.has(f.kind));
  };
  /**
   * Q26: one end of a stopped run moved onto side `s` (Start for `which` 'start', Stop for 'end'). The end keeps its station
   * when the moved run's own `profileFaults` gains no kind; else it is seeded `min(3, L/4)` in from the corner where travel
   * LEAVES Start's side (Start) or ENTERS Stop's side (Stop), `travelSign` giving the direction, written from the min end
   * (Run → Stopped's precedent). Equal sides make a one-side run in canonical order (P11); two sides are never re-ordered.
   */
  const moveEnd = (which: 'start' | 'end', s: ProfileSide, from: StationRun = run0): Next => {
    const base = profileFromFields(normal(p));
    const other = which === 'start' ? from.end : from.start;
    const runWith = (e: ProfileEnd): Next['run'] => {
      const r = which === 'start' ? { start: e, end: other } : { start: from.start, end: e };
      return sameSide(r.start.side, r.end.side) ? canonicalRun(stored_, base.face, r) : r;
    };
    const asIs = keptOn(from[which], s);
    if (asIs && fitsAsIs(base, runWith(asIs))) return { ...base, run: runWith(asIs) };
    const Ls = stored_[runDim(s)];
    const seed = Math.min(3, Ls / 4);
    // The run travels toward the run dimension's max end when travelSign is +1: it enters a side at its min end and leaves at
    // its max end.
    const atMax = (travelSign(base.face, s) > 0) === (which === 'start');
    return { ...base, run: runWith({ side: { ...s }, from: 'min', at: atMax ? Ls - seed : seed }) };
  };
  /**
   * Fix round 1, I1 (the controller's ruling R5): Stop side on a ONE-side stop onto an ADJACENT side moves the station the
   * row shows NEARER the corner the two sides share (a2's lo/hi display governs); the other station stays. The moved end
   * keeps its number when that adds no fault, else it is seeded `min(3, L/4)` in from the shared corner on the new side
   * (Q26: the corner the travel enters or leaves it by). The run is stored in travel order (Q16) and goes the SHORT way,
   * through the shared corner: the kept station is Start when travel along its side heads for that corner, else Stop — so
   * after the change Side and Stop side may trade roles. The OPPOSITE side keeps `moveEnd` (no nearer end; Q16 routes it).
   */
  const moveNearer = (s: ProfileSide): Next => {
    const base = profileFromFields(normal(p));
    const cornerAt = s.from === 'max' ? L : 0;                       // the shared corner along this side's run dimension
    const [a, b] = [run0.start, run0.end];
    const near = Math.abs(endPos(stored_, a) - cornerAt) <= Math.abs(endPos(stored_, b) - cornerAt) ? a : b;
    const keep = near === a ? b : a;
    const keptFirst = (travelSign(base.face, side) > 0) === (cornerAt === L);   // travel heads for the shared corner
    const runWith = (e: ProfileEnd): Next['run'] => (keptFirst ? { start: keep, end: e } : { start: e, end: keep });
    const asIs = keptOn(near, s);
    if (asIs && fitsAsIs(base, runWith(asIs))) return { ...base, run: runWith(asIs) };
    const Ls = stored_[runDim(s)];
    const seed = Math.min(3, Ls / 4);
    const shared = side.from === 'max' ? Ls : 0;                     // the shared corner along the new side's run dimension
    return { ...base, run: runWith({ side: { ...s }, from: 'min', at: shared === 0 ? seed : Ls - seed }) };
  };
  /** The Stop side select. On a one-side stop: an ADJACENT side moves the nearer station (R5); the OPPOSITE side keeps the
   *  station SHOWN as Start (a2's lo/hi display) as the stored Start and moves the one shown as Stop, Q16's counter-clockwise
   *  route deciding the path (fix round 2, N1, the controller's ruling R6). On two sides: the stored Stop (Q26). */
  const onStopSide = (s: ProfileSide): Next => {
    if (twoSides || sameSide(s, side)) return moveEnd('end', s);
    if (s.across !== side.across) return moveNearer(s);
    const [lo, hi] = [run0.start, run0.end].sort((a, b) => endPos(stored_, a) - endPos(stored_, b));
    // R7 (fix round 3, NF1, the controller's ruling): a shown Start that runs out THROUGH where travel leaves its side cannot
    // be the stored Start (Q17: a through Start names where travel enters). What the person sees is the wood on the kept
    // side, so that extent is kept: the stored run stays (its start the shown Stop's station, its through end where it leaves
    // through, now the corner passed) and the stored end moves, seeded per Q26 on the new side.
    const shownFirst: ProfileCut = { ...profile, run: { start: lo!, end: { side: { ...s }, from: 'min', at: 0 } } };
    if ('through' in lo! && !throughConsistent(shownFirst)) return moveEnd('end', s);
    return moveEnd('end', s, { start: lo!, end: hi! });
  };
  /** The Side select: on a one-side run both ends move (a2, the stations kept); on two sides, Start alone (Q26). */
  const onSide = (s: ProfileSide): Next => (twoSides ? moveEnd('start', s) : build(withSide(s)));
  /** A Run change keeps the fields; from All round, End to end and Stopped take the default edge's side (the side the
   *  loop's fields read as). */
  const withRun = (k: RunKind): Next => {
    const next = profileFromFields(normal(p));
    if (k === 'through') return next;
    if (k === 'loop') return { ...next, run: { loop: true } };
    if (k.startsWith('around:')) return { ...next, run: { around: k.slice('around:'.length) } };
    return { ...next, run: stoppedSeed(stored_, next.face, side) };   // Run → Stopped: 3" in from each end (or L/4)
  };
  const kindR = useReasons(key, board, PROFILE_KINDS, p.kind, (k) => refuse(build(asKind(k)), null));
  const faceR = useReasons(key, board, ['max', 'min'] as const, p.vFrom, (f) => refuse(build(withFace(f)), null));
  const sideKeys = ['0', '1', '2', '3'] as const;
  const sideR = useReasons(key, board, sideKeys, String(SIDES.findIndex((x) => sameSide(x, side))) as (typeof sideKeys)[number],
    (i) => refuse(onSide(SIDES[Number(i)]!), null));
  const stopSideR = useReasons(key, board, sideKeys, String(SIDES.findIndex((x) => sameSide(x, stopSide))) as (typeof sideKeys)[number],
    (i) => refuse(onStopSide(SIDES[Number(i)]!), null));
  const holes = openings(stored_);
  // A run round an opening that is no longer one (faulted `no-opening`) keeps its own key, labelled by its word.
  const aroundKeys: RunKind[] = holes.map((o) => `around:${o.id}` as const);
  if (around !== null && !aroundKeys.includes(`around:${around}`)) aroundKeys.push(`around:${around}`);
  const runLabel = (k: RunKind): string => (k.startsWith('around:') ? holes.find((o) => `around:${o.id}` === k)?.label ?? `Round the ${openingWord(stored_, k.slice(7))}` : RUN_LABEL[k as keyof typeof RUN_LABEL]);
  const runKeys: readonly RunKind[] = ['through', 'stopped', 'loop', ...aroundKeys];
  const runNow: RunKind = around !== null ? `around:${around}` : loop ? 'loop' : stopped ? 'stopped' : 'through';
  const runR = useReasons(key, board, runKeys, runNow, (k) => refuse(withRun(k), null));
  // fu 893 (ramp stops spec D8): a stopped chamfer's Stops, Routed (the router's run-out) or Ramp (hand-cut ramps).
  // fu 1134 (a) (lamb's tongue spec T8): and Lamb's tongue.
  const stopsKeys = ['routed', 'ramp', 'tongue'] as const;
  const { id: _id, ...bare } = profile;
  const withStops = (k: (typeof stopsKeys)[number]): Next => ({ ...bare, runout: k === 'routed' ? undefined : k });
  const stopsR = useReasons(key, board, stopsKeys, profile.runout ?? 'routed', (k) => refuse(withStops(k), null));
  const opt = (reasons: Partial<Record<string, string>>, key: string, label: string) => {
    const why = reasons[key];
    return <option key={key} value={key} disabled={why !== undefined}>{why ? `${label} — ${why}` : label}</option>;
  };
  // The stations. One side: lo then hi along the run from its min end; an edited one becomes a station written from the min
  // end, an untouched end (a through end, or a station from the max end) is kept as stored. Two sides (b2, Q16): Start then
  // Stop as stored, each measured from ITS side's run dimension's min end, each field editing its own end.
  const ends = !stopped ? null : twoSides ? [run0.start, run0.end] : [run0.start, run0.end].sort((a, b) => endPos(stored_, a) - endPos(stored_, b));
  /** A typed position that READS the same as an end of the part, in the project's units, is that end (F4 fix 1: fu 354's
   *  reads-the-same rule: a 36" part's Stop shows 914 mm, and 914 mm typed back is 35.984"). */
  const shown = (n: number) => formatLength(n, units);
  const snapEnd = (typed: number, len: number) => (shown(typed) === shown(0) ? 0 : shown(typed) === shown(len) ? len : typed);
  /** Final fix F4 (spec I2): a station typed AT an end of the part (0, or the run's full length) runs out through that end. */
  const station = (e: ProfileEnd, pos: number, len: number): ProfileEnd => (endPos(stored_, e) === pos ? e
    : pos === 0 ? { side: { ...e.side }, through: 'min' }
    : pos === len ? { side: { ...e.side }, through: 'max' }
    : { side: { ...e.side }, from: 'min', at: pos });
  const stationEdit = (which: 0 | 1, typed: number): string | undefined => {
    const base = profileFromFields(normal(p));
    if (twoSides) {
      const e = which === 0 ? run0.start : run0.end;
      const len = stored_[runDim(e.side)];
      const at = snapEnd(typed, len);
      const pair = (x: ProfileEnd) => (which === 0 ? { start: x, end: run0.end } : { start: run0.start, end: x });
      // Q17: a typed 0 or full length is a through end only where travel ENTERS Start's side or LEAVES Stop's side; anywhere
      // else it stays a station at that end, which `attempt` refuses as the stop-off it adds. No crossing check (Q16).
      let x = station(e, at, len);
      if ('through' in x && x !== e && !throughConsistent({ ...base, id: profile.id, run: pair(x) })) x = { side: { ...e.side }, from: 'min', at };
      return attempt({ ...base, run: pair(x) }, null) ?? undefined;
    }
    const [lo, hi] = ends!;
    // Mapped FIRST, so the crossing checks below judge the end itself.
    const at = snapEnd(typed, L);
    // Final fix F3: a crossed (or meeting) entry is refused in the row's own words, as Depth and Reach are — canonicalRun
    // would otherwise swap the ends silently and both fields would show numbers other than the ones typed.
    if (which === 0 && at >= endPos(stored_, hi!)) return 'Start must be before the Stop';
    if (which === 1 && at <= endPos(stored_, lo!)) return 'Stop must be after the Start';
    const pair = which === 0 ? [station(lo!, at, L), hi!] : [lo!, station(hi!, at, L)];
    const next = { ...base, run: canonicalRun(stored_, profile.face, { start: pair[0]!, end: pair[1]! }) };
    return attempt(next, null) ?? undefined;
  };
  return (
    <div className="cut" data-kind={p.kind}>
      <div className="cut-head">
        <span className="cut-label curve-label">{KIND_LABEL[p.kind]}</span>
        <button className="cut-remove" aria-label={`Remove profile (${line})`} onClick={() => removeProfile(stored_.id, profile.id)}>✕</button>
      </div>
      <p className="field-note">{line}</p>
      {storedFaults.length > 0 && <p className="field-note" role="status">{storedFaults[0]!}</p>}
      <div className="field-grid field-grid-2">
        <div className="field">
          <label htmlFor={`profile-face-${profile.id}`}>Face</label>
          <select id={`profile-face-${profile.id}`} className="input" value={p.vFrom} {...faceR.focus}
            onChange={(e) => set(build(withFace(e.target.value as CutFrom)))}>
            {(['max', 'min'] as const).map((f) => opt(faceR.reasons, f, FACE_LABEL[f]))}
          </select>
        </div>
        {!loop && (
          // All round has no side (spec §5, B7).
          <div className="field">
            <label htmlFor={`profile-side-${profile.id}`}>Side</label>
            <select id={`profile-side-${profile.id}`} className="input" value={SIDES.findIndex((x) => sameSide(x, side))} {...sideR.focus}
              onChange={(e) => set(onSide(SIDES[Number(e.target.value)]!))}>
              {SIDES.map((s, i) => opt(sideR.reasons, String(i), sideLabel(s)))}
            </select>
          </div>
        )}
        {stopped && (
          // Stopped only (b2, Q26): the side the run stops on, the Side's by default.
          <div className="field">
            <label htmlFor={`profile-stop-side-${profile.id}`}>Stop side</label>
            <select id={`profile-stop-side-${profile.id}`} className="input" value={SIDES.findIndex((x) => sameSide(x, stopSide))} {...stopSideR.focus}
              onChange={(e) => set(onStopSide(SIDES[Number(e.target.value)]!))}>
              {SIDES.map((s, i) => opt(stopSideR.reasons, String(i), sideLabel(s)))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor={`profile-run-${profile.id}`}>Run</label>
          <select id={`profile-run-${profile.id}`} className="input" value={runNow} {...runR.focus}
            onChange={(e) => set(withRun(e.target.value as RunKind))}>
            {runKeys.map((k) => opt(runR.reasons, k, runLabel(k)))}
          </select>
        </div>
        {stopped && p.kind === 'chamfer' && (
          <div className="field">
            <label htmlFor={`profile-stops-${profile.id}`}>Stops</label>
            <select id={`profile-stops-${profile.id}`} className="input" value={profile.runout ?? 'routed'} {...stopsR.focus}
              onChange={(e) => set(withStops(e.target.value as (typeof stopsKeys)[number]))}>
              {stopsKeys.map((k) => opt(stopsR.reasons, k, STOPS_LABEL[k]))}
            </select>
          </div>
        )}
        {ends && (
          // min 0, not DimensionField's own greater-than-zero: 0 is the min end itself (a through end, F4).
          <>
            <DimensionField label={`Start (from the ${runDim(ends[0]!.side)} min end)`} value={endPos(stored_, ends[0]!)} min={0} units={units} onCommit={(at) => stationEdit(0, at)} />
            <DimensionField label={`Stop (from the ${runDim(ends[1]!.side)} min end)`} value={endPos(stored_, ends[1]!)} min={0} units={units} onCommit={(at) => stationEdit(1, at)} />
          </>
        )}
        <div className="field">
          <label htmlFor={`profile-kind-${profile.id}`}>Profile</label>
          <select id={`profile-kind-${profile.id}`} className="input" value={p.kind} {...kindR.focus}
            onChange={(e) => set(build(asKind(e.target.value as ProfileKind)))}>
            {PROFILE_KINDS.map((k) => opt(kindR.reasons, k, KIND_LABEL[k]))}
          </select>
        </div>
        {/* No `min` on Size, Depth or Quirk: DimensionField refuses 0 and below itself. */}
        <DimensionField label={sizeLabel} value={p.size} units={units} onCommit={(size) => {
          if (p.kind === 'thumbnail' && size <= p.depth!) return 'Reach must be more than the depth';
          // fu 892 (C6): a chamfer's Reach moves that leg alone; its Depth stays (equal legs store none: profileFromFields).
          return field(p.kind === 'chamfer' ? { ...p, size, depth: p.depth ?? p.size } : { ...p, size }, sizeLabel);
        }} />
        {p.kind === 'chamfer' && (
          <DimensionField label="Depth" value={p.depth ?? p.size} units={units} onCommit={(depth) => field({ ...p, depth }, 'Depth')} />
        )}
        {p.kind === 'thumbnail' && (
          <DimensionField label="Depth" value={p.depth!} units={units} onCommit={(depth) => {
            if (depth >= p.size) return 'Depth must be less than the reach';
            return field({ ...p, depth }, 'Depth');
          }} />
        )}
        {(p.kind === 'roundover' || p.kind === 'cove' || p.kind === 'ogee') && (
          <DimensionField label="Fillet" value={p.fillet ?? 0} min={0} units={units} onCommit={(fillet) => field({ ...p, fillet }, 'Fillet')} />
        )}
        {p.kind === 'bead' && (
          // No `min`: DimensionField itself then refuses 0 and below ("Must be greater than zero") — a bead needs a quirk.
          <DimensionField label="Quirk" value={p.fillet ?? 0} units={units} onCommit={(fillet) => field({ ...p, fillet }, 'Quirk')} />
        )}
        {profileAsymmetric(p) && (
          <div className="field field-wide">
            <label htmlFor={`profile-facing-${profile.id}`}>Facing</label>
            <select id={`profile-facing-${profile.id}`} className="input" value={p.facing} onChange={(e) => set(build({ ...p, facing: e.target.value as 'u' | 'v' }))}>
              <option value="v">{`Top: ${sideText(v, p.vFrom)}`}</option>
              {/* A loop's or a two-side run's other face is the outline's edge, no single named face (the bench line's own
                  words, Q7; Q27). */}
              <option value="u">{loop || twoSides ? 'Top: the edge' : `Top: ${sideText(u, p.uFrom)}`}</option>
            </select>
          </div>
        )}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

/** Round stock's ONE row (fu 477, round stock spec R2), in place of its four roundovers': the Diameter, and Square it again. */
function RoundRow({ board, diameter }: { board: Board; diameter: number }) {
  const setRound = useStore((s) => s.setRound);
  const units = useStore((s) => s.doc.units);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [board]);
  return (
    <div className="cut" data-kind="round">
      <div className="cut-head"><span className="cut-label curve-label">{roundLine(diameter, units)}</span></div>
      <div className="field-grid field-grid-2">
        <DimensionField label={ROUND_DIAMETER} value={diameter} units={units} onCommit={(d) => setRound(board.id, d) ?? undefined} />
      </div>
      <button className="add-cut" onClick={() => setError(setRound(board.id, null))}>{SQUARE_AGAIN}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

/** The Profiles section (edge profiles spec §3): one row per stored profile, and + Add profile ▾. */
export function Profiles({ board: stored }: { board: Board }) {
  const addProfiles = useStore((s) => s.addProfiles);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const board = geometryBoard(stored);
  const units = useStore((s) => s.doc.units);
  // The store's refusal of an Add (dovetails spec §3.6), the section's alert; retired by any change to the part (TenonEnd).
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [stored]);
  const f = (n: number) => formatLength(n, units);
  // A preset whose default would fault on this part — a curve fault, an overlap, or a hole it would put into the waste — is withheld,
  // not added and refused (the Curves precedent).
  // A SWEPT preset (an edge whose side follows a curve or corner, profile runs b1) is judged by its own faults alone — its
  // chunk-1 curve is not what gets built.
  // C4: the Chamfer preset is a STOPPED run (Run → Stopped's seed), since one End to end on a straight side is an Angles
  // chamfer (`chamfer-full`); every other kind's preset is its chunk-1 curve's End to end run, as before.
  const presetOf = (c: Draft): Omit<ProfileCut, 'id'> => {
    const base = profileOf(c)!;
    if (base.kind !== 'chamfer') return base;
    return { ...base, run: stoppedSeed(stored, base.face, (base.run as StationRun).start.side) };
  };
  // The curve check reads the chunk-1 curve (its cross-section faults are the stopped run's too); the profile checks judge
  // the preset ProfileCut itself.
  // THE fit decider (fu 894 S5, shared with Stop it): the chunk-1 curve's faults, then the preset's own, a fault ADDED to a
  // stored profile (P12; inv 53; R14), a hole into the waste, a mortise broken.
  const fits = (c: Draft): boolean => profileAddRefusal(stored, { ...presetOf(c), id: '__preset0' }, bandTypes, c) === null;
  // Round stock (fu 477): its four are one row; square stock is offered the turning where it fits.
  const diameter = useMemo(() => roundStock(stored), [stored]);
  const canTurn = useMemo(() => diameter === null && stored.width === stored.thickness && roundRefusal(stored, turnedRound(stored), bandTypes) === null, [stored, diameter, bandTypes]);
  const setRound = useStore((s) => s.setRound);
  const rows = diameter === null ? stored.profiles : squaredAgain(stored).profiles;
  const count = rows.length + (diameter === null ? 0 : 1);
  // Each kind on the FIRST preset edge its default fits (spec I1); withheld only when none does. Judged once per stored part
  // and units, not per render (a resize drag renders every frame; up to 8 edges × 5 kinds).
  // On a corner-jointed part (JF-SD14), the first FITTING edge the store would take (`clearPlacement`, the store's own decider,
  // judged on the stored part); none clear, the first fitting edge (refused on Add as before). A plain part: the first fit.
  const jointed = useMemo(() => jointZones(stored).length > 0, [stored]);   // once per stored part, never per render
  const items = useMemo(() => PROFILE_KINDS.flatMap((kind) => {
    const edges = jointed
      ? [clearPlacement(stored, bandTypes, PRESET_EDGES.filter((e) => { const c = defaultProfile(board, kind, e); return !!profileFields(c) && fits(c); }),
        (b, e) => ({ ...b, profiles: [...b.profiles, { ...presetOf(defaultProfile(board, kind, e)), id: '__preset0' }] }))].filter((e) => e !== undefined)
      : PRESET_EDGES;
    for (const edge of edges) {
      const c = defaultProfile(board, kind, edge);
      const d = profileFields(c);
      if (!d || !fits(c)) continue;
      // The chamfer preset is STOPPED (C4), and says so (copy review fu 897, G).
      const size = kind === 'chamfer' ? `${f(d.size)}, stopped` : kind === 'ogee' ? f(d.size)
        : kind === 'thumbnail' ? `${f(d.size)} × ${f(d.depth!)}`
        : kind === 'bead' ? `${f(d.size)} radius, ${f(d.fillet!)} quirk`
        : `${f(d.size)} radius`;
      const where = `${FACE_LABEL[edge.vFrom]} · ${sideLabel(sideOfEdge(edge))}`;
      return [{ label: KIND_LABEL[kind], detail: `${size}, ${where}`, run: () => setError(addProfiles(stored.id, [presetOf(c)])) }];
    }
    return [];
  }), [stored, units, addProfiles, bandTypes]); // eslint-disable-line react-hooks/exhaustive-deps -- board, f, fits and jointed derive from stored and units
  // fu 1150 (b) (opening profiles spec O11): one item per through opening — a roundover round its mouth on the Top face, 1/4"
  // radius, or 1/8" where 1/4" does not fit; withheld when neither does (the same fit decider as every preset).
  const openingItems = useMemo(() => openings(stored).flatMap((o) => {
    for (const size of [0.25, 0.125]) {
      const preset: Omit<ProfileCut, 'id'> = { face: o.face, kind: 'roundover', size, fillet: 0, facing: 'face', run: { around: o.id } };
      if (profileAddRefusal(stored, { ...preset, id: '__preset0' }, bandTypes) !== null) continue;
      return [{ label: o.label, detail: `${KIND_LABEL.roundover} ${f(size)} radius, ${FACE_LABEL[o.face]}`, run: () => setError(addProfiles(stored.id, [preset])) }];
    }
    return [];
  }), [stored, units, addProfiles, bandTypes]); // eslint-disable-line react-hooks/exhaustive-deps -- f derives from units
  const all = [...items, ...openingItems];
  return (
    <>
      <h3>Profiles{count > 0 && <span className="h3-count"> · {count}</span>}</h3>
      {diameter !== null && <RoundRow board={stored} diameter={diameter} />}
      {rows.map((profile) => <ProfileRow key={profile.id} board={stored} profile={profile} />)}
      {all.length > 0
        ? <Popover className="add-profile" label={<>+ Add profile<span aria-hidden="true"> ▾</span></>} title="Add an edge profile" items={all} />
        : diameter === null && <p className="field-note">No profile preset fits this part.</p>}
      {canTurn && <button className="add-cut" onClick={() => setError(setRound(stored.id, stored.width))}>{TURN_ROUND}</button>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}
