import type { Board, Cut, RectTenon, SloydDocument } from './types';
import { axisDimensions, boardExtents, endFacing, spanFromWorldOffset } from './geometry';
import { containerAt, displayNames, flatDocument, instancesOn, joinPath, lastSegment, parentPath, worldParts } from './tree';
import { catalogOf } from './materials';
import { mapWorld, storageKey } from './treeEdit';
import { insertItems } from './treeOps';
import { createBoard } from './document';
import { checkDesign } from './designCheck';
import { buttJoints } from './biscuits';
import { growForTenon } from './tenonGrow';
import { floorToGrid } from './stretchers';
import { cutLabel, reachedRegion } from './cuts';
import { endMiterOf, miterCut, raisedEdges } from './angleCuts';
import { ceilToGrid, findCorners } from './splines';
import { isGlass } from './types';
import { builtTenons, featuresMeeting } from './roundTenons';
import { dovetailCutRefusal } from './dovetails';
import { fingerCutInZone } from './boxJoints';
import { mortiseZoneHit } from './jointOverlap';
import { boxMoveClear } from './boxJointText';
import { dovetailMoveClear } from './dovetailText';
import { addedRectTenonFaults, faultOfKey, rectTenonAt, rectTenonFaults, rectTenonsOf } from './rectTenons';
import { mortiseClearance, mortisesOf, withMortises } from './mortises';
import { mortiseJointsOf } from './mortiseJoints';
import { mortiseToFitPlan } from './mortiseFit';
import { stubTenonsOf } from './stubTenons';
import { mortiseFaultText, rectTenonFaultText } from './rectTenonText';
import { slidingEndTaken } from './slidingDovetailText';
import {
  PF_CONTAINERS, PF_RAISED_GLASS, PF_RAISED_THIN, pfBehindLip, pfBevelRoom, pfBevelSteep, pfLinked, pfLip, pfLinkedOutside, pfMeets, pfMirrored, pfMortiseMeets, pfMuntinRoom, pfNotSeated, pfOverlaps, pfOverlapsOwn, pfRail, pfRoom, pfSizes, pfBack, pfStile, pfStopRoom, pfTenonShort, pfThin, type PanelHeld, type PanelJoints, type PanelShape, type PanelStops,
} from './panelFrameText';
import { uniqueName } from './names';
import { TOUCH } from './checkTolerances';
import { isMetric, type Units } from '../units/length';
import { EPS } from './tolerance';

/**
 * FRAME AND PANEL in one action (fu 1223, spec `2026-12-22-sloyd-frame-and-panel-design.md`): two stiles, the rails butted between them and any muntins
 * between two rails (muntins spec, fu 1226 (a)) get their grooves, haunched tenons, mortises and panels. All or nothing; everything made is an ordinary feature or an ordinary part, nothing says they belong
 * together. The panels sit in grooves, or in rabbets with no haunch and the tenons in whole wood (rabbeted frames spec, fu 1226 (c)). The rules of a mortise in a groove are `mortises.ts`' (`mortiseGroove`, fu 759); each mortise is `mortiseToFitPlan`'s.
 */

/** The section's fields: `held` in grooves or in rabbets (rabbeted frames spec, fu 1226 (c)); `panel` the panels' thickness (the grooves' width and those tenons'
 *  thickness too); `groove` how deep either is cut; `tenon` null for Auto. Rabbets only: `lip` the wood the panel lies against, `other` the face they are not usually on (R3). `material` the panels', null for the first rail's (glass spec G5). `stops` the strips behind each, with rabbets only (glazing stops spec T1). `joints` with grooves only: tenons in mortises, or stubs the grooves alone hold (stub frames spec ST1). `shape` with grooves only: raised panels are
 *  `stock` thick, not `panel`, their bevels `bevel` wide, both null for Auto, on the front, or on the `other` face (raised panels spec RP3). */
export interface PanelFrameFields { held: PanelHeld; panel: number; groove: number; tenon: number | null; room: number; lip: number; other: boolean; material: string | null; stops: PanelStops; joints: PanelJoints; shape: PanelShape; stock: number | null; bevel: number | null }

