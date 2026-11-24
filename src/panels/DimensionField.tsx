import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import { formatLength, isMetric, parseLength } from '../units/length';
import type { Units } from '../units/length';

/** Inches. Far below any display precision (1/64", 1 mm), far above a few ulps of a bound near 100". */
const BOUND_TOLERANCE = 1e-9;

interface Props {
  label: string;
  /**
   * The stored value, or null for MIXED: several parts are being edited and
   * they differ (multi-select spec §4.4). Mixed shows an empty box with a
   * `mixed` placeholder. The untouched-blur guard below is what makes it
   * safe — committing a mixed field nobody typed in would set every part to
   * one value, silently (invariant 5).
   */
  value: number | null;
  /** Return a STRING to REFUSE the value (holes ruling R7): the caller kept the stored value, and the string is the
   *  reason. The field owns it exactly as its own min/max refusal — shown as the field's error (same element, role and
   *  aria-invalid), the typed text kept, still dirty, focus kept on Enter — until the field's next successful commit, an
   *  external change of `value`, or Escape. No sibling can clear it. Undefined is today's behaviour: the value was taken. */
  onCommit: (inches: number) => string | void;
  /** Positions may be negative; dimensions may not. */
  allowNegative?: boolean;
  /** Smallest legal value, inclusive. Overrides the default "> 0" rule for
   *  fields where zero is legal but negative is not (e.g. a cut's offset,
   *  which is legitimately flush with the near side). */
  min?: number;
  /** Largest legal value, inclusive. Refused rather than clamped: silently
   *  correcting a number the user just typed loses a measurement without
   *  saying so. */
  max?: number;
  /** The project's units (metric-display spec): the default format and parse, and so the min/max messages. A bare
   *  number reads as millimetres in a metric project; a fraction or an inch mark is inches in either. */
  units: Units;
  /** Call `onCommit` for a typed entry even when it parses to `value`. For a
   *  caller whose `value` is a live DEFAULT (copy in a row): typing the
   *  default is still the person's choice, and must be recorded so it stops
   *  following the default. Untouched blur and Enter still commit nothing. */
  commitUnchanged?: boolean;
  /** Told whether the field currently shows a refusal, every time that
   *  changes (including false on mount), so a caller can refuse to act on a
   *  value other than the one on screen (copy in a row's Apply, fu 218). */
  onErrorChange?: (refused: boolean) => void;
  /** Text -> number, or null when unparseable. Default `parseLength(text, units)`. */
  parse?: (text: string) => number | null;
  /** Number -> text, for the field AND the min/max messages. Default
   *  `formatLength(v, units)`. */
  format?: (v: number) => string;
  /** The message for unparseable text. Default is the length wording. */
  invalid?: string;
  /** Text shown before the input (a ratio's `1 :`, dovetails spec §4); not part of the typed text. Absent: the markup is
   *  exactly as before. */
  prefix?: string;
  /** An accessible name for the input when the visible `label` is not unique on the page (a row of fields repeated per item). Absent: no attribute, markup unchanged. */
  ariaLabel?: string;
  /** Shows `value` but takes no typing (a derived number: a through mortise's depth). Absent: the markup is exactly as before. */
  disabled?: boolean;
}

