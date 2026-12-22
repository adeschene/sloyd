import { flatDocument, migrateDocument, worldParts, writeBackFlat } from '../document/document';
import { parentPath } from '../document/tree';
import type { FlatDocument, SloydDocument } from '../document/document';
import { DESIGN_SCHEMA, designSchema, designToDocument, parseDesign, toWireDesign } from '../document/generated';
import { builtInCatalog, catalogOf, hasGlass, pruneMaterials } from '../document/materials';
import type { BandType, CustomMaterial, HardwareType } from '../document/types';
import type { GeneratedDesign } from '../document/generated';
import { collapseViolations, distinctParts, distinctPartsViolation } from '../document/assemblyChecks';
import { checkDesign, rejectedViolations } from '../document/designCheck';
import { holeDesignFaults } from '../document/holeDesignFaults';
import { bandDesignFaults } from '../document/bandDesignFaults';
import { profileDesignFaults } from '../document/profileDesignFaults';
import { curveDesignFaults } from '../document/curveDesignFaults';
import type { Violation } from '../document/designCheck';
import { LlmError, ZERO_USAGE, addUsage, isSettingsError, spentAny } from '../llm/types';
import type { LlmClient, LlmMessage, LlmResult, LlmUsage } from '../llm/types';
import { JOINERY_PROMPT, JOINT_SCHEMA, defaultChoice, jointsRepairMessage, jointsUnusableMessage, keptFeatureSite, keptStopSite, parseChoices, siteMessage, validChoice } from './joints/choose';
import { applyJoints, leftAloneReason } from './joints/recipes';
import type { JoinResult, JointChoice } from './joints/recipes';
import { findSites, jointKey } from './joints/sites';
import { FEATURE_CHECK_FAILED, keptClear, runOutClear } from './joints/featureZones';
import { narrowSites } from './joints/alreadyJoined';
import { buildLoose } from './joints/looseBuild';
import { buildCorners } from './joints/cornerBuild';
import { BOX, DOVETAIL, HALF_BLIND } from './joints/cornerKinds';
import type { RuledOut } from './joints/featureZones';
import { alreadyBiscuitedLine, alreadyLooseLine, ruledOutLine } from '../document/ruledOutText';
import { joineryRefusal, jointFaults } from './joints/tapers';
import { angleRatiosOf } from '../document/angleWorld';
import type { ExactAngles } from '../document/angleWorld';
import type { Site } from './joints/sites';
import { DETAIL_CAPS, SYSTEM_PROMPT, limitsOf, repairMessage, unusableMessage, userMessage } from './prompt';
import type { Concept, GenerateSettings, LimitSettings } from './prompt';
import { REFINE_MAX, plainForRefine, refineMessage } from './refine';
import type { RefineBase, RefineSettings } from './refine';
import { designValues, documentToDesign } from '../document/refineDesign';
import { carriedAmong, carriedFeatures, carriedInResult, carryFromOriginal, featureTurned, type CarriedFeatures } from '../document/featureCarry';
import type { RefineRefusal } from '../document/refineDesign';
import { carriedSummary } from '../document/carryText';
import { assemblyKind, hasHeads, headJoinChanged, keptParts, keptWhole, keptWhy, kindHasBoxJoints, kindHasDovetails, kindHasHeads, kindHasMortises, kindHasSliding, kindHasTenons, kindIsJoined, SLIDING_KIND, tenonJoinChanged } from '../document/leanKeep';
import { hasDovetails } from '../document/dovetailModel';
import { dovetailJoinChanged } from '../document/dovetailText';
import { fingerSets } from '../document/boxJoints';
import { hasRectTenons } from '../document/rectTenons';
import { slidingHalfOf } from '../document/slidingJoints';
import { rectJointKindsNoun, rectJointedNoun } from '../document/rectTenonText';
import { hasTenons } from '../document/roundTenons';
import { hasMortises } from '../document/mortises';
import { boxJointJoinChanged } from '../document/boxJointText';
import { changedKept } from './joints/fingerClaim';
import type { KeptParts } from '../document/leanKeep';
import { diffDesigns } from '../document/designDiff';
import { costRange, withOptional } from './estimate';
import type { CallShape, CostRange } from './estimate';
import type { Change } from '../document/designDiff';
import type { Units } from '../units/length';

/** fu 682: a root part's own (c) words when it is kept only through a dowel joint or a link (`tenonJoinChanged`'s `kinds`). */
const JOINED_KINDS = { dowel: 'dowel joints to a kept part', link: 'link to a kept part' } as const;

/** Repair rounds after the first call — 4 calls at most (spec §4.5). */
export const MAX_REPAIRS = 3;

/**
 * `repairing` follows a USABLE attempt and carries its violation count;
 * `retrying` follows an UNUSABLE one (truncated, unparseable, or every part
 * rejected), which has no issue count worth showing.
 */
export type RunProgress =
  | { phase: 'designing' }
  | { phase: 'repairing'; round: number; issues: number }
  | { phase: 'retrying'; round: number };

export interface RunOutcome {
  doc: SloydDocument;
  violations: Violation[];
  usage: LlmUsage;
}

/** No attempt produced a usable design. Carries what was spent, for the cost display. */
export class RunFailed extends Error {
  readonly usage: LlmUsage;
  constructor(usage: LlmUsage) {
    super('The model did not produce a usable design.');
    this.name = 'RunFailed';
    this.usage = usage;
  }
}

/** Usage spent before a loop rethrew an error, so a caller that recovers can still report it. */
const spent = new WeakMap<object, LlmUsage>();
export const spentBefore = (e: unknown): LlmUsage => (typeof e === 'object' && e !== null ? spent.get(e) : undefined) ?? ZERO_USAGE;
/** What a failed run spent, for the cost display (fu 168): a `RunFailed`'s usage, or the calls made before an error the
 * loop rethrew; null when nothing was spent (the first call failed). */
export function spentOnFailure(e: unknown): LlmUsage | null {
  const u = e instanceof RunFailed ? e.usage : spentBefore(e);
  return spentAny(u) ? u : null;
}

