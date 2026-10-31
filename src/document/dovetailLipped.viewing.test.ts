import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument, worldParts } from './document';
import type { Board } from './types';
import { applyDovetails, dovetailPlan, dovetailRun } from './dovetails';
import { dovetailsOf } from './dovetailModel';
import { boardBodies, bodyVolume } from './bodies';
import { selectionWeight } from './weight';
import { catalogOf } from './materials';
import { drawView, TOP } from './drawing';
import { sectionCaps } from './section';

/**
 * Lipped fronts spec §7, the VIEWING readers: drawings, weight and section caps read a lipped drawer through the same
 * bodies as every other part (nothing lipped-specific is read); each pinned on numbers computed here by hand.
 */
const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: 0.5, position: [0.5, 0, z] });
const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [x, 0, 0] });
const doc0 = { ...createDocument('Drawer'), boards: [fb('df', 'Front', 0), fb('db', 'Back', 16.5), side('dl', 'Left', 0), side('dr', 'Right', 12.5)] };
const plan = dovetailPlan(doc0, ['df', 'db', 'dl', 'dr'], { slope: 8, count: null, swap: false, joint: 'lipped', lap: null });
if (typeof plan === 'string') throw new Error(plan);
const doc = migrateDocument(applyDovetails(doc0, plan));
const front = worldParts(doc).find((b) => b.id === 'df') as Board;
const pins = dovetailsOf(front).find((d) => d.end === 'min')!;
const [lip, lap] = [pins.lip!, pins.lap!];
const [L, W, T] = [front.length, front.width, front.thickness];

describe('a lipped drawer in the viewing readers (lipped fronts spec §7)', () => {
  it('the fixture: lip 1/4, lap 3/16 on a 13.5 x 4 x 1/2 front; the zone is depth + lip', () => {
    expect([lip, lap, L, W, T]).toEqual([0.25, 0.1875, 13.5, 4, 0.5]);
    expect(dovetailRun(pins)).toBe(pins.depth + lip);
  });

  it('drawView builds, with a line along the rabbet: the shoulder at the lip, T - lap long, in the plan', () => {
    const d = drawView(worldParts(doc), TOP);
    const mine = [...d.visible, ...d.hidden].filter((s) => s.part === 'df');
    expect(mine.length).toBeGreaterThan(0);
    // The shoulder plane stands `lip` in from the front's min end (x = position + lip); the rabbet's wall runs across the
    // thickness there, from the lap plane to the inside face: T - lap long, in the plan's depth direction.
    const x = front.position[0] + lip;
    const wall = mine.filter((s) => Math.abs(s.a[0] - x) < 1e-6 && Math.abs(s.b[0] - x) < 1e-6 && Math.abs(Math.abs(s.a[1] - s.b[1]) - (T - lap)) < 1e-6);
    expect(wall.length).toBeGreaterThan(0);
  });

  it('weight of the lipped front is its bodies\' volume x density, to 1e-9; the rabbet is gone from it', () => {
    const flat = flatDocument(doc);
    const f = flat.boards.find((b) => b.id === 'df')!;
    const volume = boardBodies(f).reduce((s, b) => s + bodyVolume(b), 0);
    const density = catalogOf(flat).get(f.material)!.density!;
    const w = selectionWeight(flat, new Set(['df']));
    expect(w.unweighed).toEqual([]);
    expect(Math.abs(w.pounds - (volume / 1728) * density)).toBeLessThan(1e-9);
    // Both ends are rabbeted (lip x W x (T - lap) each), so the wood is at most the box less those two.
    expect(volume).toBeLessThan(L * W * T - 2 * lip * W * (T - lap) + 1e-9);
  });

  it('section caps of the front exist: whole at mid-length, only the lap thick through the rabbet', () => {
    const mid = sectionCaps(front, { axis: 'side', at: front.position[0] + L / 2, flip: false });
    expect(mid).not.toBeNull();
    expect(mid!.pieces.length).toBeGreaterThan(0);
    expect(mid!.outline.length).toBeGreaterThan(0);
    const cap = sectionCaps(front, { axis: 'side', at: front.position[0] + lip / 2, flip: false });
    expect(cap).not.toBeNull();
    const zs = cap!.pieces.flat().map((p) => p[2]!);
    // The outside face is z = 0 (the front's position); the rabbet takes the inside, leaving the lap.
    expect(Math.min(...zs)).toBeCloseTo(front.position[2]!, 9);
    expect(Math.max(...zs)).toBeCloseTo(front.position[2]! + lap, 9);
  });
});
