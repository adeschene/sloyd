import { describe, expect, it } from 'vitest';
import type { Board, Mortise, SloydDocument } from './types';
import { createBoard, flatDocument, type FlatDocument } from './document';
import { MIN_PIN_SKIN, mirrorMortise, mortiseFaults, mortisePinFaults, mortisePinAxis, mortisesOf, pinFarWall } from './mortises';
import { partGeometry } from './bodies';
import { pinHoles } from './drawbore';
import { drawbore, mortiseJoints, type MortiseJoint } from './mortiseJoints';
import { worldParts } from './tree';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { placedTwiceTableDocument } from './apronLooseFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from './aprons';
import { defaultPinPlace, pinMouthCover, stoppedPinDepth } from './pinPlace';
import { mortiseLine, mortisePinFaultText } from './rectTenonText';
import { IMPERIAL, type Units } from '../units/length';
import { drawView, type View } from './drawing';
import { featureTag } from './featureKeys';

// The stopped drawbore pin (spec 2026-12-13-sloyd-stopped-pin-design.md, fu 1058): the bore (S3), its two faults (S4), the
// covered-mouth reader (S5) and the default side and depth (S6). The loader (S1) is in drawborePins.load.test.ts, the store (S7) in
// store.drawbore.test.ts, the panel (S8) in RectTenons.test.tsx.

/** A 20 × 1-1/2 × 1-1/2 leg (flat: x length, y thickness, z width) with a 2 × 1/4 × 1 deep mortise in its width-min face, centred at
 *  length 10 and 3/4 across the thickness: across = thickness, the mortise's side walls at thickness 5/8 and 7/8. */
const MORTISE: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const MPIN = { pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const };
const leg = (m: Partial<Mortise> = {}, over: Partial<Board> = {}) => {
  const mortise = { ...MORTISE, ...MPIN, ...m } as Mortise;
  return { b: createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [mortise], ...over }), m: mortise };
};
const faults = (m: Partial<Mortise>) => { const x = leg(m); return mortisePinFaults(x.b, x.m); };

describe('the far wall (S4)', () => {
  it('from pinFrom\'s face to the mortise\'s far side wall, along the across dimension, either side', () => {
    expect(pinFarWall(leg().b, leg().m)).toBe(0.875);
    expect(pinFarWall(leg({ pinFrom: 'max' }).b, leg({ pinFrom: 'max' }).m)).toBe(0.875);
    // Off-centre in the part: 1/2 from min, walls at 3/8 and 5/8.
    expect(pinFarWall(leg({ inset: 0.5 }).b, leg({ inset: 0.5 }).m)).toBe(0.625);
    expect(pinFarWall(leg({ inset: 0.5, pinFrom: 'max' }).b, leg({ inset: 0.5, pinFrom: 'max' }).m)).toBe(1.125);
  });
});

