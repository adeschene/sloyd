import { roughName } from '../document/purchase';
import { IMPERIAL, parseLength } from '../units/length';
import type { RoughDraft } from './roughSizesDraft';

/** A damaged stored table's notice (fu 1050 (b)); the prices' own notice stays the dialog's. */
const SURFACING_READ_FAILED = 'Your saved rough sizes could not be read; showing the standard sizes. Saving will replace them.';

/**
 * Lumber & prices' Rough sizes section (fu 1027): the shop's ONE table of rough thicknesses, read by every material bought rough.
 * Each row is what is bought and what it planes to, typed in inches (ruling P1), with its name (`roughName`: 4/4, 7/4, or the
 * length) beside it. The drafts and the refusal are the dialog's; this draws them. The table's refusal shows here, under its
 * rows, with the fields it names marked (fu 1050 (c)); so does a damaged stored table's notice (fu 1050 (b)).
 */
export function RoughSizes({ drafts, invalid, refused, readFailed, onChange, onReset, nextId }: {
  drafts: readonly RoughDraft[];
  /** Fields to mark: those that do not parse, or those the refusal names. */
  invalid: ReadonlySet<string>;
  refused: string | null;
  readFailed: boolean;
  onChange: (next: RoughDraft[]) => void;
  onReset: () => void;
  nextId: () => string;
}) {
  const set = (i: number, f: 'tally' | 'surfaced', value: string) => onChange(drafts.map((d, j) => (j === i ? { ...d, [f]: value } : d)));
  const nameOf = (d: RoughDraft) => {
    const v = parseLength(d.tally, IMPERIAL);
    return v !== null && v > 0 ? roughName(v, IMPERIAL) : '';
  };
  return (
    <fieldset className="lumber-material rough-sizes">
      <legend>Rough sizes</legend>
      <p className="modal-note">For every material bought as rough lumber: the thickness you buy, and what it planes to.</p>
      {readFailed && <p className="field-error" role="status">{SURFACING_READ_FAILED}</p>}
      <ul className="lumber-sizes">
        {drafts.map((d, i) => (
          <li key={d.id}>
            <label>Bought
              <input className="input" aria-label={`Rough size ${i + 1}: bought`} value={d.tally}
                aria-invalid={invalid.has(`${d.id}:tally`) ? true : undefined} onChange={(e) => set(i, 'tally', e.target.value)} />
            </label>
            <label>Planed to
              <input className="input" aria-label={`Rough size ${i + 1}: planed to`} value={d.surfaced}
                aria-invalid={invalid.has(`${d.id}:surfaced`) ? true : undefined} onChange={(e) => set(i, 'surfaced', e.target.value)} />
            </label>
            <span className="rough-name">{nameOf(d)}</span>
            <button aria-label={`Remove rough size ${i + 1}`} onClick={() => onChange(drafts.filter((_, j) => j !== i))}>✕</button>
          </li>
        ))}
        <li>
          <button onClick={() => onChange([...drafts, { id: nextId(), tally: '', surfaced: '' }])}>Add rough size</button>
          <button onClick={onReset}>Reset to standard</button>
        </li>
      </ul>
      {refused !== null && <p className="field-error" role="status">{refused}</p>}
    </fieldset>
  );
}
