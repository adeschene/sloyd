import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store/store';
import { isMetric } from '../units/length';
import { flatDocument, worldParts } from '../document/tree';
import { plansWeightLine } from '../document/cutlist';
import { hardwareWeight } from '../document/weight';
import { pieceKeyed, planAssemblies } from '../document/plans';
import { planRelations } from '../document/mortiseJoints';
import { planSlotJoints } from '../document/slotJointKeys';
import { planFingerSets } from '../document/fingerCornerKeys';
import { hardwareKeys, hardwareTotals, hardwareUseText } from '../document/hardware';
import { isAnyLine } from '../document/types';
import { EXPLODE_SPREAD, type ExplodeMode } from '../document/explode';
import { detachedNote, placedDimLines } from '../document/placedDims';
import { jointInserts } from '../document/insertCaps';
import { ExplodedFigure, PlanTrio, SectionBlock, trioScale } from './PlanFigure';
import type { ViewCapture } from './captureViews';

/** The sheet's own explode amount (spec §5.2): local view state, separate from the viewport's. */
const SHEET_EXPLODE = 0.6;

const mirroredNote = (n: number) => (n === 0 ? '' : n === 1 ? ' (one copy mirrored)' : ` (${n} copies mirrored)`);

/**
 * The plans sheet (spec §5). Built exactly like CutList: a direct child of `.app` with the shell
 * inert behind it, so the `.app > *:not(.cutlist-overlay)` print rule and its focus handling apply
 * unchanged — which is why it wears the `cutlist-overlay`/`cutlist-sheet` classes. Derived from the
 * store's document on every render; it formats nothing itself.
 */
