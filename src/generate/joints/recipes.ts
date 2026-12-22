import { CURRENT_VERSION, migrateDocument, flatDocument, worldParts } from '../../document/document';
import type { Board, Cut, CutFrom, Dimension, FlatDocument, SloydDocument } from '../../document/document';
import { resizeEnd, refaceFromEnd, rebaseAngleCuts, rebaseCurves, rebaseProfiles } from '../../document/resizeEnd';
// Re-exported for the existing joinery tests, which import them from here.
export { refaceFromEnd, rebaseAngleCuts, rebaseCurves, rebaseProfiles };
import { TOUCH, worldSolids } from '../../document/designCheck';
import { SNAP_INCHES, axisDimensions, endFacing } from '../../document/geometry';
import { fingerCutInZone, fingerSets } from '../../document/boxJoints';
import { boxJointedLeftAlone } from '../../document/boxJointText';
import { cornerJointed } from '../../document/leanKeep';
import { hasDovetails } from '../../document/dovetailModel';
import { dovetailCutRefusal } from '../../document/dovetails';
import { dovetailedLeftAlone } from '../../document/dovetailText';
import { hasRectTenons } from '../../document/rectTenons';
import { slidingHalfOf } from '../../document/slidingJoints';
import { slidingLeftAlone } from '../../document/slidingDovetailText';
import { hasMortises } from '../../document/mortises';
import { rectJointedLeftAlone } from '../../document/rectTenonText';
import { hasMiterSlots } from '../../document/miterSlots';
import { hasMiterKeys } from '../../document/miterKeys';
import { hasBiscuitSlots } from '../../document/biscuitSlots';
import { slotJointedLeftAlone } from '../../document/slotJointText';
import { roundTenonedLeftAlone } from '../../document/tenonText';
import { hasTenons } from '../../document/roundTenons';
import { boxOf, pocketFor } from './pocket';
import type { V3, WorldBox } from './pocket';
import type { JointKind, Site, StopEnd } from './sites';

/** `runOut` (fu 493; a `stopped-dado` too, fu 986, never at its stop end): a `dado` whose groove runs past the entering part to the RECEIVER's own face at these WORLD ends of the
 *  receiver's length axis. Produced ONLY by the read-back (`unjoin.ts`), never by the model or `defaultChoice`. */
export type RunOutEnd = 'min' | 'max';
export interface JointChoice { site: number; joint: JointKind; tenonLength?: number; depth?: number; stopAt?: StopEnd; inset?: number; runOut?: readonly RunOutEnd[] }
export interface JoinResult<D extends SloydDocument = FlatDocument> {
  doc: D;
  applied: { site: number; joint: JointKind }[];
  skipped: { site: number; reason: string }[];
  moved: string[];
  trimmed: string[];
  /** How far the re-ground dropped the whole piece; 0 when it did not run or dropped nothing. */
  lowered: number;
  /** The exact Y drop the re-ground applied to EVERY part (signed: negative lifts), 0 when it did not run (fu 494): a joined
   *  Refine's guard (`changedKept`) adds it back before comparing a kept part's position. */
  drop: number;
  sizeBefore: V3;
  sizeAfter: V3;
}

/**
 * Told, per part (a flat-document index), every pocket about to be pushed and
 * every resize about to happen, before it does. Reads only: a watched run
 * returns exactly what an unwatched one does.
 */
export interface JoinWatch {
  /** A pocket about to be pushed onto part `part` (a flat-document index), as stored on `board` at that moment. */
  cut(part: number, board: Board, cut: Cut): void;
  /** `board` (part `part`) about to grow (amount > 0) or shrink at `end` of `d`, before anything changes. */
  resize(part: number, board: Board, d: Dimension, end: CutFrom, amount: number): void;
}
/** The watch with the part index of each cloned board. */
type Tap = { watch: JoinWatch; index: Map<Board, number> };
const tapCut = (tap: Tap | undefined, b: Board, cut: Cut) => { tap?.watch.cut(tap.index.get(b)!, b, cut); };

const snap = (v: number) => Math.round(v / SNAP_INCHES) * SNAP_INCHES;

export const tenonSection = (thickness: number, width: number) => {
  const tenon = Math.max(0.25, snap(thickness / 3));
  return { tenon, cheek: (thickness - tenon) / 2, shoulder: Math.min(0.5, snap(width / 4)) };
};

/** `base` with some axes' spans replaced. */
const withSpans = (base: WorldBox, spans: Partial<Record<number, [number, number]>>): WorldBox => {
  const min = [...base.min] as V3;
  const max = [...base.max] as V3;
  for (const [k, s] of Object.entries(spans)) { min[+k] = s![0]; max[+k] = s![1]; }
  return { min, max };
};
type Span = { min: readonly number[]; max: readonly number[] };
const positive = (b: Span) => [0, 1, 2].every((k) => b.max[k] - b.min[k] > 1e-9);
const span = (b: WorldBox, k: number): [number, number] => [b.min[k], b.max[k]];

/** Grow (or, negative, shrink) a part along world axis k on its `side` face. */
function resize(b: Board, k: number, side: -1 | 1, amount: number, tap?: Tap) {
  resizeEnd(b, k, side, amount, tap ? (d, end, a) => tap.watch.resize(tap.index.get(b)!, b, d, end, a) : undefined);
}

