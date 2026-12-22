import { roundLine } from './roundStockText';
import type { AngleCut, BandType, BiscuitSlot, Board, CurveCut, CutFrom, Dimension, HoleRow, MiterKey, MiterSlot, Mortise, ProfileCut } from './types';
import { dominoKeyText, looseTenonKeyText } from './looseTenonText';
import type { Vec3 } from './frames';
import { formatLength, type Units } from '../units/length';
import { DIMENSION_ORDER } from './geometry';
import { toWorld } from './snapPoints';
import { holeFaults } from './holeFaults';
import { edgeName, entryInWood, holePitchText, holeSizeText, openEdges, taperWords } from './holeText';
import { pointHonoured } from './holeFaults';
import { isTilted } from './holeTilt';
import { acrossOnly, angleDegrees, compoundSaw } from './angleText';
import { angleCutRemovesNothing, chamferFields, deepestCorner, depthAt, keptHalfSpace, miterDegrees, taperFields } from './angleCuts';
import { archFields, bowFields, cornerFields, cutoutFields, freeFields, handholdFields, spanOf } from './curves';
import { curveFaulted, curveLineEntries, filletWords, segmentWords, profileName, stopKeyWords, stoppedKey, sweptRun } from './curveText';
import { endToEnd, geometryBoard, profileFields, viewProfileFaults } from './profiles';
import { BAND_SIDES, bandFaults, sameSide } from './banding';
import { faceOutline, sideStretch } from './profilePath';
import { degreesOf, leanMap, resultantDeg, sightlineDeg, swings, worldSlopes } from './lean';
import { tenonFaults } from './roundTenons';
import { tenonDiameterText, tenonTaperWords, tenonPinWords, tenonWedgeWords } from './tenonText';
import { rectTenonFaults } from './rectTenons';
import { mortiseAcrossPlace, mortiseFaults } from './mortises';
import { mortiseTenonKeyText, rectTenonText, mortiseText, stubTenonKeyText, throughRelationText } from './rectTenonText';
import { drawbore, type MortiseTenonOf, type ThroughRelation } from './mortiseJoints';
import { dovetailFaults } from './dovetails';
import { dovetailsOf } from './dovetailModel';
import { slopeText, tailWord } from './dovetailText';
import { dovetailPlainWords, fingerPlainWords } from './plainWood';
import { fingerSets, type FingerSet } from './boxJoints';
import { miterSlotsOf, slotFace } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { miterSlotKeyText, splinedMiterKeyText } from './splineText';
import { isBiscuitSlot } from './biscuitModel';
import { biscuitJointKeyText, biscuitSlotKeyText } from './biscuitText';
import { acrossDim, biscuitSlotsOf, faceSlotFace } from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { miterKeysOf } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { keyedMiterKeyText, miterKeyKeyText } from './keyText';
import { acrossPlace, printedRows } from './biscuitRows';
import type { SlotFamily, SlotJoint } from './slotJointKeys';

/**
 * The Plans sheet's feature keys (feature callouts spec §2.2, §3): ONE home for a feature's identity, the segment tags it
 * owns, its key line (a short bench line: what it is and its key size, never where, but for an uneven corner's plain wood, fu 652 — the tag on the drawing is the where,
 * and the part diagram has the stations) and the directions it shows true from. Lengths through the document's units
 * (inv 52); every string built here (inv 19).
 */
export type FeatureKind = 'hole' | 'angle' | 'curve' | 'band' | 'tenon' | 'dovetail' | 'box' | 'mortise' | 'slot' | 'biscuit' | 'key';
export const featureTag = (part: string, kind: FeatureKind, id: string) => `${part}:${kind}:${id}`;
export const FAULT_SUFFIX = ' — check the cut list';

export interface PartFeature {
  key: string;
  tags: string[];
  part: string;
  text: string;
  trueAxis: Vec3 | null;
  trueNormal: Vec3 | null;
  /** The joint instance a feature belongs to, so `planKeys` keys the joint's two features as ONE instance: a box feature from a
   *  PAIRED end (joint callouts spec, Amended 2026-11-29, JC-1), its corner's trio-local `FingerCorner.key`; a seated rect tenon
   *  or its mortise (fu 714), the trio's `TrioMortiseTenon.joint` (`mt:…`). Absent everywhere else (never `undefined`). */
  corner?: string;
}

