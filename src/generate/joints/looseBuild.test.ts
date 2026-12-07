// fu 905 r2, Task 3 (spec D4): joinery BUILDS the chosen loose tenons through THE planner (`looseTenonPlan` + `applyLooseTenons`, inv 71),
// after the box joints, only at the chosen contacts; linked parts are unlinked only where the union would write past them; a refusal
// of the together plan falls back per site; a skip is a note and repair feedback, never a violation.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument, worldParts, writeBackFlat } from '../../document/document';
import type { Board, FlatDocument, SloydDocument } from '../../document/document';
import { cutRegion } from '../../document/cuts';
import { looseTenonPlan, type LoosePlan } from '../../document/looseTenonPlan';
import { looseTenonJoints } from '../../document/looseTenons';
import { mortiseFaults, mortisePieceCorners, mortisesOf } from '../../document/mortises';
import { linkByRole } from '../../document/roleLinks';
import { narrowSites } from './alreadyJoined';
import { jointsRepairMessage } from './choose';
import { buildLoose } from './looseBuild';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';
import { findSites } from './sites';
import type { Site } from './sites';

// The planner passes through unless a test sets `refuse` (a whole-action refusal for the ids it names).
const state = vi.hoisted(() => ({ refuse: null as null | ((ids: readonly string[]) => string | LoosePlan | null), widen: null as null | ((doc: SloydDocument, plan: LoosePlan) => LoosePlan) }));
vi.mock('../../document/looseTenonPlan', async (orig) => {
  const real = await orig<typeof import('../../document/looseTenonPlan')>();
  return { ...real, looseTenonPlan: vi.fn((...a: Parameters<typeof real.looseTenonPlan>) => {
    const fake = state.refuse?.(a[1]);
    if (fake) return fake;
    const plan = real.looseTenonPlan(...a);
    return state.widen && typeof plan !== 'string' ? state.widen(a[0], plan) : plan;
  }) };
});
const planner = vi.mocked(looseTenonPlan);
beforeEach(() => { planner.mockClear(); state.refuse = null; state.widen = null; });

const post = (id: string, name: string, x: number, z = 0) =>
  createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, z - 0.75] });
const rail = (id: string, name: string, y: number, thickness = 0.75) =>
  createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 10.5, width: 3, thickness, position: [-5.25, y, -thickness / 2] });
const docOf = (boards: Board[]) => migrateDocument({ ...createDocument('Frame'), boards }) as SloydDocument;
/** Round 1's frame without its loose pair: two posts, a rail at y 10, a lower rail at y 3. */
const frame = (extra: Board[] = []) => docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10), rail('lo', 'Lower', 3), ...extra]);

const leg = (id: string, name: string, x: number, z: number) => createBoard({ id, name, posture: 'upright', length: 28, width: 1.5, thickness: 1.5, position: [x, 0, z] });
const apronX = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 17, width: 3, thickness: 0.75, position: [1.5, 24, z] });
const apronZ = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 14, width: 3, thickness: 0.75, position: [x, 24, 1.5] });
const LEGS = ['fl', 'fr', 'bl', 'br'];
/** A Generate-style table: four legs linked by role (one Shape), four aprons. */
const table = () => linkByRole(docOf([leg('fl', 'Front left leg', 0, 0), leg('fr', 'Front right leg', 18.5, 0), leg('bl', 'Back left leg', 0, 15.5),
  leg('br', 'Back right leg', 18.5, 15.5), apronX('fa', 'Front apron', 0.375), apronX('ba', 'Back apron', 15.875), apronZ('la', 'Left apron', 0.375),
  apronZ('ra', 'Right apron', 18.875)]), new Map(LEGS.map((id) => [id, 'leg'])));

/** `runJoinery`'s build up to the loose step: the box joints written to the tree, then `buildLoose`. `pick` answers by the two parts'
 *  world ids (unchosen sites butt). */
function built(doc: SloydDocument, pick: (enter: string, receive: string, s: Site) => Omit<JointChoice, 'site'> | undefined) {
  const flat = flatDocument(doc);
  const { sites } = narrowSites(doc, flat, findSites(flat));
  const choices: JointChoice[] = sites.map((s) => ({ site: s.id, joint: 'butt', ...pick(flat.boards[s.enter]!.id, flat.boards[s.receive]!.id, s) }));
  const joined = applyJoints(flat, sites, choices);
  const tree = migrateDocument(writeBackFlat(doc, flat.boards, worldParts(joined.doc)));
  planner.mockClear();
  return { flat, sites, choices, joined, tree, out: buildLoose(tree, flat, sites, choices) };
}
const loose = { joint: 'loose-tenon' } as const;
const tenon = { joint: 'mortise-tenon', tenonLength: 0.75 } as const;
const siteOf = (flat: FlatDocument, sites: readonly Site[], enter: string, receive: string) =>
  sites.find((s) => flat.boards[s.enter]!.id === enter && flat.boards[s.receive]!.id === receive)!.id;
