import { worldParts, flatDocument, onEdgeToV12, mirrorFeatures, sharedOf } from './document';
import { chiralAll } from './sweepFixtures';
import {
  createBoard, createDocument, createGuide, migrateDocument, validateShapes, DocumentError, CURRENT_VERSION,
} from './document';
import { boardExtents, boardCenter, reorientedPosition, axisDimensions, boardsBounds, spanToWorldOffset } from './geometry';
import { buildCutList } from './cutlist';
import type { Board, Posture, Rotation } from './types';
import type { Cut } from './document';
import { pocketCells, FLUSH_EPSILON, cutRegion } from './cuts';
import { worldSolids } from './designCheck';
import { chiralPart, sameSet } from './turnFixtures';
import { bowCurve, curveKindChoice } from './curves';

describe('axisDimensions', () => {
  const b = (posture: Posture, rotation: Rotation) =>
    createBoard({ posture, rotation });

  it('flat puts the thickness up', () => {
    expect(axisDimensions(b('flat', 0))).toEqual(['length', 'thickness', 'width']);
    expect(axisDimensions(b('flat', 90))).toEqual(['width', 'thickness', 'length']);
  });

  it('on edge puts the width up', () => {
    expect(axisDimensions(b('on-edge', 0))).toEqual(['length', 'width', 'thickness']);
    expect(axisDimensions(b('on-edge', 90))).toEqual(['thickness', 'width', 'length']);
  });

  it('upright puts the length up — the case v2 could not express at all', () => {
    expect(axisDimensions(b('upright', 0))).toEqual(['width', 'length', 'thickness']);
    expect(axisDimensions(b('upright', 90))).toEqual(['thickness', 'length', 'width']);
  });

  it('reaches all six ways three dimensions can be assigned to three axes', () => {
    const seen = new Set<string>();
    for (const posture of ['flat', 'on-edge', 'upright'] as const) {
      for (const rotation of [0, 90] as const) {
        seen.add(axisDimensions(b(posture, rotation)).join(','));
      }
    }
    expect(seen.size).toBe(6);
  });
});

describe('boardExtents', () => {
  const base = createBoard({ length: 36, width: 9, thickness: 0.75 });

  // These four are v2's table, verbatim. They are the evidence that the posture
  // rule generalises what v2 did rather than replacing it — if any of them
  // moves, every document ever saved changes shape.
  it('lies flat, unrotated: length on X, thickness on Y, width on Z', () => {
    expect(boardExtents({ ...base, posture: 'flat', rotation: 0 })).toEqual([36, 0.75, 9]);
  });

  it('lies flat, rotated 90: width on X, thickness on Y, length on Z', () => {
    expect(boardExtents({ ...base, posture: 'flat', rotation: 90 })).toEqual([9, 0.75, 36]);
  });

  it('stands on edge, unrotated: length on X, width on Y, thickness on Z', () => {
    expect(boardExtents({ ...base, posture: 'on-edge', rotation: 0 })).toEqual([36, 9, 0.75]);
  });

  it('stands on edge, rotated 90: thickness on X, width on Y, length on Z', () => {
    expect(boardExtents({ ...base, posture: 'on-edge', rotation: 90 })).toEqual([0.75, 9, 36]);
  });

  it('stands upright: the length is vertical, which is what makes a leg', () => {
    expect(boardExtents({ ...base, posture: 'upright', rotation: 0 })).toEqual([9, 36, 0.75]);
    expect(boardExtents({ ...base, posture: 'upright', rotation: 90 })).toEqual([0.75, 36, 9]);
  });
});

describe('boardCenter', () => {
  it('is the min-corner plus half the extents', () => {
    const b = createBoard({
      length: 36, width: 9, thickness: 0.75,
      position: [10, 0, 5], posture: 'flat', rotation: 0,
    });
    expect(boardCenter(b)).toEqual([10 + 18, 0 + 0.375, 5 + 4.5]);
  });

  it('keeps the min-corner fixed when orientation changes', () => {
    const flat = createBoard({ length: 36, width: 9, thickness: 0.75, position: [2, 3, 4] });
    const stood = { ...flat, posture: 'on-edge' as const };
    // The corner is unchanged; only the extents (and thus the center) move.
    expect(flat.position).toEqual(stood.position);
    expect(boardCenter(flat)).not.toEqual(boardCenter(stood));
  });
});

describe('createBoard', () => {
  it('applies woodworking defaults', () => {
    const b = createBoard();
    expect(b.thickness).toBe(0.75);
    expect(b.width).toBe(5.5);
    expect(b.length).toBe(24);
    expect(b.position).toEqual([0, 0, 0]);
    expect(b.rotation).toBe(0);
    expect(b.posture).toBe('flat');
    expect(b.grain).toBe('length');
    expect(b.material).toBe('pine');
  });

  it('generates a unique id each call', () => {
    expect(createBoard().id).not.toBe(createBoard().id);
  });

  it('honours overrides', () => {
    expect(createBoard({ name: 'Shelf', length: 23.25 }).length).toBe(23.25);
  });
});

describe('createDocument', () => {
  it('stamps the current version and 1/16 precision', () => {
    const doc = createDocument('Bookshelf');
    expect(doc.version).toBe(CURRENT_VERSION);
    expect(doc.name).toBe('Bookshelf');
    expect(doc.units).toEqual({ display: 'imperial-fractional', precision: 16 });
    expect(doc.boards).toEqual([]);
  });
});