describe('stops-short and breaks-out (S4): the pin\'s own decider, never mortiseFaults', () => {
  it('right through (no pinDepth) has neither', () => {
    expect(faults({})).toEqual([]);
  });

  it('stops-short: pinDepth < farWall + diameter; the exact bound is clean, a 64th short faults', () => {
    // farWall 7/8 + 1/4 = 1-1/8.
    expect(faults({ pinDepth: 1.125 })).toEqual([]);
    expect(faults({ pinDepth: 1.125 - 1 / 64 })).toEqual(['stops-short']);
    // Past the far wall but short of one diameter of bearing: still short (the bearing term).
    expect(faults({ pinDepth: 1 })).toEqual(['stops-short']);
    expect(faults({ pinDepth: 0.5 })).toEqual(['stops-short']);
  });

  it('stops-short from the max side: its own far wall (inset 1/2: 1-1/8 from max, bound 1-3/8)', () => {
    expect(faults({ inset: 0.5, pinFrom: 'max', pinDepth: 1.375 })).toEqual([]);
    expect(faults({ inset: 0.5, pinFrom: 'max', pinDepth: 1.375 - 1 / 64 })).toEqual(['stops-short']);
    // The min side's bound (7/8) would pass a depth the max side faults.
    expect(faults({ inset: 0.5, pinFrom: 'min', pinDepth: 0.875 })).toEqual([]);
  });

  it('breaks-out: part[across] − pinDepth < MIN_PIN_SKIN (1/16); exactly 1/16 left is clean, a 64th less faults', () => {
    expect(MIN_PIN_SKIN).toBe(1 / 16);
    expect(faults({ pinDepth: 1.4375 })).toEqual([]);
    expect(faults({ pinDepth: 1.4375 + 1 / 64 })).toEqual(['breaks-out']);
    expect(faults({ pinDepth: 1.5 })).toEqual(['breaks-out']);
    expect(faults({ pinDepth: 3 })).toEqual(['breaks-out']);
  });

  it('the order: after off-centre, before tilted; a faulted pin never faults the mortise', () => {
    expect(faults({ pinOffset: 0.9375, pinDepth: 1, tiltAlong: 0.1 })).toEqual(['off-centre', 'stops-short', 'tilted']);
    const x = leg({ pinDepth: 1 });
    expect(mortiseFaults(x.b, x.m)).toEqual([]);
  });

  it('a non-finite or non-positive pinDepth is not a real bore: leaves-mortise (the numbers rule), never stops-short', () => {
    expect(faults({ pinDepth: Number.NaN })).toEqual(['leaves-mortise']);
    expect(faults({ pinDepth: 0 })).toEqual(['leaves-mortise']);
  });

  it('the words', () => {
    expect(mortisePinFaultText('stops-short')).toMatch(/deeper/);
    expect(mortisePinFaultText('breaks-out')).toMatch(/break out/);
  });
});

describe('the stopped bore (S3)', () => {
  it('the same mouth, blind: depth = reach = pinDepth, through false; right through unchanged', () => {
    const { b, m } = leg({ pinDepth: 1.25 });
    expect(mortisePinAxis(b, m)).toEqual({ row: 'pin:m', index: 0, axis: 'thickness', dir: 1, centre: [10, 0.5, 0], radius: 0.125, depth: 1.25, through: false, bit: [0, 0, 1], reach: 1.25 });
    const max = leg({ pinFrom: 'max', pinDepth: 1.25 });
    const h = mortisePinAxis(max.b, max.m)!;
    expect([h.dir, h.centre, h.bit, h.depth, h.through]).toEqual([-1, [10, 0.5, 1.5], [0, 0, -1], 1.25, false]);
    const t = leg();
    expect([mortisePinAxis(t.b, t.m)!.depth, mortisePinAxis(t.b, t.m)!.through]).toEqual([1.5, true]);
  });

  it('drawn blind in partGeometry(...).holes when clean; a faulted stopped pin draws nothing', () => {
    const { b } = leg({ pinDepth: 1.25 });
    expect(partGeometry(b).holes.map((h) => [h.row, h.through, h.depth])).toEqual([['pin:m', false, 1.25]]);
    expect(pinHoles(leg({ pinDepth: 1 }).b)).toEqual([]);
    expect(pinHoles(leg({ pinDepth: 1.5 }).b)).toEqual([]);
  });

  it('meets reads the stopped bore\'s own prism: a mortise beyond the tip no longer meets; one before it still does', () => {
    // A top mortise in the thickness-max face over the bore's line, 1/4 deep: thickness [1.25, 1.5].
    const top: Mortise = { id: 'o', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.5, long: 1, short: 0.25, depth: 0.25 };
    const with_ = (pinDepth?: number) => {
      const m = { ...MORTISE, ...MPIN, ...(pinDepth !== undefined ? { pinDepth } : {}) } as Mortise;
      const b = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [m, top] });
      return mortisePinFaults(b, m);
    };
    expect(with_()).toEqual(['meets']);
    expect(with_(1.125)).toEqual([]);
    // Touching its floor (1-1/4) meets, touching included.
    expect(with_(1.25)).toEqual(['meets']);
  });

  it('a mirror keeps the depth and flips the side (inv 44: measured from pinFrom\'s face, which flips with it)', () => {
    const m = { ...MORTISE, ...MPIN, pinDepth: 1.25 } as Mortise;
    const mm = mirrorMortise(m, 'thickness');
    expect([mm.pinFrom, mm.pinDepth]).toEqual(['max', 1.25]);
  });
});

