import { useStore } from './store';
import { createDocument, migrateDocument, worldParts } from '../document/document';
import type { Board, Definition, HardwareType, HoleRow, SloydDocument } from '../document/document';
import { hardwareTotals } from '../document/hardware';
import { carcass } from '../document/camJointFixtures';
import { squareStoolDocument, stoolLegs, stoolSeat } from '../document/stoolFixture';

const s = () => useStore.getState();
const TYPES: HardwareType[] = [
  { id: 'h-hinge', name: 'Hinge', packSize: 1, pricePerPack: 2 },
  { id: 'h-screw', name: 'Screw', packSize: 100, pricePerPack: null },
];
const part = (id: string, x: number): Board => ({ id, name: id, length: 28, width: 1.75, thickness: 1.75,
  position: [x, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [],
  curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] });
const base = (): SloydDocument => ({ ...createDocument('HW'), hardwareTypes: TYPES, boards: [part('a', 0), part('b', 10)] });

beforeEach(() => s().replaceDocument(base()));

describe('setHardware', () => {
  it('a stranded entry (its type gone) is removed by null, one undo entry; setting it is still refused', () => {
    const stranded = { ...part('a', 0), hardware: [{ type: 'h-gone', count: 2 }] };
    s().replaceDocument({ ...base(), boards: [stranded, part('b', 10)] });
    const past = s().past.length;
    s().setHardware({ kind: 'part', id: 'a' }, 'h-gone', 3);
    expect(s().past.length).toBe(past);
    s().setHardware({ kind: 'part', id: 'a' }, 'h-gone', null);
    expect(worldParts(s().doc).find((b) => b.id === 'a')!.hardware).toEqual([]);
    expect(s().past.length).toBe(past + 1);
  });

  it('a part set is one undo entry and undo restores the previous doc', () => {
    const before = s().doc;
    const past = s().past.length;
    s().setHardware({ kind: 'part', id: 'a' }, 'h-hinge', 2);
    expect(worldParts(s().doc).find((b) => b.id === 'a')!.hardware).toEqual([{ type: 'h-hinge', count: 2 }]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('null removes; a no-op set writes no entry', () => {
    s().setHardware({ kind: 'part', id: 'a' }, 'h-hinge', 2);
    const past = s().past.length;
    const doc = s().doc;
    s().setHardware({ kind: 'part', id: 'a' }, 'h-hinge', 2);
    s().setHardware({ kind: 'part', id: 'b' }, 'h-hinge', null);
    expect(s().past.length).toBe(past);
    expect(s().doc).toBe(doc);
    s().setHardware({ kind: 'part', id: 'a' }, 'h-hinge', null);
    expect(worldParts(s().doc).find((b) => b.id === 'a')!.hardware).toEqual([]);
    expect(s().past.length).toBe(past + 1);
  });

  it('a shaped part set lands on its Shape and changes every user', () => {
    s().linkBoards(['a', 'b']);
    s().setHardware({ kind: 'part', id: 'a' }, 'h-screw', 4);
    expect(s().doc.shapes[0]!.hardware).toEqual([{ type: 'h-screw', count: 4 }]);
    expect(worldParts(s().doc).map((b) => b.hardware)).toEqual([[{ type: 'h-screw', count: 4 }], [{ type: 'h-screw', count: 4 }]]);
  });

  it('an assembly set changes its definition', () => {
    s().selectAll();
    s().groupSelected();
    const path = s().doc.instances[0]!.id;
    s().setHardware({ kind: 'assembly', path }, 'h-hinge', 3);
    expect(s().doc.definitions[0]!.hardware).toEqual([{ type: 'h-hinge', count: 3 }]);
    expect(s().doc.hardware).toEqual([]);
  });

  it('a project set writes doc.hardware', () => {
    s().setHardware({ kind: 'project' }, 'h-screw', 12);
    expect(s().doc.hardware).toEqual([{ type: 'h-screw', count: 12 }]);
  });

  it('is refused while exploded', () => {
    s().setExplode(0.5);
    const doc = s().doc;
    s().setHardware({ kind: 'project' }, 'h-screw', 12);
    expect(s().doc).toBe(doc);
  });

  it('is refused for an unknown type and for counts 0, 1000, 2.5', () => {
    const doc = s().doc;
    const past = s().past.length;
    s().setHardware({ kind: 'project' }, 'h-nope', 1);
    for (const n of [0, 1000, 2.5, Number.NaN]) s().setHardware({ kind: 'project' }, 'h-hinge', n);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
  });
});

describe('applyMaterials hardware types', () => {
  it('adds the type in one entry; an identical list adds none', () => {
    const next = [...TYPES, { id: 'h-pull', name: 'Pull', packSize: 1, pricePerPack: 3 }];
    const past = s().past.length;
    const before = s().doc;
    s().applyMaterials([], undefined, undefined, next);
    expect(s().doc.hardwareTypes).toEqual(next);
    expect(s().past.length).toBe(past + 1);
    s().applyMaterials([], undefined, undefined, next.map((t) => ({ ...t })));
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('rides the assign path in the same entry', () => {
    const next = [...TYPES, { id: 'h-pull', name: 'Pull', packSize: 1, pricePerPack: 3 }];
    const past = s().past.length;
    s().applyMaterials([], { ids: ['a'], material: 'pine' }, undefined, next);
    expect(s().doc.hardwareTypes).toEqual(next);
    expect(worldParts(s().doc)[0]!.material).toBe('pine');
    expect(s().past.length).toBe(past + 1);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Hardware from holes (spec §3.5, §4.4): the link action, edit()'s prune, and every path that keeps a row's id.
// ---------------------------------------------------------------------------------------------------------------------

const ROW: HoleRow = { id: 'r1', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min',
  station: 2, count: 8, pitch: 3, acrossFrom: 'min', inset: 0.875 };
const holed = (id: string, x: number): Board => ({ ...part(id, x), holes: [{ ...ROW }] });
const linkedBase = (): SloydDocument => ({ ...createDocument('HW'), hardwareTypes: TYPES, boards: [holed('a', 0), part('b', 10)] });
const at = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const SCREW_LINK = (row: string, count = 1) => ({ type: 'h-screw', count, row });

describe('setHoleHardware', () => {
  beforeEach(() => s().replaceDocument(linkedBase()));

  it('setHoleHardware adds a link; one undo entry; undo removes it', () => {
    const before = s().doc;
    const past = s().past.length;
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    expect(at('a').hardware).toEqual([SCREW_LINK('r1', 2)]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toBe(before);
    expect(at('a').hardware).toEqual([]);
  });

  it('setHoleHardware with the same count pushes no undo entry', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    const doc = s().doc;
    const past = s().past.length;
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    s().setHoleHardware('a', 'r1', 'h-hinge', null); // removing an absent link
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
    s().setHoleHardware('a', 'r1', 'h-screw', null);
    expect(at('a').hardware).toEqual([]);
    expect(s().past.length).toBe(past + 1);
  });

  it('setHoleHardware refuses 0, 1000, 1.5, an unknown type, an unknown row (doc unchanged)', () => {
    const doc = s().doc;
    const past = s().past.length;
    for (const n of [0, 1000, 1.5, -1, Number.NaN]) s().setHoleHardware('a', 'r1', 'h-screw', n);
    s().setHoleHardware('a', 'r1', 'h-nope', 1);
    s().setHoleHardware('a', 'r-nope', 'h-screw', 1);
    s().setHoleHardware('b', 'r1', 'h-screw', 1); // a row of ANOTHER part
    s().setHoleHardware('gone', 'r1', 'h-screw', 1);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
    // The bounds themselves are accepted.
    s().setHoleHardware('a', 'r1', 'h-screw', 999);
    expect(at('a').hardware).toEqual([SCREW_LINK('r1', 999)]);
    s().setHoleHardware('a', 'r1', 'h-screw', 1);
    expect(at('a').hardware).toEqual([SCREW_LINK('r1', 1)]);
  });

  it('is refused while exploded', () => {
    s().setExplode(0.5);
    const doc = s().doc;
    s().setHoleHardware('a', 'r1', 'h-screw', 1);
    expect(s().doc).toBe(doc);
  });

  it('setHardware on a typed entry keeps that type\'s links', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    s().setHardware({ kind: 'part', id: 'a' }, 'h-screw', 5);
    expect(at('a').hardware).toEqual([{ type: 'h-screw', count: 5 }, SCREW_LINK('r1', 2)]);
    s().setHardware({ kind: 'part', id: 'a' }, 'h-screw', null);
    expect(at('a').hardware).toEqual([SCREW_LINK('r1', 2)]);
  });

  it('removeHoleRow drops the row\'s links in the same undo entry; undo restores both', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    s().setHoleHardware('a', 'r1', 'h-hinge', 1);
    s().setHardware({ kind: 'part', id: 'a' }, 'h-screw', 4); // a typed entry stays
    const before = s().doc;
    const past = s().past.length;
    s().removeHoleRow('a', 'r1');
    expect(at('a').holes).toEqual([]);
    expect(at('a').hardware).toEqual([{ type: 'h-screw', count: 4 }]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toBe(before);
    expect(at('a').hardware).toEqual([{ type: 'h-hinge', count: 1, row: 'r1' }, { type: 'h-screw', count: 4 }, SCREW_LINK('r1', 2)]);
  });

  it('a shaped part\'s link is written to the Shape', () => {
    s().replaceDocument({ ...linkedBase(), boards: [holed('a', 0), holed('b', 10)] });
    s().linkBoards(['a', 'b']);
    expect(s().doc.shapes).toHaveLength(1);
    s().setHoleHardware('a', 'r1', 'h-screw', 3);
    expect(s().doc.shapes[0]!.hardware).toEqual([SCREW_LINK('r1', 3)]);
    expect(worldParts(s().doc).map((b) => b.hardware)).toEqual([[SCREW_LINK('r1', 3)], [SCREW_LINK('r1', 3)]]);
  });

  it('Duplicate, copy in a row and Ungroup keep a part\'s link', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    const linkedOk = (b: Board) => {
      expect(b.holes).toHaveLength(1);
      expect(b.hardware).toEqual([SCREW_LINK(b.holes[0]!.id, 2)]);
    };
    // Duplicate
    s().duplicateBoards(['a']);
    const dup = worldParts(s().doc).filter((b) => b.id !== 'a' && b.id !== 'b');
    expect(dup).toHaveLength(1);
    linkedOk(dup[0]!);
    linkedOk(at('a'));
    expect(dup[0]!.holes[0]!.id).not.toBe('r1'); // the COPY's row, not the source's
    expect(at('a').hardware).toEqual([SCREW_LINK('r1', 2)]); // the source's link untouched
    // Copy in a row
    s().replaceDocument(linkedBase());
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    s().copyInRow(['a'], 3, 2, 1, 4);
    const row = worldParts(s().doc).filter((b) => b.id !== 'a' && b.id !== 'b');
    expect(row).toHaveLength(2);
    for (const b of row) { linkedOk(b); expect(b.holes[0]!.id).not.toBe('r1'); }
    expect(at('a').hardware).toEqual([SCREW_LINK('r1', 2)]);
    // Group, then Ungroup
    s().replaceDocument(linkedBase());
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    s().selectAll();
    s().groupSelected();
    linkedOk(worldParts(s().doc).find((b) => b.name === 'a')!);
    s().selectAll();
    s().ungroupSelected();
    expect(s().doc.instances).toEqual([]);
    linkedOk(worldParts(s().doc).find((b) => b.name === 'a')!);
  });

  it('Duplicate re-points two links to the copy\'s fresh rows and keeps them canonical (sorted by the NEW row ids)', () => {
    // Rows stored z then a, so the copy's fresh ids sort z's first: the remapped links must be re-sorted, not kept in the
    // source's canonical order (a, z).
    const two: Board = { ...part('a', 0), holes: [{ ...ROW, id: 'z' }, { ...ROW, id: 'a', station: 3 }],
      hardware: [{ type: 'h-screw', count: 2, row: 'a' }, { type: 'h-screw', count: 3, row: 'z' }] };
    s().replaceDocument({ ...linkedBase(), boards: [two, part('b', 10)] });
    s().duplicateBoards(['a']);
    const dup = worldParts(s().doc).find((b) => b.id !== 'a' && b.id !== 'b')!;
    const [newZ, newA] = dup.holes.map((h) => h.id);
    expect(newZ! < newA!).toBe(true); // the precondition: the copy's ids sort z's first, so only a re-sort is canonical
    expect([newZ, newA]).not.toContain('z');
    expect([newZ, newA]).not.toContain('a');
    const expected = [SCREW_LINK(newA!, 2), SCREW_LINK(newZ!, 3)].sort((p, q) => (p.row < q.row ? -1 : 1));
    expect(dup.hardware).toEqual(expected);
    expect(at('a').hardware).toEqual(two.hardware); // the source untouched
  });

  it('Ungroup of ONE placement of a twice-placed definition keeps the link on both the lifted copy and the other placement', () => {
    const inDef: Board = { ...holed('p', 0), hardware: [SCREW_LINK('r1', 2)] };
    const d: Definition = { id: 'd1', boards: [inDef], instances: [], hardware: [] };
    s().replaceDocument({ ...createDocument('HW'), hardwareTypes: TYPES, boards: [], definitions: [d],
      instances: [{ id: 'i1', name: 'Case', definition: 'd1', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Case 2', definition: 'd1', position: [40, 0, 0], rotation: 0 }] });
    expect(hardwareTotals(s().doc).find((t) => t.type.id === 'h-screw')!.total).toBe(2 * 8 * 2);
    s().selectBoard('i1');
    s().ungroupSelected();
    expect(s().doc.instances.map((i) => i.id)).toEqual(['i2']);
    const lifted = s().doc.boards as Board[];
    expect(lifted).toHaveLength(1);
    expect(lifted[0]!.holes).toHaveLength(1);
    expect(lifted[0]!.hardware).toEqual([SCREW_LINK(lifted[0]!.holes[0]!.id, 2)]);
    const placed = s().doc.definitions.find((x) => x.id === 'd1')!.boards[0] as Board;
    expect(placed.hardware).toEqual([SCREW_LINK('r1', 2)]);
    // Both copies still count: the lifted part once, the remaining placement once.
    const t = hardwareTotals(s().doc).find((x) => x.type.id === 'h-screw')!;
    expect(t.total).toBe(2 * 8 * 2);
    expect(t.uses.map((l) => l.fromHoles)).toEqual([16, 16]);
  });

  it('an edit touching no links leaves hardware arrays the SAME objects', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    const hw = (s().doc.boards.find((b) => b.id === 'a') as Board).hardware;
    s().setHardware({ kind: 'part', id: 'b' }, 'h-hinge', 1);
    s().updateBoard('b', { length: 30 });
    s().setHardware({ kind: 'project' }, 'h-hinge', 2);
    expect((s().doc.boards.find((b) => b.id === 'a') as Board).hardware).toBe(hw);
  });
});

describe('setHoleHardware: a re-fit keeps the linked row (spec §3.5 audit)', () => {
  const linkFirst = (id: string) => {
    const r = worldParts(s().doc).find((b) => b.id === id)!.holes[0]!;
    s().setHoleHardware(id, r.id, 'h-screw', 2);
    expect(worldParts(s().doc).find((b) => b.id === id)!.hardware).toEqual([SCREW_LINK(r.id, 2)]);
    return r;
  };

  it('Fit the joint again (cam joint, fu 602) on a linked B bore', () => {
    const c = carcass();
    s().replaceDocument({ ...c.doc, hardwareTypes: TYPES });
    expect(s().addCamJoint([c.shelf, c.left], null, null)).not.toBeNull();
    // The shelf moved up 2" the way a person moves it (one edit), so the joint is out of fit.
    const [x, y, z] = at(c.shelf).position;
    s().updateBoard(c.shelf, { position: [x, y + 2, z] });
    expect(at(c.shelf).position).toEqual([x, y + 2, z]);
    const row = linkFirst(c.left);
    const r = s().addCamJoint([c.shelf, c.left], null, null);
    expect(r).not.toBeNull();
    expect(typeof r).not.toBe('string');
    const left = worldParts(s().doc).find((b) => b.id === c.left)!;
    const now = left.holes.find((h) => h.id === row.id);
    expect(now).toBeDefined();
    expect(now).not.toEqual(row); // the bore really moved
    expect(left.hardware).toEqual([SCREW_LINK(row.id, 2)]);
  });

  it('Bore leg sockets re-run on a linked socket row', () => {
    s().replaceDocument({ ...migrateDocument({ ...createDocument('Down'), boards: [...stoolLegs(), stoolSeat()] }), hardwareTypes: TYPES });
    const seat = () => worldParts(s().doc).find((b) => b.name === 'Seat')!;
    expect(s().boreLegSockets(seat().id, 1)).toBeNull();
    const fr = worldParts(s().doc).find((b) => b.name === 'Front right')!;
    const rows0 = seat().holes;
    s().updateBoard(fr.id, { position: [fr.position[0], fr.position[1] - 1 / 64, fr.position[2]] });
    // Link every socket, so the one the re-run replaces is linked whichever it is.
    for (const r of rows0) s().setHoleHardware(seat().id, r.id, 'h-screw', 2);
    expect(s().boreLegSockets(seat().id, 1)).toBeNull();
    const rows = seat().holes;
    expect(rows.map((r) => r.id)).toEqual(rows0.map((r) => r.id));
    expect(rows).not.toEqual(rows0); // a socket really was replaced
    expect(seat().hardware).toEqual(rows0.map((r) => SCREW_LINK(r.id, 2)).sort((p, q) => (p.row < q.row ? -1 : 1)));
  });

  it('Fit the stretcher again on a linked leg socket', () => {
    s().replaceDocument({ ...squareStoolDocument(), hardwareTypes: TYPES });
    const byName = (n: string) => worldParts(s().doc).find((b) => b.name === n)!;
    const O = { size: 1, diameter: 5 / 8 };
    expect(s().addStretcher([byName('Front right').id, byName('Front left').id], 6, O.size, O.diameter)).toBeNull();
    expect(s().addStretcher([byName('Back left').id, byName('Back right').id], 6, O.size, O.diameter)).toBeNull();
    const all = ['Front left', 'Front right', 'Back left', 'Back right'].map((n) => byName(n).id);
    expect(s().setLean(all, { rake: 10 }, { keepSign: true })).toBeNull();
    expect(s().levelEnds(byName('Front right').id)).toBeNull();
    expect(s().levelEnds(byName('Front left').id)).toBeNull();
    const leg = byName('Front right');
    expect(leg.holes.length).toBeGreaterThan(0);
    const row = linkFirst(leg.id);
    const rung = worldParts(s().doc).find((b) => b.name.startsWith('Stretcher'))!;
    const past = s().past.length;
    expect(s().fitStretcher(rung.id)).toBeNull();
    expect(s().past.length).toBe(past + 1);
    const after = byName('Front right');
    const now = after.holes.find((h) => h.id === row.id);
    expect(now).toBeDefined();
    expect(now).not.toEqual(row); // the socket really was re-fitted
    expect(after.hardware).toEqual([SCREW_LINK(row.id, 2)]);
  });
});

describe('setHoleHardware: per (fu 666, one item per group of N holes)', () => {
  beforeEach(() => s().replaceDocument(linkedBase()));
  const link = (row: string, count: number, per?: number) => ({ type: 'h-screw', count, row, ...(per !== undefined ? { per } : {}) });

  it('stores per with ONE undo entry; undo restores the link without it', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 1);
    const before = s().doc;
    const past = s().past.length;
    s().setHoleHardware('a', 'r1', 'h-screw', 1, 4);
    expect(at('a').hardware).toEqual([link('r1', 1, 4)]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toBe(before);
    expect(at('a').hardware).toEqual([link('r1', 1)]);
    expect('per' in at('a').hardware[0]!).toBe(false);
  });

  it('omitted per keeps the stored per; per 1 removes the key', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 1, 4);
    s().setHoleHardware('a', 'r1', 'h-screw', 3);
    expect(at('a').hardware).toEqual([link('r1', 3, 4)]);
    s().setHoleHardware('a', 'r1', 'h-screw', 3, 1);
    expect(at('a').hardware).toEqual([link('r1', 3)]);
    expect('per' in at('a').hardware[0]!).toBe(false);
  });

  it('per 0, 1.5, 1000, -1, NaN does nothing (no edit, no undo entry); 999 is accepted', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 2, 4);
    const doc = s().doc;
    const past = s().past.length;
    for (const p of [0, 1.5, 1000, -1, Number.NaN]) s().setHoleHardware('a', 'r1', 'h-screw', 5, p);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
    s().setHoleHardware('a', 'r1', 'h-screw', 2, 999);
    expect(at('a').hardware).toEqual([link('r1', 2, 999)]);
  });

  it('per with count null is ignored (the link is removed, even with an invalid per)', () => {
    for (const p of [0, Number.NaN]) {
      s().setHoleHardware('a', 'r1', 'h-screw', 2, 4);
      s().setHoleHardware('a', 'r1', 'h-screw', null, p);
      expect(at('a').hardware).toEqual([]);
    }
  });

  it('setting the same count and per twice pushes no second undo entry (inv 4)', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 2, 4);
    const past = s().past.length;
    const doc = s().doc;
    s().setHoleHardware('a', 'r1', 'h-screw', 2, 4);
    expect(s().past.length).toBe(past);
    expect(s().doc).toBe(doc);
  });

  it('survives Group then Ungroup, and Link then Make unique', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 1, 4);
    s().selectAll();
    s().groupSelected();
    expect(worldParts(s().doc).find((b) => b.name === 'a')!.hardware).toEqual([link('r1', 1, 4)]);
    s().selectAll();
    s().ungroupSelected();
    expect(worldParts(s().doc).find((b) => b.name === 'a')!.hardware).toEqual([link('r1', 1, 4)]);
    // Two identical users, Link them (linksToShapes), then make each unique again.
    s().replaceDocument({ ...linkedBase(), boards: [holed('a', 0), holed('b', 10)] });
    s().setHoleHardware('a', 'r1', 'h-screw', 1, 4);
    s().setHoleHardware('b', 'r1', 'h-screw', 1, 4);
    s().linkBoards(['a', 'b']);
    expect(s().doc.shapes).toHaveLength(1);
    expect(at('a').hardware).toEqual([link('r1', 1, 4)]);
    expect(at('b').hardware).toEqual([link('r1', 1, 4)]);
    s().unlinkBoards(['b']);
    expect(at('b').hardware).toEqual([link('r1', 1, 4)]);
    expect(at('a').hardware).toEqual([link('r1', 1, 4)]);
  });

  it('Duplicate carries per to the copy\'s fresh row id', () => {
    s().setHoleHardware('a', 'r1', 'h-screw', 2, 4);
    s().duplicateBoards(['a']);
    const dup = worldParts(s().doc).find((b) => b.id !== 'a' && b.id !== 'b')!;
    const newRow = dup.holes[0]!.id;
    expect(newRow).not.toBe('r1');
    expect(dup.hardware).toEqual([link(newRow, 2, 4)]);
  });

  it('on a Shape the edit reaches the Shape once and the totals count both users', () => {
    s().replaceDocument({ ...linkedBase(), boards: [holed('a', 0), holed('b', 10)] });
    s().linkBoards(['a', 'b']);
    s().setHoleHardware('a', 'r1', 'h-screw', 1, 4);
    expect(s().doc.shapes).toHaveLength(1);
    expect(s().doc.shapes[0]!.hardware).toEqual([link('r1', 1, 4)]);
    expect(at('b').hardware).toEqual([link('r1', 1, 4)]);
    const t = hardwareTotals(s().doc).find((x) => x.type.id === 'h-screw')!;
    expect(t.total).toBe(2 * Math.ceil(8 / 4)); // 8 holes per part, one per 4, both users
  });
});