describe('migrateDocument', () => {
  it('round-trips a document through JSON unchanged', () => {
    const doc = createDocument('Table');
    doc.boards.push(createBoard({ name: 'Leg' }));
    expect(migrateDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  it.each<[unknown, string]>([
    [null, 'not an object'],
    ['a string', 'not an object'],
    [{}, 'missing version'],
    [{ version: 1 }, 'boards'],
    [{ version: 1, boards: 'nope' }, 'boards'],
    [{ version: 1, boards: [{ id: 'x' }] }, 'board'],
  ])('rejects malformed input %j', (raw) => {
    expect(() => migrateDocument(raw)).toThrow(DocumentError);
  });

  it('refuses a document from a future version by name', () => {
    const future = { ...createDocument(), version: CURRENT_VERSION + 1 };
    expect(() => migrateDocument(future)).toThrow(/newer version of Sloyd/i);
  });

  it('rejects non-positive dimensions', () => {
    const doc = createDocument();
    doc.boards.push({ ...createBoard(), thickness: 0 });
    expect(() => migrateDocument(JSON.parse(JSON.stringify(doc)))).toThrow(DocumentError);
  });

  it('fills a missing name and unknown material with defaults', () => {
    const raw = {
      version: 1,
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [{ ...createBoard(), material: 'unobtanium' }],
    };
    const doc = migrateDocument(raw);
    expect(doc.name).toBe('Untitled');
    expect(worldParts(doc)[0].material).toBe('pine');
  });

  it.each(['toString', 'constructor', '__proto__'])(
    'treats an INHERITED key (%s) as an unknown material, not a material',
    (material) => {
      const raw = {
        version: 1,
        units: { display: 'imperial-fractional', precision: 16 },
        boards: [{ ...createBoard(), material }],
      };
      expect(worldParts(migrateDocument(raw))[0].material).toBe('pine');
    },
  );

  it('deduplicates board names, first occurrence keeping its name', () => {
    const raw = {
      version: 1,
      name: 'Bench',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [
        { name: 'Leg', length: 24, width: 3, thickness: 3, position: [0, 0, 0] },
        { name: 'Leg', length: 24, width: 3, thickness: 3, position: [0, 0, 6] },
        { name: 'Leg', length: 24, width: 3, thickness: 3, position: [0, 0, 12] },
      ],
    };
    expect(worldParts(migrateDocument(raw)).map((b) => b.name))
      .toEqual(['Leg', 'Leg (1)', 'Leg (2)']);
  });

  it('leaves already-unique names untouched', () => {
    const raw = {
      version: 1,
      name: 'Bench',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [
        { name: 'Leg', length: 24, width: 3, thickness: 3, position: [0, 0, 0] },
        { name: 'Apron', length: 40, width: 4, thickness: 0.75, position: [0, 0, 6] },
      ],
    };
    expect(worldParts(migrateDocument(raw)).map((b) => b.name)).toEqual(['Leg', 'Apron']);
  });

  it('deduplicates the names it substitutes for blank ones', () => {
    // validateBoard turns a blank name into 'Board'; two blanks must not
    // both come out as 'Board'.
    const raw = {
      version: 1,
      name: 'Bench',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [
        { name: '', length: 24, width: 3, thickness: 3, position: [0, 0, 0] },
        { length: 24, width: 3, thickness: 3, position: [0, 0, 6] },
      ],
    };
    expect(worldParts(migrateDocument(raw)).map((b) => b.name)).toEqual(['Board', 'Board (1)']);
  });

  it('deduplicates the names it substitutes for whitespace-only ones', () => {
    // A whitespace-only name is not "truthy-empty" but must still be treated
    // as blank: trimmed to nothing, then substituted, then deduped — not
    // stored as '' or leaked into a leading-space " (1)".
    const raw = {
      version: 1,
      name: 'Bench',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [
        { name: '   ', length: 24, width: 3, thickness: 3, position: [0, 0, 0] },
        { name: '  ', length: 24, width: 3, thickness: 3, position: [0, 0, 6] },
      ],
    };
    expect(worldParts(migrateDocument(raw)).map((b) => b.name)).toEqual(['Board', 'Board (1)']);
  });
});

describe('validateBoard posture and grain fallbacks', () => {
  // Every migration test above hands the validator an already-legal posture,
  // so the 'flat' fallback (and grain's 'length' fallback) could be changed to
  // anything and the suite would stay green — and that fallback is the entire
  // load-bearing assumption behind the migration-ordering invariant (v2->v3
  // relies on validateBoard falling back to 'flat' for a v1 board that never
  // had a posture at all). These pin the fallback values directly.
  function rawBoard(overrides: Record<string, unknown>) {
    return {
      version: CURRENT_VERSION,
      name: 'Doc',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [{ ...createBoard(), ...overrides }],
    };
  }

  it('falls back an unrecognised posture to flat', () => {
    const doc = migrateDocument(rawBoard({ posture: 'sideways' }));
    expect(worldParts(doc)[0].posture).toBe('flat');
  });

  it('falls back a missing posture to flat', () => {
    const raw = rawBoard({});
    delete (raw.boards[0] as Record<string, unknown>).posture;
    expect(worldParts(migrateDocument(raw))[0].posture).toBe('flat');
  });

  it('falls back an unrecognised grain to length', () => {
    const doc = migrateDocument(rawBoard({ grain: 'sideways' }));
    expect(worldParts(doc)[0].grain).toBe('length');
  });

  it('falls back a missing grain to length', () => {
    const raw = rawBoard({});
    delete (raw.boards[0] as Record<string, unknown>).grain;
    expect(worldParts(migrateDocument(raw))[0].grain).toBe('length');
  });

  // 'Through thickness' is meaningless for a sheet good — plywood's grain is
  // its face-veneer direction, which always lies in the sheet plane. The
  // panel never offers it for plywood/MDF, but a hand-edited or older file
  // could still carry it, so validateBoard normalises rather than throwing.
  // This is a normalisation in the family of the name/material fallbacks
  // above, not a migration — CURRENT_VERSION does not change for it.
  it('normalises a sheet good carrying grain: thickness to length', () => {
    const doc = migrateDocument(rawBoard({ material: 'plywood', grain: 'thickness' }));
    expect(worldParts(doc)[0].grain).toBe('length');
  });

  it('normalises MDF carrying grain: thickness to length too', () => {
    const doc = migrateDocument(rawBoard({ material: 'mdf', grain: 'thickness' }));
    expect(worldParts(doc)[0].grain).toBe('length');
  });

  it('leaves solid wood carrying grain: thickness alone', () => {
    const doc = migrateDocument(rawBoard({ material: 'oak', grain: 'thickness' }));
    expect(worldParts(doc)[0].grain).toBe('thickness');
  });
});

describe('migrateDocument, v1 to v2', () => {
  const v1 = (rotation: number) => ({
    version: 1,
    name: 'Old',
    units: { display: 'imperial-fractional', precision: 16 },
    boards: [{
      id: 'b1', name: 'Leg', length: 24, width: 5.5, thickness: 0.75,
      position: [1, 2, 3], rotation, standing: false, material: 'pine',
    }],
  });

  it('folds 180 to 0', () => {
    expect(worldParts(migrateDocument(v1(180)))[0].rotation).toBe(0);
  });

  it('folds 270 to 90, not to 0', () => {
    // The regression this pins is an ordering one. validateBoard falls back to
    // 0 for any rotation outside VALID_ROTATIONS, which is now [0, 90] — so a
    // fold that ran after validation would turn every saved 270 board a quarter
    // turn the wrong way, and unlike 0-vs-180 that is a different shape.
    expect(worldParts(migrateDocument(v1(270)))[0].rotation).toBe(90);
  });

  it('does not move the boards it folds', () => {
    const folded = worldParts(migrateDocument(v1(270)))[0];
    expect(folded.position).toEqual([1, 2, 3]);
    expect(boardExtents(folded)).toEqual([5.5, 0.75, 24]);
  });

  it('stamps the current version', () => {
    expect(migrateDocument(v1(180)).version).toBe(CURRENT_VERSION);
  });

  it('leaves an unrecognised rotation to validateBoard, which falls back to 0', () => {
    expect(worldParts(migrateDocument(v1(45)))[0].rotation).toBe(0);
  });

  it('rejects a junk board entry rather than crashing inside the fold', () => {
    expect(() => migrateDocument({ ...v1(180), boards: [null] })).toThrow(DocumentError);
  });

  it('passes a v2 document through untouched', () => {
    const v2 = { ...v1(90), version: 2 };
    expect(worldParts(migrateDocument(v2))[0].rotation).toBe(90);
  });
});

describe('migrateDocument, v2 to v3', () => {
  const v2 = (standing: boolean) => ({
    version: 2,
    name: 'Old',
    units: { display: 'imperial-fractional', precision: 16 },
    boards: [{
      id: 'b1', name: 'Leg', length: 24, width: 5.5, thickness: 0.75,
      position: [1, 2, 3], rotation: 0, standing, material: 'pine',
    }],
  });

  it('maps a flat board to the flat posture', () => {
    expect(worldParts(migrateDocument(v2(false)))[0].posture).toBe('flat');
  });

  it('maps a standing board to on-edge, not flat', () => {
    // validateBoard's posture fallback is 'flat', so a board that reached it
    // without this step would lie down — a different shape on screen.
    expect(worldParts(migrateDocument(v2(true)))[0].posture).toBe('on-edge');
  });

  it('gives every migrated board grain along its length', () => {
    expect(worldParts(migrateDocument(v2(true)))[0].grain).toBe('length');
  });

  it('moves nothing and changes no extents', () => {
    const board = worldParts(migrateDocument(v2(true)))[0];
    expect(board.position).toEqual([1, 2, 3]);
    expect(boardExtents(board)).toEqual([24, 5.5, 0.75]);
  });

  it('drops the old field', () => {
    expect('standing' in worldParts(migrateDocument(v2(true)))[0]).toBe(false);
  });

  it('stamps the current version', () => {
    expect(migrateDocument(v2(false)).version).toBe(CURRENT_VERSION);
  });
});

describe('migrateDocument chains v1 all the way to v3', () => {
  // The promise CLAUDE.md has made since v1 — that upgrades step forward one
  // version at a time — was never exercised until there were two steps. A v1
  // board must have its rotation folded BEFORE it gains a posture.
  const v1chain = {
    version: 1,
    name: 'Ancient',
    units: { display: 'imperial-fractional', precision: 16 },
    boards: [{
      id: 'b1', name: 'Rail', length: 24, width: 5.5, thickness: 0.75,
      position: [0, 0, 0], rotation: 270, standing: true, material: 'oak',
    }],
  };

  it('folds the rotation and then adds the posture', () => {
    const board = worldParts(migrateDocument(v1chain))[0];
    expect(board.rotation).toBe(90);
    expect(board.posture).toBe('on-edge');
    expect(board.grain).toBe('length');
  });

  it('lands on the shape v1 drew', () => {
    // v1 drew a 270-rotated standing board as [thickness, width, length].
    expect(boardExtents(worldParts(migrateDocument(v1chain))[0])).toEqual([0.75, 5.5, 24]);
  });
});

describe('migrateDocument version gate', () => {
  const withVersion = (version: unknown) => ({
    version, name: 'x', units: { display: 'imperial-fractional', precision: 16 }, boards: [],
  });

  it('rejects version 0', () => {
    expect(() => migrateDocument(withVersion(0))).toThrow(DocumentError);
  });

  it('rejects a fractional version', () => {
    expect(() => migrateDocument(withVersion(0.5))).toThrow(DocumentError);
  });

  it('rejects a negative version', () => {
    expect(() => migrateDocument(withVersion(-1))).toThrow(DocumentError);
  });

  it('still names a future version in its message', () => {
    expect(() => migrateDocument(withVersion(CURRENT_VERSION + 1)))
      .toThrow(/newer version of Sloyd/i);
  });

  it('still reports a missing version distinctly', () => {
    expect(() => migrateDocument({})).toThrow(/missing a version/i);
  });
});

describe('reorientedPosition', () => {
  // The board from the bug report: a 24 x 5-1/2 that jumped sideways when it turned.
  const base = createBoard({
    length: 24, width: 5.5, thickness: 0.75, position: [10, 0, 4],
  });
  const centreXZ = (b: Board) => {
    const c = boardCenter(b);
    return [c[0], c[2]];
  };

  it('keeps the footprint centred when a flat board turns', () => {
    const position = reorientedPosition(base, { rotation: 90 });
    expect(centreXZ({ ...base, rotation: 90, position }))
      .toEqual(centreXZ(base));
  });

  it('computes that turn as a concrete corner', () => {
    // extents 24 x 3/4 x 5-1/2 become 5-1/2 x 3/4 x 24, so the corner takes
    // half of each swap: X + 9-1/4, Z - 9-1/4.
    expect(reorientedPosition(base, { rotation: 90 })).toEqual([19.25, 0, -5.25]);
  });

  it('leaves a turning board on the floor', () => {
    expect(reorientedPosition(base, { rotation: 90 })[1]).toBe(base.position[1]);
  });

  it('keeps the footprint centred when a board is stood on edge', () => {
    const position = reorientedPosition(base, { posture: 'on-edge' });
    expect(centreXZ({ ...base, posture: 'on-edge', position }))
      .toEqual(centreXZ(base));
  });

  it('leaves a board being stood on edge resting on the floor', () => {
    // Y-min, not Y-centre: preserving the centre would sink half the board
    // through the ground as it grows from 3/4in tall to 5-1/2in.
    expect(reorientedPosition(base, { posture: 'on-edge' })).toEqual([10, 0, 6.375]);
  });

  it('returns the position unchanged when the orientation does not change', () => {
    expect(reorientedPosition(base, { rotation: 0 })).toEqual(base.position);
    expect(reorientedPosition(base, {})).toEqual(base.position);
  });
});

describe('schema 4 — cuts', () => {
  it('defaults cuts to [] on a new board', () => {
    expect(createBoard().cuts).toEqual([]);
  });

  it('gives a v3 file an empty cuts list', () => {
    const doc = migrateDocument({
      version: 3,
      name: 'Old',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [{
        id: 'a', name: 'Shelf', length: 24, width: 5.5, thickness: 0.75,
        position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
        material: 'pine',
      }],
    });
    expect(doc.version).toBe(90);
    expect(worldParts(doc)[0].cuts).toEqual([]);
  });

  // The chain is the point: a v1 file must walk 1 -> 2 -> ... -> 9,
  // folding 270 to 90 BEFORE it gains a posture, and gaining cuts before guides.
  it('walks a v1 file all the way to CURRENT_VERSION', () => {
    const doc = migrateDocument({
      version: 1,
      name: 'Ancient',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [{
        id: 'a', name: 'Leg', length: 30, width: 3, thickness: 3,
        position: [0, 0, 0], rotation: 270, standing: true, material: 'oak',
      }],
    });
    expect(doc.version).toBe(90);
    expect(worldParts(doc)[0].rotation).toBe(90);
    expect(worldParts(doc)[0].posture).toBe('on-edge');
    expect(worldParts(doc)[0].grain).toBe('length');
    expect(worldParts(doc)[0].cuts).toEqual([]);
  });

  it('preserves cuts already present in a v4 file', () => {
    const doc = migrateDocument({
      version: 4,
      name: 'New',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [{
        id: 'a', name: 'Side', length: 24, width: 5.5, thickness: 0.75,
        position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
        material: 'pine',
        cuts: [{ id: 'c1', face: 'thickness', from: 'max', across: 'width',
                 offset: 6, width: 0.75, depth: 0.25 }],
      }],
    });
    expect(worldParts(doc)[0].cuts).toHaveLength(1);
    expect(worldParts(doc)[0].cuts[0]).toMatchObject({ offset: 6, width: 0.75, depth: 0.25 });
  });

  it('rejects a file from a newer schema', () => {
    expect(() => migrateDocument({ version: 91, name: 'x', boards: [] }))
      .toThrow(/newer version/);
  });
});

describe('cut validation', () => {
  const load = (cuts: unknown[]) => worldParts(migrateDocument({
    version: 4,
    name: 'x',
    units: { display: 'imperial-fractional', precision: 16 },
    boards: [{
      id: 'a', name: 'Side', length: 24, width: 5.5, thickness: 0.75,
      position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
      material: 'pine', cuts,
    }],
  }))[0].cuts;

  const dado = (over: Partial<Cut> = {}): Cut => ({
    id: 'c1', face: 'thickness', from: 'max', across: 'width',
    offset: 6, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0, ...over,
  });

  it('keeps a cut that fits', () => {
    expect(load([dado()])).toEqual([dado()]);
  });

  // Clamp order is stated in the spec because the two orders disagree:
  // offset first into [0, dim], then width into [0, dim - offset].
  // Code review R4 (C), the user's ruling 2026-11-22: a cut past the board is KEPT as stored, never clamped (it used to be).
  it('keeps an offset past the end, and a width over it, as stored', () => {
    // Position axis is length (24).
    expect(load([dado({ offset: 30, width: 4 })])[0]).toMatchObject({ offset: 30, width: 4 });
    expect(load([dado({ offset: 22, width: 4 })])[0]).toMatchObject({ offset: 22, width: 4 });
  });

  it('keeps a depth deeper than the face, as stored', () => {
    expect(load([dado({ depth: 3 })])[0].depth).toBe(3);
  });

  it('drops a cut with a non-positive width or depth', () => {
    expect(load([dado({ width: 0 })])).toEqual([]);
    expect(load([dado({ depth: -1 })])).toEqual([]);
  });

  it('drops a cut whose across equals its face', () => {
    expect(load([dado({ across: 'thickness' })])).toEqual([]);
  });

  // A cut at full depth, full width, spanning its across axis leaves
  // pocketCells with nothing to return: a board that renders nothing, cannot
  // be clicked, and still sits in the parts list. There is no nearest legal
  // cut to clamp to, so this is the one case a drop beats a clamp.
  it('drops a cut that would remove all the stock', () => {
    expect(load([dado({ offset: 0, width: 24, depth: 0.75 })])).toEqual([]);
  });

  it('keeps a cut that severs the board but leaves stock', () => {
    const kept = load([dado({ offset: 6, width: 0.75, depth: 0.75 })]);
    expect(kept).toHaveLength(1);
    expect(kept[0].depth).toBe(0.75);
  });

  it('drops malformed cuts without throwing', () => {
    expect(load([null, 'nope', {}, dado({ face: 'sideways' as never })])).toEqual([]);
  });

  it('re-mints duplicate and missing ids', () => {
    const kept = load([dado({ id: 'same' }), dado({ id: 'same', offset: 10 })]);
    expect(kept).toHaveLength(2);
    expect(kept[0].id).not.toBe(kept[1].id);
  });
});

describe('schema v5 — stock.kerf', () => {
  it('gives a new document the default kerf', () => {
    expect(createDocument('Test').stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 1, proud: 0 });
    expect(createDocument('Test').version).toBe(90);
  });

  it('defaults kerf on a v4 file that has none', () => {
    const doc = migrateDocument({ version: 4, name: 'Old', boards: [] });
    expect(doc.stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 1, proud: 0 });
    expect(doc.version).toBe(90);
  });

  it('keeps a kerf the user set', () => {
    const doc = migrateDocument({ version: 5, name: 'X', stock: { kerf: 0.25 }, boards: [] });
    expect(doc.stock.kerf).toBe(0.25);
  });

  // A negative kerf places parts overlapping; an inch-wide kerf is a typo, not
  // a saw. Both fall back rather than throwing — a saved document must always
  // open, the same rule validateCuts follows.
  it.each([-0.1, 1, 2, Number.NaN, Infinity])('rejects an impossible kerf (%s)', (kerf) => {
    const doc = migrateDocument({ version: 5, name: 'X', stock: { kerf }, boards: [] });
    expect(doc.stock.kerf).toBe(0.125);
  });

  it('accepts a zero kerf', () => {
    const doc = migrateDocument({ version: 5, name: 'X', stock: { kerf: 0 }, boards: [] });
    expect(doc.stock.kerf).toBe(0);
  });

  it('ignores a stock field that is not an object', () => {
    for (const stock of ['x', 3, null, []]) {
      expect(migrateDocument({ version: 5, name: 'X', stock, boards: [] }).stock.kerf).toBe(0.125);
    }
  });

  // The whole reason the version is bumped: without it, a v4 build would open
  // a file carrying a 1/4" kerf, silently drop it, and print a different sheet
  // count than the build that saved it.
  it('refuses a file from a newer build', () => {
    expect(() => migrateDocument({ version: 91, name: 'X', boards: [] })).toThrow(DocumentError);
  });

  it('walks a v1 file all the way to CURRENT_VERSION, gaining every field on the way', () => {
    const doc = migrateDocument({
      version: 1,
      name: 'Ancient',
      boards: [{ name: 'A', length: 24, width: 4, thickness: 0.75, position: [0, 0, 0],
                 rotation: 270, standing: true, material: 'pine' }],
    });
    expect(doc.version).toBe(90);
    expect(doc.guides).toEqual([]);
    expect(doc.stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 1, proud: 0 });
    expect(worldParts(doc)[0].rotation).toBe(90);
    expect(worldParts(doc)[0].posture).toBe('on-edge');
    expect(worldParts(doc)[0].grain).toBe('length');
    expect(worldParts(doc)[0].cuts).toEqual([]);
  });
});

describe('guides — schema v6', () => {
  it('a fresh document has an empty guides array at the current version', () => {
    const doc = createDocument('Test');
    expect(doc.version).toBe(90);
    expect(doc.guides).toEqual([]);
  });

  it('defaults guides to [] when a v5 file has none', () => {
    const doc = migrateDocument({
      version: 5,
      name: 'Old',
      units: { display: 'imperial-fractional', precision: 16 },
      stock: { kerf: 0.125 },
      boards: [],
    });
    expect(doc.guides).toEqual([]);
    expect(doc.version).toBe(90);
  });

  it('keeps well-formed guides', () => {
    const doc = migrateDocument({
      version: 6,
      name: 'G',
      units: { display: 'imperial-fractional', precision: 16 },
      stock: { kerf: 0.125 },
      guides: [{ id: 'g1', at: [1, 2, 3] }],
      boards: [],
    });
    expect(doc.guides).toEqual([{ id: 'g1', at: [1, 2, 3] }]);
  });

  // Dropped, never refused: a saved document must always open. Same rule
  // validateCuts follows. A guide has no nearest-legal-value to clamp toward,
  // so dropping is the only available repair. See design §2.3.
  it('drops malformed guides rather than throwing', () => {
    const doc = migrateDocument({
      version: 6,
      name: 'G',
      units: { display: 'imperial-fractional', precision: 16 },
      stock: { kerf: 0.125 },
      guides: [
        { id: 'ok', at: [1, 2, 3] },
        { id: 'nan', at: [1, NaN, 3] },
        { id: 'infinite', at: [1, Infinity, 3] },
        { id: 'short', at: [1, 2] },
        { id: 'notarray', at: 'nope' },
        { id: '', at: [0, 0, 0] },
        { at: [0, 0, 0] },
        null,
        'guide',
      ],
      boards: [],
    });
    expect(doc.guides).toEqual([{ id: 'ok', at: [1, 2, 3] }]);
  });

  it('defaults a non-array guides field to []', () => {
    const doc = migrateDocument({
      version: 6,
      name: 'G',
      units: { display: 'imperial-fractional', precision: 16 },
      stock: { kerf: 0.125 },
      guides: { id: 'g1' },
      boards: [],
    });
    expect(doc.guides).toEqual([]);
  });

  // The gate at the far end is the whole reason for the bump — see §2.2. The
  // argument is NOT v5's (a wrong purchasing number); it is silent data loss
  // on round-trip.
  it('still refuses a version above CURRENT_VERSION', () => {
    expect(() => migrateDocument({ version: 91, name: 'x', boards: [] }))
      .toThrow(DocumentError);
  });

  // A v1 file must still walk the whole chain, gaining guides on the way.
  it('a v1 file walks 1 -> CURRENT_VERSION', () => {
    const doc = migrateDocument({
      version: 1,
      name: 'Ancient',
      units: { display: 'imperial-fractional', precision: 16 },
      boards: [{
        id: 'b1', name: 'B', length: 24, width: 6, thickness: 1,
        position: [0, 0, 0], rotation: 270, standing: true, material: 'pine',
      }],
    });
    expect(doc.version).toBe(90);
    expect(doc.guides).toEqual([]);
    expect(doc.stock.kerf).toBe(0.125);
    expect(worldParts(doc)[0].rotation).toBe(90);
    expect(worldParts(doc)[0].posture).toBe('on-edge');
    expect(worldParts(doc)[0].cuts).toEqual([]);
  });
});

