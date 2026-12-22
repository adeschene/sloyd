import type { Board, Definition, Instance, Shape, SloydDocument, StoredBoard } from './types';
import { leans, swings, tilts } from './lean';
import { isTilted } from './holeTilt';
import { hasHead, hasSocketPin } from './holes';
import { hasRoundPin, hasTenons } from './roundTenons';
import { hasCompoundCut } from './angleCuts';
import { fingerSets } from './boxJoints';
import { hasDovetails } from './dovetailModel';
import { hasRectTenons, isTail } from './rectTenons';
import { slidingHalfOf } from './slidingJoints';
import { hasMortises } from './mortises';
import { hasMiterSlots } from './miterSlots';
import { FACE_BISCUITS_KIND, slotKindWord } from './biscuitText';
import { hasBiscuitSlots } from './biscuitSlots';
import { hasMiterKeys } from './miterKeys';
import { DOVETAIL_KEPT_WHY, dovetailedAssemblyLinked, mixedAssemblyLinked } from './dovetailText';
import { partBounds } from './worldBounds';
import { isShaped, resolveBoard, shapeMap } from './shapes';
import { flatDocument, instancesOn, lastSegment, parentPath, worldParts } from './tree';
import { distinctParts } from './assemblyChecks';
import { dowelJoints } from './dowelJoints';

/**
 * What Refine keeps exactly as stored (splayed legs spec §8; angled holes spec §9; round tenons spec §9): every ROOT part
 * that leans, has a tilted hole row or has a round tenon (the design format has no word for any of them) — its stored record (lean,
 * position, turn, features, Shape reference and mirror flag) and the Shapes those records point to. The design format
 * describes parts as world boxes and every world-word converter assumes part axes equal world axes, so a leaning part is
 * never sent to the model as a part, never converted back from it, and never linked by role (`linkByRole` skips it: it
 * has no role). A Shape's users all share its lean, its holes and its tenons (`LINK_FIELDS.lean`, `holes` and `tenons` are shared), so a kept Shape has only kept users.
 *
 * Root only, for those kinds: a kept part (leaning, with a tilted row, a round tenon or a compound cut) inside an assembly is
 * refused (`leaningInAssembly`), because its definition is rebuilt from the model's assembly. At the root a part's flat name
 * is its stored name and its world part is its resolved record.
 *
 * Box joints keep the WHOLE assembly instead (box-joints spec §7, Amended 2026-10-27, the user's ruling): a definition any of
 * whose parts has a recognised finger set is kept as stored, every part of it, with every root placement of it. The unit
 * is the assembly, never one part spliced into a definition the model rebuilt. Dovetails (dovetails spec §7) and a
 * counterbored or countersunk hole row (counterbores spec §9, the user's ruling 2026-10-29) take the same route
 * (`keptWhole`), as do a rectangular tenon and a mortise (apron tenons spec §6, the user's ruling): a tenoned apron and its
 * mortised legs are all kept, so the joint survives a Refine.
 */
export interface KeptParts {
  /** The kept ROOT stored records, in the document's order (the same objects). */
  boards: StoredBoard[];
  /** The Shapes every kept board points to, root and definition, in the document's order. */
  shapes: Shape[];
  /** The kept root boards' flat names, in the same order. */
  names: string[];
  /** The kept definitions (a corner-jointed, headed, tenoned or mortised part inside, `keptWhole`), in the document's order (the same objects). */
  definitions: Definition[];
  /** Every root placement of a kept definition, in the document's order (the same objects). */
  instances: Instance[];
  /** Their names, in the same order. */
  placements: string[];
  /** Why a unit is kept ONLY through a dowel joint (fu 682, `joinedKeep`): `b:<root part id>` or `d:<definition id>` →
   *  `dowel` (dowelled to a kept part) or `link` (a user of a Shape such a part uses). Empty when no dowel joint meets a kept
   *  part, so every reader is as before. A unit kept for its own reason is never here. */
  joined: ReadonlyMap<string, 'dowel' | 'link'>;
}

