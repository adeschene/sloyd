import { describe, expect, it } from 'vitest';
import { createDocument, flatDocument } from '../../document/document';
import type { Board, FlatDocument, Mortise, SloydDocument } from '../../document/types';
import { mortiseRegion } from '../../document/mortises';
import { keyPrism, miterKeysOf } from '../../document/miterKeys';
import { biscuitSlotFaults } from '../../document/biscuitSlotFaults';
import { ruledOutLine } from '../../document/ruledOutText';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';
import { featureAllowed } from './featureZones';
import { findSites, rangesOf } from './sites';
import type { Site } from './sites';
import {
  biscuitBoxBottomUnder, biscuitCarcase, biscuitMiterFrameWithPanel, keyedBoxBottomUnder, keyedLowBoxBottomUnder, splinedBoxBottomUnder, splinedBoxWithDivider, splinedFrameWithPanel,
} from './slotJoineryFixtures';

/*
 * fu 970 D3: joinery's feature check keeps pockets off stored miter slots, key kerfs and face biscuit slots, beside its mortise
 * rule (each judged by its region: the box of its prism or JUDGED lens; a feature whose shape cannot be built, the whole stock).
 */

const index = (flat: FlatDocument, n: string) => flat.boards.findIndex((b) => b.name === n);
const nameOf = (flat: FlatDocument, i: number) => flat.boards[i]!.name;
/** The same flat document with every slot, kerf and face slot list removed (nothing else changed): the rule's baseline. */
const stripped = (flat: FlatDocument): FlatDocument => ({
  ...flat,
  boards: flat.boards.map((b) => {
    const { miterSlots: _s, miterKeys: _k, biscuitSlots: _f, ...rest } = b;
    return rest as Board;
  }),
});
const run = (doc: SloydDocument) => {
  const flat = flatDocument(doc);
  const sites = findSites(flat);
  return { flat, sites, out: featureAllowed(flat, sites), base: featureAllowed(stripped(flat), sites) };
};