describe('the words (S8): the mortise line says how deep and from which side', () => {
  it('stopped: no "through", the depth and the side; through unchanged', () => {
    const s = leg({ pinDepth: 1.25 });
    expect(mortiseLine(s.b, s.m, IMPERIAL)).toContain(', bored for a 1/4" pin 1/2" in from the face, stopped 1-1/4" deep from the thickness min side');
    const t = leg();
    expect(mortiseLine(t.b, t.m, IMPERIAL)).toContain(', bored through for a 1/4" pin 1/2" in from the face');
    expect(mortiseLine(t.b, t.m, IMPERIAL)).not.toContain('stopped');
  });
});

// ---- The covered mouth (S5) ----

/** Parts over the leg's faces (world boxes): the leg's thickness is world y, so the pin's entry (pinFrom min) is the y = 0 face, its
 *  exit the y = 1.5 face; the mouth's square is x [9.875, 10.125], z [0.375, 0.625]. */
const over = (id: string, x: [number, number], y: [number, number], z: [number, number] = [0, 1]): Board =>
  createBoard({ id, name: id, position: [x[0], y[0], z[0]], length: x[1] - x[0], thickness: y[1] - y[0], width: z[1] - z[0] });

describe('pinMouthCover (S5)', () => {
  it('a part on the entry face over the mouth covers it; on the exit face, the exit; a stopped pin has no exit', () => {
    const { b, m } = leg();
    const under = over('Under', [9, 11], [-0.75, 0]);
    const above = over('Above', [9, 11], [1.5, 2.25]);
    expect(pinMouthCover([b, under], b, m)).toEqual({ entry: 'Under', exit: null });
    expect(pinMouthCover([b, above], b, m)).toEqual({ entry: null, exit: 'Above' });
    expect(pinMouthCover([b, under, above], b, m)).toEqual({ entry: 'Under', exit: 'Above' });
    const s = leg({ pinDepth: 1.25 });
    expect(pinMouthCover([s.b, under, above], s.b, s.m)).toEqual({ entry: 'Under', exit: null });
    expect(pinMouthCover([s.b, above], s.b, s.m)).toEqual({ entry: null, exit: null });
  });

  it('a part merely touching the mouth\'s square does not cover it; a 64th over does; one clear of the face does not', () => {
    const { b, m } = leg();
    expect(pinMouthCover([b, over('Beside', [8, 9.875], [-0.75, 0])], b, m).entry).toBeNull();
    expect(pinMouthCover([b, over('Over', [8, 9.875 + 1 / 64], [-0.75, 0])], b, m).entry).toBe('Over');
    // Standing off the face by more than the slab (1/32): no cover.
    expect(pinMouthCover([b, over('Off', [9, 11], [-0.75, -1 / 16])], b, m).entry).toBeNull();
  });

  it('the joint\'s own tenon part is never a cover: an apron fuller across than the leg reads its tenon\'s box over BOTH mouths', () => {
    // `worldSolids` models the tenoned part as its full section (2" across, the leg 1-1/2"), running into the mortise to 11/16: its
    // box covers both slabs. Only its tenon is there; it is the joint, not a cover.
    const { b, m } = leg();
    const apron = over('Apron', [9, 11], [-0.25, 1.75], [-10, 0.6875]);
    expect(pinMouthCover([b, apron], b, m, 'Apron')).toEqual({ entry: null, exit: null });
    // MUTATION GUARD: without the exclusion it reads as both covers.
    expect(pinMouthCover([b, apron], b, m)).toEqual({ entry: 'Apron', exit: 'Apron' });
    // A real cover is still reported beside it.
    expect(pinMouthCover([b, apron, over('Under', [9, 11], [-0.75, -0.25 + 1 / 64], [0, 1])], b, m, 'Apron').entry).toBeNull();
    expect(pinMouthCover([b, apron, over('Under', [9, 11], [-0.75, 0])], b, m, 'Apron').entry).toBe('Under');
  });

  it('an unpinned mortise has no cover', () => {
    const b = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [MORTISE] });
    expect(pinMouthCover([b, over('Under', [9, 11], [-0.75, 0])], b, MORTISE)).toEqual({ entry: null, exit: null });
  });
});

