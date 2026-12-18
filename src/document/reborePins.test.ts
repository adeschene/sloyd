import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from './types';
import { flatDocument } from './document';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { stoolDocument } from './stoolFixture';
import { isSocketOf, socketPlan } from './legSockets';
import { builtTenons, tenonsOf } from './roundTenons';
import { socketPinFarWall } from './socketPins';
import { roundPin, tenonJoints } from './tenonJoints';
import { followSocketPins, roundPinPlan, roundPinView, type RoundPinSpec } from './roundPinPlan';
import { useStore } from '../store/store';

// fu 1118 (re-bore pins spec): Bore leg sockets again re-pins every pinned joint its re-bore touched, the pin kept on the leg.
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
const legNamed = (doc: SloydDocument, n: string) => world(doc).find((b) => b.name === n)!;
const rowOf = (doc: SloydDocument, leg: Board): HoleRow => seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, leg))!;
const tenonId = (doc: SloydDocument, n: string) => builtTenons(legNamed(doc, n))[0]!.id;
const ok = <D,>(p: D | string | null): D => { if (p === null || typeof p === 'string') throw new Error(String(p)); return p; };
/** Bore leg sockets (tenoning the legs) at `diameter`, as a raw document step (no store, no pins re-pinned). */
function bore(doc: SloydDocument, diameter = 1): SloydDocument {
  const seat = seatOf(doc);
  const p = ok(socketPlan(doc, seat.id, diameter, true));
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
/** Every SEATED joint whose halves store a pin: its tenon part's name and its state. */
const states = (doc: SloydDocument) => {
  const w = world(doc);
  return tenonJoints(flatDocument(doc)).flatMap((j) => {
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    return t.pinDiameter !== undefined || r.pinDiameter !== undefined ? [{ name: a.name, state: roundPin(a, t, b, r)?.state }] : [];
  });
};
const FR: Omit<RoundPinSpec, 'depth'> = { diameter: 0.25, at: 0.75, draw: 0, across: 'width', from: 'max' };
const depthFor = (doc: SloydDocument, s: Omit<RoundPinSpec, 'depth'>, pad = 1 / 16) => {
  const row = { ...rowOf(doc, legNamed(doc, 'Front right')), pinDiameter: s.diameter, pinAt: s.at, pinAcross: s.across, pinFrom: s.from };
  return Math.ceil((socketPinFarWall(seatOf(doc), row)! + s.diameter + pad) * 16) / 16;
};
/** The stool, its sockets bored and Front right's closure (Front right + Back left) pinned, stopped. */
function pinnedStool(): SloydDocument {
  const d = bore(stoolDocument());
  return ok(roundPinPlan(d, legNamed(d, 'Front right').id, tenonId(d, 'Front right'), { ...FR, depth: depthFor(d, FR) }));
}
const s = () => useStore.getState();
const load = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const pinKeys = (x: object) => Object.fromEntries(Object.entries(x).filter(([k]) => k.startsWith('pin')));
const tenonPin = (doc: SloydDocument, n: string) => pinKeys(builtTenons(legNamed(doc, n))[0]!);
const rowPin = (doc: SloydDocument, n: string) => pinKeys(seatOf(doc).holes.find((r) => r.id === rowIdOf(n))!);
let rowIds = new Map<string, string>();
const rowIdOf = (n: string) => rowIds.get(n)!;

describe('a seat thickness edit, then Bore leg sockets again (spec test 1)', () => {
  beforeEach(() => {
    const d = pinnedStool();
    rowIds = new Map(['Front right', 'Back left'].map((n) => [n, rowOf(d, legNamed(d, n)).id]));
    load(d);
  });

  it('the closure reads pinned with no re-pick, the tenons\' pin keys unchanged, one undo returns the post-edit document', () => {
    const d0 = s().doc;
    expect(states(d0).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const fr0 = tenonPin(d0, 'Front right'), bl0 = tenonPin(d0, 'Back left');
    expect(s().updateBoard(seatOf(d0).id, { thickness: 1.75 })).toBeUndefined();
    const edited = s().doc;
    expect(states(edited)).toEqual([]); // every leg unseated: the sockets are stale
    expect(s().boreLegSockets(seatOf(edited).id, 1, true)).toBeNull();
    const after = s().doc;
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    // The pin's place on the leg exactly; its angles recomputed by the writer, so to 1e-9 (float noise in the 14th digit).
    for (const [n, k0] of [['Front right', fr0], ['Back left', bl0]] as const) {
      const k1 = tenonPin(after, n);
      expect(Object.keys(k1).sort()).toEqual(Object.keys(k0).sort());
      for (const key of Object.keys(k0)) {
        if (typeof k0[key] === 'number') expect(k1[key] as number).toBeCloseTo(k0[key] as number, 9);
        else expect(k1[key]).toBe(k0[key]);
      }
    }
    s().undo();
    expect(s().doc).toBe(edited);
  });
});

describe('a seat width edit moves the pinned edge away: the side\'s stop (spec test 2, P4)', () => {
  beforeEach(() => {
    const d = pinnedStool();
    rowIds = new Map(['Front right', 'Back left'].map((n) => [n, rowOf(d, legNamed(d, n)).id]));
    load(d);
  });

  it('width 14" → 15", then Bore again: Front right pinned at the stop for the stored pin, not the typed depth', () => {
    const d0 = s().doc;
    const typed = rowPin(d0, 'Front right').pinDepth;
    s().updateBoard(seatOf(d0).id, { width: 15 });
    expect(s().boreLegSockets(seatOf(s().doc).id, 1, true)).toBeNull();
    const after = s().doc;
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const depth = rowPin(after, 'Front right').pinDepth;
    expect(depth).not.toBe(typed);
    const view = roundPinView(after, legNamed(after, 'Front right').id, tenonId(after, 'Front right'))!;
    expect(depth).toBe(view.sides.find((x) => x.across === 'width' && x.from === 'max')!.stoppedLength);
  });
});

describe('what the button did not break is left alone (spec test 3, D2)', () => {
  it('a joint seated and misaligned before the button keeps its keys through a re-bore at a new diameter', () => {
    const d = pinnedStool();
    const ids = new Set(['Front right', 'Back left'].map((n) => rowOf(d, legNamed(d, n)).id));
    const skewed = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Seat'
      ? { ...b, holes: b.holes.map((r) => (ids.has(r.id) ? { ...r, pinAt: r.pinAt! + 1 / 8 } : r)) } : b)));
    expect(states(skewed).map((x) => x.state)).toEqual(['misaligned', 'misaligned']);
    load(skewed);
    expect(s().boreLegSockets(seatOf(skewed).id, 7 / 8, true)).toBeNull();
    const after = s().doc;
    expect(after).not.toBe(skewed);
    for (const n of ['Front right', 'Back left']) {
      expect(tenonPin(after, n)).toEqual(tenonPin(skewed, n));
      expect(pinKeys(seatOf(after).holes.find((r) => ids.has(r.id) && isSocketOf(seatOf(after), r, legNamed(after, n)))!))
        .toEqual(pinKeys(seatOf(skewed).holes.find((r) => ids.has(r.id) && isSocketOf(seatOf(skewed), r, legNamed(skewed, n)))!));
    }
    expect(states(after).map((x) => x.state)).toEqual(['misaligned', 'misaligned']);
  });

  it('a pinned joint whose row the re-bore did not touch keeps its keys byte for byte', () => {
    const d = pinnedStool();
    rowIds = new Map(['Front right', 'Back left'].map((n) => [n, rowOf(d, legNamed(d, n)).id]));
    load(d);
    s().updateBoard(seatOf(d).id, { width: 15 }); // moves the max edge: Front right's and Front left's sockets go stale
    const edited = s().doc;
    expect(states(edited).map((x) => x.name)).toEqual(['Back left']);
    const bl = seatOf(edited).holes.find((r) => r.id === rowIdOf('Back left'))!;
    expect(s().boreLegSockets(seatOf(edited).id, 1, true)).toBeNull();
    const after = s().doc;
    expect(seatOf(after).holes.find((r) => r.id === rowIdOf('Back left'))).toBe(bl);
    expect(tenonPin(after, 'Back left')).toEqual(tenonPin(edited, 'Back left'));
  });
});

