import { IMPERIAL, imperialAt } from '../units/length';
import { createBoard } from './document';
import { buildDiagrams } from './diagram';
import type { AngleCut, Board, Cut, DiagramView } from './document';
import { depthAtCross, throughOf } from './angleCuts';
import { squareStoolLegs } from './stoolFixture';
import { axisFrame } from './geometry';
import { fingerLayout, fingerSets, notchCuts } from './boxJoints';
import { fingerSetLine } from './boxJointText';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { flatDocument } from './tree';
import type { Dimension, HoleRow, ProfileCut, ProfileEnd, ProfileKind } from './types';
import { canonicalRun, geometryBoard, profileCurve, PROFILE_KINDS } from './profiles';
import { curveLineEntries } from './curveText';
import { camGroove, holeInstances, holeRing, mm } from './holes';
import { camPart, hafele } from './camBoltFixtures';
import { partGeometry } from './bodies';

/** The canonical cut from the joinery work: 3/4" wide, 3/8" deep, 6" along. */
const dado = (over: Partial<Cut> = {}): Cut => ({
  id: 'c1', face: 'thickness', from: 'min', across: 'width',
  offset: 6, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0, ...over,
});

/** A default board is 24" x 5-1/2" x 3/4". */
const board = (...cuts: Cut[]): Board => createBoard({ cuts });

describe('buildDiagrams', () => {
  it('gives a cut-free board one broad-face view with no cuts', () => {
    const views = buildDiagrams(board(), IMPERIAL);
    expect(views).toHaveLength(1);
    expect(views[0].face).toBe('thickness');
    expect(views[0].from).toBe('min');
    expect(views[0].horizontal).toBe('length');
    expect(views[0].vertical).toBe('width');
    expect(views[0].cuts).toEqual([]);
  });

  it('always puts the earlier DIMENSION_ORDER dimension horizontal', () => {
    const views = buildDiagrams(board(
      dado(),
      dado({ id: 'c2', face: 'width', across: 'length', offset: 0.1, width: 0.2 }),
      dado({ id: 'c3', face: 'length', across: 'thickness', offset: 1, width: 0.5 }),
    ), IMPERIAL);
    expect(views.map((v) => [v.face, v.horizontal, v.vertical])).toEqual([
      ['length', 'width', 'thickness'],
      ['width', 'length', 'thickness'],
      ['thickness', 'length', 'width'],
    ]);
  });

  it('R15 (M3 G3): a code-built cut naming one dimension twice opens no view and does not throw', () => {
    // validateCuts drops it on load; a Board built in code still reaches buildDiagrams.
    const views = buildDiagrams(board(dado({ face: 'width', across: 'width' })), IMPERIAL);
    expect(views.map((v) => [v.face, v.from, v.cuts.length])).toEqual([['thickness', 'min', 0]]);
  });

  it('draws a cut as a band spanning the full height', () => {
    const views = buildDiagrams(board(dado()), IMPERIAL);
    expect(views[0].cuts[0].h).toEqual([6, 6.75]);
    expect(views[0].cuts[0].v).toEqual([0, 5.5]);
  });

  it('draws ONE view per physical face, not per (face, across) pair', () => {
    // The defect this round exists to fix: two perpendicular cuts on the same
    // face used to produce two diagrams, each showing one cut and neither
    // showing where they cross.
    const board = createBoard({ length: 24, width: 12, cuts: [
      { id: 'a', face: 'thickness', from: 'min', across: 'width',  offset: 6, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'min', across: 'length', offset: 4, width: 0.75, depth: 0.125, stopMin: 0, stopMax: 0 },
    ]});
    const views = buildDiagrams(board, IMPERIAL);
    expect(views).toHaveLength(1);
    expect(views[0].cuts).toHaveLength(2);
  });

  it('splits the two sides of one face into separate views', () => {
    const board = createBoard({ cuts: [
      { id: 'a', face: 'thickness', from: 'min', across: 'width', offset: 6, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'max', across: 'width', offset: 6, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 },
    ]});
    const views = buildDiagrams(board, IMPERIAL);
    expect(views).toHaveLength(2);
    // Asserts the ACTUAL emitted order, not an alphabetised one: 'min' before
    // 'max' regardless of insertion order, per FROM_ORDER in buildDiagrams —
    // the near side reads first, matching the "(min side)" prose phrasing.
    expect(views.map((v) => v.from)).toEqual(['min', 'max']);
  });

  it('tags each cut with the axis its offset is measured along', () => {
    const views = buildDiagrams(createBoard({ length: 24, width: 12, cuts: [
      { id: 'a', face: 'thickness', from: 'min', across: 'width',  offset: 6, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'min', across: 'length', offset: 4, width: 0.75, depth: 0.125, stopMin: 0, stopMax: 0 },
    ]}), IMPERIAL);
    const byId = Object.fromEntries(views[0].cuts.map((c) => [c.id, c]));
    expect(byId.a.axis).toBe('h');   // across the width -> positioned along the length
    expect(byId.b.axis).toBe('v');   // across the length -> positioned along the width
  });

  it('reports one legend line per distinct crossing depth', () => {
    const views = buildDiagrams(createBoard({ length: 24, width: 12, cuts: [
      { id: 'a', face: 'thickness', from: 'min', across: 'width',  offset: 6, width: 0.75, depth: 0.125, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'min', across: 'length', offset: 4, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 },
    ]}), IMPERIAL);
    expect(views[0].crossings).toEqual(['overlap: 3/8" deep governs']);
  });

  it('collapses two SEPARATE crossings at the same governing depth to one legend line', () => {
    // Four cuts forming a criss-cross grid: two full-width bands (across
    // width, positioned along length) and two full-length bands (across
    // length, positioned along width). Every across-width band crosses every
    // across-length band, giving FOUR distinct, non-adjacent crossing cells —
    // but all four are governed by the same 1/2" cut, so there must be
    // exactly one legend line, not four. A naive `filter+map` without a
    // dedup step would print it once per crossing CELL instead of once per
    // distinct depth.
    const views = buildDiagrams(createBoard({ length: 24, width: 12, cuts: [
      { id: 'a', face: 'thickness', from: 'min', across: 'width',  offset: 2,  width: 1, depth: 0.5, stopMin: 0, stopMax: 0 },
      { id: 'c', face: 'thickness', from: 'min', across: 'width',  offset: 16, width: 1, depth: 0.5, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'min', across: 'length', offset: 2,  width: 1, depth: 0.25, stopMin: 0, stopMax: 0 },
      { id: 'd', face: 'thickness', from: 'min', across: 'length', offset: 8,  width: 1, depth: 0.1, stopMin: 0, stopMax: 0 },
    ]}), IMPERIAL);
    expect(views[0].cells.filter((c) => c.crossing).length).toBeGreaterThan(1);
    expect(views[0].crossings).toEqual(['overlap: 1/2" deep governs']);
  });

  it('reports NO legend line when crossing cuts share a depth', () => {
    const views = buildDiagrams(createBoard({ length: 24, width: 12, cuts: [
      { id: 'a', face: 'thickness', from: 'min', across: 'width',  offset: 6, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'min', across: 'length', offset: 4, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 },
    ]}), IMPERIAL);
    expect(views[0].crossings).toEqual([]);
  });

  it('does not move a band when the cut enters from the far side', () => {
    // `from` now selects a different VIEW; within that view a band still
    // reads out the same region spans. If this fails, the region span is
    // being read out by the wrong key.
    const near = buildDiagrams(board(dado()), IMPERIAL)[0].cuts[0];
    const far = buildDiagrams(board(dado({ from: 'max' })), IMPERIAL)[0].cuts[0];
    expect(far.h).toEqual(near.h);
    expect(far.v).toEqual(near.v);
  });

  it('orders views by DIMENSION_ORDER on face, then from', () => {
    const views = buildDiagrams(board(
      dado({ id: 'c3', face: 'length', across: 'thickness', offset: 1, width: 0.5 }),
      dado(),
      dado({ id: 'c2', face: 'width', across: 'length', offset: 0.1, width: 0.2 }),
    ), IMPERIAL);
    expect(views.map((v) => v.face)).toEqual(['length', 'width', 'thickness']);
  });

  it('orders cuts within a view by their position along the horizontal', () => {
    const views = buildDiagrams(board(
      dado({ id: 'late', offset: 18 }),
      dado({ id: 'early', offset: 2 }),
    ), IMPERIAL);
    expect(views[0].cuts.map((c) => c.id)).toEqual(['early', 'late']);
  });

  it('heads a view with its face and side', () => {
    expect(buildDiagrams(board(dado()), IMPERIAL)[0].heading)
      .toBe('Thickness face — min side');
  });

  it('formats every label at the given precision', () => {
    const [view] = buildDiagrams(board(dado()), IMPERIAL);
    expect(view.hLabel).toBe('24"');
    expect(view.vLabel).toBe('5-1/2"');
    expect(view.cuts[0].offsetLabel).toBe('6"');
    expect(view.cuts[0].widthLabel).toBe('3/4"');
    expect(view.cuts[0].depthLabel).toBe('3/8" deep');
  });

  it('follows the document precision rather than assuming 1/16', () => {
    // 3/8 is unrepresentable at 1/4, so it rounds — proving precision is used.
    const [view] = buildDiagrams(board(dado()), imperialAt(4));
    expect(view.cuts[0].depthLabel).toBe('1/2" deep');
  });

  it('carries the cut kind from cutLabel', () => {
    const flush = dado({ offset: 23.25 });   // reaches the far end: a rabbet
    expect(buildDiagrams(board(dado()), IMPERIAL)[0].cuts[0].kind).toBe('dado');
    expect(buildDiagrams(board(flush), IMPERIAL)[0].cuts[0].kind).toBe('rabbet');
  });

  it('keeps each cut its own id, so two identical cuts stay distinct', () => {
    // cutSignature and setupLine both exclude `id`, so identical cuts collapse
    // there. Here the Cut objects are in hand and the real id costs nothing.
    const views = buildDiagrams(board(dado(), dado({ id: 'c2' })), IMPERIAL);
    expect(views[0].cuts.map((c) => c.id)).toEqual(['c1', 'c2']);
  });

  it('skips a degenerate cut naming one dimension twice', () => {
    // validateCuts drops these on load, but a Board built in code can hold one
    // and this function must not depend on validation having run.
    const views = buildDiagrams(board(dado({ across: 'thickness' })), IMPERIAL);
    expect(views).toHaveLength(1);
    expect(views[0].face).toBe('thickness');
    expect(views[0].cuts).toEqual([]);
  });
});