describe('id uniqueness on load — follow-ups 97 and 131', () => {
  // The gap: `validateBoard` mints an id only when one is MISSING, so two
  // boards that both arrive carrying `id: 'a'` both keep it. `buildNesting`'s
  // sort tiebreak (`a.id.localeCompare(b.id)`) then has no total order, so the
  // layout can reorder between renders, and `SheetLayout`'s `<g key={p.boardId}>`
  // hands React two identical keys. Guides inherit the same exposure: a
  // duplicate id makes `removeGuide` delete two rows at once.
  //
  // `validateCuts` already had the rule; this closes the other two. The FIRST
  // occurrence keeps its id and later ones are re-minted — and every test here
  // asserts that half explicitly, because "they are all distinct" alone is
  // satisfiable by re-minting all of them, which would silently rewrite ids in
  // every file that was already correct.
  const boardsWith = (ids: unknown[]) => migrateDocument({
    version: 6,
    name: 'Dup',
    units: { display: 'imperial-fractional', precision: 16 },
    stock: { kerf: 0.125 },
    guides: [],
    boards: ids.map((id, i) => ({
      id, name: `B${i}`, length: 24, width: 5.5, thickness: 0.75,
      position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
      material: 'pine', cuts: [],
    })),
  }).boards;

  const guidesWith = (ids: unknown[]) => migrateDocument({
    version: 6,
    name: 'Dup',
    units: { display: 'imperial-fractional', precision: 16 },
    stock: { kerf: 0.125 },
    guides: ids.map((id) => ({ id, at: [1, 2, 3] })),
    boards: [],
  }).guides;

  it('re-mints a duplicate board id and leaves the first one alone', () => {
    const boards = boardsWith(['a', 'a', 'b']);
    expect(boards).toHaveLength(3);
    // The bound comes from the FIXTURE, not from the code under test
    // (invariant 23): 'a' and 'b' are values this loader cannot produce.
    expect(boards[0].id).toBe('a');
    expect(boards[2].id).toBe('b');
    expect(boards[1].id).not.toBe('a');
    expect(new Set(boards.map((b) => b.id)).size).toBe(3);
  });

  it('re-mints a duplicate guide id and leaves the first one alone', () => {
    const guides = guidesWith(['g', 'g']);
    expect(guides).toHaveLength(2);
    expect(guides[0].id).toBe('g');
    expect(guides[1].id).not.toBe('g');
    expect(guides[0].at).toEqual([1, 2, 3]);
    expect(guides[1].at).toEqual([1, 2, 3]);
  });

  it('leaves a document whose ids are already distinct completely alone', () => {
    // The other half of "re-mints the LATER one". A rule that re-minted
    // everything would pass every distinctness assertion above and quietly
    // rewrite the id of every board in every file that was already correct.
    expect(boardsWith(['a', 'b', 'c']).map((b) => b.id)).toEqual(['a', 'b', 'c']);
    expect(guidesWith(['g1', 'g2']).map((g) => g.id)).toEqual(['g1', 'g2']);
  });

  it('mints ids for boards and guides that have none, without colliding', () => {
    const boards = boardsWith([undefined, undefined, '']);
    expect(new Set(boards.map((b) => b.id)).size).toBe(3);
    expect(boards.every((b) => b.id.length > 0)).toBe(true);
  });

  // A guide with a bad id is DROPPED, not re-minted — validateGuides' existing
  // rule and unchanged by this round. Only a duplicate of a well-formed id is
  // repaired, because there the guide itself is fine and only its label is not.
  it('still drops a guide with no id rather than minting one', () => {
    expect(guidesWith(['g1', undefined, ''])).toHaveLength(1);
  });

  // Cut ids stay scoped to their own board: `Properties.tsx` keys CutRow by
  // cut id within one board, and the store looks a cut up by (boardId, cutId).
  // Two boards may each carry a cut called 'c1' and neither is wrong.
  it('scopes cut ids per board, so two boards may share a cut id', () => {
    const doc = migrateDocument({
      version: 6,
      name: 'Cuts',
      units: { display: 'imperial-fractional', precision: 16 },
      stock: { kerf: 0.125 },
      guides: [],
      boards: ['a', 'b'].map((id) => ({
        id, name: id, length: 24, width: 5.5, thickness: 0.75,
        position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
        material: 'pine',
        cuts: [{
          id: 'c1', face: 'thickness', from: 'max', across: 'width',
          offset: 6, width: 0.75, depth: 0.25,
        }],
      })),
    });
    expect(worldParts(doc)[0].cuts[0].id).toBe('c1');
    expect(worldParts(doc)[1].cuts[0].id).toBe('c1');
  });

  // The pre-existing half of the rule, pinned here beside the two new ones so
  // all three live together: a duplicate WITHIN one board is still repaired.
  it('re-mints a duplicate cut id within one board', () => {
    const doc = migrateDocument({
      version: 6,
      name: 'Cuts',
      units: { display: 'imperial-fractional', precision: 16 },
      stock: { kerf: 0.125 },
      guides: [],
      boards: [{
        id: 'a', name: 'a', length: 24, width: 5.5, thickness: 0.75,
        position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
        material: 'pine',
        cuts: [
          { id: 'c1', face: 'thickness', from: 'max', across: 'width', offset: 6, width: 0.75, depth: 0.25 },
          { id: 'c1', face: 'thickness', from: 'max', across: 'width', offset: 10, width: 0.75, depth: 0.25 },
        ],
      }],
    });
    const cuts = worldParts(doc)[0].cuts;
    expect(cuts[0].id).toBe('c1');
    expect(cuts[1].id).not.toBe('c1');
  });
});

describe('createGuide', () => {
  it('gives each guide a distinct id and copies the position', () => {
    const a = createGuide([1, 2, 3]);
    const b = createGuide([1, 2, 3]);
    expect(a.at).toEqual([1, 2, 3]);
    expect(a.id).not.toBe(b.id);
  });
});

describe('stopped cuts (v7)', () => {
  const rawDoc = (cut: Record<string, unknown>, version = 7) => ({
    version,
    name: 'x',
    boards: [{
      ...createBoard({ length: 24, width: 6, thickness: 1 }),
      cuts: [{
        id: 'c', face: 'thickness', from: 'min', across: 'width',
        offset: 6, width: 0.75, depth: 0.25, ...cut,
      }],
    }],
  });
  const loaded = (cut: Record<string, unknown>, version = 7) =>
    worldParts(migrateDocument(rawDoc(cut, version)))[0].cuts;

  it('is version 15', () => {
    expect(CURRENT_VERSION).toBe(90);
  });

  it('defaults missing stops to 0', () => {
    expect(loaded({})[0]).toMatchObject({ stopMin: 0, stopMax: 0 });
  });

  it.each([
    ['a string', '2'],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['a negative number', -1],
    ['null', null],
  ])('defaults %s stop to 0 rather than refusing the file', (_, v) => {
    expect(loaded({ stopMin: v, stopMax: v })[0]).toMatchObject({ stopMin: 0, stopMax: 0 });
  });

  it('keeps legal stops exactly', () => {
    expect(loaded({ stopMin: 1, stopMax: 2 })[0]).toMatchObject({ stopMin: 1, stopMax: 2 });
  });

  // R4 (C): a stop pair that leaves no length removes nothing and is KEPT, as an offset past the end is (fu 178's readers).
  it('keeps a cut whose stops pass each other', () => {
    expect(loaded({ stopMin: 4, stopMax: 3 })).toHaveLength(1);
  });

  it('keeps a cut whose stops exactly use up the across dimension', () => {
    expect(loaded({ stopMin: 4, stopMax: 2 })).toHaveLength(1);
  });

  it('keeps a full-depth, full-width cut that stops short — a slot leaving a bridge', () => {
    expect(loaded({ offset: 0, width: 24, depth: 1, stopMax: 1 })).toHaveLength(1);
  });

  it('still drops a full-depth, full-width cut that is not stopped', () => {
    expect(loaded({ offset: 0, width: 24, depth: 1 })).toEqual([]);
  });

  it('loads a v6 cut with both stops at 0', () => {
    expect(loaded({}, 6)[0]).toMatchObject({ stopMin: 0, stopMax: 0 });
  });

  it('round-trips both stops through a save', () => {
    const doc = migrateDocument(rawDoc({ stopMin: 1, stopMax: 2 }));
    const again = migrateDocument(JSON.parse(JSON.stringify(doc)));
    expect(again.version).toBe(90);
    expect(worldParts(again)[0].cuts[0]).toMatchObject({ stopMin: 1, stopMax: 2 });
  });
});

describe('boardsBounds', () => {
  it('is null for no boards', () => {
    expect(boardsBounds([])).toBeNull();
  });

  it('spans every board from its min corner to its far corner, honouring orientation', () => {
    const flat = createBoard({ position: [2, 0, 1] }); // extents [24, 0.75, 5.5]
    const upright = createBoard({ position: [-3, 0, 10], posture: 'upright' }); // extents [5.5, 24, 0.75]
    expect(boardsBounds([flat, upright])).toEqual({
      min: [-3, 0, 1],
      max: [26, 24, 10.75],
    });
  });
});

