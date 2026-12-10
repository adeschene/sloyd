import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { apronPlan, type ApronOptions } from './aprons';
import { applyApronPlan, pairNamed } from './apronTenonsFixture';
import { rakedStoolDocument, squareStoolDocument } from './stoolFixture';
import { dowelJoints } from './dowelJoints';
import { flatDocument, worldParts } from './tree';
import { createBoard, createDocument, migrateDocument } from './document';
import { linkByRole } from './roleLinks';
import { groupItems } from './treeOps';
import { assemblyKind, keptNote, keptParts, keptWhy } from './leanKeep';
import { hasCompoundCut } from './angleCuts';
import { documentToDesign } from './refineDesign';

/**
 * fu 682: Refine keeps a part DOWELLED to a kept part (`dowelJoints`, THE recogniser), with its Shape's other users, so a
 * Refine that would move a dowelled apron can no longer leave the kept leg's rows behind. A part that is kept stays kept as
 * before; a dowel joint between two DESCRIBED parts is still described (hole rows have words).
 */
const D: ApronOptions = { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 };
function add(doc: SloydDocument, a: string, b: string, o: ApronOptions = D): SloydDocument {
  const p = apronPlan(doc, pairNamed(doc, a, b), o);
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(doc, p);
}
const fourAprons = (doc: SloydDocument, o: ApronOptions = D) =>
  add(add(add(add(doc, 'Front right', 'Front left', o), 'Back left', 'Back right', o), 'Front right', 'Back right', o), 'Front left', 'Back left', o);
const APRONS = ['Apron', 'Apron (1)', 'Apron (2)', 'Apron (3)'];
const whyOf = (doc: SloydDocument) => { const k = keptParts(doc); return Object.fromEntries([...k.names, ...k.placements].map((n, i) => [n, keptWhy(doc, k)[i]])); };

