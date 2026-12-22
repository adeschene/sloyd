import type { Board, Cut, RectTenon, SloydDocument } from './types';
import { axisDimensions, boardExtents, endFacing, spanFromWorldOffset } from './geometry';
import { containerAt, displayNames, flatDocument, instancesOn, joinPath, parentPath, worldParts } from './tree';
import { mapWorld, storageKey } from './treeEdit';
import { insertItems } from './treeOps';
import { createBoard } from './document';
import { checkDesign } from './designCheck';
import { buttJoints } from './biscuits';
import { growForTenon } from './tenonGrow';
import { floorToGrid } from './stretchers';
import { reachedRegion } from './cuts';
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
import { mortiseFaultText, rectTenonFaultText } from './rectTenonText';
import { slidingEndTaken } from './slidingDovetailText';
import {
  PF_CONTAINERS, PF_ROOM, PF_SIZES, pfLinked, pfLinkedOutside, pfMeets, pfMirrored, pfMortiseMeets, pfNotSeated, pfOverlaps, pfRail, pfStile, pfTenonShort, pfThin,
} from './panelFrameText';
import { leans } from './lean';
import { uniqueName } from './names';
import { TOUCH } from './checkTolerances';
import { isMetric, type Units } from '../units/length';
import { EPS } from './tolerance';

/**
 * FRAME AND PANEL in one action (fu 1223, spec `2026-12-22-sloyd-frame-and-panel-design.md`): two stiles and the rails butted between them get their
 * grooves, haunched tenons, mortises and panels. All or nothing; everything made is an ordinary feature or an ordinary part, nothing says they belong
 * together. The rules of a mortise in a groove are `mortises.ts`' (`mortiseGroove`, fu 759); each mortise is `mortiseToFitPlan`'s.
 */

/** The section's fields: `panel` the panels' thickness (the grooves' width and the tenons' thickness too), `tenon` null for Auto. */
export interface PanelFrameFields { panel: number; groove: number; tenon: number | null; room: number }

const pick = (units: Units, mm: number, inches: number) => (isMetric(units) ? mm / 25.4 : inches);
export const panelFrameDefaults = (units: Units): PanelFrameFields => ({ panel: pick(units, 6, 0.25), groove: pick(units, 10, 0.375), tenon: null, room: pick(units, 1.5, 1 / 16) });
/** The wood kept each side of a groove; past Auto's mortise, and Auto's least tenon past the groove; the least tenon width; Auto's longest tenon. */
const besideGroove = (u: Units) => pick(u, 3, 1 / 8);
const pastMortise = (u: Units) => pick(u, 6, 1 / 4);
const leastTenon = (u: Units) => pick(u, 12, 1 / 2);
const longestAuto = (u: Units) => pick(u, 38, 1.5);

/** A frame waiting to be joined: world ids, the stiles by their place along `run`, the rails along `up` (the stiles' length), `through` across the frame. */
interface PanelFrame { stiles: [string, string]; rails: string[]; up: number; run: number; through: number }

