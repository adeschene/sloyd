import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, Mortise, RectTenon, SloydDocument } from './types';
import { createBoard, flatDocument } from './document';
import { builtRectTenons, rectTenonFaults, tenonPinFaults, tenonPinHole } from './rectTenons';
import { mortiseFaults, mortisePinFaults, mortisePinHole } from './mortises';
import { boardHoles, type Hole } from './holes';
import { geometryKey, partGeometry } from './bodies';
import { pinHoles } from './drawbore';
import { drawbore as drawboreOf, mortiseJoints, trioMortiseTenons, type MortiseJoint } from './mortiseJoints';
import { partFeatures } from './featureKeys';
import { toWorld } from './snapPoints';
import { worldParts } from './tree';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { placedTwiceTableDocument } from './apronLooseFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from './aprons';
import { mortiseLine, mortiseTenonKeyText, mortiseText, rectTenonLine, rectTenonText } from './rectTenonText';
import { IMPERIAL } from '../units/length';
import type { FlatDocument } from './document';

// Drawbore pins (spec 2026-12-13-sloyd-drawbore-pins-design.md, fu 711), Task 2: the pin deciders (D4), the derived bores (D5),
// the recogniser (D3) and the words (D9).

/** An apron 10 × 3 × 3/4 with a 1"-long 2 × 1/4 tenon at its max end: section width [0.5, 2.5], thickness [0.25, 0.5], shoulder x 9. */
const TENON: RectTenon = { id: 't', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const apron = (t: Partial<RectTenon> = {}, over: Partial<Board> = {}) => {
  const tenon = { ...TENON, ...t };
  return { b: createBoard({ name: 'Apron', length: 10, width: 3, thickness: 0.75, rectTenons: [tenon], ...over }), t: tenon };
};
const PIN = { pinDiameter: 0.25, pinAt: 0.5 };

/** A 20 × 1-1/2 × 1-1/2 leg with a 2 × 1/4 × 1 deep mortise in its width-min face, centred at length 10, across the thickness at
 *  3/4: across = thickness, so the pin bores along the thickness. */
const MORTISE: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const MPIN = { pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const };
const leg = (m: Partial<Mortise> = {}, over: Partial<Board> = {}) => {
  const mortise = { ...MORTISE, ...m } as Mortise;
  return { b: createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [mortise], ...over }), m: mortise };
};
const row = (over: Partial<HoleRow>): HoleRow => ({ id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min', station: 10, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.5, ...over });

describe('tenonPinFaults (D4)', () => {
  it('an unpinned tenon has none; a pin well inside has none', () => {
    expect(tenonPinFaults(apron().b, TENON)).toEqual([]);
    const { b, t } = apron(PIN);
    expect(tenonPinFaults(b, t)).toEqual([]);
  });

  it('leaves-tenon at the shoulder: pinAt − r ≤ 0 faults, just past passes', () => {
    const at = (pinAt: number) => { const { b, t } = apron({ pinDiameter: 0.25, pinAt }); return tenonPinFaults(b, t); };
    expect(at(0.125)).toEqual(['leaves-tenon']);
    expect(at(0.1)).toEqual(['leaves-tenon']);
    expect(at(0.1875)).toEqual([]);
  });

  it('leaves-tenon at the tip: pinAt + r ≥ length faults, just short passes', () => {
    const at = (pinAt: number) => { const { b, t } = apron({ pinDiameter: 0.25, pinAt }); return tenonPinFaults(b, t); };
    expect(at(0.875)).toEqual(['leaves-tenon']);
    expect(at(0.8125)).toEqual([]);
  });

  it('a wedged tenon: the bore must stop short of the kerfs (length − wedgeDepth)', () => {
    const wedged = { wedges: 1, wedgeDepth: 0.5, wedgeKerf: 1 / 16 } as const;
    const at = (pinAt: number) => { const { b, t } = apron({ ...wedged, pinDiameter: 0.25, pinAt }); return tenonPinFaults(b, t); };
    expect(at(0.375)).toEqual(['leaves-tenon']);
    expect(at(0.3125)).toEqual([]);
  });

  it('too-wide: pinDiameter ≥ the tenon width', () => {
    const at = (pinDiameter: number) => { const { b, t } = apron({ length: 4, pinDiameter, pinAt: 2 }); return tenonPinFaults(b, t); };
    expect(at(2)).toEqual(['too-wide']);
    expect(at(1.9375)).toEqual([]);
  });

  it('a faulted pin never faults the tenon: it still builds', () => {
    const { b, t } = apron({ pinDiameter: 0.25, pinAt: 0.9 });
    expect(tenonPinFaults(b, t)).toEqual(['leaves-tenon']);
    expect(rectTenonFaults(b, t)).toEqual([]);
    expect(builtRectTenons(b)).toHaveLength(1);
  });
});

describe('mortisePinFaults (D4)', () => {
  it('an unpinned mortise has none; a pin well inside has none', () => {
    expect(mortisePinFaults(leg().b, MORTISE)).toEqual([]);
    const { b, m } = leg(MPIN);
    expect(mortisePinFaults(b, m)).toEqual([]);
  });

  it('leaves-mortise at the face: pinAt − r ≤ 0', () => {
    const at = (pinAt: number) => { const { b, m } = leg({ ...MPIN, pinAt }); return mortisePinFaults(b, m); };
    expect(at(0.125)).toEqual(['leaves-mortise']);
    expect(at(0.1875)).toEqual([]);
  });

  it('leaves-mortise at a blind mortise\'s bottom: pinAt + r ≥ depth', () => {
    const at = (pinAt: number) => { const { b, m } = leg({ ...MPIN, pinAt }); return mortisePinFaults(b, m); };
    expect(at(0.875)).toEqual(['leaves-mortise']);
    expect(at(0.8125)).toEqual([]);
  });

  it('a through mortise: the bore may not break out of the far face (pinAt + r ≥ the part\'s width)', () => {
    const at = (pinAt: number) => { const { b, m } = leg({ ...MPIN, depth: undefined, through: true, pinAt }); return mortisePinFaults(b, m); };
    expect(at(1.375)).toEqual(['leaves-mortise']);
    expect(at(1.3125)).toEqual([]);
  });

  it('too-wide: pinDiameter ≥ long', () => {
    const at = (pinDiameter: number) => { const { b, m } = leg({ ...MPIN, depth: undefined, through: true, long: 1, pinDiameter, pinAt: 0.75 }); return mortisePinFaults(b, m); };
    expect(at(1)).toEqual(['too-wide']);
    expect(at(0.9375)).toEqual([]);
  });

  it('tilted: a tilted or twisted mortise takes no pin (v1)', () => {
    expect(mortisePinFaults(leg({ ...MPIN, tiltAlong: 0.1 }).b, { ...MORTISE, ...MPIN, tiltAlong: 0.1 })).toContain('tilted');
    expect(mortisePinFaults(leg({ ...MPIN, tiltAcross: 0.1 }).b, { ...MORTISE, ...MPIN, tiltAcross: 0.1 })).toContain('tilted');
    expect(mortisePinFaults(leg({ ...MPIN, twist: 0.1 }).b, { ...MORTISE, ...MPIN, twist: 0.1 })).toContain('tilted');
  });

  it('meets: another mortise on the bore\'s line; its OWN mortise never counts', () => {
    // A top mortise (thickness max) at length 10 across the width centre band [0.375, 0.625]: the bore runs the whole thickness
    // at width [0.375, 0.625], so it crosses it.
    const other: Mortise = { id: 'o', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.5, long: 1, short: 0.25, depth: 0.5 };
    const m = { ...MORTISE, ...MPIN };
    const b = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [m, other] });
    expect(mortiseFaults(b, m)).toEqual([]);
    expect(mortisePinFaults(b, m)).toEqual(['meets']);
    const far = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [m, { ...other, station: 14 }] });
    expect(mortisePinFaults(far, m)).toEqual([]);
  });

  it('meets: a stored hole on the bore\'s line; one elsewhere passes', () => {
    const m = { ...MORTISE, ...MPIN };
    const on = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [m], holes: [row({})] });
    expect(mortisePinFaults(on, m)).toEqual(['meets']);
    const off = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [m], holes: [row({ station: 14 })] });
    expect(mortisePinFaults(off, m)).toEqual([]);
  });

  it('a faulted pin never faults the mortise', () => {
    const { b, m } = leg({ ...MPIN, pinAt: 0.95 });
    expect(mortisePinFaults(b, m)).toEqual(['leaves-mortise']);
    expect(mortiseFaults(b, m)).toEqual([]);
  });
});

