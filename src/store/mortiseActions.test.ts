import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument, worldParts } from '../document/document';
import type { Board, Dovetail, HoleRow, Mortise, RectTenon, SloydDocument } from '../document/document';
import { mortisesOf } from '../document/mortises';
import { rectTenonFaults, rectTenonsOf } from '../document/rectTenons';
import { MORTISE_MEETS_RECT, mortiseFaultText } from '../document/rectTenonText';
import { withDovetails } from '../document/dovetailModel';
import { tenonStoolDocument } from '../document/apronTenonsFixture';

/** Hand-placed tenons Task 4 (spec §4): Add mortise and mortise edits; every refusal before `edit()`, one undo entry. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const post = (over: Partial<Board> = {}) => createBoard({ id: 'p', name: 'Leg', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', ...over });
const docOf = (...boards: Board[]): SloydDocument => ({ ...createDocument('T'), boards });
const part = (id = 'p') => worldParts(s().doc).find((b) => b.id === id)!;
/** A sound 2 x 1/4 x 1 mortise on the thickness face. */
const M = { face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 12, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 } as const;
const stored = (over: Partial<Mortise> = {}): Mortise => ({ id: 'm', ...M, ...over });
const bore: HoleRow = { id: 'h', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 20, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 };
const E = { station: 12, inset: 0.75, long: 2, short: 0.25, depth: 1 };

beforeEach(() => setup(docOf(post())));