const pick = (units: Units, mm: number, inches: number) => (isMetric(units) ? mm / 25.4 : inches);
export const panelFrameDefaults = (units: Units, held: PanelHeld = 'grooves'): PanelFrameFields => ({
  held, panel: held === 'grooves' ? pick(units, 6, 0.25) : pick(units, 4, 1 / 8), groove: pick(units, 10, 0.375), tenon: null, room: pick(units, 1.5, 1 / 16), lip: pick(units, 6, 1 / 4), other: false, material: held === 'grooves' ? null : 'glass', stops: held === 'grooves' ? 'none' : 'mitered', joints: 'mortise', shape: 'flat', stock: null, bevel: null,
});
/** The wood kept each side of a groove, in a rabbet's lip, and between a rabbet and a tenon; past Auto's mortise, and Auto's least tenon past the groove; the least tenon width; Auto's longest tenon. */
const besideGroove = (u: Units) => pick(u, 3, 1 / 8);
const pastMortise = (u: Units) => pick(u, 6, 1 / 4);
const leastTenon = (u: Units) => pick(u, 12, 1 / 2);
const longestAuto = (u: Units) => pick(u, 38, 1.5);
/** Auto's widest bevel, and the least flat left between two (raised panels spec RP3). */
const widestBevel = (u: Units) => pick(u, 38, 1.5);
const leastField = (u: Units) => pick(u, 12, 1 / 2);
/** A cut's whole run. */
const ALONG = [-Infinity, Infinity] as const;
/** The thinnest stop (glazing stops spec T4). */
const leastStop = (u: Units) => pick(u, 4, 1 / 8);

/** A frame waiting to be joined: world ids, the stiles by their place along `run`, the rails along `up` (the stiles' length), `through` across the frame.
 *  `rows[i]` the muntins between rails `i` and `i + 1` by their place along `run` (muntins spec N1, fu 1226 (a)); `openings` one more a row (N4). `mitered`: four parts mitered at their corners, no tenons (mitered frames spec MF1). */
interface PanelFrame { stiles: [string, string]; rails: string[]; rows: string[][]; openings: number; up: number; run: number; through: number; mitered?: true }

/** The frame the selected parts `ids` make, all of them (F1, F2, N1 to N3); null for anything else, never a refusal. */
export function panelFrameOf(doc: SloydDocument, ids: readonly string[]): PanelFrame | null {
  if (ids.length < 4) return null;
  const world = new Map(worldParts(doc).map((b) => [b.id, b]));
  const parts = ids.map((id) => world.get(id));
  if (parts.some((b) => b === undefined)) return null;
  const butts = buttJoints(flatDocument(doc), ids);
  if (typeof butts === 'string') return null; // a leaning part
  const ends = butts.filter((j) => j.kind === 'end-edge' || j.kind === 'end-face');
  if (ends.length === 0) return miteredFrameOf(doc, ids);
  /** What part `id`'s whole ends lie on. */
  const on = (id: string) => ends.filter((j) => j.a === id).map((j) => j.b);
  const stiles = ids.filter((id) => on(id).length === 0);
  if (stiles.length !== 2) return null;
  const joins = (id: string, x: string, y: string) => { const m = on(id); return m.length === 2 && m.includes(x) && m.includes(y); };
  const rails = ids.filter((id) => joins(id, stiles[0]!, stiles[1]!));
  const muntins = ids.filter((id) => !stiles.includes(id) && !rails.includes(id));
  if (rails.length < 2) return null;
  const axisOf = (id: string, d: 'length' | 'width') => axisDimensions(world.get(id)!).indexOf(d);
  const up = axisOf(stiles[0]!, 'length');
  const run = axisOf(rails[0]!, 'length');
  if (axisOf(stiles[1]!, 'length') !== up || run === up) return null;
  if (!rails.every((id) => axisOf(id, 'length') === run && axisOf(id, 'width') === up) || !muntins.every((id) => axisOf(id, 'length') === up && axisOf(id, 'width') === run)) return null;
  const span = (id: string, k: number) => { const b = world.get(id)!; return [b.position[k]!, b.position[k]! + boardExtents(b)[k]!] as const; };
  /** `list` put in order along world axis `k`; false when two of them leave nothing between them. */
  const inOrder = (list: string[], k: number) => {
    list.sort((a, b) => span(a, k)[0] - span(b, k)[0]);
    return list.every((id, i) => i === 0 || span(id, k)[0] - span(list[i - 1]!, k)[1] > TOUCH);
  };
  if (!inOrder(stiles, run) || !inOrder(rails, up)) return null;
  const rows = rails.slice(1).map((r, i) => muntins.filter((id) => joins(id, rails[i]!, r)));
  if (rows.flat().length !== muntins.length || !rows.every((row) => inOrder(row, run) && inOrder([stiles[0]!, ...row, stiles[1]!], run))) return null;
  return { stiles: stiles as [string, string], rails, rows, openings: rows.length + muntins.length, up, run, through: 3 - up - run };
}

/** Four parts mitered end to end in one plane, every miter's two faces the same length across the frame (MF1): as wide as each other, and flush. The stiles
 *  are the upright ones, or in a frame lying flat the longer. */
