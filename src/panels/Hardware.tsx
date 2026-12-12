import { useEffect, useMemo, useRef } from 'react';
import { useStore } from '../store/store';
import { HARDWARE_COUNT_MAX, libraryPicks } from '../document/hardwareModel';
import { HARDWARE_LINK_POINTER, holderEach, holderHardware, holderPlacements, linkLineText } from '../document/hardware';
import type { HardwareTarget } from '../document/hardware';
import type { HardwareType, HardwareUse } from '../document/types';
import { holeLine } from '../document/holeText';
import { definitionAt, worldParts } from '../document/tree';
import { CountField } from './CountField';
import { EditLock } from './EditLock';
import { Popover } from './Popover';
import type { PopoverItem } from './Popover';

const NONE: readonly HardwareUse[] = [];
const NO_LIBRARY: readonly HardwareType[] = [];

/** The Hardware section (hardware spec §5.1): while the holder has none, only `+ Add hardware ▾`; once it has any, a row
 *  per entry (the type's name, a count 1..999, Remove) then the same menu. Every write is `setHardware` (one undo entry,
 *  on the Shape / Definition as the store decides). Selectors return stored arrays and numbers only (inv 43). Wraps itself
 *  in `EditLock` (inv 47), so the empty-state use needs no caller wrapper. */
export function Hardware({ target, heading, onNewHardwareType, hardwareLibrary = NO_LIBRARY }: { target: HardwareTarget; heading: string; onNewHardwareType: () => void; hardwareLibrary?: readonly HardwareType[] }) {
  const all = useStore((s) => { const h = holderHardware(s.doc, target); return h.length === 0 ? NONE : h; });
  // The document only while the part has a link (its world part is read below): a STORED value or null, never a fresh one
  // (inv 55), so a link-free holder does not re-render on every edit.
  const doc = useStore((s) => (target.kind === 'part' && holderHardware(s.doc, target).some((u) => u.row !== undefined) ? s.doc : null));
  const units = useStore((s) => s.doc.units);
  // Typed entries are editable; links (a part's own hole rows, schema 36) are read-only lines below them. Filtered in memos, never in a selector.
  const entries = useMemo(() => all.filter((u) => u.row === undefined), [all]);
  const links = useMemo(() => (target.kind === 'part' ? all.filter((u) => u.row !== undefined) : []), [all, target]);
  // The WORLD part, as the Holes panel reads it (final review M1): on a mirrored instance a row's words differ from its
  // stored frame's, and the link line must describe the row the Holes panel shows. Found in a memo, never a selector (inv 43).
  const board = useMemo(() => (doc && target.kind === 'part' ? worldParts(doc).find((b) => b.id === target.id) ?? null : null), [doc, target]);
  const types = useStore((s) => s.doc.hardwareTypes);
  const places = useStore((s) => holderPlacements(s.doc, target));
  const setHardware = useStore((s) => s.setHardware);
  const picks = useMemo(() => libraryPicks(types, hardwareLibrary), [types, hardwareLibrary]);
  const inputs = useRef(new Map<string, HTMLInputElement | null>());
  const pending = useRef<string | null>(null);
  // A freshly added row: focus its count once it has rendered.
  useEffect(() => {
    if (pending.current === null) return;
    const el = inputs.current.get(pending.current);
    if (el) { el.focus(); pending.current = null; }
  });
  const menu = (): PopoverItem[] => [
    ...types.map((t) => {
      const had = entries.some((u) => u.type === t.id);
      return {
        label: t.name, detail: had ? 'Already added' : undefined, disabled: had, title: had ? 'Already added' : undefined,
        run: () => {
          const before = useStore.getState().doc;
          setHardware(target, t.id, 1);
          pending.current = useStore.getState().doc === before ? null : t.id; // only a write that changed the doc earns the focus
        },
      };
    }),
    ...picks.map((t) => ({
      label: t.name, detail: 'From your library',
      run: () => {
        const before = useStore.getState().doc;
        setHardware(target, t.id, 1, t);
        pending.current = useStore.getState().doc === before ? null : t.id;
      },
    })),
    { label: 'New hardware type…', run: onNewHardwareType },
  ];
  // Per type, never summed across types (fu 412, the user's ruling): `Counted once per copy (3): 3 Pull, 6 Hinge in all.`
  // Typed + linked per type through `holderEach` (`linkedCount`, the one product; final review I2), never a second counter.
  const totals = holderEach(all, board?.holes ?? []).map((l) => `${l.each * places} ${types.find((t) => t.id === l.type)?.name ?? l.type}`).join(', ');
  return (
    <EditLock>
      <h3>{heading}</h3>
      {entries.map((u) => {
        const name = types.find((t) => t.id === u.type)?.name ?? u.type;
        return (
          <div className="row hardware-row" key={u.type}>
            <CountField ref={(el) => { inputs.current.set(u.type, el); }} label={name} value={u.count} max={HARDWARE_COUNT_MAX}
              invalid="Enter a whole number, 1 to 999" onCommit={(n) => { setHardware(target, u.type, n); }} />
            <button onClick={() => setHardware(target, u.type, null)}>Remove</button>
          </div>
        );
      })}
      {board && links.map((u) => {
        const type = types.find((t) => t.id === u.type);
        const row = board.holes.find((h) => h.id === u.row);
        return type && row ? <p className="field-note" key={`${u.type}\u0000${u.row}`}>{linkLineText(type, u, row, holeLine(board, row, units))}</p> : null;
      })}
      {/* fu 668: a link line is read-only here; say where it is changed. */}
      {board && links.length > 0 && <p className="field-note">{HARDWARE_LINK_POINTER}</p>}
      {totals !== '' && places >= 2 && <p className="field-note">Counted once per copy ({places}): {totals} in all.</p>}
      <Popover className="add-hardware" label={<>+ Add hardware<span aria-hidden="true"> ▾</span></>} title="Add hardware" items={menu} />
    </EditLock>
  );
}

