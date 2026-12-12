import { useEffect, useState } from 'react';
import { useStore } from '../store/store';
import { BAND_SIDES, bandFaultText, bandFaults, bandOn, bandsMeetAtCorner } from '../document/banding';
import type { BandType, Board, CornerRule, CustomMaterial, ProfileSide } from '../document/types';
import { endWord } from '../document/holeText';
import { Popover } from './Popover';
import type { PopoverItem } from './Popover';
import { bandEditRefusal, bandsShownCorner } from './bandingRefusal';
import { cap } from '../document/textCase';
import { offerableBandTypes } from './bandOffer';

const NO_BANDS: readonly BandType[] = [];

const MIXED = '__mixed';
/** Profiles' side words: `width min side`, `length max end`. */
const sideText = (s: ProfileSide) => `${s.across} ${s.from} ${endWord(s.across)}`;
const CORNER_LABEL: Record<CornerRule, string> = { long: 'Long edges run through', ends: 'Ends run through', mitre: 'Mitred' };
const MENU: readonly (readonly [string, readonly ProfileSide[]])[] = [
  ['all edges', BAND_SIDES], ['long edges', [BAND_SIDES[0]!, BAND_SIDES[1]!]], ['ends', [BAND_SIDES[2]!, BAND_SIDES[3]!]],
];

/** The value every part shares, else MIXED. */
const common = (values: readonly string[]) => (values.every((v) => v === values[0]) ? values[0]! : MIXED);
const sameParts = (a: readonly Board[], b: readonly Board[]) => a.length === b.length && a.every((p, i) => p === b[i]);

/** The fu 388 rule for one select: its options are judged ONLY while it has focus — every edit frame is a render — and
 *  afresh when a part or the band types change under it. Keyed on the parts themselves, never on the array (a caller's
 *  `[board]` is a new array every render). */
function useReasons(parts: readonly Board[], types: readonly BandType[], judge: () => Record<string, string>) {
  const [focused, setFocused] = useState(false);
  const [judged, setJudged] = useState<{ parts: readonly Board[]; types: readonly BandType[]; reasons: Record<string, string> } | null>(null);
  const fresh = !!judged && judged.types === types && sameParts(judged.parts, parts);
  useEffect(() => {
    if (!focused || fresh) return;
    setJudged({ parts, types, reasons: judge() });
  }, [focused, fresh]); // eslint-disable-line react-hooks/exhaustive-deps -- parts, types and judge are what `fresh` compares
  const reasons = focused && fresh ? judged!.reasons : {};
  return { reasons, focus: { onFocus: () => setFocused(true), onBlur: () => { setFocused(false); setJudged(null); } } };
}

function SideSelect({ parts, ids, side, types, onRefused }: { parts: readonly Board[]; ids: string[]; side: ProfileSide; types: readonly BandType[]; onRefused: (r: string | null) => void }) {
  const setBands = useStore((s) => s.setBands);
  const value = common(parts.map((p) => bandOn(p.bands, side)?.type ?? ''));
  const { reasons, focus } = useReasons(parts, types, () => {
    const out: Record<string, string> = {};
    for (const t of types) {
      if (t.id === value) continue;
      const r = bandEditRefusal(parts, types, [side], t.id);
      if (r) out[t.id] = r;
    }
    return out;
  });
  const id = `band-${side.across}-${side.from}`;
  return (
    <div className="field">
      <label htmlFor={id}>{cap(sideText(side))}</label>
      {/* A mixed select writes only on a CHANGE (inv 5): leaving it untouched writes nothing. */}
      <select id={id} className="input" value={value} {...focus}
        onChange={(e) => { const v = e.target.value; if (v !== MIXED) onRefused(setBands(ids, [side], v === '' ? null : v)); }}>
        {value === MIXED && <option value={MIXED} disabled>Mixed</option>}
        <option value="">None</option>
        {types.map((t) => (
          <option key={t.id} value={t.id} disabled={!!reasons[t.id]}>{reasons[t.id] ? `${t.name} — ${reasons[t.id]}` : t.name}</option>
        ))}
      </select>
    </div>
  );
}

/** The Banding section (edge banding spec §5.1), on the pattern of the other additions: while no selected part is banded,
 *  only `+ Add banding ▾`; once any is, a select per side, the Corners select, each faulted band's note and `Band ▾` for
 *  bulk edits. Both menus list each band type's all edges / long edges / ends, then `New solid edging…` (when the caller
 *  can open Materials & prices). For one part or a multi-selection of parts; the caller wraps it in its `EditLock` (inv 47). */
