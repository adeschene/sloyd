import { mirrorDim } from '../document/frames';
import { worldParts } from '../document/tree';
import { ARCH } from '../document/curveFixtures';
import { sameCurve } from '../document/curves';
import { worldSolids } from '../document/designCheck';
import { useStore, HOLE_TILT_PAST_BOUND, HEAD_NOT_WIDER, HEAD_TOO_DEEP, HEAD_ON_TILT, TILT_ON_HEAD, LEAN_SET_TURNS_HOLES, LEAN_TURNS_HOLES } from './store';
import type { AngleCut, Board, Lean, Shape, SloydDocument } from '../document/document';
import { profileFromFields } from '../document/profiles';
import { BUILT_IN_BAND, newBandType } from '../document/bandModel';
import type { ProfileSide } from '../document/types';
import { taperCut } from '../document/document';
import { leanMap, slopeOf, worldSlopes } from '../document/lean';
import { levelFaces } from '../document/leanContacts';
import { isLevelled, LEVEL_TOP_CUT, levelCutOf, levelPlan, sameLevelLine, type LevelPlan } from '../document/levelEnds';
import { partGeometry } from '../document/bodies';
import { toWorld } from '../document/snapPoints';
import { holeInstances } from '../document/holes';
import { partBounds, partsBounds, postureRefusal } from '../document/document';
import { snapToGrid } from '../document/geometry';
import { sharedOf } from '../document/links';
import { holeFaults } from '../document/holeFaults';
import { sameHoleRow } from '../document/holes';
import { dragTarget } from '../viewport/Gizmo';
import { stoolDocument, stoolLegs, stoolSeat } from '../document/stoolFixture';
import { checkDesign, type DesignLimits } from '../document/designCheck';
import { flatDocument } from '../document/document';
import { lineFaceHits } from '../document/lineFaces';
import { isSocketOf, legsUnder } from '../document/legSockets';
import { builtTenons, shoulderAt, tenonFaults } from '../document/roundTenons';
import { staleTenonOf, tenonJoints } from '../document/tenonJoints';
import { tenonLine } from '../document/tenonText';
import { migrateDocument } from '../document/document';
import { createBoard, createDocument, boardCenter, boardExtents, sameSnapPoint } from '../document/document';
import { boardSnapPoints, cutSnapPoints } from '../document/snapPoints';
import { CAM, BOLT, camPart } from '../document/camBoltFixtures';
import type { HoleRow } from '../document/types';

const reset = () => useStore.getState().replaceDocument(createDocument('Test'));

beforeEach(reset);

describe('addBoard', () => {
  it('appends a board and selects it', () => {
    useStore.getState().addBoard();
    const { doc, selectedIds } = useStore.getState();
    expect(doc.boards).toHaveLength(1);
    expect(selectedIds).toEqual([worldParts(doc)[0].id]);
  });

  it('reuses the dimensions of the most recently added board', () => {
    useStore.getState().addBoard();
    const first = worldParts(useStore.getState().doc)[0];
    useStore.getState().updateBoard(first.id, { length: 48, width: 11.25, thickness: 1.5 });
    useStore.getState().addBoard();
    const second = worldParts(useStore.getState().doc)[1];
    expect([second.length, second.width, second.thickness]).toEqual([48, 11.25, 1.5]);
  });

  it('gives each new board a unique name', () => {
    useStore.getState().addBoard();
    useStore.getState().addBoard();
    useStore.getState().addBoard();
    expect(worldParts(useStore.getState().doc).map((b) => b.name))
      .toEqual(['Board', 'Board (1)', 'Board (2)']);
  });

  it('reuses a freed number rather than counting upward', () => {
    useStore.getState().addBoard();
    useStore.getState().addBoard();
    useStore.getState().addBoard();
    const middle = worldParts(useStore.getState().doc)[1].id;
    useStore.getState().deleteBoard(middle);
    useStore.getState().addBoard();
    expect(worldParts(useStore.getState().doc).map((b) => b.name))
      .toEqual(['Board', 'Board (2)', 'Board (1)']);
  });
});

describe('updateBoard', () => {
  it('patches only the named fields', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    useStore.getState().updateBoard(id, { length: 30 });
    const b = worldParts(useStore.getState().doc)[0];
    expect(b.length).toBe(30);
    expect(b.width).toBe(5.5);
  });

  it('ignores an unknown id without throwing', () => {
    expect(() => useStore.getState().updateBoard('nope', { length: 1 })).not.toThrow();
  });

  it('copies an incoming position array so later caller mutation cannot corrupt history', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    const caller: [number, number, number] = [1, 2, 3];
    useStore.getState().updateBoard(id, { position: caller });
    caller[0] = 999;
    expect(worldParts(useStore.getState().doc)[0].position).toEqual([1, 2, 3]);
  });
});

describe('updateBoard reorients a board in place', () => {
  const board = () => worldParts(useStore.getState().doc)[0];

  const aBoard = () => {
    useStore.getState().addBoard();
    const id = board().id;
    useStore.getState().updateBoard(id, {
      length: 24, width: 5.5, thickness: 0.75, position: [10, 0, 4],
    });
    return id;
  };

  it('moves the corner so a turning board keeps its footprint centre', () => {
    const id = aBoard();
    useStore.getState().updateBoard(id, { rotation: 90 });
    expect(board().position).toEqual([19.25, 0, -5.25]);
  });

  it('moves the corner so a board stood on edge keeps its footprint centre', () => {
    const id = aBoard();
    useStore.getState().updateBoard(id, { posture: 'on-edge' });
    expect(board().position).toEqual([10, 0, 6.375]);
  });

  it('leaves the position alone when the orientation does not change', () => {
    const id = aBoard();
    useStore.getState().updateBoard(id, { rotation: 0 });
    expect(board().position).toEqual([10, 0, 4]);
  });

  it('lets an explicit position in the same patch win', () => {
    const id = aBoard();
    useStore.getState().updateBoard(id, { rotation: 90, position: [0, 0, 0] });
    expect(board().position).toEqual([0, 0, 0]);
  });

  it('records one undo entry, and undo restores orientation and position together', () => {
    const id = aBoard();
    const before = useStore.getState().past.length;
    useStore.getState().updateBoard(id, { rotation: 90 });
    expect(useStore.getState().past.length).toBe(before + 1);

    useStore.getState().undo();
    expect(board().rotation).toBe(0);
    expect(board().position).toEqual([10, 0, 4]);
  });

  it('does not move a board when an unrelated field changes', () => {
    const id = aBoard();
    useStore.getState().updateBoard(id, { material: 'oak' });
    expect(board().position).toEqual([10, 0, 4]);
  });

  it('keeps the footprint centred when posture is changed on a board already turned', () => {
    const id = aBoard();
    useStore.getState().updateBoard(id, { rotation: 90 });
    useStore.getState().updateBoard(id, { posture: 'on-edge' });
    expect(board().rotation).toBe(90);
    expect(board().posture).toBe('on-edge');
    expect(board().position).toEqual([21.625, 0, -5.25]);
  });

  it('keeps the footprint centred when rotation is changed on a board already on edge', () => {
    const id = aBoard();
    useStore.getState().updateBoard(id, { posture: 'on-edge' });
    useStore.getState().updateBoard(id, { rotation: 90 });
    expect(board().rotation).toBe(90);
    expect(board().posture).toBe('on-edge');
    expect(board().position).toEqual([21.625, 0, -5.25]);
  });

  it('stands a board upright in place — the largest pivot the app can make', () => {
    const id = aBoard();   // 24 x 5-1/2 x 3/4 at [10, 0, 4]
    useStore.getState().updateBoard(id, { posture: 'upright' });
    // Extents go 24 x 3/4 x 5-1/2 -> 5-1/2 x 24 x 3/4: X takes +9-1/4,
    // Z takes +2-3/8, and the board still sits on the floor.
    expect(board().position).toEqual([19.25, 0, 6.375]);
  });

  it('leaves an upright board on the floor rather than centring it vertically', () => {
    const id = aBoard();
    useStore.getState().updateBoard(id, { posture: 'upright' });
    expect(board().position[1]).toBe(0);
  });

  it('keeps the footprint centred when a dimension and the rotation change in one patch', () => {
    // reorientedPosition must compute the pivot from the post-patch dimensions,
    // not the board's stale ones — otherwise a length change bundled with a
    // rotation change lands the board off its true footprint centre.
    const id = aBoard();
    const before = worldParts(useStore.getState().doc).find((b) => b.id === id)!;
    const preCentre = boardCenter(before);
    useStore.getState().updateBoard(id, { rotation: 90, length: 48 });
    const after = board();
    expect(after.rotation).toBe(90);
    expect(after.length).toBe(48);
    const postCentre = boardCenter(after);
    expect([postCentre[0], postCentre[2]]).toEqual([preCentre[0], preCentre[2]]);
  });
});

describe('updateBoard resets grain when switching to a sheet good', () => {
  // 'Through thickness' is meaningless for plywood/MDF — see grainFamily's
  // comment. Doing the reset here, in the same edit as the material change,
  // keeps it to one undo entry rather than two (change material, then a
  // second edit to fix grain) — the same pattern the reorient logic above
  // follows for rotation/posture.
  const board = () => worldParts(useStore.getState().doc)[0];

  it('resets grain to length when switching to plywood while grain is thickness', () => {
    useStore.getState().addBoard();
    const id = board().id;
    useStore.getState().updateBoard(id, { grain: 'thickness' });
    const before = useStore.getState().past.length;
    useStore.getState().updateBoard(id, { material: 'plywood' });
    expect(board().material).toBe('plywood');
    expect(board().grain).toBe('length');
    expect(useStore.getState().past.length).toBe(before + 1);
  });

  it('leaves grain alone when switching to a solid wood', () => {
    useStore.getState().addBoard();
    const id = board().id;
    useStore.getState().updateBoard(id, { grain: 'thickness' });
    useStore.getState().updateBoard(id, { material: 'oak' });
    expect(board().material).toBe('oak');
    expect(board().grain).toBe('thickness');
  });

  it('leaves grain alone when switching to plywood while grain is not thickness', () => {
    useStore.getState().addBoard();
    const id = board().id;
    useStore.getState().updateBoard(id, { grain: 'width' });
    useStore.getState().updateBoard(id, { material: 'plywood' });
    expect(board().material).toBe('plywood');
    expect(board().grain).toBe('width');
  });
});

describe('deleteBoard', () => {
  it('removes the board and clears the selection if it was selected', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    useStore.getState().deleteBoard(id);
    expect(worldParts(useStore.getState().doc)).toHaveLength(0);
    expect(useStore.getState().selectedIds).toEqual([]);
  });
});

describe('duplicateBoard', () => {
  it('copies the board with a new id, offset name, and selects the copy', () => {
    useStore.getState().addBoard();
    const orig = worldParts(useStore.getState().doc)[0];
    useStore.getState().updateBoard(orig.id, { name: 'Shelf' });
    useStore.getState().duplicateBoard(orig.id);
    const { doc, selectedIds } = useStore.getState();
    expect(doc.boards).toHaveLength(2);
    expect(worldParts(doc)[1].id).not.toBe(orig.id);
    expect(worldParts(doc)[1].name).toBe('Shelf (1)');
    expect(selectedIds).toEqual([worldParts(doc)[1].id]);
  });

  it('names the copy with a numeric suffix, not "copy"', () => {
    useStore.getState().addBoard();
    const source = worldParts(useStore.getState().doc)[0];
    useStore.getState().updateBoard(source.id, { name: 'Leg' });
    useStore.getState().duplicateBoard(source.id);
    expect(worldParts(useStore.getState().doc).map((b) => b.name)).toEqual(['Leg', 'Leg (1)']);
  });

  it('duplicating a duplicate does not nest suffixes', () => {
    useStore.getState().addBoard();
    const source = worldParts(useStore.getState().doc)[0];
    useStore.getState().updateBoard(source.id, { name: 'Leg' });
    useStore.getState().duplicateBoard(source.id);
    const copy = worldParts(useStore.getState().doc)[1];
    expect(copy.name).toBe('Leg (1)');
    useStore.getState().duplicateBoard(copy.id);
    expect(worldParts(useStore.getState().doc)[2].name).toBe('Leg (2)');
  });

  it('mints fresh angle-cut ids and shares no points array (angle-cuts spec §5.2)', () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'leg', name: 'Leg', angleCuts: [
      { id: 'a1', kind: 'taper', face: 'width', from: 'min', along: 'length', alongFrom: 'min', points: [[0, 0.5], [18, 0]] },
    ] })] });
    useStore.getState().duplicateBoard('leg');
    const boards = useStore.getState().doc.boards as Board[];
    expect(boards).toHaveLength(2);
    const [src, dup] = boards;
    expect(dup!.angleCuts).toHaveLength(1);
    expect(dup!.angleCuts[0]!.id).not.toBe(src!.angleCuts[0]!.id);
    expect(dup!.angleCuts[0]!.points).toEqual(src!.angleCuts[0]!.points);
    expect(dup!.angleCuts[0]!.points).not.toBe(src!.angleCuts[0]!.points);
  });

  it('copies cuts by value, not by reference, with fresh ids', () => {
    useStore.getState().addBoard();
    const source = worldParts(useStore.getState().doc)[0];
    useStore.getState().addCut(source.id);
    useStore.getState().duplicateBoard(source.id);
    const { doc } = useStore.getState();
    const src = worldParts(doc)[0];
    const copy = worldParts(doc)[1];

    expect(src.cuts).not.toBe(copy.cuts);
    expect(src.cuts[0]).not.toBe(copy.cuts[0]);
    expect(copy.cuts[0].id).not.toBe(src.cuts[0].id);

    const sourceDepth = src.cuts[0].depth;
    useStore.getState().updateCut(copy.id, copy.cuts[0].id, { depth: 0.5 });
    const after = worldParts(useStore.getState().doc);
    expect(sourceDepth).not.toBe(0.5);
    expect(after[1].cuts[0].depth).toBe(0.5);
    expect(after[0].cuts[0].depth).toBe(sourceDepth);
  });
});

describe('undo / redo', () => {
  it('starts with nothing to undo or redo', () => {
    expect(useStore.getState().canUndo()).toBe(false);
    expect(useStore.getState().canRedo()).toBe(false);
  });

  it('undoes an add', () => {
    useStore.getState().addBoard();
    useStore.getState().undo();
    expect(worldParts(useStore.getState().doc)).toHaveLength(0);
    expect(useStore.getState().canRedo()).toBe(true);
  });

  it('redoes an undone add', () => {
    useStore.getState().addBoard();
    useStore.getState().undo();
    useStore.getState().redo();
    expect(worldParts(useStore.getState().doc)).toHaveLength(1);
  });

  it('drops the redo stack once a new edit lands', () => {
    useStore.getState().addBoard();
    useStore.getState().undo();
    useStore.getState().addBoard();
    expect(useStore.getState().canRedo()).toBe(false);
  });

  it('undoes an update back to the previous value', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    useStore.getState().updateBoard(id, { length: 30 });
    useStore.getState().undo();
    expect(worldParts(useStore.getState().doc)[0].length).toBe(24);
  });

  it('is a no-op when there is nothing to undo', () => {
    expect(() => useStore.getState().undo()).not.toThrow();
    expect(worldParts(useStore.getState().doc)).toHaveLength(0);
  });

  it('caps history at 50 entries', () => {
    for (let i = 0; i < 60; i += 1) useStore.getState().addBoard();
    expect(useStore.getState().past.length).toBeLessThanOrEqual(50);
  });

  it('does not treat selection as an undoable edit', () => {
    useStore.getState().addBoard();
    const before = useStore.getState().past.length;
    useStore.getState().selectBoard(null);
    expect(useStore.getState().past.length).toBe(before);
  });
});

describe('replaceDocument', () => {
  it('installs the document and clears history and selection', () => {
    useStore.getState().addBoard();
    const incoming = createDocument('Imported');
    incoming.boards.push(createBoard({ name: 'Leg' }));
    useStore.getState().replaceDocument(incoming);
    const s = useStore.getState();
    expect(s.doc.name).toBe('Imported');
    expect(s.selectedIds).toEqual([]);
    expect(s.canUndo()).toBe(false);
  });
  // Fu 3: an Add-board focus request names a part of the document being replaced; it must not focus the next one's.
  it('drops a pending Length focus', () => {
    useStore.getState().addBoard();
    expect(useStore.getState().pendingLengthFocus).toBe(true);
    useStore.getState().replaceDocument(createDocument('Imported'));
    expect(useStore.getState().pendingLengthFocus).toBe(false);
  });
});

describe('gesture coalescing', () => {
  it('records one undo entry for a whole gesture', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    const before = useStore.getState().past.length;

    useStore.getState().beginGesture();
    useStore.getState().updateBoard(id, { position: [1, 0, 0] });
    useStore.getState().updateBoard(id, { position: [2, 0, 0] });
    useStore.getState().updateBoard(id, { position: [3, 0, 0] });
    useStore.getState().endGesture();

    expect(useStore.getState().past.length).toBe(before + 1);
    useStore.getState().undo();
    expect(worldParts(useStore.getState().doc)[0].position).toEqual([0, 0, 0]);
  });

  it('undo and redo are refused mid-gesture, so the drag keeps its one entry (fu 208)', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    useStore.getState().updateBoard(id, { length: 30 });            // something to undo before the drag
    const before = useStore.getState().past.length;
    useStore.getState().beginGesture();
    useStore.getState().updateBoard(id, { position: [1, 0, 0] });
    useStore.getState().undo();                                       // pressed mid-drag: nothing happens
    expect(worldParts(useStore.getState().doc)[0]).toMatchObject({ position: [1, 0, 0], length: 30 });
    useStore.getState().updateBoard(id, { position: [2, 0, 0] });
    useStore.getState().redo();
    useStore.getState().endGesture();
    expect(useStore.getState().past.length).toBe(before + 1);
    useStore.getState().undo();                                       // the drag, whole
    expect(worldParts(useStore.getState().doc)[0]).toMatchObject({ position: [0, 0, 0], length: 30 });
  });

  it('redo is refused once a gesture has begun, even before its first edit (fu 208)', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    useStore.getState().updateBoard(id, { length: 30 });
    useStore.getState().undo();
    useStore.getState().beginGesture();                               // pressed, not yet moved
    useStore.getState().redo();
    expect(worldParts(useStore.getState().doc)[0]!.length).not.toBe(30);
    useStore.getState().endGesture();
    useStore.getState().redo();
    expect(worldParts(useStore.getState().doc)[0]!.length).toBe(30);
  });

  it('a delete is refused mid-gesture, so it never merges into the drag\'s entry (fu 209)', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    const before = useStore.getState().past.length;
    useStore.getState().beginGesture();
    useStore.getState().updateBoard(id, { position: [1, 0, 0] });
    useStore.getState().deleteBoards([id]);
    expect(worldParts(useStore.getState().doc)).toHaveLength(1);
    useStore.getState().endGesture();
    expect(useStore.getState().past.length).toBe(before + 1);
    useStore.getState().deleteBoards([id]);                           // after the drag: its own entry
    expect(useStore.getState().past.length).toBe(before + 2);
  });

  it('records nothing for a gesture that made no edit', () => {
    useStore.getState().addBoard();
    const before = useStore.getState().past.length;
    useStore.getState().beginGesture();
    useStore.getState().endGesture();
    expect(useStore.getState().past.length).toBe(before);
  });

  it('records separately for two consecutive gestures', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    const before = useStore.getState().past.length;

    useStore.getState().beginGesture();
    useStore.getState().updateBoard(id, { position: [1, 0, 0] });
    useStore.getState().endGesture();

    useStore.getState().beginGesture();
    useStore.getState().updateBoard(id, { position: [2, 0, 0] });
    useStore.getState().endGesture();

    expect(useStore.getState().past.length).toBe(before + 2);
    useStore.getState().undo();
    expect(worldParts(useStore.getState().doc)[0].position).toEqual([1, 0, 0]);
  });

  /**
   * Follow-up 148. A component can unmount mid-gesture — ordinary in RTL,
   * where cleanup() tears the tree down between tests, and reachable in the
   * browser wherever a focused field is removed rather than blurred — so
   * `endGesture` may simply never run. While the two flags lived in the
   * store's closure, nothing reset them: `replaceDocument` rewrote the
   * document, the history and every held point and left a gesture nobody
   * opened standing for the rest of the session.
   *
   * The assertion is an UNDO ENTRY, not a flag value. Asserting
   * `gesturing === false` after `replaceDocument` cannot fail — the field
   * initialises false, so it passes with the reset deleted (follow-up 155's
   * shape). Here the leak has a consequence: with the flags left standing,
   * the edit below coalesces into a snapshot that was never taken, `past`
   * stays empty and Ctrl+Z does nothing.
   */
  it('a gesture left open does not survive replaceDocument', () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0].id;
    useStore.getState().beginGesture();
    useStore.getState().updateBoard(id, { position: [1, 0, 0] });
    // No endGesture() — the component went away mid-gesture.

    useStore.getState().replaceDocument(createDocument('Next'));
    expect(useStore.getState().past).toHaveLength(0);

    useStore.getState().addBoard();
    const next = worldParts(useStore.getState().doc)[0].id;
    useStore.getState().updateBoard(next, { position: [2, 0, 0] });

    expect(useStore.getState().past).toHaveLength(2);
    useStore.getState().undo();
    expect(worldParts(useStore.getState().doc)[0].position).toEqual([0, 0, 0]);
  });
});

describe('cuts', () => {
  const boardId = () => worldParts(useStore.getState().doc)[0].id;
  const cuts = () => worldParts(useStore.getState().doc)[0].cuts;

  beforeEach(() => {
    useStore.setState({ doc: createDocument(), selectedIds: [], past: [], future: [] });
    useStore.getState().addBoard();
  });

  it('adds a cut that is not stopped', () => {
    useStore.getState().addCut(boardId());
    expect(cuts()[0]).toMatchObject({ stopMin: 0, stopMax: 0 });
  });

  // fu 215. Hand derivation: board L=24 W=4 T=2, turn 0. addCut: offset L/4=6, width min(.75,6)=.75,
  // depth T/2=1, across width (whole width), face thickness.
  // Flat: Y carries thickness, not reversed, from 'max' -> the world +Y face: solid-removed box
  //   y in [pos.y+1, pos.y+2] (the cut), x in [6,6.75] of length.
  // On-edge turn 0 (v12): Z carries thickness REVERSED (part 0 at world +Z). The default camera sits at +Z,
  //   so the starter dado must open on world +Z: from 'min' -> part thickness [0,1] -> world z [T-1,T] = [1,2].
  //   (from 'max' would be part [1,2] -> world z [0,1], the face away from the camera.)
  const cutBox = (b: ReturnType<typeof worldParts>[number]) => {
    const full = worldSolids({ ...b, cuts: [] })[0]!;
    const sol = worldSolids(b);
    return { full, sol };
  };

  it('starts a flat part dado on the world +Y face', () => {
    const id = boardId();
    useStore.getState().updateBoard(id, { length: 24, width: 4, thickness: 2 });
    useStore.getState().addCut(id);
    const b = worldParts(useStore.getState().doc)[0];
    expect(b.cuts[0]).toMatchObject({ face: 'thickness', from: 'max' });
    // some remaining solid reaches y = top (2) but none covers the dado cell x in [6,6.75] above y = 1
    const { sol } = cutBox(b);
    const inDado = sol.filter((s) => s.min[0]! < 6.75 && s.max[0]! > 6 && s.max[1]! > 1 + 1e-9);
    expect(inDado).toEqual([]);
  });

  it('starts an on-edge part dado on the world +Z face (the camera side)', () => {
    const id = boardId();
    useStore.getState().updateBoard(id, { length: 24, width: 4, thickness: 2, posture: 'on-edge' });
    useStore.getState().addCut(id);
    const b = worldParts(useStore.getState().doc)[0];
    expect(b.cuts[0]).toMatchObject({ face: 'thickness', from: 'min' });
    const { full, sol } = cutBox(b);
    expect(full.max[2]! - full.min[2]!).toBeCloseTo(2);
    // Z is thickness: in the dado's x range nothing remains above z = min + 1 (the +Z half is cut away).
    const z0 = full.min[2]!;
    const inDado = sol.filter((s) => s.min[0]! < 6.75 && s.max[0]! > 6 && s.max[2]! > z0 + 1 + 1e-9);
    expect(inDado).toEqual([]);
    // and the -Z half is still solid there
    expect(sol.some((s) => s.min[0]! <= 6 + 1e-9 && s.max[0]! >= 6.75 - 1e-9 && s.min[2]! <= z0 + 1e-9)).toBe(true);
  });

  it('keeps the stops when the board is duplicated', () => {
    useStore.getState().addCut(boardId());
    useStore.getState().updateCut(boardId(), cuts()[0].id, { stopMin: 1, stopMax: 0.5 });
    useStore.getState().duplicateBoard(boardId());
    const copy = worldParts(useStore.getState().doc)[1];
    expect(copy.cuts[0]).toMatchObject({ stopMin: 1, stopMax: 0.5 });
  });

  it('adds a cut with a default that fits the board', () => {
    useStore.getState().addCut(boardId());
    expect(cuts()).toHaveLength(1);
    const c = cuts()[0];
    expect(c.depth).toBeGreaterThan(0);
    expect(c.face).not.toBe(c.across);
  });

  it('gives each cut a distinct id', () => {
    useStore.getState().addCut(boardId());
    useStore.getState().addCut(boardId());
    expect(cuts()[0].id).not.toBe(cuts()[1].id);
  });

  it('patches one cut and leaves the others alone', () => {
    useStore.getState().addCut(boardId());
    useStore.getState().addCut(boardId());
    const [first, second] = cuts();
    useStore.getState().updateCut(boardId(), second.id, { offset: 9 });
    expect(cuts()[1].offset).toBe(9);
    expect(cuts()[0]).toEqual(first);
  });

  it('removes a cut', () => {
    useStore.getState().addCut(boardId());
    useStore.getState().removeCut(boardId(), cuts()[0].id);
    expect(cuts()).toEqual([]);
  });

  it('is undoable', () => {
    useStore.getState().addCut(boardId());
    useStore.getState().undo();
    expect(cuts()).toEqual([]);
  });

  // A cut removes stock from inside the board's AABB: it never changes the
  // extents and never moves the board, so reorienting on a cut change would
  // be a no-op pivot. Same reasoning that keeps `grain` out of the predicate.
  it('never moves the board', () => {
    const before = worldParts(useStore.getState().doc)[0].position;
    useStore.getState().addCut(boardId());
    useStore.getState().updateCut(boardId(), cuts()[0].id, { depth: 0.5 });
    expect(worldParts(useStore.getState().doc)[0].position).toEqual(before);
  });

  it('ignores an unknown board or cut', () => {
    expect(() => useStore.getState().addCut('nope')).not.toThrow();
    expect(() => useStore.getState().removeCut(boardId(), 'nope')).not.toThrow();
    expect(cuts()).toEqual([]);
  });

  // Matching updateBoard/deleteBoard/duplicateBoard: an unmatched id must be a
  // true no-op, not merely non-throwing — otherwise edit() still pushes a
  // no-op undo snapshot (invariant 4) and clears the redo stack.
  it('leaves the undo stack alone for an unknown board or cut', () => {
    useStore.getState().addCut(boardId());
    const pastLength = useStore.getState().past.length;

    useStore.getState().updateCut(boardId(), 'nope', { offset: 9 });
    expect(useStore.getState().past.length).toBe(pastLength);

    useStore.getState().updateCut('nope', cuts()[0].id, { offset: 9 });
    expect(useStore.getState().past.length).toBe(pastLength);

    useStore.getState().removeCut('nope', cuts()[0].id);
    expect(useStore.getState().past.length).toBe(pastLength);
  });

  // The brief's suggested id scheme (`c_${Date.now()}_${cuts.length}`) can
  // collide: add a cut, remove it (length back to 0), add another within the
  // same millisecond — both mint the same id. A monotonic counter (the same
  // scheme `nextId()` already uses for board ids, and that validateCuts
  // already re-mints onto any cut missing/duplicating an id) does not have
  // that failure mode.
  it('still gives a distinct id after an add/remove/add within the same tick', () => {
    useStore.getState().addCut(boardId());
    const firstId = cuts()[0].id;
    useStore.getState().removeCut(boardId(), firstId);
    useStore.getState().addCut(boardId());
    expect(cuts()[0].id).not.toBe(firstId);
  });
});

