import { useEffect, useRef, useState } from 'react';

interface Props {
  /** The stored name. Also what an emptied or Escape-cancelled edit reverts to. */
  value: string;
  /**
   * Commit a non-empty, trimmed name. Returns the name actually stored,
   * which may differ from what was typed because names are deduplicated.
   */
  onCommit: (name: string) => string;
  /** The accessible name; defaults to the part-name wording. */
  label?: string;
  /** Focus and select the text on mount (a freshly saved view's name). Off by default. */
  focusOnMount?: boolean;
  /** The input's class; the toolbar's project name has its own width. */
  className?: string;
  disabled?: boolean;
  title?: string;
}

/**
 * The part-name input. Holds a local draft and commits once — on blur or
 * Enter — never per keystroke.
 *
 * That single-commit shape is what makes "an emptied name reverts" possible.
 * Writing per keystroke and correcting on blur would have taken the gesture's
 * undo snapshot before the correction landed, leaving an entry that undoes to
 * nothing. Committing once means an empty field never touches the document at
 * all: no write, no snapshot, no dead undo entry.
 *
 * onCommit returns the stored name rather than void because dedup can store
 * something other than what was typed ("Leg" -> "Leg (1)"), and the field has
 * to end up showing what was stored. Deriving that from the `value` prop
 * instead would miss the case where dedup maps the typed name back onto this
 * board's current name — `value` never changes, so no re-render arrives.
 */
export function NameField({ value, onCommit, label = 'Part name', focusOnMount = false, className = 'input name', disabled, title }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusOnMount) { inputRef.current?.focus(); inputRef.current?.select(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only
  }, []);
  const [text, setText] = useState(value);
  const editing = useRef(false);
  // Set by a keydown that has already settled the edit (Escape reverted it,
  // Enter committed it) just before it blurs — same as DimensionField.
  const blurHandled = useRef(false);
  // True only once the user has actually changed the text. Guards against
  // committing (and pushing an undo entry) when a field is merely focused
  // and blurred without being edited — see DimensionField's `dirty` ref for
  // the same shape. Without this, a stored name that changes externally
  // (undo, an import, a rename from elsewhere) while this field is focused
  // gets clobbered: blurring untouched calls commit() unconditionally,
  // which writes the stale local `text` back over the external change.
  const dirty = useRef(false);

  // Adopt external changes (undo, an import, a rename from elsewhere) unless
  // the user is mid-edit and would have their typing yanked out from under
  // them.
  useEffect(() => {
    if (!editing.current) setText(value);
  }, [value]);

  const commit = () => {
    const trimmed = text.trim();
    // Emptied: revert. Nothing is ever stored blank, and no board is
    // silently renamed on the user's behalf.
    if (!trimmed) {
      setText(value);
      dirty.current = false;
      return;
    }
    setText(onCommit(trimmed));
    dirty.current = false;
  };

  return (
    <input
      ref={inputRef}
      className={className}
      aria-label={label}
      disabled={disabled}
      title={title}
      value={text}
      onFocus={() => { editing.current = true; }}
      onChange={(e) => { dirty.current = true; setText(e.target.value); }}
      onBlur={() => {
        // Cleared before commit() so the adopt-external-changes effect above
        // is live when the store update lands — same ordering as
        // DimensionField.
        editing.current = false;
        // A blur triggered by the Escape or Enter handler: the edit is
        // settled. Escape's text must not be committed, and Enter's stored
        // name must not be overwritten from this render's stale `value`.
        if (blurHandled.current) { blurHandled.current = false; return; }
        // Untouched field: nothing to commit, and committing here would
        // write the stale local `text` back over any external rename that
        // landed while this field was focused (the adopt-external-changes
        // effect skips while editing, and won't fire again once
        // editing.current goes false). Resync the display instead, without
        // committing — same shape as DimensionField.
        if (!dirty.current) {
          setText(value);
          return;
        }
        commit();
      }}
      onKeyDown={(e) => {
        // Enter commits and leaves the field (follow-up 212). A name is
        // never refused (an emptied one reverts), so it always leaves.
        if (e.key === 'Enter') {
          if (dirty.current) {
            commit();
            blurHandled.current = true;
          }
          (e.target as HTMLInputElement).blur();
          return;
        }
        if (e.key === 'Escape') {
          blurHandled.current = true;
          dirty.current = false;
          editing.current = false;
          setText(value);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}
