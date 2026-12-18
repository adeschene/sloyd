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
import { followPins, roundPinPlan, roundPinView, type RoundPinSpec } from './roundPinPlan';
import { useStore } from '../store/store';

// fu 1113 (pin follow spec): the leg follow re-pins every joint the edit broke, through `roundPinPlan`, in the same edit.
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
const legNamed = (doc: SloydDocument, n: string) => world(doc).find((b) => b.name === n)!;
const rowOf = (doc: SloydDocument, leg: Board): HoleRow => seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, leg))!;
const tenonId = (doc: SloydDocument, n: string) => builtTenons(legNamed(doc, n))[0]!.id;
const ok = <D,>(p: D | string | null): D => { if (p === null || typeof p === 'string') throw new Error(String(p)); return p; };
function bore(doc: SloydDocument): SloydDocument {
  const seat = seatOf(doc);
  const p = ok(socketPlan(doc, seat.id, 1, true));
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
/** Every seated joint whose halves store a pin: its tenon part's name and its state. */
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
function pinnedStool(depth?: (d: SloydDocument) => number): SloydDocument {
  const d = bore(stoolDocument());
  return ok(roundPinPlan(d, legNamed(d, 'Front right').id, tenonId(d, 'Front right'), { ...FR, depth: (depth ?? ((x) => depthFor(x, FR)))(d) }));
}
const s = () => useStore.getState();
const load = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const pinKeys = (x: object) => Object.fromEntries(Object.entries(x).filter(([k]) => k.startsWith('pin')));

describe('a rake edit on a pinned staked leg (spec test 1)', () => {
  beforeEach(() => load(pinnedStool()));

  it('every joint of the closure reads pinned after the edit, the tenon\'s pin re-angled, one undo restores it all', () => {
    const before = s().doc;
    expect(states(before).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const t0 = builtTenons(legNamed(before, 'Front right'))[0]!;
    expect(s().setLean([legNamed(before, 'Front right').id], { rake: 9 }, { keepSign: true })).toBeNull();
    const after = s().doc;
    expect(after).not.toBe(before);
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    expect(pinKeys(builtTenons(legNamed(after, 'Front right'))[0]!)).not.toEqual(pinKeys(t0));
    s().undo();
    expect(s().doc).toBe(before);
  });
});

describe('every leg of the stool at once, a splay change (spec test 1, the usual edit)', () => {
  // The stool's four legs lean 8° in both rake and splay (compound: each tenon's pin carries a turn and a tilt); Front right's
  // closure (with Back left) and Front left's (with Back right) are both pinned from the seat's width max side.
  function bothPinned(): SloydDocument {
    const d = pinnedStool();
    const fl = legNamed(d, 'Front left');
    const sp: Omit<RoundPinSpec, 'depth'> = { ...FR };
    const row = { ...rowOf(d, fl), pinDiameter: sp.diameter, pinAt: sp.at, pinAcross: sp.across, pinFrom: sp.from };
    const depth = Math.ceil((socketPinFarWall(seatOf(d), row)! + sp.diameter + 1 / 16) * 16) / 16;
    return ok(roundPinPlan(d, fl.id, tenonId(d, 'Front left'), { ...sp, depth }));
  }
  beforeEach(() => load(bothPinned()));

  it('all four joints read pinned after Splay 8° → 10° on every leg; one undo restores the document exactly', () => {
    const before = s().doc;
    expect(states(before).map((x) => x.state)).toEqual(['pinned', 'pinned', 'pinned', 'pinned']);
    const ids = ['Front right', 'Front left', 'Back left', 'Back right'].map((n) => legNamed(before, n).id);
    expect(s().setLean(ids, { splay: 10 }, { keepSign: true })).toBeNull();
    const after = s().doc;
    expect(after).not.toBe(before);
    for (const n of ['Front right', 'Front left']) {
      const t = builtTenons(legNamed(after, n))[0]!;
      expect(t.pinTurn !== undefined && t.pinTilt !== undefined, n).toBe(true);
    }
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned', 'pinned', 'pinned']);
    s().undo();
    expect(s().doc).toBe(before);
  });
});

describe('P4: a typed stop the new rake leaves short takes the side\'s stop (spec test 2)', () => {
  // Measured: pinned at the tightest stop (far wall + the pin, on the grid: 2-7/8"), a rake 8° → 6° moves the far wall past it.
  beforeEach(() => load(pinnedStool((x) => depthFor(x, FR, 0))));

  it('the stored depth is refused, so the side\'s stop for the stored pin is stored; still pinned', () => {
    const fr = legNamed(s().doc, 'Front right');
    expect(rowOf(s().doc, fr).pinDepth).toBe(2.875);
    expect(s().setLean([fr.id], { rake: 6 }, { keepSign: true })).toBeNull();
    const doc = s().doc;
    expect(states(doc).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const side = roundPinView(doc, fr.id, tenonId(doc, 'Front right'))!.sides.find((x) => x.across === 'width' && x.from === 'max')!;
    expect(rowOf(doc, legNamed(doc, 'Front right')).pinDepth).toBe(side.stoppedLength);
    expect(side.stoppedLength).toBe(3);
  });
});

describe('P5 (A): a re-pin the writer refuses is skipped (spec test 3)', () => {
  // Not reachable through the store on the stool (a level pin from the seat edge crosses any rake under the 45° lean bound, and
  // every stop measured fits), so `followPins` is called on a follow result that unseats the tenon: the leg moved off its socket.
  it('the writer refuses both the stored depth and the side\'s stop; the result is `after` itself, its keys untouched', () => {
    const before = pinnedStool();
    const fr = legNamed(before, 'Front right'), tid = tenonId(before, 'Front right');
    const after = mapWorld(before, (w) => w.map((b) => (b.id === fr.id ? { ...b, position: [b.position[0] + 3, b.position[1], b.position[2]] as [number, number, number] } : b)));
    const spec = roundPinView(before, fr.id, tid)!.stored!;
    expect(typeof roundPinPlan(after, fr.id, tid, spec)).toBe('string');
    expect(typeof roundPinPlan(after, fr.id, tid, { ...spec, depth: undefined })).toBe('string');
    expect(followPins(before, after, [fr.id])).toBe(after);
  });
});

describe('P2: a joint misaligned before the edit is left alone (spec test 4)', () => {
  it('its pin keys are byte for byte as before; it still reads misaligned', () => {
    const pinned = pinnedStool();
    const fr = legNamed(pinned, 'Front right');
    const t = builtTenons(fr)[0]!;
    const broken = mapWorld(pinned, (w) => w.map((b) => (b.id === fr.id ? { ...b, tenons: b.tenons!.map((x) => (x.id === t.id ? { ...x, pinTilt: (x.pinTilt ?? 0) + 3 } : x)) } : b)));
    load(broken);
    expect(states(s().doc).map((x) => x.state)).toEqual(['misaligned', 'misaligned']);
    // The direction is what is off, not the place: the stored pin reads no draw, so a re-pin would be accepted (and would mend it).
    const spec = roundPinView(s().doc, fr.id, t.id)!.stored!;
    expect(spec.draw).toBe(0);
    expect(typeof roundPinPlan(s().doc, fr.id, t.id, spec)).not.toBe('string');
    const keys = (d: SloydDocument) => [pinKeys(builtTenons(legNamed(d, 'Front right'))[0]!), pinKeys(rowOf(d, legNamed(d, 'Front right'))), pinKeys(rowOf(d, legNamed(d, 'Back left')))];
    const k0 = keys(s().doc);
    expect(s().setLean([fr.id], { rake: 9 }, { keepSign: true })).toBeNull();
    expect(keys(s().doc)).toEqual(k0);
    expect(states(s().doc).map((x) => x.state)).toEqual(['misaligned', 'misaligned']);
  });
});

describe('a section edit on a pinned staked leg (spec test 5, amended)', () => {
  // Amended at build (measured): a section edit keeps a joint seated only where the leg follow re-bores its socket (a leaning
  // leg's); a hand-placed straight rung's width edit moves its tenon off the hole, so there is no joint left to re-pin.
  beforeEach(() => load(pinnedStool()));

  it('Front right\'s width 1-1/2" → 1-3/4" keeps the closure pinned, `at` and the typed depth kept', () => {
    const before = s().doc;
    const fr = legNamed(before, 'Front right'), tid = tenonId(before, 'Front right');
    const spec0 = roundPinView(before, fr.id, tid)!.stored!;
    expect(s().updateBoard(fr.id, { width: 1.75 })).toBeUndefined();
    const after = s().doc;
    expect(legNamed(after, 'Front right').width).toBe(1.75);
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const spec1 = roundPinView(after, fr.id, tid)!.stored!;
    expect(spec1.at).toBeCloseTo(spec0.at, 9);
    expect(spec1.depth).toBe(spec0.depth);
  });
});

describe('where the follow does not run, nothing is re-pinned (spec tests 6, 7)', () => {
  beforeEach(() => load(pinnedStool()));

  it('a section edit inside a gesture (a drag) leaves the pins as they were', () => {
    const fr = legNamed(s().doc, 'Front right');
    const k0 = pinKeys(builtTenons(fr)[0]!);
    s().beginGesture();
    s().updateBoard(fr.id, { width: fr.width + 0.25 });
    s().endGesture();
    expect(pinKeys(builtTenons(legNamed(s().doc, 'Front right'))[0]!)).toEqual(k0);
  });

  it('Clear (the lean removed) leaves the pins as they were', () => {
    const fr = legNamed(s().doc, 'Front right');
    const k0 = pinKeys(builtTenons(fr)[0]!);
    expect(s().setLean([fr.id], null)).toBeNull();
    expect(legNamed(s().doc, 'Front right').lean).toBeUndefined();
    expect(pinKeys(builtTenons(legNamed(s().doc, 'Front right'))[0]!)).toEqual(k0);
  });
});
