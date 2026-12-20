import { clippedRegion, CUT_GEOMETRY_KEYS } from '../../document/document';
import type { AngleCut, Board, CurveCut, Cut, FlatDocument, HoleRow, ProfileCut } from '../../document/document';
import { HOLE_KEYS } from '../../document/holes';
import { CURVE_KEYS } from '../../document/curves';
import { PROFILE_KEYS } from '../../document/profiles';
import { TOUCH } from '../../document/designCheck';
import { sameBands } from '../../document/bandModel';
import { angleCutValues } from '../../document/angleCuts';
import { axisDimensions, axisFrame, endFacing, spanToWorldOffset } from '../../document/geometry';
import { findSites, jointKey, THIN_PANEL } from './sites';
import type { Site } from './sites';
import { applyJoints } from './recipes';
import { rebaseAngleCuts, rebaseCurves, rebaseProfiles } from '../../document/resizeEnd';
import { rebaseHoles, rebaseMortises } from '../../document/holeRebase';
import { rebaseBiscuitSlots, withBiscuitSlots } from '../../document/biscuitSlots';
import type { JointChoice, RunOutEnd } from './recipes';
import { boxOf } from './pocket';
import type { V3, WorldBox } from './pocket';
import { EPS } from '../../document/tolerance';

export interface RecordedJoint {
  /** Flat display name of the entering part. */
  enter: string;
  /** Flat display name of the receiving part. */
  receive: string;
  /** The meeting, so two sites between one pair stay apart. */
  axis: 0 | 1 | 2; side: -1 | 1;
  choice: Omit<JointChoice, 'site'>;
}

/** A cut no joint accounts for: indices into `flat.boards[part].cuts`. */
export interface Unexplained { part: number; cut: number }

type Unjoined = { plain: Board[]; joints: RecordedJoint[] } | { refused: string };

const near = (a: number, b: number) => Math.abs(a - b) <= EPS;

export const cutBox = (b: Board, c: Cut): WorldBox => {
  const r = clippedRegion(b, c);
  const f = axisFrame(b);
  const min = [0, 0, 0] as V3; const max = [0, 0, 0] as V3;
  for (let i = 0; i < 3; i++) { const [lo, hi] = spanToWorldOffset(b, i, r[f[i].dim]); min[i] = b.position[i] + lo; max[i] = b.position[i] + hi; }
  return { min, max };
};
const inter = (a: WorldBox, b: WorldBox): WorldBox => ({
  min: [0, 1, 2].map((i) => Math.max(a.min[i], b.min[i])) as V3,
  max: [0, 1, 2].map((i) => Math.min(a.max[i], b.max[i])) as V3,
});
const solid = (b: WorldBox, tol = EPS) => [0, 1, 2].every((i) => b.max[i] - b.min[i] > tol);
const inside = (a: WorldBox, b: WorldBox) => [0, 1, 2].every((i) => a.min[i] >= b.min[i] - EPS && a.max[i] <= b.max[i] + EPS);
const sameSpan = (a: WorldBox, b: WorldBox, i: number) => near(a.min[i], b.min[i]) && near(a.max[i], b.max[i]);

/**
 * Reading a joined design back into plain boxes plus joint records
 * (refine-joined spec §3). It lives beside the recipes it inverts, not in
 * `document/`, because the gate needs `applyJoints` (the document layer imports
 * nothing from `generate`). Pure; reads ONLY the joined document. `plain` is in
 * the same order as `flat.boards`, with the same ids and names, and uncut
 * (generated designs arrive uncut; a cut part in the input is out of scope).
 *
 * Mortise-tenon, dado, stopped dado (grow-only, applied last forward, so undone
 * first): the overlap with the receiver gives the pocket; the entering part is
 * shortened back to the receiver's face; its waste cuts give the tenon length,
 * or the stop end and inset; both parts' joint cuts are removed.
 *
 * Rabbet: the panel moves back out by its thickness and is untrimmed to each
 * receiver's outer face; parts it trimmed (fu 201) regain their length; its
 * outer-face rider chain (fu 183) moves back with it.
 *
 * Half-lap: the stack's layers are rebuilt from the notches, in any listing
 * order (each notched-low part sits one thickness above every part it laps).
 *
 * Lowering is not undone: re-joining lowers again. The plain design is
 * re-floored only to match the joined design's floor, so the plain design the
 * model sees stands where the joined one does.
 *
 * Ambiguities (spec §3.1, stated, not fixed): two originals can join to the
 * identical document, and this picks one — a back flush with the sides' outer
 * faces vs inset up to its rabbet is assumed flush; a shelf butting the back vs
 * short of it by up to the back's trim is assumed butting; a gap ≤ `TOUCH`
 * between two joined parts is assumed closed. They matter only when a refine
 * then changes those parts; untouched parts re-join exactly (`gateUnjoin`
 * guarantees it). A panel's rabbet at its END is a dado at the receiver's edge
 * (spec §3.1, amended in code review R6): `readJoints` takes the grow reading
 * first and reads it again as a rabbet only when the panel's own rabbet unit
 * moves it out on that same face; `gateUnjoin` then offers each such panel face
 * to the rabbet pass and keeps it where the gate proves it (R6b: "assumed
 * flush"). A dado's groove that reaches the receiver's end is read as running out there (fu 493: a groove cut long on
 * purpose and one a later resize carried, as a corner planner's, are the same document), only when no strict reading
 * proves. A receiver a panel trimmed before a grow
 * joint was cut (fu 201) is read through `trimmedBack`.
 *
 * `readJoints` is this body: it returns the cuts no joint explains (`unexplained`)
 * instead of refusing. `unjoin` refuses on any; its reason is internal (it names
 * the cut), and callers go through `gateUnjoin`, which replaces it with `GATE_REFUSAL`.
 */