describe('the derived bores (D5)', () => {
  it('a tenon\'s bore: centred on the width, pinAt from the shoulder, through the tenon\'s thickness only, mouth on its cheek', () => {
    const { b, t } = apron(PIN);
    const h = tenonPinHole(b, t)!;
    expect(h).toEqual({ row: 'pin:t', index: 0, axis: 'thickness', dir: 1, centre: [9.5, 1.5, 0.25], radius: 0.125, depth: 0.25, through: true, bit: [0, 0, 1], reach: 0.25 });
    // The min end: toward the tip is −x.
    const lo = apron({ end: 'min', ...PIN });
    expect(tenonPinHole(lo.b, lo.t)!.centre).toEqual([0.5, 1.5, 0.25]);
  });

  it('a mortise\'s bore: pinAt in from the mouth on the centre line, along the across dimension from pinFrom, right through', () => {
    const { b, m } = leg(MPIN);
    expect(mortisePinHole(b, m)).toEqual({ row: 'pin:m', index: 0, axis: 'thickness', dir: 1, centre: [10, 0.5, 0], radius: 0.125, depth: 1.5, through: true, bit: [0, 0, 1], reach: 1.5 });
    const max = leg({ ...MPIN, pinFrom: 'max' });
    const h = mortisePinHole(max.b, max.m)!;
    expect([h.dir, h.centre, h.bit]).toEqual([-1, [10, 0.5, 1.5], [0, 0, -1]]);
  });

  it('pinHoles: only clean pins, only on built tenons; in partGeometry(...).holes, never in boardHoles', () => {
    const { b } = apron(PIN);
    expect(pinHoles(b).map((h) => h.row)).toEqual(['pin:t']);
    expect(partGeometry(b).holes.map((h) => h.row)).toEqual(['pin:t']);
    expect(boardHoles(b)).toEqual([]);
    expect(b.holes).toEqual([]);
    expect(pinHoles(apron({ pinDiameter: 0.25, pinAt: 0.9 }).b)).toEqual([]);
    // A faulted TENON (no shoulder: the section fills the width) builds nothing, so no pin.
    const unbuilt = apron({ ...PIN, widthInset: 0, width: 3 }).b;
    expect(builtRectTenons(unbuilt)).toEqual([]);
    expect(pinHoles(unbuilt)).toEqual([]);
    const l = leg(MPIN).b;
    expect(partGeometry(l).holes.map((h) => h.row)).toEqual(['pin:m']);
    expect(boardHoles(l)).toEqual([]);
    expect(pinHoles(leg({ ...MPIN, pinAt: 0.95 }).b)).toEqual([]);
    expect(pinHoles(leg({ ...MPIN, tiltAlong: 0.1 }).b)).toEqual([]);
  });

  it('geometryKey carries the pin keys (the cache never serves a stale bore)', () => {
    expect(geometryKey(apron(PIN).b)).not.toBe(geometryKey(apron().b));
    expect(geometryKey(apron(PIN).b)).not.toBe(geometryKey(apron({ ...PIN, pinAt: 0.375 }).b));
    expect(geometryKey(leg(MPIN).b)).not.toBe(geometryKey(leg().b));
    expect(geometryKey(leg(MPIN).b)).not.toBe(geometryKey(leg({ ...MPIN, pinFrom: 'max' }).b));
  });
});