/** The recognised pairs, by the two parts' world ids (sorted) and each half's mortise id. */
function pairsOf(doc: SloydDocument) {
  const flat = flatDocument(doc);
  return looseTenonJoints(flat).map((j) => ({ parts: [flat.boards[j.a]!.id, flat.boards[j.b]!.id].sort().join('|'), halves: j.pairs.flatMap((p) => [`${flat.boards[j.a]!.id}:${p.ma}`, `${flat.boards[j.b]!.id}:${p.mb}`]) }));
}
const faultsOf = (doc: SloydDocument) => flatDocument(doc).boards.flatMap((b) => mortisesOf(b).flatMap((m) => mortiseFaults(b, m, doc.bandTypes)));
const placeOf = (doc: SloydDocument) => flatDocument(doc).boards.map((b) => JSON.stringify([b.id, b.length, b.width, b.thickness, b.position, b.rotation]));
/** Every mortise in `doc`, as `part:mortise`. */
const halvesIn = (doc: SloydDocument) => flatDocument(doc).boards.flatMap((b) => mortisesOf(b).map((m) => `${b.id}:${m.id}`));

describe('buildLoose (fu 905 r2 D4)', () => {
  it('chosen loose tenons are written by the planner: exactly the two pairs, no faults, nothing resized or moved', () => {
    const doc = frame();
    const { out, flat, sites } = built(doc, (e) => (e === 'ra' ? loose : undefined));
    expect(planner).toHaveBeenCalledTimes(1);
    expect(out.joined).toEqual([siteOf(flat, sites, 'ra', 'pa'), siteOf(flat, sites, 'ra', 'pb')].sort((x, y) => x - y));
    expect(out.skipped).toEqual([]);
    expect(out.notes).toEqual([]);
    expect(pairsOf(out.doc).map((p) => p.parts).sort()).toEqual(['pa|ra', 'pb|ra']);
    expect(faultsOf(out.doc)).toEqual([]);
    expect(placeOf(out.doc)).toEqual(placeOf(doc));
  });

  it('only chosen contacts: the rail at Post A and the lower rail at Post B; their other ends, chosen butt, get no mortise', () => {
    const { out } = built(frame(), (e, r) => ((e === 'ra' && r === 'pa') || (e === 'lo' && r === 'pb') ? loose : undefined));
    expect(out.joined).toHaveLength(2);
    expect(pairsOf(out.doc).map((p) => p.parts).sort()).toEqual(['lo|pb', 'pa|ra']);
    // By contact: every mortise is a half of a pair at a chosen contact (none at Rail → Post B or Lower → Post A).
    const paired = new Set(pairsOf(out.doc).flatMap((p) => p.halves));
    expect(halvesIn(out.doc).filter((h) => !paired.has(h))).toEqual([]);
    expect(halvesIn(out.doc)).toHaveLength(4);
  });

  it('beside a cut tenon: the box pocket is built first, the loose pair beside it is recognised, no fault, no overlap', () => {
    const { out, joined, tree, flat, sites } = built(frame(), (e, r) => (e === 'lo' && r === 'pa' ? tenon : e === 'ra' && r === 'pa' ? loose : undefined));
    expect(joined.applied).toContainEqual({ site: siteOf(flat, sites, 'lo', 'pa'), joint: 'mortise-tenon' });
    expect(out.joined).toEqual([siteOf(flat, sites, 'ra', 'pa')]);
    expect(pairsOf(out.doc).map((p) => p.parts)).toEqual(['pa|ra']);
    expect(faultsOf(out.doc)).toEqual([]);
    const postA = flatDocument(out.doc).boards.find((b) => b.id === 'pa')!;
    expect(postA.cuts).toEqual(flatDocument(tree).boards.find((b) => b.id === 'pa')!.cuts);
    expect(postA.cuts.length).toBeGreaterThan(0);
    for (const m of mortisesOf(postA)) {
      const corners = mortisePieceCorners(postA, m).flat();
      const span = (i: number) => [Math.min(...corners.map((p) => p[i]!)), Math.max(...corners.map((p) => p[i]!))];
      for (const c of postA.cuts) {
        const r = cutRegion(postA, c);
        const overlaps = (['length', 'width', 'thickness'] as const).every((d, i) => span(i)[0]! < r[d][1] - 1e-9 && r[d][0] < span(i)[1]! - 1e-9);
        expect(overlaps).toBe(false);
      }
    }
  });

  it('a mortise whose floor nears an unchosen contact\'s face is not AT it: a thin middle post, west loose, east butt (review C1)', () => {
    for (const size of [1, 0.75]) {
      const h = size / 2;
      const p = (id: string, name: string, x: number, sz: number) =>
        createBoard({ id, name, posture: 'upright', length: 30, width: sz, thickness: sz, position: [x - sz / 2, 0, -sz / 2] });
      const r = (id: string, name: string, x0: number) =>
        createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 10 - h, width: 3, thickness: 0.75, position: [x0, 10, -0.375] });
      const doc = docOf([p('L', 'Left post', -10 - h, 1.5), p('M', 'Middle post', 0, size), p('R', 'Right post', 10 + h, 1.5), r('W', 'West rail', -10), r('E', 'East rail', h)]);
      const { out, flat, sites } = built(doc, (e, rc) => (e === 'W' && rc === 'M' ? loose : undefined));
      const east = sites.find((s) => flat.boards[s.enter]!.id === 'E' && flat.boards[s.receive]!.id === 'M')!;
      expect(east.allowed, `${size}`).toContain('loose-tenon');
      expect(out.joined, `${size}`).toEqual([siteOf(flat, sites, 'W', 'M')]);
      expect(out.notes).toEqual([]);
      expect(pairsOf(out.doc).map((x) => x.parts)).toEqual(['M|W']);
      // Nothing at the East contact: the east rail has no mortise, and the middle post's only mortise is the West pair's half.
      const paired = new Set(pairsOf(out.doc).flatMap((x) => x.halves));
      expect(halvesIn(out.doc).filter((x) => !paired.has(x))).toEqual([]);
      expect(halvesIn(out.doc)).toHaveLength(2);
      expect(faultsOf(out.doc)).toEqual([]);
    }
  });

  describe('linked legs (Generate links legs by role)', () => {
    const shapeUsers = (doc: SloydDocument) => {
      const by = new Map<string, string[]>();
      for (const b of worldParts(doc)) if (b.shape) by.set(b.shape, [...(by.get(b.shape) ?? []), b.id]);
      return [...by.values()].map((u) => u.sort().join(',')).sort();
    };
    const mortised = (doc: SloydDocument) => flatDocument(doc).boards.filter((b) => mortisesOf(b).length > 0).map((b) => b.id).sort();

    it('mixed choices: loose at the front apron, mortise-tenon at the back — no mortise at the back, every back pocket intact', () => {
      const { out, tree } = built(table(), (e) => (e === 'fa' ? loose : e === 'ba' ? tenon : undefined));
      expect(out.joined).toHaveLength(2);
      expect(out.notes).toEqual([]);
      expect(mortised(out.doc)).toEqual(['fa', 'fl', 'fr']);
      expect(pairsOf(out.doc).map((p) => p.parts).sort()).toEqual(['fa|fl', 'fa|fr']);
      for (const id of ['bl', 'br', 'ba']) {
        const cuts = (d: SloydDocument) => JSON.stringify(flatDocument(d).boards.find((b) => b.id === id)!.cuts);
        expect(cuts(out.doc)).toBe(cuts(tree));
      }
      expect(flatDocument(out.doc).boards.find((b) => b.id === 'bl')!.cuts.length).toBeGreaterThan(0);
      // The legs carrying loose mortises share no Shape with those that do not (the box pockets already split them here).
      for (const users of shapeUsers(out.doc)) expect(users === 'fl,fr' || !/f[lr]/.test(users)).toBe(true);
      expect(faultsOf(out.doc)).toEqual([]);
    });

    it('mixed choices: loose at the front apron, butt at the back — the front legs are unlinked from the back ones, which stay one Shape', () => {
      expect(shapeUsers(table())).toEqual(['bl,br,fl,fr']);
      const { out } = built(table(), (e) => (e === 'fa' ? loose : undefined));
      expect(out.joined).toHaveLength(2);
      // ONE note for the unlink (spec A13), the unlinked parts' flat names in flat order; never a skip.
      expect(out.notes).toEqual(['Front left leg and Front right leg unlinked: joinery gave them loose tenons their linked parts do not have.']);
      expect(out.skipped).toEqual([]);
      expect(mortised(out.doc)).toEqual(['fa', 'fl', 'fr']);
      expect(pairsOf(out.doc).map((p) => p.parts).sort()).toEqual(['fa|fl', 'fa|fr']);
      expect(shapeUsers(out.doc)).toEqual(['bl,br']);
      // Every mortise is half of a chosen pair: nothing at the back or side contacts, no spare.
      const paired = new Set(pairsOf(out.doc).flatMap((p) => p.halves));
      expect(halvesIn(out.doc).filter((h) => !paired.has(h))).toEqual([]);
      expect(faultsOf(out.doc)).toEqual([]);
    });

    it('a union mortise at a contact no chosen site names (a butt) is never written: every leg named, the legs are unlinked', () => {
      // Loose at both ends of the front and back aprons and at the left apron's front end only: the union would put the front left
      // leg's +z mortise on the back left leg too, where the left apron butts (unchosen).
      const { out, flat, sites } = built(table(), (e, r) => (e === 'fa' || e === 'ba' || (e === 'la' && r === 'fl') ? loose : undefined));
      expect(out.joined).toHaveLength(5);
      expect(out.notes).toEqual(['Front left leg, Front right leg, Back left leg and Back right leg unlinked: joinery gave them loose tenons their linked parts do not have.']);
      expect(pairsOf(out.doc).map((p) => p.parts).sort()).toEqual(['ba|bl', 'ba|br', 'fa|fl', 'fa|fr', 'fl|la']);
      const paired = new Set(pairsOf(out.doc).flatMap((p) => p.halves));
      expect(halvesIn(out.doc).filter((h) => !paired.has(h))).toEqual([]);
      expect(shapeUsers(out.doc)).toEqual([]);
      expect(siteOf(flat, sites, 'la', 'bl')).not.toBeUndefined();
      expect(faultsOf(out.doc)).toEqual([]);
    });

    it('a part no chosen site names gets no mortise, even at no contact: linked legs with no back apron, loose at the front', () => {
      // The union would put the front legs' mortises on the back legs' bare inside faces (no contact there).
      const doc = linkByRole(docOf(worldParts(table()).filter((b) => b.id !== 'ba').map(({ shape: _s, ...b }) => b as Board)), new Map(LEGS.map((id) => [id, 'leg'])));
      expect(shapeUsers(doc)).toEqual(['bl,br,fl,fr']);
      const { out } = built(doc, (e) => (e === 'fa' ? loose : undefined));
      expect(out.joined).toHaveLength(2);
      expect(out.notes).toEqual(['Front left leg and Front right leg unlinked: joinery gave them loose tenons their linked parts do not have.']);
      expect(mortised(out.doc)).toEqual(['fa', 'fl', 'fr']);
      expect(shapeUsers(out.doc)).toEqual(['bl,br']);
    });

    it('a stray no unlink cures is a skip note per site, never a throw (review C1)', () => {
      // A mocked plan that also "writes" the back left leg (unnamed, still linked to the back right one after every unlink).
      state.widen = (doc, plan) => ({ ...plan, parts: new Map([...plan.parts, ['bl', worldParts(doc).find((b) => b.id === 'bl')!]]) });
      const { out, tree, flat, sites } = built(table(), (e) => (e === 'fa' ? loose : undefined));
      expect(out.joined).toEqual([]);
      expect(out.doc).toBe(tree);
      const ids = [siteOf(flat, sites, 'fa', 'fl'), siteOf(flat, sites, 'fa', 'fr')].sort((x, y) => x - y);
      expect(out.skipped).toEqual(ids.map((site) => ({ site, reason: 'a linked part would get a mortise where no loose tenon was chosen' })));
      expect(out.notes).toEqual(ids.map((id) => `Front apron → ${id === siteOf(flat, sites, 'fa', 'fl') ? 'Front left leg' : 'Front right leg'}: left as a butt — a linked part would get a mortise where no loose tenon was chosen.`));
    });

    it('all four linked legs loose: the legs stay ONE Shape, every apron joined', () => {
      const { out } = built(table(), (e) => (['fa', 'ba', 'la', 'ra'].includes(e) ? loose : undefined));
      expect(out.joined).toHaveLength(8);
      expect(out.notes).toEqual([]);
      expect(shapeUsers(out.doc)).toEqual(['bl,br,fl,fr']);
      expect(pairsOf(out.doc)).toHaveLength(8);
      expect(faultsOf(out.doc)).toEqual([]);
    });
  });

  it('a together-plan string falls back per site: the other sites are joined, the refusing site gets the verbatim skip note', () => {
    const doc = frame([createBoard({ id: 'r2', name: 'Rail 2', posture: 'on-edge', rotation: 0, length: 10.5, width: 3, thickness: 0.75, position: [-5.25, 18, -0.375] })]);
    const refusal = 'Rail 2 is not joinable today.';
    state.refuse = (ids) => (ids.includes('r2') ? refusal : null);
    const { out, flat, sites } = built(doc, (e) => (e === 'ra' || e === 'r2' ? loose : undefined));
    // The together call, then one per site in site order.
    expect(planner).toHaveBeenCalledTimes(5);
    const r2 = [siteOf(flat, sites, 'r2', 'pa'), siteOf(flat, sites, 'r2', 'pb')];
    expect(out.joined).toEqual([siteOf(flat, sites, 'ra', 'pa'), siteOf(flat, sites, 'ra', 'pb')].sort((x, y) => x - y));
    expect(out.skipped).toEqual(r2.sort((x, y) => x - y).map((site) => ({ site, reason: 'Rail 2 is not joinable today' })));
    const pa = siteOf(flat, sites, 'r2', 'pa');
    expect(out.notes).toEqual(r2.map((id) => `Rail 2 → ${id === pa ? 'Post A' : 'Post B'}: left as a butt — Rail 2 is not joinable today.`));
    expect(pairsOf(out.doc).map((p) => p.parts).sort()).toEqual(['pa|ra', 'pb|ra']);
  });

  it('a skip is a note and repair feedback (the planner\'s reason, verbatim), never a mortise', () => {
    // 7/16" across: under the thinnest Auto tenon plus two walls (1/2"), the planner's `looseTooThin`.
    const doc = docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10, 7 / 16)]);
    const { out, tree, flat, sites } = built(doc, (e) => (e === 'ra' ? loose : undefined));
    expect(out.joined).toEqual([]);
    expect(out.doc).toBe(tree);
    expect(halvesIn(out.doc)).toEqual([]);
    const a = siteOf(flat, sites, 'ra', 'pa');
    const s = out.skipped.find((x) => x.site === a)!;
    expect(s.reason).toMatch(/too thin/);
    expect(out.notes).toContain(`Rail → Post A: left as a butt — ${s.reason}.`);
    const msg = jointsRepairMessage([], out.skipped);
    expect(msg).toContain(`Site ${a}: the loose tenon could not be made (${s.reason}); choose another joint.`);
    expect(jointsRepairMessage([])).toBe('The joints you chose cause 0 new problems:\n\n\nReturn the whole joint list again, changed to avoid them (for example, shorter tenons where two meet).');
  });

  it('a plan that neither joins nor skips a chosen contact is a refusal: per-site skip notes, never a throw (fix wave)', () => {
    // A mocked plan accounting for nothing (0 joints, no skips): no real plan reproduces it. Without the accounting guard every
    // site would count as joined and `assertRecognised` would throw inside the paid run's evaluate.
    state.refuse = () => ({ parts: new Map(), joints: 0, skipped: [], skippedIds: [], newTypes: [], doubled: 0 });
    const { out, tree, flat, sites } = built(frame(), (e) => (e === 'ra' || e === 'lo' ? loose : undefined));
    // The together call, then one per site.
    expect(planner).toHaveBeenCalledTimes(5);
    expect(out.joined).toEqual([]);
    expect(out.doc).toBe(tree);
    const why = 'the loose tenon plan did not account for this joint';
    const ids = (['ra', 'lo'] as const).flatMap((e) => (['pa', 'pb'] as const).map((r) => ({ e, r, site: siteOf(flat, sites, e, r) })))
      .sort((x, y) => x.site - y.site);
    expect(out.skipped).toEqual(ids.map(({ site }) => ({ site, reason: why })));
    const names: Record<string, string> = { ra: 'Rail', lo: 'Lower', pa: 'Post A', pb: 'Post B' };
    expect(out.notes).toEqual(ids.map(({ e, r }) => `${names[e]} → ${names[r]}: left as a butt — ${why}.`));
  });

  it('ASSERTED (inv 71): a joined site with no recognised pair throws', () => {
    // A mocked plan claiming both joints but writing nothing: no real plan reproduces it.
    state.refuse = () => ({ parts: new Map(), joints: 2, skipped: [], skippedIds: [], newTypes: [], doubled: 0 });
    expect(() => built(frame(), (e) => (e === 'ra' ? loose : undefined))).toThrow(/no loose pair is recognised/);
  });

  it('no loose choice: the input document object, and the planner is not called', () => {
    const { out, tree } = built(frame(), (e, r) => (e === 'lo' && r === 'pa' ? tenon : undefined));
    expect(out.doc).toBe(tree);
    expect(out).toEqual({ doc: tree, joined: [], skipped: [], notes: [] });
    expect(planner).not.toHaveBeenCalled();
  });
});
