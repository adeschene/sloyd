import { useEffect, useMemo, useRef, useState } from 'react';
import { isTextEntry } from '../textEntry';
import { useStore } from '../store/store';
import { buildCutList, flatDocument } from '../document/document';
import {
  CUSTOM_MIN_SIZE, CUSTOM_STOCK_ID, CUSTOM_STOCK_NAME, LABEL_STOCKS, cellBox, customFault, customFontPt, customStock, defaultStock, labelsOf, pagesOf,
  geometryOf, hardwareLabelsOf, isHardwareLabel, stockCells, toCustom, type CustomGeometry, type HardwareLabel, type LabelStock,
  type PartLabel, type SheetLabel,
} from '../document/labels';
import { CountField } from './CountField';
import { DimensionField } from './DimensionField';
import { storage } from '../storage';
import { buildPurchase, defaultShop, type GlueUp, type ShopSettings } from '../document/purchase';

/** The shop before the App passes its stored one (as `CutList`'s default). */
const DEFAULT_SHOP = defaultShop();
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The Labels sheet (part labels spec §4): one sticker per piece the cut list asks for, and per piece of each glue-up Buying makes
 * (fu 563, with the App's `shop`), laid onto a chosen sticker sheet at true size. Built exactly like PlansSheet — a direct child of `.app` wearing `cutlist-overlay`, so the print rule applies —
 * and it formats nothing itself: every string is `labels.ts`'. The stock and the start are local view state (spec §4.3); the
 * stock CHOSEN is remembered across openings (fu 529, `storage.getLabelStock`): the sheet opens on the units' default and adopts
 * the remembered one when the read resolves, unless the user chose a stock first. Only the user's choice writes (a load is not a
 * save); an id this build does not know keeps the default.
 */
