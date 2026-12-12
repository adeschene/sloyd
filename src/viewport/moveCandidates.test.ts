import { createBoard, createDocument, createGuide, itemKey, sectionSnapPointsFor, snapPointsFor } from '../document/document';
import type { Guide, SloydDocument, SnapPoint } from '../document/document';
import { moveCandidates } from './moveCandidates';
import { assemblyDoc } from '../document/treeFixtures';
import { worldParts } from '../document/tree';

const a = createBoard({ position: [0, 0, 0] });
const b = createBoard({ position: [0, 0, 10] });
const c = createBoard({ position: [40, 0, 0] });
const boards = [a, b, c];
const guides = [createGuide([5, 5, 5])];
const owners = (points: { owner: { id: string } }[]) => new Set(points.map((p) => p.owner.id));

describe('moveCandidates', () => {
  it('before a grab: the points of EVERY selected part, and nothing else', () => {
    const points = moveCandidates(boards, guides, [a.id, b.id], [], false, true);
    expect(owners(points)).toEqual(new Set([a.id, b.id]));
    expect(points).toHaveLength(snapPointsFor(a).length + snapPointsFor(b).length);
  });

  // Cap snaps spec §6 (fu 349): with a section on, each part's cap points join its own, over the same parts in both branches.
  it('with a section: the selected parts\' cap points before a grab, the targets\' after, never a hidden part\'s', () => {
    // A section across x = 3 cuts a and b (both at x 0 … default length); c at x 40 is not cut.
    const sec = { axis: 'side' as const, at: 3, flip: false };
    const capCount = (p: typeof a) => sectionSnapPointsFor(p, sec).length - snapPointsFor(p).length;
    expect(capCount(a)).toBeGreaterThan(0);
    const before = moveCandidates(boards, guides, [a.id], [], false, true, undefined, [], undefined, sec);
    expect(before).toHaveLength(snapPointsFor(a).length + capCount(a));
    const after = moveCandidates(boards, guides, [a.id], [], true, false, undefined, [], undefined, sec);
    expect(after.filter((p) => p.owner.id === b.id)).toHaveLength(snapPointsFor(b).length + capCount(b));
    expect(after.filter((p) => p.at[0] === 3 && p.owner.id === a.id)).toEqual([]);
    const hiddenB = moveCandidates(boards, guides, [a.id], [b.id], true, false, undefined, [], undefined, sec);
    expect(hiddenB.filter((p) => p.owner.id === b.id)).toEqual([]);
  });

  it('before a grab with nothing selected: nothing is grabbable', () => {
    expect(moveCandidates(boards, guides, [], [], false, true)).toEqual([]);
  });

  // Review Focus 5, viewport half: a part toggled OUT of the selection during
  // a grab stops moving with it and becomes a target.
  it('after a grab: every UNSELECTED part and the guides — no selected part is a target', () => {
    const points = moveCandidates(boards, guides, [a.id, b.id], [], true, true);
    expect(owners(points)).toEqual(new Set([c.id, guides[0]!.id]));
    const afterToggleOut = moveCandidates(boards, guides, [a.id], [], true, true);
    expect(owners(afterToggleOut)).toEqual(new Set([b.id, c.id, guides[0]!.id]));
  });

  it('hidden guides offer no target', () => {
    const points = moveCandidates(boards, guides, [a.id], [], true, false);
    expect(owners(points)).toEqual(new Set([b.id, c.id]));
  });

  // Selectable guides spec §3.5: a hidden guide offers no point, no crossing and no line-face hit.
  it('a HIDDEN guide offers no candidate it owns, nor any crossing involving it', () => {
    const lines: Guide[] = [
      { id: 'LX', at: [0, 1, 2], axis: 'x' },
      { id: 'LZ', at: [3, 0.5, 0], axis: 'z' }, // through b's wood: face hits on a target
      { id: 'LY', at: [3, 0, 2], axis: 'y' },
    ];
    const all = [...guides, ...lines];
    const shownAll = moveCandidates(boards, all, [a.id], [], true, true);
    // The fixture must offer what the hide is to remove, or the test below passes for the wrong reason.
    const involves = (p: SnapPoint, id: string) => p.owner.type === 'guide' && (p.owner.id === id || p.owner.cross === id);
    expect(shownAll.some((p) => involves(p, 'LZ'))).toBe(true);
    expect(shownAll.some((p) => p.kind === 'line-cross' && involves(p, 'LZ'))).toBe(true);
    expect(shownAll.some((p) => p.kind === 'line-face' && involves(p, 'LZ'))).toBe(true);
    const hidden = moveCandidates(boards, all, [a.id], [], true, true, undefined, ['LZ']);
    expect(hidden.some((p) => involves(p, 'LZ'))).toBe(false);
    // The rest are untouched: LX × LY still crosses, and the guide point is still offered.
    expect(hidden.some((p) => p.kind === 'line-cross' && involves(p, 'LX') && involves(p, 'LY'))).toBe(true);
    expect(owners(hidden).has(guides[0]!.id)).toBe(true);
  });

  it('a hidden part is never a target, and never a grab source', () => {
    const after = moveCandidates(boards, guides, [a.id], [c.id], true, true);
    expect(owners(after)).toEqual(new Set([b.id, guides[0]!.id]));
    // Defensive: a selected id that is also hidden offers nothing (the store
    // never produces this state; the filter is one rule, not two).
    const before = moveCandidates(boards, guides, [a.id], [a.id], false, true);
    expect(before).toEqual([]);
  });
});