/**
 * rebaseCuts' throwing condition, asked BEFORE anything changes (fu 203): a
 * cut INTO `b` from the end a resize along world axis k would move. Every
 * `resize` caller asks it first, so a design that arrives already cut there is
 * skipped with a reason instead of failing the whole run after a paid call.
 * `face` and `from` are what the throw reads and `storedAsShape` changes
 * neither, so the stored form answers it. It asks AFTER the same re-facing
 * rebaseCuts does (fu 205): a cut that refaceFromEnd can re-store from another
 * face is not "cut into the end", it follows the part. `end` is a WORLD end;
 * it is mapped to the part's own end with endFacing, since a turn may reverse
 * axis k.
 */
const cutIntoEnd = (b: Board, k: number, end: 'min' | 'max') => {
  const local = endFacing(b, k, end === 'min' ? -1 : 1);
  const d = axisDimensions(b)[k];
  return b.cuts.some((c) => c.face === d && c.from === local && refaceFromEnd(b, c, d) === null);
};

/**
 * A part joinery never resizes, trims or moves (a tenon or dado growing it, a rabbet trimming or carrying it, a panel or a
 * half-lap moving it), at whatever end or axis. Two kinds, one local predicate:
 * - A recognised finger set (box-joints spec §7) or a stored dovetail (dovetails spec §7): `cornerJointed`, the ONE
 *   predicate, unchanged. A grow or trim along its fingers re-proportions them, one through its thickness leaves its mate's
 *   notches the wrong depth, and a move takes it off its corner.
 * - A stored rect tenon or mortise (fu 905, spec D2), joinery-LOCAL: `cornerJointed` is never widened (inv 56). A resize
 *   changes the part around the mortises and tenons laid out on it (`resizeEnd` keeps a mortise in the wood, fu 721, but its
 *   joint was planned on the old size) and changes a tenoned part's length; a move takes
 *   a tenon or mortise off its partner. Faulted ones count too (stored is what the user has); a Shape's resolve onto every
 *   user through `flatDocument`.
 * - A stored miter slot, key kerf or face biscuit slot (fu 970, spec D2), on the same terms: a resize or move takes a slot or
 *   kerf off its partner across the corner or the butt joint (its spline, key or biscuit planned on the old part).
 * - A stored round tenon (fu 460, spec D2), on the same terms: a grow moves the tenon off its end (measured), a move takes
 *   it out of its socket. A pocket into its zone is kept off before the call (`featureZones`, D3).
 * - Half a sliding dovetail (sliding dovetails spec S7), on the same terms: a move or a resize takes the tail out of its socket.
 * A pocket cut INTO one as a receiver stays allowed, unless it reaches a dovetailed end or a finger set (`intoCornerJoints`). Asked before
 * anything changes (inv 41).
 */
export const jointed = (b: Board) => cornerJointed(b) || hasRectTenons(b) || hasMortises(b)
  || hasMiterSlots(b) || hasMiterKeys(b) || hasBiscuitSlots(b) || hasTenons(b) || slidingHalfOf(b);

/** Why joinery leaves `b` alone: the box-joint sentence when it has box joints, else the dovetail sentence when it has
 *  dovetails (dovetails spec §7), else the tenon-and-mortise sentence by kind when it has either (fu 905 D2; copy review
 *  fu 972), else the round-tenon sentence (`roundTenonedLeftAlone`, fu 460 D2), else the slot sentence (`slotJointedLeftAlone`, fu 970 D2). THE one
 *  left-alone sentence: the skip reason here, and the pre-call's ruled-out note (`run.ts` `ruledOutLines`), so a part is
 *  worded the same way in both places (fu 971 (a)). */
export const leftAloneReason = (b: Board) => (fingerSets(b).length > 0 ? boxJointedLeftAlone(b.name)
  : hasDovetails(b) ? dovetailedLeftAlone(b.name)
    : slidingHalfOf(b) ? slidingLeftAlone(b.name)
    : hasRectTenons(b) || hasMortises(b) ? rectJointedLeftAlone(b.name, b)
      : hasTenons(b) ? roundTenonedLeftAlone(b.name, b) : slotJointedLeftAlone(b.name, b));

/**
 * A pocket about to be cut into `b` (the world `box`, as the recipe will cut it) that reaches a dovetailed end's zone
 * (dovetails spec §7) or a finger set's (fu 662): that kind's left-alone sentence, else null. Judged by the store's own cut
 * rules, dovetails first as the store's `cutZoneRefusal` (`dovetailCutRefusal`; `fingerCutInZone`: the zone, a set's own
 * cuts and a cut running straight through the end exempt, as a drawer bottom's groove), on a PROBE pocket that mints no id.
 * A part that is not `cornerJointed` is never probed. Asked before anything changes (inv 41).
 */
const intoCornerJoints = (b: Board, box: WorldBox): string | null => {
  if (!cornerJointed(b)) return null;
  const probe = pocketFor(b, box, 'probe');
  if (hasDovetails(b) && dovetailCutRefusal(b, probe) !== null) return dovetailedLeftAlone(b.name);
  return fingerCutInZone(b, probe) ? boxJointedLeftAlone(b.name) : null;
};

/** The slab E grows into, on its `side` face along k, `amount` deep. */
const extension = (before: WorldBox, k: number, side: -1 | 1, amount: number): [number, number] =>
  side === 1 ? [before.max[k], before.max[k] + amount] : [before.min[k] - amount, before.min[k]];

