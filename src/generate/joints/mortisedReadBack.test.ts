import { describe, expect, it } from 'vitest';
import { designToDocument } from '../../document/generated';
import { flatDocument, migrateDocument } from '../../document/document';
import type { Board, FlatDocument, Mortise, SloydDocument } from '../../document/document';
import { axisFrame, toWorldOffset } from '../../document/geometry';
import { mortiseRegion, mortisesOf } from '../../document/mortises';
import { plainForRefine } from '../refine';
import { applyJoints } from './recipes';
import { findSites } from './sites';
import { GATE_REFUSAL } from './unjoin';
import { REPAIR_REFUSAL, repairDocument } from './repair';
import f1 from './fixtures/1-frames-duplicates.json?raw';

/**
 * fu 905 round 1, spec D5: a part joinery GREW and a mortise was later added to. Reading its joint back shrinks it and
 * moves the mortise in the world: the read-back's own resize (`readJoints`' `resizeAt`, unjoin.ts) re-anchors angle cuts,
 * holes, curves and profiles but NOT mortises (MEASURED, Task 4; the spec's "`resizeEnd` does not rebase them" is stale:
 * `resizeEnd` has rebased mortises since fu 721). The re-join leaves the part alone (D2). No new guard: these pin that the
 * existing proofs refuse it (Refine's gate, Repair's re-join and closing gate), and that a RECEIVER's mortise does not.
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
    //     rail back and `sameJoined` never compares mortises. So this pin IS about D2 (the re-join leaving the rail alone).
    // (b) The round trip is NOT exact: the mortise (world x −1.5 to −0.5 on the grown rail, station 9) is carried 1" along
    //     +X by the read-back (the plain rail at x −9, station still 9: x −0.5 to 0.5), and the gate's re-join keeps it there
    //     (`resizeEnd` rebases it to station 10: still x −0.5 to 0.5), 1" off the original, unseen by `sameJoined`. An echoed
    //     `runRefine` came back UNJOINED (the (c) guard, in its box-joint words) with the mortise 1" off.
    // So D5's refusal is PROTECTIVE, not merely conservative.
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
