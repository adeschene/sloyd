import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { keptPrice, priceText } from './priceDraft';
import { MATERIALS, isSheetGood, type BandType, type Board, type CustomMaterial, type HardwareType, type MaterialKind } from '../document/types';
import { BISCUIT_TYPE_NOTE } from '../document/biscuitText';
import { DOMINO_TYPE_NOTE } from '../document/looseTenonText';
import { DOWEL_TYPE_NOTE } from '../document/dowelText';
import { CAM_TYPE_NOTE } from '../document/camJointText';
import { HARDWARE_PRESETS, isCountedType } from '../document/hardwareModel';
import { BUILT_IN_BAND, BUILT_IN_BAND_ID } from '../document/banding';
import {
  defaultBuying, mergeShop, STANDARD_SURFACING, DEFAULT_WASTE_FACTOR, WASTE_FACTOR_MAX, WASTE_FACTOR_MIN,
  type MaterialBuying, type ShopSettings, type StockBoard,
} from '../document/purchase';
import { IMPERIAL, formatLength, imperialAt, parseLength, type Units } from '../units/length';
import { currencySymbol, formatDensity } from '../units/quantity';
import {
  initialRows, newRow, planSave, rebaseRows, rowNotes, rowRefusal, setRowKind,
  // Not a React hook, whatever its name says: a pure row transform, called from a click handler.
  useLibraryVersion as libraryVersionOf,
  type DefDraft, type Row, type SavePlan,
} from './materialsDraft';
import { MaterialDefinition } from './MaterialDefinition';
import { EXPLODED_TITLE } from './ViewportControls';
import { Popover } from './Popover';
import { RoughSizes } from './RoughSizes';
import { CurrencyPicker } from './CurrencyPicker';
import { parseRoughDrafts, storedSurfacing, toRoughDrafts, type RoughDraft } from './roughSizesDraft';
import { bandFieldValid, newBandRow, planBandTypes, type BandRow } from './bandTypesDraft';
import {
  adoptableWood, bandRowNotes, bandWoodsToAdopt, initialBandRowsWithLibrary, libraryVersionOfBand, planBandLibrary, rebaseBandRowsWithLibrary, withAddedBandRow,
} from './bandLibraryDraft';
import {
  hardwareFieldValid, weighsAsHardware, newHardwareRow, planHardwareTypes, rebaseHardwareRows, type HardwareField, type HardwareRow,
} from './hardwareTypesDraft';
import { hardwareRowNotes, initialRowsWithLibrary, planHardwareLibrary, planJointHardware, libraryVersionOfHardware, withAddedHardwareRow } from './hardwareLibraryDraft';

interface Props {
  shop: ShopSettings;
  /** The stored prices could not be read and defaults are showing (lumber yield spec §2.2). */
  readFailed: boolean;
  /** Only the stored rough-sizes table could not be read: the standard is showing, and a Save replaces it (fu 1050 (b)). */
  surfacingReadFailed?: boolean;
  /** Only the stored currency was malformed: US dollars are showing, and a Save replaces it (fu 270). */
  currencyReadFailed?: boolean;
  /** This project's custom materials (doc.materials). */
  project: CustomMaterial[];
  library: CustomMaterial[];
  /** The library could not be read: library writes are off, and the dialog says so. */
  libraryReadFailed: boolean;
  /** Exploded (invariant 47): definitions are read-only; Save writes prices only. */
  locked: boolean;
  /** "New material…" from Properties: these parts take the new material on Save; `kind` starts the new row. */
  newFor: { ids: string[]; kind: MaterialKind } | null;
  /** "New solid edging…" from the Banding section: the Edge banding section opens with a new Solid row, its name focused. */
  newBand?: 'solid' | null;
  /** The project's band types (doc.bandTypes; edge banding spec §5.2). App always passes the three band props; the
   *  defaults serve only tests that do not look at the Edge banding section. */
  bandTypes?: BandType[];
  /** The project's world parts: a band type a part uses cannot be deleted, nor edited to ADD a fault to it. */
  parts?: Board[];
  /** The materials a solid band type may name (Amended (planning) P4): built-in solids and this project's custom solids. */
  solids?: string[];
  /** "New hardware type…" from Properties' Hardware section: the Hardware section opens with a new `Other` row, its name focused. */
  newHardware?: boolean;
  /** The project's hardware types (doc.hardwareTypes; hardware spec §5.2). App always passes both hardware props. */
  hardwareTypes?: HardwareType[];
  /** How many placed holders use a type, read off the STORED document: a type in use cannot be deleted. */
  hardwareUsedBy?: (id: string) => number;
  /** fu 668: how many of those use it through a hole-row link (`hardwareLinkedBy`): the delete refusal then says where links go. */
  hardwareLinkedBy?: (id: string) => number;
  /** The browser's hardware library (hardware library spec §2): its types the project lacks show as library rows. */
  hardwareLibrary?: HardwareType[];
  /** The hardware library could not be read: no library rows, notes or buttons, no library write, and the dialog says so. */
  hardwareLibraryReadFailed?: boolean;
  /** The browser's band library (band library spec §2): its types the project lacks show as library rows. */
  bandLibrary?: BandType[];
  /** The band library could not be read: no library rows, notes or buttons, no library write, and the dialog says so. */
  bandLibraryReadFailed?: boolean;
  /** The remembered joint-hardware prices (fu 1032): biscuit, Domino, dowel and cam types, kept apart from the library. */
  jointHardware?: HardwareType[];
  /** The remembered prices could not be read: no notes or buttons for marked rows, no write, and the dialog says so. */
  jointHardwareReadFailed?: boolean;
  /** The project's units: densities are shown and typed in lb/ft³ or kg/m³ (weight spec §5.3); sizes stay imperial (ruling P1). */
  units?: Units;
  /** Reads every browser store as it is NOW (fu 1033): Save plans against this, not against the props the dialog opened with.
   *  Default: the props themselves (tests that do not look at other tabs). */
  readFresh?: () => Promise<FreshStores>;
  /** Resolves null on success, else the message to show (the dialog then stays open). */
  onSave: (out: { shop: ShopSettings; plan: SavePlan }) => Promise<string | null>;
  onClose: () => void;
}

/** The browser stores as read at the moment of a Save (fu 1033). `joint` is the remembered joint hardware (Task 4). */
export interface FreshStores {
  shop: { settings: ShopSettings; readFailed: boolean };
  materials: { materials: CustomMaterial[]; readFailed: boolean };
  hardware: { types: HardwareType[]; readFailed: boolean };
  joint: { types: HardwareType[]; readFailed: boolean };
  bands: { types: BandType[]; readFailed: boolean };
}

