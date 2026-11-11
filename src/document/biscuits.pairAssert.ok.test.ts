import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, SloydDocument } from './document';
import { rail, stile } from './splineFixtures';
import { worldParts } from './tree';
import { biscuitPlan, buttBiscuitPlan } from './biscuits';
import { splinePlan } from './splines';
import { keyPlan } from './keyedMiters';

/* C9: with the true recogniser the strengthened partner assertions (Spline the miters, Biscuit the miters, Biscuit the joints:
 * each slot's partner matched by WORLD MOUTH CENTRE) still pass (they are not stricter than the truth). Key the miters is planned
 * here too, but its assertion is unchanged and still counts pairs (`keyPlan`'s own, fu 868): it passes because it is unchanged. */
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Doc'), boards });
const frame = (w: number) => [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
const IDS = ['L', 'R', 'T', 'B'];
const T = 0.75;
const side = (id: string, name: string, x: number) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
const flatP = (id: string, name: string, y: number) => createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0] });

describe('the partner assertions pass on the true recogniser (C9)', () => {
  it('Spline and Biscuit the miters (the partner check) and Key the miters (its unchanged count check) plan on frame(2) and frame(6)', () => {
    const doc = docOf(frame(2));
    const wide = docOf(frame(6));
    expect(typeof splinePlan(doc, IDS, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null })).not.toBe('string');
    expect(typeof splinePlan(doc, IDS, { count: 1, kerf: null, depth: null, stops: [null, null], through: true, material: null })).not.toBe('string');
    expect(typeof keyPlan(doc, IDS, { count: null, kerf: null, depth: null, material: null })).not.toBe('string');
    expect(typeof biscuitPlan(wide, IDS, { size: null, count: 2 })).not.toBe('string');
  });
  it('Biscuit the joints plans the carcase at Count 3', () => {
    const doc = docOf([flatP('B', 'Bottom', 0), side('L', 'Left', 0), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T)]);
    expect(typeof buttBiscuitPlan(doc, worldParts(doc).map((b) => b.id), { size: null, count: 3 })).not.toBe('string');
  });
});