// ---- The corner leg (S5, S6: the D11 probe's geometry, hand-checked on the dev corner project) ----

const addApron = (d: SloydDocument, a: string, b: string, ids = pairNamed(d, a, b)) => {
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};
/** The plain table: legs 28 × 1-1/2 × 1-1/2, the front apron (Front left – Front right) and, when `side`, the side one (Front left –
 *  Back left). */
const corner = (side: boolean): FlatDocument => {
  const d = addApron(linkedTableDocument(false), 'Front left', 'Front right');
  return flatDocument(side ? addApron(d, 'Front left', 'Back left') : d);
};
const jointOf = (f: FlatDocument, apron: string, legName: string) =>
  mortiseJoints(f).find((j) => f.boards[j.tenonPart]!.name === apron && f.boards[j.mortisePart]!.name === legName)!;
const halves = (f: FlatDocument, j: MortiseJoint) => {
  const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
  return { a, b, t: a.rectTenons!.find((x) => x.id === j.tenon)!, m: mortisesOf(b).find((x) => x.id === j.mortise)! };
};
const pinned = (m: Mortise, p: Partial<Mortise>): Mortise => ({ ...m, pinDiameter: 0.25, pinAt: 5 / 16, ...p } as Mortise);

describe('the corner leg: the front pin\'s far mouth under the side apron (S5)', () => {
  it('the hand check: through from the outer face (max, world z 9), the bore at x −13.8125; its exit on the inner face z 7.5 is under Apron (1)', () => {
    const f = corner(true);
    const { a, b, m } = halves(f, jointOf(f, 'Apron', 'Front left'));
    const side = f.boards.find((x) => x.name === 'Apron (1)')!;
    const through = pinned(m, { pinFrom: 'max' });
    const h = mortisePinAxis(b, through)!;
    // Board-local: length 26-3/8 (the height), width 1-3/16 (x = −15 + 1-3/16), from the thickness max face.
    expect([h.axis, h.centre]).toEqual(['thickness', [26.375, 1.1875, 1.5]]);
    expect(b.position[0] + h.centre[1]!).toBe(-13.8125);
    expect(pinMouthCover(f.boards, b, through, a.id)).toEqual({ entry: null, exit: side.id });
    // Stopped: no exit, nothing covered.
    expect(pinMouthCover(f.boards, b, pinned(m, { pinFrom: 'max', pinDepth: 1.0625 }), a.id)).toEqual({ entry: null, exit: null });
    // From the inner face (min) the ENTRY is under it.
    expect(pinMouthCover(f.boards, b, pinned(m, { pinFrom: 'min' }), a.id)).toEqual({ entry: side.id, exit: null });
  });

  it('the joint\'s own tenon part (Apron) is never reported, at either mouth', () => {
    const f = corner(true);
    for (const j of mortiseJoints(f)) {
      const { a, b, m } = halves(f, j);
      for (const p of [{ pinFrom: 'min' as const }, { pinFrom: 'max' as const }]) {
        const c = pinMouthCover(f.boards, b, pinned(m, p), a.id);
        expect([c.entry, c.exit]).not.toContain(a.id);
      }
    }
  });

  it('a lone joint (no side apron): nothing covers either mouth', () => {
    const f = corner(false);
    const { a, b, m } = halves(f, jointOf(f, 'Apron', 'Front left'));
    expect(pinMouthCover(f.boards, b, pinned(m, { pinFrom: 'min' }), a.id)).toEqual({ entry: null, exit: null });
  });
});