/** The Hardware section for a multi-selection (fu 407), of parts and (fu 1030) assemblies: each selected item is a HOLDER, a
 *  part's typed entries or an assembly's OWN list (its definition's, never its parts'). A row per type with a TYPED entry on any
 *  holder, in `hardwareTypes` order (a stranded type id last, its id as name): the shared count, or MIXED (`null`) when the
 *  holders that have it disagree or some lack it (an untouched blur writes nothing, inv 5). Writes are `setSelectionHardware`
 *  (one undo entry). Add gives a missing type 1 on the holders that lack it. Words say `parts`, or `items` when an assembly is
 *  selected. The doc is read as a stored value; rows are derived in memos (inv 43). */
export function SelectionHardware({ ids, onNewHardwareType, hardwareLibrary = NO_LIBRARY }: { ids: string[]; onNewHardwareType: () => void; hardwareLibrary?: readonly HardwareType[] }) {
  const doc = useStore((s) => s.doc);
  const types = doc.hardwareTypes;
  const picks = useMemo(() => libraryPicks(types, hardwareLibrary), [types, hardwareLibrary]);
  const setSelectionHardware = useStore((s) => s.setSelectionHardware);
  const parts = useMemo(() => worldParts(doc).filter((b) => ids.includes(b.id)), [doc, ids]);
  // fu 1030: each selected item is a HOLDER — a part's typed entries, or an assembly's OWN list (its definition's); two copies of
  // one assembly are two holders reading one list, so they agree. An id that is neither holds nothing.
  const holders = useMemo(() => ids.map((id) => {
    const p = parts.find((b) => b.id === id);
    return p ? p.hardware.filter((u) => u.row === undefined) : definitionAt(doc, id)?.hardware ?? [];
  }), [doc, ids, parts]);
  const noun = parts.length === ids.length ? 'parts' : 'items';
  const rows = useMemo(() => {
    const order = [...types.map((t) => t.id), ...holders.flat().map((u) => u.type).filter((id) => !types.some((t) => t.id === id))];
    return [...new Set(order)].flatMap((type) => {
      const counts = holders.flatMap((us) => us.filter((u) => u.type === type).map((u) => u.count));
      const having = holders.filter((us) => us.some((u) => u.type === type)).length;
      if (having === 0) return [];
      const value = having === holders.length && counts.every((c) => c === counts[0]) ? counts[0]! : null;
      return [{ type, name: types.find((t) => t.id === type)?.name ?? type, value, having }];
    });
  }, [holders, types]);
  const linked = useMemo(() => parts.some((b) => b.hardware.some((u) => u.row !== undefined)), [parts]);
  const menu = (): PopoverItem[] => [
    ...types.map((t) => {
      const had = rows.some((r) => r.type === t.id && r.having === holders.length);
      return {
        label: t.name, detail: had ? 'Already added' : undefined, disabled: had, title: had ? 'Already added' : undefined,
        run: () => { setSelectionHardware(ids, t.id, 1, 'missing'); },
      };
    }),
    ...picks.map((t) => ({
      label: t.name, detail: 'From your library',
      run: () => { setSelectionHardware(ids, t.id, 1, 'missing', t); },
    })),
    { label: 'New hardware type…', run: onNewHardwareType },
  ];
  return (
    <EditLock>
      <h3>Hardware</h3>
      {rows.map((r) => (
        <div className="row hardware-row" key={r.type}>
          <CountField label={r.name} value={r.value} max={HARDWARE_COUNT_MAX}
            invalid="Enter a whole number, 1 to 999" onCommit={(n) => { setSelectionHardware(ids, r.type, n); }} />
          <button aria-label={`Remove ${r.name} from the selected ${noun}`} onClick={() => setSelectionHardware(ids, r.type, null)}>Remove</button>
          {r.having < holders.length && <span className="field-note">on {r.having} of {holders.length} {noun}</span>}
        </div>
      ))}
      {linked && <p className="field-note">{HARDWARE_LINK_POINTER}</p>}
      <Popover className="add-hardware" label={<>+ Add hardware<span aria-hidden="true"> ▾</span></>} title="Add hardware" items={menu} />
    </EditLock>
  );
}