export function readJoints(flat: FlatDocument):
  { plain: Board[]; joints: RecordedJoint[]; unexplained: Unexplained[] } | { refused: string } {
  const r = readWith(flat, new Set());
  return 'refused' in r ? r : { plain: r.plain, joints: r.joints, unexplained: r.unexplained };
}

/**
 * `readJoints` with the grow pass told to leave the pairs in `prefer` (`e->r`) to the rabbet pass. A panel the rabbet pass
 * moves out on one face cannot also have GROWN into a pocket flush with that same face: moved out, it no longer meets that
 * receiver, so the mixture never re-joins (code review R6, G1). Such a grow reading is read again as a member of the panel's
 * rabbet unit. Each round excludes at least one more pair, so it ends.
 */
function readWith(flat: FlatDocument, prefer: ReadonlySet<string>, runOut = false): Read | { refused: string } {
  const exclude = new Set(prefer);
  for (;;) {
    const r = readOnce(flat, exclude, runOut);
    if ('refused' in r) return r;
    const clash = r.grown.filter((g) => g.flush && r.units.some((u) => u.e === g.e && u.k === g.flush!.k && u.side === g.flush!.side));
    if (clash.length === 0) return r;
    for (const g of clash) exclude.add(`${g.e}->${g.r}`);
  }
}

type Grown = { e: number; r: number; flush: { k: number; side: -1 | 1 } | null };
type Read = { plain: Board[]; joints: RecordedJoint[]; unexplained: Unexplained[]; grown: Grown[]; units: { e: number; k: number; side: -1 | 1 }[] };

/**
 * A dado's groove that runs out (fu 493): `P` is EXACTLY the overlap `O` on every axis but `a` (the receiver's length axis), as
 * the dado recipe cuts it, and on `a` each end either meets `O`'s or runs past it to the receiver's own face (`R`). Returns the
 * ends that run out, or null when `P` is not such a groove (or none of its ends runs out). Exact, not inside: a groove that
 * merely passes through an overlap (a side's dovetailed end meeting the front) is not that overlap's pocket.
 */
const runOutEnds = (P: WorldBox, O: WorldBox, R: WorldBox, a: number): RunOutEnd[] | null => {
  if (![0, 1, 2].every((i) => i === a || sameSpan(P, O, i))) return null;
  const lo = near(P.min[a], O.min[a]) ? null : near(P.min[a], R.min[a]) && P.min[a] < O.min[a] ? 'min' : undefined;
  const hi = near(P.max[a], O.max[a]) ? null : near(P.max[a], R.max[a]) && P.max[a] > O.max[a] ? 'max' : undefined;
  if (lo === undefined || hi === undefined) return null;
  const ends = [lo, hi].filter((x): x is RunOutEnd => x !== null);
  return ends.length > 0 ? ends : null;
};

/** A stopped dado's notch `w` on E (k E's length axis): its stop axis and end, as the stopped-dado reading below decides
 *  them; null when the strip spans E on every axis but k. */