describe('defaultPinPlace (S6)', () => {
  const SPEC = { diameter: 0.25, at: 5 / 16, offset: 0 };

  it('the corner: the uncovered side (max: the outer face, min is under the side apron), stopped at the grid depth', () => {
    const f = corner(true);
    const { a, b, m } = halves(f, jointOf(f, 'Apron', 'Front left'));
    // Far wall from max: the mortise's walls at 3/4 and 1 from min, so 3/4 from max; + 1/4 + 1/16 = 1-1/16, on the grid.
    expect(pinFarWall(b, pinned(m, { pinFrom: 'max' }))).toBe(0.75);
    expect(defaultPinPlace(f.boards, b, m, SPEC, IMPERIAL, a.id)).toEqual({ from: 'max', depth: 1.0625 });
    // The side apron's joint in the same leg: its min side (world x −15, the outer face) is uncovered; its far mouth under Apron.
    const s = halves(f, jointOf(f, 'Apron (1)', 'Front left'));
    expect(defaultPinPlace(f.boards, s.b, s.m, SPEC, IMPERIAL, s.a.id)).toEqual({ from: 'min', depth: 1.0625 });
  });

  it('the side preference: min when both are clear (a lone joint: through, from min)', () => {
    const f = corner(false);
    const { a, b, m } = halves(f, jointOf(f, 'Apron', 'Front left'));
    expect(defaultPinPlace(f.boards, b, m, SPEC, IMPERIAL, a.id)).toEqual({ from: 'min' });
  });

  it('on hand-made parts: min first; min covered → max; both covered → min, stopped', () => {
    const { b, m } = leg();
    const under = over('Under', [9, 11], [-0.75, 0]);
    const above = over('Above', [9, 11], [1.5, 2.25]);
    const pin = { diameter: 0.25, at: 0.5, offset: 0 };
    expect(defaultPinPlace([b], b, m, pin, IMPERIAL)).toEqual({ from: 'min' });
    // Min covered: from max, its far mouth (min) covered: stopped at 7/8 + 1/4 + 1/16 = 1-3/16.
    expect(defaultPinPlace([b, under], b, m, pin, IMPERIAL)).toEqual({ from: 'max', depth: 1.1875 });
    // Max covered: from min, stopped at the same (the walls are symmetric).
    expect(defaultPinPlace([b, above], b, m, pin, IMPERIAL)).toEqual({ from: 'min', depth: 1.1875 });
    expect(defaultPinPlace([b, under, above], b, m, pin, IMPERIAL)).toEqual({ from: 'min', depth: 1.1875 });
  });

  it('snapped UP to the grid (1/16", 1 mm), and held under part[across] − MIN_PIN_SKIN; past it, through', () => {
    const above = over('Above', [9, 11], [1.5, 2.25]);
    // Inset 0.7: far wall 0.825, + 1/4 + 1/16 = 1.1375 → up to 1-3/16.
    const x = leg({ inset: 0.7 });
    expect(defaultPinPlace([x.b, above], x.b, x.m, { diameter: 0.25, at: 0.5, offset: 0 }, IMPERIAL)).toEqual({ from: 'min', depth: 1.1875 });
    const metric: Units = { ...IMPERIAL, display: 'metric-mm' } as Units;
    // 1.1375" = 28.8925 mm → 29 mm.
    expect(stoppedPinDepth(x.b, { ...x.m, pinDiameter: 0.25 }, metric)).toBeCloseTo(29 / 25.4, 12);
    // A 1/2" pin: 7/8 + 1/2 + 1/16 = 1-7/16, exactly part − 1/16: held.
    const big = { diameter: 0.5, at: 0.5, offset: 0 };
    expect(defaultPinPlace([leg().b, above], leg().b, leg().m, big, IMPERIAL)).toEqual({ from: 'min', depth: 1.4375 });
    // A 9/16" pin: 1-1/2, past the skin: right through.
    expect(defaultPinPlace([leg().b, above], leg().b, leg().m, { ...big, diameter: 0.5625 }, IMPERIAL)).toEqual({ from: 'min' });
  });

  it('judged with the offset it is given (a mouth moved along the mortise may clear a cover)', () => {
    const { b, m } = leg();
    // A cover over x [9, 9.9375]: it overlaps the centred mouth by 1/16 and clears it moved +1/4 along.
    const partial = over('Partial', [9, 9.9375], [1.5, 2.25]);
    expect(defaultPinPlace([b, partial], b, m, { diameter: 0.25, at: 0.5, offset: 0 }, IMPERIAL)).toEqual({ from: 'min', depth: 1.1875 });
    expect(defaultPinPlace([b, partial], b, m, { diameter: 0.25, at: 0.5, offset: 0.25 }, IMPERIAL)).toEqual({ from: 'min' });
  });
});

