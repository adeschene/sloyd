import { useEffect, useMemo, useState } from 'react';
import { useStore, HOLE_OPEN_NOT_PLAIN, HOLE_TILT_PAST_BOUND, HEAD_ON_TILT, TAPER_BOUND, TAPER_NOT_PLAIN, headRefusal } from '../store/store';
import { formatLength, isMetric, type Units } from '../units/length';
import { acrossOf, mm, defaultHole, defaultShelfPinRow, defaultHingeCup, defaultCountersunkScrew, defaultCounterboredScrew, defaultBoltAndNut, exitDefault, defaultCamLock, defaultCamBoltBore, displayNames, boredDiameter, boredTaper, deadSockets, headReach, holeFaults, isTilted, legsUnder, orphanSockets, retilt, SOCKET_DEAD, socketStale, staleSocketOf, tiltDegrees, withinTiltBound, worldParts } from '../document/document';
import type { Board, CutFrom, Dimension, HardwareType, HeadKind, HoleFault, HoleRow } from '../document/document';
import { camFloorRefusal, curveWord, distinctFaults, edgeName, endWord as end, faceOptionText, faultKey as key, headsRunText, holeFaultText, holeLengthText, holeLine, holeTiltReadout, tracedBackNote, camPairLine, CAM_PAIR_ALONG, CAM_PAIR_ALONG_DIFFERS, CAM_PAIR_PARTIAL, CAM_PAIR_SEPARATED, HINGE_LINK_LABEL, HINGE_LINK_NEW, HINGE_LINK_NONE, hingeLinkTo, boltFitText, boltUseLabel } from '../document/holeText';
import { camPairRows, camRowIds, separatesPair } from '../document/camBolt';
import { pointHonoured, pointRefusal, rowEntry, type PointRefusal } from '../document/holeFaults';
import { hasSocketPin, openPlain, taperPlain, validTaper } from '../document/holes';
import { camLockEndWord } from '../document/camJoint';
import { leans, slopeOf } from '../document/lean';
import { staleTenonOf } from '../document/tenonJoints';
import { ROUND_PIN_TEXT, tenonStale } from '../document/tenonText';
import { DimensionField } from './DimensionField';
import { CountField } from './CountField';
import { Popover } from './Popover';
import { HARDWARE_COUNT_MAX, isCountedType } from '../document/hardwareModel';
import { linkedCount, takesText } from '../document/hardware';
import { boltFit, boltPick, isBoltPresetType } from '../document/boltHardware';
import { AngleField } from './AngleField';
import { cap } from '../document/textCase';
import { nextId } from '../document/ids';
import { catalogOf } from '../document/materials';
import { materialKind } from '../document/types';
import { plugSheetNote } from '../document/plugText';

const DIMS: Dimension[] = ['length', 'width', 'thickness'];

/** The refusal for an edit that ADDS a fault (spec §7, amended), worded per kind. */
function refusal(f: HoleFault, r: Omit<HoleRow, 'id'>, rowId: string, units: Units): string {
  const n = f.index + 1;
  const cam = camFloorRefusal(f, units);   // fu 599: a cam-and-bolt pair but for the cam's depth
  if (cam) return cam;
  switch (f.kind) {
    case 'breaks-out': return f.curve ? `Puts hole ${n} into ${curveWord(f.curve)} — move it first.` : `Puts hole ${n} past ${edgeName(f.edge!)} — move it in, or reduce the count or the spacing first.`;
    case 'off-flat': return `Puts hole ${n} where a cut has removed the wood — move it first.`;
    case 'meets-hole': return `Puts hole ${n} into ${f.other!.row === rowId ? `hole ${f.other!.index + 1}` : `hole ${f.other!.index + 1} of another row`} — move it or widen the spacing first.`;
    case 'meets-mortise': return `Puts hole ${n} into a mortise — move it first.`;
    case 'too-deep': return f.point ? `The point runs through the ${r.face} — make the hole shallower, or keep it flat.` : r.head && r.depth === 'through' ? headsRunText(r) : `Deeper than the ${r.face} — use Through.`;
    case 'too-shallow': return 'Too shallow for its angle — deepen it, or use Through.';
  }
}
/** The note for a fault the stored row already has (a later edit caused it), from THE fault words (holeText.ts). */
const note = (f: HoleFault, r: HoleRow) => { const t = holeFaultText(f, r); return `${t[0]!.toUpperCase()}${t.slice(1)} at this size.`; };
/** The pitch a single hole takes when its count first rises (ruling R5): 32 mm, or twice the diameter for a bore 32 mm
 *  or wider, so hole 2 is not stacked on hole 1. */
const seedPitch = (diameter: number) => (mm(32) > diameter ? mm(32) : 2 * diameter);

/** The depth a row takes when Through is unchecked: half the face dimension (3/8" in 3/4" stock), at most 1/2" — an
 *  end-grain row in a 30" rail would otherwise seed a 15" bore. */
const throughSeed = (faceDim: number) => Math.min(faceDim / 2, 0.5);

/** The along-encoding fields a cam-and-bolt pair shares (spec §4.3). */
const SHARED_ALONG = ['alongFrom', 'station', 'count', 'pitch'] as const;
const flipEnd = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');
/** The fields whose change re-reads the tilt (controller ruling T2c): the bit keeps its board-local line through
 *  `retilt` (the other entry side of the same face negates both slopes, final review F2), or, for a new face, the row is
 *  square again. Every other edit keeps the stored slopes. */
