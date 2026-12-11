import { formatLength, IMPERIAL, type Units } from '../units/length';
import { BOLT, CAM, camPart, hafele } from './camBoltFixtures';
import { camPairRows } from './camBolt';
import { describe, expect, it } from 'vitest';
import { createBoard, defaultProfile } from './document';
import type { ProfileKind } from './document';
import { camFloorRefusal, curveWord, distinctFaults, edgeName, endWord, holeFaultText, holeHeadText, holeLengthText, holeLine, camPairLine, holeSizeText } from './holeText';
import { holeFaults } from './holeFaults';
import { mm } from './holes';
import type { HoleRow } from './types';
import { ARCH } from './curveFixtures';

const side = createBoard({ length: 30, width: 11.25, thickness: 0.75 });
const pins: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 2, count: 21, pitch: 32 / 25.4, acrossFrom: 'min', inset: 1.5 };
const cup: HoleRow = { id: 'h2', face: 'thickness', from: 'max', diameter: 35 / 25.4, depth: 0.5, along: 'length', alongFrom: 'min', station: 3, count: 1, pitch: 0, acrossFrom: 'min', inset: 22.5 / 25.4 };

describe('holeLine (spec §4.1, as amended)', () => {
  it('a row: pitch at 1/64 with its mm, last centre exact at the document precision', () => {
    expect(holeLine(side, pins, IMPERIAL)).toBe('Row of 21 holes 1/4" dia × 3/8" deep in the thickness face (max side), along the length: first 2" from the min end, every 1-17/64" (32 mm), last at 27-3/16"; 1-1/2" in from the width min side');
  });
  it('a single hole: a whole-mm diameter prints its mm', () => {
    expect(holeLine(side, cup, IMPERIAL)).toBe('Hole 1-3/8" (35 mm) dia × 1/2" deep in the thickness face (max side), 3" from the length min end, 7/8" in from the width min side');
  });
  it('through, and an end face reads as an end', () => {
    const dowel: HoleRow = { ...cup, face: 'length', from: 'max', diameter: 0.375, depth: 'through', along: 'width', station: 2, inset: 0.375, acrossFrom: 'min' };
    expect(holeLine(side, dowel, IMPERIAL)).toBe('Hole 3/8" dia × through in the length max end, 2" from the width min side, 3/8" in from the thickness min side');
  });
  it('a faulted row carries its first fault and a count (the user\'s ruling, Review Focus 2)', () => {
    const short = { ...side, length: 26, holes: [pins] };
    expect(holeLine(short, pins, IMPERIAL)).toMatch(/ — check: hole 20 runs past the length max end \(and 1 more\)$/);
    expect(holeLine({ ...side, holes: [pins] }, pins, IMPERIAL)).not.toContain('check:');
  });
  it('too-deep is a ROW fault: a row thinned under its depth is counted once on the bench line (final review 1)', () => {
    // 3/8" stock under 3/8"-deep pins: every one of the 21 holes reaches the back face (too-deep's >=), so holeFaults
    // reports 21 too-deep entries, one per hole; the row's depth is one value, so the line names it once, no count.
    const thin = { ...side, thickness: 0.375, holes: [pins] };
    expect(holeFaults(thin, pins).filter((f) => f.kind === 'too-deep')).toHaveLength(21);
    expect(distinctFaults(holeFaults(thin, pins))).toEqual([{ index: 0, kind: 'too-deep' }]);
    expect(holeLine(thin, pins, IMPERIAL)).toMatch(/ — check: the holes are deeper than the thickness$/);
  });
  it('a hole past an edge AND into a curve reads two faults: two things to fix (finding 2, faultKey names the curve)', () => {
    const apron = createBoard({ length: 30, width: 5, thickness: 0.75, curves: [ARCH] });
    const bore: HoleRow = { ...cup, id: 'h3', diameter: 0.5, depth: 'through', station: 15, inset: 0.1 };
    const faults = distinctFaults(holeFaults({ ...apron, holes: [bore] }, bore));
    expect(faults.map((f) => f.curve?.id ?? 'edge')).toEqual(['edge', 'c1']);
    expect(holeLine({ ...apron, holes: [bore] }, bore, IMPERIAL)).toMatch(/ — check: hole 1 runs past the width min side \(and 1 more\)$/);
  });
  it('holeFaultText words each kind', () => {
    expect(holeFaultText({ index: 0, kind: 'off-flat' }, pins)).toBe('hole 1 sits where a cut has removed the wood');
    expect(holeFaultText({ index: 2, kind: 'meets-hole', other: { row: 'h1', index: 1 } }, pins)).toBe('hole 3 meets hole 2');
    expect(holeFaultText({ index: 0, kind: 'meets-hole', other: { row: 'zz', index: 0 } }, pins)).toBe('hole 1 meets a hole of another row');
    expect(holeFaultText({ index: 0, kind: 'too-deep' }, pins)).toBe('the holes are deeper than the thickness');
  });
  it('too-deep on a through headed row reads the head\'s words; a blind one keeps the old words', () => {
    const through: HoleRow = { ...pins, depth: 'through', head: 'counterbore', headDiameter: 0.5, headDepth: 0.75 };
    expect(holeFaultText({ index: 0, kind: 'too-deep' }, through)).toBe('the counterbore runs through the thickness');
    expect(holeFaultText({ index: 0, kind: 'too-deep' }, { ...through, head: 'countersink', headAngle: 90 })).toBe('the countersink runs through the thickness');
    expect(holeFaultText({ index: 0, kind: 'too-deep' }, { ...pins, head: 'counterbore', headDiameter: 0.5, headDepth: 0.1 })).toBe('the holes are deeper than the thickness');
  });
  it('an exact-1/64 whole-mm value does not print its mm (5" is 127 mm)', () => {
    expect(holeLine(side, { ...pins, pitch: 5, count: 2 }, IMPERIAL)).toContain('every 5", last at 7"');
  });
  it('edgeName and endWord are the one home of the edge words', () => {
    expect(edgeName({ dim: 'length', side: 'max' })).toBe('the length max end');
    expect(edgeName({ dim: 'width', side: 'min' })).toBe('the width min side');
    expect(endWord('thickness')).toBe('side');
  });
});