describe('a mirrored user keeps the depth with the side flipped (S1, inv 44)', () => {
  it('a definition placed plain and mirrored: both copies\' stored mortise stopped, each world copy bored from its own face, both drawbored', () => {
    const d0 = placedTwiceTableDocument(0, true);
    const ids = (n: string) => worldParts(d0).find((b) => b.name === n && b.id.startsWith('i1/'))!.id;
    // The SIDE apron: its mortises' across dimension is the mirror's (store.drawbore.test.ts' closure case).
    const d = addApron(d0, '', '', [ids('Front left'), ids('Back left')]);
    const def = d.definitions[0]!;
    const pin = (b: Board): Board => ({
      ...b,
      ...(b.rectTenons ? { rectTenons: b.rectTenons.map((t) => ({ ...t, pinDiameter: 0.25, pinAt: 0.25 })) } : {}),
      ...(b.mortises ? { mortises: b.mortises.map((m) => ({ ...m, pinDiameter: 0.25, pinAt: 5 / 16, pinFrom: 'min' as const, pinDepth: 1.25 })) } : {}),
    });
    const f = flatDocument({ ...d, definitions: [{ ...def, boards: (def.boards as Board[]).map(pin) }] });
    const js = mortiseJoints(f);
    expect(js).toHaveLength(4);
    const froms = new Set<string>();
    for (const j of js) {
      const { a, t, b, m } = halves(f, j);
      expect(drawbore(a, t, b, m)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expect(m.pinDepth).toBe(1.25);
      expect(mortisePinFaults(b, m)).toEqual([]);
      const h = mortisePinAxis(b, m)!;
      expect([h.through, h.depth]).toEqual([false, 1.25]);
      froms.add(`${f.boards[j.mortisePart]!.id.split('/')[0]}:${m.pinFrom}`);
    }
    // The mirror runs across the pin's own dimension in one copy: that copy's world mortises are bored from max.
    expect(froms).toEqual(new Set(['i1:min', 'i2:max']));
  });
});

describe('the stopped bore through the drawing path (S3: every drawing reader takes the blind pin: row)', () => {
  it('a side view of the corner leg: the front pin\'s lines end at its blind bottom (z 9 − 1-1/16), a through pin\'s at the inner face (z 7.5)', () => {
    const f = corner(true);
    const j = jointOf(f, 'Apron', 'Front left');
    const lineZ = (p: Partial<Mortise>) => {
      const boards = f.boards.map((x, i) => (i !== j.mortisePart ? x : { ...x, mortises: mortisesOf(x).map((m) => (m.id === j.mortise ? pinned(m, p) : m)) }));
      const leg = boards[j.mortisePart]!;
      const m = mortisesOf(leg).find((x) => x.id === j.mortise)!;
      expect(mortisePinFaults(leg, m)).toEqual([]);
      const view: View = { toward: [-1, 0, 0], right: [0, 0, 1], up: [0, 1, 0], title: 'Side', rightName: '', upName: '' };
      const d = drawView(boards, view, undefined, { hiddenLines: true });
      const tag = featureTag(leg.id, 'hole', `pin:${m.id}`);
      const xs = [...d.visible, ...d.hidden].filter((x) => x.feature === tag).flatMap((x) => [x.a[0], x.b[0]]);
      expect(xs.length).toBeGreaterThan(0);
      return [Math.min(...xs), Math.max(...xs)];
    };
    const stopped = lineZ({ pinFrom: 'max', pinDepth: 1.0625 });
    expect(stopped[0]).toBeCloseTo(9 - 1.0625, 9);
    expect(stopped[1]).toBeCloseTo(9, 9);
    const through = lineZ({ pinFrom: 'max' });
    expect(through[0]).toBeCloseTo(7.5, 9);
  });
});