/** Face contact on k between E's `side` face and R, within TOUCH, with real shared span. */
function touching(E: Board, R: Board, k: number, side: -1 | 1): boolean {
  const e = boxOf(E);
  const r = boxOf(R);
  const plane = side === 1 ? e.max[k] : e.min[k];
  const opposite = side === 1 ? r.min[k] : r.max[k];
  return Math.abs(plane - opposite) <= TOUCH &&
    [0, 1, 2].filter((i) => i !== k).every((i) => Math.min(e.max[i], r.max[i]) - Math.max(e.min[i], r.min[i]) > TOUCH);
}

/** Two world boxes share more than TOUCH on all three axes: one would drive into the other. */
const overlapsBeyondTouch = (a: Span, b: Span) =>
  [0, 1, 2].every((i) => Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i]) > TOUCH);

/*
 * The blockers judge SOLIDS, not part boxes (invariant 38, follow-up 203), on
 * both sides: a design that arrives already cut (hand-made, or Add joinery run
 * on a joined project) has a seated tenon interpenetrating its neighbour's box.
 * A part that will have moved or been trimmed is judged as its solids moved or
 * clipped the same way, never as a box again.
 */
type Solids = { min: number[]; max: number[] }[];
const shifted = (ss: Solids, k: number, d: number): Solids => ss.map((s) => ({
  min: s.min.map((v, i) => (i === k ? v + d : v)), max: s.max.map((v, i) => (i === k ? v + d : v)),
}));
/** The volume each solid passes through moving d along k. */
const swept = (ss: Solids, k: number, d: number): Solids => ss.map((s) => ({
  min: s.min.map((v, i) => (i === k ? Math.min(v, v + d) : v)), max: s.max.map((v, i) => (i === k ? Math.max(v, v + d) : v)),
}));
/** What is left of a part's solids once it is trimmed back to `b`. */
const clipped = (ss: Solids, b: WorldBox): Solids => ss.map((s) => ({
  min: s.min.map((v, i) => Math.max(v, b.min[i])), max: s.max.map((v, i) => Math.min(v, b.max[i])),
})).filter(positive);
const solidsMeet = (a: Solids, b: Solids) => a.some((p) => b.some((q) => overlapsBeyondTouch(p, q)));

/** Each runs past the other on one in-plane axis of k: `findSites` rule 4's crossing test. */
function crossesInPlan(e: WorldBox, r: WorldBox, k: number): boolean {
  const [p, q] = [0, 1, 2].filter((i) => i !== k);
  const beyond = (x: WorldBox, y: WorldBox, i: number) => x.min[i] < y.min[i] - TOUCH && x.max[i] > y.max[i] + TOUCH;
  return (beyond(e, r, p) && beyond(r, e, q)) || (beyond(e, r, q) && beyond(r, e, p));
}

/**
 * A half-lap still has a site when E and R cross in plan and, unless E is
 * already in its lap plane, R lies wholly on E's `side` along k. Contact is
 * NOT required (follow-up 185): bottom-up, a part's partner may already have
 * dropped into the plane below it, so the drop can be longer than t.
 */
function lapStillMeets(E: Board, R: Board, k: number, side: -1 | 1, alreadyIn: boolean): boolean {
  const e = boxOf(E);
  const r = boxOf(R);
  if (!crossesInPlan(e, r, k)) return false;
  if (alreadyIn) return true;
  return side === -1 ? r.max[k] <= e.min[k] + TOUCH : r.min[k] >= e.max[k] - TOUCH;
}

/** A tenon's world boxes, read off E BEFORE it grows by L (a probe asks first, dovetails spec §7): the cheek and shoulder
 *  wastes on E and the mortise in its receiver. The section is E's as it will be (`resizeEnd` writes `was + amount`). */
function tenonBoxes(E: Board, k: number, side: -1 | 1, L: number): { wastes: WorldBox[]; mortise: WorldBox } {
  const before = boxOf(E);
  const ext = extension(before, k, side, L);
  const dims = axisDimensions(E);
  const tAx = dims.indexOf('thickness');
  const wAx = dims.indexOf('width');
  const grown = (d: Dimension) => (dims[k] === d ? E[d] + L : E[d]);
  const { cheek: c, shoulder: sh } = tenonSection(grown('thickness'), grown('width'));
  const [t0, t1] = span(before, tAx);
  const [w0, w1] = span(before, wAx);
  const box = (t: [number, number], w: [number, number]) => withSpans(before, { [k]: ext, [tAx]: t, [wAx]: w });
  return {
    wastes: [box([t0, t0 + c], [w0, w1]), box([t1 - c, t1], [w0, w1]), box([t0, t1], [w0, w0 + sh]), box([t0, t1], [w1 - sh, w1])],
    mortise: box([t0 + c, t1 - c], [w0 + sh, w1 - sh]),
  };
}

function mortiseTenon(E: Board, R: Board, k: number, side: -1 | 1, L: number, tap?: Tap) {
  const { wastes, mortise: hole } = tenonBoxes(E, k, side, L);
  resize(E, k, side, L, tap);
  for (const waste of wastes) {
    if (positive(waste)) { const cut = pocketFor(E, waste); tapCut(tap, E, cut); E.cuts.push(cut); }
  }
  const mortise = pocketFor(R, hole);
  tapCut(tap, R, mortise);
  R.cuts.push(mortise);
}

