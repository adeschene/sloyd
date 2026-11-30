// TEST-ONLY (never import it from a module). Loose tenons (fu 674, spec §6): a door frame standing on its stiles' ends, two
// upright stiles and two on-edge rails between them, end ↔ edge, each joint ONE pair of facing blind mortises written as the
// planner writes them (spec §7.2 at Auto: T = across / 3 → 1/4" (6 mm), W = min(2", usable) → 2" (50 mm), h = 1" (25 mm),
// depth h + c, the section centred on the rail's width and the stock's thickness). Shared by the recogniser's tests and the
// later tasks' (checks, cut list, weight, planner), so they cannot drift.
import type { Board, FlatDocument, Mortise } from './types';
import { IMPERIAL, type Units } from '../units/length';
import { createBoard, createDocument } from './document';
import { mm } from './holes';

interface FrameSizes {
  /** Stile length, stock width (stiles and rails), stock thickness, the frame's overall width. */
  L: number; S: number; T: number; F: number;
  /** The rails' world min y (bottom, top). */
  ys: [number, number];
  /** The mortise section and depth. */
  long: number; short: number; depth: number;
}

const IMPERIAL_FRAME: FrameSizes = { L: 30, S: 2.5, T: 0.75, F: 18, ys: [3, 24.5], long: 2, short: 0.25, depth: 1 + 1 / 16 };
const METRIC_FRAME: FrameSizes = {
  L: mm(750), S: mm(63), T: mm(19), F: mm(450), ys: [mm(75), mm(612)], long: mm(50), short: mm(6), depth: mm(25 + 2),
};

/** A blind, step-free mortise with the fields Add mortise writes, in `Mortise`'s declared order. */
const mortise = (id: string, face: Mortise['face'], from: Mortise['from'], along: Mortise['along'], station: number, inset: number, z: FrameSizes): Mortise =>
  ({ id, face, from, along, alongFrom: 'min', station, acrossFrom: 'min', inset, long: z.long, short: z.short, depth: z.depth });

/** A rail's end mortise (face `length`, the section's long edge along the rail's width, centred). */
const railMortise = (id: string, end: 'min' | 'max', z: FrameSizes) => mortise(id, 'length', end, 'width', z.S / 2, z.T / 2, z);
/** A stile's edge mortise (face `width`, long along the stile's length, centred on the rail at world min y `y`). */
const stileMortise = (id: string, edge: 'min' | 'max', y: number, z: FrameSizes) => mortise(id, 'width', edge, 'length', y + z.S / 2, z.T / 2, z);

function frameParts(z: FrameSizes): { stileL: Board; stileR: Board; railB: Board; railT: Board } {
  const stile = (id: string, name: string, x: number, ms: Mortise[]) =>
    createBoard({ id, name, posture: 'upright', length: z.L, width: z.S, thickness: z.T, position: [x, 0, 0], mortises: ms });
  const rail = (id: string, name: string, y: number, ms: Mortise[]) =>
    createBoard({ id, name, posture: 'on-edge', length: z.F - 2 * z.S, width: z.S, thickness: z.T, position: [z.S, y, 0], mortises: ms });
  const [yb, yt] = z.ys;
  return {
    // Upright: length → world y, width → x, thickness → z. The left stile's max-width edge faces the rails (x = S).
    stileL: stile('stile-l', 'Left stile', 0, [stileMortise('sl-b', 'max', yb, z), stileMortise('sl-t', 'max', yt, z)]),
    stileR: stile('stile-r', 'Right stile', z.F - z.S, [stileMortise('sr-b', 'min', yb, z), stileMortise('sr-t', 'min', yt, z)]),
    // On-edge: length → x, width → y, thickness → z (reversed). The min end meets the left stile.
    railB: rail('rail-b', 'Bottom rail', yb, [railMortise('rb-0', 'min', z), railMortise('rb-1', 'max', z)]),
    railT: rail('rail-t', 'Top rail', yt, [railMortise('rt-0', 'min', z), railMortise('rt-1', 'max', z)]),
  };
}

const METRIC: Units = { display: 'metric-mm', precision: 16 };

/** The door frame (flat: no instances, no shapes): `[Left stile, Right stile, Bottom rail, Top rail]`, all pine, four loose
 *  pairs — (0, 2) sl-b ↔ rb-0, (0, 3) sl-t ↔ rt-0, (1, 2) sr-b ↔ rb-1, (1, 3) sr-t ↔ rt-1. Imperial: 30" × 2 1/2" × 3/4" stiles,
 *  18" wide, 1/4" × 2" × 1 1/16" mortises. Metric (`units` metric-mm): 750 × 63 × 19 mm, 450 wide, 6 × 50 × 27 mm. */
export function doorFrame(units: Units = IMPERIAL): FlatDocument {
  const metric = units.display === 'metric-mm';
  const p = frameParts(metric ? METRIC_FRAME : IMPERIAL_FRAME);
  return { ...createDocument('Door frame'), units: metric ? METRIC : units, boards: [p.stileL, p.stileR, p.railB, p.railT] };
}

/** One rail (oak) and the left stile (pine), ONE pair: `[Bottom rail, Left stile]`, rb-0 ↔ sl-b. The rail comes first, so it
 *  is the joint's part A (the tenon's material). */
export function rawPair(): FlatDocument {
  const p = frameParts(IMPERIAL_FRAME);
  const rail = { ...p.railB, material: 'oak', mortises: [p.railB.mortises![0]!] };
  const stile = { ...p.stileL, mortises: [p.stileL.mortises![0]!] };
  return { ...createDocument('Raw pair'), boards: [rail, stile] };
}

/** `flat` with board `i`'s mortise `id` patched (a key present as `undefined` removes it). */
export function withMortisePatch(flat: FlatDocument, i: number, id: string, patch: Partial<Mortise>): FlatDocument {
  return {
    ...flat,
    boards: flat.boards.map((b, k) => (k !== i ? b : {
      ...b,
      mortises: b.mortises!.map((m) => {
        if (m.id !== id) return m;
        const out = { ...m, ...patch } as Record<string, unknown>;
        for (const key of Object.keys(patch)) if (out[key] === undefined) delete out[key];
        return out as unknown as Mortise;
      }),
    })),
  };
}

/** `flat` with board `i` patched. */
export function withBoardPatch(flat: FlatDocument, i: number, patch: Partial<Board>): FlatDocument {
  return { ...flat, boards: flat.boards.map((b, k) => (k === i ? { ...b, ...patch } : b)) };
}
