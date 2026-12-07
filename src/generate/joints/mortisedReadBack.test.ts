import { describe, expect, it } from 'vitest';
import { designToDocument } from '../../document/generated';
import { flatDocument, migrateDocument } from '../../document/document';
import type { BiscuitSlot, Board, FlatDocument, Mortise, SloydDocument } from '../../document/document';
import { axisFrame, toWorldOffset } from '../../document/geometry';
import { mortiseRegion, mortisesOf } from '../../document/mortises';
import { plainForRefine } from '../refine';
import { applyJoints } from './recipes';
import { findSites } from './sites';
import { GATE_REFUSAL, readJoints } from './unjoin';
import { REPAIR_REFUSAL, repairDocument } from './repair';
import f1 from './fixtures/1-frames-duplicates.json?raw';

/**
 * fu 905 round 1, spec D5: a part joinery GREW and a mortise was later added to. Reading its joint back shrinks it; the
 * read-back's own resize (`readJoints`' `resizeAt`) keeps the mortise in the wood, as `resizeEnd` does (fixed in Task 4: it
 * did not, and the plain part carried the mortise 1" off; pinned at the end of this file). The re-join leaves the part alone
 * (D2), so the gate's proof fails. No new guard: these pin that the existing proofs refuse it (Refine's gate, Repair's
 * re-join and closing gate), and that a RECEIVER's mortise does not.
 */
type P = { name: string; at: [number, number, number]; size: [number, number, number] };
const design = (...parts: P[]) => flatDocument(designToDocument({
  name: 'T',
  parts: parts.map((p) => ({ name: p.name, material: 'oak', at: { x: p.at[0], y: p.at[1], z: p.at[2] }, size: { x: p.size[0], y: p.size[1], z: p.size[2] } })),
}).doc);
/** A mortise on a part's broad (thickness) face, `station` along its length: hole-like, never in the bodies. */
const broadMortise = (id: string, station: number): Mortise =>
  ({ id, face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station, acrossFrom: 'min', inset: 1, long: 1, short: 0.25, depth: 0.5 });

/** Two 1-3/4" posts, an 18" rail between them, joined mortise-and-tenon at both ends (the rail GROWN 1" at each). */
function joinedFrame(): SloydDocument {
  const flat = design(
    { name: 'Post A', at: [0, 0, 0], size: [1.75, 28, 1.75] },
    { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] },
    { name: 'Post B', at: [19.75, 0, 0], size: [1.75, 28, 1.75] },
  );
  const sites = findSites(flat);
  const rail = flat.boards.findIndex((b) => b.name === 'Rail');
  const out = applyJoints(flat, sites, sites.map((s) => (s.enter === rail
    ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 1 } : { site: s.id, joint: 'butt' as const })));
  expect(out.skipped).toEqual([]);
  return migrateDocument(out.doc);
}
/** `doc` with `m` stored on the root part `name`. */
const mortised = (doc: SloydDocument, name: string, m: Mortise): SloydDocument =>
  migrateDocument({ ...doc, boards: doc.boards.map((b) => (b.name === name ? { ...b, mortises: [m] } : b)) });
const part = (doc: FlatDocument, name: string) => doc.boards.find((b) => b.name === name)!;
/** A mortise's WORLD box (min and max per world axis), through the ONE turn table (inv 44). */
function mortiseWorld(b: Board, m: Mortise): [number, number][] {
  const r = mortiseRegion(b, m);
  const frame = axisFrame(b);
  return [0, 1, 2].map((k) => {
    const [a, z] = r[frame[k]!.dim].map((u) => b.position[k]! + toWorldOffset(b, k, u, frame));
    return [Math.min(a!, z!), Math.max(a!, z!)];
  });
}

