import { describe, expect, it } from 'vitest';
import { blurBeforeCanvasPress, isTextEntry } from './textEntry';

describe('isTextEntry (fu 9: the one guard App and the viewport share)', () => {
  it.each(['input', 'select', 'textarea'])('a %s is text entry', (tag) => {
    expect(isTextEntry(document.createElement(tag))).toBe(true);
  });
  it('a button, a canvas and nothing are not', () => {
    expect(isTextEntry(document.createElement('button'))).toBe(false);
    expect(isTextEntry(document.createElement('canvas'))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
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
