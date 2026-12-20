import { useEffect, useRef, useState } from 'react';
import { isTextEntry } from '../textEntry';
import { useStore } from '../store/store';
import { buildCutList, flatDocument } from '../document/document';
import { boughtTotalLine, boughtWeightNote, buyingWeightNote } from '../document/cutlist';
import { hardwareWeight, stockWeight, stockWeights, weightByMaterial } from '../document/weight';
import { catalogOf } from '../document/materials';
import { isMetric } from '../units/length';
import { PartDiagram } from './PartDiagram';
import { DovetailBench } from './DovetailBench';
import { SheetLayout } from './SheetLayout';
import { DimensionField } from './DimensionField';
import { EditLock } from './EditLock';
import { hardwareTotals, hardwareUseText } from '../document/hardware';
import { buildPurchase, defaultBuying, defaultShop, glueStripPart, stockSizeText, type PieceSizes, type ShopSettings } from '../document/purchase';
import { browserPiecePlaceholder, browserPricePlaceholder, pieceSizeKey, piecePriceLabel, piecePriceOf, pricedSizes, projectPriceLabel, projectPriceOf, sameSize } from '../document/projectPrices';
import type { PieceSize } from '../document/types';
import { ProjectPriceField } from './ProjectPriceField';
import { SPLINES_HEADING } from '../document/splineText';
import { KEYS_HEADING } from '../document/keyText';
import { LOOSE_TENONS_HEADING } from '../document/looseTenonText';
import { WEDGES_HEADING } from '../document/wedgeText';
import { PEGS_HEADING } from '../document/pegText';
import { PLUGS_HEADING } from '../document/plugText';

const DEFAULT_SHOP = defaultShop();

/**
 * Which rows get drawn. LOCAL VIEW STATE, deliberately not in the store: it is
 * outside the document and outside the undo stack, the same reasoning that
 * made `shortcutsSuspended` a prop rather than store state. `buildCutList`
 * stays a pure function of the document — this chooses what to RENDER, never
 * what to compute. It is not persisted; a fresh open starts at 'joinery'.
 */
type DiagramMode = 'none' | 'joinery' | 'all';

/**
 * The cut list as a printable sheet.
 *
 * Derived from the store's document on every render — there is no cached copy,
 * so it cannot go stale — and it formats nothing itself: every string arrives
 * ready from `buildCutList`, which is what keeps display rounding in one place.
 *
 * Rendered as a direct child of `.app`, which the print stylesheet depends on:
 * it hides `.app > *` other than this overlay. Its sibling — everything else
 * in the app — is `inert` while this is mounted (see App.tsx), which is what
 * confines Tab to the sheet; the only thing this component owes that
 * arrangement is taking focus on mount, since focus is otherwise left on a
 * button that has just become unfocusable.
 */
