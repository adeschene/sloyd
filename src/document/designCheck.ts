import type { Board, FlatDocument } from './document';
import type { AngleCut, CurveCut, CutFrom, Dimension, Dovetail, Region, Span } from './types';
import type { RejectedPart } from './generated';
import { hasUndercut, pocketCells } from './cuts';
import { slidingJointsOf } from './slidingJoints';
import { clipConvex } from './bodies';
import type { BodyFace } from './bodies';
import { splitRegion, taperFields, touchedRegion } from './angleCuts';
import type { AngleConflict, TaperConflict } from './angledRefusal';
import { SNAP_INCHES, axisFrame, boardExtents, spanToWorldOffset } from './geometry';
import { localToDir } from './taperWorld';
import { leans } from './lean';
import { partBounds } from './worldBounds';
import { LEVEL_EPS, levelFaces, overlapArea, worldBodyFaces, type LevelFace } from './leanContacts';
import { REST_AREA, TOUCH } from './checkTolerances';
import { builtTenons, innerShoulderAt } from './roundTenons';
import { builtRectTenons, rectTenonCorners } from './rectTenons';
import { builtDovetails, dovetailJStrips, dovetailLayout, dovetailRun, dovetailSpan, jointLineOf } from './dovetails';
import { carriesJLips } from './dovetailModel';
import { uvDims, wasteBounds } from './curves';
import { tenonJoints, tenonMeetsBore, withoutTenon, type TenonJoint } from './tenonJoints';
import { dowelJoints, type DowelJoint } from './dowelJoints';
import { mortiseJoints, withoutRectTenon, type MortiseJoint } from './mortiseJoints';
import { biscuitJoints, splineJoints, type BiscuitJoint, type SplineJoint } from './splines';
import { hasMiterSlots, miterSlotsOf } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { biscuitSlotsOf, hasBiscuitSlots } from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { faceSlotCheckNote } from './biscuitText';
import { slotFaultNote } from './splineText';
import { keyJoints, type KeyJoint } from './keyedMiters';
import { hasLooseCandidates, looseTenonJoints, type LooseJoint } from './looseTenons';
import { hasMiterKeys, miterKeysOf } from './miterKeys';
import { camJoints } from './camJoint';
import { miterKeyFaults } from './miterKeyFaults';
import { keyFaultNote } from './keyText';
import { floorToTick, formatLength, formatMm, isMetric, type Units } from '../units/length';
import { tipDensities } from './weight';
import { catalogOf } from './materials';

/**
 * The checks a generated design is held to (spec §4.3). Pure, against the
 * rounded and migrated boards — the exact values that will be stored.
 *
 * Messages are written FOR THE MODEL, in decimal inches, naming parts by
 * their STORED (post-dedupe) names and the axis involved, so they are
 * actionable. The Joinery and Refine dialogs show them too, so in a METRIC
 * project a message with a length also carries `shown`, the same words with
 * the lengths in mm (0.1 mm: a fault's size can sit under a whole mm; fu 355) —
 * the → units edge. An imperial violation carries no `shown`: byte-for-byte as
 * before (inv 52). The display units are a parameter, not read off the checked
 * document alone, because Refine checks the model's (imperial) conversion of a
 * metric project.
 *
 * `hangs` (fu 165): every part off the floor must be held: resting, between, or lapped (inv 39).
 * `tips` (fu 165): the grounded parts' volume-weighted centre of mass sits at least min(1in, s/4) inside the floor footprint's hull.
 *
 * Overlap is measured between SOLIDS (invariant 38): a cut explains an overlap by
 * removing the stock. Do not raise TOUCH to make joints pass.
 * Contacts, grounding and the tip footprint read `contactSolids` (an angled part counts only where it is flat; a sloped face
 * is never a contact); overlap stays on `worldSolids` except for a pair with an angled part, measured on real bodies (fu 302);
 * the tip check weighs an angled part by its real bodies (`partMass`, fu 303).
 *
 * A LEANING part (splayed legs spec §7) is extended onto, never weakened: its box is its real bounds (`partBounds`, R2),
 * its overlap and weight read its leaned bodies, and it touches only by RESTING — a level face of it on a level face of
 * the other part (`LeanView`). Every unleaned pair takes the code above untouched, and a lean-free document never builds
 * the view (inv 39's PROHIBITION stands as written).
 *
 * A ROUND TENON (round tenons spec §5.2) seated in a matching bore (`tenonJoints`, the first exception to "holes are ignored
 * by every check", inv 38) is a JOINT: its round wood is not measured against its socket's part (`withoutTenon`, that pair
 * only — the shoulder still is), it connects its two parts in the grounding walk, and it holds both (`isHeld`'s clause
 * (d), joined: a full alternative to (a)–(c), for any part, leaning or not, by a partner still grounded without it). A
 * part with a BUILT tenon is measured on its real bodies (`realBodied`; one whose tenons are all faulted checks as its
 * tenon-free twin), and a built tenon's wood, its tip disc included, is never a contact anywhere: not a rest, not the
 * floor, not grounding's `connected`, not the tip footprint — an unleaned part reads `contactRegions` (trimmed to the
 * shoulders; its floor test too, `stands`), a leaning one `checkedLevelFaces` (its bodies cut at the shoulders). So a part
 * standing only on a foot tenon's tip is not on the floor. A tenon-free document scans for tenons once and takes every path
 * above unchanged.
 *
 * A CURVED part (AI-curves spec §2.1, §2.2) is measured on its real bodies too (`realBodied`): its overlap and weight read
 * the wood its curves leave, and its contacts lose each curve's waste bounding box, over the true arcs and through its
 * whole depth (`contactRegions`), so neither a curved face nor the air an arch leaves is ever a contact. Its floor test reads
 * the same flat wood (`stands`, B3): a bow or a full-length arch on its bottom edge is not on the floor. A curve-free
 * document takes every path above unchanged.
 *
 * A DOWEL JOINT (aprons spec §5.1: two or more dowel pairs between two parts, `dowelJoints`) is the SECOND exception to
 * "holes are ignored": it joins its two parts in `partners` beside the tenon joint — the grounding walk's `joint` and
 * `isHeld`'s clause (d), only toward the floor — and nothing else. Bodies stay hole-free, so overlap, contact, footprint
 * and weight do not change. A dowel-free document passes `partners` and `joint` exactly as before.
 *
 * A RECT TENON seated in a matching mortise (apron tenons spec §5.1, `mortiseJoints`) is the THIRD exception: ONE seated
 * tenon joins its two parts in `partners` (clause (d), only toward the floor; the walk's `joint`), and its wood is not
 * measured against its mortise's part ONLY (`withoutRectTenon`, that pair's bodies cut at the shoulder). Every BUILT rect
 * tenon, seated or not, is trimmed out of `contactRegions` at its shoulder's innermost corner and out of
 * `checkedLevelFaces` at its shoulder, so its wood, its cheeks' and shoulders' waste and its tip are never a contact, and a
 * part with one stands on that trimmed wood (`stands`). A document with no built rect tenon takes every path as before.
 *
 * A SPLINE JOINT (splined miters spec §6: matched fault-free miter slots on two parts' coinciding miter faces, `splineJoints`)
 * is the FOURTH exception: ONE pair joins its two parts in `partners` (clause (d), only toward the floor; the walk's `joint`)
 * and nothing else. A slot is hole-like and the spline no body, so overlap, contact, footprint and weight do not change. A
 * slot's KEPT faults are listed, one `slot-fault` per slot and fault kind (spec §9, as `hole-fault`), after every other
 * check. A slot-free document scans once and takes every path as before.
 *
 * A SLIDING DOVETAIL (sliding dovetails spec S4, `slidingJointsOf`: a tail in its undercut socket) joins its two parts in `partners` on the
 * same terms (clause (d), only toward the floor; the walk's `joint`). Its wood needs no exemption: tail and socket partition it, and both
 * parts are `realBodied`.
 *
 * A KEY JOINT (keyed miters spec §6: matched fault-free key kerfs on two parts' coinciding miter faces, `keyJoints`) is the
 * FIFTH exception, on the spline joint's terms: ONE pair joins its two parts in `partners` (clause (d), only toward the floor;
 * the walk's `joint`) and nothing else. A kerf's KEPT faults are listed, one `key-fault` per kerf and fault kind, after the
 * slot faults. A key-free document scans once and takes every path as before.
 */
export type ViolationKind = 'too-small' | 'overlap' | 'unsupported' | 'too-large' | 'too-many-parts' | 'hangs' | 'tips' | 'angle-joint' | 'feature-turned' | 'hole-fault' | 'band-fault' | 'profile-fault' | 'curve-fault' | 'slot-fault' | 'key-fault';
export interface Violation {
  kind: ViolationKind;
  message: string;
  parts: string[];
  /** The person's copy when it differs from `message` (a metric project's lengths in mm; fu 355). */
  shown?: string;
}
/** The text a dialog shows for a violation. */
export const shownText = (v: Violation) => v.shown ?? v.message;
export interface DesignLimits { width: number | null; depth: number | null; height: number | null; maxParts: number }

/** `TOUCH` and `REST_AREA` live in the leaf `checkTolerances.ts` (no import cycle through here); re-exported. */
export { TOUCH, REST_AREA };
export const MIN_SIDE = 1 / 8;

const AXES = ['X', 'Y', 'Z'] as const;
const inches = (v: number) => `${+v.toFixed(3)}in`;

/** Writes a length into a message. */
type Len = (v: number) => string;
/** `message` with lengths in inches; `shown` with them in mm when `display` is metric (and the text differs). */
function worded(display: Units, text: (len: Len) => string): { message: string; shown?: string } {
  const message = text(inches);
  if (!isMetric(display)) return { message };
  const shown = text((v) => formatMm(v, 1));
  return shown === message ? { message } : { message, shown };
}

export interface Box { name: string; min: number[]; max: number[] }

/** Length of the shared span on one axis; negative is a gap. */
const shared = (a: Box, b: Box, i: number) => Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i]);

/**
 * Connected for support: no gap wider than TOUCH on any axis, and real
 * shared span (> TOUCH) on at least two. Face contact and interpenetration
 * both qualify; EDGE contact (shared span on one axis only) does not — a box
 * balanced on another's edge is a defect to report, not a joint.
 */
const connected = (a: Box, b: Box) => {
  const s = [0, 1, 2].map((i) => shared(a, b, i));
  return s.every((v) => v >= -TOUCH) && s.filter((v) => v > TOUCH).length >= 2;
};

const distance = (a: Box, b: Box) =>
  Math.hypot(...[0, 1, 2].map((i) => Math.max(0, -shared(a, b, i))));

/** Coverage a side face needs, on BOTH faces of a pair, to hold a part between two others (fu 165). */
export const HELD_COVERAGE = 0.5;

/** Builder's copy (round tenons spec §5.2): an overlap where a tenon runs where a socket is that does not fit it. */
export const TENON_HINT = ' — its round tenon doesn\'t match the socket there';

/** Inches the centre of mass must sit inside the floor footprint; shrinks to s/4 for a footprint under 4in across (fu 165). */
export const TIP_MARGIN = 1;

type P2 = [number, number];
/** Andrew's monotone chain, counter-clockwise in (x, z); collinear points dropped. */
function hull(points: P2[]): P2[] {
  const ps = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: P2[]) => {
    const h: P2[] = [];
    for (const p of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...half(ps), ...half([...ps].reverse())];
}

/**
 * STABLE (fu 165): the volume-weighted centre of mass of the GROUNDED parts
 * must sit at least min(TIP_MARGIN, s/4) inside the convex hull of the
 * on-the-floor parts' plan corners. Floating parts are left out — they are
 * already `unsupported`, and one fault gets one report.
 */