export interface LoopAdapter<T extends { doc: SloydDocument; violations: Violation[] }> {
  system: string;
  schema: Record<string, unknown>;
  /** The first user message. */
  first: string;
  /** `value: null` means the attempt was unusable (it drives the `retrying` phase). */
  evaluate(res: LlmResult): { value: T | null; feedback: string };
}

/**
 * The repair loop: call → evaluate → feedback, at most MAX_REPAIRS times.
 *
 * APPEND-ONLY: every assistant turn goes into `messages` exactly as the
 * client returned it, and nothing earlier is ever edited — current models
 * reject edited history carrying thinking blocks, and it is also what keeps
 * the cached prefix valid. Each request gets a COPY of the history so a
 * client cannot observe it changing afterward (invariant 37).
 *
 * Keeps the attempt with the fewest violations, ties to the later one, and
 * returns it even with violations remaining. LlmErrors propagate unchanged,
 * except that with `keepBestOnError` an error other than auth/cancelled
 * arriving AFTER a usable attempt returns that attempt instead.
 */
export async function runRepairLoop<T extends { doc: SloydDocument; violations: Violation[] }>(
  client: LlmClient,
  adapter: LoopAdapter<T>,
  signal: AbortSignal,
  onProgress: (p: RunProgress) => void,
  opts: { keepBestOnError?: boolean } = {},
): Promise<T & { usage: LlmUsage }> {
  const messages: LlmMessage[] = [client.userTurn(adapter.first)];
  let usage = ZERO_USAGE;
  let best: T | null = null;
  /** The previous attempt's violation count, or null when it was unusable. */
  let lastIssues: number | null = null;

  for (let attempt = 0; attempt <= MAX_REPAIRS; attempt++) {
    onProgress(
      attempt === 0 ? { phase: 'designing' }
        : lastIssues === null ? { phase: 'retrying', round: attempt }
          : { phase: 'repairing', round: attempt, issues: lastIssues },
    );
    let res: LlmResult;
    try {
      res = await client.complete({ system: adapter.system, messages: [...messages], schema: adapter.schema }, signal);
    } catch (e) {
      // A failed call can still have been billed (a refusal, R16): it joins the spend either way.
      if (e instanceof LlmError && e.usage) usage = addUsage(usage, e.usage);
      if (opts.keepBestOnError && best && e instanceof LlmError && !isSettingsError(e) && e.kind !== 'cancelled') break;
      if (typeof e === 'object' && e !== null) spent.set(e, usage);
      throw e;
    }
    usage = addUsage(usage, res.usage);
    messages.push(res.assistantTurn);

    const { value, feedback } = adapter.evaluate(res);
    if (value === null) {
      lastIssues = null;
    } else {
      if (!best || value.violations.length <= best.violations.length) best = value;
      if (value.violations.length === 0) break;
      lastIssues = value.violations.length;
    }
    if (attempt < MAX_REPAIRS) messages.push(client.userTurn(feedback));
  }

  if (!best) throw new RunFailed(usage);
  return { ...best, usage };
}

/** A problem's identity across attempts (fu 186): its kind and parts — and, for a hole, band, profile or curve fault, its
 *  message (face or edge, and fault), so an original's fault never hides a NEW one on the same part (AI-holes spec §3.1;
 *  AI-bands spec §4.1; AI-curves spec §4.1). */
export const problemKey = (v: Violation) => JSON.stringify([v.kind, [...v.parts].sort(), v.kind === 'hole-fault' || v.kind === 'band-fault' || v.kind === 'profile-fault' || v.kind === 'curve-fault' || v.kind === 'slot-fault' || v.kind === 'key-fault' ? v.message : null]);

/** What one usable attempt is worth: the tree kept, its NEW problems, and (Refine) the old ones. */
export interface DesignValue { doc: SloydDocument; violations: Violation[]; present: Violation[];
  /** Refine: the model's parts dropped because a kept (leaning) part has their flat name (splayed legs spec §8 (e)). */
  replaced: string[] }
interface EvaluateOpts {
  /** Refine's grain carry-over, applied to the parsed design before conversion. */
  prepare?: (d: GeneratedDesign) => GeneratedDesign;
  /** False keeps the model's X/Z (Refine); the floor rule holds either way. */
  centre?: boolean;
  /** problemKeys of the original's raw violations (Refine; invariant 41's rule). */
  preexisting?: ReadonlySet<string>;
  /** Values the converter keeps unsnapped (Refine: the original's own numbers). */
  exact?: ReadonlySet<number>;
  /** Refine: degree text it wrote → the stored slope, so an untouched angle is re-stored exactly (AI-angles spec §6.2). */
  exactAngles?: ExactAngles;
  /** Refine: the project's custom materials — a part may name one (parseDesign's catalog), and the converter's load
   *  gate keeps it instead of falling it back to pine (custom materials spec §6). Generate: none, built-ins only. */
  materials?: readonly CustomMaterial[];
  /** Refine: the project's band and hardware types, so the converter's load gate keeps carried bands and hardware
   *  (refine-features spec §3.3), and the `edging` keys a part may name (AI-bands spec §3.1; the converter mints from
   *  them). Generate: none, createDocument's defaults. */
  bandTypes?: readonly BandType[];
  hardwareTypes?: readonly HardwareType[];
  /** Refine: the project's units, for the faults' displayed copy (fu 355) — the conversion itself is imperial. Generate:
   *  none (its projects are imperial). The model's feedback is inches either way. */
  units?: Units;
  /** Refine: faults only the original can judge (a featured part turned onto another face; refine-features spec §4). */
  extraFaults?: (flat: FlatDocument) => Violation[];
  /** Refine: the original's kept parts (leaning, or with a tilted hole row), kept as stored (splayed legs spec §8), put in by the converter. */
  kept?: KeptParts;
  /** Refine: which of the KEPT parts' curves, profiles and bands are carried (`carriedAmong` on their stored records), joined
   *  with the converted design's own carry (`carriedInResult`, AI-curves spec B10; final review I1), so the design faults never
   *  feed back what the model was not shown. Generate: none, and its design carries nothing. */
  keptCarried?: CarriedFeatures;
}

