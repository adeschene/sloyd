import { useEffect, useMemo, useRef } from 'react';
import { useStore } from '../store/store';
import { HARDWARE_COUNT_MAX } from '../document/hardwareModel';
import { HARDWARE_LINK_POINTER, holderEach, holderHardware, holderPlacements, linkLineText } from '../document/hardware';
import type { HardwareTarget } from '../document/hardware';
import type { HardwareUse } from '../document/types';
import { holeLine } from '../document/holeText';
import { worldParts } from '../document/tree';
import { CountField } from './CountField';
import { EditLock } from './EditLock';
import { Popover } from './Popover';
import type { PopoverItem } from './Popover';

const NONE: readonly HardwareUse[] = [];

/** The Hardware section (hardware spec §5.1): while the holder has none, only `+ Add hardware ▾`; once it has any, a row
 *  per entry (the type's name, a count 1..999, Remove) then the same menu. Every write is `setHardware` (one undo entry,
 *  on the Shape / Definition as the store decides). Selectors return stored arrays and numbers only (inv 43). Wraps itself
 *  in `EditLock` (inv 47), so the empty-state use needs no caller wrapper. */
export function Hardware({ target, heading, onNewHardwareType }: { target: HardwareTarget; heading: string; onNewHardwareType: () => void }) {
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