const stopOf = (w: WorldBox, E: WorldBox, k: number): { axis: number; end: RunOutEnd } | null => {
  const p = [0, 1, 2].find((i) => i !== k && !sameSpan(w, E, i));
  return p === undefined ? null : { axis: p, end: near(w.min[p], E.min[p]) ? 'min' : 'max' };
};
/** The overlap `O` less the notch's strip on the stop axis: the groove a stopped dado cuts. */
const withoutStrip = (O: WorldBox, w: WorldBox, stop: { axis: number; end: RunOutEnd }): WorldBox => {
  const p = stop.axis;
  const min = [...O.min] as V3; const max = [...O.max] as V3;
  if (stop.end === 'min') min[p] = w.max[p]; else max[p] = w.min[p];
  return { min, max };
};

/** One reading. `runOut` (fu 493, `gateUnjoin`'s fallback only): a grow candidate with no strict pocket and no waste cut may
 *  take ONE groove that runs out past the overlap along the receiver's length axis to its own face, read as a `dado` with
 *  those ends recorded; the dado recipe re-cuts it so. A candidate with ONE waste notch (a stopped dado, fu 986) may too: its
 *  groove is the overlap less the notch's strip, and only the ends that are not its stop may run out. */
function readOnce(flat: FlatDocument, exclude: ReadonlySet<string>, runOut = false): Read | { refused: string } {
  // Per board, as in applyJoints: a whole-array clone keeps aliasing, and flat twins of one
  // definition share one `cuts` array (positions are computed per placement).
  const boards: Board[] = flat.boards.map((b) => structuredClone(b));
  // Every cut, as a world box, computed ONCE from the joined document; afterwards part-local cuts are never read.
  const cuts = boards.map((b) => b.cuts.map((c) => ({ box: cutBox(b, c), used: false })));
  const joints: RecordedJoint[] = [];
  const box = (i: number) => boxOf(boards[i]);
  const resizeAt = (i: number, k: number, side: -1 | 1, amount: number) => {
    const d = axisDimensions(boards[i])[k];
    boards[i][d] = boards[i][d] + amount;
    if (side === -1) boards[i].position[k] -= amount;
    // The exact inverse of `resize`'s angle-cut re-anchoring (AI-angles spec §4): numbers measured from the moving end
    // shift back by the same amount, so the plain part carries the cut as it was before joinery.
    rebaseAngleCuts(boards[i], d, endFacing(boards[i], k, side), amount);
    // The same for hole rows (joinery-holes spec §4.5): the exact inverse of `resize`'s re-anchoring.
    rebaseHoles(boards[i], d, endFacing(boards[i], k, side), amount);
    // And mortises (fu 721) and face biscuit slots (fu 857), as `resizeEnd` re-anchors them (fu 905 Task 4: without these the
    // read-back moved a grown-then-mortised part's mortise in the wood); the stored slot array is kept when nothing moves.
    const b = boards[i];
    if (b.mortises) b.mortises = rebaseMortises(b.mortises, d, endFacing(b, k, side), amount);
    if (b.biscuitSlots) {
      const ss = rebaseBiscuitSlots(b.biscuitSlots, d, endFacing(b, k, side), amount);
      if (ss !== b.biscuitSlots) b.biscuitSlots = withBiscuitSlots(b, ss).biscuitSlots;
    }
    // And curves and profile stations (joinery-curves spec §4.5), the same way.
    rebaseCurves(boards[i], d, endFacing(boards[i], k, side), amount);
    rebaseProfiles(boards[i], d, endFacing(boards[i], k, side), amount);
  };

  /**
   * E's section reaches past R on axis i only where a rabbeted panel's move trimmed R back (fu 201), before the grow joint
   * was cut: the receiver had covered the entering end (`findSites` rule 2), and the panel's moved face is R's trimmed face.
   * So each end of i where E overhangs R must face another part (that panel) whose far face is on R's face, sharing area
   * with the overlap. The gate proves the reading; this keeps the grow pass from claiming a pocket nothing trimmed (each
   * clause here is needed by `unjoin.property.test.ts`; the panel's thinness and axis never were, and are not asked).
   */
  const trimmedBack = (E: WorldBox, R: WorldBox, O: WorldBox, e: number, r: number, i: number) => {
    const panelAt = (end: -1 | 1) => boards.some((_, j) => {
      if (j === e || j === r) return false;
      const P = box(j);
      const holds = end === -1 ? near(P.max[i], R.min[i]) : near(P.min[i], R.max[i]);
      return holds && [0, 1, 2].filter((x) => x !== i).every((x) => Math.min(P.max[x], O.max[x]) - Math.max(P.min[x], O.min[x]) > EPS);
    });
    return (E.min[i] >= R.min[i] - EPS || panelAt(-1)) && (E.max[i] <= R.max[i] + EPS || panelAt(1));
  };
  /** The rabbet pass's own test, asked of a grow candidate: E a thin panel flush with R's edge on its thickness axis, the
   *  pocket at R's inner or outer face on R's thickness axis. Returns that face of E, else null. */
  const rabbetFace = (e: number, r: number, E: WorldBox, R: WorldBox, P: WorldBox): Grown['flush'] => {
    if (boards[e].thickness > THIN_PANEL + EPS) return null;
    const kt = axisDimensions(boards[e]).indexOf('thickness');
    const nAx = axisDimensions(boards[r]).indexOf('thickness');
    if (nAx === kt || !(near(P.max[nAx], R.max[nAx]) || near(P.min[nAx], R.min[nAx]))) return null;
    return near(E.max[kt], R.max[kt]) ? { k: kt, side: -1 } : near(E.min[kt], R.min[kt]) ? { k: kt, side: 1 } : null;
  };
  const grown: Grown[] = [];

  // 1. Grow joints (mortise-tenon, dado, stopped dado), applied LAST forward, undone first.
  for (let guard = 0; guard < 500; guard++) {
    let found = false;
    for (let e = 0; e < boards.length && !found; e++) {
      const k = axisDimensions(boards[e]).indexOf('length');
      for (let r = 0; r < boards.length && !found; r++) {
        if (r === e || exclude.has(`${e}->${r}`)) continue;
        const E = box(e); const R = box(r);
        const O = inter(E, R);
        if (!solid(O)) continue;
        if (![0, 1, 2].filter((i) => i !== k).every((i) => sameSpan(O, E, i) || trimmedBack(E, R, O, e, r, i))) continue;
        let side: -1 | 1;
        if (near(O.max[k], E.max[k]) && near(O.min[k], R.min[k]) && E.min[k] < R.min[k] - EPS) side = 1;
        else if (near(O.min[k], E.min[k]) && near(O.max[k], R.max[k]) && E.max[k] > R.max[k] + EPS) side = -1;
        else continue;
        // The end slab of E: E's cross-section, from the end inward far enough to hold any waste cut. A waste must reach
        // into the slab, NOT into R: a stopped dado's notch at a stop end where a panel trimmed R back lies wholly outside R.
        const slab: WorldBox = { min: E.min.map((v, i) => (i === k ? O.min[k] : v)) as V3, max: E.max.map((v, i) => (i === k ? O.max[k] : v)) as V3 };
        const waste = cuts[e].filter((c) => !c.used && inside(c.box, E) && [0, 1, 2].filter((i) => i !== k).every((i) => c.box.min[i] >= E.min[i] - EPS && c.box.max[i] <= E.max[i] + EPS) &&
          (side === 1 ? near(c.box.max[k], E.max[k]) && c.box.min[k] >= O.min[k] - TOUCH : near(c.box.min[k], E.min[k]) && c.box.max[k] <= O.max[k] + TOUCH) && solid(inter(c.box, slab)));
        let pockets = cuts[r].filter((c) => !c.used && inside(c.box, O));
        let ends: RunOutEnd[] | null = null;
        if (runOut && pockets.length === 0 && waste.length <= 1) {
          const a = axisDimensions(boards[r]).indexOf('length');
          // A stopped dado (fu 986): its groove is the overlap less the notch's strip on the stop axis, and it never runs
          // out at its own stop (there the groove ends at the notch, as the recipe cuts it).
          const stop = waste.length === 1 ? stopOf(waste[0]!.box, E, k) : null;
          const G = stop ? withoutStrip(O, waste[0]!.box, stop) : O;
          const found = a === k || (waste.length === 1 && !stop) ? [] : cuts[r].flatMap((c) => {
            const e = c.used ? null : runOutEnds(c.box, G, R, a);
            return e && !(stop && stop.axis === a && e.includes(stop.end)) ? [{ c, e }] : [];
          });
          if (found.length === 1) { pockets = [found[0]!.c]; ends = found[0]!.e; }
        }
        if (pockets.length !== 1) continue;
        let choice: Omit<JointChoice, 'site'>; let L: number;
        if (waste.length === 0) {
          L = O.max[k] - O.min[k];
          choice = ends ? { joint: 'dado', depth: L, runOut: ends } : { joint: 'dado', depth: L };
        } else if (waste.length === 1) {
          const w = waste[0].box;
          L = w.max[k] - w.min[k];
          const st = stopOf(w, E, k);
          if (!st) return { refused: `stopped-dado strip on ${boards[e].name} has no stop axis` };
          const stopped: Omit<JointChoice, 'site'> = { joint: 'stopped-dado', depth: L, stopAt: { axis: st.axis as 0 | 1 | 2, end: st.end }, inset: w.max[st.axis] - w.min[st.axis] };
          choice = ends ? { ...stopped, runOut: ends } : stopped;
        } else {
          L = Math.max(...waste.map((w) => w.box.max[k] - w.box.min[k]));
          choice = { joint: 'mortise-tenon', tenonLength: L };
        }
        for (const w of waste) w.used = true;
        pockets[0].used = true;
        grown.push({ e, r, flush: rabbetFace(e, r, E, R, pockets[0].box) });
        joints.push({ enter: boards[e].name, receive: boards[r].name, axis: k as 0 | 1 | 2, side, choice });
        resizeAt(e, k, side, -L);
        found = true;
      }
    }
    if (!found) break;
  }

  // 2. Rabbets: a thin panel lying inside a receiver's pocket along its thickness axis.
  type Unit = { e: number; k: number; side: -1 | 1; recv: { r: number; depth: number; nAx: number; inner: 'min' | 'max' }[] };
  const units: Unit[] = [];
  for (let e = 0; e < boards.length; e++) {
    if (boards[e].thickness > THIN_PANEL + EPS) continue;
    const k = axisDimensions(boards[e]).indexOf('thickness');
    for (let r = 0; r < boards.length; r++) {
      if (r === e) continue;
      const E = box(e); const R = box(r);
      const O = inter(E, R);
      if (!solid(O) || !sameSpan(O, E, k)) continue;
      let side: -1 | 1;
      if (near(E.max[k], R.max[k])) side = -1; else if (near(E.min[k], R.min[k])) side = 1; else continue;
      const pk = cuts[r].filter((c) => !c.used && solid(inter(c.box, E)));
      if (pk.length !== 1) continue;
      const nAx = axisDimensions(boards[r]).indexOf('thickness');
      if (nAx === k) continue;
      const P = pk[0].box;
      const inner = near(P.max[nAx], R.max[nAx]) ? 'max' : near(P.min[nAx], R.min[nAx]) ? 'min' : null;
      if (!inner) continue;
      pk[0].used = true;
      let u = units.find((x) => x.e === e && x.k === k && x.side === side);
      if (!u) { u = { e, k, side, recv: [] }; units.push(u); }
      u.recv.push({ r, depth: P.max[nAx] - P.min[nAx], nAx, inner });
    }
  }
  const allReceivers = new Set(units.flatMap((u) => u.recv.map((x) => `${u.e}->${x.r}`)));
  const butting = (i: number, k: number, face: -1 | 1, skip: (j: number) => boolean) => {
    const a = box(i); const plane = face === 1 ? a.max[k] : a.min[k];
    return boards.map((_, j) => j).filter((j) => {
      if (j === i || skip(j)) return false;
      const b = box(j); const theirs = face === 1 ? b.min[k] : b.max[k];
      return near(theirs, plane) && [0, 1, 2].filter((x) => x !== k).every((x) => Math.min(a.max[x], b.max[x]) - Math.max(a.min[x], b.min[x]) > TOUCH);
    });
  };
  for (const u of units) {
    const { e, k, side } = u;
    const t = boards[e].thickness;
    const recv = (j: number) => allReceivers.has(`${e}->${j}`);
    // Outer-face chain (fu 183), found in the joined geometry before anything moves.
    const carried: number[] = [];
    const outer = (i: number) => butting(i, k, (-side) as -1 | 1, (j) => j === e || recv(j) || carried.includes(j));
    carried.push(...outer(e));
    for (let n = 0; n < carried.length; n++) for (const j of outer(carried[n])) if (!carried.includes(j)) carried.push(j);
    // Parts trimmed by the panel (fu 201): canonically they butted it, so they get t back.
    const trimmedParts = butting(e, k, side, (j) => recv(j) || carried.includes(j));
    // The panel's trims to the rabbet lines: canonically it ran to each receiver's outer face.
    // A panel not at a receiver's rabbet line is left as is (the gate judges the result).
    for (const { r, depth, nAx, inner } of u.recv) {
      const E = box(e); const R = box(r);
      if (inner === 'max' && near(E.min[nAx], R.max[nAx] - depth)) resizeAt(e, nAx, -1, E.min[nAx] - R.min[nAx]);
      else if (inner === 'min' && near(E.max[nAx], R.min[nAx] + depth)) resizeAt(e, nAx, 1, R.max[nAx] - E.max[nAx]);
      joints.push({ enter: boards[e].name, receive: boards[r].name, axis: k as 0 | 1 | 2, side, choice: { joint: 'rabbet', depth } });
    }
    for (const i of [e, ...carried]) boards[i].position[k] -= side * t;
    for (const i of trimmedParts) resizeAt(i, k, (-side) as -1 | 1, t);
  }

  // 3. Half-laps: coplanar equal-thickness parts crossing, E notched on the -k half, R on the +k half.
  const edges: [number, number, number][] = [];
  for (let a = 0; a < boards.length; a++) {
    const k = axisDimensions(boards[a]).indexOf('thickness');
    for (let b = 0; b < boards.length; b++) {
      if (a === b || axisDimensions(boards[b]).indexOf('thickness') !== k) continue;
      const A = box(a); const B = box(b);
      if (!sameSpan(A, B, k)) continue;
      const X = inter(A, B);
      if (!solid(X)) continue;
      const mid = (A.min[k] + A.max[k]) / 2;
      const inX = (c: { box: WorldBox }) => [0, 1, 2].filter((i) => i !== k).every((i) => sameSpan(c.box, X, i));
      const lowA = cuts[a].find((c) => !c.used && inX(c) && near(c.box.min[k], A.min[k]) && near(c.box.max[k], mid));
      const highB = cuts[b].find((c) => !c.used && inX(c) && near(c.box.min[k], mid) && near(c.box.max[k], B.max[k]));
      if (!lowA || !highB) continue;
      lowA.used = true; highB.used = true;
      edges.push([a, b, k]);
      joints.push({ enter: boards[a].name, receive: boards[b].name, axis: k as 0 | 1 | 2, side: -1, choice: { joint: 'half-lap' } });
    }
  }
  const level = new Map<number, number>();
  for (let n = 0; n < boards.length + 1; n++) for (const [a, b] of edges) level.set(a, Math.max(level.get(a) ?? 0, (level.get(b) ?? 0) + 1));
  for (const [a, lv] of level) {
    const k = edges.find(([x]) => x === a)![2];
    boards[a].position[k] += lv * boards[a].thickness;
  }

  // 4. Re-floor: if the joined piece stands on the floor, so does the plain one.
  const lowest = (bs: Board[]) => Math.min(...bs.map((b) => b.position[1]));
  if (boards.length && lowest(flat.boards) <= TOUCH) {
    const drop = lowest(boards) - lowest(flat.boards);
    if (!near(drop, 0)) for (const b of boards) b.position[1] -= drop;
  }

  const unexplained: Unexplained[] = cuts.flatMap((cs, part) => cs.flatMap((c, cut) => (c.used ? [] : [{ part, cut }])));
  for (const b of boards) b.cuts = [];
  return { plain: boards, joints, unexplained, grown, units: units.map(({ e, k, side }) => ({ e, k, side })) };
}