describe('holeLine in metric', () => {
  const MM = { display: 'metric-mm' as const, precision: 16 };
  it('diameter, depth (fu 1021) and pitch to 0.1 mm, positions whole mm, no aside', () => {
    const line = holeLine(side, pins, MM);
    expect(line).toContain('6.4 mm dia × 9.5 mm deep');
    expect(line).toContain('every 32 mm');
    expect(line).toContain('first 51 mm');
    expect(line).not.toContain('(32 mm)');
  });
});

describe('holeLengthText: the one diameter/pitch formatter (bench line and Holes fields)', () => {
  const MM = { display: 'metric-mm' as const, precision: 16 };
  it('metric: mm to one decimal, either kind', () => {
    expect(holeLengthText(0.25, MM, 'diameter')).toBe('6.4 mm');
    expect(holeLengthText(32 / 25.4, MM, 'pitch')).toBe('32 mm');
  });
  it('imperial: the diameter at the document precision, the pitch at 1/64 at least, no mm annotation', () => {
    expect(holeLengthText(35 / 25.4, IMPERIAL, 'diameter')).toBe('1-3/8"');
    expect(holeLengthText(32 / 25.4, IMPERIAL, 'pitch')).toBe('1-17/64"');
    expect(holeLengthText(32 / 25.4, IMPERIAL, 'diameter')).toBe('1-1/4"');
  });
  it('is the text the bench line prints (imperial adds only its mm annotation)', () => {
    expect(holeLine(side, pins, IMPERIAL)).toContain(`every ${holeLengthText(pins.pitch, IMPERIAL, 'pitch')} (32 mm)`);
    expect(holeLine(side, pins, MM)).toContain(`${holeLengthText(pins.diameter, MM, 'diameter')} dia`);
    expect(holeLine(side, pins, MM)).toContain(`every ${holeLengthText(pins.pitch, MM, 'pitch')},`);
  });
  it('a hole into a curve reads by the curve\'s kind (P4)', () => {
    expect(holeFaultText({ index: 2, kind: 'breaks-out', curve: { id: 'c1', kind: 'arch' } }, pins)).toBe('hole 3 runs into the arch');
    expect(holeFaultText({ index: 0, kind: 'breaks-out', curve: { id: 'c1', kind: null } }, pins)).toBe('hole 1 runs into a curve cut');
  });
});

