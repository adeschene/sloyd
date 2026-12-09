import { describe, expect, it, onTestFinished } from 'vitest';
import { createBoard, flatDocument } from '../../document/document';
import type { Board, FlatDocument, Mortise, SloydDocument } from '../../document/types';
import { isBiscuitSlot } from '../../document/biscuitModel';
import { ruledOutLine } from '../../document/ruledOutText';
import { slotJointedLeftAlone } from '../../document/slotJointText';
import { useStore } from '../../store/store';
import { applyJoints, leftAloneReason } from './recipes';
import type { JointChoice } from './recipes';
import { featureAllowed } from './featureZones';
import { boxOf } from './pocket';
import { findSites } from './sites';
import type { Site } from './sites';
import {
  biscuitCarcase, biscuitMiterFrameWithPanel, keyedBoxBottomUnder, splinedBoxBottomUnder, splinedFrameWithPanel,
} from './slotJoineryFixtures';

/*
 * fu 970 D2: joinery leaves a part with miter slots, key kerfs or face biscuit slots ALONE (never grown, trimmed or moved), as
 * fu 905 round 1 did for rect tenons and mortises: `recipes.ts` `jointed` / `leftAloneReason` (the post-call skip and refusal)
 * and `featureZones.ts`' pre-call `leftAlone`.
 */

/** THE left-alone sentence, spelled out here, so a change to the helper's words fails these tests. */
const alone = (part: string, what: string) => `${part} has ${what}, so joinery leaves its size and place alone`;
const named = (flat: FlatDocument, n: string) => flat.boards.find((b) => b.name === n)!;
const nameOf = (flat: FlatDocument, i: number) => flat.boards[i]!.name;
const butt = (s: Site): JointChoice => ({ site: s.id, joint: 'butt' });
const docBoard = (doc: SloydDocument, n: string) => doc.boards.find((b) => b.name === n) as Board;

/** `d` lifted whole so its lowest part stands on the floor (y 0), so `applyJoints`' re-ground drops nothing and a part left
 *  alone compares equal to itself. */
const grounded = (d: SloydDocument): SloydDocument => {
  const low = Math.min(...flatDocument(d).boards.map((b) => boxOf(b).min[1]));
  return { ...d, boards: d.boards.map((b) => ({ ...b, position: [b.position[0], b.position[1] - low, b.position[2]] as [number, number, number] })) };
};

/** `d` (less the parts named in `drop`) with `Brace`: a plain 3/4" upright board against the MIN-z face of part `name`, crossing it
 *  vertically at its middle, 2" past it top and bottom. Equal thickness, so a crossing site with `name` (on the +z side) entering. */
const braced = (d: SloydDocument, name: string, drop: string[] = []): SloydDocument => {
  const kept = d.boards.filter((b) => !drop.includes(b.name));
  const w = boxOf(kept.find((b) => b.name === name) as Board);
  const cx = (w.min[0] + w.max[0]) / 2;
  return grounded({ ...d, boards: [...kept, createBoard({ id: 'br', name: 'Brace', posture: 'upright', length: w.max[1] - w.min[1] + 4, width: 1.5, thickness: 0.75, position: [cx - 0.75, w.min[1] - 2, w.min[2] - 0.75] })] });
};

describe('slotJointedLeftAlone (fu 970 D2)', () => {
  const spline = docBoard(splinedFrameWithPanel(), 'Top').miterSlots![0]!;
  const biscuit = docBoard(biscuitMiterFrameWithPanel(), 'Top').miterSlots![0]!;
  const kerf = docBoard(keyedBoxBottomUnder(), 'Front').miterKeys![0]!;
  const face = docBoard(biscuitCarcase(), 'Left').biscuitSlots![0]!;

  it('the fixtures hand over one of each kind', () => {
    expect(isBiscuitSlot(spline)).toBe(false);
    expect(isBiscuitSlot(biscuit)).toBe(true);
  });

  it('names each kind by count: one takes `a`, two or more the plural (copy review fu 970, as fu 972)', () => {
    expect(slotJointedLeftAlone('P', { miterSlots: [spline] })).toBe('P has a spline slot, so joinery leaves its size and place alone');
    expect(slotJointedLeftAlone('P', { miterSlots: [spline, spline] })).toBe(alone('P', 'spline slots'));
    expect(slotJointedLeftAlone('P', { miterSlots: [biscuit] })).toBe(alone('P', 'a biscuit slot'));
    expect(slotJointedLeftAlone('P', { miterSlots: [biscuit, biscuit] })).toBe(alone('P', 'biscuit slots'));
    expect(slotJointedLeftAlone('P', { miterKeys: [kerf] })).toBe(alone('P', 'a key kerf'));
    expect(slotJointedLeftAlone('P', { miterKeys: [kerf, kerf] })).toBe(alone('P', 'key kerfs'));
    expect(slotJointedLeftAlone('P', { biscuitSlots: [face] })).toBe(alone('P', 'a biscuit slot'));
    expect(slotJointedLeftAlone('P', { biscuitSlots: [face, face] })).toBe(alone('P', 'biscuit slots'));
  });

  it('a biscuit miter slot and a face biscuit slot count as ONE kind, `biscuit slots`', () => {
    expect(slotJointedLeftAlone('P', { miterSlots: [biscuit], biscuitSlots: [face] })).toBe(alone('P', 'biscuit slots'));
  });

  it('names EVERY kind the part has, in order spline slots, biscuit slots, key kerfs, each by its own count', () => {
    expect(slotJointedLeftAlone('P', { miterSlots: [biscuit, spline], miterKeys: [kerf], biscuitSlots: [face] }))
      .toBe(alone('P', 'a spline slot, biscuit slots and a key kerf'));
    expect(slotJointedLeftAlone('P', { miterSlots: [spline, spline], miterKeys: [kerf, kerf] })).toBe(alone('P', 'spline slots and key kerfs'));
    expect(slotJointedLeftAlone('P', { miterKeys: [kerf], biscuitSlots: [face] })).toBe(alone('P', 'a biscuit slot and a key kerf'));
  });

  it('throws on a part with none', () => {
    expect(() => slotJointedLeftAlone('P', {})).toThrow();
    expect(() => slotJointedLeftAlone('P', { miterSlots: [], miterKeys: [], biscuitSlots: [] })).toThrow();
  });
});