/**
 * THE design evaluation, shared by Generate and Refine so they cannot drift
 * (refine spec §3.1): parse → tree → flatten → zero-board guard → distinct cap
 * → checkDesign + the angle-joint fault + the hole, band, profile and curve faults → collapse. With `preexisting`, a raw violation whose
 * problemKey the original already had (and which names parts) is set aside as `present` and neither
 * counts toward "fewest" nor goes back as feedback.
 */
function evaluateDesign(res: LlmResult, s: LimitSettings, opts: EvaluateOpts = {}): { value: DesignValue | null; feedback: string } {
  const catalog = opts.materials ? catalogOf({ materials: opts.materials }) : builtInCatalog();
  const parsed = res.json === null ? null : parseDesign(res.json, catalog, opts.bandTypes);
  const design = parsed && (opts.prepare ? opts.prepare(parsed) : parsed);
  const converted = design && designToDocument(design, { centre: opts.centre ?? true, exact: opts.exact, exactAngles: opts.exactAngles, materials: opts.materials, bandTypes: opts.bandTypes, hardwareTypes: opts.hardwareTypes, kept: opts.kept });
  if (!converted) return { value: null, feedback: unusableMessage(res.unusable ?? 'unparseable') };
  // Checks read the placed world (generate-assemblies spec §5.1); the TREE is what is kept.
  const flat = flatDocument(converted.doc);
  // Every part rejected: unusable, and never a `best` — a zero-board
  // document is not a prototype.
  if (flat.boards.length === 0) return { value: null, feedback: repairMessage(rejectedViolations(converted.rejected)) };
  const distinct = distinctPartsViolation(converted.doc, DETAIL_CAPS[s.detail]);
  const display = opts.units ?? flat.units;
  // Read off THIS attempt's result (final review I1): a placement the model added, or a name the gate deduped, is covered.
  const carried = carriedInResult(converted.authored, opts.keptCarried);
  const raw = [...checkDesign(flat, limitsOf(s), display), ...jointFaults(flat, display), ...holeDesignFaults(flat, display), ...bandDesignFaults(flat, display, carried),
    ...profileDesignFaults(flat, display, carried), ...curveDesignFaults(flat, display, carried), ...(opts.extraFaults?.(flat) ?? [])];
  const old = opts.preexisting;
  // Only a fault naming parts can be "already there"; limits (too-large,
  // too-many-parts, tips) are judged on the result (refine spec §3.2).
  const already = (v: Violation) => old !== undefined && v.parts.length > 0 && old.has(problemKey(v));
  // With no repeated assembly the distinct count IS the placed count, so the
  // placed ceiling restates the distinct cap's fault: one fault, one report (fu 233).
  const restated = (v: Violation) => distinct !== null && v.kind === 'too-many-parts' && distinctParts(converted.doc) === flat.boards.length;
  const fresh = raw.filter((v) => !already(v) && !restated(v));
  // Merged per authored part, so "fewest" is not biased by placement count (generate-assemblies spec §5.3).
  const violations = [
    ...rejectedViolations(converted.rejected),
    ...(distinct ? [distinct] : []),
    ...collapseViolations(fresh, converted.authored),
  ];
  const present = old ? collapseViolations(raw.filter(already), converted.authored) : [];
  return { value: { doc: converted.doc, violations, present, replaced: converted.replaced }, feedback: repairMessage(violations) };
}

/** One generation: design → tree → check the placed world → feedback, via the shared loop (spec §4.5; generate-assemblies spec §5). */
export async function runGeneration(
  client: LlmClient,
  settings: GenerateSettings,
  signal: AbortSignal,
  onProgress: (p: RunProgress) => void,
  concept?: Concept,
): Promise<RunOutcome> {
  const out = await runRepairLoop(client, {
    system: SYSTEM_PROMPT,
    schema: DESIGN_SCHEMA,
    first: userMessage(settings, concept),
    evaluate: (res) => evaluateDesign(res, settings),
  }, signal, onProgress);
  return { doc: out.doc, violations: out.violations, usage: out.usage };
}

/** What re-joining a refined joined design did (refine-joined spec §4). `notJoined`: joinery refused the refined design
 *  (its taper runs into a joint the model never moved, AI-tapers spec §5.4) — the design is returned unjoined. */
export interface JointsSummary {
  kept: number; chosen: number; dropped: number; skipped: string[]; notJoined?: string;
  /** Joinery's ruled-out lines: a joint kind left out because a feature sits in its zone, so a meeting may be a butt. `[]` unless joined. */
  notes: string[];
}
export interface RefineOutcome { doc: SloydDocument; violations: Violation[]; present: Violation[]; changes: Change[]; usage: LlmUsage; joints: JointsSummary | null;
  /** Features not kept, and returned parts to check at their new size (refine-features spec §5); judged plain to plain. */
  carried: { notKept: string[]; check: string[] };
  /** Present only when the original has kept parts (leaning, or with a tilted hole row) (splayed legs spec §8): their flat names, kept as stored, then the
   *  names of kept box-jointed assemblies' placements (box-joints spec §7, Amended), and the model's parts and placements
   *  dropped because they reused one of those names. `why` is each kept name's reasons, in the same order (`keptWhy`; the
   *  copy review, 2026-10-27: the dialog names only the reasons that apply). */
  leaning?: { kept: string[]; why: string[]; replaced: string[] } }
export type RefineProgress = RunProgress & { stage?: 'join' };

/**
 * The (c) sentence for the kept part `name` (a flat name of `doc`) the re-join would change (dovetails spec §7; counterbores
 * spec §9): by the part's own kept kind, box joints first, then dovetails, then heads, then tenons or mortises (fu 905); a
 * kept assembly's part with none (a drawer's bottom) by its assembly's first kind (`assemblyKind`). Box joints otherwise, as before.
 */
