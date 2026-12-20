import type { Board, CutFrom, Dimension, HoleRow, SloydDocument } from './types';
import type { Units } from '../units/length';
import { fingerCorners, fingerSetAt, type FingerCorner, type FingerSet } from './boxJoints';
import { writeCorners } from './cornerPlan';
import { holeFaults } from './holeFaults';
import { dowelMouth } from './dowelJoints';
import { boreAlongAxis } from './legSockets';
import { snapStep } from './geometry';
import { displayNames, worldParts } from './tree';
import {
  BOX_PIN_NO_CORNER, BOX_PIN_POSITIVE, boxPinFaulted, boxPinLink, boxPinTooThick, boxPinUneven, boxPinnedLine,
} from './boxPinText';
import { EPS } from './tolerance';

/**
 * Pinned box joints (fu 490, pinned box joints spec): THE one home of a box pin. A pin is TWO ordinary hole rows, one per part
 * (spec D1: nothing new is stored, no schema), recognised by shape: `boxPinSet` (part-local, D2) says a row is a box-pin bore at
 * one of its part's finger sets; `holeFaults` judges such a bore's off-flat with that set's own notches filled (D3,
 * `boxPinStock`); `boxPinnedCorners` (D4) pairs the two bores at a paired corner (`fingerCorners`); `pegs.ts` makes one peg
 * per pinned corner (D5); `boxPinPlan` writes them (D7). Inv 61's prohibitions hold: no misfit is decided here, no check kind.
 * Words are `boxPinText.ts`'; this file imports no `units` value (the `→ units` edge rule).
 */

/** The dimension a set's pin runs along: the part's face dimension that is not the set's `dim` (never the thickness). */
const pinFace = (dim: Dimension): Dimension => (dim === 'length' ? 'width' : 'length');

/** A row that is nothing but a plain bore: none of the optional keys a head, tilt, point, taper, plug, opening or pin adds. */
const PLAIN_KEYS = new Set(['id', 'face', 'from', 'diameter', 'depth', 'along', 'alongFrom', 'station', 'count', 'pitch', 'acrossFrom', 'inset']);
const plainRow = (r: HoleRow): boolean => Object.keys(r).every((k) => PLAIN_KEYS.has(k));

/** A row's single hole centre, part-local, on its two in-face dimensions (its `along` and the third one). */
function centreOn(b: Pick<Board, Dimension>, r: HoleRow, d: Dimension): number {
  if (r.along === d) return r.alongFrom === 'min' ? r.station : b[d] - r.station;
  return r.acrossFrom === 'min' ? r.inset : b[d] - r.inset;
}

/**
 * Spec D2: the finger set `row` is a BOX-PIN BORE at, or null. A single plain THROUGH row (`plainRow`, `count` 1) on the set's
 * J face (`pinFace`), at a set with no `span` (D6), whose disc lies inside the set's zone on its `dim` and inside the
 * thickness, each by the radius (to 1e-9). Part-local: no partner is read (an orphaned set is `boxJointOrphans`').
 */
export function boxPinSet(board: Board, row: HoleRow): FingerSet | null {
  if (row.count !== 1 || row.depth !== 'through' || !plainRow(row) || !(row.diameter > 0)) return null;
  const dim: Dimension = pinFace(row.face);
  if (row.face === 'thickness' || row.along === row.face) return null;
  const end: CutFrom[] = ['min', 'max'];
  const r = row.diameter / 2;
  for (const e of end) {
    const set = fingerSetAt(board, dim, e);
    if (!set || set.span) continue;
    const x = centreOn(board, row, dim);
    const [lo, hi] = e === 'min' ? [0, set.depth] : [board[dim] - set.depth, board[dim]];
    const z = centreOn(board, row, 'thickness');
    if (x - r >= lo - EPS && x + r <= hi + EPS && z - r >= -EPS && z + r <= board.thickness + EPS) return set;
  }
  return null;
}

/** Spec D3a: whether `row` is a box-pin bore at `b`'s set at (`dim`, `end`): part of THAT set's joint, so never an overlap of its
 *  zone (`zoneHits`: the kept-overlap notes and the planner's kept set; the store's `holesZoneRefusal`). */