function tipsMessage(boxes: Box[], grounded: Set<number>, onFloor: (i: number) => boolean, footprint: (i: number) => Box[], mass: (i: number) => { v: number; c: number[] } | null, density: ReadonlyMap<number, number> | null = null): ((len: Len) => string) | null {
  const floor = boxes.flatMap((_, i) => (onFloor(i) ? footprint(i) : []));
  if (floor.length === 0) return null;
  let vol = 0, cx = 0, cz = 0;
  for (const i of grounded) {
    // An angled part weighs its real solid (fu 303); every other part its box, by the same arithmetic as before.
    const real = mass(i);
    if (real) {
      // A part its cuts consumed has no wood and no weight (its centre would be NaN and poison the sum).
      if (real.v > 0) {
        // Mixed densities (fu 525): the part's wood times its density; otherwise its volume, as before.
        const w = density ? real.v * density.get(i)! : real.v;
        vol += w;
        cx += w * real.c[0]!;
        cz += w * real.c[2]!;
      }
      continue;
    }
    const b = boxes[i];
    const box = (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
    const v = density ? box * density.get(i)! : box;
    vol += v;
    cx += v * (b.min[0] + b.max[0]) / 2;
    cz += v * (b.min[2] + b.max[2]) / 2;
  }
  const c: P2 = [cx / vol, cz / vol];
  const h = hull(floor.flatMap((b): P2[] => [
    [b.min[0], b.min[2]], [b.max[0], b.min[2]], [b.max[0], b.max[2]], [b.min[0], b.max[2]],
  ]));
  if (h.length < 3) {
    return () => 'The piece would tip: its centre of mass is not over a usable footprint. Widen the base or move weight inward.';
  }
  const xs = h.map((p) => p[0]);
  const zs = h.map((p) => p[1]);
  const s = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  const m = Math.min(TIP_MARGIN, s / 4);
  let d = Infinity;
  let normal: P2 = [1, 0];
  h.forEach((a, k) => {
    const b = h[(k + 1) % h.length];
    const ex = b[0] - a[0], ez = b[1] - a[1];
    const len = Math.hypot(ex, ez);
    const dist = (ex * (c[1] - a[1]) - ez * (c[0] - a[0])) / len; // + inside (CCW: interior on the left)
    if (dist < d) { d = dist; normal = [ez / len, -ex / len]; }   // outward = right of the edge
  });
  if (d >= m) return null;
  const dir = Math.abs(normal[0]) >= Math.abs(normal[1])
    ? `${normal[0] >= 0 ? '+' : '-'}X`
    : `${normal[1] >= 0 ? '+' : '-'}Z`;
  return (len) => `The piece would tip toward ${dir}: its centre of mass is ${len(Math.abs(d))} ${d >= 0 ? 'inside' : 'beyond'} the edge of what touches the floor; keep it at least ${len(m)} inside. Widen the base or move weight inward.`;
}

/**
 * The parts connected to the floor through touching parts, optionally with one part removed from the design. The ONE
 * grounding walk (inv 39): with a `lean` view, a pair with a leaning part is joined only when one RESTS on the other and a
 * leaning part starts the walk only from a level foot on the floor (splayed legs §7.2); every other pair and part is
 * judged exactly as without it. `joint` adds the seated-tenon pairs (round tenons §5.2); `stands`, when given, is each
 * part's floor test on its tenon-trimmed wood (a built tenon is never a contact) or, for a curved part, its flat wood (AI-curves
 * spec B3), replacing the box's.
 */
function groundedSet(boxes: Box[], touching: Box[][], tapered: boolean[], skip: number | null = null, lean: LeanView | null = null, joint: ((i: number, j: number) => boolean) | null = null, stands: readonly boolean[] | null = null, skip2: number | null = null): Set<number> {
  const plain = (i: number, j: number) => (tapered[i] || tapered[j]
    ? touching[i].some((a) => touching[j].some((b) => connected(a, b)))
    : connected(boxes[i], boxes[j]));
  const touches = lean
    ? (i: number, j: number) => (lean.leaning[i] || lean.leaning[j] ? lean.rests(i, j) > 0 || lean.rests(j, i) > 0 : plain(i, j))
    : plain;
  // Round tenons §5.2: a seated tenon connects its two parts, asked BEFORE the leaning rule, so a leaning part is connected
  // by its joint too. No tenon in the document: `joint` is null and the walk is exactly as before.
  const joined = joint ? (i: number, j: number) => joint(i, j) || touches(i, j) : touches;
  const grounded = new Set<number>();
  const queue = boxes.flatMap((b, i) => (i !== skip && i !== skip2 && (lean ? lean.floor[i] : stands ? stands[i] : b.min[1] <= TOUCH) ? [i] : []));
  queue.forEach((i) => grounded.add(i));
  while (queue.length) {
    const i = queue.shift()!;
    boxes.forEach((_, j) => {
      if (j !== skip && j !== skip2 && !grounded.has(j) && joined(i, j)) {
        grounded.add(j);
        queue.push(j);
      }
    });
  }
  return grounded;
}

/** One face contact ON a box: which face (axis, side), who touches it, over what area. `rest`: a RESTING contact of a pair
 *  with a leaning part (splayed legs §7.2; always axis 1), which only clause (a) of `isHeld` reads. */
/** A face contact. `lo`/`hi`: the shared rectangle's extents on all three axes (on `axis` both are the face plane) — absent on a
 *  leaning part's rest (`addRests`, an area only), which the sliver rule never judges (fu 879 S1). */
interface Contact { other: number; axis: number; side: -1 | 1; area: number; rest?: true; lo?: number[]; hi?: number[] }

/**
 * Face contacts per box: face planes coincide within TOUCH on one axis, and
 * the shared span is > TOUCH on BOTH others. Disjoint from overlap BY
 * DEFINITION — coincident planes mean a shared span <= TOUCH on that axis —
 * so an interpenetrating pair is never a contact here.
 */
function contactsOf(boxes: Box[]): Contact[][] {
  return solidContactsOf(boxes.map((b) => [b]));
}

/**
 * Face contacts between parts, measured between their SOLIDS (spec §6.3): a
 * seated tenon's box interpenetrates its leg's box, but its solid does not, so
 * only solids can say what is touching what. Aggregated per part — any solid of
 * i against any solid of j (i !== j); solids of the SAME part are ignored.
 * A cut-free part has one solid, equal to its box, so this is `contactsOf`'s
 * old behaviour exactly.
 */
function solidContactsOf(solids: Box[][]): Contact[][] {
  const out: Contact[][] = solids.map(() => []);
  solids.forEach((as, i) => {
    solids.forEach((bs, j) => {
      if (i === j) return;
      for (const a of as) for (const b of bs) {
        for (const axis of [0, 1, 2]) {
          const [p, q] = [0, 1, 2].filter((k) => k !== axis);
          const sp = shared(a, b, p);
          const sq = shared(a, b, q);
          if (sp <= TOUCH || sq <= TOUCH) continue;
          const rect = (plane: number) => {
            const lo = [0, 1, 2].map((k) => (k === axis ? plane : Math.max(a.min[k], b.min[k])));
            const hi = [0, 1, 2].map((k) => (k === axis ? plane : Math.min(a.max[k], b.max[k])));
            return { lo, hi };
          };
          if (Math.abs(a.min[axis] - b.max[axis]) <= TOUCH) out[i].push({ other: j, axis, side: -1, area: sp * sq, ...rect(a.min[axis]) });
          else if (Math.abs(a.max[axis] - b.min[axis]) <= TOUCH) out[i].push({ other: j, axis, side: 1, area: sp * sq, ...rect(a.max[axis]) });
        }
      }
    });
  });
  return out;
}

/** Fraction of one face of `b` covered by its contacts, capped at 1. */
function coverage(b: Box, cs: Contact[], axis: number, side: -1 | 1): number {
  const [p, q] = [0, 1, 2].filter((k) => k !== axis);
  const face = (b.max[p] - b.min[p]) * (b.max[q] - b.min[q]);
  const touched = cs.filter((c) => c.axis === axis && c.side === side).reduce((s, c) => s + c.area, 0);
  return Math.min(1, touched / face);
}

/**
 * HELD (fu 165, inv 39): (a) something under it, (b) both faces of the X or Z
 * pair covered >= HELD_COVERAGE, or (c) a contact on a broad face (normal to its
 * smallest extent; ties all count). HELD WITHOUT ME (D6, code review R8): in the
 * outer test, (a)'s part below counts only when it reaches the floor without this
 * part, and (c)'s SIDE lap only under the top-face clause's own guard below; the
 * inner one-level test keeps both unguarded. On the TOP (+Y) broad face a contact counts
 * only when the part above is held WITHOUT this part: it is on the floor, or it
 * meets (a), (b) or (c) using its own contacts with this part removed, one level
 * only (in that inner test a +Y contact never counts, so there is no recursion).
 * It must also still be connected to the floor with this part removed from the
 * design (the grounding walk, skipping this part): otherwise a box, or two lapped
 * uprights, standing on a hanging shelf hold each other and so "hold" the shelf,
 * when without the shelf they connect to nothing.
 * Why: cleats and battens screwed up under a seat are real construction, but a
 * crate sitting on a shelf is held only by the shelf, so it must not hold the
 * shelf up. (c) is what lets a backrest or an apron screwed to a post's face
 * pass; coverage, not two-sidedness, is what catches the workbench shelf: it
 * touched legs on BOTH ends, 19% each.
 * (d) JOINED (round tenons spec §5.2): a seated tenon joins its part and its socket's part (`partners`, either way round;
 * a dowel joint, aprons spec §5.1, joins its two parts the same way),
 * and either is held by the other (`without` excluded, as for every clause) — but only when that partner reaches the
 * floor without `i` (`groundedWithout(i)`, the top-face clause's own guard), so two parts never hold each other up off
 * the ground. HELD WITHOUT ME THROUGH A JOINT (N1-d, code review R8b, T7g amended): in the outer test, not by a partner held
 * ONLY through this part (held with it, not without it, one level); a partner that hangs anyway still holds (the peg in a
 * hanging shelf is not blamed). When D6's side lap or (d) asks the inner test (`innerTop`), a top contact counts if the part
 * above reaches the floor without both parts and is held without the partner (R8b: the cleat under a top). A full alternative to (a)–(c), for any part,
 * leaning or not, with no coverage threshold (that belongs to the contact clauses). It is ADDED: (a), (b), (c), the
 * coverage threshold and both halves of the top-face clause run exactly as before (inv 39's PROHIBITION).
 */
/** `isHeld`'s clauses for part `i`, as predicates (fu 879: ONE decision, read by `isHeld` and by `holdingContacts`). */
function heldClauses(i: number, boxes: Box[], contacts: Contact[][], without: number | null, allowTop: boolean, groundedWithout: (skip: number, also?: number | null) => Set<number>, lean: LeanView | null, partners: readonly number[][] | null, stands: readonly boolean[] | null, innerTop: boolean) {
  const b = boxes[i];
  const all = without === null ? contacts[i] : contacts[i].filter((c) => c.other !== without);
  // D6 (code review N1, R8): held WITHOUT me. In the OUTER test (`allowTop`) a part under it counts only when it reaches the
  // floor without this part — the walk's seed first, so a part on the floor never builds a walk. A load on a hanging part is
  // that part's fault, so (a) asks no more than this (the crate on the hanging shelf is not blamed). The inner, one-level
  // test keeps (a) and (c) unguarded, as the top-face clause's inner test always has: that is what bounds the recursion.
  const seed = (o: number) => (lean ? lean.floor[o]! : stands ? stands[o]! : boxes[o].min[1] <= TOUCH);
  const rest = (c: Contact) => c.axis === 1 && c.side === -1 && (!allowTop || seed(c.other) || groundedWithout(i).has(c.other));
  // (d), above the leaning rule: a leaning part is held by a joint too. Only by a partner still grounded WITHOUT this part
  // (ruling T7g, the top-face clause's guard): a peg seated in a hanging shelf holds nothing up. N1-d (code review R8b, T7g
  // amended): in the OUTER test a partner does not hold this part when the partner is held ONLY THROUGH it — held with it
  // but not without it, each one level (the inner test) — so two parts joined to each other, and to nothing that holds
  // them, hold neither up. A partner that hangs WITH this part too is its own fault and still counts (one fault, one
  // report: the peg in the hanging shelf is not blamed, as (a)'s load is not). The partner may lean: its floor test is
  // the walk's seed. The inner test keeps (d) as it was, which bounds the recursion.
  // `innerTop` (R8b, the cleat under a top) only on the held-WITHOUT test: the hangs-anyway test keeps the plain inner test,
  // which can only exempt more, never flag more.
  const heldWith = (o: number, w: number | null) => isHeld(o, boxes, contacts, w, false, groundedWithout, lean, partners, stands, w !== null);
  const joined = () => !!partners && partners[i]!.some((o) => o !== without && groundedWithout(i).has(o)
    && (!allowTop || seed(o) || heldWith(o, i) || !heldWith(o, null)));
  // Splayed legs §7.2: a leaning part is held only by resting (a); "between" and "lapped" never apply to it, and a pair
  // with a leaning part touches only by resting, so its contacts never feed (b) or (c) of an unleaned part.
  const leaning = !!lean?.leaning[i];
  const cs = lean ? all.filter((c) => !c.rest) : all;
  const between = () => [0, 2].some((axis) => coverage(b, cs, axis, -1) >= HELD_COVERAGE && coverage(b, cs, axis, 1) >= HELD_COVERAGE);
  const ext = [0, 1, 2].map((k) => b.max[k] - b.min[k]);
  const thin = Math.min(...ext);
  // `o` never leans here (a leaning part's contacts are rests, filtered out above), so its box is its floor test — its
  // trimmed wood when it has a built tenon or a curve (`stands`, ruling T7f and the curved-part floor test).
  const heldWithoutMe = (o: number, top = false) => (stands ? stands[o]! : boxes[o].min[1] <= TOUCH) || (groundedWithout(i).has(o) && isHeld(o, boxes, contacts, i, false, groundedWithout, lean, partners, stands, top));
  const lap = (c: Contact): boolean => {
    if (ext[c.axis] - thin > 1e-9) return false;
    // D6: a SIDE lap counts, in the outer test, only when the part lapped is held without this one — the top-face clause's
    // own guard. A lap is symmetric (each broad face touches the other), so unlike a rest it cannot say which part carries
    // which: two panels lapped to each other hold neither up (fu 176's mutual lap).
    if (!(c.axis === 1 && c.side === 1)) return !allowTop || heldWithoutMe(c.other, true);
    // The inner test, when D6's side lap or N1-d's joint asks it (`innerTop`; R8b, the user's option 1, 2026-11-24): a TOP
    // contact counts when the part above reaches the floor without BOTH this part and the outer one and is itself held
    // without this part by the inner test with no top contact — bounded, two levels at most. A cleat screwed up under a
    // held table top so holds a strip glued to its side or a block dowelled up into it. The top-face clause's own inner
    // test (`innerTop` false) is exactly as before: a crate wedged under a held cap still holds no shelf (one level only).
    if (!allowTop) return innerTop && (seed(c.other) || (groundedWithout(i, without).has(c.other) && isHeld(c.other, boxes, contacts, i, false, groundedWithout, lean, partners, stands)));
    return heldWithoutMe(c.other);
  };
  return { all, cs, rest, joined, leaning, between, lap };
}

function isHeld(i: number, boxes: Box[], contacts: Contact[][], without: number | null, allowTop: boolean, groundedWithout: (skip: number, also?: number | null) => Set<number>, lean: LeanView | null, partners: readonly number[][] | null, stands: readonly boolean[] | null, innerTop = false): boolean {
  const k = heldClauses(i, boxes, contacts, without, allowTop, groundedWithout, lean, partners, stands, innerTop);
  if (k.all.some(k.rest)) return true;
  if (k.joined()) return true;
  if (k.leaning) return false;
  if (k.between()) return true;
  return k.cs.some(k.lap);
}

/** The sliver rule's ratio (fu 879 S1): a part held only by contacts may run at most this many times its support's length past
 *  it, on each horizontal axis. */
const SLIVER_RATIO = 3;

/**
 * The contacts the OUTER test's (a) and (c) accept for part `i` (fu 879 S1; the same predicates as `isHeld`, `heldClauses`), only
 * those with a part `within` accepts when given; `other` is true when (b) or (d) holds `i` (then the sliver rule never applies).
 */
function holdingContacts(i: number, boxes: Box[], contacts: Contact[][], groundedWithout: (skip: number, also?: number | null) => Set<number>, lean: LeanView | null, partners: readonly number[][] | null, stands: readonly boolean[] | null, within: ((o: number) => boolean) | null): { contacts: Contact[]; other: boolean } {
  const k = heldClauses(i, boxes, contacts, null, true, groundedWithout, lean, partners, stands, false);
  const ok = (c: Contact) => within === null || within(c.other);
  const held = [...k.all.filter((c) => ok(c) && k.rest(c)), ...(k.leaning ? [] : k.cs.filter((c) => ok(c) && !k.rest(c) && k.lap(c)))];
  return { contacts: held, other: k.joined() || (!k.leaning && k.between()) };
}

/**
 * The sliver rule (fu 879 S1): on each horizontal axis (X, then Z) the footprint is the hull of the holding contacts that LIE
 * ALONG it (`c.axis !== axis`); the part fails when its larger overhang past the footprint is more than `SLIVER_RATIO` times the
 * footprint's length AND its centre lies outside the footprint there (amended). An axis no holding contact lies along is not judged;
 * the vertical never is. Null when it passes, or when a
 * holding contact has no rectangle (a leaning part's rest: never judged). `other`: the holding contact of largest area.
 */
/**
 * The centre the sliver rule judges (fu 879 S1, second amendment): part `i` with everything it ALONE carries — a part resting on
 * it whose every contact is with `i`, with a part already carried, or with a part resting on it — weighted by box volume.
 */
function carriedCentre(i: number, boxes: Box[], contacts: Contact[][]): { centre: number[] } {
  const carried = new Set<number>([i]);
  for (let grew = true; grew;) {
    grew = false;
    for (const k of carried) {
      for (const c of contacts[k]!) {
        const j = c.other;
        if (carried.has(j) || !(c.axis === 1 && c.side === 1)) continue;   // j rests on k
        const above = (d: Contact) => d.axis === 1 && d.side === 1;
        if (contacts[j]!.every((d) => carried.has(d.other) || above(d))) { carried.add(j); grew = true; }
      }
    }
  }
  const vol = (b: Box) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
  const total = [...carried].reduce((s, k) => s + vol(boxes[k]!), 0);
  return { centre: [0, 1, 2].map((a) => [...carried].reduce((s, k) => s + vol(boxes[k]!) * (boxes[k]!.min[a] + boxes[k]!.max[a]) / 2, 0) / total) };
}

function sliverFault(b: Box, holding: Contact[], carried: { centre: number[] }): { axis: 0 | 2; s: number; o: number; other: number } | null {
  if (holding.length === 0 || holding.some((c) => !c.lo || !c.hi)) return null;
  const biggest = holding.reduce((x, y) => (y.area > x.area ? y : x));
  for (const axis of [0, 2] as const) {
    const along = holding;   // every holding contact is horizontal here (a vertical lap is never judged): each lies along X and Z
    const lo = Math.min(...along.map((c) => c.lo![axis]!));
    const hi = Math.max(...along.map((c) => c.hi![axis]!));
    const s = hi - lo;
    const o = Math.max(lo - b.min[axis], b.max[axis] - hi);
    // Amended (the user's ruling, 2026-11-30): only a part whose centre lies past its support there — a balanced top on a
    // narrow spine does not fall (the tip check judges balance).
    const centre = carried.centre[axis]!;
    if ((centre < lo || centre > hi) && o > SLIVER_RATIO * s) return { axis, s, o, other: biggest.other };
  }
  return null;
}

function hangsMessage(i: number, boxes: Box[], contacts: Contact[][], groundedWithout: (skip: number, also?: number | null) => Set<number>, lean: LeanView | null, partners: readonly number[][] | null, stands: readonly boolean[] | null, display: Units): { message: string; shown?: string } | null {
  if (isHeld(i, boxes, contacts, null, true, groundedWithout, lean, partners, stands)) return null;
  const b = boxes[i];
  const cs = contacts[i];
  const pairs = [0, 2].map((axis) => ({ axis, lo: coverage(b, cs, axis, -1), hi: coverage(b, cs, axis, 1) }));

  // The pair closest to passing: larger smaller-coverage; a tie keeps X.
  const best = Math.min(pairs[1].lo, pairs[1].hi) > Math.min(pairs[0].lo, pairs[0].hi) ? pairs[1] : pairs[0];
  const who = [...new Set(cs.filter((c) => c.axis === best.axis).map((c) => c.other))].sort((x, y) => x - y);
  const by = who.length ? ` (by ${who.map((k) => boxes[k].name).join(', ')})` : '';
  const pct = (v: number) => Math.floor(100 * v + 1e-9);
  // D6: a part can now fail with something under it, or lapped to its broad face, when that part is held only through it.
  // Say so; a part that failed before D6 had neither, so its sentence is as before.
  const names = (ks: number[]) => [...new Set(ks)].sort((x, y) => x - y).map((k) => boxes[k].name).join(', ');
  const under = cs.filter((c) => c.axis === 1 && c.side === -1).map((c) => c.other);
  const ext = [0, 1, 2].map((k) => b.max[k] - b.min[k]);
  const thin = Math.min(...ext);
  const lapped = [...new Set(cs.filter((c) => !c.rest && c.axis !== 1 && ext[c.axis] - thin <= 1e-9).map((c) => c.other))];
  const below = under.length ? `${names(under)}, under it, ${new Set(under).size > 1 ? 'reach' : 'reaches'} the floor only through ${b.name}` : 'nothing is under it';
  const lap = lapped.length ? ` ${names(lapped)}, on its broad face, ${lapped.length > 1 ? 'are' : 'is'} not held without ${b.name}.` : '';
  // N1-d: a part can now fail with a joint partner that reaches the floor without it; name it, unless the lap already does.
  // A part that failed before had no such partner (it was held by it), so its sentence is as before.
  const joined = partners ? [...new Set(partners[i]!.filter((o) => groundedWithout(i).has(o) && !lapped.includes(o)))] : [];
  const join = joined.length ? ` ${names(joined)}, joined to it, ${joined.length > 1 ? 'are' : 'is'} not held without ${b.name}.` : '';
  // fu 439: a LEANING part is held only by resting on a level face or by a joint (inv 39), so covered sides, "between" and a
  // broad face never apply to it: say what does. Its foot is not level (it rocks on an edge), or it stops short of the floor
  // (Level the ends brings a foot down to the floor, `levelPlan`'s `e_f`), or what is under it reaches the floor only through it.
  if (lean?.leaning[i]) {
    const foot = lean.footY(i);
    return worded(display, (len) => {
      // No level down face is `unlevelled` exactly. The LOWEST face is the gap; every reachable foot has one.
      const why = foot === null ? 'its foot is not level, so it stands on an edge or a corner'
        : under.length ? below
        // A LENGTHENED leaning part keeps its pivot (inv 57), so its level foot sinks through the floor: past TOUCH it is not
        // standing, and the distance is below, never a negative gap. Level the ends raises it back (`levelPlan`'s `e_f` < 0).
        : foot < 0 ? `its foot runs ${len(-foot)} below the floor`
        : `its foot stops ${len(foot)} short of the floor, with nothing under it`;
      return `${b.name} is not held: it leans, and ${why}. A leaning part is held only by resting on a level face or by a joint.${join} Level the ends to bring its foot flat on the floor, rest it on a part below, or join it to a part that is held.`;
    });
  }
  return { message: `${b.name} is not held: ${below}, and its ${AXES[best.axis]} sides are covered ${pct(best.lo)}% and ${pct(best.hi)}%${by}; each needs ${pct(HELD_COVERAGE)}%.${lap}${join} Rest it on a part below, fit it between two parts that cover its sides, or fasten its broad face to another part.` };
}

const boxesOf = (doc: FlatDocument): Box[] => doc.boards.map((b) => {
  const e = boardExtents(b);
  return { name: b.name, min: [...b.position], max: b.position.map((p, i) => p + e[i]) };
});

/** One local box in world space: invariant 2's mapping, the ONE home (worldSolids and worldBodies use it). */
export function worldBox(b: Board, s: Region): Box {
  const frame = axisFrame(b);
  const spans = [0, 1, 2].map((i) => spanToWorldOffset(b, i, s[frame[i]!.dim]));
  return { name: b.name, min: spans.map(([lo], i) => b.position[i]! + lo), max: spans.map(([, hi], i) => b.position[i]! + hi) };
}

/**
 * A part's SOLIDS in world space — invariant 2's mapping, position plus the
 * local span on the dimension each axis shows, reflected on any axis the turn
 * reverses (spanToWorldOffset). NOT solidWorldBox, which is
 * centre-relative (the snapPoints.ts per-file rule in docs/module-map.md
 * warns about exactly this). Exported as the ONE home of this mapping:
 * joinery's blockers judge the same solids (fu 203).
 * Boxes: rectangular cuts only, angle cuts ignored — `drawing.ts`'s `worldBodies` adds angle
 * cuts for the drawings (spec §3.5). Overlap and joinery's blockers/trims are measured on these
 * solids; held/hangs contacts, grounding and the tip footprint read `contactSolids` when a part is
 * angled (unangled parts keep these solids for contacts, and their whole boxes for grounding and
 * the footprint). Joinery refuses any angle cut running into a joint (`generate/joints/tapers.ts`).
 */
export function worldSolids(b: Board): Box[] {
  return pocketCells(b).map((s) => worldBox(b, s));
}

/** A part carrying any angle cut: the checks read its real bodies (overlap, weight) and its flat wood (contact). */
export const isAngled = (b: Board): boolean => b.angleCuts.length > 0;

/** A part the checks read on its REAL bodies: angled (fu 302, 303), or with a BUILT round tenon (round tenons spec §5.2: a
 *  box would overstate a tenon as full-section wood and give its shoulder a flat it does not have), or with a BUILT dovetail
 *  (dovetails spec §5.3, the user's ruling: a dovetailed corner's two boxes interpenetrate, its bodies partition it), or
 *  with any curve (AI-curves spec §2.1: a box would claim the wood an arch or a rounded corner removed; every curve is built,
 *  faulted or not, inv 48, so no filter). A part whose tenons or dovetails are all faulted builds none, so it checks exactly
 *  as its plain twin (ruling T7h): `isAngled`. A BUILT rectangular tenon (apron tenons spec §3.2) likewise: a box would claim
 *  the cheeks' and shoulders' waste as wood. An UNDERCUT cut (sliding dovetails spec S2) likewise: a box would claim its wedges. */
export const realBodied = (b: Board): boolean => isAngled(b) || builtTenons(b).length > 0 || builtDovetails(b).length > 0 || b.curves.length > 0
  || builtRectTenons(b).length > 0 || hasUndercut(b);

/**
 * A part's solids AS FAR AS CONTACT CAN TRUST THEM (AI-tapers spec §3.2; AI-angles spec §2), board-local regions.
 * No angle cut: exactly `pocketCells`. Tapers first, unchanged: every pocket cell clipped, along the length, to the
 * stations no taper removes (a side face is trusted only where it is still flat — conservative for the faces beside a
 * sloped one too), plus, at each end a taper runs toward, a zero-thickness slab per cell reaching it, shrunk by each such
 * taper's amount (read through `taperFields`, so a line stored deep-end-last reads as the same taper). Then every miter,
 * bevel and chamfer splits what is left around its touched box (`splitRegion`): a sloped face is never a contact, and
 * nothing a cut removes is ever trusted. The second reader of angle cuts besides `boardBodies` (invariant 48),
 * box-valued, never over-claiming wood. A part with BUILT round tenons (round tenons spec §5.2) is trimmed to its
 * shoulders as a taper's stations are, so its contacts, its connection in the grounding walk, its floor test (`stands`)
 * and its tip footprint all read the shoulder side: a tenon's round wood and its tip are never a contact. (A leaning part
 * touches through `checkedLevelFaces`, trimmed the same way.) Every curve (AI-curves spec §2.2, B8) then splits out its waste's
 * bounding box over the TRUE arcs, through the whole `through` dimension (`curveWaste`): every curved face and all the air
 * are given up, with a little flat wood inside the box, and a waste reaching an edge (every preset) is subtracted exactly. A
 * part with BUILT dovetails (dovetails spec §5.3, the user's
 * ruling 2026-10-27) last: every region is trimmed on each dovetail's `dim` to the wood behind its baseline, then each
 * tail (tails part) or pin and half pin (pins part) adds the box INSCRIBED at its narrowest span on J — a tail's baseline
 * span, a pin's outside-face span — over the dovetail's whole depth and the region's thickness, intersected with every
 * region from before the trim. The angled cheeks are never contacts; a tail's flat underside meets the pin part's wood
 * behind its baseline, and the two parts' inscribed boxes only ever touch. No new kind of support (inv 39 untouched).
 */
export function contactRegions(b: Board): Region[] {
  const cells = pocketCells(b);
  if (!realBodied(b)) return cells;
  const tapers = b.angleCuts.filter((c) => c.kind === 'taper').map((c) => taperFields(c, b)).filter((t) => t.amount > 0);
  const L = b.length;
  let lo = 0;
  let hi = L;
  for (const t of tapers) {
    if (t.end === 'min') lo = Math.max(lo, t.start);
    else hi = Math.min(hi, L - t.start);
  }
  for (const t of builtTenons(b)) {
    if (t.end === 'min') lo = Math.max(lo, innerShoulderAt(b, t));
    else hi = Math.min(hi, innerShoulderAt(b, t));
  }
  // A built RECT tenon (apron tenons §5.1, inv 38): trimmed at its shoulder's INNERMOST stock corner (`rectTenonCorners`' last
  // four, the shoulder face's outer corners; the shoulder plane is affine over the section, so its extremes are corners) —
  // exact on a square shoulder, conservative on an oblique one (the wedge between gives up flat wood, never claims air or the
  // tenon). Seated or not: its wood, its cheeks' and shoulders' waste and its tip are never a contact.
  for (const t of builtRectTenons(b)) {
    const xs = rectTenonCorners(b, t).slice(8, 12).map((p) => p[0]);
    if (t.end === 'min') lo = Math.max(lo, ...xs);
    else hi = Math.min(hi, ...xs);
  }
  let out: Region[] = [];
  for (const r of cells) {
    const l0 = Math.max(r.length[0], lo);
    const l1 = Math.min(r.length[1], hi);
    if (l0 <= l1) out.push({ ...r, length: [l0, l1] });
  }
  for (const end of ['min', 'max'] as const) {
    const here = tapers.filter((t) => t.end === end);
    if (here.length === 0) continue;
    const at = end === 'min' ? 0 : L;
    for (const r of cells) {
      if (r.length[0] > at || r.length[1] < at) continue;
      const slab: Region = { ...r, length: [at, at] };
      for (const t of here) {
        const [a, z] = slab[t.face];
        slab[t.face] = t.from === 'min' ? [Math.max(a, t.amount), z] : [a, Math.min(z, b[t.face] - t.amount)];
      }
      if (slab.width[0] < slab.width[1] && slab.thickness[0] < slab.thickness[1]) out.push(slab);
    }
  }
  for (const c of b.angleCuts) {
    if (c.kind === 'taper') continue;
    const t = touchedRegion(b, c);
    if (t) out = out.flatMap((r) => splitRegion(r, t, c));
  }
  for (const c of b.curves) {
    const w = curveWaste(b, c);
    if (w) out = out.flatMap((r) => splitRegion(r, w.box, w.cut));
  }
  const dovetails = builtDovetails(b);
  if (dovetails.length > 0) out = dovetailContacts(b, dovetails, out);
  return out;
}

/**
 * `contactRegions`' curve step (AI-curves spec §2.2, B8): the curve's waste bounding box (`wasteBounds`, over the TRUE arcs)
 * in board-local terms — a stored coordinate from `max` is `dim − c` — through the whole `through` dimension, with the
 * `splitRegion` reading that subtracts it: `face` and `from` name the edge the box reaches (all three presets reach one, and
 * then the split is exact), `along` the face's other dimension. A box reaching no edge (an inner cut-out, never a preset)
 * is trimmed from the edge it lies nearest, which gives up the wood between too: less contact, never more (B8). Null when
 * the box has no area.
 */
function curveWaste(b: Board, c: CurveCut): { box: Region; cut: Pick<AngleCut, 'face' | 'from' | 'along'> } | null {
  const [u, v] = uvDims(c.through);
  const { lo, hi } = wasteBounds(b, c);
  const local = (k: 0 | 1, dim: Dimension, from: CutFrom): Span => (from === 'min' ? [lo[k], hi[k]] : [b[dim] - hi[k], b[dim] - lo[k]]);
  const su = local(0, u, c.uFrom);
  const sv = local(1, v, c.vFrom);
  if (!(su[0] < su[1] && sv[0] < sv[1])) return null;
  const box = { [c.through]: [0, b[c.through]], [u]: su, [v]: sv } as Region;
  const options = ([[u, v, su], [v, u, sv]] as const).flatMap(([face, along, s]) => [
    { cut: { face, from: 'min' as const, along }, reaches: s[0] <= 0, depth: s[1] },
    { cut: { face, from: 'max' as const, along }, reaches: s[1] >= b[face], depth: b[face] - s[0] },
  ]);
  // An edge the box reaches first (exact), then the shallowest strip; ties keep u's min edge, then max, then v's.
  const best = options.reduce((p, q) => ((q.reaches && !p.reaches) || (q.reaches === p.reaches && q.depth < p.depth) ? q : p));
  return { box, cut: best.cut };
}

/** `contactRegions`' dovetail step (spec §5.3): `regions` trimmed behind every baseline, plus every inscribed tail or pin box
 *  intersected with `regions` (the untrimmed list, so one end's trim never cuts the other end's boxes). Empty pieces drop.
 *  Lips on the edges (lipped fronts spec §3.4, §3.5): the J span is `dovetailSpan`'s (every bound `+ span[0]`), and the wood
 *  behind is SPLIT so no piece meets a J rabbet's air, `[J strip] × [inside face … lap plane]` (the lip's wood beside it is
 *  real wood and stays). Uneven corners (uneven corners spec §3.7): an entry with plain margins adds one box per margin, its
 *  plain wood behind the end over the joint's run. */
function dovetailContacts(b: Board, dovetails: readonly Dovetail[], regions: Region[]): Region[] {
  const meet = (r: Region, q: Partial<Region>): Region | null => {
    const out = { ...r };
    for (const k of ['length', 'width', 'thickness'] as const) {
      const span = q[k];
      if (!span) continue;
      const lo = Math.max(r[k][0], span[0]);
      const hi = Math.min(r[k][1], span[1]);
      if (!(lo < hi)) return null;
      out[k] = [lo, hi];
    }
    return out;
  };
  const behind: Partial<Region> = {};
  for (const d of dovetails) {
    const [lo, hi] = behind[d.dim] ?? [0, b[d.dim]];
    // A lipped pins entry's joint starts `lip` in from the end: the wood behind it is `depth + lip` from the end (`dovetailRun`).
    const run = dovetailRun(d);
    behind[d.dim] = d.end === 'min' ? [Math.max(lo, run), hi] : [lo, Math.min(hi, b[d.dim] - run)];
  }
  let out = regions.flatMap((r) => meet(r, behind) ?? []);
  // The J rabbets' air, from the same entry the geometry builds them from (the first BUILT one carrying J lips).
  const src = dovetails.find(carriesJLips);
  if (src) {
    const J = jointLineOf(src.dim);
    const air: [number, number] = src.outside === 'max' ? [0, b.thickness - src.lap!] : [src.lap!, b.thickness];
    for (const [, lo, hi] of dovetailJStrips(b, src.dim)) {
      const strip: [number, number] = [lo, hi];
      // `r` less the box `strip × air` (every other dimension whole): the part of `r` off the strip on J, and the part on
      // it but off the air on the thickness. Each piece a box; empty ones drop.
      out = out.flatMap((r) => {
        if (!(Math.min(r[J][1], strip[1]) > Math.max(r[J][0], strip[0]) && Math.min(r.thickness[1], air[1]) > Math.max(r.thickness[0], air[0]))) return [r];
        const pieces: Region[] = [];
        if (r[J][0] < strip[0]) pieces.push({ ...r, [J]: [r[J][0], strip[0]] });
        if (r[J][1] > strip[1]) pieces.push({ ...r, [J]: [strip[1], r[J][1]] });
        const on: [number, number] = [Math.max(r[J][0], strip[0]), Math.min(r[J][1], strip[1])];
        if (r.thickness[0] < air[0]) pieces.push({ ...r, [J]: on, thickness: [r.thickness[0], air[0]] });
        if (r.thickness[1] > air[1]) pieces.push({ ...r, [J]: on, thickness: [air[1], r.thickness[1]] });
        return pieces;
      });
    }
  }
  for (const d of dovetails) {
    const J = jointLineOf(d.dim);
    const [j0, j1] = dovetailSpan(b, d);
    const layout = dovetailLayout(j1 - j0, d.count, d.slope, d.pin);
    const N = layout.N;
    const bounds = layout.bounds.map((x) => x + j0);
    // The joint's span along `dim`: from the end (lip 0), or from the shoulder `lip` in (a lipped pins entry: `[E − σ(L + depth),
    // E − σL]`); the lap slab below runs on to the END face over the rabbet's outside strip (lipped fronts spec §3.4).
    const lip = dovetailRun(d) - d.depth;
    const run: [number, number] = d.end === 'min' ? [lip, lip + d.depth] : [b[d.dim] - lip - d.depth, b[d.dim] - lip];
    const w = d.depth / d.slope;
    // Tail k: [bounds[2k+1], bounds[2k+2]] at the end face, narrowest at the baseline. Pin k (half pins k = 0, N):
    // [bounds[2k], bounds[2k+1]], narrowest on the outside face.
    const spans: [number, number][] = d.role === 'tails'
      ? Array.from({ length: N }, (_, k) => [bounds[2 * k + 1]! + w, bounds[2 * k + 2]! - w])
      : Array.from({ length: N + 1 }, (_, k) => [bounds[2 * k]!, bounds[2 * k + 1]!]);
    for (const span of spans) {
      const box: Partial<Region> = { [d.dim]: run, [J]: span };
      for (const r of regions) {
        const m = meet(r, box);
        if (m) out.push(m);
      }
    }
    // Half-blind (half-blind spec §3.4): a pins entry with a lap also keeps its LAP SLAB, solid across all of J from the outside
    // face to the lap plane. A faulted dovetail never reaches here (builtDovetails), so the lap is inside the thickness.
    if (d.role === 'pins' && d.lap !== undefined) {
      const slab: Partial<Region> = {
        [d.dim]: d.end === 'min' ? [0, run[1]] : [run[0], b[d.dim]],
        thickness: d.outside === 'max' ? [b.thickness - d.lap, b.thickness] : [0, d.lap],
      };
      for (const r of regions) {
        const m = meet(r, slab);
        if (m) out.push(m);
      }
    }
    // Uneven corners (uneven corners spec §3.7): the plain wood is real wood. Per margin (Hi's entry only), its J band
    // (`[0, j0]` or `[j1, b[J]]`, the span's complement) × the joint's `run` (baseline to shoulder: the end face when there is no
    // lip) × the whole thickness. A lipped pins entry's end-most `lip` is the end rabbet's air on its inside
    // face (the rabbet runs the whole J) beside the lap strip, which the lap slab above already holds over all of J: so the
    // box stops at the shoulder and the air stays out. An even entry adds nothing.
    for (const band of [
      ...(d.plainMin === undefined ? [] : [[0, j0] as [number, number]]),
      ...(d.plainMax === undefined ? [] : [[j1, b[J]] as [number, number]]),
    ]) {
      const box: Partial<Region> = { [d.dim]: run, [J]: band };
      for (const r of regions) {
        const m = meet(r, box);
        if (m) out.push(m);
      }
    }
  }
  return out;
}

/** `contactRegions` in world space; exactly `worldSolids` for a part with no angle cut, no built round tenon, no built
 *  dovetail and no curve. */
export function contactSolids(b: Board): Box[] {
  if (!realBodied(b)) return worldSolids(b);
  return contactRegions(b).map((s) => worldBox(b, s));
}
const solidBoxesOf = (doc: FlatDocument): Box[][] => doc.boards.map(worldSolids);

type P3 = [number, number, number];
const dot3 = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** The checks' body crossing (the lean included) lives in `leanContacts.ts`, beside the level faces it feeds. */
export { worldBodyFaces };

/** Whether two parts' real bodies share wood past `TOUCH` on every axis: the overlap check's own test (fu 302), less its joints' tenons. Read by `housings.ts` (fu 1240). */
export const bodiesCollide = (a: Board, b: Board): boolean => {
  const qs = worldBodyFaces(b);
  return worldBodyFaces(a).some((p) => qs.some((q) => bodyOverlap(p, q)?.every((v) => v > TOUCH) ?? false));
};

/** The world extents of two convex bodies' intersection, or null when they do not meet in a solid (fu 302). */
function bodyOverlap(p: BodyFace[], q: BodyFace[]): number[] | null {
  let faces = p;
  for (const f of q) {
    // Inside q's face: n·(x − v0) <= 0, i.e. (−n)·x + n·v0 >= 0.
    faces = clipConvex(faces, { n: [-f.n[0], -f.n[1], -f.n[2]], d: dot3(f.n, f.verts[0]!) });
    if (faces.length < 4) return null;
  }
  const vs = faces.flatMap((f) => f.verts);
  return [0, 1, 2].map((k) => Math.max(...vs.map((v) => v[k]!)) - Math.min(...vs.map((v) => v[k]!)));
}

/**
 * A part's volume and world centre for the tip check (fu 303). Unangled and unleaned: its box, by the same arithmetic as before
 * (a notched part still weighs its box). Real-bodied (`realBodied`: angled, tenoned, dovetailed or curved) or leaning: its
 * real (leaned) bodies, each split into tetrahedra from an interior point (the mean of its vertices: a convex body contains
 * it), volumes and centroids summed.
 */
export function partMass(b: Board): { v: number; c: P3 } {
  // A leaning part weighs its leaned bodies (splayed legs §7.1): its box is not where its wood is. A tenoned one its real
  // bodies, the tenon's round wood included (round tenons spec §5.2).
  if (!realBodied(b) && !leans(b)) {
    const e = boardExtents(b);
    return { v: e[0] * e[1] * e[2], c: [0, 1, 2].map((i) => b.position[i]! + e[i]! / 2) as P3 };
  }
  let v = 0;
  const m: P3 = [0, 0, 0];
  for (const faces of worldBodyFaces(b)) {
    const all = faces.flatMap((f) => f.verts);
    const r = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k]!, 0) / all.length) as P3;
    for (const f of faces) {
      const a = f.verts[0]!;
      for (let i = 1; i + 1 < f.verts.length; i += 1) {
        const bb = f.verts[i]!;
        const c = f.verts[i + 1]!;
        const u = [a[0] - r[0], a[1] - r[1], a[2] - r[2]];
        const w1 = [bb[0] - r[0], bb[1] - r[1], bb[2] - r[2]];
        const w2 = [c[0] - r[0], c[1] - r[1], c[2] - r[2]];
        const t = Math.abs(dot3(u, [w1[1]! * w2[2]! - w1[2]! * w2[1]!, w1[2]! * w2[0]! - w1[0]! * w2[2]!, w1[0]! * w2[1]! - w1[1]! * w2[0]!])) / 6;
        v += t;
        for (let k = 0; k < 3; k += 1) m[k] += t * (r[k]! + a[k]! + bb[k]! + c[k]!) / 4;
      }
    }
  }
  return { v, c: [m[0] / v, m[1] / v, m[2] / v] };
}

