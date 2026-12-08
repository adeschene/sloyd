import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import type { Board, SloydDocument } from '../document/document';
import type { LooseFields } from '../document/looseTenonPlan';
import { plainDoorFrame, thickRail } from '../document/looseTenonFixtures';
import { createDocument } from '../document/document';
import { flatDocument } from '../document/tree';
import { looseTenonJoints } from '../document/looseTenons';
import { DOMINO_MORTISE_LOCKED, LOOSE_MORTISE_LOCKED } from '../document/looseTenonText';

/*
 * Loose tenons Task 6: the store action `looseTenonButts` (`biscuitButts`' gates): ONE `edit` (one undo entry); a plan that
 * joins nothing writes nothing; exploded is a silent no-op; a stale id is null.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const ALL = ['stile-l', 'stile-r', 'rail-b', 'rail-t'];

beforeEach(() => setup(plainDoorFrame()));

describe('looseTenonButts', () => {
  it('ONE undo entry removes every planned mortise; redo restores them', () => {
    const before = s().doc;
    const r = s().looseTenonButts(ALL, AUTO);
    expect(r).toMatchObject({ joints: 4, skipped: 0 });
    expect(s().past.length).toBe(1);
    expect((s().doc.boards as Board[]).every((b) => (b.mortises?.length ?? 0) > 0)).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
    s().redo();
    expect((s().doc.boards as Board[]).every((b) => (b.mortises?.length ?? 0) > 0)).toBe(true);
  });

  it('a second press on a loose-tenoned frame joins nothing and adds no undo entry', () => {
    s().looseTenonButts(ALL, AUTO);
    const doc = s().doc;
    const past = s().past.length;
    const r = s().looseTenonButts(ALL, AUTO);
    expect(r).toMatchObject({ joints: 0, skipped: 4 });
    // Every joint skipped for its own reason (fu 911 (f)): the pairs are already there.
    const again = (a: string, b: string) => `Skipped ${a} – ${b}: already loose-tenoned (remove the mortises there first).`;
    expect(typeof r === 'object' && r !== null && r.note).toBe(['Nothing loose-tenoned.', again('Bottom rail', 'Left stile'), again('Top rail', 'Left stile'),
      again('Bottom rail', 'Right stile'), again('Top rail', 'Right stile')].join(' '));
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
  });

  it('a plan that skips every joint writes nothing and adds no undo entry', () => {
    // A typed Count of 24 leaves each 2 1/2" joint too short for a tenon: every joint skips.
    const before = s().doc;
    const r = s().looseTenonButts(ALL, { ...AUTO, count: 24 });
    expect(r).toMatchObject({ joints: 0, skipped: 4 });
    // The note names every skip and its reason (fu 911 (f)).
    const short = (a: string, b: string) => `Skipped ${a} – ${b}: too short for 24 loose tenons.`;
    expect(typeof r === 'object' && r !== null && r.note).toBe(['Nothing loose-tenoned.', short('Bottom rail', 'Left stile'), short('Top rail', 'Left stile'),
      short('Bottom rail', 'Right stile'), short('Top rail', 'Right stile')].join(' '));
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('mid-gesture is a silent no-op (fu 911 (f): the gesturing gate)', () => {
    useStore.setState({ gesturing: true });
    const before = s().doc;
    expect(s().looseTenonButts(ALL, AUTO)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('exploded is a silent no-op', () => {
    useStore.setState({ explode: 1 });
    const before = s().doc;
    expect(s().looseTenonButts(ALL, AUTO)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('a stale id is null and nothing changes', () => {
    const before = s().doc;
    expect(s().looseTenonButts([...ALL, 'gone'], AUTO)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });
});

describe('updateMortise on a paired mortise', () => {
  it('is refused with LOOSE_MORTISE_LOCKED and changes nothing; an unpaired mortise edits as before', () => {
    s().looseTenonButts(ALL, AUTO);
    const rail = (s().doc.boards as Board[]).find((b) => b.id === 'rail-b')!;
    const m = rail.mortises![0]!;
    const before = s().doc;
    const past = s().past.length;
    const r = s().updateMortise('rail-b', m.id, { station: m.station + 0.25, inset: m.inset, long: m.long, short: m.short, depth: m.depth });
    expect(r).toBe(LOOSE_MORTISE_LOCKED);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(past);
    // Removing the partner's mortise (found through the joint's pair) unpairs it.
    const flat = flatDocument(s().doc);
    const joint = looseTenonJoints(flat).find((lj) => [lj.a, lj.b].every((k) => ['rail-b', 'stile-l'].includes(flat.boards[k]!.id)))!;
    const pair = joint.pairs[0]!;
    const railIsA = flat.boards[joint.a]!.id === 'rail-b';
    const railM = railIsA ? pair.ma : pair.mb;
    const stileM = railIsA ? pair.mb : pair.ma;
    s().removeMortise('stile-l', stileM);
    const m2 = (s().doc.boards as Board[]).find((b) => b.id === 'rail-b')!.mortises!.find((x) => x.id === railM)!;
    const pastBefore = s().past.length;
    const ok = s().updateMortise('rail-b', railM, { station: m2.station + 0.0625, inset: m2.inset, long: m2.long, short: m2.short, depth: m2.depth });
    expect(ok).toBeNull();
    expect((s().doc.boards as Board[]).find((b) => b.id === 'rail-b')!.mortises!.find((x) => x.id === railM)!.station).toBe(m2.station + 0.0625);
    expect(s().past.length).toBe(pastBefore + 1);
  });
});

/*
 * Final fixes item 1: a mortise is SHARED (inv 45) — `updateMortise` writes it to the STORED part, so the lock covers every world
 * part sharing that storage (a Shape's users, a Definition's placements), not only the part being edited.
 */