function joinChangedText(doc: SloydDocument, kept: KeptParts, name: string): string {
  const b = flatDocument(doc).boards.find((x) => x.name === name);
  const at = b ? parentPath(b.id) : null;
  const inst = at === null ? undefined : kept.instances.find((i) => i.id === at);
  const asm = inst === undefined ? null : assemblyKind(doc, inst);
  const own = b === undefined ? null : fingerSets(b).length > 0 ? 'box' : hasDovetails(b) ? 'dovetails' : hasHeads(b) ? 'heads'
    : slidingHalfOf(b) ? 'sliding' : hasRectTenons(b) || hasMortises(b) ? 'tenons' : kept.joined.has(`b:${b.id}`) ? 'joined' : null;
  const kind = own ?? (asm === null || kindHasBoxJoints(asm) ? 'box' : kindHasDovetails(asm) ? 'dovetails' : kindHasHeads(asm) ? 'heads'
    : kindHasTenons(asm) || kindHasMortises(asm) ? 'tenons' : kindHasSliding(asm) ? 'sliding' : kindIsJoined(asm) ? 'joined' : 'box');
  // fu 682: a part or assembly kept only through a dowel joint or a link names that, in the tenon sentence's form.
  if (kind === 'joined') return tenonJoinChanged(name, own === 'joined' ? JOINED_KINDS[kept.joined.get(`b:${b!.id}`)!] : asm!);
  // The tenon sentence names the kinds kept for (copy review fu 972): the part's own, by count, else its assembly's, plural.
  return kind === 'sliding' ? tenonJoinChanged(name, SLIDING_KIND) : kind === 'dovetails' ? dovetailJoinChanged(name) : kind === 'heads' ? headJoinChanged(name)
    : kind === 'tenons' ? tenonJoinChanged(name, own === 'tenons' ? rectJointedNoun(b!) : rectJointKindsNoun(kindHasTenons(asm!), kindHasMortises(asm!)))
      : boxJointJoinChanged(name);
}

/**
 * Refine by instruction (refine spec §3): the open design in Generate's format
 * plus the instruction, through the shared loop and evaluation. Refusals are
 * decided before any call. Converted with centre: false so untouched parts keep
 * their coordinates; grain carried by name; only NEW problems drive repairs.
 * A joined design (refine-joined spec §2–4) is refined as its plain parts, then
 * re-joined with its recorded joints as `fixed` choices: only meetings that are
 * new, or whose recorded joint no longer fits, go to one joinery call.
 */