describe('buildDiagrams — stopped cuts', () => {
  const only = (cut: Cut) => buildDiagrams(board(cut), IMPERIAL)[0].cuts[0];

  it('adds no stop labels to a cut that is not stopped', () => {
    const c = only(dado());
    expect(c.stopMinLabel).toBeUndefined();
    expect(c.stopMaxLabel).toBeUndefined();
    expect(c.lengthLabel).toBeUndefined();
  });

  it('labels one stop and the cut\'s own length', () => {
    const c = only(dado({ stopMax: 1 }));
    expect(c.stopMinLabel).toBeUndefined();
    expect(c.stopMaxLabel).toBe('1"');
    expect(c.lengthLabel).toBe('4-1/2"');
  });

  it('labels both stops of a blind dado', () => {
    const c = only(dado({ stopMin: 1, stopMax: 1.5 }));
    expect(c.stopMinLabel).toBe('1"');
    expect(c.stopMaxLabel).toBe('1-1/2"');
    expect(c.lengthLabel).toBe('3"');
    // Cut-words spec §2.2: closed pocket 3/4 x 3, depth 3/8 not deeper than 3/4 -> 'blind dado', formerly 'mortise'.
    expect(c.kind).toBe('blind dado');
  });

  it('draws a stopped cut as its rectangle', () => {
    // Broad face: horizontal = length, vertical = width (the across axis here).
    const c = only(dado({ stopMin: 1, stopMax: 1.5 }));
    expect(c.h).toEqual([6, 6.75]);
    expect(c.v).toEqual([1, 4]);
  });
});

describe('buildDiagrams — a cut that removes nothing (follow-up 178)', () => {
  it('draws no band for it, and keeps a live cut beside it', () => {
    const views = buildDiagrams(board(dado({ stopMin: 3, stopMax: 3 }), dado({ id: 'c2', offset: 12 })), IMPERIAL);
    expect(views.flatMap((v) => v.cuts.map((c) => c.id))).toEqual(['c2']);
  });

  it('falls back to the plain broad-face drawing when every cut removes nothing', () => {
    const views = buildDiagrams(board(dado({ face: 'width', across: 'length', offset: 30 })), IMPERIAL);
    expect(views).toHaveLength(1);
    expect(views[0].face).toBe('thickness');
    expect(views[0].cuts).toEqual([]);
  });
});

describe('an overhanging cut is drawn by its clipped box (fu 197)', () => {
  const rabbet = (over: Partial<Cut>): Cut => dado({ across: 'width', offset: 0, width: 0.5, depth: 0.25, ...over });
  const shown = (c: Cut) => {
    const cuts = buildDiagrams(board(c), IMPERIAL).flatMap((v) => v.cuts);
    expect(cuts).toHaveLength(1);
    const { h, v, axis, offsetLabel, widthLabel, kind } = cuts[0];
    return { h, v, axis, offsetLabel, widthLabel, kind };
  };

  it('past the MIN end draws the same as its flush twin', () => {
    const over = shown(rabbet({ offset: -0.5, width: 1 }));
    expect(over).toEqual(shown(rabbet({ offset: 0, width: 0.5 })));
    expect([over.h, over.v]).toContainEqual([0, 0.5]);
  });

  it('past the MAX end draws the same as its flush twin', () => {
    const over = shown(rabbet({ offset: 23.75, width: 1 }));
    expect(over).toEqual(shown(rabbet({ offset: 23.75, width: 0.25 })));
    expect([over.h, over.v]).toContainEqual([23.75, 24]);
  });
});

describe('true views (fu 215)', () => {
  const dirOf = (b: Board, d: Dimension): [number, number, number] => {
    const v: [number, number, number] = [0, 0, 0];
    axisFrame(b).forEach((a, i) => { if (a.dim === d) v[i] = a.reversed ? -1 : 1; });
    return v;
  };
  const det3 = (a: number[], b: number[], c: number[]) =>
    a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);

  it('every view is a TRUE view of its face seen from outside, in every posture and turn', () => {
    for (const posture of ['flat', 'on-edge', 'upright'] as const) for (const rotation of [0, 90, 180, 270] as const)
      for (const face of ['thickness', 'width', 'length'] as const) for (const from of ['min', 'max'] as const) {
        const other = (['length', 'width', 'thickness'] as const).filter((x) => x !== face);
        const b: Board = { ...createBoard({ length: 20, width: 6, thickness: 0.75, posture, rotation }),
          cuts: [{ id: 'c', face, from, across: other[0]!, offset: 0.1, width: 0.1, depth: 0.1, stopMin: 0, stopMax: 0 }] };
        const v = buildDiagrams(b, IMPERIAL).find((x) => x.face === face && x.from === from)!;
        const right = dirOf(b, v.horizontal);
        const up = dirOf(b, v.vertical).map((x) => (v.vUp ? x : -x)); // page v grows DOWN unless vUp
        const toward = dirOf(b, face).map((x) => (from === 'max' ? x : -x)); // outward normal
        expect(det3(right, up, toward)).toBe(1);
      }
  });

  it('vUp exactly on thickness|min, width|max, length|min', () => {
    const cuts: Cut[] = [];
    for (const face of ['thickness', 'width', 'length'] as const) for (const from of ['min', 'max'] as const) {
      const other = (['length', 'width', 'thickness'] as const).filter((x) => x !== face);
      cuts.push({ id: `${face}${from}`, face, from, across: other[0]!, offset: 0.1, width: 0.1, depth: 0.1, stopMin: 0, stopMax: 0 });
    }
    const views = buildDiagrams(createBoard({ length: 20, width: 6, thickness: 0.75, cuts }), IMPERIAL);
    expect(views).toHaveLength(6);
    expect(Object.fromEntries(views.map((v) => [v.key, v.vUp]))).toEqual({
      'thickness|min': true, 'thickness|max': false,
      'width|min': false, 'width|max': true,
      'length|min': true, 'length|max': false,
    });
  });
});

