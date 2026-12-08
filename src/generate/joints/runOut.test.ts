import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, FlatDocument } from '../../document/document';
import { applyDovetails, dovetailPlan } from '../../document/dovetails';
import { hasDovetails } from '../../document/dovetailModel';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';
import { findSites } from './sites';
import { cutBox } from './unjoin';

/** fu 493 Task 1: a recorded dado's `runOut` runs the groove to the receiver's face at those ends of its length axis. */

// A 13" Front (x 0..13, the length a corner planner leaves) and a 12" bottom (x 0.5..12.5) entering it along Z.
const front = createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: 13, width: 4, thickness: 0.5, position: [0, 0, 0] });
const bottom = createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 90, length: 16, width: 12, thickness: 0.25, position: [0.5, 0.5, 0.5] });

const grooveX = (flat: FlatDocument, runOut?: readonly ('min' | 'max')[]): [number, number] => {
  const sites = findSites(flat);
  const s = sites.find((x) => flat.boards[x.enter]!.name === 'Bottom' && flat.boards[x.receive]!.name === 'Front');
  if (!s) throw new Error('no bottom→front site');
  const choices: JointChoice[] = sites.map((x) => (x === s ? { site: x.id, joint: 'dado', depth: 0.1875, ...(runOut ? { runOut } : {}) } : { site: x.id, joint: 'butt' }));
  const out = applyJoints(flat, sites, choices);
  expect(out.skipped).toEqual([]);
  const f = out.doc.boards.find((b) => b.name === 'Front')!;
  expect(f.cuts).toHaveLength(1);
  const box = cutBox(f, f.cuts[0]!);
  return [box.min[0], box.max[0]];
};

const plainFlat = () => flatDocument(migrateDocument({ ...createDocument('Run-out'), boards: [front, bottom] }));

describe('the dado recipe cuts a run-out (fu 493)', () => {
  it('no runOut: the groove is the overlap, stopped 1/2" short of each end (as before)', () => {
    expect(grooveX(plainFlat())).toEqual([0.5, 12.5]);
  });
  it('runOut both ends: the groove runs the Front\'s whole length', () => {
    expect(grooveX(plainFlat(), ['min', 'max'])).toEqual([0, 13]);
  });
  it('runOut one end: only that end runs out', () => {
    expect(grooveX(plainFlat(), ['max'])).toEqual([0.5, 13]);
    expect(grooveX(plainFlat(), ['min'])).toEqual([0, 12.5]);
  });
  it('a turned receiver: the ends are WORLD ends of its length axis', () => {
    // The Front turned a half turn about Y would reverse its local axis; rotation 0/90 only here, so turn the whole pair 90°:
    // the Front runs along Z, the bottom enters it along X.
    const f = createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 90, length: 13, width: 4, thickness: 0.5, position: [0, 0, 0] });
    const b = createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: 16, width: 12, thickness: 0.25, position: [0.5, 0.5, 0.5] });
    const flat = flatDocument(migrateDocument({ ...createDocument('Turned'), boards: [f, b] }));
    const z = (runOut?: readonly ('min' | 'max')[]) => {
      const sites = findSites(flat);
      const s = sites.find((x) => flat.boards[x.enter]!.name === 'Bottom')!;
      const out = applyJoints(flat, sites, sites.map((x) => (x === s ? { site: x.id, joint: 'dado' as const, depth: 0.1875, ...(runOut ? { runOut } : {}) } : { site: x.id, joint: 'butt' as const })));
      const fr = out.doc.boards.find((q) => q.name === 'Front')!;
      const box = cutBox(fr, fr.cuts[0]!);
      return [box.min[2], box.max[2]];
    };
    expect(z()).toEqual([0.5, 12.5]);
    expect(z(['max'])).toEqual([0.5, 13]);
    expect(z(['min', 'max'])).toEqual([0, 13]);
  });
  it('a dovetailed Front: the through run-out is applied, not skipped (a groove straight through a dovetailed end is exempt)', () => {
    const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: 0.5, position: [0.5, 0, z] });
    const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [x, 0, 0] });
    const doc = { ...createDocument('Drawer'), boards: [fb('df', 'Front', 0), fb('db', 'Back', 16.5), side('dl', 'Left', 0), side('dr', 'Right', 12.5)] };
    const plan = dovetailPlan(doc, ['df', 'db', 'dl', 'dr'], { slope: 8, count: null, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    const cornered = applyDovetails(doc, plan).boards as Board[];
    const fr = cornered.find((b) => b.name === 'Front')!;
    expect(hasDovetails(fr)).toBe(true);
    expect([fr.position[0], fr.length]).toEqual([0, 13]);
    const flat = flatDocument(migrateDocument({ ...createDocument('Drawer'), boards: [...cornered, bottom] }));
    expect(grooveX(flat, ['min', 'max'])).toEqual([0, 13]);
  });
});
