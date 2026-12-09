import { useStore } from './store';
import { createDocument } from '../document/document';
import { cabinetsDoc } from '../document/treeFixtures';
import type { SavedViewCamera } from '../document/document';

const s = () => useStore.getState();
const cam: SavedViewCamera = { ortho: false, position: [10, 8, 12], target: [0, 1, 0] };
beforeEach(() => s().replaceDocument(createDocument('Test')));

describe('saved views store actions', () => {
  it('saveView appends View 1 with the current view state', () => {
    s().addBoard();
    const boardId = s().doc.boards[0]!.id;
    s().setSection({ axis: 'front', at: 2, flip: false });
    s().setHidden(boardId, true);
    const past = s().past.length;
    const id = s().saveView(cam);
    expect(id).toBeTruthy();
    expect(s().doc.views).toEqual([
      { id, name: 'View 1', camera: cam, section: { axis: 'front', at: 2, flip: false }, explode: 0, hidden: [boardId], selection: [], xray: false },
    ]);
    expect(s().past.length).toBe(past + 1);
  });

  it('names count up and stay unique', () => {
    s().saveView(cam);
    s().saveView(cam);
    expect(s().doc.views.map((v) => v.name)).toEqual(['View 1', 'View 2']);
    s().deleteView(s().doc.views[0]!.id);
    s().saveView(cam);
    const names = s().doc.views.map((v) => v.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBe(2);
  });

  it('is allowed while exploded, parts untouched', () => {
    s().addBoard();
    s().setExplode(0.5);
    const boards = s().doc.boards;
    const id = s().saveView(cam)!;
    expect(s().doc.views).toHaveLength(1);
    expect(s().doc.boards).toBe(boards);
    expect(s().doc.views[0]!.explode).toBe(0.5);
    s().updateView(id, { ...cam, ortho: true, height: 4 });
    expect(s().doc.views[0]!.camera.ortho).toBe(true);
    expect(s().renameView(id, 'Front')).toBe('Front');
    expect(s().doc.views[0]!.name).toBe('Front');
    s().deleteView(id);
    expect(s().doc.views).toEqual([]);
    expect(s().doc.boards).toBe(boards);
  });

  it('undo is refused while exploded, then removes the view', () => {
    s().addBoard();
    s().setExplode(0.5);
    s().saveView(cam);
    s().undo();
    expect(s().doc.views).toHaveLength(1);
    s().setExplode(0);
    s().undo();
    expect(s().doc.views).toEqual([]);
  });

  it('refused mid-gesture', () => {
    s().beginGesture();
    expect(s().saveView(cam)).toBeNull();
    expect(s().doc.views).toEqual([]);
    s().endGesture();
  });

  it('updateView replaces camera, section, explode, hidden; keeps id, name, order', () => {
    s().addBoard();
    const boardId = s().doc.boards[0]!.id;
    s().saveView(cam);
    s().saveView(cam);
    s().saveView(cam);
    const before = s().doc.views;
    const mid = before[1]!;
    const cam2: SavedViewCamera = { ortho: true, position: [1, 2, 3], target: [4, 5, 6], height: 7 };
    s().setSection({ axis: 'top', at: 1, flip: true });
    s().setHidden(boardId, true);
    s().setExplode(0.25);
    const past = s().past.length;
    s().updateView(mid.id, cam2);
    const v = s().doc.views;
    expect(v).toHaveLength(3);
    expect(v[1]).toEqual({ id: mid.id, name: mid.name, camera: cam2, section: { axis: 'top', at: 1, flip: true }, explode: 0.25, hidden: [boardId], selection: [], xray: false });
    expect(v[0]).toBe(before[0]);
    expect(v[2]).toBe(before[2]);
    expect(s().past.length).toBe(past + 1);
    s().updateView(mid.id, cam2);
    expect(s().past.length).toBe(past + 1);
  });

  it('renameView', () => {
    s().saveView(cam);
    s().saveView(cam);
    const [a, b] = s().doc.views;
    expect(s().renameView(a!.id, '  Shelf joint ')).toBe('Shelf joint');
    expect(s().renameView(a!.id, 'A › B')).toBe('A > B');
    expect(s().doc.views[0]!.name).toBe('A > B');
    const dup = s().renameView(b!.id, 'A > B');
    expect(dup).not.toBe('A > B');
    expect(s().doc.views[1]!.name).toBe(dup);
    const past = s().past.length;
    expect(s().renameView(b!.id, '   ')).toBe(dup);
    expect(s().renameView('nope', 'X')).toBe('');
    expect(s().past.length).toBe(past);
  });

  it('deleteView removes with one entry; unknown id is no entry', () => {
    s().saveView(cam);
    const id = s().doc.views[0]!.id;
    const past = s().past.length;
    s().deleteView('nope');
    expect(s().past.length).toBe(past);
    s().deleteView(id);
    expect(s().doc.views).toEqual([]);
    expect(s().past.length).toBe(past + 1);
  });

  it('edit() still refuses part edits while exploded', () => {
    s().setExplode(0.5);
    s().addGuide([0, 0, 0]); // calls edit() directly, with no readOnly() check of its own
    expect(s().doc.guides).toHaveLength(0);
  });

  describe('goToView and Group/Ungroup', () => {
    const twoBoards = () => { s().addBoard(); s().addBoard(); return s().doc.boards.map((b) => b.id); };

    it('goToView sets explode, section and hidden, and writes no doc', () => {
      const [a] = twoBoards();
      s().setSection({ axis: 'front', at: 2, flip: false });
      s().setHidden(a!, true);
      s().setExplode(0.5);
      const id = s().saveView(cam)!;
      s().setExplode(0);
      s().setSection(null);
      s().setHidden(a!, false);
      const doc = s().doc;
      const v = s().goToView(id);
      expect(v).toBe(s().doc.views[0]);
      expect(s().explode).toBe(0.5);
      expect(s().section).toEqual({ axis: 'front', at: 2, flip: false });
      expect(s().hiddenIds).toEqual([a]);
      expect(s().doc).toBe(doc);
    });

    it('skips a deleted part', () => {
      const [, b] = twoBoards();
      s().setHidden(b!, true);
      const id = s().saveView(cam)!;
      s().setHidden(b!, false);
      s().deleteBoard(b!);
      s().goToView(id);
      expect(s().hiddenIds).toEqual([]);
      s().undo();
      s().goToView(id);
      expect(s().hiddenIds).toEqual([b]);
    });

    it('its hide is its own entry', () => {
      const [a, b] = twoBoards();
      s().setHidden(b!, true);
      const id = s().saveView(cam)!;
      s().setHidden(b!, false);
      s().setHidden(a!, true);
      const past = s().past.length;
      s().goToView(id);
      expect(s().hiddenIds).toEqual([b]);
      expect(s().past.length).toBe(past + 1);
      s().undo();
      expect(s().hiddenIds).toEqual([a]);
    });

    it('go to A, go to B, undo gives A hidden set', () => {
      const [a, b] = twoBoards();
      s().setHidden(a!, true);
      const va = s().saveView(cam)!;
      s().setHidden(a!, false);
      s().setHidden(b!, true);
      const vb = s().saveView(cam)!;
      s().goToView(va);
      s().goToView(vb);
      expect(s().hiddenIds).toEqual([b]);
      s().undo();
      expect(s().hiddenIds).toEqual([a]);
    });

    it('no entry when the hidden set already matches', () => {
      twoBoards();
      const id = s().saveView(cam)!;
      const past = s().past.length;
      s().goToView(id);
      expect(s().past.length).toBe(past);
    });

    it('refused mid-gesture', () => {
      const [a] = twoBoards();
      s().setHidden(a!, true);
      const id = s().saveView(cam)!;
      s().setHidden(a!, false);
      s().setExplode(0);
      s().beginGesture();
      expect(s().goToView(id)).toBeNull();
      expect(s().hiddenIds).toEqual([]);
      s().endGesture();
      expect(s().goToView('nope')).toBeNull();
    });

    it('Group re-keys every views hidden in the same entry', () => {
      const [a] = twoBoards();
      s().setHidden(a!, true);
      s().saveView(cam);
      s().setHidden(a!, false);
      s().selectAll();
      const past = s().past.length;
      s().groupSelected();
      expect(s().past.length).toBe(past + 1);
      const now = s().doc.views[0]!.hidden;
      expect(now).toHaveLength(1);
      expect(now[0]).not.toBe(a);
      expect(now[0]!.endsWith(a!)).toBe(true);
      s().undo();
      expect(s().doc.views[0]!.hidden).toEqual([a]);
    });

    it('Ungroup of a hidden assembly lifts it in views', () => {
      const [a, b] = twoBoards();
      s().selectAll();
      s().groupSelected();
      const asm = s().selectedIds[0]!;
      s().setHidden(asm, true);
      s().saveView(cam);
      expect(s().doc.views[0]!.hidden).toEqual([asm]);
      s().selectBoard(asm);
      s().setHidden(asm, false);
      s().selectBoard(asm);
      const past = s().past.length;
      s().ungroupSelected();
      expect(s().past.length).toBe(past + 1);
      expect(s().doc.views[0]!.hidden.sort()).toEqual([a, b].sort());
      s().undo();
      expect(s().doc.views[0]!.hidden).toEqual([asm]);
    });

    it('Ungroup of an assembly inside a shared definition re-keys and lifts views in every placement, in ONE undo entry', () => {
      s().replaceDocument(cabinetsDoc());
      // view 1 hides the whole drawer in c1 and c3; view 2 hides one part inside the drawer in c2
      s().setHidden('c1/dr', true);
      s().setHidden('c3/dr', true);
      s().saveView(cam);
      s().setHidden('c1/dr', false);
      s().setHidden('c3/dr', false);
      s().setHidden('c2/dr/front', true);
      s().saveView(cam);
      s().setHidden('c2/dr/front', false);
      const before = s().doc.views.map((v) => [...v.hidden]);
      expect(before).toEqual([['c1/dr', 'c3/dr'], ['c2/dr/front']]);
      s().openAssembly('c1');
      s().selectBoard('c1/dr');
      const past = s().past.length;
      s().ungroupSelected();
      expect(s().past.length).toBe(past + 1);
      expect(s().doc.views.map((v) => v.hidden)).toEqual([['c1/front', 'c3/front'], ['c2/front']]);
      s().undo();
      expect(s().doc.views.map((v) => v.hidden)).toEqual(before);
    });
  });

  describe('the selection and X-ray (fu 540, schema 50)', () => {
    const three = () => { s().addBoard(); s().addBoard(); s().addBoard(); return s().doc.boards.map((b) => b.id); };
    // Select in this order, through the user's own action (a toggle-click adds at the end).
    const select = (ids: string[]) => { s().selectBoard(null); ids.forEach((id) => s().selectItem(id, true)); };

    it('Save keeps the selection in the order selected, and X-ray; going to it restores both', () => {
      const [a, b, c] = three();
      select([c!, a!]);
      s().setXray(true);
      const id = s().saveView(cam)!;
      expect(s().doc.views[0]).toMatchObject({ selection: [c, a], xray: true });
      select([b!]);
      s().setXray(false);
      s().goToView(id);
      expect(s().selectedIds).toEqual([c, a]);
      expect(s().xray).toBe(true);
    });

    it('a view saved with nothing selected and X-ray off clears both when gone to', () => {
      const [a] = three();
      select([]);
      const id = s().saveView(cam)!;
      select([a!]);
      s().setXray(true);
      s().goToView(id);
      expect(s().selectedIds).toEqual([]);
      expect(s().xray).toBe(false);
    });

    it('a part since deleted or hidden by the view is dropped; X-ray stays off when nothing survives', () => {
      const [a, b] = three();
      select([a!, b!]);
      s().setXray(true);
      const id = s().saveView(cam)!;
      // The view now names a gone part (a) and hides the other (b).
      s().replaceDocument({ ...s().doc, boards: s().doc.boards.filter((x) => x.id !== a), views: s().doc.views.map((v) => ({ ...v, hidden: [b!] })) });
      s().setXray(false);
      s().goToView(id);
      expect(s().selectedIds).toEqual([]);
      expect(s().xray).toBe(false);
    });

    it('a view saved before schema 50 (no selection) leaves the selection and X-ray alone', () => {
      const [a] = three();
      const old = { id: 'v-old', name: 'Old', camera: cam, section: null, explode: 0, hidden: [] };
      s().replaceDocument({ ...s().doc, views: [old] });
      select([a!]);
      s().setXray(true);
      s().goToView('v-old');
      expect(s().selectedIds).toEqual([a]);
      expect(s().xray).toBe(true);
    });

    it('Update captures the current selection and X-ray; an unchanged Update writes nothing', () => {
      const [a] = three();
      const id = s().saveView(cam)!;
      select([a!]);
      s().setXray(true);
      s().updateView(id, cam);
      expect(s().doc.views[0]).toMatchObject({ selection: [a], xray: true });
      const past = s().past.length;
      s().updateView(id, cam);
      expect(s().past.length).toBe(past);
    });
  });
});