describe('the Move tool', () => {
  /**
   * Two boards, returned with the store reset around them and the FIRST one
   * selected.
   *
   * addBoard selects what it creates, so without this the fixture leaves the
   * second board selected while every test below grabs a point on the first —
   * a combination the Move tool will not produce once its candidates are
   * restricted to the selected board's points. Selecting `a` is what makes
   * the fixture model a state a user can actually reach.
   */
  const twoBoards = () => {
    useStore.setState({
      doc: createDocument(),
      selectedIds: [],
      past: [],
      future: [],
      tool: 'select',
      grabbed: null,
    });
    const s = useStore.getState();
    s.addBoard();
    s.addBoard();
    const [a, b] = worldParts(useStore.getState().doc);
    useStore.getState().selectBoard(a!.id);
    return { a, b };
  };

  const cornerOf = (id: string) => {
    const board = worldParts(useStore.getState().doc).find((x) => x.id === id)!;
    return boardSnapPoints(board).find((p) => p.kind === 'corner')!;
  };

  it('starts in the select tool with nothing grabbed', () => {
    twoBoards();
    expect(useStore.getState().tool).toBe('select');
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('drops any grab when the tool changes', () => {
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    expect(useStore.getState().grabbed).not.toBeNull();
    useStore.getState().setTool('select');
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('moves the grabbed board so the two points coincide exactly', () => {
    const { a, b } = twoBoards();
    // Put b somewhere unrelated so the delta is non-trivial.
    useStore.getState().updateBoard(b.id, { position: [37.5, 11.25, -4.125] });
    const grab = cornerOf(a.id);
    const target = cornerOf(b.id);
    useStore.getState().grabSnapPoint(grab);
    useStore.getState().commitSnapMove(target);

    const moved = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!;
    const landed = boardSnapPoints(moved).find(
      (p) => p.kind === grab.kind && p.at.every((v, i) => v === target.at[i]),
    );
    expect(landed).toBeDefined();
  });

  it('does not round the result to 1/16 inch', () => {
    const { a, b } = twoBoards();
    // 0.01 is far off any sixteenth; a snap would visibly change it.
    useStore.getState().updateBoard(b.id, { position: [0.01, 0, 0] });
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().commitSnapMove(cornerOf(b.id));
    const moved = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!;
    expect(moved.position[0]).toBeCloseTo(0.01, 10);
  });

  it('clears the grab and selects the board it moved', () => {
    const { a, b } = twoBoards();
    // b must be moved off a first. Two fresh boards share a default position,
    // so without this the delta is exactly zero and the commit correctly takes
    // the no-op path instead of the one under test.
    useStore.getState().updateBoard(b.id, { position: [40, 0, 0] });
    // Grab from b, not a: the fixture selects a, so asserting selectedIds equals [a]
    // after moving a would pass without commitSnapMove writing anything.
    useStore.getState().selectBoard(b.id);
    useStore.getState().grabSnapPoint(cornerOf(b.id));
    useStore.getState().commitSnapMove(cornerOf(a.id));
    expect(useStore.getState().grabbed).toBeNull();
    expect(useStore.getState().selectedIds).toEqual([b.id]);
  });

  it('reverts a whole snap move with one undo', () => {
    const { a, b } = twoBoards();
    useStore.getState().updateBoard(b.id, { position: [40, 0, 0] });
    const before = [...worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.position];
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().commitSnapMove(cornerOf(b.id));
    useStore.getState().undo();
    expect(worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.position)
      .toEqual(before);
  });

  it('ignores a target on the grabbed board itself', () => {
    const { a } = twoBoards();
    const corners = boardSnapPoints(worldParts(useStore.getState().doc)[0]!)
      .filter((p) => p.kind === 'corner');
    const before = [...worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.position];
    useStore.getState().grabSnapPoint(corners[0]!);
    useStore.getState().commitSnapMove(corners[7]!);
    expect(worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.position)
      .toEqual(before);
    expect(useStore.getState().grabbed).not.toBeNull();
  });

  it('is a no-op with nothing grabbed', () => {
    const { a, b } = twoBoards();
    const undoDepth = useStore.getState().past.length;
    useStore.getState().commitSnapMove(cornerOf(b.id));
    expect(useStore.getState().past.length).toBe(undoDepth);
    expect(worldParts(useStore.getState().doc).find((x) => x.id === a.id)).toBeDefined();
  });

  it('leaves no undo entry when the two points already coincide', () => {
    const { a, b } = twoBoards();
    const grab = cornerOf(a.id);
    // Move b so its grabbed-kind corner is already where a's is.
    const target = cornerOf(b.id);
    const board = worldParts(useStore.getState().doc).find((x) => x.id === b.id)!;
    useStore.getState().updateBoard(b.id, {
      position: [
        board.position[0] + (grab.at[0] - target.at[0]),
        board.position[1] + (grab.at[1] - target.at[1]),
        board.position[2] + (grab.at[2] - target.at[2]),
      ],
    });
    const undoDepth = useStore.getState().past.length;
    useStore.getState().grabSnapPoint(grab);
    useStore.getState().commitSnapMove(cornerOf(b.id));
    // Invariant 4's shape: a no-op edit would still push a snapshot and wipe
    // redo, so Ctrl+Z would appear to do nothing.
    expect(useStore.getState().past.length).toBe(undoDepth);
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('drops a grab when the grabbed board is deleted', () => {
    const { a } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().deleteBoard(a.id);
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('keeps a grab when some other board is deleted', () => {
    // This pins the SHAPE of edit()'s condition, not merely that it fires:
    // the resulting selection is compared against the grabbed board's id,
    // rather than the grab being cleared whenever a `selection` callback ran
    // at all. deleteBoard always passes a callback, and here it resolves to
    // the still-selected `a` — the board the grab belongs to — so nothing has
    // moved out from under the captured point and the user has not
    // retargeted the tool. Dropping `heldGrab.owner.id !== nextSelectedId`
    // fails exactly here, which is what makes this test load-bearing rather
    // than a restatement of the one above. (Its sibling below, "keeps a grab
    // when some other board is edited", is what fails if the
    // `selection !== undefined` half is dropped instead.)
    const { a, b } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().deleteBoard(b.id);
    expect(useStore.getState().selectedIds).toEqual([a.id]);
    expect(useStore.getState().grabbed?.owner.id).toBe(a.id);
  });

  it('drops a grab when the grabbed board is edited', () => {
    // Properties stays fully live in Move mode (nothing disables it), so a
    // Length edit reachable right after a grab can relocate the grabbed board
    // out from under its own captured point (invariant 24). updateBoard must
    // drop the grab the same way deleteBoard does.
    const { a } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().updateBoard(a.id, { length: 30 });
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('keeps a grab when some other board is edited', () => {
    const { a, b } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().updateBoard(b.id, { length: 30 });
    expect(useStore.getState().grabbed).not.toBeNull();
  });

  it('drops a grab on undo and on redo', () => {
    const { a } = twoBoards();
    // grabbed.at is a world position captured at grab time; an undo can move
    // the board out from under it, and committing would then apply a delta
    // derived from a position that no longer describes anything.
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().undo();
    expect(useStore.getState().grabbed).toBeNull();

    useStore.getState().grabSnapPoint(cornerOf(worldParts(useStore.getState().doc)[0]!.id));
    useStore.getState().redo();
    expect(useStore.getState().grabbed).toBeNull();
  });

  const shoulderOf = (id: string) => {
    const board = worldParts(useStore.getState().doc).find((x) => x.id === id)!;
    const point = cutSnapPoints(board)[0];
    expect(point, 'fixture must have a cut with offerable points').toBeDefined();
    return point;
  };

  it('drops a grab on a shoulder when the cut is removed', () => {
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    useStore.getState().addCut(a.id);
    useStore.getState().grabSnapPoint(shoulderOf(a.id));
    expect(useStore.getState().grabbed).not.toBeNull();

    const cutId = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.cuts[0].id;
    useStore.getState().removeCut(a.id, cutId);
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('drops a grab on a shoulder when the cut moves under it', () => {
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    useStore.getState().addCut(a.id);
    useStore.getState().grabSnapPoint(shoulderOf(a.id));

    const cutId = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.cuts[0].id;
    useStore.getState().updateCut(a.id, cutId, { offset: 9 });
    expect(useStore.getState().grabbed).toBeNull();
  });

  // Fu 127, the two unpinned edges of point-precise clearing.
  // (1) addCut judges held points AFTER its edit: a new, deeper cut can consume an older cut's shoulder, and only the
  // post-edit board knows. MUTATE: move judgeHeld() above edit() in addCut — the grab survives, red.
  it('drops a grab on an older cut\'s shoulder that a newly added cut consumes', () => {
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    useStore.getState().addCut(a.id);
    const board0 = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!;
    const L = board0.length;
    const oldId = board0.cuts[0].id;
    // A shallow cut straddling where the next default cut (offset L/4, width 0.75, depth T/2) will go.
    useStore.getState().updateCut(a.id, oldId, { offset: L / 4 - 0.25, width: 0.5, depth: 0.1 });
    const board = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!;
    const next = { ...board.cuts[0], id: 'next', offset: L / 4, width: 0.75, depth: board.thickness / 2 };
    const after = { ...board, cuts: [...board.cuts, next] };
    const offered = [...boardSnapPoints(after), ...cutSnapPoints(after)];
    const consumed = cutSnapPoints(board).find((p) => !offered.some((q) => sameSnapPoint(p, q)));
    expect(consumed, 'fixture: the new cut must consume one of the old cut\'s points').toBeDefined();
    useStore.getState().grabSnapPoint(consumed!);
    expect(useStore.getState().grabbed).not.toBeNull();

    useStore.getState().addCut(a.id);
    expect(worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.cuts).toHaveLength(2);
    expect(useStore.getState().grabbed).toBeNull();
  });

  // (2) A grab on cut A's shoulder survives an edit to cut B on the same board: the clear is point-precise, not
  // board-precise. MUTATE: clear `grabbed` whenever the board's cuts change — red.
  it('KEEPS a grab on one cut\'s shoulder when another cut on the same board is edited', () => {
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    useStore.getState().addCut(a.id);
    useStore.getState().addCut(a.id);
    const board = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!;
    const [cutA, cutB] = board.cuts;
    useStore.getState().updateCut(a.id, cutB.id, { offset: board.length / 2 });
    // Points name the BOARD, not the cut: A's are those the board offers with A alone and not with B alone.
    const now = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!;
    const onlyB = cutSnapPoints({ ...now, cuts: [now.cuts[1]] });
    const shoulder = cutSnapPoints({ ...now, cuts: [now.cuts[0]] })
      .find((p) => !onlyB.some((q) => sameSnapPoint(p, q)) && cutSnapPoints(now).some((q) => sameSnapPoint(p, q)));
    expect(now.cuts[0].id).toBe(cutA.id);
    expect(shoulder, 'fixture: cut A must offer a point').toBeDefined();
    useStore.getState().grabSnapPoint(shoulder!);

    useStore.getState().updateCut(a.id, cutB.id, { depth: 0.2 });
    expect(useStore.getState().grabbed).toEqual(shoulder);
  });

  /** Points of a's cut that a stopMin edit to 1 removes, and ones it keeps. */
  const stopEditSplit = (id: string) => {
    const board = worldParts(useStore.getState().doc).find((x) => x.id === id)!;
    const before = cutSnapPoints(board);
    const after = cutSnapPoints({ ...board, cuts: [{ ...board.cuts[0], stopMin: 1 }] });
    const gone = before.find((p) => !after.some((q) => sameSnapPoint(p, q)));
    const kept = before.find((p) => after.some((q) => sameSnapPoint(p, q)));
    expect(gone, 'fixture: a stop edit must remove some point').toBeDefined();
    expect(kept, 'fixture: a stop edit must keep some point').toBeDefined();
    return { gone: gone!, kept: kept! };
  };

  it('drops a grab on a point a stop edit removes', () => {
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    useStore.getState().addCut(a.id);
    const { gone } = stopEditSplit(a.id);
    useStore.getState().grabSnapPoint(gone);
    const cutId = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.cuts[0].id;
    useStore.getState().updateCut(a.id, cutId, { stopMin: 1 });
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('KEEPS a grab on a point a stop edit leaves in place', () => {
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    useStore.getState().addCut(a.id);
    const { kept } = stopEditSplit(a.id);
    useStore.getState().grabSnapPoint(kept);
    const cutId = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.cuts[0].id;
    useStore.getState().updateCut(a.id, cutId, { stopMin: 1 });
    expect(useStore.getState().grabbed).not.toBeNull();
  });

  it('KEEPS a grab on a box corner when a cut is added to the same board', () => {
    // This passes for a NARROWER reason than the title alone suggests:
    // addCut's default cut is a mid-face dado at offset === length / 4, which
    // touches no box point at all, so nothing here exercises stockProbe's
    // filter on boardSnapPoints. The corner did not move, so the captured
    // position still describes it, and a blanket clear would be safe but
    // would drop a grab needlessly. See the DROPS test below for the other
    // half of the rule: a cut edited to actually reach the corner's own
    // stock removes the point from boardSnapPoints' output, and the grab is
    // correctly dropped rather than kept.
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    const corner = cornerOf(a.id);
    useStore.getState().grabSnapPoint(corner);
    useStore.getState().addCut(a.id);
    expect(useStore.getState().grabbed).toEqual(corner);
  });

  const flushCornerOf = (id: string) => {
    // The corner at length === 0, thickness === board.thickness (the `max`
    // face a default cut enters) — as opposed to cornerOf's all-mins corner,
    // which no cut on this board's `thickness`/`max` face can ever reach.
    const board = worldParts(useStore.getState().doc).find((x) => x.id === id)!;
    const corner = boardSnapPoints(board).find(
      (p) =>
        p.kind === 'corner' &&
        p.at[0] === board.position[0] &&
        p.at[1] === board.position[1] + board.thickness,
    );
    expect(corner, 'fixture must have a flush-face corner').toBeDefined();
    return corner!;
  };

  it('DROPS a grab on a box corner when a cut moves to consume its stock', () => {
    // The other half of the KEEPS test above, pinning follow-up 129: since
    // Task 6b, boardSnapPoints filters its 26 box-lattice points through
    // stockProbe (closing follow-up 122), so a box corner is not immune to
    // dropHeldIfGone the way the KEEPS test's title alone suggests — it
    // survives only as long as its own stock survives. This is the SAME
    // rule dropHeldIfGone always applied to a shoulder, reached here through
    // boardSnapPoints' output rather than through cutSnapPoints'.
    const { a } = twoBoards();
    useStore.getState().setTool('move');
    const corner = flushCornerOf(a.id);
    useStore.getState().grabSnapPoint(corner);

    useStore.getState().addCut(a.id);
    // Confirms the fixture: the default cut (offset === length / 4) is a
    // mid-face dado and does not yet touch this corner, so the grab is
    // still held before the edit under test.
    expect(useStore.getState().grabbed).toEqual(corner);

    const cutId = worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.cuts[0].id;
    // Pull the cut flush with the board's own end. cutRegion spans the
    // FULL `across` dimension (width) regardless of offset, so with
    // offset === 0 and the default width (0.75) the removed region is
    // length [0, 0.75] x width [0, board.width] x thickness [0.375, 0.75]
    // (from: 'max', depth: thickness / 2 = 0.375) — which contains the
    // grabbed corner (length 0, thickness board.thickness) on all three
    // axes, so its stock is gone and boardSnapPoints no longer offers it.
    useStore.getState().updateCut(a.id, cutId, { offset: 0 });
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('keeps a grab when a cut is edited on a DIFFERENT board', () => {
    const { a, b } = twoBoards();
    useStore.getState().setTool('move');
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().addCut(b.id);
    expect(useStore.getState().grabbed).not.toBeNull();
  });

  it('drops a grab when the document is replaced', () => {
    const { a } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().replaceDocument(createDocument());
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('cancelGrab clears the grab and moves nothing', () => {
    const { a } = twoBoards();
    const before = [...worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.position];
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().cancelGrab();
    expect(useStore.getState().grabbed).toBeNull();
    expect(worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.position)
      .toEqual(before);
  });

  it('drops a grab when a different board is selected', () => {
    // A grab is only offered on the selected board's points, so the selection
    // moving elsewhere means the user retargeted the tool. Keeping the grab
    // would leave the tool carrying a point belonging to a board the
    // properties panel is no longer showing, with nothing explaining it.
    const { a, b } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().selectBoard(b.id);
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('keeps a grab when the same board is re-selected', () => {
    const { a } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().selectBoard(a.id);
    expect(useStore.getState().grabbed).not.toBeNull();
  });

  it('drops a grab when the selection is cleared', () => {
    const { a } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().selectBoard(null);
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('drops a grab when Add board selects the new board', () => {
    // addBoard selects its new board through edit()'s `selection` callback,
    // not through selectBoard — a second writer of the selection that nothing
    // gates in Move mode. Without the clear inside edit(), the toolbar button
    // reaches exactly the mismatched state the tests above rule out.
    const { a } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().addBoard();
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('drops a grab when Duplicate selects the copy', () => {
    const { a } = twoBoards();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().duplicateBoard(a.id);
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('refuses to commit when the grabbed board is not the selected one', () => {
    // Task 1's clearing removes every ordinary route to this mismatch, so it
    // is built directly here rather than driven through the store's own
    // writers. This is the action-level half of the rule MoveTool's candidate
    // memo enforces at the UI: the filter makes it true of the UI, the guard
    // makes it true of the action, the same pairing the self-snap case
    // already uses.
    const { a, b } = twoBoards();
    useStore.getState().updateBoard(b.id, { position: [40, 0, 0] });
    const before = [...worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.position];
    const undoDepth = useStore.getState().past.length;

    useStore.getState().grabSnapPoint(cornerOf(a.id));
    // Reach past the store's own clearing to build the state under test.
    useStore.setState({ selectedIds: [b.id] });
    useStore.getState().commitSnapMove(cornerOf(b.id));

    expect(worldParts(useStore.getState().doc).find((x) => x.id === a.id)!.position)
      .toEqual(before);
    // No edit() ran, so no undo snapshot was pushed and redo was not wiped.
    expect(useStore.getState().past.length).toBe(undoDepth);
    // The grab is left in hand rather than discarded: the state should be
    // unreachable, and silently dropping it would make it undiagnosable.
    expect(useStore.getState().grabbed).not.toBeNull();
  });
});

describe('SnapOwner widening — a guide is a legal target', () => {
  const guidePoint = (id: string, at: [number, number, number]) =>
    ({ kind: 'guide' as const, at, owner: { type: 'guide' as const, id } });

  it('a board can be snapped onto a guide point', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    const corner = boardSnapPoints(board)[0];
    useStore.getState().grabSnapPoint(corner);
    useStore.getState().commitSnapMove(guidePoint('g1', [
      corner.at[0] + 5, corner.at[1] + 6, corner.at[2] + 7,
    ]));
    const moved = worldParts(useStore.getState().doc)[0];
    expect(moved.position).toEqual([
      board.position[0] + 5, board.position[1] + 6, board.position[2] + 7,
    ]);
    expect(useStore.getState().grabbed).toBeNull();
  });

  // The self-snap guard compares OWNERS, not bare ids — the ONE runtime
  // narrowing the BoardSnapPoint type does not subsume, because the TARGET can
  // legitimately be a guide. Without the `type` test, a guide whose id
  // collided with the grabbed board's would read as a self-snap and the move
  // would be silently refused. See the design's §3.0.
  it('does not mistake a guide for the grabbed board when their ids collide', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    const corner = boardSnapPoints(board)[0];
    useStore.getState().grabSnapPoint(corner);
    useStore.getState().commitSnapMove(guidePoint(board.id, [
      corner.at[0] + 3, corner.at[1], corner.at[2],
    ]));
    expect(worldParts(useStore.getState().doc)[0].position[0]).toBe(board.position[0] + 3);
  });
});

describe('guide actions', () => {
  it('appends a guide at the given position', () => {
    useStore.getState().addGuide([1, 2, 3]);
    expect(useStore.getState().doc.guides).toHaveLength(1);
    expect(useStore.getState().doc.guides[0].at).toEqual([1, 2, 3]);
  });

  it('removes one guide by id and leaves the rest', () => {
    useStore.getState().addGuide([1, 0, 0]);
    useStore.getState().addGuide([2, 0, 0]);
    const [first, second] = useStore.getState().doc.guides;
    useStore.getState().removeGuide(first.id);
    expect(useStore.getState().doc.guides.map((g) => g.id)).toEqual([second.id]);
  });

  it('clears every guide', () => {
    useStore.getState().addGuide([1, 0, 0]);
    useStore.getState().addGuide([2, 0, 0]);
    useStore.getState().clearGuides();
    expect(useStore.getState().doc.guides).toEqual([]);
  });

  it('places guides on the undo stack', () => {
    useStore.getState().addGuide([1, 2, 3]);
    useStore.getState().undo();
    expect(useStore.getState().doc.guides).toEqual([]);
    useStore.getState().redo();
    expect(useStore.getState().doc.guides).toHaveLength(1);
  });

  // Invariant 4's rule: edit() unconditionally pushes an undo snapshot and
  // clears redo, so a no-op must not reach it. Same guard shape as
  // commitSnapMove's zero-delta and removeCut's.
  it('leaves no undo entry when removing a guide that does not exist', () => {
    useStore.getState().addGuide([1, 2, 3]);
    const before = useStore.getState().doc;
    useStore.getState().removeGuide('nope');
    expect(useStore.getState().doc).toBe(before);
  });

  it('leaves no undo entry when clearing an already-empty guide list', () => {
    const before = useStore.getState().doc;
    useStore.getState().clearGuides();
    expect(useStore.getState().doc).toBe(before);
  });

  it('does not touch the board selection', () => {
    useStore.getState().addBoard();
    const selected = useStore.getState().selectedIds;
    useStore.getState().addGuide([1, 2, 3]);
    expect(useStore.getState().selectedIds).toEqual(selected);
  });
});

describe('a turn and the tape anchor (quarter-turns Review Focus 2)', () => {
  const cutBoard = () => {
    useStore.getState().addBoard();
    const id = worldParts(useStore.getState().doc)[0]!.id;
    useStore.getState().addCut(id);
    return id;
  };

  it('a 180 keeps an anchor on a box corner', () => {
    const id = cutBoard();
    const board = worldParts(useStore.getState().doc)[0]!;
    const corner = boardSnapPoints(board).find((p) => p.kind === 'corner')!;
    useStore.getState().setTapeAnchor(corner);
    useStore.getState().setTapeAxis('y');
    useStore.getState().updateBoard(id, { rotation: 180 });
    // The SAME point, not merely some anchor (fu 217), and its axis lock rides with it.
    expect(useStore.getState().tapeAnchor).toEqual(corner);
    expect(useStore.getState().tapeAxis).toBe('y');
    expect(worldParts(useStore.getState().doc)[0]!.rotation).toBe(180);
  });

  it('a 180 drops an anchor on a cut snap point', () => {
    const id = cutBoard();
    const board = worldParts(useStore.getState().doc)[0]!;
    useStore.getState().setTapeAnchor(cutSnapPoints(board)[0]!);
    useStore.getState().setTapeAxis('y');
    useStore.getState().updateBoard(id, { rotation: 180 });
    expect(worldParts(useStore.getState().doc)[0]!.rotation).toBe(180);
    expect(useStore.getState().tapeAnchor).toBeNull();
    expect(useStore.getState().tapeAxis).toBeNull();
  });
});

describe('tapeAnchor — invariant 24, second instance', () => {
  const anchorOn = () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    const point = boardSnapPoints(board)[0];
    useStore.getState().setTapeAnchor(point);
    return board;
  };

  it('holds and clears an anchor', () => {
    const point = { kind: 'guide' as const, at: [1, 2, 3] as [number, number, number], owner: { type: 'guide' as const, id: 'g1' } };
    useStore.getState().setTapeAnchor(point);
    expect(useStore.getState().tapeAnchor).toEqual(point);
    useStore.getState().clearTapeAnchor();
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  it('drops the anchor when the tool changes', () => {
    anchorOn();
    useStore.getState().setTool('select');
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  it('drops the anchor on undo and on redo', () => {
    useStore.getState().addBoard();
    useStore.getState().addBoard();
    const first = worldParts(useStore.getState().doc)[0];
    useStore.getState().setTapeAnchor(boardSnapPoints(first)[0]);
    useStore.getState().undo();
    expect(useStore.getState().tapeAnchor).toBeNull();

    // Re-armed with a bare setTapeAnchor, NOT anchorOn(): anchorOn calls
    // addBoard, whose edit() wipes `future`, so redo() would early-return
    // without running its body and the assertion below would say nothing
    // about redo at all. Exactly why the grab test above re-arms with
    // grabSnapPoint rather than with an edit.
    useStore.getState().setTapeAnchor(boardSnapPoints(worldParts(useStore.getState().doc)[0])[0]);
    useStore.getState().redo();
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  it('drops the anchor when the document is replaced', () => {
    anchorOn();
    useStore.getState().replaceDocument(createDocument('Other'));
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  it('drops the anchor when its own board is deleted', () => {
    const board = anchorOn();
    useStore.getState().deleteBoard(board.id);
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  // The anchored point here is deliberately NOT anchorOn()'s min corner, which
  // IS `board.position` — growing the length leaves it exactly where it was,
  // so a point-precise clear correctly keeps it. This test passed on that
  // fixture only while updateBoard's clause was board-precise; when that clause
  // was deleted in favour of dropHeldIfGone's survival test, the accident
  // surfaced. Fixture repaired, assertion untouched — the same repair the
  // hover block's own fixture needed one round earlier, and the third instance
  // of this shape in this round.
  it('drops the anchor when its own board moves', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    const far = boardSnapPoints(board).find((p) => p.at[0] > 0);
    if (!far) throw new Error('fixture: expected a snap point off the min corner');
    useStore.getState().setTapeAnchor(far);
    useStore.getState().updateBoard(board.id, { length: 48 });
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  // The mirror, and the guard for the behaviour the deleted clause got wrong:
  // updateBoard is the only rename path, a rename moves no point, and nulling
  // the anchor takes the hover and the whole readout down with it (TapeTool's
  // anchor effect, then TapeReadout's own early return). So a rename must
  // leave the measurement standing.
  it('keeps the anchor when its own board is only RENAMED', () => {
    const board = anchorOn();
    useStore.getState().updateBoard(board.id, { name: 'Renamed' });
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });

  it('keeps the anchor when a DIFFERENT board changes', () => {
    const board = anchorOn();
    useStore.getState().addBoard();
    const other = worldParts(useStore.getState().doc).find((b) => b.id !== board.id)!;
    useStore.getState().updateBoard(other.id, { length: 48 });
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });

  // The two `grabbed` does not need — a grab is never guide-owned, but an
  // anchor can be, and the guides list is not disabled while the tape is
  // anchored, so deleting the guide you anchored on is one click away.
  it('drops a guide-owned anchor when that guide is removed', () => {
    useStore.getState().addGuide([1, 2, 3]);
    const guide = useStore.getState().doc.guides[0];
    useStore.getState().setTapeAnchor({
      kind: 'guide', at: guide.at, owner: { type: 'guide', id: guide.id },
    });
    useStore.getState().removeGuide(guide.id);
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  it('keeps a guide-owned anchor when a DIFFERENT guide is removed', () => {
    useStore.getState().addGuide([1, 2, 3]);
    useStore.getState().addGuide([4, 5, 6]);
    const [first, second] = useStore.getState().doc.guides;
    useStore.getState().setTapeAnchor({
      kind: 'guide', at: first.at, owner: { type: 'guide', id: first.id },
    });
    useStore.getState().removeGuide(second.id);
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });

  it('drops any anchor when every guide is cleared', () => {
    const board = anchorOn();
    useStore.getState().addGuide([1, 2, 3]);
    useStore.getState().clearGuides();
    expect(useStore.getState().tapeAnchor).toBeNull();
    expect(board).toBeTruthy();
  });

  // Invariant 24's third clause, which this plan predates: a cut edit does not
  // move the board, it can destroy the FEATURE under the held point. An anchor
  // on a shoulder needs the same point-precise clear a grab on one gets.
  it('drops an anchor on a cut shoulder when that cut is removed', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    useStore.getState().addCut(board.id);
    const cut = worldParts(useStore.getState().doc)[0].cuts[0];
    const shoulder = cutSnapPoints(worldParts(useStore.getState().doc)[0])[0];
    useStore.getState().setTapeAnchor(shoulder);
    useStore.getState().removeCut(board.id, cut.id);
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  // Point-precise, not blanket: a box corner usually survives a cut edit on
  // the same board, because a mid-face dado touches no box point. This is the
  // same asymmetry dropHeldIfGone already has for grabs — see invariant 24.
  it('keeps an anchor on a box corner when a mid-face cut is added', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    useStore.getState().setTapeAnchor(boardSnapPoints(board)[0]);
    useStore.getState().addCut(board.id);
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });

  // No performance claim in the title on purpose (follow-up 126): this pins
  // the BEHAVIOUR — a cut edit with nothing held leaves both fields alone —
  // and says nothing about whether the cell grid was built. The guard-first
  // shape of dropHeldIfGone is verified by reading it, not by this test.
  it('leaves both held points alone when a cut is edited with nothing held', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    useStore.getState().addCut(board.id);
    expect(useStore.getState().grabbed).toBeNull();
    expect(useStore.getState().tapeAnchor).toBeNull();
  });
});

// Invariant 24's THIRD instance. A hover is normally too transient to hold a
// stale position — the next pointermove re-picks it — but TapeTool LATCHES it
// while anchored, because the only route to typing a distance is off the canvas
// and into the readout. So it can sit unreplaced across any number of edits,
// and a stale one puts a typed guide somewhere the user never pointed at.
//
// Every test here is point-precise on purpose. The two "keeps" are the ones
// that matter most: a blanket `tapeHover: null` beside every `tapeAnchor: null`
// would pass every "drops" case below and destroy the latch, which is the whole
// reason the field is in the store.
describe('tapeHover — invariant 24, third instance', () => {
  /**
   * Anchor on one board and latch a hover onto a second. Returns both.
   *
   * The hovered point is deliberately a corner AWAY from the origin, not
   * `boardSnapPoints(to)[0]`. That first point is the min corner, which IS the
   * board's `position` — so growing the board's length leaves it exactly where
   * it was, and a point-precise clear correctly keeps it. A fixture built on
   * it made the "drops when the hovered board is edited" test pass only while
   * the clear was board-precise, and it went on passing for the wrong reason
   * once it wasn't. Same shape as the anchor's redo-fixture lesson: fix the
   * fixture, leave the assertion. The surviving-corner case is worth pinning
   * too and now has its own test below.
   */
  const anchorAndHover = () => {
    useStore.getState().addBoard();
    useStore.getState().addBoard();
    const [from, to] = worldParts(useStore.getState().doc);
    const far = boardSnapPoints(to).find((p) => p.at[0] > 0);
    if (!far) throw new Error('fixture: expected a snap point off the min corner');
    useStore.getState().setTapeAnchor(boardSnapPoints(from)[0]);
    useStore.getState().setTapeHover(far);
    return { from, to };
  };

  it('holds and clears a hover', () => {
    useStore.getState().addBoard();
    const point = boardSnapPoints(worldParts(useStore.getState().doc)[0])[0];
    useStore.getState().setTapeHover(point);
    expect(useStore.getState().tapeHover).toEqual(point);
    useStore.getState().setTapeHover(null);
    expect(useStore.getState().tapeHover).toBeNull();
  });

  it('drops the hover when the tool changes', () => {
    anchorAndHover();
    useStore.getState().setTool('select');
    expect(useStore.getState().tapeHover).toBeNull();
  });

  // The traced path this whole block exists for: the ANCHOR's board did not
  // move, so the anchor correctly survives — which is exactly why its survival
  // says nothing about the target being current. Both assertions matter.
  it('drops a latched hover when the HOVERED board is edited', () => {
    const { to } = anchorAndHover();
    useStore.getState().updateBoard(to.id, { length: 48 });
    expect(useStore.getState().tapeHover).toBeNull();
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });

  // The latch. Editing some third board must leave the measurement intact, or
  // typing a distance becomes a race against every unrelated edit.
  it('keeps a latched hover when a THIRD board is edited', () => {
    anchorAndHover();
    useStore.getState().addBoard();
    const third = worldParts(useStore.getState().doc)[2];
    useStore.getState().updateBoard(third.id, { length: 48 });
    expect(useStore.getState().tapeHover).not.toBeNull();
  });

  // `updateBoard` is also the ONLY rename path — there is no renameBoard — and
  // a rename moves no point. A board-precise clause (the shape `grabbed` uses
  // there) drops the latch here, and TapeTool would go on
  // drawing a marker the readout had already dropped. Hence the survival test.
  it('keeps a latched hover when the hovered board is only RENAMED', () => {
    const { to } = anchorAndHover();
    useStore.getState().updateBoard(to.id, { name: 'Renamed' });
    expect(useStore.getState().tapeHover).not.toBeNull();
  });

  // Point-precision is sharper than "did this board change": the min corner IS
  // the board's position, so growing the length moves every corner except that
  // one. The hover survives because the point survives — which is the rule
  // stated, not a special case.
  it('keeps a latched hover on a corner the edit does not move', () => {
    useStore.getState().addBoard();
    useStore.getState().addBoard();
    const [from, to] = worldParts(useStore.getState().doc);
    useStore.getState().setTapeAnchor(boardSnapPoints(from)[0]);
    const min = boardSnapPoints(to).find((p) => p.at[0] === 0 && p.at[1] === 0 && p.at[2] === 0);
    if (!min) throw new Error('fixture: expected a min-corner snap point');
    useStore.getState().setTapeHover(min);
    useStore.getState().updateBoard(to.id, { length: 48 });
    expect(useStore.getState().tapeHover).not.toBeNull();
  });

  it('drops a latched hover when the hovered board is deleted', () => {
    const { to } = anchorAndHover();
    useStore.getState().deleteBoard(to.id);
    expect(useStore.getState().tapeHover).toBeNull();
  });

  // deleteBoard's mirror of the updateBoard keeps-test. Without it an
  // unconditional `set({ tapeHover: null })` there passes every other case in
  // this block — board-precision is correct at deleteBoard (a deleted board
  // offers no points at all), but only a test says so.
  it('keeps a latched hover when a THIRD board is deleted', () => {
    anchorAndHover();
    useStore.getState().addBoard();
    const third = worldParts(useStore.getState().doc)[2];
    useStore.getState().deleteBoard(third.id);
    expect(useStore.getState().tapeHover).not.toBeNull();
  });

  // dropHeldIfGone's survival test, not a board-id test: a cut edit does not
  // move the board, it destroys the FEATURE under the point.
  it('drops a hover on a cut shoulder when that cut is removed', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    useStore.getState().addCut(board.id);
    const cut = worldParts(useStore.getState().doc)[0].cuts[0];
    useStore.getState().setTapeHover(cutSnapPoints(worldParts(useStore.getState().doc)[0])[0]);
    useStore.getState().removeCut(board.id, cut.id);
    expect(useStore.getState().tapeHover).toBeNull();
  });

  // The second latch test, and the one that pins point-precision inside
  // dropHeldIfGone itself: a mid-face dado touches no box point, so a hover on
  // a box corner of the very board being cut survives.
  it('keeps a hover on a box corner when a mid-face cut is added to that board', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    useStore.getState().setTapeHover(boardSnapPoints(board)[0]);
    useStore.getState().addCut(board.id);
    expect(useStore.getState().tapeHover).not.toBeNull();
  });

  // A guide is a snap candidate like any other, so measuring TO one is
  // ordinary — and the guides list stays live while the tape is anchored.
  it('drops a guide-owned hover when that guide is removed', () => {
    useStore.getState().addGuide([1, 2, 3]);
    const guide = useStore.getState().doc.guides[0];
    useStore.getState().setTapeHover({
      kind: 'guide', at: guide.at, owner: { type: 'guide', id: guide.id },
    });
    useStore.getState().removeGuide(guide.id);
    expect(useStore.getState().tapeHover).toBeNull();
  });

  it('keeps a guide-owned hover when a DIFFERENT guide is removed', () => {
    useStore.getState().addGuide([1, 2, 3]);
    useStore.getState().addGuide([4, 5, 6]);
    const [first, second] = useStore.getState().doc.guides;
    useStore.getState().setTapeHover({
      kind: 'guide', at: first.at, owner: { type: 'guide', id: first.id },
    });
    useStore.getState().removeGuide(second.id);
    expect(useStore.getState().tapeHover).not.toBeNull();
  });

  // The three wholesale-rewrite actions. Invariant 24's own test for joining
  // its list is "does this rewrite doc.boards", not "does it touch positions" —
  // every board can move at once, so no per-owner condition would mean
  // anything, and all three null the anchor in the same statement, so the
  // latch is already over.
  it('drops the hover on undo', () => {
    anchorAndHover();
    useStore.getState().undo();
    expect(useStore.getState().tapeHover).toBeNull();
  });

  it('drops the hover on redo', () => {
    anchorAndHover();
    useStore.getState().undo();
    // Re-latched with a bare setTapeHover, NOT via an edit: any edit wipes
    // `future`, so redo() would early-return without running its body and the
    // assertion would say nothing about redo at all. Same trap the anchor's
    // own undo/redo test records.
    useStore.getState().setTapeHover(boardSnapPoints(worldParts(useStore.getState().doc)[0])[0]);
    useStore.getState().redo();
    expect(useStore.getState().tapeHover).toBeNull();
  });

  it('drops the hover when the document is replaced', () => {
    anchorAndHover();
    useStore.getState().replaceDocument(createDocument('Other'));
    expect(useStore.getState().tapeHover).toBeNull();
  });

  // Blanket here, and only defensible because the anchor is cleared blanket in
  // the same statement — no anchor, no latch.
  it('drops any hover when every guide is cleared', () => {
    anchorAndHover();
    useStore.getState().addGuide([1, 2, 3]);
    useStore.getState().clearGuides();
    expect(useStore.getState().tapeHover).toBeNull();
  });

  // No performance claim in the title (follow-up 126): this pins the BEHAVIOUR
  // — a cut edit with nothing held leaves all three fields alone. The
  // guard-first shape of dropHeldIfGone is verified by reading it.
  it('leaves all three held points alone when a cut is edited with nothing held', () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    useStore.getState().addCut(board.id);
    expect(useStore.getState().grabbed).toBeNull();
    expect(useStore.getState().tapeAnchor).toBeNull();
    expect(useStore.getState().tapeHover).toBeNull();
  });
});

// Design §4.2. These are PROHIBITIONS, and they exist because adding
// `tapeAnchor: null` beside every `grabbed: null` is what a tidying pass would
// do. The tape anchors on any board; the Move tool grabs only the selected
// one. Only the second rule has anything to do with selection.
describe('tapeAnchor is NOT cleared by selection changes', () => {
  it('survives selecting a different board', () => {
    useStore.getState().addBoard();
    const first = worldParts(useStore.getState().doc)[0];
    useStore.getState().setTapeAnchor(boardSnapPoints(first)[0]);
    useStore.getState().addBoard();
    const second = worldParts(useStore.getState().doc)[1];
    // addBoard already selected `second`, so select the anchored board first —
    // otherwise the selection never actually moves and the test's title claims
    // more than its fixture does (follow-up 126's shape).
    useStore.getState().selectBoard(first.id);
    useStore.getState().selectBoard(second.id);
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });

  // addBoard selects what it creates through edit()'s selection callback,
  // which is the path that drops a grab. Measuring from an existing board to a
  // brand-new one is an ordinary thing to want.
  it('survives an edit whose selection callback moves the selection', () => {
    useStore.getState().addBoard();
    const first = worldParts(useStore.getState().doc)[0];
    useStore.getState().setTapeAnchor(boardSnapPoints(first)[0]);
    useStore.getState().addBoard();
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });
});

// `tapeTyped` sits beside three fields invariant 24 governs and is deliberately
// NOT a fourth instance of it: it holds a STRING the user typed, not a world
// position captured at a moment. "3 1/2" means the same thing after any edit,
// so it must survive everything that clears its neighbours. These tests pin
// both halves — the one clear it does have, and the survival that is the whole
// reason its doc comment exists.
describe('tapeTyped — a string, deliberately NOT invariant 24', () => {
  const anchored = () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    useStore.getState().setTool('tape');
    // A corner AWAY from the origin, not `boardSnapPoints(board)[0]` — that
    // first point IS the board's position (the min corner), so growing the
    // length leaves it exactly where it was and the anchor correctly survives.
    // Built on it, the survival test below would pass while asserting nothing,
    // which is the fixture lesson the tapeHover block above already records.
    const far = boardSnapPoints(board).find((p) => p.at[0] > 0);
    if (!far) throw new Error('fixture: expected a snap point off the min corner');
    useStore.getState().setTapeAnchor(far);
    useStore.getState().setTapeTyped('3 1/2');
    return board;
  };

  it('holds what was typed', () => {
    useStore.getState().setTapeTyped('3/4');
    expect(useStore.getState().tapeTyped).toBe('3/4');
  });

  // The one clear it has, and it is about the ENTRY being over rather than
  // about staleness: leaving the tool drops the anchor, so there is no ray left
  // for the number to be a distance along.
  it('is cleared by setTool', () => {
    anchored();
    useStore.getState().setTool('select');
    expect(useStore.getState().tapeTyped).toBe('');
  });

  // The survival half. Editing the anchored board is exactly what clears
  // `tapeAnchor`/`tapeHover` point-precisely — and it must NOT touch the text,
  // or a half-typed number disappears every time an unrelated edit lands.
  it('survives an edit that clears the anchor it was typed for', () => {
    const board = anchored();
    useStore.getState().updateBoard(board.id, { length: 48 });
    expect(useStore.getState().tapeAnchor).toBeNull();
    expect(useStore.getState().tapeTyped).toBe('3 1/2');
  });

  // Undo is on invariant 24's list for all three held positions, for the same
  // captured-position reason. A typed string is not a position.
  it('survives undo', () => {
    anchored();
    useStore.getState().undo();
    expect(useStore.getState().tapeTyped).toBe('3 1/2');
  });
});

// `tapeAxis` sits beside three fields invariant 24 governs and is deliberately
// NOT a fourth instance of it — it holds no world position, so no document edit
// can invalidate it (the same argument `tapeTyped`'s block above makes). What it
// DOES have is a structural rule: an axis with no anchor names no ray, so it
// lives exactly as long as the anchor. Design §3.1.
describe('tapeAxis — a lock, deliberately NOT invariant 24', () => {
  const anchorOn = () => {
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0];
    useStore.getState().setTapeAnchor(boardSnapPoints(board)[0]);
    return board;
  };

  it('locks an axis while anchored', () => {
    anchorOn();
    useStore.getState().setTapeAxis('y');
    expect(useStore.getState().tapeAxis).toBe('y');
  });

  it('toggles off when the same axis is pressed again', () => {
    anchorOn();
    useStore.getState().setTapeAxis('y');
    useStore.getState().setTapeAxis('y');
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('switches directly between axes', () => {
    anchorOn();
    useStore.getState().setTapeAxis('y');
    useStore.getState().setTapeAxis('x');
    expect(useStore.getState().tapeAxis).toBe('x');
  });

  it('refuses to lock with no anchor — an axis with no anchor names no ray', () => {
    useStore.getState().setTapeAxis('x');
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('can always be cleared explicitly, anchor or not', () => {
    anchorOn();
    useStore.getState().setTapeAxis('z');
    useStore.getState().setTapeAxis(null);
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  // THE HALF THAT IS EASY TO GET BACKWARDS, and the one a "clear it everywhere"
  // implementation passes every other test while breaking. Re-anchoring under a
  // lock is design §5.2's first bullet: click a corner, press the axis, click a
  // DIFFERENT corner, type, Enter — the second click retargets the anchor and
  // places nothing. Note what this does not say: the lock does not outlive a
  // commit, because commit() ends with clearTapeAnchor(). See `tapeAxis`'s
  // declaration in store.ts and follow-up 147.
  it('SURVIVES a re-anchor', () => {
    const board = anchorOn();
    useStore.getState().setTapeAxis('y');
    useStore.getState().setTapeAnchor(boardSnapPoints(board)[3]);
    expect(useStore.getState().tapeAxis).toBe('y');
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });

  it('drops with the anchor when the tool changes', () => {
    anchorOn();
    useStore.getState().setTapeAxis('y');
    useStore.getState().setTool('select');
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('drops with the anchor on an explicit clear', () => {
    anchorOn();
    useStore.getState().setTapeAxis('y');
    useStore.getState().clearTapeAnchor();
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('drops with the anchor on undo and on redo', () => {
    useStore.getState().addBoard();
    useStore.getState().addBoard();
    useStore.getState().setTapeAnchor(boardSnapPoints(worldParts(useStore.getState().doc)[0])[0]);
    useStore.getState().setTapeAxis('x');
    useStore.getState().undo();
    expect(useStore.getState().tapeAxis).toBeNull();

    // Re-armed with a bare setTapeAnchor rather than through an edit: addBoard's
    // edit() wipes `future`, so redo() would early-return without running its
    // body and the assertion below would say nothing about redo. Same reason the
    // tapeAnchor block above re-arms this way.
    useStore.getState().setTapeAnchor(boardSnapPoints(worldParts(useStore.getState().doc)[0])[0]);
    useStore.getState().setTapeAxis('x');
    useStore.getState().redo();
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('drops with the anchor when the document is replaced', () => {
    anchorOn();
    useStore.getState().setTapeAxis('z');
    useStore.getState().replaceDocument(createDocument('Other'));
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('drops with the anchor when the anchored board is deleted', () => {
    const board = anchorOn();
    useStore.getState().setTapeAxis('z');
    useStore.getState().deleteBoard(board.id);
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('drops with the anchor when the anchored guide is removed', () => {
    useStore.getState().addGuide([1, 2, 3]);
    const guide = useStore.getState().doc.guides[0];
    useStore.getState().setTapeAnchor({
      kind: 'guide',
      at: [1, 2, 3],
      owner: { type: 'guide', id: guide.id },
    });
    useStore.getState().setTapeAxis('x');
    useStore.getState().removeGuide(guide.id);
    expect(useStore.getState().tapeAnchor).toBeNull();
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('drops with the anchor when every guide is cleared', () => {
    useStore.getState().addGuide([1, 2, 3]);
    anchorOn();
    useStore.getState().setTapeAxis('x');
    useStore.getState().clearGuides();
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  // dropHeldIfGone is POINT-PRECISE and runs after every updateBoard, addCut,
  // updateCut and removeCut. Both halves matter and only one of them is obvious.
  it('drops with the anchor when an edit takes the anchored point away', () => {
    const board = anchorOn();
    // Chosen BY THE PROPERTY THAT MAKES THE TEST MEAN SOMETHING, not by index.
    // boardSnapPoints(board)[0] is the min corner, which IS board.position, so
    // growing the length leaves it exactly where it was and the point-precise
    // clear correctly KEEPS it — the test would pass while pinning nothing.
    // That is follow-up 141's root cause verbatim: the most obvious point to
    // grab in a fixture is the one point that survives the edit you are testing.
    // A default board is `flat` at rotation 0, so axisDimensions puts `length`
    // on X; any point above the min X therefore moves when the length grows.
    const moves = boardSnapPoints(board).find((p) => p.at[0] > board.position[0])!;
    useStore.getState().setTapeAnchor(moves);
    useStore.getState().setTapeAxis('y');
    useStore.getState().updateBoard(board.id, { length: board.length + 12 });
    expect(useStore.getState().tapeAnchor).toBeNull();
    expect(useStore.getState().tapeAxis).toBeNull();
  });

  it('KEEPS the lock through an edit the anchor survives', () => {
    const board = anchorOn();
    useStore.getState().setTapeAxis('y');
    // The min corner is board.position, which a rename cannot move — and this
    // is the case §3.1 exists to state: the axis drops when the anchor actually
    // drops, not merely when a conditional writer runs.
    useStore.getState().updateBoard(board.id, { name: 'Renamed' });
    expect(useStore.getState().tapeAnchor).not.toBeNull();
    expect(useStore.getState().tapeAxis).toBe('y');
  });

  it('KEEPS the lock when an unrelated board is deleted', () => {
    const board = anchorOn();
    useStore.getState().setTapeAxis('y');
    useStore.getState().addBoard();
    const other = worldParts(useStore.getState().doc).find((b) => b.id !== board.id)!;
    useStore.getState().deleteBoard(other.id);
    expect(useStore.getState().tapeAxis).toBe('y');
  });
});

describe('multi-select — the selection set', () => {
  /** Three boards, nothing selected. */
  const threeBoards = () => {
    const s = useStore.getState();
    s.addBoard();
    s.addBoard();
    s.addBoard();
    useStore.getState().selectBoard(null);
    const [a, b, c] = worldParts(useStore.getState().doc);
    return { a: a!, b: b!, c: c! };
  };
  const ids = () => useStore.getState().selectedIds;
  const cornerOf = (id: string) =>
    boardSnapPoints(worldParts(useStore.getState().doc).find((x) => x.id === id)!)
      .find((p) => p.kind === 'corner')!;

  it('selectBoard replaces the selection with one part, or clears it', () => {
    const { a, b } = threeBoards();
    useStore.getState().toggleSelected(a.id);
    useStore.getState().selectBoard(b.id);
    expect(ids()).toEqual([b.id]);
    useStore.getState().selectBoard(null);
    expect(ids()).toEqual([]);
  });

  it('toggleSelected adds a part in the order selected, and removes it again', () => {
    const { a, c } = threeBoards();
    useStore.getState().toggleSelected(c.id);
    useStore.getState().toggleSelected(a.id);
    // Insertion order, not document order (spec §2).
    expect(ids()).toEqual([c.id, a.id]);
    useStore.getState().toggleSelected(c.id);
    expect(ids()).toEqual([a.id]);
  });

  it('never holds an id twice', () => {
    const { a, b } = threeBoards();
    useStore.getState().toggleSelected(a.id);
    useStore.getState().toggleSelected(b.id);
    useStore.getState().toggleSelected(a.id);
    useStore.getState().toggleSelected(a.id);
    expect(ids()).toEqual([b.id, a.id]);
  });

  it('selectAll selects every part, in document order', () => {
    const { a, b, c } = threeBoards();
    useStore.getState().toggleSelected(c.id);
    useStore.getState().selectAll();
    expect(ids()).toEqual([a.id, b.id, c.id]);
  });

  it('is view state: no selection change leaves an undo entry', () => {
    const { a, b } = threeBoards();
    const before = useStore.getState().past.length;
    useStore.getState().toggleSelected(a.id);
    useStore.getState().selectAll();
    useStore.getState().selectBoard(b.id);
    expect(useStore.getState().past.length).toBe(before);
  });

  it('undo keeps only the selected parts that still exist', () => {
    const { a, b } = threeBoards();
    useStore.getState().selectAll();
    useStore.getState().undo(); // un-adds c
    expect(ids()).toEqual([a.id, b.id]);
  });

  it('undo keeps the whole selection when every selected part survives', () => {
    const { a, b } = threeBoards();
    useStore.getState().updateBoard(a.id, { length: 30 });
    useStore.getState().toggleSelected(a.id);
    useStore.getState().toggleSelected(b.id);
    useStore.getState().undo(); // un-does the length edit; nothing is removed
    expect(ids()).toEqual([a.id, b.id]);
  });

  it('redo keeps only the selected parts that still exist', () => {
    const { a, b } = threeBoards();
    useStore.getState().deleteBoards([b.id]);
    useStore.getState().undo(); // b is back
    useStore.getState().toggleSelected(a.id);
    useStore.getState().toggleSelected(b.id);
    useStore.getState().redo(); // b is gone again
    expect(ids()).toEqual([a.id]);
  });

  it('deleteBoards removes every named part as ONE undo entry', () => {
    const { a, b, c } = threeBoards();
    useStore.getState().selectAll();
    const before = useStore.getState().past.length;
    useStore.getState().deleteBoards([a.id, c.id]);
    expect(worldParts(useStore.getState().doc).map((x) => x.id)).toEqual([b.id]);
    expect(useStore.getState().past.length).toBe(before + 1);
    expect(ids()).toEqual([b.id]);
    useStore.getState().undo();
    expect(worldParts(useStore.getState().doc).map((x) => x.id)).toEqual([a.id, b.id, c.id]);
  });

  it('deleteBoards with no existing id leaves no undo entry', () => {
    threeBoards();
    const before = useStore.getState().past.length;
    useStore.getState().deleteBoards(['nope']);
    useStore.getState().deleteBoards([]);
    expect(useStore.getState().past.length).toBe(before);
  });

  it('duplicateBoards copies every named part in place as ONE undo entry, names unique, copies selected', () => {
    const { a, b } = threeBoards();
    useStore.getState().updateBoard(a.id, { name: 'Leg', position: [1, 0, 2] });
    useStore.getState().updateBoard(b.id, { name: 'Leg (1)', position: [10, 0, 2] });
    useStore.getState().addCut(a.id);
    const before = useStore.getState().past.length;
    useStore.getState().duplicateBoards([a.id, b.id]);
    const boards = worldParts(useStore.getState().doc);
    const copies = boards.slice(3);
    expect(useStore.getState().past.length).toBe(before + 1);
    // Named against the document AS IT GROWS (invariant 8): naming both
    // against the original boards would give two "Leg (2)".
    expect(copies.map((x) => x.name)).toEqual(['Leg (2)', 'Leg (3)']);
    expect(copies.map((x) => x.position)).toEqual([[1, 0, 2], [10, 0, 2]]);
    expect(ids()).toEqual(copies.map((x) => x.id));
    const sourceCut = boards.find((x) => x.id === a.id)!.cuts[0]!;
    expect(copies[0]!.cuts[0]!.id).not.toBe(sourceCut.id);
    expect({ ...copies[0]!.cuts[0]!, id: '' }).toEqual({ ...sourceCut, id: '' });
  });

  // Review Focus 5, store half.
  it('keeps a held grab when a DIFFERENT selected part is toggled out', () => {
    const { a, b } = threeBoards();
    useStore.getState().toggleSelected(a.id);
    useStore.getState().toggleSelected(b.id);
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().toggleSelected(b.id);
    expect(useStore.getState().grabbed?.owner.id).toBe(a.id);
  });

  it('drops a held grab when its OWNER is toggled out', () => {
    const { a, b } = threeBoards();
    useStore.getState().toggleSelected(a.id);
    useStore.getState().toggleSelected(b.id);
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().toggleSelected(a.id);
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('keeps a held grab when another part is toggled IN, or everything is selected', () => {
    const { a, c } = threeBoards();
    useStore.getState().toggleSelected(a.id);
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().toggleSelected(c.id);
    expect(useStore.getState().grabbed?.owner.id).toBe(a.id);
    useStore.getState().selectAll();
    expect(useStore.getState().grabbed?.owner.id).toBe(a.id);
  });

  it('deleteBoards keeps a grab whose owner survives, and drops one whose owner is deleted', () => {
    const { a, b, c } = threeBoards();
    useStore.getState().selectAll();
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    useStore.getState().deleteBoards([b.id, c.id]);
    expect(useStore.getState().grabbed?.owner.id).toBe(a.id);
    expect(ids()).toEqual([a.id]);
    useStore.getState().deleteBoards([a.id]);
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('refuses a snap move when the grabbed board is not among the selected', () => {
    const { a, b, c } = threeBoards();
    useStore.getState().updateBoard(c.id, { position: [40, 0, 0] });
    useStore.getState().toggleSelected(a.id);
    useStore.getState().grabSnapPoint(cornerOf(a.id));
    // Reach past the store's own clearing to build the state under test.
    useStore.setState({ selectedIds: [b.id] });
    const before = useStore.getState().past.length;
    useStore.getState().commitSnapMove(cornerOf(c.id));
    expect(useStore.getState().past.length).toBe(before);
    expect(useStore.getState().grabbed).not.toBeNull();
  });
});

// Invariant 24's prohibition, extended to the two new actions (spec §3). The
// fixture makes the selection really MOVE in each case: a test whose selection
// never changes claims more than its fixture does (follow-up 126's shape).
describe('tape held points are NOT cleared by the new selection actions', () => {
  const anchoredAndLatched = () => {
    const s = useStore.getState();
    s.addBoard();
    s.addBoard();
    s.addBoard();
    useStore.getState().selectBoard(null);
    const [a, b, c] = worldParts(useStore.getState().doc);
    const far = boardSnapPoints(b!).find((p) => p.at[0] > 0);
    if (!far) throw new Error('fixture: expected a snap point off the min corner');
    useStore.getState().setTapeAnchor(boardSnapPoints(a!)[0]!);
    useStore.getState().setTapeHover(far);
    return { a: a!, b: b!, c: c! };
  };

  it('toggleSelected, in and out, leaves the anchor and the latched hover alone', () => {
    const { a, c } = anchoredAndLatched();
    useStore.getState().toggleSelected(c.id); // [] -> [c]
    useStore.getState().toggleSelected(a.id); // [c] -> [c, a]
    useStore.getState().toggleSelected(a.id); // [c, a] -> [c]
    expect(useStore.getState().tapeAnchor).not.toBeNull();
    expect(useStore.getState().tapeHover).not.toBeNull();
  });

  it('selectAll leaves the anchor and the latched hover alone', () => {
    anchoredAndLatched();
    useStore.getState().selectAll(); // [] -> [a, b, c]
    expect(useStore.getState().tapeAnchor).not.toBeNull();
    expect(useStore.getState().tapeHover).not.toBeNull();
  });
});

describe('multi-select — group edits', () => {
  const board = (id: string) => worldParts(useStore.getState().doc).find((x) => x.id === id)!;

  /** a at the origin, b at [0, 0, 10], c at [40, 0, 0]; a and b selected. */
  const threeForMove = () => {
    useStore.setState({ tool: 'select', grabbed: null });
    const s = useStore.getState();
    s.addBoard();
    s.addBoard();
    s.addBoard();
    const [a, b, c] = worldParts(useStore.getState().doc);
    useStore.getState().updateBoard(b!.id, { position: [0, 0, 10] });
    useStore.getState().updateBoard(c!.id, { position: [40, 0, 0] });
    useStore.getState().selectBoard(a!.id);
    useStore.getState().toggleSelected(b!.id);
    return { a: a!.id, b: b!.id, c: c!.id };
  };
  /** The min corner — boardSnapPoints' first point IS `position`. */
  const minCornerOf = (id: string) => boardSnapPoints(board(id))[0]!;

  it('updateBoards applies one patch to every named part as ONE undo entry', () => {
    const { a, b } = threeForMove();
    const before = useStore.getState().past.length;
    useStore.getState().updateBoards([a, b], { thickness: 1.5 });
    expect([board(a).thickness, board(b).thickness]).toEqual([1.5, 1.5]);
    expect(useStore.getState().past.length).toBe(before + 1);
    useStore.getState().undo();
    expect([board(a).thickness, board(b).thickness]).toEqual([0.75, 0.75]);
  });

  it('updateBoards leaves each part on its own min corner', () => {
    const { a, b } = threeForMove();
    useStore.getState().updateBoards([a, b], { length: 36 });
    expect(board(a).position).toEqual([0, 0, 0]);
    expect(board(b).position).toEqual([0, 0, 10]);
  });

  it('updateBoards resets grain PER PART when a group switches to a sheet good', () => {
    const { a, b } = threeForMove();
    useStore.getState().updateBoard(a, { grain: 'thickness' });
    useStore.getState().updateBoard(b, { grain: 'width' });
    useStore.getState().updateBoards([a, b], { material: 'plywood' });
    expect(board(a).grain).toBe('length');
    expect(board(b).grain).toBe('width');
  });

  it('updateBoards ignores unknown ids, and leaves no undo entry when none exist', () => {
    const { a } = threeForMove();
    const before = useStore.getState().past.length;
    useStore.getState().updateBoards(['nope'], { length: 30 });
    expect(useStore.getState().past.length).toBe(before);
    useStore.getState().updateBoards([a, 'nope'], { length: 30 });
    expect(board(a).length).toBe(30);
  });

  it('updateBoards drops a grab owned by a NON-FIRST member (board-precise clause)', () => {
    const { a, b } = threeForMove();
    useStore.getState().setTool('move');
    useStore.getState().grabSnapPoint(minCornerOf(b));
    expect(useStore.getState().grabbed).not.toBeNull();
    useStore.getState().updateBoards([a, b], { material: 'plywood' });
    expect(useStore.getState().grabbed).toBeNull();
  });

  it('updateBoards drops a latched hover on ANY edited member whose point moved', () => {
    const { a, b, c } = threeForMove();
    const far = boardSnapPoints(board(b)).find((p) => p.at[0] > 0)!;
    useStore.getState().setTapeAnchor(minCornerOf(c));
    useStore.getState().setTapeHover(far);
    useStore.getState().updateBoards([a, b], { length: 36 });
    expect(useStore.getState().tapeHover).toBeNull();
    expect(useStore.getState().tapeAnchor).not.toBeNull();
  });

  it('a group snap move translates every selected part by the exact delta, as ONE undo entry', () => {
    const { a, b, c } = threeForMove();
    const before = useStore.getState().past.length;
    useStore.getState().grabSnapPoint(minCornerOf(a)); // [0, 0, 0]
    useStore.getState().commitSnapMove(minCornerOf(c)); // [40, 0, 0]
    expect(board(a).position).toEqual([40, 0, 0]);
    expect(board(b).position).toEqual([40, 0, 10]);
    expect(board(c).position).toEqual([40, 0, 0]);
    expect(useStore.getState().past.length).toBe(before + 1);
    expect(useStore.getState().selectedIds).toEqual([a, b]);
    expect(useStore.getState().grabbed).toBeNull();
    useStore.getState().undo();
    expect(board(a).position).toEqual([0, 0, 0]);
    expect(board(b).position).toEqual([0, 0, 10]);
  });

  it('does not round a group snap move (invariant 25)', () => {
    const { a, b, c } = threeForMove();
    useStore.getState().updateBoard(c, { position: [40.01, 0, 0] });
    useStore.getState().grabSnapPoint(minCornerOf(a));
    useStore.getState().commitSnapMove(minCornerOf(c));
    expect(board(a).position[0]).toBe(40.01);
    expect(board(b).position[0]).toBe(40.01);
  });

  it('refuses a target on ANY selected part, keeping the grab and leaving no undo entry', () => {
    const { a, b } = threeForMove();
    const before = useStore.getState().past.length;
    useStore.getState().grabSnapPoint(minCornerOf(a));
    useStore.getState().commitSnapMove(minCornerOf(b)); // b moves with the grab: never a target
    expect(board(a).position).toEqual([0, 0, 0]);
    expect(board(b).position).toEqual([0, 0, 10]);
    expect(useStore.getState().past.length).toBe(before);
    expect(useStore.getState().grabbed).not.toBeNull();
  });

  it('moveGroupTo lands the group min corner on the 1/16in grid', () => {
    const { a, b } = threeForMove(); // group min [0, 0, 0]
    useStore.getState().moveGroupTo([a, b], [3.03, 0, 0]); // rounds to 3
    expect(board(a).position).toEqual([3, 0, 0]);
    expect(board(b).position).toEqual([3, 0, 10]);
  });

  it('moveGroupTo measures from the GROUP min corner, not from the first part', () => {
    const { a, b } = threeForMove();
    useStore.getState().updateBoard(a, { position: [5, 0, 0] }); // b (x = 0) is now the min on x
    useStore.getState().moveGroupTo([a, b], [2, 0, 0]);
    expect(board(b).position[0]).toBe(2);
    expect(board(a).position[0]).toBe(7);
  });

  // Review Focus 4.
  it('moveGroupTo moves an off-grid part by exactly the group delta, leaving it off-grid', () => {
    const { a, b } = threeForMove();
    useStore.getState().updateBoard(b, { position: [5.01, 0, 10] }); // off-grid, NOT the min
    useStore.getState().moveGroupTo([a, b], [2.5, 0, 0]); // group min 0 -> 2.5, so the delta is 2.5
    expect(board(a).position[0]).toBe(2.5);
    expect(board(b).position[0]).toBe(5.01 + 2.5);
    expect(Number.isInteger(board(b).position[0] / (1 / 16))).toBe(false);
  });

  it('one gizmo drag is one undo entry; the target is absolute; a zero move leaves none', () => {
    const { a, b } = threeForMove();
    const before = useStore.getState().past.length;
    useStore.getState().moveGroupTo([a, b], [0, 0, 0]); // already there
    expect(useStore.getState().past.length).toBe(before);
    useStore.getState().beginGesture();
    useStore.getState().moveGroupTo([a, b], [1, 0, 0]);
    useStore.getState().moveGroupTo([a, b], [2, 0, 0]);
    useStore.getState().moveGroupTo([a, b], [2, 0, 0]); // same target again: no further move
    useStore.getState().endGesture();
    expect(board(a).position).toEqual([2, 0, 0]);
    expect(board(b).position).toEqual([2, 0, 10]);
    expect(useStore.getState().past.length).toBe(before + 1);
  });
});

describe('hide and unhide', () => {
  const three = () => {
    const s = useStore.getState();
    s.addBoard();
    s.addBoard();
    s.addBoard();
    const [a, b, c] = worldParts(useStore.getState().doc).map((x) => x.id);
    useStore.getState().selectBoard(a!);
    useStore.getState().toggleSelected(b!);
    return { a: a!, b: b!, c: c! };
  };
  const st = () => useStore.getState();
  const corner = (id: string) =>
    boardSnapPoints(worldParts(st().doc).find((x) => x.id === id)!).find((p) => p.kind === 'corner')!;

  it('hideSelected hides the selection and deselects it', () => {
    const { a, b } = three();
    st().hideSelected();
    expect(st().hiddenIds).toEqual([a, b]);
    expect(st().selectedIds).toEqual([]);
  });

  it('hideUnselected hides every part not selected, and keeps the selection', () => {
    const { a, b, c } = three();
    st().hideUnselected();
    expect(st().hiddenIds).toEqual([c]);
    expect(st().selectedIds).toEqual([a, b]);
  });

  it('hideUnselected with nothing selected does nothing (it would hide everything)', () => {
    three();
    st().selectBoard(null);
    const before = st().past.length;
    st().hideUnselected();
    expect(st().hiddenIds).toEqual([]);
    expect(st().past.length).toBe(before);
  });

  it('redo keeps the hidden set in the entry it pushes to past', () => {
    const { a, b } = three();
    // An edit between the toggles keeps them two entries (a run is one, fu 214).
    st().setHidden(a, true);
    st().updateBoard(b, { length: 30 });
    st().setHidden(b, true);
    st().undo();
    st().undo();
    st().undo();
    st().redo();
    st().redo();
    st().redo();
    st().undo();
    expect(st().hiddenIds).toEqual([a]);
  });

  it('showAll empties the set; setHidden toggles one part; no duplicates', () => {
    const { a, c } = three();
    st().setHidden(c, true);
    st().setHidden(c, true);
    expect(st().hiddenIds).toEqual([c]);
    st().setHidden(c, false);
    expect(st().hiddenIds).toEqual([]);
    st().hideSelected();
    st().showAll();
    expect(st().hiddenIds).toEqual([]);
    expect(worldParts(st().doc).some((x) => x.id === a)).toBe(true);
  });

  it('a hidden part can never be selected', () => {
    const { a, b, c } = three();
    st().setHidden(c, true);
    st().selectBoard(c);
    expect(st().selectedIds).toEqual([]);
    st().toggleSelected(c);
    expect(st().selectedIds).toEqual([]);
    st().selectAll();
    expect(st().selectedIds).toEqual([a, b]);
  });

  it('hiding the owner of a held Move grab drops it; hiding another part keeps it', () => {
    const { a, b } = three();
    st().setTool('move');
    st().grabSnapPoint(corner(a));
    st().setHidden(b, true);
    expect(st().grabbed).not.toBeNull();
    st().setHidden(a, true);
    expect(st().grabbed).toBeNull();
  });

  it('never clears the tape anchor or hover (invariant 24 prohibition), for every hide and show', () => {
    const { a, b, c } = three();
    st().setTapeAnchor(corner(a));
    st().setTapeHover(corner(a));
    const held = () => {
      expect(st().tapeAnchor).not.toBeNull();
      expect(st().tapeHover).not.toBeNull();
    };
    st().hideSelected();
    expect(st().hiddenIds).toEqual([a, b]);
    held();
    st().showAll();
    expect(st().hiddenIds).toEqual([]);
    held();
    st().selectBoard(b);
    st().hideUnselected();
    expect(st().hiddenIds).toEqual([a, c]);
    held();
    st().setHidden(a, false);
    expect(st().hiddenIds).toEqual([c]);
    held();
    st().setHidden(a, true);
    expect(st().hiddenIds).toEqual([c, a]);
    held();
  });

  it('never changes the document: same object, one undo entry, redo cleared', () => {
    const { b } = three();
    st().updateBoard(b, { length: 30 });
    st().undo();
    expect(st().future.length).toBe(1);
    const doc = st().doc;
    const before = st().past.length;
    st().hideSelected();
    expect(st().doc).toBe(doc);
    expect(st().past.length).toBe(before + 1);
    expect(st().past.at(-1)!.doc).toBe(doc);
    expect(st().future).toEqual([]);
  });

  it('a hide or show that changes nothing pushes nothing', () => {
    three();
    const before = st().past.length;
    st().showAll();
    st().selectBoard(null);
    st().hideSelected();
    expect(st().past.length).toBe(before);
  });

  it('an eye that already matches pushes nothing', () => {
    const { c } = three();
    const before = st().past.length;
    st().setHidden(c, true);
    st().setHidden(c, true);
    expect(st().past.length).toBe(before + 1);
    st().setHidden(c, false);
    const mid = st().past.length;
    st().setHidden(c, false);
    expect(st().past.length).toBe(mid);
  });

  it('undo shows the parts again, redo hides them again', () => {
    const { a, b } = three();
    st().hideSelected();
    st().undo();
    expect(st().hiddenIds).toEqual([]);
    expect(st().selectedIds).toEqual([]); // the selection is not undone
    st().redo();
    expect(st().hiddenIds).toEqual([a, b]);
  });

  it('a redo that re-hides a selected part deselects it and drops its grab', () => {
    const { a } = three();
    st().setHidden(a, true);
    st().undo();
    st().selectBoard(a);
    st().setTool('move');
    st().grabSnapPoint(corner(a));
    st().redo();
    expect(st().hiddenIds).toEqual([a]);
    expect(st().selectedIds).toEqual([]);
    expect(st().grabbed).toBeNull();
  });

  it('undoing a hide keeps held points; undoing an edit still clears them', () => {
    const { a, c } = three();
    st().setTapeAnchor(corner(a));
    st().setTapeHover(corner(a));
    st().setHidden(c, true);
    st().undo();
    expect(st().tapeAnchor).not.toBeNull();
    expect(st().tapeHover).not.toBeNull();
    st().updateBoard(c, { length: 30 });
    st().undo();
    expect(st().tapeAnchor).toBeNull();
  });

  it('undoing an edit restores the set recorded with it', () => {
    const { b, c } = three();
    st().setHidden(c, true);
    st().updateBoard(b, { length: 30 });
    st().showAll();
    st().undo(); // the show
    expect(st().hiddenIds).toEqual([c]);
    st().undo(); // the edit: hidden as it was when the edit was made
    expect(st().hiddenIds).toEqual([c]);
    st().undo(); // the hide
    expect(st().hiddenIds).toEqual([]);
  });

  it('is refused while a gesture is open: nothing changes and no entry is pushed', () => {
    const { a, b } = three();
    const before = st().past.length;
    st().beginGesture();
    st().hideSelected();
    st().hideUnselected();
    st().setHidden(a, true);
    st().endGesture();
    expect(st().hiddenIds).toEqual([]);
    expect(st().selectedIds).toEqual([a, b]);
    expect(st().past.length).toBe(before);
  });

  it('deleting a hidden part removes its id; an undo brings it back visible', () => {
    const { c } = three();
    st().setHidden(c, true);
    st().deleteBoards([c]);
    expect(st().hiddenIds).toEqual([]);
    st().undo();
    expect(worldParts(st().doc).some((x) => x.id === c)).toBe(true);
    expect(st().hiddenIds).toEqual([c]); // the entry recorded it hidden at deletion time
  });

  it('replaceDocument clears the set', () => {
    const { c } = three();
    st().setHidden(c, true);
    st().replaceDocument(createDocument('Other'));
    expect(st().hiddenIds).toEqual([]);
  });

  it('a new part and a copy are visible', () => {
    const { a, b } = three();
    st().setHidden(b, true);
    st().selectBoard(a);
    st().duplicateBoards([a]);
    st().addBoard();
    expect(st().hiddenIds).toEqual([b]);
  });

  it('a part deleted while visible comes back visible on undo', () => {
    const { a } = three();
    st().deleteBoards([a]);
    st().undo();
    expect(st().hiddenIds).toEqual([]);
  });

  it('an entry naming a part its document lacks does not leak that id into the set', () => {
    const { a } = three();
    st().updateBoard(a, { length: 30 });
    const entry = st().past.at(-1)!;
    useStore.setState({ past: [...st().past.slice(0, -1), { ...entry, hiddenIds: ['ghost'] }] });
    st().undo();
    expect(st().hiddenIds).toEqual([]);
  });
});

describe('copyInRow', () => {
  const st = () => useStore.getState();
  const part = (patch: Partial<Board>) => {
    st().addBoard();
    const id = worldParts(st().doc).at(-1)!.id;
    st().updateBoard(id, patch);
    return id;
  };

  it('places copy k at original + k·step·sign on the axis, per copy, never cumulative', () => {
    const a = part({ length: 24, width: 0.1, thickness: 0.75, position: [0, 0, 0] });
    st().copyInRow([a], 11, 2, 1, 0.1);
    const zs = worldParts(st().doc).map((b) => b.position[2]);
    // A cumulative sum of 0.1 ten times is 0.9999999999999999; k·0.1 is 1.
    expect(zs).toEqual([0, ...Array.from({ length: 10 }, (_, i) => 0 + (i + 1) * 0.1 * 1)]);
    expect(worldParts(st().doc).every((b) => b.position[0] === 0 && b.position[1] === 0)).toBe(true);
  });

  it('copies a group as a unit, keeping its exact relative layout', () => {
    const leg = part({ length: 28, width: 1.75, thickness: 1.75, posture: 'upright', position: [0, 0, 0] });
    const rail = part({ length: 16.5, width: 4, thickness: 0.75, posture: 'on-edge', position: [1.75, 22, 0.5] });
    st().copyInRow([leg, rail], 3, 2, -1, 20);
    const byName = (n: string) => worldParts(st().doc).filter((b) => b.name.startsWith(n));
    expect(worldParts(st().doc)).toHaveLength(6);
    const [l0, l1, l2] = worldParts(st().doc).filter((b) => b.posture === 'upright');
    const [r0, r1, r2] = worldParts(st().doc).filter((b) => b.posture === 'on-edge');
    for (const [l, r, k] of [[l0, r0, 0], [l1, r1, 1], [l2, r2, 2]] as const) {
      expect(l!.position).toEqual([0, 0, 0 - k * 20]);
      expect(r!.position).toEqual([1.75, 22, 0.5 - k * 20]);
    }
    expect(byName('Board').length).toBe(6);
    // Originals, then the copies k-major (fu 220): copy 1 of each part, then copy 2.
    expect(st().selectedIds).toEqual([leg, rail, l1!.id, r1!.id, l2!.id, r2!.id]);
    expect(new Set(worldParts(st().doc).map((b) => b.name)).size).toBe(6);
  });

  it('runs along -X', () => {
    const a = part({ length: 24, width: 3.5, thickness: 0.75, position: [10, 2, 3] });
    st().copyInRow([a], 3, 0, -1, 30);
    expect(worldParts(st().doc).map((b) => b.position)).toEqual([[10, 2, 3], [-20, 2, 3], [-50, 2, 3]]);
  });

  it('runs along Y, keeps turn, posture, material and cuts, and gives fresh ids', () => {
    const a = part({ length: 20, width: 6, thickness: 0.75, rotation: 180, material: 'walnut', position: [0, 5, 0] });
    st().addCut(a);
    st().copyInRow([a], 3, 1, 1, 10);
    const [o, c1, c2] = worldParts(st().doc);
    expect([o!.position[1], c1!.position[1], c2!.position[1]]).toEqual([5, 15, 25]);
    for (const c of [c1!, c2!]) {
      expect(c.rotation).toBe(180);
      expect(c.material).toBe('walnut');
      expect(c.cuts).toHaveLength(1);
      expect(c.cuts[0]!.id).not.toBe(o!.cuts[0]!.id);
      expect(c.id).not.toBe(o!.id);
    }
    expect(new Set(worldParts(st().doc).map((b) => b.name)).size).toBe(3);
  });

  it('is one undo entry and selects the originals then the copies', () => {
    const a = part({ position: [0, 0, 0] });
    const before = st().past.length;
    st().copyInRow([a], 4, 0, 1, 30);
    expect(st().past.length).toBe(before + 1);
    const ids = worldParts(st().doc).map((b) => b.id);
    expect(st().selectedIds).toEqual(ids);
    st().undo();
    expect(worldParts(st().doc).map((b) => b.id)).toEqual([a]);
  });

  it('refuses a bad count, a bad step or no parts, writing nothing', () => {
    const a = part({ position: [0, 0, 0] });
    const doc = st().doc;
    const past = st().past.length;
    st().copyInRow([a], 1, 0, 1, 5);
    st().copyInRow([a], 101, 0, 1, 5);
    st().copyInRow([a], 3, 0, 1, 0);
    st().copyInRow([a], 3, 0, 1, Number.NaN);
    st().copyInRow(['nope'], 3, 0, 1, 5);
    expect(st().doc).toBe(doc);
    expect(st().past.length).toBe(past);
  });

  it('never clears the tape anchor (invariant 24)', () => {
    const a = part({ position: [0, 0, 0] });
    st().setTapeAnchor(boardSnapPoints(worldParts(st().doc)[0]!)[0]!);
    st().copyInRow([a], 3, 0, 1, 30);
    expect(st().tapeAnchor).not.toBeNull();
  });
});

describe('linked parts', () => {
  const st = () => useStore.getState();
  const board = (id: string) => worldParts(st().doc).find((b) => b.id === id)!;
  const leg = (patch: Partial<Board> = {}) => {
    st().addBoard();
    const id = worldParts(st().doc).at(-1)!.id;
    st().updateBoard(id, { length: 28, width: 1.75, thickness: 1.75, posture: 'upright', ...patch });
    return id;
  };

  it('Link: the first selected part wins; position and turn stay each part\'s own; one undo entry', () => {
    const a = leg({ length: 30, position: [0, 0, 0] });
    const b = leg({ position: [10, 0, 0], rotation: 90 });
    st().addCut(a);
    const past = st().past.length;
    st().linkBoards([a, b]);
    expect(st().past.length).toBe(past + 1);
    expect(board(b).length).toBe(30);
    expect(board(b).cuts.map((c) => c.id)).toEqual(board(a).cuts.map((c) => c.id));
    expect(board(b).cuts[0]).not.toBe(board(a).cuts[0]);
    expect(board(b).position).toEqual([10, 0, 0]);
    expect(board(b).rotation).toBe(90);
    expect(board(a).shape).toBeDefined();
    expect(board(b).shape).toBe(board(a).shape);
  });

  it('Link brings a selected part\'s WHOLE link, unselected members included (Review Focus 1)', () => {
    const a = leg({ length: 30 });
    const b = leg();
    const c = leg();
    st().linkBoards([b, c]);
    st().linkBoards([a, b]);
    expect([a, b, c].map((id) => board(id).length)).toEqual([30, 30, 30]);
    expect(new Set([a, b, c].map((id) => board(id).shape)).size).toBe(1);
    expect(board(a).shape).toBeDefined();
  });

  it('a propagated posture change pivots each member about its OWN centre (Review Focus 2)', () => {
    const a = leg({ position: [0, 0, 0] });
    const b = leg({ position: [20, 0, 5], rotation: 90 });
    st().linkBoards([a, b]);
    const centre = (id: string) => { const x = board(id); const e = boardExtents(x); return [x.position[0] + e[0] / 2, x.position[2] + e[2] / 2]; };
    const before = [centre(a), centre(b)];
    st().updateBoard(a, { posture: 'flat' });
    expect(board(b).posture).toBe('flat');
    expect([centre(a), centre(b)]).toEqual(before);
  });

  // Added beyond the brief: the test above links two parts that already share a
  // posture, so it never sees linkBoards itself change one. This one does, so
  // linkBoards taking the source's values by plain spread (no pivot) goes red.
  it('Link pivots a member whose posture it changes about that member\'s OWN centre', () => {
    const a = leg({ position: [0, 0, 0], posture: 'flat' });
    const b = leg({ position: [20, 0, 5], rotation: 90 });
    const centre = (id: string) => { const x = board(id); const e = boardExtents(x); return [x.position[0] + e[0] / 2, x.position[2] + e[2] / 2]; };
    const before = centre(b);
    st().linkBoards([a, b]);
    expect(board(b).posture).toBe('flat');
    expect(centre(b)).toEqual(before);
  });

  it('propagates shared edits to every member — hidden too — as one undo entry; own fields do not', () => {
    const a = leg();
    const b = leg();
    const c = leg();
    st().linkBoards([a, b, c]);
    st().setHidden(c, true);
    const past = st().past.length;
    st().updateBoard(a, { length: 33, material: 'walnut' });
    expect(st().past.length).toBe(past + 1);
    expect([a, b, c].map((id) => board(id).length)).toEqual([33, 33, 33]);
    expect(board(c).material).toBe('walnut');
    // A shared field rides along so propagation actually fires: with own fields
    // alone the mates are never touched, and the full-patch mutation survives.
    st().updateBoard(a, { name: 'Only A', position: [99, 0, 0], rotation: 180, length: 34 });
    expect(board(b).length).toBe(34);
    expect(board(b).name).not.toBe('Only A');
    expect(board(b).position[0]).not.toBe(99);
    expect(board(b).rotation).not.toBe(180);
  });

  it('cut add / edit / remove reach every member with the same cut id', () => {
    const a = leg();
    const b = leg();
    st().linkBoards([a, b]);
    st().addCut(b);
    const id = board(b).cuts[0]!.id;
    expect(board(a).cuts.map((c) => c.id)).toEqual([id]);
    st().updateCut(a, id, { depth: 0.5 });
    expect(board(b).cuts[0]!.depth).toBe(0.5);
    st().removeCut(b, id);
    expect(board(a).cuts).toEqual([]);
  });

  it('a group edit reaches unselected members of the selected parts\' links', () => {
    const a = leg();
    const b = leg();
    const x = leg();
    const y = leg();
    st().linkBoards([a, b]);
    st().updateBoards([a, x], { thickness: 2 });
    expect(board(b).thickness).toBe(2);
    expect(board(y).thickness).toBe(1.75);
  });

  it('Unlink keeps values; unlinking or deleting one of two dissolves the other', () => {
    const a = leg({ length: 30 });
    const b = leg();
    st().linkBoards([a, b]);
    st().unlinkBoards([b]);
    expect('shape' in board(b)).toBe(false);
    expect('shape' in board(a)).toBe(false);
    expect(board(b).length).toBe(30);
    const c = leg();
    st().linkBoards([a, c]);
    st().deleteBoards([c]);
    expect('shape' in board(a)).toBe(false);
    expect(st().doc.shapes).toEqual([]);
  });

  it('Duplicate and Copy in a row copies join the link', () => {
    const a = leg();
    const b = leg();
    st().linkBoards([a, b]);
    st().duplicateBoards([a]);
    st().copyInRow([a], 3, 0, 1, 5);
    const label = board(a).shape;
    expect(label).toBeDefined();
    expect(worldParts(st().doc).filter((x) => x.shape === label)).toHaveLength(5);
  });

  // Added beyond the brief (Task 1 review): copyBoard must never introduce a
  // `shape` (or legacy `link`) key on a copy of an unlinked part.
  it('a Duplicate or Copy in a row copy of an UNLINKED part has no shape key', () => {
    const a = leg();
    st().duplicateBoards([a]);
    st().copyInRow([a], 2, 0, 1, 5);
    const copies = worldParts(st().doc).filter((x) => x.id !== a);
    expect(copies).toHaveLength(2);
    for (const copy of copies) expect('shape' in copy || 'link' in copy).toBe(false);
    for (const stored of st().doc.boards) expect('shape' in stored || 'link' in stored).toBe(false);
  });

  // Review fix: a copy of a linked part joins the link, so it must keep the
  // source's cut ids, or cut edits skip it. Since links are shapes, a copy
  // names the shape and the cuts live there once.
  it('copies of a linked part WITH CUTS keep its cut ids, so cut edits reach them and nothing needs repair', () => {
    const a = leg();
    const b = leg();
    st().linkBoards([a, b]);
    st().addCut(a);
    const id = board(a).cuts[0]!.id;
    st().duplicateBoards([a]);
    st().copyInRow([b], 3, 0, 1, 5);
    const label = board(a).shape;
    expect(label).toBeDefined();
    const members = () => worldParts(st().doc).filter((x) => x.shape === label);
    expect(members()).toHaveLength(5);
    for (const m of members()) expect(m.cuts.map((c) => c.id)).toEqual([id]);
    // Every member is one storage of the cut: one shape holding it, every stored part naming it.
    expect(st().doc.shapes.map((x) => [x.id, x.cuts.map((c) => c.id)])).toEqual([[label, [id]]]);
    expect(st().doc.boards.every((x) => 'shape' in x && x.shape === label)).toBe(true);
    st().updateCut(a, id, { depth: 0.5 });
    for (const m of members()) expect(m.cuts[0]!.depth).toBe(0.5);
    const copy = members().at(-1)!.id;
    st().removeCut(copy, id);
    for (const m of members()) expect(m.cuts).toEqual([]);
  });

  it('copies of an UNLINKED part with cuts still get fresh cut ids', () => {
    const a = leg();
    st().addCut(a);
    const id = board(a).cuts[0]!.id;
    st().duplicateBoards([a]);
    st().copyInRow([a], 2, 0, 1, 5);
    const copies = worldParts(st().doc).filter((x) => x.id !== a);
    expect(copies).toHaveLength(2);
    for (const c of copies) expect(c.cuts[0]!.id).not.toBe(id);
  });

  it('selectLinked selects every visible member', () => {
    const a = leg();
    const b = leg();
    const c = leg();
    st().linkBoards([a, b, c]);
    st().setHidden(c, true);
    st().selectLinked(a);
    expect(st().selectedIds).toEqual([a, b]);
  });

  it('undo after Link restores values AND the absent shapes (Review Focus 3)', () => {
    const a = leg({ length: 30 });
    const b = leg();
    st().linkBoards([a, b]);
    st().undo();
    expect(board(b).length).toBe(28);
    expect('shape' in board(b)).toBe(false);
    expect(st().doc.shapes).toEqual([]);
  });

  it('invariant 24: a tape anchor on another member\'s cut drops when a propagated cut edit moves it', () => {
    const a = leg();
    const b = leg();
    st().linkBoards([a, b]);
    st().addCut(a);
    const cutPt = cutSnapPoints(board(b))[0]!;
    st().setTapeAnchor(cutPt);
    st().updateCut(a, board(a).cuts[0]!.id, { offset: 3 });
    expect(st().tapeAnchor).toBeNull();
    const corner = boardSnapPoints(board(b)).find((p) => p.kind === 'corner')!;
    st().setTapeAnchor(corner);
    st().updateCut(a, board(a).cuts[0]!.id, { offset: 4 });
    expect(st().tapeAnchor).not.toBeNull();
  });

  // Added beyond the brief: the cut test above never reaches updateBoards' own
  // dropHeldIfGone loop over the mates. An upright leg's length is vertical, so
  // a TOP corner of the other member moves when a propagated Length lands.
  it('invariant 24: a tape anchor on another member\'s top corner drops when a propagated Length moves it', () => {
    const a = leg();
    const b = leg({ position: [10, 0, 0] });
    st().linkBoards([a, b]);
    const top = Math.max(...boardSnapPoints(board(b)).map((p) => p.at[1]));
    const corner = boardSnapPoints(board(b)).find((p) => p.kind === 'corner' && p.at[1] === top)!;
    st().setTapeAnchor(corner);
    st().updateBoard(a, { length: 40 });
    expect(board(b).length).toBe(40);
    expect(st().tapeAnchor).toBeNull();
  });
});

describe('duplicateBoards edges (fu 211)', () => {
  const st = () => useStore.getState();
  const two = () => {
    st().addBoard(); st().addBoard();
    return worldParts(st().doc).map((b) => b.id) as [string, string];
  };

  it('a repeated id is copied once', () => {
    const [a] = two();
    const before = worldParts(st().doc).length;
    st().duplicateBoards([a, a, a]);
    expect(worldParts(st().doc)).toHaveLength(before + 1);
    expect(st().selectedIds).toHaveLength(1);
  });

  it('drops a grab owned by an original: the selection moves to the copies', () => {
    const [a] = two();
    st().selectBoard(a);
    st().setTool('move');
    st().grabSnapPoint(boardSnapPoints(worldParts(st().doc).find((b) => b.id === a)!)[0]!);
    expect(st().grabbed).not.toBeNull();
    st().duplicateBoards([a]);
    expect(st().selectedIds).not.toContain(a);
    expect(st().grabbed).toBeNull();
  });
});

describe('copyInRow sign (fu 220)', () => {
  const st = () => useStore.getState();
  it.each([0, 2, -2, 0.5, Number.NaN])('refuses sign %s: no copies, no undo entry', (sign) => {
    st().addBoard();
    const a = worldParts(st().doc)[0]!.id;
    const doc = st().doc;
    const entries = st().past.length;
    st().copyInRow([a], 3, 0, sign as never, 5);
    expect(st().doc).toBe(doc);
    expect(st().past.length).toBe(entries);
  });
  it('still accepts -1', () => {
    st().addBoard();
    const a = worldParts(st().doc)[0]!;
    st().copyInRow([a.id], 2, 0, -1, 5);
    expect(worldParts(st().doc)[1]!.position[0]).toBe(a.position[0] - 5);
  });
});

describe('a run of eye toggles is one undo entry (fu 214)', () => {
  const st = () => useStore.getState();
  const ids = () => {
    st().addBoard(); st().addBoard(); st().addBoard();
    return worldParts(st().doc).map((b) => b.id) as [string, string, string];
  };

  it('consecutive hides and shows share one entry; one undo restores the set before the run', () => {
    const [a, b, c] = ids();
    const base = st().past.length;
    st().setHidden(a, true);
    st().setHidden(b, true);
    st().setHidden(c, true);
    st().setHidden(b, false);
    expect(st().hiddenIds).toEqual([a, c]);
    expect(st().past.length).toBe(base + 1);
    st().undo();
    expect(st().hiddenIds).toEqual([]);
    expect(st().past.length).toBe(base);
    st().redo();
    expect(st().hiddenIds).toEqual([a, c]);
  });

  it('an edit between two toggles ends the run', () => {
    const [a, b] = ids();
    st().setHidden(a, true);
    st().updateBoard(b, { length: 30 });
    st().setHidden(b, true);
    st().undo();
    expect(st().hiddenIds).toEqual([a]);
    st().undo(); // the edit
    st().undo(); // the first hide
    expect(st().hiddenIds).toEqual([]);
  });

  it('an undo and a redo each end the run', () => {
    const [a, b] = ids();
    st().setHidden(a, true);
    st().undo();
    st().setHidden(b, true);
    st().setHidden(a, true);
    st().undo();
    expect(st().hiddenIds).toEqual([]);
    st().redo();
    expect(st().hiddenIds).toEqual([b, a]);
    st().setHidden(b, false);
    st().undo();
    expect(st().hiddenIds).toEqual([b, a]); // the post-redo toggle is its own entry
  });

  it('an undo of a LATER entry ends the run: hide A, edit B, undo, hide B, undo leaves A hidden', () => {
    const [a, b] = ids();
    st().setHidden(a, true);
    st().updateBoard(b, { length: 30 });
    st().undo(); // the edit: the hide's entry is on top of `past` again
    st().setHidden(b, true);
    st().undo();
    expect(st().hiddenIds).toEqual([a]);
    st().undo();
    expect(st().hiddenIds).toEqual([]);
  });

  it('an undo of a Group ends the run too (the editRekeyed path)', () => {
    const [a, b, c] = ids();
    st().setHidden(a, true);
    st().toggleSelected(b);
    st().toggleSelected(c);
    st().groupSelected();
    st().undo(); // the group
    st().setHidden(b, true);
    st().undo();
    expect(st().hiddenIds).toEqual([a]);
  });

  it('a redo of a later entry ends the run: the toggle after it is its own entry', () => {
    const [a, b] = ids();
    st().setHidden(a, true);
    st().updateBoard(b, { length: 30 });
    st().undo();
    st().redo(); // the edit again; its entry is on top, the run entry beneath
    st().undo(); // back under the hide's entry
    st().redo();
    st().setHidden(b, true);
    st().undo();
    expect(st().hiddenIds).toEqual([a]);
  });

  it('a run that ends where it began leaves no entry', () => {
    const [a] = ids();
    const base = st().past.length;
    st().setHidden(a, true);
    st().setHidden(a, false);
    expect(st().past.length).toBe(base);
  });

  it('a toggle during a gesture is still refused and does not end or join the run', () => {
    const [a, b, c] = ids();
    st().setHidden(a, true);
    st().beginGesture();
    st().setHidden(b, true);
    st().endGesture();
    st().setHidden(c, true);
    expect(st().hiddenIds).toEqual([a, c]);
    st().undo();
    expect(st().hiddenIds).toEqual([]);
  });

  it('does not push real edits out of history: 59 toggles cost one entry', () => {
    const [a] = ids();
    st().updateBoard(a, { length: 30 });
    const base = st().past.length;
    for (let i = 0; i < 59; i += 1) st().setHidden(a, i % 2 === 0);
    expect(st().hiddenIds).toEqual([a]);
    expect(st().past.length).toBe(base + 1);
  });
});

describe('edit() with nothing changed (fu 231)', () => {
  const st = () => useStore.getState();

  it('an edit that returns the same document pushes no undo entry and clears no redo', () => {
    st().addBoard();
    const b = worldParts(st().doc)[0]!;
    st().updateBoard(b.id, { length: b.length + 1 });
    st().undo();
    expect(st().future).toHaveLength(1);
    const past = st().past.length;
    const doc = st().doc;
    st().updateBoard(b.id, { length: b.length }); // same value: mapWorld returns the document
    expect(st().doc).toBe(doc);
    expect(st().past).toHaveLength(past);
    expect(st().future).toHaveLength(1);
  });

  it('does not end a run of eye toggles (fu 214): the run still shares one entry afterwards', () => {
    st().addBoard();
    st().addBoard();
    const [a, c] = st().doc.boards.map((x) => x.id);
    const past = st().past.length;
    st().setHidden(a!, true);
    expect(st().past).toHaveLength(past + 1);
    const b = worldParts(st().doc)[0]!;
    st().updateBoard(b.id, { length: b.length }); // a no-op between the toggles
    st().setHidden(c!, true);
    expect(st().past).toHaveLength(past + 1);
    st().undo();
    expect(st().hiddenIds).toEqual([]);
  });
});

describe('angle-cut actions (spec §7)', () => {
  const setup = () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'leg', name: 'Leg', length: 28, width: 2, thickness: 2 })] });
  };
  const s = () => useStore.getState();
  const cuts = () => (s().doc.boards[0] as Board).angleCuts;
  it('adds, updates and removes, one undo entry each', () => {
    setup();
    s().addAngleCuts('leg', [taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 0.5 })]);
    const id = cuts()[0]!.id;
    s().updateAngleCut('leg', id, taperCut({ face: 'width', from: 'min', end: 'min', start: 20, amount: 0.5 }));
    expect(cuts()[0]!.points).toEqual([[0, 0.5], [20, 0]]);
    s().removeAngleCut('leg', id);
    expect(cuts()).toEqual([]);
    expect(s().past.length).toBe(3);
    s().undo(); s().undo(); s().undo();
    expect(cuts()).toEqual([]);
    expect(s().past.length).toBe(0);
  });
  it('an unchanged update pushes no undo entry (inv 4)', () => {
    setup();
    const t = taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 0.5 });
    s().addAngleCuts('leg', [t]);
    const before = s().past.length;
    s().updateAngleCut('leg', cuts()[0]!.id, t);
    expect(s().past.length).toBe(before);
  });
  it('is refused while exploded (inv 47)', () => {
    setup();
    s().setExplode(0.5);
    s().addAngleCuts('leg', [taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 0.5 })]);
    expect(cuts()).toEqual([]);
    s().setExplode(0);
    const t = taperCut({ face: 'width', from: 'min', end: 'min', start: 21, amount: 0.5 });
    s().addAngleCuts('leg', [t]);
    const id = cuts()[0]!.id;
    const before = s().past.length;
    s().setExplode(0.5);
    s().updateAngleCut('leg', id, taperCut({ face: 'width', from: 'min', end: 'min', start: 20, amount: 0.5 }));
    s().removeAngleCut('leg', id);
    expect(cuts()).toHaveLength(1);
    expect(cuts()[0]!.points).toEqual([[0, 0.5], [21, 0]]);
    expect(s().past.length).toBe(before);
  });
});

describe('hole-row actions (spec §7)', () => {
  const row = { face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 2, count: 3, pitch: 1.25, acrossFrom: 'min' as const, inset: 1.5 };
  const setup = () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 0.75 })] });
  };
  const s = () => useStore.getState();
  const rows = () => (s().doc.boards[0] as Board).holes;
  it('adds, updates and removes, one undo entry each', () => {
    setup();
    s().addHoleRows('side', [row]);
    const id = rows()[0]!.id;
    s().updateHoleRow('side', id, { ...row, station: 3 });
    expect(rows()[0]!.station).toBe(3);
    s().removeHoleRow('side', id);
    expect(rows()).toEqual([]);
    expect(s().past.length).toBe(3);
    s().undo(); s().undo(); s().undo();
    expect(rows()).toEqual([]);
    expect(s().past.length).toBe(0);
  });
  it('several rows in one call are one undo entry', () => {
    setup();
    s().addHoleRows('side', [row, { ...row, station: 9 }]);
    expect(rows()).toHaveLength(2);
    expect(s().past.length).toBe(1);
  });
  it('an unchanged update pushes no undo entry (inv 4)', () => {
    setup();
    s().addHoleRows('side', [row]);
    const before = s().past.length;
    s().updateHoleRow('side', rows()[0]!.id, row);
    expect(s().past.length).toBe(before);
  });
  it('is refused while exploded (inv 47)', () => {
    setup();
    s().setExplode(0.5);
    s().addHoleRows('side', [row]);
    expect(rows()).toEqual([]);
    s().setExplode(0);
    s().addHoleRows('side', [row]);
    const id = rows()[0]!.id;
    const before = s().past.length;
    s().setExplode(0.5);
    s().updateHoleRow('side', id, { ...row, station: 3 });
    s().removeHoleRow('side', id);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]!.station).toBe(2);
    expect(s().past.length).toBe(before);
  });
  describe('held points (inv 24)', () => {
    const part = () => createBoard({ id: 'side', length: 24, width: 5.5, thickness: 0.75 });
    // Top face centre: length -> X, thickness -> Y, width -> Z.
    const grabTop = () => {
      useStore.setState({ doc: { ...createDocument('T'), boards: [part()] }, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null });
      const top = boardSnapPoints(s().doc.boards[0] as Board).find((p) => p.at.every((v, i) => Math.abs(v - [12, 0.75, 2.75][i]!) < 1e-9))!;
      expect(top.kind).toBe('face-center');
      s().grabSnapPoint(top);
      expect(s().grabbed).not.toBeNull();
    };
    const hole = { ...row, diameter: 0.25, depth: 0.375, count: 1, pitch: 0, inset: 2.75 };
    it('a hole whose mouth swallows the grabbed point (centre elsewhere) drops the grab', () => {
      grabTop();
      s().addHoleRows('side', [{ ...hole, station: 12.05 }]);
      expect(s().grabbed).toBeNull();
    });
    it('a hole centred exactly on the grabbed point keeps it (same kind, owner, position)', () => {
      grabTop();
      s().addHoleRows('side', [{ ...hole, station: 12 }]);
      expect(s().grabbed).not.toBeNull();
    });
    it('removing the hole that took the lattice point away keeps a grab on the hole centre; update re-judges too', () => {
      grabTop();
      s().addHoleRows('side', [{ ...hole, station: 5 }]);
      expect(s().grabbed).not.toBeNull();
      s().updateHoleRow('side', (s().doc.boards[0] as Board).holes[0]!.id, { ...hole, station: 12.05 });
      expect(s().grabbed).toBeNull();
    });
  });
  it('a row added to a part inside an assembly is written to the definition', () => {
    useStore.getState().replaceDocument({
      ...createDocument('T'), boards: [],
      instances: [{ id: 'i', name: 'Case', definition: 'd', position: [0, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd', boards: [createBoard({ id: 'a', name: 'A', length: 30, width: 11.25, thickness: 0.75 })], instances: [], hardware: [] }],
    });
    s().addHoleRows('i/a', [row]);
    const stored = (s().doc.definitions[0]!.boards[0] as Board).holes;
    expect(stored).toHaveLength(1);
    expect(stored[0]!.station).toBe(2);
    expect(worldParts(s().doc).find((b) => b.id === 'i/a')!.holes).toHaveLength(1);
  });
});

describe('curve actions (spec §8)', () => {
  const { id: _, ...arch } = ARCH;
  const setup = () => {
    useStore.setState({ doc: { ...createDocument('T'), boards: [createBoard({ id: 'apron', name: 'Apron', length: 30, width: 5, thickness: 0.75 })] }, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0 });
  };
  const s = () => useStore.getState();
  const curves = () => (s().doc.boards[0] as Board).curves;
  it('adds, updates and removes, one undo entry each', () => {
    setup();
    s().addCurves('apron', [arch]);
    const id = curves()[0]!.id;
    s().updateCurve('apron', id, { ...arch, segments: [{ type: 'arc', to: [27, 0], side: 'left', rise: 1 }, arch.segments[1]!] });
    expect((curves()[0]!.segments[0] as { rise: number }).rise).toBe(1);
    s().removeCurve('apron', id);
    expect(curves()).toEqual([]);
    expect(s().past.length).toBe(3);
    s().undo(); s().undo(); s().undo();
    expect(curves()).toEqual([]);
    expect(s().past.length).toBe(0);
  });
  it('an unchanged update pushes no undo entry (inv 4)', () => {
    setup();
    s().addCurves('apron', [arch]);
    const before = s().past.length;
    s().updateCurve('apron', curves()[0]!.id, arch);
    expect(s().past.length).toBe(before);
  });
  it('is refused while exploded (inv 47)', () => {
    setup();
    s().setExplode(0.5);
    s().addCurves('apron', [arch]);
    expect(curves()).toEqual([]);
    s().setExplode(0);
    s().addCurves('apron', [arch]);
    const id = curves()[0]!.id;
    const before = s().past.length;
    s().setExplode(0.5);
    s().updateCurve('apron', id, { ...arch, start: [4, 0] });
    s().removeCurve('apron', id);
    expect(curves()).toHaveLength(1);
    expect(curves()[0]!.start).toEqual([3, 0]);
    expect(s().past.length).toBe(before);
  });
  it('adding an arch drops a grab on the edge midpoint it turns to air (inv 24)', () => {
    setup();
    const mid = boardSnapPoints(s().doc.boards[0] as Board).find((p) => p.at.every((v, i) => Math.abs(v - [15, 0, 0][i]!) < 1e-9))!;
    expect(mid).toBeDefined();
    s().grabSnapPoint(mid);
    expect(s().grabbed).not.toBeNull();
    s().addCurves('apron', [arch]);
    expect(s().grabbed).toBeNull();
  });
  it('four corners in one call are one undo entry', () => {
    setup();
    const c = { through: 'thickness' as const, uFrom: 'min' as const, vFrom: 'min' as const, start: [0, 0] as [number, number],
      segments: [{ type: 'line' as const, to: [1, 0] as [number, number] }, { type: 'arc' as const, to: [0, 1] as [number, number], side: 'left' as const, radius: 1 }, { type: 'line' as const, to: [0, 0] as [number, number] }] };
    s().addCurves('apron', [c, { ...c, uFrom: 'max' }, { ...c, vFrom: 'max' }, { ...c, uFrom: 'max', vFrom: 'max' }]);
    expect(curves()).toHaveLength(4);
    expect(s().past.length).toBe(1);
    s().undo();
    expect(curves()).toEqual([]);
  });
  it('a curve added to a part inside an assembly is written to the definition', () => {
    useStore.getState().replaceDocument({
      ...createDocument('T'), boards: [],
      instances: [{ id: 'i', name: 'Case', definition: 'd', position: [0, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd', boards: [createBoard({ id: 'a', name: 'A', length: 30, width: 5, thickness: 0.75 })], instances: [], hardware: [] }],
    });
    s().addCurves('i/a', [arch]);
    expect((s().doc.definitions[0]!.boards[0] as Board).curves).toHaveLength(1);
    expect(worldParts(s().doc).find((b) => b.id === 'i/a')!.curves).toHaveLength(1);
  });
});

describe('edit() prunes custom materials (custom materials spec §2.3)', () => {
  it('drops a material when its last part changes material, in the same undo entry', () => {
    const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
    const start = { ...createDocument(), boards: [createBoard({ id: 'a', name: 'A', material: 'm-s-ash1' })], materials: [ash] };
    useStore.getState().replaceDocument(start);
    useStore.getState().updateBoard('a', { material: 'oak' });
    expect(useStore.getState().doc.materials).toEqual([]);
    useStore.getState().undo();
    expect(useStore.getState().doc.materials).toEqual([ash]);
    expect((useStore.getState().doc.boards[0] as Board).material).toBe('m-s-ash1');
  });

  it('drops a material when its last user is a part inside an assembly and it changes material', () => {
    const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
    const start: SloydDocument = {
      ...createDocument(), boards: [], materials: [ash],
      instances: [{ id: 'i', name: 'Case', definition: 'd', position: [0, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd', boards: [createBoard({ id: 'a', name: 'A', material: 'm-s-ash1' })], instances: [], hardware: [] }],
    };
    useStore.getState().replaceDocument(start);
    useStore.getState().updateBoard('i/a', { name: 'Side' }); // an edit while the part still uses it keeps it
    expect(useStore.getState().doc.materials).toEqual([ash]);
    useStore.getState().updateBoard('i/a', { material: 'oak' });
    expect((useStore.getState().doc.definitions[0]!.boards[0] as Board).material).toBe('oak');
    expect(useStore.getState().doc.materials).toEqual([]);
    useStore.getState().undo();
    expect(useStore.getState().doc.materials).toEqual([ash]);
  });
});

describe('adopting and applying custom materials (custom materials spec §4)', () => {
  const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
  const reset = (over: Partial<SloydDocument> = {}) =>
    useStore.getState().replaceDocument({ ...createDocument(), boards: [createBoard({ id: 'a', name: 'A' }), createBoard({ id: 'b', name: 'B', position: [20, 0, 0] })], ...over });

  it('a library material adopted with a part change is ONE undo entry', () => {
    reset();
    const before = useStore.getState().past.length;
    useStore.getState().updateBoards(['a'], { material: 'm-s-ash1' }, [ash]);
    const s = useStore.getState();
    expect(s.past.length).toBe(before + 1);
    expect(s.doc.materials).toEqual([ash]);
    expect((s.doc.boards[0] as Board).material).toBe('m-s-ash1');
    s.undo();
    expect(useStore.getState().doc.materials).toEqual([]);
    expect((useStore.getState().doc.boards[0] as Board).material).toBe('pine');
  });

  it('applyMaterials with an assignment (New material…) is ONE entry; undo drops the copy and the assignment', () => {
    reset();
    const before = useStore.getState().past.length;
    useStore.getState().applyMaterials([ash], { ids: ['a', 'b'], material: 'm-s-ash1' });
    expect(useStore.getState().past.length).toBe(before + 1);
    expect(useStore.getState().doc.boards.map((b) => (b as Board).material)).toEqual(['m-s-ash1', 'm-s-ash1']);
    useStore.getState().undo();
    expect(useStore.getState().doc.materials).toEqual([]);
  });

  it('applyMaterials edits a project copy; an unused upsert is pruned away; re-applying the same adds no entry', () => {
    reset({ boards: [createBoard({ id: 'a', name: 'A', material: 'm-s-ash1' })], materials: [ash] });
    const brown = { ...ash, color: '#553311' };
    const unused = { ...ash, id: 'm-s-zzzz', label: 'Zed' };
    useStore.getState().applyMaterials([brown, unused]);
    expect(useStore.getState().doc.materials).toEqual([brown]);
    const n = useStore.getState().past.length;
    useStore.getState().applyMaterials([brown]);
    expect(useStore.getState().past.length).toBe(n);
    useStore.getState().applyMaterials([unused]);
    expect(useStore.getState().past.length).toBe(n);
  });

  it('applyMaterials keeps the project upserts when its assignment edits nothing (no such parts)', () => {
    reset({ boards: [createBoard({ id: 'a', name: 'A', material: 'm-s-ash1' })], materials: [ash] });
    const brown = { ...ash, color: '#553311' };
    const before = useStore.getState().past.length;
    useStore.getState().applyMaterials([brown], { ids: ['gone'], material: 'm-s-ash1' });
    expect(useStore.getState().doc.materials).toEqual([brown]);
    expect(useStore.getState().past.length).toBe(before + 1);
  });

  it('a shaped (linked) part takes the material on its Shape, and the copy is kept', () => {
    reset();
    useStore.getState().linkBoards(['a', 'b']);
    const shapedId = useStore.getState().doc.boards[0]!.id;
    useStore.getState().updateBoards([shapedId], { material: 'm-s-ash1' }, [ash]);
    const d = useStore.getState().doc;
    expect(d.shapes[0]!.material).toBe('m-s-ash1');
    expect(d.materials).toEqual([ash]);
  });

  it('refuses while exploded, writing nothing', () => {
    reset();
    useStore.getState().setExplode(0.5);
    const doc = useStore.getState().doc;
    useStore.getState().applyMaterials([ash], { ids: ['a'], material: 'm-s-ash1' });
    useStore.getState().updateBoards(['a'], { material: 'm-s-ash1' }, [ash]);
    expect(useStore.getState().doc).toBe(doc);
    useStore.getState().setExplode(0);
  });
});

describe('duplicating a holed part (holes spec §5.2)', () => {
  it('gives the copy fresh row ids and its own rows', () => {
    const row = { id: 'h1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 2, count: 3, pitch: 1.25, acrossFrom: 'min' as const, inset: 1.5 };
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'side', name: 'Side', holes: [row] })] });
    useStore.getState().duplicateBoards(['side']);
    const [a, b] = useStore.getState().doc.boards as Board[];
    expect(b!.holes).toHaveLength(1);
    expect(b!.holes[0]!.id).not.toBe(a!.holes[0]!.id);
    const { id: _a, ...ra } = a!.holes[0]!;
    const { id: _b, ...rb } = b!.holes[0]!;
    expect(rb).toEqual(ra);
  });
});

describe('duplicating a curved part (curves spec §6.2)', () => {
  it('gives the copy fresh curve ids and its own curves', () => {
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'apron', name: 'Apron', length: 30, width: 5, thickness: 0.75, curves: [ARCH] })] });
    useStore.getState().duplicateBoards(['apron']);
    const [a, b] = useStore.getState().doc.boards as Board[];
    expect(b!.curves).toHaveLength(1);
    expect(b!.curves[0]!.id).not.toBe(a!.curves[0]!.id);
    expect(sameCurve(a!.curves[0]!, b!.curves[0]!)).toBe(true);
    expect(b!.curves[0]!.segments).not.toBe(a!.curves[0]!.segments);
  });
});

// Fu 98: the saw kerf is a project setting the sheet packer reads; it had no control.
describe('setKerf (fu 98)', () => {
  beforeEach(() => { useStore.getState().replaceDocument(createDocument('Kerf')); });
  it('writes the kerf as one undoable edit', () => {
    useStore.getState().setKerf(0.25);
    expect(useStore.getState().doc.stock.kerf).toBe(0.25);
    useStore.getState().undo();
    expect(useStore.getState().doc.stock.kerf).toBe(0.125);
  });
  it('pushes no entry for the kerf it already has', () => {
    const past = useStore.getState().past.length;
    useStore.getState().setKerf(0.125);
    expect(useStore.getState().past.length).toBe(past);
  });
  // The loader DEFAULTS a kerf outside [0, 1) (Versioning: 4→5), so storing one would be silently replaced on the next
  // open. Refused, never clamped.
  it.each([-0.01, 1, 2, Number.NaN, Number.POSITIVE_INFINITY])('refuses %f, which the loader would not keep', (k) => {
    useStore.getState().setKerf(k);
    expect(useStore.getState().doc.stock.kerf).toBe(0.125);
    expect(useStore.getState().canUndo()).toBe(false);
  });
});

describe('profile actions (profile runs a1)', () => {
  const ro = profileFromFields({ through: 'length', uFrom: 'max', vFrom: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'v' });
  const setup = (doc: SloydDocument = { ...createDocument('T'), boards: [createBoard({ id: 'top', name: 'Top', length: 36, width: 20, thickness: 0.75 })] }) => {
    useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0 });
  };
  const s = () => useStore.getState();
  const profiles = (i = 0) => (s().doc.boards[i] as Board).profiles;
  it('adds with a fresh id, updates and removes, one undo entry each', () => {
    setup();
    s().addProfiles('top', [ro]);
    const id = profiles()[0]!.id;
    expect(profiles()[0]).toEqual({ ...ro, id });
    s().updateProfile('top', id, { ...ro, size: 0.375 });
    expect(profiles()[0]!.size).toBe(0.375);
    s().removeProfile('top', id);
    expect(profiles()).toEqual([]);
    expect(s().past.length).toBe(3);
  });
  it('an unchanged update pushes no undo entry (inv 4)', () => {
    setup();
    s().addProfiles('top', [ro]);
    const before = s().past.length;
    s().updateProfile('top', profiles()[0]!.id, ro);
    expect(s().past.length).toBe(before);
  });
  it('is refused while exploded (inv 47)', () => {
    setup();
    s().setExplode(0.5);
    s().addProfiles('top', [ro]);
    expect(profiles()).toEqual([]);
  });
  it('a duplicate gets fresh profile ids and shares no run object', () => {
    setup();
    s().addProfiles('top', [ro]);
    s().selectBoard('top');
    s().duplicateBoards(['top']);
    const [a, b] = [profiles(0)[0]!, profiles(1)[0]!];
    expect(b.id).not.toBe(a.id);
    expect(b.run).not.toBe(a.run);
    expect({ ...b, id: a.id }).toEqual(a);
  });
  it('an edit through one user of a shape reaches every user (shared, inv 45)', () => {
    const shape: Shape = { id: 's1', length: 36, width: 20, thickness: 0.75, material: 'pine', grain: 'length', posture: 'flat', cuts: [], angleCuts: [], holes: [], curves: [], profiles: [{ ...ro, id: 'p1' }], bands: [], cornerRule: 'long', hardware: [] };
    setup({ ...createDocument('T'), shapes: [shape], boards: [
      { id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' }, { id: 'b', name: 'B', position: [0, 0, 30], rotation: 0, shape: 's1' }] });
    s().updateProfile('a', 'p1', { ...ro, size: 0.375 });
    expect(s().doc.shapes[0]!.profiles[0]!.size).toBe(0.375);
    expect(worldParts(s().doc).find((p) => p.id === 'b')!.profiles[0]!.size).toBe(0.375);
  });
});

describe('band actions (edge banding 1)', () => {
  const W0: ProfileSide = { across: 'width', from: 'min' };
  const L1: ProfileSide = { across: 'length', from: 'max' };
  const shelf = (id: string, z = 0) => createBoard({ id, name: id, length: 30, width: 11, thickness: 0.75, material: 'plywood', position: [0, 0, z] });
  const setup = (doc: SloydDocument = { ...createDocument('T'), boards: [shelf('a'), shelf('b', 20)] }) => {
    useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0 });
  };
  const s = () => useStore.getState();
  const bands = (i: number) => (s().doc.boards[i] as Board).bands;
  it('sets sides on every named part in one undo entry, keeping each part\'s other bands', () => {
    setup();
    s().setBands(['a'], [L1], 'band-iron-on');
    s().setBands(['a', 'b'], [W0], 'band-iron-on');
    expect(bands(0)).toEqual([{ side: W0, type: 'band-iron-on' }, { side: L1, type: 'band-iron-on' }]);
    expect(bands(1)).toEqual([{ side: W0, type: 'band-iron-on' }]);
    expect(s().past.length).toBe(2);
    s().setBands(['a', 'b'], [W0, L1], null);
    expect(bands(0)).toEqual([]);
    expect(bands(1)).toEqual([]);
  });
  it('a no-op pushes no undo entry (inv 4); refused while exploded (inv 47)', () => {
    setup();
    s().setBands(['a'], [W0], null);
    expect(s().past.length).toBe(0);
    s().setExplode(0.5);
    s().setBands(['a'], [W0], 'band-iron-on');
    expect(bands(0)).toEqual([]);
  });
  it('the corner rule goes through updateBoards', () => {
    setup();
    s().updateBoards(['a', 'b'], { cornerRule: 'mitre' });
    expect((s().doc.boards[1] as Board).cornerRule).toBe('mitre');
  });
  it('an edit through one user of a shape reaches every user (shared, inv 45)', () => {
    const shape: Shape = { id: 's1', length: 30, width: 11, thickness: 0.75, material: 'plywood', grain: 'length', posture: 'flat', cuts: [], angleCuts: [],
      holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] };
    setup({ ...createDocument('T'), shapes: [shape], boards: [
      { id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' }, { id: 'b', name: 'B', position: [0, 0, 30], rotation: 0, shape: 's1' }] } as SloydDocument);
    s().setBands(['a'], [W0], 'band-iron-on');
    expect(s().doc.shapes[0]!.bands).toEqual([{ side: W0, type: 'band-iron-on' }]);
    expect(worldParts(s().doc).find((p) => p.id === 'b')!.bands).toEqual([{ side: W0, type: 'band-iron-on' }]);
  });
  it('a duplicate copies bands and shares no side object', () => {
    setup();
    s().setBands(['a'], [W0], 'band-iron-on');
    s().duplicateBoards(['a']);
    const copy = s().doc.boards[2] as Board;
    expect(copy.bands).toEqual(bands(0));
    expect(copy.bands[0]!.side).not.toBe(bands(0)[0]!.side);
  });
  it('applyMaterials writes band types in the same single edit; unchanged band types push nothing', () => {
    setup();
    const maple = newBandType('solid', [BUILT_IN_BAND]);
    s().applyMaterials([], undefined, [BUILT_IN_BAND, maple]);
    expect(s().doc.bandTypes).toEqual([BUILT_IN_BAND, maple]);
    expect(s().past.length).toBe(1);
    s().applyMaterials([], undefined, [BUILT_IN_BAND, { ...maple }]);
    expect(s().past.length).toBe(1);
  });
});

describe('a lean through the store\'s world edit (splayed legs spec §3.4)', () => {
  const LEAN = { x: 0.1, z: 0.25, face: 'thickness' as const };
  const leg = () => createBoard({ name: 'Leg', length: 28, width: 1.75, thickness: 1.25, posture: 'upright', lean: LEAN });
  const linked = (): SloydDocument => {
    const { id: _id, name: _name, position: _p, rotation: _r, ...shared } = leg();
    return {
      ...createDocument('Lean'),
      shapes: [{ id: 's1', ...shared } as Shape],
      boards: [
        { id: 'a', name: 'Front left', position: [0, 0, 0], rotation: 0, shape: 's1' },
        { id: 'b', name: 'Front right', position: [10, 0, 0], rotation: 0, shape: 's1', mirrored: true },
        { id: 'c', name: 'Back left', position: [0, 0, 10], rotation: 180, shape: 's1' },
      ],
    };
  };
  const s = () => useStore.getState();
  const shape = () => s().doc.shapes.find((x) => x.id === 's1')!;
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

  it('lean edit lowers exactly through a mirror: from the mirrored user, the Shape gets the lowered slopes, x bit for bit', () => {
    s().replaceDocument(linked());
    const w = occ('b').lean!;
    expect(w).toEqual({ ...LEAN, x: -LEAN.x });                                  // the world part shows it flipped
    expect(() => s().updateBoard('b', { lean: { ...w, z: w.z + 0.05 } })).not.toThrow();
    const stored = shape().lean!;
    expect(Object.is(stored.x, LEAN.x)).toBe(true);
    expect(stored.z).toBe(LEAN.z + 0.05);
    expect(stored.face).toBe(LEAN.face);
    expect(stored.x !== 0 && stored.z !== 0).toBe(true);                          // still seam-free (no slope became 0)
    // One Shape write reaches every user: the unmirrored ones as stored, the mirrored one flipped.
    expect(occ('a').lean).toEqual(stored);
    expect(occ('c').lean).toEqual(stored);
    expect(occ('b').lean).toEqual({ ...stored, x: -stored.x });
  });

  it('lean edit from an unmirrored user reaches the mirrored mate flipped, without throwing', () => {
    s().replaceDocument(linked());
    expect(() => s().updateBoard('c', { lean: { ...LEAN, x: 0.2 } })).not.toThrow();
    expect(shape().lean).toEqual({ ...LEAN, x: 0.2 });
    expect(occ('b').lean).toEqual({ ...LEAN, x: -0.2 });
  });

  // fu 505: `tenons` is excluded from the shape-mate patch as `lean` is (inv 45). A FLAT rail, so the mirror runs along
  // length and flips each tenon's end (an upright leg's mirror runs along width and flips nothing: the test could not fail).
  it('updateBoard with a tenons patch on a mirrored link does not throw; each user reads the stored list in its own hand', () => {
    const { id: _id, name: _name, position: _p, rotation: _r, ...shared } = createBoard({ name: 'Rail', length: 20, width: 1.5, thickness: 1.5 });
    s().replaceDocument({
      ...createDocument('Tenons'),
      shapes: [{ id: 's1', ...shared } as Shape],
      boards: [
        { id: 'a', name: 'Rail L', position: [0, 0, 0], rotation: 0, shape: 's1' },
        { id: 'b', name: 'Rail R', position: [30, 0, 0], rotation: 0, shape: 's1', mirrored: true },
      ],
    });
    expect(mirrorDim(occ('b'))).toBe('length');
    const T = [{ id: 't1', end: 'min' as const, diameter: 0.75, length: 1 }];
    expect(() => s().updateBoard('b', { tenons: T })).not.toThrow();
    expect(occ('b').tenons).toEqual(T);
    expect(shape().tenons).toEqual([{ ...T[0]!, end: 'max' }]);
    expect(occ('a').tenons).toEqual(shape().tenons);
    expect(() => s().updateBoard('a', { tenons: [{ ...T[0]!, diameter: 0.5 }] })).not.toThrow();
    expect(shape().tenons).toEqual([{ ...T[0]!, diameter: 0.5 }]);
    expect(occ('b').tenons).toEqual([{ ...T[0]!, diameter: 0.5, end: 'max' }]);
  });

  it('untouched lean is the same object: a rename on the mirrored user writes nothing to the Shape', () => {
    s().replaceDocument(linked());
    const before = shape();
    s().updateBoard('b', { name: 'Right' });
    expect(occ('b').name).toBe('Right');
    expect(shape()).toBe(before);
    expect(shape().lean).toBe(before.lean);
  });

  it('clearing the lean on a shaped mirrored user removes it from the Shape and every user; the export has no `lean` key', () => {
    s().replaceDocument(linked());
    s().updateBoard('b', { lean: undefined });
    expect('lean' in shape()).toBe(false);
    for (const b of s().doc.boards) expect('lean' in b, b.id).toBe(false);
    for (const b of worldParts(s().doc)) expect('lean' in b, b.id).toBe(false);
    expect(JSON.stringify(s().doc)).not.toContain('"lean"');
  });

  // Inv 24: a lean edit moves the leaning part's snap points (Task 4: they compose the lean), so `judgeHeld`'s
  // point-precise survival test drops a tape anchor on its foot corner; one on a part the edit did not move is kept.
  it('lean edit re-judges held points: a tapeAnchor on the leaning part\'s foot corner is dropped', () => {
    s().replaceDocument({
      ...createDocument('Lean'),
      boards: [{ ...leg(), id: 'L', position: [0, 0, 0] }, createBoard({ id: 'o', name: 'Other', position: [10, 0, 0] })],
    });
    const foot = (id: string) => boardSnapPoints(occ(id)).find((p) => p.kind === 'corner')!;
    s().setTapeAnchor(foot('L'));
    s().updateBoard('L', { lean: { ...LEAN, z: LEAN.z + 0.05 } });
    expect(occ('L').position).toEqual([0, 0, 0]);                // the edit moved no pre-lean position
    expect(s().tapeAnchor).toBeNull();
    // A point on the part the edit did not touch survives the same edit.
    const kept = foot('o');
    s().setTapeAnchor(kept);
    s().updateBoard('L', { lean: LEAN });
    expect(s().tapeAnchor).toEqual(kept);
  });

  for (const mirrored of [false, true]) {
    it(`Ungroup keeps a leaning part's world pose (assembly turned 90${mirrored ? ', mirrored' : ''})`, () => {
      const part = { ...leg(), id: 'leg', position: [0.4, 0, -1.1] as [number, number, number], rotation: 90 as const };
      s().replaceDocument({
        ...createDocument('Lean'),
        definitions: [{ id: 'd', boards: [part], instances: [], hardware: [] }],
        instances: [{ id: 'i1', name: 'Stool', definition: 'd', position: [5.1, 0, 2.3], rotation: 90, ...(mirrored ? { mirrored: true } : {}) }],
      });
      const mapped = (b: Board) => {
        const m = leanMap(b)!;
        const e = boardExtents(b);
        return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => m.apply([0, 1, 2].map((i) => b.position[i]! + ((k >> i) & 1) * e[i]!) as [number, number, number]));
      };
      const before = mapped(occ('i1/leg'));
      s().selectBoard('i1');
      s().ungroupSelected();
      const id = s().selectedIds[0]!;
      expect(id).not.toContain('/');
      const after = mapped(occ(id));
      before.forEach((p, k) => p.forEach((v, i) => expect(Math.abs(after[k]![i]! - v)).toBeLessThan(1e-12)));
    });
  }
});

describe('setLean, the lean refusals, resize keeps the pivot, drags round the delta (splayed legs spec §3.2, §4, §6.2)', () => {
  const s = () => useStore.getState();
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
  const T8 = slopeOf(8);
  const T12 = slopeOf(12);
  const leg = (over: Partial<Board> = {}) =>
    createBoard({ id: 'L', name: 'Leg', length: 16, width: 1.5, thickness: 1.25, posture: 'upright', position: [0.123, 0, 0.456], ...over });
  const load = (...boards: Board[]) => s().replaceDocument({ ...createDocument('Lean'), boards });
  const HOLE = { id: 'h1', face: 'thickness' as const, from: 'min' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 6, count: 1, pitch: 0, acrossFrom: 'max' as const, inset: 0.5 };
  const holeRow = () => { const { id: _id, ...r } = HOLE; return r; };

  it('setLean writes slopes: rake 8, splay 12 on a turn-0 part stores z = tan 8°, x = tan 12° exactly', () => {
    load(leg());
    expect(s().setLean(['L'], { rake: 8, splay: 12 })).toBeNull();
    const l = occ('L').lean!;
    expect(l.z).toBe(T8);
    expect(l.x).toBe(T12);
    expect(s().past.length).toBe(1);
  });

  it('keepSign: a magnitude keeps each part\'s own world sign (a part at 0 takes +), one undo entry', () => {
    load(leg({ id: 'A', name: 'A' }), leg({ id: 'B', name: 'B', position: [5, 0, 0] }), leg({ id: 'C', name: 'C', position: [9, 0, 0] }));
    s().setLean(['A'], { splay: -12 });
    s().setLean(['B'], { splay: 12 });
    const before = s().past.length;
    expect(s().setLean(['A', 'B', 'C'], { splay: 10 }, { keepSign: true })).toBeNull();
    expect(s().past.length).toBe(before + 1);
    expect(worldSlopes(occ('A'))[0]).toBe(-slopeOf(10));
    expect(worldSlopes(occ('B'))[0]).toBe(slopeOf(10));
    expect(worldSlopes(occ('C'))[0]).toBe(slopeOf(10));
  });

  it('a direction (splaySign) keeps each part\'s own magnitude exactly, one undo entry', () => {
    load(leg({ id: 'A', name: 'A' }), leg({ id: 'B', name: 'B', position: [5, 0, 0] }));
    s().setLean(['A'], { splay: -12, rake: 4 });
    s().setLean(['B'], { splay: 7 });
    const before = s().past.length;
    s().setLean(['A', 'B'], { splaySign: 1 });
    expect(s().past.length).toBe(before + 1);
    expect(worldSlopes(occ('A'))[0]).toBe(slopeOf(12));
    expect(worldSlopes(occ('B'))[0]).toBe(slopeOf(7));
    expect(worldSlopes(occ('A'))[1]).toBe(worldSlopes(occ('A'))[1]); // rake untouched
    expect(Math.abs(worldSlopes(occ('A'))[1] - slopeOf(4))).toBeLessThan(1e-12);
    s().setLean(['A', 'B'], { splaySign: -1 });
    expect(worldSlopes(occ('A'))[0]).toBe(-slopeOf(12));
    expect(worldSlopes(occ('B'))[0]).toBe(-slopeOf(7));
  });

  it('keepSign across a mirror: the first user decides and the mirrored mate follows with its opposite sign', () => {
    const { id: _i, name: _n, position: _p, rotation: _r, ...shared } = leg({ lean: { x: slopeOf(12), z: 0, face: 'width' } });
    s().replaceDocument({
      ...createDocument('Lean'),
      shapes: [{ id: 's1', ...shared } as never],
      boards: [
        { id: 'a', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' },
        { id: 'b', name: 'Right', position: [10, 0, 0], rotation: 0, shape: 's1', mirrored: true },
      ],
    });
    const before = s().past.length;
    s().setLean(['a', 'b'], { splay: 10 }, { keepSign: true });
    expect(s().past.length).toBe(before + 1);
    expect(worldSlopes(occ('a'))[0]).toBe(slopeOf(10));
    expect(worldSlopes(occ('b'))[0]).toBe(-slopeOf(10));
  });

  it('typing splay keeps rake bit for bit (and the reverse), one undo entry each', () => {
    load(leg());
    s().setLean(['L'], { rake: 8, splay: 12 });
    const z = occ('L').lean!.z;
    s().setLean(['L'], { splay: 5 });
    expect(occ('L').lean!.z).toBe(z);
    expect(occ('L').lean!.x).toBe(slopeOf(5));
    s().setLean(['L'], { rake: 3 });
    expect(occ('L').lean!.x).toBe(slopeOf(5));
    expect(s().past.length).toBe(3);
  });

  it('world terms on a turned part: rake 8 on rotation 90 gives a world z slope of tan 8°; splay then keeps it bit for bit', () => {
    load(leg({ rotation: 90 }));
    s().setLean(['L'], { rake: 8 });
    const [wx, wz] = worldSlopes(occ('L'));
    expect(Math.abs(wz - T8)).toBeLessThan(1e-12);
    expect(wx).toBe(0);
    s().setLean(['L'], { splay: 12 });
    expect(worldSlopes(occ('L'))[1]).toBe(wz);
    expect(Math.abs(worldSlopes(occ('L'))[0] - T12)).toBeLessThan(1e-12);
  });

  it('a zero slope the inverse turn makes negative is stored as +0 (rotation 270, splay typed 0)', () => {
    load(leg({ rotation: 270 }));
    s().setLean(['L'], { rake: 8, splay: 0 });                // world x is +0, so the turn back gives z = −0
    const l = (s().doc.boards[0] as Board).lean!;
    expect(l.x).toBe(T8);
    expect(Object.is(l.z, 0)).toBe(true);
  });

  it('the face is chosen only when the part had no lean, and kept otherwise', () => {
    load(leg());
    s().setLean(['L'], { rake: 8, splay: 12 });
    expect(occ('L').lean!.face).toBe('width');                 // sightline nearer X: width needs the smaller twist
    load(leg({ lean: { x: T12, z: T8, face: 'thickness' } }));
    s().setLean(['L'], { rake: 9 });                             // chooseFace would say width here
    expect(occ('L').lean!.face).toBe('thickness');
  });

  it('the stored lean is seam-free: splay 0 on a width-facing lean stores face thickness', () => {
    load(leg({ lean: { x: T12, z: T8, face: 'width' } }));
    s().setLean(['L'], { splay: 0 });
    expect(occ('L').lean).toEqual({ x: 0, z: T8, face: 'thickness' });
  });

  it('a lean set to zero, or cleared, is no lean: the key is removed; clearing an unleaned part pushes nothing', () => {
    load(leg({ lean: { x: 0, z: T8, face: 'thickness' } }));
    s().setLean(['L'], { rake: 0 });
    expect('lean' in s().doc.boards[0]!).toBe(false);
    s().setLean(['L'], { rake: 8 });
    expect(s().setLean(['L'], null)).toBeNull();
    expect('lean' in s().doc.boards[0]!).toBe(false);
    const n = s().past.length;
    expect(s().setLean(['L'], null)).toBeNull();
    expect(s().past.length).toBe(n);
  });

  it('the same lean again pushes no undo entry', () => {
    load(leg());
    s().setLean(['L'], { rake: 8, splay: 12 });
    const n = s().past.length;
    s().setLean(['L'], { rake: 8 });
    expect(s().past.length).toBe(n);
  });

  it('Clear lean is never refused: a loaded holed, leaning part can be cleared', () => {
    load(leg({ lean: { x: T12, z: T8, face: 'width' }, holes: [HOLE] }));
    expect(s().setLean(['L'], null)).toBeNull();
    expect('lean' in s().doc.boards[0]!).toBe(false);
  });

  const refuses = (text: string, run: () => string | null | void) => {
    const doc = s().doc;
    const n = s().past.length;
    expect(run()).toBe(text);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
  };

  it('refuses a lean on a non-upright part', () => {
    load(leg({ posture: 'flat' }));
    refuses('Only an upright part can lean.', () => s().setLean(['L'], { rake: 8 }));
  });

  // Angled holes §7: both splayed-legs refusals are lifted; only the seam re-choice on a holed part is refused.
  it('a holed part can take a lean (a first lean chooses its face freely)', () => {
    load(leg({ holes: [HOLE] }));
    expect(s().setLean(['L'], { rake: 8 })).toBeNull();
    expect(occ('L').lean).toEqual({ x: 0, z: T8, face: 'thickness', square: true }); // square-set legs §3.2: the default
    expect(occ('L').holes).toEqual([HOLE]);
    expect(s().setLean(['L'], { splay: 12 })).toBeNull();     // both non-zero: the face is kept
    expect(occ('L').lean!.face).toBe('thickness');
  });

  it('the seam re-choice on a holed part is refused with the copy; the same edit without holes is not', () => {
    load(leg({ holes: [HOLE], lean: { x: T12, z: T8, face: 'width' } }));
    const text = 'This lean would turn the part a quarter turn about its length, and its holes with it — keep both angles above 0, or remove the holes first.';
    refuses(text, () => s().setLean(['L'], { splay: 0 }));   // x → 0 on face width: seamFree flips to thickness
    expect(LEAN_TURNS_HOLES).toBe(text);
    expect(s().setLean(['L'], { rake: 0 })).toBeNull();       // z → 0 on face width keeps width: allowed
    expect(occ('L').lean).toEqual({ x: T12, z: 0, face: 'width' });
    expect(s().setLean(['L'], null)).toBeNull();               // Clear is never refused
    load(leg({ lean: { x: T12, z: T8, face: 'width' } }));
    expect(s().setLean(['L'], { splay: 0 })).toBeNull();
    expect(occ('L').lean!.face).toBe('thickness');
  });

  it('refuses a lean past the bound (rake 40 with splay 40), and a single slope past 45°', () => {
    load(leg());
    refuses("The lean can't pass 45° in all — reduce the rake or splay.", () => s().setLean(['L'], { rake: 40, splay: 40 }));
    refuses("The lean can't pass 45° in all — reduce the rake or splay.", () => s().setLean(['L'], { rake: 46 }));
    expect(s().setLean(['L'], { rake: 40 })).toBeNull();
  });

  it('refuses a posture change on a leaning part, in the store and in the ONE decider the Posture field reads', () => {
    load(leg({ lean: { x: T12, z: T8, face: 'width' } }));
    refuses('Clear the lean first — only an upright part can lean.', () => s().updateBoard('L', { posture: 'flat' }));
    refuses('Clear the lean first — only an upright part can lean.', () => s().updateBoards(['L'], { posture: 'on-edge' }));
    expect(postureRefusal(s().doc, ['L'], 'flat')).toBe('Clear the lean first — only an upright part can lean.');
    expect(postureRefusal(s().doc, ['L'], 'upright')).toBeNull();
    expect(s().updateBoard('L', { length: 18 })).toBeUndefined();
  });

  it('a hole row can be added to a leaning part, in its own frame', () => {
    load(leg({ lean: { x: T12, z: T8, face: 'width' } }));
    expect(s().addHoleRows('L', [holeRow()])).toBeNull();
    const { id: _id, ...stored } = occ('L').holes[0]!;
    expect(stored).toEqual(holeRow());
    expect(s().past.length).toBe(1);
  });

  it('refuses while gesturing and while exploded, writing nothing', () => {
    load(leg());
    s().beginGesture();
    const doc = s().doc;
    s().setLean(['L'], { rake: 8 });
    expect(s().doc).toBe(doc);
    s().endGesture();
    s().setExplode(1);
    s().setLean(['L'], { rake: 8 });
    expect(s().doc).toBe(doc);
  });

  // Controller ruling 1: one write per Shape, through the FIRST selected user; the rest follow in their own hand.
  const linked = (): SloydDocument => {
    const { id: _id, name: _name, position: _p, rotation: _r, ...shared } = leg({ lean: { x: 0.1, z: 0.25, face: 'thickness' } });
    return {
      ...createDocument('Lean'),
      shapes: [{ id: 's1', ...shared } as Shape],
      boards: [
        { id: 'a', name: 'Front left', position: [0, 0, 0], rotation: 0, shape: 's1' },
        { id: 'b', name: 'Front right', position: [10, 0, 0], rotation: 0, shape: 's1', mirrored: true },
      ],
    };
  };

  it('two users of one Shape across a mirror: no throw, one undo entry, the first selected user reads the typed world lean', () => {
    s().replaceDocument(linked());
    expect(() => s().setLean(['a', 'b'], { rake: 8 })).not.toThrow();
    expect(s().past.length).toBe(1);
    const [ax, az] = worldSlopes(occ('a'));
    const [bx, bz] = worldSlopes(occ('b'));
    expect(az).toBe(T8);
    expect([bx, bz]).toEqual([-ax, az]);                       // the mirror image
    s().setLean(['b', 'a'], { splay: 12 });
    expect(Math.abs(worldSlopes(occ('b'))[0] - T12)).toBeLessThan(1e-12);
    expect(Math.abs(worldSlopes(occ('a'))[0] + T12)).toBeLessThan(1e-12);
    expect(s().past.length).toBe(2);
  });

  // Spec §3.2: a resize keeps the pivot (the centre of the pre-lean top face).
  const pivot = (id: string) => leanMap(occ(id))!.pivot;
  const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(Math.abs(v - b[i]!)).toBeLessThan(1e-12));

  for (const rotation of [0, 90] as const) {
    it(`resize keeps the pivot (rotation ${rotation}): length 16 → 18, width 1.5 → 2, thickness 1.25 → 1`, () => {
      load(leg({ rotation, lean: { x: T12, z: T8, face: 'width' } }));
      for (const patch of [{ length: 18 }, { width: 2 }, { thickness: 1 }]) {
        const before = pivot('L');
        const n = s().past.length;
        expect(s().updateBoard('L', patch)).toBeUndefined();
        expect(s().past.length).toBe(n + 1);
        near(pivot('L'), before);
      }
    });
  }

  it('an unleaned resize keeps the min corner, as before; an explicit position wins on a leaning part', () => {
    load(leg());
    s().updateBoard('L', { length: 18, width: 2 });
    expect(occ('L').position).toEqual([0.123, 0, 0.456]);
    load(leg({ lean: { x: T12, z: T8, face: 'width' } }));
    s().updateBoard('L', { length: 18, position: [1, 2, 3] });
    expect(occ('L').position).toEqual([1, 2, 3]);
  });

  it('a shared resize keeps every linked user\'s own pivot', () => {
    s().replaceDocument(linked());
    const before = ['a', 'b'].map(pivot);
    s().updateBoard('a', { length: 18 });
    near(pivot('a'), before[0]!);
    near(pivot('b'), before[1]!);
  });

  // Spec §6.2: a leaning part's drag rounds the DELTA, never a corner, so a foot on the floor stays there.
  const units = createDocument('x').units;
  const snap = (v: number) => snapToGrid(v, units);
  const footDown = (over: Partial<Board> = {}) => {
    const b = leg({ lean: { x: T12, z: T8, face: 'width' }, ...over });
    const y = -partBounds(b).min[1];
    return { ...b, position: [b.position[0], y, b.position[2]] as [number, number, number] };
  };

  it('free drag of a levelled leg keeps the foot on the floor: dragTarget rounds the delta', () => {
    const b = footDown();
    expect(Math.abs(partBounds(b).min[1])).toBeLessThan(1e-12);
    expect(Number.isInteger(b.position[1] / (1 / 16))).toBe(false);   // the pre-lean corner is off-grid
    const d = [0.3, 0.01, 0.2];
    const raw = b.position.map((v, i) => v + d[i]!) as [number, number, number];
    const to = dragTarget(b.position, raw, units, true);
    to.forEach((v, i) => expect(v).toBe(b.position[i]! + snap(raw[i]! - b.position[i]!)));
    to.forEach((v, i) => expect(Math.abs(v - b.position[i]! - snap(d[i]!))).toBeLessThan(1e-12));
    expect(Math.abs(partBounds({ ...b, position: to }).min[1])).toBeLessThan(1e-12);
    // An unleaned part keeps rounding its corner, byte for byte as before.
    expect(dragTarget(b.position, raw, units, false)).toEqual(raw.map(snap));
  });

  it('group move with a leaning part rounds the delta: the foot stays on the floor, the layout exact', () => {
    load(footDown(), createBoard({ id: 'o', name: 'Other', position: [5.01, 0.02, 3.3] }));
    const start = { L: [...occ('L').position], o: [...occ('o').position] };
    const bounds = partsBounds(worldParts(s().doc))!;
    const d = [0.3, 0.01, 0.2];
    s().moveGroupTo(['L', 'o'], bounds.min.map((v, i) => v + d[i]!) as [number, number, number]);
    for (const id of ['L', 'o'] as const) occ(id).position.forEach((v, i) => expect(Math.abs(v - start[id][i]! - snap(d[i]!))).toBeLessThan(1e-12));
    expect(Math.abs(partBounds(occ('L')).min[1])).toBeLessThan(1e-12);
  });
});

describe('square-set leans through setLean (square-set legs spec §3.2)', () => {
  const s = () => useStore.getState();
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
  const T8 = slopeOf(8);
  const T12 = slopeOf(12);
  const leg = (over: Partial<Board> = {}) =>
    createBoard({ id: 'L', name: 'Leg', length: 16, width: 1.5, thickness: 1.25, posture: 'upright', position: [0.123, 0, 0.456], ...over });
  const load = (...boards: Board[]) => s().replaceDocument({ ...createDocument('Lean'), boards });
  const HOLE = { id: 'h1', face: 'thickness' as const, from: 'min' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 6, count: 1, pitch: 0, acrossFrom: 'max' as const, inset: 0.5 };
  const SET = 'Changing how this leg is set would turn it about its length and move its holes — remove the holes first.';
  const refuses = (text: string, run: () => string | null | void) => {
    const doc = s().doc;
    const n = s().past.length;
    expect(run()).toBe(text);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
  };

  it('a first lean is square-set; rake and splay edits keep it; the Set sentence is verbatim', () => {
    expect(LEAN_SET_TURNS_HOLES).toBe(SET);
    load(leg());
    expect(s().setLean(['L'], { rake: 8, splay: 12 })).toBeNull();
    expect(occ('L').lean).toEqual({ x: T12, z: T8, face: 'width', square: true });
    s().setLean(['L'], { rake: 9 });
    expect(occ('L').lean!.square).toBe(true);
    s().setLean(['L'], { splaySign: -1 });
    expect(occ('L').lean!.square).toBe(true);
    // A first lean may ask for turned: no `square` key at all.
    load(leg());
    s().setLean(['L'], { rake: 8, splay: 12, square: false });
    expect('square' in occ('L').lean!).toBe(false);
  });

  it('a loaded turned lean stays turned through rake and splay edits: no square key is ever written', () => {
    load(leg({ lean: { x: T12, z: T8, face: 'width' } }));
    s().setLean(['L'], { rake: 9 });
    s().setLean(['L'], { splay: 10 });
    expect('square' in occ('L').lean!).toBe(false);
    expect('square' in (s().doc.boards[0] as Board).lean!).toBe(false);
  });

  it('the Set change alone keeps the slopes bit for bit, one undo entry each way; the same Set again pushes nothing', () => {
    load(leg({ rotation: 90 }));
    s().setLean(['L'], { rake: 8, splay: 12 });
    const { x, z, face } = occ('L').lean!;
    const n = s().past.length;
    expect(s().setLean(['L'], { square: false })).toBeNull();
    expect(occ('L').lean).toEqual({ x, z, face });
    expect('square' in occ('L').lean!).toBe(false);
    expect(s().past.length).toBe(n + 1);
    s().setLean(['L'], { square: false });                       // inv 4: no change, no entry
    expect(s().past.length).toBe(n + 1);
    expect(s().setLean(['L'], { square: true })).toBeNull();
    expect(occ('L').lean).toEqual({ x, z, face, square: true });
    expect(s().past.length).toBe(n + 2);
    s().undo();
    expect('square' in occ('L').lean!).toBe(false);
  });

  it('a Set change on an unleaned part writes nothing', () => {
    load(leg());
    expect(s().setLean(['L'], { square: true })).toBeNull();
    expect('lean' in s().doc.boards[0]!).toBe(false);
    expect(s().past.length).toBe(0);
  });

  it('a Set change on a holed 8°/12° leg is refused verbatim and changes nothing, either way', () => {
    load(leg({ holes: [HOLE], lean: { x: T12, z: T8, face: 'width', square: true } }));
    refuses(SET, () => s().setLean(['L'], { square: false }));
    load(leg({ holes: [HOLE], lean: { x: T12, z: T8, face: 'width' } }));
    refuses(SET, () => s().setLean(['L'], { square: true }));
    // A combined edit that ends at τ = 0 still leaves a turned lean whose own twist is not 0: refused.
    refuses(SET, () => s().setLean(['L'], { square: true, splay: 0 }));
    // The other way the turned end is the NEW lean: square-set 8°/12° → turned rake-only has τ = 0, only a tilt: allowed.
    load(leg({ holes: [HOLE], lean: { x: T12, z: T8, face: 'width', square: true } }));
    expect(s().setLean(['L'], { square: false, splay: 0 })).toBeNull();
    expect(occ('L').lean).toEqual({ x: 0, z: T8, face: 'thickness' });
    // Without holes the same changes are allowed.
    load(leg({ lean: { x: T12, z: T8, face: 'width' } }));
    expect(s().setLean(['L'], { square: true })).toBeNull();
    expect(occ('L').lean!.square).toBe(true);
  });

  it('review focus 5: a rake-only (or splay-only) holed leg changes its Set, and its map is the same either way', () => {
    for (const lean of [{ x: 0, z: T8, face: 'thickness' as const }, { x: T12, z: 0, face: 'width' as const }]) {
      load(leg({ holes: [HOLE], lean }));
      const before = leanMap(occ('L'))!.m;
      expect(s().setLean(['L'], { square: true })).toBeNull();
      expect(occ('L').lean).toEqual({ ...lean, square: true });
      const after = leanMap(occ('L'))!.m;
      for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) expect(Math.abs(after[i]![j]! - before[i]![j]!)).toBeLessThan(1e-15);
      expect(occ('L').holes).toEqual([HOLE]);
      expect(s().setLean(['L'], { square: false })).toBeNull();
      expect(occ('L').lean).toEqual(lean);
    }
  });

  it('a rake → 0 edit on a holed square-set leg is allowed (its face never reaches the map); the turned one is refused', () => {
    // Stored face thickness with both slopes non-zero: rake → 0 (z → 0) makes seamFree flip it to width.
    load(leg({ holes: [HOLE], lean: { x: T12, z: T8, face: 'thickness' } }));
    refuses(LEAN_TURNS_HOLES, () => s().setLean(['L'], { rake: 0 }));
    load(leg({ holes: [HOLE], lean: { x: T12, z: T8, face: 'thickness', square: true } }));
    const before = leanMap(occ('L'))!.m;
    expect(s().setLean(['L'], { rake: 0 })).toBeNull();
    expect(occ('L').lean).toEqual({ x: T12, z: 0, face: 'width', square: true });
    expect(occ('L').holes).toEqual([HOLE]);
    // No turn about the length: the width axis keeps its plan direction (the map only tilts).
    const w = leanMap(occ('L'))!.applyDir([1, 0, 0]);
    expect(Math.abs(w[2])).toBeLessThan(1e-12);
    expect(before).not.toEqual(leanMap(occ('L'))!.m);
  });

  it('two users of one Shape across a mirror: the Set is written to the Shape once, one undo entry, both read it', () => {
    const { id: _id, name: _name, position: _p, rotation: _r, ...shared } = leg({ lean: { x: 0.1, z: 0.25, face: 'thickness' } });
    s().replaceDocument({
      ...createDocument('Lean'),
      shapes: [{ id: 's1', ...shared } as Shape],
      boards: [
        { id: 'a', name: 'Front left', position: [0, 0, 0], rotation: 0, shape: 's1' },
        { id: 'b', name: 'Front right', position: [10, 0, 0], rotation: 0, shape: 's1', mirrored: true },
      ],
    });
    expect(s().setLean(['a', 'b'], { square: true })).toBeNull();
    expect(s().past.length).toBe(1);
    expect(s().doc.shapes[0]!.lean).toEqual({ x: 0.1, z: 0.25, face: 'thickness', square: true });
    expect(occ('a').lean!.square).toBe(true);
    expect(occ('b').lean!.square).toBe(true);
    expect(occ('b').lean!.x).toBe(-0.1);
  });

  it('refuses while gesturing and while exploded, writing nothing', () => {
    load(leg({ lean: { x: T12, z: T8, face: 'width' } }));
    s().beginGesture();
    const doc = s().doc;
    const n = s().past.length;
    expect(s().setLean(['L'], { square: true })).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
    s().endGesture();
    s().setExplode(1);
    expect(s().setLean(['L'], { square: true })).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
  });
});

describe('levelEnds (splayed legs spec §5): every user and placement in one edit', () => {
  const s = () => useStore.getState();
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
  const LEAN: Lean = { x: slopeOf(12), z: slopeOf(8), face: 'width' };
  const leg = (over: Partial<Board> = {}) =>
    createBoard({ id: 'L', name: 'Leg', length: 16, width: 1.5, thickness: 1.25, posture: 'upright', position: [0.123, 0, 0.456], lean: LEAN, ...over });
  /** The §3.4 idiom: one leg, its mirrored twin, both turned 180° for the back pair, all one Shape. */
  const idiom = (topOf: (id: string) => number = () => 16): SloydDocument => {
    const { id: _id, name: _name, position: _p, rotation: _r, ...shared } = leg();
    const at = (id: string, x: number, z: number): [number, number, number] => [x, topOf(id) - 16, z];
    return {
      ...createDocument('Level'),
      shapes: [{ id: 's1', ...shared } as Shape],
      boards: [
        { id: 'a', name: 'Front left', position: at('a', 0, 0), rotation: 0, shape: 's1' },
        { id: 'b', name: 'Front right', position: at('b', 12, 0), rotation: 0, shape: 's1', mirrored: true },
        { id: 'c', name: 'Back right', position: at('c', 12, 12), rotation: 180, shape: 's1' },
        { id: 'd', name: 'Back left', position: at('d', 0, 12), rotation: 180, shape: 's1', mirrored: true },
      ] as Board[],
    };
  };
  const cutFaceYs = (b: Board, end: 'foot' | 'top') => {
    const c = b.angleCuts.find((x) => levelCutOf(x) === end)!;
    const ys = partGeometry(b).bodies.flatMap((body) => body.faces).filter((f) => f.cut === c.id)
      .flatMap((f) => f.verts.map((v) => toWorld(b, { length: v[0], width: v[1], thickness: v[2] })[1]));
    expect(ys.length).toBeGreaterThan(0);
    return ys;
  };
  const expectLevelled = (ids: readonly string[]) => {
    for (const id of ids) {
      const b = occ(id);
      for (const y of cutFaceYs(b, 'foot')) expect(Math.abs(y), `${id} foot`).toBeLessThanOrEqual(1e-9);
      for (const y of cutFaceYs(b, 'top')) expect(Math.abs(y - 16), `${id} top`).toBeLessThanOrEqual(1e-9);
      const box = partBounds(b);
      expect(Math.abs(box.min[1]), `${id} floor`).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(box.max[1] - 16), `${id} top`).toBeLessThanOrEqual(1e-9);
      expect(isLevelled(b, s().doc.units), id).toBe(true);
    }
  };

  it('shared legs level together: four users (mirror and turn) get floor feet and level tops in ONE undo entry', () => {
    s().replaceDocument(idiom());
    const ids = ['a', 'b', 'c', 'd'];
    const plans = new Map(ids.map((id) => [id, levelPlan(occ(id), s().doc.units) as LevelPlan]));
    const before = s().past.length;
    expect(s().levelEnds('a')).toBeNull();
    expect(s().past.length).toBe(before + 1);
    expectLevelled(ids);
    // The consistency the single write relies on: each user's OWN plan agrees, within 1e-9, with what the Shape now
    // gives it in its own hand (a mirrored user stores the line from the other side, so compare from one side).
    for (const id of ids) {
      const p = plans.get(id)!;
      const b = occ(id);
      expect(Math.abs(b.length - p.length), id).toBeLessThanOrEqual(1e-9);
      b.position.forEach((v, i) => expect(Math.abs(v - p.position[i]!), id).toBeLessThanOrEqual(1e-9));
      expect(b.angleCuts).toHaveLength(p.angleCuts.length);
      p.angleCuts.forEach((c, i) => expect(sameLevelLine(c, b.angleCuts[i]!, b.width), `${id} cut ${i}`).toBe(true));
    }
    s().undo();
    expect(occ('a').angleCuts).toHaveLength(0);
    expect(occ('d').length).toBe(16);
  });

  it('a square-set Shape (schema 25) levels once: the Shape holds the two compound cuts, every user stands level, ONE undo entry', () => {
    const d0 = idiom();
    const doc0: SloydDocument = { ...d0, shapes: d0.shapes.map((sh) => ({ ...sh, lean: { ...LEAN, square: true } })) };
    s().replaceDocument(doc0);
    const ids = ['a', 'b', 'c', 'd'];
    const before = s().past.length;
    expect(s().levelEnds('c')).toBeNull();
    expect(s().past.length).toBe(before + 1);
    // Written ONCE, on the Shape: its users carry no cuts or length of their own.
    expect(s().doc.shapes).toHaveLength(1);
    const shape = s().doc.shapes[0]!;
    expect(shape.lean!.square).toBe(true);
    expect(shape.angleCuts).toHaveLength(2);
    for (const c of shape.angleCuts) expect(c.across!.rise).toBeGreaterThan(0.01);
    for (const b of s().doc.boards) expect('angleCuts' in b || 'length' in b, b.id).toBe(false);
    expectLevelled(ids);
    for (const id of ids) expect(occ(id).angleCuts.every((c) => c.across !== undefined), id).toBe(true);
    s().undo();
    expect(s().doc.shapes[0]!.angleCuts).toHaveLength(0);
  });

  it('a second press changes nothing and pushes no undo entry (inv 4)', () => {
    s().replaceDocument(idiom());
    s().levelEnds('c');
    const doc = s().doc;
    const before = s().past.length;
    expect(s().levelEnds('c')).toBeNull();
    expect(s().levelEnds('b')).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(before);
  });

  it('a second press changes nothing on a square-set Shape either (inv 4)', () => {
    const d0 = idiom();
    s().replaceDocument({ ...d0, shapes: d0.shapes.map((sh) => ({ ...sh, lean: { ...LEAN, square: true } })) });
    s().levelEnds('a');
    const doc = s().doc;
    const before = s().past.length;
    for (const id of ['a', 'b', 'c', 'd']) expect(s().levelEnds(id), id).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(before);
  });

  // fu 1001 (a): the button after a lean edit the follow did not take (the lean written straight to the Shape here; in the app,
  // a levelled leg moved off the floor). The top's reference is the old cut's centre read along the lean the cut was level
  // for, so cycling the lean and pressing Level keeps the top at 16 to 1e-9; before, it sank about 0.002" a cycle.
  for (const square of [false, true]) {
    it(`cycling the lean and pressing Level each time does not sink the top (fu 1001 (a)${square ? ', square-set' : ''})`, () => {
      const at = (deg: number): Lean => ({ ...LEAN, x: slopeOf(deg), ...(square ? { square: true as const } : {}) });
      const withLean = (doc: SloydDocument, lean: Lean): SloydDocument => ({ ...doc, shapes: doc.shapes.map((sh) => ({ ...sh, lean })) });
      s().replaceDocument(withLean(idiom(), at(12)));
      expect(s().levelEnds('a')).toBeNull();
      const L0 = occ('a').length;
      for (let i = 0; i < 7; i++) {
        for (const deg of [20, 12]) {
          s().replaceDocument(withLean(s().doc, at(deg)));
          expect(s().levelEnds('a')).toBeNull();
          expectLevelled(['a', 'b', 'c', 'd']);
        }
        // The round-up slack may move between the ends: never more than one grid step of length.
        expect(Math.abs(occ('a').length - L0), `cycle ${i}`).toBeLessThanOrEqual(1 / 16 + 1e-9);
      }
    });
  }

  // fu 1003 (a): the same cycle, square-set, keeps the JOINT where it was, not only the top's height: Level reads the lean the
  // cuts were level for off the top cut (`cutLean`) and keeps where the axis met the top there, as the follow does (`meet`).
  // Before, that crossing walked about 0.009" a cycle across the seat. The round-up slack still moves along the leg (the
  // wood slides through its two cuts, at most a grid step of length, fu 1001 (e), as under the follow). A turned lean is not
  // read (its cut does not record its sightline): it keeps fu 1001 (a)'s height only, above.
  it('cycling a square-set lean and pressing Level each time keeps the top and where the axis meets it (fu 1003 (a))', () => {
    const at = (deg: number): Lean => ({ ...LEAN, x: slopeOf(deg), square: true });
    const withLean = (doc: SloydDocument, lean: Lean): SloydDocument => ({ ...doc, shapes: doc.shapes.map((sh) => ({ ...sh, lean })) });
    // The top's height (its level up face) and where the leaned axis crosses it, computed here off `leanMap` (inv 23).
    const joint = (id: string): number[] => {
      const b = occ(id);
      const y = Math.max(...levelFaces(b).filter((f) => f.up).map((f) => f.y));
      const m = leanMap(b)!;
      const u = m.applyDir([0, 1, 0]);
      const t = (y - m.pivot[1]) / u[1];
      return [y, m.pivot[0] + t * u[0], m.pivot[2] + t * u[2]];
    };
    const near = (p: number[], q: number[]) => p.every((v, k) => Math.abs(v - q[k]!) <= 1e-9);
    const IDS = ['a', 'b', 'c', 'd'];
    s().replaceDocument(withLean(idiom(), at(12)));
    expect(s().levelEnds('a')).toBeNull();
    const j12 = IDS.map(joint);
    const L0 = occ('a').length;
    let j20: number[][] | null = null;
    for (let i = 0; i < 7; i++) {
      s().replaceDocument(withLean(s().doc, at(20)));
      expect(s().levelEnds('a')).toBeNull();
      expectLevelled(IDS);
      j20 ??= IDS.map(joint);
      IDS.forEach((id, k) => expect(near(joint(id), j20![k]!), `cycle ${i} at 20°, ${id}`).toBe(true));
      s().replaceDocument(withLean(s().doc, at(12)));
      expect(s().levelEnds('a')).toBeNull();
      expectLevelled(IDS);
      IDS.forEach((id, k) => expect(near(joint(id), j12[k]!), `cycle ${i} at 12°, ${id}`).toBe(true));
      expect(Math.abs(occ('a').length - L0), `cycle ${i}`).toBeLessThanOrEqual(1 / 16 + 1e-9);
    }
    // The 20° joint is the 12° one's top height (the lean turns about the pivot; the top cut keeps its height).
    IDS.forEach((id, k) => expect(Math.abs(j20![k]![0]! - j12[k]![0]!), id).toBeLessThanOrEqual(1e-9));
  });

  it('every placement of a definition levels: an assembly placed twice, once mirrored, shares one stored part', () => {
    const part = leg({ id: 'p', position: [0, 0, 0] });
    s().replaceDocument({
      ...createDocument('Level'),
      definitions: [{ id: 'd1', boards: [part], instances: [], hardware: [] }],
      instances: [
        { id: 'i1', name: 'Left', definition: 'd1', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Right', definition: 'd1', position: [20, 0, 0], rotation: 90, mirrored: true },
      ],
    });
    const ids = worldParts(s().doc).map((b) => b.id);
    expect(ids).toHaveLength(2);
    expect(s().levelEnds(ids[1]!)).toBeNull();
    expectLevelled(ids);
  });

  it('a square-set leg (schema 25) in a definition placed twice, once turned 90 and mirrored: every placement levels with two compound cuts; undo and redo (final review M3)', () => {
    const part = leg({ id: 'p', position: [0, 0, 0], lean: { ...LEAN, square: true } });
    s().replaceDocument({
      ...createDocument('Level'),
      definitions: [{ id: 'd1', boards: [part], instances: [], hardware: [] }],
      instances: [
        { id: 'i1', name: 'Left', definition: 'd1', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Right', definition: 'd1', position: [20, 0, 0], rotation: 90, mirrored: true },
      ],
    });
    const ids = worldParts(s().doc).map((b) => b.id);
    expect(ids).toHaveLength(2);
    const before = s().past.length;
    expect(s().levelEnds(ids[1]!)).toBeNull();
    expect(s().past.length).toBe(before + 1);
    const compound = () => ids.map((id) => occ(id).angleCuts.filter((c) => c.across !== undefined && c.across.rise > 0.01).length);
    expect(compound()).toEqual([2, 2]);
    for (const id of ids) expect(occ(id).angleCuts, id).toHaveLength(2);
    expectLevelled(ids);
    const levelled = s().doc;
    s().undo();
    expect(compound()).toEqual([0, 0]);
    for (const id of ids) expect(occ(id).angleCuts, id).toHaveLength(0);
    s().redo();
    expect(s().doc).toBe(levelled);
    expectLevelled(ids);
  });

  it('refuses, verbatim and before any mutation, linked users whose tops are at 16 and 17', () => {
    s().replaceDocument(idiom((id) => (id === 'c' ? 17 : 16)));
    const doc = s().doc;
    expect(s().levelEnds('a')).toBe("These linked parts' tops are at different heights, so one length can't level them all: Front left, Front right, Back right, Back left.");
    expect(s().doc).toBe(doc);
  });

  it('returns the plan\'s refusal (an end already cut) and does nothing', () => {
    const across: AngleCut = { id: 'x', kind: 'chamfer', face: 'length', from: 'min', along: 'thickness', alongFrom: 'min', points: [[0, 0.25], [0.25, 0]] };
    s().replaceDocument({ ...createDocument('Level'), boards: [leg({ angleCuts: [across] })] });
    const doc = s().doc;
    expect(s().levelEnds('L')).toBe('Remove the angle cut on the foot first.');
    expect(s().doc).toBe(doc);
  });

  it('a part that does not lean, a gesture or the exploded view: null, nothing done', () => {
    const { lean: _l, ...plain } = leg();
    s().replaceDocument({ ...createDocument('Level'), boards: [plain as Board] });
    let doc = s().doc;
    expect(s().levelEnds('L')).toBeNull();
    expect(s().doc).toBe(doc);
    s().replaceDocument({ ...createDocument('Level'), boards: [leg()] });
    doc = s().doc;
    s().setExplode(0.5);
    expect(s().levelEnds('L')).toBeNull();
    s().setExplode(0);
    s().beginGesture();
    expect(s().levelEnds('L')).toBeNull();
    s().endGesture();
    expect(s().doc).toBe(doc);
    expect(s().levelEnds('L')).toBeNull();
    expect(s().doc).not.toBe(doc);
    expectLevelled(['L']);
  });

  it('the reviewer\'s sequence: level, splay to 0 (the seam-free face flips to thickness), level again succeeds', () => {
    s().replaceDocument({ ...createDocument('Level'), boards: [leg()] });
    expect(s().levelEnds('L')).toBeNull();
    expect(occ('L').angleCuts.every((c) => c.along === 'width')).toBe(true);
    s().setLean(['L'], { splay: 0 });
    expect(occ('L').lean).toEqual({ x: 0, z: slopeOf(8), face: 'thickness' });
    const b0 = occ('L');
    const top = b0.angleCuts.find((c) => levelCutOf(c) === 'top')!;
    const seat = leanMap(b0)!.pivot[1] - (top.points[0][1] + top.points[1][1]) / 2 * leanMap(b0)!.applyDir([0, 1, 0])[1];
    expect(s().levelEnds('L')).toBeNull();
    const b = occ('L');
    expect(isLevelled(b, s().doc.units)).toBe(true);
    expect(b.angleCuts.every((c) => c.along === 'thickness')).toBe(true);
    for (const y of cutFaceYs(b, 'foot')) expect(Math.abs(y)).toBeLessThanOrEqual(1e-9);
    for (const y of cutFaceYs(b, 'top')) expect(Math.abs(y - seat)).toBeLessThanOrEqual(1e-9);
  });

  it('isLevelled stays true after a lean edit (the leg follow, fu 436) and goes false after a length edit', () => {
    s().replaceDocument({ ...createDocument('Level'), boards: [leg()] });
    s().levelEnds('L');
    expect(isLevelled(occ('L'), s().doc.units)).toBe(true);
    s().setLean(['L'], { rake: 9 });
    expect(isLevelled(occ('L'), s().doc.units)).toBe(true); // re-levelled in the lean edit's own entry
    s().levelEnds('L');
    expect(isLevelled(occ('L'), s().doc.units)).toBe(true);
    s().updateBoard('L', { length: occ('L').length + 1 });
    expect(isLevelled(occ('L'), s().doc.units)).toBe(false);
  });

  // fu 445 (1): Level the ends on a multi-selection — every leaning part, in turn, ALL OR NOTHING, ONE undo entry.
  describe('several ids (fu 445 (1))', () => {
    const four = (over: (id: string) => Partial<Board> = () => ({})): SloydDocument => ({
      ...createDocument('Level'),
      boards: [['a', 'Front left', 0, 0], ['b', 'Front right', 12, 0], ['c', 'Back right', 12, 12], ['d', 'Back left', 0, 12]]
        .map(([id, name, x, z]) => leg({ id: id as string, name: name as string, position: [x as number, 0, z as number], ...over(id as string) })),
    });

    it('four unlinked legs level in ONE undo entry, each as it levels alone', () => {
      s().replaceDocument(four());
      const alone = new Map(['a', 'b', 'c', 'd'].map((id) => [id, levelPlan(occ(id), s().doc.units) as LevelPlan]));
      const before = s().past.length;
      expect(s().levelEnds(['a', 'b', 'c', 'd'])).toBeNull();
      expect(s().past.length).toBe(before + 1);
      expectLevelled(['a', 'b', 'c', 'd']);
      for (const [id, p] of alone) {
        expect(occ(id).length, id).toBe(p.length);
        expect(occ(id).position, id).toEqual(p.position);
      }
      s().undo();
      for (const id of ['a', 'b', 'c', 'd']) expect(occ(id).angleCuts, id).toHaveLength(0);
    });

    it('a part that does not lean is skipped; linked users and placements are levelled once, with their first', () => {
      const { lean: _l, ...plain } = leg({ id: 'p', name: 'Seat', posture: 'flat' });
      s().replaceDocument({ ...idiom(), boards: [...idiom().boards, plain as Board] });
      const before = s().past.length;
      expect(s().levelEnds(['p', 'a', 'c', 'b'])).toBeNull();
      expect(s().past.length).toBe(before + 1);
      expectLevelled(['a', 'b', 'c', 'd']);
      expect(occ('p').angleCuts).toHaveLength(0);
    });

    it('one refusal refuses the whole action before any mutation, named by its part', () => {
      const across: AngleCut = { id: 'x', kind: 'chamfer', face: 'length', from: 'min', along: 'thickness', alongFrom: 'min', points: [[0, 0.25], [0.25, 0]] };
      s().replaceDocument(four((id) => (id === 'c' ? { angleCuts: [across] } : {})));
      const doc = s().doc;
      const before = s().past.length;
      expect(s().levelEnds(['a', 'b', 'c', 'd'])).toBe('Back right: Remove the angle cut on the foot first.');
      expect(s().doc).toBe(doc);
      expect(s().past.length).toBe(before);
      // One part alone keeps the bare sentence (byte for byte as before).
      expect(s().levelEnds(['c'])).toBe('Remove the angle cut on the foot first.');
    });

    it('a refusal that already names its parts is not prefixed again', () => {
      s().replaceDocument({ ...idiom((id) => (id === 'c' ? 17 : 16)), boards: [...idiom((id) => (id === 'c' ? 17 : 16)).boards, leg({ id: 'e', name: 'Stool leg', position: [30, 0, 0] })] });
      expect(s().levelEnds(['e', 'a'])).toBe("These linked parts' tops are at different heights, so one length can't level them all: Front left, Front right, Back right, Back left.");
      expect(occ('e').angleCuts).toHaveLength(0);
    });

    it('every part already levelled: null and no undo entry (inv 4)', () => {
      s().replaceDocument(four());
      s().levelEnds(['a', 'b', 'c', 'd']);
      const doc = s().doc;
      const before = s().past.length;
      expect(s().levelEnds(['a', 'b', 'c', 'd'])).toBeNull();
      expect(s().doc).toBe(doc);
      expect(s().past.length).toBe(before);
    });
  });
});

describe('plugging a counterbore re-judges held points (invariant 24, fu 1085)', () => {
  const s = () => useStore.getState();
  const ROW = { id: 'r1', face: 'thickness' as const, from: 'max' as const, diameter: 3 / 16, depth: 'through' as const, along: 'length' as const, alongFrom: 'min' as const, station: 6, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 4, head: 'counterbore' as const, headDiameter: 3 / 8, headDepth: 3 / 8 };
  const bare = (r: typeof ROW & { plug?: true }) => { const { id: _id, ...x } = r; return x; };
  const part = () => worldParts(s().doc).find((b) => b.id === 'P')!;
  // The counterbore's floor centre: a face-center on the hole's axis at the head depth, found as the point the plug removes.
  const floorOf = () => {
    const open = boardSnapPoints(part());
    const plugged = boardSnapPoints({ ...part(), holes: [{ ...ROW, plug: true }] });
    return open.find((p) => !plugged.some((q) => sameSnapPoint(p, q)))!;
  };
  it('a tape anchor on the floor snap is dropped when the row is plugged; one on the mouth centre survives', () => {
    s().replaceDocument({ ...createDocument('Plug'), boards: [createBoard({ id: 'P', name: 'Side', length: 30, width: 12, thickness: 0.75, holes: [ROW] })] });
    const floor = floorOf();
    expect(floor.kind).toBe('face-center');
    s().setTapeAnchor(floor);
    expect(s().tapeAnchor).toEqual(floor);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, plug: true }))).toBeNull();
    expect(part().holes[0]!.plug).toBe(true);
    expect(s().tapeAnchor).toBeNull();
    // the mouth centre is a snap of the plugged part too: the same edit leaves a point on it held
    s().replaceDocument({ ...createDocument('Plug'), boards: [createBoard({ id: 'P', name: 'Side', length: 30, width: 12, thickness: 0.75, holes: [ROW] })] });
    const fl = floorOf();
    const mouth = boardSnapPoints(part()).find((p) => p.kind === 'face-center' && Math.abs(Math.hypot(...p.at.map((v, k) => v - fl.at[k]!)) - 0.375) < 1e-9)!;
    s().setTapeAnchor(mouth);
    s().updateHoleRow('P', 'r1', bare({ ...ROW, plug: true }));
    expect(s().tapeAnchor).toEqual(mouth);
  });
  // fu 1091: heads that meet offer only the step's floor. A part made thinner until an exit row's heads meet withdraws the entry
  // floor when the heads are equal (one smooth wall): a tape anchor held on it is dropped. Entered from min, so the entry floor
  // keeps its world position through the resize; with the entry head wider the step IS that floor, and the anchor survives.
  it('a tape anchor on the entry floor is dropped when a resize makes equal heads meet, kept when the entry head is wider', () => {
    const EXIT = { ...ROW, from: 'min' as const, exitHead: 'counterbore' as const, exitHeadDiameter: 3 / 8, exitHeadDepth: 1 / 2 };
    for (const [row, kept] of [[EXIT, false], [{ ...EXIT, headDiameter: 1 / 2 }, true]] as const) {
      s().replaceDocument({ ...createDocument('Meet'), boards: [createBoard({ id: 'P', name: 'Side', length: 30, width: 12, thickness: 1.5, holes: [row] })] });
      const floor = boardSnapPoints(part()).find((p) => p.kind === 'face-center' && Math.abs(p.at[1] - 0.375) < 1e-9)!;
      expect(floor).toBeDefined();
      s().setTapeAnchor(floor);
      expect(s().updateBoard('P', { thickness: 0.75 })).toBeUndefined();
      expect(part().thickness).toBe(0.75);
      expect(s().tapeAnchor, `kept ${kept}`).toEqual(kept ? floor : null);
    }
  });
  // fu 1100 (e): a plug is wood to guide face hits, so a guide down the hole's axis meets the plug's face; unticking Plugged
  // takes that hit away, and a tape anchor held on it is dropped (dropHeldIfGone judges a face hit by `lineFaceHits`).
  it('a tape anchor on a guide\'s hit on the plug face is dropped when the plug is unticked', () => {
    const plugged = { ...ROW, plug: true as const };
    s().replaceDocument({ ...createDocument('Plug'), guides: [{ id: 'G', at: [6, 0, 4], axis: 'y' }],
      boards: [createBoard({ id: 'P', name: 'Side', length: 30, width: 12, thickness: 0.75, posture: 'flat', position: [0, 0, 0], holes: [plugged] })] });
    const guide = s().doc.guides.find((g) => g.id === 'G')!;
    const hits = lineFaceHits(guide as Parameters<typeof lineFaceHits>[0], part());
    expect(hits.map((p) => p.at)).toEqual([[6, 0.75, 4]]);
    s().setTapeAnchor(hits[0]!);
    expect(s().tapeAnchor).toEqual(hits[0]);
    expect(s().updateHoleRow('P', 'r1', bare(ROW))).toBeNull();
    expect(part().holes[0]!.plug).toBeUndefined();
    expect(lineFaceHits(guide as Parameters<typeof lineFaceHits>[0], part())).toEqual([]);
    expect(s().tapeAnchor).toBeNull();
  });
});

describe('tilted rows and holes on leaning parts (angled holes §4, §7)', () => {
  const s = () => useStore.getState();
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
  const side = (over: Partial<Board> = {}) =>
    createBoard({ id: 'P', name: 'Side', length: 30, width: 12, thickness: 0.75, posture: 'flat', position: [0, 0, 0], ...over });
  const ROW = { id: 'r1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 6, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 4 };
  const bare = (r: typeof ROW & { tiltAlong?: number; tiltAcross?: number }) => { const { id: _id, ...x } = r; return x; };

  it('updateHoleRow writes a tilt within the bound and refuses one past 45° in all, writing nothing', () => {
    s().replaceDocument({ ...createDocument('Tilt'), boards: [side({ holes: [ROW] })] });
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, tiltAlong: slopeOf(30) }))).toBeNull();
    expect(occ('P').holes[0]!.tiltAlong).toBe(slopeOf(30));
    const doc = s().doc;
    const n = s().past.length;
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, tiltAlong: slopeOf(40), tiltAcross: slopeOf(40) }))).toBe(HOLE_TILT_PAST_BOUND);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, tiltAlong: slopeOf(46) }))).toBe(HOLE_TILT_PAST_BOUND);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, tiltAlong: Number.NaN }))).toBe(HOLE_TILT_PAST_BOUND);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
    expect(HOLE_TILT_PAST_BOUND).toBe("The bore can't tilt past 45° in all — reduce an angle.");
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, tiltAlong: 0.6, tiltAcross: 0.8 }))).toBeNull(); // hypot exactly 1
  });

  it('addHoleRows refuses a row past the bound too', () => {
    s().replaceDocument({ ...createDocument('Tilt'), boards: [side()] });
    const doc = s().doc;
    expect(s().addHoleRows('P', [bare({ ...ROW, tiltAlong: 1, tiltAcross: 0.5 })])).toBe(HOLE_TILT_PAST_BOUND);
    expect(s().doc).toBe(doc);
  });

  it('typing both angles back to 0 leaves no tilt key (Review Focus 2)', () => {
    s().replaceDocument({ ...createDocument('Tilt'), boards: [side({ holes: [{ ...ROW, tiltAlong: slopeOf(10), tiltAcross: -slopeOf(5) }] })] });
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, tiltAcross: -slopeOf(5) }))).toBeNull();
    expect(s().updateHoleRow('P', 'r1', bare(ROW))).toBeNull();
    const r = occ('P').holes[0]!;
    expect('tiltAlong' in r).toBe(false);
    expect('tiltAcross' in r).toBe(false);
    // A zero handed in is not stored either (a stored slope is never 0).
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, tiltAlong: 0, tiltAcross: -0 }))).toBeNull();
    expect(Object.keys(occ('P').holes[0]!).some((k) => k.startsWith('tilt'))).toBe(false);
  });

  it('an explicit undefined tilt key is not stored either (Task 9 review): add and update', () => {
    s().replaceDocument({ ...createDocument('Tilt'), boards: [side()] });
    expect(s().addHoleRows('P', [{ ...bare(ROW), tiltAlong: undefined, tiltAcross: slopeOf(5) }])).toBeNull();
    const r = occ('P').holes[0]!;
    expect('tiltAlong' in r).toBe(false);
    expect(r.tiltAcross).toBe(slopeOf(5));
    expect(s().updateHoleRow('P', r.id, { ...bare(ROW), tiltAlong: undefined, tiltAcross: undefined })).toBeNull();
    expect(Object.keys(occ('P').holes[0]!).some((k) => k.startsWith('tilt'))).toBe(false);
  });

  // Review Focus 3: Level the ends on a holed leaning leg, world readouts before and after within 1e-9.
  const LEAN: Lean = { x: slopeOf(12), z: slopeOf(8), face: 'width' };
  const leg = (over: Partial<Board> = {}) =>
    createBoard({ id: 'L', name: 'Leg', length: 16, width: 1.5, thickness: 1.25, posture: 'upright', position: [0.123, 0, 0.456], lean: LEAN, ...over });
  const SOCKET = { id: 's1', face: 'width' as const, from: 'min' as const, diameter: 0.5, depth: 0.5, along: 'length' as const, alongFrom: 'min' as const, station: 4, count: 1, pitch: 0, acrossFrom: 'max' as const, inset: 0.625 };
  const TOP = { id: 't1', face: 'length' as const, from: 'max' as const, diameter: 0.375, depth: 1, along: 'width' as const, alongFrom: 'min' as const, station: 0.75, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.625 };
  const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const mouth = (b: Board, id: string) => { const r = b.holes.find((x) => x.id === id)!; return W(b, holeInstances(b, r)[0]!.centre); };
  const bottom = (b: Board, id: string) => {
    const h = holeInstances(b, b.holes.find((x) => x.id === id)!)[0]!;
    return W(b, [h.centre[0] + h.reach * h.bit[0], h.centre[1] + h.reach * h.bit[1], h.centre[2] + h.reach * h.bit[2]]);
  };
  const near = (a: readonly number[], c: readonly number[], what: string) => a.forEach((v, i) => expect(Math.abs(v - c[i]!), `${what} ${i}`).toBeLessThanOrEqual(1e-9));

  it('Level the ends keeps a socket measured from the foot at the same place in the wood; a blind row entering the top keeps its bottom', () => {
    s().replaceDocument({ ...createDocument('Level'), boards: [leg({ holes: [SOCKET, { ...TOP, tiltAlong: slopeOf(7) }] })] });
    const b0 = occ('L');
    const m0 = mouth(b0, 's1');
    const f0 = bottom(b0, 's1');
    const t0 = bottom(b0, 't1');
    expect(s().levelEnds('L')).toBeNull();
    const b1 = occ('L');
    expect(b1.length).toBeGreaterThan(16);
    expect(b1.holes[0]!.station).toBeGreaterThan(4);               // the foot grew: eF > 0
    expect(b1.holes[1]!.depth as number).toBeGreaterThan(1);        // the top grew: eT > 0
    near(mouth(b1, 's1'), m0, 'socket mouth');
    near(bottom(b1, 's1'), f0, 'socket bottom');
    near(bottom(b1, 't1'), t0, 'top bottom');
    expect(isLevelled(b1, s().doc.units)).toBe(true);
  });

  it('levelEnds is one undo entry with the holes; undo restores them exactly', () => {
    s().replaceDocument({ ...createDocument('Level'), boards: [leg({ holes: [SOCKET, TOP] })] });
    const before = occ('L').holes;
    const n = s().past.length;
    expect(s().levelEnds('L')).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expect(occ('L').holes).not.toEqual(before);
    s().undo();
    expect(occ('L').holes).toEqual(before);
    expect(occ('L').angleCuts).toHaveLength(0);
  });

  it('shared legs (mirror and turn, one Shape): every user keeps its socket mouth in the world; the holes are written once', () => {
    const { id: _id, name: _name, position: _p, rotation: _r, ...shared } = leg({ holes: [{ ...SOCKET, tiltAcross: slopeOf(15) }, { ...TOP, tiltAlong: -slopeOf(6), tiltAcross: slopeOf(4) }] });
    s().replaceDocument({
      ...createDocument('Level'),
      shapes: [{ id: 'sh', ...shared } as Shape],
      boards: [
        { id: 'a', name: 'Front left', position: [0, 0, 0], rotation: 0, shape: 'sh' },
        { id: 'b', name: 'Front right', position: [12, 0, 0], rotation: 0, shape: 'sh', mirrored: true },
        { id: 'c', name: 'Back right', position: [12, 0, 12], rotation: 180, shape: 'sh' },
        { id: 'd', name: 'Back left', position: [0, 0, 12], rotation: 180, shape: 'sh', mirrored: true },
      ] as Board[],
    });
    const ids = ['a', 'b', 'c', 'd'];
    const before = new Map(ids.map((id) => { const b = occ(id); return [id, [mouth(b, 's1'), bottom(b, 's1'), bottom(b, 't1')]]; }));
    expect(s().levelEnds('b')).toBeNull();
    expect(s().past.length).toBe(1);
    for (const id of ids) {
      const b = occ(id);
      const [m, f, t] = before.get(id)!;
      near(mouth(b, 's1'), m!, `${id} socket mouth`);
      near(bottom(b, 's1'), f!, `${id} socket bottom`);
      near(bottom(b, 't1'), t!, `${id} top bottom`);
    }
  });

  it('Level the ends refuses, writing nothing, when a shortened foot would cut a hole away', () => {
    s().replaceDocument({ ...createDocument('Level'), boards: [leg({ length: 30, position: [0.123, -14, 0.456], holes: [{ ...SOCKET, station: 0.5 }] })] });
    const doc = s().doc;
    expect(s().levelEnds('L')).toBe('Levelling the ends would cut away a hole — move it or remove it first.');
    expect(s().doc).toBe(doc);
  });
});

describe('Bore leg sockets through the store (angled holes §5)', () => {
  const s = () => useStore.getState();
  const seat = () => worldParts(s().doc).find((b) => b.name === 'Seat')!;

  it('boreLegSockets is one undo entry; a second press changes nothing and pushes none', () => {
    s().replaceDocument(stoolDocument());
    const n = s().past.length;
    expect(s().boreLegSockets(seat().id, 1)).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expect(seat().holes).toHaveLength(4);
    const doc = s().doc;
    expect(s().boreLegSockets(seat().id, 1)).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n + 1);
    s().undo();
    expect(seat().holes).toHaveLength(0);
  });

  it('a refusal writes nothing: the diameter at the leg\'s section', () => {
    s().replaceDocument(stoolDocument());
    const doc = s().doc;
    expect(s().boreLegSockets(seat().id, 1.5)).toBe('The socket must be narrower than Front right.');
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });

  it('a faulted socket among others: the others bored in one entry, the note returned', () => {
    s().replaceDocument(migrateDocument({ ...createDocument('Edge'), boards: [...stoolLegs(),
      createBoard({ name: 'Seat', length: 12.2, width: 14, thickness: 1.5, posture: 'flat', position: [-7, 16, -7] })] }));
    // fu 452: a partial bore is an outcome, not a refusal — `{ note }`, so the panel shows it as a note, never in the alert slot.
    expect(s().boreLegSockets(seat().id, 1)).toEqual({ note: "Front right's socket would run past the length max end — move the leg, or choose a smaller diameter. Back right's socket would run past the length max end — move the leg, or choose a smaller diameter." });
    expect(s().past.length).toBe(1);
    expect(seat().holes).toHaveLength(2);
  });

  it('refused while exploded (inv 47) and mid-gesture', () => {
    s().replaceDocument(stoolDocument());
    const doc = s().doc;
    s().setExplode(0.5);
    expect(s().boreLegSockets(seat().id, 1)).toBeNull();
    expect(s().doc).toBe(doc);
    s().setExplode(0);
    s().beginGesture();
    expect(s().boreLegSockets(seat().id, 1)).toBeNull();
    s().endGesture();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });

  it('a leg moved down 1/64" after boring: boring again replaces its socket in place, one undo entry', () => {
    s().replaceDocument(migrateDocument({ ...createDocument('Down'), boards: [...stoolLegs(), stoolSeat()] }));
    expect(s().boreLegSockets(seat().id, 1)).toBeNull();
    const fr = worldParts(s().doc).find((b) => b.name === 'Front right')!;
    const ids = seat().holes.map((r) => r.id);
    // A gizmo drag (a gesture): unfollowed, so the socket is stale for the button (a typed move carries it, fu 1120 (c)).
    s().beginGesture();
    s().updateBoard(fr.id, { position: [fr.position[0], fr.position[1] - 1 / 64, fr.position[2]] });
    s().endGesture();
    const n = s().past.length;
    expect(s().boreLegSockets(seat().id, 1)).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expect(seat().holes.map((r) => r.id)).toEqual(ids);
  });

  it("one copy's stale replace is refused while another copy still needs the old socket; nothing written", () => {
    // One seat definition placed over two plain stools; after boring, stool 2's Front right moves: copy 2 would replace
    // that socket, copy 1 still needs it.
    const legs1 = stoolLegs();
    const legs2 = stoolLegs().map((b) => ({ ...b, id: `${b.id}-2`, position: [b.position[0] + 30, b.position[1], b.position[2]] as [number, number, number] }));
    s().replaceDocument(migrateDocument({ ...createDocument('Shared'), boards: [...legs1, ...legs2],
      definitions: [{ id: 'd', boards: [stoolSeat()], instances: [], hardware: [] }],
      instances: [
        { id: 'i1', name: 'Stool 1', definition: 'd', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Stool 2', definition: 'd', position: [30, 0, 0], rotation: 0 },
      ] }));
    const seats = () => worldParts(s().doc).filter((b) => b.name === 'Seat');
    expect(s().boreLegSockets(seats()[0]!.id, 1)).toBeNull();
    const fr2 = legs2[0]!;
    const at = worldParts(s().doc).find((b) => b.id === fr2.id)!;
    s().updateBoard(fr2.id, { position: [at.position[0] + 0.25, at.position[1], at.position[2]] });
    const doc = s().doc;
    const n = s().past.length;
    expect(s().boreLegSockets(seats()[1]!.id, 1)).toBe('Its copies stand over different legs (Stool 2 › Seat, Stool 1 › Seat) — make them match, or make this part unique first.');
    expect(s().boreLegSockets(seats()[0]!.id, 1)).toBe('Its copies stand over different legs (Stool 1 › Seat, Stool 2 › Seat) — make them match, or make this part unique first.');
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
  });

  it('a seat placed twice over the same legs is written once, in the definition', () => {
    const parts = [...stoolLegs(), stoolSeat()];
    s().replaceDocument(migrateDocument({ ...createDocument('Two'),
      definitions: [{ id: 'd', boards: parts, instances: [], hardware: [] }],
      instances: [
        { id: 'i1', name: 'Stool 1', definition: 'd', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Stool 2', definition: 'd', position: [30.3, 0, 3.3], rotation: 90 },
      ] }));
    const second = worldParts(s().doc).filter((b) => b.name === 'Seat')[1]!;
    expect(s().boreLegSockets(second.id, 1)).toBeNull();
    expect(s().past.length).toBe(1);
    expect((s().doc.definitions[0]!.boards.find((b) => b.name === 'Seat') as Board).holes).toHaveLength(4);
  });
});

describe('Bore leg sockets tenons the legs through the store (round tenons §6)', () => {
  const s = () => useStore.getState();
  const IN = { display: 'imperial-fractional', precision: 16 } as const;
  const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
  const w = () => worldParts(s().doc);
  const seat = () => w().find((b) => b.name === 'Seat')!;
  const leg = (name: string) => w().find((b) => b.name === name)!;
  const legs = () => w().filter((b) => b.name !== 'Seat');
  const tipY = (b: Board) => toWorld(b, { length: shoulderAt(b, { end: 'max', length: 0 }), width: b.width / 2, thickness: b.thickness / 2 })[1];
  const clean = () => checkDesign(flatDocument(s().doc), NO_LIMITS).map((v) => `${v.kind}:${v.parts.join(',')}`);
  /** Every leg fitted: one built top tenon, the tip's centre in the seat's top, seated (four joints). */
  const expectFitted = () => {
    for (const b of legs()) {
      expect(builtTenons(b).map((t) => t.end), b.name).toEqual(['max']);
      expect(Math.abs(tipY(b) - (seat().position[1] + seat().thickness)), b.name).toBeLessThanOrEqual(1e-9);
    }
    expect(tenonJoints(flatDocument(s().doc))).toHaveLength(legs().length);
  };

  it('the stool: ONE undo entry fits four sockets and four tenons, each linked Shape written once; again: no entry', () => {
    s().replaceDocument(stoolDocument());
    const n = s().past.length;
    expect(s().boreLegSockets(seat().id, 1, true)).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expect(seat().holes).toHaveLength(4);
    expect(s().doc.shapes).toHaveLength(2);
    for (const sh of s().doc.shapes) expect(sh.tenons, sh.id).toHaveLength(1);
    expectFitted();
    expect(clean()).toEqual([]);
    const doc = s().doc;
    expect(s().boreLegSockets(seat().id, 1, true)).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n + 1);
    s().undo();
    expect(seat().holes).toHaveLength(0);
    for (const b of legs()) expect('tenons' in b, b.name).toBe(false);
    for (const sh of s().doc.shapes) expect(sh.length).toBe(17);
  });

  it('checkbox off: the sockets only; no leg is touched', () => {
    s().replaceDocument(stoolDocument());
    const shapes = s().doc.shapes;
    expect(s().boreLegSockets(seat().id, 1, false)).toBeNull();
    expect(seat().holes).toHaveLength(4);
    expect(s().doc.shapes).toBe(shapes);
    // Then on: the same sockets kept (found already bored), the tenons fitted to them, one more entry.
    const holes = seat().holes;
    expect(s().boreLegSockets(seat().id, 1, true)).toBeNull();
    expect(seat().holes).toBe(holes);
    expect(s().past.length).toBe(2);
    expectFitted();
  });

  it('a rake edit on a fitted leg follows (fu 436 + 448): one entry re-levels it and re-bores its socket (ids kept), clean', () => {
    s().replaceDocument(stoolDocument());
    s().boreLegSockets(seat().id, 1, true);
    const fr = leg('Front right');
    const socket = seat().holes.find((r) => isSocketOf(seat(), r, fr))!;
    const tenon = fr.tenons![0]!;
    const n = s().past.length;
    expect(s().setLean([fr.id], { rake: 10 }, { keepSign: true })).toBeNull();
    expect(s().past.length).toBe(n + 1);
    // The follow: the leg still found (its tip level at the seat), its socket in the SAME row, its tenon untouched and fitting.
    const fr2 = leg('Front right');
    expect(legsUnder(w(), seat()).map((b) => b.name)).toContain('Front right');
    expect(isSocketOf(seat(), seat().holes.find((r) => r.id === socket.id)!, fr2)).toBe(true);
    expect(seat().holes).toHaveLength(4);
    expect(fr2.tenons!.map((t) => t.id)).toEqual([tenon.id]); // re-fitted (it was fitted before), its id kept
    expect(staleTenonOf(seat(), fr2)).toBeNull();
    // Boring again changes nothing (inv 4): the follow's socket and fit are exactly the button's.
    expect(s().boreLegSockets(seat().id, 1, true)).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expectFitted();
    expect(clean()).toEqual([]);
  });

  it('T9a: the seat LOWERED 1/2" under fitted legs, then again: one entry shortens every leg, socket and tenon ids kept, clean', () => {
    s().replaceDocument(stoolDocument());
    expect(s().boreLegSockets(seat().id, 1, true)).toBeNull();
    const socketOf = new Map(legs().map((b) => [b.id, seat().holes.find((r) => isSocketOf(seat(), r, b))!.id]));
    const tenonOf = new Map(legs().map((b) => [b.id, b.tenons![0]!.id]));
    const lengthOf = new Map(legs().map((b) => [b.id, b.length]));
    // fu 1117: a typed seat move now carries its legs; a gizmo drag (a gesture) does not, so it still leaves them for the button.
    s().beginGesture();
    s().updateBoard(seat().id, { position: [-7, 15.5, -7] });
    s().endGesture();
    for (const b of legs()) expect(tipY(b) - 17, b.name).toBeGreaterThan(1 / 32);
    expect(legsUnder(w(), seat())).toHaveLength(4);
    const n = s().past.length;
    expect(s().boreLegSockets(seat().id, 1, true)).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expect(seat().holes.map((r) => r.id).sort()).toEqual([...socketOf.values()].sort());
    for (const b of legs()) {
      expect(b.length, b.name).toBeLessThan(lengthOf.get(b.id)!);
      expect(b.tenons!.map((t) => t.id), b.name).toEqual([tenonOf.get(b.id)]);
      expect(isSocketOf(seat(), seat().holes.find((r) => r.id === socketOf.get(b.id))!, b), b.name).toBe(true);
    }
    expectFitted();
    expect(clean()).toEqual([]);
    const doc = s().doc;
    expect(s().boreLegSockets(seat().id, 1, true)).toBeNull();
    expect(s().doc).toBe(doc);
  });

  it('Level the ends refusing for one leg refuses the whole action, verbatim: nothing written, no entry, no socket', () => {
    const legs0 = stoolLegs();
    const chamfer: AngleCut = { id: 'ch', kind: 'chamfer', face: 'length', from: 'max', along: 'width', alongFrom: 'max', points: [[0, 0.125], [0.125, 0]] };
    s().replaceDocument(migrateDocument({ ...createDocument('Chamfer'), boards: [{ ...legs0[0]!, angleCuts: [...legs0[0]!.angleCuts, chamfer] },
      ...legs0.slice(1), stoolSeat()] }));
    expect(legsUnder(w(), seat())).toHaveLength(4);
    const doc = s().doc;
    expect(s().boreLegSockets(seat().id, 1, true)).toBe(LEVEL_TOP_CUT);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
    expect(seat().holes).toHaveLength(0);
  });

  it('Review Focus 4: two stools sharing one leg Shape, seats of different thickness: refused naming both, nothing written', () => {
    const legs1 = migrateDocument({ ...createDocument('L'), boards: stoolLegs() }).boards as Board[];
    const legs2 = legs1.map((b) => ({ ...b, id: `${b.id}-2`, position: [b.position[0] + 30, b.position[1], b.position[2]] as [number, number, number] }));
    const { id: _i, name: _n, position: _p, rotation: _r, ...shared } = legs1[0]!;
    const user = (b: Board) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'leg' });
    s().replaceDocument(migrateDocument({ ...createDocument('Two stools'), shapes: [{ id: 'leg', ...shared } as Shape],
      boards: [user(legs1[0]!), ...legs1.slice(1), user(legs2[0]!), ...legs2.slice(1),
        stoolSeat(), { ...stoolSeat(), name: 'Seat 2', thickness: 2.5, position: [23, 16, -7] }] as Board[] }));
    const doc = s().doc;
    expect(s().boreLegSockets(seat().id, 1, true)).toBe('Front right and Front right (1) are copies of one leg but would take different tenons — stand them alike, or unlink one or make it unique first. To bore the sockets alone, clear "Tenon the legs".');
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });

  it('⚠️ four legs on ONE Shape, two MIRRORED users: one entry fits all four; the world tenon ends, then the check', () => {
    const [fr, fl, bl, br] = migrateDocument({ ...createDocument('L'), boards: stoolLegs() }).boards as [Board, Board, Board, Board];
    const { id: _i, name: _n, position: _p, rotation: _r, ...shared } = fr;
    const user = (b: Board, mirrored: boolean) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'leg', ...(mirrored ? { mirrored: true } : {}) });
    s().replaceDocument(migrateDocument({ ...createDocument('Mirrored'), shapes: [{ id: 'leg', ...shared } as Shape],
      boards: [user(fr, false), user(fl, true), user(bl, false), user(br, true), stoolSeat()] as Board[] }));
    expect(s().boreLegSockets(seat().id, 1, true)).toBeNull();
    expect(s().past.length).toBe(1);
    expect(s().doc.shapes).toHaveLength(1);
    expect(s().doc.shapes[0]!.tenons).toHaveLength(1);
    for (const b of legs()) expect(b.tenons!.map((t) => t.end), b.name).toEqual(['max']);
    expectFitted();
    expect(clean()).toEqual([]);
  });

  it('Level the ends on a tenoned top levels the tip and KEEPS the tenon; a fault it causes is kept and noted, never refused', () => {
    // A leaning leg with a SQUARE top and a 1/8" top tenon: fault-free square; levelling cuts the tip's miter deeper than
    // the shoulder at the downhill corner.
    const lean = { x: slopeOf(12), z: slopeOf(8), face: 'width' as const };
    const t = { id: 't1', end: 'max' as const, diameter: 1, length: 0.125 };
    s().replaceDocument(migrateDocument({ ...createDocument('Level'), boards: [createBoard({ id: 'L', name: 'Leg', length: 16, width: 1.5,
      thickness: 1.5, posture: 'upright', position: [0, 0, 0], lean, tenons: [t] })] }));
    expect(tenonFaults(leg('Leg'), t)).toEqual([]);
    expect(s().levelEnds('L')).toBeNull();
    const b = leg('Leg');
    expect(isLevelled(b, IN)).toBe(true);
    expect(b.tenons).toEqual([t]);
    const faults = tenonFaults(b, b.tenons![0]!);
    expect(faults.map((f) => f.kind)).toEqual(['cut-reaches-shoulder']);
    // Noted: the bench line carries it (`— check:`), the Round tenons section's kept-fault note reads the same decider.
    expect(tenonLine(b, b.tenons![0]!, IN)).toMatch(/ — check: The end's cut reaches the shoulder — lengthen the tenon\.$/);
  });
});

describe('round tenons in copies (round tenons spec §3.1, inv 33)', () => {
  const T = { id: 't1', end: 'max' as const, diameter: 0.75, length: 1 };
  const setup = (boards: Board[]) => {
    useStore.setState({ doc: { ...createDocument('T'), boards }, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0 });
  };
  const s = () => useStore.getState();

  it('duplicateBoards re-mints tenon ids', () => {
    setup([createBoard({ id: 'r', name: 'Rung', length: 18, width: 1.5, thickness: 1.5, tenons: [T] })]);
    s().duplicateBoards(['r']);
    const copy = s().doc.boards[1] as Board;
    expect(copy.tenons).toHaveLength(1);
    expect(copy.tenons![0]!.id).not.toBe(T.id);
    expect({ ...copy.tenons![0]!, id: T.id }).toEqual(T);
    expect(copy.tenons![0]).not.toBe((s().doc.boards[0] as Board).tenons![0]);
  });

  it('a tenon-free part\'s copy has no tenons key', () => {
    setup([createBoard({ id: 'r', name: 'Rung' })]);
    s().duplicateBoards(['r']);
    expect('tenons' in s().doc.boards[1]!).toBe(false);
  });
});

describe('counterbores and countersinks on hole rows (counterbores §3.2, §7)', () => {
  const s = () => useStore.getState();
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
  const side = (over: Partial<Board> = {}) =>
    createBoard({ id: 'P', name: 'Side', length: 30, width: 12, thickness: 0.75, posture: 'flat', position: [0, 0, 0], ...over });
  const ROW = { id: 'r1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.6 as number | 'through', along: 'length' as const, alongFrom: 'min' as const, station: 6, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 4 };
  const bare = (r: Record<string, unknown>) => { const { id: _id, ...x } = r; return x as never; };
  const CB = { head: 'counterbore', headDiameter: 0.5, headDepth: 0.25 };
  const refused = (next: Record<string, unknown>, want: string, base: Record<string, unknown> = ROW) => {
    s().replaceDocument({ ...createDocument('Head'), boards: [side({ holes: [base as never] })] });
    const doc = s().doc;
    const n = s().past.length;
    expect(s().updateHoleRow('P', 'r1', bare({ ...base, ...next }))).toBe(want);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(n);
  };

  it('copy is verbatim', () => {
    expect(HEAD_NOT_WIDER).toBe('The counterbore or countersink must be wider than the hole.');
    expect(HEAD_TOO_DEEP).toBe('The counterbore or countersink must be shallower than the hole.');
    expect(HEAD_ON_TILT).toBe("A tilted hole can't take a counterbore or countersink yet.");
    expect(TILT_ON_HEAD).toBe('Remove the counterbore or countersink before tilting the hole.');
  });
  it('updateHoleRow refuses a bore widened to its head', () => {
    refused({ diameter: 0.5 }, HEAD_NOT_WIDER, { ...ROW, ...CB });
  });
  it('refuses a blind depth at or under the head', () => {
    refused({ depth: 0.25 }, HEAD_TOO_DEEP, { ...ROW, ...CB });
    refused({ depth: 0.2 }, HEAD_TOO_DEEP, { ...ROW, ...CB });
  });
  it('refuses a head on a tilted row (HEAD_ON_TILT) and a tilt on a headed row (TILT_ON_HEAD)', () => {
    refused({ ...CB }, HEAD_ON_TILT, { ...ROW, tiltAlong: slopeOf(10) });
    refused({ tiltAlong: slopeOf(10) }, TILT_ON_HEAD, { ...ROW, ...CB });
  });
  it('addHoleRows refuses an illegal or tilted head before any change', () => {
    s().replaceDocument({ ...createDocument('Head'), boards: [side()] });
    const doc = s().doc;
    expect(s().addHoleRows('P', [bare({ ...ROW, head: 'counterbore', headDiameter: 0.2, headDepth: 0.1 })])).toBe(HEAD_NOT_WIDER);
    expect(s().addHoleRows('P', [bare({ ...ROW, ...CB, tiltAlong: slopeOf(10) })])).toBe(HEAD_ON_TILT);
    expect(s().doc).toBe(doc);
  });
  it('a head set to undefined leaves no key, and the row equals the headless original', () => {
    s().replaceDocument({ ...createDocument('Head'), boards: [side({ holes: [ROW] })] });
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, ...CB }))).toBeNull();
    expect(occ('P').holes[0]).toMatchObject(CB);
    const n = s().past.length;
    const none = { head: undefined, headDiameter: undefined, headDepth: undefined, headAngle: undefined };
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, ...none }))).toBeNull();
    const r = occ('P').holes[0]!;
    for (const k of ['head', 'headDiameter', 'headDepth', 'headAngle']) expect(k in r, k).toBe(false);
    expect(sameHoleRow(r, bare(ROW))).toBe(true);
    expect(s().past.length).toBe(n + 1);
    // a no-op edit with explicit undefined keys pushes no entry
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, ...none }))).toBeNull();
    expect(s().past.length).toBe(n + 1);
  });
  it('an add with undefined head keys stores none', () => {
    s().replaceDocument({ ...createDocument('Head'), boards: [side()] });
    expect(s().addHoleRows('P', [bare({ ...ROW, head: undefined, headDiameter: undefined })])).toBeNull();
    expect('head' in occ('P').holes[0]!).toBe(false);
    expect('headDiameter' in occ('P').holes[0]!).toBe(false);
  });
  it('a resize that faults a through counterbore is not refused and the fault is noted', () => {
    const through = { ...ROW, depth: 'through' as const, head: 'counterbore', headDiameter: 0.5, headDepth: 0.5 };
    s().replaceDocument({ ...createDocument('Head'), boards: [side({ thickness: 1, holes: [through as never] })] });
    expect(s().updateBoard('P', { thickness: 0.4 })).toBeUndefined();
    const b = occ('P');
    expect(b.thickness).toBe(0.4);
    expect(holeFaults(b, b.holes[0]!).some((f) => f.kind === 'too-deep')).toBe(true);
  });
  it('a linked part\'s head shows on every user', () => {
    const sh = { id: 's1', ...sharedOf(side({ holes: [ROW] })) };
    s().replaceDocument({
      ...createDocument('Head'), shapes: [sh],
      boards: [{ id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' }, { id: 'b', name: 'B', position: [40, 0, 0], rotation: 0, shape: 's1' }] as never,
    });
    expect(s().updateHoleRow('a', 'r1', bare({ ...ROW, ...CB }))).toBeNull();
    expect(occ('b').holes[0]).toMatchObject(CB);
    expect(s().doc.shapes[0]!.holes[0]).toMatchObject(CB);
  });
});