/** The plain wood at the corner this part's end makes, in the callouts' words (`trioPlainWood`, fu 652). */
type PlainOf = (dim: Dimension, end: CutFrom) => string | undefined;

const ORIGIN = { length: 0, width: 0, thickness: 0 };
/** A board-local direction in the drawing's frame, unit length (the composition's turn and mirror resolved by toWorld). */
function worldDir(b: Board, v: readonly number[]): Vec3 {
  const o = toWorld(b, ORIGIN);
  const p = toWorld(b, { length: v[0]!, width: v[1]!, thickness: v[2]! });
  const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  const l = Math.hypot(d[0]!, d[1]!, d[2]!);
  return [d[0]! / l, d[1]! / l, d[2]! / l];
}
const axisOf = (b: Board, dim: Dimension) => worldDir(b, DIMENSION_ORDER.map((d) => (d === dim ? 1 : 0)));
const radiusOf = (span: number, rise: number) => (span * span / 4 + rise * rise) / (2 * rise);

function holeText(b: Board, r: HoleRow, units: Units): string {
  // A bore entering through an end cut's face prints its depth from the cut, as the bench line does (aprons spec §3.4).
  const size = holeSizeText(r, units, entryInWood(b, r), pointHonoured(b, r)) + openKey(b, r, units);
  return r.count === 1 ? `Hole ${size}` : `Row of ${r.count} holes, ${size}, every ${holePitchText(r, units)}`;
}
/** Open holes spec §7 (fu 331): the hole key line's words for a row with an open notch; part of the grouping text too. */
function openKey(b: Board, r: HoleRow, units: Units): string {
  // Fu 449: a reamed row's taper words follow (`taperWords`, the bench line's own), in the grouping text too.
  return (openEdges(b, r).length > 0 ? ', open at the edge' : '') + taperWords(b, r, units);
}

/** A dowel joint's key line for ONE part's side (fu 678, dowel hardware spec §4; a draft for the copy review fu 1008):
 *  `Dowel joint, <n> holes <size>`, the size as the hole's own key words (so an entering bore still reads `… deep from the end
 *  cut`), from the first member: a side's members share one line (`partFeatures` splits any whose words differ). */
function dowelKeyText(b: Board, rows: readonly HoleRow[], units: Units): string {
  const r = rows[0]!;
  return `Dowel joint, ${rows.length} ${rows.length === 1 ? 'hole' : 'holes'} ${holeSizeText(r, units, entryInWood(b, r), pointHonoured(b, r))}`;
}

/** An angle cut a later resize pushed past its part: its line runs deeper than the dimension it enters (fu 296's note),
 *  at its deepest corner (`deepestCorner`: a compound cut's full depth). */
export const overruns = (b: Board, c: AngleCut) => deepestCorner(c, b) > b[c.face] + 1e-9;

function angleText(b: Board, c: AngleCut, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  const deg = `${angleDegrees(c).toFixed(1)}°`;
  switch (c.kind) {
    // A compound miter (square-set legs §4) keys both angles — along, then across — as the bench line orders them.
    // The slopes are not saw settings (fu 470): the key gives those too, as the bench line does.
    case 'miter': {
      if (!c.across) return `Miter ${deg}`;
      const across = `${miterDegrees(Math.abs(c.across.rise)).toFixed(1)}°`;
      if (acrossOnly(c)) return `Miter ${across}`;
      const saw = compoundSaw(c);
      return `Compound miter ${deg} × ${across} (saw ${saw.miter.toFixed(1)}°, blade ${saw.blade.toFixed(1)}°)`;
    }
    case 'bevel': return `Bevel ${deg}`;
    case 'chamfer': {
      const cf = chamferFields(c, b);
      if (!cf) return `Chamfer ${deg}`;
      return cf.legFace === cf.legAlong ? `Chamfer ${f(cf.legFace)}` : `Chamfer ${f(cf.legFace)} × ${f(cf.legAlong)}`;
    }
    case 'taper': {
      const A = b[c.along];
      const t = taperFields(c, b);
      if (t.amount > 0 && Number.isFinite(t.start) && t.start > 0 && t.start <= A + 1e-9) return `Taper ${f(t.amount)} over ${f(t.start)}`;
      return `Taper ${f(Math.max(0, depthAt(c, 0)))} to ${f(Math.max(0, depthAt(c, A)))}`;
    }
  }
}