describe('a hole into an edge profile reads by the profile\'s name (Task 7 fix round 1; R3)', () => {
  const top = (inset: number, kind: 'roundover' | 'cove') => {
    const b = createBoard({ id: 'top', name: 'Top', length: 36, width: 20, thickness: 0.75 });
    const bore: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.0625, depth: 0.0625, along: 'length', alongFrom: 'min', station: 18, count: 1, pitch: 0, acrossFrom: 'max', inset };
    return { board: { ...b, holes: [bore], curves: [{ id: 'p1', ...defaultProfile(b, kind) }] }, bore };
  };
  it('a roundover reads as the roundover, never the rounded corner', () => {
    const { board, bore } = top(0.1, 'roundover');
    const f = holeFaults(board, bore).find((x) => x.curve)!;
    expect(holeFaultText(f, bore)).toBe('hole 1 runs into the roundover');
  });
  it('a cove reads as the cove, not a curve cut', () => {
    const { board, bore } = top(0.3, 'cove');
    const f = holeFaults(board, bore).find((x) => x.curve)!;
    expect(holeFaultText(f, bore)).toBe('hole 1 runs into the cove');
  });
  it('every profile kind has its word; a non-profile keeps curveKindWord', () => {
    expect(['roundover', 'cove', 'ogee', 'bead', 'thumbnail'].map((profile) => curveWord({ kind: null, profile: profile as ProfileKind })))
      .toEqual(['the roundover', 'the cove', 'the Roman ogee', 'the bead', 'the thumbnail']);
    expect(curveWord({ kind: 'corner' })).toBe('the rounded corner');
    expect(curveWord({ kind: null })).toBe('a curve cut');
  });
});

describe('a tilted row\'s bench line (angled holes, Task 8)', () => {
  const D = Math.PI / 180;
  const sq = { ...cup, depth: 'through' as const };
  it('a two-plane tilt names the angle off square and the sightline from the along dimension', () => {
    const r = Math.tan(14.3 * D), t = Math.tan(33.5 * D);
    const row: HoleRow = { ...sq, tiltAlong: r / Math.hypot(1, t), tiltAcross: (r * t) / Math.hypot(1, t) };
    expect(holeLine(side, row, IMPERIAL)).toBe(`${holeLine(side, sq, IMPERIAL)}, bored 14.3° off square on a 33.5° sightline from the length`);
  });
  it('a blind two-plane tilt says the depth is along the bit', () => {
    const row: HoleRow = { ...cup, tiltAlong: 0.2, tiltAcross: 0.1 };
    expect(holeLine(side, row, IMPERIAL)).toMatch(/, bored 12\.6° off square on a 26\.6° sightline from the length, depth measured along the bit$/);
  });
  it('a single-plane along tilt names the end the bit leans toward', () => {
    const a = Math.tan(10 * D);
    expect(holeLine(side, { ...sq, tiltAlong: a }, IMPERIAL)).toMatch(/, bored 10\.0° off square toward the length max end$/);
    expect(holeLine(side, { ...sq, tiltAlong: -a }, IMPERIAL)).toMatch(/, bored 10\.0° off square toward the length min end$/);
    expect(holeLine(side, { ...sq, alongFrom: 'max', tiltAlong: a }, IMPERIAL)).toMatch(/toward the length min end$/);
  });
  it('a single-plane across tilt names the side the bit leans toward; blind adds the depth note', () => {
    const a = Math.tan(10 * D);
    expect(holeLine(side, { ...sq, tiltAcross: a }, IMPERIAL)).toMatch(/, bored 10\.0° off square toward the width max side$/);
    expect(holeLine(side, { ...sq, acrossFrom: 'max', tiltAcross: a }, IMPERIAL)).toMatch(/toward the width min side$/);
    expect(holeLine(side, { ...cup, tiltAcross: -a }, IMPERIAL)).toMatch(/toward the width min side, depth measured along the bit$/);
  });
  it('a zero or absent tilt leaves the line untouched', () => {
    expect(holeLine(side, { ...cup, tiltAlong: 0 }, IMPERIAL)).toBe(holeLine(side, cup, IMPERIAL));
  });
});