const FRAME_KEYS = ['face', 'from', 'along', 'alongFrom', 'acrossFrom'] as const;
/** A tilt key is stored only when non-zero (Global Constraints): an absent, zero or −0 slope leaves no key. */
function cleanTilt(r: HoleRow): HoleRow {
  const { tiltAlong, tiltAcross, ...rest } = r;
  return { ...rest, ...(tiltAlong ? { tiltAlong } : {}), ...(tiltAcross ? { tiltAcross } : {}) };
}
/** A head key is stored only when present (counterbores spec §3.1): `None` patches all four to undefined. */
function cleanHead(r: HoleRow): HoleRow {
  const out = { ...r };
  for (const k of ['head', 'headDiameter', 'headDepth', 'headAngle', 'exitHead', 'exitHeadDiameter', 'exitHeadDepth', 'exitPlug'] as const) if (out[k] === undefined) delete out[k];
  return out;
}
/** Open holes spec §3 (fu 331): `open` is stored only as `true`; unticking patches it to undefined, written without the key. */
function cleanOpen(r: HoleRow): HoleRow {
  if (r.open !== undefined) return r;
  const { open: _o, ...rest } = r;
  return rest;
}
/** Tapered sockets spec §3 (fu 449): `taper` is stored only above 0; a blank or 0 patches it to undefined, written without the key. */
function cleanTaper(r: HoleRow): HoleRow {
  if (r.taper !== undefined && r.taper !== 0) return r;
  const { taper: _t, ...rest } = r;
  return rest;
}
/** A point key is stored only as `true` or `'brad'` (pointed bottoms spec §3, brad-point spec §2): Flat patches it to
 *  undefined, and the row is written without the key. (An undefined `pointAngle` the store drops itself: `pointAngled`, fu 1082.) */
function cleanPoint(r: HoleRow): HoleRow {
  if (r.point !== undefined) return r;
  const { point: _p, ...rest } = r;
  return rest;
}
/** The Bottom select's value for a row, and the row's point keys for a value (bit angle spec §6, fu 1082, labels approved). */
type BottomValue = 'flat' | 'pointed' | 'pointed135' | 'pointed90' | 'brad';
const bottomValue = (r: Pick<HoleRow, 'point' | 'pointAngle'>): BottomValue =>
  r.point === 'brad' ? 'brad' : r.point !== true ? 'flat' : r.pointAngle === 135 ? 'pointed135' : r.pointAngle === 90 ? 'pointed90' : 'pointed';
const BOTTOM_KEYS: Record<BottomValue, Pick<HoleRow, 'point' | 'pointAngle'>> = {
  flat: { point: undefined, pointAngle: undefined },
  pointed: { point: true, pointAngle: undefined },
  pointed135: { point: true, pointAngle: 135 },
  pointed90: { point: true, pointAngle: 90 },
  brad: { point: 'brad', pointAngle: undefined },
};
/** The note on a row whose stored point is not used (pointed bottoms spec §6): kept, ignored, never dropped. */
/** fu 1083: the note under a row whose stored point is not used, one per `pointRefusal` reason (wording approved 2026-12-14). */
const POINT_UNUSED: Record<PointRefusal, string> = {
  shape: 'The point is kept but not used: only a blind hole takes one.',
  cam: 'The point is kept but not used: a cam-and-bolt hole keeps a flat bottom.',
  'end-cut': 'The point is kept but not used: a hole entering through an end cut keeps a flat bottom.',
};
const HEAD_NONE = { head: undefined, headDiameter: undefined, headDepth: undefined, headAngle: undefined } as const;
/** The end (or side) a stored slope leans toward: a positive slope leans to the far one from its flag. Null at 0. */
const toward = (slope: number | undefined, from: CutFrom): CutFrom | null => (!slope ? null : slope > 0 ? flipEnd(from) : from);

function TakesBlock({ board, row, types, set, library }: { board: Board; row: HoleRow; types: readonly HardwareType[]; set: (b: string, r: string, t: string, n: number | null, per?: number) => void; library: readonly HardwareType[] }) {
  const units = useStore((st) => st.doc.units);
  const relinkBolt = useStore((st) => st.relinkBolt);
  const links = useMemo(() => board.hardware.filter((u) => u.row === row.id), [board.hardware, row.id]);
  const total = useMemo(() => takesText(links.flatMap((u) => { const type = types.find((t) => t.id === u.type); return type ? [{ type, total: linkedCount([row], u) }] : []; })), [links, types, row]);
  // A counted type (biscuit, Domino, dowel, cam) is never offered: its count is derived, a link would count it twice (fu 1015 (a)).
  const linkable = types.filter((t) => !isCountedType(t));
  const free = linkable.filter((t) => !links.some((u) => u.type === t.id));
  return (
    <div className="takes">
      <h4>Takes</h4>
      {linkable.length === 0 && links.length === 0 && <p className="field-note">Add a hardware type in Hardware first.</p>}
      {links.map((u) => {
        const name = types.find((t) => t.id === u.type)?.name ?? u.type;
        return (
          // Two labelled fields side by side (fu 666 browser check, row 7: the user's ruling, layout A); the Takes
          // line under them spells out the result. The second label repeats per type, so its accessible name carries the type.
          <div className="field-grid field-grid-3 takes-link" key={u.type}>
            <CountField label={`${name} count`} value={u.count} max={HARDWARE_COUNT_MAX} invalid="Enter a whole number, 1 to 999" onCommit={(n) => { set(board.id, row.id, u.type, n); }} />
            <CountField label="Holes per group" ariaLabel={`${name}: holes per group`} value={u.per ?? 1} max={HARDWARE_COUNT_MAX} invalid="Enter a whole number, 1 to 999" onCommit={(n) => { set(board.id, row.id, u.type, u.count, n); }} />
            <button aria-label={`Remove ${name} from this row`} onClick={() => set(board.id, row.id, u.type, null)}>Remove</button>
          </div>
        );
      })}
      {total && <p className="field-note">{total}</p>}
      {/* fu 1093 (bolt length spec §4): a linked bolt that no longer fits, judged from its DECLARED size and length (`boltFit`). */}
      {links.map((u) => {
        const type = types.find((t) => t.id === u.type);
        const fit = type?.bolt ? boltFit(row, board[row.face], type.bolt) : null;
        const pick = fit && type?.bolt ? boltPick(row, board[row.face], type.bolt.size) : null;
        if (!fit || !type?.bolt || pick === null) return null;
        const label = boltUseLabel(pick, units, type.bolt.size);
        return (
          <div className="bolt-fit" key={`bolt-${u.type}`}>
            <p className="field-note">{boltFitText(fit, type.bolt.length, units, type.bolt.size)}</p>
            <button aria-label={`${label} on this row`} onClick={() => relinkBolt(board.id, row.id, type.id, library)}>{label}</button>
          </div>
        );
      })}
      {free.length > 0 && (
        <Popover className="add-hardware" label="Add hardware…" title="Add hardware" items={() => free.map((t) => ({ label: t.name, run: () => set(board.id, row.id, t.id, 1) }))} />
      )}
    </div>
  );
}

