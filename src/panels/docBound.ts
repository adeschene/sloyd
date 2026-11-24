import { useState } from 'react';
import { useStore } from '../store/store';
import type { SloydDocument } from '../document/types';

/**
 * A section's message (a refusal sentence, an action's notes) BOUND to the document it was about: shown only while that
 * document is current, so an undo, a redo or any edit retires it (code review R14: box joints', dovetails' and Cam-and-bolt's
 * notes, and the Stretcher and Apron add sections' refusals, outlived the undo that removed or fixed what they described).
 * Set it AFTER the action: it binds to the document the store then holds (the new one on success, the same one on a
 * refusal). Derived at render, not cleared in an effect, which would race the action's own document change.
 */
export function useDocBound<T>(empty: T): [T, (value: T) => void] {
  const doc = useStore((s) => s.doc);
  const [held, setHeld] = useState<{ value: T; at: SloydDocument } | null>(null);
  return [held !== null && held.at === doc ? held.value : empty, (value: T) => setHeld({ value, at: useStore.getState().doc })];
}

/** The empty notes list, one object for every section (a stable `empty`). */
export const NO_NOTES: readonly string[] = Object.freeze([]);