describe('updateHoleRows (cam-and-bolt spec §4.3)', () => {
  const s = () => useStore.getState();
  const rowsOf = () => (s().doc.boards[0] as Board).holes;
  const bare = (r: HoleRow) => { const { id: _id, ...x } = r; return x; };
  const setup = () => s().replaceDocument({ ...createDocument('Cam'), boards: [camPart({ id: 'P' })] });
  it('replaces every edited row in ONE undo entry', () => {
    setup();
    const before = s().past.length;
    expect(s().updateHoleRows('P', [
      { rowId: 'cam', next: { ...bare(CAM), station: 2 } }, { rowId: 'bolt', next: { ...bare(BOLT), station: 2 } },
    ])).toBeNull();
    expect(rowsOf().map((r) => r.station)).toEqual([2, 2]);
    expect(s().past.length).toBe(before + 1);
    s().undo();
    expect(rowsOf().map((r) => r.station)).toEqual([CAM.station, BOLT.station]);
  });
  it('pushes nothing when every row is a no-op, and skips a no-op row', () => {
    setup();
    const before = s().past.length;
    expect(s().updateHoleRows('P', [{ rowId: 'cam', next: bare(CAM) }, { rowId: 'bolt', next: bare(BOLT) }])).toBeNull();
    expect(s().past.length).toBe(before);
    s().updateHoleRows('P', [{ rowId: 'cam', next: bare(CAM) }, { rowId: 'bolt', next: { ...bare(BOLT), station: 2 } }]);
    expect(rowsOf().map((r) => r.station)).toEqual([CAM.station, 2]);
  });
  it('refuses all when one row refuses, changing nothing', () => {
    setup();
    const before = s().past.length;
    expect(s().updateHoleRows('P', [
      { rowId: 'cam', next: { ...bare(CAM), station: 2 } }, { rowId: 'bolt', next: { ...bare(BOLT), tiltAlong: Number.NaN } },
    ])).toBe(HOLE_TILT_PAST_BOUND);
    expect(rowsOf().map((r) => r.station)).toEqual([CAM.station, BOLT.station]);
    expect(s().past.length).toBe(before);
  });
});