describe('fu 682: a part dowelled to a kept part is kept', () => {
  it('rake 0: the legs lean (kept), the four aprons are dowelled to them, so all eight are kept; only the seat is described', () => {
    const doc = fourAprons(rakedStoolDocument(0));
    expect(dowelJoints(flatDocument(doc))).toHaveLength(8);
    const k = keptParts(doc);
    for (const a of APRONS) expect(k.names).toContain(a);
    const why = whyOf(doc);
    for (const a of APRONS) expect(why[a]).toBe('dowelled to a kept part');
    expect(why['Front right']).toBe('leaning, angled holes');   // kept for its own reasons: read as before, no new one
    const note = keptNote(doc)!;
    expect(note).toContain('"Apron" is dowelled to a kept part and is kept as is:');
    // fu 1007: the header is the old one (no dowel clause); the dowelled parts follow under their own sentence.
    const lines = note.split('\n');
    expect(lines[0]).toMatch(/^These parts lean, have angled holes, which|^These parts lean or have angled holes, which/);
    expect(lines[0]).not.toContain('dowel');
    const at = lines.indexOf('These parts are dowelled to the parts above (or linked to one that is), so Sloyd keeps them exactly where they are too, to keep those joints whole:');
    expect(at).toBe(5);
    expect(lines.slice(at + 1, at + 5).every((l) => l.startsWith('"Apron'))).toBe(true);
    const r = documentToDesign(doc, { distinct: 100, placed: 100 });
    if (!('design' in r)) throw new Error(JSON.stringify(r));
    expect(JSON.stringify(r.design)).not.toContain('"Apron');
  });

  it('the square stool keeps its aprons by the dowel joint even with every end\'s tiny `across` gone (the entry\'s fragility)', () => {
    const doc0 = fourAprons(squareStoolDocument());
    const strip = (b: Board): Board => ({ ...b, angleCuts: b.angleCuts.map((c) => { const { across: _a, ...rest } = c as typeof c & { across?: unknown }; return rest as typeof c; }) });
    const doc = { ...doc0, boards: doc0.boards.map((b) => (APRONS.includes(b.name) ? strip(b as Board) : b)) };
    const aprons = worldParts(doc).filter((b) => APRONS.includes(b.name));
    expect(aprons.some(hasCompoundCut)).toBe(false);
    expect(dowelJoints(flatDocument(doc))).toHaveLength(8);
    for (const a of APRONS) expect(keptParts(doc).names).toContain(a);
  });

  it('a kept apron\'s Shape twin elsewhere (dowelled to nothing) is kept with it: "linked to a kept part"', () => {
    const doc1 = add(rakedStoolDocument(0), 'Front right', 'Front left');
    const apron = doc1.boards.find((b) => b.name === 'Apron') as Board;
    const raw = migrateDocument({ ...doc1, boards: [...doc1.boards, { ...apron, id: 'spare', name: 'Spare', position: [apron.position[0], 40, apron.position[2]] }] });
    const doc = linkByRole(raw, new Map([[apron.id, 'apron'], ['spare', 'apron']]));
    expect(worldParts(doc).filter((b) => b.shape !== undefined && (b.name === 'Apron' || b.name === 'Spare'))).toHaveLength(2);
    const k = keptParts(doc);
    expect(k.names).toEqual(expect.arrayContaining(['Apron', 'Spare']));
    const why = whyOf(doc);
    expect(why.Apron).toBe('dowelled to a kept part');
    expect(why.Spare).toBe('linked to a kept part');
  });

  it('plumb legs, nothing kept: a dowelled table is DESCRIBED as before (a joint between described parts)', () => {
    const leg = (name: string, x: number, z: number) => createBoard({ name, posture: 'upright', length: 28, width: 1.5, thickness: 1.5, position: [x, 0, z] });
    const table = migrateDocument({ ...createDocument('Table'), boards: [leg('Front left', -15, 7.5), leg('Front right', 13.5, 7.5)] });
    const doc = add(table, 'Front left', 'Front right', { ...D, top: 28 });
    expect(dowelJoints(flatDocument(doc))).toHaveLength(2);
    const k = keptParts(doc);
    expect([k.names, k.placements]).toEqual([[], []]);
    expect(keptNote(doc)).toBeNull();
  });

  it('TRANSITIVE: the whole dowel-connected structure of a kept part is kept (a plain leg dowelled to a dowel-kept apron)', () => {
    const leg = (name: string, x: number, z: number) => createBoard({ name, posture: 'upright', length: 28, width: 1.5, thickness: 1.5, position: [x, 0, z] });
    const table = migrateDocument({ ...createDocument('Table'), boards: [leg('Front left', -15, 7.5), leg('Front right', 13.5, 7.5)] });
    const doc1 = add(table, 'Front left', 'Front right', { ...D, top: 28 });
    // Front left alone gains a reason of its own: a tilted bore near its foot (keepsExactly).
    const tilted = { id: 'tilt', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.5, along: 'length' as const, alongFrom: 'min' as const,
      station: 2, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.75, tiltAlong: 0.1 };
    const doc = { ...doc1, boards: doc1.boards.map((b) => (b.name === 'Front left' ? { ...b, holes: [...(b as Board).holes, tilted] } : b)) };
    const k = keptParts(doc);
    expect(k.names.sort()).toEqual(['Apron', 'Front left', 'Front right']);
    expect(whyOf(doc)).toEqual({ 'Front left': 'angled holes', Apron: 'dowelled to a kept part', 'Front right': 'dowelled to a kept part' });
  });

  it('aprons grouped into an assembly: the assembly is kept WHOLE, its kind "dowel joints"', () => {
    const doc1 = fourAprons(rakedStoolDocument(0));
    const g = groupItems(doc1, null, doc1.boards.filter((b) => APRONS.includes(b.name)).map((b) => b.id))!;
    const k = keptParts(g.doc);
    expect(k.definitions).toHaveLength(1);
    expect(k.placements).toHaveLength(1);
    expect(assemblyKind(g.doc, k.instances[0]!)).toBe('dowel joints');
    expect(keptNote(g.doc)).toContain('is an assembly with dowel joints and is kept as is:');
  });
});