function miteredFrameOf(doc: SloydDocument, ids: readonly string[]): PanelFrame | null {
  if (ids.length !== 4) return null;
  const corners = findCorners(flatDocument(doc), ids);
  if (typeof corners === 'string' || corners.length !== 4) return null;
  if (!corners.every((c) => c.sides.every((s) => Math.abs(s.r[0]) <= TOUCH && Math.abs(s.r[1] - s.f.U) <= TOUCH))) return null;
  const world = new Map(worldParts(doc).map((b) => [b.id, b]));
  const axisOf = (id: string, d: 'length' | 'thickness') => axisDimensions(world.get(id)!).indexOf(d);
  const through = axisOf(ids[0]!, 'thickness');
  if (!ids.every((id) => axisOf(id, 'thickness') === through)) return null; // a box's or a carcass's miters
  const long = (k: number) => Math.max(0, ...ids.filter((id) => axisOf(id, 'length') === k).map((id) => world.get(id)!.length));
  const up = through !== 1 ? 1 : long(0) > long(2) + TOUCH ? 0 : 2; // a square one's stiles run front to back, whatever was picked first
  const run = 3 - up - through;
  const by = (k: number, along: number) => ids.filter((id) => axisOf(id, 'length') === k).sort((x, y) => world.get(x)!.position[along]! - world.get(y)!.position[along]!);
  const [stiles, rails] = [by(up, run), by(run, up)];
  return { stiles: stiles as [string, string], rails, rows: [[]], openings: 1, up, run, through, mitered: true };
}

const near = (x: number, y: number) => Math.abs(x - y) <= 1e-6;
const CUT_NUMBERS = ['offset', 'width', 'depth', 'stopMin', 'stopMax'] as const;
const sameGroove = (x: Cut, y: Omit<Cut, 'id'>) => x.undercut === undefined && x.face === y.face && x.from === y.from && x.across === y.across
  && CUT_NUMBERS.every((k) => near(x[k], y[k]));

/** `length`, `width` and `thickness` as the plan gives them, and the turn that lays each along its world axis. */
function laid(dims: { length: number; width: number; thickness: number }, axes: { length: number; width: number; thickness: number }): Pick<Board, 'posture' | 'rotation'> {
  const posture = axes.length === 1 ? 'upright' : axes.width === 1 ? 'on-edge' : 'flat';
  const rotation = ([0, 90] as const).find((r) => axisDimensions(createBoard({ ...dims, posture, rotation: r })).indexOf('length') === axes.length
    && axisDimensions(createBoard({ ...dims, posture, rotation: r })).indexOf('width') === axes.width)!;
  return { posture, rotation };
}

/** `tenons` and `length` the rails'; `muntins` the muntins' own, null without any (N9); `raised` the bevels' width and the edge they leave, null for flat panels (RP5). */
interface PanelFramePlan { doc: SloydDocument; panels: number; tenons: number; length: number; muntins: { tenons: number; length: number } | null; stops: number; raised: { bevel: number; edge: number } | null }