describe('v7 -> v8: true quarter turns', () => {
  // The pre-v8 world mapping, written out independently: position plus the
  // part span on axisDimensions, no direction. At 90 it was a mirror.
  const oldWorld = (b: Board) => {
    const dims = axisDimensions(b);
    return pocketCells(b).map((s) => [0, 1, 2].map((i) => [b.position[i]! + s[dims[i]!][0], b.position[i]! + s[dims[i]!][1]]));
  };
  const newWorld = (b: Board) => worldSolids(b).map((s) => [0, 1, 2].map((i) => [s.min[i]!, s.max[i]!]));
  const v7 = (boards: unknown[]) => ({ version: 7, name: 'Old', units: { system: 'imperial', precision: 16 }, stock: { kerf: 0.125 }, guides: [], boards });
  const flatten = (w: number[][][]) => w.map((b) => b.flat());

  it('a 90° part with cuts keeps its exact world geometry, in every posture', () => {
    for (const posture of ['flat', 'on-edge', 'upright'] as const) {
      const before = { ...chiralPart(posture), rotation: 90 as const, position: [3, 0, 4] as [number, number, number] };
      const after = worldParts(migrateDocument(v7([before])))[0]!;
      expect(sameSet(flatten(newWorld(after)), flatten(oldWorld(before)))).toBe(true);
    }
  });

  it('touches only 90° parts with cuts: others come through byte-identical', () => {
    const flat0 = { ...chiralPart('flat'), rotation: 0 as const };
    const uncut90 = { ...chiralPart('flat'), rotation: 90 as const, cuts: [] };
    const doc = migrateDocument(v7([flat0, uncut90]));
    expect(worldParts(doc)[0]!.cuts).toEqual(flat0.cuts);
    expect(worldParts(doc)[1]!.cuts).toEqual([]);
  });

  it('mirrors each cut on exactly its own field', () => {
    const base = { ...chiralPart('flat'), rotation: 90 as const }; // h0 = length (20)
    const cuts = [
      { id: 'f', face: 'length', from: 'min', across: 'width', offset: 0, width: 1, depth: 2, stopMin: 0, stopMax: 0 },
      { id: 'a', face: 'thickness', from: 'max', across: 'length', offset: 1, width: 1, depth: 0.5, stopMin: 3, stopMax: 5 },
      { id: 'p', face: 'thickness', from: 'max', across: 'width', offset: 4, width: 0.75, depth: 0.5, stopMin: 0, stopMax: 0 },
    ];
    const got = worldParts(migrateDocument(v7([{ ...base, cuts }])))[0]!.cuts;
    expect(got.find((c) => c.id === 'f')).toMatchObject({ from: 'max', offset: 0, stopMin: 0, stopMax: 0 });
    expect(got.find((c) => c.id === 'a')).toMatchObject({ from: 'max', offset: 1, stopMin: 5, stopMax: 3 });
    expect(got.find((c) => c.id === 'p')).toMatchObject({ from: 'max', offset: 15.25, stopMin: 0, stopMax: 0 });
  });

  // The mirror must reflect what validateCuts would have KEPT, not the raw
  // interval: reflect-then-clamp differs from clamp-then-reflect whenever the
  // cut runs past an end. "Before" is loaded AT CURRENT_VERSION so NO mirror
  // runs (neither v8's nor v12's, which would also mirror an on-edge part along
  // thickness) while validateCuts still clamps it exactly as a v7 build did;
  // oldWorld, the pre-v8 mapping with the old UNREVERSED on-edge thickness, is
  // the independent pre-v8 mapping. Each case is written against S, the size of
  // h0 (length for flat and on-edge, width for upright), and the cut's
  // position axis is h0, so it is the branch that rewrites `offset`.
  const h0Cut = (posture: 'flat' | 'on-edge' | 'upright', offset: number, width: number) => ({
    id: 'r', face: 'thickness', from: 'max', across: posture === 'upright' ? 'length' : 'width',
    offset, width, depth: 0.5, stopMin: 0, stopMax: 0,
  });
  it.each([
    // [label, offset(S), width(S)]
    ['an overhanging cut keeps only what it removed', (S: number) => S - 2, () => 5],
    ['a cut wholly past the far end is still dropped', (S: number) => S + 2, () => 2],
    ['a cut hanging off the near end keeps only what it removed', () => -2, () => 3],
    // Decimal widths whose S - offset - width is a POSITIVE float residue
    // (7.2e-16 at S = 20, 2.2e-16 at S = 6): reflected raw, they leave a sliver
    // solid at the near end.
    ['a decimal cut flush with the far end migrates flush, with no sliver',
      (S: number) => S - (S === 20 ? 0.3 : 0.7), (S: number) => (S === 20 ? 0.3 : 0.7)],
    // A cut that stopped 3e-10 short of the far end left a real sliver in v7;
    // the migration keeps it at the near end rather than snapping it away.
    ['a cut stopping just short of the far end keeps its sliver', (S: number) => S - 3 - 3e-10, () => 3],
  ] as const)('the position-axis mirror clips before it reflects: %s', (_label, off, wid) => {
    for (const posture of ['flat', 'on-edge', 'upright'] as const) {
      const part = { ...chiralPart(posture), rotation: 90 as const, position: [3, 0, 4] as [number, number, number] };
      const S = posture === 'upright' ? part.width : part.length;
      const raw = { ...part, cuts: [...part.cuts, h0Cut(posture, off(S), wid(S))] };
      const before = worldParts(migrateDocument({ ...v7([raw]), version: CURRENT_VERSION }))[0]!;
      const after = worldParts(migrateDocument(v7([raw])))[0]!;
      expect(after.cuts.map((c) => c.id)).toEqual(before.cuts.map((c) => c.id));
      expect(newWorld(after).length).toBe(oldWorld(before).length);
      expect(sameSet(flatten(newWorld(after)), flatten(oldWorld(before)))).toBe(true);
    }
  });

  // Non-dyadic boards (millimetre entry). A cut flush with one end must migrate
  // flush with the other: offset + width EXACTLY the board's size, or the
  // remainder is a ~1e-15 sliver solid. sameSet rounds at 1e-9 and cannot see a
  // sliver, so these assert the solid COUNT against the v8-loaded "before".
  const flushPart = (length: number, offset: number, width: number) => ({
    ...createBoard({ name: 'Mm', length, width: 4, thickness: 0.75 }),
    rotation: 90 as const,
    cuts: [{ id: 'r', face: 'thickness', from: 'max', across: 'width', offset, width, depth: 0.25, stopMin: 0, stopMax: 0 }],
  });
  const beforeAfter = (raw: unknown) => ({
    before: worldParts(migrateDocument({ ...v7([raw]), version: CURRENT_VERSION }))[0]!,
    after: worldParts(migrateDocument(v7([raw])))[0]!,
  });

  it('a cut flush with the near end of a millimetre board migrates exactly flush with the far end', () => {
    const { before, after } = beforeAfter(flushPart(216 / 25.4, 0, 12 / 25.4));
    expect(oldWorld(before).length).toBe(2);
    expect(newWorld(after).length).toBe(2);
    expect(after.cuts[0]!.offset + after.cuts[0]!.width).toBe(after.length);
    expect(sameSet(flatten(newWorld(after)), flatten(oldWorld(before)))).toBe(true);
  });

  it('millimetre sweep: a cut flush with either end keeps its solid count', () => {
    const misses: string[] = [];
    for (let L = 150; L <= 400; L += 7) {
      for (let w = 3; w < L; w += 11) {
        const S = L / 25.4;
        const W = w / 25.4;
        for (const [end, offset] of [['near', 0], ['far', S - W]] as const) {
          const { before, after } = beforeAfter(flushPart(S, offset, W));
          if (newWorld(after).length !== oldWorld(before).length) misses.push(`${end} L=${L}mm w=${w}mm`);
        }
      }
    }
    expect(misses).toEqual([]);
  });

  // fu 217: spec section 4 says a migrated part's solids match within
  // FLUSH_EPSILON where the values are not dyadic. A one-handed part built in
  // millimetres, with one cut on each branch of the mirror (face, across and
  // the position axis all on h0), checked at every posture. Compared by sorted
  // coordinates with an explicit tolerance rather than sameSet, whose 1e-9
  // rounding can split two equal values that straddle a rounding boundary.
  it('a millimetre one-handed 90° part keeps its world solids within FLUSH_EPSILON, in every posture', () => {
    const mm = (v: number) => v / 25.4;
    for (const posture of ['flat', 'on-edge', 'upright'] as const) {
      const upright = posture === 'upright';
      // h0 is width for upright, length otherwise; the cuts name it by role.
      const h0 = upright ? 'width' : 'length';
      const other = upright ? 'length' : 'width';
      const raw = {
        ...createBoard({ name: 'Metric', length: mm(517), width: mm(143), thickness: mm(19), posture }),
        rotation: 90 as const, position: [3, 0, 4] as [number, number, number],
        cuts: [
          // position axis on h0: the clip-then-reflect branch
          { id: 'p', face: 'thickness', from: 'max', across: h0 === 'length' ? 'width' : 'length', offset: mm(61), width: mm(13), depth: mm(7), stopMin: 0, stopMax: mm(41) },
          // across on h0: stops swap
          { id: 'a', face: 'thickness', from: 'max', across: h0, offset: mm(5), width: mm(11), depth: mm(5), stopMin: mm(3), stopMax: mm(29) },
          // face on h0: from swaps
          { id: 'f', face: h0, from: 'min', across: other === 'width' ? 'width' : 'length', offset: mm(17), width: mm(9), depth: mm(23), stopMin: 0, stopMax: 0 },
        ],
      };
      const before = worldParts(migrateDocument({ ...v7([raw]), version: CURRENT_VERSION }))[0]!;
      const after = worldParts(migrateDocument(v7([raw])))[0]!;
      expect(after.cuts.map((c) => c.id)).toEqual(before.cuts.map((c) => c.id));
      // The migration really did mirror something (it is not vacuously a v8 load).
      expect(after.cuts).not.toEqual(before.cuts);
      const a = flatten(newWorld(after)).map((b) => [...b]);
      const b = flatten(oldWorld(before)).map((x) => [...x]);
      expect(a.length).toBe(b.length);
      const order = (w: number[][]) => [...w].sort((x, y) => {
        for (let i = 0; i < x.length; i += 1) if (Math.abs(x[i]! - y[i]!) > 1e-6) return x[i]! - y[i]!;
        return 0;
      });
      order(a).forEach((box, i) => box.forEach((v, j) => expect(Math.abs(v - order(b)[i]![j]!), `${posture} solid ${i} coord ${j}`).toBeLessThanOrEqual(FLUSH_EPSILON)));
    }
  });

  it('a malformed cut on a 90° part does not throw; validateCuts still decides (Review Focus 3)', () => {
    const good = { id: 'p', face: 'thickness', from: 'max', across: 'width', offset: 4, width: 0.75, depth: 0.5, stopMin: 0, stopMax: 0 };
    const bad = {
      ...chiralPart('flat'), rotation: 90,
      cuts: [{ id: 'x', face: 'nonsense', from: 'min' }, { id: 'y', face: 'thickness', from: 'max', across: 'width' }, good],
    };
    let cuts: Board['cuts'] = [];
    expect(() => { cuts = worldParts(migrateDocument(v7([bad])))[0]!.cuts; }).not.toThrow();
    // Both malformed cuts dropped; the well-formed sibling kept AND mirrored
    // along h0 = length (20): 20 - 4 - 0.75.
    expect(cuts.map((c) => c.id)).toEqual(['p']);
    expect(cuts[0]).toMatchObject({ offset: 15.25, width: 0.75 });
  });

  // Review Focus 3 of fu 215: v8's guard (`version < 8`) still stops a v8 file
  // being re-mirrored ALONG LENGTH. Since schema 12 an on-edge part's cuts are
  // mirrored along THICKNESS on load, so "exactly as saved" holds only for flat
  // and upright. chiralPart's cuts, T = 1.5, by hand for on-edge:
  //   c1 face thickness max -> min (offset/width/stops untouched: across is width)
  //   c3 face thickness max -> min (across length: stops untouched)
  //   c2 face width, across length: thickness is its position axis, so
  //      offset' = T - (offset + width) = 1.5 - (0.375 + 0.5) = 0.625, width 0.5.
  // Length is NOT mirrored (a v8 file): c2's stops stay 2 / 12.
  it('a version-8 file is never re-mirrored by v8: flat and upright come back as saved, on-edge only along thickness', () => {
    for (const posture of ['flat', 'on-edge', 'upright'] as const) {
      const saved = { ...chiralPart(posture), rotation: 90 as const, position: [3, 0, 4] as [number, number, number] };
      const loaded = worldParts(migrateDocument({ ...v7([saved]), version: 8 }))[0]!;
      if (posture !== 'on-edge') {
        expect(loaded.cuts).toEqual(saved.cuts);
        expect(sameSet(flatten(newWorld(loaded)), flatten(newWorld(saved)))).toBe(true);
        continue;
      }
      const byId = (id: string) => loaded.cuts.find((c) => c.id === id);
      expect(byId('c1')).toMatchObject({ face: 'thickness', from: 'min', across: 'width', offset: 4, width: 0.75, stopMin: 0, stopMax: 1.5 });
      expect(byId('c3')).toMatchObject({ face: 'thickness', from: 'min', across: 'length', offset: 0, width: 1, stopMin: 0, stopMax: 5 });
      expect(byId('c2')).toMatchObject({ face: 'width', from: 'min', across: 'length', offset: 0.625, width: 0.5, stopMin: 2, stopMax: 12 });
      // And the world solids are the v8-v11 build's (fu 246), written out by hand: that build's on-edge
      // turn 90 put thickness on X unreversed, width on Y, and length on Z REVERSED.
      const v11World = pocketCells(saved).map((sp) => [
        [saved.position[0] + sp.thickness[0], saved.position[0] + sp.thickness[1]],
        [saved.position[1] + sp.width[0], saved.position[1] + sp.width[1]],
        [saved.position[2] + saved.length - sp.length[1], saved.position[2] + saved.length - sp.length[0]],
      ]);
      expect(newWorld(loaded).length).toBe(v11World.length);
      expect(sameSet(flatten(newWorld(loaded)), flatten(v11World))).toBe(true);
    }
  });

  it('a v8 file opens; a version above CURRENT_VERSION is still refused', () => {
    expect(CURRENT_VERSION).toBe(90);
    expect(() => migrateDocument({ ...v7([]), version: 8 })).not.toThrow();
    expect(() => migrateDocument({ ...v7([]), version: 91 })).toThrow();
  });
});

describe('v9: linked parts', () => {
  const doc = (version: number, boards: unknown[]) => ({ version, name: 'D', units: { display: 'imperial-fractional', precision: 16 }, stock: { kerf: 0.125 }, guides: [], boards });
  const raw = (over: Record<string, unknown>) => ({ ...createBoard({ length: 10, width: 2, thickness: 1 }), ...over });

  it('a v8 file loads with no links; a file newer than this build is refused', () => {
    const d = migrateDocument(doc(8, [raw({ id: 'a' }), raw({ id: 'b' })]));
    expect(worldParts(d).every((b) => !('link' in b))).toBe(true);
    expect(() => migrateDocument(doc(CURRENT_VERSION + 1, []))).toThrow();
  });

  // `Board.link` is retired (components spec §3.2): links load as shapes
  // (linksToShapes, the v10 -> v11 step; linksToShapes.test.ts). The raw key
  // never reaches a stored or world part.
  it('a v9 `link` key never reaches a stored or world part; the equal pair shares a shape', () => {
    const d = migrateDocument(doc(9, [raw({ id: 'a', link: 'L' }), raw({ id: 'b', link: 'L' }), raw({ id: 'c', link: 7 }), raw({ id: 'd', link: '' })]));
    expect(d.boards.some((b) => 'link' in b)).toBe(false);
    expect(worldParts(d).some((b) => 'link' in b)).toBe(false);
    expect(d.shapes).toHaveLength(1);
    expect(d.boards.map((b) => 'shape' in b)).toEqual([true, true, false, false]);
  });
});

describe('the v10 step: instances and definitions (assemblies spec §2.5)', () => {
  it('createDocument has no assemblies', () => {
    const d = createDocument('X');
    expect(d.instances).toEqual([]);
    expect(d.definitions).toEqual([]);
  });

  it('a v9 file loads with empty instance and definition lists', () => {
    const v9 = { version: 9, name: 'Old', units: { display: 'imperial-fractional', precision: 16 }, stock: { kerf: 0.125 }, guides: [], boards: [] };
    const d = migrateDocument(v9);
    expect(d.version).toBe(90);
    expect(d.instances).toEqual([]);
    expect(d.definitions).toEqual([]);
  });

  it('refuses a version above 30', () => {
    expect(() => migrateDocument({ version: 91, boards: [] })).toThrow(/newer version/);
  });
});

