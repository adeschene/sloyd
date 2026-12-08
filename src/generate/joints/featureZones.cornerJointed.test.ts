import { describe, expect, it } from 'vitest';
import { designToDocument } from '../../document/generated';
import { createBoard, createDocument, flatDocument, migrateDocument, worldParts } from '../../document/document';
import type { Board, FlatDocument } from '../../document/document';
import { applyBoxJoints, boxJointPlan, fingerLayout, fingerSets, notchCuts } from '../../document/boxJoints';
import { applyDovetails, dovetailPlan } from '../../document/dovetails';
import { hasDovetails } from '../../document/dovetailModel';
import { axisDimensions, endFacing } from '../../document/geometry';
import { unevenBoxDrawer } from '../../document/boxJointsUnevenFixtures';
import { boxJointedLeftAlone } from '../../document/boxJointText';
import { dovetailedLeftAlone } from '../../document/dovetailText';
import { ruledOutLine } from '../../document/ruledOutText';
import { findSites, rangesOf } from './sites';
import type { JointKind, Site } from './sites';
import { applyJoints, leftAloneReason } from './recipes';
import type { JointChoice } from './recipes';
import { featureAllowed } from './featureZones';

/*
 * fu 970 residue (a) of fu 905 round 1: a box-jointed or dovetailed ENTERING part's grow and move kinds are ruled out BEFORE
 * the call by `featureAllowed`'s pre-call (`leftAlone`), as a rect-jointed or slotted part's are, instead of being sent,
 * priced and skipped after the call. Each case below is a site MEASURED before the change (task 6's ledger): every non-butt
 * kind it offered, at both ends of its range, was skipped by `applyJoints` with the part's left-alone sentence; none joined.
 * The post-call skip is asserted again here, so the pre-call and the recipe keep agreeing.
 */

type P = { name: string; at: [number, number, number]; size: [number, number, number] };
const design = (...parts: P[]) => flatDocument(designToDocument({
  name: 'T',
  parts: parts.map((p) => ({ name: p.name, material: 'oak', at: { x: p.at[0], y: p.at[1], z: p.at[2] }, size: { x: p.size[0], y: p.size[1], z: p.size[2] } })),
}).doc);
const board = (doc: FlatDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
const flat = (boards: Board[]) => flatDocument(migrateDocument({ ...createDocument('X'), boards }));

/** recipes.test's drawer: butt corners box-jointed, the sides run the full depth. */
const boxDrawer = (): Board[] => {
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: 0.5, position: [0.5, 0, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [x, 0, 0] });
  const doc = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.5), side('l', 'Side left', 0), side('r', 'Side right', 12.5)] };
  const plan = boxJointPlan(doc, ['f', 'b', 'l', 'r'], { width: 0.5, swap: false });
  if (typeof plan === 'string') throw new Error(plan);
  return applyBoxJoints(doc, plan).boards as Board[];
};
const DOVETAILS = { slope: 8, count: null, swap: false };
const LIPPED = { slope: 8, count: null, swap: false, joint: 'lipped' as const, lap: null };
/** dovetailsRefine.test's drawer, its four corners dovetailed by the planner (plain or lipped). */
const dovetailedDrawer = (opts: typeof DOVETAILS | typeof LIPPED): Board[] => {
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: 0.5, position: [0.5, 0, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [x, 0, 0] });
  const doc = { ...createDocument('Drawer'), boards: [fb('df', 'Drawer front', 0), fb('db', 'Drawer back', 16.5), side('dl', 'Drawer left', 0), side('dr', 'Drawer right', 12.5)] };
  const plan = dovetailPlan(doc, ['df', 'db', 'dl', 'dr'], opts);
  if (typeof plan === 'string') throw new Error(plan);
  return applyDovetails(doc, plan).boards as Board[];
};
/** dovetailsRefine.test's carcass: a top dovetailed into two sides, a shelf between them, a cap the top's left end meets. */
const carcass = (): FlatDocument => {
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'upright', rotation: 90, length: 30, width: 11.25, thickness: 0.75, position: [x, 0, 0] });
  const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 20, width: 11.25, thickness: 0.75, position: [0.75, 29.25, 0] });
  const base = { ...createDocument('Carcass'), boards: [side('l', 'Left side', 0), side('r', 'Right side', 20.75), top] };
  const plan = dovetailPlan(base, ['l', 'r', 't'], DOVETAILS);
  if (typeof plan === 'string') throw new Error(plan);
  const done = applyDovetails(base, plan);
  const shelf = createBoard({ id: 's', name: 'Shelf', posture: 'flat', rotation: 0, length: 20, width: 11.25, thickness: 0.75, position: [0.75, 15, 0] });
  const cap = createBoard({ id: 'c', name: 'Cap', posture: 'upright', rotation: 90, length: 4, width: 11.25, thickness: 0.75, position: [-0.75, 27, 0] });
  return flatDocument(migrateDocument({ ...done, boards: [...done.boards, shelf, cap] }));
};
const falseFront = (width: number) => createBoard({ id: 'ff', name: 'False front', posture: 'on-edge', rotation: 0, length: 15, width, thickness: 0.75, position: [-1, 0, -0.75] });
const stop = () => createBoard({ id: 'st', name: 'Drawer stop', posture: 'on-edge', rotation: 0, length: 13, width: 4, thickness: 0.75, position: [0, 0, 17] });
const cap = () => createBoard({ id: 'cap', name: 'Cap', posture: 'on-edge', rotation: 90, length: 3, width: 4, thickness: 0.5, position: [-0.75, 0, -1] });

