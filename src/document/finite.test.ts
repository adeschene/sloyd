import { describe, expect, it } from 'vitest';
import { allFinite } from './finite';
import { createDocument } from './document';

describe('allFinite', () => {
  it('a document', () => expect(allFinite(createDocument('D'))).toBe(true));
  it.each([NaN, Infinity, -Infinity])('%s anywhere, at any depth', (bad) => {
    expect(allFinite(bad)).toBe(false);
    expect(allFinite({ a: [1, { b: [2, bad] }] })).toBe(false);
    expect(allFinite([[[bad]]])).toBe(false);
  });
  it('null, strings, booleans and undefined are not numbers', () =>
    expect(allFinite({ a: null, b: 'x', c: true, d: undefined, e: [0, -0, 1e308] })).toBe(true));
});
