import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from '../document/types';
import { flatDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { isSocketOf, socketPlan, staleSocketOf } from '../document/legSockets';
import { builtTenons, tenonsOf } from '../document/roundTenons';
import { socketPinFarWall } from '../document/socketPins';
import { roundPin, tenonJoints } from '../document/tenonJoints';
import { roundPinPlan, roundPinView, type RoundPinSpec } from '../document/roundPinPlan';
import { turnInstance, setMirrored } from '../document/treeOps';
import { useStore } from './store';
import { partsBounds } from '../document/worldBounds';
import { axisFrame } from '../document/geometry';

const LEGS = ['Front right', 'Front left', 'Back left', 'Back right'];
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
const legNamed = (doc: SloydDocument, n: string) => world(doc).find((b) => b.name === n)!;
const rowOf = (doc: SloydDocument, leg: Board): HoleRow => seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, leg))!;
const tenonId = (doc: SloydDocument, n: string) => builtTenons(legNamed(doc, n))[0]!.id;
const ok = <D,>(p: D | string | null): D => { if (p === null || typeof p === 'string') throw new Error(String(p)); return p; };
/** Bore leg sockets (tenoning the legs) at `diameter`, as a raw document step. */
function bore(doc: SloydDocument, diameter = 1, tenon = true): SloydDocument {
  const seat = seatOf(doc);
  const p = ok(socketPlan(doc, seat.id, diameter, tenon));
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
const FR: Omit<RoundPinSpec, 'depth'> = { diameter: 0.25, at: 0.75, draw: 0, across: 'width', from: 'max' };
const depthFor = (doc: SloydDocument, s: Omit<RoundPinSpec, 'depth'>, pad = 1 / 16) => {
  const row = { ...rowOf(doc, legNamed(doc, 'Front right')), pinDiameter: s.diameter, pinAt: s.at, pinAcross: s.across, pinFrom: s.from };
  return Math.ceil((socketPinFarWall(seatOf(doc), row)! + s.diameter + pad) * 16) / 16;
};
/** The stool, its sockets bored with fitted tenons, Front right's closure (Front right + Back left) pinned, stopped. */
function pinnedStool(): SloydDocument {
  const d = bore(stoolDocument());
  return ok(roundPinPlan(d, legNamed(d, 'Front right').id, tenonId(d, 'Front right'), { ...FR, depth: depthFor(d, FR) }));
}
const s = () => useStore.getState();
const load = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const pinKeys = (x: object) => Object.fromEntries(Object.entries(x).filter(([k]) => k.startsWith('pin')));
/** The leg has a current socket in the seat and no stale one. */
const socketed = (doc: SloydDocument, n: string) => {
  const seat = seatOf(doc), leg = legNamed(doc, n);
  return seat.holes.some((r) => isSocketOf(seat, r, leg)) && staleSocketOf(seat, leg) === null;
};

/** Every leg's pin keys on both halves: its tenon's and its socket row's (the row it is seated in now). */
const pinsOf = (doc: SloydDocument, n: string) => {
  const leg = legNamed(doc, n), row = seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, leg));
  return { tenon: pinKeys(builtTenons(leg)[0]!), row: row ? pinKeys(row) : null, rowId: row?.id };
};
/** The world axis and sign of the face leg `n`'s socket pin enters from (`axisFrame`, the ONE turn table). */
const pinWorldSide = (doc: SloydDocument, n: string) => {
  const seat = seatOf(doc), row = rowOf(doc, legNamed(doc, n));
  const frame = axisFrame(seat);
  const i = frame.findIndex((m) => m.dim === row.pinAcross);
  return [i, (row.pinFrom === 'max' ? 1 : -1) * (frame[i]!.reversed ? -1 : 1)];
};


const byStateAll = (doc: SloydDocument) => {
  const w = world(doc);
  return tenonJoints(flatDocument(doc)).flatMap((j) => {
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    return t.pinDiameter !== undefined || r.pinDiameter !== undefined ? [[a.name, roundPin(a, t, b, r)?.state ?? null]] : [];
  }).sort((p, q) => String(p[0]).localeCompare(String(q[0])));
};
const pinView = (doc: SloydDocument) => LEGS.map((n) => {
  const p = pinsOf(doc, n);
  return [n, p.row?.pinAt ?? null, p.row?.pinAcross !== undefined ? pinWorldSide(doc, n) : null];
});
/** Front left + Back right pinned too, by a second pin (at 0.6), so a leg holding its mirror neighbour's pin reads wrong. */
function distinctPins(): SloydDocument {
  const d = pinnedStool();
  const sp = { ...FR, at: 0.6 };
  return ok(roundPinPlan(d, legNamed(d, 'Front left').id, tenonId(d, 'Front left'), { ...sp, depth: depthFor(d, sp) }));
}