/** A dado's world boxes, read off E BEFORE it grows by d (a probe asks first, dovetails spec §7): the groove in the
 *  receiver and, stopped, the notch on E. */
function dadoBoxes(E: Board, k: number, side: -1 | 1, d: number, stop?: { at: StopEnd; inset: number }): { groove: WorldBox; notch?: WorldBox } {
  const before = boxOf(E);
  const ext = extension(before, k, side, d);
  const pocket = withSpans(before, { [k]: ext });
  if (!stop) return { groove: pocket };
  const p = stop.at.axis;
  const [lo, hi] = span(before, p);
  const keep: [number, number] = stop.at.end === 'min' ? [lo + stop.inset, hi] : [lo, hi - stop.inset];
  const strip: [number, number] = stop.at.end === 'min' ? [lo, lo + stop.inset] : [hi - stop.inset, hi];
  return { groove: withSpans(pocket, { [p]: keep }), notch: withSpans(before, { [k]: ext, [p]: strip }) };
}

/** The groove run out to R's own face at each `runOut` end of R's length axis (fu 493); the groove itself when none. A
 *  stopped dado's groove (fu 986) never runs out at its own `stop` end: the read-back never records one, and a recorded one
 *  is ignored there, so the notch and the groove still meet. */
function runOutGroove(groove: WorldBox, R: Board, k: number, runOut: readonly RunOutEnd[] | undefined, stop?: StopEnd): WorldBox {
  if (!runOut || runOut.length === 0) return groove;
  const a = axisDimensions(R).indexOf('length');
  // The read-back never records a run-out along the entering axis; a later design that turned R so cannot be one either.
  if (a === k) return groove;
  const r = boxOf(R);
  const [lo, hi] = span(groove, a);
  const out = (e: RunOutEnd) => runOut.includes(e) && !(stop && stop.axis === a && stop.end === e);
  return withSpans(groove, { [a]: [out('min') ? r.min[a] : lo, out('max') ? r.max[a] : hi] });
}

function dado(E: Board, R: Board, k: number, side: -1 | 1, d: number, stop?: { at: StopEnd; inset: number }, tap?: Tap, runOut?: readonly RunOutEnd[]) {
  const raw = dadoBoxes(E, k, side, d, stop);
  const boxes = { ...raw, groove: runOutGroove(raw.groove, R, k, runOut, stop?.at) };
  resize(E, k, side, d, tap);
  if (boxes.notch) {
    const notch = pocketFor(E, boxes.notch);
    tapCut(tap, E, notch);
    E.cuts.push(notch);
  }
  const groove = pocketFor(R, boxes.groove);
  tapCut(tap, R, groove);
  R.cuts.push(groove);
}

/** Indices of parts (not `skip`) whose face butts E's `side` face on k, sharing real area. */
function buttingFace(boards: Board[], e: number, k: number, side: -1 | 1, skip: (i: number) => boolean): number[] {
  const eb = boxOf(boards[e]);
  const plane = side === 1 ? eb.max[k] : eb.min[k];
  return boards.map((_, i) => i).filter((i) => {
    if (i === e || skip(i)) return false;
    const xb = boxOf(boards[i]);
    const xFace = side === 1 ? xb.min[k] : xb.max[k];
    const shares = [0, 1, 2].filter((a) => a !== k)
      .every((a) => Math.min(eb.max[a], xb.max[a]) - Math.max(eb.min[a], xb.min[a]) > TOUCH);
    return Math.abs(xFace - plane) <= TOUCH && shares;
  });
}

const overall = (boards: Board[]): V3 => {
  const boxes = boards.map(boxOf);
  return [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k])) - Math.min(...boxes.map((b) => b.min[k]))) as V3;
};

const RANK: Record<Site['kind'], number> = { crossing: 0, 'face-against-edge': 1, 'end-into-face': 2 };

/**
 * Build the chosen joints (spec §4). Pure. Recipes run on a
 * COPY of the boards — crossings (bottom-up, below), then rabbets, then
 * end-into-face, otherwise in site order — and each reads the CURRENT
 * geometry, so a site whose
 * part an earlier site already moved is recomputed rather than reused —
 * and skipped, with a reason, when its parts no longer touch (a half-lap
 * needs only that they still cross in plan with the receiver wholly below).
 */