describe('v11 -> v12: on-edge cuts mirrored along thickness (fu 215)', () => {
  // Schema 12 reverses an on-edge part's thickness axis (axisFrame). Every expectation below is a world box
  // worked out BY HAND in the OLD (v11) frame, where on-edge's thickness runs unreversed, then read back
  // through the NEW frame from the migrated, stored cut.
  //
  // OLD on-edge frame: turn 0 is X = length, Y = width, Z = thickness (all unreversed); turn 90 is
  // X = thickness (unreversed), Y = width, Z = length REVERSED.
  const v11Doc = (boards: unknown[], extra: Record<string, unknown> = {}) => ({
    version: 11, name: 'D', units: { display: 'imperial-fractional', precision: 16 }, stock: { kerf: 0.125 },
    guides: [], boards, instances: [], definitions: [], shapes: [], ...extra,
  });
  const part = (over: Record<string, unknown> = {}) => ({
    id: 'p', name: 'P', posture: 'on-edge', rotation: 0, length: 20, width: 4, thickness: 0.75, position: [0, 0, 0],
    material: 'oak', grain: 'length', ...over,
  });
  // The worked-example groove: thickness MAX face, 1/4 deep, running the length (across length), on width [1, 1.5].
  const groove = { id: 'c', face: 'thickness', from: 'max', across: 'length', offset: 1, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 };
  const worldBox = (b: Board, cut: Cut) => {
    const r = cutRegion(b, cut);
    return axisDimensions(b).map((dim, axis) => spanToWorldOffset(b, axis, r[dim]).map((x) => x + b.position[axis]!));
  };

  it('1. an on-edge groove keeps its world box: stored from max under v11, from min under v12', () => {
    // Old: thickness -> +Z, max face at z = 0.75, depth .25: z [0.5, 0.75]; x = length [0, 20]; y = width [1, 1.5].
    // New: thickness -> Z reversed, so the same box is the thickness MIN side: z = 0.75 - [0, .25] = [0.5, 0.75].
    const doc = migrateDocument(v11Doc([part({ cuts: [groove] })]));
    expect(doc.version).toBe(90);
    expect((doc.boards[0] as Board).cuts[0]).toMatchObject({ face: 'thickness', from: 'min', offset: 1, width: 0.5, depth: 0.25 });
    const b = doc.boards[0] as Board;
    expect(worldBox(b, b.cuts[0]!)).toEqual([[0, 20], [1, 1.5], [0.5, 0.75]]);
  });

  it('2. a 90-degree on-edge part with a cut positioned along thickness: offset\' = T - offset - width', () => {
    // Cut: face width min, 1 deep, across length (full), position axis = THICKNESS: offset .125, width .25.
    // OLD turn 90: X = thickness unreversed: [.125, .375]; Y = width [0, 1]; Z = length reversed, full [0, 20].
    // Stored: offset' = .75 - (.125 + .25) = .375 -> thickness [.375, .625]. NEW X = thickness reversed:
    // [.75 - .625, .75 - .375] = [.125, .375]. Same box.
    const cut = { id: 'c', face: 'width', from: 'min', across: 'length', offset: 0.125, width: 0.25, depth: 1, stopMin: 0, stopMax: 0 };
    const doc = migrateDocument(v11Doc([part({ rotation: 90, cuts: [cut] })]));
    const b = doc.boards[0] as Board;
    expect(b.cuts[0]).toMatchObject({ face: 'width', from: 'min', offset: 0.375, width: 0.25 });
    expect(worldBox(b, b.cuts[0]!)).toEqual([[0.125, 0.375], [0, 1], [0, 20]]);
  });

  it('3. an on-edge part inside a definition (placed once) is mirrored', () => {
    // Case 1's groove in a definition; the instance sits at x = 10, turn 0, so the old box shifts by 10 in x:
    // x [10, 30], y [1, 1.5], z [.5, .75].
    const raw = v11Doc([], {
      instances: [{ id: 'i', name: 'A', definition: 'd', position: [10, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd', boards: [part({ cuts: [groove] })], instances: [] }],
    });
    const doc = migrateDocument(raw);
    expect((doc.definitions[0]!.boards[0] as Board).cuts[0]).toMatchObject({ from: 'min' });
    const b = worldParts(doc)[0]!;
    expect(worldBox(b, b.cuts[0]!)).toEqual([[10, 30], [1, 1.5], [0.5, 0.75]]);
  });

  it('4. a Shape with two users, one turned 90: mirrored ONCE on the Shape; both users\' boxes as by hand; one cut-list row', () => {
    // Shape: case 1's part. After one mirror: from min. (Mirrored twice it would be back to max.)
    // User A, turn 0 at x = 0: box [[0, 20], [1, 1.5], [.5, .75]] (case 1).
    // User B, turn 90 at x = 50. OLD: X = thickness [.5, .75] + 50 = [50.5, 50.75]; Y = width [1, 1.5];
    // Z = length reversed, full [0, 20].
    const shape = { id: 's', length: 20, width: 4, thickness: 0.75, material: 'oak', grain: 'length', posture: 'on-edge', cuts: [groove] };
    const users = [
      { id: 'a', name: 'A', shape: 's', position: [0, 0, 0], rotation: 0 },
      { id: 'b', name: 'B', shape: 's', position: [50, 0, 0], rotation: 90 },
    ];
    const doc = migrateDocument(v11Doc(users, { shapes: [shape] }));
    expect(doc.shapes).toHaveLength(1);
    expect(doc.shapes[0]!.cuts[0]).toMatchObject({ face: 'thickness', from: 'min' });
    const [a, b] = worldParts(doc);
    expect(worldBox(a!, a!.cuts[0]!)).toEqual([[0, 20], [1, 1.5], [0.5, 0.75]]);
    expect(worldBox(b!, b!.cuts[0]!)).toEqual([[50.5, 50.75], [1, 1.5], [0, 20]]);
    const rows = buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.qty)).toEqual([2]);
  });

  it('5. flat and upright parts with the same cuts come through byte-identical', () => {
    // Loading the same file stamped v12 runs no step; the v11 load must equal it exactly.
    const flatCut = { id: 'c', face: 'thickness', from: 'max', across: 'length', offset: 1, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 };
    const boards = [
      part({ id: 'f', name: 'F', posture: 'flat', cuts: [flatCut] }),
      part({ id: 'u', name: 'U', posture: 'upright', cuts: [flatCut] }),
    ];
    expect(migrateDocument(v11Doc(boards))).toEqual(migrateDocument({ ...v11Doc(boards), version: 12 }));
    expect(migrateDocument(v11Doc(boards)).boards.map((b) => (b as Board).cuts[0])).toEqual([flatCut, flatCut]);
  });

  it('6. the load path is idempotent: a v11 file loaded, saved (v12) and reloaded is mirrored once', () => {
    const first = migrateDocument(v11Doc([part({ cuts: [groove] })]));
    const second = migrateDocument(JSON.parse(JSON.stringify(first)));
    expect(second).toEqual(first);
    expect((second.boards[0] as Board).cuts[0]).toMatchObject({ from: 'min' });
    // The step itself is not idempotent (as v8's), which is why the guard matters:
    expect((onEdgeToV12(first).boards[0] as Board).cuts[0]).toMatchObject({ from: 'max' });
  });

  it('7. a pre-v8 file: v8 mirrors along length, THEN v12 along thickness; the world box is the pre-v8 build\'s', () => {
    // v7 on-edge 90-degree part, cut: face thickness max, across LENGTH, offset 1 (width axis), width .5, depth .25,
    // stops 2 (min) / 5 (max).
    // PRE-v8 build (90 = mirror across X=Z: X = thickness, Y = width, Z = length, all unreversed):
    //   X thickness max face depth .25 = [.5, .75]; Y [1, 1.5]; Z length from stopMin 2 to 20 - 5 = [2, 15].
    // v8 (along length, h0): across === length, so the stops swap: stopMin 5, stopMax 2; from stays max.
    // v12 (along thickness): face === thickness, so from -> min.
    // Final: from min, stopMin 5, stopMax 2.
    // NEW frame check, turn 90: X = thickness reversed: [0, .25] -> [.5, .75]; Z = length reversed: stops 5 / 2 give
    // [5, 18] -> [20 - 18, 20 - 5] = [2, 15].
    const cut = { ...groove, stopMin: 2, stopMax: 5 };
    const raw = { ...v11Doc([part({ rotation: 90, cuts: [cut] })]), version: 7 };
    const doc = migrateDocument(raw);
    const b = doc.boards[0] as Board;
    expect(b.cuts[0]).toMatchObject({ face: 'thickness', from: 'min', across: 'length', stopMin: 5, stopMax: 2, offset: 1, width: 0.5 });
    expect(worldBox(b, b.cuts[0]!)).toEqual([[0.5, 0.75], [1, 1.5], [2, 15]]);
  });

  it('8. a link label on two on-edge parts (file below v11): the Shape is mirrored once; both users\' boxes as by hand', () => {
    // v10 members, equal, with the OLD-frame groove; A turn 0 at x = 0, B turn 90 at x = 50.
    // linksToShapes builds ONE shape from A; the step mirrors it once: from min. Boxes as in case 4.
    const members = [
      part({ id: 'a', name: 'A', link: 'L', cuts: [groove] }),
      part({ id: 'b', name: 'B', link: 'L', rotation: 90, position: [50, 0, 0], cuts: [groove] }),
    ];
    const doc = migrateDocument({ ...v11Doc(members), version: 10 });
    expect(doc.shapes).toHaveLength(1);
    expect(doc.shapes[0]!.cuts[0]).toMatchObject({ face: 'thickness', from: 'min' });
    const [a, b] = worldParts(doc);
    expect(worldBox(a!, a!.cuts[0]!)).toEqual([[0, 20], [1, 1.5], [0.5, 0.75]]);
    expect(worldBox(b!, b!.cuts[0]!)).toEqual([[50.5, 50.75], [1, 1.5], [0, 20]]);
  });
});

describe('v13: mirrored instances (mirrored-instances spec §2)', () => {
  const raw = (mirrored: unknown) => ({
    ...createDocument('M'), version: 13,
    instances: [{ id: 'i1', name: 'Case', definition: 'd1', position: [0, 0, 0], rotation: 0, mirrored }],
    definitions: [{ id: 'd1', boards: [createBoard({ id: 'b1' })], instances: [] }],
  });
  it('a v13 file round-trips the flag; only true is kept', () => {
    expect(migrateDocument(JSON.parse(JSON.stringify(raw(true)))).instances[0]!.mirrored).toBe(true);
    for (const bad of [false, 'yes', 1, null]) {
      const i = migrateDocument(JSON.parse(JSON.stringify(raw(bad)))).instances[0]!;
      expect('mirrored' in i, String(bad)).toBe(false);
    }
  });
  it('a v12 file loads unmirrored; a file newer than this build is refused', () => {
    const v12 = { ...raw(undefined), version: 12 };
    expect('mirrored' in migrateDocument(JSON.parse(JSON.stringify(v12))).instances[0]!).toBe(false);
    expect(() => migrateDocument({ ...raw(true), version: CURRENT_VERSION + 1 })).toThrow(DocumentError);
  });
});

describe('schema 14: angleCuts (angle-cuts spec §5.1)', () => {
  const v13 = (boards: unknown[]) => ({ ...createDocument('A'), version: 13, boards });
  const plain = { id: 'b1', name: 'Leg', length: 29, width: 1.75, thickness: 1.75, position: [0, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [] };
  const good = { id: 'a1', kind: 'taper', face: 'width', from: 'min', along: 'length', alongFrom: 'min', points: [[0, 0.625], [24, 0]] };

  it('is version 15', () => {
    expect(CURRENT_VERSION).toBe(90);
  });

  it('defaults a v13 part to no angle cuts', () => {
    const doc = migrateDocument(v13([plain]));
    expect((doc.boards[0] as Board).angleCuts).toEqual([]);
  });

  it('keeps a well-formed angle cut exactly', () => {
    const doc = migrateDocument({ ...v13([{ ...plain, angleCuts: [good] }]), version: 14 });
    expect((doc.boards[0] as Board).angleCuts).toEqual([good]);
  });

  it('drops malformed entries and keeps the rest', () => {
    const bad = [
      { ...good, id: 'e1', points: [[3, 0], [3, 1]] },              // equal stations
      { ...good, id: 'e2', points: [[0, NaN], [24, 0]] },           // non-finite
      { ...good, id: 'e3', along: 'width' },                        // along === face
      { ...good, id: 'e4', from: 'top' },                           // unknown from
      { ...good, id: 'e5', points: [[0, 1]] },                      // one point
      'nonsense',
    ];
    const doc = migrateDocument({ ...v13([{ ...plain, angleCuts: [...bad, good] }]), version: 14 });
    expect((doc.boards[0] as Board).angleCuts.map((c) => c.id)).toEqual(['a1']);
  });

  it('drops a cut whose slope is not finite, and keeps a normal one', () => {
    const bad = [
      { ...good, id: 'n1', points: [[0, 0], [1e-308, 10]] },          // stations 1e-308 apart: slope 1e309 overflows
      { ...good, id: 'n2', points: [[0, -1e308], [1, 1e308]] },       // depths whose difference overflows
      { ...good, id: 'n3', points: [[-1e308, 0], [1e308, 1e308]] },   // station span overflows: slope 0, depthAt NaN
    ];
    const doc = migrateDocument({ ...v13([{ ...plain, angleCuts: [...bad, good] }]), version: 14 });
    expect((doc.boards[0] as Board).angleCuts.map((c) => c.id)).toEqual(['a1']);
  });

  it('derives a missing or unknown kind instead of dropping the cut', () => {
    const miter = { id: 'm1', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [1.75, 1.75]] };
    const doc = migrateDocument({ ...v13([{ ...plain, angleCuts: [miter, { ...good, kind: 'scarf' }] }]), version: 14 });
    expect((doc.boards[0] as Board).angleCuts.map((c) => c.kind)).toEqual(['miter', 'taper']);
  });

  it('repairs a duplicate id per board, the first keeping it (invariant 33)', () => {
    const doc = migrateDocument({ ...v13([{ ...plain, angleCuts: [good, { ...good, points: [[0, 0.5], [20, 0]] }] }]), version: 14 });
    const ids = (doc.boards[0] as Board).angleCuts.map((c) => c.id);
    expect(ids[0]).toBe('a1');
    expect(ids[1]).not.toBe('a1');
  });

  it('gives a Shape its own angle cuts', () => {
    const shaped = { id: 'b2', name: 'Leg 2', shape: 's1', position: [5, 0, 0], rotation: 0 };
    const doc = migrateDocument({
      ...v13([{ ...plain, shape: undefined }, shaped]), version: 14,
      shapes: [{ id: 's1', length: 29, width: 1.75, thickness: 1.75, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [good] }],
    });
    // A one-user shape dissolves on load (inv 45); either way the part keeps its taper.
    const all = [...doc.boards, ...doc.shapes];
    expect(JSON.stringify(all)).toContain('"points":[[0,0.625],[24,0]]');
  });

  it('refuses a file from a newer build', () => {
    expect(() => migrateDocument({ ...v13([plain]), version: 91 })).toThrow(/newer version/);
  });
});

describe('schema 15: custom materials (custom materials spec §2.3)', () => {
  const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' };
  const v14 = (over: Record<string, unknown> = {}) => ({
    version: 14, name: 'T', units: { display: 'imperial-fractional', precision: 16 }, stock: { kerf: 0.125 },
    guides: [], instances: [], definitions: [], shapes: [],
    boards: [{ id: 'a', name: 'A', length: 10, width: 4, thickness: 0.75, position: [0, 0, 0], rotation: 0,
      posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [] }],
    ...over,
  });
  const part = (material: string) => ({ ...(v14().boards as Record<string, unknown>[])[0]!, material });

  it('is version 15 and a v14 file loads with no materials', () => {
    expect(CURRENT_VERSION).toBe(90);
    const d = migrateDocument(v14());
    expect(d.version).toBe(90);
    expect(d.materials).toEqual([]);
    expect(createDocument().materials).toEqual([]);
  });
  it('keeps a used custom material and the part that names it', () => {
    const d = migrateDocument(v14({ version: 15, materials: [ash], boards: [part('m-s-ash1')] }));
    expect(d.materials).toEqual([ash]);
    expect((d.boards[0] as Board).material).toBe('m-s-ash1');
  });
  it('a part naming a material the file does not carry falls back to pine', () => {
    const d = migrateDocument(v14({ version: 15, materials: [], boards: [part('m-s-ash1')] }));
    expect((d.boards[0] as Board).material).toBe('pine');
  });
  it('a part naming a DROPPED (malformed) material falls back to pine', () => {
    const d = migrateDocument(v14({ version: 15, materials: [{ ...ash, color: 'red' }], boards: [part('m-s-ash1')] }));
    expect((d.boards[0] as Board).material).toBe('pine');
    expect(d.materials).toEqual([]);
  });
  it('validates materials BEFORE parts: a shape sees them too', () => {
    const shape = { id: 's1', length: 10, width: 4, thickness: 0.75, posture: 'flat', grain: 'length', material: 'm-s-ash1', cuts: [], angleCuts: [] };
    const d = migrateDocument(v14({
      version: 15, materials: [ash],
      boards: [{ id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' }, { id: 'b', name: 'B', position: [20, 0, 0], rotation: 0, shape: 's1' }],
      shapes: [shape],
    }));
    expect(d.shapes[0]!.material).toBe('m-s-ash1');
    expect(d.materials).toEqual([ash]);
  });
  it('validates materials BEFORE definitions: a definition part placed by an instance keeps its custom material', () => {
    const d = migrateDocument(v14({
      version: 15, materials: [ash], boards: [],
      instances: [{ id: 'i', name: 'Case', definition: 'd', position: [0, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd', boards: [part('m-s-ash1')], instances: [] }],
    }));
    expect((d.definitions[0]!.boards[0] as Board).material).toBe('m-s-ash1');
    expect(d.materials).toEqual([ash]);
  });
  it('prunes unused entries on load', () => {
    const d = migrateDocument(v14({ version: 15, materials: [ash, { ...ash, id: 'm-s-unused', label: 'Unused' }], boards: [part('m-s-ash1')] }));
    expect(d.materials.map((m) => m.id)).toEqual(['m-s-ash1']);
  });
  it('a duplicate id keeps the first', () => {
    const d = migrateDocument(v14({ version: 15, materials: [ash, { ...ash, label: 'Second' }], boards: [part('m-s-ash1')] }));
    expect(d.materials).toEqual([ash]);
  });
});

describe('schema 16: holes (holes spec §5.1)', () => {
  const v15 = (boards: unknown[], extra: Record<string, unknown> = {}) => ({ ...createDocument('H'), version: 15, boards, ...extra });
  const side = { id: 'b1', name: 'Side', length: 30, width: 11.25, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [] };
  const good = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 2, count: 21, pitch: 32 / 25.4, acrossFrom: 'min', inset: 1.5 };
  const holesOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).holes;

  it('is at least version 16', () => {
    expect(CURRENT_VERSION).toBe(90);
  });
  it('defaults a v15 part to no holes', () => {
    expect(holesOf(migrateDocument(v15([side])))).toEqual([]);
  });
  it('keeps a well-formed row exactly, a through row included', () => {
    const through = { ...good, id: 'h2', depth: 'through', count: 1, pitch: 0 };
    expect(holesOf(migrateDocument({ ...v15([{ ...side, holes: [good, through] }]), version: 16 }))).toEqual([good, through]);
  });
  it('drops malformed rows and keeps the rest (Review Focus 4)', () => {
    const bad = [
      { ...good, id: 'e1', diameter: 0 },
      { ...good, id: 'e2', depth: 0 },
      { ...good, id: 'e3', depth: 'deep' },
      { ...good, id: 'e4', count: 2.5 },
      { ...good, id: 'e5', count: 0 },
      { ...good, id: 'e6', count: 1e6 },                 // over HOLE_COUNT_MAX: would freeze the view expanding it
      { ...good, id: 'e7', pitch: -1 },
      { ...good, id: 'e8', station: NaN },
      { ...good, id: 'e9', inset: Infinity },
      { ...good, id: 'e10', along: 'thickness' },        // along === face
      { ...good, id: 'e11', acrossFrom: 'top' },
      { ...good, id: 'e12', face: 'depth' },
      'nonsense',
    ];
    const kept = holesOf(migrateDocument({ ...v15([{ ...side, holes: [...bad, good] }]), version: 16 }));
    expect(kept.map((r) => r.id)).toEqual(['h1']);
  });
  it('keeps a faulted but well-formed row (a station past the end)', () => {
    const off = { ...good, station: 40, count: 1 };
    expect(holesOf(migrateDocument({ ...v15([{ ...side, holes: [off] }]), version: 16 }))).toEqual([off]);
  });
  it('repairs a duplicate id per board, the first keeping it (invariant 33)', () => {
    const ids = holesOf(migrateDocument({ ...v15([{ ...side, holes: [good, { ...good, inset: 9.75 }] }]), version: 16 })).map((r) => r.id);
    expect(ids[0]).toBe('h1');
    expect(ids[1]).not.toBe('h1');
  });
  it('gives a Shape its own holes', () => {
    // A one-user shape dissolves on load (invariant 45), so two parts use it.
    const shaped = { id: 'b2', name: 'Side 2', shape: 's1', position: [12, 0, 0], rotation: 0 };
    const shaped2 = { id: 'b3', name: 'Side 3', shape: 's1', position: [24, 0, 0], rotation: 0 };
    const doc = migrateDocument({
      ...v15([shaped, shaped2]), version: 16,
      shapes: [{ id: 's1', length: 30, width: 11.25, thickness: 0.75, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [good] }],
    });
    expect(doc.shapes[0]!.holes).toEqual([good]);
  });
});

describe('units on load', () => {
  it('keeps metric on load and falls back on an unknown display', () => {
    const base = createDocument('U');
    expect(migrateDocument({ ...base, units: { display: 'metric-mm', precision: 32 } }).units).toEqual({ display: 'metric-mm', precision: 32 });
    expect(migrateDocument({ ...base, units: { display: 'furlongs', precision: 16 } }).units).toEqual({ display: 'imperial-fractional', precision: 16 });
    expect(migrateDocument({ ...base, units: undefined }).units).toEqual({ display: 'imperial-fractional', precision: 16 });
  });
  it('defaults a malformed units value: null, a string, an array, or a non-finite precision', () => {
    const base = createDocument('U');
    const fallback = { display: 'imperial-fractional', precision: 16 };
    expect(migrateDocument({ ...base, units: null }).units).toEqual(fallback);
    expect(migrateDocument({ ...base, units: 'metric-mm' }).units).toEqual(fallback);
    expect(migrateDocument({ ...base, units: ['metric-mm', 16] }).units).toEqual(fallback);
    expect(migrateDocument({ ...base, units: { display: 'metric-mm', precision: Infinity } }).units)
      .toEqual({ display: 'metric-mm', precision: 16 });
    expect(migrateDocument({ ...base, units: { display: 'metric-mm', precision: NaN } }).units)
      .toEqual({ display: 'metric-mm', precision: 16 });
  });
});

describe('schema 17: curves (curves spec §2.3, §2.4, §6.1)', () => {
  const v16 = (boards: unknown[], extra: Record<string, unknown> = {}) => ({ ...createDocument('C'), version: 16, boards, ...extra });
  const apron = { id: 'b1', name: 'Apron', length: 30, width: 5, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const arch = { id: 'c1', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [3, 0], segments: [{ type: 'arc', to: [27, 0], side: 'left', rise: 1.5 }, { type: 'line', to: [3, 0] }] };
  const curvesOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).curves;
  const at17 = (curves: unknown[]) => ({ ...v16([{ ...apron, curves }]), version: 17 });

  it('is version 20', () => {
    expect(CURRENT_VERSION).toBe(90);
  });
  it('defaults a v16 part to no curves', () => {
    expect(curvesOf(migrateDocument(v16([apron])))).toEqual([]);
  });
  it('keeps a well-formed curve exactly, a radius arc included', () => {
    const corner = { id: 'c2', through: 'thickness', uFrom: 'max', vFrom: 'min', start: [0, 0], segments: [{ type: 'line', to: [2, 0] }, { type: 'arc', to: [0, 2], side: 'left', radius: 2 }, { type: 'line', to: [0, 0] }] };
    expect(curvesOf(migrateDocument(at17([arch, corner])))).toEqual([arch, corner]);
  });
  it('drops malformed curves and keeps the rest (Review Focus 3)', () => {
    const seg = (s: Record<string, unknown>) => ({ ...arch, segments: [{ ...arch.segments[0], ...s }, arch.segments[1]] });
    const bad = [
      { ...arch, id: 'e1', through: 'depth' },
      { ...arch, id: 'e2', uFrom: 'top' },
      { ...arch, id: 'e3', start: [3] },
      { ...arch, id: 'e4', start: [3, NaN] },
      { ...arch, id: 'e5', segments: [] },
      { ...seg({ rise: 0 }), id: 'e6' },
      { ...seg({ rise: 12.5 }), id: 'e7' },                                    // over half the 24" chord
      { ...seg({ rise: undefined, radius: 11.9 }), id: 'e8' },               // under half the chord
      { ...seg({ radius: 50 }), id: 'e9' },                                  // both rise and radius
      { ...seg({ rise: undefined }), id: 'e10' },                            // neither
      { ...seg({ side: 'up' }), id: 'e11' },
      { ...seg({ to: [3, 0] }), id: 'e12' },                                 // zero-length chord
      { ...arch, id: 'e13', start: [0, 0], segments: [{ type: 'line', to: [4, 0] }, { type: 'line', to: [4, 4] }, { type: 'line', to: [0, 4] }] }, // does not close (P1); has area and no crossing, so only the closure test drops it
      { ...arch, id: 'e14', start: [0, 0], segments: [{ type: 'line', to: [4, 4] }, { type: 'line', to: [4, 0] }, { type: 'line', to: [1, 3] }, { type: 'line', to: [0, 0] }] }, // crosses itself at (2, 2), area 2: only the crossing test drops it
      { ...arch, id: 'e15', start: [0, 0], segments: [{ type: 'line', to: [4, 0] }, { type: 'line', to: [0, 0] }] }, // no area
      { ...arch, id: 'e16', start: [0, 0], segments: [...Array.from({ length: 68 }, (_, k) => ({ type: 'line', to: [k + 1, 0] })), { type: 'line', to: [68, 1] }, { type: 'line', to: [0, 1] }, { type: 'line', to: [0, 0] }] }, // 71 segments, otherwise a valid slot: only the cap drops it
      { ...arch, id: 'e17', segments: [{ ...arch.segments[0], type: undefined }, arch.segments[1]] },     // no type: malformed, not refused
      'nonsense',
    ];
    expect(curvesOf(migrateDocument(at17([...bad, arch]))).map((c) => c.id)).toEqual(['c1']);
  });
  it('drops a curve that crosses itself AS DRAWN, which its chords and crowns alone did not show (fu 878 G-b); a touch is kept', () => {
    // R7's reproduction: two arcs bowing into each other. Judged on chord and crown it passed; built, it removed 113 of 113 in³.
    const crossing = { id: 'x1', through: 'thickness', uFrom: 'max', vFrom: 'min', start: [1.6875, 0], segments: [
      { type: 'arc', to: [2.5625, 2.375], side: 'right', rise: 0.4375 }, { type: 'arc', to: [3.4375, 0], side: 'right', rise: 0.3125 }, { type: 'line', to: [1.6875, 0] }] };
    // The same at a gentler first rise: the drawn arcs no longer cross, and it is kept (the boundary R7 measured, 0.2 vs 0.25).
    const clear = { ...crossing, id: 'x2', segments: [{ ...crossing.segments[0], rise: 0.2 }, crossing.segments[1], crossing.segments[2]] };
    // A Bow: its crown touches its own edge line by design (`segmentsCross`: a touch is not a crossing).
    const bow = { id: 'x3', ...bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 16, rise: 1 }) };
    const part = (curves: unknown[]) => ({ ...createDocument('T'), version: 17, boards: [{ ...createBoard({ id: 'p', name: 'P', length: 16, width: 9.4375, thickness: 0.75 }), curves }] });
    expect(curvesOf(migrateDocument(JSON.parse(JSON.stringify(part([crossing, clear, bow]))))).map((c) => c.id)).toEqual(['x2', 'x3']);
  });
  it('holds a half circle stored a few ulps past its chord to the bound (a metric Half-round notch before 2026-10-22)', () => {
    // 370 mm part: the old preset stored start L/2 − 1, to start + 2, rise 1, against a chord just under 2.
    const start = 370 / 25.4 / 2 - 1;
    const to = start + 2;
    expect(to - start).toBeLessThan(2);
    const notch = { id: 'n1', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [start, 0], segments: [{ type: 'arc', to: [to, 0], side: 'left', rise: 1 }, { type: 'line', to: [start, 0] }] };
    const [kept] = curvesOf(migrateDocument(at17([notch])));
    expect(kept!.segments[0]).toEqual({ type: 'arc', to: [to, 0], side: 'left', rise: (to - start) / 2 });
    expect(curveKindChoice(kept!, apron)).toBe('notch');
    const radiusForm = { ...notch, id: 'n2', segments: [{ type: 'arc', to: [to, 0], side: 'left', radius: (to - start) / 2 - 1e-16 }, notch.segments[1]] };
    expect(curvesOf(migrateDocument(at17([radiusForm])))[0]!.segments[0]).toMatchObject({ radius: (to - start) / 2 });
  });
  it('holds such a notch to the bound on a long metric part too (the rounding scales with the coordinate, not the chord)', () => {
    // Every old preset notch (start L/2 − 1, span 2) and notches of span 1/2, 1 and 4 moved to the far end, 1–3600 mm.
    const dropped: string[] = [];
    for (let mm = 25; mm <= 3600; mm += 1) {
      const L = mm / 25.4;
      for (const [start, span] of [[L / 2 - 1, 2], [L - 1.5, 1], [L - 0.75, 0.5], [L - 4.5, 4]] as const) {
        if (start < 0) continue;
        const to = start + span;
        const c = { id: 'n', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [start, 0], segments: [{ type: 'arc', to: [to, 0], side: 'left', rise: span / 2 }, { type: 'line', to: [start, 0] }] };
        const board = { ...apron, length: Math.max(L, 30), curves: [c] };
        const kept = (migrateDocument({ ...v16([board]), version: 17 }).boards[0] as Board).curves;
        // Past the bound (the case the loader used to drop): kept, at the bound, a notch. A chord that rounded the other
        // way was never dropped (a valid arch a hair short of a half circle) and loads as it always did.
        if (kept.length !== 1) dropped.push(`${mm} mm span ${span}: dropped`);
        else if (span / 2 > (to - start) / 2 && curveKindChoice(kept[0]!, board) !== 'notch') dropped.push(`${mm} mm span ${span}: not a notch`);
      }
    }
    expect(dropped).toEqual([]);
  });
  it('still drops a rise past the bound by more than rounding', () => {
    const c = { id: 'n', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [100, 0], segments: [{ type: 'arc', to: [102, 0], side: 'left', rise: 1 + 1e-9 }, { type: 'line', to: [100, 0] }] };
    expect(curvesOf(migrateDocument(at17([c])))).toEqual([]);
  });
  it('keeps a Bow, whose arc touches the edge at its crown (touching is not crossing)', () => {
    const bow = { id: 'c3', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [0, 0], segments: [{ type: 'line', to: [0, 0.5] }, { type: 'arc', to: [30, 0.5], side: 'right', rise: 0.5 }, { type: 'line', to: [30, 0] }, { type: 'line', to: [0, 0] }] };
    expect(curvesOf(migrateDocument(at17([bow])))).toEqual([bow]);
  });
  it('keeps a faulted but well-formed curve (an arch past the end)', () => {
    const off = { ...arch, segments: [{ type: 'arc', to: [40, 0], side: 'left', rise: 1.5 }, { type: 'line', to: [3, 0] }] };
    expect(curvesOf(migrateDocument(at17([off])))).toEqual([off]);
  });
  it('an unknown segment type refuses the whole document, on a part and on a shape (spec §2.4)', () => {
    // fu 364: `spline` is a known type since free curves; the unknown example is now a type no build reads.
    const spline = { ...arch, segments: [{ type: 'bezier', to: [27, 0], through: [[15, 2]] }, arch.segments[1]] };
    expect(() => migrateDocument(at17([spline]))).toThrow(DocumentError);
    expect(() => migrateDocument(at17([spline]))).toThrow(/newer version of Sloyd/);
    const shaped = { id: 'b2', name: 'Apron 2', shape: 's1', position: [0, 0, 0], rotation: 0 };
    const withShape = { ...v16([shaped]), version: 17, shapes: [{ id: 's1', length: 30, width: 5, thickness: 0.75, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [], curves: [spline] }] };
    expect(() => migrateDocument(withShape)).toThrow(/newer version of Sloyd/);
  });
  it('repairs a duplicate curve id per board, the first keeping it (invariant 33)', () => {
    const ids = curvesOf(migrateDocument(at17([arch, { ...arch, start: [4, 0], segments: [{ type: 'arc', to: [26, 0], side: 'left', rise: 1 }, { type: 'line', to: [4, 0] }] }]))).map((c) => c.id);
    expect(ids[0]).toBe('c1');
    expect(ids[1]).not.toBe('c1');
  });
  it('gives a Shape its own curves', () => {
    // Two users: a one-user shape dissolves on load (invariant 45), which would hide the shape's own curves.
    const shaped = { id: 'b2', name: 'Apron 2', shape: 's1', position: [0, 0, 0], rotation: 0 };
    const shaped2 = { id: 'b3', name: 'Apron 3', shape: 's1', position: [0, 10, 0], rotation: 0 };
    const doc = migrateDocument({ ...v16([shaped, shaped2]), version: 17, shapes: [{ id: 's1', length: 30, width: 5, thickness: 0.75, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [], curves: [arch] }] });
    expect(doc.shapes[0]!.curves).toEqual([arch]);
  });
});

describe('schema 21: a mirrored shaped part (mirrored links, fu 432, spec §3)', () => {
  const shape = { id: 'sh1', ...sharedOf(chiralAll('flat')) };
  const user = (id: string, mirrored?: unknown) =>
    ({ id, name: id, position: [0, 0, 0], rotation: 90, shape: 'sh1', ...(mirrored === undefined ? {} : { mirrored }) });
  const raw = (boards: unknown[], version = 21, definitions: unknown[] = []) =>
    JSON.parse(JSON.stringify({ ...createDocument('M'), version, boards, shapes: [shape], definitions,
      instances: definitions.map((_, i) => ({ id: `i${i}`, name: `Case ${i}`, definition: `d${i + 1}`, position: [40, 0, 0], rotation: 0 })) }));

  it('this build writes 45', () => expect(CURRENT_VERSION).toBe(90));

  it('a v21 shaped part keeps mirrored: true, at the root and in a definition', () => {
    const d = migrateDocument(raw([user('a'), user('b', true)], 21, [{ id: 'd1', boards: [user('c', true), user('e')], instances: [], hardware: [] }]));
    expect(d.version).toBe(90);
    expect((d.boards[1] as { mirrored?: true }).mirrored).toBe(true);
    expect('mirrored' in d.boards[0]!).toBe(false);
    expect((d.definitions[0]!.boards[0] as { mirrored?: true }).mirrored).toBe(true);
    // ...and it resolves mirrored (resolveBoard, the one place it is applied).
    const w = worldParts(d);
    expect(w[1]!.holes).toEqual(mirrorFeatures(w[0]!).holes);
    expect(w[1]!.mirrored).toBe(true);
  });

  it('any value but true is dropped', () => {
    for (const bad of [false, 1, 'true', null, {}]) {
      const d = migrateDocument(raw([user('a'), user('b', bad)]));
      expect('mirrored' in d.boards[1]!, String(bad)).toBe(false);
    }
  });

  it('a plain part never carries it (dropped on load)', () => {
    const plain = { ...chiralAll('flat'), id: 'p', mirrored: true };
    const d = migrateDocument(raw([plain, user('a'), user('b')]));
    expect('mirrored' in d.boards[0]!).toBe(false);
    expect(d.boards[0]!).toEqual(migrateDocument(raw([{ ...chiralAll('flat'), id: 'p' }, user('a'), user('b')])).boards[0]);
  });

  it('a one-user Shape whose user is mirrored dissolves to a plain part with the mirrored features, no flag', () => {
    const d = migrateDocument(raw([user('a', true)]));
    expect(d.shapes).toHaveLength(0);
    const p = d.boards[0]! as Board;
    expect('mirrored' in p).toBe(false);
    expect('shape' in p).toBe(false);
    const unmirrored = migrateDocument(raw([user('a')])).boards[0]! as Board;
    expect(p).toEqual(mirrorFeatures(unmirrored));
  });

  it('a v20 file loads unchanged (its stray flag, if any, is a v21 field: a v20 file has none to keep)', () => {
    const d = migrateDocument(raw([user('a'), user('b')], 20));
    expect(d.version).toBe(90);
    expect(d.boards.some((b) => 'mirrored' in b)).toBe(false);
  });

  it('a file newer than this build is refused', () => {
    expect(() => migrateDocument(raw([user('a'), user('b', true)], CURRENT_VERSION + 1))).toThrow(/newer version of Sloyd/);
  });
});

describe('v21 -> v22: the stored lean (splayed legs spec §3.1, §3.6)', () => {
  const T8 = Math.tan((8 * Math.PI) / 180);
  const legRaw = (over: Record<string, unknown>) => ({ ...createBoard({ name: 'Leg', length: 28, width: 1.75, thickness: 1.75, posture: 'upright' }), ...over });
  const load = (board: Record<string, unknown>, shapes?: unknown[]) =>
    migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [board], ...(shapes ? { shapes } : {}) })));
  const leanOf = (board: Record<string, unknown>) => { const b = load(board).boards[0] as Record<string, unknown>; return b.lean; };

  it('keeps a valid lean on an upright part, deep-equal', () => {
    const lean = { x: 0.2, z: T8, face: 'width' };
    expect(leanOf(legRaw({ lean }))).toEqual(lean);
  });

  it.each([
    ['a non-numeric slope', { x: 'a', z: 0.1, face: 'width' }],
    ['a slope past 1', { x: 2, z: 0, face: 'width' }],
    ['a resultant past 45 degrees', { x: 0.8, z: 0.8, face: 'width' }],
    ['an unknown face', { x: 0.1, z: 0.1, face: 'length' }],
    ['a missing face', { x: 0.1, z: 0.1 }],
    ['a null lean', null],
    ['a zero lean', { x: 0, z: 0, face: 'width' }],
  ])('drops %s and keeps the part', (_n, lean) => {
    const b = load(legRaw({ lean })).boards[0] as Record<string, unknown>;
    expect(b.name).toBe('Leg');
    expect('lean' in b).toBe(false);
  });

  it('drops a lean from a flat part', () => {
    expect(leanOf(legRaw({ posture: 'flat', lean: { x: 0.1, z: 0.1, face: 'width' } }))).toBeUndefined();
  });

  it('stores the seam-free form: a splay-free rake on width loads facing thickness', () => {
    expect(leanOf(legRaw({ lean: { x: 0, z: T8, face: 'width' } }))).toEqual({ x: 0, z: T8, face: 'thickness' });
  });

  it('keeps a lean on a SHAPE, validated by the same rules', () => {
    const shape = (lean: unknown) => ({ id: 's1', length: 28, width: 1.75, thickness: 1.75, posture: 'upright', lean });
    const doc = (lean: unknown) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [{ id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' }, { id: 'b', name: 'B', position: [5, 0, 0], rotation: 0, shape: 's1' }], shapes: [shape(lean)] })));
    expect(doc({ x: 0.1, z: 0.1, face: 'thickness' }).shapes[0]!.lean).toEqual({ x: 0.1, z: 0.1, face: 'thickness' });
    expect('lean' in doc({ x: 3, z: 0, face: 'thickness' }).shapes[0]!).toBe(false);
  });

  it('a lean-free document exports without a lean key', () => {
    expect(JSON.stringify(load(legRaw({})))).not.toContain('"lean"');
  });

  it('a file newer than this build is refused', () => {
    expect(() => migrateDocument({ ...createDocument('T'), version: CURRENT_VERSION + 1 })).toThrow(/newer version of Sloyd/i);
  });
});