/** A part Refine keeps as stored: it leans, has a tilted hole row, has a round tenon, has a compound end cut, has a
 *  corner joint (a recognised box joint or a stored dovetail, `cornerJointed`), has a counterbored or countersunk hole
 *  row, or has a rectangular tenon or a mortise (`keptWhole`) (the ONE predicate; angled holes spec §9, round tenons spec
 *  §9, square-set legs spec §4, box-joints spec §7, dovetails spec §7, counterbores spec §9, apron tenons spec §6: the
 *  design format has no word for fingers, dovetails, a hole's head, a rectangular tenon or a mortise, and a corner-jointed
 *  or tenoned part is one unit with its mates).
 *  A tenon is read off the stored list, faulted or not: a faulted one is kept verbatim too. A compound cut is kept so no world-word converter (`worldAngles`,
 *  `angleCutsFor`) ever reads it as a single-slope miter and drops its `across`; it exists only on a leg that leans, or did
 *  (Clear lean keeps it), so the leaning wording of the kept list and the assembly refusal stands. */
export const keepsExactly = (b: Board): boolean => keptForMoreThanFingers(b) || keptWhole(b);

/** A part with a corner joint: a recognised finger set or a stored dovetail (dovetails spec §7). THE ONE predicate every
 *  KEEP and LEAVE-ALONE site reads (Refine's kept parts and assemblies, joinery's size-and-place rule, the re-join guard).
 *  The finger CLAIM sites (`fingerClaim.ts`, `refineDesign.ts`, `cutlist.ts`) stay finger-only: a dovetail is not a cut,
 *  so there is nothing of it to claim. A dovetail is read off the stored list, faulted or not, as a tenon. */
export const cornerJointed = (b: Board): boolean => fingerSets(b).length > 0 || hasDovetails(b);

/** A part with a counterbored or countersunk hole row (counterbores spec §9): the design format has no word for a head. */
export const hasHeads = (b: Board): boolean => b.holes.some(hasHead);

/** A reamed hole or tenon (fu 449, tapered sockets spec §9): the design form has no word for the angle, so Refine keeps the part
 *  whole, as a headed one. */
const reamedHoles = (b: Board): boolean => b.holes.some((r) => r.taper !== undefined);
const taperedTenons = (b: Board): boolean => (b.tenons ?? []).some((t) => t.taper !== undefined);
const hasTaper = (b: Board): boolean => reamedHoles(b) || taperedTenons(b);
/** A twist point at 135° or 90° (fu 1082, bit angle spec §8, the user's ruling 2026-12-17 "Keep the part whole"): the design form
 *  has no word for the angle, so Refine keeps the part whole, as a reamed one; a changed row would otherwise come back at 118°. */
const hasPointAngle = (b: Board): boolean => b.holes.some((r) => r.pointAngle !== undefined);
/** A wedged round tenon (fu 1099 (b), wedged round tenons spec §8): the design form has no word for the kerf, so Refine keeps the
 *  part whole, as a tapered one; carried back, the wedge would be lost. */
const wedgedRoundTenons = (b: Board): boolean => (b.tenons ?? []).some((t) => t.wedges !== undefined);
/** A pin through a round tenon, either half (fu 1099 (d), round pins spec R8): the design form has no word for a pin, so Refine
 *  keeps the part whole, as a wedged one; carried back, the pin would be lost. */
const roundPinned = (b: Board): boolean => (b.tenons ?? []).some(hasRoundPin) || b.holes.some(hasSocketPin);

/** A part Refine keeps exactly AND keeps its assembly whole for (counterbores spec §9, the user's ruling 2026-10-29, "Keep
 *  assembly whole"): a corner joint, a head, a rectangular tenon or a mortise (apron tenons spec §6, the user's ruling: the
 *  design format has no word for either, and a tenoned apron is one unit with its mortised legs). Read ONLY at Refine's keep
 *  sites (`keepsExactly`, `keptParts`' definitions, the joined-Refine re-join guard in `run.ts`). `cornerJointed` itself
 *  does NOT take the head, tenon or mortise clauses: its other readers (joinery's size-and-place rule, Repair's
 *  `changedDovetailed`, the finger claim sites) keep their meaning, so joinery may still resize a headed part, its rows
 *  keeping their stations, as for any holed part (spec §9's boundary); joinery leaves a tenoned or mortised part's size and
 *  place alone by its own widened `jointed` (`recipes.ts`, fu 905 D2), not through this predicate. A face biscuit slot (butt biscuits spec §9) likewise: the design format has no word for one. Nor for half a sliding dovetail (sliding dovetails spec S7). */
