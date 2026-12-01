// TEST-ONLY (never import it from a module). Loose tenons (fu 674, spec §6): a door frame standing on its stiles' ends, two
// upright stiles and two on-edge rails between them, end ↔ edge, each joint ONE pair of facing blind mortises written as the
// planner writes them (spec §7.2 at Auto: T = across / 3 → 1/4" (6 mm), W = min(2", usable) → 2" (50 mm), h = 1" (25 mm),
// depth h + c, the section centred on the rail's width and the stock's thickness). Shared by the recogniser's tests and the
// later tasks' (checks, cut list, weight, planner), so they cannot drift.
import type { Board, DominoSize, FlatDocument, Mortise, SloydDocument } from './types';
import { dominoDims } from './dominos';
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

/*
 * ---- The planner's fixtures (Task 5, spec §7, §14): plain parts with NO mortises, for `looseTenonPlan` to lay out. ----
 */

/** The door frame's four parts with every mortise removed: what Loose tenon the joints starts from. */
export function plainDoorFrame(units: Units = IMPERIAL): SloydDocument {
  const flat = doorFrame(units);
  return { ...createDocument('Door frame'), units: flat.units, boards: flat.boards.map((b) => { const { mortises: _m, ...rest } = b; return rest as Board; }) };
}

const T34 = 0.75;
/** An upright carcase side turned 90 (thickness along X, width along Z): the butt biscuits tests' carcase. */
const carcaseSide = (id: string, name: string, x: number, o: Partial<Board> = {}) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T34, posture: 'upright', rotation: 90, position: [x, T34, 0], ...o });
const carcaseFlat = (id: string, name: string, y: number, o: Partial<Board> = {}) =>
  createBoard({ id, name, length: 36, width: 11.25, thickness: T34, position: [0, y, 0], ...o });

/** A 3/4" carcase (Bottom, Left, Right, Top: 36" wide, 11 1/4" deep, 30" sides between the bottom and the top), the sides'
 *  ends on the bottom's and the top's broad faces (four end ↔ face joints); with `divider`, a 1/2" upright divider in the middle
 *  (its two ends on the bottom and the top). */
export function looseCarcase(o: { divider?: boolean; L?: Partial<Board>; T?: Partial<Board> } = {}): Board[] {
  const parts = [carcaseFlat('B', 'Bottom', 0), carcaseSide('L', 'Left', 0, o.L), carcaseSide('R', 'Right', 36 - T34), carcaseFlat('T', 'Top', 30 + T34, o.T)];
  return o.divider ? [...parts, carcaseSide('D', 'Divider', 18 - 0.25, { thickness: 0.5 })] : parts;
}

/** A 30" top glued up of three 30" × 6" × 3/4" boards edge to edge (two edge ↔ edge joints, each 30" long). */
export function gluedTop(): Board[] {
  const g = (id: string, z: number) => createBoard({ id, name: `Board ${id}`, length: 30, width: 6, thickness: T34, position: [0, 0, z] });
  return [g('1', 0), g('2', 6), g('3', 12)];
}

/**
 * A plumb table (fu 674's case, spec G4): four 1 3/4" square legs 28" tall at the corners of a 30" × 20" footprint, and four PLAIN
 * 3/4" × 4" aprons between them, their tops flush with the legs' tops, each end on a leg's inner face (end ↔ face). `centred`:
 * each apron centred on its legs' faces (1/2" in from the outside); else flush with the outside. Legs `FL`, `FR`, `BL`, `BR`
 * (front at z = 0), aprons `AF`, `AB` (along X), `AL`, `AR` (along Z). `leg` and `apron` (thickness) resize the parts.
 */
export function plumbTable(centred: boolean, o: { leg?: number; apron?: number } = {}): Board[] {
  const legW = o.leg ?? 1.75;
  const t = o.apron ?? T34;
  const [X, Z, H, A] = [30, 20, 28, 4];
  const inset = centred ? (legW - t) / 2 : 0;
  const leg = (id: string, name: string, x: number, z: number) =>
    createBoard({ id, name, length: H, width: legW, thickness: legW, posture: 'upright', position: [x, 0, z] });
  // On-edge: length → x, width → y, thickness → z. On-edge turned 90: thickness → x, width → y, length → z.
  const alongX = (id: string, name: string, z: number) =>
    createBoard({ id, name, length: X - 2 * legW, width: A, thickness: t, posture: 'on-edge', position: [legW, H - A, z] });
  const alongZ = (id: string, name: string, x: number) =>
    createBoard({ id, name, length: Z - 2 * legW, width: A, thickness: t, posture: 'on-edge', rotation: 90, position: [x, H - A, legW] });
  return [
    leg('FL', 'Front left leg', 0, 0), leg('FR', 'Front right leg', X - legW, 0), leg('BL', 'Back left leg', 0, Z - legW), leg('BR', 'Back right leg', X - legW, Z - legW),
    alongX('AF', 'Front apron', inset), alongX('AB', 'Back apron', Z - inset - t), alongZ('AL', 'Left apron', inset), alongZ('AR', 'Right apron', X - inset - t),
  ];
}

/*
 * ---- Dominos (fu 899, Dominos spec §5, §7): the door frame cut for Dominos, as the planner writes them. ----
 */

/** The door frame with every mortise a Domino's (the table's section, the half-length plus the clearance deep), centred as before
 *  (station and inset are the mouth's centre, so the pairs still coincide). `marked`: the mortise ids carrying `domino: size`
 *  (default every one); the rest keep the Domino's numbers with no mark. Flat, four pairs, all pine. */
export function dominoDoorFrame(size: DominoSize = '5x30', marked?: readonly string[]): FlatDocument {
  const flat = doorFrame();
  const d = dominoDims(size);
  const c = 1 / 16;   // mortiseClearance(IMPERIAL)
  return {
    ...flat,
    boards: flat.boards.map((b) => ({
      ...b,
      mortises: b.mortises!.map((m) => {
        const out: Mortise = { ...m, long: d.width, short: d.thickness, depth: d.length / 2 + c };
        return marked === undefined || marked.includes(m.id) ? { ...out, domino: size } : out;
      }),
    })),
  };
}

/*
 * ---- Doubled loose tenons (fu 902): a thick apron into a 3" leg. ----
 */

/** `plumbTable(true, { leg: 3, apron: t })`'s front left leg and front apron, `[FL, AF]`: a 4"-wide apron `t` thick centred on the
 *  leg's inner face, its min end butted to it (one end ↔ face joint, contact `t` × 4", across `t`). `withLeft` adds the left apron
 *  `AL` into the leg's adjacent face at the same height (the corner). Lengths in inches; metric callers pass `mm(…)`. */
export function thickRail(o: { t: number; withLeft?: boolean }): Board[] {
  const parts = plumbTable(true, { leg: 3, apron: o.t });
  return parts.filter((b) => b.id === 'FL' || b.id === 'AF' || (o.withLeft === true && b.id === 'AL'));
}