describe('angle cuts in part diagrams (spec §4.3)', () => {
  const taper = { id: 'a1', kind: 'taper' as const, face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, points: [[0, 0.625], [24, 0]] as [[number, number], [number, number]] };
  const leg = () => createBoard({ length: 29, width: 1.75, thickness: 1.75, angleCuts: [taper] });

  it('draws the wedge in the view looking along the through dimension', () => {
    const views = buildDiagrams(leg(), IMPERIAL);
    const v = views.find((x) => x.face === 'thickness' && x.from === 'min')!;
    expect(v.angles).toHaveLength(1);
    // h = length, v = width (DIMENSION_ORDER): a triangle (0,0) (0,0.625) (24,0).
    const pts = v.angles[0]!.poly.map(([h, w]) => `${Math.round(h * 1e9) / 1e9},${Math.round(w * 1e9) / 1e9}`).sort();
    expect(pts).toEqual(['0,0', '0,0.625', '24,0'].sort());
    expect(v.angles[0]!.label).toMatch(/^Taper 5\/8"/);
  });
  it('a cut-free board has no angles and still one view', () => {
    const views = buildDiagrams(createBoard({}), IMPERIAL);
    expect(views).toHaveLength(1);
    expect(views[0]!.angles).toEqual([]);
  });
  it('an angle cut that removes nothing is not drawn', () => {
    const b = createBoard({ length: 29, width: 1.75, thickness: 1.75, angleCuts: [{ ...taper, points: [[40, 0], [50, 1]] }] });
    expect(buildDiagrams(b, IMPERIAL).flatMap((v) => v.angles)).toEqual([]);
  });
  it('an angle cut that removes nothing does not even open its view', () => {
    const b = createBoard({ length: 29, width: 1.75, thickness: 1.75, angleCuts: [{ ...taper, face: 'thickness' as const, points: [[40, 0], [50, 1]] }] });
    expect(buildDiagrams(b, IMPERIAL).map((v) => v.key)).toEqual(['thickness|min']);
  });
  it('a dado on the through face\'s max side: that view takes the wedge and no min view is opened (ruling 108)', () => {
    const dado: Cut = { id: 'c1', face: 'thickness', across: 'width', from: 'max', offset: 10, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
    const b = createBoard({ length: 29, width: 1.75, thickness: 1.75, cuts: [dado], angleCuts: [taper] });
    const views = buildDiagrams(b, IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['thickness|max']);
    const pts = views[0]!.angles[0]!.poly.map(([h, w]) => `${Math.round(h * 1e9) / 1e9},${Math.round(w * 1e9) / 1e9}`).sort();
    expect(pts).toEqual(['0,0', '0,0.625', '24,0'].sort());
  });
  it('dadoes on both sides of the through face: both views take the same wedge', () => {
    const near: Cut = { id: 'c1', face: 'thickness', across: 'width', from: 'min', offset: 10, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
    const far: Cut = { ...near, id: 'c2', from: 'max' };
    const views = buildDiagrams(createBoard({ length: 29, width: 1.75, thickness: 1.75, cuts: [near, far], angleCuts: [taper] }), IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['thickness|min', 'thickness|max']);
    expect(views[0]!.angles).toHaveLength(1);
    expect(views[1]!.angles).toEqual(views[0]!.angles);
  });
  it('a plain tapered part opens only the min-side through view', () => {
    expect(buildDiagrams(leg(), IMPERIAL).map((v) => v.key)).toEqual(['thickness|min']);
  });
  it('draws in the other horizontal/vertical pairing (through = length: h = width, v = thickness)', () => {
    const bevel = { id: 'b1', kind: 'bevel' as const, face: 'thickness' as const, from: 'min' as const, along: 'width' as const, alongFrom: 'min' as const, points: [[0, 0.5], [1.75, 0]] as [[number, number], [number, number]] };
    const v = buildDiagrams(createBoard({ length: 29, width: 1.75, thickness: 1.75, angleCuts: [bevel] }), IMPERIAL).find((x) => x.face === 'length' && x.from === 'min')!;
    expect([v.horizontal, v.vertical]).toEqual(['width', 'thickness']);
    const pts = v.angles[0]!.poly.map(([h, t]) => `${Math.round(h * 1e9) / 1e9},${Math.round(t * 1e9) / 1e9}`).sort();
    expect(pts).toEqual(['0,0', '0,0.5', '1.75,0'].sort());
  });
});

describe('a compound miter in the part diagrams (square-set legs §4)', () => {
  const key = (pts: [number, number][]) => pts.map(([a, b]) => `${Math.round(a * 1e9) / 1e9},${Math.round(b * 1e9) / 1e9}`).sort();
  /** The wedge an end cut leaves on one side face, from `depthAtCross` at that face's two corners (never the plane):
   *  h = length, v = the face's other cross dimension, the face itself at `from`'s side. */
  const expected = (b: Board, c: AngleCut, face: 'width' | 'thickness', from: 'min' | 'max') => {
    const other = face === 'width' ? 'thickness' : 'width';
    const at = (v: number) => {
      const pos = { [face]: from === 'min' ? 0 : b[face], [other]: v } as Record<'width' | 'thickness', number>;
      const local = (d: 'width' | 'thickness', side: 'min' | 'max') => (side === 'min' ? pos[d] : b[d] - pos[d]);
      const through = throughOf(c) as 'width' | 'thickness';
      return depthAtCross(c, b, local(c.along as 'width' | 'thickness', c.alongFrom), local(through, c.across!.from));
    };
    const end = (d: number) => (c.from === 'min' ? d : b.length - d);
    return key([[end(0), 0], [end(at(0)), 0], [end(at(b[other])), b[other]], [end(0), b[other]]]);
  };
  const angleOf = (v: DiagramView, id: string) => v.angles.find((a) => a.id === id);

  it('the square stool\'s leg: each end\'s wedge in BOTH side views, each the plane\'s boundary on that view\'s face', () => {
    const leg = squareStoolLegs()[0]!;
    const views = buildDiagrams(leg, IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['width|min', 'thickness|min']);
    for (const c of leg.angleCuts) {
      for (const v of views) {
        const a = angleOf(v, c.id)!;
        expect(a, `${c.from} end in ${v.key}`).toBeDefined();
        expect(key(a.poly), `${c.from} end in ${v.key}`).toEqual(expected(leg, c, v.face as 'width' | 'thickness', v.from));
        expect(a.label).toBe(`Compound miter at the length ${c.from} end: 12.0° across the width, 8.0° across the thickness, long corner at ${c.from === 'min' ? 'the width max side and the thickness max side' : 'the width min side and the thickness min side'} (saw: miter 12.0°, blade tilt 7.8°)`);
      }
    }
  });
  it('each side view draws its OWN face\'s wedge: near and far differ (the plane is not square to either face)', () => {
    const leg = squareStoolLegs()[0]!;
    const far: Cut = { id: 'd', face: 'thickness', across: 'width', from: 'max', offset: 8, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
    const near: Cut = { ...far, id: 'e', face: 'width', across: 'thickness', from: 'max' };
    // A dado on each side of each face (ruling 108: an existing view takes the wedge), so all four side views exist.
    const cuts = [far, near].flatMap((x) => [x, { ...x, id: `${x.id}2`, from: 'min' as const }]);
    const views = buildDiagrams({ ...leg, cuts }, IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['width|min', 'width|max', 'thickness|min', 'thickness|max']);
    const foot = leg.angleCuts.find((c) => c.from === 'min')!;
    for (const face of ['thickness', 'width'] as const) {
      const [lo, hi] = (['min', 'max'] as const).map((from) => angleOf(views.find((v) => v.key === `${face}|${from}`)!, foot.id)!);
      expect(key(lo!.poly)).toEqual(expected(leg, foot, face, 'min'));
      expect(key(hi!.poly)).toEqual(expected(leg, foot, face, 'max'));
      expect(key(hi!.poly)).not.toEqual(key(lo!.poly));
    }
  });
  it('a compound cut biting at one corner only: each face opens the side that shows it (Review Focus 1)', () => {
    const corner: AngleCut = { id: 'k', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'max', points: [[0, -0.25], [1.5, -0.125]], across: { rise: 0.25, from: 'min' } };
    const b = createBoard({ length: 16, width: 1.5, thickness: 1.5, angleCuts: [corner] });
    const views = buildDiagrams(b, IMPERIAL);
    expect(views.map((v) => v.key).sort()).toEqual(['thickness|max', 'width|min']);
    // By hand: on the width min face (s = 1.5) the depth −1/8 + 1/4·(t − 3/4) is 1/16 at t = 1.5 and 0 at t = 1.25; on the
    // thickness max face (t = 1.5) it is 1/16 at width 0 and 0 at width 3/4. Triangles, (length, the other dimension).
    const at = (k: string) => key(angleOf(views.find((v) => v.key === k)!, 'k')!.poly);
    expect(at('width|min')).toEqual(key([[15.9375, 1.5], [16, 1.5], [16, 1.25]]));
    expect(at('thickness|max')).toEqual(key([[15.9375, 0], [16, 0], [16, 0.75]]));
  });
});

describe('holes in the part diagrams (holes spec §4.3, amended)', () => {
  const pins = { id: 'h1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 2, count: 3, pitch: 1.25, acrossFrom: 'min' as const, inset: 1.5 };
  const side = (over: Partial<Board> = {}) => createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75, holes: [pins], ...over });

  it('a part without holes draws exactly what it drew before', () => {
    const plain = createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75 });
    expect(buildDiagrams({ ...plain, holes: [] }, IMPERIAL)).toEqual(buildDiagrams(plain, IMPERIAL));
    expect(buildDiagrams(plain, IMPERIAL)[0]!.holes).toEqual([]);
  });
  it('a holed part with no cuts opens its ENTRY face view, with one circle per hole (Review Focus 4)', () => {
    const views = buildDiagrams(side(), IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['thickness|max']);
    const v = views[0]!;
    expect(v.horizontal).toBe('length');
    expect(v.holes).toEqual([
      { row: 'h1', index: 0, h: 2, v: 1.5, r: 0.125 },
      { row: 'h1', index: 1, h: 3.25, v: 1.5, r: 0.125 },
      { row: 'h1', index: 2, h: 4.5, v: 1.5, r: 0.125 },
    ]);
    expect(v.holeNotes).toEqual([{ row: pins.id, text: expect.stringMatching(/^Row of 3 holes 1\/4" dia × 3\/8" deep/) }]);
  });
  it('a headed row carries headR on its entry circle and a head box on its side view; a headless one has no such key', () => {
    const rabbet = { id: 'c1', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const headed = (r: Partial<HoleRow>) => buildDiagrams(side({ cuts: [rabbet], holes: [{ ...pins, count: 1, depth: 0.5, ...r } as HoleRow] }), IMPERIAL);
    const plain = headed({});
    expect('headR' in plain.find((v) => v.key === 'thickness|max')!.holes[0]!).toBe(false);
    expect('head' in plain.find((v) => v.key === 'width|min')!.holeSides[0]!).toBe(false);
    const cb = headed({ head: 'counterbore', headDiameter: 0.5, headDepth: 0.25 });
    expect(cb.find((v) => v.key === 'thickness|max')!.holes[0]).toMatchObject({ r: pins.diameter / 2, headR: 0.25 });
    const s = cb.find((v) => v.key === 'width|min')!.holeSides[0]!;
    expect(s.head).toMatchObject({ cone: false, v: [0.5, 0.75] });   // from the mouth (3/4) over the head's 1/4
    expect(s.head!.h[1]! - s.head!.h[0]!).toBeCloseTo(0.5, 12);
    const cs = headed({ head: 'countersink', headDiameter: 0.5, headAngle: 90 });
    expect(cs.find((v) => v.key === 'width|min')!.holeSides[0]!.head).toMatchObject({ cone: true, v: [0.625, 0.75] });
  });
  it('a hole into an end opens the length view', () => {
    const dowel = { ...pins, id: 'd', face: 'length' as const, from: 'max' as const, diameter: 0.375, depth: 1, along: 'width' as const, station: 2, count: 1, acrossFrom: 'min' as const, inset: 0.375 };
    const views = buildDiagrams(side({ holes: [dowel] }), IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['length|max']);
    expect(views[0]!.holes).toHaveLength(1);
  });
  it('a view across the axis that exists for another reason shows the depth outline (dashed), not a circle', () => {
    const rabbet = { id: 'c1', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const views = buildDiagrams(side({ cuts: [rabbet] }), IMPERIAL);
    const w = views.find((v) => v.key === 'width|min')!;
    expect(w.holes).toEqual([]);
    expect(w.holeSides).toHaveLength(3);
    expect(w.holeSides[0]).toMatchObject({ row: 'h1', index: 0, h: [1.875, 2.125], v: [0.375, 0.75], axis: 'v', bottomAt: 'vmin' });
    expect(w.holeSides[1]).toMatchObject({ index: 1, h: [3.125, 3.375], v: [0.375, 0.75], axis: 'v', bottomAt: 'vmin' });
    expect(w.holeSides[2]).toMatchObject({ index: 2, h: [4.375, 4.625], v: [0.375, 0.75], axis: 'v', bottomAt: 'vmin' });
    expect(w.holeNotes).toHaveLength(1);
  });
  it('a through hole shows its circle on the far side only when that view exists, and has no bottom', () => {
    const thru = { ...pins, depth: 'through' as const, count: 1 };
    const dado = { id: 'c1', face: 'thickness' as const, from: 'min' as const, across: 'width' as const, offset: 10, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
    const views = buildDiagrams(side({ holes: [thru], cuts: [dado] }), IMPERIAL);
    expect(views.find((v) => v.key === 'thickness|min')!.holes).toHaveLength(1);
    expect(views.find((v) => v.key === 'thickness|max')!.holes).toHaveLength(1);
  });
  it('a through hole does not open the far-side view by itself', () => {
    const views = buildDiagrams(side({ holes: [{ ...pins, depth: 'through' as const, count: 1 }] }), IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['thickness|max']);
  });
  it('a through hole\'s far-side circle and the notes do not depend on row order (R3)', () => {
    const A = { ...pins, id: 'A', depth: 'through' as const, count: 1 };
    const B = { ...pins, id: 'B', from: 'min' as const, station: 6, count: 1 };
    const one = buildDiagrams(side({ holes: [A, B] }), IMPERIAL).find((v) => v.key === 'thickness|min')!;
    const two = buildDiagrams(side({ holes: [B, A] }), IMPERIAL).find((v) => v.key === 'thickness|min')!;
    for (const v of [one, two]) expect(v.holes.map((c) => c.row).sort()).toEqual(['A', 'B']);
    expect(one.holeNotes).toHaveLength(2);
    expect([...two.holes].sort((x, y) => x.row.localeCompare(y.row))).toEqual([...one.holes].sort((x, y) => x.row.localeCompare(y.row)));
    const byRow = (a: { row: string }, b: { row: string }) => a.row.localeCompare(b.row);
    expect([...two.holeNotes].sort(byRow)).toEqual([...one.holeNotes].sort(byRow));
  });
  it('notes come out in stored row order, a sides-only row before a circle row', () => {
    const S = { ...pins, id: 'S', count: 1 }; // thickness|max: sides-only in the width view
    const C = { ...pins, id: 'C', face: 'width' as const, from: 'min' as const, along: 'length' as const, count: 1, depth: 0.25, inset: 0.375 };
    const views = buildDiagrams(side({ holes: [S, C] }), IMPERIAL);
    const w = views.find((v) => v.key === 'width|min')!;
    expect(w.holes.map((c) => c.row)).toEqual(['C']);
    expect(w.holeSides.map((c) => c.row)).toEqual(['S']);
    expect(w.holeNotes).toHaveLength(2);
    expect(w.holeNotes.map((n) => n.row)).toEqual(['S', 'C']);
    expect(w.holeNotes[0]!.text).toBe(buildDiagrams(side({ holes: [S] }), IMPERIAL)[0]!.holeNotes[0]!.text);
  });
  it('a hole entering from the MIN face runs +1: its bottom is at the max of the depth axis', () => {
    // Thickness min, depth 3/8: centre at thickness 0, runs to 0.375; width view v = thickness, so bottom at vmax.
    const rabbet = { id: 'c1', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const w = buildDiagrams(side({ holes: [{ ...pins, from: 'min' as const, count: 1 }], cuts: [rabbet] }), IMPERIAL).find((v) => v.key === 'width|min')!;
    expect(w.holeSides[0]).toMatchObject({ v: [0, 0.375], axis: 'v', bottomAt: 'vmax' });
  });
  it('an end-grain hole across a width view runs along h (axis h)', () => {
    // Into the length max end: centre at length 30, dir -1, depth 1 -> h [29, 30]; width view h = length: bottom at hmin.
    const dowel = { ...pins, id: 'd', face: 'length' as const, from: 'max' as const, diameter: 0.375, depth: 1, along: 'width' as const, station: 2, count: 1, acrossFrom: 'min' as const, inset: 0.375 };
    const rabbet = { id: 'c1', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const w = buildDiagrams(side({ holes: [dowel], cuts: [rabbet] }), IMPERIAL).find((v) => v.key === 'width|min')!;
    expect(w.holeSides[0]).toMatchObject({ h: [29, 30], axis: 'h', bottomAt: 'hmin' });
    const min = buildDiagrams(side({ holes: [{ ...dowel, from: 'min' as const }], cuts: [rabbet] }), IMPERIAL).find((v) => v.key === 'width|min')!;
    expect(min.holeSides[0]).toMatchObject({ h: [0, 1], axis: 'h', bottomAt: 'hmax' });
  });
  it('a faulted row\'s note is its bench line, check suffix included (Review Focus 5)', () => {
    const short = side({ length: 4 });
    const v = buildDiagrams(short, IMPERIAL)[0]!;
    expect(v.holeNotes[0]!.text).toMatch(/— check: hole 3 runs past the length max end$/);
  });
});

describe('buildDiagrams in metric (chunk 2)', () => {
  const MM = { display: 'metric-mm' as const, precision: 16 };
  it('metric part-diagram labels are bare mm', () => {
    const b = createBoard({ length: 30, width: 5.5, thickness: 0.75 });
    const v = buildDiagrams(b, MM)[0]!;
    expect(v.hLabel).toBe('762');
    expect(v.vLabel).toBe('140');
  });
});

import { archCurve, bowCurve, defaultCorners, twiceArea } from './curves';
import { curveLine } from './curveText';

describe('curves on part diagrams (curves spec §5.2; Q5, Q6)', () => {
  // Flat 30 x 5 x 3/4 apron, an arch on the width min side, 3" in from each end, 1-1/2" rise (R = 48.75, sweep 0.49742).
  const arch = { id: 'a', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.5 }) };
  const rabbet = (from: 'min' | 'max') => ({ id: `r${from}`, face: 'width' as const, from, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 });
  const apron = (over: Partial<Board> = {}) => createBoard({ length: 30, width: 5, thickness: 0.75, curves: [arch], ...over });

  it('a curve opens its through face\'s min-side view and draws the waste there, at the drawing tolerance', () => {
    const views = buildDiagrams(apron(), IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['thickness|min']);
    const [c] = views[0]!.curves;
    expect(c!.id).toBe('a');
    // Segment area R^2/2 (theta - sin theta) = 2376.5625/2 * (0.49742 - sin 0.49742) = 23.94..; inscribed chords at
    // 0.001" lose under (2/3) * 0.001 * 24.25 = 0.016.
    const theta = 2 * Math.asin(12 / 48.75);
    const exact = (48.75 ** 2 / 2) * (theta - Math.sin(theta));
    const area = Math.abs(twiceArea(c!.poly)) / 2;
    expect(area).toBeLessThanOrEqual(exact + 1e-9);
    expect(exact - area).toBeLessThan(0.02);
    // 39 fine chords plus the closing line: 40 vertices (curveOutline: one point per segment start and per interior node).
    expect(c!.poly).toHaveLength(40);
  });

  it('a curve that runs off the part draws only inside it (Review Focus 4)', () => {
    const off = { id: 'o', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: -2, span: 10, rise: 1 }) };
    const [v] = buildDiagrams(createBoard({ length: 30, width: 5, thickness: 0.75, curves: [off] }), IMPERIAL);
    const poly = v!.curves[0]!.poly;
    expect(Math.min(...poly.map((p) => p[0]))).toBeCloseTo(0, 12);
    expect(poly.every(([h, w]) => h >= -1e-12 && h <= 30 + 1e-12 && w >= -1e-12 && w <= 5 + 1e-12)).toBe(true);
  });

  it('the arch\'s two ends draw as lines across the thickness on the arched edge\'s view only (Q5)', () => {
    const views = buildDiagrams(apron({ cuts: [rabbet('min'), rabbet('max')] }), IMPERIAL);
    const near = views.find((v) => v.key === 'width|min')!;
    const far = views.find((v) => v.key === 'width|max')!;
    // Width face: horizontal length, vertical thickness; the arch runs through the thickness (vertical).
    expect(near.curveLines).toEqual([{ id: 'a', along: 'v', at: 3 }, { id: 'a', along: 'v', at: 27 }]);
    expect(far.curveLines).toEqual([]);
    expect(near.curveNotes).toEqual([{ key: 'a', text: curveLine(apron(), arch, IMPERIAL) }]);
    expect(far.curveNotes).toEqual([]);
  });

  it('a bow and rounded corners draw no lines (their ends are at the outline, their joins smooth)', () => {
    const bow = { id: 'b', ...bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 30, rise: 0.5 }) };
    const corners = defaultCorners({ length: 30, width: 5, thickness: 0.75 }).map((c, i) => ({ id: `k${i}`, ...c }));
    const views = buildDiagrams(createBoard({ length: 30, width: 5, thickness: 0.75, curves: [bow, ...corners], cuts: [rabbet('min'), rabbet('max')] }), IMPERIAL);
    expect(views.flatMap((v) => v.curveLines)).toEqual([]);
  });

  it('four corners: one note in the through view, the collapsed line (Q6)', () => {
    const corners = defaultCorners({ length: 36, width: 20, thickness: 0.75 }).map((c, i) => ({ id: `k${i}`, ...c }));
    const [v] = buildDiagrams(createBoard({ length: 36, width: 20, thickness: 0.75, curves: corners }), IMPERIAL);
    expect(v!.curves).toHaveLength(4);
    expect(v!.curveNotes).toEqual([{ key: 'k0', text: 'Round all four corners to a 1" radius' }]);
  });

  it('a hole\'s entry view takes the curve: no second view of the face (Q5, order-independent)', () => {
    const hole = { id: 'h', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 1.5, count: 1, pitch: 0, acrossFrom: 'max' as const, inset: 1 };
    const views = buildDiagrams(apron({ holes: [hole] }), IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['thickness|max']);
    expect(views[0]!.curves).toHaveLength(1);
  });

  it('both sides of the through face, when both exist, each draw the waste', () => {
    const dado = (from: 'min' | 'max') => ({ id: `d${from}`, face: 'thickness' as const, from, across: 'width' as const, offset: 1, width: 0.5, depth: 0.125, stopMin: 0, stopMax: 0 });
    const views = buildDiagrams(apron({ cuts: [dado('min'), dado('max')] }), IMPERIAL);
    expect(views.filter((v) => v.curves.length === 1).map((v) => v.key)).toEqual(['thickness|min', 'thickness|max']);
  });

  it('a curve run wholly off its face draws no waste but still lists its faulted note', () => {
    const off = { id: 'o', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 40, span: 10, rise: 1 }) };
    const views = buildDiagrams(apron({ curves: [off] }), IMPERIAL);
    const v = views.find((x) => x.key === 'thickness|min')!;
    expect(v.curves).toHaveLength(0);
    expect(v.curveNotes).toHaveLength(1);
    expect(v.curveNotes[0]!.text).toContain('— check:');
  });
});