export const keptWhole = (b: Board): boolean => cornerJointed(b) || hasHeads(b) || hasTaper(b) || hasPointAngle(b) || wedgedRoundTenons(b) || roundPinned(b) || hasRectTenons(b) || hasMortises(b) || hasMiterSlots(b) || hasMiterKeys(b) || hasBiscuitSlots(b) || slidingHalfOf(b);

/** `keepsExactly` without its box-joint clause: the kinds that, inside an assembly, still refuse (`leaningInAssembly`; box-joints
 *  spec §7, Amended: widening those is a follow-up). */
const keptForMoreThanFingers = (b: Board): boolean => leans(b) || b.holes.some(isTilted) || hasTenons(b) || hasCompoundCut(b);

/** The ONE decision of what Refine keeps (splayed legs spec §8; angled holes §9; round tenons §9; box-joints spec §7, Amended;
 *  counterbores spec §9): every root part whose resolved form `keepsExactly`, and every definition holding a part that is
 *  `keptWhole` (a corner joint or a head), with its root placements. */
export function keptParts(doc: SloydDocument): KeptParts {
  const shapes = shapeMap(doc);
  const own = new Set(doc.boards.filter((b) => {
    const r = resolveBoard(shapes, b);
    return r !== null && keepsExactly(r);
  }).map((b) => b.id));
  const ownDefs = new Set(doc.definitions.filter((d) => d.boards.some((b) => {
    const r = resolveBoard(shapes, b);
    return r !== null && keptWhole(r);
  })).map((d) => d.id));
  const joined = joinedKeep(doc, own, ownDefs);
  const boards = doc.boards.filter((b) => own.has(b.id) || joined.has(`b:${b.id}`));
  const definitions = doc.definitions.filter((d) => ownDefs.has(d.id) || joined.has(`d:${d.id}`));
  const defIds = new Set(definitions.map((d) => d.id));
  const instances = doc.instances.filter((i) => defIds.has(i.definition));
  const used = new Set([...boards, ...definitions.flatMap((d) => d.boards)].filter(isShaped).map((b) => b.shape));
  return { boards, shapes: doc.shapes.filter((s) => used.has(s.id)), names: boards.map((b) => b.name),
    definitions, instances, placements: instances.map((i) => i.name), joined };
}

/**
 * fu 682 (the user's pick, 2026-12-10): the units Refine keeps because a DOWEL JOINT ties them to a kept part. A dowel joint
 * is a relation between two parts (`dowelJoints`, THE recogniser, in the world), never a field of one, so it is decided here,
 * over the whole document, to a FIXED POINT: a unit is a root part (`b:<id>`) or a definition with every root placement
 * (`d:<id>`, the `keptWhole` route: a part in an assembly keeps its assembly whole). Starting from the units kept for their
 * own reasons (`own`, `ownDefs`), each round adds (1) the other side of every dowel joint with exactly one side kept
 * (`dowel`), and (2) every other user of a Shape that a unit ADDED here uses (`link`: a Shape goes back as stored, so its
 * users are kept together). A unit kept for its own reason is never added, and a Shape of one is never widened here (its
 * users already share its reasons, or `keptAssemblyLinkRefusal` refuses). A dowel joint between two DESCRIBED parts adds
 * nothing (hole rows have words). Empty when no dowel joint meets a kept part: every reader is byte for byte as before.
 */
function joinedKeep(doc: SloydDocument, own: ReadonlySet<string>, ownDefs: ReadonlySet<string>): Map<string, 'dowel' | 'link'> {
  const out = new Map<string, 'dowel' | 'link'>();
  if (own.size === 0 && ownDefs.size === 0) return out;
  const flat = flatDocument(doc);
  const joints = dowelJoints(flat);
  if (joints.length === 0) return out;
  const roots = new Map(doc.instances.map((i) => [i.id, i.definition]));
  // A flat part's unit: its stored root record, or the definition of the root placement it sits in (a nested one is refused).
  const unitOf = flat.boards.map((b) => {
    const at = parentPath(b.id);
    return at === null ? `b:${b.id}` : `d:${roots.get(at.split('/')[0]!) ?? ''}`;
  });
  const kept = (u: string) => (u.startsWith('b:') ? own.has(u.slice(2)) : ownDefs.has(u.slice(2))) || out.has(u);
  for (let grew = true; grew;) {
    grew = false;
    for (const j of joints) {
      const [ua, ub] = [unitOf[j.a]!, unitOf[j.b]!];
      if (kept(ua) === kept(ub)) continue;
      out.set(kept(ua) ? ub : ua, 'dowel');
      grew = true;
    }
    const shapesAdded = new Set(flat.boards.flatMap((b, i) => (out.has(unitOf[i]!) && b.shape !== undefined ? [b.shape] : [])));
    flat.boards.forEach((b, i) => {
      if (b.shape === undefined || !shapesAdded.has(b.shape) || kept(unitOf[i]!)) return;
      out.set(unitOf[i]!, 'link');
      grew = true;
    });
  }
  return out;
}

