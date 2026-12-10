import { describe, expect, it } from 'vitest';
import { designToDocument } from '../../document/generated';
import { flatDocument, worldParts } from '../../document/document';
import type { Board, FlatDocument } from '../../document/document';
import { axisDimensions, endFacing } from '../../document/geometry';
import { fingerCutInZone, fingerLayout, fingerSets, notchCuts } from '../../document/boxJoints';
import { boxJointedLeftAlone } from '../../document/boxJointText';
import { findSites, rangesOf } from './sites';
import type { Site } from './sites';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';

/*
 * fu 662: a joinery pocket INTO a box-jointed receiver that reaches a finger set's zone is skipped (its unit refused), as one
 * into a dovetailed end is (inv 62), judged by the store's own `fingerCutInZone` on a probe pocket. Measured before the fix:
 * every case below joined, and the pocket it cut was one the store refuses by hand (`fingerCutInZone` true) in exactly the
 * cases now skipped. The expectation is bounded by the STORE's rule on the pocket joinery cuts where it joins, never by the
 * probe under test.
 */

type P = { name: string; at: [number, number, number]; size: [number, number, number] };
const design = (...parts: P[]) => flatDocument(designToDocument({
  name: 'T',
  parts: parts.map((p) => ({ name: p.name, material: 'oak', at: { x: p.at[0], y: p.at[1], z: p.at[2] }, size: { x: p.size[0], y: p.size[1], z: p.size[2] } })),
}).doc);
const named = (doc: FlatDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
/** Hand-cut fingers (`finger` wide) 0.75" deep along `b`'s end facing world `axis` +, across `along` (as recipes.test's Leg/Rail). */
function notch(b: Board, axis: number, along: 'length' | 'width' | 'thickness', dim: 'length' | 'width' | 'thickness', finger = 0.75) {
  const l = fingerLayout(b[along], finger)!;
  b.cuts.push(...notchCuts(l, true, 'max', dim, endFacing(b, axis, 1), along, 0.75, Array.from({ length: l.count }, (_, i) => `n${i}`)));
}

/** A Rail with fingers along its top edge (y 26.25–27 is the zone) and a Bracket butting its face, its top at `top`. */
function railAndBracket(top: number): FlatDocument {
  const doc = design({ name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] }, { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] },
    { name: 'Bracket', at: [8, top - 1.75, 1.25], size: [0.75, 1.75, 3] });
  notch(named(doc, 'Rail'), 1, 'length', 'width');
  return doc;
}

describe('fu 662: a tenon\'s mortise or a dado into a box-jointed receiver', () => {
  const cases: [number, 'mortise-tenon' | 'dado', boolean][] = [
    [26.75, 'mortise-tenon', true], [26.75, 'dado', true], // into the zone, short of the top
    [26.5, 'mortise-tenon', false], [26.5, 'dado', true], // the mortise's shoulders keep it out; the dado reaches in
    [26.25, 'mortise-tenon', false], [26.25, 'dado', false], // touching the zone only
    [27, 'mortise-tenon', true], [27, 'dado', false], // flush with the top: the dado runs out through the end (exempt), the mortise does not
  ];
  it.each(cases)('Bracket top at %s, %s: skipped with the box-joint sentence when in the zone (%s), else joined', (top, joint, inZone) => {
    const doc = railAndBracket(top);
    const rail = named(doc, 'Rail');
    expect(fingerSets(rail)).toHaveLength(1);
    const sites = findSites(doc);
    const s = sites.find((x) => doc.boards[x.enter]!.name === 'Bracket' && doc.boards[x.receive]!.name === 'Rail')!;
    const r = rangesOf(s, doc);
    const choice = joint === 'mortise-tenon' ? { joint, tenonLength: r.tenonLength[1] } : { joint, depth: r.dadoDepth[1] };
    const out = applyJoints(doc, sites, sites.map((x) => (x === s ? { site: x.id, ...choice } : { site: x.id, joint: 'butt' as const })) as JointChoice[]);
    if (inZone) {
      expect(out.skipped).toEqual([{ site: s.id, reason: boxJointedLeftAlone('Rail') }]);
      expect(out.applied.filter((a) => a.site === s.id)).toEqual([]);
      return;
    }
    expect(out.skipped).toEqual([]);
    expect(out.applied.filter((a) => a.site === s.id)).toEqual([{ site: s.id, joint }]);
    // The bound: the pocket joinery cut is one the store's own rule takes, and the finger set reads the same.
    const after = named(out.doc!, 'Rail');
    const added = after.cuts.filter((c) => !rail.cuts.some((o) => o.id === c.id));
    expect(added).toHaveLength(1);
    expect(fingerCutInZone(rail, added[0]!)).toBe(false);
    expect(fingerSets(after)).toEqual(fingerSets(rail));
  });
});