describe('updateMortise across shared storage', () => {
  /** Two door frames, frame 2 five inches behind frame 1, its ids suffixed `-2`. */
  const twoFrames = (): SloydDocument => {
    const one = plainDoorFrame();
    const two = (one.boards as Board[]).map((b) => ({ ...b, id: `${b.id}-2`, name: `${b.name} 2`, position: [b.position[0], b.position[1], b.position[2] + 5] as [number, number, number] }));
    return { ...one, boards: [...(one.boards as Board[]), ...two] };
  };
  const jointsOf = (id: string) => {
    const flat = flatDocument(s().doc);
    return looseTenonJoints(flat).filter((j) => flat.boards[j.a]!.id === id || flat.boards[j.b]!.id === id).length;
  };
  const frameOneJoints = () => {
    const flat = flatDocument(s().doc);
    const one = new Set(ALL);
    return looseTenonJoints(flat).filter((j) => one.has(flat.boards[j.a]!.id) && one.has(flat.boards[j.b]!.id)).length;
  };

  it('a linked rail whose own mortise is unpaired is refused while its Shape-mate\'s copy is paired', () => {
    setup(twoFrames());
    s().linkBoards(['rail-b', 'rail-b-2']);
    expect(s().doc.shapes.length).toBe(1);
    const r0 = s().looseTenonButts([...ALL, ...ALL.map((id) => `${id}-2`)], AUTO);
    expect(r0).toMatchObject({ joints: 8, skipped: 0 });
    expect(frameOneJoints()).toBe(4);
    s().deleteBoards(['stile-l-2', 'stile-r-2']);
    expect(jointsOf('rail-b-2')).toBe(0); // frame 2's rail is paired with nothing of its own
    const flat = flatDocument(s().doc);
    const rail2 = flat.boards.find((b) => b.id === 'rail-b-2')!;
    const m = rail2.mortises![0]!;
    const before = s().doc;
    const past = s().past;
    const r = s().updateMortise('rail-b-2', m.id, { station: m.station + 0.0625, inset: m.inset, long: m.long, short: m.short, depth: m.depth });
    expect(r).toBe(LOOSE_MORTISE_LOCKED);
    expect(s().doc).toBe(before);
    expect(s().past).toBe(past);
    expect(frameOneJoints()).toBe(4);
  });

  it('a Definition placement with no partner is refused while another placement\'s copy is paired', () => {
    // Frame 1's stiles at the top level; its bottom rail stored ONCE in a Definition placed twice: in the frame, and 5" behind.
    setup(plainDoorFrame());
    s().looseTenonButts(ALL, AUTO);
    const doc = s().doc;
    const rail = (doc.boards as Board[]).find((b) => b.id === 'rail-b')!;
    const placed = (id: string, z: number) => ({ id, name: id, definition: 'def-rail', position: [rail.position[0], rail.position[1], z] as [number, number, number], rotation: 0 as const });
    setup({
      ...doc,
      boards: (doc.boards as Board[]).filter((b) => b.id !== 'rail-b'),
      definitions: [{ id: 'def-rail', boards: [{ ...rail, position: [0, 0, 0] }], instances: [], hardware: [] }],
      instances: [placed('inst-1', rail.position[2]), placed('inst-2', rail.position[2] + 5)],
    });
    expect(jointsOf('inst-1/rail-b')).toBe(2);
    expect(jointsOf('inst-2/rail-b')).toBe(0);
    const m = flatDocument(s().doc).boards.find((b) => b.id === 'inst-2/rail-b')!.mortises![0]!;
    const before = s().doc;
    const r = s().updateMortise('inst-2/rail-b', m.id, { station: m.station + 0.0625, inset: m.inset, long: m.long, short: m.short, depth: m.depth });
    expect(r).toBe(LOOSE_MORTISE_LOCKED);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
    expect(jointsOf('inst-1/rail-b')).toBe(2);
  });
});