export function CutList({ onClose, shop = DEFAULT_SHOP, onOpenPrices, onOpenLabels, suspended = false }: {
  onClose: () => void;
  /** The browser-level lumber and price settings (lumber yield and cost spec §2); App reads them. */
  shop?: ShopSettings;
  /** Opens the Materials & prices dialog above this sheet; the button is absent without it. */
  onOpenPrices?: () => void;
  /** Opens the Labels sheet in this sheet's place (part labels spec §4.1); the button is absent without it. */
  onOpenLabels?: () => void;
  /** True while a dialog is open above the sheet: Escape belongs to it, and the sheet is inert. */
  suspended?: boolean;
}) {
  const doc = useStore((s) => s.doc);
  const setKerf = useStore((s) => s.setKerf);
  const setGlueWidth = useStore((s) => s.setGlueWidth);
  const setGlueLength = useStore((s) => s.setGlueLength);
  const setProud = useStore((s) => s.setProud);
  const setProjectPrice = useStore((s) => s.setProjectPrice);
  // The flat document: placed parts named by their display paths (assemblies spec §6).
  const flat = flatDocument(doc);
  // The project weight line adds the hardware term, read off the STORED doc (fu 522; flat has no definitions).
  const list = buildCutList(flat, hardwareWeight(doc));
  // Each part's row number, so its layouts label small parts in the cut list's own series (plans balloons).
  const rowNumbers = new Map(list.groups.flatMap((g) => g.rows).flatMap((r) => [...r.boardIds, ...r.stripIds].map((id) => [id, r.number] as const)));
  // Hardware (spec §4): totals read the STORED doc (flat has no definitions); not part of the numbered series or the balloons.
  const hardware = hardwareTotals(doc);
  // The stock each material's lines buy (fu 995), filled by buildPurchase.
  const bought = new Map<string, number>();
  // fu 1136 (a): the stock sizes each by-the-piece material buys, and the unpriced ones its notes name, filled by buildPurchase
  // (the per-board price fields).
  const boughtSizes = new Map<string, PieceSizes>();
  const purchase = buildPurchase(flat, list, shop, hardware, bought, [], boughtSizes);
  const catalog = catalogOf(flat);
  // Each Buying entry's weight in the finished piece (fu 524): `weightOf` split by material (inv 63).
  const byMaterial = weightByMaterial(flat);
  // Buying's layouts also number each glue strip with its PART's row (glue-ups spec §5), as two parts of one row share one.
  const boardNumbers = new Map(rowNumbers);
  // A spline piece (splined miters spec §6) is labelled with its Splines row's number, the series' tail.
  for (const r of list.splines?.rows ?? []) for (const id of r.pieceIds) boardNumbers.set(id, r.number);
  // A key piece (keyed miters spec §6) likewise, with its Keys row's number.
  for (const r of list.keys?.rows ?? []) for (const id of r.pieceIds) boardNumbers.set(id, r.number);
  // A loose tenon piece (loose tenons spec §5) likewise, with its Loose tenons row's number.
  for (const r of list.looseTenons?.rows ?? []) for (const id of r.pieceIds) boardNumbers.set(id, r.number);
  // A wedge piece (fu 751, wedge pieces spec) likewise, with its Wedges row's number.
  for (const r of list.wedges?.rows ?? []) for (const id of r.pieceIds) boardNumbers.set(id, r.number);
  // A peg piece (fu 1057, drawbore pegs spec) likewise, with its Pegs row's number.
  for (const r of list.pegs?.rows ?? []) for (const id of r.pieceIds) boardNumbers.set(id, r.number);
  for (const e of purchase.entries) for (const l of e.layouts) for (const sheet of l.nesting.sheets) for (const p of sheet.parts) {
    // Walk the glue tags back to a numbered id: an end-grain part's panel strips carry two (`Board#glue:p1#glue:2`, fu 561).
    let n: number | undefined;
    for (let part = glueStripPart(p.boardId); part !== null && n === undefined; part = glueStripPart(part)) n = boardNumbers.get(part);
    if (n !== undefined) boardNumbers.set(p.boardId, n);
  }
  const sheet = useRef<HTMLDivElement>(null);
  const [diagrams, setDiagrams] = useState<DiagramMode>('joinery');
  /**
   * Whether sheet layouts are drawn. LOCAL VIEW STATE, same reasoning as
   * `diagrams` above. Separate from the Diagrams select on purpose: "all
   * parts / joinery only / none" is a statement about PER-PART drawings and
   * has no meaning for a sheet, so folding these in would make one control
   * answer two unrelated questions.
   */
  const [layouts, setLayouts] = useState(true);

  // `tabIndex={-1}` makes the sheet focusable without putting it in the tab
  // order, so focus starts inside the dialog and Tab proceeds to Print/Close
  // rather than nowhere.
  useEffect(() => {
    sheet.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Escape in a field is the field's own (it abandons the draft); it does not also close the sheet (R13, P7).
      if (e.key === 'Escape' && !suspended && !isTextEntry(e.target as HTMLElement)) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, suspended]);

  return (
    <div className="cutlist-overlay" role="dialog" aria-modal="true" aria-label="Cut list" inert={suspended}>
      <div className={`cutlist-sheet${isMetric(doc.units) ? ' sheet-metric' : ''}`} ref={sheet} tabIndex={-1}>
        <header className="cutlist-head">
          <div>
            <h2>Cut list — {doc.name}</h2>
            {isMetric(doc.units) && <p className="sheet-units-note">Dimensions in mm</p>}
            {/* Edge banding spec §4.1: the sheet's notes (empty when nothing is banded), in the header's note style. */}
            {list.notes.map((n, i) => <p className="sheet-units-note" key={`note${i}`}>{n}</p>)}
            {/* fu 514, fu 980: stale dovetails and box joints (each absent unless one no longer fits its partner). */}
            {list.dovetailMisfits && <p className="sheet-warning" role="status">{list.dovetailMisfits}</p>}
            {list.boxJointMisfits && <p className="sheet-warning" role="status">{list.boxJointMisfits}</p>}
            {/* fu 979: joints nothing meets (each absent unless a partner was moved away or deleted). */}
            {list.dovetailOrphans && <p className="sheet-warning" role="status">{list.dovetailOrphans}</p>}
            {list.boxJointOrphans && <p className="sheet-warning" role="status">{list.boxJointOrphans}</p>}
          </div>
          <div className="cutlist-actions">
            <label className="cutlist-diagram-mode">
              Diagrams
              <select
                className="input"
                value={diagrams}
                onChange={(e) => setDiagrams(e.target.value as DiagramMode)}
              >
                <option value="none">None</option>
                <option value="joinery">Joinery only</option>
                <option value="all">All parts</option>
              </select>
            </label>
            {/* Fu 98: the project's saw kerf, read by the sheet and board packers. Max 1/2" — no saw cuts wider, and the
                store refuses anything the loader would not keep (< 1"). */}
            {/* Inv 47: the one document-writing field on the sheet, locked while exploded like every other (code review R13, P3). */}
            <EditLock>
              <div className="cutlist-kerf">
                <DimensionField label="Saw kerf" units={doc.units} value={doc.stock.kerf} min={0} max={0.5}
                  onCommit={(v) => setKerf(v)} />
              </div>
              {/* Fu 557: the project's glue-up allowances, read by Buying's glue-ups (`gluePlan`). Max 1/2" and 6" (the store refuses
                  anything the loader would not keep: < 1", < 12"). Draft words (copy review fu 1013). */}
              <div className="cutlist-kerf cutlist-glue">
                <DimensionField label="Glue-up width allowance" units={doc.units} value={doc.stock.glueWidth} min={0} max={0.5}
                  onCommit={(v) => setGlueWidth(v)} />
              </div>
              <div className="cutlist-kerf cutlist-glue">
                <DimensionField label="Glue-up length allowance" units={doc.units} value={doc.stock.glueLength} min={0} max={6}
                  onCommit={(v) => setGlueLength(v)} />
              </div>
              {/* Fu 487/499: the project's proud allowance, read by every "what is cut" reader through `proud.ts` (inv 72). Max 1/8"
                  (the store refuses anything the loader would not keep: < 1/4"). 0 = off. Draft words. */}
              <div className="cutlist-kerf cutlist-proud">
                <DimensionField label="Proud allowance" units={doc.units} value={doc.stock.proud} min={0} max={0.125}
                  onCommit={(v) => setProud(v)} />
              </div>
            </EditLock>
            <label className="checkbox cutlist-layout-mode">
              <input
                type="checkbox"
                checked={layouts}
                onChange={(e) => setLayouts(e.target.checked)}
              />
              Layouts
            </label>
            {onOpenPrices && <button onClick={onOpenPrices}>Materials &amp; prices…</button>}
            {onOpenLabels && <button onClick={onOpenLabels}>Labels…</button>}
            <button onClick={() => window.print()}>Print</button>
            <button onClick={onClose} aria-label="Close cut list">✕</button>
          </div>
        </header>

        {list.groups.length === 0 ? (
          <p className="cutlist-empty">No parts yet.</p>
        ) : (
          list.groups.map((group) => (
            <section className="cutlist-group" key={`${group.material}|${group.label}`}>
              <h3>
                {group.label}
                {group.nesting && (
                  <span className="cutlist-layout-count"> · {group.nesting.label}</span>
                )}
              </h3>
              {group.nesting?.unplaceable.map((p) => (
                <p className="cutlist-unplaceable" key={p.boardId}>
                  {p.name} ({p.dims}) does not fit a {group.nesting!.sheet} sheet.
                </p>
              ))}
              <ul className="cutlist-rows">
                {group.rows.map((row) => (
                  <li className="cutlist-row" key={row.key}>
                    <span className="cutlist-num">{row.number}</span>
                    <span className="cutlist-qty">{row.qty} ×</span>
                    <span className="cutlist-dims">{row.dims}</span>
                    <span className="cutlist-names">
                      {row.nominal && <span className="cutlist-nominal">{row.nominal}</span>}
                      {row.nominal && ' '}
                      {row.names.join(', ')}
                    </span>
                    <span className="cutlist-stock">{row.stock}</span>
                    {row.setup.length > 0 && (
                      <ul className="cutlist-setup">
                        {/*
                          Keyed on row key + index, not on the line text: two
                          cuts can produce the same line. `addCut` derives its
                          defaults from the board alone, so clicking "Add cut"
                          twice gives two cuts identical but for `id` — which
                          both `cutSignature` and `setupLine` exclude — and the
                          line is the same string twice. Position is the only
                          thing that distinguishes them, and setup lines never
                          reorder within a row.
                        */}
                        {row.setup.map((line, i) => (
                          <li key={`${row.key}#${i}`}>{line}</li>
                        ))}
                      </ul>
                    )}
                    {(diagrams === 'all' || (diagrams === 'joinery' && row.setup.length > 0)) &&
                      row.diagrams.map((view) => (
                        <PartDiagram key={view.key} view={view} />
                      ))}
                    {/* The dovetail bench drawings (dovetails spec §5.2), after the diagrams under the same condition; a row
                        without a tails dovetail has no `benches` and renders exactly as before. */}
                    {(diagrams === 'all' || (diagrams === 'joinery' && row.setup.length > 0)) &&
                      row.benches?.map((bench) => <DovetailBench key={bench.key} bench={bench} />)}
                  </li>
                ))}
              </ul>
              <p className="cutlist-subtotal">
                <span className="cutlist-subtotal-label">{group.label}:</span>
                <span className="cutlist-stock">{group.stock}</span>
                <span className="cutlist-weight">{group.weight}</span>
              </p>
              {layouts && group.nesting && group.nesting.sheets.length > 0 && (
                <SheetLayout nesting={group.nesting} stock={group.sheet!} numbers={rowNumbers} />
              )}
            </section>
          ))
        )}

        {list.weight !== null && <p className="cutlist-weight-total">{list.weight}</p>}

        {hardware.length > 0 && (
          <section className="cutlist-hardware" aria-label="Hardware">
            <h3>Hardware</h3>
            <table>
              <tbody>
                {hardware.map((t) => (
                  <tr key={t.type.id}>
                    <td className="cutlist-hardware-name">{t.type.name}</td>
                    <td className="cutlist-hardware-total">{t.total}</td>
                    <td className="cutlist-hardware-uses">{hardwareUseText(t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* The Splines block (splined miters spec §6), after Hardware: absent with no spline joint, so a slot-free sheet renders
            exactly as before. Numbered in the cut list's series (its tail), never balloons. */}
        {list.splines && (
          <section className="cutlist-splines" aria-label={SPLINES_HEADING}>
            <h3>{SPLINES_HEADING}</h3>
            <table>
              <tbody>
                {list.splines.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="cutlist-num">{r.number}</td>
                    <td className="cutlist-splines-line">{r.line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* The Keys block (keyed miters spec §6), after Splines: absent with no key joint, so a key-free sheet renders exactly
            as before. Numbered in the cut list's series (its tail), never balloons. */}
        {list.keys && (
          <section className="cutlist-keys" aria-label={KEYS_HEADING}>
            <h3>{KEYS_HEADING}</h3>
            <table>
              <tbody>
                {list.keys.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="cutlist-num">{r.number}</td>
                    <td className="cutlist-keys-line">{r.line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* The Loose tenons block (loose tenons spec §5), after Keys: absent with no loose joint, so a loose-free sheet renders
            exactly as before. Numbered in the cut list's series (its tail), never balloons. */}
        {list.looseTenons && (
          <section className="cutlist-loose" aria-label={LOOSE_TENONS_HEADING}>
            <h3>{LOOSE_TENONS_HEADING}</h3>
            <table>
              <tbody>
                {list.looseTenons.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="cutlist-num">{r.number}</td>
                    <td className="cutlist-loose-line">{r.line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* The Wedges block (fu 751, wedge pieces spec), after Loose tenons: absent with no built wedged tenon, so a wedge-free
            sheet renders exactly as before. Numbered in the cut list's series (its tail), never balloons. */}
        {list.wedges && (
          <section className="cutlist-wedges" aria-label={WEDGES_HEADING}>
            <h3>{WEDGES_HEADING}</h3>
            <table>
              <tbody>
                {list.wedges.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="cutlist-num">{r.number}</td>
                    <td className="cutlist-wedges-line">{r.line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* The Pegs block (fu 1057, drawbore pegs spec), after Wedges: absent with no drawbored joint. Numbered in the cut list's
            series (its tail), never balloons. */}
        {list.pegs && (
          <section className="cutlist-pegs" aria-label={PEGS_HEADING}>
            <h3>{PEGS_HEADING}</h3>
            <table>
              <tbody>
                {list.pegs.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="cutlist-num">{r.number}</td>
                    <td className="cutlist-pegs-line">{r.line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* The Plugs block (fu 573, plugs spec), after Pegs: absent with no plugged counterbore. Numbered in the cut list's series
            (its tail), never balloons; not packed in Buying. */}
        {list.plugs && (
          <section className="cutlist-plugs" aria-label={PLUGS_HEADING}>
            <h3>{PLUGS_HEADING}</h3>
            <table>
              <tbody>
                {list.plugs.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="cutlist-num">{r.number}</td>
                    <td className="cutlist-plugs-line">{r.line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {(purchase.entries.length > 0 || purchase.banding || purchase.hardware) && (
          <section className="cutlist-buying" aria-label="Buying">
            <h3>Buying</h3>
            {purchase.entries.map((e) => (
              <div className="cutlist-buying-entry" key={e.material}>
                <h4>{e.label}</h4>
                {/* fu 265 (project prices spec D3): the project's own price for this material; inv 47's lock, as kerf. fu 1136 (a)
                    (piece prices spec P5): a material this browser buys by the piece shows a price per board for each size it buys,
                    each smaller unpriced size its notes say would hold its parts (fu 273), and each size the project prices, and its per-bd-ft field only while one is stored; one bought otherwise shows
                    its sized prices only while stored (so each can be seen and cleared). */}
                {(() => {
                  const nominal = catalog.get(e.material)?.nominal === true;
                  const buying = shop.materials[e.material] ?? defaultBuying(e.material, nominal);
                  const currency = shop.currency ?? 'USD';
                  const own = projectPriceOf(doc.prices, e.material);
                  const sizes: PieceSize[] = [];
                  for (const s of [...(buying.mode === 'piece' ? [...boughtSizes.get(e.material)?.bought ?? [], ...boughtSizes.get(e.material)?.unpriced ?? []] : []), ...pricedSizes(doc.prices, e.material)]) {
                    if (!sizes.some((x) => sameSize(x, s))) sizes.push(s);
                  }
                  return (
                    <EditLock>
                      {(buying.mode !== 'piece' || own !== undefined) && (
                        <ProjectPriceField label={projectPriceLabel(e.material, currency)} value={own}
                          placeholder={browserPricePlaceholder(e.material, buying)}
                          onCommit={(p) => setProjectPrice(e.material, p)} />
                      )}
                      {sizes.map((s) => (
                        <ProjectPriceField key={pieceSizeKey(s)} label={piecePriceLabel(stockSizeText(s, flat.units, nominal), currency)}
                          value={piecePriceOf(doc.prices, e.material, s)} placeholder={browserPiecePlaceholder(s, buying)}
                          onCommit={(p) => setProjectPrice(e.material, p, s)} />
                      ))}
                    </EditLock>
                  );
                })()}
                {e.lines.map((line, i) => <p className="cutlist-buying-line" key={`l${i}`}>{line}</p>)}
                {e.notes.map((note, i) => <p className="cutlist-buying-note" key={`n${i}`}>{note}</p>)}
                {byMaterial.has(e.material) && <p className="cutlist-buying-note cutlist-buying-weight">{buyingWeightNote(byMaterial.get(e.material)!, flat.units)}</p>}
                {(() => {
                  // fu 995: what the lines buy weighs; nothing when nothing is bought or the material has no density.
                  const v = bought.get(e.material) ?? 0;
                  const lb = v > 0 ? stockWeight(e.material, v, catalog) : null;
                  return lb !== null && <p className="cutlist-buying-note cutlist-buying-bought">{boughtWeightNote(lb, e.unplaceable, flat.units)}</p>;
                })()}
                {layouts && e.layouts.map((l) => <SheetLayout key={l.key} nesting={l.nesting} stock={l.stock} noun={l.title} numbers={boardNumbers} />)}
              </div>
            ))}
            {purchase.banding && (
              <div className="cutlist-buying-entry">
                <h4>Edge banding</h4>
                {purchase.banding.lines.map((line, i) => <p className="cutlist-buying-line" key={`t${i}`}>{line}</p>)}
              </div>
            )}
            {purchase.hardware && (
              <div className="cutlist-buying-entry">
                <h4>Hardware</h4>
                {purchase.hardware.lines.map((line, i) => <p className="cutlist-buying-line" key={`h${i}`}>{line}</p>)}
              </div>
            )}
            <p className="cutlist-buying-total">{purchase.totalLabel}</p>
            {/* fu 996: the load to haul; only when something is bought. */}
            {[...bought.values()].some((v) => v > 0) && (
              <p className="cutlist-buying-total cutlist-buying-weight-total">
                {boughtTotalLine(stockWeights(bought, catalog), purchase.entries.reduce((n, e) => n + e.unplaceable, 0), catalog, flat.units)}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