export function panelFramePlan(doc: SloydDocument, ids: readonly string[], f: PanelFrameFields, mint: () => string): PanelFramePlan | string | null {
  const frame = panelFrameOf(doc, ids);
  if (frame === null) return null;
  const { units } = doc;
  const { up, run, through } = frame;
  const rabbets = f.held === 'rabbets';
  const mitered = frame.mitered === true;
  const stub = !rabbets && f.joints === 'stub';
  const raised = !rabbets && f.shape === 'raised';
  if (![f.panel, f.groove, f.tenon ?? 1, ...(raised ? [f.stock ?? 1, f.bevel ?? 1] : [])].every((v) => Number.isFinite(v) && v > 0)) return pfSizes(f.held);
  if (!(f.room >= 0 && f.room < f.groove - EPS)) return pfRoom(f.held);
  if (rabbets && !(Number.isFinite(f.lip) && f.lip >= besideGroove(units) - EPS)) return pfLip(besideGroove(units), units);
  const names = displayNames(doc);
  const nameOf = (id: string) => names.get(id) ?? id;
  const world0 = new Map(worldParts(doc).map((b) => [b.id, b]));
  const b0 = (id: string) => world0.get(id)!;
  const muntins = frame.rows.flat();
  const members = [...frame.stiles, ...frame.rails, ...muntins];
  const container = parentPath(members[0]!);
  if (members.some((id) => parentPath(id) !== container)) return PF_CONTAINERS;
  if (container !== null && (instancesOn(doc, container) ?? []).some((i) => i.mirrored === true)) return pfMirrored(nameOf(members[0]!));
  const span = (b: Board, k: number): [number, number] => [b.position[k]!, b.position[k]! + boardExtents(b)[k]!];
  for (const id of [...frame.rails, ...muntins]) for (const e of ['min', 'max'] as const) if (rectTenonAt(b0(id), e)) return slidingEndTaken(nameOf(id));

  // F3: the grooves' line, the middle of the thickness every part shares; a rabbeted frame's tenons lie there (R6).
  const shared = [Math.max(...members.map((id) => span(b0(id), through)[0])), Math.min(...members.map((id) => span(b0(id), through)[1]))] as const;
  const thick = rabbets ? floorToGrid((shared[1] - shared[0]) / 3, units) : f.panel;
  const line: [number, number] = [(shared[0] + shared[1] - thick) / 2, (shared[0] + shared[1] + thick) / 2];
  // R3, R5: the rabbets on the low side, a flat frame's on top, and where their lip starts; the panels lie against it.
  const low = (through !== 1) !== f.other;
  const lipAt = low ? shared[1] - f.lip : shared[0] + f.lip;
  // RP1, RP3: a raised panel's back lies on its groove's back wall, its front past the front one.
  const stock = raised ? f.stock ?? floorToGrid((shared[1] - shared[0] + f.panel) / 2, units) : f.panel;
  const panelLine: [number, number] = raised ? (f.other ? [line[1] - stock, line[1]] : [line[0], line[0] + stock]) : !rabbets ? line : low ? [lipAt - f.panel, lipAt] : [lipAt, lipAt + f.panel];
  for (const id of members) {
    const [lo, hi] = span(b0(id), through);
    if (!(rabbets && mitered) && Math.min(line[0] - lo, hi - line[1]) < besideGroove(units) - EPS) return pfThin(nameOf(id), besideGroove(units), f.held, raised, units);
    if (rabbets && (low ? lipAt - lo : hi - lipAt) < f.panel - EPS) return pfBehindLip(nameOf(id));
  }

  /** T2: a stop's span across the frame, from the panel's back to the rabbeted face of the thinnest of `round`, and that part. */
  const behind = (round: string[]) => {
    const faces = round.map((id) => ({ id, at: span(b0(id), through)[low ? 0 : 1] }));
    const thin = faces.reduce((a, b) => ((low ? b.at > a.at : b.at < a.at) ? b : a));
    return { id: thin.id, box: (low ? [thin.at, panelLine[0]] : [panelLine[1], thin.at]) as [number, number] };
  };

  // F5: one tenon length for the frame, Auto by its narrower stile.
  if (!rabbets && !stub && !mitered && f.tenon !== null && f.tenon <= f.groove + EPS) return pfTenonShort;
  const wide = (id: string) => boardExtents(b0(id))[run]!;
  const narrow = wide(frame.stiles[0]) <= wide(frame.stiles[1]) ? frame.stiles[0] : frame.stiles[1];
  // ST2: a stub fills the groove's depth; the wood behind it is what a narrow stile lacks. MF2: so does a mitered part.
  const thinBack = mitered ? members.find((id) => b0(id).width - f.groove < pastMortise(units) - EPS) : stub ? frame.stiles.find((id) => wide(id) - f.groove < pastMortise(units) - EPS) : undefined;
  if (thinBack !== undefined) return pfBack(nameOf(thinBack), pastMortise(units), f.held, units);
  const length = stub ? f.groove : f.tenon ?? Math.min(longestAuto(units), floorToGrid(wide(narrow) - mortiseClearance(units) - pastMortise(units), units));
  // Auto asks for a tenon that holds: well past the groove's floor; in whole wood (rabbets), as long as the least is wide (R7).
  const holds = rabbets ? leastTenon(units) : f.groove + pastMortise(units);
  if (!stub && !mitered && f.tenon === null && length < holds - EPS) return pfStile(nameOf(narrow), f.held);
  /** How far a tenon lies in from an edge that faces an opening: at the groove's floor, or past the rabbet with wood between (R6). */
  const inset = rabbets ? f.groove + besideGroove(units) : f.groove;
  /** The outer shoulder of rail `id`'s tenons: a third of what the groove leaves; a stub's has none (ST2). */
  const outer = (id: string) => (stub ? 0 : floorToGrid((b0(id).width - inset) / 3, units));
  const last = frame.rails.length - 1;
  const inner = (i: number) => i > 0 && i < last;
  for (const [i, id] of frame.rails.entries()) {
    const w = b0(id).width - inset - (inner(i) ? inset : outer(id));
    if (!mitered && w < leastTenon(units) - EPS) return pfRail(nameOf(id), leastTenon(units), f.held, units);
  }

  // N6, N7: the muntins' tenons, between their two grooves, and as long as the rail with the least room for them lets the row have.
  for (const id of muntins) if (b0(id).width - 2 * inset < leastTenon(units) - EPS) return pfRail(nameOf(id), leastTenon(units), f.held, units);
  const gap = (x: string, y: string) => Math.max(span(b0(x), run)[0] - span(b0(y), run)[1], span(b0(y), run)[0] - span(b0(x), run)[1]) + 2 * inset; // between two tenons
  /** The longest tenon rail `i` has room for, from muntin `id` of row `row`. */
  const roomIn = (i: number, row: number, id: string) => {
    const w = b0(frame.rails[i]!).width;
    const whole = w - (inner(i) ? f.groove : 0) - pastMortise(units);
    const crowded = (frame.rows[row === i ? i - 1 : i] ?? []).some((x) => gap(id, x) < pastMortise(units) - EPS);
    return Math.min(whole, crowded ? (w - pastMortise(units)) / 2 : Infinity) - mortiseClearance(units);
  };
  const rooms = stub ? [] : frame.rows.flatMap((row, k) => row.flatMap((id) => [k, k + 1].map((i) => ({ rail: frame.rails[i]!, room: floorToGrid(roomIn(i, k, id), units) }))));
  const tight = rooms.find((r) => r.room < holds - EPS);
  if (tight) return pfMuntinRoom(nameOf(tight.rail), f.held);
  const short = Math.min(length, ...rooms.map((r) => r.room));

  // The plan, in the document's own numbers, before anything is changed.
  const cutIn = (id: string, axis: number, side: -1 | 1, stops: [number, number], offset: number, width: number): { id: string; cut: Omit<Cut, 'id'> } => {
    const b = b0(id);
    const first = endFacing(b, axisDimensions(b).indexOf('length'), -1);
    return { id, cut: {
      face: axisDimensions(b)[axis]!, from: endFacing(b, axis, side), across: 'length', offset, width, depth: f.groove,
      stopMin: first === 'min' ? stops[0] : stops[1], stopMax: first === 'min' ? stops[1] : stops[0],
    } };
  };
  const groove = (id: string, axis: number, side: -1 | 1, stops: [number, number]) => {
    const b = b0(id);
    return cutIn(id, axis, side, stops, spanFromWorldOffset(b, through, [line[0] - b.position[through]!, line[1] - b.position[through]!])[0], f.panel);
  };
  /** R4: member `id`'s rabbet along an opening that, widened by the rabbet's depth, runs over `over` on the member's length; from the lip out through the
   *  member's own face, flush with it exactly. */
  const rabbet = (id: string, axis: number, side: -1 | 1, over: readonly [number, number]) => {
    const b = b0(id);
    const [lo, hi] = span(b, axisDimensions(b).indexOf('length'));
    const stop = (v: number) => (v <= TOUCH ? 0 : v);
    const [zl, zh] = span(b, through);
    const width = low ? lipAt - zl : zh - lipAt;
    const flush = endFacing(b, through, low ? -1 : 1) === 'min';
    return cutIn(id, axis, side, [stop(over[0] - lo), stop(hi - over[1])], flush ? 0 : boardExtents(b)[through]! - width, width);
  };
  /** Each opening by its four neighbours, from the bottom up and along the rails (N8). */
  const openings = frame.rows.flatMap((row, i) => [...row, frame.stiles[1]].map((right, c) => ({ left: c === 0 ? frame.stiles[0] : row[c - 1]!, right, lower: frame.rails[i]!, upper: frame.rails[i + 1]! })));
  const stops = rabbets && f.stops !== 'none';
  if (stops) for (const o of openings) {
    const { id, box } = behind([o.left, o.right, o.lower, o.upper]);
    if (box[1] - box[0] < leastStop(units) - EPS) return pfStopRoom(nameOf(id), leastStop(units), units);
  }
  const reach = f.groove - f.room;
  const across0 = (o: (typeof openings)[number], by: number) => [span(b0(o.left), run)[1] - by, span(b0(o.right), run)[0] + by] as [number, number];
  const rise0 = (o: (typeof openings)[number], by: number) => [span(b0(o.lower), up)[1] - by, span(b0(o.upper), up)[0] + by] as [number, number];
  const picked = f.material !== null && catalogOf(doc).get(f.material) ? f.material : b0(frame.rails[0]!).material;
  /** RP1, RP2: the one bevel, `leg` deep at the panel's edge; the panel is as thick as the groove where it comes out of it. */
  const bevelOf = (): { bevel: number; leg: number } | string => {
    if (isGlass(picked)) return PF_RAISED_GLASS;
    if (stock <= f.panel + EPS) return PF_RAISED_THIN;
    const rise = stock - f.panel;
    const edge = Math.min(besideGroove(units), f.panel / 2);
    const least = ceilToGrid(reach + (rise * reach) / (f.panel - edge), units);
    const narrowest = Math.min(...openings.flatMap((o) => [across0(o, reach), rise0(o, reach)].map(([lo, hi]) => hi - lo)));
    const bevel = f.bevel ?? Math.max(least, floorToGrid(Math.min(widestBevel(units), narrowest / 4), units));
    if (bevel < least - EPS) return pfBevelSteep(least, edge, units);
    if (narrowest - 2 * bevel < leastField(units) - EPS) return pfBevelRoom(leastField(units), units);
    return { bevel, leg: (rise * bevel) / (bevel - reach) };
  };
  const slope = raised ? bevelOf() : null;
  if (typeof slope === 'string') return slope;
  /** How far stile `s` runs on past the frame's outer rail on world side `side`, 0 when flush (F6). */
  const past = (s: string, side: -1 | 1) => {
    const rail = span(b0(frame.rails[side === -1 ? 0 : last]!), up);
    const stile = span(b0(s), up);
    const gap = side === -1 ? rail[0] - stile[0] : stile[1] - rail[1];
    return gap <= TOUCH ? 0 : gap;
  };
  const stop = (s: string, side: -1 | 1) => { const p = past(s, side); return p === 0 ? 0 : p + outer(frame.rails[side === -1 ? 0 : last]!); };
  const grooves = rabbets ? openings.flatMap((o) => {
    // MF2: a mitered part's rabbet runs its whole length, out through both miters.
    const [x, y] = mitered ? [ALONG, ALONG] : [across0(o, f.groove), rise0(o, f.groove)];
    return [rabbet(o.left, run, 1, y), rabbet(o.right, run, -1, y), rabbet(o.lower, up, 1, x), rabbet(o.upper, up, -1, x)];
  }) : [
    ...frame.stiles.map((s, i) => groove(s, run, i === 0 ? 1 : -1, [stop(s, -1), stop(s, 1)])),
    ...frame.rails.flatMap((r, i) => [...(i > 0 ? [groove(r, up, -1, [0, 0])] : []), ...(i < last ? [groove(r, up, 1, [0, 0])] : [])]),
    ...muntins.flatMap((m) => [groove(m, run, -1, [0, 0]), groove(m, run, 1, [0, 0])]),
  ];
  const across = (b: Board) => ({ thickness: thick, thicknessFrom: 'min' as const, thicknessInset: spanFromWorldOffset(b, through, [line[0] - b.position[through]!, line[1] - b.position[through]!])[0] });
  /** Every tenon: its part, the part it goes into and itself. */
  const railTenons = mitered ? [] : frame.rails.flatMap((r, i) => frame.stiles.map((s, k) => {
    const b = b0(r);
    const toward: -1 | 1 = i === 0 ? 1 : -1; // the opening's side of an outer rail
    const haunched = !rabbets && !stub && !inner(i) && past(s, toward === 1 ? -1 : 1) === 0;
    const t: Omit<RectTenon, 'id'> = {
      end: endFacing(b, run, k === 0 ? -1 : 1), length, width: b.width - inset - (inner(i) ? inset : outer(r)),
      // A stub's outer edge IS the rail's: placed from there, so no rounding leaves a sliver.
      ...(stub && !inner(i) ? { widthFrom: endFacing(b, up, toward === 1 ? -1 : 1), widthInset: 0 } : { widthFrom: inner(i) ? 'min' as const : endFacing(b, up, toward), widthInset: inset }),
      ...across(b),
      ...(haunched ? { haunchFrom: endFacing(b, up, toward === 1 ? -1 : 1), haunchInset: 0, haunchLength: f.groove } : {}),
    };
    return { part: r, into: s, t };
  }));
  const tenons = [...railTenons, ...frame.rows.flatMap((row, k) => row.flatMap((m) => ([-1, 1] as const).map((side) => {
    const b = b0(m);
    const t: Omit<RectTenon, 'id'> = { end: endFacing(b, up, side), length: short, width: b.width - 2 * inset, widthFrom: 'min', widthInset: inset, ...across(b) };
    return { part: m, into: frame.rails[side === -1 ? k : k + 1]!, t };
  })))];

  let out = doc;
  const part = (id: string) => worldParts(out).find((b) => b.id === id)!;
  const had = new Map(members.map((id) => [id, new Set(b0(id).cuts.map((c) => c.id))]));
  const kept = new Map<string, number>(); // grooves the user cut already, the very ones planned
  const linkedTo = (x: string) => pfLinked(members.filter((id) => id === x || (b0(id).shape !== undefined && b0(id).shape === b0(x).shape)).map(nameOf));
  for (const g of grooves) {
    const b = part(g.id);
    // A cut that came through a link and is none of this part's own.
    if (b.cuts.some((c) => !had.get(g.id)!.has(c.id) && !grooves.some((x) => x.id === g.id && sameGroove(c, x.cut)))) return linkedTo(g.id);
    const same = b.cuts.find((c) => sameGroove(c, g.cut));
    if (same) { if (had.get(g.id)!.has(same.id)) kept.set(g.id, (kept.get(g.id) ?? 0) + 1); continue; }
    const added: Cut = { id: mint(), ...g.cut };
    const next: Board = { ...b, cuts: [...b.cuts, added] };
    if (dovetailCutRefusal(next, added) !== null) return dovetailMoveClear(nameOf(g.id));
    if (fingerCutInZone(b, added)) return boxMoveClear(nameOf(g.id));
    // Two rabbeted frames on one leg: their rabbets may meet at its inside corner, which only comes away (R10). Nothing else is left out.
    const seen = rabbets ? { ...b, cuts: b.cuts.filter((c) => !(c.face !== added.face && c.across === 'length' && c.undercut === undefined && /rabbet$/.test(cutLabel(b, c)))) } : b;
    if (featuresMeeting(mitered ? { ...seen, angleCuts: seen.angleCuts.filter((c) => c !== endMiterOf(b, 'min') && c !== endMiterOf(b, 'max')) } : seen, reachedRegion(next, added), 'min', null).some((x) => x !== 'band') || builtTenons(next).length < builtTenons(b).length
      || (['min', 'max'] as const).some((e) => addedRectTenonFaults(b, next, e).length > 0)) return pfMeets(nameOf(g.id), f.held);
    out = mapWorld(out, (w) => w.map((x) => (x.id === g.id ? { ...x, cuts: [...x.cuts, added] } : x)));
  }
  // F10: each member holds the cuts it held and the grooves planned for it, no more: a linked copy grooved otherwise gives it something else.
  const now = new Map(worldParts(out).map((b) => [b.id, b]));
  const amiss = members.find((id) => now.get(id)!.cuts.length !== b0(id).cuts.length + grooves.filter((g) => g.id === id).length - (kept.get(id) ?? 0));
  if (amiss !== undefined) return linkedTo(amiss);

  for (const { part: rail, t } of tenons) {
    if (rectTenonAt(part(rail), t.end)) continue; // given by a linked part's: none was here before
    const id = mint();
    const grown = growForTenon(out, rail, t.end, t.length, (b) => [...rectTenonsOf(b), { id, ...t }]);
    if (typeof grown === 'string') return grown;
    out = grown;
    const after = part(rail);
    const fault = rectTenonFaults(after, rectTenonAt(after, t.end)!)[0];
    if (fault) return rectTenonFaultText(fault);
  }

  /** The part each of `rail`'s tenons is seated in and the mortise there, by tenon id. */
  const seats = (rail: string) => {
    const boards = worldParts(out);
    return new Map(mortiseJointsOf(boards, out.bandTypes).filter((j) => boards[j.tenonPart]!.id === rail).map((j) => [j.tenon, { into: boards[j.mortisePart]!.id, mortise: j.mortise }]));
  };
  /** The joints so far that part `id` had no mortise of its own for. */
  const cutInto = new Map<string, number>();
  /** The mortises part `id` holds past its own and those of the joints so far: a linked part's. */
  const strayMortises = (id: string) => mortisesOf(part(id)).length - mortisesOf(b0(id)).length - (cutInto.get(id) ?? 0);
  if (!stub) for (const { part: rail, into: stile, t } of tenons) {
    const id = rectTenonAt(part(rail), t.end)!.id;
    const seat = seats(rail).get(id);
    const own = seat?.into === stile && mortisesOf(b0(stile)).some((m) => m.id === seat.mortise);
    if (seat?.into === stile) { if (!own) cutInto.set(stile, (cutInto.get(stile) ?? 0) + 1); continue; } // through a linked part, or a mortise already there
    const plan = mortiseToFitPlan(out, rail, id);
    if (typeof plan === 'string') return plan !== mortiseFaultText('meets') ? plan : strayMortises(stile) > 0 ? linkedTo(stile) : pfMortiseMeets(nameOf(stile));
    const added = { id: mint(), ...plan.mortise };
    const b = part(stile);
    const zone = mortiseZoneHit(b, [added]);
    if (zone !== null) return (zone === 'box' ? boxMoveClear : dovetailMoveClear)(nameOf(stile));
    const next = withMortises(b, [...mortisesOf(b), added]);
    for (const e of ['min', 'max'] as const) {
      const hit = addedRectTenonFaults(b, next, e)[0];
      if (hit) return rectTenonFaultText(faultOfKey(hit));
    }
    out = mapWorld(out, (w) => w.map((x) => (x.id === stile ? next : x)));
    cutInto.set(stile, (cutInto.get(stile) ?? 0) + 1);
  }
  // N10: a linked rail given another one's mortises.
  const stray = members.find((id) => strayMortises(id) !== 0);
  if (stray !== undefined) return linkedTo(stray);
  const boards = worldParts(out);
  const held = stub ? new Map(stubTenonsOf(boards).map((s) => [`${boards[s.tenonPart]!.id}|${s.tenon}`, boards[s.groovePart]!.id])) : null;
  const loose = tenons.find(({ part: p, into, t }) => held ? held.get(`${p}|${rectTenonAt(part(p), t.end)!.id}`) !== into : seats(p).get(rectTenonAt(part(p), t.end)!.id)?.into !== into);
  if (loose !== undefined) return pfNotSeated(nameOf(loose.part), nameOf(loose.into));

  // F10: nothing outside the frame changed but another placement of its own parts.
  const own = new Map(members.map((id) => [storageKey(doc, id), id]));
  for (const b of worldParts(out)) {
    if (own.has(storageKey(doc, b.id)) || JSON.stringify(b) === JSON.stringify(b0(b.id))) continue;
    return pfLinkedOutside(nameOf(members.find((id) => b0(id).shape !== undefined && b0(id).shape === b.shape) ?? members[0]!), nameOf(b.id));
  }

  // F8: a panel in each opening, its length up the world's vertical where the frame has one.
  const panels = new Set<string>();
  const home = () => containerAt(out, container)!;
  /** A new part filling world `box`, its length along `long` and its width along `wide2`; `shape` cuts it before it is laid in. */
  const fill = (name: string, box: readonly (readonly [number, number])[], long: number, wide2: number, material: string, shape: (b: Board) => Board = (b) => b) => {
    const dims = { length: box[long]![1] - box[long]![0], width: box[wide2]![1] - box[wide2]![0], thickness: box[through]![1] - box[through]![0] };
    const h = home();
    const added = shape(createBoard({
      id: mint(), name: uniqueName(name, [...h.boards, ...h.instances]), ...dims, ...laid(dims, { length: long, width: wide2, thickness: through }),
      position: box.map((s) => s[0]) as Board['position'], grain: 'length', material,
    }));
    const at = joinPath(container, added.id);
    panels.add(added.id);
    // fu 931: `insertItems` reads a position as LOCAL; the part is set at its WORLD place through `mapWorld`.
    out = mapWorld(insertItems(out, container, { boards: [added] }), (w) => w.map((x) => (x.id === at ? { ...added, id: at } : x)));
  };
  const long = run === 1 ? run : up;
  const wood = b0(frame.rails[0]!).material;
  for (const o of openings) {
    const [side, rise] = [across0(o, reach), rise0(o, reach)];
    fill('Panel', [0, 1, 2].map((k) => (k === up ? rise : k === run ? side : panelLine)), long, long === up ? run : up, picked,
      (b) => (slope ? { ...b, angleCuts: raisedEdges(b, endFacing(b, through, f.other ? -1 : 1), slope.bevel, slope.leg).map((c) => ({ id: mint(), ...c })) } : b));
  }
  // Glazing stops spec T2, T3: four strips an opening, in its rabbets behind the panel; the long side of a miter outward.
  if (stops) for (const o of openings) {
    const [side, rise] = [across0(o, f.groove), rise0(o, f.groove)];
    const back = behind([o.left, o.right, o.lower, o.upper]).box;
    const mitered = f.stops === 'mitered';
    const strip = (axis: number, out1: -1 | 1) => {
      const beside = axis === up ? run : up; // the strip's width
      const [lo, hi] = beside === run ? side : rise;
      const whole = axis === up ? rise : side;
      const along: [number, number] = mitered || axis === run ? whole : [whole[0] + f.groove, whole[1] - f.groove];
      const wide1: [number, number] = out1 === -1 ? [lo, lo + f.groove] : [hi - f.groove, hi];
      fill('Stop', [0, 1, 2].map((k) => (k === axis ? along : k === beside ? wide1 : back)), axis, beside, wood, (b) => (mitered ? {
        ...b, angleCuts: (['min', 'max'] as const).map((end) => ({ id: mint(), ...miterCut({ end, across: 'width', longSide: endFacing(b, beside, out1), ratio: 1 }, b) })),
      } : b));
    };
    strip(run, -1); strip(run, 1); strip(up, -1); strip(up, 1);
  }

  // No wood in two places that was not before: a panel already standing in the opening, another frame's tenons in a shared leg.
  const overlaps = (d: SloydDocument) => checkDesign(flatDocument(d), { width: null, depth: null, height: null, maxParts: Infinity }).filter((v) => v.kind === 'overlap').map((v) => v.parts);
  const before = new Set(overlaps(doc).map((p) => p.join('\n')));
  const hit = overlaps(out).find((p) => !before.has(p.join('\n')));
  if (hit) {
    // The frame's own part first (a new panel before a stile): the other one is what stands in the way.
    const flat = flatDocument(out).boards;
    const rank = (name: string) => { const id = flat.find((b) => b.name === name)!.id; return panels.has(lastSegment(id)) ? 0 : own.has(storageKey(out, id)) ? 1 : 2; };
    const [a, b] = [...hit].sort((x, y) => rank(x) - rank(y)) as [string, string];
    return (rank(b) === 2 ? pfOverlaps : pfOverlapsOwn)(a, b);
  }
  return { doc: out, panels: frame.openings, tenons: railTenons.length, length, muntins: muntins.length === 0 ? null : { tenons: tenons.length - railTenons.length, length: short }, stops: stops ? 4 * openings.length : 0, raised: slope && { bevel: slope.bevel, edge: stock - slope.leg } };
}