export function LabelsSheet({ onClose, shop = DEFAULT_SHOP }: { onClose: () => void; shop?: ShopSettings }) {
  const doc = useStore((s) => s.doc);
  // Hardware labels (fu 531) follow the parts' when asked for; view state, never stored, off on each opening.
  const [withHardware, setWithHardware] = useState(false);
  const labels = useMemo((): SheetLabel[] => {
    const flat = flatDocument(doc);
    const list = buildCutList(flat);
    // Glue-up pieces (fu 563) from the same Buying the Cut List shows, with the App's shop (stock list and prices, fu 558).
    const glueUps: GlueUp[] = [];
    buildPurchase(flat, list, shop, [], new Map(), glueUps);
    const parts = labelsOf(flat, list, glueUps);
    return withHardware ? [...parts, ...hardwareLabelsOf(doc)] : parts;
  }, [doc, shop, withHardware]);
  const hasHardware = useMemo(() => hardwareLabelsOf(doc).length > 0, [doc]);
  const [stock, setStock] = useState<LabelStock>(() => defaultStock(doc.units));
  const [startAt, setStartAt] = useState(1);
  // The user chose a stock in this opening: a late read of the remembered one must not undo it.
  const chosen = useRef(false);
  // The typed stock (fu 528), as stored: what Custom starts from when chosen; null until read or when none is stored.
  const [custom, setCustom] = useState<CustomGeometry | null>(null);
  const [pageRefused, setPageRefused] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([storage.getLabelStock(), storage.getCustomLabelStock()]).then(([id, typed]) => {
      if (!live) return;
      // A stored typed stock that no longer fits is ignored (the ONE decider, `customFault`), never drawn off the page.
      const sound = typed && customFault(typed, doc.units) === null ? typed : null;
      setCustom(sound);
      const known = id === CUSTOM_STOCK_ID ? (sound ? customStock(sound) : undefined) : LABEL_STOCKS.find((x) => x.id === id);
      if (chosen.current || !known) return;
      setStock(known);
      setStartAt((n) => (n > stockCells(known) ? 1 : n));
    });
    return () => { live = false; };
    // The units are read once, for a stored stock's sentence-free fit test (no sentence is shown from it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Apply a typed stock: refused (its sentence returned) when it does not fit; else shown, stored, and the start kept on the sheet.
  const applyCustom = (typed: CustomGeometry): string | void => {
    const g = geometryOf(typed);
    const fault = customFault(g, doc.units);
    if (fault) return fault;
    setCustom(g);
    setStock(customStock(g));
    void storage.setCustomLabelStock(g);
    if (startAt > stockCells(customStock(g))) setStartAt(1);
  };
  const pages = pagesOf(labels, stock, startAt);
  const cells = stockCells(stock);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => { sheet.current?.focus(); }, []);
  useEffect(() => {
    // Escape in a field is the field's own (it abandons the draft); it does not also close the sheet (R13, P7's twin).
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !isTextEntry(e.target as HTMLElement)) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const u = stock.unit;
  return (
    <div className="cutlist-overlay labels-overlay" role="dialog" aria-modal="true" aria-label="Labels">
      <div className={`cutlist-sheet labels-sheet labels-${stock.id}`} ref={sheet} tabIndex={-1}>
        <header className="cutlist-head labels-head">
          <div>
            <h2>Labels — {doc.name}</h2>
            <p className="sheet-units-note">{plural(labels.length, 'label', 'labels')} on {plural(pages.length, 'sheet', 'sheets')}</p>
            <p className="sheet-units-note">Print at 100% scale with margins set to None or Default; the page sets its own margins.</p>
          </div>
          <div className="cutlist-actions">
            <label className="labels-stock">
              Stock
              <select className="input" aria-label="Stock" value={stock.id}
                onChange={(e) => {
                  // Custom starts from the stored typed stock, or else from the stock showing (fu 528).
                  const next = e.target.value === CUSTOM_STOCK_ID
                    ? customStock(custom ?? toCustom(stock))
                    : LABEL_STOCKS.find((s) => s.id === e.target.value)!;
                  chosen.current = true;
                  setPageRefused(null);
                  if (next.id === CUSTOM_STOCK_ID && !custom) { setCustom(toCustom(stock)); void storage.setCustomLabelStock(toCustom(stock)); }
                  setStock(next);
                  void storage.setLabelStock(next.id);
                  // A start past the new sheet's cells starts the sheet again (a stock change, not a typed value).
                  if (startAt > stockCells(next)) setStartAt(1);
                }}>
                {LABEL_STOCKS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                <option value={CUSTOM_STOCK_ID}>{CUSTOM_STOCK_NAME}</option>
              </select>
            </label>
            {hasHardware && (
              <label className="labels-hardware">
                <input type="checkbox" checked={withHardware} onChange={(e) => setWithHardware(e.target.checked)} />
                Hardware labels
              </label>
            )}
            <div className="labels-start">
              <CountField key={stock.id} label="Start at" value={startAt} max={Number.MAX_SAFE_INTEGER}
                invalid={`Enter a label number from 1 to ${cells}`}
                onCommit={(n) => (n > cells ? `Enter a label number from 1 to ${cells}` : setStartAt(n))} />
            </div>
            <button onClick={() => window.print()}>Print</button>
            <button onClick={onClose} aria-label="Close labels">✕</button>
          </div>
        </header>
        {stock.id === CUSTOM_STOCK_ID && (
          <CustomFields g={stock} units={doc.units} pageRefused={pageRefused}
            onPage={(page) => setPageRefused(applyCustom({ ...stock, page }) ?? null)}
            onField={(patch) => { setPageRefused(null); return applyCustom({ ...stock, ...patch }); }} />
        )}
        {pages.map((page, p) => (
          <div className={`labels-page labels-page-${stock.page}`} key={p}>
            {page.map((label, i) => {
              const box = cellBox(stock, i);
              const style = {
                left: `${box.left}${u}`, top: `${box.top}${u}`, width: `${box.width}${u}`, height: `${box.height}${u}`,
                // A typed stock has no stock class: its type size follows its height (fu 528).
                ...(stock.id === CUSTOM_STOCK_ID ? { fontSize: `${customFontPt(stock.height)}pt` } : {}),
              };
              const kind = label ? '' : p === 0 && i < startAt - 1 ? ' labels-skip' : ' labels-empty';
              return (
                <div className={`labels-cell${kind}`} style={style} key={i}>
                  {label && (isHardwareLabel(label) ? <HardwareBody label={label} /> : <LabelBody label={label} />)}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The typed stock's fields (fu 528): each a length in the project's units (stored in inches) or a count; an edit that leaves the
 *  sheet faulted is refused in the field, with `customFault`'s sentence (inv 5). */
function CustomFields({ g, units, pageRefused, onPage, onField }: {
  g: LabelStock; units: Parameters<typeof customFault>[1]; pageRefused: string | null;
  onPage: (page: 'letter' | 'a4') => void; onField: (patch: Partial<CustomGeometry>) => string | void;
}) {
  const len = (label: string, key: 'width' | 'height' | 'top' | 'left' | 'colPitch' | 'rowPitch', margin = false) => (
    <DimensionField label={label} value={g[key]} units={units} min={margin ? 0 : CUSTOM_MIN_SIZE} onCommit={(v) => onField({ [key]: v })} />
  );
  return (
    <fieldset className="labels-custom-fields">
      <label className="labels-stock">
        Page
        <select className="input" aria-label="Page" value={g.page} onChange={(e) => onPage(e.target.value as 'letter' | 'a4')}>
          <option value="letter">Letter</option>
          <option value="a4">A4</option>
        </select>
      </label>
      <CountField label="Columns" value={g.cols} max={1000} invalid="Enter a whole number of columns" onCommit={(n) => onField({ cols: n })} />
      <CountField label="Rows" value={g.rows} max={1000} invalid="Enter a whole number of rows" onCommit={(n) => onField({ rows: n })} />
      {len('Label width', 'width')}
      {len('Label height', 'height')}
      {len('Top margin', 'top', true)}
      {len('Left margin', 'left', true)}
      {len('Across pitch', 'colPitch')}
      {len('Down pitch', 'rowPitch')}
      {pageRefused && <p className="field-error" role="status">{pageRefused}</p>}
    </fieldset>
  );
}

function LabelBody({ label }: { label: PartLabel }) {
  return (
    <>
      <div className="labels-top">
        <span className="labels-num">{label.number}</span>
        <span className="labels-name">{label.name}</span>
      </div>
      <div className="labels-size">{label.size}</div>
      {label.finished && <div className="labels-size labels-finished">{label.finished}</div>}
      {/* The grain is its own non-shrinking span: a long material name truncates, the grain never does (final review). */}
      <div className="labels-material">
        <span className="labels-matname">{label.material}</span>
        {label.grain && <><span className="labels-sep"> · </span><span className="labels-grain">{label.grain}</span></>}
      </div>
      <div className="labels-foot">
        <span className="labels-project">{label.project}</span>
        {label.copy && <span className="labels-copy">{label.copy}</span>}
      </div>
    </>
  );
}

/** A hardware type's sticker (fu 531): the name, the total, where it goes, the project. */
function HardwareBody({ label }: { label: HardwareLabel }) {
  return (
    <>
      <div className="labels-top"><span className="labels-name">{label.name}</span></div>
      <div className="labels-size">{label.total}</div>
      <div className="labels-uses">{label.uses}</div>
      <div className="labels-foot"><span className="labels-project">{label.project}</span></div>
    </>
  );
}