/** The frame the selected parts `ids` make, all of them (F1, F2); null for anything else, never a refusal. */
export function panelFrameOf(doc: SloydDocument, ids: readonly string[]): PanelFrame | null {
  if (ids.length < 4) return null;
  const world = new Map(worldParts(doc).map((b) => [b.id, b]));
  const parts = ids.map((id) => world.get(id));
  if (parts.some((b) => b === undefined || leans(b))) return null;
  const butts = buttJoints(flatDocument(doc), ids);
  if (typeof butts === 'string') return null;
  const ends = butts.filter((j) => j.kind === 'end-edge' || j.kind === 'end-face');
  const stiles = [...new Set(ends.map((j) => j.b))];
  const rails = ids.filter((id) => !stiles.includes(id));
  if (stiles.length !== 2 || rails.length < 2) return null;
  const axisOf = (b: Board, d: 'length' | 'width') => axisDimensions(b).indexOf(d);
  const [s1, s2] = stiles.map((id) => world.get(id)!) as [Board, Board];
  const up = axisOf(s1, 'length');
  const run = axisOf(world.get(rails[0]!)!, 'length');
  if (axisOf(s2, 'length') !== up || run === up) return null;
  const whole = rails.every((id) => {
    const b = world.get(id)!;
    const mine = ends.filter((j) => j.a === id);
    return axisOf(b, 'length') === run && axisOf(b, 'width') === up && mine.length === 2 && mine[0]!.b !== mine[1]!.b;
  });
  if (!whole) return null;
  const at = (id: string, k: number) => world.get(id)!.position[k]!;
  stiles.sort((a, b) => at(a, run) - at(b, run));
  rails.sort((a, b) => at(a, up) - at(b, up));
  if (rails.some((id, i) => i > 0 && at(id, up) - at(rails[i - 1]!, up) - world.get(rails[i - 1]!)!.width <= TOUCH)) return null;
  return { stiles: stiles as [string, string], rails, up, run, through: 3 - up - run };
}

const near = (x: number, y: number) => Math.abs(x - y) <= 1e-6;
const CUT_NUMBERS = ['offset', 'width', 'depth', 'stopMin', 'stopMax'] as const;
const sameGroove = (x: Cut, y: Omit<Cut, 'id'>) => x.undercut === undefined && x.face === y.face && x.from === y.from && x.across === y.across
  && CUT_NUMBERS.every((k) => near(x[k], y[k]));
const TENON_NUMBERS = ['length', 'width', 'widthInset', 'thickness', 'thicknessInset', 'haunchInset', 'haunchLength'] as const;
const sameTenon = (x: RectTenon, y: RectTenon) => x.widthFrom === y.widthFrom && x.thicknessFrom === y.thicknessFrom && x.haunchFrom === y.haunchFrom
  && TENON_NUMBERS.every((k) => near(x[k] ?? 0, y[k] ?? 0));

/** `length`, `width` and `thickness` as the plan gives them, and the turn that lays each along its world axis. */
function laid(dims: { length: number; width: number; thickness: number }, axes: { length: number; width: number; thickness: number }): Pick<Board, 'posture' | 'rotation'> {
  const posture = axes.length === 1 ? 'upright' : axes.width === 1 ? 'on-edge' : 'flat';
  const rotation = ([0, 90] as const).find((r) => axisDimensions(createBoard({ ...dims, posture, rotation: r })).indexOf('length') === axes.length
    && axisDimensions(createBoard({ ...dims, posture, rotation: r })).indexOf('width') === axes.width)!;
  return { posture, rotation };
}

interface PanelFramePlan { doc: SloydDocument; panels: number; tenons: number; length: number }