export async function runRefine(
  client: LlmClient,
  doc: SloydDocument,
  settings: RefineSettings,
  signal: AbortSignal,
  onProgress: (p: RefineProgress) => void,
): Promise<RefineOutcome | { refused: RefineRefusal }> {
  const base = plainForRefine(doc);
  if ('refused' in base) return { refused: base.refused };
  const from = documentToDesign(base.plain, REFINE_MAX);
  if ('refused' in from) return { refused: from.refused };
  // The original's own taper conflicts are preexisting too (spec 5.3, amended): a taper the person drew is not
  // pushed back at the model as new; nor are its own faulted hole rows (AI-holes spec §4), bands (AI-bands spec §4.1),
  // profiles (AI-profiles spec §4.1) or curves (AI-curves spec §5.1). What is carried is decided ONCE, here, on the
  // original (AI-curves spec B10) for the original's faults; an attempt's are judged on its own result (`carriedInResult`).
  const plainFlat0 = flatDocument(base.plain);
  const carried0 = carriedFeatures(base.plain);
  const preexisting = new Set([...checkDesign(plainFlat0, limitsOf(settings)), ...jointFaults(plainFlat0), ...holeDesignFaults(plainFlat0, plainFlat0.units),
    ...bandDesignFaults(plainFlat0, plainFlat0.units, carried0), ...profileDesignFaults(plainFlat0, plainFlat0.units, carried0),
    ...curveDesignFaults(plainFlat0, plainFlat0.units, carried0)].map(problemKey));
  // The project's custom materials are choosable and named (custom materials spec §6); Generate's schema is untouched.
  const catalog = catalogOf(doc);
  // The leaning parts, kept exactly as stored (splayed legs spec §8): documentToDesign left them out of the design, the
  // message names them with their real bounds, and the converter puts them back (with their Shapes) before its load gate.
  const kept = keptParts(base.plain);
  // The kept parts by flat name: the kept root parts (the flat name is the stored name) and every part of a kept assembly's
  // placements (`Placement › Part`; box-joints spec §7, Amended). The whole assembly is the kept unit, so (b) and (c) below
  // cover its parts with no finger set too. They never pass through the design, so their carry is decided on their own
  // stored records (final review I1).
  const keptPlacements = new Set(kept.instances.map((i) => i.id));
  const keptFlat = plainFlat0.boards.filter((b) => {
    const at = parentPath(b.id);
    return at === null ? kept.names.includes(b.name) : keptPlacements.has(at);
  });
  const keptCarried = carriedAmong(keptFlat);
  const out = await runRepairLoop(client, {
    system: SYSTEM_PROMPT,
    schema: designSchema(catalog, doc.bandTypes, hasGlass(doc)),
    first: refineMessage(from.design, settings, catalog, base.plain),
    evaluate: (res) => evaluateDesign(res, settings, { prepare: (d) => carryFromOriginal(d, base.plain), centre: false, preexisting, exact: designValues(from.design), exactAngles: angleRatiosOf(plainFlat0.boards), materials: doc.materials, bandTypes: doc.bandTypes, hardwareTypes: doc.hardwareTypes, units: doc.units, extraFaults: (f) => featureTurned(f, plainFlat0), kept, keptCarried }),
  }, signal, onProgress);
  // Document-level facts the model never sees travel with the result (hardware types and the project's own hardware too:
  // nothing in them names a part, hardware spec §6, refine-features spec §3.3); custom materials the result no longer uses
  // go. Band types are the RESULT's: the project's plus any the converter minted (AI-bands spec §3.1) — the original's
  // would drop a minted type, and joinery's load gate below would then drop every band naming it.
  let refined: SloydDocument = pruneMaterials({ ...out.doc, stock: doc.stock, units: doc.units, guides: doc.guides, materials: doc.materials, bandTypes: out.doc.bandTypes, hardwareTypes: doc.hardwareTypes, hardware: doc.hardware, prices: doc.prices });
  // Plain to plain: joinery grows tenon parts, which would list every joined part as resized.
  const carried = carriedSummary(base.plain, refined);
  let violations = out.violations;
  let present = out.present;
  let usage = out.usage;
  let joints: JointsSummary | null = null;
  // The re-join guard's names (inv 61 (c)): every part of a kept assembly, and each kept root part that is `keptWhole` (a
  // corner joint or a head, counterbores spec §9).
  // A root part kept through a dowel joint or a link (fu 682) is guarded too: joinery must not move it off the kept part.
  // So is a round-tenoned root part (fu 460 D6; here, not in `keptWhole`, which also decides which assemblies are kept).
  const guardedKept = keptFlat.filter((b) => parentPath(b.id) !== null || keptWhole(b) || hasTenons(b) || kept.joined.has(`b:${b.id}`)).map((b) => b.name);
  if (base.joints) {
    // A meeting the ORIGINAL plain design had but no record covers was left butt (butt leaves
    // no cut; the gate's round trip proved it): a fixed butt, never re-opened (spec §4).
    const origFlat = flatDocument(base.plain);
    const fixed = new Map<string, Omit<JointChoice, 'site'>>(findSites(origFlat).map((s) =>
      [jointKey(origFlat.boards[s.enter]!.name, origFlat.boards[s.receive]!.name, s.axis, s.side), { joint: 'butt' as const }]));
    for (const j of base.joints) fixed.set(jointKey(j.enter, j.receive, j.axis, j.side), j.choice);
    // DROPPED = a record whose meeting no longer exists on the refined plain design;
    // a record whose meeting exists but whose choice no longer fits is open (counted in `chosen`).
    const plainFlat = flatDocument(refined);
    // Every meeting a kept part has on the refined design that no record covers is a fixed butt (box-joints spec §7):
    // joinery adds nothing to a kept part. A recorded joint is still re-applied as recorded, or the kept part would lose
    // the pocket the read-back took off it.
    const keptNames = new Set(keptFlat.map((b) => b.name));
    const recorded = new Set(base.joints.map((j) => jointKey(j.enter, j.receive, j.axis, j.side)));
    for (const s of findSites(plainFlat)) {
      const [e, r] = [plainFlat.boards[s.enter]!.name, plainFlat.boards[s.receive]!.name];
      const key = jointKey(e, r, s.axis, s.side);
      if ((keptNames.has(e) || keptNames.has(r)) && !recorded.has(key)) fixed.set(key, { joint: 'butt' });
    }
    const siteKeys = new Set(findSites(plainFlat).map((s) => jointKey(plainFlat.boards[s.enter]!.name, plainFlat.boards[s.receive]!.name, s.axis, s.side)));
    const dropped = base.joints.filter((j) => !siteKeys.has(jointKey(j.enter, j.receive, j.axis, j.side))).length;
    // The ORIGINAL joined design's named-part problems are already present (spec §4 Issues), judged
    // with the limits runJoinery uses.
    const joinedFlat = flatDocument(doc);
    const alsoPresent = new Set(checkDesign(joinedFlat, { width: null, depth: null, height: null, maxParts: joinedFlat.boards.length })
      .filter((v) => v.parts.length > 0).map(problemKey));
    let jo: Awaited<ReturnType<typeof runJoinery>>;
    try {
      jo = await runJoinery(client, refined, signal, (p) => onProgress({ ...p, stage: 'join' }), { fixed, alsoPresent });
    } catch (e) {
      // The feature trials are the one unguarded step before joinery's call (fu 244; App guards the same call). A model
      // failure or a cancel is not that: it surfaces as before. Anything else returns the refined design unjoined.
      // The refine loop's own spend rides on the error too, not only joinery's (R16). (runJoinery turns its own
      // RunFailed into a fallback, so only an LlmError reaches here from the model.)
      if (e instanceof LlmError) spent.set(e, addUsage(usage, spentBefore(e)));
      if (e instanceof RunFailed || e instanceof LlmError) throw e;
      console.error('Sloyd: checking features against joints threw', e);
      jo = { refused: FEATURE_CHECK_FAILED };
    }
    // Reachable (AI-tapers spec §5.4, amended): the repair loop keeps its best attempt even with an angle-joint fault
    // left, and joinery refuses that before any call. The refined design is kept, unjoined; the fault is in `violations`.
    // A kept box-jointed or dovetailed part, or any part of a kept assembly, the re-join would change (box-joints spec §7). A kept part
    // that is not box-jointed or dovetailed may have its joinery pockets re-cut (fu 970 D6): the guard reads `refined`, the
    // plain design the re-join started from, for the cuts it must still have.
    const changed = 'result' in jo ? changedKept(doc, refined, jo.result.doc, guardedKept, jo.result.drop) : null;
    if ('refused' in jo) {
      joints = { kept: 0, chosen: 0, dropped: 0, skipped: [], notes: [], notJoined: jo.refused };
    } else if ('noSites' in jo) {
      joints = { kept: 0, chosen: 0, dropped, skipped: [], notes: [] };
    } else if (changed !== null) {
      // The refined design comes back UNJOINED with the reason (inv 41), never with the fingers lost. The joinery call,
      // if one was made, is still paid for.
      usage = addUsage(usage, jo.usage);
      joints = { kept: 0, chosen: 0, dropped, skipped: [], notes: [], notJoined: joinChangedText(base.plain, kept, changed) };
    } else {
      // The joined result's own band types (the refined design's, through joinery), never the original's (AI-bands spec §3.1).
      refined = pruneMaterials({ ...jo.result.doc, stock: doc.stock, units: doc.units, guides: doc.guides, materials: doc.materials, bandTypes: jo.result.doc.bandTypes, hardwareTypes: doc.hardwareTypes, hardware: doc.hardware, prices: doc.prices });
      violations = [...violations, ...jo.violations];
      const shown = new Set(present.map(problemKey));
      present = [...present, ...jo.preexisting.filter((v) => alsoPresent.has(problemKey(v)) && !shown.has(problemKey(v)))];
      usage = addUsage(usage, jo.usage);
      joints = { kept: jo.kept, chosen: jo.chosen, dropped, skipped: jo.result.skipped.map((s) => s.reason), notes: jo.notes };
    }
  }
  // Changes are judged against the ORIGINAL joined design (refine-joined spec §4).
  return { doc: refined, violations, present, changes: diffDesigns(doc, refined), usage, joints, carried,
    ...(kept.names.length + kept.placements.length > 0 ? { leaning: { kept: [...kept.names, ...kept.placements],
      why: keptWhy(base.plain, kept), replaced: out.replaced } } : {}) };
}

