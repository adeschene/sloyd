import { describe, expect, it } from 'vitest';
import { libraryMatch, libraryPicks, canonicalHardware, copyHardwareUse, mergeHardware, pruneHardwareLinks, sameHardware, withHardwareLink, withHardwareTypes, withHardwareUse } from './hardwareModel';
import { createBoard, createDocument } from './document';
import { defaultHole } from './holes';
import { sameShared } from './links';
import type { Definition, FlatDocument, HardwareType, HoleRow, Shape, SloydDocument } from './types';

describe('hardwareModel', () => {
  it('canonicalHardware keeps the first entry per type, sorted', () => {
    expect(canonicalHardware([{ type: 'b', count: 2 }, { type: 'a', count: 1 }, { type: 'b', count: 5 }])).toEqual([{ type: 'a', count: 1 }, { type: 'b', count: 2 }]);
  });
  it('withHardwareUse sets and removes', () => {
    expect(withHardwareUse([], 'x', 3)).toEqual([{ type: 'x', count: 3 }]);
    expect(withHardwareUse([{ type: 'x', count: 3 }], 'x', null)).toEqual([]);
  });
  it('mergeHardware adds per type and refuses past the bound', () => {
    expect(mergeHardware([{ type: 'a', count: 2 }], [{ type: 'a', count: 3 }, { type: 'b', count: 1 }])).toEqual([{ type: 'a', count: 5 }, { type: 'b', count: 1 }]);
    expect(mergeHardware([{ type: 'a', count: 500 }], [{ type: 'a', count: 500 }])).toBeNull();
    expect(mergeHardware([{ type: 'a', count: 499 }], [{ type: 'a', count: 500 }])).toEqual([{ type: 'a', count: 999 }]);
  });
  it('sameHardware compares count and order', () => {
    expect(sameHardware([{ type: 'a', count: 1 }], [{ type: 'a', count: 2 }])).toBe(false);
    expect(sameHardware([{ type: 'a', count: 1 }, { type: 'b', count: 1 }], [{ type: 'b', count: 1 }, { type: 'a', count: 1 }])).toBe(false);
    expect(sameHardware([{ type: 'a', count: 1 }, { type: 'b', count: 1 }], [{ type: 'a', count: 1 }, { type: 'b', count: 1 }])).toBe(true);
  });
  it('withHardwareTypes returns the same doc when nothing changed', () => {
    const t: HardwareType = { id: 'h1', name: 'Hinge', packSize: 1, pricePerPack: 2 };
    const doc = { ...createDocument(), hardwareTypes: [t] };
    expect(withHardwareTypes(doc, undefined)).toBe(doc);
    expect(withHardwareTypes(doc, doc.hardwareTypes.map((x) => ({ ...x })))).toBe(doc);
    const changed = withHardwareTypes(doc, [{ ...t, pricePerPack: 3 }]);
    expect(changed).not.toBe(doc);
    expect(changed.hardwareTypes[0]!.pricePerPack).toBe(3);
  });
  it('sameShared sees hardware', () => {
    expect(sameShared(createBoard(), createBoard({ hardware: [{ type: 'a', count: 1 }] }))).toBe(false);
    expect(sameShared(createBoard(), createBoard())).toBe(true);
  });
});

const hole = (id: string): HoleRow => ({ ...defaultHole(createBoard()), id });
const flatOf = (p: Partial<FlatDocument>): FlatDocument => ({ ...createDocument(), ...p });
const docOf = (p: Partial<SloydDocument>): SloydDocument => ({ ...createDocument(), ...p });

describe('hardware links (row)', () => {
  it('canonicalHardware keeps a typed entry and links of one type', () => {
    expect(canonicalHardware([{ type: 's', count: 1, row: 'r2' }, { type: 's', count: 5 }, { type: 's', count: 2, row: 'r1' }]))
      .toEqual([{ type: 's', count: 5 }, { type: 's', count: 2, row: 'r1' }, { type: 's', count: 1, row: 'r2' }]);
    expect(canonicalHardware([{ type: 's', count: 2, row: 'r1' }, { type: 's', count: 9, row: 'r1' }])).toEqual([{ type: 's', count: 2, row: 'r1' }]);
  });
  it('withHardwareUse leaves links alone', () => {
    const base = [{ type: 's', count: 5 }, { type: 's', count: 2, row: 'r1' }];
    expect(withHardwareUse(base, 's', 7)).toEqual([{ type: 's', count: 7 }, { type: 's', count: 2, row: 'r1' }]);
    expect(withHardwareUse(base, 's', null)).toEqual([{ type: 's', count: 2, row: 'r1' }]);
  });
  it('withHardwareLink adds, edits and removes one link', () => {
    const base = [{ type: 's', count: 5 }];
    const added = withHardwareLink(base, 's', 'r1', 2);
    expect(added).toEqual([{ type: 's', count: 5 }, { type: 's', count: 2, row: 'r1' }]);
    const edited = withHardwareLink(added, 's', 'r1', 4);
    expect(edited).toEqual([{ type: 's', count: 5 }, { type: 's', count: 4, row: 'r1' }]);
    expect(withHardwareLink(edited, 's', 'r1', null)).toEqual([{ type: 's', count: 5 }]);
  });
  it('copyHardwareUse keeps row when present and adds no key when absent', () => {
    expect(copyHardwareUse({ type: 's', count: 1, row: 'r' })).toEqual({ type: 's', count: 1, row: 'r' });
    expect('row' in copyHardwareUse({ type: 's', count: 1 })).toBe(false);
  });
  it('mergeHardware refuses a linked entry', () => {
    expect(() => mergeHardware([{ type: 's', count: 1, row: 'r' }], [])).toThrow('mergeHardware: a linked entry on a container');
    expect(() => mergeHardware([], [{ type: 's', count: 1, row: 'r' }])).toThrow();
  });
  describe('pruneHardwareLinks', () => {
    const link = { type: 's', count: 2, row: 'r1' };
    it('drops a board link naming a missing row', () => {
      const b = createBoard({ holes: [hole('r2')], hardware: [{ type: 's', count: 1 }, link] });
      const out = pruneHardwareLinks(flatOf({ boards: [b] }));
      expect(out.boards[0]!.hardware).toEqual([{ type: 's', count: 1 }]);
    });
    it('drops a Shape link naming a missing row of the Shape', () => {
      const shape: Shape = { ...createBoard({ holes: [hole('r2')], hardware: [link] }), id: 'sh1' };
      const out = pruneHardwareLinks(docOf({ shapes: [shape] }));
      expect(out.shapes[0]!.hardware).toEqual([]);
    });
    it('prunes a board inside a definition', () => {
      const b = createBoard({ holes: [], hardware: [link] });
      const d: Definition = { id: 'd1', boards: [b], instances: [], hardware: [] };
      const out = pruneHardwareLinks(docOf({ definitions: [d] }));
      expect(out.definitions[0]!.boards[0]).toHaveProperty('hardware', []);
    });
    it('returns the same object when nothing dangles, and keeps resolving boards', () => {
      const b = createBoard({ holes: [hole('r1')], hardware: [link] });
      const doc = docOf({ boards: [b], definitions: [{ id: 'd1', boards: [createBoard({ hardware: [{ type: 's', count: 1 }] })], instances: [], hardware: [] }] });
      expect(pruneHardwareLinks(doc)).toBe(doc);
      const dirty = docOf({ boards: [b, createBoard({ holes: [], hardware: [link] })] });
      const out = pruneHardwareLinks(dirty);
      expect(out).not.toBe(dirty);
      expect(out.boards[0]).toBe(b);
    });
  });
});

