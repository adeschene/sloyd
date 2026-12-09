import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument, worldParts } from '../document/document';
import type { Board, HoleRow, ProfileCut, ShapedBoard, SloydDocument } from '../document/document';
import { BUILT_IN_BAND_ID } from '../document/bandModel';
import { sharedOf } from '../document/links';
import { chiralAngled } from '../document/turnFixtures';
import { cornerCurve } from '../document/curves';

/**
 * fu 672: a shape-mate's patch carries only what moves its min corner (`posture` and the three sizes), never a feature
 * list. Each mate lowers its patch through its OWN flip, so a feature list sent to a mate across a mirror wrote a
 * different list to the same Shape than the target did: `applyWorldEdits: disagreeing edits`. Holes, cuts, angle cuts and
 * curves each have a hand (a chiral fixture), so a reflection shows up.
 */
const s = () => useStore.getState();
const HOLE: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min',
  station: 3, count: 2, pitch: 4, acrossFrom: 'min', inset: 1.5 };
// A stopped roundover on the width-min side, 2" to 8" from the length min end, and a band on the length max end: both have a
// hand along the length (the mirror's axis for a flat rail).
const PROFILE: ProfileCut = { id: 'p1', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face',
  run: { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 2 }, end: { side: { across: 'width', from: 'min' }, from: 'min', at: 8 } } };
const part = (): Board => ({ ...chiralAngled('flat'), holes: [HOLE], curves: [{ id: 'k1', ...cornerCurve({ through: 'thickness', uFrom: 'max', vFrom: 'max', radius: 1 }) }],
  profiles: [PROFILE], bands: [{ side: { across: 'length', from: 'max' }, type: BUILT_IN_BAND_ID }] });
const mirroredDoc = (): SloydDocument => ({
  ...createDocument('Mirrored'),
  shapes: [{ id: 's1', ...sharedOf(part()) }],
  boards: [
    { id: 'a', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
    { id: 'b', name: 'Right', position: [40, 0, 0], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
  ],
});
const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

describe('fu 672: a feature list through updateBoard on a mirrored link', () => {
  const edits: [string, (b: Board) => Partial<Board>][] = [
    ['holes', (b) => ({ holes: b.holes.map((r) => ({ ...r, diameter: 0.375 })) })],
    ['cuts', (b) => ({ cuts: b.cuts.map((c) => (c.id === 'c1' ? { ...c, depth: 0.25 } : c)) })],
    ['angleCuts', (b) => ({ angleCuts: b.angleCuts.filter((c) => c.id !== 'a2') })],
    // The corner's radius 1 → 1-1/4 (a new corner, so the outline changes with it).
    ['curves', (b) => ({ curves: b.curves.map((c) => ({ ...c, ...cornerCurve({ through: c.through, uFrom: c.uFrom, vFrom: c.vFrom, radius: 1.25 }) })) })],
    ['profiles', (b) => ({ profiles: b.profiles.map((p) => ({ ...p, size: 0.375 })) })],
    ['bands', (b) => ({ bands: [...b.bands, { side: { across: 'width', from: 'max' }, type: BUILT_IN_BAND_ID }] })],
  ];
  for (const [key, make] of edits) {
    for (const who of ['a', 'b']) {
      it(`${key} on ${who === 'b' ? 'the MIRRORED' : 'the unmirrored'} user: one entry, the edited user reads it, the mate agrees, nothing moves`, () => {
        s().replaceDocument(mirroredDoc());
        const mate = who === 'a' ? 'b' : 'a';
        const patch = make(occ(who));
        const matePos = occ(mate).position;
        const mateBefore = (occ(mate) as unknown as Record<string, unknown>)[key];
        const n = s().past.length;
        expect(() => s().updateBoard(who, patch)).not.toThrow();
        expect(s().past.length).toBe(n + 1);
        const read = (occ(who) as unknown as Record<string, unknown[]>)[key]!;
        const sent = (patch as Record<string, unknown[]>)[key]!;
        // Bands are stored in a canonical side order, so they are compared as a set.
        if (key === 'bands') expect(read).toEqual(expect.arrayContaining(sent)), expect(read).toHaveLength(sent.length);
        else expect(read).toEqual(sent);
        // One Shape, so the mate reads the edit through its own flip; it moved nothing.
        expect((occ(mate) as unknown as Record<string, unknown>)[key]).not.toEqual(mateBefore);
        expect(occ(mate).position).toEqual(matePos);
      });
    }
  }
});

/**
 * fu 1002: the TARGET path. A feature list sent to BOTH users of a mirrored link at once (`updateBoards(['a', 'b'], …)`) made each a
 * target with the full world patch; each lowered it through its own flip and the write-back threw `disagreeing edits`. One target
 * per Shape carries the shared keys (the FIRST in the ids' order); a later one gets its own fields and `MATE_KEYS` only, as a mate.
 */
describe('fu 1002: a feature list sent to both users of a mirrored link', () => {
  const edits: [string, (b: Board) => Partial<Board>][] = [
    ['holes', (b) => ({ holes: b.holes.map((r) => ({ ...r, diameter: 0.375 })) })],
    ['cuts', (b) => ({ cuts: b.cuts.map((c) => (c.id === 'c1' ? { ...c, depth: 0.25 } : c)) })],
    ['angleCuts', (b) => ({ angleCuts: b.angleCuts.filter((c) => c.id !== 'a2') })],
    ['profiles', (b) => ({ profiles: b.profiles.map((p) => ({ ...p, size: 0.375 })) })],
  ];
  for (const [key, make] of edits) {
    for (const order of [['a', 'b'], ['b', 'a']]) {
      it(`${key}, ids ${order.join(', ')}: one entry, the FIRST id reads what was sent, the other agrees through its flip`, () => {
        s().replaceDocument(mirroredDoc());
        const [first, second] = order;
        const patch = make(occ(first));
        const pos = [occ('a').position, occ('b').position];
        const n = s().past.length;
        expect(() => s().updateBoards(order, patch)).not.toThrow();
        expect(s().past.length).toBe(n + 1);
        expect((occ(first) as unknown as Record<string, unknown>)[key]).toEqual((patch as Record<string, unknown>)[key]);
        // Still one Shape: the second user reads the same stored list through its own flip.
        expect(s().doc.shapes).toHaveLength(1);
        expect((occ(second) as unknown as Record<string, unknown>)[key]).not.toEqual((patch as Record<string, unknown>)[key]);
        expect([occ('a').position, occ('b').position]).toEqual(pos);
      });
    }
  }
  it('a shared field with a feature list: lands once, both users read it', () => {
    s().replaceDocument(mirroredDoc());
    const patch = { material: 'oak', holes: occ('a').holes.map((r) => ({ ...r, diameter: 0.375 })) };
    expect(() => s().updateBoards(['a', 'b'], patch)).not.toThrow();
    expect(occ('a').material).toBe('oak');
    expect(occ('b').material).toBe('oak');
    expect(occ('a').holes).toEqual(patch.holes);
  });
});
