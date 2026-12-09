import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument, worldParts } from '../document/document';
import type { Board, HoleRow, ShapedBoard, SloydDocument } from '../document/document';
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
const part = (): Board => ({ ...chiralAngled('flat'), holes: [HOLE], curves: [{ id: 'k1', ...cornerCurve({ through: 'thickness', uFrom: 'max', vFrom: 'max', radius: 1 }) }] });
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
        expect((occ(who) as unknown as Record<string, unknown>)[key]).toEqual((patch as Record<string, unknown>)[key]);
        // One Shape, so the mate reads the edit through its own flip; it moved nothing.
        expect((occ(mate) as unknown as Record<string, unknown>)[key]).not.toEqual(mateBefore);
        expect(occ(mate).position).toEqual(matePos);
      });
    }
  }
});
