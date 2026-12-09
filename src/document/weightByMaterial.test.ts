import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument } from './document';
import { weightByMaterial, weightOf, woodVolume } from './weight';
import { catalogOf } from './materials';
import { FRAME, frameParts } from './splineFixtures';
import { applySplines, splinePlan } from './splines';
import { applyKeys, keyPlan } from './keyedMiters';
import { doorFrame } from './looseTenonFixtures';
import type { BandType, CustomMaterial, FlatDocument, SloydDocument } from './types';

// fu 524: the piece's weight by material (Buying). The ONE property: it is `weightOf` split by material, exactly the same terms.
function agrees(f: FlatDocument) {
  const by = weightByMaterial(f);
  const w = weightOf(f);
  const known = [...by.values()].filter((v): v is number => v !== null);
  expect(known.reduce((s, v) => s + v, 0)).toBeCloseTo(w.pounds, 10);
  expect([...by].filter(([, v]) => v === null).map(([m]) => m)).toEqual(w.unweighed);
  return by;
}
const lb = (v: number, d: number) => (v / 1728) * d;

describe('weightByMaterial (fu 524)', () => {
  it('edging: the core at its part\'s material, the strip at its band\'s', () => {
    const walnut: BandType = { id: 'w', name: 'Walnut edging 1/4"', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'walnut', widthAllowance: 0.0625 };
    const shelf = createBoard({ name: 'Shelf', length: 30, width: 12, thickness: 0.75, material: 'plywood', bands: [{ side: { across: 'width', from: 'max' }, type: 'w' }] });
    const f = flatDocument({ ...createDocument('E'), boards: [shelf], bandTypes: [walnut] });
    const sv = 30 * 0.25 * 0.75;
    const cat = catalogOf(f);
    const by = agrees(f);
    expect([...by.keys()]).toEqual(['walnut', 'plywood'].sort((a, b) => cat.ids.indexOf(a) - cat.ids.indexOf(b)));
    expect(by.get('plywood')).toBeCloseTo(lb(woodVolume(shelf) - sv, cat.get('plywood')!.density!), 12);
    expect(by.get('walnut')).toBeCloseTo(lb(sv, cat.get('walnut')!.density!), 12);
  });

  it('a material with no density reads null, and nothing of it is counted elsewhere', () => {
    const ash: CustomMaterial = { id: 'm-s-ash00001', label: 'Ash', color: '#c0a080', kind: 'solid' };
    const f = flatDocument({ ...createDocument('N'), materials: [ash], boards: [
      createBoard({ id: 'a', name: 'A', length: 10, width: 4, thickness: 1, material: 'oak' }),
      createBoard({ id: 'b', name: 'B', length: 10, width: 4, thickness: 1, material: ash.id })] });
    const by = agrees(f);
    expect(by.get(ash.id)).toBeNull();
    expect(by.get('oak')).toBeCloseTo(lb(40, catalogOf(f).get('oak')!.density!), 12);
  });

  for (const through of [false, true]) {
    it(`walnut splines (${through ? 'through' : 'stopped'}): the fills move from maple to walnut, the sum unchanged`, () => {
      let doc: SloydDocument = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'maple' })) };
      const p = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through, material: 'walnut' });
      if (typeof p === 'string') throw new Error(p);
      doc = applySplines(doc, p);
      const f = flatDocument(doc);
      const by = agrees(f);
      expect(by.get('walnut')).toBeGreaterThan(0);
      const plain = weightByMaterial(flatDocument({ ...doc, boards: doc.boards.map((b) => ({ ...b, miterSlots: undefined })) }));
      const cat = catalogOf(f);
      const filled = by.get('walnut')! / cat.get('walnut')!.density!;
      expect(plain.get('maple')! - by.get('maple')!).toBeCloseTo(filled * cat.get('maple')!.density!, 12);
    });
  }

  it('walnut splines in a frame with NO density: the frame reads null and the walnut is not counted (fillDelta: no move)', () => {
    const nd: CustomMaterial = { id: 'm-s-frm00001', label: 'Unknown', color: '#a08060', kind: 'solid' };
    let doc: SloydDocument = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: nd.id })), materials: [nd] };
    const p = splinePlan(doc, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: 'walnut' });
    if (typeof p === 'string') throw new Error(p);
    doc = applySplines(doc, p);
    const by = agrees(flatDocument(doc));
    expect(by.get(nd.id)).toBeNull();
    expect(by.has('walnut')).toBe(false);
  });

  it('a no-density key material: its fills leave the maple and the key material reads null', () => {
    const nd: CustomMaterial = { id: 'm-s-key00002', label: 'NoDens', color: '#a08060', kind: 'solid' };
    const doc: SloydDocument = { ...createDocument('F'), boards: frameParts().map((b) => ({ ...b, material: 'maple' })), materials: [nd] };
    const p = keyPlan(doc, FRAME, { count: 1, kerf: 0.125, depth: 0.5, material: nd.id });
    if (typeof p === 'string') throw new Error(p);
    const f = flatDocument(applyKeys(doc, p));
    const by = agrees(f);
    expect(by.get(nd.id)).toBeNull();
    const unkeyed = weightByMaterial({ ...f, boards: f.boards.map((b) => ({ ...b, miterKeys: undefined })) });
    expect(by.get('maple')!).toBeLessThan(unkeyed.get('maple')! - 1e-9);
  });

  it('loose tenons: walnut rails into oak stiles, the oak gives up the engaged wood to walnut', () => {
    const f0 = doorFrame();
    const [sl, sr, rb, rt] = f0.boards;
    const f: FlatDocument = { ...f0, boards: [{ ...rb!, material: 'walnut' }, { ...rt!, material: 'walnut' }, { ...sl!, material: 'oak' }, { ...sr!, material: 'oak' }] };
    const by = agrees(f);
    const cat = catalogOf(f);
    const V = 0.25 * 2 * 1;
    const oakAlone = lb(woodVolume(sl!) + woodVolume(sr!), cat.get('oak')!.density!);
    expect(by.get('oak')).toBeCloseTo(oakAlone - 4 * lb(V, cat.get('oak')!.density!), 12);
  });

  it('an empty document: an empty map', () => {
    expect(weightByMaterial(flatDocument(createDocument('X'))).size).toBe(0);
  });
});