describe('P5 (A): a re-pin refused on both depths is skipped, the re-bore written (spec test 4)', () => {
  it('a seat thinned under the pin: the sockets re-bored, the pin keys untouched, misaligned', () => {
    const d = pinnedStool();
    const thin = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, thickness: 0.875 } : b)));
    const rebored = bore(thin);
    const fr = legNamed(rebored, 'Front right').id, t = tenonId(rebored, 'Front right');
    // The refusal first (so the test cannot pass for the wrong reason): the stored depth and the side's stop alike.
    const view = roundPinView(rebored, fr, t)!;
    const tp = builtTenons(legNamed(rebored, 'Front right'))[0]!;
    expect(tp.pinAt).toBeDefined();
    const side = view.sides.find((x) => x.across === 'width' && x.from === 'max');
    for (const depth of [view.stored!.depth, side?.stoppedLength]) {
      // The pin as the follow takes it: kept on the leg, `FR.at` from the seat's underside (the face the tenon enters, unmoved).
      expect(typeof roundPinPlan(rebored, fr, t, { ...view.stored!, at: FR.at, draw: 0, depth })).toBe('string');
    }
    const out = followSocketPins(thin, rebored);
    expect(out).toBe(rebored);
    expect(states(out).map((x) => x.state)).toEqual(['misaligned', 'misaligned']);
  });
});

describe('no pins anywhere (spec test 5, inv 4)', () => {
  it('the result is the re-bore\'s own document', () => {
    const d = bore(stoolDocument());
    const thick = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, thickness: 1.75 } : b)));
    const rebored = bore(thick);
    expect(rebored).not.toBe(thick);
    expect(followSocketPins(thick, rebored)).toBe(rebored);
  });
});