function HoleRowView({ board, row, library, dead = false }: { board: Board; row: HoleRow; library: readonly HardwareType[]; dead?: boolean }) {
  const units = useStore((s) => s.doc.units);
  // Diameter and Every read as a hole is specified (spec R7), through the bench line's own formatter (holeText.ts).
  const diameterText = (v: number) => holeLengthText(v, units, 'diameter');
  const pitchText = (v: number) => holeLengthText(v, units, 'pitch');
  const updateHoleRows = useStore((s) => s.updateHoleRows);
  const removeHoleRow = useStore((s) => s.removeHoleRow);
  const setHoleHardware = useStore((s) => s.setHoleHardware);
  const hardwareTypes = useStore((s) => s.doc.hardwareTypes);
  const materials = useStore((s) => s.doc.materials);
  const catalog = useMemo(() => catalogOf({ materials }), [materials]);
  const [error, setError] = useState<string | null>(null);
  // A row of a WHOLE cam-and-bolt pair reads as the pair's one line (spec §6.3), whichever row it is.
  const pair = camPairRows(board).find((p) => p.cam.id === row.id || p.bolt.id === row.id);
  const line = pair ? camPairLine(board, pair.cam, pair.bolt, units) : holeLine(board, row, units);
  const stored = distinctFaults(holeFaults(board, row));
  const across = acrossOf(row);
  // The end / side a square slope will lean toward once typed (a zero slope has no direction to store): the far one from
  // the row's flag until the select names another. A stored slope's own direction always wins.
  const [endPick, setEndPick] = useState<CutFrom | null>(null);
  const [sidePick, setSidePick] = useState<CutFrom | null>(null);
  // A pick names an end of `along` and a side of the third dimension: a new `along` (or face) makes both meaningless.
  useEffect(() => { setEndPick(null); setSidePick(null); }, [row.along, row.face]);
  const tiltEnd = toward(row.tiltAlong, row.alongFrom) ?? endPick ?? flipEnd(row.alongFrom);
  const tiltSide = toward(row.tiltAcross, row.acrossFrom) ?? sidePick ?? flipEnd(row.acrossFrom);
  const deg = tiltDegrees(row);
  const readout = holeTiltReadout(row);
  /** Tries the edit: the refusal text when it is refused (nothing stored), else null. */
  const attempt = (patch: Partial<Omit<HoleRow, 'id'>>): string | null => {
    let next: HoleRow = { ...row, ...patch };
    // A face change onto the row's direction swaps the two: the row keeps running along the old face dimension.
    if (next.along === next.face) next = { ...next, along: row.face };
    // Angled holes §3.1 (ruling T2c, final review F2): an edit of the row's frame keeps the bit's board-local line (or
    // squares it for a new face); a typed tilt is written by its own field, never re-derived.
    if (FRAME_KEYS.some((k) => next[k] !== row[k])) next = retilt(row, next);
    next = cleanTaper(cleanOpen(cleanPoint(cleanHead(cleanTilt(next)))));
    // The store's ONE bound, judged first so a steep pair reads as the bound, not as whatever fault it would cause.
    if (!withinTiltBound(next.tiltAlong ?? 0, next.tiltAcross ?? 0)) return HOLE_TILT_PAST_BOUND;
    // The store's head rules (counterbores spec §3.2), before the fault check: a head the loader would drop is never
    // judged as a hole. A tilt typed on a headed row reads as TILT_ON_HEAD.
    const headRefused = headRefusal(next, row);
    if (headRefused) return headRefused;
    // Open holes spec §7 (fu 331), before the fault check: an open row stays straight, headless and pointless (the store's
    // rule, judged here first so a head added to a notch reads as this, not as the breakout it would cause); ticking it on a
    // cam pair's row or on a bore entering through an end cut is refused with the same words (those need the part).
    if (next.open === true && !openPlain(next)) return HOLE_OPEN_NOT_PLAIN;
    if (next.open === true && row.open !== true && (camRowIds(board).has(row.id) || rowEntry(board, next) !== null)) return HOLE_OPEN_NOT_PLAIN;
    // Tapered sockets spec §8 (fu 449), before the fault check (a point added to a reamed bore reads as this, not as the fault it
    // would cause): the store's plain-row rule, and a cam pair's row (that needs the part) in the same words. The bound is the
    // store's alone: an out-of-bound taper is no cone (`holeInstances`), so it can add no fault to read first.
    if (next.taper !== undefined && !taperPlain(next)) return TAPER_NOT_PLAIN;
    if (next.taper !== undefined && row.taper === undefined && camRowIds(board).has(row.id)) return TAPER_NOT_PLAIN;
    // Unticking `Open at the edge` is never refused (spec §7): a hole that crosses its edge keeps its place, its breakout a note.
    const unopening = row.open === true && next.open === undefined;
    // Ruling R5: a single hole becoming a row gets a real pitch in the SAME edit (Every is hidden at count 1, and a
    // stored pitch of 0 would stack hole 2 on hole 1); the fault check below judges the seeded row.
    if (row.count === 1 && next.count > 1 && next.pitch < next.diameter) next = { ...next, pitch: seedPitch(next.diameter) };
    // Cam-and-bolt spec §4.3: a pair member's direction cannot change; its shared along fields move BOTH rows (the
    // partner takes all four, so the holes still line up), or the edit is refused on a partly paired row.
    const edits: { row: HoleRow; next: HoleRow }[] = [{ row, next }];
    if (camRowIds(board).has(row.id)) {
      if (next.along !== row.along) return CAM_PAIR_ALONG;
      if (SHARED_ALONG.some((k) => next[k] !== row[k])) {
        const p = camPairRows(board).find((q) => q.cam.id === row.id || q.bolt.id === row.id);
        const partner = p && (p.cam.id === row.id ? p.bolt : p.cam);
        if (!partner) return CAM_PAIR_PARTIAL;
        if (partner.along !== row.along) return CAM_PAIR_ALONG_DIFFERS;
        const { alongFrom, station, count, pitch } = next;
        edits.push({ row: partner, next: { ...partner, alongFrom, station, count, pitch } });
      }
    }
    // Refused only when the edit ADDS a (hole, kind) fault the stored row lacks (spec §7, amended): a row a later
    // resize faulted can still be edited toward fitting. Judged per row with every edited row replaced.
    const edited = new Map(edits.map((e) => [e.row.id, e.next]));
    const judged = { ...board, holes: board.holes.map((r) => edited.get(r.id) ?? r) };
    for (const e of unopening ? [] : edits) {
      const had = new Set(distinctFaults(holeFaults(board, e.row)).map(key));
      const added = holeFaults(judged, e.next).find((f) => !had.has(key(f)));
      if (added) return refusal(added, e.next, e.row.id, units);
    }
    // Spec Amended R11 (the user's ruling 2026-10-30): an edit that leaves a paired hole unpaired adds no fault, yet breaks
    // the joint; it is refused, as an added fault is.
    if (separatesPair(board, judged)) return CAM_PAIR_SEPARATED;
    const refused = updateHoleRows(board.id, edits.map((e) => { const { id: _id, ...rest } = e.next; return { rowId: e.row.id, next: rest }; })) ?? null;
    if (!refused) setError(null);
    return refused;
  };
  // Ruling R7: a typed field owns its refusal (DimensionField shows the returned text as ITS error, keeps the text and
  // focus, and no sibling's success clears it). A select or checkbox shows its refusal on the row (it stays on the
  // stored value, so the row-level alert can never sit beside a stale control).
  const field = (patch: Partial<Omit<HoleRow, 'id'>>): string | undefined => attempt(patch) ?? undefined;
  const set = (patch: Partial<Omit<HoleRow, 'id'>>) => { const r = attempt(patch); if (r) setError(r); };
  // Fu 1084 (plug wood spec §4): solid woods only (a plug cutter needs face grain); a pick no longer in the catalog reads ''.
  // Fu 1087: the row's one wood, under whichever Plugged box comes first.
  const plugWood = (
    <div className="field">
      <label htmlFor={`hole-plug-wood-${row.id}`}>Plug wood</label>
      <select id={`hole-plug-wood-${row.id}`} className="input"
        value={row.plugMaterial !== undefined && catalog.ids.includes(row.plugMaterial) ? row.plugMaterial : ''}
        onChange={(e) => set({ plugMaterial: e.target.value === '' ? undefined : e.target.value })}>
        <option value="">Same as the part</option>
        {catalog.ids.filter((id) => materialKind(id) === 'solid').map((id) => <option key={id} value={id}>{catalog.label(id)}</option>)}
      </select>
    </div>
  );
  // Fu 1097 (fu 1072's analogue): unpicked (the select reads Same as the part), the plugs take the part's wood (`plugsOf`); a sheet
  // good cannot be cut into face-grain plugs. Full width, below the select; a note only, nothing written.
  const plugSheet = (row.plugMaterial === undefined || !catalog.ids.includes(row.plugMaterial)) && materialKind(board.material) !== 'solid'
    && <p className="field-note field-wide" role="status">{plugSheetNote(catalog.label(board.material))}</p>;
  /** A typed magnitude (degrees) in its ONE slope, toward the end or side the select names; the other slope is kept
   *  exactly (degrees only in typed input: `slopeOf`). 0 removes the key. */
  const typedTilt = (k: 'tiltAlong' | 'tiltAcross', from: CutFrom, to: CutFrom, remember: (f: CutFrom) => void) => (d: number): string | undefined => {
    const refused = field({ [k]: (to === from ? -1 : 1) * slopeOf(d) });
    // A slope typed back to 0 keeps showing the direction it had (Task 9 review), until another is chosen.
    if (!refused) remember(to);
    return refused;
  };
  /** The select: a stored slope leans the other way by an exact negation; a square one remembers the choice. A refused
   *  flip is not remembered (the select stays on the stored direction). */
  const pickTilt = (k: 'tiltAlong' | 'tiltAcross', from: CutFrom, remember: (f: CutFrom) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    const to = e.target.value as CutFrom;
    const slope = row[k];
    if (slope && toward(slope, from) !== to) {
      const r = attempt({ [k]: 0 - slope });
      if (r) { setError(r); return; }
    }
    remember(to);
  };
  const tilted = isTilted(row);
  const metric = isMetric(units);
  /** The Head select: the first choice of a kind seeds its numbers (spec §4); switching kind keeps the head's width. */
  const pickHead = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const kind = e.target.value as HeadKind | '';
    if (kind === '') { set(HEAD_NONE); return; }
    const headDiameter = row.headDiameter ?? 2 * row.diameter;
    if (kind === 'counterbore') {
      const headDepth = Math.min(row.diameter, (row.depth === 'through' ? board[row.face] : row.depth) / 2);
      set({ head: kind, headDiameter, headDepth, headAngle: undefined });
    } else {
      set({ head: kind, headDiameter, headAngle: metric ? 90 : 82, headDepth: undefined });
    }
  };
  const reach = headReach(row);
  const exitFill = row.head !== undefined && row.depth === 'through' ? exitDefault(row, board[row.face], metric) : null;
  // Pointed bottoms spec §6: the select shows only where a point would be used (`pointHonoured` asked as if the row were
  // pointed); a stored point that is not used reads as one note.
  const honoured = pointHonoured(board, { ...row, point: true });
  const unused = row.point !== undefined ? pointRefusal(board, row) : null;
  const traced = tracedBackNote(board, row);
  return (
    <div className="cut">
      <div className="cut-head">
        <span className="cut-label hole-label">{row.count === 1 ? 'Hole' : `Row of ${row.count}`}</span>
        <button className="cut-remove" aria-label={`Remove hole row (${line})`} onClick={() => removeHoleRow(board.id, row.id)}>✕</button>
      </div>
      <p className="field-note">{line}</p>
      {/* fu 1121 (dead sockets spec): an angled through bore of the shape Bore leg sockets writes that no leg stands in. */}
      {dead && <p className="field-note" role="status">{SOCKET_DEAD}</p>}
      {/* Fu 1110 (d): the row's own pin (fu 1099 (d)) cleared here, seated or not; a seated joint's Pin block clears both halves. */}
      {hasSocketPin(row) && (
        <div className="row"><button onClick={() => {
          const { id: _id, pinDiameter: _d, pinAt: _a, pinAcross: _c, pinFrom: _f, pinDepth: _p, pegMaterial: _w, ...rest } = row;
          setError(updateHoleRows(board.id, [{ rowId: row.id, next: rest }]));
        }}>{ROUND_PIN_TEXT.remove}</button></div>
      )}
      {stored.length > 0 && <p className="field-note" role="status">{note(stored[0]!, row)}{stored.length > 1 ? ` (and ${stored.length - 1} more)` : ''}</p>}
      <div className="field-grid field-grid-2">
        <div className="field field-wide">
          <label htmlFor={`hole-face-${row.id}`}>Face</label>
          <select id={`hole-face-${row.id}`} className="input" value={`${row.face}|${row.from}`} onChange={(e) => {
            const [face, from] = e.target.value.split('|') as [Dimension, CutFrom];
            set({ face, from });
          }}>
            {DIMS.flatMap((d) => (['min', 'max'] as const).map((s) => (
              <option key={`${d}|${s}`} value={`${d}|${s}`}>{faceOptionText(d, s)}</option>
            )))}
          </select>
        </div>
        <DimensionField label="Diameter" value={row.diameter} units={units} format={diameterText} onCommit={(diameter) => field({ diameter })} />
        <div className="field">
          <label htmlFor={`hole-through-${row.id}`}>Through</label>
          <input id={`hole-through-${row.id}`} type="checkbox" checked={row.depth === 'through'}
            onChange={(e) => set({ depth: e.target.checked ? 'through' : throughSeed(board[row.face]) })} />
        </div>
        {row.depth !== 'through' && (
          <DimensionField label="Depth" value={row.depth} units={units} format={diameterText} onCommit={(depth) => field({ depth })} />
        )}
        {/* Tapered sockets spec §8 (fu 449): a plain row may be reamed; 0 (or blank) is straight. */}
        {(taperPlain(row) || row.taper !== undefined) && (
          <AngleField label="Taper" value={row.taper ?? 0} min0 onCommit={(taper) => field({ taper: taper === 0 ? undefined : taper })} />
        )}
        {honoured && (
          <div className="field">
            <label htmlFor={`hole-bottom-${row.id}`}>Bottom</label>
            <select id={`hole-bottom-${row.id}`} className="input" value={bottomValue(row)}
              onChange={(e) => set(BOTTOM_KEYS[e.target.value as BottomValue])}>
              <option value="flat">Flat</option>
              <option value="pointed">Pointed (twist bit, 118°)</option>
              <option value="pointed135">Pointed (split point, 135°)</option>
              <option value="pointed90">Pointed (spotting bit, 90°)</option>
              <option value="brad">Brad point</option>
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor={`hole-along-${row.id}`}>Along</label>
          <select id={`hole-along-${row.id}`} className="input" value={row.along} onChange={(e) => set({ along: e.target.value as Dimension })}>
            {DIMS.filter((d) => d !== row.face).map((d) => <option key={d} value={d}>{cap(d)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`hole-from-${row.id}`}>From</label>
          <select id={`hole-from-${row.id}`} className="input" value={row.alongFrom} onChange={(e) => set({ alongFrom: e.target.value as CutFrom })}>
            <option value="min">{`${cap(row.along)} min ${end(row.along)}`}</option>
            <option value="max">{`${cap(row.along)} max ${end(row.along)}`}</option>
          </select>
        </div>
        <DimensionField label="First at" value={row.station} min={0} units={units} onCommit={(station) => field({ station })} />
        <CountField label="Count" value={row.count} onCommit={(count) => field({ count })} />
        {row.count > 1 && (
          <DimensionField label="Every" value={row.pitch} units={units} format={pitchText} onCommit={(pitch) => field({ pitch })} />
        )}
        <DimensionField label="In from" value={row.inset} min={0} units={units} onCommit={(inset) => field({ inset })} />
        <div className="field">
          <label htmlFor={`hole-side-${row.id}`}>Side</label>
          <select id={`hole-side-${row.id}`} className="input" value={row.acrossFrom} onChange={(e) => set({ acrossFrom: e.target.value as CutFrom })}>
            <option value="min">{`${cap(across)} min ${end(across)}`}</option>
            <option value="max">{`${cap(across)} max ${end(across)}`}</option>
          </select>
        </div>
        {/* Open holes spec §7 (fu 331): a straight, headless, pointless row may cross one edge of its face as a notch. */}
        {(openPlain(row) || row.open === true) && (
          <div className="field">
            <label htmlFor={`hole-open-${row.id}`}>Open at the edge</label>
            <input id={`hole-open-${row.id}`} type="checkbox" checked={row.open === true}
              onChange={(e) => set({ open: e.target.checked ? true : undefined })} />
          </div>
        )}
        <div className="field">
          <label htmlFor={`hole-head-${row.id}`}>Head</label>
          <select id={`hole-head-${row.id}`} className="input" value={row.head ?? ''} disabled={tilted && row.head === undefined} onChange={pickHead}>
            <option value="">None</option>
            <option value="counterbore">Counterbore</option>
            <option value="countersink">Countersink</option>
          </select>
        </div>
        {row.head !== undefined && (
          <DimensionField label="Head dia" value={row.headDiameter ?? null} units={units} format={diameterText} onCommit={(headDiameter) => field({ headDiameter })} />
        )}
        {row.head === 'counterbore' && (
          <DimensionField label="Head depth" value={row.headDepth ?? null} units={units} format={diameterText} onCommit={(headDepth) => field({ headDepth })} />
        )}
        {row.head === 'counterbore' && (
          <div className="field">
            <label htmlFor={`hole-plug-${row.id}`}>Plugged</label>
            <input id={`hole-plug-${row.id}`} type="checkbox" checked={row.plug === true}
              onChange={(e) => set({ plug: e.target.checked ? true : undefined })} />
          </div>
        )}
        {row.head === 'counterbore' && row.plug === true && <>{plugWood}{plugSheet}</>}
        {row.head === 'countersink' && (
          <div className="field">
            <label htmlFor={`hole-angle-${row.id}`}>Angle</label>
            <select id={`hole-angle-${row.id}`} className="input" value={row.headAngle ?? 82} onChange={(e) => set({ headAngle: Number(e.target.value) as 82 | 90 })}>
              <option value={82}>82°</option>
              <option value={90}>90°</option>
            </select>
          </div>
        )}
        {/* Fu 572 (far-side counterbore, spec §4): offered on a headed through row where a default fits; an existing exit stays untickable. */}
        {row.head !== undefined && row.depth === 'through' && (exitFill !== null || row.exitHead !== undefined) && (
          <div className="field">
            <label htmlFor={`hole-exit-${row.id}`}>Counterbore the far side</label>
            <input id={`hole-exit-${row.id}`} type="checkbox" checked={row.exitHead !== undefined}
              onChange={(e) => set(e.target.checked && exitFill ? { exitHead: 'counterbore', ...exitFill } : { exitHead: undefined, exitHeadDiameter: undefined, exitHeadDepth: undefined })} />
          </div>
        )}
        {row.exitHead !== undefined && (
          <DimensionField label="Far diameter" value={row.exitHeadDiameter ?? null} units={units} format={diameterText} onCommit={(exitHeadDiameter) => field({ exitHeadDiameter })} />
        )}
        {row.exitHead !== undefined && (
          <DimensionField label="Far depth" value={row.exitHeadDepth ?? null} units={units} format={diameterText} onCommit={(exitHeadDepth) => field({ exitHeadDepth })} />
        )}
        {/* Fu 1087 (exit plug spec §6): the far-side counterbore's plug. */}
        {row.exitHead === 'counterbore' && (
          <div className="field">
            <label htmlFor={`hole-exit-plug-${row.id}`}>Far side plugged</label>
            <input id={`hole-exit-plug-${row.id}`} type="checkbox" checked={row.exitPlug === true}
              onChange={(e) => set({ exitPlug: e.target.checked ? true : undefined })} />
          </div>
        )}
        {row.exitHead === 'counterbore' && row.exitPlug === true && !(row.head === 'counterbore' && row.plug === true) && <>{plugWood}{plugSheet}</>}
        <AngleField label="Tilt toward end" value={Math.abs(deg.along)} max={45} min0 onCommit={typedTilt('tiltAlong', row.alongFrom, tiltEnd, setEndPick)} />
        <div className="field">
          <label htmlFor={`hole-tilt-end-${row.id}`}>Tilt end</label>
          <select id={`hole-tilt-end-${row.id}`} className="input" value={tiltEnd} onChange={pickTilt('tiltAlong', row.alongFrom, setEndPick)}>
            <option value="min">{`${cap(row.along)} min ${end(row.along)}`}</option>
            <option value="max">{`${cap(row.along)} max ${end(row.along)}`}</option>
          </select>
        </div>
        <AngleField label="Tilt toward side" value={Math.abs(deg.across)} max={45} min0 onCommit={typedTilt('tiltAcross', row.acrossFrom, tiltSide, setSidePick)} />
        <div className="field">
          <label htmlFor={`hole-tilt-side-${row.id}`}>Tilt side</label>
          <select id={`hole-tilt-side-${row.id}`} className="input" value={tiltSide} onChange={pickTilt('tiltAcross', row.acrossFrom, setSidePick)}>
            <option value="min">{`${cap(across)} min ${end(across)}`}</option>
            <option value="max">{`${cap(across)} max ${end(across)}`}</option>
          </select>
        </div>
      </div>
      {traced && <p className="field-note">{traced}</p>}
      {tilted && row.head === undefined && <p className="field-note">{HEAD_ON_TILT}</p>}
      {unused !== null && <p className="field-note">{POINT_UNUSED[unused]}</p>}
      {row.head === 'countersink' && reach !== null && <p className="field-note">{`Depth ${formatLength(reach, units)}`}</p>}
      {/* Takes (hardware-from-holes spec §4.4): the part's hardware linked to THIS row; the products come from hardware.ts only. */}
      <TakesBlock board={board} row={row} types={hardwareTypes} set={setHoleHardware} library={library} />
      {readout && <p className="field-note">{readout}</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

/**
 * The Hinge cup link's session memory (fu 665): the last type the cup was linked to, a type id or null. View state for this
 * browser session only, never in the document; a type since deleted reads as no memory.
 */
let lastHinge: string | null = null;
const NEW_HINGE = '__new';
const NO_LIBRARY: readonly HardwareType[] = [];
const NO_LINK = '__none';

/** The Holes section (holes spec §7, as amended): one row per stored HoleRow, and + Add hole ▾. */
export function Holes({ board, hardwareLibrary = NO_LIBRARY }: { board: Board; hardwareLibrary?: readonly HardwareType[] }) {
  const addHoleRows = useStore((s) => s.addHoleRows);
  // The store's refusal of an add (a tilt past the bound; angled holes §3.1) shows here, as the panel's other refusals do.
  // A leaning part takes holes like any other (angled holes §7).
  const [error, setError] = useState<string | null>(null);
  // Bore leg sockets' note (fu 452): the faulted legs it left out while boring the others, an outcome shown as a note (the
  // `link-note` of Loose tenon's and Biscuits' results), never in the alert slot. Every action here sets both.
  const [note, setNote] = useState<string | null>(null);
  // A refusal (or note) belongs to the part and lean it was made for: another part (or a lean change) retires it.
  const isLeaning = leans(board);
  useEffect(() => { setError(null); setNote(null); }, [board.id, isLeaning]);
  const show = (r: { note: string } | string | null) => {
    setError(typeof r === 'string' ? r : null);
    setNote(r !== null && typeof r === 'object' ? r.note : null);
  };
  const add = (rows: Omit<HoleRow, 'id'>[]) => show(addHoleRows(board.id, rows));
  const units = useStore((s) => s.doc.units);
  const hardwareTypes = useStore((s) => s.doc.hardwareTypes);
  // The Hinge cup link (fu 665): a choice made here, else New Hinge type in a project with no types, else the last type linked
  // this session while it is still there, else no link.
  const [hingePick, setHingePick] = useState<string | null>(null);
  // Counted types (biscuit, Domino, dowel, cam) are neither offered nor counted toward "no types" (fu 1015 (a), (d)): a cam joint's
  // auto-created type must not turn the New Hinge type default off.
  const hingeTypes = useMemo(() => hardwareTypes.filter((t) => !isCountedType(t)), [hardwareTypes]);
  // The Bolt and nut preset's own types do not count either (fu 1090): using it first must not turn New Hinge type off.
  const hingeDefault = hingeTypes.filter((t) => !isBoltPresetType(t)).length === 0 ? NEW_HINGE : hingeTypes.some((t) => t.id === lastHinge) ? lastHinge! : NO_LINK;
  const hingeChoice = hingePick === null || (hingePick !== NEW_HINGE && hingePick !== NO_LINK && !hingeTypes.some((t) => t.id === hingePick))
    ? hingeDefault : hingePick;
  const addCup = (row: Omit<HoleRow, 'id'>) => {
    const link = hingeChoice === NO_LINK ? undefined : hingeChoice === NEW_HINGE ? { type: nextId(), create: true } : { type: hingeChoice };
    const had = new Set(useStore.getState().doc.hardwareTypes.map((t) => t.id));
    const r = addHoleRows(board.id, [row], link, { library: hardwareLibrary });
    show(r);
    // A created type may be the library's entry under ITS id (fu 1094): remember the id the store wrote, so the next cup links it.
    const made = link?.create ? useStore.getState().doc.hardwareTypes.find((t) => !had.has(t.id))?.id : undefined;
    if (r === null && link) { lastHinge = made ?? link.type; setHingePick(null); }
  };
  // Bore leg sockets (angled holes spec §5): on an unleaned part with a leaning part standing under it. Derived in memos
  // over the document, never a selector returning an array (inv 43's lesson).
  const doc = useStore((s) => s.doc);
  const boreLegSockets = useStore((s) => s.boreLegSockets);
  // Round tenons spec §6.1: Tenon the legs, on by default; the same action then fits each leg's top tenon.
  const [tenonLegs, setTenonLegs] = useState(true);
  // The field refuses 0 and below itself (DimensionField's default "> 0" rule); while it shows a refusal the button does
  // not act on the stored value behind it (copy in a row's precedent, fu 218).
  const [diameterRefused, setDiameterRefused] = useState(false);
  const legs = useMemo(() => (isLeaning ? [] : legsUnder(worldParts(doc), board)), [doc, board, isLeaning]);
  // fu 1121: the rows no leg stands in (`deadSockets`), on any part that does not lean, with or without legs under it now.
  const dead = useMemo(() => (isLeaning ? new Set<string>() : deadSockets(doc, board)), [doc, board, isLeaning]);
  // The field starts at the sockets already bored, when they agree (fu 453: a press re-bores every socket at it), else 1".
  const [socketDiameter, setSocketDiameter] = useState(() => boredDiameter(board, legs) ?? 1);
  // Fu 449 (tapered sockets spec §7): one taper per seat, starting from the sockets already bored (`boredTaper`), so a press
  // never un-reams by accident; 0 is straight.
  const [socketTaper, setSocketTaper] = useState(() => boredTaper(board, legs) ?? 0);
  const stale = useMemo(() => {
    if (legs.length === 0) return [];
    const names = displayNames(doc);
    // A leg moved past its top orphans its socket (fu 456 (2)): `orphanSockets`, the pairing Bore leg sockets again replaces.
    const orphans = orphanSockets(board, legs);
    return legs.filter((l) => staleSocketOf(board, l) !== null || orphans.has(l.id)).map((l) => ({ id: l.id, text: socketStale(names.get(l.id) ?? l.name) }));
  }, [doc, board, legs]);
  // The stale socket note's tenon twin (round tenons spec §6.4): a leg found under this seat whose top tenon is not seated
  // in it.
  const staleTenons = useMemo(() => {
    if (legs.length === 0) return [];
    const names = displayNames(doc);
    return legs.filter((l) => staleTenonOf(board, l) !== null).map((l) => ({ id: l.id, text: tenonStale(names.get(l.id) ?? l.name) }));
  }, [doc, board, legs]);
  // A preset whose default would fault on this part is withheld, not added and refused (AngleCuts' precedent).
  const fits = (r: Omit<HoleRow, 'id'> | null): r is Omit<HoleRow, 'id'> => {
    if (!r) return false;
    const probe = { ...r, id: '__preset' };
    return holeFaults({ ...board, holes: [...board.holes, probe] }, probe).length === 0;
  };
  // A pair is judged with both rows on the board: a fitting Cam lock probes fault-free (holeFaults exempts a recognised pair).
  const fitsAll = (pair: [Omit<HoleRow, 'id'>, Omit<HoleRow, 'id'>] | null): pair is [Omit<HoleRow, 'id'>, Omit<HoleRow, 'id'>] => {
    if (!pair) return false;
    const probes = [{ ...pair[0], id: '__cam' }, { ...pair[1], id: '__bolt' }];
    const probed = { ...board, holes: [...board.holes, ...probes] };
    return probes.every((p) => holeFaults(probed, p).length === 0);
  };
  const hole = defaultHole(board);
  const pins = defaultShelfPinRow(board);
  const cup = defaultHingeCup(board);
  // A metric project reads the presets' inch sizes in mm, at the holes' 0.1 mm (presets minors 3); imperial text stays as written.
  const metric = isMetric(units);
  const pinText = metric && pins ? holeLengthText(pins.diameter, units, 'diameter') : '¼"';
  const cupDeep = metric && cup && cup.depth !== 'through' ? holeLengthText(cup.depth, units, 'diameter') : '½"';
  const screwDetail = (kind: 'sink' | 'bore', r: Omit<HoleRow, 'id'>) => {
    const dia = holeLengthText(r.diameter, units, 'diameter');
    const head = holeLengthText(r.headDiameter!, units, 'diameter');
    if (kind === 'sink') return `${metric ? dia : '3/16"'} screw, ${metric ? head : '3/8"'} countersink at ${r.headAngle}°`;
    const deep = holeLengthText(r.headDepth!, units, 'diameter');
    return `${metric ? dia : '3/16"'} screw, ${metric ? head : '3/8"'} counterbore ${metric ? deep : '3/8"'} deep`;
  };
  const sunk = defaultCountersunkScrew(board, metric);
  const bored = defaultCounterboredScrew(board, metric);
  const bolted = defaultBoltAndNut(board, metric);
  const boltDetail = () => (metric
    ? `M8 bolt, ${holeLengthText(bolted.headDiameter!, units, 'diameter')} counterbores both sides`
    : '5/16" bolt, 7/8" counterbores both sides');
  const camLocks = (['min', 'max'] as const).map((e) => ({ e, pair: defaultCamLock(board, e) }));
  const camBore = defaultCamBoltBore(board);
  const items = [
    ...(fits(hole) ? [{ label: 'Hole', detail: 'One bore, centred on the broad face', run: () => add([hole]) }] : []),
    ...(fits(pins) ? [{ label: 'Shelf-pin row', detail: `${pinText} pins every 32 mm along the ${pins.along}`, run: () => add([pins]) }] : []),
    ...(fits(cup) ? [{ label: 'Hinge cup', detail: `35 mm cup, ${cupDeep} deep, 22.5 mm in from the edge`, run: () => addCup(cup) }] : []),
    ...(fits(sunk) ? [{ label: 'Countersunk screw', detail: screwDetail('sink', sunk), run: () => add([sunk]) }] : []),
    ...(fits(bored) ? [{ label: 'Counterbored screw', detail: screwDetail('bore', bored), run: () => add([bored]) }] : []),
    ...(fits(bolted) ? [{ label: 'Bolt and nut', detail: boltDetail(), run: () => show(addHoleRows(board.id, [bolted], undefined, { bolt: true, library: hardwareLibrary })) }] : []),
    // The fitting is metric hardware in both unit systems (cam-and-bolt spec §4.1), so its sizes are named in mm, as the
    // Hinge cup's 35 mm is (browser check 1: an imperial project read "9/16" cam").
    ...camLocks.flatMap(({ e, pair }) => (fitsAll(pair)
      ? [{ label: `Cam lock, ${camLockEndWord(board, e)} ${end('length')}`, run: () => show(addHoleRows(board.id, pair, undefined, { cam: true })),
        detail: `15 mm cam and 8 mm bolt bore, 24 mm in from the ${camLockEndWord(board, e)} ${end('length')}` }]
      : [])),
    ...(fits(camBore) ? [{ label: 'Cam bolt bore', detail: '5 mm bore, 12 mm deep, centred on the broad face', run: () => add([camBore]) }] : []),
  ];
  return (
    <>
      <h3>Holes{board.holes.length > 0 && <span className="h3-count"> · {board.holes.length}</span>}</h3>
      {board.holes.map((row) => <HoleRowView key={row.id} board={board} row={row} library={hardwareLibrary} dead={dead.has(row.id)} />)}
      {items.length > 0
        ? <Popover className="add-hole" label={<>+ Add hole<span aria-hidden="true"> ▾</span></>} title="Add a hole" items={items} />
        : <p className="field-note">No hole preset fits this part.</p>}
      {fits(cup) && (
        <div className="field">
          <label htmlFor={`hinge-link-${board.id}`}>{HINGE_LINK_LABEL}</label>
          <select id={`hinge-link-${board.id}`} value={hingeChoice} onChange={(e) => setHingePick(e.target.value)}>
            {hingeTypes.map((t) => <option key={t.id} value={t.id}>{hingeLinkTo(t.name)}</option>)}
            <option value={NEW_HINGE}>{HINGE_LINK_NEW}</option>
            <option value={NO_LINK}>{HINGE_LINK_NONE}</option>
          </select>
        </div>
      )}
      {stale.map((n) => <p key={n.id} className="field-note" role="status">{n.text}</p>)}
      {staleTenons.map((n) => <p key={`tenon-${n.id}`} className="field-note" role="status">{n.text}</p>)}
      {legs.length > 0 && (
        <div className="field-grid field-grid-2">
          <DimensionField label={socketTaper > 0 ? 'Socket diameter (at the underside)' : 'Socket diameter'} value={socketDiameter} units={units} format={(v) => holeLengthText(v, units, 'diameter')}
            onCommit={(d) => { setSocketDiameter(d); }} onErrorChange={setDiameterRefused} />
          <AngleField label="Taper" value={socketTaper} min0
            onCommit={(t) => { if (t !== 0 && !validTaper(t)) return TAPER_BOUND; setSocketTaper(t); }} />
          <div className="field">
            <label htmlFor={`tenon-legs-${board.id}`}>Tenon the legs (replaces their top tenons)</label>
            <input id={`tenon-legs-${board.id}`} type="checkbox" checked={tenonLegs} onChange={(e) => setTenonLegs(e.target.checked)} />
          </div>
          <button className="add-cut" disabled={diameterRefused} onClick={() => show(boreLegSockets(board.id, socketDiameter, tenonLegs, socketTaper))}>Bore leg sockets</button>
        </div>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {note && <p className="link-note" role="status">{note}</p>}
    </>
  );
}