describe('leftAloneReason (fu 970 D2)', () => {
  it('a slotted part: the slot sentence', () => {
    const flat = flatDocument(splinedFrameWithPanel());
    expect(leftAloneReason(named(flat, 'Top'))).toBe(alone('Top', 'spline slots'));
  });

  it('Review Focus 3: a part with a mortise AND spline slots gets the rect-joint sentence', () => {
    const doc = splinedFrameWithPanel();
    const m: Mortise = { id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 5.5, acrossFrom: 'min', inset: 0.25, long: 1, short: 0.25, depth: 0.5 };
    const flat = flatDocument({ ...doc, boards: doc.boards.map((b) => (b.name === 'Top' ? { ...b, mortises: [m] } : b)) });
    expect(named(flat, 'Top').miterSlots!.length).toBeGreaterThan(0);
    expect(leftAloneReason(named(flat, 'Top'))).toBe(alone('Top', 'a mortise'));
  });
});

describe('joinery leaves a slotted part alone (fu 970 D2)', () => {
  it('biscuit carcase, sites 1–4: every growing kind ruled out pre-call, left alone, the entering side named', () => {
    const flat = flatDocument(biscuitCarcase());
    const sites = findSites(flat);
    const first = sites.slice(0, 4);
    expect(first.map((s) => [nameOf(flat, s.enter), nameOf(flat, s.receive)]))
      .toEqual([['Left', 'Bottom'], ['Left', 'Top'], ['Right', 'Bottom'], ['Right', 'Top']]);
    const out = featureAllowed(flat, sites);
    expect(out.ruledOut.filter((r) => r.site <= first[3]!.id)).toEqual(first.flatMap((s) =>
      (['mortise-tenon', 'dado', 'stopped-dado'] as const).map((kind) => ({ site: s.id, kind, part: s.enter, leftAlone: true }))));
    expect(out.sites.slice(0, 4).map((s) => s.allowed)).toEqual(first.map(() => ['loose-tenon', 'butt']));
    const r = out.ruledOut[0]!;
    expect(ruledOutLine({ enter: 'Left', receive: 'Bottom', kinds: [], butt: true, leftAlone: leftAloneReason(flat.boards[r.part]!) }))
      .toBe('Left → Bottom: left as a butt — Left has biscuit slots, so joinery leaves its size and place alone.');
  });

  it('grow skip: a biscuited side sent a mortise and tenon directly is skipped, nothing changed', () => {
    const flat = flatDocument(biscuitCarcase());
    const sites = findSites(flat);
    const first = sites.slice(0, 4);
    const out = applyJoints(flat, sites, sites.map((s) => (first.includes(s) ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 0.5 } : butt(s))));
    expect(out.skipped).toEqual(first.map((s) => ({ site: s.id, reason: alone(nameOf(flat, s.enter), 'biscuit slots') })));
    for (const b of flat.boards) expect(named(out.doc, b.name), b.name).toEqual(b);
  });

  describe('trimmed by a rabbet unit (the post-call refusal)', () => {
    // `clear`: whether Task 2's pocket rule leaves the rabbet allowed (fu 978 (d): a column, not a branch on the fixture's name).
    it.each([
      ['keyedBoxBottomUnder', keyedBoxBottomUnder, 'key kerfs', true],
      ['splinedBoxBottomUnder', splinedBoxBottomUnder, 'spline slots', false],
    ] as const)('%s: one rabbet (Bottom into Front), the others butt, refused naming the first trimmed wall', (_, make, what, clear) => {
      const flat = flatDocument(grounded(make()));
      const sites = findSites(flat);
      expect(sites.map((s) => [nameOf(flat, s.enter), nameOf(flat, s.receive)]))
        .toEqual([['Bottom', 'Front'], ['Bottom', 'Back'], ['Bottom', 'Side left'], ['Bottom', 'Side right']]);
      // Task 2's pocket rule leaves the rabbet allowed on the keyed box (the kerfs are clear of its pocket); the splined box's
      // is ruled out there, so this calls `applyJoints` directly, as a stale or hand-sent choice would.
      const pre = featureAllowed(flat, sites);
      expect(pre.ruledOut.length === 0).toBe(clear);
      if (clear) expect(pre.sites.map((s) => s.allowed)).toEqual(sites.map(() => ['rabbet', 'butt']));
      const one = sites[0]!;
      const out = applyJoints(flat, sites, sites.map((s) => (s === one ? { site: s.id, joint: 'rabbet' as const, depth: 0.375 } : butt(s))));
      expect(out.skipped).toEqual([{ site: one.id, reason: alone('Back', what) }]);
      expect(out.moved).toEqual([]);
      expect(out.trimmed).toEqual([]);
      expect(out.drop).toBe(0);
      for (const b of flat.boards) expect(named(out.doc, b.name), b.name).toEqual(b);
    });
  });

  describe('moved by a half-lap (pre-call and post-call)', () => {
    it.each([
      ['a spline-slotted rail', () => braced(splinedFrameWithPanel(), 'Top'), 'Top', 'spline slots'],
      ['a keyed wall', () => braced(keyedBoxBottomUnder(), 'Front', ['Bottom']), 'Front', 'key kerfs'],
    ] as const)('%s crossing a plain brace is left alone', (_, make, part, what) => {
      const flat = flatDocument(make());
      const sites = findSites(flat);
      const cross = sites.filter((s) => s.kind === 'crossing');
      expect(cross.map((s) => [nameOf(flat, s.enter), nameOf(flat, s.receive), s.allowed])).toEqual([[part, 'Brace', ['half-lap', 'butt']]]);
      const pre = featureAllowed(flat, sites);
      expect(pre.ruledOut.filter((r) => r.site === cross[0]!.id)).toEqual([{ site: cross[0]!.id, kind: 'half-lap', part: cross[0]!.enter, leftAlone: true }]);
      expect(pre.sites.find((s) => s.id === cross[0]!.id)!.allowed).toEqual(['butt']);
      const out = applyJoints(flat, sites, sites.map((s) => (s === cross[0] ? { site: s.id, joint: 'half-lap' as const } : butt(s))));
      expect(out.skipped).toEqual([{ site: cross[0]!.id, reason: alone(part, what) }]);
      expect(out.moved).toEqual([]);
      expect(out.drop).toBe(0);
      for (const b of flat.boards) expect(named(out.doc, b.name), b.name).toEqual(b);
    });
  });

  it('Review Focus 1: linked (Shape) biscuited sides, linked by the Link action, are left alone through every user', () => {
    // The global store (fu 978 (d)): `replaceDocument` resets the document and its undo; the store is put back afterwards.
    const saved = useStore.getState().doc;
    onTestFinished(() => useStore.getState().replaceDocument(saved));
    useStore.getState().replaceDocument(biscuitCarcase());
    useStore.getState().linkBoards(['L', 'R']);
    const linked = useStore.getState().doc;
    expect(linked.shapes).toHaveLength(1);
    expect(linked.boards.filter((b) => 'shape' in b).map((b) => b.id)).toEqual(['L', 'R']);
    expect(linked.boards.some((b) => 'biscuitSlots' in b && (b.id === 'L' || b.id === 'R'))).toBe(false);
    const flat = flatDocument(linked);
    const sites = findSites(flat);
    const first = sites.slice(0, 4);
    expect(first.map((s) => nameOf(flat, s.enter))).toEqual(['Left', 'Left', 'Right', 'Right']);
    const pre = featureAllowed(flat, sites);
    expect(pre.ruledOut.filter((r) => r.site <= first[3]!.id)).toEqual(first.flatMap((s) =>
      (['mortise-tenon', 'dado', 'stopped-dado'] as const).map((kind) => ({ site: s.id, kind, part: s.enter, leftAlone: true }))));
    const out = applyJoints(flat, sites, sites.map((s) => (first.includes(s) ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 0.5 } : butt(s))));
    expect(out.skipped).toEqual(first.map((s) => ({ site: s.id, reason: alone(nameOf(flat, s.enter), 'biscuit slots') })));
    // `applyJoints` hands back a re-migrated flat document (its key order its own), which drops the `shape` key: every other
    // field is exactly as it was.
    const unlinked = ({ shape: _s, ...rest }: Board) => rest;
    for (const b of flat.boards) expect(unlinked(named(out.doc, b.name)), b.name).toEqual(unlinked(b));
  });
});