export interface FaceContact { a: number; b: number; axis: number; side: -1 | 1; area: number }

/** Every face contact once, a < b; `side` is a's touching face (-1 min, +1 max). */
export function faceContacts(doc: FlatDocument): FaceContact[] {
  return contactsOf(boxesOf(doc)).flatMap((cs, a) =>
    cs.filter((c) => c.other > a).map((c) => ({ a, b: c.other, axis: c.axis, side: c.side, area: c.area })));
}

/**
 * What the checks know of the LEANING parts (splayed legs spec §7.2). Built once per check, and only when some part leans,
 * so a lean-free document never builds it and every walk takes today's code (Global Constraints: byte for byte).
 */
interface LeanView {
  /** Per part: it leans (`leans`). */
  leaning: boolean[];
  /** Per part: on the floor. A leaning part by a level DOWN face at |y| <= TOUCH (an edge or a corner on the floor is not
   *  standing: it rocks); any other part by its box, as before (min y <= TOUCH). */
  floor: boolean[];
  /** Per part: a leaning part with no level down face at all (its foot is not cut level): the `unsupported` hint. */
  unlevelled: boolean[];
  /** A leaning part's lowest level DOWN face height (its foot), or null with none: the hangs sentence's gap (fu 439). */
  footY(i: number): number | null;
  /** The plan area by which part i RESTS on part j — a level down face of i within TOUCH in y of a level up face of j —
   *  for a pair with a leaning part; 0 when it does not. */
  rests(i: number, j: number): number;
  /** A leaning part's footprint: its level faces on the floor, as one zero-size box per polygon vertex (so the tip hull is
   *  the feet's own hull, never their bounding boxes'). */
  feet(i: number): Box[];
}