const nominalIn = (rows: readonly Row[], id: string) => rows.find((r) => r.id === id)?.draft.nominal ?? false;

const BUILT_IN_SOLIDS = Object.keys(MATERIALS).filter((m) => !isSheetGood(m));
const NO_PARTS: Board[] = [];
const DEFAULT_BAND_TYPES: BandType[] = [BUILT_IN_BAND];
const NO_BANDS: BandType[] = [];
const NO_INVALID: ReadonlySet<string> = new Set();
const NO_HARDWARE: HardwareType[] = [];
const NOT_USED = () => 0;
const OTHER_PRESET = HARDWARE_PRESETS.find((p) => p.name === 'Other')!;

const LIBRARY_UNREADABLE_TITLE = 'Your saved materials could not be read';

/** Text drafts: a field may hold text that does not parse yet; Save stays off until every field does. */
/** `from` is the exact stored entry a draft's text was made from: an untouched field writes THAT back, never its 1/64"
 *  display or its re-parsed price (inv 5; code review R13, P5). Absent on a row the person added. */
type DraftSize = { id: string; thickness: string; width: string; length: string; price: string; from?: StockBoard };
type Draft =
  | { mode: 'board-foot'; price: string; waste: string; rough: boolean; priceFrom?: number | null }
  | { mode: 'piece'; stock: DraftSize[] }
  | { mode: 'sheet'; price: string; priceFrom?: number | null }
  | { mode: 'area'; price: string; priceFrom?: number | null };
// Ruling P1 (metric display): stock and sheet sizes in the Materials dialog stay imperial.
const lengthText = (v: number) => formatLength(v, imperialAt(64));

function toDraft(b: MaterialBuying): Draft {
  if (b.mode === 'board-foot') return { mode: 'board-foot', price: priceText(b.pricePerBoardFoot), waste: String(b.wasteFactor), rough: b.rough !== false, priceFrom: b.pricePerBoardFoot };
  if (b.mode === 'sheet') return { mode: 'sheet', price: priceText(b.pricePerSheet), priceFrom: b.pricePerSheet };
  if (b.mode === 'area') return { mode: 'area', price: priceText(b.pricePerSquareFoot), priceFrom: b.pricePerSquareFoot };
  return { mode: 'piece', stock: b.stock.map((s) => ({ id: s.id, thickness: lengthText(s.thickness), width: lengthText(s.width), length: lengthText(s.length), price: priceText(s.price), from: s })) };
}

function parseDim(t: string): number | undefined {
  // Ruling P1: typed as inches, as `lengthText` shows them, whatever the project's units.
  const v = parseLength(t, IMPERIAL);
  return v !== null && v > 0 ? v : undefined;
}
/** A size field's value: untouched keeps the stored size exactly (a metric or sub-1/64" size), else the typed text parsed. */
const keptDim = (t: string, stored: number | undefined) => (stored !== undefined && t === lengthText(stored) ? stored : parseDim(t));
const sizeField = (s: DraftSize, f: 'thickness' | 'width' | 'length') => keptDim(s[f], s.from?.[f]);
function parseWaste(t: string): number | undefined {
  const v = Number(t.trim());
  return t.trim() !== '' && Number.isFinite(v) && v >= WASTE_FACTOR_MIN && v <= WASTE_FACTOR_MAX ? v : undefined;
}

/** The parsed entry, or undefined when any field is refused. */
function fromDraft(d: Draft): MaterialBuying | undefined {
  if (d.mode === 'board-foot') {
    const price = keptPrice(d.price, d.priceFrom);
    const waste = parseWaste(d.waste);
    return price === undefined || waste === undefined ? undefined : { mode: 'board-foot', pricePerBoardFoot: price, wasteFactor: waste, ...(d.rough ? {} : { rough: false as const }) };
  }
  if (d.mode === 'sheet' || d.mode === 'area') {
    const price = keptPrice(d.price, d.priceFrom);
    return price === undefined ? undefined : d.mode === 'area' ? { mode: 'area', pricePerSquareFoot: price } : { mode: 'sheet', pricePerSheet: price };
  }
  const stock = d.stock.map((s) => ({ id: s.id, thickness: sizeField(s, 'thickness'), width: sizeField(s, 'width'), length: sizeField(s, 'length'), price: keptPrice(s.price, s.from?.price) }));
  if (stock.some((s) => s.thickness === undefined || s.width === undefined || s.length === undefined || s.price === undefined)) return undefined;
  return { mode: 'piece', stock: stock as { id: string; thickness: number; width: number; length: number; price: number | null }[] };
}

/**
 * Materials & prices (lumber yield and cost spec §2.3; custom materials spec §4.1). Prices are browser-level
 * settings; definitions are the project's copies and the browser's library. Save hands App ONE plan (the project
 * edit, one undo entry; the library; the prices), Cancel discards. The SettingsDialog modal pattern; its own Escape
 * listener closes it (it renders above the cut list, which ignores Escape while it is open).
 */