/** How much of Refine's part caps the kept parts use (fu 442): `distinct` as `distinctParts` counts it (a kept assembly's
 *  parts once), `placed` as the placed ceiling does (once per placement). The kept set's own sub-document, counted by the
 *  same two counters the run's checks use, so the prompt's numbers cannot drift from the faults. */
export function keptUse(doc: SloydDocument): { distinct: number; placed: number } {
  const k = keptParts(doc);
  const sub: SloydDocument = { ...doc, boards: k.boards, instances: k.instances };
  return { distinct: distinctParts(sub), placed: worldParts(sub).length };
}

/** The flat name of the first part placed inside an assembly that is kept for more than box joints (it leans, has a tilted
 *  row, a round tenon or a compound end cut), or null (Refine refuses it, `documentToDesign`). A part kept ONLY for box joints
 *  keeps its whole assembly instead (box-joints spec §7, Amended). */
export function leaningInAssembly(doc: SloydDocument): string | null {
  return flatDocument(doc).boards.find((b) => parentPath(b.id) !== null && keptForMoreThanFingers(b))?.name ?? null;
}

/** A kept assembly linked outside itself (box-joints spec §7, Amended; context copy), by the kind of the kept definition
 *  holding the linked part (dovetails spec §7: the other two sentences live in `dovetailText.ts`). A kind with heads, tenons
 *  or mortises names every kind it holds (counterbores spec §9; apron tenons spec §6). */
const keptAssemblyLinked = (kind: CornerKind, part: string) =>
  kindHasHeads(kind) || kindHasTenons(kind) || kindHasMortises(kind) || kindHasSliding(kind)
    ? `Refine can't keep an assembly with ${kind} whose parts are linked to parts outside it — Unlink first: ${part}.`
    : kind === 'dovetails' ? dovetailedAssemblyLinked(part)
      : kind === 'box joints and dovetails' ? mixedAssemblyLinked(part)
        : `Refine can't keep a box-jointed assembly whose parts are linked to parts outside it — Unlink first: ${part}.`;

/** The (c) sentence for a kept part the re-join would change, kept for its counterbores or countersinks (counterbores spec
 *  §9; the box-joint and dovetail sentences are `boxJointJoinChanged` and `dovetailJoinChanged`, in the same form). */
export const headJoinChanged = (part: string) =>
  `Joinery would have changed ${part}, which Refine keeps as it is for its counterbores or countersinks, so the design comes back unjoined.`;

/** The (c) sentence for a kept part the re-join would change, kept for its rectangular tenons or mortises (fu 905 round 1's
 *  final review: a tenoned or mortised part had read `boxJointJoinChanged`, naming box joints it does not have); the same form.
 *  `kinds` names them (copy review fu 972; `rectTenonText.ts`' words): the part's own by count (`mortise`, `tenons`, `tenons and
 *  mortises`, …), or a plain part's kept assembly's, plural. */
export const tenonJoinChanged = (part: string, kinds: string) =>
  `Joinery would have changed ${part}, which Refine keeps as it is for its ${kinds}, so the design comes back unjoined.`;

/**
 * The refusal when a kept assembly's part shares a Shape with a placed part outside the kept set, or null (box-joints spec
 * §7, Amended; R3). The kept Shape goes back as stored, so its users must all be kept: a model-rebuilt user would leave it
 * one user short (`dissolveShapes` would unlink a kept part) or put a kept part's shared fields on a part the model changed.
 * Names the outside user's flat name, the first Shape (document order) and its first placed outside user (flat order).
 */
