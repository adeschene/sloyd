import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument, migrateDocument } from '../document/document';
import { worldParts } from '../document/tree';
import type { CustomMaterial, SloydDocument } from '../document/types';

/**
 * The store writes nothing the loader would change (code review R4): what autosave stores is what the next load reads.
 * `reloaded` is the loader's view of the live document; every case asserts it equals the document itself.
 */
const s = () => useStore.getState();
const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v);
const asStored = (d: SloydDocument) => JSON.stringify(canon(JSON.parse(JSON.stringify(d))));
const reloaded = (d: SloydDocument) => JSON.stringify(canon(migrateDocument(JSON.parse(JSON.stringify(d)))));

describe('unlink every user of a link at once (S2)', () => {
  const walnut: CustomMaterial = { id: 'm-s-walnut01', kind: 'solid', label: 'Black walnut', color: '#5a3d2b' };
  function linkedPair(): string[] {
    s().replaceDocument(createDocument('Unlink'));
    s().addBoard();
    s().addBoard();
    const ids = s().doc.boards.map((b) => b.id);
    s().updateBoards([ids[1]!], { position: [10, 0, 0] });
    s().linkBoards(ids);
    s().applyMaterials([walnut], { ids: [ids[0]!], material: walnut.id });
    return ids;
  }
  it('leaves no zero-user Shape, and its custom material goes with the parts that use it', () => {
    const ids = linkedPair();
    expect(s().doc.shapes).toHaveLength(1);
    s().unlinkBoards(ids);
    expect(s().doc.shapes).toEqual([]);
    for (const id of ids) expect(worldParts(s().doc).find((b) => b.id === id)!.material).toBe(walnut.id);
    expect(s().doc.materials.map((m) => m.id)).toEqual([walnut.id]);
    expect(reloaded(s().doc)).toBe(asStored(s().doc));
  });
  it('a material only the Shape used leaves with it', () => {
    const ids = linkedPair();
    // Both users repainted pine one at a time would go through the Shape (material is shared); unlink, then repaint.
    s().unlinkBoards(ids);
    s().updateBoards(ids, { material: 'pine' });
    expect(s().doc.materials).toEqual([]);
    expect(reloaded(s().doc)).toBe(asStored(s().doc));
  });
  it('unlinking one of three keeps the Shape for the other two', () => {
    s().replaceDocument(createDocument('Unlink'));
    for (let i = 0; i < 3; i += 1) s().addBoard();
    const ids = s().doc.boards.map((b) => b.id);
    s().linkBoards(ids);
    s().unlinkBoards([ids[0]!]);
    expect(s().doc.shapes).toHaveLength(1);
    expect(reloaded(s().doc)).toBe(asStored(s().doc));
  });
});

/**
 * No non-finite number is ever stored (R4). JSON writes NaN and ±Infinity as `null`, and the loader then refuses the whole
 * project ("invalid length"). Typed text cannot produce one (parseLength, the price parsers); this is the store's own
 * backstop for a computed value: `edit()` refuses the document and nothing changes.
 */
describe('a non-finite number never reaches the document (R4)', () => {
  const CASES: Array<[string, (ids: string[], bad: number) => unknown]> = [
    ['length', (ids, bad) => s().updateBoards([ids[0]!], { length: bad })],
    ['width', (ids, bad) => s().updateBoards([ids[0]!], { width: bad })],
    ['position', (ids, bad) => s().updateBoards([ids[0]!], { position: [bad, 0, 0] })],
    ['a group move', (ids, bad) => s().moveGroupTo(ids.slice(0, 2), [bad, 0, 0])],
    ['a guide', (_ids, bad) => s().addGuide([bad, 0, 0])],
    ['a hole diameter', (ids, bad) => s().addHoleRows(ids[0]!, [{ face: 'thickness', from: 'max', diameter: bad, depth: 0.25, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 1, acrossFrom: 'min', inset: 1 }])],
    ['a cut depth', (ids, bad) => { const c = worldParts(s().doc).find((b) => b.id === ids[0])!.cuts[0]!; return s().updateCut(ids[0]!, c.id, { depth: bad }); }],
    ['a kerf', (_ids, bad) => s().setKerf(bad)],
  ];
  for (const bad of [NaN, Infinity, -Infinity]) {
    for (const [label, run] of CASES) {
      it(`${label}: ${bad}`, () => {
        s().replaceDocument(createDocument('Finite'));
        s().addBoard();
        s().addBoard();
        const ids = s().doc.boards.map((b) => b.id);
        s().addCut(ids[0]!);
        s().updateBoards([ids[1]!], { position: [10, 0, 0] });
        s().undo();
        const doc = s().doc, past = s().past.length, future = s().future.length;
        run(ids, bad);
        expect(s().doc).toBe(doc);
        expect(s().past.length).toBe(past);
        expect(s().future.length).toBe(future);
        expect(reloaded(s().doc)).toBe(asStored(s().doc));
      });
    }
  }
  it('a linked part too', () => {
    s().replaceDocument(createDocument('Finite'));
    s().addBoard();
    s().addBoard();
    const ids = s().doc.boards.map((b) => b.id);
    s().linkBoards(ids);
    const doc = s().doc;
    s().updateBoards([ids[0]!], { length: Infinity });
    expect(s().doc).toBe(doc);
  });
});