function curveText(c: CurveCut, b: Board, units: Units, collapsed: boolean): string {
  const f = (n: number) => formatLength(n, units);
  const prof = profileFields(c);
  // Final review F2: the fillet words too (THE bench line's helper), or a filleted and a plain profile share a letter.
  // A stopped profile (P15): `, stopped` — a key carries no positions, and a stopped one never collapses.
  if (prof) return `${profileName(prof, units)}${filletWords(prof, units)}${spanOf(c) ? stoppedKey(spanOf(c)!) : ''}${collapsed ? ' (4×)' : ''}`;
  const arch = archFields(c);
  if (arch) {
    if (arch.rise === arch.span / 2) return `Half-round notch, ${f(arch.span)} wide`;
    return `Arch, ${f(arch.span)} span, ${f(arch.rise)} rise (radius ${f(radiusOf(arch.span, arch.rise))})`;
  }
  const bow = bowFields(c, b);
  if (bow) return `Bow ${f(bow.rise)} over ${f(bow.span)} (radius ${f(radiusOf(bow.span, bow.rise))})`;
  const corner = cornerFields(c);
  if (corner) return `${collapsed ? 'Four rounded corners' : 'Rounded corner'}, ${f(corner.radius)} radius`;
  // fu 364 (free curves spec F6): a key carries no position, so each offset's station is from the curve's own start.
  const free = freeFields(c);
  if (free) return `Free curve, ${f(free.span)} span, offsets ${free.offsets.map((o) => `${f(o.depth)} at ${f(o.at - free.start)}`).join(', ')}`;
  // fu 1146 (b) (handholds spec H6): a key carries no position.
  const hold = handholdFields(c);
  // fu 1158 (a) (pocket floors spec F11): a round floor's radius after the depth.
  const floor = c.recess?.floor !== undefined ? `, ${f(c.recess.floor)} round floor` : '';
  if (hold && c.recess) return `Recess, ${f(hold.length)} × ${f(hold.width)}, ${f(c.recess.depth)} deep${floor}`;
  if (hold) return `Handhold, ${f(hold.length)} × ${f(hold.width)}`;
  // fu 1150 (c) (cut-outs spec C7).
  const cut = cutoutFields(c);
  // fu 1154 (a) (square corners spec S5): square corners said; a rounded key is as before.
  const square = cut?.radius === 0 ? ', square corners' : '';
  if (cut && c.recess) return `Pocket, ${f(cut.length)} × ${f(cut.width)}, ${f(c.recess.depth)} deep${floor}${square}`;
  if (cut) return `Cut-out, ${f(cut.length)} × ${f(cut.width)}${square}`;
  return `Curve: ${segmentWords(c)}`;
}

/** A swept profile's key (profile runs b1, Q7): `<name><fillet>, all round` / `…, round the corners`, or the straight
 *  key's words when it only follows its own side (an arch, a notch). The run words are `sweptRun`'s. */
function sweptText(b: Board, p: ProfileCut, units: Units): string {
  // A stopped run (one side's station, or two sides — profile runs b2, Q22) keys `, stopped` and no run words: a key carries no positions.
  if ('start' in p.run && !endToEnd(p.run)) {
    return `${profileName(p, units)}${filletWords(p, units)}${stopKeyWords(p.runout)}`;   // fu 1134 (b) (S7)
  }
  const run = sweptRun(b, p);
  return `${profileName(p, units)}${filletWords(p, units)}${run ? `, ${run}` : ''}`;
}

/** Whether a band type's name already carries its formatted thickness as a BOUNDED token (final review 1): starting the
 *  name or after a space, and ending it or followed by a space — so `Maple edging 1/4"` does, `Edging 1-1/4"` does not
 *  carry `1/4"`, and `Maple 16 mm` does not carry `6 mm`. */
const namesThickness = (name: string, thick: string): boolean => ` ${name} `.includes(` ${thick} `);

/** One key per band type a part uses (edge banding chunk 2, Q6): `<type name>[ <thickness>]: <sides>` (the thickness left
 *  out when the name already carries it, `namesThickness`), its sides in
 *  canonical order (faulted ones included, the key then carrying the fault suffix), types in canonical order of first use.
 *  Its tags: the band tag (on the glue lines and the untagged outline edges on its sides' planes, `drawView`) and, for each of its
 *  unfaulted bands on a curved stretch, every curve its stretch's chords carry — so no segment is retagged. Read off the
 *  STORED part, as `bandFaults` and the outline judge it. */