/** Refine's output tokens per character of the design it is given, thinking included (measured 0.9, fu 236). */
export const REFINE_OUTPUT_PER_CHAR = 1;
/** Joinery's output tokens per site (measured ~34, fu 236). */
export const JOINERY_OUTPUT_PER_SITE = 40;

/**
 * Before-you-run range (fu 236): one call low, every repair round high. A joined design's high end
 * also holds a joinery run over every meeting (new meetings may need one). `base`: plainForRefine(doc),
 * when the caller has it.
 */
export function refineEstimateUsd(client: LlmClient, doc: SloydDocument, settings: RefineSettings, base: RefineBase = plainForRefine(doc)): CostRange | null {
  if ('refused' in base) return null;
  const from = documentToDesign(base.plain, REFINE_MAX);
  if ('refused' in from) return null;
  const refine = costRange(client, {
    prefixChars: SYSTEM_PROMPT.length + JSON.stringify(designSchema(catalogOf(doc), doc.bandTypes, hasGlass(doc))).length,
    messageChars: refineMessage(from.design, settings, catalogOf(doc), base.plain).length,
    outputTokens: Math.ceil(JSON.stringify(toWireDesign(from.design)).length * REFINE_OUTPUT_PER_CHAR),
  }, 1 + MAX_REPAIRS);
  const join = base.joints === null ? null : refineJoinShape(base.plain);
  return join ? withOptional(refine, costRange(client, join, 1 + MAX_REPAIRS)) : refine;
}

/** The joinery call's shape for a refine estimate, ONCE per plain document (fix wave): `narrowSites` runs the loose planner (10–25 ms)
 *  and does not read the settings, so a keystroke in the Refine form must not re-run it. Documents are immutable, so the cache is exact. */
const joinShapes = new WeakMap<SloydDocument, CallShape | null>();
function refineJoinShape(plain: SloydDocument): CallShape | null {
  if (!joinShapes.has(plain)) joinShapes.set(plain, joineryShape(plain));
  return joinShapes.get(plain)!;
}


export interface JoineryOutcome {
  result: JoinResult<SloydDocument>;
  notes: string[];
  violations: Violation[];
  preexisting: Violation[];
  usage: LlmUsage;
  fallback?: string;
  /** Fixed NON-butt choices that applyJoints actually applied (a skipped one is not kept); 0 without `fixed`. */
  kept: number;
  /** Open sites sent to the chooser, whatever it chose (butt included): every site without `fixed`, 0 when no call is made. */
  chosen: number;
}

/** Recorded joints by `jointKey`, re-applied when `validChoice` still passes and they do not collide (refine-joined spec §4). */
export type FixedJoints = ReadonlyMap<string, Omit<JointChoice, 'site'>>;

/**
 * Add joinery (spec §6). Sites are found first; with none, NO call is made.
 * One choosing call, repaired through the shared loop. Only problems the
 * joinery INTRODUCED — keyed on kind and parts, never on message text —
 * drive repairs and count toward "fewest" (invariant 41). A first call that
 * fails for any reason but the key or a cancel builds the defaults instead.
 * `opts.fixed` re-applies recorded choices that are still strictly valid and
 * asks only about the rest — plus any kept non-butt joint one trial shows
 * colliding (re-opened, refine-joined spec §4); with none open, NO call is made.
 */