export function PlansSheet({ onClose, captureViews }: {
  onClose: () => void;
  /** Views out (fu 541, spec C3): App's capture loop; absent, the Saved views box stays disabled. */
  captureViews?: () => Promise<ViewCapture[]>;
}) {
  const doc = useStore((s) => s.doc);
  // The viewport's cut (section views spec §2.1): view state, read as the sheet renders; never saved.
  const section = useStore((s) => s.section);
  const exploded = useStore((s) => s.explode > 0);
  const parts = worldParts(doc);
  // Only an empty sheet reads this (a drawn sheet counts detached dimensions in its figure).
  const emptyDetached = parts.length === 0 && doc.dimensions.length > 0 ? placedDimLines(parts, doc.dimensions, doc.units).detached : 0;
  const hardware = hardwareTotals(doc); // memoised per document object by hardwareTotals itself, as CutList reads it
  // fu 667: the keys the exploded view balloons (one derivation, memoised per document); no Key column when none is keyed.
  const keys = hardwareKeys(doc);
  const assemblies = useMemo(() => planAssemblies(doc), [doc]);
  // The piece's weight (fu 524), as the cut list prints it; memoised, as the slider re-renders the sheet (fu 263).
  const weight = useMemo(() => plansWeightLine(flatDocument(doc), hardwareWeight(doc)), [doc]);
  // Stable across the slider's ticks, so PlanTrio's memo holds (fu 263).
  const pieceRelations = useMemo(() => planRelations(doc, null), [doc]);
  const assemblyRelations = useMemo(() => new Map(assemblies.map((a) => [a.definition, planRelations(doc, doc.definitions.find((d) => d.id === a.definition)!)] as const)), [doc, assemblies]);
  const pieceSlotJoints = useMemo(() => planSlotJoints(doc, null), [doc]);
  const pieceFingerSets = useMemo(() => planFingerSets(doc, null), [doc]);
  const assemblyFingerSets = useMemo(() => new Map(assemblies.map((a) => [a.definition, planFingerSets(doc, doc.definitions.find((d) => d.id === a.definition)!)] as const)), [doc, assemblies]);
  const assemblySlotJoints = useMemo(() => new Map(assemblies.map((a) => [a.definition, planSlotJoints(doc, doc.definitions.find((d) => d.id === a.definition)!)] as const)), [doc, assemblies]);
  const pieceKeys = useMemo(() => pieceKeyed(doc, assemblies), [doc, assemblies]);
  const [showLines, setShowLines] = useState(false);
  const allLines = useMemo(() => doc.guides.filter(isAnyLine), [doc.guides]);
  const pieceLines = showLines && allLines.length > 0 ? allLines : undefined;
  // The section keeps the piece trio's scale, placed rows included; memoised, as the slider re-renders the sheet (fu 263).
  const pieceScale = useMemo(() => trioScale(parts, doc.bandTypes, doc.dimensions, doc.units, pieceFingerSets), [parts, doc.bandTypes, doc.dimensions, doc.units, pieceFingerSets]);
  const [amount, setAmount] = useState(SHEET_EXPLODE);
  // fu 257 (explode along joints spec E7): the sheet's own mode, starting from the viewport's, as the amount is its own.
  const [mode, setMode] = useState<ExplodeMode>(() => useStore.getState().explodeMode);
  // The figure follows the slider at low priority (fu 263): an isometric of a furniture piece takes 100 ms and more to
  // draw, so the thumb moves at once and the figure catches up with the latest value, skipping the ones in between.
  const drawnAmount = useDeferredValue(amount);
  const sheet = useRef<HTMLDivElement>(null);
  // Saved views (fu 541, spec C3): off by default; checked, the loop runs ONCE and its pictures are a snapshot (an edit does
  // not re-capture). `token` drops a result that lands after an uncheck; every object URL is revoked on uncheck and unmount.
  const viewCount = doc.views.length;
  const [viewShots, setViewShots] = useState<{ name: string; url: string }[] | 'pending' | null>(null);
  const shotsToken = useRef(0);
  const revokeShots = (v: typeof viewShots) => { if (Array.isArray(v)) v.forEach((x) => URL.revokeObjectURL(x.url)); };
  const shotsRef = useRef(viewShots);
  useEffect(() => { shotsRef.current = viewShots; }, [viewShots]);
  useEffect(() => () => { shotsToken.current += 1; revokeShots(shotsRef.current); }, []);
  const toggleViews = (on: boolean) => {
    const token = ++shotsToken.current;
    revokeShots(viewShots);
    if (!on || !captureViews) { setViewShots(null); return; }
    setViewShots('pending');
    void captureViews().then(
      (shots) => {
        if (token !== shotsToken.current) return;
        setViewShots(shots.map((c) => ({ name: c.name, url: URL.createObjectURL(c.png) })));
      },
      () => { if (token === shotsToken.current) setViewShots([]); },
    );
  };

  useEffect(() => { sheet.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="cutlist-overlay plans-overlay" role="dialog" aria-modal="true" aria-label="Plans">
      <div className={`cutlist-sheet plans-sheet${isMetric(doc.units) ? ' sheet-metric' : ''}`} ref={sheet} tabIndex={-1}>
        <header className="cutlist-head">
          <div>
            <h2>Plans — {doc.name}</h2>
            {isMetric(doc.units) && <p className="sheet-units-note">Dimensions in mm</p>}
          </div>
          <div className="cutlist-actions">
            <label className="plans-explode">
              Explode
              <input type="range" min={0} max={1} step={0.05} value={amount}
                onChange={(e) => setAmount(Number(e.target.value))} />
            </label>
            <label className="plans-along">
              <input type="checkbox" checked={mode === 'joints'} onChange={(e) => setMode(e.target.checked ? 'joints' : 'centre')} />
              Along joints
            </label>
            <label className="plans-lines">
              <input type="checkbox" checked={showLines && allLines.length > 0} disabled={allLines.length === 0}
                onChange={(e) => setShowLines(e.target.checked)} />
              Construction lines
            </label>
            <label className="plans-views">
              <input type="checkbox" checked={viewShots !== null} disabled={viewCount === 0 || !captureViews}
                onChange={(e) => toggleViews(e.target.checked)} />
              Saved views
            </label>
            <button onClick={() => window.print()}>Print</button>
            <button onClick={onClose} aria-label="Close plans">✕</button>
          </div>
        </header>

        {parts.length === 0 ? (
          <>
            <p className="cutlist-empty">Nothing to draw yet.</p>
            {/* No figure to carry the note: a placed dimension whose part is gone is still SAID (inv 65; code review R9). */}
            {emptyDetached > 0 && <p className="plans-notes">{detachedNote(emptyDetached)}</p>}
          </>
        ) : (
          <>
            <section className="plans-section">
              <h3>Exploded view</h3>
              <ExplodedFigure doc={doc} amount={drawnAmount * EXPLODE_SPREAD} mode={mode} />
            </section>
            {viewShots !== null && (
              <section className="plans-section plans-saved-views">
                <h3>Saved views</h3>
                {viewShots === 'pending' ? <p className="plans-notes">Taking the pictures…</p>
                  : viewShots.length === 0 ? <p className="plans-notes">No pictures were taken.</p>
                  : viewShots.map((v) => (
                    <figure className="plans-view-shot" key={v.url}>
                      <img src={v.url} alt={v.name} />
                      <figcaption>{v.name}</figcaption>
                    </figure>
                  ))}
              </section>
            )}
            <section className="plans-section">
              <h3>{doc.name}</h3>
              <PlanTrio parts={parts} units={doc.units} label={doc.name} keyed={pieceKeys} section={section} bandTypes={doc.bandTypes} lines={pieceLines} placed={doc.dimensions} relationOf={pieceRelations} slotJointOf={pieceSlotJoints} fingerSetOf={pieceFingerSets} />
            </section>
            {section && <SectionBlock parts={parts} section={section} units={doc.units} scale={pieceScale} exploded={exploded} bandTypes={doc.bandTypes} inserts={jointInserts(doc)} />}
            {assemblies.map((a) => (
              <section className="plans-section" key={a.definition}>
                <h3>{a.title}{a.copies > 1 ? ` × ${a.copies}` : ''}{mirroredNote(a.mirroredCopies)}</h3>
                <PlanTrio parts={a.parts} units={doc.units} label={a.title} keyed={a.keyed} bandTypes={doc.bandTypes} relationOf={assemblyRelations.get(a.definition)} slotJointOf={assemblySlotJoints.get(a.definition)} fingerSetOf={assemblyFingerSets.get(a.definition)} />
              </section>
            ))}
            {hardware.length > 0 && (
              <section className="plans-section plans-hardware" aria-label="Hardware">
                <h3>Hardware</h3>
                <table>
                  <thead>
                    <tr>{keys.size > 0 && <th>Key</th>}<th>Hardware</th><th>Count</th><th>Used by</th></tr>
                  </thead>
                  <tbody>
                    {hardware.map((t) => (
                      <tr key={t.type.id}>
                        {keys.size > 0 && <td className="plans-hardware-key">{keys.get(t.type.id) ?? ''}</td>}
                        <td className="plans-hardware-name">{t.type.name}</td>
                        <td className="plans-hardware-total">{t.total}</td>
                        <td className="plans-hardware-uses">{hardwareUseText(t)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            <p className="cutlist-weight-total plans-weight">{weight}</p>
          </>
        )}
      </div>
    </div>
  );
}
