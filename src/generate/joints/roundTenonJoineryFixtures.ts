import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { FlatDocument, RoundTenon, SloydDocument } from '../../document/types';
import { stretcherPlan } from '../../document/stretchers';
import { applyJoints } from './recipes';
import { findSites, rangesOf } from './sites';

/*
 * Fixtures for fu 460 (joinery tolerates round tenons), from the measurement in its spec. Test-only: never import from
 * production code.
 */

const tenon = (id: string, end: 'min' | 'max', length: number, diameter: number): RoundTenon => ({ id, end, diameter, length });

/** A PEG RAIL: an on-edge rail P (10 long) with an unseated 2" round tenon at its max end; Q butts P's face inside the
 *  tenon's zone (x 8.5–9.25), R butts it clear of the zone (x 2–2.75). */
export function pegRail(): SloydDocument {
  const P = createBoard({ name: 'P', length: 10, width: 3, thickness: 1, posture: 'on-edge', rotation: 0, position: [0, 0, 0] });
  const Q = createBoard({ name: 'Q', length: 6, width: 3, thickness: 0.75, posture: 'on-edge', rotation: 90, position: [8.5, 0, 1] });
  const R = createBoard({ name: 'R', length: 6, width: 3, thickness: 0.75, posture: 'on-edge', rotation: 90, position: [2, 0, 1] });
  return migrateDocument({ ...createDocument('Peg rail'), boards: [{ ...P, tenons: [tenon('pt', 'max', 2, 0.75)] }, Q, R] });
}

/** Two flat shelves, each with an unseated 1-1/2" round tenon at its max end, each butting a case side with its MIN end
 *  (S into T, S2 into U): a mortise and tenon or a dado there would GROW the tenoned shelf. */
export function enteringShelves(): SloydDocument {
  const T = createBoard({ name: 'T', length: 12, width: 6, thickness: 0.75, posture: 'on-edge', rotation: 90, position: [-0.75, 0, 0] });
  const S = createBoard({ name: 'S', length: 10, width: 4, thickness: 0.75, posture: 'flat', position: [0, 2, 1] });
  const U = createBoard({ name: 'U', length: 12, width: 6, thickness: 0.75, posture: 'on-edge', rotation: 90, position: [30, 0, 0] });
  const S2 = createBoard({ name: 'S2', length: 10, width: 4, thickness: 0.75, posture: 'flat', position: [20, 2, 1] });
  return migrateDocument({ ...createDocument('Shelves'), boards: [T, { ...S, tenons: [tenon('st', 'max', 1.5, 0.5)] }, U, { ...S2, tenons: [tenon('s2t', 'max', 1.5, 0.5)] }] });
}

/** Two plumb posts 20" apart with Add stretcher's rung (5/8" tenons seated in bored sockets, height 8), a rail between the
 *  posts' tops and a slat standing on the rung; with `plinth`, a plinth under both posts so the posts themselves ENTER. */
export function stretcheredPosts(plinth = false): SloydDocument {
  const post = (id: string, x: number) => createBoard({ id, name: `Post ${id}`, length: 30, width: 1.5, thickness: 1.5, posture: 'upright', position: [x, 0, 0] });
  const doc = migrateDocument({ ...createDocument('Posts'), boards: [post('a', 0), post('b', 20)] });
  const sp = stretcherPlan(doc, ['a', 'b'], { height: 8, size: 1, diameter: 5 / 8 });
  if (typeof sp === 'string') throw new Error(sp);
  const boards = doc.boards.map((b) => { const e = sp.legs.find((l) => l.id === b.id); return e ? { ...b, holes: e.holes } : b; });
  const top = sp.rung.position[1] + sp.rung.thickness;
  const rail = createBoard({ name: 'Rail', length: 18.5, width: 3.5, thickness: 0.75, posture: 'on-edge', rotation: 0, position: [1.5, 26.5, 0.375] });
  const slat = createBoard({ name: 'Slat', length: 26.5 - top, width: 3, thickness: 0.5, posture: 'upright', position: [9, top, 0.25] });
  const extra = plinth ? [createBoard({ name: 'Plinth', length: 24, width: 4, thickness: 1, posture: 'flat', position: [-2, -1, -1.25] })] : [];
  return migrateDocument({ ...doc, boards: [...boards, sp.rung, rail, slat, ...extra] });
}

/** Two plumb posts turned 90° (1-1/2" along X, 3" along Z) with Add stretcher's rung, and a BATTEN lapped across Post a's
 *  OUTER (-X) face: a crossing site whose half-lap would move Post a, the rung's socket holder, AWAY from the rung. */
export function postWithOuterBatten(): SloydDocument {
  const post = (id: string, x: number) => createBoard({ id, name: `Post ${id}`, length: 30, width: 3, thickness: 1.5, posture: 'upright', rotation: 90, position: [x, 0, 0] });
  const doc = migrateDocument({ ...createDocument('Batten'), boards: [post('a', 0), post('b', 20)] });
  const sp = stretcherPlan(doc, ['a', 'b'], { height: 8, size: 1, diameter: 5 / 8 });
  if (typeof sp === 'string') throw new Error(sp);
  const boards = doc.boards.map((b) => { const e = sp.legs.find((l) => l.id === b.id); return e ? { ...b, holes: e.holes } : b; });
  const batten = createBoard({ name: 'Batten', length: 12, width: 3, thickness: 1.5, posture: 'on-edge', rotation: 90, position: [-1.5, 15, -4] });
  return migrateDocument({ ...doc, boards: [...boards, sp.rung, batten] });
}

/** `stretcheredPosts()` JOINED: the rail mortise-and-tenoned into both posts (shortest tenon), every other site butt. */
export function joinedStretcheredPosts(): FlatDocument {
  const flat = flatDocument(stretcheredPosts());
  const sites = findSites(flat);
  return applyJoints(flat, sites, sites.map((s) => (flat.boards[s.enter]!.name === 'Rail'
    ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: rangesOf(s, flat).tenonLength[0] }
    : { site: s.id, joint: 'butt' as const }))).doc;
}
