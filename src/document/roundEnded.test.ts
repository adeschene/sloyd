import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createBoard, createDocument, migrateDocument } from './document';
import { mortiseValues, roundEnded, sameMortise } from './mortises';
import type { Board, Mortise } from './types';

/*
 * Schema 48 (round-ended mortises spec §3, fu 898): `Mortise.ends?: 'round'`; `roundEnded` the ONE predicate (the flag or a Domino,
 * never a tilted or twisted mortise). The loader drops a mortise with a bad `ends`, or `ends` on a stepped or tilted one, and drops
 * the KEY on a Domino (C9).
 */
const raw = (over: object, version = 48) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, ...over }));
const part = (over: object = {}) => ({ ...createBoard({ id: 'b1', name: 'Leg', length: 30, width: 3, thickness: 3 }), ...over });
const mort = (over: object = {}) => ({ id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 1, acrossFrom: 'min', inset: 0.5, long: 1.2, short: 0.3, depth: 0.8, ...over });
const load = (list: object[], version = 48) => migrateDocument(raw({ boards: [part({ mortises: list })] }, version));
const mortisesOf = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).mortises ?? [];

describe('roundEnded (the ONE predicate)', () => {
  it('the flag, or a Domino; neither is square', () => {
    expect(roundEnded({ ends: 'round' })).toBe(true);
    expect(roundEnded({ domino: '5x30' })).toBe(true);
    expect(roundEnded({})).toBe(false);
  });
  it('a tilted or twisted mortise is never round-ended (C10); a zero tilt is no tilt', () => {
    expect(roundEnded({ ends: 'round', tiltAlong: 0.1 })).toBe(false);
    expect(roundEnded({ domino: '5x30', twist: 0.2 })).toBe(false);
    expect(roundEnded({ ends: 'round', tiltAcross: -0.3 })).toBe(false);
    expect(roundEnded({ ends: 'round', tiltAlong: 0 })).toBe(true);
  });
});

describe('schema 48: the loader gate', () => {
  it('keeps ends on a blind, step-free, untilted mortise', () => {
    expect(mortisesOf(load([mort({ ends: 'round' })]))[0]!.ends).toBe('round');
  });
  it('keeps ends on a THROUGH mortise', () => {
    const m = mortisesOf(load([mort({ ends: 'round', through: true, depth: undefined })]))[0]!;
    expect(m.ends).toBe('round');
    expect(m.through).toBe(true);
  });
  it.each(['square', true, 1, null, ''])('an ends of %j drops the mortise', (v) => {
    expect(mortisesOf(load([mort({ ends: v })]))).toEqual([]);
  });
  it('ends on a stepped mortise drops the mortise', () => {
    expect(mortisesOf(load([mort({ ends: 'round', haunchSide: 'max', haunchLong: 0.5, haunchDepth: 0.3 })]))).toEqual([]);
  });
  it('ends on a tilted or twisted mortise drops the mortise', () => {
    expect(mortisesOf(load([mort({ ends: 'round', tiltAcross: 0.2 })]))).toEqual([]);
    expect(mortisesOf(load([mort({ ends: 'round', twist: 0.1 })]))).toEqual([]);
  });
  it('ends on a Domino drops the KEY, the mortise kept (C9)', () => {
    const m = mortisesOf(load([mort({ ends: 'round', domino: '5x30' })]))[0]!;
    expect(m.domino).toBe('5x30');
    expect('ends' in m).toBe(false);
  });
  it('a mortise without ends has no ends key', () => {
    expect('ends' in mortisesOf(load([mort()]))[0]!).toBe(false);
  });
  it('this build writes 55; a v47 file loads as before; a v56 file is refused', () => {
    expect(CURRENT_VERSION).toBe(90);
    const over = { boards: [part({ mortises: [mort({ domino: '5x30' })] })] };
    expect(JSON.stringify(migrateDocument(raw(over, 47)))).toBe(JSON.stringify(migrateDocument(raw(over, 48))));
    expect(() => migrateDocument(raw({}, 90))).toThrow(DocumentError);
  });
});

describe('mortiseValues (inv 40)', () => {
  it("is unchanged without ends (master's string) and differs with it", () => {
    const m = { face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 1, acrossFrom: 'min', inset: 0.5, long: 1.2, short: 0.3, depth: 0.8 } as Omit<Mortise, 'id'>;
    expect(mortiseValues(m)).toBe('width|min|length|min|1|min|0.5|1.2|0.3|0.8|undefined|undefined|undefined');
    expect(mortiseValues({ ...m, ends: 'round' })).toBe('width|min|length|min|1|min|0.5|1.2|0.3|0.8|undefined|undefined|undefined|ends=round');
    expect(sameMortise(m, { ...m, ends: 'round' })).toBe(false);
  });
});