export function keptAssemblyLinkRefusal(doc: SloydDocument): string | null {
  const kept = keptParts(doc);
  if (kept.definitions.length === 0) return null;
  const keptDefs = new Set(kept.definitions.map((d) => d.id));
  const keptRoots = new Set(kept.boards.map((b) => b.id));
  const inside = new Set(kept.definitions.flatMap((d) => d.boards).filter(isShaped).map((b) => b.shape));
  const defs = new Map(doc.definitions.map((d) => [d.id, d]));
  // Each placed part's stored record and whether it is kept, by its world path.
  const placed = flatDocument(doc).boards.flatMap((fb) => {
    const at = parentPath(fb.id);
    if (at === null) {
      const b = doc.boards.find((x) => x.id === fb.id);
      return b ? [{ name: fb.name, stored: b, kept: keptRoots.has(b.id) }] : [];
    }
    const d = defs.get(instancesOn(doc, at)?.at(-1)?.definition ?? '');
    const b = d?.boards.find((x) => x.id === lastSegment(fb.id));
    return d && b ? [{ name: fb.name, stored: b, kept: keptDefs.has(d.id) }] : [];
  });
  for (const s of doc.shapes) {
    if (!inside.has(s.id)) continue;
    const out = placed.find((p) => !p.kept && isShaped(p.stored) && p.stored.shape === s.id);
    if (!out) continue;
    const holder = kept.definitions.find((d) => d.boards.some((b) => isShaped(b) && b.shape === s.id))!;
    return keptAssemblyLinked(definitionKind(doc, holder), out.name);
  }
  return null;
}

/** A kept assembly's words (dovetails spec §7, "both when both"; counterbores spec §9; apron tenons spec §6): the kinds it
 *  holds, in the order `box joints`, `dovetails`, `counterbores or countersinks`, `tenons`, `mortises`, joined `a and b` /
 *  `a, b and c`. Test it with `kindHas…`. */
export type CornerKind = string;

const HEADS_KIND = 'counterbores or countersinks';
const TENONS_KIND = 'tenons';
const MORTISES_KIND = 'mortises';
/** Half a sliding dovetail (sliding dovetails spec S7). Holds the word `dovetails`, so `kindHasDovetails` reads past it. */
export const SLIDING_KIND = 'sliding dovetails';
/** A tenon other than a sliding dovetail's tail, which has its own words. */
const hasSquareTenons = (b: Pick<Board, 'rectTenons'>) => (b.rectTenons ?? []).some((t) => !isTail(t));
const SPLINES_KIND = 'splined miters';
const BISCUITS_KIND = 'biscuited miters';
/** A definition holding both slot kinds (copy review fu 831 D): the ONE joined form, `slotKindWord`'s mixed word, never
 *  `splined miters and biscuited miters`. `kindHasSplines` and `kindHasBiscuits` both read it. */
const MIXED_SLOTS_KIND = 'splined and biscuited miters';
/** A part's slot-kind words (`slotKindWord`): `splined miters`, `biscuited miters`, or both (`splined and biscuited miters`). */
const slotsKind = (b: Pick<Board, 'miterSlots'>) => `${slotKindWord(b.miterSlots)} miters`;
const slotsHas = (b: Pick<Board, 'miterSlots'>) => `has ${slotsKind(b)}`;
/** A part carries a SPLINE slot / a BISCUIT slot (a mixed part, both). */
const hasSplineSlot = (b: Pick<Board, 'miterSlots'>) => (b.miterSlots ?? []).some((s) => s.biscuit === undefined);
const hasBiscuitSlot = (b: Pick<Board, 'miterSlots'>) => (b.miterSlots ?? []).some((s) => s.biscuit !== undefined);
const KEYS_KIND = 'keyed miters';
/** An assembly kept only because a dowel joint ties it to a kept part, or because it shares a Shape with one (fu 682). */
const DOWELS_KIND = 'dowel joints';
const LINKED_KIND = 'linked parts';
/** A root part's or its assembly's fu 682 reason, in the dialog's words (`keptWhy`) and the model's (`whyKept`). */
const JOINED_WHY = { dowel: 'dowelled to a kept part', link: 'linked to a kept part' } as const;
/** The note's sentence before the fu 682 block (fu 1007, Claude's call): dowel holes HAVE words in the design format, so these
 *  are kept to hold their joints to the parts above, not for want of words. */
