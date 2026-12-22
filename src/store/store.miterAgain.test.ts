import { describe, expect, it } from 'vitest';
import { act } from '@testing-library/react';
import { useStore } from './store';
import { createDocument, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { BOX, boxParts } from '../document/splineFixtures';
import { SPLINE_AGAIN_NOTHING, SPLINE_REMOVE_NOTHING } from '../document/splineText';
import { KEY_AGAIN_NOTHING, KEY_REMOVE_NOTHING } from '../document/keyText';
import { KEEP, type SplineAgainFields } from '../document/miterAgain';

/*
 * Fu 771 + 806 (spec §4): the store actions `splineMitersAgain`, `keyMitersAgain`. Each decides in its planner before `edit()`;
 * ONE undo entry; a refusal leaves the document the SAME object and pushes nothing; exploded and gesturing are silent no-ops.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const box = (): SloydDocument => ({ ...createDocument('Box'), boards: boxParts(0.75) });
const AGAIN: SplineAgainFields = { count: null, kerf: null, depth: null, stops: [null, null], through: null, material: KEEP };
const KEY = { count: null, kerf: null, depth: null, material: null };
const slotsOf = (id: string) => worldParts(s().doc).find((b) => b.id === id)!.miterSlots ?? [];
const kerfsOf = (id: string) => worldParts(s().doc).find((b) => b.id === id)!.miterKeys ?? [];
const taller = () => act(() => useStore.setState({ doc: { ...s().doc, boards: s().doc.boards.map((b) => ({ ...b, width: 6 })) as Board[] } }));

function refuses(call: () => unknown, sentence: string | null) {
  const before = s().doc;
  const past = s().past.length;
  expect(call()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(past);
}

describe('splineMitersAgain', () => {
  it('re-plans after a resize in ONE undo entry; undo restores the old slots', () => {
    setup(box());
    expect(s().splineMiters(BOX, { ...AGAIN, count: 2, through: false, material: null })).toEqual({ corners: 4, perCorner: 2, rows: 1 });
    taller();
    const old = slotsOf('f');
    const past = s().past.length;
    expect(s().splineMitersAgain(BOX, AGAIN)).toEqual({ corners: 4, perCorner: 2, rows: 1 });
    expect(s().past.length).toBe(past + 1);
    expect(slotsOf('f')).not.toEqual(old);
    act(() => s().undo());
    expect(slotsOf('f')).toEqual(old);
  });

  it('refuses with nothing splined, changing nothing; null while exploded, gesturing or for a stale id', () => {
    setup(box());
    refuses(() => s().splineMitersAgain(BOX, AGAIN), SPLINE_AGAIN_NOTHING);
    s().splineMiters(BOX, { ...AGAIN, count: 1, through: false, material: null });
    act(() => s().setExplode(0.5));
    refuses(() => s().splineMitersAgain(BOX, AGAIN), null);
    act(() => s().setExplode(0));
    useStore.setState({ gesturing: true });
    refuses(() => s().splineMitersAgain(BOX, AGAIN), null);
    useStore.setState({ gesturing: false });
    refuses(() => s().splineMitersAgain([...BOX, 'gone'], AGAIN), null);
  });
});

describe('keyMitersAgain', () => {
  it('re-plans in ONE undo entry, the count re-derived on Auto', () => {
    setup(box());
    expect(s().keyMiters(BOX, { ...KEY, count: 1 })).toEqual({ corners: 4, perCorner: 1 });
    const past = s().past.length;
    const r = s().keyMitersAgain(BOX, { ...KEY, material: KEEP });
    expect(r).toEqual({ corners: 4, perCorner: 2 });
    expect(s().past.length).toBe(past + 1);
    expect(kerfsOf('f').filter((k) => k.end === 'min')).toHaveLength(2);
  });

  it('refuses with nothing keyed, changing nothing; null while exploded', () => {
    setup(box());
    refuses(() => s().keyMitersAgain(BOX, { ...KEY, material: KEEP }), KEY_AGAIN_NOTHING);
    s().keyMiters(BOX, KEY);
    act(() => s().setExplode(0.5));
    refuses(() => s().keyMitersAgain(BOX, { ...KEY, material: KEEP }), null);
    act(() => s().setExplode(0));
  });
});

describe('removeSplines / removeKeys (R3)', () => {
  it('Remove splines: ONE undo entry, the partners taken; undo restores', () => {
    setup(box());
    s().splineMiters(BOX, { ...AGAIN, count: 1, through: false, material: null });
    const before = s().doc;
    const past = s().past.length;
    expect(s().removeSplines(['f'])).toEqual({ slots: 4 });
    expect(s().past.length).toBe(past + 1);
    expect(slotsOf('f')).toEqual([]);
    act(() => s().undo());
    expect(s().doc.boards).toEqual(before.boards);
  });

  it('Remove keys: ONE undo entry', () => {
    setup(box());
    s().keyMiters(BOX, { ...KEY, count: 1 });
    const past = s().past.length;
    expect(s().removeKeys(BOX)).toEqual({ slots: 8 });
    expect(s().past.length).toBe(past + 1);
    for (const id of BOX) expect(kerfsOf(id)).toEqual([]);
  });

  it('refusals change nothing; null while exploded or gesturing', () => {
    setup(box());
    refuses(() => s().removeSplines(BOX), SPLINE_REMOVE_NOTHING);
    refuses(() => s().removeKeys(BOX), KEY_REMOVE_NOTHING);
    s().splineMiters(BOX, { ...AGAIN, count: 1, through: false, material: null });
    act(() => s().setExplode(0.5));
    refuses(() => s().removeSplines(BOX), null);
    act(() => s().setExplode(0));
    useStore.setState({ gesturing: true });
    refuses(() => s().removeSplines(BOX), null);
    useStore.setState({ gesturing: false });
  });
});
