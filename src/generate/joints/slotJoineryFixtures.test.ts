import { describe, expect, it } from 'vitest';
import { flatDocument } from '../../document/document';
import type { FlatDocument, SloydDocument } from '../../document/types';
import { biscuitJoints, splineJoints } from '../../document/splines';
import { keyJoints } from '../../document/keyedMiters';
import { miterSlotFaults } from '../../document/miterSlotFaults';
import { miterSlotsOf } from '../../document/miterSlots';
import { findSites, rangesOf } from './sites';
import type { Site } from './sites';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';
import { joineryRefusal } from './tapers';
import {
  biscuitCarcase, biscuitMiterFrameWithPanel, keyedBoxBottomUnder, splinedBoxBottomUnder, splinedBoxWithDivider, splinedFrameWithPanel,
} from './slotJoineryFixtures';

/*
 * fu 970 Task 0: the slotted fixtures reproduce the spec's measurement (2026-12-08, "What was measured"), the refusals bypassed by
 * calling `findSites`/`applyJoints` on the flat document directly. Every later task builds on these numbers.
 */

const name = (flat: FlatDocument, i: number) => flat.boards[i]!.name;
const named = (flat: FlatDocument, sites: readonly Site[]) =>
  sites.map((s) => `${name(flat, s.enter)} -> ${name(flat, s.receive)}: ${s.kind}`);
const butt = (s: Site): JointChoice => ({ site: s.id, joint: 'butt' });
const board = (flat: FlatDocument, n: string) => flat.boards.find((b) => b.name === n)!;

const ALL: [string, () => SloydDocument][] = [
  ['splinedFrameWithPanel', splinedFrameWithPanel], ['splinedBoxBottomUnder', splinedBoxBottomUnder],
  ['keyedBoxBottomUnder', keyedBoxBottomUnder], ['splinedBoxWithDivider', splinedBoxWithDivider],
  ['biscuitCarcase', biscuitCarcase], ['biscuitMiterFrameWithPanel', biscuitMiterFrameWithPanel],
];