/** recipes.test's Leg/Rail, the rail's fingers at a WIDTH end; the tenon would grow it at a LENGTH end. */
const legRail = (): FlatDocument => {
  const doc = design({ name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] }, { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] });
  const rail = board(doc, 'Rail');
  const l = fingerLayout(rail.length, 0.75)!;
  rail.cuts.push(...notchCuts(l, true, 'max', 'width', endFacing(rail, 1, 1), 'length', 0.75, Array.from({ length: l.count }, (_, i) => `n${i}`)));
  return doc;
};
/** recipes.test's crossing: E (box-jointed) would drop into R's plane. */
const lapCrossing = (): FlatDocument => {
  const doc = design({ name: 'R', at: [0, 0, 9], size: [20, 0.5, 3] }, { name: 'E', at: [9, 0.5, 0], size: [2, 0.5, 20] });
  const e = board(doc, 'E');
  const dim = axisDimensions(e)[2]!;
  const along = dim === 'length' ? 'width' : 'length';
  const l = fingerLayout(e[along], 0.25)!;
  e.cuts.push(...notchCuts(l, true, 'max', dim, endFacing(e, 2, 1), along, 0.5, Array.from({ length: l.count }, (_, i) => `n${i}`)));
  return doc;
};
/** recipes.test's rabbet trims fixture, fingers on the Back's own left end: the panel would move. */
const rabbetBack = (): FlatDocument => {
  const doc = design(
    { name: 'LeftSide', at: [0, 0, 0], size: [0.75, 30, 12] },
    { name: 'RightSide', at: [20.75, 0, 0], size: [0.75, 30, 12] },
    { name: 'Back', at: [0, 0, -0.25], size: [21.5, 30, 0.25] },
  );
  const b = board(doc, 'Back');
  const dim = axisDimensions(b)[0]!;
  const along = dim === 'length' ? 'width' : 'length';
  const l = fingerLayout(b[along], 0.75)!;
  b.cuts.push(...notchCuts(l, true, 'max', dim, endFacing(b, 0, -1), along, 0.75, Array.from({ length: l.count }, (_, i) => `n${i}`)));
  return doc;
};