export function applyJoints(doc: FlatDocument, sites: Site[], choices: JointChoice[], watch?: JoinWatch): JoinResult {
  // Per board: one structuredClone of the whole array keeps aliasing, and
  // twin placements of a shared definition share one `cuts` array in the
  // flat document, so a pocket pushed into one would land in both.
  const boards: Board[] = doc.boards.map((b) => structuredClone(b));
  const tap: Tap | undefined = watch && { watch, index: new Map(boards.map((b, i) => [b, i])) };
  const byId = new Map(choices.map((c) => [c.site, c]));
  const applied: JoinResult['applied'] = [];
  const skipped: JoinResult['skipped'] = [];
  const moved = new Set<string>();
  const trimmed = new Set<string>();
  const state: State = {
    moved, trimmed, movedFace: new Map(),
    // Every "<enter>-><receive>" pair joined by a rabbet: a panel's own
    // receivers keep their length when it moves; everything else butting it
    // is trimmed (Task 5).
    rabbetReceivers: new Set(sites.filter((s) => byId.get(s.id)?.joint === 'rabbet').map((s) => `${s.enter}->${s.receive}`)),
    halfLapPartners: new Set(sites.filter((s) => byId.get(s.id)?.joint === 'half-lap').map((s) => `${s.enter}->${s.receive}`)),
    rabbetUnits: new Map(), tap,
  };

  // Recipes that MOVE parts run first (spec §4.7, final review C1): a move
  // carries a part's cuts with it, so a tenon built before its part is lapped
  // or trimmed would be misplaced. Stable, so site order holds within a kind.
  // Crossings run BOTTOM-UP by the entering part's ORIGINAL position (follow-up
  // 185), grouped by axis: a part is then in its final plane before anything
  // drops onto it, so each part moves once. Carrying riders down with their
  // partner was rejected: a part with two lap partners would be carried twice.
  const lapFloor = (s: Site) => boxOf(doc.boards[s.enter]).min[s.axis];
  const ordered = [...sites].sort((a, b) => RANK[a.kind] - RANK[b.kind] ||
    (a.kind === 'crossing' && b.kind === 'crossing' ? a.axis - b.axis || lapFloor(a) - lapFloor(b) : 0));
  const done = new Set<number>();
  for (const site of ordered) {
    done.add(site.id);
    const c = byId.get(site.id);
    const joint: JointKind = c?.joint ?? 'butt';
    if (joint === 'butt') { applied.push({ site: site.id, joint }); continue; }
    // fu 905 r2: a loose tenon is built later, through the Loose tenon planner; here it is a butt that reports nothing.
    if (joint === 'loose-tenon') continue;
    // fu 488 D3, fu 501 D3: a box joint or a dovetail likewise, through its corner planner (`buildCorners`).
    if (joint === 'box-joint' || joint === 'dovetail' || joint === 'half-blind-dovetail') continue;
    const E = boards[site.enter];
    const R = boards[site.receive];
    const k = site.axis;
    const side = site.side;
    // A panel's rabbet sites on one face were resolved together, at the first
    // of them (follow-up 182): report each one's outcome when it comes up.
    const unitKey = `${site.enter}|${k}|${side}`;
    const resolved = joint === 'rabbet' ? state.rabbetUnits.get(unitKey)?.get(site.id) : undefined;
    if (resolved !== undefined) {
      if (resolved === null) applied.push({ site: site.id, joint });
      else skipped.push({ site: site.id, reason: resolved });
      continue;
    }
    const panelAlreadyIn = (joint === 'rabbet' || joint === 'half-lap') && state.movedFace.get(`${site.enter}|${k}`) === side;
    const meets = joint === 'half-lap' ? lapStillMeets(E, R, k, side, panelAlreadyIn) : panelAlreadyIn || touching(E, R, k, side);
    if (!meets) {
      skipped.push({ site: site.id, reason: `${E.name} no longer meets ${R.name} after an earlier joint` });
      continue;
    }
    // Tenons and dados grow E at its `side` end: a box-jointed part is never
    // resized (box-joints spec §7), and a cut already into that end would
    // throw inside rebaseCuts, so the site is skipped first.
    const grows = joint === 'mortise-tenon' || joint === 'dado' || joint === 'stopped-dado';
    if (grows && jointed(E)) {
      skipped.push({ site: site.id, reason: leftAloneReason(E) });
      continue;
    }
    // Its pocket into a dovetailed or box-jointed receiver reaching a dovetailed end or a finger set (dovetails spec §7;
    // fu 662), probed before E grows.
    if (grows && cornerJointed(R)) {
      const stop = joint === 'stopped-dado' ? { at: c!.stopAt!, inset: c!.inset! } : undefined;
      const into = intoCornerJoints(R, joint === 'mortise-tenon' ? tenonBoxes(E, k, side, c!.tenonLength!).mortise : runOutGroove(dadoBoxes(E, k, side, c!.depth!, stop).groove, R, k, c!.runOut, stop?.at));
      if (into) { skipped.push({ site: site.id, reason: into }); continue; }
    }
    if (grows && cutIntoEnd(E, k, side === 1 ? 'max' : 'min')) {
      skipped.push({ site: site.id, reason: `${E.name} is already cut at the end that would grow into ${R.name}` });
      continue;
    }
    switch (joint) {
      case 'mortise-tenon': mortiseTenon(E, R, k, side, c!.tenonLength!, tap); break;
      case 'dado': dado(E, R, k, side, c!.depth!, undefined, tap, c!.runOut); break;
      case 'stopped-dado': dado(E, R, k, side, c!.depth!, { at: c!.stopAt!, inset: c!.inset! }, tap, c!.runOut); break;
      case 'rabbet': {
        const unit = sites.filter((s) => s.id === site.id || (!done.has(s.id) && byId.get(s.id)?.joint === 'rabbet' &&
          s.enter === site.enter && s.axis === k && s.side === side));
        const outcome = rabbet(unit.map((s) => ({ site: s, r: byId.get(s.id)!.depth! })), boards, state);
        state.rabbetUnits.set(unitKey, outcome);
        const reason = outcome.get(site.id)!;
        if (reason) { skipped.push({ site: site.id, reason }); continue; }
        break;
      }
      default: {
        const blocked = rest(joint, site, boards, state);
        if (blocked) { skipped.push({ site: site.id, reason: blocked }); continue; }
      }
    }
    applied.push({ site: site.id, joint });
  }

  // A rabbeted bottom moves up into its frame; if the design stood on the
  // floor, lower everything back onto it (spec §4.7).
  const lowest = (bs: Board[]) => Math.min(...bs.map((b) => boxOf(b).min[1]));
  let lowered = 0;
  let drop = 0;
  if (doc.boards.length > 0 && lowest(doc.boards) <= TOUCH) {
    drop = lowest(boards);
    for (const b of boards) b.position[1] -= drop;
    if (Math.abs(drop) > 1e-9) lowered = Math.max(0, drop);
  }
  const out = migrateDocument({ ...doc, version: CURRENT_VERSION, boards });
  return {
    doc: flatDocument(out), applied, skipped,
    moved: [...moved], trimmed: [...trimmed], lowered, drop,
    sizeBefore: overall(doc.boards), sizeAfter: overall(worldParts(out)),
  };
}