describe('per (fu 666)', () => {
  it('copyHardwareUse carries per only when defined', () => {
    expect(copyHardwareUse({ type: 'h', count: 1, row: 'r', per: 4 })).toEqual({ type: 'h', count: 1, row: 'r', per: 4 });
    expect('per' in copyHardwareUse({ type: 'h', count: 1, row: 'r' })).toBe(false);
  });
  it('sameHardware and canonicalHardware see per', () => {
    expect(sameHardware([{ type: 'h', count: 1, row: 'r', per: 4 }], [{ type: 'h', count: 1, row: 'r', per: 2 }])).toBe(false);
    expect(canonicalHardware([{ type: 'h', count: 1, row: 'r', per: 4 }])).toEqual([{ type: 'h', count: 1, row: 'r', per: 4 }]);
  });
  it('withHardwareLink sets, keeps (omitted) and removes (1) per', () => {
    const a = withHardwareLink([], 'h', 'r', 1, 4);
    expect(a).toEqual([{ type: 'h', count: 1, row: 'r', per: 4 }]);
    expect(withHardwareLink(a, 'h', 'r', 2)).toEqual([{ type: 'h', count: 2, row: 'r', per: 4 }]);
    const c = withHardwareLink(a, 'h', 'r', 2, 1);
    expect(c).toEqual([{ type: 'h', count: 2, row: 'r' }]);
    expect('per' in c[0]!).toBe(false);
    expect('per' in withHardwareLink([], 'h', 'r', 1)[0]!).toBe(false);
  });
});

describe('libraryPicks', () => {
  const t = (id: string, name: string): HardwareType => ({ id, name, packSize: 1, pricePerPack: null });
  it('drops a library type whose id is a project type\'s', () => {
    expect(libraryPicks([t('a', 'Hinge')], [t('a', 'Other'), t('b', 'Glide')]).map((x) => x.id)).toEqual(['b']);
  });
  it('drops a name taken by a project type, case-insensitively and trimmed', () => {
    expect(libraryPicks([t('a', 'Hinge')], [t('x', '  hINGE '), t('y', 'Glide')]).map((x) => x.id)).toEqual(['y']);
  });
  it('keeps library order', () => {
    expect(libraryPicks([], [t('c', 'C'), t('a', 'A'), t('b', 'B')]).map((x) => x.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('libraryMatch (fu 1094)', () => {
  const t = (id: string, name: string, more: Partial<HardwareType> = {}): HardwareType => ({ id, name, packSize: 1, pricePerPack: null, ...more });
  const nut = t('lib-nut', '5/16" Nuts', { packSize: 25, pricePerPack: 6, weight: 0.01 });
  it('the library entry whose name matches ignoring case and surrounding spaces, whole', () => {
    expect(libraryMatch([t('x', 'Hinge'), nut], [], '5/16" nuts')).toEqual(nut);
    expect(libraryMatch([t('lib-h', '  hinge ')], [], 'Hinge')).toEqual(t('lib-h', '  hinge '));
  });
  it('none: no name match; the project holds the id; the project holds the name key', () => {
    expect(libraryMatch([nut], [], '5/16" washers')).toBeNull();
    expect(libraryMatch([nut], [t('lib-nut', 'Renamed')], '5/16" nuts')).toBeNull();
    expect(libraryMatch([nut], [t('p', '5/16" NUTS')], '5/16" nuts')).toBeNull();
  });
  it('never a marked library entry', () => {
    expect(libraryMatch([t('c', 'Cam fittings', { cam: true })], [], 'Cam fittings')).toBeNull();
  });
});