const JOINED_HEADER = 'These parts are dowelled to the parts above (or linked to one that is), so Sloyd keeps them exactly where they are too, to keep those joints whole:';
/** A definition's slot kind: splines, biscuits, or both as the ONE joined form (fu 831 D); false for neither. */
const slotsKindOf = (splines: boolean, biscuits: boolean): string | false =>
  splines && biscuits ? MIXED_SLOTS_KIND : splines ? SPLINES_KIND : biscuits ? BISCUITS_KIND : false;

/** A definition's kept-kind words, read off its own parts resolved (as `keptParts` decides it): the kinds present, in order;
 *  none (a definition `keptParts` would not keep) reads `box joints`, as before. The three corner-joint outputs (`box joints`,
 *  `dovetails`, `box joints and dovetails`) are unchanged. */
export function definitionKind(doc: SloydDocument, def: Definition): CornerKind {
  const shapes = shapeMap(doc);
  const own = def.boards.map((b) => resolveBoard(shapes, b)).filter((b): b is Board => b !== null);
  const kinds = [own.some((b) => fingerSets(b).length > 0) && 'box joints', own.some(hasDovetails) && 'dovetails',
    own.some(hasHeads) && HEADS_KIND, own.some(hasSquareTenons) && TENONS_KIND, own.some(hasMortises) && MORTISES_KIND, slotsKindOf(own.some(hasSplineSlot), own.some(hasBiscuitSlot)), own.some(hasBiscuitSlots) && FACE_BISCUITS_KIND, own.some(hasMiterKeys) && KEYS_KIND, own.some(slidingHalfOf) && SLIDING_KIND]
    .filter((w): w is string => w !== false);
  if (kinds.length === 0) {
    // Kept only through a dowel joint (fu 682): its own parts name no kind, so the joint (or the link) is the kind.
    const j = keptParts(doc).joined.get(`d:${def.id}`);
    return j === 'dowel' ? DOWELS_KIND : j === 'link' ? LINKED_KIND : 'box joints';
  }
  return kinds.length === 1 ? kinds[0]! : `${kinds.slice(0, -1).join(', ')} and ${kinds[kinds.length - 1]}`;
}

/** A kept placement's corner-joint words: its definition's (`definitionKind`). */
export function assemblyKind(doc: SloydDocument, inst: Instance): CornerKind {
  const def = doc.definitions.find((d) => d.id === inst.definition);
  return def ? definitionKind(doc, def) : 'box joints';
}

/** Why Refine keeps each of `kept`'s names, in `[...names, ...placements]` order (the copy review, 2026-10-27: the dialog's
 *  `Kept exactly as is: Drawer (dovetails)` names only the reasons that apply). A root part reads its own kinds, resolved, in
 *  `keepsExactly`'s order; a placement its assembly's (`assemblyKind`). */
export function keptWhy(doc: SloydDocument, kept: KeptParts): string[] {
  const shapes = shapeMap(doc);
  const part = (b: StoredBoard): string => {
    const r = resolveBoard(shapes, b);
    if (!r) return '';
    const j = kept.joined.get(`b:${b.id}`);
    return [tilts(r) && 'leaning', swings(r) && 'angled in plan', r.holes.some(isTilted) && 'angled holes', hasTenons(r) && 'round tenon',
      hasCompoundCut(r) && 'compound end cut', fingerSets(r).length > 0 && 'box joints', hasDovetails(r) && 'dovetails',
      hasHeads(r) && HEADS_KIND, hasSquareTenons(r) && 'tenon', hasMortises(r) && 'mortise', hasMiterSlots(r) && slotsKind(r), hasBiscuitSlots(r) && FACE_BISCUITS_KIND, hasMiterKeys(r) && KEYS_KIND,
      reamedHoles(r) && 'reamed holes', taperedTenons(r) && 'tapered tenons', hasPointAngle(r) && '135° or 90° points', wedgedRoundTenons(r) && 'wedged round tenons', roundPinned(r) && 'pinned round tenons', slidingHalfOf(r) && SLIDING_KIND,
      j !== undefined && JOINED_WHY[j]]
      .filter((w): w is string => typeof w === 'string').join(', ');
  };
  return [...kept.boards.map(part), ...kept.instances.map((i) => assemblyKind(doc, i))];
}

/** The kind names box joints / dovetails / heads / tenons / mortises (a mixed assembly names each it holds;
 *  `definitionKind` never returns none of them). */