/**
 * A leaning part's level faces AS THE CHECKS TRUST THEM (ruling T7f): `levelFaces`, except that a part with built tenons,
 * round or rectangular, reads its bodies cut at every built tenon's shoulder (`withoutTenon` for a round one,
 * `withoutRectTenon` for a rect one), so a tip never rests, stands or makes a footprint. Local to the checks for the tips:
 * `levelFaces` itself keeps them, which Bore leg sockets finds legs by (`legsUnder`, `staleSocketOf`). The face rule is
 * `levelFaces`' own (unit normal within LEVEL_EPS of ±Y, height the vertices' mean). A round tenon's shoulder is square to
 * a leaning axis, so it is never level; a rect tenon's shoulder takes its end's cut, so on a levelled end it IS level and
 * counts as the part's own wood (its tip, cut away, never does). A CURVED part (AI-curves spec B5) takes the same body path and skips every face
 * tagged with a curve (`BodyFace.curve`): an arc chord that comes out level is a facet of a round, never flat wood, so it
 * never rests or stands. `levelFaces` skips them too since fu 633 (Bore leg sockets and Level the ends read it), so a
 * curved part with no built tenon reads exactly `levelFaces`; this path keeps the skip for the tenon-trimmed bodies. A
 * part with no built tenon of either kind and no curves reads `levelFaces` unchanged.
 */