export async function runJoinery(
  client: LlmClient,
  doc: SloydDocument,
  signal: AbortSignal,
  onProgress: (p: RunProgress) => void,
  opts: { fixed?: FixedJoints; alsoPresent?: ReadonlySet<string> } = {},
): Promise<JoineryOutcome | { noSites: true } | { refused: string }> {
  // Angle cuts and the taper-at-joint rule (AI-tapers spec §4.2): ONE decider, shared with the
  // dialog, decided before any mutation or call. Joinery reads the FLAT document (assemblies
  // spec §6.1): placed parts named by their display paths, written back by index.
  const flat = flatDocument(doc);
  const found = findSites(flat);
  const refusal = joineryRefusal('joinery', doc, flat, found);
  if (refusal) return { refused: refusal };
  if (found.length === 0) return { noSites: true };
  // Features rule out only the joint kinds they would be cut by (joinery-holes spec §3.5), decided before any call or
  // mutation (inv 41). Everything below reads the narrowed list, and a site left with only butt is never sent. A site already
  // joined with a loose tenon (fu 905 D4) or with face biscuits (fu 970 D4) is fixed as butt, never sent, and noted in its own words.
  const { sites, ruledOut, loose, usesLoose, biscuited } = narrowSites(doc, flat, found);
  const joinedAlready = [...loose, ...biscuited];
  const keyOf = (s: Site) => jointKey(flat.boards[s.enter]!.name, flat.boards[s.receive]!.name, s.axis, s.side);
  const fixed = new Map<number, JointChoice>();
  const foundById = new Map(found.map((x) => [x.id, x]));
  const readmitted = new Set<number>();
  for (const s of sites) {
    const f = opts.fixed?.get(keyOf(s));
    const c = f && { site: s.id, ...f };
    // A recorded run-out (fu 493) is judged against features as a fresh dado is (`featureAllowed` judged only the plain groove):
    // one that now meets a feature is not kept, and the site is chosen again. So is a kept stopped dado whose stop end the site
    // no longer offers (fu 986, `keptStopSite`: a corner lengthened the receiver past it), judged on the site with that end.
    const kept = c ? keptStopSite(c, s, flat) : null;
    // A kept joint whose kind or stop end the feature narrowing took off (it judges the size that reaches furthest) is judged
    // again at its OWN size (fu 421, `keptClear`), never at a site joined already (loose or face-biscuited, fixed butt).
    const readmit = c && !kept && !joinedAlready.includes(s.id) ? keptFeatureSite(c, s, foundById.get(s.id)!) : null;
    if (c && validChoice(c, kept ?? readmit ?? s, flat)
      && (readmit ? keptClear(flat, sites, c) : (!(c.runOut || kept) || runOutClear(flat, sites, c)))) {
      fixed.set(s.id, c);
      if (readmit) readmitted.add(s.id);
    }
  }
  // The summary says what features ruled out, for the sites the model chooses at. A kept joint re-admitted at its own size
  // (fu 421) was ruled out only at the largest: its lines would contradict the kept joint ("left as a butt"), so none.
  const summary = ruledOutLines(flat, sites, ruledOut.filter((r) => !readmitted.has(r.site)), loose, biscuited);
  const limits = { width: null, depth: null, height: null, maxParts: flat.boards.length };
  const preexisting = checkDesign(flat, limits);
  const old = new Set(preexisting.map(problemKey));
  // `alsoPresent` (Refine): a named-part problem the caller's ORIGINAL already had counts as
  // preexisting too — never new, never repair feedback (refine-joined spec §4 Issues).
  const also = (v: Violation) => v.parts.length > 0 && !old.has(problemKey(v)) && opts.alsoPresent?.has(problemKey(v)) === true;
  // The problems a joining INTRODUCED (invariant 41): the ONE filter, for the trial and for build.
  const introduced = (raw: Violation[]) => raw.filter((v) => !old.has(problemKey(v)) && !also(v));
  if (opts.fixed && fixed.size > 0) {
    // Kept joints that collide are re-opened, once (refine-joined spec §4, the user's ruling): a
    // part made slimmer can leave a recorded tenon "in range" yet meeting its neighbour's. One trial
    // with the open sites' defaults; every fixed site whose entering or receiving part a problem it
    // introduced names goes to the chooser with the open ones. A fixed BUTT is never re-opened: it
    // cuts and moves nothing, so it cannot be the cause, and §4 keeps a meeting left butt as butt.
    const trial = applyJoints(flat, sites, sites.map((s) => fixed.get(s.id) ?? defaultChoice(s, flat, sites)));
    const named = new Set(introduced(checkDesign(flatDocument(trial.doc), limits)).flatMap((v) => v.parts));
    if (named.size > 0) {
      for (const s of sites) {
        const f = fixed.get(s.id);
        if (f && f.joint !== 'butt' && (named.has(flat.boards[s.enter]!.name) || named.has(flat.boards[s.receive]!.name))) fixed.delete(s.id);
      }
    }
  }
  const open = sites.filter((s) => !fixed.has(s.id) && sent(s, found, joinedAlready));
  const merge = (chosen: JointChoice[]) => sites.map((s) => fixed.get(s.id) ?? chosen.find((c) => c.site === s.id) ?? { site: s.id, joint: 'butt' as const });
  const build = (choices: JointChoice[], notes: string[]) => {
    const joined = applyJoints(flat, sites, choices);
    // The tree-shaped document is what useJoinery saves (out.result.doc).
    const tree = migrateDocument(writeBackFlat(doc, flat.boards, worldParts(joined.doc)));
    // The chosen loose tenons (fu 905 r2 D4), through THE planner on the written tree, after the box joints. The checks read the
    // result WITH them; a run that joins none keeps today's flat check, byte for byte.
    // The chosen box joints (fu 488 D3), through Box joint the corners' planner, first; then the chosen dovetails (fu 501 D3), whose
    // planner keeps a box-joint corner it would part (fu 503); the loose build then plans around both.
    const boxes = buildCorners(BOX, tree, flat, sites, choices);
    const dovetails = buildCorners(DOVETAIL, boxes.doc, flat, sites, choices);
    // Then the chosen half-blind dovetails (fu 501 half-blind D4): either order with the through ones gives the same parts (measured).
    const halfBlind = buildCorners(HALF_BLIND, dovetails.doc, flat, sites, choices);
    const loose = buildLoose(halfBlind.doc, flat, sites, choices);
    const raw = checkDesign(loose.doc === tree ? flatDocument(joined.doc) : flatDocument(loose.doc), limits);
    const violations = introduced(raw);
    const looseApplied = [
      ...boxes.joined.map((site) => ({ site, joint: 'box-joint' as const })), ...boxes.skipped.map(({ site }) => ({ site, joint: 'butt' as const })),
      ...dovetails.joined.map((site) => ({ site, joint: 'dovetail' as const })), ...dovetails.skipped.map(({ site }) => ({ site, joint: 'butt' as const })),
      ...halfBlind.joined.map((site) => ({ site, joint: 'half-blind-dovetail' as const })), ...halfBlind.skipped.map(({ site }) => ({ site, joint: 'butt' as const })),
      ...loose.joined.map((site) => ({ site, joint: 'loose-tenon' as const })), ...loose.skipped.map(({ site }) => ({ site, joint: 'butt' as const })),
    ].sort((x, y) => x.site - y.site);
    const result = { ...joined, doc: loose.doc, applied: [...joined.applied, ...looseApplied] };
    const kept = joined.applied.filter((a) => a.joint !== 'butt' && fixed.has(a.site)).length;
    // A skipped loose tenon, box joint or dovetail is a note and repair feedback (`skippedLoose`, `skippedBox`, `skippedDovetail`, `skippedHalfBlind`), never a violation (inv 41: never counted toward "fewest").
    return { doc: loose.doc, violations, result, notes: [...summary, ...notes, ...boxes.notes, ...dovetails.notes, ...halfBlind.notes, ...loose.notes], preexisting: [...preexisting, ...raw.filter(also)], kept, chosen: open.length, skippedLoose: loose.skipped, skippedBox: boxes.skipped, skippedDovetail: dovetails.skipped, skippedHalfBlind: halfBlind.skipped };
  };
  if (open.length === 0) return { ...build(merge([]), []), usage: ZERO_USAGE };
  try {
    return await runRepairLoop(client, {
      system: JOINERY_PROMPT,
      schema: JOINT_SCHEMA,
      first: siteMessage(flat, open, usesLoose),
      evaluate: (res) => {
        if (res.json === null) return { value: null, feedback: jointsUnusableMessage(res.unusable ?? 'unparseable') };
        const { choices, notes } = parseChoices(res.json, open, flat);
        const value = build(merge(choices), notes);
        return { value, feedback: jointsRepairMessage(value.violations, value.skippedLoose, value.skippedBox, value.skippedDovetail, value.skippedHalfBlind) };
      },
    }, signal, onProgress, { keepBestOnError: true });
  } catch (e) {
    // Only the model call failing falls back. Anything else is OUR bug and must surface.
    const modelFailed = e instanceof RunFailed || (e instanceof LlmError && !isSettingsError(e) && e.kind !== 'cancelled');
    if (!modelFailed) throw e;
    const reason = e instanceof RunFailed ? 'no usable answer' : (e as Error).message;
    return { ...build(merge(open.map((s) => defaultChoice(s, flat, sites))), []), usage: e instanceof RunFailed ? e.usage : spentBefore(e), fallback: reason };
  }
}