describe('the head on the bench line (counterbores, Task 7)', () => {
  const MM = { display: 'metric-mm' as const, precision: 16 };
  const bore: HoleRow = { ...cup, diameter: 3 / 16, depth: 'through' };
  const cb: HoleRow = { ...bore, head: 'counterbore', headDiameter: 0.375, headDepth: 0.375 };
  const cs: HoleRow = { ...bore, head: 'countersink', headDiameter: 0.375, headAngle: 82 };
  const tail = 'in the thickness face (max side), 3" from the length min end, 7/8" in from the width min side';
  it('a counterbore', () => {
    expect(holeLine(side, cb, IMPERIAL)).toBe(`Hole 3/16" dia × through, 3/8" counterbore × 3/8" deep ${tail}`);
  });
  it('a countersink', () => {
    expect(holeLine(side, cs, IMPERIAL)).toBe(`Hole 3/16" dia × through, 3/8" countersink at 82° ${tail}`);
  });
  it('a whole-mm head diameter prints its mm aside in imperial', () => {
    expect(holeHeadText({ ...cs, headDiameter: 35 / 25.4 }, IMPERIAL)).toBe('1-3/8" (35 mm) countersink at 82°');
  });
  it('metric', () => {
    const m: HoleRow = { ...cs, diameter: 4.5 / 25.4, headDiameter: 9 / 25.4, headAngle: 90 };
    expect(holeLine(side, m, MM)).toContain('Hole 4.5 mm dia × through, 9 mm countersink at 90° in ');
  });
  it('a headless row is unchanged and has no head text', () => {
    expect(holeHeadText(bore, IMPERIAL)).toBeNull();
    expect(holeLine(side, bore, IMPERIAL)).toBe(`Hole 3/16" dia × through ${tail}`);
  });
});

describe('camPairLine (cam-and-bolt spec §6.3)', () => {
  const METRIC: Units = { display: 'metric-mm', precision: 16 };
  it('metric: one pinned line for the pair', () => {
    expect(camPairLine(camPart(), CAM, BOLT, METRIC)).toBe(
      'Cam-and-bolt ×2: 15 mm dia × 14.5 mm deep in the thickness face (max side), 24 mm in from the length min end; 8 mm dia × 24 mm deep from the length min end into each; along the width: first 37 mm from the min side, every 211.8 mm');
  });
  it('imperial: carries both size texts verbatim', () => {
    const line = camPairLine(camPart(), CAM, BOLT, IMPERIAL);
    expect(line).toContain(holeSizeText(CAM, IMPERIAL));
    expect(line).toContain(holeSizeText(BOLT, IMPERIAL));
    expect(line).toContain('Cam-and-bolt ×2');
    expect(line).toBe('Cam-and-bolt ×2: 9/16" (15 mm) dia × 9/16" deep in the thickness face (max side), 15/16" in from the length min end; 5/16" (8 mm) dia × 15/16" deep from the length min end into each; along the width: first 1-7/16" from the min side, every 8-11/32"');
  });
  it('a fault on the BOLT row is appended, worded against the bolt row', () => {
    // A dado across the width at the min end, 1/4 deep from the max face: it removes wood the bolt bore (not the cam) runs through.
    const dado = { id: 'c1', face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 0, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 };
    const b = camPart({ cuts: [dado] });
    expect(camPairRows(b)).toHaveLength(1);
    expect(holeFaults(b, CAM)).toEqual([]);
    expect(holeFaults(b, BOLT).length).toBeGreaterThan(0);
    const line = camPairLine(b, CAM, BOLT, METRIC);
    expect(line).toContain(' — check: hole 1 sits where a cut has removed the wood');
  });
});

// fu 599 pins: a touching or dipping pair inherits the clear pair's pair line, unchanged.
describe('camPairLine on a dipping or touching pair (fu 599 pins)', () => {
  const METRIC: Units = { display: 'metric-mm', precision: 16 };
  const lineOf = (b: ReturnType<typeof hafele>) => {
    const rows = camPairRows(b);
    expect(rows).toHaveLength(1);
    return camPairLine(b, rows[0]!.cam, rows[0]!.bolt, METRIC);
  };
  it('3/4" (dipping) prints one line, 13.5 mm deep, two fittings', () => {
    const line = lineOf(hafele(0.75));
    expect(line.startsWith('Cam-and-bolt ×2: 15 mm dia × 13.5 mm deep in the thickness face')).toBe(true);
    expect(line.split('\n')).toHaveLength(1);
  });
  it('19 mm (touching) prints one line, 13.5 mm deep, two fittings', () => {
    const line = lineOf(hafele(mm(19)));
    expect(line.startsWith('Cam-and-bolt ×2: 15 mm dia × 13.5 mm deep in the thickness face')).toBe(true);
    expect(line.split('\n')).toHaveLength(1);
  });
  it('a dipping or touching pair has no fault note', () => {
    expect(lineOf(hafele(0.75))).not.toContain('check');
    expect(lineOf(hafele(mm(19)))).not.toContain('check');
  });
});

