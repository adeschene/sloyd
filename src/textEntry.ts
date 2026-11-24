/**
 * True for anything the user might be typing into. Keyboard shortcuts must
 * never fire while focus is here — most of all Backspace, which is bound to
 * delete-the-selected-board because that is what the Mac "delete" key sends.
 *
 * ONE home for App's shortcuts and the viewport's camera keys (fu 9): the
 * viewport's copy checked INPUT and SELECT only.
 */
export function isTextEntry(el: HTMLElement | null): boolean {
  if (!el) return false;
  return (
    (el.tagName === 'INPUT' && TEXT_TYPES.has((el as HTMLInputElement).type)) ||
    el.tagName === 'TEXTAREA' ||
    el.isContentEditable === true
  );
}

/** The input types a person TYPES into (code review R13, P4, decision D13). A checkbox, radio, slider, button or colour
 *  well keeps focus after a change, and counting it as text entry swallowed Ctrl+Z, Delete and Escape until a click
 *  elsewhere. */
const TEXT_TYPES: ReadonlySet<string> = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);

/**
 * True when a window shortcut must leave this key to the focused element: text entry keeps every key; a focused SELECT
 * keeps unmodified printable keys and arrows (its own type-ahead and stepping), nothing else (D13, P4). App's and the
 * viewport's ONE guard.
 */
export function keepsKey(el: HTMLElement | null, e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  if (isTextEntry(el)) return true;
  if (el?.tagName !== 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return false;
  return e.key.length === 1 || e.key.startsWith('Arrow');
}

/**
 * A press on the 3D canvas first BLURS a focused text field (review V1, D4a), so its draft commits before any tool or
 * the gizmo reads the document. Called from a capture-phase pointerdown on the viewport wrapper, which runs before
 * three-stdlib's and R3F's own pointerdown listeners; the browser's own blur comes only at mousedown, after them.
 * Only a press on a CANVAS: the wrapper also holds the tape readout's input, which must keep its focus when clicked.
 */
export function blurBeforeCanvasPress(target: EventTarget | null, active: Element | null = document.activeElement): boolean {
  if (!(target instanceof HTMLCanvasElement)) return false;
  if (!(active instanceof HTMLElement) || !isTextEntry(active)) return false;
  active.blur();
  return true;
}