function bandFeatures(b: Board, units: Units, types: readonly BandType[]): PartFeature[] {
  if (types.length === 0 || b.bands.length === 0) return [];
  const faults = bandFaults(b, types);
  const out: PartFeature[] = [];
  const byType = new Map<string, { type: BandType; sides: string[]; faulted: boolean; curves: string[] }>();
  for (const side of BAND_SIDES) {
    const band = b.bands.find((x) => sameSide(x.side, side));
    const type = band && types.find((t) => t.id === band.type);
    if (!band || !type) continue;
    let entry = byType.get(type.id);
    if (!entry) { entry = { type, sides: [], faulted: false, curves: [] }; byType.set(type.id, entry); }
    entry.sides.push(edgeName({ dim: side.across, side: side.from }).slice(4));
    if (faults.some((f) => sameSide(f.side, side))) { entry.faulted = true; continue; }
    const outline = faceOutline(b);
    const st = outline && sideStretch(b, outline, side);
    if (!outline || !st) continue;
    const n = outline.chords.length;
    for (let i = st.from; ; i = (i + 1) % n) {
      const c = outline.chords[i]!.curve;
      if (c !== undefined && !entry.curves.includes(c)) entry.curves.push(c);
      if (i === st.to) break;
    }
  }
  for (const { type, sides, faulted, curves } of byType.values()) {
    const tag = featureTag(b.id, 'band', type.id);
    const thick = type.thickness > 0 && !namesThickness(type.name, formatLength(type.thickness, units))
      ? ` ${formatLength(type.thickness, units)}` : '';
    const text = `${type.name}${thick}: ${sides.join(', ')}`;
    out.push({
      key: tag, tags: [tag, ...curves.map((c) => featureTag(b.id, 'curve', c))], part: b.id,
      text: faulted ? text + FAULT_SUFFIX : text, trueAxis: axisOf(b, 'thickness'), trueNormal: null,
    });
  }
  return out;
}

/** A joint feature (joint callouts spec §3): one tag, its own key. */
const jointFeature = (b: Board, kind: FeatureKind, id: string, text: string, faulted: boolean, trueAxis: Vec3 | null, trueNormal: Vec3 | null): PartFeature => {
  const key = featureTag(b.id, kind, id);
  return { key, tags: [key], part: b.id, text: faulted ? text + FAULT_SUFFIX : text, trueAxis, trueNormal };
};

/**
 * The joints' keys (joint callouts spec §4, §6), read off the STORED part (the one `tenonFaults`, `dovetailFaults` and
 * `fingerSets` judge): one per stored tenon (`Round tenon <d> dia × <L> long`, the diameter at a hole's precision so tenon
 * and socket read alike; true across its axis), one per stored dovetail (`Through dovetails, …` / `Half-blind dovetails, …,
 * <lap> lap`; true face-on for the tails, end-on along `dim` for the pins), one per recognised finger set (`Box joint, …`,
 * plus what an uneven corner leaves plain, `1" plain above` (`plainWood.ts`, fu 652: said of the corner, so on both parts),
 * the odd finger only when the set has one — `oddEnd`, never a comparison of recognised numbers (inv 61); true face-on). No
 * role or position words (the plain wood's direction is the corner's, the same on both), so a corner's two parts print one string and share a letter. A rect tenon `mortiseTenonOf` seats
 * (unfaulted; the trio's lookup, fu 714) keys the mortise-and-tenon joint line (`mortiseTenonKeyText`) with `corner: joint`,
 * its tag and true axis unchanged; one `stubOf` finds held by a groove alone (stub frames spec ST3) says so; otherwise today's tenon line.
 */
