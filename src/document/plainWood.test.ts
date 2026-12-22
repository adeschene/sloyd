import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { applyDovetails, dovetailPlan, type DovetailOptions } from './dovetails';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { boxJointedDrawer, dovetailedDrawer } from './jointCalloutFixtures';
import { partFeatures } from './featureKeys';
import { dovetailPlainWords, fingerPlainWords, plainKey, trioPlainWood } from './plainWood';
import { planFingerSets } from './fingerCornerKeys';
import { flatDocument, worldParts } from './tree';
import { IMPERIAL, type Units } from '../units/length';
import type { Board, Dovetail, SloydDocument } from './types';

// An uneven corner's plain wood in the Plans callouts (fu 652; spec 2026-12-22-sloyd-plain-wood-callouts-design.md).
const upright = createBoard({ id: 'u', posture: 'upright', length: 10, width: 4, thickness: 1 });
const flat = createBoard({ id: 'p', posture: 'flat', length: 10, width: 4, thickness: 1 });

const MM: Units = { display: 'metric-mm', precision: 16 };
/** `lo` plain at the part's min edge along `along`, `hi` at its max: a finger set on the other dimension, its span what is left. */
const plainWords = (b: Board, along: 'length' | 'width', lo: number, hi: number, units: Units) =>
  fingerPlainWords(b, { dim: along === 'length' ? 'width' : 'length', span: [lo, b[along] - hi] }, units);

describe('the words, by the way the wood faces', () => {
  it('up and down: above first, whichever is the part\'s own max', () => {
    expect(plainWords(upright, 'length', 0, 1, IMPERIAL)).toBe('1" plain above');
    expect(plainWords(upright, 'length', 1, 0, IMPERIAL)).toBe('1" plain below');
    expect(plainWords(upright, 'length', 2, 1, IMPERIAL)).toBe('1" plain above and 2" below');
    expect(plainWords(upright, 'length', 1, 1, IMPERIAL)).toBe('1" plain above and below');
    expect(plainWords(upright, 'length', 1, 1.001, IMPERIAL)).toBe('1" plain above and below');   // equal as printed
    expect(plainWords(upright, 'length', 0, 0, IMPERIAL)).toBe('');
    expect(plainWords(upright, 'length', 0, 1, MM)).toMatch(/^25 mm plain above$/);
  });
  it('across and in depth; a part turned half round reads the other way, from the same numbers', () => {
    expect(plainWords(flat, 'length', 2, 1, IMPERIAL)).toBe('2" plain at the left and 1" at the right');
    expect(plainWords({ ...flat, rotation: 180 }, 'length', 2, 1, IMPERIAL)).toBe('1" plain at the left and 2" at the right');
    expect(plainWords(flat, 'width', 0, 1, IMPERIAL)).toBe('1" plain at the front');
    expect(plainWords(flat, 'width', 1, 0, IMPERIAL)).toBe('1" plain at the back');
  });
  it('off the drawing\'s axes no side has a name: the smaller first', () => {
    const off: Board = { ...flat, swing: 20 } as Board;
    expect(plainWords(off, 'length', 2, 1, IMPERIAL)).toBe('1" plain at one edge and 2" at the other');
    expect(plainWords(off, 'length', 0, 1, IMPERIAL)).toBe('1" plain at one edge');
    expect(plainWords(off, 'length', 1, 1, IMPERIAL)).toBe('1" plain at each edge');
  });
});

/** The dovetailed drawer's butt parts with a front standing `below` past the sides under them and `above` over. */
function tallFront(below: number, above: number, opts: Partial<DovetailOptions> = {}): SloydDocument {
  const fb = (id: string, name: string, z: number, y: number, h: number) => createBoard({
    id, name, posture: 'on-edge', rotation: 0, length: 12, width: h, thickness: 0.75, position: [0.5, y, z] });
  const side = (id: string, name: string, x: number) => createBoard({
    id, name, posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [x, 0, 0] });
  const doc = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0, -below, 6 + below + above), fb('b', 'Back', 16.75, 0, 6), side('l', 'Side left', 0), side('r', 'Side right', 12.5)] };
  const plan = dovetailPlan(doc, ['f', 'b', 'l', 'r'], { slope: 8, count: 3, swap: false, joint: 'through', ...opts });
  if (typeof plan === 'string') throw new Error(plan);
  return applyDovetails(doc, plan);
}
const texts = (doc: SloydDocument, kind: string) => {
  const parts = flatDocument(doc).boards;
  const sets = planFingerSets(doc, null);
  const plains = trioPlainWood(parts, IMPERIAL, sets);
  return parts.flatMap((b) => partFeatures(b, IMPERIAL, [], undefined, undefined, (s) => sets(b, s), undefined, undefined, (dim, end) => plains.get(plainKey(b.id, dim, end)))
    .filter((f) => f.tags[0]!.includes(`:${kind}:`)).map((f) => `${b.id} ${f.text}`));
};