describe('schema 23: the stored tilt (angled holes spec §3)', () => {
  const side = { id: 'b1', name: 'Side', length: 30, width: 11.25, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [] };
  const row = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 };
  const at = (version: number, holes: unknown[]) => migrateDocument({ ...createDocument('T'), version, boards: [{ ...side, holes }] });
  const holesOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).holes;

  it('a 23 file keeps a tilted row\'s slopes exactly', () => {
    const r = holesOf(at(23, [{ ...row, tiltAlong: 0.25, tiltAcross: -0.1 }]))[0]!;
    expect(r.tiltAlong).toBe(0.25);
    expect(r.tiltAcross).toBe(-0.1);
  });
  it('a 22 file loads with CURRENT_VERSION 26 and no tilt keys appear', () => {
    const doc = at(22, [row]);
    expect(doc.version).toBe(90);
    expect(CURRENT_VERSION).toBe(90);
    expect(JSON.stringify(holesOf(doc))).not.toContain('tilt');
  });
  it('drops a row whose tilt is malformed, keeping the part', () => {
    for (const bad of [{ tiltAlong: 'x' }, { tiltAlong: NaN }, { tiltAcross: Infinity }, { tiltAlong: 0.8, tiltAcross: 0.8 }, { tiltAlong: 1.5 }]) {
      const doc = at(23, [{ ...row, ...bad }]);
      expect(doc.boards).toHaveLength(1);
      expect(holesOf(doc)).toEqual([]);
    }
  });
  it('the bound\'s edge is kept: 45° on one slope, or 45° in all (withinTiltBound, the ONE bound)', () => {
    for (const edge of [{ tiltAlong: 1 }, { tiltAcross: -1 }, { tiltAlong: 1, tiltAcross: 0 }, { tiltAlong: 0.6, tiltAcross: 0.8 }]) {
      const r = holesOf(at(23, [{ ...row, ...edge }]))[0];
      expect(r, JSON.stringify(edge)).toBeDefined();
      for (const [k, v] of Object.entries(edge)) if (v !== 0) expect(r![k as 'tiltAlong']).toBe(v);
    }
    // Lean's 1e-9 allowance (final review F1): 1 + 1e-9 on a slope or on the resultant is kept; 1 + 1e-8 is dropped.
    for (const edge of [{ tiltAlong: 1 + 1e-9 }, { tiltAcross: -1 - 1e-9 }, { tiltAlong: 0.6, tiltAcross: 0.8 + 1e-9 }]) {
      const r = holesOf(at(23, [{ ...row, ...edge }]))[0];
      expect(r, JSON.stringify(edge)).toBeDefined();
      for (const [k, v] of Object.entries(edge)) expect(r![k as 'tiltAlong']).toBe(v);
    }
    for (const past of [{ tiltAlong: 1 + 1e-8 }, { tiltAcross: -1 - 1e-8 }, { tiltAlong: 0.6, tiltAcross: 0.8 + 1e-8 }, { tiltAlong: 0.6, tiltAcross: 0.81 }]) {
      expect(holesOf(at(23, [{ ...row, ...past }])), JSON.stringify(past)).toEqual([]);
    }
  });
  it('a zero tilt is stored as absent', () => {
    const r = holesOf(at(23, [{ ...row, tiltAlong: 0, tiltAcross: 0.2 }]))[0]!;
    expect('tiltAlong' in r).toBe(false);
    expect(r.tiltAcross).toBe(0.2);
  });
  it('a file newer than this build is refused', () => {
    expect(() => at(CURRENT_VERSION + 1, [row])).toThrow(/newer version of Sloyd/i);
  });
});

