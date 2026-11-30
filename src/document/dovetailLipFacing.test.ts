import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, Dovetail, SloydDocument } from './types';
import { withDovetails } from './dovetailModel';
import { builtDovetails, dovetailFaults, dovetailJRabbetSource, dovetailPlan } from './dovetails';
import { dovetailLipsFacing } from './dovetailText';
import { mirrorPart } from './frames';
import { worldParts } from './tree';

/**
 * Code review R11 (C, F3; the user's ruling 2026-11-24, "fault it"): a part's lipped pins entries must share their `outside`
 * face too, not only `lip`, `lap` and `lipEdges`. A Z-shaped front (one side behind it, one in front) planned two agreeing
 * lipped entries on opposite faces; the J rabbets and J strips then followed the FIRST stored entry, so a mirror (which re-sorts
 * the entries) moved them to the other face. The planner refuses it (`dovetailLipsFacing`), and a stored one faults `lip`
 * (kept and noted, inv 62; it builds nothing).
 */
const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
function zFront(): SloydDocument {
  const front = createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, 0] });
  const left = createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', rotation: 90, length: id + tFB, width: h, thickness: tS, position: [0, 0, 0] });
  const right = createBoard({ id: 'r', name: 'Side right', posture: 'on-edge', rotation: 90, length: id + tFB, width: h, thickness: tS, position: [iw + tS, 0, -id] });
  return { ...createDocument('Z'), boards: [front, left, right] };
}
const pinsAt = (pid: string, end: 'min' | 'max', outside: 'min' | 'max'): Dovetail =>
  ({ id: pid, dim: 'length', end, role: 'pins', count: 2, slope: 8, pin: 0.25, depth: 0.5, outside, lap: 0.3, lip: 0.25, lipEdges: 'both' });
const part = (list: Dovetail[]): Board => withDovetails(createBoard({ id: 'p', name: 'P', posture: 'flat', length: 20, width: 6, thickness: 1.5 }), list);

describe('lipped corners share their outside face (R11 F3)', () => {
  it('a Z-shaped front: Lipped, every edge choice, refuses naming the front', () => {
    for (const lipEdges of ['ends', 'all', 'ends-top'] as const) {
      expect(dovetailPlan(zFront(), ['f', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'lipped', lipEdges })).toBe(dovetailLipsFacing('Front'));
    }
  });
  it('the sentence (copy review 2026-11-30, fu 882)', () => {
    expect(dovetailLipsFacing('Front')).toBe("Front's lipped corners must both lap the same face of it; here one corner laps its front face and the other its back.");
  });
  it('control: the Z-shaped front plans half-blind (no lips) and through', () => {
    for (const joint of ['half-blind', 'through'] as const) expect(typeof dovetailPlan(zFront(), ['f', 'l', 'r'], { slope: 8, count: null, swap: false, joint })).toBe('object');
  });
  it('stored on opposite faces: both entries fault `lip`, nothing builds, no J rabbet; the loader keeps them', () => {
    const b = part([pinsAt('a', 'min', 'max'), pinsAt('b', 'max', 'min')]);
    for (const d of b.dovetails!) expect(dovetailFaults(b, d)).toContain('lip');
    expect(builtDovetails(b)).toEqual([]);
    expect(dovetailJRabbetSource(b)).toBeUndefined();
    const loaded = worldParts(migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [b] }))))[0]!;
    expect(loaded.dovetails).toHaveLength(2);
  });
  it('also when lip-free on the edges (`ends`): opposite faces fault', () => {
    const ends = (pid: string, end: 'min' | 'max', outside: 'min' | 'max'): Dovetail => { const { lipEdges: _e, ...d } = pinsAt(pid, end, outside); void _e; return d; };
    const b = part([ends('a', 'min', 'max'), ends('b', 'max', 'min')]);
    for (const d of b.dovetails!) expect(dovetailFaults(b, d)).toContain('lip');
  });
  it('control: on the same face, no fault, both build, and a mirror keeps the J rabbet on its face', () => {
    const b = part([pinsAt('a', 'min', 'max'), pinsAt('b', 'max', 'max')]);
    for (const d of b.dovetails!) expect(dovetailFaults(b, d)).toEqual([]);
    expect(builtDovetails(b)).toHaveLength(2);
    expect(dovetailJRabbetSource(mirrorPart(b))?.outside).toBe(dovetailJRabbetSource(b)?.outside);
  });
});