export const DimensionField = forwardRef<HTMLInputElement, Props>(function DimensionField({
  label, value, onCommit, allowNegative = false, min, max, units,
  commitUnchanged = false, onErrorChange, parse, format, invalid, prefix, ariaLabel, disabled,
}: Props, forwardedRef) {
  // parse/format generalise this field to non-length values (AngleField);
  // every rule here — the dirty guard, Enter/Escape, refusal never clamps — is
  // shared, never copied (invariant 5).
  const fmt = format ?? ((v: number) => formatLength(v, units));
  const id = useId();
  // The one formatter for `value`, so every resync path — initial state, the
  // adopt effect, the untouched-blur resync, Escape — handles mixed alike.
  const display = (v: number | null) => (v === null ? '' : fmt(v));
  const [text, setText] = useState(() => display(value));
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const editing = useRef(false);
  // Set by a keydown that has already settled the edit (Escape reverted it,
  // Enter committed it) just before it blurs the input, so onBlur does not
  // settle it a second time from this render's stale `value`.
  const blurHandled = useRef(false);
  useImperativeHandle(forwardedRef, () => inputRef.current as HTMLInputElement);
  // True only once the user has actually changed the text. Guards against
  // committing (and pushing an undo entry) when a field is merely focused
  // and blurred without being edited — see Task 8 review finding 1.
  const dirty = useRef(false);
  // Set by a commit the caller took (void). Once the edit is settled, the field shows the STORED value (inv 5): a store
  // action that declines silently (a size limit, R7; the explode gate) returns void like success, and its `value` never
  // changes, so the adopt effect never runs; without this the field would keep the typed number the document does not
  // hold (code review R13, P3). A caller that stored it gets the same text back.
  // A counter, not a ref: the commit's own `setText` is skipped when the typed text is already its formatted form (`200`),
  // and the field must still render once to look at `value`.
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    if (settled > 0 && !editing.current) setText(display(value));
  }, [settled]);

  // Adopt external changes (gizmo drags, undo) unless the user is mid-edit.
  useEffect(() => {
    if (!editing.current) {
      setText(display(value));
      dirty.current = false;
      // An external change (gizmo drag, undo) supersedes whatever the user
      // was looking at, including a stale validation error from a previous
      // edit — otherwise the field can show a correct number while still
      // announcing itself invalid to assistive tech.
      setError(null);
    }
  }, [value, units.display, units.precision]);

  // ONE reporter for every path that sets or clears `error` — commit, the
  // adopt effect, the untouched blur, Escape, and a remount — rather than a
  // call beside each, which a new path would forget. Keyed on `error` alone:
  // a caller's inline callback is a new function every render.
  useEffect(() => {
    onErrorChange?.(error !== null);
  }, [error]);

  // Parses/validates/normalises the text unconditionally. Callers decide
  // whether a commit should happen at all (see the `dirty` guard on blur).
  // False when the entry was refused.
  const clearedMixed = () => value === null && text.trim() === '';
  const commit = (): boolean => {
    const parsed = parse ? parse(text) : parseLength(text, units);
    if (parsed === null) {
      // Examples in the project's own words: a bare number is mm in metric, a fraction inches in either (M2).
      setError(invalid ?? (isMetric(units)
        ? 'Enter a measurement, e.g. 19 or 3/4"'
        : 'Enter a measurement, e.g. 3/4 or 1-1/2'));
      return false;
    }
    // min/max are compared with a float tolerance (inv 22): a caller's bound is often a DIFFERENCE of two stored values
    // (`acrossDim - cut.stopMax`), and in metric (n / 25.4 storage) 140/25.4 - 20/25.4 is an ulp below 120/25.4, so an
    // exact compare refuses the very number the message names. Never a clamp: the typed value is what is committed.
    if (min !== undefined) {
      if (parsed < min - BOUND_TOLERANCE) {
        setError(`Must be at least ${fmt(min)}`);
        return false;
      }
    } else if (!allowNegative && parsed <= 0) {
      setError('Must be greater than zero');
      return false;
    }
    if (max !== undefined && parsed > max + BOUND_TOLERANCE) {
      setError(`Must be at most ${fmt(max)}`);
      return false;
    }
    // Nothing actually changed (e.g. re-entering the same value, or the
    // display-rounded text still parses back to the stored value) — skip
    // the no-op onCommit/history entry.
    // `commitUnchanged` opts out: the caller's value is a default, and the
    // person typing it is a choice to record.
    if (!(parsed === value && !commitUnchanged)) {
      // The caller refused (R7): nothing was stored, so nothing is normalised
      // or marked settled, and the refusal is this field's own error — the
      // same path as the min/max refusals above.
      const refused = onCommit(parsed);
      if (typeof refused === 'string') {
        setError(refused);
        return false;
      }
    }
    setError(null);
    setText(fmt(parsed));
    dirty.current = false;
    setSettled((n) => n + 1);
    return true;
  };

  const input = (
    <input
      id={id}
      ref={inputRef}
      value={text}
      placeholder={value === null ? 'mixed' : undefined}
      aria-label={ariaLabel}
      disabled={disabled}
      aria-invalid={error ? 'true' : 'false'}
      className={error ? 'input invalid' : 'input'}
      onFocus={() => { editing.current = true; }}
      onChange={(e) => { dirty.current = true; setText(e.target.value); }}
      onBlur={() => {
        editing.current = false;
        // A blur triggered by the Escape or Enter handler below: the edit
        // is already settled. Escape restored the last good value, and
        // re-running commit() against the stale text in this closure would
        // re-set the error it just cleared. Enter committed; resyncing from
        // this render's `value`, which predates the commit, would show the
        // old number until the adopt effect caught up.
        if (blurHandled.current) { blurHandled.current = false; return; }
        // Untouched field: nothing to commit, and committing here would
        // silently rewrite the document with the display-rounded value
        // (e.g. 0.7" -> 11/16") and push a no-op undo entry. But an
        // external change (gizmo drag, undo) may have landed while this
        // field was focused — the adopt-external-changes effect above
        // skips while editing, and its deps don't fire again once
        // editing.current goes false, so nothing else will ever resync
        // the display. Do that here, without committing.
        // A MIXED field typed into and then emptied is back where it started (fu 210): it stays mixed, writes nothing
        // and shows no error. A field with a value, emptied, is still refused below — empty is not a length.
        if (!dirty.current || clearedMixed()) {
          dirty.current = false;
          setText(display(value));
          setError(null);
          return;
        }
        commit();
      }}
      onKeyDown={(e) => {
        // Enter commits and leaves the field (follow-up 212): the commit is
        // visible, and the next Ctrl+Z reaches the app's undo, not the
        // input's. A refused entry keeps focus so it can be fixed. An
        // untouched Enter just blurs, through the ordinary untouched path.
        if (e.key === 'Enter') {
          if (dirty.current && !clearedMixed()) {
            if (!commit()) return;
            blurHandled.current = true;
          }
          (e.target as HTMLInputElement).blur();
          return;
        }
        if (e.key === 'Escape') {
          blurHandled.current = true;
          dirty.current = false;
          setError(null);
          setText(display(value));
          editing.current = false;
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {prefix === undefined ? input : <div className="input-prefixed"><span className="input-prefix">{prefix}</span>{input}</div>}
      {error && <span role="alert" className="field-error">{error}</span>}
    </div>
  );
});
