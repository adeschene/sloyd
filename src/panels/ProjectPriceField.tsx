import { useEffect, useId, useRef, useState } from 'react';
import { keptPrice, priceText } from './priceDraft';
import { PROJECT_PRICE_REFUSED } from '../document/projectPrices';

/**
 * fu 265 (project prices spec D3): a Buying entry's project price. Empty = the browser's price (shown as the placeholder). Inv 5's
 * draft rules, as `AutoField`: commit on blur or Enter only when typed in; an untouched blur resyncs; Escape reverts. The text,
 * parse and keep rule are `priceDraft.ts`'s. A refused text marks the field and commits nothing.
 */
export function ProjectPriceField({ label, value, placeholder, onCommit }: {
  label: string; value: number | undefined; placeholder: string; onCommit: (price: number | null) => string | null;
}) {
  const id = useId();
  const shown = priceText(value ?? null);
  const [text, setText] = useState(shown);
  const [error, setError] = useState<string | null>(null);
  const dirty = useRef(false);
  const settled = useRef(false);
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) { setText(shown); dirty.current = false; setError(null); } }, [shown]);
  const commit = (): boolean => {
    const n = keptPrice(text, value);
    if (n === undefined) { setError(PROJECT_PRICE_REFUSED); return false; }
    const refusal = onCommit(n);
    if (refusal !== null) { setError(refusal); return false; }
    setError(null);
    dirty.current = false;
    setText(priceText(n));
    return true;
  };
  return (
    <div className="field cutlist-project-price">
      <label htmlFor={id}>{label}</label>
      <input id={id} className={error ? 'input invalid' : 'input'} value={text} placeholder={placeholder} inputMode="decimal"
        aria-invalid={error ? 'true' : 'false'} title={error ?? undefined}
        onFocus={() => { editing.current = true; }}
        onChange={(e) => { dirty.current = true; setText(e.target.value); }}
        onBlur={() => {
          editing.current = false;
          if (settled.current) { settled.current = false; return; }
          if (!dirty.current) { setText(shown); setError(null); return; }
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            if (dirty.current && !commit()) return;
            settled.current = true;
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            settled.current = true;
            dirty.current = false;
            setError(null);
            setText(shown);
            (e.target as HTMLInputElement).blur();
          }
        }} />
      {error && <span role="alert" className="field-error">{error}</span>}
    </div>
  );
}