describe('moveCandidates with assemblies', () => {
  it('a selected assembly offers its parts’ points before a grab and none after', () => {
    const doc = assemblyDoc();
    const world = worldParts(doc);
    const pre = moveCandidates(world, [], ['i1'], [], false, false);
    expect(new Set(pre.map((p) => p.owner.id))).toEqual(new Set(['i1/b1', 'i1/b2', 'i1/i2/b3']));
    const post = moveCandidates(world, [], ['i1'], [], true, false);
    expect(new Set(post.map((p) => p.owner.id))).toEqual(new Set(['r1']));
  });
});

describe('moveCandidates with shared definitions (components spec §4.1)', () => {
  const part = (id: string, x: number) => ({ id, name: `P ${id}`, length: 10, width: 4, thickness: 0.75,
    position: [x, 0, 0] as [number, number, number], rotation: 0 as const, posture: 'flat' as const,
    grain: 'length' as const, material: 'oak', cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long' as const, hardware: [] });
  const doc: SloydDocument = {
    ...createDocument(),
    instances: [
      { id: 'i1', name: 'Box', definition: 'd1', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Box (1)', definition: 'd1', position: [50, 0, 0], rotation: 0 },
    ],
    definitions: [
      { id: 'd1', boards: [part('b1', 0), part('b2', 12)], instances: [{ id: 'g', name: 'Inner', definition: 'dg', position: [0, 5, 0], rotation: 0 }], hardware: [] },
      { id: 'dg', boards: [part('b3', 0)], instances: [], hardware: [] },
    ],
  };
  const world = worldParts(doc);
  const keyOf = (p: string) => itemKey(doc, p);

  it('after a grab, another occurrence of the selected part is no target', () => {
    const post = moveCandidates(world, [], ['i1/b1'], [], true, false, keyOf);
    expect(owners(post)).toEqual(new Set(['i1/b2', 'i1/g/b3', 'i2/b2', 'i2/g/b3']));
  });

  it('after a grab, every part under another occurrence of a selected nested assembly is no target', () => {
    const post = moveCandidates(world, [], ['i1/g'], [], true, false, keyOf);
    expect(owners(post)).toEqual(new Set(['i1/b1', 'i1/b2', 'i2/b1', 'i2/b2']));
  });

  it('a selected ROOT assembly moves alone: the other copy stays a target', () => {
    const post = moveCandidates(world, [], ['i1'], [], true, false, keyOf);
    expect(owners(post)).toEqual(new Set(['i2/b1', 'i2/b2', 'i2/g/b3']));
  });
});

describe('moveCandidates with construction lines (construction-lines spec §4)', () => {
  // x- and y-axis lines through z = 3 cross at (4, 7, 3)... canonical at[axis] = 0.
  const lineX = { id: 'lx', at: [0, 7, 3] as [number, number, number], axis: 'x' as const };
  const lineY = { id: 'ly', at: [4, 0, 3] as [number, number, number], axis: 'y' as const };
  const lineGuides = [lineX, lineY];
  const crossings = (pts: { kind: string }[]) => pts.filter((p) => p.kind === 'line-cross');

  it('after a grab with guides shown: the crossing of two lines is a target', () => {
    const pts = moveCandidates(boards, lineGuides, [a.id], [], true, true);
    expect(crossings(pts)).toHaveLength(1);
  });

  it('before a grab: a crossing is never a grab source', () => {
    expect(crossings(moveCandidates(boards, lineGuides, [a.id], [], false, true))).toHaveLength(0);
  });

  it('guides hidden: no crossing is offered', () => {
    expect(crossings(moveCandidates(boards, lineGuides, [a.id], [], true, false))).toHaveLength(0);
  });
});

describe('moveCandidates with a line through two parts (construction-lines-2 spec §3.1, Review Focus 4)', () => {
  // A Z line through a (z 0..5-1/2) and b (z 10..15-1/2), at mid-thickness. A face hit is owned by the LINE, so the
  // part it sits on is `owner.board`.
  const through = [{ id: 'lz', at: [3, 0.375, 0] as [number, number, number], axis: 'z' as const }];
  const faceParts = (pts: { kind: string; owner: { type: string; board?: string } }[]) =>
    pts.filter((p) => p.kind === 'line-face').map((p) => (p.owner as { board?: string }).board);

  it('grabbing a: b’s hits are targets, none of a’s (they would move with it)', () => {
    expect(faceParts(moveCandidates(boards, through, [a.id], [], true, true))).toEqual([b.id, b.id]);
  });

  it('before a grab: no face hit is a grab source', () => {
    expect(faceParts(moveCandidates(boards, through, [a.id], [], false, true))).toEqual([]);
  });

  it('guides hidden: no face hit', () => {
    expect(faceParts(moveCandidates(boards, through, [a.id], [], true, false))).toEqual([]);
  });

  it('a hidden b offers none', () => {
    expect(faceParts(moveCandidates(boards, through, [a.id], [b.id], true, true))).toEqual([]);
  });
});