describe('schema 24: the stored round tenon (round tenons spec §3)', () => {
  const side = { id: 'b1', name: 'Leg', length: 17, width: 1.5, thickness: 1.5, position: [0, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const min = { id: 't1', end: 'min', diameter: 1, length: 1.5 };
  const max = { id: 't2', end: 'max', diameter: 0.75, length: 1 };
  const at = (version: number, tenons?: unknown) => migrateDocument({ ...createDocument('T'), version, boards: [{ ...side, ...(tenons === undefined ? {} : { tenons }) }] });
  const tenonsOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).tenons;

  it('a 24 file keeps a part\'s tenons exactly', () => {
    const doc = at(24, [min, max]);
    expect(tenonsOf(doc)).toEqual([min, max]);
    expect(CURRENT_VERSION).toBe(90);
  });
  it('a 23 file loads at 26 with no tenons key', () => {
    const doc = at(23);
    expect(doc.version).toBe(90);
    expect('tenons' in doc.boards[0]!).toBe(false);
    expect(JSON.stringify(doc.boards[0])).not.toContain('tenon');
  });
  it('an empty or non-array tenons field stores no key', () => {
    for (const v of [[], null, 'x', {}]) expect('tenons' in at(24, v).boards[0]!, JSON.stringify(v)).toBe(false);
  });
  it('rebuilds a tenon field by field and orders min first', () => {
    const doc = at(24, [max, { ...min, stray: 1 }]);
    expect(tenonsOf(doc)).toEqual([min, max]);
  });
  it('drops a malformed tenon, keeps the part', () => {
    const { end: _e, ...noEnd } = min;
    const bad = [noEnd, { ...min, end: 'top' }, { ...min, diameter: 0 }, { ...min, length: -1 }, { ...min, diameter: NaN }, { ...min, length: Infinity }, { ...min, diameter: '1' }, 'x', null];
    for (const t of bad) {
      const doc = at(24, [t]);
      expect(doc.boards).toHaveLength(1);
      expect('tenons' in doc.boards[0]!, JSON.stringify(t)).toBe(false);
    }
    // A bad entry beside a good one drops only itself.
    expect(tenonsOf(at(24, [{ ...min, diameter: 0 }, max]))).toEqual([max]);
  });
  it('two tenons on one end: the first is kept', () => {
    expect(tenonsOf(at(24, [min, { ...min, id: 't9', diameter: 0.5 }]))).toEqual([min]);
  });
  it('keeps a well-formed faulted tenon (wider than the part)', () => {
    const wide = { ...min, diameter: 4, length: 30 };
    expect(tenonsOf(at(24, [wide]))).toEqual([wide]);
  });
  it('a duplicate tenon id is re-minted, the first keeps its id (inv 33, per board)', () => {
    const ts = tenonsOf(at(24, [min, { ...max, id: 't1' }]))!;
    expect(ts[0]!.id).toBe('t1');
    expect(ts[1]!.id).not.toBe('t1');
    expect(ts[1]!.end).toBe('max');
    // Per board: another board may reuse the id.
    const doc = migrateDocument({ ...createDocument('T'), version: 24, boards: [{ ...side, tenons: [min] }, { ...side, id: 'b2', name: 'Leg 2', tenons: [min] }] });
    expect((doc.boards[1] as Board).tenons![0]!.id).toBe('t1');
  });
  it('a Shape keeps its tenons too; a shape without any has no key', () => {
    const shape = { id: 's1', length: 17, width: 1.5, thickness: 1.5, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
    const out = validateShapes([{ ...shape, tenons: [min] }, { ...shape, id: 's2' }]);
    expect(out[0]!.tenons).toEqual([min]);
    expect('tenons' in out[1]!).toBe(false);
  });
  it('this build\'s ceiling: a file newer than this build is refused', () => {
    expect(() => at(CURRENT_VERSION + 1)).toThrow(DocumentError);
  });
});

describe('schema 30: the stored head (counterbores spec §3)', () => {
  const side = { id: 'b1', name: 'Side', length: 30, width: 11.25, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [] };
  const row = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.1875, depth: 'through', along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5 };
  const bore = { head: 'counterbore', headDiameter: 0.375, headDepth: 0.375 };
  const sink = { head: 'countersink', headDiameter: 0.375, headAngle: 82 };
  const at = (version: number, holes: unknown[]) => migrateDocument({ ...createDocument('T'), version, boards: [{ ...side, holes }] });
  const holesOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).holes;

  it('a 30 file keeps a counterbore exactly', () => {
    const r = holesOf(at(30, [{ ...row, ...bore }]))[0]!;
    for (const [k, v] of Object.entries(bore)) expect(r[k as 'head']).toBe(v);
  });
  it('a 30 file keeps a countersink exactly', () => {
    const r = holesOf(at(30, [{ ...row, ...sink }]))[0]!;
    for (const [k, v] of Object.entries(sink)) expect(r[k as 'head']).toBe(v);
    expect('headDepth' in r).toBe(false);
  });
  it('a 29 file loads at CURRENT_VERSION 30 with no head keys', () => {
    const doc = at(29, [row]);
    expect(doc.version).toBe(90);
    expect(CURRENT_VERSION).toBe(90);
    const r = holesOf(doc)[0]!;
    for (const k of ['head', 'headDiameter', 'headDepth', 'headAngle']) expect(k in r).toBe(false);
  });
  it('drops a row whose head is illegal or malformed (the part is kept)', () => {
    const bad = [
      { ...row, ...bore, headDiameter: 0.1875 },
      { ...row, ...bore, depth: 0.5, headDepth: 0.5 },
      { ...row, ...sink, headAngle: 100 },
      { ...row, ...bore, headAngle: 82 },
      { ...row, headDiameter: 0.375 },
      { ...row, ...bore, tiltAlong: 0.1 },
      { ...row, ...bore, headDepth: NaN },
    ];
    for (const b of bad) {
      const doc = at(30, [b]);
      expect(doc.boards).toHaveLength(1);
      expect(holesOf(doc), JSON.stringify(b)).toEqual([]);
    }
  });
  it('a file newer than this build is refused', () => {
    expect(() => at(CURRENT_VERSION + 1, [row])).toThrow(/newer version of Sloyd/i);
  });
});