// ---- The recogniser on real seated joints (D3) and the geometry of the two bores ----

const addApron = (d: SloydDocument, a: string, b: string, ids = pairNamed(d, a, b)) => {
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};

/** Every stored tenon and mortise of `boards` pinned: tenons `tp` (may be null: none), mortises `mp`. */
const pinAll = (boards: Board[], tp: Partial<RectTenon> | null, mp: Partial<Mortise> | null): Board[] => boards.map((b) => ({
  ...b,
  ...(b.rectTenons && tp ? { rectTenons: b.rectTenons.map((t) => ({ ...t, ...tp })) } : {}),
  ...(b.mortises && mp ? { mortises: b.mortises.map((m) => ({ ...m, ...mp })) } : {}),
}));

/** The plain (unlinked) table with a front apron (Front left – Front right, width faces) and a side one (Front left – Back left,
 *  thickness faces): 4 seated joints. */
const table = () => addApron(addApron(linkedTableDocument(false), 'Front left', 'Front right'), 'Front left', 'Back left');
const pinnedTable = (tp: Partial<RectTenon> | null, mp: Partial<Mortise> | null): FlatDocument => {
  const d = table();
  return flatDocument({ ...d, boards: pinAll(d.boards as Board[], tp, mp) });
};
const halves = (f: FlatDocument, j: MortiseJoint) => {
  const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
  return { a, b, t: a.rectTenons!.find((x) => x.id === j.tenon)!, m: b.mortises!.find((x) => x.id === j.mortise)! };
};
/** The recogniser on one seated joint's halves. */
const drawbore = (f: FlatDocument, j: MortiseJoint) => { const { a, t, b, m } = halves(f, j); return drawboreOf(a, t, b, m); };
const TP = { pinDiameter: 0.25, pinAt: 0.25 };
const MP = (draw: number) => ({ pinDiameter: 0.25, pinAt: 0.25 + draw, pinFrom: 'min' as const });