/** `readJoints`, refusing when any cut is unexplained. The reason names the cuts (internal; callers go through `gateUnjoin`). */
export function unjoin(flat: FlatDocument): Unjoined {
  const r = readJoints(flat);
  if ('refused' in r) return r;
  if (r.unexplained.length) {
    const left = r.unexplained.map(({ part, cut }) => { const b = flat.boards[part]!; const x = cutBox(b, b.cuts[cut]!); return `${b.name}[${x.min.join(',')}->${x.max.join(',')}]`; });
    return { refused: `unexplained cuts on ${[...new Set(left)].join(', ')}` };
  }
  return { plain: r.plain, joints: r.joints };
}

/** Re-join plain parts with recorded joints, every other site butt — the gate's re-join. */
export function rejoin(plain: FlatDocument, joints: readonly RecordedJoint[]): FlatDocument | null {
  const sites = findSites(plain);
  const key = (s: Site) => jointKey(plain.boards[s.enter]!.name, plain.boards[s.receive]!.name, s.axis, s.side);
  const bySite = new Map(sites.map((s) => [key(s), s]));
  const choices: JointChoice[] = sites.map((s) => ({ site: s.id, joint: 'butt' }));
  for (const j of joints) {
    const s = bySite.get(jointKey(j.enter, j.receive, j.axis, j.side));
    if (!s) return null;
    choices[sites.indexOf(s)] = { site: s.id, ...j.choice };
  }
  return applyJoints(plain, sites, choices).doc;
}