function jointFeatures(b: Board, units: Units, relationOf?: (tenonId: string) => ThroughRelation | null | undefined,
  fingerSetOf?: (set: FingerSet) => FingerSet | undefined,
  cornerOf?: (dim: Dimension, end: CutFrom) => string | undefined, mortiseTenonOf?: MortiseTenonOf, plainOf?: PlainOf, stubOf?: (tenonId: string) => boolean): PartFeature[] {
  const f = (n: number) => formatLength(n, units);
  const out: PartFeature[] = [];
  for (const t of b.tenons ?? []) {
    // A tapered tenon (fu 449, tapered sockets spec §8): the bench line's taper words, without the place.
    out.push(jointFeature(b, 'tenon', t.id, `Round tenon ${tenonDiameterText(t, t.diameter, units)} dia × ${f(t.length)} long${tenonTaperWords(t, units)}${tenonWedgeWords(t, units)}${tenonPinWords(t, units)}`,
      tenonFaults(b, t).length > 0, null, axisOf(b, 'length')));
  }
  // Rectangular tenons share the round tenons' tag kind AND id scope (one `takeId` set per board), so a key never collides.
  for (const t of b.rectTenons ?? []) {
    const faulted = rectTenonFaults(b, t).length > 0;
    // A tenon the trio seats (fu 714): the joint's ONE line, built from the lookup's own parts (so both halves print it), and its
    // instance key; a faulted tenon never takes it, whatever the lookup says. The line already carries the through relation.
    const hit = faulted ? undefined : mortiseTenonOf?.('tenon', t.id);
    if (hit) {
      const text = mortiseTenonKeyText(hit.tenonBoard, hit.tenon, hit.mortiseBoard, hit.mortise, hit.relation, units, drawbore(hit.tenonBoard, hit.tenon, hit.mortiseBoard, hit.mortise));
      out.push({ ...jointFeature(b, 'tenon', t.id, text, false, null, axisOf(b, 'length')), corner: hit.joint });
      continue;
    }
    const rel = relationOf?.(t.id);
    const line = rectTenonText(b, t, units) + (rel ? `, ${throughRelationText(rel, units)}` : '');
    out.push(jointFeature(b, 'tenon', t.id, !faulted && stubOf?.(t.id) ? stubTenonKeyText(line) : line, faulted, null, axisOf(b, 'length')));
  }
  for (const d of dovetailsOf(b)) {
    const lipped = d.lap !== undefined && d.lip !== undefined;
    const head = `${d.lap === undefined ? 'Through' : lipped ? 'Lipped half-blind' : 'Half-blind'} dovetails, ${d.count} ${tailWord(d.count)}, ${slopeText(d.slope)}`;
    const faulted = dovetailFaults(b, d).length > 0;
    // An uneven corner's plain wood (fu 652), the corner's own words where the drawing paired it, so both parts share a letter.
    const plain = faulted ? '' : plainOf?.(d.dim, d.end) ?? dovetailPlainWords(b, d, units);
    out.push(jointFeature(b, 'dovetail', d.id, `${d.lap === undefined ? head : lipped ? `${head}, ${f(d.lap)} lap, ${f(d.lip!)} lip` : `${head}, ${f(d.lap)} lap`}${plain && `, ${plain}`}`,
      faulted, axisOf(b, d.role === 'tails' ? 'thickness' : d.dim), null));
  }
  if (b.cuts.length > 0) {
    for (const set of fingerSets(b)) {
      // The corner's reading (uneven corners PR-3): the lookup answers in this board's own frame; the key's id stays the stored set's.
      const printed = fingerSetOf?.(set) ?? set;
      const { count, width, odd } = printed.layout;
      const plain = plainOf?.(set.dim, set.end) ?? fingerPlainWords(b, printed, units);
      const text = `Box joint, ${count} fingers ${f(width)} wide${printed.oddEnd === null ? '' : ` (one odd finger ${f(odd)})`}${plain && `, ${plain}`}`;
      const feature = jointFeature(b, 'box', `${set.dim}-${set.end}`, text, false, axisOf(b, 'thickness'), null);
      // The corner it belongs to (JC-1), asked in this board's own frame; an unpaired end carries none.
      const corner = cornerOf?.(set.dim, set.end);
      out.push(corner === undefined ? feature : { ...feature, corner });
    }
  }
  return out;
}