function checkedLevelFaces(b: Board): LevelFace[] {
  const ts = builtTenons(b);
  const rs = builtRectTenons(b);
  if (ts.length === 0 && rs.length === 0 && b.curves.length === 0) return levelFaces(b);
  let bodies = worldBodyFaces(b);
  for (const t of ts) bodies = withoutTenon(bodies, b, t);
  for (const t of rs) bodies = withoutRectTenon(bodies, b, t);
  const out: LevelFace[] = [];
  for (const body of bodies) {
    for (const f of body) {
      if (f.curve !== undefined) continue;
      const len = Math.hypot(f.n[0], f.n[1], f.n[2]);
      if (!(len > 0) || f.verts.length < 3) continue;
      if (Math.abs(f.n[0] / len) > LEVEL_EPS || Math.abs(f.n[2] / len) > LEVEL_EPS) continue;
      const y = f.verts.reduce((acc, v) => acc + v[1]!, 0) / f.verts.length;
      out.push({ y, up: f.n[1] > 0, poly: f.verts.map((v) => [v[0]!, v[2]!]) });
    }
  }
  return out;
}

/**
 * The view, for `boxes` (a leaning part's its real bounds) and `touching` (an unleaned part's contact solids). An unleaned
 * part's level faces are its contact solids' top and bottom (flat wood only, inv 38); a leaning part's are `levelFaces`.
 */