const views = (d: SloydDocument) => JSON.stringify(pinView(d));
function unlinkedPins(): SloydDocument { load(distinctPins()); s().unlinkBoards([legNamed(s().doc, 'Front right').id]); load(s().doc); return s().doc; }


/**
 * fu 1120 (c) residue (`docs/superpowers/specs/2026-12-19-sloyd-assembly-legs-design.md`): an assembly's turn or mirror of LEGS
 * (the seat left out) carries each leg's joint and pin in the same edit. D1: such a leg joins the follow's `moved` set (never
 * re-levelled); D2: its row re-bored where it now stands; D3: the row's pin re-planned along the tenon pin's world line.
 */
const GROUPS: Record<string, string[]> = { 'front pair': ['Front right', 'Front left'], 'all four': LEGS };
/** `d` with the named legs grouped; the document and the group's path. */
function grouped(d: SloydDocument, names: string[]): { doc: SloydDocument; path: string } {
  load(d);
  names.forEach((n, i) => (i === 0 ? s().selectBoard(legNamed(s().doc, n).id) : s().toggleSelected(legNamed(s().doc, n).id)));
  s().groupSelected();
  const path = s().selectedIds[0]!;
  const doc = s().doc;
  load(doc);
  return { doc, path };
}
const boxes = (d: SloydDocument) => JSON.stringify(world(d).map((b) => [b.name, partsBounds([b])]));
const tenonsAll = (d: SloydDocument) => JSON.stringify(LEGS.map((n) => builtTenons(legNamed(d, n))));
const allPinned = (d: SloydDocument) => byStateAll(d).map(([, st]) => st);
const STOOLS = [['linked', distinctPins], ['unlinked', unlinkedPins]] as const;
const pressed = (d: SloydDocument) => { load(d); s().boreLegSockets(seatOf(d).id, 1, true); return s().doc; };

describe('T1: a mirror of grouped legs carries every joint and pin', () => {
  for (const [stool, make] of STOOLS) for (const [g, names] of Object.entries(GROUPS)) {
    it(`${stool}, ${g}: seated, pinned, every pin where it was, the legs where the plain mirror puts them, one undo entry`, () => {
      const { doc: d0, path } = grouped(make(), names);
      s().mirrorAssembly(path, true);
      const d1 = s().doc;
      expect(LEGS.map((n) => [n, socketed(d1, n)])).toEqual(LEGS.map((n) => [n, true]));
      expect(allPinned(d1).every((st) => st === 'pinned')).toBe(true);
      expect(allPinned(d1).length).toBe(allPinned(d0).length);
      expect(views(d1)).toBe(views(d0));
      expect(boxes(d1)).toBe(boxes(setMirrored(d0, path, true)));
      expect(s().past.length).toBe(1);
    });
  }
});

describe('T2: a quarter turn of all four legs carries every joint, as the button would', () => {
  for (const [stool, make] of STOOLS) for (const r of [90, 270] as const) {
    it(`${stool}, ${r}°: seated and pinned with no button; each pin as the plain turn then Bore leg sockets put it`, () => {
      const { doc: d0, path } = grouped(make(), LEGS);
      s().turnAssembly(path, r);
      const d1 = s().doc;
      expect(LEGS.map((n) => [n, socketed(d1, n)])).toEqual(LEGS.map((n) => [n, true]));
      expect(allPinned(d1).every((st) => st === 'pinned')).toBe(true);
      expect(allPinned(d1).length).toBe(allPinned(d0).length);
      expect(s().past.length).toBe(1);
      // The pins' places and world sides equal the plain turn followed by the button (fu 1120 (a)'s rule, the leg's pin line).
      const viaButton = pressed(turnInstance(d0, path, r));
      expect(LEGS.map((n) => pinWorldSide(d1, n))).toEqual(LEGS.map((n) => pinWorldSide(viaButton, n)));
      expect(LEGS.map((n) => rowOf(d1, legNamed(d1, n)).pinAt)).toEqual(LEGS.map((n) => rowOf(viaButton, legNamed(viaButton, n)).pinAt));
    });
  }
});

describe('T3: a half turn with shared diagonal pins writes no pin change', () => {
  for (const [stool, make] of STOOLS) it(stool, () => {
    const { doc: d0, path } = grouped(make(), LEGS);
    s().turnAssembly(path, 180);
    const plain = turnInstance(d0, path, 180);
    expect(JSON.stringify(seatOf(s().doc).holes.map(pinKeys))).toBe(JSON.stringify(seatOf(plain).holes.map(pinKeys)));
    expect(tenonsAll(s().doc)).toBe(tenonsAll(plain));
    expect(allPinned(s().doc).every((st) => st === 'pinned')).toBe(true);
  });
});