export function partFeatures(b: Board, units: Units, bandTypes: readonly BandType[] = [],
  relationOf?: (tenonId: string) => ThroughRelation | null | undefined,
  slotJointOf?: (slotId: string, family: SlotFamily) => SlotJoint | undefined,
  fingerSetOf?: (set: FingerSet) => FingerSet | undefined,
  cornerOf?: (dim: Dimension, end: CutFrom) => string | undefined,
  mortiseTenonOf?: MortiseTenonOf,
  plainOf?: PlainOf,
  stubOf?: (tenonId: string) => boolean): PartFeature[] {
  const bands = bandFeatures(b, units, bandTypes);
  const joints = jointFeatures(b, units, relationOf, fingerSetOf, cornerOf, mortiseTenonOf, plainOf, stubOf);
  /*
   * Miter slots, face biscuit slots and key kerfs, read off the STORED part (the one each decider judges), in today's walk order:
   * miter slots, then face slots, then kerfs. An UNJOINED or faulted slot keeps its own key, byte for byte as before:
   *  - a spline slot `Spline slot <long> × <kerf>, <depth> deep`, kind `'slot'` (splined miters spec §5);
   *  - a miter or face BISCUIT slot `Biscuit slot #<size>`, kind `'biscuit'` (biscuits spec §5, butt biscuits spec §5);
   *  - a kerf `Miter key <kerf>, <depth> deep`, kind `'key'` (keyed miters spec §5);
   * each true edge-on to its miter face or slot face. A JOINED slot (slot joint callouts spec §3–§5; `slotJointOf`, the Plans
   * sheet's `planSlotJoints`) keys its JOINT instead: one feature per joint and per distinct slot line (§4.2: a hand-mixed joint
   * splits, each feature counting its own slots), placed where its first slot's key stood, keyed by that slot's tag, its tags
   * every member's EXISTING tag (§5: no new kinds, so `drawView`'s segments still carry them), its true direction the first slot's.
   * Its words are the joint's (`splinedMiterKeyText`, `biscuitJointKeyText`, `keyedMiterKeyText`), from its MEMBERS, never from
   * the lookup's slot list; a biscuit joint prints rows only when `printedRows` allows (§4.3). A faulted slot never takes joint
   * words (§4.4), whatever the lookup says. Without `slotJointOf`, today's keys exactly.
   * Mortises take the same path (loose tenon callouts spec §4.2, fu 904): a mortise the lookup joins (family `mortise`, kind
   * `loose-tenon`) keys its joint; its group key is its JOINT line (`same`), since its own line names its position. A Domino
   * joint (kind `domino`, decided by the lookup through `dominoOf`, never by this part's own mark; Dominos spec §7) prints
   * `dominoKeyText`; its group key also carries each member's size, so two sizes never share a line (the kind already keeps a
   * Domino apart from a shop-made joint).
   */
  type Member = { miter?: MiterSlot; face?: BiscuitSlot; kerf?: MiterKey; mortise?: Mortise; hole?: HoleRow };
  type Entry = { feature: PartFeature; joint?: SlotJoint; members: Member[] };
  const walk = (entries: Entry[], groups: Map<string, Entry>, family: SlotFamily, id: string, kind: FeatureKind, text: string,
    faulted: boolean, trueNormal: Vec3 | null, member: Member, trueAxis: Vec3 | null = null, same = text) => {
    const joint = faulted ? undefined : slotJointOf?.(id, family);
    const feature = jointFeature(b, kind, id, text, faulted, trueAxis, trueNormal);
    if (!joint) { entries.push({ feature, members: [] }); return; }
    // A Domino joint's members group by their size too (Dominos spec §7): read only once the lookup has called the joint a Domino.
    const size = joint.kind === 'domino' ? `|${member.mortise?.domino}` : '';
    const at = `${joint.kind}|${[...joint.slots].sort().join(',')}|${same}${size}`;
    const hit = groups.get(at);
    if (hit) { hit.feature.tags.push(feature.key); hit.members.push(member); return; }
    const entry: Entry = { feature, joint, members: [member] };
    groups.set(at, entry);
    entries.push(entry);
  };
  const jointText = (e: Entry): string => {
    const m = e.members;
    switch (e.joint!.kind) {
      case 'spline': return splinedMiterKeyText(m.map((x) => x.miter!), units,
        printedRows(m.map(({ miter: s }) => acrossPlace(s!.inset, s!.insetFrom, s!.short, slotFace(b, s!.end)!.V))));
      case 'key': return keyedMiterKeyText(m.map((x) => x.kerf!), units);
      case 'miter-biscuit': return biscuitJointKeyText('miter', m[0]!.miter!.biscuit!, m.length,
        printedRows(m.map(({ miter: s }) => acrossPlace(s!.inset, s!.insetFrom, s!.short, slotFace(b, s!.end)!.V)), 3));
      case 'face-biscuit': return biscuitJointKeyText('face', m[0]!.face!.biscuit, m.length,
        printedRows(m.map(({ face: s }) => acrossPlace(s!.inset, s!.acrossFrom, s!.short, b[acrossDim(s!)])), 3));
      // Two rows (fu 902, spec §5.6) only when `printedRows` allows, over the mortises' across centres.
      case 'loose-tenon': return looseTenonKeyText(m.map((x) => x.mortise!), units, printedRows(m.map((x) => mortiseAcrossPlace(b, x.mortise!))));
      case 'domino': return dominoKeyText(m.map((x) => x.mortise!), printedRows(m.map((x) => mortiseAcrossPlace(b, x.mortise!))));
      case 'dowel': return dowelKeyText(b, m.map((x) => x.hole!), units);
    }
  };
  const settle = (entries: Entry[]) => entries.map((e) => (e.joint ? { ...e.feature, text: jointText(e) } : e.feature));
  const slotEntries: Entry[] = [];
  const slotGroups = new Map<string, Entry>();
  for (const s of miterSlotsOf(b)) {
    const face = slotFace(b, s.end);
    const [kind, text] = isBiscuitSlot(s) ? ['biscuit' as const, biscuitSlotKeyText(s.biscuit!)] : ['slot' as const, miterSlotKeyText(s, units)];
    walk(slotEntries, slotGroups, 'slot', s.id, kind, text, miterSlotFaults(b, s, bandTypes).length > 0, face ? worldDir(b, face.n) : null, { miter: s });
  }
  for (const s of biscuitSlotsOf(b)) {
    walk(slotEntries, slotGroups, 'slot', s.id, 'biscuit', biscuitSlotKeyText(s.biscuit), biscuitSlotFaults(b, s, bandTypes).length > 0,
      worldDir(b, faceSlotFace(b, s).n), { face: s });
  }
  const keyEntries: Entry[] = [];
  const keyGroups = new Map<string, Entry>();
  for (const k of miterKeysOf(b)) {
    const face = slotFace(b, k.end);
    walk(keyEntries, keyGroups, 'key', k.id, 'key', miterKeyKeyText(k, units), miterKeyFaults(b, k, bandTypes).length > 0,
      face ? worldDir(b, face.n) : null, { kerf: k });
  }
  const slots = settle(slotEntries);
  const keys = settle(keyEntries);
  b = geometryBoard(b);
  const out: PartFeature[] = [];
  const push = (kind: FeatureKind, ids: string[], text: string, faulted: boolean, trueAxis: Vec3 | null, trueNormal: Vec3 | null) => {
    const tags = ids.map((id) => featureTag(b.id, kind, id));
    out.push({ key: tags[0]!, tags, part: b.id, text: faulted ? text + FAULT_SUFFIX : text, trueAxis, trueNormal });
  };
  // Hole rows through `walk` (fu 678): a row the lookup joins (family `hole`, kind `dowel`) keys its dowel joint; every other row
  // is `walk`'s unjoined feature, which is exactly today's (`jointFeature` builds what `push` did), in the same order.
  const holeEntries: Entry[] = [];
  const holeGroups = new Map<string, Entry>();
  for (const r of b.holes) {
    walk(holeEntries, holeGroups, 'hole', r.id, 'hole', holeText(b, r, units), holeFaults(b, r).length > 0, null, { hole: r },
      isTilted(r) ? null : axisOf(b, r.face), holeSizeText(r, units, entryInWood(b, r), pointHonoured(b, r)) + openKey(b, r, units));
  }
  out.push(...settle(holeEntries));
  for (const c of b.angleCuts) {
    // A cut that removes nothing at this size is no feature on paper (the cut list ignores it too; final review #2).
    if (angleCutRemovesNothing(b, c)) continue;
    const h = keptHalfSpace(b, c);
    push('angle', [c.id], angleText(b, c, units), overruns(b, c), null, h ? worldDir(b, h.n) : null);
  }
  // One feature per bench line: `curveLineEntries` is THE home of the four-corner collapse (curves spec Q6).
  for (const e of curveLineEntries(b, units)) {
    // A swept profile (profile runs b1) is in the view's `profiles`, never its curves: one id, its own entry (ids share the
    // curve scope, inv 33). It shows true looking down the thickness, where its path lies in plan.
    const swept = b.profiles.find((p) => p.id === e.ids[0]);
    if (swept) {
      push('curve', e.ids, sweptText(b, swept, units), viewProfileFaults(swept).length > 0, axisOf(b, 'thickness'), null);
      continue;
    }
    const cs = e.ids.map((id) => b.curves.find((c) => c.id === id)!);
    push('curve', e.ids, e.round !== undefined ? roundLine(e.round, units) : curveText(cs[0]!, b, units, e.ids.length === 4), cs.some((c) => curveFaulted(b, c)), axisOf(b, cs[0]!.through), null);
  }
  // Mortises (apron tenons spec §5.3): a hole-like feature, true looking down its face when square; judged with the band types.
  // A loose tenon's mortise keys its joint (fu 904), through `walk` as slots do, at the mortise's own place in the key.
  // A mortise the trio seats a rect tenon in (fu 714) keys the M&T joint's ONE line (the lookup's own parts, so both halves print
  // it) with its instance key, at the same place, and never reaches `walk` (so the loose path never sees it); a faulted mortise
  // never takes it, whatever the lookup says.
  const mortiseEntries: Entry[] = [];
  const mortiseGroups = new Map<string, Entry>();
  for (const m of b.mortises ?? []) {
    const faulted = mortiseFaults(b, m, bandTypes).length > 0;
    const trueAxis = m.tiltAlong || m.tiltAcross || m.twist ? null : axisOf(b, m.face);
    const hit = faulted ? undefined : mortiseTenonOf?.('mortise', m.id);
    if (hit) {
      const text = mortiseTenonKeyText(hit.tenonBoard, hit.tenon, hit.mortiseBoard, hit.mortise, hit.relation, units, drawbore(hit.tenonBoard, hit.tenon, hit.mortiseBoard, hit.mortise));
      mortiseEntries.push({ feature: { ...jointFeature(b, 'mortise', m.id, text, false, trueAxis, null), corner: hit.joint }, members: [] });
      continue;
    }
    walk(mortiseEntries, mortiseGroups, 'mortise', m.id, 'mortise', mortiseText(m, units, b), faulted, null,
      { mortise: m }, trueAxis, looseTenonKeyText([m], units));
  }
  out.push(...settle(mortiseEntries));
  out.push(...joints, ...slots, ...keys, ...bands);
  return out;
}