function leanView(doc: FlatDocument, boxes: Box[], touching: Box[][], leaning: boolean[], stands: readonly boolean[] | null): LeanView {
  const n = boxes.length;
  const faces: (LevelFace[] | undefined)[] = [];
  const facesOf = (k: number): LevelFace[] => {
    let f = faces[k];
    if (!f) {
      f = leaning[k] ? checkedLevelFaces(doc.boards[k]!) : touching[k].flatMap((s): LevelFace[] => {
        const poly: [number, number][] = [[s.min[0], s.min[2]], [s.max[0], s.min[2]], [s.max[0], s.max[2]], [s.min[0], s.max[2]]];
        return [{ y: s.min[1], up: false, poly }, { y: s.max[1], up: true, poly }];
      });
      faces[k] = f;
    }
    return f;
  };
  const onFloor = (f: LevelFace) => !f.up && Math.abs(f.y) <= TOUCH;
  const memo = new Map<number, number>();
  const rests = (i: number, j: number): number => {
    const key = i * n + j;
    let a = memo.get(key);
    if (a === undefined) {
      a = 0;
      // Real bounds that do not come within TOUCH cannot hold faces that do.
      if ([0, 1, 2].every((k) => shared(boxes[i], boxes[j], k) >= -TOUCH)) {
        const ups = facesOf(j).filter((f) => f.up);
        for (const d of facesOf(i)) {
          if (d.up) continue;
          for (const u of ups) {
            if (Math.abs(d.y - u.y) > TOUCH) continue;
            const s = overlapArea(d.poly, u.poly);
            if (s > REST_AREA) a += s;
          }
        }
      }
      memo.set(key, a);
    }
    return a;
  };
  return {
    leaning,
    floor: boxes.map((b, k) => (leaning[k] ? facesOf(k).some(onFloor) : stands ? stands[k]! : b.min[1] <= TOUCH)),
    unlevelled: leaning.map((l, k) => l && !facesOf(k).some((f) => !f.up)),
    footY: (k) => {
      const ys = facesOf(k).filter((f) => !f.up).map((f) => f.y);
      return ys.length > 0 ? Math.min(...ys) : null;
    },
    rests,
    // One zero-size box per foot VERTEX, so the hull of the boxes' corners is exactly the hull of the feet (final review
    // I1): a levelled foot is a parallelogram skewed along the sightline, and its bounding box reaches out where no wood is.
    feet: (k) => facesOf(k).filter(onFloor).flatMap((f) => f.poly.map(([x, z]): Box => ({ name: boxes[k].name, min: [x, f.y, z], max: [x, f.y, z] }))),
  };
}

/** RESTING contacts (splayed legs §7.2) for every pair with a leaning part, added to `contacts`: i's bottom on j's top. */
function addRests(contacts: Contact[][], lean: LeanView): void {
  const n = contacts.length;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (i === j || !(lean.leaning[i] || lean.leaning[j])) continue;
      const area = lean.rests(i, j);
      if (area <= 0) continue;
      contacts[i].push({ other: j, axis: 1, side: -1, area, rest: true });
      contacts[j].push({ other: i, axis: 1, side: 1, area, rest: true });
    }
  }
}

/**
 * The whole-piece pass (fu 879 C1): grow `seed` (the parts on the floor and every part already reported or skipped) until nothing
 * changes, adding a part held through parts already in it — (a) or (c) through `holdingContacts` restricted to them; (d) a joint
 * partner in it; or (b) both faces of an X or Z pair covered `HELD_COVERAGE` by
 * parts in it, where a ROW of parts butted end to end on that axis (facing faces covered `HELD_COVERAGE` each way) whose two
 * outer faces are so covered joins whole (two blocks in a row between posts).
 */
function heldFromFloor(seed: Set<number>, boxes: Box[], contacts: Contact[][], groundedWithout: (skip: number, also?: number | null) => Set<number>, lean: LeanView | null, partners: readonly number[][] | null, stands: readonly boolean[] | null): Set<number> {
  const H = new Set(seed);
  const inH = (o: number) => H.has(o);
  const covered = (k: number, axis: number, side: -1 | 1, by: (o: number) => boolean) => coverage(boxes[k]!, contacts[k]!.filter((c) => by(c.other) && !c.rest), axis, side) >= HELD_COVERAGE;
  // The neighbour butted to `k` on `axis`/`side`, facing faces covered each way, not yet held; null when there is none.
  const neighbour = (k: number, axis: number, side: -1 | 1): number | null => {
    for (const c of contacts[k]!) {
      if (c.axis !== axis || c.side !== side || H.has(c.other) || lean?.leaning[c.other]) continue;
      const j = c.other;
      if (covered(k, axis, side, (o) => o === j) && covered(j, axis, side === 1 ? -1 : 1, (o) => o === k)) return j;
    }
    return null;
  };
  const row = (i: number, axis: number): number[] | null => {
    const out = [i];
    for (const side of [-1, 1] as const) {
      for (let k = i, j = neighbour(k, axis, side); j !== null && !out.includes(j); k = j, j = neighbour(k, axis, side)) out.push(j);
    }
    const ends = [-1, 1].map((side) => out.some((k) => covered(k, axis, side as -1 | 1, inH) && (side === -1 ? neighbour(k, axis, -1) === null : neighbour(k, axis, 1) === null)));
    return ends.every(Boolean) ? out : null;
  };
  for (let grew = true; grew;) {
    grew = false;
    for (let i = 0; i < boxes.length; i += 1) {
      if (H.has(i)) continue;
      let add: number[] = [];
      if (partners && partners[i]!.some(inH)) add = [i];
      else {
        const holding = holdingContacts(i, boxes, contacts, groundedWithout, lean, partners, stands, inH);
        if (holding.contacts.length > 0) add = [i];
        else if (!lean?.leaning[i]) {
          for (const axis of [0, 2]) {
            if (covered(i, axis, -1, inH) && covered(i, axis, 1, inH)) { add = [i]; break; }
            const r = row(i, axis);
            if (r && r.length > 1) { add = r; break; }
          }
        }
      }
      if (add.length > 0) { for (const k of add) H.add(k); grew = true; }
    }
  }
  return H;
}

/**
 * The loops among `outside` (fu 879 C1): the strongly connected components, of two parts or more, of the HOLDS graph `j → i`
 * (j could hold i, were j held): `i` rests on `j` (a); a side contact on X or Z (b); a broad-face lap that is not `i`'s top
 * (c — a part above never holds the one below); a joint (d). Each sorted by index, two parts or more; which are REPORTED is the
 * caller's (`checkDesign`: a loop another loop explains is a load).
 */
function loopsOf(outside: number[], boxes: Box[], contacts: Contact[][], partners: readonly number[][] | null): number[][] {
  const inside = new Set(outside);
  const holders = (i: number): number[] => {
    const ext = [0, 1, 2].map((k) => boxes[i]!.max[k] - boxes[i]!.min[k]);
    const thin = Math.min(...ext);
    const by = contacts[i]!.filter((c) => inside.has(c.other) && (
      (c.axis === 1 && c.side === -1) || c.axis === 0 || c.axis === 2 || (ext[c.axis]! - thin <= 1e-9 && !(c.axis === 1 && c.side === 1))
    )).map((c) => c.other);
    return [...new Set([...by, ...(partners ? partners[i]!.filter((o) => inside.has(o)) : [])])];
  };
  // Tarjan's strongly connected components over the reversed edges (i's holders), which gives the same components.
  const index = new Map<number, number>();
  const low = new Map<number, number>();
  const stack: number[] = [];
  const onStack = new Set<number>();
  const out: number[][] = [];
  let n = 0;
  const visit = (v: number) => {
    index.set(v, n); low.set(v, n); n += 1; stack.push(v); onStack.add(v);
    for (const w of holders(v)) {
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const comp: number[] = [];
      for (let w = stack.pop()!; ; w = stack.pop()!) { onStack.delete(w); comp.push(w); if (w === v) break; }
      out.push(comp.sort((a, b) => a - b));
    }
  };
  for (const v of outside) if (!index.has(v)) visit(v);
  return out.filter((comp) => comp.length > 1).sort((a, b) => a[0]! - b[0]!);
}

/**
 * The parts an added part's wood runs into (fu 704, 1004 (e)): `[part, other]` for every `overlap` the design check reports
 * between the part named by world id `id` and another, in the check's order; `[]` when it is clear or gone. The ONE overlap
 * decider is the check (solids per inv 38), so a seated joint never reads as an overlap and a box test never decides one.
 * One whole-project check per call: run at a click (Add apron, Add stretcher), never per render.
 */
export function addedOverlaps(flat: FlatDocument, id: string): [string, string][] {
  const name = flat.boards.find((b) => b.id === id)?.name;
  if (name === undefined) return [];
  const limits = { width: null, depth: null, height: null, maxParts: Infinity };
  return checkDesign(flat, limits).filter((v) => v.kind === 'overlap' && v.parts.includes(name))
    .map((v) => [name, v.parts.find((x) => x !== name) ?? name]);
}