describe('fu 662: a rabbet into a box-jointed receiver', () => {
  /** inv 61's rabbet fixture, the LeftSide's top end fingered (zone y 29.25–30), the Back `h` tall. */
  function carcass(h: number): FlatDocument {
    const doc = design({ name: 'LeftSide', at: [0, 0, 0], size: [0.75, 30, 12] }, { name: 'RightSide', at: [20.75, 0, 0], size: [0.75, 30, 12] },
      { name: 'Back', at: [0, 0, -0.25], size: [21.5, h, 0.25] });
    const side = named(doc, 'LeftSide');
    notch(side, 1, axisDimensions(side)[2]!, axisDimensions(side)[1]!);
    return doc;
  }
  it.each([[29, false], [29.5, true], [30, false]] as const)('a %s" Back: its rabbet unit refused with the box-joint sentence when in the zone (%s)', (h, inZone) => {
    const doc = carcass(h);
    expect(fingerSets(named(doc, 'LeftSide'))).toHaveLength(1);
    const sites = findSites(doc);
    const rab = sites.filter((s) => s.allowed.includes('rabbet') && doc.boards[s.enter]!.name === 'Back');
    expect(rab).toHaveLength(2);
    const r = rangesOf(rab[0]!, doc);
    const out = applyJoints(doc, sites, sites.map((x) => (rab.includes(x) ? { site: x.id, joint: 'rabbet', depth: r.rabbetDepth[1] } : { site: x.id, joint: 'butt' as const })) as JointChoice[]);
    if (inZone) {
      expect(out.applied).toEqual([]);
      expect(out.skipped).toEqual(rab.map((s) => ({ site: s.id, reason: boxJointedLeftAlone('LeftSide') })));
    } else {
      expect(out.skipped).toEqual([]);
      expect(out.applied).toEqual(rab.map((s) => ({ site: s.id, joint: 'rabbet' })));
      const side = named(doc, 'LeftSide');
      const added = named(out.doc!, 'LeftSide').cuts.filter((c) => !side.cuts.some((o) => o.id === c.id));
      expect(added.length).toBeGreaterThan(0);
      for (const c of added) expect(fingerCutInZone(side, c)).toBe(false);
    }
  });
});

describe('fu 662: a half-lap notch into a box-jointed receiver', () => {
  /** recipes.test's crossing, R's +X end fingered (zone x 19.25–20); E, 1" wide, crosses R with its far side at `x1`. */
  function crossing(x1: number): FlatDocument {
    const doc = design({ name: 'R', at: [0, 0, 9], size: [20, 0.5, 3] }, { name: 'E', at: [x1 - 1, 0.5, 0], size: [1, 0.5, 20] });
    const r = named(doc, 'R');
    const dims = axisDimensions(r);
    notch(r, 0, dims[2]!, dims[0]!, 0.5);
    return doc;
  }
  const site = (): Site => ({ id: 1, kind: 'crossing', enter: 1, receive: 0, axis: 1, side: -1, allowed: ['half-lap'], stopEnds: [] });
  it.each([[19, false], [19.75, true]] as const)('E\'s far side at x %s: the lap skipped with the box-joint sentence when its notch is in the zone (%s)', (x1, inZone) => {
    const doc = crossing(x1);
    expect(fingerSets(named(doc, 'R'))).toHaveLength(1);
    const s = site();
    const out = applyJoints(doc, [s], [{ site: s.id, joint: 'half-lap' }]);
    if (inZone) {
      expect(out.applied).toEqual([]);
      expect(out.skipped).toEqual([{ site: s.id, reason: boxJointedLeftAlone('R') }]);
    } else {
      expect(out.skipped).toEqual([]);
      expect(out.applied).toEqual([{ site: s.id, joint: 'half-lap' }]);
      const r = named(doc, 'R');
      const added = named(out.doc!, 'R').cuts.filter((c) => !r.cuts.some((o) => o.id === c.id));
      expect(added).toHaveLength(1);
      expect(fingerCutInZone(r, added[0]!)).toBe(false);
    }
  });
});
