import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { isThrough, mortisesOf, withMortises } from './mortises';
import { rectTenonsOf } from './rectTenons';
import { mortiseJointsOf, relationKey, seatedInMortise, wedgeGrainRisks } from './mortiseJoints';
import { growForTenon } from './tenonGrow';
import { squareStoolDocument } from './stoolFixture';
import { apronPlan } from './aprons';
import { applyApronPlan, pairNamed, STOOL_TENONS } from './apronTenonsFixture';
import { useStore } from '../store/store';

/** fu 752: a wedged tenon in a through mortise whose wedges spread (along the tenon's width, through spec §4.2) nearer ACROSS a
 *  SOLID receiver's grain than along it is noted. mortiseFit.test's door: an on-edge rail (its tenon's width vertical) into an
 *  upright post, the tenon wedged and flush, the post's through mortise cut by Mortise to fit. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null,
    explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const F = { length: 1.5, width: 2, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 };
const WEDGED = { wedges: 2 as const, wedgeDepth: 0.5, wedgeKerf: 1 / 16 };
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

/** The door at `post` (Post's overrides) and `rail` (the Rail's), the rail's max end tenoned (wedged unless `wedges` false) and
 *  fitted through the post; returns the risks map and the tenon's key. */
function door(post: Partial<Board> = {}, rail: Partial<Board> = {}, wedges = true, length = F.length) {
  const boards = [
    createBoard({ id: 'P', name: 'Post', posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [17, 0, 0], ...post }),
    createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 14, width: 3, thickness: 0.75, position: [3, 10, 0.375], ...rail }),
  ];
  setup(migrateDocument({ ...createDocument('Door'), boards }));
  expect(s().addRectTenon('r', 'max', { ...F, length })).toBeNull();
  // Fitted BEFORE the wedges, so a short tenon gets a blind mortise (Mortise to fit refuses blind for a wedged one).
  const t0 = rectTenonsOf(part('r'))[0]!;
  expect(s().mortiseToFit('r', t0.id)).toBeNull();
  if (wedges) setup(mapWorld(s().doc, (w) => w.map((b) => (b.id === 'r' ? { ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, ...WEDGED })) } : b))));
  const t = rectTenonsOf(part('r'))[0]!;
  expect(isThrough(mortisesOf(part('P'))[0]!)).toBe(length === F.length);
  expect(seatedInMortise(part('r'), t, part('P'), mortisesOf(part('P'))[0]!, s().doc.bandTypes)).toBe(true);
  const flat = flatDocument(s().doc);
  return { risks: wedgeGrainRisks(flat.boards, s().doc.bandTypes), key: relationKey('r', t.id), flat };
}

beforeEach(() => setup(migrateDocument(createDocument('X'))));

describe('fu 752: wedges spreading across a solid receiver\'s grain', () => {
  it('a plumb post, grain along its length: the wedges spread along it (end-grain walls), no note', () => {
    const { risks } = door();
    expect(risks.size).toBe(0);
  });

  it('the post\'s grain along its width (world X) or thickness (world Z): across, noted, naming the post', () => {
    for (const grain of ['width', 'thickness'] as const) {
      const { risks, key, flat } = door({ grain });
      expect(risks.get(key), grain).toBe(flat.boards.findIndex((b) => b.id === 'P'));
    }
  });

  it('a FLAT rail (its tenon\'s width horizontal) into the plumb post: across, noted', () => {
    // The post 4" deep (world Z) so the rail's 2" wide tenon, now across Z, lands inside it.
    const { risks, key } = door({ thickness: 4 }, { posture: 'flat', width: 3, thickness: 0.75, position: [3, 10, 0.5] });
    expect(risks.has(key)).toBe(true);
  });

  it('no wedges: nothing, whatever the grain', () => {
    expect(door({ grain: 'width' }, {}, false).risks.size).toBe(0);
  });

  it('a wedged tenon seated in a BLIND mortise (fox wedging, fu 753, not built) is not noted: through mortises only', () => {
    expect(door({ grain: 'width' }, {}, true, 1).risks.size).toBe(0);
  });

  it('a sheet good (veneered or plain) is never noted: only solid stock splits along its grain', () => {
    for (const material of ['plywood', 'mdf']) expect(door({ grain: 'width', material }).risks.size, material).toBe(0);
  });

  it('the rule is the nearer axis: a splayed leg (the square stool, raked about 8°) keeps its grain along the spread; turned, across', () => {
    // aprons.test's through-mortise stool: one tenoned apron, its min-end tenon grown 1/8" by hand and that mortise made through.
    const s0 = squareStoolDocument();
    const p = apronPlan(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14 });
    if (typeof p === 'string') throw new Error(p);
    const d0 = applyApronPlan(s0, p);
    const apron = worldParts(d0).find((b) => b.name === 'Apron')!;
    const grown = growForTenon(d0, apron.id, 'min', 1 / 8, (b) => rectTenonsOf(b).map((t) => (t.end === 'min' ? { ...t, length: t.length + 1 / 8, ...WEDGED } : t)));
    if (typeof grown === 'string') throw new Error(grown);
    const leg = worldParts(grown).find((b) => b.name === 'Front left')!;
    const m0 = mortisesOf(leg)[0]!;
    const through = (grain: Board['grain']) => mapWorld(grown, (w) => w.map((b) => (b.id !== leg.id ? b : { ...withMortises(b, mortisesOf(b).map((m) => {
      const { depth: _d, ...rest } = m;
      return m.id === m0.id ? { ...rest, through: true as const } : m;
    })), grain })));
    for (const [grain, noted] of [['length', false], ['width', true]] as const) {
      const flat = flatDocument(through(grain));
      const legAt = flat.boards.findIndex((b) => b.id === leg.id);
      expect(Math.abs(flat.boards[legAt]!.lean!.x) + Math.abs(flat.boards[legAt]!.lean!.z), 'the leg leans').toBeGreaterThan(0.1);
      const j = mortiseJointsOf(flat.boards).find((x) => x.mortisePart === legAt && x.mortise === m0.id)!;
      expect(j, 'seated in the through mortise').toBeDefined();
      expect([...wedgeGrainRisks(flat.boards).values()].includes(legAt), grain).toBe(noted);
    }
  });
});