export function pinOfZone(b: Board, row: HoleRow, dim: Dimension, end: CutFrom): boolean {
  const s = boxPinSet(b, row);
  return s !== null && s.dim === dim && s.end === end;
}

/** Spec D3: the board `holeFaults` judges a box-pin bore's off-flat against: `board` with the set's OWN notches gone (the
 *  partner's fingers fill them in the glued joint), or null when `row` is no box-pin bore. */
export function boxPinStock(board: Board, row: HoleRow): Board | null {
  const set = boxPinSet(board, row);
  if (!set) return null;
  const own = new Set(set.cutIds);
  return { ...board, cuts: board.cuts.filter((c) => !own.has(c.id)) };
}

/** One part's bore of a pinned corner: its world part index, the row's id. */
interface BoxPinBore { part: number; row: string }
/** A PINNED corner (spec D4): the corner, its two bores (in `ends` order), the pin's diameter and its run (the corner's J). */
interface BoxPinnedCorner { corner: FingerCorner; bores: [BoxPinBore, BoxPinBore]; diameter: number; run: number }

const sameSet = (a: FingerSet, dim: Dimension, end: CutFrom) => a.dim === dim && a.end === end;

/** The box-pin bores of `b` at its set at (`dim`, `end`), in row order. */
const boresAt = (b: Board, dim: Dimension, end: CutFrom): HoleRow[] =>
  b.holes.filter((r) => { const s = boxPinSet(b, r); return s !== null && sameSet(s, dim, end); });

/**
 * Spec D4: every PINNED corner among world parts `boards`: per `fingerCorners` corner, the first pair (row order) of a box-pin
 * bore on each end's part at that end's set, of one diameter (1e-9) and coaxial (`boreAlongAxis`, the one coaxial test, from the
 * first's world mouth along its bit). One side only, or two bores off each other's axis, is no pin. Empty fast when no part has a
 * through row.
 */
export function boxPinnedCorners(boards: readonly Board[]): BoxPinnedCorner[] {
  if (!boards.some((b) => b.cuts.length > 0 && b.holes.some((r) => r.depth === 'through'))) return [];
  const out: BoxPinnedCorner[] = [];
  for (const corner of fingerCorners(boards)) {
    const [ea, eb] = corner.ends;
    const a = boards[ea.part]!, b = boards[eb.part]!;
    if (ea.set.span || eb.set.span) continue;
    const ra = boresAt(a, ea.dim, ea.end), rb = boresAt(b, eb.dim, eb.end);
    let hit: [HoleRow, HoleRow] | null = null;
    for (const x of ra) {
      const m = dowelMouth(a, x);
      const y = rb.find((r) => Math.abs(r.diameter - x.diameter) <= EPS && boreAlongAxis(b, r, { p: m.m, u: m.u }));
      if (y) { hit = [x, y]; break; }
    }
    if (!hit) continue;
    out.push({
      corner, bores: [{ part: ea.part, row: hit[0].id }, { part: eb.part, row: hit[1].id }], diameter: hit[0].diameter,
      run: a[pinFace(ea.dim)],
    });
  }
  return out;
}

/** Spec D7: the default pin, a third of the thinner part rounded DOWN to the drag grid (1/16", 1 mm), never under 1/8" (3 mm). */
export function defaultPinDiameter(thinner: number, units: Units): number {
  // Counted in whole grid steps per inch, so a metric pin is exactly `k / 25.4` (as `defaultFingerWidth`).
  const perInch = units.display === 'metric-mm' ? 25.4 : 1 / snapStep(units);
  const least = units.display === 'metric-mm' ? 3 : perInch / 8;
  return Math.max(Math.floor((thinner / 3) * perInch + 1e-6), least) / perInch;
}

/** Spec D7, refusal 4: the largest pin, half the thinner part rounded DOWN to the drag grid in whole steps (as
 *  `defaultPinDiameter`), so the size the refusal prints is exactly the largest the planner takes. */
export function maxPinDiameter(thinner: number, units: Units): number {
  const perInch = units.display === 'metric-mm' ? 25.4 : 1 / snapStep(units);
  return Math.floor((thinner / 2) * perInch + 1e-6) / perInch;
}

/** A written plan: each planned world part's full after-state (as box joints'), the success notes. */
interface BoxPinPlan { parts: Map<string, Board>; notes: string[] }

