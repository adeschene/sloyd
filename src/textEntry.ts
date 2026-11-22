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
    el.tagName === 'INPUT' ||
    el.tagName === 'SELECT' ||
    el.tagName === 'TEXTAREA' ||
    el.isContentEditable === true
  );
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