/** The sites the chooser is asked about: features have narrowed them, and a site left only butt is built, not sent. */
const buttOnly = (s: Site) => s.allowed.length === 1 && s.allowed[0] === 'butt';

/**
 * A site FEATURES narrowed to butt alone (not one `allowedFor` already offered only butt: that site is still sent, as
 * before). `raw` is the un-narrowed list; ids agree between the two. The raw site's `loose-tenon` is not counted (fu 905 r2):
 * `allowedFor` offers it at every end-into-face site and the trial alone decides it, so a site the finder offered only butt
 * and `loose-tenon` that the trial leaves butt is still sent, as before round 2.
 */
const leftButt = (s: Site, raw: readonly Site[]) => {
  const r = raw.find((x) => x.id === s.id) ?? s;
  return buttOnly(s) && !buttOnly({ ...r, allowed: r.allowed.filter((k) => k !== 'loose-tenon') });
};

/** Whether a narrowed site is sent to the chooser: not left butt by features, and not already joined (`joinedAlready`: a loose
 *  tenon, fu 905 D4, or face biscuits, fu 970 D4; `narrowSites`' `loose` and `biscuited` together). The second clause is not
 *  redundant: a site the finder itself offered only butt (a receiver under 1/4" deep; a face-against-edge receiver under 1/4"
 *  thick) is not `leftButt`, yet may carry a sound loose pair or face biscuit pair. */
const sent = (s: Site, raw: readonly Site[], joinedAlready: readonly number[]) => !leftButt(s, raw) && !joinedAlready.includes(s.id);

/** One summary line per site that lost kinds (spec §3.5), naming the part of its first ruled-out kind (P3): a feature in the
 *  way, or the pre-call's left-alone part by THE left-alone sentence (`leftAloneReason`, copy review fu 972); a site already
 *  joined with a loose tenon (fu 905 D4) or with face biscuits (fu 970 D4) gets its own line at the same place. */
function ruledOutLines(flat: FlatDocument, sites: readonly Site[], ruledOut: readonly RuledOut[], loose: readonly number[], biscuited: readonly number[]): string[] {
  const lines: string[] = [];
  for (const s of sites) {
    if (loose.includes(s.id)) { lines.push(alreadyLooseLine(flat.boards[s.enter]!.name, flat.boards[s.receive]!.name)); continue; }
    if (biscuited.includes(s.id)) { lines.push(alreadyBiscuitedLine(flat.boards[s.enter]!.name, flat.boards[s.receive]!.name)); continue; }
    const mine = ruledOut.filter((r) => r.site === s.id);
    if (mine.length === 0) continue;
    const first = mine[0]!;
    const part = flat.boards[first.part]!;
    lines.push(ruledOutLine({
      enter: flat.boards[s.enter]!.name, receive: flat.boards[s.receive]!.name, kinds: mine.map((r) => r.kind), butt: buttOnly(s),
      ...('leftAlone' in first ? { leftAlone: leftAloneReason(part) } : { part: part.name, feature: first.feature }),
    }));
  }
  return lines;
}

/** One joinery call over the sites still sent (`sites` with its already-joined ids, `narrowSites`' `loose` and `biscuited`
 *  together; else every site of `doc`, narrowed here); null when none is left. */
function joineryShape(doc: SloydDocument, sites?: readonly Site[], joinedAlready: readonly number[] = [], usesLoose = false): CallShape | null {
  const flat = flatDocument(doc);
  const raw = findSites(flat);
  const own = sites ? null : narrowSites(doc, flat, raw);
  const narrowed = own ? { sites: own.sites, joinedAlready: [...own.loose, ...own.biscuited], usesLoose: own.usesLoose } : { sites: sites!, joinedAlready, usesLoose };
  const open = narrowed.sites.filter((s) => sent(s, raw, narrowed.joinedAlready));
  if (open.length === 0) return null;
  return {
    prefixChars: JOINERY_PROMPT.length + JSON.stringify(JOINT_SCHEMA).length,
    messageChars: siteMessage(flat, open, narrowed.usesLoose).length,
    outputTokens: open.length * JOINERY_OUTPUT_PER_SITE,
  };
}

/** Before-you-run range (fu 236): one call low, every repair round high; null with no sites. A caller with its own narrowing
 *  (the dialog) passes `narrowSites`' `sites`, `[...loose, ...biscuited]` (every site not sent for being already joined) and
 *  `usesLoose`. */
export function joineryEstimateUsd(client: LlmClient, doc: SloydDocument, sites?: readonly Site[], joinedAlready?: readonly number[], usesLoose?: boolean): CostRange | null {
  const shape = joineryShape(doc, sites, joinedAlready, usesLoose);
  return shape ? costRange(client, shape, 1 + MAX_REPAIRS) : null;
}