describe('fu 970 slot fixtures', () => {
  it.each(ALL)('%s: the whole-project refusal fires today', (_, make) => {
    expect(joineryRefusal('joinery', make())).not.toBeNull();
  });

  it.each(ALL)('%s: a fresh document each call', (_, make) => {
    const a = make();
    expect(a).not.toBe(make());
    expect(a.boards[0]).not.toBe(make().boards[0]);
    // The same project every call, but for the ids the planners mint.
    const shape = (d: SloydDocument) => JSON.stringify(d).replace(/"id_[^"]*"/g, '"id"');
    expect(shape(a)).toBe(shape(make()));
  });

  it.each(ALL)('%s: no mitered corner makes a site', (_, make) => {
    const flat = flatDocument(make());
    const mitered = (i: number) => flat.boards[i]!.angleCuts.length > 0;
    const sites = findSites(flat);
    expect(sites.length).toBeGreaterThan(0);
    for (const s of sites) expect(mitered(s.enter) && mitered(s.receive), named(flat, [s])[0]).toBe(false);
  });

  it('the miter fixtures have their corners: four mitered parts each, four joints of their kind', () => {
    for (const make of [splinedFrameWithPanel, splinedBoxBottomUnder, splinedBoxWithDivider]) {
      const flat = flatDocument(make());
      expect(flat.boards.filter((b) => b.angleCuts.length > 0)).toHaveLength(4);
      expect(splineJoints(flat)).toHaveLength(4);
    }
    const keyed = flatDocument(keyedBoxBottomUnder());
    expect(keyed.boards.filter((b) => b.angleCuts.length > 0)).toHaveLength(4);
    expect(keyJoints(keyed)).toHaveLength(4);
    const biscuited = flatDocument(biscuitMiterFrameWithPanel());
    expect(biscuited.boards.filter((b) => b.angleCuts.length > 0)).toHaveLength(4);
    expect(biscuitJoints(biscuited).map((j) => j.pairs.map((p) => p.kind))).toEqual([['miter'], ['miter'], ['miter'], ['miter']]);
  });

  it('splinedFrameWithPanel: 2 sites, Panel entering; a full-depth dado meets both slots of that rail, splines 4 → 2', () => {
    const flat = flatDocument(splinedFrameWithPanel());
    const sites = findSites(flat);
    expect(named(flat, sites)).toEqual(['Panel -> Top: end-into-face', 'Panel -> Bottom: end-into-face']);
    expect(sites.map((s) => s.allowed)).toEqual([['dado', 'loose-tenon', 'butt'], ['dado', 'loose-tenon', 'butt']]);
    const s = sites[0]!;
    const depth = rangesOf(s, flat).dadoDepth[1];
    expect(depth).toBe(0.75);
    const out = applyJoints(flat, sites, sites.map((x) => (x === s ? { site: x.id, joint: 'dado', depth } : butt(x))));
    expect(out.skipped).toEqual([]);
    const top = board(out.doc, 'Top');
    expect(miterSlotsOf(top).map((x) => miterSlotFaults(top, x))).toEqual([['meets'], ['meets']]);
    for (const n of ['Left', 'Right', 'Bottom']) {
      const b = board(out.doc, n);
      expect(miterSlotsOf(b).map((x) => miterSlotFaults(b, x)), n).toEqual([[], []]);
    }
    expect(splineJoints(flat)).toHaveLength(4);
    expect(splineJoints(out.doc)).toHaveLength(2);
  });

  describe.each([['splinedBoxBottomUnder', splinedBoxBottomUnder], ['keyedBoxBottomUnder', keyedBoxBottomUnder]] as const)('%s', (_, make) => {
    it('4 rabbet sites, Bottom entering each wall', () => {
      const flat = flatDocument(make());
      const sites = findSites(flat);
      expect(named(flat, sites)).toEqual(['Front', 'Back', 'Side left', 'Side right'].map((w) => `Bottom -> ${w}: face-against-edge`));
      for (const s of sites) expect(s.allowed).toEqual(['rabbet', 'butt']);
    });
  });

  it('splinedBoxBottomUnder: one rabbet with the others butt trims the walls 4 → 3 1/2, moves them up 1/2", splines 4 → 0', () => {
    const flat = flatDocument(splinedBoxBottomUnder());
    const sites = findSites(flat);
    const s = sites[0]!;
    const depth = rangesOf(s, flat).rabbetDepth[1];
    expect(depth).toBe(0.375);
    const out = applyJoints(flat, sites, sites.map((x) => (x === s ? { site: x.id, joint: 'rabbet', depth } : butt(x))));
    expect(out.skipped).toEqual([]);
    expect(out.moved).toEqual(['Bottom']);
    expect([...out.trimmed].sort()).toEqual(['Back', 'Bottom', 'Side left', 'Side right']);
    for (const n of ['Back', 'Side left', 'Side right']) {
      const b = board(out.doc, n);
      expect([b.width, b.position[1]], n).toEqual([3.5, 0.5]);
      expect(miterSlotsOf(b).map((x) => miterSlotFaults(b, x)), n).toEqual([['off-face', 'breaks-out'], ['off-face', 'breaks-out']]);
    }
    // At 3/8" the pocket in the Front also meets both of its slots.
    const front = board(out.doc, 'Front');
    expect(miterSlotsOf(front).map((x) => miterSlotFaults(front, x))).toEqual([['meets'], ['meets']]);
    expect(splineJoints(flat)).toHaveLength(4);
    expect(splineJoints(out.doc)).toHaveLength(0);
  });

  it('splinedBoxWithDivider: 4 end-into-face sites, Bottom into the sides, Divider into Front and Back', () => {
    const flat = flatDocument(splinedBoxWithDivider());
    expect(named(flat, findSites(flat))).toEqual([
      'Bottom -> Side left: end-into-face', 'Bottom -> Side right: end-into-face',
      'Divider -> Front: end-into-face', 'Divider -> Back: end-into-face',
    ]);
  });

  it('biscuitCarcase: 8 sites (the four biscuited joints first), 8 face pairs', () => {
    const flat = flatDocument(biscuitCarcase());
    expect(named(flat, findSites(flat))).toEqual([
      'Left -> Bottom', 'Left -> Top', 'Right -> Bottom', 'Right -> Top',
      'Shelf -> Left', 'Shelf -> Right', 'Divider -> Bottom', 'Divider -> Shelf',
    ].map((x) => `${x}: end-into-face`));
    const pairs = biscuitJoints(flat).flatMap((j) => j.pairs);
    expect(pairs).toHaveLength(8);
    expect(pairs.every((p) => p.kind === 'face')).toBe(true);
  });

  it('biscuitMiterFrameWithPanel: 2 sites, Panel entering the rails', () => {
    const flat = flatDocument(biscuitMiterFrameWithPanel());
    expect(named(flat, findSites(flat))).toEqual(['Panel -> Top: end-into-face', 'Panel -> Bottom: end-into-face']);
  });
});