export const GATE_REFUSAL = "Refine cannot account for this design's joints — for example, joinery was run twice, or a joined part or cut was edited by hand.";

/**
 * How far apart two numbers may be and still be the same in the gate (refine-joined spec §3.2,
 * amended after the final review by the user's ruling). Cut fields are recomputed from world
 * coordinates, so a design whose numbers are not binary fractions (metric stock, a typed move)
 * comes back off in the last bit; a genuinely wrong read-back is off by at least 1/16in.
 */
export const GATE_TOLERANCE = 1e-9;

const same = (a: unknown, b: unknown) =>
  typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= GATE_TOLERANCE : a === b;
export const sameCut = (c: Cut, d: Cut) => CUT_GEOMETRY_KEYS.every((k) => same(c[k], d[k]));

/**
 * Hole rows in stored order (they are a list the part owns, and `rebaseHoles` keeps it), ids ignored, every HOLE_FIELDS
 * field (inv 40): enumerations exactly, numbers within GATE_TOLERANCE, and `'through'` only equal to `'through'`. The
 * numbers need the tolerance because `rebaseHoles` re-anchors a station or inset by a sum its inverse undoes only to the
 * last bit (a metric station); a genuinely moved hole is off by far more. A single bore's pitch is not special-cased:
 * `rebaseHoles` never touches it, so a round trip returns it exactly.
 */