/** The pin row for the set at (`dim`, `end`) of `b` (spec D7): through along J from its min face, at the zone's centre on
 *  `dim` and the thickness's centre. */
function pinRow(b: Board, set: FingerSet, id: string, d: number): HoleRow {
  const x = set.end === 'min' ? set.depth / 2 : b[set.dim] - set.depth / 2;
  return {
    id, face: pinFace(set.dim), from: 'min', diameter: d, depth: 'through', along: set.dim, alongFrom: 'min', station: x,
    count: 1, pitch: 0, acrossFrom: 'min', inset: b.thickness / 2,
  };
}

/** A row id free on `b`: `pin-<dim>-<end>`, deterministic so linked users agree, suffixed when taken. */
function freeId(b: Board, dim: Dimension, end: CutFrom): string {
  const base = `pin-${dim}-${end}`;
  const taken = new Set(b.holes.map((r) => r.id));
  if (!taken.has(base)) return base;
  for (let k = 2; ; k += 1) if (!taken.has(`${base}-${k}`)) return `${base}-${k}`;
}

/**
 * Pin the corners (spec D7): among world parts `ids`, every `fingerCorners` corner with BOTH parts selected takes a pin of
 * diameter `d`; a box-pin bore already at a set is REPLACED (its id kept). Refused (the sentence), before any mutation, in the
 * spec's order: no corner; a bad diameter; an uneven corner; a pin over half the thinner part; a written bore that faults; a
 * corner the write-back would leave unpinned (a link split).
 */
export function boxPinPlan(doc: SloydDocument, ids: readonly string[], d: number): BoxPinPlan | string {
  const world = worldParts(doc);
  const chosen = new Set(ids);
  const corners = fingerCorners(world).filter((c) => c.ends.every((e) => chosen.has(world[e.part]!.id)));
  if (corners.length === 0) return BOX_PIN_NO_CORNER;
  if (!(Number.isFinite(d) && d > 0)) return BOX_PIN_POSITIVE;
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  for (const c of corners) {
    const [a, b] = c.ends.map((e) => world[e.part]!);
    if (c.ends.some((e) => e.set.span)) return boxPinUneven(nameOf(a!), nameOf(b!));
    const max = maxPinDiameter(Math.min(a!.thickness, b!.thickness), doc.units);
    if (d > max + EPS) return boxPinTooThick(nameOf(a!), nameOf(b!), d, max, doc.units);
  }
  const parts = new Map<string, Board>();
  const written: [string, string][] = [];
  for (const c of corners) {
    for (const e of c.ends) {
      const w = world[e.part]!;
      const clone = parts.get(w.id) ?? structuredClone(w);
      parts.set(w.id, clone);
      const old = boresAt(clone, e.dim, e.end)[0];
      const row = pinRow(clone, e.set, old?.id ?? freeId(clone, e.dim, e.end), d);
      clone.holes = old ? clone.holes.map((r) => (r.id === old.id ? row : r)) : [...clone.holes, row];
      written.push([w.id, row.id]);
    }
  }
  for (const [id, rowId] of written) {
    const b = parts.get(id)!;
    if (holeFaults(b, b.holes.find((r) => r.id === rowId)!).length > 0) return boxPinFaulted(nameOf(b));
  }
  // The post-condition (as box joints' link check): every planned corner reads pinned on the written document.
  const after = worldParts(writeCorners(doc, parts));
  const pinned = boxPinnedCorners(after);
  const key = (x: string, y: string) => [x, y].sort().join('|');
  const have = new Set(pinned.map((p) => key(after[p.corner.ends[0].part]!.id, after[p.corner.ends[1].part]!.id)));
  for (const c of corners) {
    const [a, b] = c.ends.map((e) => world[e.part]!);
    if (!have.has(key(a!.id, b!.id))) return boxPinLink(nameOf(a!), nameOf(b!));
  }
  return { parts, notes: corners.map((c) => boxPinnedLine(nameOf(world[c.ends[0].part]!), nameOf(world[c.ends[1].part]!), d, doc.units)) };
}

/** Write a plan through the box joints' write-back (`writeCorners`: `writeBackParts` with `keepWorld`). */
export const applyBoxPins = (doc: SloydDocument, plan: BoxPinPlan): SloydDocument => writeCorners(doc, plan.parts);