/** `display`: the units the person reads (default the document's; Refine passes the original project's). */
export function checkDesign(doc: FlatDocument, limits: DesignLimits, display: Units = doc.units): Violation[] {
  // Splayed legs §7: which parts lean, once per part. None: `lean` stays null and every check below is today's code.
  const leaning = doc.boards.map(leans);
  const anyLean = leaning.some(Boolean);
  // A leaning part's box is its real bounds (§7.3, R2): too-small, too-large and the distances read its real extent.
  const boxes = anyLean
    ? boxesOf(doc).map((b, k) => (leaning[k] ? { name: b.name, ...partBounds(doc.boards[k]!) } as Box : b))
    : boxesOf(doc);
  const leanAt = (k: number) => anyLean && leaning[k]!;
  // Round tenons §5.2: ONE scan. None: `joints` stays empty, and every tenon path below is as before.
  const anyTenon = doc.boards.some((b) => builtTenons(b).length > 0);
  const joints: TenonJoint[] = anyTenon ? tenonJoints(doc) : [];
  // Aprons §5.1: the dowel joint, the second kind of `partners` entry (inv 39 (d)), pushed both ways as a tenon joint is.
  // Only `partners` and `joint` widen for a dowel; the round-tenon paths below (`withoutTenon`, the hint) stay gated on
  // `anyTenon` alone (`pairBodies` and `stands` widen for a rect tenon too, below). No joint of any kind: `partners` and
  // `joint` stay null, as before.
  const dowels: DowelJoint[] = dowelJoints(doc);
  // Apron tenons §5.1: the mortise-and-tenon joint, the third kind of `partners` entry (inv 39 (d)): ONE seated rect tenon
  // joins its two parts. ONE scan (`anyRect`): none, and `mortised` is empty and every path below is as before.
  const anyRect = doc.boards.some((b) => builtRectTenons(b).length > 0);
  const mortised: MortiseJoint[] = anyRect ? mortiseJoints(doc) : [];
  // Splined miters §6: the spline joint, the fourth kind of `partners` entry (inv 39 (d)): ONE matched slot pair joins its two
  // parts. ONE scan (`anySlot`): none, and `splined` is empty and every path below is as before.
  const anySlot = doc.boards.some(hasMiterSlots);
  const splined: SplineJoint[] = anySlot ? splineJoints(doc) : [];
  // Biscuits §6: the biscuit joint, a sixth kind of `partners` entry on the spline's terms (inv 39 (d), toward the floor only),
  // its pairs of both kinds (butt biscuits §6: a FACE pair holds as a miter pair does); `biscuitJoints` is `[]` at once for a
  // document with no biscuit slot. Gated on a slot of either list (`anyFaceSlot`, apart from `anySlot`, which also gates the
  // spline readers).
  const anyFaceSlot = doc.boards.some(hasBiscuitSlots);
  const biscuited: BiscuitJoint[] = anySlot || anyFaceSlot ? biscuitJoints(doc) : [];
  // Keyed miters §6: the key joint, the fifth kind of `partners` entry (inv 39 (d)): ONE matched kerf pair joins its two parts.
  // ONE scan (`anyKey`): none, and `keyed` is empty and every path below is as before.
  const anyKey = doc.boards.some(hasMiterKeys);
  const keyed: KeyJoint[] = anyKey ? keyJoints(doc) : [];
  // Loose tenons §6: the loose-tenon joint, the seventh kind of `partners` entry (inv 39 (d), toward the floor only): ONE
  // recognised pair of facing blind mortises (`looseTenonJoints`) joins its two parts, and nothing else (mortises are hole-like,
  // the tenon is derived: no body, so overlap, contact, footprint and weight do not change). The cheap gate (`hasLooseCandidates`):
  // no candidate mortise, no scan, `loose` empty and every path below as before.
  const loose: LooseJoint[] = hasLooseCandidates(doc) ? looseTenonJoints(doc) : [];
  // Fu 605: the cam-and-bolt joint, the eighth kind of `partners` entry (inv 39 (d), toward the floor only): A's whole cam pair
  // at its end and every planned bore in B (`camJoints`, THE recogniser, over `joinedAt`, the planner's own "already joined").
  // World ids, mapped to this document's indices by id (`worldParts` of a FlatDocument is its boards). Gated inside on a stored
  // cam pair: none, and `cams` is empty and every path below is as before.
  const camIds = camJoints(doc);
  const boardAt = camIds.length > 0 ? new Map(doc.boards.map((b, k) => [b.id, k])) : null;
  const cams = camIds.map(({ a, b }) => ({ a: boardAt!.get(a)!, b: boardAt!.get(b)! }));
  // Sliding dovetails spec S4: a tail in its socket, the ninth kind (inv 39 (d), toward the floor only). `[]` at once without one.
  const slid = slidingJointsOf(doc.boards).map((j) => ({ a: j.tail, b: j.socket }));
  const partners: number[][] | null = anyTenon || slid.length > 0 || dowels.length > 0 || mortised.length > 0 || splined.length > 0 || biscuited.length > 0 || keyed.length > 0 || loose.length > 0 || cams.length > 0 ? doc.boards.map(() => []) : null;
  for (const j of [...joints, ...dowels, ...splined, ...biscuited, ...keyed, ...loose, ...cams, ...slid]) { partners![j.a]!.push(j.b); partners![j.b]!.push(j.a); }
  for (const j of mortised) { partners![j.tenonPart]!.push(j.mortisePart); partners![j.mortisePart]!.push(j.tenonPart); }
  const joint = partners ? (i: number, j: number) => partners[i]!.includes(j) : null;
  const out: Violation[] = [];

  for (const b of boxes) {
    const i = [0, 1, 2].find((k) => b.max[k] - b.min[k] < MIN_SIDE - 1e-9);
    if (i !== undefined) {
      out.push({ kind: 'too-small', ...worded(display, (len) => `${b.name} is ${len(b.max[i] - b.min[i])} along ${AXES[i]}; the minimum is ${len(MIN_SIDE)}.`), parts: [b.name] });
    }
  }

  // Invariant 38, rewritten for phase 2: overlap is measured between SOLIDS,
  // the stock left after cuts, so a tenon in its mortise is not overlap and a
  // tenon with no mortise is. A design with no cuts has one solid per part,
  // equal to its box — Generate's behaviour is unchanged by construction.
  const solids = solidBoxesOf(doc);
  // World bodies, built once per part and only for a part in a tapered pair whose boxes overlap (fu 302).
  const bodyCache = new Map<number, BodyFace[][]>();
  const bodiesOf = (k: number) => {
    let w = bodyCache.get(k);
    if (!w) { w = worldBodyFaces(doc.boards[k]!); bodyCache.set(k, w); }
    return w;
  };
  // A joint's tenon is not measured against its socket's part (§5.2): `k`'s bodies against `other`, its seated tenons cut
  // away at their shoulders. Every other pair, and this pair's other bodies (the shoulder), as before.
  const pairBodies = (k: number, other: number): BodyFace[][] => {
    let w = bodiesOf(k);
    for (const jn of joints) {
      if (jn.a !== k || jn.b !== other) continue;
      w = withoutTenon(w, doc.boards[k]!, builtTenons(doc.boards[k]!).find((t) => t.id === jn.tenon)!);
    }
    // A seated RECT tenon likewise (apron tenons §5.1), against its mortise's part ONLY.
    for (const jn of mortised) {
      if (jn.tenonPart !== k || jn.mortisePart !== other) continue;
      w = withoutRectTenon(w, doc.boards[k]!, builtRectTenons(doc.boards[k]!).find((t) => t.id === jn.tenon)!);
    }
    return w;
  };
  // The hint (§5.2): part `x` has a tenon, not seated in `y`, running where one of `y`'s single bores is.
  const mismatch = (x: number, y: number) => builtTenons(doc.boards[x]!).some((t) =>
    !joints.some((jn) => jn.a === x && jn.b === y && jn.tenon === t.id) && tenonMeetsBore(doc.boards[x]!, t, doc.boards[y]!));
  const overlapping = new Set<number>();
  for (let i = 0; i < boxes.length; i++) {
    for (let j = 0; j < i; j++) {
      let worst: number[] | null = null;
      // A pair with an angled part is measured on real solids (fu 302): a box would claim wood an angle cut removed. Only
      // when the boxes overlap at all: a body lies inside its cell, so the bodies cannot overlap where the boxes do not.
      const meet = (ps: Box[], qs: Box[]) => ps.some((p) => qs.some((q) => [0, 1, 2].every((k) => shared(p, q, k) > TOUCH)));
      // A pair with a leaning part is measured on its LEANED bodies only (§7.1), even with no angle cut: its solids are its
      // pre-lean boxes, so it is gated on its real bounds, which hold its bodies, and never falls back to boxes.
      const leanPair = leanAt(i) || leanAt(j);
      const real = leanPair
        ? meet(leanAt(i) ? [boxes[i]] : solids[i], leanAt(j) ? [boxes[j]] : solids[j])
        : (realBodied(doc.boards[i]!) || realBodied(doc.boards[j]!)) && meet(solids[i], solids[j]);
      // Each side's bodies once per pair (final review M3: `pairBodies` re-clips a seated tenon's part per call).
      const sideBodies = (k: number, other: number) => (anyTenon || mortised.length > 0 ? pairBodies(k, other) : bodiesOf(k));
      const pairs: [Box | BodyFace[], Box | BodyFace[]][] = real
        ? (() => {
          const pi = sideBodies(i, j);
          const pj = sideBodies(j, i);
          return pi.flatMap((p) => pj.map((q) => [p, q] as [BodyFace[], BodyFace[]]));
        })()
        : leanPair ? [] : solids[i].flatMap((p) => solids[j].map((q) => [p, q] as [Box, Box]));
      for (const [p, q] of pairs) {
        const s = Array.isArray(p) ? bodyOverlap(p, q as BodyFace[]) : [0, 1, 2].map((k) => shared(p, q as Box, k));
        if (s && s.every((v) => v > TOUCH) && (!worst || Math.min(...s) > Math.min(...worst))) worst = s;
      }
      if (worst) {
        overlapping.add(i);
        overlapping.add(j);
        const axis = worst.indexOf(Math.min(...worst));
        const by = worst[axis]!;
        // A tenon that misses its socket names the cure (§5.2), its part named first so "its" reads right.
        const [p, q, hint] = !anyTenon ? [i, j, ''] : mismatch(i, j) ? [i, j, TENON_HINT] : mismatch(j, i) ? [j, i, TENON_HINT] : [i, j, ''];
        out.push({ kind: 'overlap', ...worded(display, (len) => `${boxes[p].name} passes ${len(by)} into ${boxes[q].name} along ${AXES[axis]}${hint}.`), parts: [boxes[p].name, boxes[q].name] });
      }
    }
  }

  // Contact trusts only flat wood (AI-tapers spec §3.3; a tenon's round wood, round tenons §5.2); overlap above stays on the
  // full solids.
  const tapered = doc.boards.map(realBodied);
  // A leaning part touches through its level faces only (§7.2), never its pre-lean solids.
  const touching = doc.boards.map((b, i) => (leanAt(i) ? [] : tapered[i] ? contactSolids(b) : solids[i]));
  // Ruling T7f: an unleaned part with a built tenon stands on its TRIMMED wood (`touching`, cut at the shoulders), never on a
  // tip, so grounding agrees with the footprint. A curved one (AI-curves spec B3) likewise stands only where its flat wood
  // (`touching`, each curve's waste box given up) meets the floor: a bow or a full-length arch on its bottom edge is not on
  // the floor, a bracket-foot cut-out stands on its feet. No tenon and no curve: null, and every floor test is the box's,
  // as before.
  const anyCurve = doc.boards.some((b) => b.curves.length > 0);
  const stands = anyTenon || anyRect || anyCurve
    ? boxes.map((b, k) => {
      const p = doc.boards[k]!;
      return builtTenons(p).length > 0 || builtRectTenons(p).length > 0 || p.curves.length > 0 ? touching[k]!.some((s) => s.min[1] <= TOUCH) : b.min[1] <= TOUCH;
    })
    : null;
  const lean = anyLean ? leanView(doc, boxes, touching, leaning, stands) : null;
  const grounded = groundedSet(boxes, touching, tapered, null, lean, joint, stands);
  boxes.forEach((b, i) => {
    if (grounded.has(i)) return;
    const near = [...grounded].map((g) => boxes[g]).sort((p, q) => distance(b, p) - distance(b, q))[0];
    const hint = (len: Len) => (near ? `; the nearest supported part is ${near.name}, ${len(distance(b, near))} away` : '');
    // An unlevelled leg stands on an edge or a corner, so it rocks: name the action that cuts its foot flat (§7.2).
    const levelHint = lean?.unlevelled[i] ? '; it leans, and its foot is not level: Level the ends' : '';
    out.push({ kind: 'unsupported', ...worded(display, (len) => `${b.name} is not connected to the floor through touching parts${hint(len)}${levelHint}.`), parts: [b.name] });
  });

  if (boxes.length > 0) {
    const size = [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k])) - Math.min(...boxes.map((b) => b.min[k])));
    const checks: [string, number | null, number][] = [
      ['width', limits.width, size[0]],
      ['depth', limits.depth, size[2]],
      ['height', limits.height, size[1]],
    ];
    for (const [label, limit, actual] of checks) {
      if (limit !== null && actual > limit + 1e-9) {
        // Inches for the person too: the limit was typed in inches (Generate's and Refine's limit fields; spec §7), and the
        // fault reads in the unit typed (the user's ruling, fu 355).
        out.push({ kind: 'too-large', message: `Overall ${label} ${inches(actual)} exceeds the ${inches(limit)} limit.`, parts: [] });
      }
    }
  }

  if (boxes.length > limits.maxParts) {
    out.push({ kind: 'too-many-parts', message: `${boxes.length} parts; the limit is ${limits.maxParts}.`, parts: [] });
  }

  // Held (fu 165). One fault, one report: a part on the floor, already
  // unsupported, or named in an overlap is never also reported as hanging.
  const contacts = solidContactsOf(touching);
  if (lean) addRests(contacts, lean);
  const onFloor = (i: number) => (lean ? lean.floor[i]! : stands ? stands[i]! : boxes[i].min[1] <= TOUCH);
  const memo = new Map<string, Set<number>>();
  const groundedWithout = (skip: number, also: number | null = null) => {
    const key = also === null || also === skip ? `${skip}` : `${Math.min(skip, also)},${Math.max(skip, also)}`;
    if (!memo.has(key)) memo.set(key, groundedSet(boxes, touching, tapered, skip, lean, joint, stands, also === skip ? null : also));
    return memo.get(key)!;
  };

  // A leaning part stands on its level feet and weighs its leaned bodies (§7.1, §7.2). Computed before the hangs loop (fu 879
  // S1): when the whole piece tips, a sliver is that fault, not reported again; pushed after it, as ever.
  const tip = tipsMessage(boxes, grounded, onFloor,
    (i) => (lean?.leaning[i] ? lean.feet(i) : tapered[i] ? touching[i].filter((s) => s.min[1] <= TOUCH) : [boxes[i]]),
    (i) => (tapered[i] || leanAt(i) ? partMass(doc.boards[i]!) : null),
    tipDensities(doc.boards, grounded, catalogOf(doc)));
  const hung = new Set<number>();
  boxes.forEach((_, i) => {
    if (onFloor(i) || !grounded.has(i) || overlapping.has(i)) return;
    const words = hangsMessage(i, boxes, contacts, groundedWithout, lean, partners, stands, display);
    if (words) { out.push({ kind: 'hangs', ...words, parts: [boxes[i].name] }); hung.add(i); return; }
    // The sliver rest (fu 879 S1, ADDED after today's test): held only by contacts whose support is a sliver against its
    // overhang. A leaning part, or one held between or by a joint, is never judged.
    if (lean?.leaning[i]) return;
    const holding = holdingContacts(i, boxes, contacts, groundedWithout, lean, partners, stands, null);
    // A part held by a VERTICAL glue lap (a side contact, X or Z) is never a sliver (the user's ruling after the final review): the lap's
    // height carries it in shear, and a stile glued to a panel's narrow edge is sound. The sliver is weight on a thin horizontal rest.
    const vertical = holding.contacts.some((c) => c.axis !== 1);
    const sliver = holding.other || tip || vertical ? null : sliverFault(boxes[i], holding.contacts, carriedCentre(i, boxes, contacts));
    if (sliver) {
      const b = boxes[i];
      hung.add(i);
      out.push({ kind: 'hangs', ...worded(display, (len) => `${b.name} rests on only ${len(sliver.s)} of ${boxes[sliver.other].name} and runs ${len(sliver.o)} past it — more than ${SLIVER_RATIO} times its support, so it would tip off. Rest more of it on ${boxes[sliver.other].name}, fit it between two parts, or join it.`), parts: [b.name] });
    }
  });

  // The loops (fu 879 C1, ADDED after the per-part test and the sliver rule): a fixed point of "held" from the floor, seeded with
  // every part already reported or skipped (one fault, one report); a part today's test passes and the pass never reaches is in a
  // loop when the HOLDS graph among such parts cycles through it. One report per loop.
  const seed = new Set<number>(boxes.map((_, i) => i).filter((i) => onFloor(i) || !grounded.has(i) || overlapping.has(i) || hung.has(i)));
  const held = heldFromFloor(seed, boxes, contacts, groundedWithout, lean, partners, stands);
  const outside = boxes.map((_, i) => i).filter((i) => !held.has(i));
  // A loop another loop EXPLAINS (the pass, with that loop counted as held, reaches all of it) is its load — crates lapped to each
  // other on a loop's panel, a hanger under it; two that explain each other report the lower-indexed (a ruling in the build).
  const loops = loopsOf(outside, boxes, contacts, partners);
  const explains = loops.map((c) => heldFromFloor(new Set([...held, ...c]), boxes, contacts, groundedWithout, lean, partners, stands));
  const explained = (d: number, c: number) => loops[d]!.every((v) => explains[c]!.has(v));
  const reported = loops.filter((_, d) => !loops.some((__, c) => c !== d && explained(d, c) && !(explained(c, d) && c > d)));
  for (const loop of reported) {
    const names = loop.map((k) => boxes[k].name);
    const list = names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    out.push({ kind: 'hangs', message: `${list} hold only each other up: none of them rests on, fits between or is joined to a part that is itself held. Rest one of them on a held part, fit it between two, or join it to one.`, parts: names });
  }
  if (tip) out.push({ kind: 'tips', ...worded(display, tip), parts: [] });
  // Splined miters §9: a faulted slot is KEPT (inv 50's rule, as a hole row) and listed, one `slot-fault` per slot and fault
  // kind in the decider's order (one fault, one report); it builds no joint (`splineJoints`' condition 1).
  if (anySlot) {
    for (const b of doc.boards) {
      for (const s of miterSlotsOf(b)) {
        for (const f of new Set(miterSlotFaults(b, s, doc.bandTypes))) out.push({ kind: 'slot-fault', message: slotFaultNote(b.name, b, s, f), parts: [b.name] });
      }
    }
  }
  // Butt biscuits §9: a faulted FACE slot is KEPT and listed the same way, one `slot-fault` per slot and fault kind, named as a
  // biscuit slot by its face; gated on face slots being present (G5), apart from `anySlot` (which also gates the joint readers).
  if (anyFaceSlot) {
    for (const b of doc.boards) {
      for (const s of biscuitSlotsOf(b)) {
        for (const f of new Set(biscuitSlotFaults(b, s, doc.bandTypes))) out.push({ kind: 'slot-fault', message: faceSlotCheckNote(b.name, b, s, f), parts: [b.name] });
      }
    }
  }
  // Keyed miters §4, §9: a faulted kerf is KEPT and listed, one `key-fault` per kerf and fault kind in the decider's order, after
  // the slot faults; it builds no joint (`keyJoints`' condition 1).
  if (anyKey) {
    for (const b of doc.boards) {
      for (const k of miterKeysOf(b)) {
        for (const f of new Set(miterKeyFaults(b, k, doc.bandTypes))) out.push({ kind: 'key-fault', message: keyFaultNote(b.name, b, k, f), parts: [b.name] });
      }
    }
  }
  return out;
}