/** The unlinked stool with Back left's pin replaced by one at another place: no two diagonal legs share a pin. */
function fourPins(): SloydDocument {
  const d = unlinkedPins();
  s().unlinkBoards([legNamed(d, 'Back left').id]);
  let doc = s().doc;
  const bl = legNamed(doc, 'Back left').id, t = tenonId(doc, 'Back left');
  const stored = roundPinView(doc, bl, t)!.stored!;
  for (const dAt of [1 / 8, -1 / 8, 3 / 16, -3 / 16, 1 / 4, -1 / 4]) {
    const p = roundPinPlan(doc, bl, t, { ...stored, at: stored.at + dAt });
    if (p !== null && typeof p !== 'string') { doc = p; break; }
  }
  expect(rowOf(doc, legNamed(doc, 'Back left')).pinAt).not.toBe(rowOf(doc, legNamed(doc, 'Front right')).pinAt);
  expect(allPinned(doc).every((st) => st === 'pinned')).toBe(true);
  return doc;
}

describe('T4: a half turn with a different pin on every diagonal leg', () => {
  it('pinned (as shipped each leg landed in its diagonal\'s row and read misaligned)', () => {
    const { doc: d0, path } = grouped(fourPins(), LEGS);
    expect(byStateAll(turnInstance(d0, path, 180)).some(([, st]) => st === 'misaligned')).toBe(true);
    s().turnAssembly(path, 180);
    expect(LEGS.map((n) => [n, socketed(s().doc, n)])).toEqual(LEGS.map((n) => [n, true]));
    expect(allPinned(s().doc).every((st) => st === 'pinned')).toBe(true);
  });
});

describe('T5: a lone leg sent off the seat: only the op is written', () => {
  for (const [stool, make] of STOOLS) for (const op of ['90', '180', '270', 'mirror'] as const) {
    it(`${stool}, Front right, ${op}`, () => {
      const { doc: d0, path } = grouped(make(), ['Front right']);
      const plain = op === 'mirror' ? setMirrored(d0, path, true) : turnInstance(d0, path, Number(op) as 90 | 180 | 270);
      if (op === 'mirror') s().mirrorAssembly(path, true); else s().turnAssembly(path, Number(op) as 90 | 180 | 270);
      expect(JSON.stringify(seatOf(s().doc).holes)).toBe(JSON.stringify(seatOf(plain).holes));
      expect(tenonsAll(s().doc)).toBe(tenonsAll(plain));
      expect(boxes(s().doc)).toBe(boxes(plain));
    });
  }
});

describe('T6: the whole stool turned or mirrored equals the plain op', () => {
  for (const op of ['90', 'mirror'] as const) it(op, () => {
    const d = distinctPins();
    const { doc: d0, path } = grouped(d, [...LEGS, 'Seat']);
    const plain = op === 'mirror' ? setMirrored(d0, path, true) : turnInstance(d0, path, 90);
    if (op === 'mirror') s().mirrorAssembly(path, true); else s().turnAssembly(path, 90);
    expect(JSON.stringify(seatOf(s().doc).holes)).toBe(JSON.stringify(seatOf(plain).holes));
    expect(tenonsAll(s().doc)).toBe(tenonsAll(plain));
  });
});

describe('T7: legs outside the group keep their pins (D4)', () => {
  it('the linked front pair mirrored: Back left and Back right untouched', () => {
    const { doc: d0, path } = grouped(distinctPins(), GROUPS['front pair']!);
    s().mirrorAssembly(path, true);
    const d1 = s().doc;
    for (const n of ['Back left', 'Back right']) {
      expect(JSON.stringify(builtTenons(legNamed(d1, n)))).toBe(JSON.stringify(builtTenons(legNamed(d0, n))));
      expect(JSON.stringify(rowOf(d1, legNamed(d1, n)))).toBe(JSON.stringify(rowOf(d0, legNamed(d0, n))));
    }
    expect(JSON.stringify(pinView(d1).slice(2))).toBe(JSON.stringify(pinView(d0).slice(2)));
  });
});

describe('T8: a group whose carried legs would leave one off the seat: only the op is written (D2, review finding 2)', () => {
  for (const [stool, make] of STOOLS) for (const r of [90, 270] as const) {
    it(`${stool}, front pair ${r}°`, () => {
      const { doc: d0, path } = grouped(make(), GROUPS['front pair']!);
      const plain = turnInstance(d0, path, r);
      s().turnAssembly(path, r);
      expect(JSON.stringify(seatOf(s().doc).holes)).toBe(JSON.stringify(seatOf(plain).holes));
      expect(tenonsAll(s().doc)).toBe(tenonsAll(plain));
    });
  }
});

