import { createBoard } from './document';
import type { AngleCut, Mortise, RectTenon } from './types';
import { rectTenonLine, mortiseLine, mortiseText, mortiseFaultText, rectTenonFaultText, haunchOption, TENON_FIELDS, mortiseTenonKeyText, rectTenonText, stepWords } from './rectTenonText';
import { tiltText } from './holeText';
import { formatLength, IMPERIAL } from '../units/length';
import { buildCutList, createDocument } from './document';
import type { FlatDocument } from './document';

const METRIC = { display: 'metric-mm' as const, precision: 16 };
const slope = (deg: number) => Math.tan((deg * Math.PI) / 180);

const apron = (over: Partial<Parameters<typeof createBoard>[0]> = {}) =>
  createBoard({ id: 'a', name: 'Apron', length: 20, width: 3, thickness: 0.75, ...over });
const tenon: RectTenon = { id: 't', end: 'min', length: 0.5625, width: 2.25, widthFrom: 'min', widthInset: 0.375, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const leg = (over: Partial<Parameters<typeof createBoard>[0]> = {}) =>
  createBoard({ id: 'l', name: 'Leg', length: 16, width: 1.5, thickness: 1.5, ...over });
const mortise: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 1.375, acrossFrom: 'min', inset: 0.75, long: 1, short: 0.25, depth: 0.625 };