describe('addMortise (spec §4)', () => {
  it('stores the mortise with no slope or twist keys; one undo entry restores the document', () => {
    const before = structuredClone(s().doc);
    expect(s().addMortise('p', M)).toBeNull();
    const m = mortisesOf(part())[0]!;
    expect(m).toEqual({ id: expect.any(String), ...M });
    expect(Object.keys(m).filter((k) => ['tiltAlong', 'tiltAcross', 'twist'].includes(k))).toEqual([]);
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('refuses each MortiseFault kind with its words, before edit()', () => {
    expect(s().addMortise('p', { ...M, long: 0 })).toBe(mortiseFaultText('size'));
    expect(s().addMortise('p', { ...M, inset: 0.1 })).toBe(mortiseFaultText('off-flat')); // mouth past the edge
    expect(s().addMortise('p', { ...M, depth: 1.5 })).toBe(mortiseFaultText('breaks-out')); // to the far face
    setup(docOf(post({ holes: [bore] })));
    expect(s().addMortise('p', { ...M, station: 19.5, inset: 0.75 })).toBe(mortiseFaultText('meets'));
    expect(s().past.length).toBe(0);
    expect(mortisesOf(part())).toEqual([]);
  });

  it('refuses when it reaches the part\'s own rectangular tenon, which is still built after', () => {
    const t: RectTenon = { id: 't', end: 'max', length: 1, width: 1, widthFrom: 'min', widthInset: 0.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.5 };
    setup(docOf(post({ rectTenons: [t] })));
    expect(rectTenonFaults(part(), t)).toEqual([]);
    expect(s().addMortise('p', { ...M, station: 27.2, long: 0.5 })).toBe(MORTISE_MEETS_RECT);
    expect(s().past.length).toBe(0);
    expect(mortisesOf(part())).toEqual([]);
    expect(rectTenonsOf(part())).toEqual([t]);
    expect(rectTenonFaults(part(), t)).toEqual([]);
  });

  it('a tenon that already has a kept clear fault still refuses a NEW collision (code review S3: faults compared by hit)', () => {
    const t: RectTenon = { id: 't', end: 'max', length: 1, width: 1, widthFrom: 'min', widthInset: 0.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.5 };
    // A bore from the far face into the tenon's zone: a fault the tenon KEEPS (it was there first).
    const far: HoleRow = { ...bore, id: 'k', from: 'max', station: 27.75, depth: 0.5 };
    setup(docOf(post({ rectTenons: [t], holes: [far] })));
    expect(rectTenonFaults(part(), t)).toContain('clear');
    // A mortise from the near face into the same zone, clear of the bore: on a clean tenon it is refused, so here too.
    const near = { ...M, station: 27.2, long: 0.5, depth: 0.5 };
    expect(s().addMortise('p', near)).toBe(MORTISE_MEETS_RECT);
    expect(s().past.length).toBe(0);
    expect(mortisesOf(part())).toEqual([]);
  });

  it('a stale id does nothing; refused while exploded and while gesturing', () => {
    expect(s().addMortise('gone', M)).toBeNull();
    useStore.setState({ explode: 1 });
    expect(s().addMortise('p', M)).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().addMortise('p', M)).toBeNull();
    expect(s().past.length).toBe(0);
    expect(mortisesOf(part())).toEqual([]);
  });
});

describe('updateMortise (spec §4)', () => {
  it('changes station, inset and size; one undo entry restores the document', () => {
    setup(docOf(post({ mortises: [stored()] })));
    const before = structuredClone(s().doc);
    expect(s().updateMortise('p', 'm', { ...E, station: 14, depth: 0.75 })).toBeNull();
    expect(mortisesOf(part())[0]).toEqual(stored({ station: 14, depth: 0.75 }));
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('a no-op pushes no entry; a stale id is null', () => {
    setup(docOf(post({ mortises: [stored()] })));
    expect(s().updateMortise('p', 'm', E)).toBeNull();
    expect(s().updateMortise('p', 'gone', { ...E, station: 3 })).toBeNull();
    expect(s().past.length).toBe(0);
  });

  it('an edit that ADDS a fault refuses; one that keeps a kept fault succeeds', () => {
    setup(docOf(post({ mortises: [stored()] })));
    expect(s().updateMortise('p', 'm', { ...E, long: 0 })).toBe(mortiseFaultText('size'));
    expect(s().updateMortise('p', 'm', { ...E, depth: 1.5 })).toBe(mortiseFaultText('breaks-out'));
    expect(s().past.length).toBe(0);
    // A KEPT breaks-out fault (loaded state): moving it along without adding a kind is allowed.
    setup(docOf(post({ mortises: [stored({ depth: 1.5 })] })));
    expect(s().updateMortise('p', 'm', { ...E, depth: 1.5, station: 14 })).toBeNull();
    expect(mortisesOf(part())[0]!.station).toBe(14);
    expect(s().past.length).toBe(1);
  });

  it('refuses an edit into the part\'s rectangular tenon', () => {
    const t: RectTenon = { id: 't', end: 'max', length: 1, width: 1, widthFrom: 'min', widthInset: 0.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.5 };
    setup(docOf(post({ rectTenons: [t], mortises: [stored()] })));
    expect(s().updateMortise('p', 'm', { ...E, station: 27.2, long: 0.5 })).toBe(MORTISE_MEETS_RECT);
    expect(s().past.length).toBe(0);
  });

  it('an Add-apron mortise keeps its slopes and twist when its station changes (Review Focus 4)', () => {
    setup(tenonStoolDocument());
    const leg = worldParts(s().doc).find((b) => b.name === 'Front right')!;
    const cur = mortisesOf(leg).find((m) => m.tiltAlong !== undefined && m.tiltAcross !== undefined && m.twist !== undefined)!;
    expect(cur).toBeDefined();
    const err = s().updateMortise(leg.id, cur.id, { station: cur.station + 0.01, inset: cur.inset, long: cur.long, short: cur.short, depth: cur.depth });
    expect(err).toBeNull();
    const now = mortisesOf(worldParts(s().doc).find((b) => b.id === leg.id)!).find((m) => m.id === cur.id)!;
    expect(now.station).toBe(cur.station + 0.01);
    expect(now.tiltAlong).toBe(cur.tiltAlong);
    expect(now.tiltAcross).toBe(cur.tiltAcross);
    expect(now.twist).toBe(cur.twist);
    expect(s().past.length).toBe(1);
  });

  it('final review item 6: an edited tilted mortise keeps the canonical key order, a freshly loaded one\'s (blind and through)', () => {
    setup(tenonStoolDocument());
    const leg = worldParts(s().doc).find((b) => b.name === 'Front right')!;
    const cur = mortisesOf(leg).find((m) => m.tiltAlong !== undefined && m.tiltAcross !== undefined && m.twist !== undefined)!;
    const keysNow = () => {
      const m = mortisesOf(worldParts(s().doc).find((b) => b.id === leg.id)!).find((x) => x.id === cur.id)!;
      const loaded = mortisesOf(worldParts(migrateDocument(JSON.parse(JSON.stringify(s().doc)))).find((b) => b.id === leg.id)!).find((x) => x.id === cur.id)!;
      return [Object.keys(m), Object.keys(loaded)];
    };
    expect(s().updateMortise(leg.id, cur.id, { station: cur.station, inset: cur.inset, long: cur.long, short: cur.short, depth: cur.depth! + 0.01 })).toBeNull();
    const [blind, blindLoaded] = keysNow();
    expect(blind).toEqual(blindLoaded);
    expect(blind).toEqual(['id', 'face', 'from', 'along', 'alongFrom', 'station', 'acrossFrom', 'inset', 'long', 'short', 'depth', 'tiltAlong', 'tiltAcross', 'twist']);
    expect(s().updateMortise(leg.id, cur.id, { station: cur.station, inset: cur.inset, long: cur.long, short: cur.short, through: true })).toBeNull();
    const [thru, thruLoaded] = keysNow();
    expect(thru).toEqual(thruLoaded);
    expect(thru).toContain('through');
  });
});

describe('dovetail zone (spec §4; fu 506)', () => {
  const side = (ms: Mortise[] = []) => withDovetails(createBoard({ id: 'p', name: 'Side', length: 30, width: 5, thickness: 0.75, mortises: ms }),
    [{ id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 } satisfies Dovetail]);
  const D = { face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 29.5, acrossFrom: 'min', inset: 2.5, long: 1, short: 0.25, depth: 0.25 } as const;
  const inZone = (over: Partial<Mortise> = {}): Mortise => ({ id: 'm', ...D, ...over });

  it('Add mortise into the zone refuses; one clear of it succeeds', () => {
    setup(docOf(side()));
    expect(s().addMortise('p', D)).not.toBeNull();
    expect(s().past.length).toBe(0);
    expect(mortisesOf(part())).toEqual([]);
    expect(s().addMortise('p', { ...D, station: 20 })).toBeNull();
    expect(s().past.length).toBe(1);
  });

  it('an edit of a mortise left in the zone succeeds; moving a clear one into the zone refuses', () => {
    setup(docOf(side([inZone()])));
    expect(s().updateMortise('p', 'm', { station: 29.5, inset: 2.5, long: 1, short: 0.25, depth: 0.5 })).toBeNull();
    expect(mortisesOf(part())[0]!.depth).toBe(0.5);
    expect(s().past.length).toBe(1);
    setup(docOf(side([inZone({ station: 20 })])));
    expect(s().updateMortise('p', 'm', { station: 29.5, inset: 2.5, long: 1, short: 0.25, depth: 0.25 })).not.toBeNull();
    expect(s().past.length).toBe(0);
    expect(mortisesOf(part())[0]!.station).toBe(20);
  });
});

describe('Through (through-tenons spec §6.1)', () => {
  const { depth: _d, ...ET } = E;
  const MT = { ...ET, face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', acrossFrom: 'min' } as const;

  it('addMortise with through stores `through: true` and no depth key (the input depth is ignored)', () => {
    const { depth: _dd, ...rest } = M;
    expect(s().addMortise('p', { ...rest, through: true, depth: 0.5 })).toBeNull();
    const m = mortisesOf(part())[0]!;
    expect(m.through).toBe(true);
    expect('depth' in m).toBe(false);
    expect(s().past.length).toBe(1);
  });

  it('addMortise without through stores no through key (never false)', () => {
    expect(s().addMortise('p', M)).toBeNull();
    expect('through' in mortisesOf(part())[0]!).toBe(false);
  });

  it('updateMortise toggling through on stores through and drops depth; off restores the typed depth; each a single undo entry', () => {
    setup(docOf(post({ mortises: [stored()] })));
    expect(s().updateMortise('p', 'm', { ...E, through: true })).toBeNull();
    let m = mortisesOf(part())[0]!;
    expect(m.through).toBe(true);
    expect('depth' in m).toBe(false);
    expect(s().past.length).toBe(1);
    expect(s().updateMortise('p', 'm', { ...E, depth: 0.5 })).toBeNull();
    m = mortisesOf(part())[0]!;
    expect('through' in m).toBe(false);
    expect(m.depth).toBe(0.5);
    expect(s().past.length).toBe(2);
    s().undo();
    expect(mortisesOf(part())[0]!.through).toBe(true);
    s().undo();
    expect(mortisesOf(part())[0]!).toEqual(stored());
  });

  it('a through mortise edit that keeps through is a no-op when nothing else changes, and moves the station otherwise', () => {
    setup(docOf(post({ mortises: [{ id: 'm', ...MT, through: true }] })));
    expect(s().updateMortise('p', 'm', { ...MT, through: true })).toBeNull();
    expect(s().past.length).toBe(0);
    expect(s().updateMortise('p', 'm', { ...MT, station: 14, through: true })).toBeNull();
    expect(mortisesOf(part())[0]!.station).toBe(14);
    expect(s().past.length).toBe(1);
  });

  it('refused while exploded and while gesturing', () => {
    setup(docOf(post({ mortises: [stored()] })));
    useStore.setState({ explode: 0.5 });
    expect(s().updateMortise('p', 'm', { ...E, through: true })).toBeNull();
    expect(s().addMortise('p', { ...M, station: 5, through: true })).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().updateMortise('p', 'm', { ...E, through: true })).toBeNull();
    expect(s().addMortise('p', { ...M, station: 5, through: true })).toBeNull();
    useStore.setState({ gesturing: false });
    expect(mortisesOf(part())).toEqual([stored()]);
    expect(s().past.length).toBe(0);
  });
});

describe('a stepped mortise (haunched tenons spec §4.3, §6.1): a hand edit keeps the step exactly', () => {
  const step = { haunchSide: 'max' as const, haunchLong: 0.5, haunchDepth: 0.5 };

  it('a station / size edit keeps haunchSide, haunchLong and haunchDepth and the canonical key order, and loads back the same', () => {
    setup(docOf(post({ mortises: [stored(step)] })));
    expect(s().updateMortise('p', 'm', { ...E, station: 13, depth: 1.25 })).toBeNull();
    const m = mortisesOf(part())[0]!;
    expect([m.station, m.depth, m.haunchSide, m.haunchLong, m.haunchDepth]).toEqual([13, 1.25, 'max', 0.5, 0.5]);
    expect(Object.keys(m)).toEqual(['id', 'face', 'from', 'along', 'alongFrom', 'station', 'acrossFrom', 'inset', 'long', 'short', 'depth', 'haunchSide', 'haunchLong', 'haunchDepth']);
    const loaded = mortisesOf(worldParts(migrateDocument(JSON.parse(JSON.stringify(s().doc))))[0]!)[0]!;
    expect(Object.keys(loaded)).toEqual(Object.keys(m));
    expect(loaded).toEqual(m);
    // Through on, then off: the step survives both, still in order.
    expect(s().updateMortise('p', 'm', { ...E, station: 13, through: true })).toBeNull();
    expect(Object.keys(mortisesOf(part())[0]!)).toEqual(['id', 'face', 'from', 'along', 'alongFrom', 'station', 'acrossFrom', 'inset', 'long', 'short', 'through', 'haunchSide', 'haunchLong', 'haunchDepth']);
  });

  it('a Depth edit that leaves no room for the step (the step as deep as the mortise) is refused: it ADDS a fault', () => {
    setup(docOf(post({ mortises: [stored(step)] })));
    const before = structuredClone(s().doc);
    // Copy review fu 756 E: the refusal carries the step's own sentence (the wiring passes the trial board and mortise).
    // `addMortise` takes no step key (MortiseInput), so its `mortiseFaultText(fault, trial, added)` can never reach this sentence.
    expect(s().updateMortise('p', 'm', { ...E, depth: 0.5 })).toBe('The haunch slot must be shallower than the mortise.');
    expect(s().doc).toEqual(before);
    expect(s().past.length).toBe(0);
  });
});