export const kindHasBoxJoints = (k: CornerKind) => k.includes('box joints');
export const kindHasDovetails = (k: CornerKind) => k.replace(SLIDING_KIND, '').includes('dovetails');
export const kindHasSliding = (k: CornerKind) => k.includes(SLIDING_KIND);
export const kindHasHeads = (k: CornerKind) => k.includes(HEADS_KIND);
export const kindHasTenons = (k: CornerKind) => k.includes(TENONS_KIND);
export const kindHasMortises = (k: CornerKind) => k.includes(MORTISES_KIND);
export const kindHasSplines = (k: CornerKind) => k.includes(SPLINES_KIND) || k.includes(MIXED_SLOTS_KIND);
export const kindHasBiscuits = (k: CornerKind) => k.includes(BISCUITS_KIND);
export const kindHasKeys = (k: CornerKind) => k.includes(KEYS_KIND);
export const kindHasFaceBiscuits = (k: CornerKind) => k.includes(FACE_BISCUITS_KIND);
/** An assembly kept only through a dowel joint or a link to a kept part (fu 682): `definitionKind`'s two own words. */
export const kindIsJoined = (k: CornerKind) => k === DOWELS_KIND || k === LINKED_KIND;

/** Why a kept part is kept, in the note's words: the existing two-reason forms unchanged, a round tenon and then box
 *  joints, dovetails, heads, tenons and mortises appended (box-joints spec §7, dovetails spec §7, counterbores spec §9,
 *  apron tenons spec §6). A compound end cut
 *  is named only on a part kept for nothing else (a leg whose lean was cleared), so a leaning leg's line is byte for byte
 *  as before. */
function whyKept(b: Board, joined?: 'dowel' | 'link'): string {
  // Kept only through a dowel joint or a link (fu 682): such a part has no reason of its own (`joinedKeep`).
  if (joined !== undefined) return `is ${JOINED_WHY[joined]}`;
  const why = [tilts(b) && 'leans', swings(b) && 'sits at an angle in plan', b.holes.some(isTilted) && 'has angled holes', hasTenons(b) && 'has round tenons',
    fingerSets(b).length > 0 && 'has box joints', hasDovetails(b) && DOVETAIL_KEPT_WHY, hasHeads(b) && 'has counterbores or countersinks',
    hasSquareTenons(b) && 'has tenons', hasMortises(b) && 'has mortises', hasMiterSlots(b) && slotsHas(b), hasBiscuitSlots(b) && `has ${FACE_BISCUITS_KIND}`, hasMiterKeys(b) && 'has keyed miters',
    reamedHoles(b) && 'has reamed holes', taperedTenons(b) && 'has tapered tenons', hasPointAngle(b) && 'has holes with a 135° or 90° bit point',
    wedgedRoundTenons(b) && 'has wedged round tenons', roundPinned(b) && 'has pinned round tenons', slidingHalfOf(b) && `has ${SLIDING_KIND}`]
    .filter((w): w is string => w !== false);
  if (why.length === 0) return 'has a compound end cut';
  if (why.length === 1) return why[0]!;
  return `${why.slice(0, -1).join(', ')} and ${why[why.length - 1]},`;
}

/**
 * The kept parts as the model sees them (splayed legs spec §8, "what the model sees"): context in the USER turn, never in
 * the design JSON or `SYSTEM_PROMPT`. One line per part with its REAL world bounds (`partBounds`, R2: the leaned bodies,
 * never the pre-lean box), saying why it is kept (it leans, has angled holes, has round tenons) and that it is kept as is, and one line telling the model not to return it. Null
 * when nothing is kept.
 */