type Case = { name: string; doc: () => FlatDocument; sites?: (doc: FlatDocument) => Site[]; pairs: [string, string][]; kinds: JointKind[]; sentence: (n: string) => string };
const END_KINDS: JointKind[] = ['mortise-tenon', 'dado', 'stopped-dado'];
const CASES: Case[] = [
  { name: 'box drawer + false front', doc: () => flat([...boxDrawer(), falseFront(4.5)]), pairs: [['Side left', 'False front'], ['Side right', 'False front']], kinds: END_KINDS, sentence: boxJointedLeftAlone },
  { name: 'box drawer + drawer stop', doc: () => flat([...boxDrawer(), stop()]), pairs: [['Side left', 'Drawer stop'], ['Side right', 'Drawer stop']], kinds: END_KINDS, sentence: boxJointedLeftAlone },
  {
    name: 'uneven box drawer (a span set) + false front', doc: () => flat([...(unevenBoxDrawer({ below: 0, above: 1 }).boards as Board[]), falseFront(7)]),
    pairs: [['Side left', 'False front'], ['Side right', 'False front']], kinds: END_KINDS, sentence: boxJointedLeftAlone,
  },
  { name: 'Rail (fingers at a width end) → Leg', doc: legRail, pairs: [['Rail', 'Leg']], kinds: ['mortise-tenon', 'dado'], sentence: boxJointedLeftAlone },
  {
    name: 'box-jointed crossing', doc: lapCrossing, pairs: [['E', 'R']], kinds: ['half-lap'], sentence: boxJointedLeftAlone,
    sites: () => [{ id: 1, kind: 'crossing', enter: 1, receive: 0, axis: 1, side: -1, allowed: ['half-lap'], stopEnds: [] }],
  },
  { name: 'box-jointed rabbet panel', doc: rabbetBack, pairs: [['Back', 'LeftSide'], ['Back', 'RightSide']], kinds: ['rabbet'], sentence: boxJointedLeftAlone },
  { name: 'dovetailed drawer + drawer stop', doc: () => flat([...dovetailedDrawer(DOVETAILS), stop()]), pairs: [['Drawer left', 'Drawer stop'], ['Drawer right', 'Drawer stop']], kinds: END_KINDS, sentence: dovetailedLeftAlone },
  { name: 'lipped dovetailed drawer + cap', doc: () => flat([...dovetailedDrawer(LIPPED), cap()]), pairs: [['Drawer front', 'Cap']], kinds: ['dado', 'stopped-dado'], sentence: dovetailedLeftAlone },
  { name: 'dovetailed carcass: Top → Cap', doc: carcass, pairs: [['Top', 'Cap']], kinds: END_KINDS, sentence: dovetailedLeftAlone },
];

/** Every choice a site's kind could be sent with: both ends of each range, every stop end. */
function choicesFor(s: Site, doc: FlatDocument, kind: JointKind): Omit<JointChoice, 'site'>[] {
  const r = rangesOf(s, doc);
  switch (kind) {
    case 'mortise-tenon': return r.tenonLength.map((tenonLength) => ({ joint: kind, tenonLength }));
    case 'dado': return r.dadoDepth.map((depth) => ({ joint: kind, depth }));
    case 'rabbet': return r.rabbetDepth.map((depth) => ({ joint: kind, depth }));
    case 'half-lap': return [{ joint: kind }];
    case 'stopped-dado': return s.stopEnds.flatMap((e) => r.dadoDepth.map((depth) => ({ joint: kind, depth, stopAt: e, inset: r.inset(e)[0] })));
    default: throw new Error(kind);
  }
}

