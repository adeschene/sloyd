import { describe, expect, it } from 'vitest';
import { explodeOffsets, EXPLODE_INNER } from './explode';
import { flatDocument, worldParts } from './tree';
import { squareStoolDocument } from './stoolFixture';
import { tenonJoints } from './tenonJoints';
import { dowelPairings } from './dowelJoints';
import { mortiseJoints } from './mortiseJoints';
import { apronPlan } from './aprons';
import { applyApronPlan, linkedTableDocument, pairNamed, tenonStoolDocument } from './apronTenonsFixture';
import { dovetailedDrawer, boxJointedDrawer } from './jointCalloutFixtures';
import { handLooseTableDocument } from './apronLooseFixture';
import { looseTenonJoints } from './looseTenons';
import { useStore } from '../store/store';
import { partBounds } from './worldBounds';
import type { SloydDocument } from './types';

// fu 257, explode along joints spec. Never import a test file: helpers are local.
type V = readonly number[];
const at = (d: SloydDocument, name: string, mode: 'joints' | 'centre' = 'joints', amount = 1): V =>
  explodeOffsets(d, amount, mode).get(worldParts(d).find((b) => b.name === name)!.id)!;
const near = (a: V, b: V) => a.forEach((v, k) => expect(v).toBeCloseTo(b[k]!, 9));
/** The piece's largest extent × the along share, read off a part that moves along one axis by exactly one direction. */
const reachOf = (v: V) => Math.max(...v.map(Math.abs));

describe('E2/E3: a mortise-and-tenon base (four legs, four tenoned aprons)', () => {
  const d = tenonStoolDocument();
  it('is the fixture it claims: 8 seated rect tenons', () => expect(mortiseJoints(flatDocument(d))).toHaveLength(8));
  it('each apron, tenoned at both ends, stays (its two directions cancel); each leg moves out along both aprons, diagonally', () => {
    for (const a of ['Apron', 'Apron (1)', 'Apron (2)', 'Apron (3)']) near(at(d, a), [0, 0, 0]);
    const r = reachOf(at(d, 'Front right'));
    expect(r).toBeGreaterThan(1);
    near(at(d, 'Front right'), [r, 0, r]);
    near(at(d, 'Front left'), [-r, 0, r]);
    near(at(d, 'Back left'), [-r, 0, -r]);
    near(at(d, 'Back right'), [r, 0, -r]);
  });
  it('an unjointed part (the seat) keeps its radial move', () => {
    const s = at(d, 'Seat');
    expect(s[0]).toBeCloseTo(0, 9);
    expect(s[2]).toBeCloseTo(0, 9);
    expect(s[1]).toBeGreaterThan(0);
  });
  it('scales with the amount; 0 moves nothing', () => {
    near(at(d, 'Front right', 'joints', 0.5), at(d, 'Front right').map((v) => v / 2));
    near(at(d, 'Front right', 'joints', 0), [0, 0, 0]);
  });
  it('the mode is part of the cache key: centre and joints differ on one document and amount', () => {
    expect(at(d, 'Apron', 'centre')).not.toEqual(at(d, 'Apron', 'joints'));
    expect(at(d, 'Apron', 'centre')).toEqual(explodeOffsets(d, 1).get(worldParts(d).find((b) => b.name === 'Apron')!.id));
  });
});

describe('E2: corners — each part slides off along its partner\'s run', () => {
  it.each([['dovetailed', dovetailedDrawer()], ['box-jointed', boxJointedDrawer()]])('a %s drawer: front and back along Z, sides along X, out', (_n, d) => {
    const f = at(d, 'Front');
    const r = reachOf(f);
    expect(r).toBeGreaterThan(1);
    near(f, [0, 0, -r]);
    near(at(d, 'Back'), [0, 0, r]);
    near(at(d, 'Side left'), [-r, 0, 0]);
    near(at(d, 'Side right'), [r, 0, 0]);
  });
});

describe('E2: loose tenons and dowels — along the mortise face normal and the bore', () => {
  it('a loose-tenon rail between two front legs: the legs slide off sideways, the rail stays, the unjointed back legs move radially', () => {
    const d = handLooseTableDocument();
    expect(looseTenonJoints(flatDocument(d)).length).toBeGreaterThan(0);
    const r = reachOf(at(d, 'Front right'));
    expect(r).toBeGreaterThan(1);
    near(at(d, 'Front right'), [r, 0, 0]);
    near(at(d, 'Front left'), [-r, 0, 0]);
    near(at(d, 'Rail'), [0, 0, 0]);
    near(at(d, 'Back left'), at(d, 'Back left', 'centre'));
  });
  it('a dowelled apron: the legs slide off along the bores', () => {
    const t = linkedTableDocument(false);
    const p = apronPlan(t, pairNamed(t, 'Front left', 'Front right'), { top: 28, width: 4, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 8, apronDepth: 1 } as never);
    if (typeof p === 'string') throw new Error(p);
    const d = applyApronPlan(t, p);
    expect(dowelPairings(flatDocument(d))).toHaveLength(2);
    const r = reachOf(at(d, 'Front right'));
    expect(r).toBeGreaterThan(1);
    near(at(d, 'Front right'), [r, 0, 0]);
    near(at(d, 'Front left'), [-r, 0, 0]);
    near(at(d, 'Apron'), [0, 0, 0]);
  });
});