/** One lean component in words: `<word> <deg>°` and its direction, or no direction words when it reads 0.0° (Global
 *  Constraints: a 0 component prints `rake 0.0°`; one that only ROUNDS to 0.0° has no direction worth naming either). */
function leanPart(word: string, slope: number, plus: string, minus: string): string {
  const deg = degreesOf(Math.abs(slope)).toFixed(1);
  return deg === '0.0' ? `${word} 0.0°` : `${word} ${deg}° ${slope > 0 ? plus : minus}`;
}

/**
 * A leaning part's Plans note (splayed legs spec §6.2; copy verbatim from the Global Constraints):
 * `<name>: rake 8.0° toward the front, splay 12.0° toward the right — resultant 14.3° on a 33.5° sightline`, or null for
 * a part that does not lean. Read off the part as the trio DRAWS it (its world slopes: rake on world Z, + toward the
 * front; splay on world X, + toward the right), at `angleText.ts`' 0.1°. An HTML note under the figure, never a measured
 * SVG label (inv 19), so the whole string is built here and the panel only lists it.
 */
export function leanNote(b: Board): string | null {
  // A level part at an angle in plan (diagonal stretchers spec D2): its angle, never a rake and splay of 0.
  if (swings(b)) return `${b.name}: ${degreesOf(Math.abs(b.swing!)).toFixed(1)}° off square in plan`;
  if (!leanMap(b)) return null;
  const [wx, wz] = worldSlopes(b);
  const rake = leanPart('rake', wz, 'toward the front', 'toward the back');
  const splay = leanPart('splay', wx, 'toward the right', 'toward the left');
  return `${b.name}: ${rake}, ${splay} — resultant ${resultantDeg({ x: wx, z: wz }).toFixed(1)}° on a ${sightlineDeg(wx, wz).toFixed(1)}° sightline`;
}

/** The lean notes of one trio: each KEYED leaning part's once (feature callouts spec §2.1's keying, `plans.ts`), so a part
 *  is noted once per sheet, in the trio that keys its features. */
export function leanNotes(parts: readonly Board[], keyed: ReadonlySet<string> | undefined): string[] {
  if (!keyed) return [];
  return parts.flatMap((b) => (keyed.has(b.id) ? leanNote(b) ?? [] : []));
}