describe('a box-jointed or dovetailed entering part: its grow and move kinds are ruled out before the call (fu 970 residue a)', () => {
  for (const c of CASES) {
    describe(c.name, () => {
      const doc = c.doc();
      const sites = c.sites ? c.sites(doc) : findSites(doc);
      const at = c.pairs.map(([e, r]) => {
        const s = sites.find((x) => doc.boards[x.enter]!.name === e && doc.boards[x.receive]!.name === r);
        if (!s) throw new Error(`no site ${e} → ${r}`);
        return s;
      });

      it('the fixture: each entering part is box-jointed or dovetailed, offers exactly the measured kinds, and has no other feature', () => {
        for (const s of at) {
          const b = doc.boards[s.enter]!;
          expect(fingerSets(b).length > 0 || hasDovetails(b), b.name).toBe(true);
          expect(s.allowed.filter((k) => k !== 'butt' && k !== 'loose-tenon'), b.name).toEqual(c.kinds);
          expect([b.holes.length, b.mortises, b.rectTenons, b.miterSlots, b.miterKeys, b.biscuitSlots], b.name).toEqual([0, undefined, undefined, undefined, undefined, undefined]);
        }
      });

      it('today\'s post-call outcome: every kind, at both ends of its range, is skipped with the part\'s sentence (none joins)', () => {
        for (const s of at) {
          const name = doc.boards[s.enter]!.name;
          for (const kind of c.kinds) {
            for (const choice of choicesFor(s, doc, kind)) {
              const out = applyJoints(doc, sites, sites.map((x) => (x === s ? { site: x.id, ...choice } : { site: x.id, joint: 'butt' as const })) as JointChoice[]);
              expect(out.applied.filter((a) => a.site === s.id && a.joint !== 'butt'), `${name} ${kind}`).toEqual([]);
              expect(out.skipped, `${name} ${kind}`).toEqual([{ site: s.id, reason: c.sentence(name) }]);
            }
          }
        }
      });

      it('the pre-call rules every one of them out, marked left alone, the site keeping only butt (and a loose tenon where offered)', () => {
        const out = featureAllowed(doc, sites);
        expect(out.sites).not.toBe(sites);
        for (const s of at) {
          expect(out.ruledOut.filter((r) => r.site === s.id)).toEqual(c.kinds.map((kind) => ({ site: s.id, kind, part: s.enter, leftAlone: true })));
          expect(out.sites.find((x) => x.id === s.id)!.allowed).toEqual(s.allowed.filter((k) => k === 'butt' || k === 'loose-tenon'));
        }
        // Nothing else is ruled out: every other site comes back as it was.
        const others = sites.filter((s) => !at.includes(s));
        for (const s of others) expect(out.sites.find((x) => x.id === s.id)).toBe(s);
        expect(out.ruledOut.every((r) => at.some((s) => s.id === r.site))).toBe(true);
      });

      it('its line is the part\'s box-joint or dovetail sentence', () => {
        for (const s of at) {
          const b = doc.boards[s.enter]!;
          expect(leftAloneReason(b)).toBe(c.sentence(b.name));
          expect(ruledOutLine({ enter: b.name, receive: doc.boards[s.receive]!.name, kinds: c.kinds, butt: true, leftAlone: leftAloneReason(b) }))
            .toBe(`${b.name} → ${doc.boards[s.receive]!.name}: left as a butt — ${c.sentence(b.name)}.`);
        }
      });
    });
  }

  it('a box-jointed or dovetailed RECEIVER is not left alone: the shelf still offers its dados into the dovetailed sides', () => {
    const doc = carcass();
    const sites = findSites(doc);
    const out = featureAllowed(doc, sites);
    for (const side of ['Left side', 'Right side']) {
      const s = sites.find((x) => doc.boards[x.enter]!.name === 'Shelf' && doc.boards[x.receive]!.name === side)!;
      expect(hasDovetails(doc.boards[s.receive]!)).toBe(true);
      expect(out.sites.find((x) => x.id === s.id), side).toBe(s);
      expect(out.ruledOut.filter((r) => r.site === s.id)).toEqual([]);
    }
  });

  it('a project with neither, nor any other feature, still comes back byte for byte (the same array)', () => {
    const doc = flat([...boxDrawer().map((b) => ({ ...b, cuts: [] })), falseFront(4.5)]);
    expect(doc.boards.some((b) => fingerSets(b).length > 0)).toBe(false);
    const sites = findSites(doc);
    expect(sites.length).toBeGreaterThan(0);
    const out = featureAllowed(doc, sites);
    expect(out.sites).toBe(sites);
    expect(out.ruledOut).toEqual([]);
  });
});