describe('schema 37: stored rectangular tenons and mortises (apron tenons spec §3, §6)', () => {
  const part = { id: 'b1', name: 'Leg', length: 29, width: 1.75, thickness: 1.75, position: [0, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const tenon = { id: 'r1', end: 'min', length: 1, width: 2, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'max', thicknessInset: 0.5 };
  const mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 1 };
  const at = (version: number, extra: Record<string, unknown> = {}) => migrateDocument({ ...createDocument('T'), version, boards: [{ ...part, ...extra }] });
  const first = (doc: { boards: unknown[] }) => doc.boards[0] as Board;

  it('a schema-36 file loads with no rectTenons or mortises key', () => {
    const doc = at(36);
    expect('rectTenons' in first(doc)).toBe(false);
    expect('mortises' in first(doc)).toBe(false);
    expect(JSON.stringify(doc)).not.toContain('ortise');
    expect(JSON.stringify(doc)).not.toContain('rectTenons');
    expect(doc.version).toBe(CURRENT_VERSION);
    expect(JSON.stringify(doc)).toBe(JSON.stringify(at(37)));
  });
  it('a 37 file round-trips both keys exactly', () => {
    const tilted = { ...mortise, id: 'm2', tiltAlong: 0.25, tiltAcross: -0.5, twist: 0.125 };
    const doc = at(37, { rectTenons: [tenon], mortises: [mortise, tilted] });
    expect(first(doc).rectTenons).toEqual([tenon]);
    expect(first(doc).mortises).toEqual([mortise, tilted]);
    const again = migrateDocument(JSON.parse(JSON.stringify(doc)));
    expect(JSON.stringify(again)).toBe(JSON.stringify(doc));
  });
  it('a 37 document with tenons and mortises loads to the same JSON bytes it did before', () => {
    const doc = at(37, { rectTenons: [tenon], mortises: [mortise] });
    expect(JSON.stringify(first(doc).rectTenons)).toBe(JSON.stringify([tenon]));
    expect(JSON.stringify(first(doc).mortises)).toBe(JSON.stringify([mortise]));
    expect(first(doc).mortises![0]).toEqual(mortise);
    expect(Object.keys(first(doc).mortises![0]!)).toEqual(Object.keys(mortise));
    expect(Object.keys(first(doc).rectTenons![0]!)).toEqual(Object.keys(tenon));
  });
  it('a malformed mortise (long: 0) is dropped, its siblings kept', () => {
    const doc = at(37, { mortises: [{ ...mortise, id: 'a' }, { ...mortise, id: 'bad', long: 0 }, { ...mortise, id: 'c' }] });
    expect(first(doc).mortises!.map((m) => m.id)).toEqual(['a', 'c']);
    expect('mortises' in first(at(37, { mortises: [{ ...mortise, long: 0 }] }))).toBe(false);
  });
  it('a slope or twist stored as 0, an unknown flag, or face === along drops the mortise', () => {
    for (const bad of [{ tiltAlong: 0 }, { tiltAcross: 0 }, { twist: 0 }, { from: 'mid' }, { acrossFrom: 1 }, { along: 'width' }, { depth: -1 }, { short: NaN }]) {
      expect('mortises' in first(at(37, { mortises: [{ ...mortise, ...bad }] })), JSON.stringify(bad)).toBe(false);
    }
  });
  it('a malformed rect tenon is dropped, and the first on an end wins', () => {
    const doc = at(37, { rectTenons: [{ ...tenon, id: 'bad', width: 0 }, { ...tenon, id: 'first' }, { ...tenon, id: 'second', length: 3 }, { ...tenon, id: 'far', end: 'max' }] });
    expect(first(doc).rectTenons!.map((t) => t.id)).toEqual(['first', 'far']);
    expect('rectTenons' in at(37, { rectTenons: [{ ...tenon, thicknessFrom: 'x' }] })).toBe(false);
  });
  it('duplicate mortise ids: the first keeps its id, the later is re-minted', () => {
    const doc = at(37, { mortises: [{ ...mortise, id: 'dup' }, { ...mortise, id: 'dup', station: 9 }] });
    const ms = first(doc).mortises!;
    expect(ms[0]!.id).toBe('dup');
    expect(ms[1]!.id).not.toBe('dup');
    expect(ms[1]!.station).toBe(9);
  });
  it('round and rect tenons share ONE id scope per board: a rect tenon reusing a round tenon\'s id is re-minted', () => {
    const round = { id: 'same', end: 'min', diameter: 0.5, length: 1 };
    const doc = at(37, { tenons: [round], rectTenons: [{ ...tenon, id: 'same', end: 'max' }] });
    expect(first(doc).tenons![0]!.id).toBe('same');
    expect(first(doc).rectTenons![0]!.id).not.toBe('same');
    expect(first(doc).rectTenons![0]).toMatchObject({ end: 'max', length: 1 });
  });
  it('a file at 60 is refused with the newer-version sentence', () => {
    expect(() => at(91, { mortises: [mortise] })).toThrow(/newer version of Sloyd/i);
  });
});

describe('schema 38: through mortises and wedge kerfs (through-tenons spec §4, §8)', () => {
  const part = { id: 'b1', name: 'Leg', length: 29, width: 1.75, thickness: 1.75, position: [0, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const tenon = { id: 'r1', end: 'min', length: 1, width: 2, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'max', thicknessInset: 0.5 };
  const blind = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 1 };
  const { depth: _depth, ...noDepth } = blind;
  const through = { ...noDepth, through: true };
  const wedged = { ...tenon, wedges: 2, wedgeDepth: 0.5, wedgeKerf: 0.125 };
  const at = (version: number, extra: Record<string, unknown> = {}) => migrateDocument({ ...createDocument('T'), version, boards: [{ ...part, ...extra }] });
  const first = (doc: { boards: unknown[] }) => doc.boards[0] as Board;

  it('is version 38; a file at 60 is refused', () => {
    expect(CURRENT_VERSION).toBe(90);
    expect(() => at(91)).toThrow(/newer version of Sloyd/i);
  });
  it('a through mortise and a wedged tenon round-trip exactly, with no depth key on the through one', () => {
    const doc = at(38, { rectTenons: [wedged], mortises: [through, { ...blind, id: 'm2' }] });
    expect(first(doc).rectTenons).toEqual([wedged]);
    expect(first(doc).mortises).toEqual([through, { ...blind, id: 'm2' }]);
    expect('depth' in first(doc).mortises![0]!).toBe(false);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(doc))))).toBe(JSON.stringify(doc));
  });
  it('drops a malformed through mortise: true WITH a depth, 1, false, and neither through nor depth', () => {
    for (const bad of [{ ...through, depth: 1 }, { ...through, through: 1 }, { ...through, through: false }, { ...noDepth }, { ...noDepth, depth: undefined }]) {
      expect('mortises' in first(at(38, { mortises: [bad] })), JSON.stringify(bad)).toBe(false);
    }
  });
  it('drops a malformed wedge group, and keeps a well-formed tenon whose wedgeDepth reaches past its length', () => {
    for (const bad of [{ wedges: 4 }, { wedges: 0 }, { wedges: 1.5 }, { wedges: 2, wedgeDepth: undefined }, { wedgeKerf: 0 }, { wedgeDepth: -1 }, { wedgeDepth: NaN }]) {
      const t = { ...wedged, ...bad };
      expect('rectTenons' in first(at(38, { rectTenons: [t] })), JSON.stringify(bad)).toBe(false);
    }
    for (const partial of [{ wedges: 2 }, { wedgeDepth: 0.5 }, { wedgeKerf: 0.125 }, { wedges: 2, wedgeDepth: 0.5 }]) {
      expect('rectTenons' in first(at(38, { rectTenons: [{ ...tenon, ...partial }] })), JSON.stringify(partial)).toBe(false);
    }
    expect(first(at(38, { rectTenons: [{ ...wedged, wedgeDepth: 2 }] })).rectTenons).toEqual([{ ...wedged, wedgeDepth: 2 }]);
  });
  it('writes no new key for entries without the fields', () => {
    const doc = at(38, { rectTenons: [tenon], mortises: [blind] });
    expect(JSON.stringify(doc)).not.toMatch(/wedge|through/);
  });
});

describe('schema 38: haunch fields (through-tenons spec §4.3, §8)', () => {
  const part = { id: 'b1', name: 'Leg', length: 29, width: 1.75, thickness: 1.75, position: [0, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const tenon = { id: 'r1', end: 'min', length: 1, width: 2, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'max', thicknessInset: 0.5 };
  const mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 1 };
  const haunched = { ...tenon, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.25 };
  const stepped = { ...mortise, haunchSide: 'min', haunchLong: 0.5, haunchDepth: 0.25 };
  const at = (version: number, extra: Record<string, unknown> = {}) => migrateDocument({ ...createDocument('T'), version, boards: [{ ...part, ...extra }] });
  const first = (doc: { boards: unknown[] }) => doc.boards[0] as Board;

  it('round-trips both groups exactly, a zero inset included', () => {
    const doc = at(38, { rectTenons: [haunched], mortises: [stepped] });
    expect(first(doc).rectTenons).toEqual([haunched]);
    expect(first(doc).mortises).toEqual([stepped]);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(doc))))).toBe(JSON.stringify(doc));
  });
  it('drops a partial or malformed tenon group, keeps a faulted well-formed one', () => {
    const bad = [{ haunchFrom: 'top' }, { haunchInset: -0.1 }, { haunchLength: 0 }, { haunchLength: -1 }, { haunchInset: NaN }, { haunchFrom: undefined }, { haunchInset: undefined }, { haunchLength: undefined }];
    for (const b of bad) expect('rectTenons' in first(at(38, { rectTenons: [{ ...haunched, ...b }] })), JSON.stringify(b)).toBe(false);
    for (const partial of [{ haunchFrom: 'min' }, { haunchInset: 0 }, { haunchLength: 0.25 }, { haunchFrom: 'min', haunchInset: 0 }]) {
      expect('rectTenons' in first(at(38, { rectTenons: [{ ...tenon, ...partial }] })), JSON.stringify(partial)).toBe(false);
    }
    const faulted = { ...haunched, haunchLength: 5 };
    expect(first(at(38, { rectTenons: [faulted] })).rectTenons).toEqual([faulted]);
  });
  it('drops a partial or malformed mortise step group, keeps a faulted well-formed one', () => {
    const bad = [{ haunchSide: 'top' }, { haunchLong: 0 }, { haunchLong: -1 }, { haunchDepth: -1 }, { haunchDepth: 0 }, { haunchDepth: NaN }, { haunchSide: undefined }, { haunchLong: undefined }, { haunchDepth: undefined }];
    for (const b of bad) expect('mortises' in first(at(38, { mortises: [{ ...stepped, ...b }] })), JSON.stringify(b)).toBe(false);
    for (const partial of [{ haunchSide: 'min' }, { haunchLong: 0.5 }, { haunchDepth: 0.25 }, { haunchSide: 'min', haunchLong: 0.5 }]) {
      expect('mortises' in first(at(38, { mortises: [{ ...mortise, ...partial }] })), JSON.stringify(partial)).toBe(false);
    }
    const faulted = { ...stepped, haunchLong: 50, haunchDepth: 40 };
    expect(first(at(38, { mortises: [faulted] })).mortises).toEqual([faulted]);
  });
  it('a 37 project and a chunk-1 38 project load to the same bytes as before (no haunch key written)', () => {
    for (const v of [37, 38]) {
      const doc = at(v, { rectTenons: [tenon], mortises: [mortise] });
      expect(JSON.stringify(doc)).not.toMatch(/haunch/);
      expect(first(doc).rectTenons).toEqual([tenon]);
      expect(first(doc).mortises).toEqual([mortise]);
    }
  });
});
