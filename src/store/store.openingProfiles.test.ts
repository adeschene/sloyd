import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument, partGeometry } from '../document/document';
import type { Board, ProfileCut, SloydDocument } from '../document/document';
import { cutoutCurve, handholdCurve } from '../document/curves';
import { profileFaults } from '../document/profiles';
import { geometryBoard } from '../document/document';

// fu 1150 (b) (opening profiles spec O1): a run `{ around }` names its curve by id, so every copy that mints fresh curve ids
// must carry the name with it (Duplicate and Copy in a row; the tree's own copies keep ids).
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const prof = (around: string, over: Partial<ProfileCut> = {}): ProfileCut => ({ id: 'p' + around, face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { around }, ...over });
const panel = () => createBoard({
  id: 'a', name: 'Panel', length: 16, width: 6, thickness: 0.75,
  curves: [
    { ...cutoutCurve({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 4, inset: 3, length: 4, width: 2, radius: 0.5 }), id: 'c' },
    { ...handholdCurve({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: 12, inset: 3, length: 3, width: 1 }), id: 'h' },
  ],
  profiles: [prof('c'), prof('h', { face: 'min' })],
});
const load = (doc: SloydDocument) => migrateDocument(JSON.parse(JSON.stringify(doc)));

beforeEach(() => setup({ ...createDocument('T'), boards: [panel()] }));

describe('a profile round an opening through Duplicate (fu 1150 (b))', () => {
  it('the copy\'s runs follow its own fresh curve ids, build unfaulted and survive a reload', () => {
    s().duplicateBoards(['a']);
    const [src, copy] = s().doc.boards as Board[];
    const ids = copy!.curves.map((c) => c.id);
    expect(ids).not.toContain('c');
    expect(ids).not.toContain('h');
    // each run names the copy's curve in the same place as the source's
    expect(copy!.profiles.map((p) => ('around' in p.run ? ids.indexOf(p.run.around) : -2))).toEqual([0, 1]);
    const v = geometryBoard(copy!);
    expect(v.profiles.map((p) => profileFaults(v, p))).toEqual([[], []]);
    expect(partGeometry(copy!).bodies.length).toBe(partGeometry(src!).bodies.length);
    const back = load(s().doc).boards[1] as Board;
    expect(back.profiles).toHaveLength(2);
  });
  it('a run round a pocket (fu 1156 (a)) follows the copy\'s pocket too, unfaulted', () => {
    const b = panel();
    setup({ ...createDocument('T'), boards: [{ ...b, curves: [{ ...b.curves[0]!, recess: { face: 'max', depth: 0.375 } }, b.curves[1]!] }] });
    s().duplicateBoards(['a']);
    const copy = s().doc.boards[1] as Board;
    expect(copy.profiles[0]!.run).toEqual({ around: copy.curves[0]!.id });
    const v = geometryBoard(copy);
    expect(profileFaults(v, v.profiles[0]!)).toEqual([]);
  });
});