type State = {
  moved: Set<string>; trimmed: Set<string>;
  /** "<part>|<axis>" -> the face it last moved toward on that axis, so a part moved on two axes is tracked per axis (fu 203). */
  movedFace: Map<string, -1 | 1>;
  rabbetReceivers: Set<string>; halfLapPartners: Set<string>;
  /** "<panel>|<axis>|<side>" -> each of that unit's sites: null when applied, else why it was skipped. */
  rabbetUnits: Map<string, Map<number, string | null>>;
  tap?: Tap;
};

function rest(joint: JointKind, site: Site, boards: Board[], state: State): string | null {
  if (joint === 'half-lap') return halfLap(site, boards, state);
  throw new Error(`applyJoints: unknown joint ${joint}`);
}

/**
 * Rabbet (spec §4.5). The panel moves ONCE toward its receivers by its own
 * thickness t; each receiver gets a rabbet t deep from its edge and r in from
 * its inner face, and the panel is trimmed back to the rabbet line.
 *
 * All of one panel's rabbet sites on one face are ONE unit (follow-up 182),
 * resolved from the panel's FINAL box: moved, then trimmed to EVERY
 * receiver's rabbet line. Each pocket is cut against that box, so no pocket
 * runs past where the panel ends. Cut site by site against the panel as it
 * stood at that site, a side's rabbet ran the full height and a later top's
 * rabbet trimmed the back off its end, leaving a notch nothing filled, in
 * some listing orders and not others.
 *
 * Every OTHER part the final box would drive into is shortened on its face
 * toward the panel by exactly the intrusion (follow-up 201): a part butting
 * the panel loses t, one in the gap loses t minus the gap. One the panel would
 * pass through, with nothing beyond the panel left to keep, refuses the unit.
 *
 * Parts on the panel's OUTER face ride along (follow-up 183): every part
 * butting it, then every part butting a carried part's outer face, moves by
 * the same t, or a cleat on the back is left in the air.
 *
 * Every refusal is decided before anything is trimmed, moved or cut, and
 * skips every site of the unit.
 */