/** The stool without Back right: Front left's pin is its own, and a far face is free (review finding 4). */
function threeLegs(make: () => SloydDocument): SloydDocument {
  load(make());
  s().deleteBoards([legNamed(s().doc, 'Back right').id]);
  const d = s().doc;
  load(d);
  return d;
}
const THREE = ['Front right', 'Front left', 'Back left'];
const sidesOf = (d: SloydDocument, names: string[]) => names.map((n) => [n, pinWorldSide(d, n)]);

describe('T9: a mirror keeps each pin on its world side where it can (the row\'s own side first; review finding 4)', () => {
  for (const [stool, make] of STOOLS) {
    it(`${stool}, no Back right, the front pair mirrored: pinned, every pin's world side as before`, () => {
      const { doc: d0, path } = grouped(threeLegs(make), GROUPS['front pair']!);
      s().mirrorAssembly(path, true);
      const d1 = s().doc;
      expect(THREE.map((n) => socketed(d1, n))).toEqual([true, true, true]);
      expect(allPinned(d1).every((st) => st === 'pinned')).toBe(true);
      expect(sidesOf(d1, THREE)).toEqual(sidesOf(d0, THREE));
    });
  }
});

describe('T10: legs bored without tenons are carried too (review finding 3)', () => {
  for (const r of [90, 270] as const) it(`all four ${r}°: every leg in a current socket, no button`, () => {
    const { path } = grouped(bore(stoolDocument(), 1, false), LEGS);
    s().turnAssembly(path, r);
    expect(LEGS.map((n) => [n, socketed(s().doc, n)])).toEqual(LEGS.map((n) => [n, true]));
    expect(s().past.length).toBe(1);
  });
});

/** The pin's world axis and sign for leg `n`'s socket row (null when unseated or unpinned). */
const sideOf = (d: SloydDocument, n: string) => {
  const r = seatOf(d).holes.find((x) => isSocketOf(seatOf(d), x, legNamed(d, n)));
  if (!r || r.pinAcross === undefined) return null;
  const f = axisFrame(seatOf(d)); const i = f.findIndex((m) => m.dim === r.pinAcross);
  return [i, (r.pinFrom === 'max' ? 1 : -1) * (f[i]!.reversed ? -1 : 1)];
};
/** The stool with legs `del` deleted BEFORE boring (fitted tenons), then Front right pinned across width from `from` at that
 *  side's stop (the final review's fixtures: a far face is free only with the legs gone before the bore). */
function pinFR(del: string[], from: 'min' | 'max'): SloydDocument {
  load(stoolDocument());
  if (del.length) s().deleteBoards(del.map((n) => legNamed(s().doc, n).id));
  const b = bore(s().doc);
  const fr = legNamed(b, 'Front right').id, t = tenonId(b, 'Front right');
  const side = roundPinView(b, fr, t)!.sides.find((x) => x.across === 'width' && x.from === from)!;
  return ok(roundPinPlan(b, fr, t, { ...FR, from, depth: side.stoppedLength }));
}

describe('T11: a far-face pin keeps its world side through a mirror (the row\'s own side first; final review finding 4)', () => {
  it('both back legs gone, Front right pinned from width min, the front pair mirrored', () => {
    const { doc: d0, path } = grouped(pinFR(['Back left', 'Back right'], 'min'), ['Front right', 'Front left']);
    expect(sideOf(d0, 'Front right')).toEqual([2, -1]);
    s().mirrorAssembly(path, true);
    expect(socketed(s().doc, 'Front right')).toBe(true);
    expect(new Map(byStateAll(s().doc) as [string, string][]).get('Front right')).toBe('pinned');
    expect(sideOf(s().doc, 'Front right')).toEqual([2, -1]); // nearest face first: [2, 1]
  });
});

describe('T12: a carried leg standing in its row whose re-pin is refused: the op alone (final review finding 1)', () => {
  it('the linked stool, Front left\'s socket removed, the front pair turned 90°: equals the plain turn', () => {
    let p = pinFR([], 'max');
    const seat = seatOf(p), fl = legNamed(p, 'Front left');
    p = mapWorld(p, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: b.holes.filter((r) => !isSocketOf(seat, r, fl)) } : b)));
    const { doc: d0, path } = grouped(p, ['Front right', 'Front left']);
    const plain = turnInstance(d0, path, 90);
    expect(socketed(plain, 'Front right')).toBe(false); // stale: the button's to mend
    s().turnAssembly(path, 90);
    expect(JSON.stringify(seatOf(s().doc).holes)).toBe(JSON.stringify(seatOf(plain).holes));
    expect(tenonsAll(s().doc)).toBe(tenonsAll(plain));
  });
});