export function keptNote(doc: SloydDocument): string | null {
  const keptAll = keptParts(doc);
  const kept = new Set(keptAll.names);
  if (kept.size === 0 && keptAll.instances.length === 0) return null;
  const n = (v: number) => +v.toFixed(3);
  const bounds = (min: readonly number[], max: readonly number[]) =>
    `x ${n(min[0]!)} to ${n(max[0]!)}, y ${n(min[1]!)} to ${n(max[1]!)}, z ${n(min[2]!)} to ${n(max[2]!)}`;
  const flat = flatDocument(doc).boards;
  const keptBoards = flat.filter((b) => parentPath(b.id) === null && kept.has(b.name));
  // A unit kept only through a dowel joint or a link (fu 682) goes in its OWN block after the others, under its own sentence:
  // the header's "which the design format cannot describe" is false for dowel holes (fu 1007, Claude's call).
  const joinedOf = (b: Board) => keptAll.joined.get(`b:${b.id}`);
  const lines: string[] = [];
  const joinedLines: string[] = [];
  for (const b of keptBoards) {
    const { min, max } = partBounds(b);
    (joinedOf(b) !== undefined ? joinedLines : lines).push(`"${b.name}" ${whyKept(b, joinedOf(b))} and is kept as is: ${bounds(min, max)}.`);
  }
  // One line per kept placement (box-joints spec §7, Amended): the world bounds over its parts, in the same number format.
  for (const inst of keptAll.instances) {
    const own = flat.filter((b) => parentPath(b.id) === inst.id).map(partBounds);
    if (own.length === 0) continue;
    const min = [0, 1, 2].map((k) => Math.min(...own.map((o) => o.min[k]!)));
    const max = [0, 1, 2].map((k) => Math.max(...own.map((o) => o.max[k]!)));
    const kind = assemblyKind(doc, inst);
    (kindIsJoined(kind) ? joinedLines : lines).push(`"${inst.name}" is an assembly with ${kind} and is kept as is: ${bounds(min, max)}.`);
  }
  // The header names round tenons only when one is kept, and box joints only when a box-jointed part or assembly is kept
  // (box-joints spec §7), so a document with neither has its message byte for byte as before.
  // Dovetails likewise (dovetails spec §7): a kept assembly counts as box joints unless it has dovetails and no box joints;
  // a mixed one names both. Counterbores or countersinks likewise (counterbores spec §9), then tenons and mortises (apron
  // tenons spec §6), last.
  const asmKinds = keptAll.instances.map((i) => assemblyKind(doc, i));
  const kinds = ['lean', 'have angled holes', ...(keptBoards.some(hasTenons) ? ['have round tenons'] : []),
    ...(keptBoards.some((b) => fingerSets(b).length > 0) || asmKinds.some(kindHasBoxJoints) ? ['have box joints'] : []),
    ...(keptBoards.some(hasDovetails) || asmKinds.some(kindHasDovetails) ? ['have dovetails'] : []),
    ...(keptBoards.some(hasHeads) || asmKinds.some(kindHasHeads) ? ['have counterbores or countersinks'] : []),
    ...(keptBoards.some(hasSquareTenons) || asmKinds.some(kindHasTenons) ? ['have tenons'] : []),
    ...(keptBoards.some(hasMortises) || asmKinds.some(kindHasMortises) ? ['have mortises'] : []),
    ...(keptBoards.some(hasSplineSlot) || asmKinds.some(kindHasSplines) ? ['have splined miters'] : []),
    ...(keptBoards.some(hasBiscuitSlot) || asmKinds.some(kindHasBiscuits) ? ['have biscuited miters'] : []),
    // Face biscuit slots (butt biscuits spec §9): named only when one is kept, so a face-slot-free header is as before.
    ...(keptBoards.some(hasBiscuitSlots) || asmKinds.some(kindHasFaceBiscuits) ? [`have ${FACE_BISCUITS_KIND}`] : []),
    ...(keptBoards.some(hasMiterKeys) || asmKinds.some(kindHasKeys) ? ['have keyed miters'] : []),
    ...(keptBoards.some(slidingHalfOf) || asmKinds.some(kindHasSliding) ? [`have ${SLIDING_KIND}`] : [])];
  return [
    `These parts ${kinds.slice(0, -1).join(', ')} or ${kinds[kinds.length - 1]}, which the design format cannot describe, so they are not in the design above. Sloyd keeps each exactly where it is; the bounds are world inches:`,
    ...lines,
    ...(joinedLines.length > 0 ? [JOINED_HEADER, ...joinedLines] : []),
    'Fit the rest of the design to them, and do not return a part with any of these names: one would be dropped.',
  ].join('\n');
}

/** The cuts of `b` that are a joint of their own, never one the joint read-back explains: a finger set's (box-joints spec §7) and every
 *  undercut one (sliding dovetails spec S7), seated or not. Refine and Repair set them aside; the design form never describes them. */
export const claimedCutIds = (b: Board): ReadonlySet<string> => new Set([
  ...fingerSets(b).flatMap((f) => f.cutIds), ...b.cuts.filter((c) => c.undercut !== undefined).map((c) => c.id),
]);