describe('the joined-then-mortised frame (fixture)', () => {
  it('the rail was grown 1" at each end and both posts were mortised', () => {
    const f = flatDocument(joinedFrame());
    expect(part(f, 'Rail').length).toBe(20);
    expect(part(f, 'Rail').position[0]).toBe(part(f, 'Post A').position[0] + 1.75 - 1);
    expect(part(f, 'Post A').cuts).toHaveLength(1);
    expect(part(f, 'Post B').cuts).toHaveLength(1);
  });

  it('CONTROL: without the mortise, Refine reads both joints back (the gate is reached and passes)', () => {
    const base = plainForRefine(joinedFrame());
    if ('refused' in base) throw new Error(base.refused.message);
    expect(base.joints!.map((j) => `${j.enter}->${j.receive} ${j.choice.joint}`).sort())
      .toEqual(['Rail->Post A mortise-tenon', 'Rail->Post B mortise-tenon']);
    expect(part(flatDocument(base.plain), 'Rail').length).toBe(18);
  });
});

describe('a grown-then-mortised part is refused by the existing proofs (fu 905 D5)', () => {
  it('Refine refuses a grown-then-mortised part through its gate', () => {
    // MEASURED (Task 4 step 3), with recipes.ts' `jointed` reverted to `cornerJointed` (D2's widening removed):
    // (a) Refine does NOT refuse: `plainForRefine` returns the plain design and both joints — the gate's re-join grows the
    //     rail back. So this pin IS about D2 (the re-join leaving the rail alone).
    // (b) Before the `resizeAt` fix the round trip was NOT exact: the read-back carried the mortise 1" along +X and the
    //     re-join kept it there, unseen by `sameJoined`. After the fix it IS exact: the mortise stays at world x −1.5 to
    //     −0.5 on the grown rail (station 9), the plain rail (x −9, L 18, station 8) and the re-joined rail (station 9).
    //     An echoed `runRefine` still comes back UNJOINED (the (c) guard: Refine keeps the mortised rail, so its re-join
    //     would change it), the mortise in place. So D5's refusal is now CONSERVATIVE, not protective.
    const doc = mortised(joinedFrame(), 'Rail', broadMortise('m1', 9));
    expect(mortisesOf(part(flatDocument(doc), 'Rail'))).toHaveLength(1);
    expect(plainForRefine(doc)).toEqual({ refused: { reason: 'joints', message: GATE_REFUSAL } });
  });

  it('a RECEIVER\'s mortise does not block the read-back: the two joints, the post\'s mortise unchanged', () => {
    const m = broadMortise('m1', 5);
    const doc = mortised(joinedFrame(), 'Post A', m);
    const before = part(flatDocument(doc), 'Post A');
    expect(mortisesOf(before)).toEqual([m]);
    const base = plainForRefine(doc);
    if ('refused' in base) throw new Error(base.refused.message);
    expect(base.joints!.map((j) => `${j.enter}->${j.receive} ${j.choice.joint}`).sort())
      .toEqual(['Rail->Post A mortise-tenon', 'Rail->Post B mortise-tenon']);
    const after = part(flatDocument(base.plain), 'Post A');
    expect(after.mortises).toEqual(before.mortises);
    expect(mortiseWorld(after, m)).toEqual(mortiseWorld(before, m));
  });
});