describe('drawbore (D3)', () => {
  it('the fixture: 4 seated joints, 5/8" tenons in 11/16" mortises', () => {
    const f = pinnedTable(null, null);
    const js = mortiseJoints(f);
    expect(js).toHaveLength(4);
    for (const j of js) expect(drawbore(f, j)).toBeNull();
    const { t, m } = halves(f, js[0]!);
    expect([t.length, m.depth]).toEqual([0.625, 0.6875]);
  });

  it('pinned both sides, a 1/16" draw: drawbored, the draw reported; the pins seat nothing new and unseat nothing', () => {
    const f = pinnedTable(TP, MP(1 / 16));
    const js = mortiseJoints(f);
    expect(js).toHaveLength(4);
    for (const j of js) expect(drawbore(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
  });

  it('the draw bound, both ways: 1/8" drawbored, past it misaligned; 0 and a negative draw (the wrong sign) misaligned', () => {
    const state = (draw: number) => { const f = pinnedTable(TP, MP(draw)); return drawbore(f, mortiseJoints(f)[0]!); };
    expect(state(1 / 8)).toEqual({ state: 'drawbored', draw: 1 / 8 });
    expect(state(1 / 8 + 1 / 1024)).toEqual({ state: 'misaligned' });
    expect(state(1 / 1024)).toEqual({ state: 'drawbored', draw: 1 / 1024 });
    expect(state(0)).toEqual({ state: 'misaligned' });
    expect(state(-1 / 16)).toEqual({ state: 'misaligned' });
  });

  it('the sign: the draw is mortise.pinAt − tenon.pinAt (the tenon\'s bore nearer its shoulder)', () => {
    // Swapped: the tenon's pinAt beyond the mortise's pulls the shoulder AWAY.
    const f = pinnedTable({ pinDiameter: 0.25, pinAt: 0.3125 }, { pinDiameter: 0.25, pinAt: 0.25, pinFrom: 'min' });
    expect(drawbore(f, mortiseJoints(f)[0]!)).toEqual({ state: 'misaligned' });
  });

  it('diameters must agree to 1e-9', () => {
    const near = pinnedTable(TP, { ...MP(1 / 16), pinDiameter: 0.25 + 5e-10 });
    expect(drawbore(near, mortiseJoints(near)[0]!)?.state).toBe('drawbored');
    const off = pinnedTable(TP, { ...MP(1 / 16), pinDiameter: 0.25 + 2e-9 });
    expect(drawbore(off, mortiseJoints(off)[0]!)).toEqual({ state: 'misaligned' });
  });

  it('a faulted pin on either side: misaligned, and the joint stays seated', () => {
    // The tenon's bore at the shoulder (pinAt = r), the mortise's clean 1/16" deeper: only the tenon pin's fault speaks.
    const t = pinnedTable({ pinDiameter: 0.25, pinAt: 0.125 }, { pinDiameter: 0.25, pinAt: 0.1875, pinFrom: 'min' });
    expect(mortiseJoints(t)).toHaveLength(4);
    const tj = mortiseJoints(t)[0]!;
    expect(tenonPinFaults(halves(t, tj).a, halves(t, tj).t)).toEqual(['leaves-tenon']);
    expect(mortisePinFaults(halves(t, tj).b, halves(t, tj).m)).toEqual([]);
    expect(drawbore(t, tj)).toEqual({ state: 'misaligned' });
    // The mortise's bore reaching its bottom (pinAt + r = depth 11/16"), the tenon's clean 1/8" nearer its shoulder.
    const m = pinnedTable({ pinDiameter: 0.25, pinAt: 0.4375 }, { pinDiameter: 0.25, pinAt: 0.5625, pinFrom: 'min' });
    expect(mortiseJoints(m)).toHaveLength(4);
    const j = mortiseJoints(m)[0]!;
    const { a, t: tt, b, m: mm } = halves(m, j);
    expect(tenonPinFaults(a, tt)).toEqual([]);
    expect(mortisePinFaults(b, mm)).toEqual(['leaves-mortise']);
    expect(drawbore(m, j)).toEqual({ state: 'misaligned' });
  });

  it('a pin on one side only: half', () => {
    const t = pinnedTable(TP, null);
    expect(drawbore(t, mortiseJoints(t)[0]!)).toEqual({ state: 'half' });
    const m = pinnedTable(null, MP(1 / 16));
    expect(drawbore(m, mortiseJoints(m)[0]!)).toEqual({ state: 'half' });
  });

  it('a turned seat (the bores square to each other) is never drawbored', () => {
    // drawboreOf never checks the seat: a mortise with long and short swapped bores along the other dimension.
    const f = pinnedTable(TP, MP(1 / 16));
    const { a, t, b, m } = halves(f, mortiseJoints(f)[0]!);
    const across = m.face === 'width' ? 'thickness' : 'width';
    const turned: Mortise = { ...m, along: across, alongFrom: 'min', station: b[across] / 2 };
    expect(drawboreOf(a, t, { ...b, mortises: [turned] }, turned)).toEqual({ state: 'misaligned' });
  });
});

/** Point `p` (board-local) of `b` in the world. */
const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const sub = (p: readonly number[], q: readonly number[]) => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dotp = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const unitv = (p: readonly number[]) => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return p.map((x) => x / l); };
/** A bore's world axis: a point and the unit direction. */
const axisOf = (b: Board, h: Hole) => ({ p: W(b, h.centre), d: unitv(sub(W(b, [h.centre[0] + h.bit[0], h.centre[1] + h.bit[1], h.centre[2] + h.bit[2]]), W(b, h.centre))) });

/** The two derived bores of seated joint `j` are parallel and coaxial but for `draw` along the tenon's axis TOWARD ITS SHOULDER. */
function expectDrawn(f: FlatDocument, j: MortiseJoint, draw: number) {
  const { a, t, b, m } = halves(f, j);
  const th = partGeometry(a).holes.find((h) => h.row === `pin:${t.id}`)!;
  const mh = partGeometry(b).holes.find((h) => h.row === `pin:${m.id}`)!;
  expect(th).toBeDefined();
  expect(mh).toBeDefined();
  const T = axisOf(a, th), M = axisOf(b, mh);
  expect(Math.abs(Math.abs(dotp(T.d, M.d)) - 1)).toBeLessThan(1e-12);
  // The offset between the two axis lines, square to them.
  const v = sub(T.p, M.p);
  const along = dotp(v, M.d);
  const off = [v[0]! - along * M.d[0]!, v[1]! - along * M.d[1]!, v[2]! - along * M.d[2]!];
  // The tenon's outward (tip) direction in the world.
  const out = unitv(sub(W(a, [t.end === 'max' ? 1 : 0, 0, 0]), W(a, [t.end === 'max' ? 0 : 1, 0, 0])));
  for (let i = 0; i < 3; i += 1) expect(off[i]!).toBeCloseTo(-draw * out[i]!, 9);
}

describe('the two bores on real seated joints (D3, D5: geometry)', () => {
  it('front (width-face) and side (thickness-face) joints of the plain table: parallel, coaxial but for the draw toward the shoulder', () => {
    for (const draw of [1 / 16, 1 / 8]) {
      const f = pinnedTable(TP, MP(draw));
      const js = mortiseJoints(f);
      const faces = new Set(js.map((j) => halves(f, j).m.face));
      expect(faces).toEqual(new Set(['width', 'thickness']));
      for (const j of js) expectDrawn(f, j, draw);
    }
    // pinFrom max bores from the other side along the same line.
    const g = pinnedTable(TP, { ...MP(1 / 16), pinFrom: 'max' });
    for (const j of mortiseJoints(g)) expectDrawn(g, j, 1 / 16);
  });

  it('a MIRRORED placement (the legs and apron in a definition placed plain and mirrored): the same, in both copies', () => {
    const d0 = placedTwiceTableDocument(0, true);
    const ids = (n: string) => worldParts(d0).find((b) => b.name === n && b.id.startsWith('i1/'))!.id;
    const d = addApron(d0, '', '', [ids('Front left'), ids('Front right')]);
    const def = d.definitions[0]!;
    const pinned: SloydDocument = { ...d, definitions: [{ ...def, boards: pinAll(def.boards as Board[], TP, MP(1 / 16)) }] };
    const f = flatDocument(pinned);
    const js = mortiseJoints(f);
    expect(js).toHaveLength(4);
    expect(new Set(js.map((j) => f.boards[j.tenonPart]!.id.split('/')[0]))).toEqual(new Set(['i1', 'i2']));
    for (const j of js) {
      expect(drawbore(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      expectDrawn(f, j, 1 / 16);
    }
  });
});

describe('the words (D9)', () => {
  const tenon: RectTenon = { ...TENON, ...PIN };
  const mortise: Mortise = { ...MORTISE, ...MPIN };
  it('the tenon line and the mortise line say where the bore is', () => {
    const a = apron(PIN).b, l = leg(MPIN).b;
    expect(rectTenonText(a, tenon, IMPERIAL)).toBe('Tenon 1/4" × 2", 1" long — length includes it, bored for a 1/4" pin 1/2" from the shoulder');
    expect(rectTenonLine(a, tenon, IMPERIAL)).toBe(rectTenonText(a, tenon, IMPERIAL));
    expect(mortiseText(mortise, IMPERIAL, l)).toMatch(/, bored through for a 1\/4" pin 1\/2" in from the face$/);
    expect(mortiseLine(l, mortise, IMPERIAL)).toBe(mortiseText(mortise, IMPERIAL, l));
  });

  it('a faulted pin is noted on its row (never a tenon or mortise fault)', () => {
    const { b, t } = apron({ pinDiameter: 0.25, pinAt: 0.9 });
    expect(rectTenonLine(b, t, IMPERIAL)).toBe(`${rectTenonText(b, t, IMPERIAL)} — check: ${"The pin's bore would run out of the tenon — move it nearer the middle of the tenon's length."}`);
    const { b: lb, m } = leg({ ...MPIN, tiltAlong: 0.1 });
    expect(mortiseLine(lb, m, IMPERIAL)).toContain("A pin can't be bored through a tilted mortise yet — remove the pin.");
  });

  it('the joint: drawbored <draw> / pins don\'t line up / pinned on one side only, before the through relation', () => {
    const a = apron(PIN).b, l = leg(MPIN).b;
    const plain = mortiseTenonKeyText(a, tenon, l, mortise, null, IMPERIAL);
    expect(plain).toContain('bored for a 1/4" pin 1/2" from the shoulder');
    expect(plain).toContain('bored through for a 1/4" pin 1/2" in from the face');
    expect(mortiseTenonKeyText(a, tenon, l, mortise, null, IMPERIAL, { state: 'drawbored', draw: 1 / 16 })).toBe(`${plain}; drawbored 1/16"`);
    expect(mortiseTenonKeyText(a, tenon, l, mortise, null, IMPERIAL, { state: 'misaligned' })).toBe(`${plain}; pins don't line up`);
    expect(mortiseTenonKeyText(a, tenon, l, mortise, { kind: 'flush' }, IMPERIAL, { state: 'half' }))
      .toBe(`${plain}; pinned on one side only; tenon flush with the far face`);
  });

  it('the Plans key: both halves of a pinned seated joint print the drawbore clause', () => {
    const f = pinnedTable(TP, MP(1 / 16));
    const map = trioMortiseTenons(f.boards, f.bandTypes);
    const j = mortiseJoints(f)[0]!;
    const { a, t, b, m } = halves(f, j);
    for (const [part, kind, id] of [[a, 'tenon', t.id], [b, 'mortise', m.id]] as const) {
      const fs = partFeatures(part, IMPERIAL, f.bandTypes, undefined, undefined, undefined, undefined, (k, x) => map.get(`${part.id}|${k}:${x}`));
      const line = fs.find((x) => x.tags[0]!.endsWith(`:${kind}:${id}`))!.text;
      expect(line).toMatch(/; drawbored 1\/16"$/);
      expect(line).toContain('bored for a 1/4" pin 1/4" from the shoulder');
      expect(line).toContain('bored through for a 1/4" pin 5/16" in from the face');
    }
  });
});
