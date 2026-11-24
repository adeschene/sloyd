import { describe, expect, it } from 'vitest';
import { blurBeforeCanvasPress, isTextEntry, keepsKey } from './textEntry';

describe('isTextEntry (fu 9: the one guard App and the viewport share)', () => {
  it.each(['input', 'textarea'])('a %s is text entry', (tag) => {
    expect(isTextEntry(document.createElement(tag))).toBe(true);
  });
  // Code review R13 (P4, D13): a select or a non-typing input keeps focus after a change and must not swallow shortcuts.
  it.each(['text', 'number', 'search'])('an input of type %s is text entry', (type) => {
    const el = document.createElement('input'); el.type = type;
    expect(isTextEntry(el)).toBe(true);
  });
  it.each(['checkbox', 'radio', 'range', 'button', 'color'])('an input of type %s is not', (type) => {
    const el = document.createElement('input'); el.type = type;
    expect(isTextEntry(el)).toBe(false);
  });
  it('a select is not text entry', () => {
    expect(isTextEntry(document.createElement('select'))).toBe(false);
  });
  it('a button, a canvas and nothing are not', () => {
    expect(isTextEntry(document.createElement('button'))).toBe(false);
    expect(isTextEntry(document.createElement('canvas'))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });
});

describe('keepsKey (R13, P4, D13)', () => {
  const k = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods });
  it('text entry keeps every key', () => {
    const el = document.createElement('input');
    for (const e of [k('h'), k('z', { ctrlKey: true }), k('Escape'), k('Delete')]) expect(keepsKey(el, e)).toBe(true);
  });
  it('a select keeps unmodified printable keys and arrows only', () => {
    const el = document.createElement('select');
    expect([k('h'), k('3'), k('ArrowDown'), k('ArrowLeft')].map((e) => keepsKey(el, e))).toEqual([true, true, true, true]);
    expect([k('z', { ctrlKey: true }), k('h', { altKey: true }), k('Escape'), k('Delete'), k('Backspace'), k('Enter')].map((e) => keepsKey(el, e)))
      .toEqual([false, false, false, false, false, false]);
  });
  it('a checkbox keeps nothing', () => {
    const el = document.createElement('input'); el.type = 'checkbox';
    expect([k('h'), k('ArrowDown'), k('Escape')].map((e) => keepsKey(el, e))).toEqual([false, false, false]);
  });
});

// Review V1, D4a. MUTATE: drop the canvas test — a press on the tape readout blurs it; red. Drop the blur — red.
describe('blurBeforeCanvasPress', () => {
  it('a press on a canvas blurs a focused text field', () => {
    const input = document.body.appendChild(document.createElement('input'));
    input.focus();
    expect(blurBeforeCanvasPress(document.createElement('canvas'), input)).toBe(true);
    expect(document.activeElement).not.toBe(input);
    input.remove();
  });
  it('a press anywhere else (the tape readout itself) leaves focus alone', () => {
    const input = document.body.appendChild(document.createElement('input'));
    input.focus();
    expect(blurBeforeCanvasPress(input, input)).toBe(false);
    expect(document.activeElement).toBe(input);
    input.remove();
  });
  it('a focused button is not text entry: left alone', () => {
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    expect(blurBeforeCanvasPress(document.createElement('canvas'), button)).toBe(false);
    expect(document.activeElement).toBe(button);
    button.remove();
  });
});