describe('E2: round tenons — along the tenon', () => {
  it('a stretcher between the front legs (Add stretcher, through the store): the legs slide off along the rung', () => {
    const s = squareStoolDocument();
    useStore.getState().replaceDocument(s);
    const ids = pairNamed(s, 'Front left', 'Front right');
    expect(useStore.getState().addStretcher(ids, 6, 1, 0.625)).toBeNull();
    const d = useStore.getState().doc;
    expect(tenonJoints(flatDocument(d))).toHaveLength(2);
    const rung = worldParts(d).find((b) => b.tenons?.length)!;
    // The rung stays; every part shares the floor lift (the splayed legs' feet sit below the origin), so read each move from
    // the rung's.
    const lift = at(d, rung.name);
    near([lift[0]!, lift[2]!], [0, 0]);
    const own = (name: string) => at(d, name).map((v, k) => v - lift[k]!);
    const r = reachOf(own('Front right'));
    expect(r).toBeGreaterThan(1);
    near(own('Front right'), [r, 0, 0]);
    near(own('Front left'), [-r, 0, 0]);
  });
});

describe('E5: an assembly still moves out as a unit', () => {
  it('a dovetailed drawer placed as an assembly beside a root part: its parts share the assembly move, then spread along their joints at INNER weight', () => {
    const dr = dovetailedDrawer();
    const d: SloydDocument = {
      ...dr, boards: [{ ...dr.boards[0]!, id: 'post', name: 'Post', position: [40, 0, 0], dovetails: undefined } as never],
      definitions: [{ id: 'def', boards: dr.boards, instances: [], hardware: [] }],
      instances: [{ id: 'i', name: 'Drawer', definition: 'def', position: [0, 0, 0], rotation: 0 }],
    };
    const front = at(d, 'Front');
    const back = at(d, 'Back');
    const left = at(d, 'Side left');
    const right = at(d, 'Side right');
    // The shared assembly term is the mean of the four (their own terms cancel in pairs).
    const mean = [0, 1, 2].map((k) => (front[k]! + back[k]! + left[k]! + right[k]!) / 4);
    expect(Math.hypot(...mean)).toBeGreaterThan(1);
    // The same five parts all at the root: the drawer's parts' own terms carry full weight there, INNER weight in the assembly
    // (the piece's extent is the same, the post standing at x 40 in both).
    const flatD: SloydDocument = { ...dr, boards: [...d.boards, ...dr.boards] };
    const own = (v: V) => v.map((x, k) => x - mean[k]!);
    for (const n of ['Front', 'Back', 'Side left', 'Side right']) near(own(at(d, n)), at(flatD, n).map((x, k) => (x - (k === 1 ? at(flatD, 'Front')[1]! : 0)) * EXPLODE_INNER));
    expect(Math.abs(own(front)[2]!)).toBeGreaterThan(0.5);
    expect(own(front)[0]).toBeCloseTo(0, 9);
    expect(own(left)[2]).toBeCloseTo(0, 9);
    expect(own(left)[0]).toBeLessThan(0);
  });
});

describe('E1: the mode is view state with one writer', () => {
  it('starts centre, takes only the two modes, survives a new document and stays out of the document', () => {
    const st = useStore.getState();
    st.setExplodeMode('centre');
    expect(useStore.getState().explodeMode).toBe('centre');
    st.setExplodeMode('joints');
    expect(useStore.getState().explodeMode).toBe('joints');
    st.setExplodeMode('sideways' as never);
    expect(useStore.getState().explodeMode).toBe('joints');
    st.replaceDocument(squareStoolDocument());
    expect(useStore.getState().explodeMode).toBe('joints');
    expect(JSON.stringify(useStore.getState().doc)).not.toContain('joints');
    st.setExplodeMode('centre');
  });
});

describe('E4: the reach', () => {
  const extent = (d: SloydDocument) => {
    const bs = worldParts(d).map(partBounds);
    return Math.max(...[0, 1, 2].map((k) => Math.max(...bs.map((b) => b.max[k]!)) - Math.min(...bs.map((b) => b.min[k]!))));
  };
  it('one direction moves 0.3 × the piece\'s largest extent at amount 1, however many joints share it (the drawer front, twice dovetailed)', () => {
    const d = dovetailedDrawer();
    expect(reachOf(at(d, 'Front'))).toBeCloseTo(0.3 * extent(d), 9);
    expect(reachOf(at(d, 'Side left'))).toBeCloseTo(0.3 * extent(d), 9);
  });
  it('a corner leg moves along each apron once: 0.3 × extent on X and on Z', () => {
    const d = tenonStoolDocument();
    near(at(d, 'Front right'), [0.3 * extent(d), 0, 0.3 * extent(d)]);
  });
});