describe('pockets kept off miter slots, key kerfs and face biscuit slots (fu 970 D3)', () => {
  it('splined frame + panel: the dado is ruled out at both rails, word `spline slots`', () => {
    const { flat, sites, out, base } = run(splinedFrameWithPanel());
    expect(base.ruledOut).toEqual([]);
    expect(sites.map((s) => s.allowed)).toEqual([['dado', 'loose-tenon', 'butt'], ['dado', 'loose-tenon', 'butt']]);
    expect(out.sites.map((s) => s.allowed)).toEqual([['loose-tenon', 'butt'], ['loose-tenon', 'butt']]);
    expect(out.ruledOut).toEqual([
      { site: sites[0]!.id, kind: 'dado', part: index(flat, 'Top'), feature: 'spline slots' },
      { site: sites[1]!.id, kind: 'dado', part: index(flat, 'Bottom'), feature: 'spline slots' },
    ]);
    expect(ruledOutLine({ enter: 'Panel', receive: 'Top', kinds: [], butt: true, part: 'Top', feature: 'spline slots' }))
      .toBe("Panel → Top: left as a butt — Top's spline slots are in the way of every joint.");
  });

  it('the verb is `are` for every slot word', () => {
    for (const feature of ['spline slots', 'biscuit slots', 'key kerfs'] as const) {
      expect(ruledOutLine({ enter: 'A', receive: 'B', kinds: ['dado'], butt: false, part: 'B', feature }))
        .toBe(`A → B: dado ruled out — B's ${feature} are in the way.`);
    }
  });

  it('splined box + bottom under: rabbet ruled out at all four sites, word `spline slots`', () => {
    const { flat, sites, out, base } = run(splinedBoxBottomUnder());
    expect(base.ruledOut).toEqual([]);
    expect(out.sites.map((s) => s.allowed)).toEqual(sites.map(() => ['butt']));
    expect(out.ruledOut.map((r) => [r.site, r.kind, r.feature])).toEqual(sites.map((s) => [s.id, 'rabbet', 'spline slots']));
    // Each rabbet unit names a part with slots (the first part its trials meet).
    for (const r of out.ruledOut) expect(flat.boards[r.part]!.miterSlots?.length, nameOf(flat, r.part)).toBeGreaterThan(0);
  });

  // fu 978 (a): the key-kerf and biscuit MITER-slot branches, each with a positive case of its own (a dropped or misrouted branch
  // fails here: the slot-free baseline is clean, so the ruling comes only from that branch, and its word names which).
  it.each([
    ['keyedLowBoxBottomUnder', keyedLowBoxBottomUnder, 'key kerfs', 'miterKeys'],
    ['biscuitBoxBottomUnder', biscuitBoxBottomUnder, 'biscuit slots', 'miterSlots'],
  ] as const)('%s: rabbet ruled out at all four sites, word `%s`', (_, make, word, field) => {
    const { flat, sites, out, base } = run(make());
    expect(sites).toHaveLength(4);
    expect(base.ruledOut).toEqual([]);
    expect(base.sites.map((s) => s.allowed)).toEqual(sites.map(() => ['rabbet', 'butt']));
    expect(out.sites.map((s) => s.allowed)).toEqual(sites.map(() => ['butt']));
    expect(out.ruledOut.map((r) => [r.site, r.kind, r.feature])).toEqual(sites.map((s) => [s.id, 'rabbet', word]));
    for (const r of out.ruledOut) expect(flat.boards[r.part]![field]?.length, nameOf(flat, r.part)).toBeGreaterThan(0);
    if (field === 'miterSlots') for (const r of out.ruledOut) expect(flat.boards[r.part]!.miterSlots!.every((m) => m.biscuit === '10')).toBe(true);
  });

  it.each([
    ['splinedBoxWithDivider', splinedBoxWithDivider],
    ['keyedBoxBottomUnder', keyedBoxBottomUnder],
    ['biscuitMiterFrameWithPanel', biscuitMiterFrameWithPanel],
  ] as const)('%s: what the measurement showed harmless stays allowed (as with the slots removed)', (_, make) => {
    const { out, base } = run(make());
    expect(out.sites.map((s) => [s.allowed, s.stopEnds])).toEqual(base.sites.map((s) => [s.allowed, s.stopEnds]));
    expect(out.ruledOut).toEqual(base.ruledOut);
  });

  it('biscuit carcase, sites 5–8: no pocket meets a face slot, every kind kept; sites 1–4 are left alone (the sides have face slots)', () => {
    const { flat, sites, out, base } = run(biscuitCarcase());
    const later = sites.slice(4);
    const ALL_KINDS = ['mortise-tenon', 'dado', 'stopped-dado', 'loose-tenon', 'butt'];
    expect(later.map((s) => s.allowed)).toEqual(later.map(() => ALL_KINDS));
    expect(out.sites.slice(4).map((s) => [s.allowed, s.stopEnds])).toEqual(base.sites.slice(4).map((s) => [s.allowed, s.stopEnds]));
    expect(out.sites.slice(4).map((s) => s.allowed)).toEqual(later.map(() => ALL_KINDS));
    // Independent oracle: each kept kind, applied alone at its largest size, joins and faults no face slot.
    const joined = (s: Site, kind: JointChoice['joint']): Board[] | null => {
      const r = rangesOf(s, flat);
      const c: JointChoice = kind === 'dado' ? { site: s.id, joint: kind, depth: r.dadoDepth[1] }
        : kind === 'mortise-tenon' ? { site: s.id, joint: kind, tenonLength: r.tenonLength[1] }
          : { site: s.id, joint: 'stopped-dado', depth: r.dadoDepth[1], stopAt: s.stopEnds[0]!, inset: r.inset(s.stopEnds[0]!)[0] };
      const res = applyJoints(flat, sites as Site[], sites.map((x) => (x === s ? c : { site: x.id, joint: 'butt' as const })));
      return res.skipped.length > 0 ? null : res.doc.boards;
    };
    const faulted = (boards: Board[]) => boards.some((b) => (b.biscuitSlots ?? []).some((f) => biscuitSlotFaults(b, f).length > 0));
    for (const s of later) {
      for (const k of ['mortise-tenon', 'dado', 'stopped-dado'] as const) {
        const boards = joined(s, k);
        expect(boards, `${s.id} ${k} joins`).not.toBeNull();
        expect(faulted(boards!), `${s.id} ${k} faults no slot`).toBe(false);
      }
    }
    // Sites 1–4 (the biscuited joints): the ENTERING side has face slots, so D2's pre-call rules every growing kind out first,
    // LEFT ALONE (fu 970 D2), before any trial; the growth backstop (`biscuit slots` on that side) is no longer reached.
    expect(out.ruledOut.map((r) => [r.site, r.kind, nameOf(flat, r.part), r.feature, r.leftAlone])).toEqual(sites.slice(0, 4).flatMap((s) =>
      (['mortise-tenon', 'dado', 'stopped-dado'] as const).map((k) => [s.id, k, nameOf(flat, s.enter), undefined, true])));
  });

  it('a degenerate kerf (no prism) rules every pocket kind into its wall out', () => {
    const doc = keyedBoxBottomUnder();
    const front = doc.boards.find((b) => b.name === 'Front') as Board;
    const k0 = miterKeysOf(front)[0]!;
    const bad = { ...k0, line: k0.line === 'width' ? 'thickness' as const : 'width' as const };
    expect(keyPrism(front, bad)).toBeNull();
    const broken: SloydDocument = { ...doc, boards: doc.boards.map((b) => (b === front ? { ...b, miterKeys: [bad, ...miterKeysOf(front).slice(1)] } : b)) };
    const { flat, sites, out } = run(broken);
    const at = index(flat, 'Front');
    const into = sites.filter((s) => s.receive === at);
    expect(into).toHaveLength(1);
    expect(out.sites.find((s) => s.id === into[0]!.id)!.allowed).toEqual(['butt']);
    expect(out.ruledOut.filter((r) => r.site === into[0]!.id)).toEqual([{ site: into[0]!.id, kind: 'rabbet', part: at, feature: 'key kerfs' }]);
  });

  it('a Definition used twice: both copies\' panel sites lose the dado', () => {
    const frame = splinedFrameWithPanel();
    const doc: SloydDocument = {
      ...createDocument('Two frames'), boards: [],
      instances: [
        { id: 'i1', name: 'Frame', definition: 'd1', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Frame 2', definition: 'd1', position: [0, 0, 10], rotation: 0 },
      ],
      definitions: [{ id: 'd1', boards: frame.boards, instances: [], hardware: [] }],
    };
    const { flat, sites, out } = run(doc);
    expect(sites).toHaveLength(4);
    expect(out.sites.map((s) => s.allowed)).toEqual(sites.map(() => ['loose-tenon', 'butt']));
    expect(out.ruledOut.map((r) => [r.kind, nameOf(flat, r.part), r.feature]))
      .toEqual(sites.map((s) => ['dado', nameOf(flat, s.receive), 'spline slots']));
    expect(new Set(out.ruledOut.map((r) => r.part)).size).toBe(4);
  });

  it('a rail with a mortise AND spline slots: a pocket meeting only the slots names `spline slots`', () => {
    const doc = splinedFrameWithPanel();
    // On the Top rail's OUTSIDE edge (width max), mid-length, 1/2" deep: clear of the panel's dado at the inside edge.
    const m: Mortise = { id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 5.5, acrossFrom: 'min', inset: 0.25, long: 1, short: 0.25, depth: 0.5 };
    const withM: SloydDocument = { ...doc, boards: doc.boards.map((b) => (b.name === 'Top' ? { ...b, mortises: [m] } : b)) };
    const top = withM.boards.find((b) => b.name === 'Top') as Board;
    expect(mortiseRegion(top, m).width).toEqual([1, 1.5]);
    const { flat, sites, out } = run(withM);
    expect(out.ruledOut).toEqual([
      { site: sites[0]!.id, kind: 'dado', part: index(flat, 'Top'), feature: 'spline slots' },
      { site: sites[1]!.id, kind: 'dado', part: index(flat, 'Bottom'), feature: 'spline slots' },
    ]);
  });

  it('a pocket meeting a mortise AND spline slots names `mortises` (mortises are judged before slots)', () => {
    const doc = splinedFrameWithPanel();
    // On the Top rail's INSIDE edge (width min), mid-length, 1/2" deep: inside the panel's dado, which also meets the slots.
    const m: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 5.5, acrossFrom: 'min', inset: 0.25, long: 1, short: 0.25, depth: 0.5 };
    const withM: SloydDocument = { ...doc, boards: doc.boards.map((b) => (b.name === 'Top' ? { ...b, mortises: [m] } : b)) };
    expect(mortiseRegion(withM.boards.find((b) => b.name === 'Top') as Board, m).width).toEqual([0, 0.5]);
    const { flat, sites, out } = run(withM);
    expect(out.ruledOut).toEqual([
      { site: sites[0]!.id, kind: 'dado', part: index(flat, 'Top'), feature: 'mortises' },
      { site: sites[1]!.id, kind: 'dado', part: index(flat, 'Bottom'), feature: 'spline slots' },
    ]);
  });

  it('byte for byte: a slot-free project takes the early return (the same sites array)', () => {
    const plain = stripped(flatDocument(splinedFrameWithPanel()));
    const sites = findSites(plain);
    expect(sites.length).toBeGreaterThan(0);
    const out = featureAllowed(plain, sites);
    expect(out.sites).toBe(sites);
    expect(out.ruledOut).toEqual([]);
  });
});