export function MaterialsDialog({
  shop, readFailed, surfacingReadFailed = false, currencyReadFailed = false, project, library, libraryReadFailed, locked, newFor, newBand = null, onSave, onClose,
  bandTypes = DEFAULT_BAND_TYPES, parts = NO_PARTS, solids = BUILT_IN_SOLIDS,
  newHardware = false, hardwareTypes = NO_HARDWARE, hardwareUsedBy = NOT_USED, hardwareLinkedBy = NOT_USED, hardwareLibrary = NO_HARDWARE, hardwareLibraryReadFailed = false, bandLibrary = NO_BANDS, bandLibraryReadFailed = false, jointHardware = NO_HARDWARE, jointHardwareReadFailed = false, units = IMPERIAL, readFresh,
}: Props) {
  const sheet = useRef<HTMLDivElement>(null);
  const newName = useRef<HTMLInputElement>(null);
  const newBandName = useRef<HTMLInputElement>(null);
  const newHardwareName = useRef<HTMLInputElement>(null);
  const builtIns = Object.keys(MATERIALS);
  const [rows, setRows] = useState<Row[]>(() => {
    const r = initialRows(project, library, units);
    return newFor ? [...r, newRow(newFor.kind, r, undefined, units)] : r;
  });
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries([...builtIns, ...rows.map((r) => r.id)].map((m) => [m, toDraft(shop.materials[m] ?? defaultBuying(m, nominalIn(rows, m)))])));
  // What each listed price SHOWED at open, parsed by the parser Save uses (so an untouched draft compares equal, inv 5):
  // a material whose parsed entry still equals it is unchanged and keeps whatever is stored now (fu 1033).
  const openBuying = useRef<Record<string, string | undefined> | null>(null);
  if (openBuying.current === null) openBuying.current = Object.fromEntries(Object.entries(drafts).map(([m, d]) => [m, JSON.stringify(fromDraft(d))]));
  // fu 1027: the shop's rough-sizes table, and what it would store as it opened (changed is judged against that, as materials are).
  const [roughDrafts, setRoughDrafts] = useState<RoughDraft[]>(() => toRoughDrafts(shop.surfacing ?? STANDARD_SURFACING));
  const roughSeq = useRef(0);
  const nextRoughId = () => `n${roughSeq.current++}`;
  const openRough = useRef<string | null>(null);
  // fu 270: the shop's currency, and what it opened with (a Save takes it only when changed, fu 1033's rule).
  const [currency, setCurrency] = useState(() => shop.currency ?? 'USD');
  const [openCurrency] = useState(() => shop.currency ?? 'USD');
  const symbol = currencySymbol(currency);
  if (openRough.current === null) openRough.current = JSON.stringify(storedSurfacing(shop.surfacing ?? STANDARD_SURFACING) ?? null);
  const [bandRows, setBandRows] = useState<BandRow[]>(() => {
    // A failed read lists no library rows (the library is left as it is). A remembered built-in (fu 1039) is never a library row:
    // every project has its id.
    const r = initialBandRowsWithLibrary(bandTypes, bandLibraryReadFailed ? NO_BANDS : bandLibrary);
    return newBand ? withAddedBandRow(r, newBandRow(newBand, r)) : r;
  });
  // Read off the KEPT state, never recorded inside the initializer: StrictMode runs initializers twice and keeps one result.
  const [newBandId] = useState<string | null>(() => (newBand ? bandRows.find((r) => r.source === 'new')!.id : null));
  const [hardwareRows, setHardwareRows] = useState<HardwareRow[]>(() => {
    // A failed read lists no library rows (the library is left as it is).
    const r = initialRowsWithLibrary(hardwareTypes, hardwareLibraryReadFailed ? NO_HARDWARE : hardwareLibrary, units, jointHardwareReadFailed ? NO_HARDWARE : jointHardware);
    return newHardware ? withAddedHardwareRow(r, newHardwareRow(OTHER_PRESET, r)) : r;
  });
  const [newHardwareId] = useState<string | null>(() => (newHardware ? hardwareRows.find((r) => r.source === 'new')!.id : null));
  // The read-failed props are LIVE (App re-reads a store when another tab writes it); these are the OPEN-time flags.
  // Save judges "what the user edited" and "what was writable" by them, so a store another tab makes unreadable
  // after the user's edit is reported as unwritten instead of silently dropped (final review I1).
  const [openLibraryFailed] = useState(libraryReadFailed);
  const [openHardwareFailed] = useState(hardwareLibraryReadFailed);
  const [openJointFailed] = useState(jointHardwareReadFailed);
  const [openBandFailed] = useState(bandLibraryReadFailed);
  // The last values of each store that were readable: what a plan is judged against once the live flag has flipped.
  const readable = useRef({ library, hardware: hardwareLibrary, joint: jointHardware, bands: bandLibrary });
  if (!libraryReadFailed) readable.current.library = library;
  if (!hardwareLibraryReadFailed) readable.current.hardware = hardwareLibrary;
  if (!jointHardwareReadFailed) readable.current.joint = jointHardware;
  if (!bandLibraryReadFailed) readable.current.bands = bandLibrary;
  // A store unreadable at open stays read-only for this dialog's life (its controls never come on if another tab
  // makes it readable); one that turns unreadable later is read-only from then on.
  const libFailed = openLibraryFailed || libraryReadFailed;
  const hwFailed = openHardwareFailed || hardwareLibraryReadFailed;
  const jointFailed = openJointFailed || jointHardwareReadFailed;
  const bandFailed = openBandFailed || bandLibraryReadFailed;
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // A Save that reported a failure leaves the dialog open over a CHANGED project (App applies the project edit
  // first): the rows are rebased on the props as they stand after it, in an effect, since the props may land a
  // render later than the resolved promise. Once the assigned material is stored, "New material…" is spent.
  const [rebasePending, setRebasePending] = useState(false);
  const [assignDone, setAssignDone] = useState(false);
  const savedAssign = useRef<string | null>(null);
  useEffect(() => {
    if (!rebasePending) return;
    setRows((all) => rebaseRows(all, project, library));
    setBandRows((all) => rebaseBandRowsWithLibrary(all, bandTypes, bandFailed ? NO_BANDS : bandLibrary));
    setHardwareRows((all) => rebaseHardwareRows(all, hardwareTypes, hwFailed ? NO_HARDWARE : hardwareLibrary, jointFailed ? NO_HARDWARE : jointHardware));
    if (savedAssign.current !== null && project.some((m) => m.id === savedAssign.current)) setAssignDone(true);
    setRebasePending(false);
  }, [rebasePending, project, library, bandTypes, bandLibrary, bandFailed, hardwareTypes, hardwareLibrary, hwFailed, jointHardware, jointFailed]);
  const nextId = useRef(0);
  // Built-ins are false here (pine is handled inside defaultBuying); a row follows its draft's switch.
  const nominalOf = (id: string) => nominalIn(rows, id);
  // The draft a material had in each mode it has been switched AWAY from, so switching back restores it
  // instead of starting blank (final review: a round trip used to drop pine's sizes and oak's price).
  const stash = useRef<Record<string, Partial<Record<Draft['mode'], Draft>>>>({});
  const switchMode = (m: string, mode: 'board-foot' | 'piece') => {
    const d = drafts[m]!;
    stash.current[m] = { ...stash.current[m], [d.mode]: d };
    const stored = shop.materials[m];
    const next = stash.current[m]?.[mode]
      ?? (stored && stored.mode === mode ? toDraft(stored)
        : mode === 'piece'
          ? (defaultBuying(m, nominalOf(m)).mode === 'piece' ? toDraft(defaultBuying(m, nominalOf(m))) : { mode: 'piece', stock: [] })
          : { mode: 'board-foot', price: '', waste: String(DEFAULT_WASTE_FACTOR), rough: true });
    set(m, next);
  };

  // "New material…" and "New solid edging…" open on the new row's name; otherwise the sheet takes focus, as before.
  useEffect(() => {
    const target = newFor ? newName.current : newBand ? newBandName.current : newHardware ? newHardwareName.current : sheet.current;
    target?.focus();
    if (target === newBandName.current || target === newHardwareName.current) target?.scrollIntoView?.({ block: 'center' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const liveRows = rows.filter((r) => !r.deleted);
  const keys = [...builtIns, ...liveRows.map((r) => r.id)];
  const parsed = Object.fromEntries(keys.map((m) => [m, fromDraft(drafts[m]!)]));
  const rough = parseRoughDrafts(roughDrafts);
  const roughInvalid = 'invalid' in rough ? rough.invalid : NO_INVALID;
  const roughRefused = 'refused' in rough ? rough.refused : null;
  // fu 1050 (c): the table's refusal shows in its own section, on the fields it names, never in the shared element below.
  const roughMarked = 'refused' in rough ? rough.fields : roughInvalid;
  const valid = keys.every((m) => parsed[m] !== undefined) && !('invalid' in rough);
  const result = planSave({ rows, library, libraryWritable: !libFailed, assignIds: newFor && !assignDone ? newFor.ids : null, locked });
  const refusals = new Map(liveRows.map((r) => [r.id, rowRefusal(r, rows)]));
  const rowRefused = [...refusals.values()].some((why) => why !== null);
  // fu 1041: the custom woods this Save brings in from the material library for an edging that names one (Use library version);
  // ONE rule (`adoptableWood`) for this list and for the button's gate. An unreadable material library offers none.
  const adoptRows = libFailed ? rows.filter((r) => r.source !== 'library') : rows;
  const adoptedWoods = locked ? [] : bandWoodsToAdopt(bandRows, adoptRows);
  const adoptedKey = adoptedWoods.map((m) => m.id).join(' ');
  // The library entries' woods "Use library version" may take: the project's solids, or one `adoptableWood` brings in.
  const versionSolids = [...solids, ...bandLibrary.flatMap((t) => (t.kind === 'solid' && adoptableWood(t.material, adoptRows) ? [t.material] : []))];
  // Band types are project state: off while exploded (invariant 47), so a locked Save plans none.
  const bandCtx = useMemo(() => ({ parts, solids: new Set([...solids, ...(adoptedKey ? adoptedKey.split(' ') : [])]) }), [parts, solids, adoptedKey]);
  const bandPlan = locked ? null : planBandTypes(bandRows, bandTypes, bandCtx);
  const bandRefused = bandPlan !== null && 'refused' in bandPlan ? bandPlan.refused : null;
  // The band library's half of the Save (null while exploded or unreadable); its refusal keeps Save off like the others.
  const bandLibraryPlan = locked || bandFailed ? null : planBandLibrary(bandRows, bandLibrary, bandTypes, { solids });
  const bandLibraryRefused = bandLibraryPlan !== null && 'refused' in bandLibraryPlan ? bandLibraryPlan.refused : null;
  // Hardware types are project state too: off while exploded. The usage counts come from the STORED document.
  const hardwareCtx = useMemo(() => ({ usedBy: hardwareUsedBy, linkedBy: hardwareLinkedBy, units }), [hardwareUsedBy, hardwareLinkedBy, units]);
  const hardwarePlan = locked ? null : planHardwareTypes(hardwareRows, hardwareTypes, hardwareCtx);
  const hardwareRefused = hardwarePlan !== null && 'refused' in hardwarePlan ? hardwarePlan.refused : null;
  // The hardware library's half of the Save (null while exploded or unreadable); its refusal keeps Save off like the others.
  const hardwareLibraryPlan = locked || hwFailed ? null : planHardwareLibrary(hardwareRows, hardwareLibrary, hardwareTypes, { units });
  const hardwareLibraryRefused = hardwareLibraryPlan !== null && 'refused' in hardwareLibraryPlan ? hardwareLibraryPlan.refused : null;
  // The remembered joint prices' half (fu 1032), the same shape.
  const jointPlan = locked || jointFailed ? null : planJointHardware(hardwareRows, jointHardware, hardwareTypes, { units });
  const jointRefused = jointPlan !== null && 'refused' in jointPlan ? jointPlan.refused : null;
  const refused = 'refused' in result || roughRefused !== null || bandRefused !== null || bandLibraryRefused !== null || hardwareRefused !== null || hardwareLibraryRefused !== null || jointRefused !== null;
  // The materials' row refusals show on their rows, the rough sizes' in their section; the rest (a library clash, a band type's, a
  // hardware type's) in the one element below.
  const shownRefusal = 'refused' in result && !rowRefused ? result.refused : (bandRefused ?? bandLibraryRefused ?? hardwareRefused ?? hardwareLibraryRefused ?? jointRefused);
  const set = (m: string, d: Draft) => setDrafts((all) => ({ ...all, [m]: d }));
  const setSize = (m: string, i: number, field: keyof DraftSize, value: string) => {
    const d = drafts[m] as Extract<Draft, { mode: 'piece' }>;
    set(m, { ...d, stock: d.stock.map((s, j) => (j === i ? { ...s, [field]: value } : s)) });
  };
  const freshId = (d: Extract<Draft, { mode: 'piece' }>) => {
    let id = '';
    while (!id || d.stock.some((s) => s.id === id)) id = `new${nextId.current++}`;
    return id;
  };

  const replaceRow = (id: string, next: Row) => setRows((all) => all.map((r) => (r.id === id ? next : r)));
  const editRow = (r: Row, patch: Partial<DefDraft>) => {
    replaceRow(r.id, { ...r, draft: { ...r.draft, ...patch } });
    // A NEW row's prices follow its nominal switch (they start from the switched defaults, as a kind change does);
    // a stored row's prices are the user's and are never touched by it.
    if (patch.nominal !== undefined && patch.nominal !== r.draft.nominal && r.source === 'new') {
      set(r.id, toDraft(defaultBuying(r.id, patch.nominal)));
      delete stash.current[r.id];
    }
  };
  const addMaterial = () => {
    const r = newRow('solid', rows, undefined, units);
    setRows([...rows, r]);
    set(r.id, toDraft(defaultBuying(r.id, r.draft.nominal)));
  };
  // An unsaved new row (not the one "New material…" assigns) can be taken back out: the row and its price draft
  // go entirely — nothing was stored, so there is nothing to mark deleted.
  const removeNewRow = (r: Row) => {
    setRows((all) => all.filter((x) => x.id !== r.id));
    setDrafts((all) => {
      const { [r.id]: _gone, ...rest } = all;
      return rest;
    });
    delete stash.current[r.id];
  };
  // A new row's kind change re-mints its id; its price draft MOVES to the new id, started from the new kind's
  // defaults (the old draft's mode no longer fits the kind).
  const changeKind = (r: Row, kind: MaterialKind) => {
    const next = setRowKind(r, kind, rows);
    if (next === r) return;
    replaceRow(r.id, next);
    setDrafts((all) => {
      const { [r.id]: _old, ...rest } = all;
      return { ...rest, [next.id]: toDraft(defaultBuying(next.id, next.draft.nominal)) };
    });
    delete stash.current[r.id];
  };

  const save = async () => {
    if (!valid || 'refused' in result || (bandPlan !== null && 'refused' in bandPlan) || bandLibraryRefused !== null || hardwareRefused !== null || hardwareLibraryRefused !== null || jointRefused !== null) return;
    setSaving(true);
    setError(null);
    // fu 1033: plan against what is stored NOW. Every refusal happens before onSave, so a refused Save changes nothing.
    const fresh = await (readFresh ?? (async (): Promise<FreshStores> => ({
      shop: { settings: shop, readFailed },
      materials: { materials: library, readFailed: libraryReadFailed },
      hardware: { types: hardwareLibrary, readFailed: hardwareLibraryReadFailed },
      joint: { types: jointHardware, readFailed: jointHardwareReadFailed },
      bands: { types: bandLibrary, readFailed: bandLibraryReadFailed },
    })))();
    const freshResult = planSave({ rows, library: fresh.materials.materials, libraryWritable: !openLibraryFailed && !fresh.materials.readFailed, assignIds: newFor && !assignDone ? newFor.ids : null, locked });
    const freshHardware: ReturnType<typeof planHardwareLibrary> = locked || openHardwareFailed || fresh.hardware.readFailed ? null
      : planHardwareLibrary(hardwareRows, fresh.hardware.types, hardwareTypes, { units });
    const freshJoint: ReturnType<typeof planJointHardware> = locked || openJointFailed || fresh.joint.readFailed ? null
      : planJointHardware(hardwareRows, fresh.joint.types, hardwareTypes, { units });
    const freshBands: ReturnType<typeof planBandLibrary> = locked || openBandFailed || fresh.bands.readFailed ? null
      : planBandLibrary(bandRows, fresh.bands.types, bandTypes, { solids });
    const storeRefusal = freshHardware !== null && 'refused' in freshHardware ? freshHardware.refused
      : freshJoint !== null && 'refused' in freshJoint ? freshJoint.refused
        : freshBands !== null && 'refused' in freshBands ? freshBands.refused : null;
    if ('refused' in freshResult || storeRefusal !== null) {
      setError('refused' in freshResult ? freshResult.refused : storeRefusal);
      setSaving(false);
      return;
    }
    const listed = new Set(keys);
    // Stored entries for ids this dialog does not list ride through; the parsed entries of every listed id are this Save's own.
    const saved: ShopSettings = {
      layout: 1,
      materials: { ...Object.fromEntries(Object.entries(shop.materials).filter(([k]) => !listed.has(k))), ...(parsed as Record<string, MaterialBuying>) },
      ...(shop.extra ? { extra: shop.extra } : {}),
    };
    // fu 1027: the standard table is stored as nothing; the table is "changed" when what it would store differs from at open.
    const roughStored = 'rows' in rough ? storedSurfacing(rough.rows) : undefined;
    if (roughStored) saved.surfacing = roughStored;
    const surfacingChanged = JSON.stringify(roughStored ?? null) !== openRough.current;
    if (currency !== 'USD') saved.currency = currency;
    const currencyChanged = currency !== openCurrency;
    // Changed = parsed differs from what it showed at open, or it has no open-time entry (a row added since, or any new row).
    const changed = new Set(keys.filter((m) => {
      const was = openBuying.current![m];
      return was === undefined || was !== JSON.stringify(parsed[m]) || rows.find((r) => r.id === m)?.source === 'new';
    }));
    // Plans against the OPEN-time snapshot (a live flag that flipped nulls the render-time plans): did the user edit this store?
    const openResult = planSave({ rows, library: readable.current.library, libraryWritable: !openLibraryFailed, assignIds: newFor && !assignDone ? newFor.ids : null, locked });
    const openHardware = locked || openHardwareFailed ? null : planHardwareLibrary(hardwareRows, readable.current.hardware, hardwareTypes, { units });
    const openJoint = locked || openJointFailed ? null : planJointHardware(hardwareRows, readable.current.joint, hardwareTypes, { units });
    const openBands = locked || openBandFailed ? null : planBandLibrary(bandRows, readable.current.bands, bandTypes, { solids });
    const bandUnwritten = fresh.bands.readFailed && openBands !== null;
    const unwritten = {
      library: fresh.materials.readFailed && !openLibraryFailed && ('refused' in openResult || openResult.library !== null),
      hardwareLibrary: fresh.hardware.readFailed && openHardware !== null,
      jointHardware: fresh.joint.readFailed && openJoint !== null,
    };
    const message = await onSave({
      shop: mergeShop(fresh.shop.settings, saved, changed, surfacingChanged, currencyChanged),
      // fu 1041: a wood an edging brings in joins the project's material upserts, in the ONE project edit.
      plan: { ...freshResult, project: [...freshResult.project, ...adoptedWoods.filter((m) => !freshResult.project.some((p) => p.id === m.id))], bandTypes: bandPlan, hardwareTypes: hardwarePlan !== null && 'refused' in hardwarePlan ? null : hardwarePlan,
        hardwareLibrary: freshHardware !== null && 'refused' in freshHardware ? null : freshHardware,
        // An edit planned against the open-time lists whose store cannot be read now is not written, and must be reported (spec 1.1).
        jointHardware: freshJoint !== null && 'refused' in freshJoint ? null : freshJoint,
        bandLibrary: freshBands !== null && 'refused' in freshBands ? null : freshBands,
        // `bandLibrary` joins `unwritten` only when set, so the other stores' reports read as before.
        ...(unwritten.library || unwritten.hardwareLibrary || unwritten.jointHardware || bandUnwritten
          ? { unwritten: { ...unwritten, ...(bandUnwritten ? { bandLibrary: true } : {}) } } : {}) },
    });
    setSaving(false);
    if (message === null) onClose();
    else {
      setError(message);
      savedAssign.current = result.assign?.material ?? null;
      setRebasePending(true);
    }
  };

  const bad = (ok: boolean) => (ok ? undefined : true);
  const prices = (m: string, label: string) => {
    const d = drafts[m]!;
    return (
      <>
        {!isSheetGood(m) && (
          <label>
            Bought
            <select className="input" aria-label={`${label}: bought`} value={d.mode}
              onChange={(e) => switchMode(m, e.target.value === 'piece' ? 'piece' : 'board-foot')}>
              <option value="board-foot">By the board foot</option>
              <option value="piece">By the piece</option>
            </select>
          </label>
        )}
        {d.mode === 'board-foot' && (
          <>
            <label>Price per bd ft ({symbol})
              <input className="input" aria-label={`${label}: price per board foot`} value={d.price}
                aria-invalid={bad(keptPrice(d.price, d.priceFrom) !== undefined)} onChange={(e) => set(m, { ...d, price: e.target.value })} />
            </label>
            <label>Waste factor
              <input className="input" aria-label={`${label}: waste factor`} value={d.waste}
                aria-invalid={bad(parseWaste(d.waste) !== undefined)} onChange={(e) => set(m, { ...d, waste: e.target.value })} />
            </label>
            <label>
              <input type="checkbox" aria-label={`${label}: rough lumber`} checked={d.rough}
                onChange={(e) => set(m, { ...d, rough: e.target.checked })} />
              {' '}Rough lumber (4/4, 5/4, 8/4…)
            </label>
          </>
        )}
        {(d.mode === 'sheet' || d.mode === 'area') && (
          <label>Price per {d.mode === 'sheet' ? 'sheet' : 'sq ft'} ({symbol})
            <input className="input" aria-label={`${label}: price per ${d.mode === 'sheet' ? 'sheet' : 'square foot'}`} value={d.price}
              aria-invalid={bad(keptPrice(d.price, d.priceFrom) !== undefined)} onChange={(e) => set(m, { ...d, price: e.target.value })} />
          </label>
        )}
        {d.mode === 'piece' && (
          <ul className="lumber-sizes">
            {d.stock.map((s, i) => (
              <li key={s.id}>
                {(['thickness', 'width', 'length'] as const).map((f) => (
                  <input key={f} className="input" aria-label={`${label} size ${i + 1}: ${f}`} value={s[f]}
                    aria-invalid={bad(sizeField(s, f) !== undefined)} onChange={(e) => setSize(m, i, f, e.target.value)} />
                ))}
                <input className="input" aria-label={`${label} size ${i + 1}: price`} value={s.price}
                  aria-invalid={bad(keptPrice(s.price, s.from?.price) !== undefined)} onChange={(e) => setSize(m, i, 'price', e.target.value)} />
                <button aria-label={`Remove ${label} size ${i + 1}`}
                  onClick={() => set(m, { ...d, stock: d.stock.filter((_, j) => j !== i) })}>✕</button>
              </li>
            ))}
            <li>
              <button onClick={() => set(m, { ...d, stock: [...d.stock, { id: freshId(d), thickness: '3/4', width: '', length: '96', price: '' }] })}>
                Add {label.toLowerCase()} size
              </button>
            </li>
          </ul>
        )}
        <button className="lumber-reset" onClick={() => set(m, toDraft(defaultBuying(m, nominalOf(m))))}>Reset {label.toLowerCase()} to defaults</button>
      </>
    );
  };

  // Definition controls: every one is off while exploded (invariant 47). A control whose only effect is on the
  // library is also off while the library is unreadable — planSave would silently drop it.
  const lockTitle = locked ? EXPLODED_TITLE : undefined;
  const libraryOff = locked || libFailed;
  const libraryTitle = locked ? EXPLODED_TITLE : libFailed ? LIBRARY_UNREADABLE_TITLE : undefined;
  const newForId = newFor ? rows.find((r) => r.source === 'new')?.id : undefined;
  // The row a Save will assign (planSave's `assigned`: the first new row, while New material… is unspent).
  const assignRowId = newFor && !assignDone ? newForId : undefined;

  // The Edge banding section (edge banding spec §5.2). One fieldset: disabled while exploded (invariant 47), which
  // disables every control inside it, the add menu's trigger included.
  // A library row's custom wood the project lacks reads by the MATERIAL library's label, never its raw id.
  const solidLabel = (id: string) => MATERIALS[id]?.label ?? project.find((m) => m.id === id)?.label ?? library.find((m) => m.id === id)?.label ?? id;
  const editBand = (r: BandRow, key: string, value: string) =>
    setBandRows((all) => all.map((x) => (x.id === r.id ? { ...x, draft: { ...x.draft, [key]: value } } : x)));
  const bandInput = (r: BandRow, name: string, key: string, text: string) => (
    <label>{text}
      <input className="input" aria-label={`${name}: ${text.toLowerCase()}`} value={r.draft[key] ?? ''}
        aria-invalid={bad(bandFieldValid(r, key))} onChange={(e) => editBand(r, key, e.target.value)} />
    </label>
  );
  const setBandRow = (id: string, f: (r: BandRow) => BandRow) => setBandRows((all) => all.map((x) => (x.id === id ? f(x) : x)));
  const bandSection = (
    <fieldset className="lumber-material band-types" disabled={locked} title={lockTitle}>
      <legend>Edge banding</legend>
      {bandFailed && <p className="field-error" role="status">Your band library could not be read, so it is left as it is.</p>}
      {bandRows.map((r, i) => {
        const name = r.original?.name ?? r.draft.name ?? '';
        const libraryRow = r.source === 'library';
        // A library row's Material select also keeps its entry's own wood (band library spec §2).
        const own = libraryRow && r.original?.kind === 'solid' ? [r.original.material] : [];
        const options = [...new Set([...solids, ...own, r.draft.material ?? ''])];
        // No library note while the band library is unreadable; the wood note needs a readable MATERIAL library.
        const notes = bandFailed ? null : bandRowNotes(r, bandRows, bandLibrary, libFailed ? null : library, versionSolids);
        const incoming = !r.deleted && !libraryRow && r.kind === 'solid' ? adoptedWoods.find((m) => m.id === r.draft.material) : undefined;
        return (
          <Fragment key={r.id}>
          {libraryRow && bandRows[i - 1]?.source !== 'library' && <h4 className="material-note">Your library</h4>}
          <div className={`band-type${r.deleted ? ' is-deleted' : ''}`}>
            <label>Name
              <input className="input band-name" aria-label={`${name}: name`} value={r.draft.name ?? ''} disabled={r.deleted}
                ref={r.id === newBandId ? newBandName : undefined}
                aria-invalid={bad((r.draft.name ?? '').trim() !== '')} onChange={(e) => editBand(r, 'name', e.target.value)} />
            </label>
            <span className="band-kind">{r.kind === 'tape' ? 'Tape' : 'Solid'}</span>
            {!r.deleted && (
              <>
                {bandInput(r, name, 'thickness', 'Thickness')}
                {bandInput(r, name, 'lengthAllowance', 'Length allowance')}
                {r.kind === 'tape' ? (
                  <>
                    {bandInput(r, name, 'tapeWidth', 'Tape width')}
                    {bandInput(r, name, 'price', 'Price per foot')}
                  </>
                ) : (
                  <>
                    <label>Material
                      <select className="input" aria-label={`${name}: material`} value={r.draft.material ?? ''}
                        onChange={(e) => editBand(r, 'material', e.target.value)}>
                        {options.map((m) => <option key={m} value={m}>{solidLabel(m)}</option>)}
                      </select>
                    </label>
                    {bandInput(r, name, 'widthAllowance', 'Width allowance')}
                  </>
                )}
              </>
            )}
            {notes && !r.deleted && notes.notInLibrary && (
              <span className="material-note">Not in your library{' '}
                <button aria-pressed={r.addToLibrary} onClick={() => setBandRow(r.id, (x) => ({ ...x, addToLibrary: !x.addToLibrary }))}>Add to library</button>
              </span>
            )}
            {notes && !r.deleted && notes.differs && (
              notes.libraryVersionUsable ? (
                <span className="material-note">Differs from your library{' '}
                  <button onClick={() => setBandRow(r.id, (x) => libraryVersionOfBand(x, bandLibrary))}>Use library version</button>
                </span>
              ) : (
                <span className="material-note">Differs from your library — its wood is not in this project</span>
              )
            )}
            {incoming && <span className="material-note">{incoming.label} comes into this project on Save.</span>}
            {notes && !r.deleted && notes.libraryClash && (
              <span className="material-note">Your library has another band type called "{(r.draft.name ?? '').trim()}"</span>
            )}
            {notes && !r.deleted && notes.sameNameAsProject && <span className="material-note">Same name as a project band type</span>}
            {notes && !r.deleted && notes.woodMissing && (
              <span className="material-note">Its wood is not in your material library, so other projects cannot use this edging.</span>
            )}
            {r.id !== BUILT_IN_BAND_ID && (r.original === null ? (
              <button aria-label={`Remove ${name}`} onClick={() => setBandRows((all) => all.filter((x) => x.id !== r.id))}>✕</button>
            ) : r.deleted ? (
              <span className="material-note">Deleted on Save{' '}
                <button onClick={() => setBandRow(r.id, (x) => ({ ...x, deleted: false }))}>Undo delete</button>
              </span>
            ) : (
              // A library row's delete removes the ENTRY on Save; projects keep their copies, so no usage refusal.
              <button aria-label={libraryRow ? `Delete ${name} from your library` : `Delete ${name}`}
                onClick={() => setBandRow(r.id, (x) => ({ ...x, deleted: true }))}>✕</button>
            ))}
          </div>
          </Fragment>
        );
      })}
      <Popover label="+ Add band type ▾" items={[
        { label: 'Tape', run: () => setBandRows((all) => withAddedBandRow(all, newBandRow('tape', all))) },
        { label: 'Solid', run: () => setBandRows((all) => withAddedBandRow(all, newBandRow('solid', all))) },
      ]} />
    </fieldset>
  );

  // The Hardware section (hardware spec §5.2), the band section's shape: one fieldset, disabled while exploded.
  const editHardware = (r: HardwareRow, key: HardwareField, value: string) =>
    setHardwareRows((all) => all.map((x) => (x.id === r.id ? { ...x, draft: { ...x.draft, [key]: value } } : x)));
  const hardwareInput = (r: HardwareRow, name: string, key: HardwareField, text: string, ref?: React.Ref<HTMLInputElement>) => (
    <label>{text}
      <input className="input" aria-label={`${name}: ${text.toLowerCase()}`} value={r.draft[key]} ref={ref}
        aria-invalid={bad(hardwareFieldValid(r, key, units))} onChange={(e) => editHardware(r, key, e.target.value)} />
    </label>
  );
  const hardwareSection = (
    <fieldset className="lumber-material band-types" disabled={locked} title={lockTitle}>
      <legend>Hardware</legend>
      {hwFailed && <p className="field-error" role="status">Your hardware library could not be read, so it is left as it is.</p>}
      {jointFailed && <p className="field-error" role="status">Your remembered joint hardware prices could not be read, so they are left as they are.</p>}
      {hardwareRows.map((r, i) => {
        const name = r.original?.name ?? (r.draft.name || 'New hardware type');
        const counted = r.original != null && isCountedType(r.original);
        const notes = hardwareRowNotes(r, hardwareRows, hwFailed ? NO_HARDWARE : hardwareLibrary, units, jointFailed ? NO_HARDWARE : jointHardware);
        const libraryRow = r.source === 'library';
        // A remembered joint price is looked up by its marker: its name is text, never an input; a marked project row's notes follow the joint store's readability.
        const remembered = libraryRow && counted;
        const notesOff = counted ? jointFailed : hwFailed;
        return (
          <Fragment key={r.id}>
          {libraryRow && hardwareRows[i - 1]?.source !== 'library' && <h4 className="material-note">Your library</h4>}
          <div className={`band-type${r.deleted ? ' is-deleted' : ''}`}>
            {remembered ? <span className="band-name">{r.draft.name}</span> : (
              <label>Name
                <input className="input band-name" aria-label={`${name}: name`} value={r.draft.name} disabled={r.deleted}
                  ref={r.id === newHardwareId ? newHardwareName : undefined}
                  aria-invalid={bad(hardwareFieldValid(r, 'name'))} onChange={(e) => editHardware(r, 'name', e.target.value)} />
              </label>
            )}
            {!r.deleted && (
              <>
                {hardwareInput(r, name, 'packSize', 'Pack size')}
                {hardwareInput(r, name, 'pricePerPack', 'Price per pack')}
                {/* Fu 522: per piece, in the project's units (`massEachText`); none for a Domino- or dowel-marked type (its wood is
                    already weighed). Draft words (copy review fu 1013). */}
                {weighsAsHardware(r) && hardwareInput(r, name, 'weight', 'Weight each')}
              </>
            )}
            {r.original?.biscuit !== undefined && !r.deleted && <span className="material-note">{BISCUIT_TYPE_NOTE}</span>}
            {r.original?.domino !== undefined && !r.deleted && <span className="material-note">{DOMINO_TYPE_NOTE}</span>}
            {r.original?.dowel !== undefined && !r.deleted && <span className="material-note">{DOWEL_TYPE_NOTE}</span>}
            {r.original?.cam === true && !r.deleted && <span className="material-note">{CAM_TYPE_NOTE}</span>}
            {!notesOff && !r.deleted && notes.notInLibrary && (
              <span className="material-note">Not in your library{' '}
                <button aria-pressed={r.addToLibrary} onClick={() => setHardwareRows((all) => all.map((x) => (x.id === r.id ? { ...x, addToLibrary: !x.addToLibrary } : x)))}>Add to library</button>
              </span>
            )}
            {!notesOff && !r.deleted && notes.differs && (
              <span className="material-note">Differs from your library{' '}
                <button onClick={() => setHardwareRows((all) => all.map((x) => (x.id === r.id ? libraryVersionOfHardware(x, hardwareLibrary, units, jointHardware) : x)))}>Use library version</button>
              </span>
            )}
            {!hwFailed && !r.deleted && notes.libraryClash && (
              <span className="material-note">Your library has another hardware type called "{r.draft.name.trim()}"</span>
            )}
            {!r.deleted && notes.sameNameAsProject && <span className="material-note">Same name as a project hardware type</span>}
            {r.original === null ? (
              <button aria-label={`Remove ${name}`} onClick={() => setHardwareRows((all) => all.filter((x) => x.id !== r.id))}>✕</button>
            ) : r.deleted ? (
              <span className="material-note">Deleted on Save{' '}
                <button onClick={() => setHardwareRows((all) => all.map((x) => (x.id === r.id ? { ...x, deleted: false } : x)))}>Undo delete</button>
              </span>
            ) : (
              <button aria-label={libraryRow ? `Delete ${name} from your library` : `Delete ${name}`}
                onClick={() => setHardwareRows((all) => all.map((x) => (x.id === r.id ? { ...x, deleted: true } : x)))}>{libraryRow ? 'Delete' : '✕'}</button>
            )}
          </div>
          </Fragment>
        );
      })}
      <Popover label="+ Add hardware type ▾"
        items={HARDWARE_PRESETS.map((p) => ({ label: p.name, run: () => setHardwareRows((all) => withAddedHardwareRow(all, newHardwareRow(p, all))) }))} />
    </fieldset>
  );

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Materials and prices">
      <div className="modal-sheet lumber-sheet" ref={sheet} tabIndex={-1}>
        <h2>Materials &amp; prices</h2>
        <p className="modal-note">Leave a price empty if you don't know it.</p>
        <CurrencyPicker value={currency} readFailed={currencyReadFailed} onChange={setCurrency} />
        {readFailed && <p className="field-error" role="status">Saved prices could not be read; showing defaults. Saving will replace them.</p>}
        {libFailed && <p className="field-error" role="status">Your saved materials could not be read; the library will not be changed.</p>}
        {builtIns.map((m) => (
          <fieldset className="lumber-material" key={m}>
            <legend>{MATERIALS[m]!.label}</legend>
            {/* Weight spec §5.3: a built-in's density is fixed, shown read-only. */}
            <p className="material-density" aria-label={`${MATERIALS[m]!.label}: density`}>Density {formatDensity(MATERIALS[m]!.density, units)}</p>
            {prices(m, MATERIALS[m]!.label)}
          </fieldset>
        ))}
        {rows.map((r) => {
          const name = r.original?.label ?? 'New material';
          const notes = rowNotes(r, rows, library);
          const why = refusals.get(r.id) ?? null;
          // A library-only row edits only the library.
          const defOff = r.deleted || (r.source === 'library' ? libraryOff : locked);
          const defTitle = r.source === 'library' ? libraryTitle : lockTitle;
          return (
            <fieldset className={`lumber-material custom-material${r.deleted ? ' is-deleted' : ''}`} key={r.id}>
              <legend>{name}</legend>
              <MaterialDefinition row={r} name={name} disabled={defOff} disabledTitle={defTitle}
                onChange={(patch) => editRow(r, patch)}
                onKind={r.source === 'new' ? (k) => changeKind(r, k) : undefined}
                nameRef={r.id === newForId ? newName : undefined} />
              {notes.differs && (
                <p className="material-note">Differs from your library{' '}
                  <button disabled={locked} title={lockTitle} onClick={() => replaceRow(r.id, libraryVersionOf(r, library))}>Use library version</button>
                </p>
              )}
              {notes.notInLibrary && (
                <p className="material-note">Only in this project{' '}
                  <button aria-pressed={r.addToLibrary} disabled={libraryOff} title={libraryTitle}
                    onClick={() => replaceRow(r.id, { ...r, addToLibrary: !r.addToLibrary })}>Add to library</button>
                </p>
              )}
              {r.source === 'project' && notes.libraryLabelClash && (
                <p className="material-note">Your library has another material with this name — rename one to add it to the library</p>
              )}
              {notes.sameNameAsProject && (
                <p className="material-note">Same name as a project material — rename it to use it here</p>
              )}
              {r.source === 'library' && (r.deleted ? (
                <p className="material-note">Deleted from your library on Save{' '}
                  <button disabled={libraryOff} title={libraryTitle} onClick={() => replaceRow(r.id, { ...r, deleted: false })}>Undo delete</button>
                </p>
              ) : (
                <button className="material-delete" aria-label={`Delete ${name} from your library`} disabled={libraryOff} title={libraryTitle}
                  onClick={() => replaceRow(r.id, { ...r, deleted: true })}>
                  {/* ActionBar's trash glyph. */}
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v5M9.2 6.5v5" />
                  </svg>
                </button>
              ))}
              {r.source === 'new' && r.id !== assignRowId && (
                <button className="material-delete" aria-label={`Remove ${r.draft.label.trim() || 'New material'}`}
                  disabled={locked} title={lockTitle} onClick={() => removeNewRow(r)}>✕</button>
              )}
              {why && <p className="field-error" role="status">{why}</p>}
              {!r.deleted && (
                <fieldset className="lumber-prices">
                  <legend>Prices</legend>
                  {prices(r.id, name)}
                </fieldset>
              )}
            </fieldset>
          );
        })}
        <button disabled={libraryOff} title={libraryTitle} onClick={addMaterial}>Add material</button>
        <RoughSizes drafts={roughDrafts} invalid={roughMarked} refused={roughRefused} readFailed={surfacingReadFailed}
          onChange={setRoughDrafts} nextId={nextRoughId}
          onReset={() => setRoughDrafts(toRoughDrafts(STANDARD_SURFACING).map((d) => ({ ...d, id: nextRoughId() })))} />
        {bandSection}
        {hardwareSection}
        {!valid && <p className="field-error" role="status">Fix the highlighted fields: prices are numbers (or empty), sizes are positive lengths, waste factor is {WASTE_FACTOR_MIN}–{WASTE_FACTOR_MAX}.</p>}
        {shownRefusal !== null && <p className="field-error" role="status">{shownRefusal}</p>}
        {error && <p className="field-error" role="status">{error}</p>}
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={!valid || refused || saving} onClick={() => void save()}>Save</button>
        </div>
        <p className="modal-note">Your materials, hardware types, band types and prices are stored in this browser; each project also keeps a copy of the materials, hardware types and band types it uses. Undo reverts the project's copies, not your libraries or material prices.</p>
      </div>
    </div>
  );
}