function rabbet(unit: { site: Site; r: number }[], boards: Board[], state: State): Map<number, string | null> {
  const { enter: e, axis: k, side } = unit[0].site;
  const E = boards[e];
  const t = E.thickness;
  const outcome = new Map<number, string | null>();
  // A receiver an earlier joint moved away is no longer this unit's.
  const members = unit.filter(({ site }) => {
    const meets = touching(E, boards[site.receive], k, side);
    if (!meets) outcome.set(site.id, `${E.name} no longer meets ${boards[site.receive].name} after an earlier joint`);
    return meets;
  });
  // Nothing left to rabbet: move nothing.
  if (members.length === 0) return outcome;
  const refuse = (reason: string) => { for (const { site } of members) outcome.set(site.id, reason); return outcome; };
  const inUnit = (j: number) => members.some(({ site }) => site.receive === j);
  // Any rabbet receiver of this panel, on either face: never trimmed, never carried.
  const receiver = (j: number) => state.rabbetReceivers.has(`${e}->${j}`);

  // The outer-face chain, on the same axis and direction as the panel.
  const carried: number[] = [];
  const outer = (i: number) => buttingFace(boards, i, k, (-side) as -1 | 1, (j) => j === e || receiver(j) || carried.includes(j));
  carried.push(...outer(e));
  for (let n = 0; n < carried.length; n++) {
    for (const j of outer(carried[n])) if (!carried.includes(j)) carried.push(j);
  }

  // The panel's final box, and each receiver's pocket against it.
  const start = boxOf(E);
  const movedBox = withSpans(start, { [k]: [start.min[k] + side * t, start.max[k] + side * t] });
  const fin: WorldBox = { min: [...movedBox.min] as V3, max: [...movedBox.max] as V3 };
  const lines = members.map(({ site, r }) => {
    const rb = boxOf(boards[site.receive]);
    const nAx = axisDimensions(boards[site.receive]).indexOf('thickness');
    const inner = (movedBox.min[nAx] + movedBox.max[nAx]) / 2 >= (rb.min[nAx] + rb.max[nAx]) / 2 ? 'max' : 'min';
    const nSpan: [number, number] = inner === 'max' ? [rb.max[nAx] - r, rb.max[nAx]] : [rb.min[nAx], rb.min[nAx] + r];
    if (inner === 'max' && movedBox.min[nAx] < nSpan[0] - 1e-9) fin.min[nAx] = Math.max(fin.min[nAx], nSpan[0]);
    if (inner === 'min' && movedBox.max[nAx] > nSpan[1] + 1e-9) fin.max[nAx] = Math.min(fin.max[nAx], nSpan[1]);
    return { site, rb, nAx, nSpan };
  });
  const pockets = lines.map(({ site, rb, nAx, nSpan }) => {
    const P = side === -1 ? rb.max[k] : rb.min[k];
    const kSpan: [number, number] = side === -1 ? [P - t, P] : [P, P + t];
    const q = [0, 1, 2].find((a) => a !== k && a !== nAx)!;
    const qSpan: [number, number] = [Math.max(fin.min[q], rb.min[q]), Math.min(fin.max[q], rb.max[q])];
    return { R: boards[site.receive], box: withSpans(rb, { [k]: kSpan, [nAx]: nSpan, [q]: qSpan }) };
  });

  // A box-jointed panel or rider would move, and the panel may be trimmed (box-joints spec §7).
  for (const i of [e, ...carried]) if (jointed(boards[i]!)) return refuse(leftAloneReason(boards[i]!));
  // A receiver's rabbet reaching a dovetailed end or a finger set (dovetails spec §7; fu 662).
  for (const { R, box } of pockets) { const into = intoCornerJoints(R, box); if (into) return refuse(into); }
  // The panel where it will be: its solids moved, then clipped to the final box.
  const panel = clipped(shifted(worldSolids(E), k, side * t), fin);
  // The panel's own trims to its rabbet lines, asked before anything moves:
  // rebaseCuts throws on a cut INTO an end being trimmed (fu 203 review).
  for (let a = 0; a < 3; a++) {
    for (const [end, trimmedHere] of [['min', fin.min[a] > movedBox.min[a]], ['max', fin.max[a] < movedBox.max[a]]] as const) {
      if (trimmedHere && cutIntoEnd(E, a, end)) {
        return refuse(`moving ${E.name} would trim it at an end it is already cut into`);
      }
    }
  }

  // The trims: whatever else the panel's solids drive into, by the intrusion
  // on k, judged solid against solid (fu 203): an existing cut that already
  // makes room is honoured. A trim shortens the part from its box face, so
  // the depth runs from that face to the deepest solid the panel meets.
  const trims = new Map<number, number>();
  for (let j = 0; j < boards.length; j++) {
    if (j === e || receiver(j) || carried.includes(j)) continue;
    const b = boxOf(boards[j]);
    const theirs = worldSolids(boards[j]);
    const meeting = panel.filter((p) => theirs.some((q) => overlapsBeyondTouch(p, q)));
    if (meeting.length === 0) continue;
    const depth = Math.max(...meeting.map((p) => (side === 1 ? p.max[k] - b.min[k] : b.max[k] - p.min[k])));
    if (depth >= b.max[k] - b.min[k] - 1e-9) return refuse(`moving ${E.name} would pass through ${boards[j].name}`);
    // A box-jointed part is never trimmed (box-joints spec §7).
    if (jointed(boards[j]!)) return refuse(leftAloneReason(boards[j]!));
    // rebaseCuts' throwing condition, asked first: a cut INTO the end being
    // trimmed has no defined answer, and a throw would fail the whole run.
    if (cutIntoEnd(boards[j], k, side === 1 ? 'min' : 'max')) {
      return refuse(`moving ${E.name} would trim ${boards[j].name} at an end it is already cut into`);
    }
    trims.set(j, depth);
  }
  // A part is judged where it will be, by its solids: a trimmed one clipped to its trimmed size.
  const judged = (j: number): Solids => {
    const ss = worldSolids(boards[j]);
    const d = trims.get(j);
    if (d === undefined) return ss;
    const b = boxOf(boards[j]);
    return clipped(ss, side === 1 ? withSpans(b, { [k]: [b.min[k] + d, b.max[k]] }) : withSpans(b, { [k]: [b.min[k], b.max[k] - d] }));
  };
  const hit = (solids: Solids, skip: (j: number) => boolean) =>
    boards.findIndex((_, j) => !skip(j) && solidsMeet(solids, judged(j)));
  for (const i of carried) {
    const other = hit(shifted(worldSolids(boards[i]), k, side * t), (j) => j === e || carried.includes(j));
    if (other !== -1) return refuse(`moving ${E.name} would drive ${boards[i].name} into ${boards[other].name}`);
  }
  // The panel moves into its receivers' rabbets on purpose; nothing else may
  // be left in its way. The trims above clear every part except a receiver
  // that dropped out of the unit (it is never trimmed), so this is where one
  // left in the gap is caught. The panel is judged as its solids moved and
  // clipped to the final box.
  const other = hit(panel, (j) => j === e || inUnit(j) || carried.includes(j));
  if (other !== -1) return refuse(`moving ${E.name} would drive it into ${boards[other].name}`);
  const cuts = pockets.map(({ R, box }) => pocketFor(R, box));

  for (const [j, d] of trims) {
    resize(boards[j], k, (side === 1 ? -1 : 1) as -1 | 1, -d, state.tap);
    state.trimmed.add(boards[j].name);
  }
  for (const i of [e, ...carried]) {
    boards[i].position[k] += side * t;
    state.moved.add(boards[i].name);
  }
  for (let a = 0; a < 3; a++) {
    if (fin.min[a] > movedBox.min[a]) { resize(E, a, -1, -(fin.min[a] - movedBox.min[a]), state.tap); state.trimmed.add(E.name); }
    if (fin.max[a] < movedBox.max[a]) { resize(E, a, 1, -(movedBox.max[a] - fin.max[a]), state.tap); state.trimmed.add(E.name); }
  }
  pockets.forEach(({ R }, n) => { tapCut(state.tap, R, cuts[n]); R.cuts.push(cuts[n]); });
  state.movedFace.set(`${e}|${k}`, side);
  for (const { site } of members) outcome.set(site.id, null);
  return outcome;
}