describe('stopped profiles on part diagrams (profile runs a2, P16)', () => {
  // A 30 x 10 x 3/4 shelf, the profile on the width max side's top edge, run along the length.
  const dims = { length: 30, width: 10, thickness: 0.75 };
  const shelf = (kind: ProfileKind, size: number, lo: number | null, hi: number | null): Board => {
    const side = { across: 'width' as const, from: 'max' as const };
    const start: ProfileEnd = lo === null ? { side, through: 'min' } : { side, from: 'min', at: lo };
    const end: ProfileEnd = hi === null ? { side: { ...side }, through: 'max' } : { side: { ...side }, from: 'max', at: hi };
    const p: ProfileCut = { id: 'p', face: 'max', kind, size, fillet: 0, facing: 'face', run: canonicalRun(dims, 'max', { start, end }) };
    return createBoard({ id: 'b1', name: 'Shelf', ...dims, profiles: [p] });
  };
  const idOf = (b: Board) => geometryBoard(b).curves.at(-1)!.id;
  const noteOf = (b: Board) => curveLineEntries(b, IMPERIAL).find((e) => e.ids.includes(idOf(b)))!.text;

  it('a profile stopped at both ends hatches no end view and opens none', () => {
    const b = shelf('roundover', 0.25, 3, 3);
    const views = buildDiagrams(b, IMPERIAL);
    expect(views.filter((v) => v.face === 'length')).toEqual([]);
    expect(views.flatMap((v) => v.curves)).toEqual([]);
  });
  it('it opens its side (width max) view and is noted there — a roundover draws no sharp-vertex line', () => {
    const b = shelf('roundover', 0.25, 3, 3);
    const views = buildDiagrams(b, IMPERIAL);
    expect(views.map((v) => v.key)).toEqual(['width|max']);
    expect(noteOf(b)).toContain('(stopped)');
    expect(views[0]!.curveNotes).toEqual([{ key: idOf(b), text: noteOf(b) }]);
    expect(views[0]!.curveLines).toEqual([]);
  });
  it('an end view that exists for another reason takes no hatch and no note from a stopped end', () => {
    const bore: HoleRow = { id: 'h1', face: 'length', from: 'max', diameter: 0.25, depth: 0.5, along: 'width', alongFrom: 'min', station: 3, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
    const b = { ...shelf('cove', 0.375, 3, 3), holes: [bore] };
    const end = buildDiagrams(b, IMPERIAL).find((v) => v.key === 'length|max')!;
    expect(end.curves).toEqual([]);
    expect(end.curveNotes).toEqual([]);
  });
  it('a stopped cove\'s sharp-vertex line in the side view runs from 3 to 27 (lo/hi)', () => {
    const b = shelf('cove', 0.375, 3, 3);
    const side = buildDiagrams(b, IMPERIAL).find((v) => v.key === 'width|max')!;
    // The cove meets the side face 3/8" down from the top: thickness 0.375.
    expect(side.curveLines).toEqual([{ id: idOf(b), along: 'h', at: expect.closeTo(0.375, 12), lo: 3, hi: 27 }]);
    expect(side.curveNotes).toEqual([{ key: idOf(b), text: noteOf(b) }]);
  });
  it('a half-stopped profile hatches the end it runs out through, and only that end', () => {
    for (const [lo, hi, open] of [[null, 10, 'min'], [10, null, 'max']] as const) {
      const b = shelf('cove', 0.375, lo, hi);
      const views = buildDiagrams(b, IMPERIAL);
      const ends = views.filter((v) => v.face === 'length');
      expect(ends.map((v) => v.key), `${lo}..${hi}`).toEqual([`length|${open}`]);
      expect(ends[0]!.curves).toHaveLength(1);
      expect(ends[0]!.curveNotes).toEqual([{ key: idOf(b), text: noteOf(b) }]);
      // Both end views present (a bore into the other end): the stopped end still takes no hatch.
      const other = open === 'min' ? 'max' : 'min';
      const bore: HoleRow = { id: 'h1', face: 'length', from: other, diameter: 0.25, depth: 0.5, along: 'width', alongFrom: 'min', station: 3, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
      const both = buildDiagrams({ ...b, holes: [bore] }, IMPERIAL);
      expect(both.find((v) => v.key === `length|${other}`)!.curves).toEqual([]);
      expect(both.find((v) => v.key === `length|${open}`)!.curves).toHaveLength(1);
    }
  });
  it('the four-edge profile sets\' diagrams are a1\'s, byte for byte (pinned by hash at 3a0c3fa)', () => {
    const fnv = (x: string) => { let h = 0x811c9dc5; for (let i = 0; i < x.length; i += 1) { h ^= x.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); };
    const PINNED: Record<string, string> = { roundover: '69008b7c', cove: 'a8f2c73a', ogee: '14b98e9f', bead: '12a53626', thumbnail: '28344b34' };
    for (const kind of PROFILE_KINDS) {
      if (kind === 'chamfer') continue;   // pinned at 3a0c3fa, before the chamfer kind existed
      const sz = kind === 'thumbnail' ? { size: 0.75, depth: 0.25 } : kind === 'bead' ? { size: 0.25, fillet: 0.0625 } : { size: 0.375, fillet: 0 };
      const b = createBoard({ id: 'b1', name: 'Top', length: 36, width: 20, thickness: 0.75, curves: (['length', 'width'] as const).flatMap((through) =>
        (['min', 'max'] as const).map((uFrom) => ({ id: `${through}${uFrom}`, ...profileCurve({ through, uFrom, vFrom: 'max', facing: 'v', kind, ...sz }) }))) });
      expect(fnv(JSON.stringify(buildDiagrams(b, IMPERIAL))), kind).toBe(PINNED[kind]);
    }
  });
});

describe('a tilted bore in the part diagrams (angled holes spec §8)', () => {
  // Entered from the top (thickness max), 1/4" dia, at length 5, width 2; the thickness view draws length h, width v.
  const pin = { id: 'h1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 5, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 2 };
  const side = (holes: HoleRow[], cuts: Cut[] = []) => createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75, holes, cuts });
  const T20 = Math.tan((20 * Math.PI) / 180);
  const C20 = Math.cos((20 * Math.PI) / 180);
  const r = 0.125;
  const DEG = Math.PI / 180;
  /** The ellipse's `ry` axis, in the view's (h, v), from `rot` (SVG's rotate: the local y axis goes to (−sin, cos)). */
  const ryAxis = (rot: number) => [-Math.sin(rot * DEG), Math.cos(rot * DEG)];
  const minDado = { id: 'c1', face: 'thickness' as const, from: 'min' as const, across: 'width' as const, offset: 10, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
  const rabbet = { id: 'c2', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };

  it('the entry view: rx = r, ry = r / cos θ along the tilt (a tilt along the length: ry along h)', () => {
    const v = buildDiagrams(side([{ ...pin, tiltAlong: T20 }]), IMPERIAL).find((w) => w.key === 'thickness|max')!;
    expect(v.holes).toHaveLength(1);
    const e = v.holes[0]!;
    expect(e).toMatchObject({ row: 'h1', index: 0, h: 5, v: 2, r, rx: r });
    expect(e.ry).toBeCloseTo(r / C20, 12);
    expect(e.rot).toBe(90);
  });
  it('a compound tilt: the ellipse is rotated by the sightline (ry along the bit\'s lateral travel), signed by the flags', () => {
    const a = 0.3; const c = 0.2;   // sightline atan2(0.2, 0.3) ≈ 33.7° from the length
    const sight = Math.atan2(c, a) / DEG;
    const theta = Math.atan(Math.hypot(a, c));
    const one = buildDiagrams(side([{ ...pin, tiltAlong: a, tiltAcross: c }]), IMPERIAL)[0]!.holes[0]!;
    expect(one.rx).toBe(r);
    expect(one.ry).toBeCloseTo(r / Math.cos(theta), 12);
    expect(one.rot! + 90).toBeCloseTo(sight, 12);
    // Across from the max side: the tilt runs toward −width, so the ry axis is at −sightline.
    const two = buildDiagrams(side([{ ...pin, acrossFrom: 'max' as const, tiltAlong: a, tiltAcross: c }]), IMPERIAL)[0]!.holes[0]!;
    // The ry axis is a line: its direction from `rot` is parallel (either way) to the bit's lateral travel (a, −c).
    const [dh, dv] = ryAxis(two.rot!);
    expect(dh! * -c - dv! * a).toBeCloseTo(0, 12);
    expect(Math.abs(dh! * a + dv! * -c)).toBeCloseTo(Math.hypot(a, c), 12);
    expect(two.rot).toBeGreaterThan(-90);
    expect(two.rot).toBeLessThanOrEqual(90);
  });
  it('a through bore\'s exit ellipse sits T·tan θ along the tilt, the same shape', () => {
    const a = 0.3; const c = 0.2;
    const views = buildDiagrams(side([{ ...pin, depth: 'through', tiltAlong: a, tiltAcross: c }], [minDado]), IMPERIAL);
    const entry = views.find((w) => w.key === 'thickness|max')!.holes[0]!;
    const exit = views.find((w) => w.key === 'thickness|min')!.holes[0]!;
    expect(exit.h).toBeCloseTo(5 + 0.75 * a, 12);
    expect(exit.v).toBeCloseTo(2 + 0.75 * c, 12);
    expect(Math.hypot(exit.h - entry.h, exit.v - entry.v)).toBeCloseTo(0.75 * Math.hypot(a, c), 12);   // T·tan θ
    expect([exit.rx, exit.ry, exit.rot]).toEqual([entry.rx, entry.ry, entry.rot]);
  });
  it('a side view draws a through bore as a band slanted by θ: four corners, mouth to exit', () => {
    const w = buildDiagrams(side([{ ...pin, depth: 'through', tiltAlong: T20 }], [rabbet]), IMPERIAL).find((x) => x.key === 'width|min')!;
    expect(w.holeSides).toHaveLength(1);
    const s = w.holeSides[0]!;
    expect(s).toMatchObject({ axis: 'v', bottomAt: null });
    const q = s.quad!;
    expect(q).toHaveLength(4);
    // Entry corners on the top face (v = 0.75), r / cos θ either side of the mouth centre; the far ones on v = 0.
    expect(q[0]![1]).toBe(0.75); expect(q[3]![1]).toBe(0.75);
    expect(q[1]![1]).toBeCloseTo(0, 12); expect(q[2]![1]).toBeCloseTo(0, 12);
    expect([q[0]![0], q[3]![0]].sort((x, y) => x - y)).toEqual([expect.closeTo(5 - r / C20, 12), expect.closeTo(5 + r / C20, 12)]);
    for (const [e, f] of [[q[0]!, q[1]!], [q[3]!, q[2]!]] as const) {
      expect(Math.atan2(f[0] - e[0], e[1] - f[1]) / DEG).toBeCloseTo(20, 12);   // each wall slants by θ
    }
    // The span is the band's box.
    expect(s.h[0]).toBeCloseTo(5 - r / C20, 12);
    expect(s.h[1]).toBeCloseTo(5 + 0.75 * T20 + r / C20, 12);
    expect(s.v).toEqual([expect.closeTo(0, 12), 0.75]);
  });
  it('a blind tilted bore\'s band ends on the bottom disc, square to the bit, depth along the bit', () => {
    const w = buildDiagrams(side([{ ...pin, tiltAlong: T20 }], [rabbet]), IMPERIAL).find((x) => x.key === 'width|min')!;
    const s = w.holeSides[0]!;
    expect(s.bottomAt).toBe('vmin');
    const q = s.quad!;
    const S20 = Math.sin(20 * DEG);
    const cb = [5 + 0.375 * S20, 0.75 - 0.375 * C20];   // the bottom disc's centre
    const mid = [(q[1]![0] + q[2]![0]) / 2, (q[1]![1] + q[2]![1]) / 2];
    mid.forEach((x, i) => expect(x).toBeCloseTo(cb[i]!, 12));
    expect(Math.hypot(q[1]![0] - q[2]![0], q[1]![1] - q[2]![1])).toBeCloseTo(2 * r, 12);
    // The bottom is square to the bit (S20, −C20).
    expect((q[1]![0] - q[2]![0]) * S20 - (q[1]![1] - q[2]![1]) * C20).toBeCloseTo(0, 12);
    // Each wall runs parallel to the bit.
    for (const [e, f] of [[q[0]!, q[1]!], [q[3]!, q[2]!]] as const) expect((f[0] - e[0]) * C20 + (f[1] - e[1]) * S20).toBeCloseTo(0, 12);
  });
  it('a compound tilt\'s band: the mouth corners span the mouth ring exactly, the walls 2r apart square to the bit', () => {
    const row = { ...pin, depth: 'through' as const, tiltAlong: 0.3, tiltAcross: 0.2 };
    const w = buildDiagrams(side([row], [rabbet]), IMPERIAL).find((x) => x.key === 'width|min')!;
    const q = w.holeSides[0]!.quad!;
    const hole = holeInstances(side([row]), row)[0]!;
    // The mouth ring (fine) seen in this view (h = length): its extent along the length, from the ring itself.
    const ring = holeRing(hole, 0, 4096).map((p) => p[0]!);
    const [lo, hi] = [Math.min(q[0]![0], q[3]![0]), Math.max(q[0]![0], q[3]![0])];
    expect(lo).toBeCloseTo(Math.min(...ring), 6);
    expect(hi).toBeCloseTo(Math.max(...ring), 6);
    expect(lo).toBeLessThanOrEqual(Math.min(...ring));
    expect(hi).toBeGreaterThanOrEqual(Math.max(...ring));
    // Projected bit (0.3, −1) in (h, v): each wall parallel to it, the two 2r apart along its normal.
    const L = Math.hypot(0.3, 1);
    for (const [e, f] of [[q[0]!, q[1]!], [q[3]!, q[2]!]] as const) expect((f[0] - e[0]) * 1 + (f[1] - e[1]) * 0.3).toBeCloseTo(0, 12);
    expect(Math.abs(((q[0]![0] - q[3]![0]) * 1 + (q[0]![1] - q[3]![1]) * 0.3) / L)).toBeCloseTo(2 * r, 12);
  });
  it('a side view the tilt runs toward shows no slant (the end view of a length tilt)', () => {
    const end = { id: 'c3', face: 'length' as const, from: 'min' as const, across: 'width' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const v = buildDiagrams(side([{ ...pin, depth: 'through', tiltAlong: T20 }], [end]), IMPERIAL).find((x) => x.key === 'length|min')!;
    expect(v.horizontal).toBe('width');
    const q = v.holeSides[0]!.quad!;
    // Each wall stands square to the faces at width 2 ± r, from the top (v = 0.75) to the bottom (v = 0).
    expect(q.map((p) => p[0]).sort((x, y) => x - y)).toEqual([2 - r, 2 - r, 2 + r, 2 + r].map((x) => expect.closeTo(x, 12)));
    expect(q[0]![0]).toBeCloseTo(q[1]![0], 12);
    expect(q[3]![0]).toBeCloseTo(q[2]![0], 12);
    expect(q.map((p) => p[1])).toEqual([0.75, 0, 0, 0.75].map((x) => expect.closeTo(x, 12)));
  });
  it('a square hole carries none of the new fields', () => {
    const v = buildDiagrams(side([pin], [rabbet]), IMPERIAL);
    for (const w of v) {
      for (const c of w.holes) expect(Object.keys(c)).toEqual(['row', 'index', 'h', 'v', 'r']);
      for (const s of w.holeSides) expect(Object.keys(s)).toEqual(['row', 'index', 'h', 'v', 'axis', 'bottomAt']);
    }
  });
});

describe('round tenons in the part diagrams (round tenons spec §8)', () => {
  // A 2 x 2 x 20 leg with a 1" tenon 3" long at its max end: the shoulder at 17.
  const tenon = { id: 't', end: 'max' as const, diameter: 1, length: 3 };
  const leg = (extra: Partial<Board> = {}) => createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, ...extra });
  const drawsNoCurve = (vs: ReturnType<typeof buildDiagrams>) => vs.forEach((v) => {
    expect(v.curves, v.key).toEqual([]);
    expect(v.curveLines, v.key).toEqual([]);
    expect(v.curveNotes, v.key).toEqual([]);
  });

  it('the end view draws the circle; a side view (opened when none exists) draws the shoulder; never as a curve', () => {
    const vs = buildDiagrams(leg({ tenons: [tenon] }), IMPERIAL);
    expect(vs.map((v) => v.key)).toEqual(['length|max', 'thickness|min']);
    for (const v of vs) expect(v.tenons, v.key).toEqual([{ end: 'max', diameter: 1, shoulder: 17 }]);
    drawsNoCurve(vs);
  });

  it('a min-end tenon opens the min end view; its shoulder at its length', () => {
    const vs = buildDiagrams(leg({ tenons: [{ ...tenon, end: 'min', length: 2.5 }] }), IMPERIAL);
    expect(vs.map((v) => v.key)).toEqual(['length|min', 'thickness|min']);
    for (const v of vs) expect(v.tenons).toEqual([{ end: 'min', diameter: 1, shoulder: 2.5 }]);
  });

  it('every existing side view draws it, and no sharp-vertex line from the view curves', () => {
    const bore: HoleRow = { id: 'h', face: 'width', from: 'min', diameter: 0.5, depth: 'through', along: 'length', alongFrom: 'min',
      station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 };
    const vs = buildDiagrams(leg({ tenons: [tenon], holes: [bore] }), IMPERIAL);
    expect(vs.map((v) => v.key)).toEqual(['length|max', 'width|min']);   // no thickness view opened: a side view exists
    for (const v of vs) expect(v.tenons, v.key).toEqual([{ end: 'max', diameter: 1, shoulder: 17 }]);
    drawsNoCurve(vs);
  });

  it('a mitered tip: the shoulder the tenon\'s length in from where the miter meets the axis', () => {
    const miter = { id: 'm', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'width' as const,
      alongFrom: 'min' as const, points: [[0, 0.25], [2, 0.75]] as [[number, number], [number, number]] };
    const vs = buildDiagrams(leg({ tenons: [tenon], angleCuts: [miter] }), IMPERIAL);
    expect(vs.map((v) => v.key)).toEqual(['length|max', 'thickness|min']);
    expect(vs[0]!.tenons).toEqual([{ end: 'max', diameter: 1, shoulder: 16.5 }]);
    // Fix round 1: each side stops at the miter line. The miter's depth runs 0.25 → 0.75 linearly across the width (its
    // stored points), so the thickness view's sides at width 0.5 and 1.5 meet it at 20 − 0.375 and 20 − 0.625.
    const depth = (w: number) => 0.25 + (0.75 - 0.25) * (w / 2);
    expect(vs[1]!.tenons).toEqual([{ end: 'max', diameter: 1, shoulder: 16.5, tip: [20 - depth(0.5), 20 - depth(1.5)] }]);
    // A width view (vertical = thickness): both sides are the generators at width 1, the miter's centre depth 0.5.
    const bore: HoleRow = { id: 'h', face: 'width', from: 'min', diameter: 0.5, depth: 'through', along: 'length', alongFrom: 'min',
      station: 8, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 };
    const wv = buildDiagrams(leg({ tenons: [tenon], angleCuts: [miter], holes: [bore] }), IMPERIAL).find((v) => v.key === 'width|min')!;
    expect(wv.tenons).toEqual([{ end: 'max', diameter: 1, shoulder: 16.5, tip: [20 - depth(1), 20 - depth(1)] }]);
    // A min-end miter (depth 0.25 → 0.75 across the width again): the tip stations are measured from 0.
    const foot = { ...miter, from: 'min' as const };
    const mv = buildDiagrams(leg({ tenons: [{ ...tenon, end: 'min' }], angleCuts: [foot] }), IMPERIAL).find((v) => v.key === 'thickness|min')!;
    const { tip, ...rest } = mv.tenons![0]!;
    expect(rest).toEqual({ end: 'min', diameter: 1, shoulder: 3.5 });
    [depth(0.5), depth(1.5)].forEach((want, i) => expect(tip![i]).toBeCloseTo(want, 12));
  });

  it('the side view a tenon opens is opened BEFORE the holes are drawn: an end bore\'s depth box shows in it', () => {
    const bore: HoleRow = { id: 'h', face: 'length', from: 'min', diameter: 0.5, depth: 2, along: 'width', alongFrom: 'min',
      station: 1, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 };
    const vs = buildDiagrams(leg({ tenons: [tenon], holes: [bore] }), IMPERIAL);
    expect(vs.map((v) => v.key)).toEqual(['length|min', 'length|max', 'thickness|min']);
    const side = vs.find((v) => v.key === 'thickness|min')!;
    expect(side.holeSides.map((h) => [h.h, h.v])).toEqual([[[0, 2], [0.75, 1.25]]]);
    expect(side.tenons).toEqual([{ end: 'max', diameter: 1, shoulder: 17 }]);
    // The min end view (the bore's) shows no tenon: the tenon is at the max end.
    expect(vs.find((v) => v.key === 'length|min')!.tenons).toBeUndefined();
  });

  it('a FAULTED tenon builds nothing and draws nothing: the diagrams are the tenon-free part\'s', () => {
    expect(buildDiagrams(leg({ tenons: [{ ...tenon, diameter: 2 }] }), IMPERIAL)).toEqual(buildDiagrams(leg(), IMPERIAL));
  });

  it('a tenon-free part\'s views carry no tenons key', () => {
    for (const v of buildDiagrams(leg(), IMPERIAL)) expect('tenons' in v).toBe(false);
  });
});

describe('box joint finger sets (box joints spec §5.2)', () => {
  const layout = fingerLayout(4.5, 0.5)!;
  const sided = () => createBoard({
    length: 18, width: 4.5, thickness: 0.5,
    cuts: notchCuts(layout, true, 'max', 'length', 'min', 'width', 0.5, ['n0', 'n1', 'n2', 'n3']),
  });

  it('the end view carries ONE note, the cut list line, and no cut entries; its notches still draw', () => {
    const b = sided();
    const views = buildDiagrams(b, IMPERIAL);
    const end = views.find((v) => v.key === 'length|min')!;
    const set = fingerSets(b)[0]!;
    expect(end.fingerNotes).toEqual([{ key: 'n0', text: fingerSetLine(set, IMPERIAL) }]);
    for (const v of views) expect(v.cuts).toEqual([]);
    expect(end.cells.length).toBeGreaterThan(0);
  });

  it('a box-joint-free board has no fingerNotes key on any view', () => {
    for (const v of buildDiagrams(board(dado()), IMPERIAL)) expect('fingerNotes' in v).toBe(false);
  });
});

describe('box joint finger sets on an uneven corner (uneven-corners spec §4.4)', () => {
  it('the Front\'s end view carries ONE note per set, the cut list\'s line with its span, and no cut entries', () => {
    const front = flatDocument(unevenBoxDrawer()).boards.find((b) => b.name === 'Front')!;
    const set = fingerSets(front).find((s) => s.end === 'min')!;
    expect(set.span).toEqual([0.5, 5.75]);
    const views = buildDiagrams(front, IMPERIAL);
    const end = views.find((v) => v.key === 'length|min')!;
    const text = 'Box joint — 7 fingers 3/4" wide, 1/2" deep, at the length min end, over the width from 1/2" to 5-3/4" (plain wood beyond); this part has a notch at the width max edge of the span.';
    expect(end.fingerNotes).toEqual([{ key: set.cutIds[0], text }]);
    expect(fingerSetLine(set, IMPERIAL)).toBe(text);
    for (const v of views) expect(v.cuts).toEqual([]);
  });

  it('the Back (no span) keeps today\'s note', () => {
    const back = flatDocument(unevenBoxDrawer()).boards.find((b) => b.name === 'Back')!;
    const end = buildDiagrams(back, IMPERIAL).find((v) => v.key === 'length|min')!;
    expect(end.fingerNotes!.map((n) => n.text)).toEqual(['Box joint — 7 fingers 3/4" wide, 1/2" deep, at the length min end; this part has a notch at the width max edge.']);
  });
});

describe('a cam pair in the part diagrams (cam-and-bolt spec §6.2)', () => {
  // A far end miter opens the width view (looking along c) without touching either bore.
  const opened = () => camPart({ angleCuts: [{ id: 'm', kind: 'taper', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', points: [[29, 0], [30, 0.1]] }] });
  const R = mm(7.5), r = mm(4), cx = mm(24), bz = 0.375;

  it('ends the bolt band on the cam cylinder in the cam entry view, with no bottom', () => {
    const v = buildDiagrams(opened(), IMPERIAL).find((x) => x.key === 'thickness|max')!;
    const s = v.holeSides.find((x) => x.row === 'bolt' && x.index === 0)!;
    expect(s.bottomAt).toBeNull();
    // the bolt's mouth is at length 0, running +; its end is cam centre - sqrt(R^2 - r^2)
    expect(s.h[0]).toBeCloseTo(0, 9);
    expect(s.h[1]).toBeCloseTo(cx - Math.sqrt(R * R - r * r), 9);
    // across the bolt's own axis the cam wall is whole
    expect('gap' in buildDiagrams(opened(), IMPERIAL).find((x) => x.key === 'length|min')!.holeSides[0]!).toBe(false);
  });

  it('ends the bolt band at R in the width view and opens a gap in the cam band', () => {
    const v = buildDiagrams(opened(), IMPERIAL).find((x) => x.key === 'width|min')!;
    const s = v.holeSides.find((x) => x.row === 'bolt' && x.index === 0)!;
    expect(s.bottomAt).toBeNull();
    expect(s.h[1]).toBeCloseTo(cx - R, 9);
    const c = v.holeSides.find((x) => x.row === 'cam' && x.index === 0)!;
    expect(c.gap!.wall).toBe('hmin');
    expect(c.gap!.from).toBeCloseTo(bz - r, 9);
    expect(c.gap!.to).toBeCloseTo(bz + r, 9);
    expect(c.bottomAt).toBe('vmin');
  });

  describe('a dipping pair (fu 599, spec §5.4)', () => {
    const cut: AngleCut[] = [{ id: 'm', kind: 'taper', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', points: [[29, 0], [30, 0.1]] }];
    const open = (b: Board): Board => ({ ...b, angleCuts: cut });
    const boltSides = (b: Board, key: string) => buildDiagrams(open(b), IMPERIAL).find((x) => x.key === key)!.holeSides.filter((x) => x.row === 'bolt' && x.index === 0);
    const grooveOf = (b: Board) => camGroove(partGeometry(b).holes.find((g) => g.row === 'bolt' && g.index === 0)!)!;
    const bottom = mm(24);   // the bolt's mouth is at length 0, running +

    for (const [name, make] of [['Häfele', () => hafele(0.75)], ['deep', () => hafele(0.75, mm(10.5))]] as const) {
      it(`${name}: the cam entry view has a groove band c1..c2 to the bolt's bottom`, () => {
        const b = make();
        const g = grooveOf(b);
        expect(g.case).toBe('dipping');
        const [main, groove, ...rest] = boltSides(b, 'thickness|max');
        expect(rest).toEqual([]);
        // the first band is as before: it ends on the cam circle, no bottom
        expect(main!.bottomAt).toBeNull();
        expect(main!.h[1]).toBeCloseTo(cx - Math.sqrt(R * R - r * r), 9);
        // the groove: c1..c2 wide (the view's v), from the circle to the bottom, with its end line
        expect(groove!.axis).toBe('h');
        expect(groove!.bottomAt).toBe('hmax');
        const [c1, c2] = [g.P[0][1], g.P[1][1]].sort((p, q) => p - q);
        expect(groove!.v[0]).toBeCloseTo(c1!, 12);
        expect(groove!.v[1]).toBeCloseTo(c2!, 12);
        expect(groove!.v[1] - groove!.v[0]).toBeLessThan(2 * r);
        expect(groove!.h[1]).toBeCloseTo(bottom, 12);
        // it starts on the cam's circle, at the crossing point further along the bolt (the bolt runs +, so the larger)
        expect(groove!.h[0]).toBeCloseTo(Math.max(g.P[0][0], g.P[1][0]), 12);
        expect(groove!.h[0]).toBeLessThan(groove!.h[1]);
      });

      it(`${name}: the width view's bolt runs on below the floor line to its bottom`, () => {
        const b = make();
        const [main, below, ...rest] = boltSides(b, 'width|min');
        expect(rest).toEqual([]);
        expect(main!.bottomAt).toBeNull();
        expect(main!.h[1]).toBeCloseTo(cx - R, 9);
        // below the cam's floor (the cam opens on the thickness max face, so the floor is its depth in from there)
        const floor = 0.75 - (b.holes[0]!.depth as number);
        expect(below!.bottomAt).toBe('hmax');
        expect(below!.h[0]).toBeCloseTo(cx - R, 9);
        expect(below!.h[1]).toBeCloseTo(bottom, 12);
        expect(below!.v[0]).toBeCloseTo(0.375 - r, 12);
        expect(below!.v[1]).toBeCloseTo(floor, 12);
      });
    }

    // buildDiagrams' holeSides for the cut-opened fixtures, captured from the code BEFORE the groove existed (fu 599).
    const BEFORE: Record<string, Record<string, unknown>> = {"touch": {"length|min": [{"row": "cam", "index": 0, "h": [1.1614173228346458, 1.7519685039370079], "v": [0.2165354330708661, 0.7480314960629921], "axis": "v", "bottomAt": "vmin"}, {"row": "cam", "index": 1, "h": [9.498031496062993, 10.088582677165356], "v": [0.2165354330708661, 0.7480314960629921], "axis": "v", "bottomAt": "vmin"}], "width|min": [{"row": "cam", "index": 0, "h": [0.6496062992125985, 1.2401574803149606], "v": [0.2165354330708661, 0.7480314960629921], "axis": "v", "bottomAt": "vmin", "gap": {"wall": "hmin", "from": 0.21653543307086615, "to": 0.5314960629921259}}, {"row": "cam", "index": 1, "h": [0.6496062992125985, 1.2401574803149606], "v": [0.2165354330708661, 0.7480314960629921], "axis": "v", "bottomAt": "vmin", "gap": {"wall": "hmin", "from": 0.21653543307086615, "to": 0.5314960629921259}}, {"row": "bolt", "index": 0, "h": [0, 0.6496062992125985], "v": [0.21653543307086615, 0.5314960629921259], "axis": "h", "bottomAt": null}, {"row": "bolt", "index": 1, "h": [0, 0.6496062992125985], "v": [0.21653543307086615, 0.5314960629921259], "axis": "h", "bottomAt": null}], "thickness|max": [{"row": "bolt", "index": 0, "h": [0, 0.6951067413297339], "v": [1.299212598425197, 1.6141732283464567], "axis": "h", "bottomAt": null}, {"row": "bolt", "index": 1, "h": [0, 0.6951067413297339], "v": [9.635826771653544, 9.950787401574804], "axis": "h", "bottomAt": null}]}, "clear": {"length|min": [{"row": "cam", "index": 0, "h": [1.1614173228346458, 1.7519685039370079], "v": [0.17913385826771655, 0.75], "axis": "v", "bottomAt": "vmin"}, {"row": "cam", "index": 1, "h": [9.498031496062993, 10.088582677165356], "v": [0.17913385826771655, 0.75], "axis": "v", "bottomAt": "vmin"}], "width|min": [{"row": "cam", "index": 0, "h": [0.6496062992125985, 1.2401574803149606], "v": [0.17913385826771655, 0.75], "axis": "v", "bottomAt": "vmin", "gap": {"wall": "hmin", "from": 0.21751968503937008, "to": 0.5324803149606299}}, {"row": "cam", "index": 1, "h": [0.6496062992125985, 1.2401574803149606], "v": [0.17913385826771655, 0.75], "axis": "v", "bottomAt": "vmin", "gap": {"wall": "hmin", "from": 0.21751968503937008, "to": 0.5324803149606299}}, {"row": "bolt", "index": 0, "h": [0, 0.6496062992125985], "v": [0.21751968503937008, 0.5324803149606299], "axis": "h", "bottomAt": null}, {"row": "bolt", "index": 1, "h": [0, 0.6496062992125985], "v": [0.21751968503937008, 0.5324803149606299], "axis": "h", "bottomAt": null}], "thickness|max": [{"row": "bolt", "index": 0, "h": [0, 0.6951067413297339], "v": [1.299212598425197, 1.6141732283464567], "axis": "h", "bottomAt": null}, {"row": "bolt", "index": 1, "h": [0, 0.6951067413297339], "v": [9.635826771653544, 9.950787401574804], "axis": "h", "bottomAt": null}]}};
    it('touching and clear: holeSides byte for byte as before the groove existed', () => {
      for (const [name, b] of [['touch', hafele(mm(19))], ['clear', hafele(0.75, mm(14.5))]] as const) {
        const now = Object.fromEntries(buildDiagrams(open(b), IMPERIAL).map((v) => [v.key, v.holeSides]));
        expect(now).toEqual(BEFORE[name]);
      }
      expect(boltSides(camPart(), 'thickness|max')).toHaveLength(1);
    });

    // The mirrored arms: the cam opens on the thickness MIN face (the cam's axis runs +), and/or the bolt enters from the
    // length MAX end (runs -), the cam then 24 mm in from that end.
    const camMin = (): Board => { const b = hafele(0.75); return { ...b, holes: [{ ...b.holes[0]!, from: 'min' }, b.holes[1]!] }; };
    const boltMax = (): Board => {
      const b = hafele(0.75);
      return { ...b, holes: [{ ...b.holes[0]!, acrossFrom: 'max' }, { ...b.holes[1]!, from: 'max' }] };
    };

    it('cam on the thickness min face: the below-floor band is [floor, centre + r]; the entry view groove is as for max', () => {
      const b = camMin();
      expect(grooveOf(b).case).toBe('dipping');
      const [, below] = boltSides(b, 'width|min');
      const floor = b.holes[0]!.depth as number;
      expect(below!.bottomAt).toBe('hmax');
      expect(below!.v[0]).toBeCloseTo(floor, 12);
      expect(below!.v[1]).toBeCloseTo(0.375 + r, 12);
      const g = grooveOf(b);
      const [, groove] = boltSides(b, 'thickness|min');
      expect(groove!.bottomAt).toBe('hmax');
      expect(groove!.v[0]).toBeCloseTo(Math.min(g.P[0][1], g.P[1][1]), 12);
      expect(groove!.v[1]).toBeCloseTo(Math.max(g.P[0][1], g.P[1][1]), 12);
      expect(groove!.h[1]).toBeCloseTo(bottom, 12);
    });

    it('bolt from the length max end: the groove runs from P to the bottom on that side, bottom line at hmin', () => {
      const b = boltMax();
      const g = grooveOf(b);
      expect(g.case).toBe('dipping');
      const [main, groove, ...rest] = boltSides(b, 'thickness|max');
      expect(rest).toEqual([]);
      expect(main!.bottomAt).toBeNull();
      expect(groove!.bottomAt).toBe('hmin');
      expect(groove!.h[0]).toBeCloseTo(30 - bottom, 12);
      expect(groove!.h[1]).toBeCloseTo(Math.min(g.P[0][0], g.P[1][0]), 12);
      expect(groove!.h[0]).toBeLessThan(groove!.h[1]);
      const [m2, below] = boltSides(b, 'width|min');
      expect(m2!.h[0]).toBeCloseTo(30 - cx + R, 9);
      expect(below!.bottomAt).toBe('hmin');
      expect(below!.h[0]).toBeCloseTo(30 - bottom, 12);
      expect(below!.h[1]).toBeCloseTo(30 - cx + R, 9);
    });
  });

  it('leaves a pair-free part unchanged (no gap key, bolt-only band keeps its bottom)', () => {
    const p = opened();
    const v = buildDiagrams({ ...p, holes: [p.holes[1]!] }, IMPERIAL).find((x) => x.key === 'width|min')!;
    expect(v.holeSides[0]!.bottomAt).toBe('hmax');
    expect('gap' in v.holeSides[0]!).toBe(false);
  });
});

describe('the part diagram draws a mortise\'s mouth (apron tenons spec §5.2, Task 4)', () => {
  it('in its entry face\'s view, opened for it, the mouth\'s four corners in (h, v); a mortise-free part has no key', () => {
    const MT = { id: 'm', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 10, acrossFrom: 'min' as const, inset: 3, long: 2, short: 0.5, depth: 1 };
    const b = createBoard({ length: 20, width: 6, thickness: 1.5, mortises: [MT] });
    const views = buildDiagrams(b, IMPERIAL);
    const v = views.find((x) => x.key === 'thickness|max')!;
    expect(v.mortises).toEqual([{ id: 'm', poly: [[9, 3.25], [11, 3.25], [11, 2.75], [9, 2.75]] }]);   // mortiseFrame's corner order
    expect(views.filter((x) => x.mortises)).toHaveLength(1);
    expect(buildDiagrams(createBoard({ length: 20, width: 6, thickness: 1.5 }), IMPERIAL).every((x) => !('mortises' in x))).toBe(true);
  });
});

import { biscuitSpec } from './biscuitModel';
import type { BiscuitSlot } from './types';
import { faceBiscuitNote } from './biscuitText';
import { faceSlotPlace } from './biscuitSlots';

describe('a face biscuit slot in the part diagrams (butt biscuits spec §8.4, §9; inv 19)', () => {
  const sp = biscuitSpec('20');
  const side = (over: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'cs', name: 'Side', length: 30, width: 11.25, thickness: 0.75 }), ...over });
  const slot = (o: Partial<BiscuitSlot> = {}): BiscuitSlot => ({
    id: 'f1', face: 'length', from: 'min', along: 'width', alongFrom: 'min', station: 3 - sp.long / 2, long: sp.long,
    acrossFrom: 'min', inset: (0.75 - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '20', ...o,
  });
  const notesOf = (b: Board) => buildDiagrams(b, IMPERIAL).flatMap((v) => (v.slotNotes ?? []).map((n) => ({ view: v.key, ...n })));

  it('names the face and the centre\'s place along it; a centred slot prints no across place', () => {
    const b = side({ biscuitSlots: [slot()] });
    expect(notesOf(b)).toEqual([{ view: 'thickness|min', key: 'f1', text: '#20 biscuit slot in the length min end, its centre 3" from the width min side' }]);
  });
  it('a slot not centred across its face names that place too, from the nearer side', () => {
    const b = side({ biscuitSlots: [slot({ inset: 1 / 16 })] });
    const text = notesOf(b)[0]!.text;
    expect(text).toBe(`#20 biscuit slot in the length min end, its centre 3" from the width min side and 1/8" from the thickness min side`);
  });
  it('an edge and a face are named as such, the side as stored', () => {
    const edge = side({ biscuitSlots: [slot({ face: 'width', from: 'max', along: 'length', alongFrom: 'max', station: 2, acrossFrom: 'min', inset: (0.75 - sp.short) / 2 })] });
    expect(notesOf(edge)[0]!.text).toMatch(/^#20 biscuit slot in the width max edge, its centre /);
    const face = side({ biscuitSlots: [slot({ face: 'thickness', from: 'min', along: 'length', inset: (11.25 - sp.short) / 2, station: 4 })] });
    expect(notesOf(face)[0]!.text).toMatch(/^#20 biscuit slot in the thickness min face, its centre /);
  });
  it('a faulted one notes its fault in face words, never a miter\'s', () => {
    const b = side({ biscuitSlots: [slot({ station: 11.25 - sp.long / 2 })] });
    const text = notesOf(b)[0]!.text;
    expect(text).toContain(' — check: runs off its end');
    expect(text).not.toContain('miter');
  });
  it('the note rides the view of the slot\'s own face when it is drawn there, else the first view (it opens none of its own)', () => {
    const b = side({ biscuitSlots: [slot()] });
    expect(buildDiagrams(b, IMPERIAL).map((v) => v.key)).toEqual(['thickness|min']);
    expect(buildDiagrams(b, IMPERIAL).filter((v) => v.slotNotes).map((v) => v.key)).toEqual(['thickness|min']);
    // With two views open (a cut on the end face and a dado on the broad face), the note goes to the slot's own, not the first.
    const end = dado({ id: 'c2', face: 'length', from: 'min', across: 'thickness', offset: 8, width: 0.5, depth: 0.25 });
    const two = side({ biscuitSlots: [slot({ face: 'thickness', from: 'min', along: 'length', station: 4, inset: (11.25 - sp.short) / 2 })], cuts: [end, dado({ offset: 20 })] });
    expect(buildDiagrams(two, IMPERIAL).map((v) => v.key)).toEqual(['length|min', 'thickness|min']);
    expect(buildDiagrams(two, IMPERIAL).filter((v) => v.slotNotes).map((v) => v.key)).toEqual(['thickness|min']);
    const endSlot = side({ biscuitSlots: [slot()], cuts: [end, dado({ offset: 20 })] });
    expect(buildDiagrams(endSlot, IMPERIAL).filter((v) => v.slotNotes).map((v) => v.key)).toEqual(['length|min']);
  });
  it('a face-slot-free part\'s views carry no slotNotes', () => {
    expect(buildDiagrams(side(), IMPERIAL).some((v) => v.slotNotes !== undefined)).toBe(false);
  });
  it('faceBiscuitNote prints the centre in the document\'s own units (metric: whole mm)', () => {
    const b = side({ biscuitSlots: [slot()] });
    const note = faceBiscuitNote(slot(), faceSlotPlace(b, slot()), [], { display: 'metric-mm', precision: 16 });
    expect(note).toBe('#20 biscuit slot in the length min end, its centre 76 mm from the width min side');
  });
});