// fu 599: a cam-and-bolt near miss is refused with the shallowest working cam depth on the hole grid.
describe('camFloorRefusal (fu 599)', () => {
  const MM: Units = { display: 'metric-mm', precision: 16 };
  const faultOf = () => {
    const b = hafele(0.75, mm(9.5));
    return holeFaults(b, b.holes![0]!).find((f) => f.kind === 'meets-hole')!;
  };
  it('9.5 mm on 3/4" stock: at least 9.6 mm (metric, 0.1 mm), 7/16" (imperial, the document precision)', () => {
    const f = faultOf();
    expect(f.camFloor).toBeDefined();
    expect(camFloorRefusal(f, MM)).toBe("The bolt bore reaches the cam's floor — make the cam at least 9.6 mm deep.");
    expect(camFloorRefusal(f, IMPERIAL)).toBe("The bolt bore reaches the cam's floor — make the cam at least 7/16\" deep.");
  });
  it('null for an ordinary meets-hole, and when the working depth would not stay blind', () => {
    expect(camFloorRefusal({ index: 0, kind: 'meets-hole', other: { row: 'x', index: 0 } }, MM)).toBeNull();
    const f = faultOf();
    expect(camFloorRefusal({ ...f, camFloor: { ...f.camFloor!, max: mm(9.55) } }, MM)).toBeNull();
    expect(camFloorRefusal({ ...f, camFloor: { ...f.camFloor!, max: mm(9.6) } }, MM)).not.toBeNull();
  });
  it('a past ON a tick names the next tick: the cam must be strictly deeper', () => {
    const f = faultOf();
    expect(camFloorRefusal({ ...f, camFloor: { past: 96 / 254, max: 1 } }, MM)).toContain('at least 9.7 mm deep');
    expect(camFloorRefusal({ ...f, camFloor: { past: 7 / 16, max: 1 } }, IMPERIAL)).toContain('at least 1/2" deep');
  });
});

describe('a metric depth reads to 0.1 mm wherever holeSizeText prints it (fu 1021)', () => {
  const MM: Units = { display: 'metric-mm', precision: 16 };
  const bore: HoleRow = { ...cup, diameter: 15 / 25.4, depth: 10.5 / 25.4 };
  it('the row depth: 10.5 mm, not 11 (the Plans key and the part-diagram notes read this)', () => {
    expect(holeSizeText(bore, MM)).toBe('15 mm dia × 10.5 mm deep');
    expect(holeLine(side, bore, MM)).toContain('15 mm dia × 10.5 mm deep in ');
  });
  it('the depth from an end cut', () => {
    expect(holeSizeText(bore, MM, 13.5 / 25.4)).toBe('15 mm dia × 13.5 mm deep from the end cut');
  });
  it('a counterbore head depth', () => {
    const cb: HoleRow = { ...bore, depth: 'through', diameter: 4.5 / 25.4, head: 'counterbore', headDiameter: 9 / 25.4, headDepth: 6.5 / 25.4 };
    expect(holeHeadText(cb, MM)).toBe('9 mm counterbore × 6.5 mm deep');
  });
  it('imperial is byte for byte as before (the document precision, no mm aside on a depth)', () => {
    const imp: HoleRow = { ...cup, diameter: 0.25, depth: 0.53 };
    expect(holeSizeText(imp, IMPERIAL)).toBe(`1/4" dia × ${formatLength(0.53, IMPERIAL)} deep`);
    expect(holeSizeText(imp, IMPERIAL, 0.53)).toBe(`1/4" dia × ${formatLength(0.53, IMPERIAL)} deep from the end cut`);
  });
});
