import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument, worldParts } from '../document/document';
import type { Board, RoundTenon, SloydDocument } from '../document/document';
import { STRETCHER_MIN_DEPTH, stretcherEnds, stretcherOf } from '../document/stretchers';
import { STRETCHER_SIZE_POSITIVE, stretcherLinkedDisagree, stretcherTooDeep, stretcherTooShallow } from '../document/stretcherText';
import { tenonsOf } from '../document/roundTenons';

/**
 * Fu 479: a stretcher tenon's typed depth into its leg (`RoundTenon.depth`, schema 51), kept by Fit the stretcher again.
 * Two plumb 1-1/2" legs, axes 12" apart (D = 12): mouth to axis 3/4", so the default depth is 3/4" and the rung 12".
 */
const s = () => useStore.getState();
const legA = createBoard({ id: 'A', name: 'Leg A', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', position: [0, 0, 0] });
const legB = createBoard({ id: 'B', name: 'Leg B', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', position: [12, 0, 0] });
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const world = () => worldParts(s().doc);
const rung = () => world().find((b) => b.name.startsWith('Stretcher'))!;
const leg = (id: string) => world().find((b) => b.id === id)!;
/** The one socket in a leg: its depth. */
const socket = (id: string) => { const h = leg(id).holes; expect(h).toHaveLength(1); return h[0]!.depth; };
const tenon = (end: 'min' | 'max') => tenonsOf(rung()).find((t) => t.end === end)!;
/** The tenon whose leg is `id` (tenon order: stretcherEnds). */
const endAt = (id: string) => stretcherEnds(world(), rung())!.find((e) => e.leg.id === id)!;

beforeEach(() => {
  setup(migrateDocument({ ...createDocument('Pair'), boards: [legA, legB] }));
  expect(s().addStretcher(['A', 'B'], 6, 1, 0.5)).toBeNull();
  useStore.setState({ past: [], future: [] });
});

describe('the default, unchanged', () => {
  it('to the axis: rung 12", each tenon and socket 3/4", no depth key; the ends read 3/4" untyped', () => {
    expect(rung().length).toBe(12);
    expect(socket('A')).toBe(0.75);
    expect(socket('B')).toBe(0.75);
    for (const t of tenonsOf(rung())) { expect(t.length).toBe(0.75); expect('depth' in t).toBe(false); }
    expect(stretcherEnds(world(), rung())!.map((e) => [e.leg.id, e.depth, e.typed])).toEqual([['A', 0.75, false], ['B', 0.75, false]]);
  });
});

describe('setStretcherDepth (fu 479)', () => {
  it("a typed 1/2\" into Leg A: stored on that tenon; the rung re-fit (11-3/4\" from x 1); Leg A's socket exactly 1/2\"; ONE undo entry", () => {
    const before = s().doc;
    const end = endAt('A').end;
    expect(s().setStretcherDepth(rung().id, end, 0.5)).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(tenon(end).depth).toBe(0.5);
    expect(tenon(end).length).toBe(0.5);
    expect(rung().length).toBe(11.75);
    expect(rung().position[0]).toBe(1);
    expect(socket('A')).toBe(0.5);
    expect(socket('B')).toBe(0.75);
    expect(stretcherOf(world(), rung())!.seated).toBe(true);
    expect(endAt('A')).toMatchObject({ depth: 0.5, typed: true });
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('kept across a Fit after the legs move apart (the point of fu 479): Leg B to x 12-1/2, Fit: rung 12-1/4", Leg A still 1/2"', () => {
    const end = endAt('A').end;
    s().setStretcherDepth(rung().id, end, 0.5);
    useStore.setState({ doc: { ...s().doc, boards: s().doc.boards.map((b) => (b.id === 'B' ? { ...b, position: [12.5, 0, 0] as [number, number, number] } : b)) } });
    expect(s().fitStretcher(rung().id)).toBeNull();
    expect(rung().length).toBe(12.25);
    expect(socket('A')).toBe(0.5);
    expect(socket('B')).toBe(0.75);
    expect(tenon(end)).toMatchObject({ depth: 0.5, length: 0.5 });
    expect(stretcherOf(world(), rung())!.seated).toBe(true);
  });

  it("deeper than the axis: 1\" into Leg B puts its tip 1/4\" past the axis; the rung 12-1/4\"; Leg B's socket exactly 1\"", () => {
    const end = endAt('B').end;
    expect(s().setStretcherDepth(rung().id, end, 1)).toBeNull();
    expect(rung().length).toBe(12.25);
    expect(rung().position[0]).toBe(0.75);
    expect(socket('B')).toBe(1);
    expect(tenon(end).length).toBe(1);
  });

  it('an off-grid depth: the rung rounds DOWN, the slack split, so the tip stops short of the exact socket bottom', () => {
    // 0.5 + 1/64 into A: want 0.234375 short; span 11.765625 → L 11.75; slack 1/64, each tip 1/128 further short.
    const end = endAt('A').end;
    expect(s().setStretcherDepth(rung().id, end, 0.5 + 1 / 64)).toBeNull();
    expect(rung().length).toBe(11.75);
    expect(socket('A')).toBe(0.5 + 1 / 64);
    expect(tenon(end).length).toBe(0.5 + 1 / 64 - 1 / 128);
    expect(stretcherOf(world(), rung())!.seated).toBe(true);
  });

  it('an off-step depth (0.51") is bored EXACT, never rounded up to the tenon step (1/64" would make it 0.515625)', () => {
    // want 0.24 short; span 11.76 → L 11.75; slack 0.01, so the tip stops 0.005 short of the 0.51 bottom.
    const end = endAt('A').end;
    expect(s().setStretcherDepth(rung().id, end, 0.51)).toBeNull();
    expect(socket('A')).toBe(0.51);
    expect(tenon(end).length).toBeCloseTo(0.505, 12);
    expect(stretcherOf(world(), rung())!.seated).toBe(true);
  });

  it("an untyped end reads what the rung shows: legs 12.03\" apart, rung 12\", each tip 0.015\" short: depth 0.735\"", () => {
    setup(migrateDocument({ ...createDocument('Pair'), boards: [legA, { ...legB, position: [12.03, 0, 0] as [number, number, number] }] }));
    expect(s().addStretcher(['A', 'B'], 6, 1, 0.5)).toBeNull();
    for (const e of stretcherEnds(world(), rung())!) { expect(e.depth).toBeCloseTo(0.735, 12); expect(e.typed).toBe(false); }
  });

  it("To the leg's axis (null): the key removed, the default back exactly", () => {
    const fresh = s().doc;
    const end = endAt('A').end;
    s().setStretcherDepth(rung().id, end, 0.5);
    expect(s().setStretcherDepth(rung().id, end, null)).toBeNull();
    expect('depth' in tenon(end)).toBe(false);
    expect(s().doc.boards).toEqual(fresh.boards);
  });

  it('the same depth again, or null on an untyped end: nothing, no undo entry (inv 4)', () => {
    const end = endAt('A').end;
    s().setStretcherDepth(rung().id, end, 0.5);
    const doc = s().doc;
    expect(s().setStretcherDepth(rung().id, end, 0.5)).toBeNull();
    expect(s().setStretcherDepth(rung().id, endAt('B').end, null)).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past).toHaveLength(1);
  });

  it('refusals write nothing: a depth not > 0', () => {
    const doc = s().doc;
    expect(s().setStretcherDepth(rung().id, 'min', 0)).toBe(STRETCHER_SIZE_POSITIVE);
    expect(s().setStretcherDepth(rung().id, 'min', Number.NaN)).toBe(STRETCHER_SIZE_POSITIVE);
    expect(s().doc).toBe(doc);
    expect(s().past).toHaveLength(0);
  });

  it('a depth past the far side of the leg refuses with the socket fault, writing nothing', () => {
    const doc = s().doc;
    const r = s().setStretcherDepth(rung().id, endAt('A').end, 2);
    expect(r).toMatch(/^Leg A/);
    expect(s().doc).toBe(doc);
  });

  it('exploded or mid-gesture: nothing', () => {
    useStore.setState({ explode: 0.5 });
    expect(s().setStretcherDepth(rung().id, 'min', 0.5)).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().setStretcherDepth(rung().id, 'min', 0.5)).toBeNull();
    expect(tenonsOf(rung()).some((t) => t.depth !== undefined)).toBe(false);
  });
});

describe('a typed depth on the load gate (schema 52)', () => {
  // Raw data, as a file holds it: the rung's `min` tenon given `depth`.
  type Raw = Record<string, unknown> & { tenons?: Record<string, unknown>[] };
  const at = (depth: unknown) => migrateDocument({ ...s().doc, boards: (s().doc.boards as unknown as Raw[]).map((b) => (b.tenons
    ? { ...b, tenons: b.tenons.map((t) => (t.end === 'min' ? { ...t, depth } : t)) } : b)) });
  const tenons = (doc: SloydDocument): RoundTenon[] => (doc.boards as unknown as Board[]).find((b) => b.tenons)?.tenons ?? [];
  it('kept when finite and > 0; the tenon dropped otherwise; a depth-free tenon keeps no key', () => {
    expect(tenons(at(0.5)).find((t) => t.end === 'min')!.depth).toBe(0.5);
    for (const bad of [0, -1, Number.NaN, Infinity, '1', null]) expect(tenons(at(bad)).map((t) => t.end)).toEqual(['max']);
    expect(tenons(s().doc).every((t) => !('depth' in t))).toBe(true);
  });
});

describe('LINKED rungs on other legs (fu 479: the closure takes every shape-mate)', () => {
  const post = (name: string, x: number, z: number) =>
    createBoard({ name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, z - 0.75] });
  const named = (n: string) => world().find((b) => b.name === n)!;
  const twoPairs = (dX: number) => {
    setup(migrateDocument({ ...createDocument('Posts'), boards: [post('A', -6, 0), post('B', 6, 0), post('C', -6, 20), post('D', 6 + dX, 20)] }));
    expect(s().addStretcher([named('A').id, named('B').id], 10, 1, 0.5)).toBeNull();
    expect(s().addStretcher([named('C').id, named('D').id], 10, 1, 0.5)).toBeNull();
    s().linkBoards(world().filter((b) => b.name.startsWith('Stretcher')).map((b) => b.id));
    useStore.setState({ past: [], future: [] });
  };
  const both = () => world().filter((b) => b.name.startsWith('Stretcher'));

  it('a depth typed on one re-fits BOTH: each mate moved on its own legs, both min sockets 1/2", both seated, ONE undo entry', () => {
    twoPairs(0);
    const [r0] = both();
    const end = stretcherEnds(world(), r0!)!.find((e) => e.leg.name === 'A')!.end;
    expect(s().setStretcherDepth(r0!.id, end, 0.5)).toBeNull();
    expect(s().past).toHaveLength(1);
    for (const r of both()) {
      expect(r.length).toBe(11.75);
      expect(r.position[0]).toBe(-5.75);
      expect(stretcherOf(world(), r)!.seated).toBe(true);
    }
    expect(named('A').holes[0]!.depth).toBe(0.5);
    expect(named('C').holes[0]!.depth).toBe(0.5);
    expect(named('D').holes[0]!.depth).toBe(0.75);
  });

  it('mates that cannot share the result refuse, naming both; nothing written (D 1/4" further out)', () => {
    twoPairs(0.25);
    const doc = s().doc;
    const [r0] = both();
    const end = stretcherEnds(world(), r0!)!.find((e) => e.leg.name === 'A')!.end;
    expect(s().setStretcherDepth(r0!.id, end, 0.5)).toBe(stretcherLinkedDisagree(['Stretcher', 'Stretcher (1)']));
    expect(s().doc).toBe(doc);
    expect(s().past).toHaveLength(0);
  });
});

describe('the floor, 1/16" (STRETCHER_MIN_DEPTH: TOUCH plus the largest half grid step)', () => {
  it('a shallower depth refuses, naming the leg; nothing written', () => {
    const doc = s().doc;
    const r = s().setStretcherDepth(rung().id, endAt('A').end, STRETCHER_MIN_DEPTH - 1 / 128);
    expect(r).toBe(stretcherTooShallow('Leg A', STRETCHER_MIN_DEPTH, s().doc.units));
    expect(r).toBe('The tenon into Leg A must go at least 1/16" deep.');
    expect(s().doc).toBe(doc);
  });

  it('AT the floor, on both ends, at every spacing a grid step wide, in both units: the rung is still found (the slack never takes the tip under TOUCH)', () => {
    for (const units of [{ display: 'imperial-fractional', precision: 16 }, { display: 'metric-mm', precision: 16 }] as const) {
      for (let k = 0; k <= 64; k++) {
        setup(migrateDocument({ ...createDocument('Pair'), units, boards: [legA, { ...legB, position: [12 + k / 1024, 0, 0] as [number, number, number] }] }));
        expect(s().addStretcher(['A', 'B'], 6, 1, 0.5)).toBeNull();
        expect(s().setStretcherDepth(rung().id, 'min', STRETCHER_MIN_DEPTH), `${units.display} ${k}`).toBeNull();
        expect(s().setStretcherDepth(rung().id, 'max', STRETCHER_MIN_DEPTH), `${units.display} ${k}`).toBeNull();
        expect(stretcherEnds(world(), rung()), `${units.display} ${k}`).not.toBeNull();
      }
    }
  });

  it('legs since moved INTO each other (axes 1.4" apart, 1-1/2" legs), both ends at the floor: Fit refuses, too close; nothing written', () => {
    setup(migrateDocument({ ...createDocument('Pair'), boards: [legA, { ...legB, position: [2, 0, 0] as [number, number, number] }] }));
    expect(s().addStretcher(['A', 'B'], 6, 1, 0.5)).toBeNull();
    expect(s().setStretcherDepth(rung().id, 'min', 1 / 16)).toBeNull();
    expect(s().setStretcherDepth(rung().id, 'max', 1 / 16)).toBeNull();
    useStore.setState({ doc: { ...s().doc, boards: s().doc.boards.map((b) => (b.id === 'B' ? { ...b, position: [1.4, 0, 0] as [number, number, number] } : b)) } });
    const doc = s().doc;
    expect(s().fitStretcher(rung().id)).toBe(stretcherTooDeep('Leg A', 'Leg B'));
    expect(s().doc).toBe(doc);
  });
});

describe('the same depth writes nothing even when the closure holds a STALE mate (inv 4: no re-fit as a side effect)', () => {
  it("linked rungs, the mate's Leg D raised 1/4\" (stale): the same typed depth, or null on an untyped end, changes nothing", () => {
    const post = (name: string, x: number, z: number) =>
      createBoard({ name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, z - 0.75] });
    const named = (n: string) => world().find((b) => b.name === n)!;
    setup(migrateDocument({ ...createDocument('Posts'), boards: [post('A', -6, 0), post('B', 6, 0), post('C', -6, 20), post('D', 6, 20)] }));
    expect(s().addStretcher([named('A').id, named('B').id], 10, 1, 0.5)).toBeNull();
    expect(s().addStretcher([named('C').id, named('D').id], 10, 1, 0.5)).toBeNull();
    s().linkBoards(world().filter((b) => b.name.startsWith('Stretcher')).map((b) => b.id));
    const r0 = world().find((b) => b.name === 'Stretcher')!;
    const endA = stretcherEnds(world(), r0)!.find((e) => e.leg.name === 'A')!.end;
    expect(s().setStretcherDepth(r0.id, endA, 0.5)).toBeNull();
    const d = named('D');
    useStore.setState({ doc: { ...s().doc, boards: s().doc.boards.map((b) => (b.id === d.id ? { ...b, position: [d.position[0], 0.25, d.position[2]] as [number, number, number] } : b)) }, past: [] });
    expect(stretcherOf(world(), world().find((b) => b.name === 'Stretcher (1)')!)!.seated).toBe(false);
    const doc = s().doc;
    expect(s().setStretcherDepth(r0.id, endA, 0.5)).toBeNull();
    expect(s().setStretcherDepth(r0.id, endA === 'min' ? 'max' : 'min', null)).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past).toHaveLength(0);
  });
});