export function sameHoles(a: readonly HoleRow[], b: readonly HoleRow[]): boolean {
  return a.length === b.length && a.every((r, i) => HOLE_KEYS.every((k) => same(r[k], b[i]![k])));
}

/** fu 413: angle cuts in stored order, ids ignored, every ANGLE_CUT_FIELDS value (`angleCutValues`, inv 40): strings exactly,
 *  numbers within GATE_TOLERANCE. The gate's own comparison; `sameAngleCut` (exact) stays the links' and the cut list's. */
function sameAngleCuts(a: readonly AngleCut[], b: readonly AngleCut[]): boolean {
  return a.length === b.length && a.every((c, i) => {
    const x = angleCutValues(c);
    const y = angleCutValues(b[i]!);
    return x.length === y.length && x.every((v, k) => same(v, y[k]));
  });
}

/**
 * Structural equality for the curve and profile gates: arrays element by element (equal lengths), objects by an equal key
 * set (a `rise` vs a `radius`, a `through` end vs a station end, differ), numbers within GATE_TOLERANCE, all else `===`.
 */
function sameDeep(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameDeep(v, b[i]));
  }
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && sameDeep((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return same(a, b);
}

/** Curves in stored order, ids ignored, every CURVE_FIELDS field (inv 40) by sameDeep (`rebaseCurves` round-trips to the last bit only). */
export function sameCurves(a: readonly CurveCut[], b: readonly CurveCut[]): boolean {
  return a.length === b.length && a.every((c, i) => CURVE_KEYS.every((k) => sameDeep(c[k], b[i]![k])));
}

/** Profiles in stored order, ids ignored, every PROFILE_FIELDS field (inv 40) by sameDeep. */
export function sameProfiles(a: readonly ProfileCut[], b: readonly ProfileCut[]): boolean {
  return a.length === b.length && a.every((c, i) => PROFILE_KEYS.every((k) => sameDeep(c[k], b[i]![k])));
}

/** The same cuts in any order: equal length, each of a matched to a distinct cut of b by sameCut (order is not geometry). */
export function sameCutSet(a: Board['cuts'], b: Board['cuts']): boolean {
  if (a.length !== b.length) return false;
  const free = [...b];
  return a.every((c) => {
    const i = free.findIndex((d) => sameCut(c, d));
    if (i < 0) return false;
    free.splice(i, 1);
    return true;
  });
}

/**
 * A stored joint-feature list (fu 970 D5): absent equals absent (an empty list is never stored, so absent vs empty is a
 * difference worth refusing), the same length and order, per entry the same key set with ids ignored (they are minted),
 * strings and booleans exact, numbers within GATE_TOLERANCE (`resizeAt` re-anchors mortises and face slots arithmetically).
 * A key holding `undefined` is no key (fu 978 (l)): stored entries never hold one, but a spread patch may.
 */
function sameStoredFeatures(a: readonly object[] | undefined, b: readonly object[] | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  const keys = (e: object) => Object.keys(e).filter((k) => k !== 'id' && (e as Record<string, unknown>)[k] !== undefined);
  return a.length === b.length && a.every((e, i) => {
    const f = b[i]!;
    const ka = keys(e);
    return ka.length === keys(f).length && ka.every((k) => k in f && same((e as Record<string, unknown>)[k], (f as Record<string, unknown>)[k]));
  });
}

/**
 * Ids ignored (refine-joined spec §3.2). Names, posture, rotation, material and grain compare
 * EXACTLY; cuts are matched as a MULTISET (order is not geometry, sameCutSet); every number (position, length/width/thickness, each numeric cut field) within
 * GATE_TOLERANCE; non-numeric cut fields (face, from, across) exactly; angle cuts by sameAngleCuts (fu 413); hole rows by sameHoles; bands and cornerRule exactly. The gate is
 * only as good as this.
 */
export function sameJoined(a: FlatDocument, b: FlatDocument): boolean {
  if (a.boards.length !== b.boards.length) return false;
  return a.boards.every((p, i) => {
    const q = b.boards[i]!;
    return p.name === q.name && p.position.every((v, k) => same(v, q.position[k])) &&
      same(p.length, q.length) && same(p.width, q.width) && same(p.thickness, q.thickness) &&
      p.posture === q.posture && p.rotation === q.rotation && p.material === q.material && p.grain === q.grain &&
      sameCutSet(p.cuts, q.cuts) &&
      // fu 413: within GATE_TOLERANCE, as hole rows. `rebaseAngleCuts` adds a tenon's length and `readJoints` takes it back
      // off, which is identity only to the last bit when that length is not a binary fraction (a model-chosen metric tenon:
      // measured, 262 of 2,924 metric tapered rails refused by the exact clause).
      sameAngleCuts(p.angleCuts, q.angleCuts) &&
      sameHoles(p.holes, q.holes) && sameCurves(p.curves, q.curves) && sameProfiles(p.profiles, q.profiles) &&
      // Bands store no number, so exact: joinery never touches them (joinery-features spec §4.5).
      sameBands(p.bands, q.bands) && p.cornerRule === q.cornerRule &&
      // Stored joint features (fu 970 D5): a read-back that moves a mortise, tenon, slot or kerf is not the joined design.
      sameStoredFeatures(p.mortises, q.mortises) && sameStoredFeatures(p.rectTenons, q.rectTenons) &&
      sameStoredFeatures(p.miterSlots, q.miterSlots) && sameStoredFeatures(p.miterKeys, q.miterKeys) &&
      sameStoredFeatures(p.biscuitSlots, q.biscuitSlots) &&
      // Round tenons (fu 460 D5, defensive: no read-back path changes one today).
      sameStoredFeatures(p.tenons, q.tenons);
  });
}

/**
 * unjoin, then prove it: re-join the plain parts with the recorded joints and
 * require the joined design back (sameJoined: exact, numbers within GATE_TOLERANCE). Anything else refuses, before any
 * model call (refine-joined spec §3.2).
 */
export function gateUnjoin(flat: FlatDocument): { plain: Board[]; joints: RecordedJoint[] } | { refused: string } {
  const proved = (r: Read | { refused: string }): r is Read => {
    if ('refused' in r || r.unexplained.length > 0) return false;
    const again = rejoin({ ...flat, boards: r.plain }, r.joints);
    return again !== null && sameJoined(again, flat);
  };
  // fu 493: the strict reading first; only when it does not prove, the reading that lets a dado's groove run out to the
  // receiver's face, kept only when the gate proves it. A design that proves today reads and re-joins byte for byte as before.
  let runOut = false;
  let best = readWith(flat, new Set());
  if (!proved(best)) {
    runOut = true;
    best = readWith(flat, new Set(), true);
    if (!proved(best)) return { refused: GATE_REFUSAL };
  }
  // Spec §3.1 assumes a rabbeted panel FLUSH (code review R6b, fu 877 F4): a panel's rabbet at its END is a dado at the
  // receiver's edge, so the grow reading takes a back rabbeted into its sides alone as SET IN, and the parts it trimmed stay
  // short in the plain. Each panel face read that way is offered to the rabbet pass, ONE face at a time in a fixed order,
  // and kept only when the gate still proves it; a drawer side's dado into the back, which no rabbet reading re-joins, stays.
  const prefer = new Set<string>();
  const tried = new Set<string>();
  for (;;) {
    const face = best.grown.find((g) => g.flush && !tried.has(`${g.e}|${g.flush.k}|${g.flush.side}`));
    if (!face) break;
    const key = `${face.e}|${face.flush!.k}|${face.flush!.side}`;
    tried.add(key);
    const pairs = best.grown.filter((g) => g.flush && `${g.e}|${g.flush.k}|${g.flush.side}` === key).map((g) => `${g.e}->${g.r}`);
    const trial = readWith(flat, new Set([...prefer, ...pairs]), runOut);
    if (proved(trial)) { for (const x of pairs) prefer.add(x); best = trial; }
  }
  return { plain: best.plain, joints: best.joints };
}
