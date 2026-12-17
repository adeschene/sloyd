import { beforeEach, describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { halfTurnInPlace, mirrorPart } from './frames';
import { mirrorHoleRow } from './holes';
import { roundPin, tenonJoints } from './tenonJoints';
import { socketPinHole } from './socketPins';
import { defaultRoundPin, roundPinPlan } from './roundPinPlan';
import { isSocketOf, socketPlan } from './legSockets';
import { stretcherPlan, refitPlan } from './stretchers';
import { clearedSquareStoolDocument, stoolDocument } from './stoolFixture';
import { stretchPlan } from './stretch';
import { tenonsOf, withTenons } from './roundTenons';
import { keptWhole } from './leanKeep';
import { toWorld } from './snapPoints';
import { useStore } from '../store/store';
import type { Board, HoleRow, RoundTenon, SloydDocument } from './types';

// fu 1099 (d), round pins spec R8: every carry keeps a pin's keys, and a pinned joint pinned.

const ROW: HoleRow = {
  id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 1,
};
const T: RoundTenon = { id: 't', end: 'min', diameter: 1, length: 1.25 };
const SPEC = { diameter: 0.25, at: 0.5, draw: 0, across: 'width', from: 'min' } as const;
const rootIds = (doc: SloydDocument) => [...doc.boards.map((b) => b.id), ...doc.instances.map((i) => i.id)];
const ok = <D,>(p: D | string | null): D => { if (p === null || typeof p === 'string') throw new Error(String(p)); return p; };
function pinnedPair(): SloydDocument {
  const d = migrateDocument({
    ...createDocument('Pair'),
    boards: [
      createBoard({ id: 'post', name: 'Post', length: 20, width: 2, thickness: 2, position: [0, 0, 0], holes: [ROW] }),
      createBoard({ id: 'rung', name: 'Rung', length: 10, width: 2, thickness: 2, position: [18.75, 0, 0], tenons: [T] }),
    ],
  });
  return ok(roundPinPlan(d, 'rung', 't', SPEC));
}
const states = (d: SloydDocument) => {
  const f = flatDocument(d);
  return tenonJoints(f).map((j) => {
    const a = f.boards[j.a]!, b = f.boards[j.b]!;
    return roundPin(a, a.tenons!.find((t) => t.id === j.tenon)!, b, b.holes.find((r) => r.id === j.row)!)?.state;
  });
};
const part = (d: SloydDocument, id: string) => worldParts(d).find((b) => b.id === id)!;
const pinKeys = (x: object) => Object.fromEntries(Object.entries(x).filter(([k]) => k.startsWith('pin')));
const entry = (b: Board, r: HoleRow) => { const h = socketPinHole(b, r)!; return toWorld(b, { length: h.centre[0], width: h.centre[1], thickness: h.centre[2] }); };

describe('mirrors and turns (spec R8, Review Focus 4)', () => {
  it('a row mirrored along its pin\'s dimension enters from the other side; along any other it keeps its side', () => {
    const r: HoleRow = { ...ROW, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width', pinFrom: 'min' };
    expect(mirrorHoleRow(r, 'width').pinFrom).toBe('max');
    expect(mirrorHoleRow(r, 'thickness').pinFrom).toBe('min');
    expect(mirrorHoleRow(r, 'length').pinFrom).toBe('min');
  });

  it('the socket part turned half a turn in place (the same wood): its pin enters at the same world point, still pinned', () => {
    const d = pinnedPair();
    const post = part(d, 'post');
    const turned = halfTurnInPlace(post);
    expect(entry(turned, turned.holes[0]!).map((v) => +v.toFixed(9))).toEqual(entry(post, post.holes[0]!).map((v) => +v.toFixed(9)));
    expect(states(mapWorld(d, (w) => w.map((b) => (b.id === 'post' ? turned : b))))).toEqual(['pinned']);
  });

  it('both parts mirrored (a mirrored assembly) stay pinned', () => {
    const d = pinnedPair();
    expect(states(mapWorld(d, (w) => w.map((b) => mirrorPart(b))))).toEqual(['pinned']);
  });
});

describe('the store\'s field edits keep the pin keys (spec R8)', () => {
  const s = () => useStore.getState();
  beforeEach(() => useStore.setState({ doc: pinnedPair(), selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false }));

  it('a tenon\'s length edit', () => {
    const t = tenonsOf(part(s().doc, 'rung'))[0]!;
    const { id: _i, ...rest } = t;
    expect(s().updateTenon('rung', 't', { ...rest, length: 1.375 })).toBeNull();
    expect(pinKeys(tenonsOf(part(s().doc, 'rung'))[0]!)).toEqual(pinKeys(t));
    expect(pinKeys(t)).not.toEqual({});
  });

  it('a row\'s depth edit', () => {
    const r = part(s().doc, 'post').holes[0]!;
    const { id: _i, ...rest } = r;
    expect(s().updateHoleRow('post', 's', { ...rest, depth: 1.75 })).toBeNull();
    expect(pinKeys(part(s().doc, 'post').holes[0]!)).toEqual(pinKeys(r));
  });
});

describe('re-bores and re-fits keep the pin keys of what they replace (spec R8)', () => {
  // Bore leg sockets serves LEANING legs only, and a leaning part takes no pin (spec R7): a pinned leg meets it only when it is
  // leaned after pinning. So the stool's raked legs are socketed and tenoned, then their pin keys written as stored.
  const apply = (d: SloydDocument, seatId: string, p: Exclude<ReturnType<typeof socketPlan>, string>) => mapWorld(d, (w) => w.map((b) => {
    const l = p.legs?.find((e) => e.id === b.id);
    return b.id === seatId ? { ...b, holes: p.holes } : l ? { ...b, ...l.patch } : b;
  }));
  function stoolPinned(): { d: SloydDocument; seatId: string } {
    const d0 = stoolDocument();
    const seatId = worldParts(d0).find((b) => b.name === 'Seat')!.id;
    const d1 = apply(d0, seatId, ok(socketPlan(d0, seatId, 1, true)));
    const d = mapWorld(d1, (w) => w.map((b) => (b.id === seatId
      ? { ...b, holes: b.holes.map((r) => ({ ...r, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'length' as const, pinFrom: 'min' as const })) }
      : tenonsOf(b).length > 0 ? withTenons(b, tenonsOf(b).map((t) => ({ ...t, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width' as const }))) : b)));
    return { d, seatId };
  }

  it('Tenon the legs again, reamed: every socket re-bored and every tenon re-fit keeps its pin keys', () => {
    const { d, seatId } = stoolPinned();
    const after = apply(d, seatId, ok(socketPlan(d, seatId, 1, true, undefined, 4)));
    const rows = part(after, seatId).holes;
    expect(rows.length).toBe(4);
    expect(rows.map((r) => r.taper)).toEqual([4, 4, 4, 4]);
    expect(rows.map(pinKeys)).toEqual(part(d, seatId).holes.map(pinKeys));
    const legs = worldParts(after).filter((b) => tenonsOf(b).length > 0);
    expect(legs.map((b) => pinKeys(tenonsOf(b)[0]!))).toEqual(legs.map(() => ({ pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width' })));
  });

  it('a copy\'s seat re-bored by following its rows (`follow`, reamed) keeps them', () => {
    const { d, seatId } = stoolPinned();
    const seat = part(d, seatId);
    const follow = new Map(worldParts(d).filter((b) => tenonsOf(b).length > 0)
      .map((leg) => [leg.id, seat.holes.find((r) => isSocketOf(seat, r, leg))!.id] as const));
    expect(follow.size).toBe(4);
    const after = apply(d, seatId, ok(socketPlan(d, seatId, 1, false, follow, 4)));
    expect(part(after, seatId).holes.map((r) => r.taper)).toEqual([4, 4, 4, 4]);
    expect(part(after, seatId).holes.map(pinKeys)).toEqual(seat.holes.map(pinKeys));
  });

  it('a re-bore at another diameter alone (in place) keeps them too', () => {
    const { d, seatId } = stoolPinned();
    const after = apply(d, seatId, ok(socketPlan(d, seatId, 0.875, true)));
    expect(part(after, seatId).holes.map(pinKeys)).toEqual(part(d, seatId).holes.map(pinKeys));
  });

  it('Fit the stretcher again re-bores its sockets: their pin keys kept, the rung still pinned', () => {
    const doc0 = clearedSquareStoolDocument();
    const name = (d: SloydDocument, n: string) => worldParts(d).find((b) => b.name === n)!;
    const p = ok(stretcherPlan(doc0, [name(doc0, 'Front right').id, name(doc0, 'Front left').id], { height: 6, size: 1, diameter: 5 / 8 }));
    let doc: SloydDocument = { ...doc0, boards: [...doc0.boards, p.rung] };
    for (const e of p.legs) doc = mapWorld(doc, (w) => w.map((b) => (b.id === e.id ? { ...b, holes: e.holes } : b)));
    const rungId = p.rung.id;
    for (const t of tenonsOf(part(doc, rungId))) doc = ok(roundPinPlan(doc, rungId, t.id, ok(defaultRoundPin(doc, rungId, t.id, IMPERIAL))));
    const rows0 = ['Front right', 'Front left'].map((n) => name(doc, n).holes.at(-1)!);
    expect(rows0.every((r) => r.pinDiameter !== undefined)).toBe(true);
    // A taper typed on the rung's tenons: Fit again re-bores each socket in place (fu 1099 (a)).
    const typed = mapWorld(doc, (w) => w.map((b) => (b.id !== rungId ? b : withTenons(b, tenonsOf(b).map((t) => ({ ...t, taper: 6 }))))));
    const r = ok(refitPlan(typed, rungId));
    const after = mapWorld(typed, (w) => w.map((b) => {
      const rr = r.rungs.find((e) => e.id === b.id), l = r.legs.find((e) => e.id === b.id);
      return rr || l ? { ...b, ...(rr ? rr.patch : {}), ...(l ? { holes: l.holes } : {}) } : b;
    }));
    const rows = ['Front right', 'Front left'].map((n) => name(after, n).holes.at(-1)!);
    expect(rows.map((x) => x.taper)).toEqual([6, 6]);
    expect(rows.map(pinKeys)).toEqual(rows0.map(pinKeys));
  });
});

describe('the stretch and Refine (spec R8)', () => {
  it('a stretch past the joint moves the rung\'s far end only: still pinned', () => {
    const d = pinnedPair();
    const sp = stretchPlan(d, rootIds(d), 0, 40, 25);
    if (sp === null || 'refused' in sp) throw new Error(JSON.stringify(sp));
    expect(states(sp.doc)).toEqual(['pinned']);
    expect(pinKeys(part(sp.doc, 'post').holes[0]!)).toEqual(pinKeys(part(d, 'post').holes[0]!));
  });

  it('Refine keeps a pinned part whole: the design form has no word for a pin', () => {
    const d = pinnedPair();
    expect(keptWhole(part(d, 'rung'))).toBe(true);
    expect(keptWhole(part(d, 'post'))).toBe(true);
  });
});