export function panelFramePlan(doc: SloydDocument, ids: readonly string[], f: PanelFrameFields, mint: () => string): PanelFramePlan | string | null {
  const frame = panelFrameOf(doc, ids);
  if (frame === null) return null;
  const { units } = doc;
  const { up, run, through } = frame;
  if (![f.panel, f.groove, f.tenon ?? 1].every((v) => Number.isFinite(v) && v > 0)) return PF_SIZES;
  if (!(f.room >= 0 && f.room < f.groove - EPS)) return PF_ROOM;
  const names = displayNames(doc);
  const nameOf = (id: string) => names.get(id) ?? id;
  const world0 = new Map(worldParts(doc).map((b) => [b.id, b]));
  const b0 = (id: string) => world0.get(id)!;
  const members = [...frame.stiles, ...frame.rails];
  const container = parentPath(members[0]!);
  if (members.some((id) => parentPath(id) !== container)) return PF_CONTAINERS;
  if (container !== null && (instancesOn(doc, container) ?? []).some((i) => i.mirrored === true)) return pfMirrored(nameOf(members[0]!));
  const span = (b: Board, k: number): [number, number] => [b.position[k]!, b.position[k]! + boardExtents(b)[k]!];
  for (const id of frame.rails) for (const e of ['min', 'max'] as const) if (rectTenonAt(b0(id), e)) return slidingEndTaken(nameOf(id));

  // F3: the grooves' line, the middle of the thickness every part shares.
  const shared = [Math.max(...members.map((id) => span(b0(id), through)[0])), Math.min(...members.map((id) => span(b0(id), through)[1]))] as const;
  const line: [number, number] = [(shared[0] + shared[1] - f.panel) / 2, (shared[0] + shared[1] + f.panel) / 2];
  for (const id of members) {
    const [lo, hi] = span(b0(id), through);
    if (Math.min(line[0] - lo, hi - line[1]) < besideGroove(units) - EPS) return pfThin(nameOf(id), besideGroove(units), units);
  }

  // F5: one tenon length for the frame, Auto by its narrower stile.
  if (f.tenon !== null && f.tenon <= f.groove + EPS) return pfTenonShort;
  const wide = (id: string) => boardExtents(b0(id))[run]!;
  const narrow = wide(frame.stiles[0]) <= wide(frame.stiles[1]) ? frame.stiles[0] : frame.stiles[1];
  const length = f.tenon ?? Math.min(longestAuto(units), floorToGrid(wide(narrow) - mortiseClearance(units) - pastMortise(units), units));
  // Auto asks for a tenon that holds: well past the groove's floor.
  if (f.tenon === null && length < f.groove + pastMortise(units) - EPS) return pfStile(nameOf(narrow));
  /** The outer shoulder of rail `id`'s tenons: a third of what the groove leaves. */
  const outer = (id: string) => floorToGrid((b0(id).width - f.groove) / 3, units);
  const last = frame.rails.length - 1;
  const inner = (i: number) => i > 0 && i < last;
  for (const [i, id] of frame.rails.entries()) {
    const w = b0(id).width - f.groove - (inner(i) ? f.groove : outer(id));
    if (w < leastTenon(units) - EPS) return pfRail(nameOf(id), leastTenon(units), units);
  }

  // The plan, in the document's own numbers, before anything is changed.
  const groove = (id: string, axis: number, side: -1 | 1, stops: [number, number]): { id: string; cut: Omit<Cut, 'id'> } => {
    const b = b0(id);
    const [offset] = spanFromWorldOffset(b, through, [line[0] - b.position[through]!, line[1] - b.position[through]!]);
    const low = endFacing(b, axisDimensions(b).indexOf('length'), -1);
    return { id, cut: {
      face: axisDimensions(b)[axis]!, from: endFacing(b, axis, side), across: 'length', offset, width: f.panel, depth: f.groove,
      stopMin: low === 'min' ? stops[0] : stops[1], stopMax: low === 'min' ? stops[1] : stops[0],
    } };
  };
  /** How far stile `s` runs on past the frame's outer rail on world side `side`, 0 when flush (F6). */
  const past = (s: string, side: -1 | 1) => {
    const rail = span(b0(frame.rails[side === -1 ? 0 : last]!), up);
    const stile = span(b0(s), up);
    const gap = side === -1 ? rail[0] - stile[0] : stile[1] - rail[1];
    return gap <= TOUCH ? 0 : gap;
  };
  const stop = (s: string, side: -1 | 1) => { const p = past(s, side); return p === 0 ? 0 : p + outer(frame.rails[side === -1 ? 0 : last]!); };
  const grooves = [
    ...frame.stiles.map((s, i) => groove(s, run, i === 0 ? 1 : -1, [stop(s, -1), stop(s, 1)])),
    ...frame.rails.flatMap((r, i) => [...(i > 0 ? [groove(r, up, -1, [0, 0])] : []), ...(i < last ? [groove(r, up, 1, [0, 0])] : [])]),
  ];
  const tenons = frame.rails.flatMap((r, i) => frame.stiles.map((s, k) => {
    const b = b0(r);
    const toward: -1 | 1 = i === 0 ? 1 : -1; // the opening's side of an outer rail
    const haunched = !inner(i) && past(s, toward === 1 ? -1 : 1) === 0;
    const t: Omit<RectTenon, 'id'> = {
      end: endFacing(b, run, k === 0 ? -1 : 1), length, width: b.width - f.groove - (inner(i) ? f.groove : outer(r)),
      widthFrom: inner(i) ? 'min' : endFacing(b, up, toward), widthInset: f.groove,
      thickness: f.panel, thicknessFrom: 'min', thicknessInset: spanFromWorldOffset(b, through, [line[0] - b.position[through]!, line[1] - b.position[through]!])[0],
      ...(haunched ? { haunchFrom: endFacing(b, up, toward === 1 ? -1 : 1), haunchInset: 0, haunchLength: f.groove } : {}),
    };
    return { rail: r, stile: s, t };
  }));

  let out = doc;
  const part = (id: string) => worldParts(out).find((b) => b.id === id)!;
  const linkedWords = (id: string) => pfLinked(members.filter((x) => x === id || (b0(x).shape !== undefined && b0(x).shape === b0(id).shape)).map(nameOf));
  /** F10: each member holds what it held and what is planned for it, no more: a linked copy cut otherwise gives it something else. */
  const linkedAmiss = (count: (b: Board) => number, planned: (id: string) => number): string | null => {
    const now = new Map(worldParts(out).map((b) => [b.id, b]));
    const bad = members.find((id) => count(now.get(id)!) !== count(b0(id)) + planned(id));
    return bad === undefined ? null : linkedWords(bad);
  };

  const had = new Map(members.map((id) => [id, new Set(b0(id).cuts.map((c) => c.id))]));
  const kept = new Map<string, number>(); // grooves the user cut already, the very ones planned
  for (const g of grooves) {
    const b = part(g.id);
    const same = b.cuts.find((c) => sameGroove(c, g.cut));
    if (same) { if (had.get(g.id)!.has(same.id)) kept.set(g.id, (kept.get(g.id) ?? 0) + 1); continue; }
    const added: Cut = { id: mint(), ...g.cut };
    const next: Board = { ...b, cuts: [...b.cuts, added] };
    if (dovetailCutRefusal(next, added) !== null) return dovetailMoveClear(nameOf(g.id));
    if (fingerCutInZone(b, added)) return boxMoveClear(nameOf(g.id));
    if (featuresMeeting(b, reachedRegion(next, added), 'min', null).some((x) => x !== 'band') || builtTenons(next).length < builtTenons(b).length
      || (['min', 'max'] as const).some((e) => addedRectTenonFaults(b, next, e).length > 0)) return pfMeets(nameOf(g.id));
    out = mapWorld(out, (w) => w.map((x) => (x.id === g.id ? { ...x, cuts: [...x.cuts, added] } : x)));
  }
  const cutsAmiss = linkedAmiss((b) => b.cuts.length, (id) => grooves.filter((g) => g.id === id).length - (kept.get(id) ?? 0));
  if (cutsAmiss !== null) return cutsAmiss;

  for (const { rail, t } of tenons) {
    const own = rectTenonAt(part(rail), t.end);
    const id = own?.id ?? mint();
    if (own) { // given by a linked copy's: none was here before
      if (!sameTenon(own, { id, ...t })) return linkedWords(rail);
      continue;
    }
    const grown = growForTenon(out, rail, t.end, length, (b) => [...rectTenonsOf(b), { id, ...t }]);
    if (typeof grown === 'string') return grown;
    out = grown;
    const after = part(rail);
    const fault = rectTenonFaults(after, rectTenonAt(after, t.end)!)[0];
    if (fault) return rectTenonFaultText(fault);
  }
  const tenonsAmiss = linkedAmiss((b) => rectTenonsOf(b).length, (id) => tenons.filter((x) => x.rail === id).length);
  if (tenonsAmiss !== null) return tenonsAmiss;

  /** The mortise's part each of `rail`'s tenons is seated in, by tenon id. */
  const seats = (rail: string) => {
    const boards = worldParts(out);
    return new Map(mortiseJointsOf(boards, out.bandTypes).filter((j) => boards[j.tenonPart]!.id === rail).map((j) => [j.tenon, boards[j.mortisePart]!.id]));
  };
  for (const { rail, stile, t } of tenons) {
    const id = rectTenonAt(part(rail), t.end)!.id;
    if (seats(rail).get(id) === stile) continue; // through a linked stile
    const plan = mortiseToFitPlan(out, rail, id);
    if (typeof plan === 'string') return plan === mortiseFaultText('meets') ? pfMortiseMeets(nameOf(stile)) : plan;
    if (plan.receiverId !== stile) return pfNotSeated(nameOf(rail));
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
  }
  const mortisesAmiss = linkedAmiss((b) => mortisesOf(b).length, (id) => (frame.stiles.includes(id) ? frame.rails.length : 0));
  if (mortisesAmiss !== null) return mortisesAmiss;
  const loose = frame.rails.find((r) => { const s = seats(r); return s.size !== 2 || frame.stiles.some((x) => ![...s.values()].includes(x)); });
  if (loose !== undefined) return pfNotSeated(nameOf(loose));

  // F10: nothing outside the frame changed but another placement of its own parts.
  const own = new Map(members.map((id) => [storageKey(doc, id), id]));
  for (const b of worldParts(out)) {
    if (own.has(storageKey(doc, b.id)) || JSON.stringify(b) === JSON.stringify(b0(b.id))) continue;
    return pfLinkedOutside(nameOf(members.find((id) => b0(id).shape !== undefined && b0(id).shape === b.shape) ?? members[0]!), nameOf(b.id));
  }

  // F8: a panel in each opening, its length up the world's vertical where the frame has one.
  const reach = f.groove - f.room;
  const long = run === 1 ? run : up;
  const side: [number, number] = [span(b0(frame.stiles[0]), run)[1] - reach, span(b0(frame.stiles[1]), run)[0] + reach];
  for (let i = 0; i < last; i += 1) {
    const rise: [number, number] = [span(b0(frame.rails[i]!), up)[1] - reach, span(b0(frame.rails[i + 1]!), up)[0] + reach];
    const box = [0, 1, 2].map((k) => (k === up ? rise : k === run ? side : line));
    const wide2 = long === up ? run : up;
    const dims = { length: box[long]![1]! - box[long]![0]!, width: box[wide2]![1]! - box[wide2]![0]!, thickness: f.panel };
    const home = containerAt(out, container)!;
    const panel = createBoard({
      id: mint(), name: uniqueName('Panel', [...home.boards, ...home.instances]), ...dims, ...laid(dims, { length: long, width: wide2, thickness: through }),
      position: box.map((s) => s[0]!) as Board['position'], grain: 'length', material: b0(frame.rails[0]!).material,
    });
    const at = joinPath(container, panel.id);
    // fu 931: `insertItems` reads a position as LOCAL; the panel is set at its WORLD place through `mapWorld`.
    out = mapWorld(insertItems(out, container, { boards: [panel] }), (w) => w.map((x) => (x.id === at ? { ...panel, id: at } : x)));
  }

  // No wood in two places that was not before: a panel already standing in the opening, another frame's tenons in a shared leg.
  const overlaps = (d: SloydDocument) => checkDesign(flatDocument(d), { width: null, depth: null, height: null, maxParts: Infinity }).filter((v) => v.kind === 'overlap').map((v) => v.parts);
  const before = new Set(overlaps(doc).map((p) => p.join('\n')));
  const hit = overlaps(out).find((p) => !before.has(p.join('\n')));
  if (hit) return pfOverlaps(hit[0]!, hit[1]!);
  return { doc: out, panels: last, tenons: tenons.length, length };
}