export function Banding({ boards, onNewBandType, bandLibrary = NO_BANDS, materialLibrary = null }: {
  boards: readonly Board[]; onNewBandType?: () => void;
  /** The browser's band library (fu 399), offered after the project's types; none by default. */
  bandLibrary?: readonly BandType[];
  /** The material library, for a library solid's wood the project lacks; null = unreadable (such a type is not offered). */
  materialLibrary?: readonly CustomMaterial[] | null;
}) {
  const types = useStore((s) => s.doc.bandTypes);
  const projectMaterials = useStore((s) => s.doc.materials);
  const setBands = useStore((s) => s.setBands);
  const updateBoards = useStore((s) => s.updateBoards);
  const ids = boards.map((b) => b.id);
  // The store's refusal (dovetails spec §3.6: a band added to a dovetailed part), the section's alert. It belongs to the
  // parts AS THEY WERE: shown only while every part is the same object (a refused write leaves them untouched).
  const [refusal, setRefusal] = useState<{ parts: readonly Board[]; text: string } | null>(null);
  const refused = (r: string | null) => setRefusal(r === null ? null : { parts: boards, text: r });
  const alert = refusal && sameParts(refusal.parts, boards)
    ? <p className="field-error" role="alert">{refusal.text}</p> : null;
  // Corners reaches only the parts where a corner qualifies (`bandsMeetAtCorner`): it reads and writes those alone, so a
  // selected part its rule cannot change is neither Mixed nor stamped with a rule it then hides (final review 1).
  const reached = boards.filter((b) => bandsMeetAtCorner(b, types));
  const reachedIds = reached.map((b) => b.id);
  const corner = reached.length === 0 ? MIXED : common(reached.map((b) => b.cornerRule));
  // Built only while the menu is open: Popover calls it on each of its renders while open, never while closed.
  const banded = boards.some((b) => b.bands.length > 0);
  const menu = (): PopoverItem[] => [
    ...types.flatMap((t) => MENU.map(([words, sides]) => {
      const why = bandEditRefusal(boards, types, sides, t.id);
      return { label: `${t.name}: ${words}`, run: () => refused(setBands(ids, sides, t.id)), disabled: !!why, title: why ?? undefined };
    })),
    ...(bandLibrary.length === 0 ? [] : offerableBandTypes({ bandTypes: types, materials: projectMaterials }, bandLibrary, materialLibrary).flatMap((entry) => MENU.map(([words, sides]) => {
      const why = bandEditRefusal(boards, [...types, entry.type], sides, entry.type.id);
      return {
        label: `${entry.type.name}: ${words}`, detail: 'From your library',
        run: () => refused(setBands(ids, sides, entry.type.id, entry)), disabled: !!why, title: why ?? undefined,
      };
    }))),
    ...(banded ? [{ label: 'Remove all bands', run: () => setBands(ids, BAND_SIDES, null) }] : []),
    ...(onNewBandType ? [{ label: 'New solid edging…', run: onNewBandType }] : []),
  ];
  // One part counts its banded sides, as Holes and Curves count their rows; a multi-selection shows no count.
  const count = boards.length === 1 && banded ? boards[0]!.bands.length : 0;
  const heading = <h3>Banding{count > 0 && <span className="h3-count"> · {count}</span>}</h3>;
  if (!banded) return (
    <>
      {heading}
      <Popover className="add-band" label={<>+ Add banding<span aria-hidden="true"> ▾</span></>} title="Band this part's edges" items={menu} />
      {alert}
    </>
  );
  const notes = boards.flatMap((b) => bandFaults(b, types).map((f) => ({
    key: `${b.id}:${f.side.across}-${f.side.from}:${f.kind}`,
    text: `${boards.length > 1 ? `${b.name} — ${sideText(f.side)}` : cap(sideText(f.side))}: ${bandFaultText(f.kind)}`,
  })));
  return (
    <>
      {heading}
      <div className="field-grid field-grid-2">
        {BAND_SIDES.map((side) => <SideSelect key={`${side.across}-${side.from}`} parts={boards} ids={ids} side={side} types={types} onRefused={refused} />)}
        {bandsShownCorner(boards, types) && (
          <div className="field">
            <label htmlFor="band-corners">Corners</label>
            <select id="band-corners" className="input" value={corner}
              onChange={(e) => { const v = e.target.value; if (v !== MIXED) updateBoards(reachedIds, { cornerRule: v as CornerRule }); }}>
              {corner === MIXED && <option value={MIXED} disabled>Mixed</option>}
              {(Object.keys(CORNER_LABEL) as CornerRule[]).map((r) => <option key={r} value={r}>{CORNER_LABEL[r]}</option>)}
            </select>
          </div>
        )}
      </div>
      {notes.map((n) => <p key={n.key} className="field-note">{n.text}</p>)}
      <Popover className="add-band" label={<>Band<span aria-hidden="true"> ▾</span></>} title="Band edges with a band type" items={menu} />
      {alert}
    </>
  );
}
