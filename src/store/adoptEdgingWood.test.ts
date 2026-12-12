import { useStore } from './store';
import { createDocument, worldParts } from '../document/document';
import type { BandType, Board, CustomMaterial, SloydDocument } from '../document/document';
import { BUILT_IN_BAND } from '../document/bandModel';

// fu 1041: Materials & prices' Save may bring a custom wood in for an edging (Use library version). `applyMaterials` must keep a
// wood that ONLY the planned band types use: judged against the document with them, both paths, in ONE undo entry.
const s = () => useStore.getState();
const teak: CustomMaterial = { id: 'm-s-teak', label: 'Teak', color: '#996633', kind: 'solid' };
const mine: BandType = { id: 'b-teak', name: 'Teak edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const lib: BandType = { ...mine, material: 'm-s-teak', thickness: 0.3 };
const part = (id: string): Board => ({ id, name: id, length: 28, width: 4, thickness: 0.75,
  position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [],
  curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] });
const base = (): SloydDocument => ({ ...createDocument('Edge'), bandTypes: [BUILT_IN_BAND, mine], boards: [part('a')] });

beforeEach(() => s().replaceDocument(base()));

describe('applyMaterials keeps a wood only a planned band type uses (fu 1041)', () => {
  it('plain path: wood and edging land together; one undo removes both', () => {
    const before = s().doc;
    const past = s().past.length;
    s().applyMaterials([teak], undefined, [BUILT_IN_BAND, lib]);
    expect(s().doc.materials).toEqual([teak]);
    expect(s().doc.bandTypes).toEqual([BUILT_IN_BAND, lib]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toBe(before);
  });
  it('assign path: the same', () => {
    const past = s().past.length;
    s().applyMaterials([teak], { ids: ['a'], material: 'pine' }, [BUILT_IN_BAND, lib]);
    expect(s().doc.materials).toEqual([teak]);
    expect(s().doc.bandTypes).toEqual([BUILT_IN_BAND, lib]);
    expect(worldParts(s().doc)[0]!.material).toBe('pine');
    expect(s().past.length).toBe(past + 1);
  });
  it('a wood nothing uses, even with the band types, is still not written', () => {
    const past = s().past.length;
    s().applyMaterials([teak], undefined, undefined);
    expect(s().doc.materials).toEqual([]);
    expect(s().past.length).toBe(past);
  });
});