describe('dovetails', () => {
  it('both parts of an uneven corner say it; the even corners at the back do not', () => {
    const t = texts(tallFront(0, 1), 'dovetail');
    expect(t).toHaveLength(8);
    expect(t.filter((x) => x.endsWith(', 1" plain above')).map((x) => x[0]).sort()).toEqual(['f', 'f', 'l', 'r']);
    expect(new Set(t.map((x) => x.slice(2))).size).toBe(2);
  });
  it('below, and both', () => {
    expect(new Set(texts(tallFront(0.5, 1), 'dovetail').map((x) => x.slice(2)))).toEqual(new Set([
      'Through dovetails, 3 tails, 1:8, 1" plain above and 1/2" below', 'Through dovetails, 3 tails, 1:8']));
  });
  it('after a half-blind\'s lap', () => {
    expect(texts(tallFront(0, 1, { joint: 'half-blind' }), 'dovetail').filter((x) => x[0] === 'l')).toContainEqual(expect.stringMatching(/ lap, 1" plain above$/));
  });
  it('even corners: nothing is looked up, every line as before', () => {
    const doc = dovetailedDrawer();
    expect(trioPlainWood(flatDocument(doc).boards, IMPERIAL).size).toBe(0);
    expect(texts(doc, 'dovetail').every((x) => !x.includes('plain'))).toBe(true);
  });
  it('a part drawn alone still says its own; a faulted joint says neither, on either part', () => {
    const f = worldParts(tallFront(0, 1)).find((b) => b.id === 'f')!;
    expect(partFeatures(f, IMPERIAL).filter((x) => x.text.endsWith(', 1" plain above'))).toHaveLength(2);
    expect(dovetailPlainWords(f, f.dovetails![0]!, IMPERIAL)).toBe('1" plain above');
    const doc = tallFront(0, 1);
    const bad = { ...doc, boards: doc.boards.map((b) => (b.id === 'f' ? { ...b, dovetails: (b as Board).dovetails!.map((d: Dovetail) => ({ ...d, plainMin: 4, plainMax: 4 })) } : b)) } as SloydDocument;
    const t = texts(bad, 'dovetail');
    expect(t.some((x) => x.includes('check the cut list'))).toBe(true);
    expect(t.some((x) => x.includes('plain'))).toBe(false);
  });
});

describe('box joints', () => {
  it('both parts of an uneven corner say it; an even drawer says nothing', () => {
    const t = texts(unevenBoxDrawer({ below: 0, above: 0.5 }), 'box');
    expect(t.filter((x) => x.endsWith(', 1/2" plain above')).map((x) => x[0]).sort()).toEqual(['f', 'f', 'l', 'r']);
    expect(t).toHaveLength(8);
    expect(texts(boxJointedDrawer(), 'box').some((x) => x.includes('plain'))).toBe(false);
  });
  it('where a callout prints the other reading, the plain wood counted as an odd finger, nothing is said of it twice', () => {
    const parts = flatDocument(unevenBoxDrawer({ below: 0, above: 0.5 })).boards;
    const plains = trioPlainWood(parts, IMPERIAL);
    const t = parts.flatMap((b) => partFeatures(b, IMPERIAL, [], undefined, undefined, undefined, undefined, undefined, (dim, end) => plains.get(plainKey(b.id, dim, end))).map((f) => f.text));
    expect(t.some((x) => x.includes('one odd finger 1/2"'))).toBe(true);
    expect(t.some((x) => x.includes('plain'))).toBe(false);
  });
  it('one below', () => {
    expect(texts(unevenBoxDrawer({ below: 0.5, above: 0 }), 'box').filter((x) => x.endsWith(', 1/2" plain below'))).toHaveLength(4);
  });
});