describe('Repair refuses a grown-then-mortised part (fu 905 D5)', () => {
  // Fixture 1: two placements of one definition (a leg and an 18" rail), the rail tenoned into the leg 1-3/16" (GROWN at its
  // min end), each copy of the leg carrying the other copy's mortise too (the duplicate the bug wrote).
  const damaged = () => migrateDocument(JSON.parse(f1).damaged) as SloydDocument;
  /** `doc` with `m` stored on the definition part named `own` (every placement of it). */
  const onDefinition = (doc: SloydDocument, own: string, m: Mortise): SloydDocument => migrateDocument({ ...doc,
    definitions: doc.definitions.map((d) => ({ ...d, boards: d.boards.map((b) => (b.name === own ? { ...b, mortises: [m] } : b)) })) });

  it('CONTROL: without the mortise the fixture is repaired (Repair reaches its re-join and passes)', () => {
    const r = repairDocument(damaged());
    expect(r).not.toBeNull();
    expect(r).not.toHaveProperty('refused');
  });

  it('Repair refuses it', () => {
    // MEASURED (Task 4 step 3), with the widening reverted: Repair does NOT refuse; it repairs (2 cuts dropped: the re-join
    // grows the rail back, so its rejoin and closing gate pass), and both copies of the rail keep their size, place and
    // mortise exactly (Repair's output is `{ ...stored, cuts }`). So this pin, too, is about D2, but here the refusal is
    // CONSERVATIVE: without it the repair would have been exact.
    const doc = onDefinition(damaged(), 'Rail', broadMortise('m1', 9));
    expect(flatDocument(doc).boards.filter((b) => b.name.endsWith('Rail') && mortisesOf(b).length === 1)).toHaveLength(2);
    expect(repairDocument(doc)).toEqual({ refused: REPAIR_REFUSAL });
  });

  it('a RECEIVER\'s mortise does not block it: the leg mortised low, the repair stands and keeps the mortise', () => {
    const m = broadMortise('m1', 5);
    const doc = onDefinition(damaged(), 'Leg', m);
    const r = repairDocument(doc);
    if (r === null || 'refused' in r) throw new Error(`expected a repair, got ${JSON.stringify(r)}`);
    for (const b of flatDocument(r.doc).boards.filter((x) => x.name.endsWith('Leg'))) expect(b.mortises).toEqual([m]);
  });
});

describe('the read-back keeps a grown part\'s mortise and face biscuit slot in the wood (fu 905 Task 4 fix)', () => {
  // `readJoints`' `resizeAt` is `resizeEnd`'s inverse: it re-anchors mortises (fu 721) and face biscuit slots (fu 857) as
  // `resizeEnd` does. Before the fix it did neither, and the plain rail carried the mortise 1" along +X in the world.
  /** A face biscuit slot on the rail's broad face, `station` from its min end along its length. */
  const slot = (station: number): BiscuitSlot =>
    ({ id: 's1', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station, long: 2, acrossFrom: 'min', inset: 1, short: 0.15625, depth: 0.5, biscuit: '20' });
  /** World x of a point `u` along a part's length (through the ONE turn table, inv 44). */
  const worldX = (b: Board, u: number) => b.position[0]! + toWorldOffset(b, 0, u, axisFrame(b));
  const read = (flat: FlatDocument) => {
    const r = readJoints(flat);
    if ('refused' in r) throw new Error(r.refused);
    expect(r.joints.map((j) => `${j.enter}->${j.receive}`).sort()).toEqual(['Rail->Post A', 'Rail->Post B']);
    return part({ ...flat, boards: r.plain }, 'Rail');
  };

  it('a mortise: the plain rail\'s mortise has the joined rail\'s world box (shrunk 1" at its min end, station 9 → 8)', () => {
    const flat = flatDocument(mortised(joinedFrame(), 'Rail', broadMortise('m1', 9)));
    const joined = part(flat, 'Rail');
    const plain = read(flat);
    expect(plain.length).toBe(18);
    expect(plain.mortises!.map((m) => m.station)).toEqual([8]);
    expect(mortiseWorld(plain, plain.mortises![0]!)).toEqual(mortiseWorld(joined, joined.mortises![0]!));
  });

  it('a face biscuit slot: its near end keeps its world x (station 9 → 8)', () => {
    const flat = flatDocument(joinedFrame());
    const rail = part(flat, 'Rail');
    rail.biscuitSlots = [slot(9)];
    const plain = read(flat);
    expect(plain.biscuitSlots!.map((x) => x.station)).toEqual([8]);
    expect(worldX(plain, plain.biscuitSlots![0]!.station)).toBe(worldX(rail, 9));
  });
});
