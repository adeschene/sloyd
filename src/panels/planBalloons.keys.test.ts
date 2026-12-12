import type { Drawing, Seg2 } from '../document/drawing';
import { labelWidth } from './diagramLabels';
import { ISO_MARGIN } from './planLayout';
import { BALLOON_PAD, anchorsFor, balloonNotes, keyAnchorsFor, layoutBalloons } from './planBalloons';

/** fu 667 (hardware balloons spec §3–4): key balloons beside the part balloons. */
const seg = (part: string, a: [number, number], b: [number, number]): Seg2 => ({ part, a, b });
const drawing = (visible: Seg2[]): Drawing => {
  const xs = visible.flatMap((s) => [s.a[0], s.b[0]]);
  const ys = visible.flatMap((s) => [s.a[1], s.b[1]]);
  return { visible, hidden: [], bounds: { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] } };
};
const D = drawing([
  seg('L', [0, 0], [0, 20]), seg('L', [0, 20], [4, 20]),
  seg('R', [40, 0], [40, 10]), seg('R', [36, 10], [40, 10]),
  seg('M', [10, 5], [18, 5]),
]);
const NO_KEYS = { anchors: [], hidden: [] };

describe('keyAnchorsFor', () => {
  it('anchors each placement as a row is anchored; the side is the first visible placement\'s', () => {
    const k = keyAnchorsFor(D, [{ key: 'H1', placements: [['R'], ['L', 'M']] }]);
    expect(k).toEqual({ anchors: [{ key: 'H1', side: 'right', at: [[40, 5], [0, 10]] }], hidden: [] });
  });
  it('drops a placement with no visible line; a key with none is hidden', () => {
    const k = keyAnchorsFor(D, [{ key: 'H1', placements: [['gone'], ['M']] }, { key: 'H2', placements: [['gone']] }]);
    expect(k).toEqual({ anchors: [{ key: 'H1', side: 'left', at: [[14, 5]] }], hidden: ['H2'] });
  });
});

describe('layoutBalloons with keys', () => {
  const rows = [{ number: 1, boardIds: ['L'] }, { number: 2, boardIds: ['R'] }, { number: 3, boardIds: ['M'] }];
  it('without keys is exactly the old layout', () => {
    const plan = anchorsFor(D, rows);
    expect(layoutBalloons(D, plan, NO_KEYS)).toEqual(layoutBalloons(D, plan));
    expect(layoutBalloons(D, plan).keys).toEqual([]);
    expect(layoutBalloons(D, plan).unplacedKeys).toEqual([]);
  });
  it('places a key in its side\'s column with a leader end per anchor, one radius measured over numbers and keys', () => {
    const lay = layoutBalloons(D, anchorsFor(D, rows), keyAnchorsFor(D, [{ key: 'H12', placements: [['R'], ['M']] }]));
    expect(lay.keys).toHaveLength(1);
    const k = lay.keys[0]!;
    expect(k.side).toBe('right');
    expect(k.anchors).toHaveLength(2);
    expect(k.centre[0]).toBeCloseTo(lay.placed.find((p) => p.side === 'right')!.centre[0], 9);
    expect(lay.radius).toBeCloseTo(Math.max(labelWidth('H12'), labelWidth('1')) / 2 + BALLOON_PAD, 9);
    // packed with the part balloons of its column: no overlap
    const col = [...lay.placed.filter((p) => p.side === 'right').map((p) => p.centre[1]), k.centre[1]].sort((a, b) => a - b);
    for (let i = 1; i < col.length; i += 1) expect(col[i]! - col[i - 1]!).toBeGreaterThanOrEqual(2 * lay.radius - 1e-9);
  });
  it('a full column keeps every part balloon it kept before; keys take only the room left', () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ number: i + 1, boardIds: ['L'] }));
    const plan = anchorsFor(D, many);
    const before = layoutBalloons(D, plan);
    const keys = keyAnchorsFor(D, [{ key: 'H1', placements: [['L']] }, { key: 'H2', placements: [['L']] }]);
    const after = layoutBalloons(D, plan, keys);
    expect(after.placed.map((p) => p.number).sort((a, b) => a - b)).toEqual(before.placed.map((p) => p.number).sort((a, b) => a - b));
    expect(before.unplaced.length).toBeGreaterThan(0); // the column was already full
    expect(after.keys).toEqual([]);
    expect(after.unplacedKeys).toEqual(['H1', 'H2']);
    // with ONE free slot the first key in key order takes it (equal anchors), and the parts keep theirs
    const fit = before.placed.length;
    const one = anchorsFor(D, Array.from({ length: fit - 1 }, (_, i) => ({ number: i + 1, boardIds: ['L'] })));
    const free = layoutBalloons(D, one, keys);
    expect(free.placed).toHaveLength(fit - 1);
    expect(free.keys.map((k) => k.key)).toEqual(['H1']);
    expect(free.unplacedKeys).toEqual(['H2']);
    for (const c of [...free.placed.map((p) => p.centre[1]), ...free.keys.map((k) => k.centre[1])]) expect(c + free.radius).toBeLessThanOrEqual(free.height - ISO_MARGIN + 1e-9);
  });
  it('a key alone opens its column and grows the figure like a part balloon', () => {
    const lay = layoutBalloons(D, NO_KEYS, keyAnchorsFor(D, [{ key: 'H1', placements: [['L']] }]));
    expect(lay.keys).toHaveLength(1);
    expect(lay.at.x).toBeGreaterThan(lay.radius * 2);
  });
});

describe('balloonNotes', () => {
  it('without keys, the old two notes exactly', () => {
    expect(balloonNotes([7, 9], [], [3, 4, 5], [])).toEqual(['Not visible in this view: 7, 9.', 'Not ballooned (no room): 3–5.']);
    expect(balloonNotes([], [], [], [])).toEqual([]);
  });
  it('keys follow the numbers, and stand alone', () => {
    expect(balloonNotes([7], ['H2'], [], ['H1', 'H3'])).toEqual(['Not visible in this view: 7, H2.', 'Not ballooned (no room): H1, H3.']);
  });
});