/*
 * Dominos Task 4 (fu 899, Dominos spec §7, C5): a Domino mortise is read-only even unpaired; a paired one keeps the loose lock's
 * sentence (paired wins). Remove works on both.
 */
describe('updateMortise on a Domino mortise', () => {
  const DOMINO: LooseFields = { ...AUTO, domino: '5x30' };
  const railMortises = () => (s().doc.boards as Board[]).find((b) => b.id === 'rail-b')!.mortises!;
  const nudge = (id: string, mid: string) => {
    const m = (s().doc.boards as Board[]).find((b) => b.id === id)!.mortises!.find((x) => x.id === mid)!;
    return s().updateMortise(id, mid, { station: m.station + 0.0625, inset: m.inset, long: m.long, short: m.short, depth: m.depth });
  };

  it('paired: LOOSE_MORTISE_LOCKED (paired wins), nothing changes', () => {
    s().looseTenonButts(ALL, DOMINO);
    const m = railMortises()[0]!;
    expect(m.domino).toBe('5x30');
    const before = s().doc, past = s().past.length;
    expect(nudge('rail-b', m.id)).toBe(LOOSE_MORTISE_LOCKED);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(past);
  });

  it('unpaired (its partner removed): DOMINO_MORTISE_LOCKED, no undo entry; Remove still works on both halves', () => {
    s().looseTenonButts(ALL, DOMINO);
    const flat = flatDocument(s().doc);
    const joint = looseTenonJoints(flat).find((lj) => [lj.a, lj.b].every((k) => ['rail-b', 'stile-l'].includes(flat.boards[k]!.id)))!;
    const railIsA = flat.boards[joint.a]!.id === 'rail-b';
    const railM = railIsA ? joint.pairs[0]!.ma : joint.pairs[0]!.mb;
    const stileM = railIsA ? joint.pairs[0]!.mb : joint.pairs[0]!.ma;
    const count = (id: string) => (s().doc.boards as Board[]).find((b) => b.id === id)!.mortises!.length;
    const stileBefore = count('stile-l');
    s().removeMortise('stile-l', stileM);   // Remove on a paired Domino mortise
    expect(count('stile-l')).toBe(stileBefore - 1);
    const before = s().doc, past = s().past.length;
    expect(nudge('rail-b', railM)).toBe(DOMINO_MORTISE_LOCKED);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(past);
    expect(DOMINO_MORTISE_LOCKED).toBe('This mortise is cut for a Domino. To change it, remove it and loose-tenon the joint again.');
    const railBefore = count('rail-b');
    s().removeMortise('rail-b', railM);   // Remove on an unpaired one
    expect(count('rail-b')).toBe(railBefore - 1);
    expect(s().past.length).toBe(past + 1);
  });

  it('a shop-made unpaired mortise still edits (control)', () => {
    s().looseTenonButts(ALL, AUTO);
    const flat = flatDocument(s().doc);
    const joint = looseTenonJoints(flat).find((lj) => [lj.a, lj.b].every((k) => ['rail-b', 'stile-l'].includes(flat.boards[k]!.id)))!;
    const railIsA = flat.boards[joint.a]!.id === 'rail-b';
    s().removeMortise('stile-l', railIsA ? joint.pairs[0]!.mb : joint.pairs[0]!.ma);
    expect(nudge('rail-b', railIsA ? joint.pairs[0]!.ma : joint.pairs[0]!.mb)).toBeNull();
  });

  it('a Domino size writes the mortises AND the hardware type in ONE entry; one undo removes both', () => {
    const before = s().doc;
    const r = s().looseTenonButts(ALL, { ...AUTO, domino: '5x30' });
    expect(r).toMatchObject({ joints: 4, skipped: 0 });
    expect(s().past.length).toBe(1);
    expect(s().doc.hardwareTypes.length).toBe(before.hardwareTypes.length + 1);
    expect((s().doc.boards as Board[]).every((b) => (b.mortises?.length ?? 0) > 0)).toBe(true);
    s().undo();
    expect(s().doc.hardwareTypes).toEqual(before.hardwareTypes);
    expect((s().doc.boards as Board[]).some((b) => (b.mortises?.length ?? 0) > 0)).toBe(false);
  });
});

describe('looseTenonButts on a thick joint (fu 902)', () => {
  it('doubles it: the note says 2 rows, ONE undo entry, and undo restores the parts exactly', () => {
    const doc = { ...createDocument('Doubled'), boards: thickRail({ t: 1.5 }) };
    setup(doc);
    const before = s().doc;
    const r = s().looseTenonButts(['FL', 'AF'], AUTO);
    expect(r).toMatchObject({ joints: 1, skipped: 0, note: 'Loose-tenoned 1 joint in 2 rows.' });
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc).toEqual(before);
  });
});
