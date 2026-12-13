import { useStore } from './store';
import { createDocument } from '../document/document';
import type { SavedViewCamera } from '../document/document';

/** Views out (fu 541, spec C1): the capture loop's store half writes no history and puts every view-state field back. */
const s = () => useStore.getState();
const cam: SavedViewCamera = { ortho: false, position: [10, 8, 12], target: [0, 1, 0] };
beforeEach(() => s().replaceDocument(createDocument('Test')));

const twoBoards = () => { s().addBoard(); s().addBoard(); return s().doc.boards.map((b) => b.id); };

describe('view capture (fu 541)', () => {
  it('showViewForCapture applies explode, section, hidden, selection and X-ray, and writes no history', () => {
    const [a, b] = twoBoards();
    s().setSection({ axis: 'front', at: 2, flip: false });
    s().setHidden(a!, true);
    s().setExplode(0.5);
    s().selectBoard(b!);
    s().setXray(true);
    const id = s().saveView(cam)!;
    s().setExplode(0);
    s().setSection(null);
    s().setHidden(a!, false);
    s().selectBoard(a!);
    s().setXray(false);
    const { doc, past, future } = s();
    const v = s().showViewForCapture(id);
    expect(v).toBe(s().doc.views[0]);
    expect(s().explode).toBe(0.5);
    expect(s().section).toEqual({ axis: 'front', at: 2, flip: false });
    expect(s().hiddenIds).toEqual([a]);
    expect(s().selectedIds).toEqual([b]);
    expect(s().xray).toBe(true);
    expect(s().doc).toBe(doc);
    expect(s().past).toBe(past);
    expect(s().future).toBe(future);
  });

  it('a hidden view part leaves the selection (selectionPatch), as goToView does', () => {
    const [a] = twoBoards();
    s().setHidden(a!, true);
    const id = s().saveView(cam)!;
    s().setHidden(a!, false);
    s().selectBoard(a!);
    // A pre-50 view: no selection of its own, so the current one is kept, filtered.
    useStore.setState({ doc: { ...s().doc, views: s().doc.views.map((v) => ({ ...v, selection: undefined, xray: undefined })) } });
    s().showViewForCapture(id);
    expect(s().selectedIds).toEqual([]);
  });

  it('restoreViewSnapshot puts every view-state field back, the same objects, after several views', () => {
    const [a, b] = twoBoards();
    s().setHidden(b!, true);
    s().setSection({ axis: 'side', at: 1, flip: true });
    const v1 = s().saveView(cam)!;
    s().setHidden(b!, false);
    s().setSection(null);
    s().setExplode(0.7);
    const v2 = s().saveView(cam)!;
    s().setExplode(0);
    s().selectBoard(a!);
    s().setTool('tape');
    const tapeAnchor = { kind: 'corner', owner: { id: a! }, at: [0, 0, 0] } as never;
    useStore.setState({ tapeAnchor, tapeHover: tapeAnchor });
    const before = { ...s() };
    const snap = s().viewSnapshot()!;
    s().showViewForCapture(v2);
    expect(s().tool).toBe('select'); // exploding switched it
    s().showViewForCapture(v1); // last: Right hidden, so the restore must SHOW it, with no history
    expect(s().hiddenIds).toEqual([b]);
    s().restoreViewSnapshot(snap);
    const after = s();
    // Written back through their one writers (invs 42, 43, 51): equal, not necessarily the same arrays.
    for (const k of ['section', 'hiddenIds', 'hiddenGuideIds', 'selectedIds', 'selectedGuideIds'] as const) {
      expect(after[k], k).toEqual(before[k]);
    }
    for (const k of ['explode', 'xray', 'tool', 'stretchGuide', 'grabbed', 'tapeAnchor', 'tapeHover', 'tapeAxis', 'tapeTyped', 'past', 'future', 'doc'] as const) {
      expect(after[k], k).toBe(before[k]);
    }
  });

  it('a guide selection comes back (exploding a view cleared it)', () => {
    s().addBoard();
    s().setExplode(0.6);
    const id = s().saveView(cam)!;
    s().setExplode(0);
    s().addGuide([1, 2, 3]);
    const g = s().doc.guides[0]!;
    s().selectGuide(g.id, false);
    expect(s().selectedGuideIds).toEqual([g.id]);
    const snap = s().viewSnapshot()!;
    s().showViewForCapture(id);
    expect(s().selectedGuideIds).toEqual([]);
    s().restoreViewSnapshot(snap);
    expect(s().selectedGuideIds).toEqual([g.id]);
  });

  it('a document changed under the loop: the view comes back through the writers, the held points do not', () => {
    const [a, b] = twoBoards();
    s().setExplode(0.5);
    const id = s().saveView(cam)!;
    s().setExplode(0);
    s().selectBoard(a!);
    s().setTool('tape');
    const tapeAnchor = { kind: 'corner', owner: { id: a! }, at: [0, 0, 0] } as never;
    useStore.setState({ tapeAnchor });
    const snap = s().viewSnapshot()!;
    s().showViewForCapture(id);
    s().setExplode(0);
    s().deleteBoard(b!); // an edit under the loop
    s().setExplode(0.5);
    s().restoreViewSnapshot(snap);
    expect(s().explode).toBe(0);
    expect(s().selectedIds).toEqual([a]);
    expect(s().tool).toBe('tape');
    expect(s().tapeAnchor).toBeNull();
  });

  it('refused mid-gesture', () => {
    const id = s().saveView(cam)!;
    s().beginGesture();
    expect(s().viewSnapshot()).toBeNull();
    expect(s().showViewForCapture(id)).toBeNull();
    s().endGesture();
  });

  it('an unknown id is null and changes nothing', () => {
    const before = s();
    expect(s().showViewForCapture('nope')).toBeNull();
    expect(s()).toBe(before);
  });
});