/** Parts (and assemblies) the converter could not build, reported in the same voice. */
export function rejectedViolations(rejected: RejectedPart[]): Violation[] {
  const say: Record<RejectedPart['reason'], (n: string) => string> = {
    'not-finite': (n) => `${n} has a position or size that is not a finite number or is beyond 10,000in.`,
    'too-small': (n) => `${n} has a size of zero or less after rounding to 1/16in.`,
    unplaced: (n) => `${n} is an assembly with no usable placement, so none of its parts were built.`,
    empty: (n) => `${n} is an assembly with no usable parts.`,
    taper: (n) => `${n} has a taper that cannot be built.`,
    angle: (n) => `${n} has a miter, bevel or chamfer that cannot be built.`,
    curve: (n) => `${n} has an arch, bow or rounded corner that cannot be built.`,
    hole: (n) => `${n} has a hole row that cannot be built.`,
    band: (n) => `${n} has edging that cannot be built.`,
    profile: (n) => `${n} has an edge profile that cannot be built.`,
  };
  return rejected.map((r) => ({ kind: 'too-small' as const, message: r.detail ?? say[r.reason](r.name), parts: [r.name] }));
}

/**
 * The angle-at-joint rule as a DESIGN fault (AI-tapers spec §5.3; AI-angles spec §5.4), for the model: world words,
 * plain decimal inches, one per part — a taper conflict's wording (unchanged) when the part has one, else its angle
 * conflict's. The taper advice is a LIMIT floored to SNAP_INCHES: the converter snaps `start` to 1/16, so advice off
 * that grid would snap past the meeting and conflict again. Multiples of 1/16 print exactly. Not part of checkDesign
 * (joinery's gate); evaluateDesign adds it.
 */
export function jointViolations(flat: FlatDocument, tapers: readonly TaperConflict[], angles: readonly AngleConflict[], display: Units = flat.units): Violation[] {
  const out: Violation[] = tapers.map(({ part, other, end, nearest }) => {
    const b = flat.boards[part]!;
    const o = flat.boards[other]!;
    const dir = localToDir(b, 'length', end);
    const limit = Math.floor(nearest / SNAP_INCHES + 1e-9) * SNAP_INCHES;
    const advice = (at: string) => `${b.name}'s taper toward ${dir} runs into where it meets ${o.name} (a joint goes there) \u2014 start it ${at} or less from its ${dir} end, or remove it.`;
    if (limit === 0) {
      const message = `${b.name}'s taper toward ${dir} runs to its ${dir} end, where it meets ${o.name} (a joint goes there) \u2014 taper the other end, or remove the taper.`;
      return { kind: 'angle-joint' as const, message, parts: [b.name, o.name] };
    }
    // The person's limit is floored to THEIR grid (whole mm), as the taper refusal's is (angledRefusal): a limit rounded
    // up would conflict again. limit > 0 means nearest ≥ 1/16in, so the floored mm is at least 1.
    const shown = isMetric(display) ? { shown: advice(formatLength(floorToTick(nearest, display), display)) } : {};
    return { kind: 'angle-joint' as const, message: advice(`${limit}in`), ...shown, parts: [b.name, o.name] };
  });
  const tapered = new Set(tapers.map((c) => c.part));
  for (const { part, other, kind } of angles) {
    if (tapered.has(part)) continue;
    const b = flat.boards[part]!;
    const o = flat.boards[other]!;
    out.push({ kind: 'angle-joint', parts: [b.name, o.name],
      message: `${b.name}'s ${kind} runs into where it meets ${o.name} (a joint goes there) \u2014 move it off that end or face, or remove it.` });
  }
  return out;
}