/**
 * Half-lap (spec §4.6). E — the part on the +axis side — drops into R's
 * plane (by t, or further when R has already dropped: follow-up 185); each is
 * notched by half where they cross, E on R's original side.
 */
function halfLap(site: Site, boards: Board[], state: State): string | null {
  const E = boards[site.enter];
  const R = boards[site.receive];
  const k = site.axis;
  const side = site.side;
  const alreadyIn = state.movedFace.get(`${site.enter}|${k}`) === side;
  // ALIGN rather than move by t: E's touching face lands exactly on R's
  // opposite face, so a TOUCH-sized gap or thickness difference cannot
  // leave E out of R's plane. One delta serves the checks and the move.
  const eNow = boxOf(E);
  const rNow = boxOf(R);
  const delta = alreadyIn ? 0 : side === -1 ? rNow.min[k] - eNow.min[k] : rNow.max[k] - eNow.max[k];
  // A box-jointed E would move off its corner (box-joints spec §7); its notch alone, already in plane, is a pocket.
  if (!alreadyIn && Math.abs(delta) > 1e-9 && jointed(E)) return leftAloneReason(E);
  if (!alreadyIn) {
    // Dropping E must not drive it into anything but its own lap partners
    // ANYWHERE along the drop, which can be longer than t: the volume each of
    // E's solids sweeps is checked against every other part's solids.
    const path = swept(worldSolids(E), k, delta);
    const blocker = boards.findIndex((b, j) => j !== site.enter && !state.halfLapPartners.has(`${site.enter}->${j}`) && solidsMeet(path, worldSolids(b)));
    if (blocker !== -1) return `moving ${E.name} would drive it into ${boards[blocker].name}`;
    // All of E's lap partners must share one plane, or E cannot drop into all.
    const partners = [...state.halfLapPartners].filter((p) => p.startsWith(`${site.enter}->`)).map((p) => boxOf(boards[+p.split('->')[1]]));
    if (partners.some((p) => Math.abs(p.min[k] - partners[0].min[k]) > TOUCH || Math.abs(p.max[k] - partners[0].max[k]) > TOUCH)) {
      return `${E.name}'s half-lap partners do not lie in one plane`;
    }
  }
  // Defensive guard, judged on E where it WOULD land, so it refuses before
  // anything moves (invariant 41). Through findSites E aligns onto the first
  // partner and the pre-check proves the rest coplanar within TOUCH, so only
  // a thickness difference beyond TOUCH (which rule 4 forbids) can trip it.
  if (Math.abs(eNow.min[k] + delta - rNow.min[k]) > TOUCH || Math.abs(eNow.max[k] + delta - rNow.max[k]) > TOUCH) {
    return `${E.name} no longer lies in ${R.name}'s plane after an earlier half-lap`;
  }
  // A notch reaching a dovetailed end or a finger set (dovetails spec §7; fu 662), probed on E where it will be, before it moves.
  if (cornerJointed(E) || cornerJointed(R)) {
    const there = alreadyIn ? E : { ...E, position: E.position.map((v, i) => (i === k ? v + delta : v)) as Board['position'] };
    const n = lapNotches(boxOf(there), rNow, k, side);
    const into = intoCornerJoints(there, n.e) ?? intoCornerJoints(R, n.r);
    if (into) return into;
  }
  if (!alreadyIn) {
    E.position[k] += delta;
    state.moved.add(E.name);
    state.movedFace.set(`${site.enter}|${k}`, side);
  }
  const n = lapNotches(boxOf(E), boxOf(R), k, side);
  const notchE = pocketFor(E, n.e);
  tapCut(state.tap, E, notchE);
  E.cuts.push(notchE);
  const notchR = pocketFor(R, n.r);
  tapCut(state.tap, R, notchR);
  R.cuts.push(notchR);
  return null;
}

/** A half-lap's two notches (world), from E's box where it lands (`eb`) and R's (`rb`): each by half where they cross, E
 *  on R's original side. */
function lapNotches(eb: WorldBox, rb: WorldBox, k: number, side: -1 | 1): { e: WorldBox; r: WorldBox } {
  const mid = (rb.min[k] + rb.max[k]) / 2;
  const lower: [number, number] = [rb.min[k], mid];
  const upper: [number, number] = [mid, rb.max[k]];
  const cross = (a: number): [number, number] => [Math.max(eb.min[a], rb.min[a]), Math.min(eb.max[a], rb.max[a])];
  const [p, q] = [0, 1, 2].filter((a) => a !== k);
  const crossing = { [p]: cross(p), [q]: cross(q) };
  return { e: withSpans(eb, { ...crossing, [k]: side === -1 ? lower : upper }), r: withSpans(rb, { ...crossing, [k]: side === -1 ? upper : lower }) };
}
