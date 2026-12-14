import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { DESIGN_SCHEMA } from '../document/generated';
import { NAME_SEPARATOR } from '../document/tree';
import { SYSTEM_PROMPT, limitsOf, placedCeiling, repairMessage, userMessage } from './prompt';
import type { GenerateSettings } from './prompt';

const base: GenerateSettings = {
  description: 'A bookcase with five shelves', width: 36, depth: null, height: 72,
  material: 'plywood', style: 'shaker', detail: 'moderate',
};

describe('prompt', () => {
  it('teaches tapers in the fixed prefix (AI-tapers spec §6)', () => {
    expect(SYSTEM_PROMPT).toContain('Each part is an axis-aligned box, optionally tapered, mitered, beveled, chamfered or drilled.');
    expect(SYSTEM_PROMPT).toContain('Use "angles": [] for every part without tapers, miters, bevels, chamfers or curves.');
    expect(SYSTEM_PROMPT).toContain('start every taper at or below the lowest part that meets the tapered part');
    expect(SYSTEM_PROMPT).toContain('Legs tapered on their inside faces go under "parts", not in a repeated assembly; give them the same role ("leg"): Sloyd links legs that are the same leg turned.');
    expect(SYSTEM_PROMPT).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    // Shop-words spec §7: Sloyd's Front view looks at +z, so the model must put the front there.
    expect(SYSTEM_PROMPT).toContain('faces +z, so a back panel sits at the smallest z. +x is the right as seen from the front.');
  });  it('describes miters, bevels and chamfers and their two rules (AI-angles spec §8)', () => {
    for (const s of [
      'Angles:',
      '"kind": "chamfer"',
      '"kind": "bevel"',
      '"kind": "miter"',
      '{ "kind": "taper", "dirs": ["+x", "+z"], "toward": "-y", "values": [22, 0.375] }',
      '{ "kind": "chamfer", "dirs": ["+y", "+z"], "toward": "+y", "values": [0.125, 0.125] }',
      '{ "kind": "bevel", "dirs": ["+z"], "toward": "+y", "values": [15] }',
      '{ "kind": "miter", "dirs": ["+x"], "toward": "+z", "values": [45] }',
      'Two mitered parts meeting at a corner overlap as boxes there',
      'A miter does not hold a part',
      'Never cut an angle where a part joins another',
      'Use "angles": [] for every part without tapers, miters, bevels, chamfers or curves.',
    ]) expect(SYSTEM_PROMPT).toContain(s);
    expect(SYSTEM_PROMPT).not.toMatch(/^- *$/m);
    for (const old of ['"tapers"', '"miters"', '"bevels"', '"chamfers"']) expect(SYSTEM_PROMPT).not.toContain(old);
  });

  it('describes arches, bows and rounded corners in "angles" (AI-curves spec §6)', () => {
    for (const s of [
      'Three more kinds in "angles" cut a curve clean through a part.',
      '"arch": "dirs" is [the edge face the arch is cut into, the axis it cuts through], "values" is [start, end, rise]',
      'A half-round notch is an arch whose rise is half its width.',
      '{ "kind": "arch", "dirs": ["-y", "+z"], "toward": "-y", "values": [3, 27, 1.5] }',
      '"bow": the whole edge curves: its middle stays and its ends come in by "rise".',
      '{ "kind": "bow", "dirs": ["+z", "+y"], "toward": "+z", "values": [0.75] }',
      '"corner": a rounded corner. "dirs" names the two faces that meet there, "values" is [radius].',
      '{ "kind": "corner", "dirs": ["+x", "-z"], "toward": "+x", "values": [2] }',
      'start an apron\'s arch at least 2in from each end, and never curve an edge or corner another part rests on or meets.',
      'Keep edging and edge profiles off curved edges. When you change a part\'s size, re-place its arches; a bow always runs the whole edge.',
    ]) expect(SYSTEM_PROMPT).toContain(s);
  });


  it('teaches hole rows: the offset rule, the defaults and the empty array (AI-holes spec §6)', () => {
    for (const s of [
      'Holes:',
      '"offset" is the FIRST hole\'s centre, measured from the part\'s own "at" (its minimum corner)',
      'that coordinate is 0 for a "-" face or the part\'s size for a "+" face',
      '"toward" is the direction the row continues',
      'write 0.197 (5 mm) and 1.26 (32 mm)',
      '"face": "+x", "diameter": 0.25, "depth": 0.375, "through": false, "offset": { "x": 0.75, "y": 6, "z": 2 }, "toward": "+y", "count": 20, "pitch": 1.25',
      'a through hole of 3/16in',
      'Keep holes at least 1in away from where parts join',
      'Use "holes": [] for every part without them.',
    ]) expect(SYSTEM_PROMPT).toContain(s);
  });

  it('teaches edge bands: what they are, the default and the empty array (AI-bands spec §6)', () => {
    for (const s of [
      '"bands": edging glued to a side of a part\'s broad face. "edge" is that side; "edging" is "veneer" (iron-on), an edging type the project already has, or "solid <material>" (1/4in solid edging of that wood).',
      'Band the EXPOSED front edges of plywood parts (shelves, case sides, tops, dividers): "solid <the piece\'s solid wood>" when it has solid wood parts, else "veneer". Never band an edge that meets another part, and never band solid-wood parts.',
      '"bands": [] for every part without edging.',
    ]) expect(SYSTEM_PROMPT).toContain(s);
  });

  it('teaches edge profiles: what they are, when to add one and the empty array (AI-profiles spec §6)', () => {
    for (const s of [
      '"profiles": a shaped edge routed along a side of a part\'s broad face. "edge" names the broad face and the side, like a chamfer\'s dirs; "start" and "end" are where it runs along that side, measured from the part\'s "at" (0 and the full length for the whole edge); "allRound": true runs it all round the broad face.',
      'Add a profile only when asked, or a small roundover (1/8 to 1/4in) on the exposed top edges of a solid-wood tabletop where the style calls for it. Keep profiles off edges that meet other parts.',
      '"chamfer" is a chamfer "size" wide on the broad face and "depth" down the side (0 for a 45° chamfer, equal on both faces); use it only for a chamfer that stops short of an end, runs all round, or follows a curved edge; a chamfer the whole length of a straight edge goes in "angles".',
      '"profiles": [] for every part without them.',
    ]) expect(SYSTEM_PROMPT).toContain(s);
  });

  it('an allRound profile still names the broad face and one side in "edge" (Ruling 7)', () => {
    expect(SYSTEM_PROMPT).toContain('Even with "allRound": true, "edge" still names the broad face AND one side.');
  });

  it('explains size, fillet, depth and facing, and gives a consistent example', () => {
    expect(SYSTEM_PROMPT).toContain('the small flat beside a roundover, cove or ogee (0 for none), or a bead\'s quirk (always above 0)');
    expect(SYSTEM_PROMPT).toContain('to turn an ogee, bead, thumbnail or filleted profile so its long reach runs down the side');
    expect(SYSTEM_PROMPT).toContain('{ "edge": ["+y", "+z"], "kind": "roundover", "size": 0.25, "fillet": 0, "depth": 0, "facing": "face", "allRound": false, "start": 0, "end": 36 }');
    expect(SYSTEM_PROMPT).toContain('a tabletop 36in long (x), 24in deep (z) and 3/4in thick');
  });

  it('pins the corner table and the typical start (fu 313)', () => {
    for (const row of [
      'the leg with the smallest x and z tapers "+x" and "+z"',
      'the leg with the largest x and smallest z tapers "-x" and "+z"',
      'the leg with the smallest x and largest z tapers "+x" and "-z"',
      'the leg with the largest x and z tapers "-x" and "-z"',
    ]) expect(SYSTEM_PROMPT).toContain(row);
    expect(SYSTEM_PROMPT).toContain('For a 29in table whose aprons are 5in deep at the top of the legs, a start of 22 to 23in is typical.');
  });

  it('without a concept, the message matches its pinned literal', () => {
    expect(userMessage(base)).toBe(
      'Design this: A bookcase with five shelves\n\nHard limits:\n- Overall width (X) at most 36in.\n' +
      '- Overall height (Y) at most 72in.\n- At most 30 different parts (an assembly\'s parts count once) and 120 placed parts (moderate detail).\n\nPreferences:\n' +
      '- Prefer Plywood (material key "plywood") for most parts.\n' +
      '- Style: Shaker: plain, light, well-proportioned; tapered or square legs; no ornament.',
    );
  });
  it('keeps the system prompt free of anything per-run, so it caches', () => {
    expect(SYSTEM_PROMPT).not.toContain('bookcase');
    expect(SYSTEM_PROMPT).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
  it('states hard limits as limits and soft settings as preferences', () => {
    const m = userMessage(base);
    expect(m).toContain('A bookcase with five shelves');
    expect(m).toMatch(/width.*36in/i);
    expect(m).toMatch(/height.*72in/i);
    expect(m).not.toMatch(/depth.*in/i);
    expect(m).toMatch(/at most 30 different parts/i);
    expect(m).toMatch(/prefer.*plywood/i);
    expect(m).toMatch(/shaker/i);
  });
  it('omits material and style preferences when they are "any"', () => {
    const m = userMessage({ ...base, material: 'any', style: 'any' });
    expect(m).not.toMatch(/prefer/i);
    expect(m).not.toMatch(/style/i);
  });
  it('ends with the concept line when given a concept', () => {
    const m = userMessage(base, { title: 'Trestle base', brief: 'Two slab ends and a stretcher.' });
    expect(m.startsWith(userMessage(base))).toBe(true);
    expect(m.endsWith('\n\nDesign this version: Trestle base — Two slab ends and a stretcher.')).toBe(true);
  });
  it('maps settings to limits — width X, depth Z, height Y, the detail cap', () => {
    expect(limitsOf(base)).toEqual({ width: 36, depth: null, height: 72, maxParts: 120 });
  });
  it('lists every violation in the repair message', () => {
    const m = repairMessage([{ kind: 'overlap', message: 'A passes 1in into B along X.', parts: ['A', 'B'] }, { kind: 'unsupported', message: 'C is not connected.', parts: ['C'] }]);
    expect(m).toContain('A passes 1in into B along X.');
    expect(m).toContain('C is not connected.');
    expect(m).toMatch(/whole/i);
  });
  it('states the held and stable rules up front (fu 165)', () => {
    expect(SYSTEM_PROMPT).toContain(
      '- Every part off the floor must be held: resting on a part below it, fitted between two parts that cover at least half of each of its opposite sides, or fastened by its broad face to another part. A part touching only by an edge or its corners is not held.',
    );
    expect(SYSTEM_PROMPT).toContain(
      '- Keep the piece stable: its weight must sit well inside the outline of what touches the floor, so it cannot tip over.',
    );
    const lines = SYSTEM_PROMPT.split('\n');
    const floor = lines.findIndex((l) => l.startsWith('- Every part must connect to the floor'));
    expect(lines[floor + 1].startsWith('- Every part off the floor must be held')).toBe(true);
    expect(lines[floor + 2].startsWith('- Keep the piece stable')).toBe(true);
  });
  it('caps placed parts at four times the detail cap', () => {
    expect([placedCeiling('simple'), placedCeiling('moderate'), placedCeiling('detailed')]).toEqual([48, 120, 240]);
  });
  it('teaches assemblies and roles in the fixed system prompt', () => {
    expect(SYSTEM_PROMPT).toContain('"assemblies"');
    expect(SYSTEM_PROMPT).toContain('"role"');
    expect(SYSTEM_PROMPT).toContain('fix the assembly');
  });

  it('teaches the feedback path format and ends the rules before the assemblies block (F5)', () => {
    expect(SYSTEM_PROMPT).toContain(`Placement${NAME_SEPARATOR}Part`);
    expect(SYSTEM_PROMPT.indexOf('Stay within any limits')).toBeLessThan(SYSTEM_PROMPT.indexOf('Assemblies:'));
  });
});

describe('keyed miters (spec §9): Generate is unchanged', () => {
  // Moved by fu 1078 (a hole row's `point`, the only change; no key added) and fu 1081 (`point` became `bottom`, live-compiled).
  it('DESIGN_SCHEMA is byte-identical to its pre-keys pin (fu 322: no key in the design format)', () => {
    expect(createHash('sha256').update(JSON.stringify(DESIGN_SCHEMA)).digest('hex')).toBe('9c2234e8dc72d19de6fa68fbc9f3a43e6fb2f277dbd9e96351e57634ce7ff15b');
  });
});

describe('the hole bottom (fu 1078, design-form-point spec §7; brad point fu 1081, spec §6)', () => {
  it('teaches bottom, defaults it to flat, and asks Refine to keep it', () => {
    expect(SYSTEM_PROMPT).toContain('- "bottom": "twist" gives a blind hole the cone a twist bit leaves below its depth (about 0.3 times the diameter deeper at the centre), "brad" a brad-point bit\'s flat bottom with a small centre spur (a quarter of the diameter deeper), "flat" a flat bottom. Use "flat" unless the request asks for twist-bit, brad-point or pointed holes, and when refining keep each hole\'s "bottom" as it was.');
    expect(SYSTEM_PROMPT).toContain('"count": 20, "pitch": 1.25, "bottom": "flat" }');
    expect(SYSTEM_PROMPT).not.toContain('"point"');
    expect(SYSTEM_PROMPT.indexOf('"bottom": "twist" gives')).toBeGreaterThan(SYSTEM_PROMPT.indexOf('"through": true drills right through'));
  });
});