// Review R2: gesture ownership (V4, S8) and what a gizmo drag may round (D5).
describe('mid-gesture gates and the moved-axes rule (review R2)', () => {
  const s = () => useStore.getState();

  // MUTATE: drop setTool's gesturing gate — red.
  it('setTool is refused mid-gesture (V4: the camera stayed locked after M during a drag)', () => {
    s().beginGesture();
    s().setTool('move');
    expect(s().tool).toBe('select');
    s().endGesture();
    s().setTool('move');
    expect(s().tool).toBe('move');
  });

  it('removeGuides and removeDimension are refused mid-gesture (S8)', () => {
    s().replaceDocument({ ...createDocument('T'), guides: [{ id: 'g1', at: [1, 0, 0] }] });
    s().beginGesture();
    s().removeGuides(['g1']);
    expect(s().doc.guides).toHaveLength(1);
    s().endGesture();
    s().removeGuides(['g1']);
    expect(s().doc.guides).toHaveLength(0);
  });

  it('setDocumentName to the same name writes nothing (no empty undo entry)', () => {
    s().setDocumentName('Test');
    expect(s().past).toHaveLength(0);
  });

  // MUTATE: ignore `moved` in moveGroupTo — the off-grid y and z are pulled onto the grid; red.
  it('moveGroupTo leaves an axis the drag did not move exactly where it was, off the grid', () => {
    s().replaceDocument({
      ...createDocument('T'),
      boards: [createBoard({ id: 'a', position: [0.01, 0.03, 0.27] }), createBoard({ id: 'b', position: [30.01, 0.03, 0.27] })],
    });
    s().moveGroupTo(['a', 'b'], [2.3, 0.03, 0.27], [true, false, false]);
    const a = worldParts(s().doc).find((p) => p.id === 'a')!;
    expect(a.position[1]).toBe(0.03);
    expect(a.position[2]).toBe(0.27);
    expect(a.position[0]).not.toBe(0.01);
  });

  // MUTATE: dragTarget ignoring `moved` — red.
  it('dragTarget keeps an unmoved axis exactly, and rounds the moved one as before', () => {
    const start = [0.01, 0.03, 0.27];
    const raw = [2.3, 0.03, 0.27];
    const to = dragTarget(start, raw, createDocument('x').units, false, [true, false, false]);
    expect(to[1]).toBe(0.03);
    expect(to[2]).toBe(0.27);
    expect(to[0]).toBe(dragTarget(start, raw, createDocument('x').units, false)[0]);
  });
});