describe('the rectangular tenon line (apron tenons spec §5.3)', () => {
  it('a square end: size, length, and what the length includes', () => {
    expect(rectTenonLine(apron({ rectTenons: [tenon] }), tenon, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 9/16" long — length includes it');
  });
  it('a mitred end (the stool apron): shoulders at the end-cut angle', () => {
    const miter: AngleCut = { id: 'c', kind: 'miter', face: 'length', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 0.5]] };
    const b = apron({ rectTenons: [tenon], angleCuts: [miter] });
    expect(rectTenonLine(b, tenon, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 9/16" long — length includes it; shoulders at the end-cut angle');
  });
  it('metric prints whole millimetres', () => {
    expect(rectTenonLine(apron({ rectTenons: [tenon] }), tenon, METRIC))
      .toBe('Tenon 6 mm × 57 mm, 14 mm long — length includes it');
  });
  it('a faulted tenon ends with its first fault and how many more', () => {
    const wide = { ...tenon, width: 5 };
    const line = rectTenonLine(apron({ rectTenons: [wide] }), wide, IMPERIAL);
    expect(line).toMatch(/^Tenon 1\/4" × 5", 9\/16" long — length includes it — check: A tenon needs a size/);
  });
});

describe('the wedge kerf words (through-tenons spec §7.3)', () => {
  const wedged: RectTenon = { ...tenon, length: 2, width: 2.25, wedges: 2, wedgeDepth: 1.5, wedgeKerf: 0.0625 };
  it('says how many kerfs, how deep, how wide and how many wedges to make', () => {
    expect(rectTenonLine(apron({ rectTenons: [wedged] }), wedged, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 2" long — length includes it, 2 wedge kerfs 1-1/2" deep, 1/16" kerf — make 2 wedges per tenon');
  });
  it('one kerf is singular', () => {
    const one = { ...wedged, wedges: 1 as const };
    expect(rectTenonLine(apron({ rectTenons: [one] }), one, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 2" long — length includes it, 1 wedge kerf 1-1/2" deep, 1/16" kerf — make 1 wedge per tenon');
  });
  it('metric prints whole millimetres', () => {
    expect(rectTenonLine(apron({ rectTenons: [wedged] }), wedged, METRIC))
      .toBe('Tenon 6 mm × 57 mm, 51 mm long — length includes it, 2 wedge kerfs 38 mm deep, 2 mm kerf — make 2 wedges per tenon');
  });
  it('a wedges fault has its own words', () => {
    const bad = { ...wedged, wedgeDepth: 2 };
    expect(rectTenonLine(apron({ rectTenons: [bad] }), bad, IMPERIAL)).toMatch(/check: The wedge kerfs don't fit: use 1 to 3/);
  });
});

describe('the mortise line (apron tenons spec §5.3)', () => {
  it('a square untilted mortise: size, depth, face, station and inset as a hole row prints them', () => {
    expect(mortiseLine(leg({ mortises: [mortise] }), mortise, IMPERIAL))
      .toBe('Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side');
  });
  it('a stool leg: the tilt words are a hole row\'s, the turn in degrees', () => {
    const m = { ...mortise, tiltAlong: slope(12), tiltAcross: slope(8), twist: slope(3) };
    expect(mortiseText(m, IMPERIAL)).toBe(
      'Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side, '
      + 'chopped 14.3° off square on a 33.5° sightline from the length, depth measured along the bit, turned 3.0°');
  });
  it('one tilt names its end; no twist, no turn', () => {
    const m = { ...mortise, tiltAlong: slope(10) };
    expect(mortiseText(m, IMPERIAL)).toMatch(/, chopped 10\.0° off square toward the length min end, depth measured along the bit$/);
  });
  it('metric', () => {
    expect(mortiseLine(leg({ mortises: [mortise] }), mortise, METRIC))
      .toBe('Mortise 6 mm × 25 mm × 16 mm deep in the width face (min side), centred 35 mm from the length max end and 19 mm in from the thickness min side');
  });
  it('a faulted mortise is judged with the band types and appends its fault', () => {
    const big = { ...mortise, long: 4 };
    expect(mortiseLine(leg({ mortises: [big] }), big, IMPERIAL, [])).toBe(
      `${mortiseText(big, IMPERIAL)} — check: The mortise would run off its face or into another feature — move it or make it smaller. (and 1 more)`);
  });
});

describe('the haunch words (through-tenons spec §7.3; copy review fu 756 A)', () => {
  const haunched: RectTenon = { ...tenon, length: 1.5, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.375 };
  // A flat apron's width is horizontal: the face words stay.
  it('to the edge (a flat part: the face words)', () => {
    expect(rectTenonLine(apron({ rectTenons: [haunched] }), haunched, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 1-1/2" long — length includes it, with a 3/8" haunch to the width max side');
  });
  it('stopping short of the edge (a flat part)', () => {
    const t = { ...haunched, haunchFrom: 'min' as const, haunchInset: 0.25 };
    expect(rectTenonLine(apron({ rectTenons: [t] }), t, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 1-1/2" long — length includes it, with a 3/8" haunch stopping 1/4" short of the width min side');
  });
  it('an on-edge part (width runs up): the top edge and the bottom edge', () => {
    const up = apron({ posture: 'on-edge', rectTenons: [haunched] });
    expect(rectTenonLine(up, haunched, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 1-1/2" long — length includes it, with a 3/8" haunch to the top edge');
    const t = { ...haunched, haunchFrom: 'min' as const, haunchInset: 0.25 };
    expect(rectTenonLine(apron({ posture: 'on-edge', rectTenons: [t] }), t, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 1-1/2" long — length includes it, with a 3/8" haunch stopping 1/4" short of the bottom edge');
    const m = { ...haunched, haunchInset: 0.25 };
    expect(rectTenonLine(apron({ posture: 'on-edge', rectTenons: [m] }), m, IMPERIAL)).toMatch(/with a 3\/8" haunch stopping 1\/4" short of the top edge$/);
  });
  it('metric prints whole millimetres', () => {
    const t = { ...haunched, haunchInset: 0.25 };
    expect(rectTenonLine(apron({ rectTenons: [t] }), t, METRIC))
      .toBe('Tenon 6 mm × 57 mm, 38 mm long — length includes it, with a 10 mm haunch stopping 6 mm short of the width max side');
  });
  it('a haunch-free line is unchanged byte for byte', () => {
    expect(rectTenonLine(apron({ rectTenons: [tenon] }), tenon, IMPERIAL)).toBe('Tenon 1/4" × 2-1/4", 9/16" long — length includes it');
  });
  it('a haunch fault has its own words', () => {
    const bad = { ...haunched, haunchLength: 2 };
    expect(rectTenonLine(apron({ rectTenons: [bad] }), bad, IMPERIAL)).toMatch(/check: The haunch doesn't fit: it must be shorter than the tenon/);
  });
  it('G and H: the wedge and haunch fault sentences, verbatim', () => {
    expect(rectTenonFaultText('wedges')).toBe("The wedge kerfs don't fit: use 1 to 3, each shallower than the tenon, with wood between them and at both edges.");
    expect(rectTenonFaultText('haunch')).toBe("The haunch doesn't fit: it must be shorter than the tenon, have some width beside it, and stay inside the part.");
  });
  it('C: the Haunch select options use the same rule', () => {
    const up = apron({ posture: 'on-edge' });
    expect(haunchOption('max', up)).toBe('Toward the top edge');
    expect(haunchOption('min', up)).toBe('Toward the bottom edge');
    expect(haunchOption('max', apron())).toBe('Toward the width max side');
    expect(haunchOption('min')).toBe('Toward the width min side');
  });
  it('I: the stops-short label says by how much', () => {
    expect(TENON_FIELDS.haunchInset).toBe('Tenon haunch stops short by');
  });
});

describe('mortiseText: a stepped mortise (haunched tenons spec §7.3; copy review fu 756 B)', () => {
  const slot = { haunchLong: 0.75, haunchDepth: 0.4375 };
  it('adds the slot clause: how far, at which end, how deep; a step-free line is unchanged', () => {
    // alongFrom max: long runs toward length min, so the `min` side steps toward the length max end.
    expect(mortiseText({ ...mortise, haunchSide: 'min', ...slot }, IMPERIAL)).toBe(
      'Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side, with a 3/4" haunch slot at the length max end, 7/16" deep');
    expect(mortiseText({ ...mortise, haunchSide: 'max', ...slot }, IMPERIAL)).toMatch(/, with a 3\/4" haunch slot at the length min end, 7\/16" deep$/);
    expect(mortiseText(mortise, IMPERIAL)).toBe('Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side');
  });
  it('an upright part: the top end and the bottom end (world), flat: the face words', () => {
    const up = leg({ posture: 'upright', mortises: [mortise] });
    expect(mortiseText({ ...mortise, haunchSide: 'min', ...slot }, IMPERIAL, up)).toMatch(/, with a 3\/4" haunch slot at the top end, 7\/16" deep$/);
    expect(mortiseText({ ...mortise, haunchSide: 'max', ...slot }, IMPERIAL, up)).toMatch(/, with a 3\/4" haunch slot at the bottom end, 7\/16" deep$/);
    expect(mortiseText({ ...mortise, haunchSide: 'min', ...slot }, IMPERIAL, leg({ posture: 'flat' }))).toMatch(/slot at the length max end, /);
  });
  it('a size-faulted step (as deep as its mortise) prints no slot clause', () => {
    const up = leg({ posture: 'upright' });
    const bad = { ...mortise, haunchSide: 'min' as const, haunchLong: 0.75, haunchDepth: 0.625 };
    expect(mortiseText(bad, IMPERIAL, up)).not.toMatch(/haunch slot/);
    expect(mortiseText({ ...bad, haunchDepth: 0.4375 }, IMPERIAL, up)).toMatch(/haunch slot/);
  });
  it('E: a step that is too deep says so; any other size fault keeps the old sentence', () => {
    const up = leg({ posture: 'upright' });
    const deep = { ...mortise, haunchSide: 'min' as const, haunchLong: 0.75, haunchDepth: 0.625 };
    expect(mortiseFaultText('size', up, deep)).toBe('The haunch slot must be shallower than the mortise.');
    expect(mortiseFaultText('size', up, { ...deep, long: 0 })).toBe('A mortise needs a size and a depth more than zero.');
    expect(mortiseFaultText('size')).toBe('A mortise needs a size and a depth more than zero.');
    expect(mortiseFaultText('size', up, mortise)).toBe('A mortise needs a size and a depth more than zero.');
    expect(mortiseLine(leg({ posture: 'upright', mortises: [deep] }), deep, IMPERIAL, [])).toMatch(/— check: The haunch slot must be shallower than the mortise\.$/);
  });
});



describe('the cut list says top / bottom only when every member of the row agrees (copy review fu 756, the user\'s ruling)', () => {
  const setups = (boards: ReturnType<typeof createBoard>[]) => {
    const list = buildCutList({ ...createDocument('T'), boards } as FlatDocument);
    const rows = list.groups.flatMap((g) => g.rows);
    return { rows, lines: rows.flatMap((r) => r.setup) };
  };
  const haunched: RectTenon = { ...tenon, length: 1.5, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.375 };
  const mk = (id: string, posture: 'on-edge' | 'flat') => apron({ id, name: id, posture, rectTenons: [haunched] });
  it('one on-edge, one flat: ONE row, face words, in both member orders', () => {
    for (const order of [['x', 'y'], ['y', 'x']]) {
      const boards = order.map((id) => mk(id, id === 'x' ? 'on-edge' : 'flat'));
      const { rows, lines } = setups(boards);
      expect(rows).toHaveLength(1);
      expect(lines.find((l) => l.startsWith('Tenon'))).toMatch(/haunch to the width max side$/);
    }
  });
  it('two on-edge: top edge', () => {
    const { rows, lines } = setups([mk('x', 'on-edge'), mk('y', 'on-edge')]);
    expect(rows).toHaveLength(1);
    expect(lines.find((l) => l.startsWith('Tenon'))).toMatch(/haunch to the top edge$/);
  });
  const slot = { haunchSide: 'min' as const, haunchLong: 0.75, haunchDepth: 0.4375 };
  const mleg = (id: string, posture: 'upright' | 'flat') => leg({ id, name: id, posture, mortises: [{ ...mortise, ...slot }] });
  it('a stepped mortise: both upright says top end; one upright, one flat says face words (both orders)', () => {
    const both = setups([mleg('x', 'upright'), mleg('y', 'upright')]);
    expect(both.rows).toHaveLength(1);
    expect(both.lines.find((l) => l.startsWith('Mortise'))).toMatch(/slot at the top end, /);
    for (const order of [['x', 'y'], ['y', 'x']]) {
      const { rows, lines } = setups(order.map((id) => mleg(id, id === 'x' ? 'upright' : 'flat')));
      expect(rows).toHaveLength(1);
      expect(lines.find((l) => l.startsWith('Mortise'))).toMatch(/slot at the length max end, /);
    }
  });
});

describe('a Domino mortise names its size (Dominos copy review, fu 915 C)', () => {
  const domino: Mortise = { ...mortise, short: 5 / 25.4, long: 19 / 25.4, depth: 15 / 25.4 + 1 / 16, domino: '5x30' };
  const tail = ' in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side';
  it('imperial and metric alike: the size in place of the section and the depth', () => {
    expect(mortiseText(domino, IMPERIAL)).toBe(`Mortise for a Domino 5 × 30${tail}`);
    expect(mortiseText(domino, METRIC)).toMatch(/^Mortise for a Domino 5 × 30 in the width face/);
  });
  it('either pairing of the section names it', () => {
    expect(mortiseText({ ...domino, short: 19 / 25.4, long: 5 / 25.4 }, IMPERIAL)).toBe(`Mortise for a Domino 5 × 30${tail}`);
  });
  it('a mark whose section disagrees (a hand edit) prints the numbers, never a false name', () => {
    expect(mortiseText({ ...domino, domino: '6x40' }, IMPERIAL)).toMatch(/^Mortise 3\/16" × 3\/4" × /);
  });
  it('a shop-made mortise of the same section prints its numbers as before', () => {
    const { domino: _d, ...plain } = domino;
    expect(mortiseText(plain, IMPERIAL)).toMatch(/^Mortise 3\/16" × 3\/4" × 5\/8" deep in the width face/);
  });
});

describe('the mortise-and-tenon key line (fu 714, spec §4)', () => {
  const tb = apron();
  const mb = leg();
  const t: RectTenon = { ...tenon, thickness: 0.5, width: 0.5, length: 1 };
  const m: Mortise = { ...mortise, depth: 1.0625 };
  const key = (over: { t?: Partial<RectTenon>; m?: Partial<Mortise>; rel?: Parameters<typeof mortiseTenonKeyText>[4]; units?: typeof IMPERIAL } = {}) => {
    const tt = { ...t, ...over.t }, mm = { ...m, ...over.m };
    return mortiseTenonKeyText(apron({ rectTenons: [tt] }), tt, leg({ mortises: [mm] }), mm, over.rel ?? null, over.units ?? IMPERIAL);
  };
  it('plain: tenon length, then the blind depth, no position words', () => {
    expect(key()).toBe('Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise 1-1/16" deep');
  });
  it('haunched and stepped: the tenon clause is rectTenonText\'s, the mortise clause is stepWords\'', () => {
    const ht = { ...t, length: 1.5, haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 0.375 };
    const sm = { ...m, haunchSide: 'max' as const, haunchLong: 0.375, haunchDepth: 0.5 };
    const line = key({ t: ht, m: sm });
    const tail = rectTenonText(tb, ht, IMPERIAL).split('long — length includes it')[1]!;
    expect(tail).toContain('haunch');
    const words = stepWords(sm, IMPERIAL, mb);
    expect(words).not.toBe('');
    expect(line).toBe(`Mortise and tenon 1/2" × 1/2": tenon 1-1/2" long — length includes it${tail}; mortise 1-1/16" deep, ${words}`);
  });
  it('a wedged through tenon in a through mortise: flush', () => {
    const wt = { ...t, length: 2, wedges: 2 as const, wedgeDepth: 1.5, wedgeKerf: 0.0625 };
    expect(key({ t: wt, m: { through: true, depth: undefined }, rel: { kind: 'flush' } }))
      .toBe('Mortise and tenon 1/2" × 1/2": tenon 2" long — length includes it, 2 wedge kerfs 1-1/2" deep, 1/16" kerf — make 2 wedges per tenon; mortise through; tenon flush with the far face');
  });
  it('proud names the amount', () => {
    expect(key({ m: { through: true }, rel: { kind: 'proud', by: 0.125 } })).toContain('; mortise through; tenon 1/8" proud of the far face');
  });
  it('round edges say so first', () => {
    expect(key({ t: { ends: 'round' }, m: { ends: 'round' } })).toMatch(/^Round-edged mortise and tenon /);
  });
  it('a tilted mortise carries the chopped words mortiseText prints', () => {
    const tm = { ...m, tiltAlong: slope(10) };
    const words = tiltText({ ...tm, depth: tm.depth ?? 0 }, 'chopped');
    expect(words).toContain('chopped');
    expect(key({ m: tm })).toBe(`Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise 1-1/16" deep${words}`);
    expect(mortiseText(tm, IMPERIAL)).toContain(words);
  });
  it('copy review fu 1056: the relation is the LAST clause, after the chopping words, never beside the shoulders', () => {
    const tm: Mortise = { ...m, through: true, depth: undefined, tiltAlong: slope(10) };
    const words = tiltText({ ...tm, depth: 'through' }, 'chopped');
    expect(words).toContain('chopped');
    expect(key({ m: tm, rel: { kind: 'short', by: 0.5 } }))
      .toBe(`Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise through${words}; tenon 1/2" short of the far face`);
  });
  it('metric prints the same grammar in millimetres', () => {
    const f = (n: number) => formatLength(n, METRIC);
    expect(key({ units: METRIC })).toBe(`Mortise and tenon ${f(0.5)} × ${f(0.5)}: tenon ${f(1)} long — length includes it; mortise ${f(1.0625)} deep`);
    expect(key({ units: METRIC })).toMatch(/^Mortise and tenon \d+ mm × \d+ mm: tenon \d+ mm long — length includes it; mortise \d+ mm deep$/);
  });
});
