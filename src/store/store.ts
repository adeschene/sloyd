import { create } from 'zustand';
import { visibleGuides } from './visibility';
import { alignDeltas, alignToDeltas, distributeDeltas, itemExtents, pitchDeltas, spacedDeltas, targetCoordinate, type AlignItem, type AlignTarget } from '../document/align';
import { stretchPlan } from '../document/stretch';
import {
  partsBounds, cleanName, validateHardwareLibrary, validateBandLibrary, createBoard, createDocument, createGuide, canonicalLine, lineThrough, newLineOf, sameNewLine, ownedByGuide, heldBoard, heldRoot, isAnyLine, isGuideLine, reorientedPosition, uniqueName, isSheetGood, nextId, sameSnapPoint, sectionSnapPointsFor,
  linkPlan, sharedOf, sharedPatch, LINK_FIELDS, isShaped, pruneShapes,
  childrenOf, instanceAt, isCovered, itemPaths, parentPath, worldParts, mapWorld,
  translateItems, insertItems, itemKey, sharesStorageWith, removeItems, shareInstance, makeUniqueItem, storageKey, siblingsOf, containerAt, containerLinear, definitionAt, mirroredAt, sideAt, postureRefusal, turnRefusal, sameSideFirst, partAt, resolvedPartAt, resolveBoard, shapeMap, joinPath,
  toLocal, inverseTurn, addTurns, withoutFlag, groupItems, ungroupItem, turnInstance as turnInstanceOp, setMirrored, mirroredCopy, updateContainer, lastSegment, unlinkParts,
} from '../document/document';
import { capEditSentence, capFault } from '../document/caps';
import { sectionAxisIndex, validSection } from '../document/document';
import type { CutFrom, SavedView, SavedViewCamera, BandType, HardwareType, ProfileSide, RoundTenon, RectTenon, AngleCut, Board, Lean, HoleRow, Mortise, CurveCut, ProfileCut, CustomMaterial, BoardSnapPoint, Cut, Instance, Lift, Named, Rekey, Rotation, Section, Guide, NewLine, SloydDocument, SnapPoint, StoredBoard, TapeAxis } from '../document/document';
import type { DimAnchor, DimAxis, DimView } from '../document/types';
import { isMetric, type LengthDisplay } from '../units/length';
import { snapToGrid } from '../document/geometry';
import { rotateVec } from '../document/frames';
import { offAxisWords } from '../document/offAxisText';
import { chooseFace, leanMap, leans, leanTwist, pivotKeptPosition, seamFree, slopeOf, swingOf, tilts, turnedLean, withinBound, worldSlopes } from '../document/lean';
import { cutLean, isLevelled, levelledOnFloor, levelManyRefusal, levelPlan, levelUsersDisagree, type LevelPlan } from '../document/levelEnds';
import { deadSockets, fittedTop, heightRefusal, isSocketOf, movesRefusal, placedMoves, socketPlan, socketsDeadNote } from '../document/legSockets';
import { levelFaces } from '../document/leanContacts';
import { lineFaceHits } from '../document/lineFaces';
import { camJointPlan } from '../document/camJoint';
import { refitPlan, stretcherOf, stretcherPlan, withTenonDepth } from '../document/stretchers';
import { apronOf, apronPlan, apronRefitPlan, type ApronOptions, type LooseApronOptions, type TenonApronOptions } from '../document/aprons';
import { falseFrontFace, falseFrontPlan, type FalseFrontOptions } from '../document/falseFront';
import { STRETCHER_NOT_A_STRETCHER, STRETCHER_SIZE_POSITIVE } from '../document/stretcherText';
import { applyBoxJoints, boxJointPlan, fingerCutInZone, fingerSets } from '../document/boxJoints';
import { applyBoxPins, boxPinPlan, pinOfZone } from '../document/boxPins';
import { boxMoveClear, boxRemoveFirst } from '../document/boxJointText';
import { applyDovetails, dovetailCutRefusal, dovetailPartners, dovetailPlan } from '../document/dovetails';
import { addedJointHit, jointZones, mortiseZoneHit } from '../document/jointOverlap';
import { dovetailsOf, hasDovetails, withDovetails } from '../document/dovetailModel';
import { dovetailMoveClear, dovetailRemoveFirst } from '../document/dovetailText';
import { displayNames } from '../document/tree';
import { copyAngleCut, sameAngleCut } from '../document/angleCuts';
import { CUT_GEOMETRY_KEYS } from '../document/cuts';
import { allFinite } from '../document/finite';
import { copyCurve, sameCurve } from '../document/curves';
import { copyProfile, keptRunout, sameProfile, stoppedChamferOf } from '../document/profiles';
import { resizedSection, roundRefusal, roundStock, squaredAgain, turnedRound } from '../document/roundStock';
import { ROUND_MEETS_HOLE, ROUND_MEETS_MORTISE, ROUND_MEETS_PROFILE, ROUND_NOT_POSITIVE } from '../document/roundStockText';
import { copyBand, sameBands, withBands, withBandTypes } from '../document/bandModel';
import { canonicalHardware, copyHardwareUse, HARDWARE_COUNT_MAX, HARDWARE_PRESETS, libraryMatch, pruneHardwareLinks, sameHardware, withHardwareLink, withRememberedHardware, withHardwareTypes, withHardwareUse } from '../document/hardwareModel';
import { addedRectTenonFaults, copyRectTenon, faultOfKey, hasRectTenons, rectTenonAt, rectTenonFaults, rectTenonsOf, sameRectTenon, tenonOffset, tenonPlace, withRectTenons } from '../document/rectTenons';
import { growForTenon } from '../document/tenonGrow';
import { cutEndToFitPlan, cutToFitPlan, type CutToFit } from '../document/cutToFit';
import { MORTISE_FIELDS, addedMortiseFaults, copyMortise, mortiseFaults, mortisesOf, sameMortise, withMortises } from '../document/mortises';
import { carryDrawbore, drawborePlan, type DrawboreSpec } from '../document/drawborePlan';
import { followPins, followSocketPins, legJointsKept, lineJointsHeld, roundPinPlan, staleLegPins, type RoundPinSpec } from '../document/roundPinPlan';
import { copyMiterSlot, hasMiterSlots, miterSlotsOf, withMiterSlots } from '../document/miterSlots';
import { copyMiterKey, hasMiterKeys, miterKeysOf, withMiterKeys } from '../document/miterKeys';
import { biscuitSlotsOf, copyBiscuitSlot, hasBiscuitSlots, withBiscuitSlots } from '../document/biscuitSlots';
import { addedBiscuitSlotFaults } from '../document/biscuitSlotFaults';
import { biscuitSlotFaultSentence, buttBiscuitedNote } from '../document/biscuitText';
import type { RowCount } from '../document/biscuitRows';
import { applyKeys, keyPlan, type KeyFields } from '../document/keyedMiters';
import { applyDowels, dowelPlan, type DowelFields } from '../document/dowelledMiters';
import { dowelAgainPlan, removeDowelsPlan } from '../document/dowelAgain';
import { applySplines, splinePlan, writePlanned, type SplineFields } from '../document/splines';
import { keyAgainPlan, removeKeysPlan, removeSplinesPlan, splineAgainPlan, type KeyAgainFields, type SplineAgainFields } from '../document/miterAgain';
import {
  applyBiscuits, applyButtBiscuits, applyRemoveBiscuits, biscuitAgainPlan, biscuitPlan, buttAgainPlan, buttBiscuitPlan, removeBiscuitsPlan, type BiscuitFields,
} from '../document/biscuits';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from '../document/looseTenonPlan';
import { panelFramePlan, type PanelFrameFields } from '../document/panelFrames';
import { removeSlidingHalfPlan, removeSlidingPlan, slidingDovetailPlan, type SlidingFields } from '../document/slidingDovetails';
import { SLIDING_HALF_LOCKED } from '../document/slidingDovetailText';
import { DOMINO_MORTISE_LOCKED, LOOSE_MORTISE_LOCKED, looseAgainNote, looseRemovedNote, looseTenonedNote } from '../document/looseTenonText';
import { applyRemoveLoose, looseAgainPlan, removeLoosePlan } from '../document/looseAgain';
import { looseLockedMortises } from '../document/looseTenons';
import { addedMiterSlotFaults } from '../document/miterSlotFaults';
import { addedMiterKeyFaults } from '../document/miterKeyFaults';
import { keyFaultSentence } from '../document/keyText';
import { slotFaultSentence } from '../document/splineText';
import { mortiseRefitPlan, mortiseToFitPlan, type FitPlan, type MortiseRefit } from '../document/mortiseFit';
import { addedTenonFaults, copyTenon, foldKerf, sameTenon, tenonAt, tenonFaults, tenonsOf, withTenons, tenonPinKeys } from '../document/roundTenons';
import { copyDovetail } from '../document/dovetailModel';
import { TENON_END_FIXED, TENON_END_RECT, TENON_END_TAKEN, TENON_MEETS_RECT, TENON_SIZE_POSITIVE, WEDGE_TURN_BOUND, tenonFaultText } from '../document/tenonText';
import { MORTISE_MEETS_RECT, RECT_TENON_END_TAKEN, mortiseFaultText, rectTenonFaultText, rectTenonFaultWords, rectTenonKeyText, rectTenonLeaning, rectTenonRemoveFirst } from '../document/rectTenonText';
import { newCamType, type HardwareTarget } from '../document/hardware';
import { camPairRows } from '../document/camBolt';
import { boltHardwarePlan, boltRelinkPlan, withBoltDeclarations } from '../document/boltHardware';
import type { BiscuitSize } from '../document/types';
import { GLUE_LENGTH_LIMIT, GLUE_WIDTH_LIMIT, PROUD_LIMIT, materialKind } from '../document/types';
import { PROJECT_PRICE_NO_MATERIAL, PROJECT_PRICE_REFUSED, pieceSizeRefusal, priceableMaterial, sameSize, validProjectPrice } from '../document/projectPrices';
import type { PieceSize, ProjectPrice } from '../document/types';
import type { ExplodeMode } from '../document/explode';
import { copyHoleRow, hasSocketPin, headProblem, holeTouchesBox, openPlain, sameHoleRow, taperPlain, validPointAngle, validTaper } from '../document/holes';
import { honouredHoles } from '../document/holeFaults';
import { withinTiltBound } from '../document/holeTilt';
import { pruneMaterials, upsertMaterials, materialUses, validateCustomMaterial, pickerLibrary, catalogOf } from '../document/materials';
import { MAX_ROW } from '../document/row';
import { clickTarget } from './assemblyPick';
import { rekeyViews } from '../document/views';
import { anchorFor, angleOf, dimensionAxis, dimensionShown, dimensionValue, dimensionViews, offsetOf, printView, rekeyDimensions, resolveAnchor, turnDimensions, DIM_EPS } from '../document/placedDims';

const HISTORY_LIMIT = 50;

/** The ONE reader of `tapeNotice`: its text while the held points it was raised against are unchanged (`===`), and the axis
 *  and typed text are equal (spec Amended (build) ruling 16: a notice never outlives the text it was raised against), else null. */
export function shownTapeNotice(s: Pick<StoreState, 'tapeNotice' | 'tapeAnchor' | 'tapeHover' | 'tapeAxis' | 'tapeTyped'>): string | null {
  const n = s.tapeNotice;
  return n && s.tapeAnchor === n.anchor && s.tapeHover === n.hover && s.tapeAxis === n.axis && s.tapeTyped === n.typed ? n.text : null;
}

/** The ONE reader of `moveNotice` (fu 1126): its text while the document and the selection are the ones it was raised against
 *  (`===`), else null (a new grab, a tool switch, an undo and a redo clear it outright). */
export function shownMoveNotice(s: Pick<StoreState, 'moveNotice' | 'doc' | 'selectedIds'>): string | null {
  const n = s.moveNotice;
  return n && s.doc === n.doc && s.selectedIds === n.selectedIds ? n.text : null;
}

/** D's refusal while a typed distance is pending (placed-dimensions spec §3, final review): the preview shows the offset
 *  point, so keeping the raw hover would keep a point the user is not looking at. */
export const TAPE_TYPED_PENDING = 'Clear the typed distance to keep a dimension.';

/**
 * The D key (placed-dimensions spec §3): keep the Tape measurement as a placed dimension, or say why not through
 * `setTapeNotice`. The ONE action behind both D handlers — App's window keydown and TapeReadout's focused-input twin
 * (inv 27, 28: the window listener never sees a key typed in the box). False when D does not apply (not the Tape, no
 * anchor or no hover), so the caller lets the key fall through; true when it was handled, kept or refused. `straight` (Shift+D, fu 617):
 * the aligned dimension.
 */
export function keepTapeDimension(straight = false): boolean {
  const { tool, tapeAnchor, tapeHover, tapeAxis, tapeTyped, addDimension, setTapeNotice } = useStore.getState();
  if (tool !== 'tape' || !tapeAnchor || !tapeHover) return false;
  if (tapeTyped.trim() !== '') {
    setTapeNotice(TAPE_TYPED_PENDING);
    return true;
  }
  const d = dimensionAxis(tapeAnchor.at, tapeHover.at, tapeAxis, straight);
  if ('refusal' in d) setTapeNotice(d.refusal);
  else if (addDimension(tapeAnchor, tapeHover, d.axis)) setTapeNotice(null);
  // A false from addDimension is a refusal the store decided itself (exploded, mid-gesture): the tool is unavailable there, no notice.
  return true;
}

/** The ONE reader of `tapeSide` (angle dimensions spec §4): where the marked side's point is now, while the Tape's anchor IS the corner it was
 *  marked against (`===`) and its part is still there; else null. */
export function shownTapeSide(s: Pick<StoreState, 'tapeSide' | 'tapeAnchor' | 'doc'>): [number, number, number] | null {
  return s.tapeSide && s.tapeAnchor === s.tapeSide.corner ? resolveAnchor(worldParts(s.doc), s.tapeSide.at) : null;
}

/** A's refusals (angle dimensions spec §4). Draft words (copy review fu 1217). */
const TAPE_ANGLE_TYPED = 'Clear the typed distance to mark an angle.';
const TAPE_ANGLE_LOCKED = 'Unlock the axis to mark an angle.';
const TAPE_ANGLE_CORNER = 'That point is the corner of the angle; pick one away from it.';
const TAPE_ANGLE_FLAT = 'Those points are in one line, so there is no angle.';

/**
 * The A key (angle dimensions spec §4): the Tape's anchor is the angle's CORNER. The first point marks one side, the next keeps the angle, and
 * the marked point again unmarks it. The ONE action behind both A handlers, as `keepTapeDimension` is behind D's; false when A does not apply.
 */
export function keepTapeAngle(): boolean {
  const s = useStore.getState();
  const { tool, tapeAnchor: corner, tapeHover: hover } = s;
  if (tool !== 'tape' || !corner || !hover) return false;
  if (s.tapeTyped.trim() !== '') { s.setTapeNotice(TAPE_ANGLE_TYPED); return true; }
  if (s.tapeAxis) { s.setTapeNotice(TAPE_ANGLE_LOCKED); return true; }
  const apart = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!) > DIM_EPS;
  const side = shownTapeSide(s);
  if (!apart(corner.at, hover.at)) s.setTapeNotice(TAPE_ANGLE_CORNER);
  else if (!side) { s.setTapeSide(hover); s.setTapeNotice(null); }
  else if (!apart(side, hover.at)) { s.setTapeSide(null); s.setTapeNotice(null); }
  else if (angleOf([], { apex: { at: corner.at }, a: { at: side }, b: { at: hover.at } }) === 'flat') s.setTapeNotice(TAPE_ANGLE_FLAT);
  else if (s.keepAngle(hover)) s.setTapeNotice(null);
  return true;
}

/** A row's tilt is within the loader's ONE bound (`withinTiltBound`); a square row always is. */
const tiltWithin = (r: Pick<HoleRow, 'tiltAlong' | 'tiltAcross'>): boolean => withinTiltBound(r.tiltAlong ?? 0, r.tiltAcross ?? 0);
/** The stored form of a row's tilt (Global Constraints): a slope is stored only when non-zero, so a zero (or −0) key goes. */
function storedTilt(r: HoleRow): HoleRow {
  // An explicit `undefined` key is a key too (`in` reads it): a row with no tilt has no tilt KEYS (Task 9 review).
  const keeps = (k: 'tiltAlong' | 'tiltAcross') => !(k in r) || (r[k] !== undefined && r[k] !== 0);
  if (keeps('tiltAlong') && keeps('tiltAcross')) return r;
  const { tiltAlong, tiltAcross, ...rest } = r;
  return { ...rest, ...(tiltAlong ? { tiltAlong } : {}), ...(tiltAcross ? { tiltAcross } : {}) };
}

/** The stored form of a row's head (counterbores spec §3.1): the head keys (and the three exit keys) are present together or not at all, so an
 *  explicit `undefined` key is removed (`storedTilt`'s twin). */
function storedHead(r: HoleRow): HoleRow {
  const keys = ['head', 'headDiameter', 'headDepth', 'headAngle', 'plug', 'plugMaterial', 'exitHead', 'exitHeadDiameter', 'exitHeadDepth', 'exitPlug', 'open', 'taper'] as const;
  if (!keys.some((k) => k in r && r[k] === undefined) && r.taper !== 0) return r;
  if (r.taper === 0) { const { taper: _t, ...rest } = r; return storedHead(rest as HoleRow); }
  const out = { ...r };
  for (const k of keys) if (k in out && out[k] === undefined) delete out[k];
  return out;
}
/** addHoleRows' and updateHoleRow's head refusals (counterbores spec §3.2), verbatim; the loader drops the same rows. */
export const HEAD_NOT_WIDER = 'The counterbore or countersink must be wider than the hole.';
export const HEAD_TOO_DEEP = 'The counterbore or countersink must be shallower than the hole.';
export const HEAD_ON_TILT = "A tilted hole can't take a counterbore or countersink yet.";
export const TILT_ON_HEAD = 'Remove the counterbore or countersink before tilting the hole.';
export const HEAD_MALFORMED = "That counterbore or countersink isn't valid.";
/** addHoleRows' and updateHoleRow's plug refusal (plugs spec §2, fu 573), verbatim; the loader drops a stray `plug`. */
const PLUG_NOT_COUNTERBORE = 'Only a counterbore takes a plug.';
/** Open holes spec §7 (fu 331), verbatim: `open` on a row with a tilt, a head or a point (the loader drops such a key). The panel
 *  gives the same words for the two part-dependent cases (a cam-paired row, a bore entering through an end cut). */
export const HOLE_OPEN_NOT_PLAIN = 'Only a straight hole into a flat face, with no head or point, can be open at the edge.';
/** Tapered sockets spec §8 (fu 449), verbatim (approved): a taper on a headed, pointed or open row (the panel gives the same words for
 *  a cam pair's row), and a taper out of bound (holes and tenons alike). */
export const TAPER_NOT_PLAIN = 'Only a plain hole can be tapered: no head, point or open edge, and not half of a cam pair.';
export const TAPER_BOUND = 'A taper must be between 0° and 20°.';
/** A row's taper refusal, or null: absent or 0 (stored as no key) is straight; anything else must be `validTaper` on a `taperPlain` row. */
const taperRefusal = (r: Omit<HoleRow, 'id'>): string | null => (r.taper === undefined || r.taper === 0 ? null
  : !validTaper(r.taper) ? TAPER_BOUND : !taperPlain(r) ? TAPER_NOT_PLAIN : null);
/** Bit angle spec §5 (fu 1082), verbatim (approved 2026-12-17): a `pointAngle` that is not 135 or 90, or one beside a point that is
 *  not a twist point (the loader drops a stray one). */
const POINT_ANGLE_NOT_TWIST = 'Only a twist-bit point takes a point angle.';
/**
 * A row's point angle as the store writes it (bit angle spec §5): `next` unchanged when it has none (an undefined key removed)
 * or a legal one beside `point: true`; with the angle CLEARED when the stored row `cur` had that angle and the edit makes the
 * point flat or brad (the angle goes with the twist point, as a plug with its counterbore); else the refusal.
 */
function pointAngled<R extends Omit<HoleRow, 'id'>>(next: R, cur: HoleRow | undefined): R | string {
  const { pointAngle, ...rest } = next;
  if (pointAngle === undefined) return rest as R;
  if (validPointAngle(pointAngle) && next.point === true) return next;
  if (cur?.pointAngle !== undefined && pointAngle === cur.pointAngle && next.point !== true) return rest as R;
  return POINT_ANGLE_NOT_TWIST;
}
/** Whether a row's `open` key would be refused: anything but `true`, or `true` on a row that is not `openPlain`. */
const openRefused = (r: Omit<HoleRow, 'id'>): boolean => r.open !== undefined && (r.open !== true || !openPlain(r));
/** The plug wood refusal (plug wood spec §3, fu 1084), verbatim (approved). */
const PLUG_WOOD_NOT_SOLID = 'A plug is cut from solid wood.';
/** The far plug refusal (exit plug spec §4, fu 1087), verbatim (approved). */
const EXIT_PLUG_NOT_COUNTERBORE = 'Only a far-side counterbore takes a far plug.';
/**
 * A row's plug as the store writes it (plugs spec §2): `next` unchanged when its plug is legal (absent, or `true` on a
 * counterbore); with the plug CLEARED when the stored row `cur` was a plugged counterbore and the edit changes or removes
 * the head (the user's ruling: the plug goes with the counterbore); else the refusal.
 */
function plugged<R extends Omit<HoleRow, 'id'>>(next: R, cur: HoleRow | undefined, catalogIds: readonly string[]): R | string {
  let out: R;
  if (next.plug === undefined || (next.plug === true && next.head === 'counterbore')) out = next;
  else if (next.plug === true && cur?.plug === true && cur.head === 'counterbore' && next.head !== 'counterbore') {
    const { plug: _p, ...rest } = next;
    out = rest as R;
  } else return PLUG_NOT_COUNTERBORE;
  // Exit plug spec §4 (fu 1087): the far plug likewise, on the far-side counterbore only; cleared when the edit removes a
  // plugged far counterbore (the plug goes with its counterbore).
  if (out.exitPlug !== undefined && !(out.exitPlug === true && out.exitHead === 'counterbore')) {
    if (out.exitPlug !== true || cur?.exitPlug !== true || cur.exitHead !== 'counterbore') return EXIT_PLUG_NOT_COUNTERBORE;
    const { exitPlug: _x, ...rest } = out;
    out = rest as R;
  }
  // Plug wood spec §3 (fu 1084): the wood goes with the plug (unticked, or cleared with its counterbore), so a re-plug starts
  // at `Same as the part`; a NEW or changed pick that is not a solid material of the catalog is refused. Fu 1087: the row's one
  // wood is every plug's, kept while EITHER plug remains.
  if (out.plugMaterial === undefined) return out;
  if (out.plug !== true && out.exitPlug !== true) {
    const { plugMaterial: _w, ...rest } = out;
    return rest as R;
  }
  if (out.plugMaterial !== cur?.plugMaterial && (!catalogIds.includes(out.plugMaterial) || materialKind(out.plugMaterial) !== 'solid')) return PLUG_WOOD_NOT_SOLID;
  return out;
}
/** Fu 1108 (final review): a socket row's peg wood goes with its pin group (as a plug's wood with its plug, `plugged`): a row
 *  that is not pinned keeps no `pegMaterial`, so no wood is kept that nothing uses (inv 49) and no cut-list row splits on it. */
function pegWithPin(r: HoleRow): HoleRow {
  // A pin's stop (fu 1106) goes with its pin too: the loader drops a ROW whose `pinDepth` has no pin (final review, Critical 1).
  if ((r.pegMaterial === undefined && r.pinDepth === undefined) || hasSocketPin(r)) return r;
  const { pegMaterial: _w, pinDepth: _p, ...rest } = r;
  return rest as HoleRow;
}
/** Far-side counterbore refusals (fu 572, spec §3, §4), verbatim; the loader drops the same rows. */
const EXIT_NOT_THROUGH = 'Only a through hole can be counterbored on the far side.';
const EXIT_NEEDS_HEAD = 'Add a counterbore or countersink at the mouth first, or drill from the other face.';
const EXIT_NOT_WIDER = 'The far counterbore must be wider than the hole.';
const EXIT_BLOCKS_BLIND = 'Remove the far-side counterbore before making the hole blind.';
const EXIT_BLOCKS_HEADLESS = 'Remove the far-side counterbore before removing the head.';
/** The sentence for a row's head problem (`headProblem`, the loader's own decider), or null. `cur`: the STORED row (absent for
 *  a new one). A stored head means a tilt is what was added (TILT_ON_HEAD) rather than the head (HEAD_ON_TILT); a stored exit
 *  means the edit would take away what the exit needs (EXIT_BLOCKS_*) rather than add an exit that cannot stand (EXIT_NOT_THROUGH,
 *  EXIT_NEEDS_HEAD). */
export function headRefusal(r: Omit<HoleRow, 'id'>, cur?: HoleRow): string | null {
  switch (headProblem(r)) {
    case null: return null;
    case 'malformed': return HEAD_MALFORMED;
    case 'not-wider': return HEAD_NOT_WIDER;
    case 'too-deep': return HEAD_TOO_DEEP;
    case 'tilted': return cur?.head !== undefined ? TILT_ON_HEAD : HEAD_ON_TILT;
    case 'exit-not-wider': return EXIT_NOT_WIDER;
    case 'exit-blind': return cur?.exitHead !== undefined && cur.depth === 'through' ? EXIT_BLOCKS_BLIND : EXIT_NOT_THROUGH;
    case 'exit-headless': return cur?.exitHead !== undefined && cur.head !== undefined ? EXIT_BLOCKS_HEADLESS : EXIT_NEEDS_HEAD;
  }
}

/** A tenon size the loader keeps (`validateTenons`: finite and > 0); anything else would vanish on reload. */
const tenonSize = (v: number): boolean => Number.isFinite(v) && v > 0;

/** `setLean`'s world argument: signed degrees, and/or a direction (±1) that keeps the part's own magnitude, and/or the
 *  Set (square-set legs spec §3.2): `square` true is square to the sides, false turned to the lean; absent keeps a
 *  leaning part's own setting, and a part that does not lean yet becomes square-set. */
export interface LeanWorld { rake?: number; splay?: number; rakeSign?: 1 | -1; splaySign?: 1 | -1; square?: boolean }

/** setLean's refusals (splayed legs spec §3.2, §4; angled holes §7), verbatim. */
export const LEAN_NOT_UPRIGHT = 'Only an upright part can lean.';
export const LEAN_PAST_BOUND = "The lean can't pass 45° in all — reduce the rake or splay.";
/** Angled holes §7: a lean edit whose seam-free face differs from the stored one turns the part's features a quarter
 *  turn about its length; on a holed part that would turn its sockets the wrong way. */
export const LEAN_TURNS_HOLES = 'This lean would turn the part a quarter turn about its length, and its holes with it — keep both angles above 0, or remove the holes first.';
/** Square-set legs spec §3.2: a Set change turns the part about its length by the seam-free twist τ (`leanTwist`),
 *  carrying its holes; refused on a holed part when τ ≠ 0 (a rake-only or splay-only lean has τ = 0: the same map). */
export const LEAN_SET_TURNS_HOLES = 'Changing how this leg is set would turn it about its length and move its holes — remove the holes first.';
/** addHoleRows' and updateHoleRow's refusal (angled holes §3.1): `withinTiltBound`, the loader's own bound. */
export const HOLE_TILT_PAST_BOUND = "The bore can't tilt past 45° in all — reduce an angle.";

/**
 * Which viewport tool has the pointer. View state, not document state — it is
 * never saved and never undone, exactly like `selectedIds`.
 */
export type ToolMode = 'select' | 'move' | 'tape';

/** One undo step: a document and BOTH hidden sets as they were (inv 43; the guide set, selectable-guides spec §3.4). A
 *  hide or show pushes an entry holding the SAME document object, so no copy is made and autosave does not fire. */
export interface HistoryEntry { doc: SloydDocument; hiddenIds: string[]; hiddenGuideIds: string[] }

interface StoreState {
  doc: SloydDocument;
  /**
   * The selected parts, in the order they were selected, each at most once.
   * View state, not document state — never saved, never undone — exactly as
   * the single `selectedId` it replaced. There is no "primary" part: nothing
   * in scope needs one, and keeping one beside this list would be two
   * deciders for one fact (multi-select spec §2). Written ONLY through
   * `selectionPatch` below.
   */
  selectedIds: string[];
  /**
   * The selected guides (selectable-guides spec §3.1, fu 591), insertion order, no duplicates. View state like
   * `selectedIds` — never saved, never undone — and kept APART from it because ids are unique only per kind (inv 33) and
   * everything that reads `selectedIds` reads parts. A selection is parts OR guides, never both (spec §3.2). Written ONLY
   * through `guideSelectionPatch`, beside `selectionPatch`: the pair is inv 42's ONE writer.
   */
  selectedGuideIds: string[];
  past: HistoryEntry[];
  future: HistoryEntry[];
  /**
   * One-shot signal: the Length field should take focus the next time the
   * Properties panel mounts for the selected board. Set by addBoard() only —
   * selecting a board by clicking it in the list or the viewport must never
   * steal focus into a field. Consumed (and cleared) by the panel that acts
   * on it so it never fires twice.
   */
  pendingLengthFocus: boolean;
  consumeLengthFocus: () => boolean;

  /**
   * The active viewport tool, and the snap point the Move tool is carrying.
   *
   * Both live here rather than being prop-drilled from App the way
   * `shortcutsSuspended` is. That flag's reasoning — putting one flag into
   * shared state "to save one prop" buys nothing — does not reach these:
   * `tool` has consumers in Toolbar, Viewport, MoveTool and (via one prop)
   * BoardMesh, at three different depths. They are still view state, so they
   * are deliberately outside the document and outside the undo stack.
   *
   * `grabbed` is a BoardSnapPoint, not a SnapPoint, and that is load-bearing
   * rather than tidy: the guide-points round widened SnapOwner, and eight
   * reads in this file assume `owner.id` names a board. Seven of them are
   * correct only because MoveTool never offers a guide as a grab source — an
   * invariant enforced two modules away. The narrower type moves that
   * enforcement here, where tsc can hold it. `tapeAnchor` below is
   * deliberately the WIDE type; the difference is what says which of the two
   * can hold a guide.
   */
  tool: ToolMode;
  grabbed: BoardSnapPoint | null;
  setTool: (tool: ToolMode) => void;
  grabSnapPoint: (point: BoardSnapPoint) => void;
  cancelGrab: () => void;
  /** The Move tool's commit; a refusal (fu 1126, `movesRefusal`) is returned, the grab dropped and `moveNotice` raised. */
  commitSnapMove: (target: SnapPoint) => string | null;
  /**
   * fu 1126 (linked-moves spec D3): the Move tool's last refused commit, with the document and selection it was raised against.
   * Read ONLY through `shownMoveNotice`, which hides it once either changes; cleared for good by a new grab, a tool switch, and
   * an undo or redo (`restore`), so a cancelled grab, a tool switched back or a redo to the same document never brings it back.
   */
  moveNotice: { text: string; doc: SloydDocument; selectedIds: readonly string[] } | null;

  /**
   * The point the Tape tool is measuring from.
   *
   * A SECOND INSTANCE OF INVARIANT 24, not a copy of `grabbed`. Like a grab it
   * holds a world position captured at click time — the readout's distance and
   * the direction a typed offset runs along both derive from `tapeAnchor.at` —
   * so if the world moves under it, the readout measures from a position that
   * no longer describes anything and a guide placed from it lands somewhere
   * the user never pointed at.
   *
   * It lives here rather than in TapeTool for exactly that reason: it cannot
   * get its clearing anywhere else. A useState inside the component would have
   * to subscribe to every action enumerated below and re-derive when to drop
   * itself, which is the bookkeeping invariant 24 exists to avoid.
   *
   * It needs two actions `grabbed` does not: removeGuides (with removeGuide, which delegates to it) and clearGuides. A
   * grab is never guide-owned (MoveTool's filter); an anchor can be.
   */
  tapeAnchor: SnapPoint | null;
  setTapeAnchor: (point: SnapPoint) => void;
  clearTapeAnchor: () => void;

  /**
   * The candidate currently under the cursor in Tape mode.
   *
   * In the store ONLY because the readout is a DOM overlay outside the Canvas
   * and needs it — this is not view state with the standing to sit beside
   * `tool`.
   *
   * INVARIANT 24'S THIRD INSTANCE, and it earns that the hard way. A hover is
   * normally too transient to hold a stale position: the next pointermove
   * re-picks it. But while anchored it is LATCHED (TapeTool's onPointerLeave),
   * because the only route to typing a distance is off the canvas and into the
   * readout — so it can sit unreplaced across an arbitrary number of edits,
   * and it is a world position captured at hover time exactly like the other
   * two. A typed offset runs along anchor -> hover, so a stale hover puts the
   * guide somewhere the user never pointed at, and the readout prints a
   * distance to a point that no longer exists.
   *
   * The reachable path is the one invariant 24 already records for `grabbed`:
   * anchor on board A, hover a point on board B, leave the canvas, edit board
   * B's Length in Properties (nothing disables the panel while the tape is
   * anchored). `tapeAnchor` correctly survives — its own board did not move —
   * so the anchor being non-null says nothing about the target being current.
   *
   * Cleared POINT-PRECISELY wherever the latch could still be alive, never on
   * an edit merely having happened. A blanket `tapeHover: null` beside every
   * `tapeAnchor: null` would destroy the latch, which is the whole reason this
   * field is in the store at all. So:
   *
   *  - `updateBoard` routes through dropHeldIfGone's snapPointsFor survival
   *    test, NOT through the board-id test its own `grabbed` clause uses.
   *    That test is too loose here: `updateBoard` is also the only rename
   *    path, and a rename moves no point, so a board-precise clause would
   *    drop the latch while TapeTool went on drawing the marker.
   *  - `addCut`/`updateCut`/`removeCut` reach the same survival test.
   *  - `deleteBoard` and `removeGuides` (`removeGuide` delegates to it) are owner-conditional, which is exactly
   *    point-precise there: neither owner offers any point afterward. A guide-owned point may be a
   *    crossing (`owner.cross`), so removal tests both ids through `ownedByGuide`.
   *  - `setTool`, `clearGuides` and `replaceDocument` clear it blanket.
   *    `undo` and `redo` do too, through `restore`, but only when the restored
   *    document is a different object (invariant 43). Each is defensible only
   *    because it nulls the ANCHOR in the same statement. No anchor, no latch:
   *    TapeReadout renders nothing without one and every commit path returns
   *    on it, so there is nothing left to preserve. That is a property of those
   *    statements, not a licence to add another.
   *  - `setExplode` leaving 0 reaches the blanket clear THROUGH `setTool('select')` — the drawn
   *    world no longer matches world positions (plans-sheet spec §4.1). It is not a new writer.
   *  - A face hit (`owner.board`, construction-lines-2 §3.2) depends on its line AND its part: removal drops it through
   *    `ownedByGuide`, and every part judgement above judges it as `heldBoard` names, surviving while that line's
   *    `lineFaceHits` on the post-edit part still include it.
   *  - A stepped anchor (`base`, §4.2) survives exactly as long as its base would: every judgement above reads `heldRoot`.
   */
  tapeHover: SnapPoint | null;
  setTapeHover: (point: SnapPoint | null) => void;

  /**
   * The text currently in the tape's distance box.
   *
   * NOT A FOURTH INSTANCE OF INVARIANT 24, and the distinction is the whole
   * reason this comment is longer than the field. The three fields above hold
   * captured WORLD POSITIONS, which is what makes them go stale when the boards
   * move under them and what earns them their point-precise clearing rules.
   * This is a STRING the user typed. `"3 1/2"` means the same thing after an
   * undo, after a board is resized, after a cut is deleted — there is nothing
   * about it that any document edit can invalidate, so it must NOT be given
   * clearing rules by analogy with its neighbours. Adding `tapeTyped: ''` to
   * `updateBoard`, `undo` or `dropHeldIfGone` would silently wipe a
   * half-entered number every time an unrelated edit landed, which reads as the
   * box "randomly clearing itself" and has no defect behind it to justify it.
   * Pinned by two tests: it is cleared by `setTool`, and it SURVIVES an edit
   * that clears the anchor it was typed for.
   *
   * It is in the store for the same reason `tapeHover` is — the readout is a
   * DOM overlay outside the Canvas, and now two things on the other side of
   * that boundary need the text: App's keydown effect writes the first typed
   * character into it (the type-anywhere capture, so the user never has to
   * travel to the corner and click the box), and TapeTool parses it to derive
   * the live preview marker. Neither can reach a useState inside TapeReadout.
   *
   * `setTool` clears it, and that clear is about the ENTRY being over rather
   * than about staleness: changing tools drops the anchor, so there is no
   * measurement left for the number to be a distance along. TapeReadout's own
   * anchor effect covers the other end of the same idea — a fresh anchor starts
   * a fresh measurement, so it starts a fresh number too.
   */
  tapeTyped: string;
  setTapeTyped: (text: string) => void;

  /**
   * The world axis the typed distance runs along, or null for the ray path.
   *
   * NOT A FOURTH INSTANCE OF INVARIANT 24, for `tapeTyped`'s reason rather than
   * its own: the three fields above hold captured WORLD POSITIONS, which is what
   * makes them go stale when the boards move under them. This holds an enum.
   * `'x'` means the same thing after an undo, a resize or a deleted cut, so it
   * must NOT be given clearing rules by analogy with its neighbours — doing so
   * would silently unlock an axis mid-measurement on every unrelated edit.
   *
   * Its one rule is STRUCTURAL instead: an axis with no anchor names no ray — no
   * origin for the offset to run from, and TapeReadout renders nothing without
   * an anchor — so the axis lives exactly as long as `tapeAnchor`. Stated as a
   * rule over that set rather than as a list of writers, because a list here is
   * a count that goes stale (a comment in CLAUDE.md did exactly that once).
   * Concretely, in both directions:
   *
   *  - every site that nulls `tapeAnchor` nulls this too, at the SAME
   *    conditionality: blanket where the anchor's clear is blanket,
   *    owner-conditional in `deleteBoard`/`removeGuides`, point-precise inside
   *    `dropHeldIfGone`. So an edit the anchor SURVIVES leaves the lock alone.
   *  - `setTapeAnchor` PRESERVES it, which is the half a "clear it everywhere"
   *    implementation breaks while passing every other test. It is what lets a
   *    lock be RETARGETED before it is spent: click a corner, press the axis,
   *    click a different corner, type, Enter — the second click moves the
   *    anchor and places nothing (design §5.2's first bullet).
   *
   *    What it does NOT buy — and design §5.2's illustration and this comment's
   *    first version both claimed it did — is a lock that outlives a COMMIT.
   *    `commit()` ends with `clearTapeAnchor()`, which is the rule above doing
   *    exactly what it says, so `click, type, Enter, click, type, Enter` places
   *    ONE guide along the axis and then refuses the second (verified in a
   *    browser: the second Enter reports `degenerate`). Walking a row of corners
   *    costs one axis press per guide today. Whether it should is follow-up 147
   *    and is a §3.1 amendment rather than a defect.
   *
   * See design §3. `setTapeAxis(axis)` toggles (setting the axis already locked
   * clears it) and is a no-op with no anchor; `setTapeAxis(null)` always clears,
   * which is what Escape's ladder uses.
   */
  tapeAxis: TapeAxis | null;
  setTapeAxis: (axis: TapeAxis | null) => void;

  /**
   * One line of the Tape readout saying why D kept nothing (placed-dimensions spec §3). VIEW state, not a held point, so
   * inv 24 is NOT engaged and no held-point writer mentions it. It is SELF-INVALIDATING: `setTapeNotice` captures the
   * current `tapeAnchor`, `tapeHover` and `tapeAxis` objects and the `tapeTyped` text, and `shownTapeNotice` is the ONE reader,
   * returning the text only while all four are unchanged (ruling 16: typing or clearing the box re-answers D, so the notice
   * goes; no clear in `setTapeTyped`). `===`, stricter than `sameSnapPoint`: a hover re-set to an equal
   * object hides the notice, which is acceptable (a fresh pointer move is a fresh pair). Read it only through that function.
   */
  tapeNotice: { text: string; anchor: SnapPoint | null; hover: SnapPoint | null; axis: TapeAxis | null; typed: string } | null;
  setTapeNotice: (text: string | null) => void;

  /**
   * An angle's first side, marked with A (angle dimensions spec §4). VIEW state, not a held point (inv 24 NOT engaged, no held-point writer
   * mentions it): it keeps an ANCHOR, not a world position, and the `tapeAnchor` object it was marked against. Read ONLY through
   * `shownTapeSide`, which drops it once the anchor is any other object or the point's part is gone; `setTapeAnchor`, a new start, is the one
   * site that clears it.
   */
  tapeSide: { corner: SnapPoint; at: DimAnchor } | null;
  /** Mark `point` as the side, or unmark with null; nothing for a point on a part that is not there. */
  setTapeSide: (point: SnapPoint | null) => void;
  /** Keep the angle at the anchor between the marked side and `point`; false when there is none to keep. The mark goes, the anchor stays. */
  keepAngle: (point: SnapPoint) => boolean;
  /** The last edit refused for crossing a size limit (code review R7, `caps.ts`), in the person's words; cleared by the next
   *  edit that applies, by a new document, or by `dismissCapRefused`. App shows it as a banner. */
  capRefused: string | null;
  dismissCapRefused: () => void;
  /** The placed dimension under the pointer (spec §7): view state, never in the document, undo or autosave. */
  hoveredDimension: string | null;
  setHoveredDimension: (id: string | null) => void;
  /** The placed dimension selected (fu 618), or null: view state, one at a time, never beside a part or guide selection. Every
   *  writer keeps it only while it is drawn (`keptDimension`). */
  selectedDimension: string | null;
  /** Selects one (a second time lets it go, null clears); a dimension that is not drawn, or an exploded view, selects nothing. */
  selectDimension: (id: string | null) => void;

  addBoard: () => void;
  /**
   * Returns a refusal sentence (`postureRefusal`: a posture change on a leaning part, or across a mirror), else
   * undefined — not null, so a `DimensionField`'s `onCommit` (void | string) can return it straight through.
   */
  updateBoard: (id: string, patch: Partial<Board>) => string | undefined;
  /**
   * One patch to every named part, as ONE undo entry. Each part goes through
   * the same per-board rules a single edit does — its own min corner, its own
   * reorient pivot, its own sheet-good grain reset — so a group edit is N
   * single edits sharing one snapshot. Unknown ids are ignored.
   */
  /** `adopt`: custom materials copied into the document in the SAME edit (a library pick, spec §4.2). */
  updateBoards: (ids: string[], patch: Partial<Board>, adopt?: CustomMaterial[], bandTypes?: BandType[], hardwareTypes?: HardwareType[]) => string | undefined;
  /**
   * The Materials & prices dialog's project write (spec §4.1): its edited copies, and with `assign` the
   * selection's new material — ONE edit, one undo entry. Unused copies are pruned by edit(). Refused while exploded.
   */
  applyMaterials: (upserts: CustomMaterial[], assign?: { ids: string[]; material: string }, bandTypes?: BandType[], hardwareTypes?: HardwareType[]) => void;
  /**
   * The group gizmo's path (multi-select spec §4.1). `minCorner` is the
   * ABSOLUTE place the group's min corner should go — not a delta, because
   * TransformControls fires onObjectChange every frame and a delta would
   * accumulate. It is rounded to SNAP_INCHES ONCE, and the one resulting delta
   * is added to every part, so parts keep their exact relative layout even
   * off the grid (invariant 25: round what a free drag produced, never an
   * exact position). Position only — a group move translates, never turns
   * (invariant 2). A zero delta writes nothing (invariant 4).
   */
  /** `moved` names the axes the drag moved (review D5): an unmoved axis is left exactly as it is, never rounded. */
  /** fu 1126: outside a gesture, a linked leg's move refused by `movesRefusal` is returned (the gizmo calls it mid-gesture: never refused). */
  moveGroupTo: (ids: string[], minCorner: [number, number, number], moved?: readonly [boolean, boolean, boolean]) => string | null;
  deleteBoard: (id: string) => void;
  /** Delete every named part, as ONE undo entry. Unknown ids are ignored. */
  deleteBoards: (ids: string[]) => void;
  /**
   * The hidden parts, insertion order, no duplicates (hide/unhide spec §2). View
   * state: never in the document, never saved, but in the undo history. Written
   * by the four user actions below ONLY through `applyHidden`; `restore`,
   * `replaceDocument` and `deleteBoards` merely reconcile it (invariant 43). A hidden part is
   * never selected: selectionPatch filters it out.
   */
  hiddenIds: string[];
  /**
   * The hidden guides (selectable-guides spec §3.4), insertion order, no duplicates. View state beside `hiddenIds`, kept
   * apart for the reasons at `selectedGuideIds`, and under the SAME rules (invariant 43): written by the three guide
   * actions below and `showAll` ONLY through `applyHidden`, in the undo history, never in the document or a saved view
   * (views are board-only); `restore`, `edit()` (removeGuides, clearGuides) and `replaceDocument` merely reconcile it.
   * A hidden guide is never selected (`guideSelectionPatch` filters it out), and is neither drawn nor snapped to
   * (`visibleGuides`, the ONE filter).
   */
  hiddenGuideIds: string[];
  hideSelected: () => void;
  hideUnselected: () => void;
  /** Shows every part AND every guide, as one entry (selectable-guides spec §3.3). */
  showAll: () => void;
  setHidden: (id: string, hidden: boolean) => void;
  /** Hides the selected guides; they leave the selection, as hidden parts do. */
  hideSelectedGuides: () => void;
  /** Hides every guide not selected, parts untouched. With no guide selected it would hide them all, so it does nothing. */
  hideOtherGuides: () => void;
  /** The Guides list's eye: hides or shows one guide. */
  setGuideHidden: (id: string, hidden: boolean) => void;
  /**
   * How far the viewport's exploded view is spread, 0..1 (plans-sheet spec §4). View state: not in
   * the document, not in undo, not saved; `replaceDocument` resets it. While it is above 0 the model
   * is READ-ONLY: `edit()`, `undo` and `redo` are the gate; any action with side effects outside
   * `edit()` also refuses at entry (`readOnly()`); `setTool` refuses all but Select; `renameItem`
   * returns the stored name. UI disabling is a courtesy on top.
   * `setExplode` is its ONE writer: refused inside a gesture, refuses a non-finite value, clamps.
   * Leaving 0 goes through `setTool('select')`, the existing blanket clear — no new clearing writer.
   */
  explode: number;
  setExplode: (amount: number) => void;
  /** How the exploded view moves the parts apart (fu 257, explode along joints spec E1): `'centre'` (the default) or
   *  `'joints'`. View state like `explode`: not in the document, undo, autosave or a saved view; a new document keeps it (a
   *  preference, not a property of the piece). `setExplodeMode` is its ONE writer. */
  explodeMode: ExplodeMode;
  setExplodeMode: (mode: ExplodeMode) => void;
  /** The browser's remembered joint-hardware prices (fu 1032): view state like `explode`, not in the document, undo, autosave or
   *  `restore`'s clear list. `edit()` reads it to fill a new marked, unpriced type (`withRememberedHardware`). */
  rememberedHardware: HardwareType[];
  setRememberedHardware: (list: HardwareType[]) => void;
  /**
   * The viewport's section cut (section-cut spec §2.1; invariant 51): ONE axis plane, or null. View state, like
   * `hiddenIds` and `explode`: never in the document, never autosaved, no undo entry. `setSection` is its ONE writer
   * and refuses a non-finite position; nothing clamps `at` (an edit that leaves it outside the parts keeps it).
   * Reset only where `explode` is (the initial state and `replaceDocument`); undo, redo, `setTool` and Escape leave it.
   * A held point that is a CAP point only (fu 349: not in its part's `snapPointsFor`) is re-judged against the new section's
   * cap and dropped when gone (inv 24's "the feature underneath went", point-precise); every other held point is never judged
   * here, so `goToView` clears no lattice or feature anchor (inv 43).
   */
  section: Section | null;
  setSection: (next: Section | null) => void;
  /**
   * X-ray (x-ray spec §2): the selection draws solid and every other part faded (`viewport/xray.ts` `fadedFor`). View state,
   * like `section`: never in the document, never autosaved, no undo entry. `setXray` is its ONE writer and refuses nothing —
   * it moves and edits nothing, so it works exploded and mid-gesture. Reset only where `explode` is (the initial state and
   * `replaceDocument`).
   */
  xray: boolean;
  setXray: (on: boolean) => void;
  /**
   * The stretch line's guide plane (parametric-resize spec §8): `at` is a WORLD coordinate on `axis`. View state like `section`:
   * never in the document, undo or autosave. `setStretchGuide` is its ONE writer. Cleared by a successful stretch, by
   * `selectionPatch` when the selection actually changes (an undo/redo that keeps it leaves the guide), by `setExplode` above 0,
   * and by `replaceDocument`.
   */
  stretchGuide: { axis: 0 | 1 | 2; at: number } | null;
  setStretchGuide: (g: { axis: 0 | 1 | 2; at: number } | null) => void;
  duplicateBoard: (id: string) => void;
  /**
   * Copy every named part in place, as ONE undo entry, and select the copies.
   * Each copy's name goes through `uniqueName` against the document AS IT
   * GROWS, so copies cannot collide with each other (invariant 8).
   */
  duplicateBoards: (ids: string[]) => void;
  /**
   * N - 1 copies of the selection, each shifted k * step * sign along `axis`
   * from the ORIGINAL. ONE undo entry; selects the originals then the copies.
   * Refuses (writes nothing) a count outside 2..MAX_ROW, a non-positive or
   * non-finite step, a sign other than +1/-1, or no known ids.
   */
  copyInRow: (ids: string[], count: number, axis: 0 | 1 | 2, sign: 1 | -1, step: number) => void;
  /**
   * Align the selection along a world axis to the item selected FIRST, which never moves (align spec §3, §5): exact, one
   * undo entry, held points re-judged. Returns null (applied, a no-op, or refused at entry: exploded, gesturing, under 2), or the
   * sentence of a linked leg's move refused (fu 1126, `movesRefusal`).
   */
  /** Align (align spec §3); `to` (fu 534) a fixed target every item moves to: the floor, a typed value or a VISIBLE guide. */
  alignItems: (axis: 0 | 1 | 2, edge: 'min' | 'centre' | 'max', to?: AlignTarget) => string | null;
  /** Equal gaps along a world axis, the two outermost items fixed (align spec §4, §5): its refusal sentence, else null. */
  distributeItems: (axis: 0 | 1 | 2) => string | null;
  /** Equal centres along `axis` (fu 535): three or more items; the refusal's sentence, or null. One undo entry. */
  pitchItems: (axis: 0 | 1 | 2) => string | null;
  /** A typed gap or pitch along `axis` (fu 536): two or more items, the lowest stays; the refusal's sentence, or null. One undo entry. */
  spaceItems: (axis: 0 | 1 | 2, mode: 'gap' | 'pitch', value: number) => string | null;
  /**
   * Stretch the selection to `size` on a world axis at the world line `line` (parametric-resize spec §7): its refusal
   * sentence, else null (applied, a no-op, or refused at entry: exploded, gesturing, nothing selected). One undo entry.
   */
  stretchItems: (axis: 0 | 1 | 2, size: number, line: number) => string | null;
  /** Select one part; `null` is the user's "select nothing" (the viewport's miss) and clears BOTH kinds (spec §3.3). */
  selectBoard: (id: string | null) => void;
  /** Without toggle the guide selection becomes `[id]`; with it, `id` is added or removed. Clears any part selection. */
  selectGuide: (id: string, toggle: boolean) => void;
  /** Replace the guide selection; `[]` clears the guide selection only (Escape, spec §5). */
  selectGuides: (ids: string[]) => void;
  toggleSelected: (id: string) => void;
  selectAll: () => void;
  /**
   * The instance path being edited inside, or null at the top level
   * (assemblies spec §3.1). View state: not saved and NOT undoable. Selection
   * is limited to its direct children (selectionPatch). restore and
   * replaceDocument reconcile it.
   */
  openPath: string | null;
  openAssembly: (path: string) => void;
  closeAssembly: () => void;
  selectItem: (path: string, toggle: boolean) => void;
  clickPart: (occ: string, toggle: boolean) => void;
  openPart: (occ: string) => void;
  /** Group the selection into a new assembly at the open level (spec §4.1). One undo entry. */
  groupSelected: () => void;
  /** Move each selected assembly's children up a level (spec §4.1). One undo entry. */
  ungroupSelected: () => void;
  /** Turn an assembly about its box centre (spec §4.2). */
  turnAssembly: (path: string, rotation: Rotation) => void;
  /** Flip an assembly's mirror in place, keeping its world box (mirrored-instances spec §5). */
  mirrorAssembly: (path: string, mirrored: boolean) => void;
  /**
   * The Mirrored checkbox of a LINKED part (mirrored links, fu 432, spec §5.2): the part becomes its mirror image in
   * place, left to right across WORLD X — the own `mirrored` flag flipped AND its stored turn r set to -(2a + r), where a
   * is the rotation of the occurrence's container chain (in the container, world X is M_x R(2a); M_x R(2a + r) =
   * R(-(2a + r)) M_d0; the same for a mirrored chain, 2a ≡ -2a mod 360). Position kept, so its box is unchanged.
   * A stored part shared by placements at different chain turns gets world X for the SELECTED occurrence only; its other
   * copies reflect across another world axis — a consequence of sharing, not a bug.
   * Refused while exploded (inv 47) and for a part that uses no Shape; a no-op when unchanged (inv 4).
   */
  mirrorLinkedPart: (path: string, mirrored: boolean) => void;
  /** Place a shared, opposite-flag copy beside the assembly and select it (spec §5). */
  copyMirrored: (path: string) => void;
  /** Give the instance its own copy of its definition (components spec §3.1). */
  makeUnique: (path: string) => void;
  /** Select the instances at the open level naming the same definition. */
  selectCopies: (path: string) => void;
  /** Rename a part or an assembly, unique among its siblings; returns the stored name. */
  renameItem: (path: string, typed: string) => string;
  setDocumentName: (name: string) => void;
  /** The project's length display (metric-display spec §2, R1): one document edit, moves no number. A no-op when unchanged. */
  setUnitsDisplay: (display: LengthDisplay) => void;
  /** The project's saw kerf (fu 98): one edit; refused outside [0, 1), the range the loader keeps. */
  setKerf: (kerf: number) => void;
  /** The project's glue-up allowances (fu 557, schema 53): one edit each; refused outside [0, 1) / [0, 12), the ranges the loader
   *  keeps (`GLUE_WIDTH_LIMIT`, `GLUE_LENGTH_LIMIT`). A no-op when unchanged. */
  setGlueWidth: (inches: number) => void;
  setGlueLength: (inches: number) => void;
  /** The project's proud allowance (fu 487/499, schema 77): one edit; refused outside [0, 1/4"), the range the loader keeps
   *  (`PROUD_LIMIT`). A no-op when unchanged. */
  setProud: (inches: number) => void;
  /**
   * fu 265 (project prices spec D4): set (or, with null, remove) the project's price for a material, one undo entry; refuses (a
   * message, nothing written) what the loader would drop. An unchanged value writes nothing. With `size` (fu 1136 (a), piece
   * prices spec P4): the price per board of that size, the same rules; a size already priced keeps its stored size.
   */
  setProjectPrice: (material: string, price: number | null, size?: PieceSize) => string | null;
  replaceDocument: (doc: SloydDocument) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  beginGesture: () => void;
  endGesture: () => void;
  /**
   * Gesture bookkeeping, and the one pair of fields here NOTHING SHOULD
   * SUBSCRIBE TO. They are in the state for one reason: `replaceDocument`
   * already rewrites everything that must not outlive a document, and these
   * two were the exception — module-level closure variables it could not
   * reach, so a component unmounting mid-gesture left `gesturing` true for
   * the rest of the session and every later edit coalesced into a snapshot
   * nobody took (follow-up 148). A flag reset by convention at each call
   * site is the shape invariant 24 had to enumerate; being in the state is
   * what makes such a rule enumerable.
   *
   * The cost of the move is one `set()` per begin/end — focus, blur, gizmo
   * mousedown and mouseup, never per frame — and it is only that small
   * because every `useStore` call site passes a selector, so no consumer
   * re-renders on a field it does not name. Reading these from a component
   * would put a re-render on every gesture boundary and is the reason to
   * treat them as private in everything but the type.
   */
  gesturing: boolean;
  gestureSnapshotTaken: boolean;

  /** Refused (dovetails spec §3.6), before `edit()`, with `dovetailMoveClear` when the cut's `clippedRegion` meets a
   *  dovetailed end's zone and does not run straight through it (`dovetailCutRefusal`), or with `boxMoveClear` when it meets
   *  a box-jointed end's finger zone (`fingerCutInZone`: a set's own cuts and a run-through exempt; joints on featured parts
   *  spec §4.3); null otherwise (also for a stale id and while exploded). Both through `cutZoneRefusal`. */
  addCut: (boardId: string) => string | null;
  /** As addCut: refused when the edited cut meets a dovetailed end's zone (`dovetailMoveClear`) or a finger zone
   *  (`boxMoveClear`), except one running straight through that end along the joint's run (a drawer bottom's groove:
   *  `cutRunsThrough`, the corner planner's ONE predicate) and, for a box joint, one of the set's own cuts. */
  updateCut: (boardId: string, cutId: string, patch: Partial<Cut>) => string | null;
  removeCut: (boardId: string, cutId: string) => void;
  /** Angle cuts (angle-cuts spec §7): several in one call are one undo entry. */
  /** Refused with the zone sentence (`dovetailMoveClear`, or `boxMoveClear` on a box-jointed part) when a new angle cut is not clear of the part's joint (`jointClearRefusal`), before `edit()`; null otherwise. */
  addAngleCuts: (boardId: string, cuts: Omit<AngleCut, 'id'>[]) => string | null;
  /** As the add, for an edit: refuses only what the edit ADDS (a feature already in a zone may change within that zone), else null; a no-op edit is null and pushes no undo entry. */
  updateAngleCut: (boardId: string, cutId: string, next: Omit<AngleCut, 'id'>) => string | null;
  removeAngleCut: (boardId: string, cutId: string) => void;
  /**
   * "Stop it" (fu 894, stop-chamfer spec S7): the Angles chamfer `cutId` becomes the stopped chamfer profile `stoppedChamferOf`
   * gives, in ONE write through `mapWorld` (a Shape's users and mirrored placements each in their own hand) and ONE undo entry.
   * Returns `addProfiles`' refusals (`jointClearRefusal`, `slotRefusal`), decided before `edit()`, or null. Null and nothing
   * written while exploded, for a row that does not convert, or an unknown part or row. The fit (`profileAddRefusal`) is the
   * panel's, which withholds the button.
   */
  stopChamfer: (boardId: string, cutId: string) => string | null;
  /** Hole rows (holes spec §7): several in one call are one undo entry. */
  /** Refused, with `HOLE_TILT_PAST_BOUND`, when a row's tilt is past the bound (angled holes §3.1); null otherwise. A
   *  leaning part takes holes like any other (angled holes §7). A zero tilt key is not stored. Refused with
   *  `dovetailMoveClear` when a hole of the new rows touches a dovetailed end's zone (dovetails spec §3.6), or `boxMoveClear`
   *  a finger zone (`holesZoneRefusal`). */
  /** `link` (the Hinge cup preset, fu 665): the FIRST added row takes `{ type, count: 1, row }` (per hole, inv 55), written with
   *  the rows in the SAME edit (one undo entry); `create` first adds a new type `type` made from `HARDWARE_PRESETS`' Hinge (its
   *  name through `uniqueName`). A link to a type not in the project, or a `create` whose id is taken, writes nothing (null). */
  /** `opts.cam` (the Cam lock preset, fu 600): when the added rows make a cam pair on the part and no type is marked `cam`, a
   *  new marked `Cam fittings` type (`newCamType`) lands in the SAME edit; never a link to it.
   *  `opts.bolt` (the Bolt and nut preset, fu 1090): for one added headed through row with an exit counterbore, `boltHardwarePlan`'s
   *  new bolt, nut and washer types (those not already there) and its three links (count 1 per hole, on the row) land in the SAME
   *  edit (one undo entry); any other row writes the rows only.
   *  `opts.library` (fu 1094, the user's hardware library, validated here): a `create` Hinge type and the bolt plan's new types are
   *  the library entry of that name, whole (`libraryMatch`), when there is one; the hinge link then follows the entry's id. */
  addHoleRows: (boardId: string, rows: Omit<HoleRow, 'id'>[], link?: { type: string; create?: boolean }, opts?: { cam?: boolean; bolt?: boolean; library?: readonly HardwareType[] }) => string | null;
  /** As addHoleRows: `HOLE_TILT_PAST_BOUND` past the bound, `dovetailMoveClear` (`boxMoveClear`) for an edited row touching
   *  a dovetailed end's zone (a finger zone), decided before any mutation; null otherwise. */
  updateHoleRow: (boardId: string, rowId: string, next: Omit<HoleRow, 'id'>) => string | null;
  /** The same per-row steps and refusals as updateHoleRow for each edit (cam-and-bolt spec §4.3); any refusal refuses
   *  all, before any mutation. A no-op row is skipped; if every row is a no-op nothing is pushed (inv 4), else ONE edit()
   *  replaces all the edited rows (one undo entry). */
  updateHoleRows: (boardId: string, edits: { rowId: string; next: Omit<HoleRow, 'id'> }[]) => string | null;
  removeHoleRow: (boardId: string, rowId: string) => void;
  /** Hardware from holes spec §4.4: set (or, `null`, remove) the link of hardware `type` to hole row `rowId` of the WORLD part
   *  `boardId`, `count` PER HOLE (never the product, spec §3.5). Refused while exploded, for an unknown type (unless
   *  removing), a count not whole in 1..HARDWARE_COUNT_MAX, a stale part or a row the part does not have. Written as
   *  setHardware's part branch (a shaped part's link lands on its Shape, inv 45); one undo entry, none for a no-op.
   *  `per` (fu 666): one `count` per group of `per` holes (rounded up per row); omitted KEEPS the link's stored `per`; a whole
   *  number in 1..HARDWARE_COUNT_MAX (1 removes it), anything else does nothing; ignored when `count` is null (the link goes). */
  setHoleHardware: (boardId: string, rowId: string, type: string, count: number | null, per?: number) => void;
  /** fu 1093 (bolt length spec §4): the Holes note's "Use X bolts". Moves hole row `rowId`'s link from bolt type `typeId` (one that
   *  declares a bolt which no longer fits, `boltFit`) to the bolt `boltRelinkPlan` plans (reuse by name, the `library` entry, or a
   *  new declared type), keeping `count` and `per`; when the row already links that bolt, the stale link is removed and the other kept
   *  as it is. Nuts and washers untouched; the stale type is kept. ONE edit; nothing (no undo entry) while exploded, for a stale part,
   *  row or link, or when the bolt fits. Where the row lives, as `setHoleHardware` (`oneEditPerTarget`). */
  relinkBolt: (boardId: string, rowId: string, typeId: string, library?: readonly HardwareType[]) => void;
  /**
   * Round tenons (round tenons spec §4) on the WORLD part `boardId`, `end` in its world frame (a mirrored Shape user's
   * end is lowered through its mirror by `mapWorld`, inv 46). Refused, with the first fault's `tenonFaultText`, on ANY
   * `tenonFaults` of the new tenon, decided before `edit()`; with `TENON_END_TAKEN` for an end that already has one (at
   * most one per end) and `TENON_SIZE_POSITIVE` for a size the loader would drop (not finite and > 0; ruling T8b). Null
   * and nothing done while exploded (inv 47) or gesturing, and for a stale part id (the hole actions' convention). The
   * part's `length` is never changed (spec §4: the shoulder moves inward). One undo entry.
   */
  addTenon: (boardId: string, end: RoundTenon['end'], diameter: number, length: number) => string | null;
  /** As addTenon, but refused only when the edit ADDS a fault (`addedTenonFaults`): a tenon a later resize faulted can
   *  still be edited toward fitting. `next.end` must be the tenon's own end (`TENON_END_FIXED` otherwise: the edit rule
   *  pairs a tenon with its before-state by end); `TENON_SIZE_POSITIVE` as addTenon. A stale part or tenon id is null
   *  and nothing done (as updateHoleRow). An unchanged tenon pushes no undo entry (inv 4). */
  updateTenon: (boardId: string, tenonId: string, next: Omit<RoundTenon, 'id'>) => string | null;
  /** Removes the tenon; the last one leaves no `tenons` key (never `[]`). Never refused but while exploded or gesturing. */
  removeTenon: (boardId: string, tenonId: string) => void;
  /** Removes that end's dovetail only (dovetails spec §4: the partner keeps its own; no stored partner link); the last one
   *  leaves no `dovetails` key (never `[]`). As removeTenon: nothing done while exploded or gesturing, or for a stale id. */
  removeDovetail: (boardId: string, dovetailId: string) => void;
  /** Remove one rectangular tenon (apron tenons spec §5.4; fu 740): Add tenon's inverse. A SOUND tenon is wood the part grew,
   *  so the part SHORTENS by its length at that end, the shoulder fixed in the world (`growForTenon`, the Length edit's route:
   *  every user of its Shape too, keepWorld); its refusal is returned and nothing is written. A FAULTED tenon (any kept
   *  `rectTenonFaults`) builds nothing (inv 67), so it comes off and the part keeps its length, as before fu 740. One edit,
   *  one undo entry; null and nothing done while exploded or gesturing, or for a stale id. The key goes when the list empties. */
  removeRectTenon: (boardId: string, tenonId: string) => string | null;
  /**
   * Add tenon (hand-placed tenons spec §3.1) at `end` of the WORLD part `boardId`: the part GROWS by `t.length` at that end
   * (`growForTenon`: the shoulder exactly on the old end, every other feature kept in the world, a Shape's every user and a
   * definition's every copy grown, inv 45/46). Offsets are signed, positive toward the max face, 0 centred (`tenonPlace`).
   * Refused, before `edit()`, in order: a leaning part (`rectTenonLeaning`), an end already tenoned
   * (`RECT_TENON_END_TAKEN`), a length not finite and > 0 (the `size` words), the grow's own refusals, then ANY
   * `rectTenonFaults` of the new tenon on the grown part (authoring refuses any fault, inv 67). Null and nothing done while
   * exploded or gesturing, and for a stale id. One undo entry.
   */
  addRectTenon: (boardId: string, end: RectTenon['end'], t: RectTenonInput) => string | null;
  /** Add tenon's ONE decision (fu 749), for the Add form's readout and the click alike (as `mortiseToFitCheck`): the refusal
   *  `addRectTenon` would return, else null. Edits nothing and mints no id; null for a stale part id. Not gated on exploded or
   *  gesturing (the panel is locked then; the click's own gates stay `addRectTenon`'s). */
  addRectTenonCheck: (boardId: string, end: RectTenon['end'], t: RectTenonInput) => string | null;
  /** As addRectTenon for a stored tenon (spec §3.2): the part grows or shrinks by the change in `length` (the shoulder
   *  stays, the tip moves); refused only when the edit ADDS a fault (`addedRectTenonFaults`), so a kept fault stays
   *  editable. A no-op returns null and pushes no entry (inv 4); a stale part or tenon id is null. */
  updateRectTenon: (boardId: string, tenonId: string, t: RectTenonInput) => string | null;
  removeMortise: (boardId: string, mortiseId: string) => void;
  /** Remove one miter slot (splined miters spec §7.3, C6: slots are read-only, Remove only), written through `mapWorld` as
   *  removeMortise; the last one removed drops the key (`withMiterSlots`, G5). Refused while exploded or gesturing; a stale
   *  part or slot id does nothing. Held points re-judged (inv 24). */
  removeMiterSlot: (boardId: string, slotId: string) => void;
  /** Remove one face biscuit slot (butt biscuits spec §8.4): one undo entry; the last one removed drops the key (`withBiscuitSlots`, G5). */
  removeBiscuitSlot: (boardId: string, slotId: string) => void;
  /** Remove one key kerf (keyed miters spec §7.3: kerfs are read-only, Remove only), written through `mapWorld` as
   *  removeMiterSlot; the last one removed drops the key (`withMiterKeys`, G5). Refused while exploded or gesturing; a stale
   *  part or kerf id does nothing. Held points re-judged (inv 24). */
  removeMiterKey: (boardId: string, keyId: string) => void;
  /**
   * Add mortise by hand (hand-placed tenons spec §4): no slopes or twist are written. Refused, before `edit()`, in order: any
   * `mortiseFaults` of the new mortise (authoring refuses any fault, inv 67), a rectangular tenon of the part it would run into
   * (`MORTISE_MEETS_RECT`), a dovetail or finger zone. Returns the refusal, else null; the new id is the part's last mortise.
   * One undo entry; null and nothing done while exploded or gesturing, and for a stale part id.
   */
  addMortise: (boardId: string, m: MortiseInput) => string | null;
  /** As addMortise for a stored mortise's station, inset and size; every other stored key (slopes, twist, face, frames) is kept.
   *  Refused only for what the edit ADDS: `addedMortiseFaults`, a rectangular tenon it newly runs into, and a dovetail or finger zone it newly meets (a mortise already in a zone may be edited there); a no-op
   *  returns null and pushes no entry (inv 4); a stale id is null. Half of a loose pair is refused first (`LOOSE_MORTISE_LOCKED`), then
   *  any other Domino mortise (`DOMINO_MORTISE_LOCKED`, Dominos spec §7, C5), both before any mutation. */
  updateMortise: (boardId: string, mortiseId: string, p: MortiseEdit) => string | null;
  /**
   * Mortise to fit (hand-placed tenons spec §5) for rect tenon `tenonId` of the WORLD part `boardId`: `mortiseToFitPlan`'s
   * mortise added to the receiver it finds, written through `mapWorld` (Properties' write-back: nothing moves; a Shape's every
   * user and a definition's every copy carry it, inv 45/46). Refused, before `edit()`, with the plan's refusal, then Add
   * mortise's gates on the receiver with the mortise added: a rectangular tenon of the receiver it would run into
   * (`MORTISE_MEETS_RECT`), a dovetail or finger zone. Null and nothing done while exploded or gesturing, and for a stale
   * part or tenon id. One undo entry. `flare`: the mortise's, for a wedged tenon (flared mortises spec M9).
   */
  mortiseToFit: (boardId: string, tenonId: string, flare?: number) => string | null;
  /**
   * Mortise to fit's ONE decision (fix round 1, controller ruling 2), for the readout and the click alike: `mortiseToFitPlan`
   * on the current document, then the receiver's gates on it with the mortise added (`rectTenonHit` with `MORTISE_MEETS_RECT`,
   * `holesZoneRefusal`). The refusal sentence, or the plan. Edits nothing; throws for a stale part or tenon id, as the plan.
   */
  mortiseToFitCheck: (boardId: string, tenonId: string, flare?: number) => FitPlan | string;
  /** Fit again for a hand-fitted mortise (fu 738): `mortiseRefitPlan`'s mortise written over the receiver's empty one, its id kept,
   *  through `mapWorld`; a pinned tenon's joint keeps its pin (`carryDrawbore`). One undo entry. Refused as `mortiseRefitCheck`
   *  says; null and nothing done when nothing is offered, while exploded or gesturing, and for a stale id. */
  refitMortise: (boardId: string, tenonId: string, flare?: number) => string | null;
  /** Fit again's ONE decision, for the readout and the click: the plan, then Mortise to fit's gates with the old mortise gone. Null: nothing to offer. Throws for a stale id, as the plan. */
  mortiseRefitCheck: (boardId: string, tenonId: string, flare?: number) => MortiseRefit | string | null;
  /** Cut to fit (fu 739): the end of rect tenon `tenonId`'s part cut so its shoulder lies on the face its centre line meets
   *  (`cutToFitPlan`); it cuts no mortise. One undo entry. Refused as `cutToFitCheck` says; null and nothing done when nothing is
   *  offered, while exploded or gesturing, and for a stale id. */
  cutToFit: (boardId: string, tenonId: string) => string | null;
  /** Cut to fit's ONE decision, for the readout and the click: the plan, then the part's own miter slots, biscuits and keys. */
  cutToFitCheck: (boardId: string, tenonId: string) => CutToFit | string | null;
  /** Cut to fit for an end with no tenon (fu 1209 (b)): `cutEndToFitPlan`, one undo entry; refused and null as `cutToFit`. */
  cutEndToFit: (boardId: string, end: CutFrom) => string | null;
  /** Its ONE decision, for the menu item and the click: the plan, then the part's other joints, its miter slots, biscuits and keys. */
  cutEndToFitCheck: (boardId: string, end: CutFrom) => CutToFit | string | null;
  /**
   * Drawbore pin (drawbore pins spec D6, fu 711) on rect tenon `tenonId` of the WORLD part `tenonPartId` and the mortise it is
   * seated in (`mortiseJoints`): `spec` writes the tenon's `pinDiameter = diameter`, `pinAt = at − draw` (the draw is derived,
   * never stored, D2) and the mortise's `pinDiameter`, `pinAt = at` (from its mouth: the depth less it for a tenon entering at the exit, `pinAtShoulder`), `pinFrom = from` (a side of the mortised part's across
   * dimension, as the TARGET joint's world part sees it) and, for a STOPPED pin, `pinDepth = depth` (stopped pin spec S7, fu 1058;
   * absent, right through) and, for a PAIR, `pinSpacing = spacing` on BOTH halves (two pins spec T6, fu 1063; absent, one pin: a
   * re-pin never keeps a stale spacing) and, for a STAGGERED pair, the target mortise's `pinStagger = stagger`, every other half's
   * decided by σ (pin stagger spec G6, fu 1064; absent, in line) and, for a PICKED peg wood, the mortise's `pegMaterial = pegMaterial` on every
   * member (fu 1067, spec P3; a solid material id, else refused with `PEG_WOOD_NOT_SOLID`; absent, no key: a re-pin without it strips a
   * stored pick); null clears all of these groups, the pick too. Written on the CLOSURE (`drawborePlan`):
   * every seated joint whose tenon or mortise shares storage with a member (one Shape or one stored part, inv 45), so a
   * linked piece never ends pinned on one side only; in ONE `edit` through `mapWorld`, ONE undo entry, held points re-judged
   * (inv 24: the bores add snap points). Refused, before `edit()`, for a tenon seated in no mortise (`DRAWBORE_NOT_SEATED`) and
   * for a pin fault the write would ADD on any part (`tenonPinFaults`, `mortisePinFaults`; `drawboreRefused`, the part by its
   * display name). Identical values are a no-op that pushes no entry (inv 4). Null and nothing done while exploded (inv 47) or
   * gesturing, and for a stale part or tenon id.
   */
  setDrawbore: (tenonPartId: string, tenonId: string, spec: DrawboreSpec | null) => string | null;
  /** A pin through a seated ROUND tenon (fu 1099 (d), round pins spec R7): `roundPinPlan`'s decision, ONE `mapWorld` edit and ONE undo
   *  entry over the closure; null clears. The refusal sentence, or null (also for a stale id, and while gesturing or exploded). */
  setRoundPin: (tenonPartId: string, tenonId: string, spec: RoundPinSpec | null) => string | null;
  /** Curve cuts (curves spec §8): several in one call are one undo entry. Refused with the zone sentence (`dovetailMoveClear`, or `boxMoveClear` on a box-jointed part) when a new curve is not clear of the part's joint (`jointClearRefusal`), before `edit()`; null otherwise. */
  addCurves: (boardId: string, curves: Omit<CurveCut, 'id'>[]) => string | null;
  /** As the add, for an edit: refuses only what the edit ADDS (a feature already in a zone may change within that zone), else null; a no-op edit is null and pushes no undo entry. A curve edit that turns a profile swept is judged on that profile too. */
  updateCurve: (boardId: string, curveId: string, next: Omit<CurveCut, 'id'>) => string | null;
  removeCurve: (boardId: string, curveId: string) => void;
  /** Edge profiles (profile runs a1): as curves, including the joint refusal. */
  addProfiles: (boardId: string, profiles: Omit<ProfileCut, 'id'>[]) => string | null;
  /** As updateCurve. */
  updateProfile: (boardId: string, profileId: string, next: Omit<ProfileCut, 'id'>) => string | null;
  removeProfile: (boardId: string, profileId: string) => void;
  /** Sets `sides` to band type `type` (null clears) on every named part, one edit, one undo entry; refused while exploded.
   *  Adding a band (`type` not null) that reaches a corner-jointed part's joint refuses with `dovetailMoveClear` (a box-jointed
   *  part's: `boxMoveClear`; `jointClearRefusal`, first refusal wins, nothing written); a clear never refuses. */
  setBands: (ids: string[], sides: readonly ProfileSide[], type: string | null, adopt?: { type: BandType; materials: CustomMaterial[] }) => string | null;
  /**
   * The Lean section's write (splayed legs spec §3.1, §3.4, §4): signed WORLD degrees — rake + is the foot toward the
   * front (+Z), splay + toward the right (+X) — for the selected placement; an absent one leaves that slope exactly as
   * stored; `null` clears the lean. Each becomes a world slope (`slopeOf`), then the part's turn-0 slopes (the inverse
   * turn, exact), then the stored ones through `mapWorld`'s lowering (a flip per mirror). Users of one Shape collapse
   * to the FIRST selected (the rest follow through the Shape, each in its own hand). ONE undo entry. Returns a refusal
   * sentence, decided for every target before `edit()` — not upright, holes, past the bound — or null; refused
   * silently (null) while gesturing or exploded. Clear is never refused. Square-set legs §3.2: a first lean is
   * square-set; `world.square` is the Set change (alone, it keeps the slopes bit for bit), refused on a holed part when
   * it would turn the part (`LEAN_SET_TURNS_HOLES`, τ ≠ 0); the face re-choice refusal applies only to a turned lean.
   *
   * Sets the lean in SIGNED world degrees (rake + = foot toward the front, splay + = toward the right); null clears.
   * `keepSign` reads `rake`/`splay` as MAGNITUDES and gives each part its OWN current world sign (a part at 0 takes +),
   * so a symmetric selection keeps its sides. `rakeSign`/`splaySign` (±1) set only the DIRECTION, keeping each part's own
   * magnitude exactly (no trig round trip). Still ONE write per Shape (the first selected user) and ONE undo entry.
   */
  setLean: (ids: string[], world: LeanWorld | null, opts?: { keepSign?: boolean }) => string | null;
  /**
   * Level the ends (splayed legs spec §5): the foot cut to the floor and the top level, the length set at each end
   * (`levelPlan`), for EVERY user of the part's Shape and every placement of its stored part, in ONE undo entry.
   * Returns a refusal sentence — an end already cut, the top at or below the floor, users' tops at different heights —
   * decided before `edit()`, or null. Null and nothing done for a part that does not lean, while gesturing or exploded,
   * and when every user is already levelled (inv 4: a second press pushes no entry).
   *
   * Given several ids (fu 445 (1), the multi-selection button), each leaning part is levelled in turn on the document the
   * previous one left (a part sharing storage with an earlier one is already levelled with it and skipped; a part that
   * does not lean is skipped), ALL OR NOTHING: the first refusal refuses the whole action before `edit()`, prefixed with
   * that part's display name when more than one part leans (`levelManyRefusal`), and the rest is ONE undo entry.
   */
  levelEnds: (id: string | readonly string[]) => string | null;
  /**
   * Bore leg sockets (angled holes spec §5) on the world part `seatId`: `socketPlan` decides every refusal for every copy
   * of the seat before `edit()`, then ONE write of the seat's rows through `mapWorld` (lowered through its turn, posture
   * and mirrors, and into its Shape once), one undo entry. Returns the plan's refusal (a string), or `{ note }` when a faulted socket
   * was left out and the others bored (fu 452: an outcome, shown as a note, never in the alert slot), or null. Null and
   * nothing done while gesturing or exploded (inv 47) and for a part that leans; nothing done when every leg already has
   * its socket (inv 4: no entry), with the faulted legs' `{ note }` if any.
   *
   * `tenonLegs` (round tenons spec §6, the checkbox `Tenon the legs`): the same entry also fits each socketed leg's top
   * tenon — the seat's rows and every leg's patch (`socketPlan`'s `legs`: a linked leg's shared fields once, on its Shape,
   * each other user its own position) in ONE `edit` through `mapWorld`. Off (the default), no leg is touched.
   */
  /** Fu 449: `taper` (degrees; absent or 0 straight) reams every socket from the seat's underside, and Tenon the legs fits each
   *  leg's top tenon to that cone (`socketPlan`); out of bound it is refused with the bound's words. */
  boreLegSockets: (seatId: string, diameter: number, tenonLegs?: boolean, taper?: number) => { note: string } | string | null;
  /** Turn world part `id` round (fu 477, round stock spec R2) at `diameter` (its width and thickness), kept on its centre line, a linked
   *  part's copies each on its own; null makes its long edges square again. ONE edit; the refusal, or null. No change: no entry (inv 4). */
  setRound: (id: string, diameter: number | null) => string | null;
  /**
   * Add stretcher (stretchers spec §6.1) between world legs `legIds` at world height `height`, a `size` square rung with
   * `diameter` round tenons: `stretcherPlan` decides every refusal before `edit()` (its sentence returned), then ONE
   * `edit`: the rung inserted into the legs' container and written to its world placement through the write-back (inv 46:
   * lowered through the container's turns), each leg's holes through `mapWorld` (a linked leg's once, on its Shape, inv 45).
   * The rung is selected (through `selectionPatch`); held points are re-judged (inv 24). Null on success. Null and nothing
   * done while exploded (inv 47) or gesturing (the store's convention: there is no sentence for either), and for a stale
   * leg id (the hole actions').
   */
  addStretcher: (legIds: [string, string], height: number, size: number, diameter: number, fitted?: boolean, round?: boolean) => string | null;
  /** Add the cam-and-bolt joint between a side and a shelf end (`camJointPlan`): the refusal sentence; null when nothing was
   *  done silently (exploded, gesturing, a stale id, a planner bug); else the notes (linked parts that gained a row).
   *  It also FITS again (fu 602): the same call on a joined, since-moved pair moves B's bores in place, in the same one entry. */
  addCamJoint: (ids: [string, string], count: number | null, camFrom: CutFrom | null) => { notes: string[] } | string | null;
  /**
   * Fit the stretcher again (stretchers spec §6.3, §6.4) on world rung `rungId`: `refitPlan` (its closure: every rung
   * sharing a moved row) written in ONE `edit` through `mapWorld`, held points re-judged. Returns `refitPlan`'s refusal,
   * `STRETCHER_NOT_A_STRETCHER` for a part `stretcherOf` does not find (internal: the button shows only for one), or null.
   * A fitted rung is a no-op that pushes no undo entry (inv 4). Null and nothing done while exploded or gesturing, and for
   * a stale id.
   */
  fitStretcher: (rungId: string) => string | null;
  /**
   * A stretcher tenon's typed depth into its leg (fu 479): `depth` written on world rung `rungId`'s `end` tenon (null removes it:
   * to the leg's axis), then the rung's closure re-fit (`refitPlan`, which keeps every stored depth) — ONE edit, one undo entry;
   * a refusal (the plan's sentence, or a depth not > 0) writes nothing. The same depth: nothing, no entry (inv 4). Null on
   * success; null and nothing while exploded or gesturing, or for a stale id.
   */
  setStretcherDepth: (rungId: string, end: 'min' | 'max', depth: number | null) => string | null;
  /** A stretcher's shoulders cut to its legs' faces, or square (fu 478, fitted shoulders spec F8): its closure re-fit so (`refitPlan`),
   *  ONE edit; the refusal, or null. The kind it already is: nothing, no entry (inv 4). */
  setStretcherShoulders: (rungId: string, shoulders: 'square' | 'fitted') => string | null;
  /**
   * Add apron (aprons spec §6.1) between world legs `legIds`: `apronPlan` decides every refusal before `edit()` (its sentence
   * returned), then ONE `edit`: the apron inserted into the legs' container and written to its world placement through the
   * write-back (inv 46), each leg storage target's holes through `mapWorld` once (a Shape once, inv 45), and on the tenon
   * branch (apron tenons spec §4.1) its mortises (`withMortises`). The zone refusal (`holesZoneRefusal`) judges the new rows
   * AND the new mortises. The apron is selected (through `selectionPatch`); held points re-judged (inv 24). Null on success;
   * null and nothing done while exploded (inv 47) or gesturing, and for a stale leg id.
   */
  addApron: (legIds: [string, string], o: ApronOptions | TenonApronOptions | LooseApronOptions) => string | null;
  /** fu 641: Add false front over part `id`'s outside face (`falseFrontPlan`); null when added (selected), else the refusal. */
  addFalseFront: (id: string, o: FalseFrontOptions) => string | null;
  /**
   * Fit the apron again (aprons spec §6.3, §6.4; apron tenons spec §4.3) on world apron `apronId`: `apronRefitPlan` (its
   * closure) written in ONE `edit` through `mapWorld`, each leg's holes and, where the plan moves one, its mortises
   * (`withMortises`). The zone refusal (`holesZoneRefusal`) judges the moved rows AND the new or moved mortises. Returns the
   * plan's refusal or null; `{ shortened }` when the plan shortened tenons to fit (fu 719: the panel's note). A fitted apron
   * is a no-op that pushes no undo entry (inv 4). Null and nothing done while exploded or gesturing, for a stale id, and for a
   * part `apronOf` does not find.
   */
  fitApron: (apronId: string) => string | { shortened: number } | null;
  /**
   * Box joint the corners (box-joints spec §4, §6) among world parts `ids`: `boxJointPlan` decides every refusal before
   * `edit()` (its sentence returned), then ONE `edit` writes the plan (`applyBoxJoints`, through the write-back, inv 46),
   * then held points are re-judged on the WRITTEN document (inv 24: other placements of a definition move too, and they
   * are not keys of the plan). Null on success. Null and nothing done while exploded (inv 47) or gesturing, and for a
   * stale id.
   */
  boxJointCorners: (ids: string[], width: number, swap: boolean) => string | null;
  /**
   * Pin the corners (fu 490, pinned box joints spec D7) among world parts `ids`: as `boxJointCorners` — `boxPinPlan` decides
   * every refusal before `edit()` (its sentence returned), ONE `edit` writes the plan (`applyBoxPins`, through the write-back,
   * inv 46), held points re-judged (inv 24). Null on success; null and nothing done while exploded (inv 47) or gesturing, and for
   * a stale id.
   */
  pinBoxCorners: (ids: string[], diameter: number) => string | null;
  /**
   * Spline the miters (splined miters spec §7) among world parts `ids`: as `boxJointCorners` — `splinePlan` decides every
   * refusal before `edit()` (its sentence returned), ONE `edit` writes the plan (`applySplines`, through the write-back, inv
   * 46), then held points are re-judged on the written document (inv 24). The fields go to the planner as given, `through` and
   * `material` included (through splines spec §6, §6a: the planner ignores Count and the stops for through, and refuses a
   * material not in the catalog). On success the counts the plan used (the panel's note, `splinedNote`, or `splinedThroughNote`
   * for through, built from them so the panel never plans twice; `perCorner` is 1 for through); null and nothing done while
   * exploded (inv 47) or gesturing, and for a stale id.
   */
  splineMiters: (ids: string[], f: SplineFields) => { corners: number; perCorner: number | null; rows: 1 | 2 | null } | string | null;
  /**
   * Key the miters (keyed miters spec §7) among world parts `ids`: as `splineMiters` — `keyPlan` decides every refusal before
   * `edit()` (its sentence returned), ONE `edit` writes the plan (`applyKeys`, through the write-back, inv 46), then held points
   * are re-judged on the written document (inv 24). On success the counts the plan used (the panel's note, `keyedNote`); null
   * and nothing done while exploded (inv 47, SM-R8: a silent no-op) or gesturing, and for a stale id.
   */
  keyMiters: (ids: string[], f: KeyFields) => { corners: number; perCorner: number | null } | string | null;
  /**
   * Spline again (fu 771): `splineMiters`' gates and return, decided by `splineAgainPlan` (the selection's splined corners
   * re-planned, their old slots replaced, Auto keeping each corner's values) before `edit()`; ONE `edit` writes the removal and
   * the plan (`applySplines`), ONE undo entry; held points re-judged (inv 24). Null and nothing done while exploded or gesturing,
   * and for a stale id.
   */
  splineMitersAgain: (ids: string[], f: SplineAgainFields) => { corners: number; perCorner: number | null; rows: 1 | 2 | null } | string | null;
  /** Key again (fu 806): as `splineMitersAgain`, decided by `keyAgainPlan`, written by `applyKeys`. */
  keyMitersAgain: (ids: string[], f: KeyAgainFields) => { corners: number; perCorner: number | null } | string | null;
  /**
   * Remove splines (R3, fu 771) among world parts `ids`: `removeSplinesPlan` decides before `edit()` (the selection's spline slots
   * and each one's recognised partner); ONE `edit` (`writePlanned`), ONE undo entry. On success the slots removed; null and nothing
   * done while exploded or gesturing, and for a stale id.
   */
  removeSplines: (ids: string[]) => { slots: number } | string | null;
  /** Remove keys (R3, fu 806): as `removeSplines`, decided by `removeKeysPlan`; `slots` counts the kerfs removed. */
  removeKeys: (ids: string[]) => { slots: number } | string | null;
  /**
   * Dowel the miters (dowelled miters spec §7.4) among world parts `ids`: as `keyMiters` — `dowelPlan` decides every refusal
   * before `edit()` (its sentence returned), ONE `edit` writes the plan (`applyDowels`, inv 46), then held points are re-judged
   * (inv 24). On success the counts the plan used (each `null` where Auto differed between corners; `depth` is the depth in one
   * part); null and nothing done while exploded (inv 47: a silent no-op) or gesturing, and for a stale id.
   */
  dowelMiters: (ids: string[], f: DowelFields) => { corners: number; perCorner: number | null; d: number | null; depth: number | null; span: [number, number] | null } | string | null;
  /**
   * Dowel again (fu 818): `dowelMiters`' gates and return, decided by `dowelAgainPlan` (the selection's dowelled corners re-planned,
   * their old rows replaced, Auto keeping each corner's values) before `edit()`; ONE `edit` writes it (`applyDowels`), ONE undo
   * entry; held points re-judged (inv 24). Null and nothing done while exploded or gesturing, and for a stale id.
   */
  dowelMitersAgain: (ids: string[], f: DowelFields) => { corners: number; perCorner: number | null; d: number | null; depth: number | null; span: [number, number] | null } | string | null;
  /** Remove dowels (fu 818): as `removeSplines`, decided by `removeDowelsPlan`; `slots` counts every bore taken. */
  removeDowels: (ids: string[]) => { slots: number } | string | null;
  /**
   * Biscuit the miters (biscuits spec §8.3; ruling R4: `keyMiters`' signature and return) among world parts `ids`: `biscuitPlan`
   * decides every refusal before `edit()` (its sentence returned), ONE `edit` writes the plan (`applyBiscuits`: the slots through
   * the write-back, inv 46, and a created biscuit hardware type, so one undo removes both), then held points are re-judged (inv
   * 24). On success the counts the plan used (the panel's note, `biscuitedNote`); null and nothing done while exploded (inv 47,
   * SM-R8: a silent no-op) or gesturing, and for a stale id.
   */
  biscuitMiters: (ids: string[], f: BiscuitFields) => { corners: number; perCorner: number | null; size: BiscuitSize; rows: RowCount | null } | string | null;
  /**
   * Biscuit the joints (butt biscuits spec §8.3) among world parts `ids`: `buttBiscuitPlan` decides every whole-action refusal
   * before `edit()` (its sentence returned) and SKIPS the joints that cannot take a biscuit; ONE `edit` writes the plan
   * (`applyButtBiscuits`: the face slots through the write-back, inv 46, and every created biscuit hardware type, so one undo
   * removes them all), then held points are re-judged (inv 24). A plan that biscuits nothing writes nothing (no undo entry). On
   * success the joints biscuited, the joints skipped and the note (`buttBiscuitedNote`); null and nothing done while exploded
   * (inv 47: a silent no-op) or gesturing, and for a stale id.
   */
  biscuitButts: (ids: string[], f: BiscuitFields) => { joints: number; skipped: number; note: string } | string | null;
  /**
   * Loose tenon the joints (fu 674, spec §7): `biscuitButts`' gates and return, decided by `looseTenonPlan` (every whole-action
   * refusal before `edit()`, its sentence returned; per-joint skips named in the note); ONE `edit` writes the mortises
   * (`applyLooseTenons`), so one undo removes them all; a plan with no joints writes nothing (no undo entry); null while exploded
   * (inv 47), gesturing, or for a stale id.
   */
  looseTenonButts: (ids: string[], f: LooseFields) => { joints: number; skipped: number; note: string } | string | null;
  /**
   * Loose tenon the joints again (fu 901, loose tenon again spec §4, §6): `looseTenonButts`' gates and return, decided by
   * `looseAgainPlan` (the selection's loose-tenoned joints re-planned, Thickness Auto kept) before `edit()`; ONE `edit`; a joint the
   * re-plan skips keeps its old mortises; every joint kept writes nothing (no undo entry).
   */
  looseTenonAgain: (ids: string[], f: LooseFields) => { joints: number; skipped: number; note: string } | string | null;
  /**
   * Frame and panel (fu 1223): the selected stiles, rails and muntins `ids` get their grooves, tenons and mortises, and a panel is added in each opening
   * (`panelFramePlan` decides everything before `edit()`, ALL OR NOTHING; then the slot refusals). ONE `edit`, ONE undo entry; the selection is
   * kept. The refusal, or null and nothing done while exploded or gesturing and for parts that make no frame.
   */
  framePanel: (ids: string[], f: PanelFrameFields) => { panels: number; tenons: number; length: number; muntins: { tenons: number; length: number } | null; crosses: { tenons: number; length: number } | null; stops: number; raised: { bevel: number; edge: number } | null } | string | null;
  /**
   * Sliding dovetail the joints (fu 500, sliding dovetails spec S5) among world parts `ids`: `slidingDovetailPlan` decides everything before
   * `edit()` (its sentence returned; ALL OR NOTHING), then any miter slot, key kerf or face slot the plan would newly fault refuses
   * (`slotRefusal`). ONE `edit`, ONE undo entry; held points re-judged (inv 24). Null and nothing done while exploded or gesturing, and for a
   * stale id.
   */
  slidingDovetailButts: (ids: string[], f: SlidingFields) => { joints: number } | string | null;
  /** Take the sliding dovetails joining `ids` apart (`removeSlidingPlan`), on the same terms. */
  removeSlidingDovetails: (ids: string[]) => { joints: number } | string | null;
  /** A sliding dovetail row's Remove (spec S6): the whole joint that tail or socket is half of (`removeSlidingHalfPlan`), or that half alone when
   *  nothing is in it. The refusal, or null. */
  removeSlidingHalf: (boardId: string, featureId: string) => string | null;
  /** Remove loose tenons (spec §5): `removeLoosePlan` decides before `edit()`; ONE `edit`. Null and nothing done while exploded or
   *  gesturing, and for a stale id. */
  removeLooseTenons: (ids: string[]) => { mortises: number; joints: number; note: string } | string | null;
  /**
   * Biscuit again, miters (Biscuit again spec §4, §6): `biscuitMiters`' gates and return, decided by `biscuitAgainPlan` (the old
   * slots of the selected biscuited corners replaced, Auto keeping each size) before `edit()`; ONE `edit`, ONE undo entry.
   */
  biscuitMitersAgain: (ids: string[], f: BiscuitFields) => { corners: number; perCorner: number | null; size: BiscuitSize; rows: RowCount | null } | string | null;
  /** Biscuit again, joints (spec §4): `biscuitButts`' gates and return, decided by `buttAgainPlan`; a joint the re-plan skips keeps its old slots. */
  biscuitButtsAgain: (ids: string[], f: BiscuitFields) => { joints: number; skipped: number; note: string } | string | null;
  /**
   * Remove biscuits (spec §5) of `kind` among world parts `ids`: `removeBiscuitsPlan` decides before `edit()`; ONE `edit`, the
   * marked hardware types kept. On success the slots removed; null and nothing done while exploded or gesturing, and for a stale id.
   */
  removeBiscuits: (ids: string[], kind: 'miter' | 'face') => { slots: number } | string | null;
  /**
   * Dovetail the corners (dovetails spec §4, §6) among world parts `ids`, at slope `1:slope`, `count` tails (null: Auto per
   * corner, or the kept count on a re-plan, G3), `swap` inverting which part takes the tails: as `boxJointCorners` —
   * `dovetailPlan` decides every refusal before `edit()` (its sentence returned), ONE `edit` writes the plan
   * (`applyDovetails`), then held points are re-judged on the written document (inv 24). Null on success; null and nothing
   * done while exploded (inv 47) or gesturing, and for a stale id.
   */
  dovetailCorners: (
    ids: string[], slope: number, count: number | null, swap: boolean, joint?: 'keep' | 'through' | 'half-blind' | 'lipped', lap?: number | null, lip?: number | null,
    lipEdges?: 'ends-top' | 'all' | 'ends',
  ) => string | null;
  /** Hardware spec §4: set (or, `null`, remove) `count` of hardware `type` on a part, an assembly's definition or the project. Refused while exploded, for an unknown type, or a count not whole in 1..HARDWARE_COUNT_MAX. */
  setHardware: (target: HardwareTarget, type: string, count: number | null, adopt?: HardwareType) => void;
  /** Hardware for a selection (fu 407): the TYPED entry of `type` on every named HOLDER set to `count` (`null` removes it); `mode`
   *  'missing' writes only holders with no typed entry of `type` (links are never touched). A holder is a world part or (fu 1030)
   *  an assembly by its instance path, which takes the entry on its OWN list (its definition's `hardware`), never on its parts.
   *  Refused, before any mutation, while exploded, for an id that is neither, an unknown type (unless removing) or a count not
   *  whole in 1..HARDWARE_COUNT_MAX. A Shape, definition part or definition is written once; ONE undo entry, none for a no-op. */
  setSelectionHardware: (ids: string[], type: string, count: number | null, mode?: 'all' | 'missing', adopt?: HardwareType) => void;

  /** Link the named parts (linking spec §3.1): the first wins, each named part's whole link joins; every member then names ONE shape (components spec §3.2). One undo entry. */
  linkBoards: (ids: string[]) => void;
  /** Make the named shaped parts plain again, keeping their values and cut ids; a shape left with one user dissolves (components spec §3.2). */
  unlinkBoards: (ids: string[]) => void;
  /** Select every visible user of the part's shape (its link); a no-op for an unlinked part. */
  selectLinked: (id: string) => void;

  addGuide: (at: [number, number, number]) => void;
  /** Add an infinite construction line through `at` along `axis` (construction-lines spec §3.3); false when refused (exploded) or already there. */
  addGuideLine: (line: NewLine) => boolean;
  /**
   * Keep a Tape measurement as a placed dimension along `axis` (spec §3, §5). False (no `edit()`, inv 4) when exploded, mid-gesture,
   * level along `axis` (≤ `DIM_EPS`), or when a board-owned end's part is not in the tree. One undo entry; never touches the held
   * points or the selection.
   */
  addDimension: (a: SnapPoint, b: SnapPoint, axis: DimAxis) => boolean;
  /** The sheet view a placed dimension prints in (fu 615): one undo entry, the default view stored as no key; refused as `removeDimension`,
   *  and a no-op for the view it already prints in or one it cannot. */
  setDimensionView: (id: string, view: DimView) => void;
  /** Stands a length's drawn line off its points (fu 616), or puts it back with null (or an offset that leaves nothing square to it): one undo
   *  entry, inside the viewport's drag gesture one for the whole drag. Refused while exploded or detached; an angle has none. */
  setDimensionOffset: (id: string, offset: [number, number, number] | null) => void;
  /** The row a length asks for on the sheet (fu 616), 0 the nearest; null: packed where it fits. One undo entry. */
  setDimensionRow: (id: string, row: number | null) => void;
  /** Remove a placed dimension: one undo entry; refused while exploded, a no-op for an unknown id. */
  removeDimension: (id: string) => void;
  /** Saved views (spec §3): each is one undo entry, allowed while exploded (inv 47 carve-out), refused mid-gesture. */
  saveView: (camera: SavedViewCamera) => string | null;
  updateView: (id: string, camera: SavedViewCamera) => void;
  /** Returns the stored name: the old name when emptied, `''` for an unknown id. */
  renameView: (id: string, typed: string) => string;
  deleteView: (id: string) => void;
  /** Restores a view's explode, section and hidden set (its own undo entry when the hidden set changes); returns the view whose camera the caller applies, or null when refused (mid-gesture) or unknown. */
  goToView: (id: string) => SavedView | null;
  /**
   * Views out (fu 541, spec C1): the capture loop's store half. `viewSnapshot` reads every view-state field a view or its writers
   * touch (null mid-gesture); `showViewForCapture` applies a view's explode, section, hidden set, selection and X-ray through
   * `goToView`'s writers but writes NO history (`applyHidden`'s no-history mode: still the ONE gate, inv 43);
   * `restoreViewSnapshot` puts the snapshot back through the same writers (invs 42, 43, 51), then the tool and X-ray, and the
   * held points and stretch guide only while the document is still the snapshot's.
   */
  viewSnapshot: () => ViewSnapshot | null;
  showViewForCapture: (id: string) => SavedView | null;
  restoreViewSnapshot: (snap: ViewSnapshot) => void;
  /** `removeGuides([id])` (the Guides list's ×). */
  removeGuide: (id: string) => void;
  /**
   * Remove every named guide as ONE undo entry (spec §3.3). Refused while exploded (inv 47); unknown ids are ignored, and
   * none known pushes nothing (inv 4); held points owned by each go first (inv 24, `dropHeldOwnedBy`).
   */
  removeGuides: (ids: string[]) => void;
  /** Retype an axis line's two fixed coordinates; false = refused or nothing to do (spec §5.2). */
  moveGuideLine: (id: string, at: [number, number, number]) => boolean;
  clearGuides: () => void;
}

/** Every view-state field the capture loop may move (fu 541): read before, put back after. */
export interface ViewSnapshot {
  doc: SloydDocument;
  explode: number;
  section: Section | null;
  hiddenIds: string[];
  hiddenGuideIds: string[];
  selectedIds: string[];
  selectedGuideIds: string[];
  selectedDimension: string | null;
  xray: boolean;
  tool: ToolMode;
  stretchGuide: StoreState['stretchGuide'];
  grabbed: BoardSnapPoint | null;
  tapeAnchor: SnapPoint | null;
  tapeHover: SnapPoint | null;
  tapeAxis: TapeAxis | null;
  tapeTyped: string;
}

/** Fu 405: the library type a hardware action may append in its OWN edit, as the VALIDATED copy (`validateHardwareLibrary`: the shared field
 *  rules, `cleanName`, no marked type). null = nothing to adopt (no adopt, a removal, a mismatched id, or the project already holds the id:
 *  adopt is then ignored); 'refused' = invalid, marked, or a name a project type already holds. Judged before edit(). */
function adoptedType(doc: SloydDocument, type: string, count: number | null, adopt: HardwareType | undefined): HardwareType | null | 'refused' {
  if (!adopt || count === null || adopt.id !== type || doc.hardwareTypes.some((t) => t.id === type)) return null;
  const valid = validateHardwareLibrary([adopt])[0];
  if (!valid || valid.id !== type) return 'refused';
  const key = (n: string) => n.trim().toLowerCase();
  return doc.hardwareTypes.some((t) => key(cleanName(t.name)) === key(valid.name)) ? 'refused' : valid;
}

/** The document with the adopted type appended (fu 405); the document itself when nothing is adopted. */
const withAdopted = <D extends SloydDocument>(doc: D, adopted: HardwareType | null): D => (adopted ? { ...doc, hardwareTypes: [...doc.hardwareTypes, adopted] } : doc);

/** Fu 399: the library band type (and its wood) `setBands` may adopt in its OWN edit. null = nothing to adopt (no adopt, a removal, a
 *  mismatched id, or the project already holds the id: adopt is then ignored); 'refused' = invalid type, a name a project type holds,
 *  a material that is not the type's own `m-s-` wood or does not validate, a wood the project lacks that `pickerLibrary` would not
 *  offer, or a wood still unknown to the catalog. Judged before edit(); only materials the project LACKS are upserted. */
function adoptedBand(doc: SloydDocument, type: string | null, adopt: { type: BandType; materials: CustomMaterial[] } | undefined): { type: BandType; materials: CustomMaterial[] } | null | 'refused' {
  if (!adopt || type === null || adopt.type.id !== type || doc.bandTypes.some((t) => t.id === type)) return null;
  const valid = validateBandLibrary([adopt.type])[0];
  if (!valid || valid.id !== type) return 'refused';
  const key = (n: string) => cleanName(n.trim()).toLowerCase();
  if (doc.bandTypes.some((t) => key(t.name) === key(valid.name))) return 'refused';
  const wood = valid.kind === 'solid' ? valid.material : null;
  const mats: CustomMaterial[] = [];
  for (const m of adopt.materials) {
    const v = validateCustomMaterial(m);
    if (!v || wood === null || v.id !== wood || !v.id.startsWith('m-s-')) return 'refused';
    mats.push(v);
  }
  const missing = mats.filter((m) => !doc.materials.some((x) => x.id === m.id));
  const offered = pickerLibrary(doc.materials, mats);
  if (missing.some((m) => !offered.some((o) => o.id === m.id))) return 'refused';
  if (wood !== null && !catalogOf(upsertMaterials(doc, missing)).get(wood)) return 'refused';
  return { type: valid, materials: missing };
}

/** The document with the adopted band type and its missing wood appended (fu 399). */
const withAdoptedBand = <D extends SloydDocument>(doc: D, a: { type: BandType; materials: CustomMaterial[] } | null): D =>
  (a ? { ...upsertMaterials(doc, a.materials), bandTypes: [...doc.bandTypes, a.type] } : doc);

// ---- Dovetails spec §3.6: what a dovetailed part refuses, decided before edit() -------------------------------------------

/** A world part's name as the planners write it (`displayNames`: unique among siblings, a path where needed). */
const nameOf = (doc: SloydDocument, b: Board): string => displayNames(doc).get(b.id) ?? b.name;

/** Splined miters spec §4: an edit of world part `before` into `after` that ADDS a fault to one of its miter slots
 *  (`addedMiterSlotFaults`) refuses with `slotFaultSentence`, decided before edit(); else null. Gated on slots being present,
 *  so a slot-free part's actions are exactly as before (G5). A resize (`updateBoards`) never calls it: a caused fault is KEPT.
 *  Keyed miters spec §4: the SAME edits (SM-R4's list: every caller of this one helper) refuse an ADDED kerf fault
 *  (`addedMiterKeyFaults`) with `keyFaultSentence`, slots judged first; gated on kerfs being present (G5).
 *  Butt biscuits spec §3.2: the SAME edits refuse an ADDED face slot fault (`addedBiscuitSlotFaults`) with
 *  `biscuitSlotFaultSentence`'s face words, after the miter slots and before the kerfs; gated on face slots being present (G5). */
function slotRefusal(doc: SloydDocument, before: Board, after: Board): string | null {
  const hit = hasMiterSlots(after) ? addedMiterSlotFaults(before, after, doc.bandTypes) : null;
  // Biscuits spec §3.3: the slot itself, so a biscuit slot's refusal names a biscuit slot (`slotFaultSentence`'s `s`).
  if (hit) return slotFaultSentence(nameOf(doc, before), hit.fault, miterSlotsOf(after).find((o) => o.id === hit.id));
  const face = hasBiscuitSlots(after) ? addedBiscuitSlotFaults(before, after, doc.bandTypes) : null;
  if (face) return biscuitSlotFaultSentence(nameOf(doc, before), face.fault, biscuitSlotsOf(after).find((o) => o.id === face.id)!);
  const key = hasMiterKeys(after) ? addedMiterKeyFaults(before, after, doc.bandTypes) : null;
  return key ? keyFaultSentence(nameOf(doc, before), key.fault) : null;
}

/** A cut (after the edit) reaching a dovetailed end's zone, a groove running straight through exempt
 *  (`dovetailCutRefusal`), or a finger set's (`fingerCutInZone`): the zone sentence, dovetails first; else null. Both kinds
 *  are judged: a part can carry a dovetail and a hand-cut finger set (code review R11, F2). */
function cutZoneRefusal(doc: SloydDocument, b: Board, cut: Cut): string | null {
  return dovetailCutRefusal(b, cut, nameOf(doc, b)) ?? (fingerCutInZone(b, cut) ? boxMoveClear(nameOf(doc, b)) : null);
}

/** A hole of `rows` (new or edited, on world part `b`) touching a dovetailed end's zone (`holeTouchesBox`) or a finger set's,
 *  or a mortise of `mortises` (new or moved: apron tenons spec §6, `mortiseZoneHit`, judged as a hole) meeting one: the zone
 *  sentence; else null. */
function holesZoneRefusal(doc: SloydDocument, b: Board, rows: readonly HoleRow[], mortises: readonly Mortise[] = []): string | null {
  const m = mortiseZoneHit(b, mortises);
  if (m !== null) return m === 'box' ? boxMoveClear(nameOf(doc, b)) : dovetailMoveClear(nameOf(doc, b));
  if (rows.length === 0) return null;
  // Every joint zone of either kind (`jointZones`, dovetails first, as `mortiseZoneHit`): code review R11, F2.
  const zones = jointZones(b);
  if (zones.length === 0) return null;
  // Judged with every stored row on the part (`honouredHoles`: a cam partner or an end cut decides a point), then only `rows`.
  const ids = new Set(rows.map((r) => r.id));
  const holes = honouredHoles({ ...b, holes: [...b.holes.filter((r) => !ids.has(r.id)), ...rows] }).filter((h) => ids.has(h.row));
  // Fu 490 (pinned box joints spec D3a): a box-pin bore at a finger set is that set's joint, never in its way.
  const all = [...b.holes.filter((r) => !ids.has(r.id)), ...rows];
  const pin = (row: string, z: (typeof zones)[number]['z']) => pinOfZone(b, all.find((r) => r.id === row)!, z.dim, z.end);
  const hit = zones.find(({ z, box }) => holes.some((h) => !(box && pin(h.row, z)) && holeTouchesBox(h, z.region)));
  return hit === undefined ? null : hit.box ? boxMoveClear(nameOf(doc, b)) : dovetailMoveClear(nameOf(doc, b));
}

/** Joints on featured parts (spec §4.2): `after` (world part `before` with an angle cut, curve, profile or band added or
 *  changed) has a feature not clear of one of the joint's zones that `before` did not meet THERE (`addedJointHit`, the ONE
 *  decider, `jointOverlap.ts`: zone by zone, keyed by kind, id and zone). Its zone sentence, `dovetailMoveClear` or
 *  `boxMoveClear`; else null. The ONE store helper for these four kinds; `cutZoneRefusal` and `holesZoneRefusal` stay for
 *  cuts and holes. */
function jointClearRefusal(doc: SloydDocument, before: Board, after: Board): string | null {
  const hit = addedJointHit(before, after, doc.bandTypes);
  if (hit === null) return null;
  return hit === 'box' ? boxMoveClear(nameOf(doc, after)) : dovetailMoveClear(nameOf(doc, after));
}

/** A round tenon added or changed (`before` → `after`, world parts) that ADDS a fault to one of the part's rectangular tenons
 *  (apron tenons spec §6: the reverse of `rectTenonFaults`' `end` and `clear`, judged by that ONE decider): its sentence;
 *  else null. A fault the rectangular tenon already had is kept, not blamed on the round one. Faults are compared BY HIT
 *  (`addedRectTenonFaults`' keys: `clear|<what it meets>`), never by kind (code review S3): a tenon already faulted by one
 *  feature must still refuse a new collision with another. */
function rectTenonHit(before: Board, after: Board, meets: string = TENON_MEETS_RECT): string | null {
  for (const t of rectTenonsOf(after)) {
    const added = addedRectTenonFaults(before, after, t.end).map(faultOfKey);
    if (added.includes('end')) return TENON_END_RECT;
    if (added.includes('clear')) return meets;
  }
  return null;
}

/** The fields Add tenon and a tenon edit take (hand-placed tenons spec §3.1): sizes, and each section offset SIGNED, positive
 *  toward the max face, 0 centred (stored as a side flag and inset by `tenonPlace`). */
export interface RectTenonInput {
  length: number; width: number; thickness: number; widthOffset: number; thicknessOffset: number;
  /** Wedge kerfs (through-tenons spec §6.1): all three or none; ABSENT means none, so an edit that omits them removes them. */
  wedges?: RectTenon['wedges']; wedgeDepth?: number; wedgeKerf?: number;
  /** The wedges' picked wood and typed fat end (fu 1053): ABSENT means the part's own and Auto; only beside the wedge keys. */
  wedgeMaterial?: string; wedgeFat?: number;
  /** The haunch (haunched tenons spec §4.3): all three or none, like the wedges; ABSENT means none, so an edit that omits them removes
   *  the haunch (the panel's draft carries a stored one). `haunchInset: 0` is a real value (to the edge). */
  haunchFrom?: RectTenon['haunchFrom']; haunchInset?: number; haunchLength?: number;
  /** Round ends (fu 926): ABSENT means square, like the wedges and the haunch (the panel's draft carries a stored one). */
  ends?: 'round';
  // No drawbore pin keys (drawbore pins spec D8): `setDrawbore` is the pin's one writer, and a tenon edit keeps the stored pin
  // (`keepPin`), so a field edit can never unpin one half of a drawbored joint.
}

/** Add tenon's decision (fu 749: `addRectTenon` and `addRectTenonCheck` both run it, so the readout is the click's) on `doc`
 *  for a new tenon with id `id`: the grown document, the refusal sentence in `addRectTenon`'s order, or null for a stale part
 *  id. Pure. */
function planAddRectTenon(doc: SloydDocument, boardId: string, end: RectTenon['end'], t: RectTenonInput, id: string): SloydDocument | string | null {
  const board = worldParts(doc).find((b) => b.id === boardId);
  if (!board) return null;
  if (leans(board)) return offAxisWords(board, rectTenonLeaning(nameOf(doc, board)));
  if (rectTenonAt(board, end)) return RECT_TENON_END_TAKEN;
  const added = rectTenonOf(board, id, end, t);
  if (!added) return rectTenonFaultText('size');
  const grown = growForTenon(doc, boardId, end, added.length, (b) => [...rectTenonsOf(b), added]);
  if (typeof grown === 'string') return grown;
  const after = worldParts(grown).find((b) => b.id === boardId)!;
  return rectTenonFaultWords(after, rectTenonAt(after, end)!)[0] ?? slotRefusal(doc, board, after) ?? grown;
}

/** Cut to fit's decision (fu 739): the plan, and the slots and kerfs of the part it would fault. Pure. */
function cutToFitOn(doc: SloydDocument, boardId: string, tenonId: string, id: string): CutToFit | string | null {
  const plan = cutToFitPlan(doc, boardId, tenonId, id);
  if (plan === null || typeof plan === 'string') return plan;
  return slotRefusal(doc, worldParts(doc).find((b) => b.id === boardId)!, plan.after) ?? plan;
}

/** Cut to fit's decision for an end with no tenon (fu 1209 (b)): the plan, then what the new end would reach. Pure. */
function cutEndToFitOn(doc: SloydDocument, boardId: string, end: CutFrom, id: string): CutToFit | string | null {
  const plan = cutEndToFitPlan(doc, boardId, end, id);
  if (plan === null || typeof plan === 'string') return plan;
  const before = worldParts(doc).find((b) => b.id === boardId)!;
  return jointClearRefusal(doc, before, plan.after) ?? slotRefusal(doc, before, plan.after) ?? plan;
}

/** The stored tenon for `t` on world part `b` at `end`, or null for a length the grow cannot take (not finite and > 0: the
 *  `size` fault, decided before `resizeEnd` sees it). Every other fault is `rectTenonFaults`' to judge on the grown part. */
function rectTenonOf(b: Board, id: string, end: RectTenon['end'], t: RectTenonInput): RectTenon | null {
  if (!(Number.isFinite(t.length) && t.length > 0)) return null;
  const w = tenonPlace(t.width, t.widthOffset, b.width);
  const th = tenonPlace(t.thickness, t.thicknessOffset, b.thickness);
  return {
    id, end, length: t.length, width: t.width, widthFrom: w.from, widthInset: w.inset, thickness: t.thickness, thicknessFrom: th.from, thicknessInset: th.inset,
    // Each wedge key by name, only when PRESENT (never `undefined`): a wedge-free tenon is byte for byte as before.
    ...(t.wedges !== undefined ? { wedges: t.wedges } : {}),
    ...(t.wedgeDepth !== undefined ? { wedgeDepth: t.wedgeDepth } : {}),
    ...(t.wedgeKerf !== undefined ? { wedgeKerf: t.wedgeKerf } : {}),
    // fu 1053: only on a wedged tenon (a stray key would be malformed on load).
    ...(t.wedges !== undefined && t.wedgeMaterial !== undefined ? { wedgeMaterial: t.wedgeMaterial } : {}),
    ...(t.wedges !== undefined && t.wedgeFat !== undefined ? { wedgeFat: t.wedgeFat } : {}),
    // The haunch group likewise, in RECT_TENON_FIELDS' order; `haunchInset: 0` is kept (`!== undefined`, never truthiness).
    ...(t.haunchFrom !== undefined ? { haunchFrom: t.haunchFrom } : {}),
    ...(t.haunchInset !== undefined ? { haunchInset: t.haunchInset } : {}),
    ...(t.haunchLength !== undefined ? { haunchLength: t.haunchLength } : {}),
    ...(t.ends === 'round' ? { ends: 'round' as const } : {}),
  };
}

/**
 * Fix round 1 (controller ruling): `tenonPlace` is not the identity on a stored placement (a `max` flag of a centred section
 * becomes `min`; a metric inset can drift an ulp), so an edit re-places ONLY a dimension the user changed. Per dimension,
 * when its size is unchanged and the input offset is EXACTLY the stored one's (`tenonOffset`), the stored flag and inset are
 * kept untouched; otherwise `placed`'s (the `tenonPlace` result) stand.
 */
function keepUnchangedPlacement(b: Board, cur: RectTenon, t: RectTenonInput, placed: RectTenon): RectTenon {
  const keepW = t.width === cur.width && t.widthOffset === tenonOffset(cur.width, cur.widthFrom, cur.widthInset, b.width);
  const keepT = t.thickness === cur.thickness && t.thicknessOffset === tenonOffset(cur.thickness, cur.thicknessFrom, cur.thicknessInset, b.thickness);
  return {
    ...placed,
    ...(keepW ? { widthFrom: cur.widthFrom, widthInset: cur.widthInset } : {}),
    ...(keepT ? { thicknessFrom: cur.thicknessFrom, thicknessInset: cur.thicknessInset } : {}),
  };
}

/** `next` with `cur`'s drawbore pin keys (drawbore pins spec D8; a pair's `pinSpacing` too, fu 1063, and its `pinStagger`, fu 1064),
 *  appended in `RECT_TENON_FIELDS`' order (they are its last). */
function keepPin(cur: RectTenon, next: RectTenon): RectTenon {
  return cur.pinDiameter === undefined || cur.pinAt === undefined ? next
    : { ...next, pinDiameter: cur.pinDiameter, pinAt: cur.pinAt, ...(cur.pinOffset !== undefined ? { pinOffset: cur.pinOffset } : {}),
      ...(cur.pinSpacing !== undefined ? { pinSpacing: cur.pinSpacing } : {}), ...(cur.pinStagger !== undefined ? { pinStagger: cur.pinStagger } : {}) };
}

/** The fields Add mortise takes (hand-placed tenons spec §4): the frame and the placement; slopes and twist are never written. */
export type MortiseInput = Pick<Mortise, 'face' | 'from' | 'along' | 'alongFrom' | 'station' | 'acrossFrom' | 'inset' | 'long' | 'short' | 'depth' | 'through'> & {
  /** Round ends (fu 926): `'round'` writes `ends: 'round'`; absent or `null` a square mortise. */
  ends?: 'round' | null;
};
/** The fields a mortise edit takes; every other stored key is copied from the stored mortise. `through: true` makes it a
 *  through mortise (its `depth` dropped); absent makes it blind, taking `depth` (through-tenons spec §6.1). */
export type MortiseEdit = Pick<Mortise, 'station' | 'inset' | 'long' | 'short' | 'depth' | 'through'> & {
  /** Round ends (fu 926): `'round'` sets them, `null` removes them, absent keeps the stored value. */
  ends?: 'round' | null;
  /** The flare (flared mortises spec M15): a number sets it, `null` removes it, absent keeps the stored value (Through on or off too). */
  flare?: number | null;
};

/** The rows of `after` that are not in `before` as they were (by id, values exact): a planner's new or moved rows. */
const newRows = (before: readonly HoleRow[], after: readonly HoleRow[]): HoleRow[] =>
  after.filter((r) => !before.some((o) => o.id === r.id && sameHoleRow(o, r)));

/** The FIRST occurrence per storage target (components spec §4.1): two placements of one stored part must not both send an
 *  edit. Module level so the pure planners below share it with the store. */
function onePerTarget(doc: SloydDocument, ids: Iterable<string>): Set<string> {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const id of ids) {
    const k = storageKey(doc, id) ?? id;
    if (seen.has(k)) continue;
    seen.add(k);
    out.add(id);
  }
  return out;
}

/** The world parts sharing `b`'s storage: its Shape's users, or every placement of its stored part (levelEnds' rule). */
function storageMates(doc: SloydDocument, world: readonly Board[], b: Board): Board[] {
  const key = storageKey(doc, b.id);
  return world.filter((w) => (b.shape !== undefined ? w.shape === b.shape : storageKey(doc, w.id) === key));
}

/**
 * Level the ends on `doc0`, the world part `id` (splayed legs spec §5): the next document, a refusal sentence, or null (no
 * lean, or nothing would change). The button's body, extracted unchanged for the leg follow (fu 436 + 448), which passes
 * `topAt`: each user's top height BEFORE its edit (spec "The top stays where it was"); with it the no-op guard is the
 * follow's own (a follow runs after an edit that changed the leg).
 */
function levelDoc(doc0: SloydDocument, id: string, topAt?: ReadonlyMap<string, number>, meet?: ReadonlyMap<string, readonly [number, number]>):
  SloydDocument | string | null {
  const world = worldParts(doc0);
  const b = world.find((w) => w.id === id);
  if (!b || !tilts(b)) return null; // controller ruling 3: no lean, nothing to level (the button is not shown)
  // Every user (a Shape's) and every placement (one stored part's): length and angle cuts are shared between them.
  const users = storageMates(doc0, world, b);
  // fu 1003 (a), the button (no `topAt`): a SQUARE-SET user whose cuts are level for another lean than it has gets the
  // follow's two inputs measured under THAT lean (`cutLean`, read off its top cut): the top's height and where its axis met
  // it, so a lean edit the follow did not take no longer walks the joint. A turned lean, or a reading that fails, plans as
  // before (the user's ruling: square-set only).
  if (!topAt) {
    const before = users.flatMap((w) => {
      const lean = cutLean(w);
      if (!lean) return [];
      const old = { ...w, lean };
      const y = Math.max(...levelFaces(old).filter((f) => f.up).map((f) => f.y));
      return Number.isFinite(y) ? [[w.id, y, axisAt(old, y)] as const] : [];
    });
    if (before.length > 0) {
      topAt = new Map(before.map(([id, y]) => [id, y]));
      meet = new Map(before.map(([id, , at]) => [id, at]));
    }
  }
  const own = levelPlan(b, doc0.units, { name: nameOf(doc0, b), topAt: topAt?.get(b.id) });
  if (typeof own === 'string') return own;
  // One shared length levels them all only when their pivots stand at one world height (§5).
  const ys = users.map((w) => leanMap(w)!.pivot[1]);
  if (Math.max(...ys) - Math.min(...ys) > 1e-9) {
    const names = displayNames(doc0);
    return levelUsersDisagree([...new Set(users.map((w) => names.get(w.id) ?? w.name))]);
  }
  const plans = new Map<string, LevelPlan>([[b.id, own]]);
  for (const w of users) {
    if (w === b) continue;
    const p = levelPlan(w, doc0.units, { name: nameOf(doc0, w), topAt: topAt?.get(w.id) });
    if (typeof p === 'string') return p; // shared cuts and one pivot height: unreachable, but never half-written
    // The single shared write (ruling 1) relies on every user's own plan agreeing on the length; one that did not
    // would silently leave its foot off the floor. An internal invariant, not user copy: throw.
    if (Math.abs(p.length - own.length) > 1e-9) throw new Error(`levelEnds: user ${w.id} plans length ${p.length}, ${b.id} ${own.length}`);
    plans.set(w.id, p);
  }
  // The follow's `meet`: each user moved across (x, z) so its axis crosses its old top height where it did before the edit.
  if (meet) {
    for (const [uid, p] of plans) {
      const at = meet.get(uid);
      const y = topAt?.get(uid);
      if (!at || y === undefined) continue;
      const w = users.find((x) => x.id === uid)!;
      const now = axisAt({ ...w, length: p.length, position: p.position }, y);
      plans.set(uid, { ...p, position: [p.position[0] + at[0] - now[0], p.position[1], p.position[2] + at[1] - now[1]] });
    }
  }
  if (!topAt && users.every((w) => isLevelled(w, doc0.units))) return null; // inv 4: nothing would change
  // Controller ruling 1: the SHARED fields (length, angle cuts, and the holes and mortises re-anchored with them: angled
  // holes §7, apron tenons spec §6) are written ONCE, through `b` — the Shape carries them to every other user in its own
  // hand (each user's own world cuts would be disagreeing edits across a mirror) — and each storage target's OWN position
  // from its own plan (one per target: placements share it).
  const writes = onePerTarget(doc0, [b.id, ...users.map((w) => w.id)]);
  return mapWorld(doc0, (w) => w.map((x) => {
    if (!writes.has(x.id)) return x;
    const p = plans.get(x.id)!;
    return x.id === b.id
      ? { ...x, length: p.length, position: p.position, angleCuts: p.angleCuts, holes: p.holes, ...(p.mortises ? { mortises: p.mortises } : {}) }
      : { ...x, position: p.position };
  }));
}

/**
 * Level the ends on every part of `ids` (fu 445 (1)): `levelDoc` for each in turn, on the document the previous one left.
 * A part sharing storage with an earlier one (`storageMates`) was levelled with it and is skipped; so is a stale id. The
 * first refusal refuses the whole action (nothing written), named by its part when more than one part leans. Null when
 * nothing would change (inv 4).
 */
function levelMany(doc0: SloydDocument, ids: readonly string[]): SloydDocument | string | null {
  const world0 = worldParts(doc0);
  const leaning = ids.flatMap((id) => world0.filter((w) => w.id === id && tilts(w)));
  let doc = doc0;
  let changed = false;
  const done = new Set<string>();
  for (const b of leaning) {
    if (done.has(b.id)) continue;
    for (const m of storageMates(doc0, world0, b)) done.add(m.id);
    const next = levelDoc(doc, b.id);
    if (typeof next === 'string') return leaning.length > 1 ? levelManyRefusal(nameOf(doc0, b), next) : next;
    if (next === null) continue;
    doc = next;
    changed = true;
  }
  return changed ? doc : null;
}

/** Where a leaning part's axis (`leanMap`'s length direction through its pivot) crosses world height `y`: (x, z). */
function axisAt(b: Board, y: number): [number, number] {
  const m = leanMap(b)!;
  const u = m.applyDir([0, 1, 0]);
  const t = (y - m.pivot[1]) / u[1];
  return [m.pivot[0] + t * u[0], m.pivot[2] + t * u[2]];
}

/**
 * Bore leg sockets on `doc0`'s world part `seatId` (angled holes spec §5): the next document (with `socketPlan`'s note), a
 * refusal sentence, or `{ note }` / null when nothing would change. The button's body, extracted unchanged for the leg follow
 * (fu 436 + 448), which passes `follow` (`socketPlan`'s).
 */
function socketDoc(doc0: SloydDocument, seatId: string, diameter: number, tenonLegs: boolean, follow?: ReadonlyMap<string, string>,
  taper?: number): { doc?: SloydDocument; note?: string } | string | null {
  // Every refusal (sockets, copies, Level the ends' for a leg, tenons that disagree) is decided here, before edit().
  const plan = socketPlan(doc0, seatId, diameter, tenonLegs, follow, taper);
  if (typeof plan === 'string') return plan;
  const world0 = worldParts(doc0);
  const seat = world0.find((b) => b.id === seatId);
  const legs = new Map((plan.legs ?? []).map((l) => [l.id, l.patch]));
  // Dovetails spec §3.6, before edit(): a new socket in a dovetailed seat's zone, and a tenon fitted to a dovetailed leg.
  if (seat) {
    const zone = holesZoneRefusal(doc0, seat, newRows(seat.holes, plan.holes));
    if (zone) return zone;
    const slot = slotRefusal(doc0, seat, { ...seat, holes: plan.holes }); // splined miters spec §4
    if (slot) return slot;
  }
  for (const [id, patch] of legs) {
    const leg = world0.find((b) => b.id === id);
    if (leg && 'tenons' in patch && hasDovetails(leg)) return dovetailRemoveFirst(nameOf(doc0, leg));
    if (leg && 'tenons' in patch && fingerSets(leg).length > 0) return boxRemoveFirst(nameOf(doc0, leg));
    const slot = leg ? slotRefusal(doc0, leg, { ...leg, ...patch }) : null; // splined miters spec §4: a fitted tenon
    if (slot) return slot;
  }
  // inv 4: every leg already has its socket (and, tenoning, its fitted tenon)
  if (!seat || (plan.holes === seat.holes && legs.size === 0)) return plan.note ? { note: plan.note } : null;
  // ONE write through this copy (levelEnds' ruling 1): the rows are shared by every copy, and socketPlan has judged
  // that every copy would store the same ones; each leg patch is one per storage target, a Shape's shared fields once.
  const holes = plan.holes;
  const doc = mapWorld(doc0, (w) => w.map((b) => (b.id === seatId ? (holes === b.holes ? b : { ...b, holes })
    : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
  return plan.note ? { doc, note: plan.note } : { doc };
}

/** What a shape-mate's patch may carry (fu 672, inv 45): only the fields that move its min corner. */
const MATE_KEYS = ['posture', 'length', 'width', 'thickness'] as const satisfies readonly (keyof Board)[];
/** fu 1002: a patch's OWN fields (`LINK_FIELDS`), for a later target of a Shape another target already writes. */
function ownPatch(patch: Partial<Board>): Partial<Board> {
  const out: Partial<Board> = {};
  for (const k of Object.keys(patch) as (keyof Board)[]) if (LINK_FIELDS[k] === 'own') (out as Record<string, unknown>)[k] = patch[k];
  return out;
}
function mateOnly(shared: Partial<Board>): Partial<Board> {
  const out: Partial<Board> = {};
  for (const k of MATE_KEYS) if (shared[k] !== undefined) (out as Record<string, unknown>)[k] = shared[k];
  return out;
}

/**
 * The LEG FOLLOW (fu 436 + 448, `docs/superpowers/specs/2026-12-09-sloyd-leg-follow-design.md`): `after` (a lean or section
 * edit of the world parts `ids`, applied to `before`) with every edited leg that was LEVELLED ON THE FLOOR before re-levelled
 * at its old top height, every socket it HAD before re-bored into the same row, and every pin of its round tenons that the edit
 * broke re-pinned (`followPins`, fu 1113). A follow that would refuse is SKIPPED
 * (never refuses the edit; the panels' stale notes say it). Pure; the caller writes the result in the edit's own `edit()`.
 * fu 1119 (`docs/superpowers/specs/2026-12-18-sloyd-seat-follow-design.md`): an edited SEAT (a part whose width, thickness or
 * length changed and that carried, before the edit, a socket of some leg) re-bores EVERY socket it had, the legs staying where
 * they are, and its pins are re-pinned kept on the leg (`followSocketPins`, fu 1118).
 */
/**
 * fu 1120 (b): the WORLD part ids an edit's items stand for, for `followLegs` (which reads world part ids only): a part's own id,
 * and every part under an assembly instance's path (`isCovered`), in `worldParts` order. Every copy of a shared definition is
 * reached by the follow itself (`storageMates`).
 */
function worldIdsUnder(doc: SloydDocument, ids: Iterable<string>): string[] {
  const set = new Set(ids);
  return worldParts(doc).filter((b) => isCovered(b.id, set)).map((b) => b.id);
}

function followLegs(before: SloydDocument, after: SloydDocument, ids: Iterable<string>, seatsOnly = false, carryLegs = seatsOnly): SloydDocument {
  // Inv 4: an edit that changed nothing follows nothing (the store pushes no entry for the SAME document).
  if (after === before) return after;
  const world0 = worldParts(before);
  const byId = new Map(world0.map((b) => [b.id, b]));
  const now = new Map(worldParts(after).map((b) => [b.id, b]));
  /** The edit changed what the follow reads: the lean, or the section (a re-picked equal value changes nothing). */
  const changed = (b: Board) => {
    const a = now.get(b.id);
    return !!a && (a.width !== b.width || a.thickness !== b.thickness || JSON.stringify(a.lean) !== JSON.stringify(b.lean));
  };
  /** Row `row` of `seat` still serves `leg` as the edit left them both (a reflection flips its features' flags, inv 44), and a
   *  FITTED tenon is still fitted (fu 1120 (b) final review: a move exactly along parallel legs' axis keeps every row coaxial,
   *  `isSocketOf` is coaxial only, but leaves the tenon short of the seat's top). */
  const holds = (seat: Board, row: HoleRow, leg: Board) => {
    const s1 = now.get(seat.id), row1 = s1?.holes.find((r) => r.id === row.id), leg1 = now.get(leg.id);
    return !!s1 && !!row1 && !!leg1 && isSocketOf(s1, row1, leg1)
      && (!fittedTop(seat, leg, row.diameter, before.units, row.taper) || fittedTop(s1, leg1, row1.diameter, after.units, row1.taper));
  };
  const edited = new Map<string, Board>();
  // fu 1120 (b): `seatsOnly` (an assembly's turn or mirror) follows seats alone: a reflection changes a leaning leg's WORLD lean
  // without any lean edit. A leg's own Turn re-expresses its lean (fu 1120 (c) D1), so it is a lean change here; a linked part's
  // own mirror (`mirrorLinkedPart`) passes `seatsOnly` false, so a mirrored leg follows too (D2).
  if (!seatsOnly) for (const id of ids) {
    const b = byId.get(id);
    if (b && changed(b)) for (const w of storageMates(before, world0, b)) edited.set(w.id, w);
  }
  // fu 1120 (c) D2 (reverses fu 1117 D4): a leg PLACED anew (its world position changed, its lean and section not) whose
  // BEFORE pairing broke is re-bored with its seat in this edit, as the button would. Its own set: never levelled (a level is
  // the lean's), no mates (position is an own field), and its pins kept on the LEG (`followSocketPins`, as the button).
  const moved = new Map<string, Board>();
  if (!seatsOnly) for (const id of ids) {
    const b = byId.get(id), a = now.get(id);
    if (!b || !a || edited.has(id) || changed(b) || a.position.every((v, i) => v === b.position[i])) continue;
    if (world0.some((seat) => !leans(seat) && seat.holes.some((row) => isSocketOf(seat, row, b) && !holds(seat, row, b)))) moved.set(id, b);
  }
  // fu 1120 (c) residue (`docs/superpowers/specs/2026-12-19-sloyd-assembly-legs-design.md` D1): an assembly's turn or mirror
  // (`seatsOnly`) carries its LEGS too, as moved legs whose BEFORE pairing broke: never levelled (the op is rigid and keeps every
  // foot on the floor) and never `edited` (a reflected leg's world lean is no lean edit: re-levelled at its old top it would be
  // dragged back under its old corner). Their re-bored rows' pins are re-planned along the tenon pin's world line (D3, `lineRows`).
  if (seatsOnly && carryLegs) for (const id of [...ids]) {
    const b = byId.get(id);
    if (!b || !tilts(b) || !now.has(id) || legJointsKept(before, after, id)) continue;
    if (world0.some((seat) => !leans(seat) && seat.holes.some((row) => isSocketOf(seat, row, b) && !holds(seat, row, b)))) moved.set(id, b);
  }
  // fu 1119: an edited seat. Its length counts too (a leg's does not): each of the three moves a face of the seat off the legs.
  // fu 1117: and its place and turn (world `position`, `rotation`): the follow re-bores by the BEFORE pairing, so
  // each row, and its pin, stays with the leg it served (the button alone re-pairs by place: a 90° turn scrambles the pins).
  const resized = (b: Board) => {
    const a = now.get(b.id);
    return !!a && (changed(b) || a.length !== b.length || a.rotation !== b.rotation
      || a.position.some((v, i) => v !== b.position[i])
      // fu 1120 (b): and a reflection (an assembly's mirror, a linked part's own), which may move no min corner and turn nothing.
      || sideAt(before, b.id) !== sideAt(after, b.id));
  };
  const seats = new Set<string>();
  /** fu 1119: the socket rows an edited seat's follow re-bores; its pin follow touches only these (final review). */
  const seatRows = new Set<string>();
  /** fu 1120 (c) residue D3: the rows an assembly op's moved legs were re-bored into; their pins take the leg's pin line. */
  const lineRows = new Set<string>();
  /** fu 1120 (c) residue D2: each carried leg and the row it must stand in once the follow is done. */
  const carried: [leg: string, seat: string, row: string][] = [];
  for (const id of ids) {
    const b = byId.get(id);
    if (!b || leans(b) || b.holes.length === 0 || !resized(b)) continue;
    if (!b.holes.some((row) => world0.some((leg) => isSocketOf(b, row, leg)))) continue;
    // fu 1120 (b): a seat only PLACED anew (moved, turned or reflected; its size unchanged) follows only when a pairing broke
    // (`holds`): a seat moved rigidly with its legs (the whole stool grouped and turned) keeps every row on its leg, so nothing re-bores.
    const a = now.get(b.id)!;
    if (!changed(b) && a.length === b.length && b.holes.every((row) => world0.every((leg) => !isSocketOf(b, row, leg) || holds(b, row, leg)))) continue;
    for (const w of storageMates(before, world0, b)) seats.add(w.id);
  }
  if (edited.size === 0 && seats.size === 0 && moved.size === 0) return after;
  let doc = after;
  // Level: one call per storage target, every user at its own old top (its highest level up face, the top cut's).
  const levelled = [...edited.values()].filter(levelledOnFloor);
  const topAt = new Map(levelled.map((w) => [w.id, Math.max(...levelFaces(w).filter((f) => f.up).map((f) => f.y))]));
  // And where its axis met that height (spec "The top stays where it was"): a lean turns about the stock's top, above the cut,
  // so without this the joint with the seat would walk on every lean edit.
  const meet = new Map(levelled.map((w) => [w.id, axisAt(w, topAt.get(w.id)!)] as const));
  const done = new Set<string>();
  for (const w of levelled) {
    if (done.has(w.id)) continue;
    for (const m of storageMates(before, world0, w)) done.add(m.id);
    const r = levelDoc(doc, w.id, topAt, meet);
    if (r !== null && typeof r !== 'string') doc = r;
  }
  // Sockets: the BEFORE pairing, grouped per seat storage (every copy's legs in one plan, so the copies are compared whole).
  const groups = new Map<string, { seat: string; follow: Map<string, string>; diameters: number[]; tapers: (number | undefined)[]; fitted: boolean[]; rows: string[]; lines: string[]; carried: [string, string, string][] }>();
  for (const seat of world0) {
    if (leans(seat) || seat.holes.length === 0) continue;
    // An edited seat follows every leg it had a socket of; another seat, only the edited and moved legs.
    const legs = seats.has(seat.id) ? world0 : [...edited.values(), ...moved.values()];
    for (const row of seat.holes) {
      for (const leg of legs) {
        if (!isSocketOf(seat, row, leg)) continue;
        const key = seat.shape ?? storageKey(before, seat.id) ?? seat.id;
        const g = groups.get(key) ?? { seat: seat.id, follow: new Map<string, string>(), diameters: [], tapers: [], fitted: [], rows: [], lines: [], carried: [] };
        if (seats.has(seat.id) || moved.has(leg.id)) g.rows.push(row.id);
        if (seatsOnly && moved.has(leg.id)) { g.lines.push(row.id); g.carried.push([leg.id, seat.id, row.id]); }
        g.follow.set(leg.id, row.id);
        g.diameters.push(row.diameter);
        g.tapers.push(row.taper);
        g.fitted.push(fittedTop(seat, leg, row.diameter, before.units, row.taper));
        groups.set(key, g);
      }
    }
  }
  for (const g of groups.values()) {
    if (g.diameters.some((d) => Math.abs(d - g.diameters[0]!) > 1e-9)) continue; // one diameter per seat (spec)
    if (g.tapers.some((t) => t !== g.tapers[0])) continue; // and one taper (fu 449)
    // A FITTED top tenon (Tenon the legs' own) is re-fitted with its socket; a hand-typed one, or a mix, is left alone.
    const r = socketDoc(doc, g.seat, g.diameters[0]!, g.fitted.every((f) => f), g.follow, g.tapers[0]);
    // fu 1120 (b) final review: a REFUSED group's pins are not followed. Its rows keep their stored sides: they are shared by
    // every copy of the seat, so a remap there would break the copy that did not move. A re-bore with nothing to change still
    // re-pins (a frame may change with every row in place).
    if (typeof r === 'string') continue;
    if (r !== null && r.doc) doc = r.doc;
    for (const id of g.rows) seatRows.add(id);
    for (const id of g.lines) lineRows.add(id);
    carried.push(...g.carried);
  }
  // Pins (fu 1113): every round-tenon joint of an edited leg that the edit broke is re-pinned with its old pin; skipped as above.
  doc = followPins(before, doc, edited.keys());
  // fu 1119: an edited seat's pins, kept on the leg, as Bore leg sockets again re-pins them (fu 1118); fu 1120 (c): a moved leg's too.
  const out = seatRows.size > 0 ? followSocketPins(before, doc, seatRows, lineRows) : doc;
  // fu 1120 (c) residue D2 (review finding 1): an assembly op carries its legs whole or not at all. A carried leg not standing in its
  // row, or a pin of one not pinned again, would leave it seated and misaligned where the plain op leaves it stale (the button's to
  // mend): then the follow runs again without the legs (fu 1120 (b)'s seats-only follow), and the op is written as before.
  if (carried.length > 0) {
    const w1 = new Map(worldParts(out).map((b) => [b.id, b]));
    const stands = carried.every(([l, s, r]) => { const seat = w1.get(s), leg = w1.get(l), row = seat?.holes.find((x) => x.id === r); return !!seat && !!leg && !!row && isSocketOf(seat, row, leg); });
    if (!stands || !lineJointsHeld(before, out, lineRows)) return followLegs(before, after, ids, seatsOnly, false);
  }
  return out;
}

export const useStore = create<StoreState>((set, get) => {
  /**
   * The ONE place a new selection is written. `selectBoard`, `toggleSelected`,
   * `selectAll` and `edit()`'s selection callback all route through it. It and
   * `guideSelectionPatch` below are a PAIR, and the pair is invariant 42's ONE
   * writer: a selection is parts OR guides (selectable-guides spec §3.2), so a
   * NON-EMPTY part selection clears the guides here. An EMPTY one leaves them
   * alone: the store re-asserts an empty part selection internally (applyHidden,
   * restore, deleteBoards, openAssembly, edit()'s callbacks), and that must not
   * wipe a guide selection. The user's "select nothing" is `selectBoard(null)`,
   * which clears both explicitly.
   *
   * It carries invariant 24's retargeting rule, applied to a SET: the Move
   * tool's grab candidates are the selected parts' points, so a held grab
   * survives exactly when its owner is still selected. One helper rather than
   * the rule restated at four call sites — a rule written out four times is a
   * rule that holds in three places after the next edit.
   *
   * It does NOT touch `tapeAnchor` or `tapeHover`, and that is a PROHIBITION
   * (see edit()'s comment): the tape has no selected-board restriction.
   *
   * It also keeps only direct children of the open assembly (`open`, default the
   * store's `openPath`) and drops hidden ids: a hidden part is never selected. `hidden` is
   * passed explicitly only by callers about to write a NEW hidden set in the
   * same `set()`; otherwise the current set is read.
   */
  const selectionPatch = (
    ids: string[],
    hidden: readonly string[] = get().hiddenIds,
    open: string | null = get().openPath,
  ): { selectedIds: string[]; selectedGuideIds?: string[]; selectedDimension?: null; grabbed?: null; stretchGuide?: null } => {
    const held = get().grabbed;
    // Filtered HERE, in the one writer (invariants 42, 43): only direct
    // children of the open assembly (assemblies spec §3.2), never anything
    // hidden or under a hidden assembly. Same array when nothing is dropped.
    const hiddenSet = new Set(hidden);
    const kept = ids.filter((id) => parentPath(id) === open && !isCovered(id, hiddenSet));
    const selectedIds = kept.length === ids.length ? ids : kept;
    // A grab survives while its owner is selected OR under a selected assembly.
    const before = get().selectedIds;
    const changed = before.length !== selectedIds.length || before.some((id, i) => id !== selectedIds[i]);
    return {
      selectedIds,
      // The kinds never mix (spec §3.2). Written only when there is something to clear, so a re-assertion is not a fresh array.
      ...(selectedIds.length > 0 && get().selectedGuideIds.length > 0 ? { selectedGuideIds: [] } : {}),
      ...(selectedIds.length > 0 && get().selectedDimension !== null ? { selectedDimension: null } : {}),
      ...(held && !isCovered(held.owner.id, new Set(selectedIds)) ? { grabbed: null } : {}),
      // The stretch guide belongs to a selection (spec §8): drop it when the selection changes, not when it is re-asserted.
      ...(changed && get().stretchGuide ? { stretchGuide: null } : {}),
    };
  };

  /**
   * The guide half of the ONE selection writer (with `selectionPatch`, invariant 42; selectable-guides spec §3.2). Keeps
   * ids that name a guide of `guides` and are not hidden (inv 43's rule, applied HERE and not by callers), once each, in
   * order. A guide has no assembly level, so `openPath` filters nothing and is left alone. A NON-EMPTY result clears the
   * part selection with everything a part-selection change carries (`selectionPatch([])`: the `grabbed` drop, the
   * `stretchGuide` drop); an empty one touches only the guides. Never touches `tapeAnchor`/`tapeHover` (inv 24's
   * prohibition, inherited from selectionPatch).
   */
  const guideSelectionPatch = (
    ids: readonly string[],
    hiddenGuides: readonly string[] = get().hiddenGuideIds,
    guides: readonly Guide[] = get().doc.guides,
  ): { selectedGuideIds: string[]; selectedIds?: string[]; selectedDimension?: null; grabbed?: null; stretchGuide?: null } => {
    const known = new Set(guides.map((g) => g.id));
    const hidden = new Set(hiddenGuides);
    const selectedGuideIds = [...new Set(ids)].filter((id) => known.has(id) && !hidden.has(id));
    return selectedGuideIds.length > 0 ? { ...selectionPatch([]), selectedGuideIds, selectedDimension: null } : { selectedGuideIds };
  };

  /** `id` while `doc` draws that dimension with `hidden` hidden (fu 618), else null. */
  const keptDimension = (id: string | null, doc: SloydDocument, hidden: readonly string[]): string | null => {
    if (id === null) return null;
    const d = doc.dimensions.find((x) => x.id === id);
    return d && dimensionShown(worldParts(doc), d, new Set(hidden)) ? id : null;
  };

  /** The guide selection kept to the guides of `doc` (an edit, undo or redo may remove one): the SAME array when nothing
   *  goes, so an edit that removes no selected guide writes nothing new. */
  const survivingGuides = (doc: SloydDocument): string[] => {
    const before = get().selectedGuideIds;
    if (before.length === 0) return before;
    const known = new Set(doc.guides.map((g) => g.id));
    const kept = before.filter((id) => known.has(id));
    return kept.length === before.length ? before : kept;
  };

  /** `ids` kept to the guides of `doc`: the SAME array when nothing goes. */
  const keptGuides = (ids: string[], doc: SloydDocument): string[] => {
    if (ids.length === 0) return ids;
    const known = new Set(doc.guides.map((g) => g.id));
    const kept = ids.filter((id) => known.has(id));
    return kept.length === ids.length ? ids : kept;
  };

  /** Exploded view = read-only (plans-sheet spec §4.2). Every action that touches state around edit() refuses at entry. */
  const readOnly = () => get().explode > 0;
  /** Invariant 24 for a guide that is going or moving: the two clauses removeGuides and moveGuideLine share, so they
   *  cannot drift apart. Call before the edit. */
  const dropHeldOwnedBy = (id: string) => {
    // Invariant 24, the clause `grabbed` does not need: an anchor CAN be
    // guide-owned, and nothing disables the guides list while the tape is
    // anchored, so deleting the guide you are measuring from is one click
    // away. Unlike dropHeldIfGone this may sit on either side of the edit —
    // the guide id is equally gone before and after — but it is written
    // before it to match every other guard in this file.
    if (ownedByGuide(get().tapeAnchor, id)) {
      set({ tapeAnchor: null, tapeAxis: null });
    }
    // The same clause for the latched hover, and it is NOT symmetry: a guide
    // is a snap candidate like any other, so "anchor on a board, measure to
    // an existing guide, type an offset" is an ordinary gesture — and the
    // guides list stays live throughout it, so deleting the guide being
    // measured TO is as reachable as deleting the one being measured FROM.
    // Narrowed to this guide: removing a different one must not break the
    // latch.
    if (ownedByGuide(get().tapeHover, id)) {
      set({ tapeHover: null });
    }
  };

  /** Two hole lists with the same rows in the same order, ids included (a stretcher plan's no-op test, inv 4). */
  const sameRows = (a: readonly HoleRow[], b: readonly HoleRow[]) =>
    a.length === b.length && a.every((r, i) => r.id === b[i]!.id && sameHoleRow(r, b[i]!));

  /**
   * Apply an edit as a new document, pushing the previous one onto the undo
   * stack. Every mutating action funnels through here — that is what keeps
   * undo correct without any per-action bookkeeping.
   */

  const edit = (
    fn: (doc: SloydDocument) => SloydDocument,
    selection?: (doc: SloydDocument) => string[],
    opts?: { viewsOnly?: true },
  ) => {
    // Read-only while exploded (plans-sheet spec §4.2). The inv 47 carve-out (saved-views spec §3): ONLY `editViews`
    // passes `viewsOnly`, and it writes only `views` — no part moves, so the exploded gate has nothing to protect.
    if (get().explode > 0 && !opts?.viewsOnly) return;
    const { doc, past, future, gesturing, gestureSnapshotTaken } = get();
    // Custom materials (spec §2.3): a document carries exactly what it uses. The SAME object when nothing
    // was unused, so the no-op test below still sees an unchanged document.
    // A same-part dimension turns with its part (placed-dimensions ruling 17): one place, so no turning path can miss it.
    // Hardware from holes (spec §3.5): a link never outlives its row, whatever removed it. The SAME object when nothing dangles.
    // A NEW marked, unpriced hardware type takes the browser's remembered price (fu 1032): in the funnel, so every creator is one undo entry.
    const next = withRememberedHardware(doc, pruneHardwareLinks(pruneMaterials(turnDimensions(doc, fn(doc)))), get().rememberedHardware);

    // The function changed nothing (the SAME document object): an undo entry
    // for it would undo to nothing (invariant 4), so push none and take no
    // gesture snapshot. A selection the caller asked for still applies. The top
    // of `past` is untouched, so a hide run in progress carries on (applyHidden).
    if (next === doc) {
      if (selection) set(selectionPatch(selection(next)));
      return;
    }
    // A non-finite number is refused whole, nothing written (code review R4): JSON stores it as `null` and the loader
    // then refuses the project. Typed text cannot produce one (parseLength); this catches a computed one.
    if (!allFinite(next)) {
      console.error('Sloyd: an edit produced a number that is not finite; it was not applied.');
      return;
    }
    // A size limit (code review R7, D3, the user's ruling 2026-11-23): the loader refuses a project past one, so an edit that
    // would cross one is refused whole, before any snapshot (inv 4), and says why — Sloyd never saves what it cannot open.
    const capped = capFault(next);
    if (capped) {
      set({ capRefused: capEditSentence(capped) });
      return;
    }

    let nextPast = past;
    let nextFuture = future;
    let takeSnapshot = false;
    if (!gesturing || !gestureSnapshotTaken) {
      nextPast = [...past, { doc, hiddenIds: get().hiddenIds, hiddenGuideIds: get().hiddenGuideIds }].slice(-HISTORY_LIMIT);
      nextFuture = [];
      takeSnapshot = gesturing;
    }

    // Invariant 24's retargeting rule, for edits that move the selection
    // (addBoard and duplicateBoards select what they create through this
    // callback). The rule itself lives in selectionPatch: a held grab
    // survives exactly when its owner is still among the resulting
    // selection. An edit that carries no `selection` moves the selection
    // nowhere, so it has nothing to invalidate — reaching further would also
    // silently repair a mismatch that `commitSnapMove`'s guard is meant to
    // expose rather than paper over.
    //
    // `tapeAnchor` is DELIBERATELY NOT dropped here, and this is a prohibition
    // rather than an omission (design §4.2). Everything above is an argument
    // about the SELECTED parts: the Move tool offers only their points as
    // grab candidates, so a selection that moves elsewhere means the user
    // retargeted the tool. The Tape tool has no such restriction — it anchors
    // on any board or guide, and measuring from one board to another is most
    // of what it exists for, so clearing the anchor when the selection moves
    // would break the tool invisibly. Note addBoard reaches here, so "measure
    // from this board to the one I am about to add" is a live path.
    // `tapeHover` is not dropped here either, for the identical reason.
    // Pinned by tests in store.test.ts; adding `tapeAnchor: null` to
    // selectionPatch is exactly what they exist to catch.
    set({
      doc: next,
      past: nextPast,
      future: nextFuture,
      ...(takeSnapshot ? { gestureSnapshotTaken: true } : {}),
      // A selected guide the edit removed is no longer selected (selectable-guides spec §3.4). Before the part patch, which
      // clears the guides outright when the edit selects parts.
      selectedGuideIds: survivingGuides(next),
      selectedDimension: keptDimension(get().selectedDimension, next, get().hiddenIds),
      // A hidden guide the edit removed (removeGuides, clearGuides) is no longer hidden; the entry above keeps the set
      // from before, so its undo hides it again (inv 43's reconcile, spec §3.4).
      hiddenGuideIds: keptGuides(get().hiddenGuideIds, next),
      ...(selection ? selectionPatch(selection(next)) : {}),
      ...(get().capRefused !== null ? { capRefused: null } : {}),
    });
  };

  /** The ONE writer of `doc.views` (saved-views spec §3): refused mid-gesture, allowed while exploded; `fn` returns the SAME array for a no-op. */
  const editViews = (fn: (views: SavedView[]) => SavedView[]): boolean => {
    if (get().gesturing) return false;
    edit((d) => { const v = fn(d.views); return v === d.views ? d : { ...d, views: v }; }, undefined, { viewsOnly: true });
    return true;
  };

  /** The undo entry the current run of eye toggles pushed, held by identity (see applyHidden). */
  let hideRunEntry: HistoryEntry | null = null;

  /**
   * The ONE writer of `hiddenIds` (hide/unhide spec §2.1) AND of `hiddenGuideIds`
   * (selectable-guides spec §3.4): `next` the parts, `nextGuides` the guides
   * (default: unchanged). Never runs edit() and never replaces `doc`: the entry
   * it pushes holds the SAME document object. Part and guide toggles share ONE
   * run; the run is back at its start only when BOTH sets are.
   *
   * Refused while a gesture is open. A hide pushes its own entry, so inside a
   * gesture it would land between the gesture's lazy snapshot (invariant 4) and
   * its later frames, and the drag's tail would undo with the hide. Reading
   * `gesturing` inside an action is allowed; subscribing to it is not
   * (invariant 34).
   *
   * Pushes nothing when the set does not change (invariant 4: no entry that
   * undoes to nothing), and consecutive toggles share one entry (fu 214). Never touches tapeAnchor/tapeHover (invariant 24's
   * prohibition): hiding moves nothing — a guide hide included (do NOT reach for `dropHeldOwnedBy` here).
   *
   * Both selections lose what is newly hidden, each through its half of the ONE writer (inv 42), handed the NEW set.
   */
  const applyHidden = (next: string[], nextGuides: string[] = get().hiddenGuideIds, history = true) => {
    const { doc, hiddenIds, hiddenGuideIds, past, selectedIds, selectedGuideIds, gesturing } = get();
    if (gesturing) return;
    const exists = itemPaths(doc);
    const clean = [...new Set(next)].filter((id) => exists.has(id));
    const guides = new Set(doc.guides.map((g) => g.id));
    const cleanGuides = [...new Set(nextGuides)].filter((id) => guides.has(id));
    const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id));
    if (same(clean, hiddenIds) && same(cleanGuides, hiddenGuideIds)) return;
    // Only when a guide is selected: an empty guide selection stays the SAME array.
    const guidePatch = {
      selectedDimension: keptDimension(get().selectedDimension, doc, clean),
      ...(selectedGuideIds.length > 0 ? guideSelectionPatch(selectedGuideIds, cleanGuides) : {}),
    };
    // Views out (fu 541): the capture loop's hide is not an edit, so it writes the sets and the selection through the same
    // writers and leaves `past`, `future` and the hide run alone (still the ONE gate, inv 43).
    if (!history) {
      set({ hiddenIds: clean, hiddenGuideIds: cleanGuides, ...guidePatch, ...selectionPatch(selectedIds, clean) });
      return;
    }
    // Consecutive toggles share ONE entry (fu 214, ruled): while the top of
    // `past` is still the entry this run pushed, a further toggle only moves
    // `hiddenIds`; the entry keeps the set from before the run. An edit or a
    // gesture snapshot pushes, so the top changes; undo and redo clear
    // `hideRunEntry` outright (a later entry's undo would otherwise leave the
    // run's entry on top again and wrongly continue it). A run that
    // lands back on its starting set leaves nothing to undo, so its entry goes
    // (invariant 4).
    const top = past[past.length - 1];
    if (top !== undefined && top === hideRunEntry) {
      const restored = same(top.hiddenIds, clean) && same(top.hiddenGuideIds, cleanGuides);
      set({
        hiddenIds: clean,
        hiddenGuideIds: cleanGuides,
        past: restored ? past.slice(0, -1) : past,
        future: [],
        ...guidePatch,
        ...selectionPatch(selectedIds, clean),
      });
      return;
    }
    const entry: HistoryEntry = { doc, hiddenIds, hiddenGuideIds };
    hideRunEntry = entry;
    set({
      hiddenIds: clean,
      hiddenGuideIds: cleanGuides,
      past: [...past, entry].slice(-HISTORY_LIMIT),
      future: [],
      ...guidePatch,
      ...selectionPatch(selectedIds, clean),
    });
  };

  /**
   * What undo and redo both restore from an entry: its document, its hidden sets
   * (parts filtered to that document's parts, guides to its guides), and a
   * selection reconciled with both through the ONE writer's two halves, so a redo
   * that re-hides a selected part or guide deselects it (and drops a grab it owned).
   *
   * Held points: an entry whose document is a DIFFERENT object is a wholesale
   * rewrite, so grabbed / tapeAnchor / tapeHover / tapeAxis clear unconditionally
   * (invariant 24, the reasoning at replaceDocument). An entry holding the SAME
   * object, the undo of a hide or show, moved nothing, so they are kept.
   * Otherwise Ctrl+Z after a hide would drop a measurement the hide itself was
   * forbidden to drop.
   *
   * A grab captured a world position; an undo can move the board out from under
   * it, and committing would then apply a wrong delta. The tape anchor captured
   * one for the same reason and goes with it, and so does the latched hover,
   * whose owner an undo can equally remove. See replaceDocument for why blanket
   * is right for these and not elsewhere.
   *
   * INVARIANT 34: `gesturing`/`gestureSnapshotTaken` deliberately do NOT join
   * this list. A gesture belongs to the component that opened it and an undo
   * does not end it; clearing them here would split one focused field's gesture
   * in half after a Ctrl+Z. Their reset lives in replaceDocument only.
   */
  const restore = (entry: HistoryEntry, current: SloydDocument, selectedIds: string[]) => {
    const exists = itemPaths(entry.doc);
    const hidden = entry.hiddenIds.filter((id) => exists.has(id));
    const hiddenGuides = keptGuides(entry.hiddenGuideIds, entry.doc);
    const surviving = selectedIds.filter((id) => exists.has(id));
    // The deepest open level that still exists (assemblies spec §3.1).
    let open = get().openPath;
    while (open !== null && !instanceAt(entry.doc, open)) open = parentPath(open);
    return {
      doc: entry.doc,
      hiddenIds: hidden,
      hiddenGuideIds: hiddenGuides,
      openPath: open,
      selectedDimension: keptDimension(get().selectedDimension, entry.doc, hidden),
      // Selection is never undone; a guide the entry's document lacks, or that it hides, just drops (selectable-guides
      // spec §3.4). Before the part patch, which wins on `selectedIds` (the kinds never mix, so the two agree).
      ...(get().selectedGuideIds.length > 0
        ? guideSelectionPatch(get().selectedGuideIds, hiddenGuides, entry.doc.guides)
        : {}),
      ...selectionPatch(surviving.length === selectedIds.length ? selectedIds : surviving, hidden, open),
      ...(entry.doc === current ? {} : { grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null }),
      // fu 1126: an undo or redo hides the Move tool's refusal for good (a redo can return to the very document it was raised on).
      moveNotice: null,
    };
  };

  /**
   * Invariant 24 for all THREE held points — and no longer only for cut edits:
   * updateBoard calls this too, because a board patch that moves no point
   * (a rename) must not drop a latched hover.
   *
   * A grab holds a WORLD POSITION captured at grab time, so anything that can
   * move or destroy the feature under it must drop it. Cut edits reach that
   * bar as soon as a shoulder is grabbable: removeCut can delete the point
   * being carried and updateCut can move it, after which commitSnapMove would
   * apply a delta derived from a position that describes nothing.
   *
   * They do not go through updateBoard (invariant 2 — a cut changes no extent,
   * so reorienting on a cut change would be a no-op pivot), so they do not
   * inherit its conditional clear and need this instead.
   *
   * Precise rather than blanket: the grab survives iff the point it holds is
   * still among that board's snap points after the edit. A box-lattice point
   * usually survives a cut edit — a mid-face dado touches no box point — but
   * not always: `boardSnapPoints` filters through `stockProbe` too, so a cut
   * pulled flush with a board's end can consume a corner's own stock, and a
   * grab on that corner is correctly dropped right along with a grab on a
   * shoulder. "Only the joinery changed" does not imply the position is
   * untouched — it implies the position is untouched UNLESS the joinery
   * change removed the stock the held point sits on. Exact === on the
   * coordinates is correct here for invariant 18's reason — both sides come
   * from the same arithmetic over the same stored values, so an unmoved
   * point holds identical doubles, and nothing computes a difference on the
   * way in.
   *
   * Call AFTER edit(), so `get().doc` is the post-edit document. Unlike
   * removeGuides' clear — which may sit on either side of its edit, because
   * the guide id is gone either way — this one MUST come after: the whole
   * question it asks is what the board offers once the edit has landed.
   *
   * The guide-points round added `tapeAnchor` as invariant 24's second
   * instance and `tapeHover` as its third — a latched hover holds a captured
   * world position for as long as the anchor lives, so it sits on a dado
   * shoulder for exactly the reason the other two do. One helper over all
   * three rather than a second copy: two
   * functions computing snapPointsFor(board) and comparing with sameSnapPoint
   * are two places for a future rule to disagree (follow-up 113). The
   * board-id guard (`heldBoard`) makes a guide-owned anchor on no part fall
   * through untouched, which is correct — a cut edit cannot affect a guide.
   *
   * KEEPS THE ORIGINAL'S GUARD-FIRST SHAPE. snapPointsFor builds the cell grid
   * for a cut board, and these three actions fire on every ordinary edit in
   * the Cuts panel — so the overwhelmingly common case (nothing held at all)
   * must return before any of that runs, exactly as dropGrabIfGone did.
   */
  /**
   * Group and Ungroup change ids but move nothing, so the hidden set and the
   * tape's held points are RE-KEYED, never dropped (assemblies spec §5.4,
   * invariant 43's argument). `grabbed` is not re-keyed: the selection changes,
   * and selectionPatch drops it by the retargeting rule.
   */
  const rekeyHeld = (rekey: Rekey, lift: Lift = () => null) => {
    const { hiddenIds, tapeAnchor, tapeHover } = get();
    // A board owner's id, a face hit's `board`; a stepped anchor's base the same way (spec §4.2).
    const rekeyOwner = (p: SnapPoint): SnapPoint =>
      p.owner.type === 'board' ? { ...p, owner: { ...p.owner, id: rekey(p.owner.id) } }
        : p.owner.board !== undefined ? { ...p, owner: { ...p.owner, board: rekey(p.owner.board) } } : p;
    const move = (p: SnapPoint | null): SnapPoint | null => {
      if (!p) return p;
      const q = rekeyOwner(p);
      return q.base ? { ...q, base: rekeyOwner(q.base) } : q;
    };
    // A hidden assembly an edit dissolved passes its hidden-ness to what it held
    // (fu 229), once each: a child already hidden on its own is not listed twice.
    const hidden = [...new Set(hiddenIds.flatMap((id) => lift(id) ?? [rekey(id)]))];
    set({ hiddenIds: hidden, tapeAnchor: move(tapeAnchor), tapeHover: move(tapeHover) });
  };

  /** Run `edit` after a re-key, but leave the PRE-re-key hidden ids in the undo entry. */
  const editRekeyed = (
    rekey: Rekey,
    fn: (doc: SloydDocument) => SloydDocument,
    selection: (doc: SloydDocument) => string[],
    lift?: Lift,
  ) => {
    // Refused inside a gesture: edit() may push nothing there, and the patch
    // below would then rewrite the gesture's own snapshot (invariant 43's argument).
    if (get().gesturing || readOnly()) return;
    const hiddenBefore = get().hiddenIds;
    rekeyHeld(rekey, lift);
    const pastBefore = get().past;
    edit((d) => rekeyDimensions(rekeyViews(fn(d), rekey, lift), rekey), selection); // dimensions' part ids and views follow in the SAME entry (saved views spec §2)
    const past = get().past;
    // A no-op edit pushes nothing (fu 231); rewriting the top then would clobber
    // an OLDER entry (perhaps a hide run's) or invent one on an empty history.
    if (past === pastBefore) { reconcileHidden(); judgeHeld(); return; }
    set({ past: [...past.slice(0, -1), { ...past[past.length - 1]!, hiddenIds: hiddenBefore }] });
    // The re-key covers every placement of the edited container (an ungrouped
    // assembly's own path LIFTS to its children there, fu 229); anything it could
    // not map names nothing now, and every held point is judged against the new
    // document (components spec §4.2).
    reconcileHidden();
    judgeHeld();
  };

  /** Drop hidden ids naming no item of the current document. The entry an
   *  edit pushed already recorded the set as it was (invariant 43). */
  const reconcileHidden = () => {
    const paths = itemPaths(get().doc);
    const kept = get().hiddenIds.filter((id) => paths.has(id));
    if (kept.length !== get().hiddenIds.length) set({ hiddenIds: kept });
  };

  /** The FIRST occurrence per storage target (components spec §4.1): two
   *  placements of one stored part must not both send an edit. */
  const oneEditPerTarget = onePerTarget;

  /** Every held point on a part (`heldBoard`), judged point-precisely (components spec §4.2):
   *  an edit inside a definition moves parts in EVERY copy, so judging only the
   *  edited occurrence would miss held points under the other copies. */
  const judgeHeld = () => {
    const owners = new Set<string>();
    for (const h of [get().grabbed, get().tapeAnchor, get().tapeHover]) {
      const b = h && heldBoard(h);
      if (b) owners.add(b);
    }
    for (const id of owners) dropHeldIfGone(id);
  };

  /** Sliding dovetails' one write (spec S5): `plan` on the current document, then every part's slots and kerfs judged against it, then ONE edit. */
  const slide = (ids: string[], plan: (doc: SloydDocument) => { doc: SloydDocument; joints: number } | string): { joints: number } | string | null => {
    if (readOnly() || get().gesturing) return null;
    const doc0 = get().doc;
    const world0 = new Map(worldParts(doc0).map((b) => [b.id, b]));
    if (!ids.every((id) => world0.has(id))) return null; // a stale id: as the hole actions
    const p = plan(doc0);
    if (typeof p === 'string') return p;
    for (const b of worldParts(p.doc)) {
      const slot = slotRefusal(doc0, world0.get(b.id)!, b);
      if (slot) return slot;
    }
    edit(() => p.doc);
    judgeHeld(); // Inv 24: a socket was cut and a part grew; judged on the written document.
    return { joints: p.joints };
  };

  /**
   * Fit the stretcher again's write (fu 479 shares it with `setStretcherDepth`): `refitPlan` on `base` (the current document, or
   * it with a typed depth written), the zone and slot refusals before `edit()`, then ONE edit writing `base` with the plan.
   */
  const writeRefit = (base: SloydDocument, rungId: string, shoulders?: 'square' | 'fitted'): string | null => {
    const world0 = worldParts(base);
    const plan = refitPlan(base, rungId, shoulders);
    if (typeof plan === 'string') return plan;
    // Before edit(), as Add stretcher (fu 508, 664): a socket the re-fit MOVES into a dovetail or finger zone refuses; a row it
    // leaves where it was (one already in a zone: a kept state) is not judged again.
    for (const l of plan.legs) {
      const leg = world0.find((b) => b.id === l.id)!;
      const zone = holesZoneRefusal(base, leg, newRows(leg.holes, l.holes));
      if (zone) return zone;
      // Differential (`addedMiterSlotFaults`): a fault the re-fit leaves where it was is KEPT, not judged again.
      const slot = slotRefusal(base, leg, { ...leg, holes: l.holes }); // splined miters spec §4
      if (slot) return slot;
    }
    const patches = new Map(plan.rungs.map((r) => [r.id, r.patch]));
    const holes = new Map(plan.legs.map((l) => [l.id, l.holes]));
    // Inv 4: refitPlan returns a full plan for a fitted rung (every value the stored one, new arrays), so a part whose
    // planned values are its own is left as the SAME object; when none changes, mapWorld returns the same document and
    // edit() pushes no entry.
    // A re-fit patches only `length`, `position`, `rotation`, `swing` and `tenons` (refitPlan's contract); any other key is an internal error,
    // never silently compared by reference (a fresh array would make every no-op Fit an undo entry).
    const samePatched = (b: Board, k: string, v: unknown): boolean => {
      // `rotation` and `swing`: a diagonal rung's heading (diagonal stretchers spec D8a).
      if (k === 'length' || k === 'rotation' || k === 'swing') return v === b[k];
      if (k === 'position') return (v as number[]).every((x, i) => x === b.position[i]);
      if (k === 'tenons') {
        const next = (v as RoundTenon[] | undefined) ?? [];
        const own = tenonsOf(b);
        return next.length === own.length && next.every((t, i) => t.id === own[i]!.id && sameTenon(t, own[i]!));
      }
      throw new Error(`fitStretcher: refitPlan patched ${k}`);
    };
    const unchanged = (b: Board, patch: Partial<Board> | undefined, rows: HoleRow[] | undefined) =>
      (rows === undefined || sameRows(rows, b.holes))
      && (patch === undefined || Object.entries(patch).every(([k, v]) => samePatched(b, k, v)));
    edit(() => mapWorld(base, (w) => w.map((b) => {
      const patch = patches.get(b.id);
      const rows = holes.get(b.id);
      if ((!patch && !rows) || unchanged(b, patch, rows)) return b;
      return { ...b, ...(patch ?? {}), ...(rows ? { holes: rows } : {}) };
    })));
    // Inv 24: the rungs' length and ends moved, and so did the sockets.
    judgeHeld();
    return null;
  };


  const dropHeldIfGone = (boardId: string) => {
    // `heldBoard` is redundant for `grabbed` (its type says board-owned) and
    // load-bearing for the tape's two (a face hit or a stepped anchor names its
    // part elsewhere) — design §3.0 showing through in one predicate over three
    // fields. Returns the point rather than a boolean so the three call sites
    // below need no non-null assertion.
    const heldOnBoard = (held: SnapPoint | null): SnapPoint | null =>
      held !== null && heldBoard(held) === boardId ? held : null;

    const grabbed = heldOnBoard(get().grabbed);
    const anchor = heldOnBoard(get().tapeAnchor);
    const hover = heldOnBoard(get().tapeHover);
    // The cheap path, now over three fields. It must still return before any
    // grid arithmetic when none of them is relevant — that is the whole reason
    // this shape exists, and adding a field is exactly how it would be lost.
    if (!grabbed && !anchor && !hover) return;

    const board = worldParts(get().doc).find((b) => b.id === boardId);
    // Built on first need: a held face hit alone never pays for the lattice.
    let points: SnapPoint[] | null = null;
    const survives = (held: SnapPoint) => {
      const r = heldRoot(held);
      if (!board) return false;
      // With a section on, a cap's own points too (fu 349, cap snaps spec §7): a held cap corner an edit keeps is kept.
      if (r.owner.type === 'board') return (points ??= sectionSnapPointsFor(board, get().section, get().doc.bandTypes)).some((p) => sameSnapPoint(p, r));
      // A face hit (spec §3.2): the same line's hits on the post-edit part still include it.
      const line = get().doc.guides.find((g) => g.id === r.owner.id);
      return line !== undefined && isAnyLine(line) && lineFaceHits(line, board).some((p) => sameSnapPoint(p, r));
    };

    const patch: { grabbed?: null; tapeAnchor?: null; tapeHover?: null; tapeAxis?: null } = {};
    if (grabbed && !survives(grabbed)) patch.grabbed = null;
    if (anchor && !survives(anchor)) {
      patch.tapeAnchor = null;
      // The lock goes with the anchor and only with it — point-precise, like
      // the clear it rides on. An edit this anchor survives leaves it alone.
      patch.tapeAxis = null;
    }
    // The survival test is what keeps the latch: a hover on a box corner rides
    // through a mid-face cut edit untouched, exactly as an anchor on one does.
    if (hover && !survives(hover)) patch.tapeHover = null;
    if (
      patch.grabbed !== undefined ||
      patch.tapeAnchor !== undefined ||
      patch.tapeHover !== undefined
    ) {
      set(patch);
    }
  };

  /**
   * The section moved (fu 349, cap snaps spec §7; invs 24, 51): a held board-owned point is judged against its part's
   * `sectionSnapPointsFor` under the CURRENT section and dropped when gone, `tapeAxis` with the anchor as in `dropHeldIfGone`.
   * That list BEGINS with `snapPointsFor` whatever the section (pinned in capSnaps.test.ts), so only a CAP-only point can go: a
   * lattice or feature point never does, so `goToView` (which calls `setSection`) clears no such anchor, and no hide or show
   * clears the tape fields (inv 43); a held point on the removed side stays, as before. Guard-first: nothing held on a part,
   * nothing built.
   */
  const dropCapPointsIfGone = (prev: Section | null) => {
    const { grabbed, tapeAnchor, tapeHover, section } = get();
    // Only a point ON the previous plane can be a cap point (its section coordinate is ASSIGNED `at`, capSnaps.ts), so a slider
    // drag with a lattice point held builds nothing (review finding 3).
    const onPrev = (h: SnapPoint) => prev !== null && heldRoot(h).at[sectionAxisIndex(prev.axis)] === prev.at;
    const held = [grabbed, tapeAnchor, tapeHover].filter((h): h is SnapPoint => h !== null && heldRoot(h).owner.type === 'board' && onPrev(h));
    if (held.length === 0) return;
    const parts = worldParts(get().doc);
    const bandTypes = get().doc.bandTypes;
    const gone = (h: SnapPoint | null): boolean => {
      if (h === null || !onPrev(h)) return false;
      const r = heldRoot(h);
      if (r.owner.type !== 'board') return false;
      const id = r.owner.id;
      const board = parts.find((b) => b.id === id);
      if (!board) return false;                                   // not this rule's to judge (an edit's own clear handles it)
      // `sectionSnapPointsFor` begins with `snapPointsFor` whatever the section, so a lattice or feature point is never gone here.
      return !sectionSnapPointsFor(board, section, bandTypes).some((p) => sameSnapPoint(p, r));
    };
    const patch: { grabbed?: null; tapeAnchor?: null; tapeHover?: null; tapeAxis?: null } = {};
    if (gone(grabbed)) patch.grabbed = null;
    if (gone(tapeAnchor)) { patch.tapeAnchor = null; patch.tapeAxis = null; }
    if (gone(tapeHover)) patch.tapeHover = null;
    if (Object.keys(patch).length > 0) set(patch);
  };

  /**
   * One board with one patch applied, by the rules every board edit follows.
   * Shared by updateBoard (via updateBoards) so a group edit is exactly N
   * single edits — never a second copy of the reorient or grain rule.
   */
  const patchBoard = (current: Board, patch: Partial<Board>): Board => {
    // Reorienting turns the board in place. `position` is the min-corner, so
    // changing rotation or posture swaps the extents underneath a pinned
    // corner — which is what made a 24 x 5-1/2 board jump sideways when it
    // turned. The arithmetic lives in document/geometry.ts; doing it here,
    // once, is what stops every future call site having to remember it. An
    // explicit position in the same patch wins.
    // `patch` is passed straight through as reorientedPosition's `changes`,
    // not reconstructed into a narrower object. `changes` used to be limited
    // to `{ rotation, posture }` because an earlier version built it with
    // both keys always present, and an explicit `key: undefined` overwrites
    // in a spread rather than falling through — but reconstructing it that
    // way also silently dropped any dimension change (length/width/thickness)
    // bundled into the same patch, so the pivot got computed from the
    // board's stale extents. `patch` itself is just as safe from the
    // undefined-overwrite trap: it only ever carries keys its caller
    // actually set, same as the old reconstruction did, but it also carries
    // the dimension keys reorientedPosition now needs.
    // Grain is deliberately absent: it changes which faces show which cut,
    // not the board's extents, so it needs no pivot.
    const reorienting =
      (patch.rotation !== undefined && patch.rotation !== current.rotation) ||
      (patch.posture !== undefined && patch.posture !== current.posture);
    // A LEANING part keeps its pivot, the centre of its pre-lean top face, through a resize (splayed legs spec §3.2:
    // the joint with the seat stays put; a length change moves the foot end). A turn in the same patch lands where
    // reorientedPosition would put it (pivotKeptPosition shares its X/Z arithmetic). A part that does not lean takes
    // the path above, byte for byte. A posture change never reaches here on a leaning part (postureRefusal).
    const resizing = (['length', 'width', 'thickness'] as const).some((k) => patch[k] !== undefined && patch[k] !== current[k]);
    const position =
      patch.position
        ? patch.position
        : leans(current) && (reorienting || resizing)
          ? pivotKeptPosition(current, patch)
          : reorienting
            ? reorientedPosition(current, patch)
            : undefined;

    // Sheet goods have no 'thickness' grain — see isSheetGood's comment.
    // Switching a board's material to plywood/MDF while its grain is
    // 'thickness' resets grain in this same edit, following the reorient
    // pattern above: doing the derivation once, here, keeps it to one undo
    // entry instead of two (change material, then a second edit to fix
    // grain up) and means no other call site has to remember the rule.
    // Equally important: applying both changes in the same edit means the
    // panel never renders a frame with material: 'plywood' and grain: 'thickness'
    // — it never tries to display a controlled <select value="thickness"> with
    // no matching <option>. A future refactor that decouples the material and
    // grain changes would need to handle this display state explicitly.
    const switchingToSheetGoodWithThicknessGrain =
      patch.material !== undefined &&
      patch.material !== current.material &&
      isSheetGood(patch.material) &&
      (patch.grain ?? current.grain) === 'thickness';

    return {
      ...current,
      ...patch,
      ...(position ? { position: [...position] as [number, number, number] } : {}),
      ...(switchingToSheetGoodWithThicknessGrain ? { grain: 'length' as const } : {}),
    };
  };

  /**
   * Align and space evenly's write (align spec §5): every item's own exact world delta, folded through `translateItems` in
   * ONE edit (one undo entry), never rounded (inv 25) and never through `moveGroupTo` (inv 42); then held points are re-judged
   * (inv 24). Every delta zero writes nothing.
   */
  const applyDeltas = (items: readonly AlignItem[], deltas: readonly (readonly number[])[]): string | null => {
    const moving = items.map((it, i) => ({ id: it.id, d: deltas[i]! })).filter(({ d }) => d.some((v) => v !== 0));
    if (moving.length === 0) return null;
    const place = (doc: SloydDocument) => moving.reduce((acc, { id, d }) => translateItems(acc, [id], d), doc);
    // fu 1126: a linked leg moved apart from its copies, whose re-fit the follow would refuse, is refused before any mutation (inv 4).
    const refused = movesRefusal(get().doc, placedMoves(get().doc, place(get().doc)));
    if (refused !== null) return refused;
    // fu 1120 (b): a seat moved (alone, or grouped alone) carries its legs (the seat follow), in this one edit; refused mid-gesture above.
    edit((doc) => followLegs(doc, place(doc), worldIdsUnder(doc, moving.map(({ id }) => id))));
    judgeHeld();
    return null;
  };

  /**
   * Add one delta to every named board's position, as one edit, then run
   * invariant 24's point-precise survival test for each of them. The ONE
   * translate both group moves use (the Move tool's commit and the gizmo).
   * The delta is computed once by the caller; nothing here rounds.
   */
  const translateBoards = (ids: ReadonlySet<string>, delta: readonly [number, number, number]): string | null => {
    if (readOnly()) return null;
    // fu 1126: outside a gesture (where the follow runs), a linked leg moved apart from its copies whose re-fit the follow would
    // refuse is refused before any mutation (inv 4); a gizmo drag is neither followed nor refused (fu 1120 (c), fu 1125 F1).
    if (!get().gesturing) {
      const doc0 = get().doc;
      const refused = movesRefusal(doc0, placedMoves(doc0, translateItems(doc0, [...ids], delta)));
      if (refused !== null) return refused;
    }
    // A world delta, rotated into each item's container frame and added
    // (assemblies spec §4.2). A root item gains it exactly, as before.
    // fu 1117: a moved SEAT carries its legs (the seat follow, by the BEFORE pairing) outside a gesture; a gizmo drag does not.
    edit((doc) => {
      const moved = translateItems(doc, [...ids], delta);
      // fu 1120 (b): over the items' WORLD parts, so a seat grouped alone (its instance selected) follows too.
      return get().gesturing ? moved : followLegs(doc, moved, worldIdsUnder(doc, ids));
    });
    // Every held point, not only the moved occurrence's: a shared definition
    // moves the same part in every copy (components spec §4.2).
    judgeHeld();
    return null;
  };

  /**
   * One copy of the STORED part `source` at `position`, exactly as Duplicate
   * makes it, named unique against `taken`, which the caller GROWS as it
   * copies (invariant 8). Shared by duplicateBoards and copyInRow so the two
   * cannot drift.
   *
   * A SHAPED source's copy is a ShapedBoard naming the same shape: copies of a
   * linked part join its link (components spec §3.2), and the shape holds the
   * cuts, so there is nothing to re-mint. A PLAIN source's copy is a plain
   * Board with NO `shape` key, a fresh id and fresh cut ids (nextId), its
   * arrays copied so no snapshot shares them.
   */
  const copyBoard = (source: StoredBoard, position: readonly [number, number, number], taken: Named[]): StoredBoard => {
    // Against the list AS IT GROWS: copies of "Leg" and "Leg (1)" would
    // otherwise both be named "Leg (2)" (invariant 8).
    const name = uniqueName(source.name, taken);
    if (isShaped(source)) {
      // Every own field by spread, so an optional one added to Board later is
      // copied rather than dropped silently (fu 231); the position array is fresh.
      const { id: _shapedId, ...own } = source;
      return { ...own, id: nextId(), name, position: [...position] };
    }
    // Drop the id so createBoard generates a fresh one, and copy the position
    // array rather than sharing the reference with the source and with every
    // undo snapshot that holds it. `cuts` needs the same treatment: `rest`
    // still carries the source's `cuts` array (and its `Cut` objects) by
    // reference, and createBoard's `cuts: []` default is overwritten by
    // `...partial` rather than applied — copying the array and minting a
    // fresh id per cut (via the same nextId() addCut uses) means a future
    // in-place Cut mutation can't corrupt the source board and every undo
    // snapshot holding it simultaneously. `angleCuts` need the same treatment:
    // fresh ids, and copyAngleCut for an independent `points` array. `holes` and `curves` likewise: fresh ids.
    const { id: _sourceId, name: _sourceName, ...rest } = source;
    const holeIds = new Map(source.holes.map((r) => [r.id, nextId()]));
    const curveIds = new Map(source.curves.map((c) => [c.id, nextId()]));
    return createBoard({
      ...rest,
      name,
      position: [...position],
      cuts: source.cuts.map((cut) => ({ ...cut, id: nextId() })),
      angleCuts: source.angleCuts.map((c) => ({ ...copyAngleCut(c), id: nextId() })),
      holes: source.holes.map((r) => ({ ...copyHoleRow(r), id: holeIds.get(r.id)! })),
      curves: source.curves.map((c) => ({ ...copyCurve(c), id: curveIds.get(c.id)! })),
      // fu 1150 (b) (opening profiles spec O1): a run round an opening names its curve by id; it follows the copy's fresh one.
      profiles: source.profiles.map((p) => {
        const q = copyProfile(p);
        return { ...q, id: nextId(), ...('around' in q.run ? { run: { around: curveIds.get(q.run.around) ?? q.run.around } } : {}) };
      }),
      bands: source.bands.map(copyBand),
      // Hardware-from-holes spec §6: a link follows its row to the copy's fresh id (else edit()'s prune would drop it).
      hardware: canonicalHardware(source.hardware.map((u) => copyHardwareUse(u.row === undefined ? u : { ...u, row: holeIds.get(u.row) ?? u.row }))),
      // Optional (round tenons spec §3.1, inv 33): fresh ids when present, no key when absent.
      ...(source.tenons ? { tenons: source.tenons.map((t) => ({ ...copyTenon(t), id: nextId() })) } : {}),
      // Optional (dovetails spec §3.4, inv 33), as tenons.
      ...(source.dovetails ? { dovetails: source.dovetails.map((d) => ({ ...copyDovetail(d), id: nextId() })) } : {}),
      // Optional (apron tenons spec §3.1, §3.3, inv 33), as tenons.
      ...(source.rectTenons ? { rectTenons: source.rectTenons.map((t) => ({ ...copyRectTenon(t), id: nextId() })) } : {}),
      ...(source.mortises ? { mortises: source.mortises.map((m) => ({ ...copyMortise(m), id: nextId() })) } : {}),
      // Optional (splined miters spec §3, inv 33), as mortises.
      ...(source.miterSlots ? { miterSlots: source.miterSlots.map((m) => ({ ...copyMiterSlot(m), id: nextId() })) } : {}),
      // Optional (keyed miters spec §3, inv 33), as miter slots.
      ...(source.miterKeys ? { miterKeys: source.miterKeys.map((k) => ({ ...copyMiterKey(k), id: nextId() })) } : {}),
      // Optional (butt biscuits spec §3.1, inv 33), as miter slots.
      ...(source.biscuitSlots ? { biscuitSlots: source.biscuitSlots.map((s) => ({ ...copyBiscuitSlot(s), id: nextId() })) } : {}),
    });
  };

  /** Every OTHER world part using a shape one of the given parts uses. Read
   *  ONLY by updateBoards, so each other user is re-pivoted about its own
   *  centre when the shape's posture changes (components spec §4.1). */
  const shapeMates = (boards: Board[], ids: ReadonlySet<string>): Set<string> => {
    const shapes = new Set(boards.flatMap((b) => (ids.has(b.id) && b.shape ? [b.shape] : [])));
    return new Set(boards.filter((b) => !ids.has(b.id) && b.shape !== undefined && shapes.has(b.shape)).map((b) => b.id));
  };

  /** Replace the STORED part at an occurrence path (its container's copy, so
   *  every placement of a shared definition sees it). */
  const setStored = (doc: SloydDocument, occ: string, next: StoredBoard): SloydDocument =>
    updateContainer(doc, parentPath(occ), (c) => ({
      ...c, boards: c.boards.map((b) => (b.id === lastSegment(occ) ? next : b)),
    }));

  return {
    doc: createDocument(),
    selectedIds: [],
    selectedGuideIds: [],
    past: [],
    future: [],
    hiddenIds: [],
    hiddenGuideIds: [],
    explode: 0,
    explodeMode: 'centre',
    setExplodeMode: (mode) => { if (mode === 'centre' || mode === 'joints') set({ explodeMode: mode }); },
    rememberedHardware: [],
    setRememberedHardware: (list) => set({ rememberedHardware: list }),
    section: null,
    xray: false,
    setXray: (on) => set({ xray: on }),
    stretchGuide: null,
    setStretchGuide: (g) => {
      if (g !== null && !Number.isFinite(g.at)) return;
      set({ stretchGuide: g });
    },
    setSection: (next) => {
      // The ONE section judge (fu 993 (f)): a finite `at`, a boolean `flip` and an axis the caps know, or nothing is set.
      if (next !== null && !validSection(next)) return;
      const prev = get().section;
      set({ section: next });
      dropCapPointsIfGone(prev);
    },
    setExplode: (amount) => {
      if (!Number.isFinite(amount) || get().gesturing) return;
      const next = Math.min(1, Math.max(0, amount));
      if (next > 0 && get().explode === 0) get().setTool('select');
      // Guides are not drawn while exploded and the Guides list is locked, so a guide selection would be one the user
      // cannot see (selectable-guides spec §7).
      set({ explode: next, ...(next > 0 ? { stretchGuide: null, selectedGuideIds: [], selectedDimension: null } : {}) });
    },
    openPath: null,

    // Coalesce every edit within a gesture (a gizmo drag, a focused text
    // field) into a single undo entry. The snapshot is taken lazily — on the
    // first edit() inside the gesture, not in beginGesture() itself — so that
    // focusing and blurring a field without changing anything leaves no no-op
    // entry on the undo stack (invariant 4). See the declaration in
    // StoreState for why these two sit in the state and why nothing reads
    // them from a component.
    gesturing: false,
    gestureSnapshotTaken: false,
    pendingLengthFocus: false,
    consumeLengthFocus: () => {
      const pending = get().pendingLengthFocus;
      if (pending) set({ pendingLengthFocus: false });
      return pending;
    },

    tool: 'select',
    grabbed: null,
    moveNotice: null,
    tapeAnchor: null,
    tapeHover: null,
    tapeTyped: '',
    tapeAxis: null,
    capRefused: null,
    dismissCapRefused: () => { if (get().capRefused !== null) set({ capRefused: null }); },
    tapeNotice: null,
    tapeSide: null,
    hoveredDimension: null,
    selectedDimension: null,

    // Changing tools always drops every held point — the two that can be
    // committed from (`grabbed`, `tapeAnchor`) and the tape's hover, which is
    // published for the readout and would otherwise leave a stale distance on
    // screen. A snap point carried into a different tool has nothing that can
    // consume it.
    //
    // `tapeTyped` goes with them, for a DIFFERENT reason than the other three
    // (see its declaration): a typed number is not stale, but with the anchor
    // gone there is no ray for it to be a distance along, so leaving it would
    // hand the next measurement a number the user typed for the previous one.
    setTool: (tool) => {
      if (tool !== 'select' && get().explode > 0) return; // no Move/Tape over an exploded view
      // Mid-gesture (a gizmo handle held): refused, as explode, delete, undo and hide are. A tool switch unmounts the
      // gizmo mid-drag, and three-stdlib never fires its 'dragging-changed' false, so the camera stayed locked
      // (review V4).
      if (get().gesturing) return;
      set({ tool, grabbed: null, tapeAnchor: null, tapeHover: null, tapeTyped: '', tapeAxis: null, moveNotice: null });
    },

    // fu 1126: a new grab hides the Move tool's last refusal for good (a cancelled grab must not bring it back).
    grabSnapPoint: (point) => set({ grabbed: point, moveNotice: null }),

    cancelGrab: () => set({ grabbed: null }),

    // A new anchor starts afresh, the same point picked again too: its candidate is the same object, so `shownTapeSide` alone would bring
    // back the side marked before an Escape.
    setTapeAnchor: (point) => set({ tapeAnchor: point, tapeSide: null }),

    // Nulls the anchor AND the axis — the axis lives exactly as long as the
    // anchor it locks (see the `tapeAxis` declaration). It does NOT null the
    // hover: the hover follows, but not from here. It is TapeTool's anchor
    // effect (its `useEffect` keyed on `anchor`) that sees the anchor go null
    // and nulls the latched hover in turn.
    clearTapeAnchor: () => set({ tapeAnchor: null, tapeAxis: null }),

    setTapeHover: (point) => set({ tapeHover: point }),
    setTapeNotice: (text) => {
      const { tapeAnchor, tapeHover, tapeAxis, tapeTyped } = get();
      set({ tapeNotice: text === null ? null : { text, anchor: tapeAnchor, hover: tapeHover, axis: tapeAxis, typed: tapeTyped } });
    },
    setHoveredDimension: (id) => set({ hoveredDimension: id }),
    selectDimension: (id) => {
      const next = readOnly() || id === get().selectedDimension ? null : keptDimension(id, get().doc, get().hiddenIds);
      if (next === null) { if (get().selectedDimension !== null) set({ selectedDimension: null }); return; }
      set({ ...selectionPatch([]), selectedGuideIds: [], selectedDimension: next });
    },

    setTapeTyped: (text) => set({ tapeTyped: text }),

    setTapeAxis: (axis) => {
      // An explicit clear always lands — Escape's ladder calls it, and it must
      // work whether or not an anchor is still there.
      if (axis === null) {
        set({ tapeAxis: null });
        return;
      }
      // A lock with no anchor names no ray. Refused here rather than in each
      // of the two keyboard handlers, so neither needs a guard of its own.
      if (!get().tapeAnchor) return;
      set({ tapeAxis: get().tapeAxis === axis ? null : axis });
    },

    /**
     * Move the grabbed board so its grabbed point lands exactly on `target`.
     *
     * One subtraction, applied to every selected part through translateBoards — which is what earns undo,
     * autosave and gesture coalescing without a line of new bookkeeping.
     *
     * Deliberately NOT snapped to SNAP_INCHES. Gizmo.tsx snaps because a free
     * drag lands on arbitrary numbers and a board should come to rest where a
     * person can measure to. Here the whole point is that the two points
     * coincide exactly, and rounding could break that silently, by a
     * sixteenth. If both boards already sit on 1/16" boundaries the delta is
     * exact anyway and a snap would be a no-op — the only case where it does
     * anything is the case where it does damage.
     *
     * Position only — a snap move translates, it never turns (invariant 2).
     */
    commitSnapMove: (target) => {
      if (readOnly()) return null; // exploded: refuse at entry, before any side effect (spec §4.2)
      const grabbed = get().grabbed;
      if (!grabbed) return null;
      // MoveTool's candidate memo offers only the selected parts' points,
      // and every writer of the selection (selectionPatch) drops a grab that stops matching (see
      // edit() and selectBoard). This guard is deliberately redundant with
      // both: the filter makes the rule true of the UI, this makes it true of
      // the action, so a future writer of the selection that misses the rule
      // costs a grab that refuses to commit rather than a board that moves
      // without the user knowing which one it was. `grabbed` is deliberately
      // left in hand — this state is unreachable through the UI, and
      // discarding it quietly would hide that it had become reachable.
      const selected = new Set(get().selectedIds);
      // A part under a selected assembly counts as selected (assemblies spec §4.2).
      if (!isCovered(grabbed.owner.id, selected)) return null;
      // No selected part can be a target. It is a legal subtraction — it
      // would translate the group by a member's own offset — but never what anyone
      // means. MoveTool also withholds these candidates so the case cannot be
      // clicked; this guard is what makes the rule true of the action itself.
      //
      // A selected part moves WITH the grab, so it can never be a target
      // (spec §4.2) — snapping a group onto one of its own members is a legal
      // subtraction and never what anyone means. The grabbed board itself is
      // one such part, so this is the self-snap rule widened, not a second
      // rule beside it. MoveTool withholds these candidates (moveCandidates),
      // so the case cannot be clicked; this makes the rule true of the action.
      // OWNERS are compared, not bare ids: a guide is a legal target, and a
      // guide whose id collided with a selected board's must not read as one.
      if (target.owner.type === 'board' && isCovered(target.owner.id, selected)) return null;
      // Nor can ANOTHER PLACEMENT of a selected stored part: i1/b1 and i2/b1 are
      // one stored part, so the move carries the twin along and the target runs
      // away from the grab (fu 230). The same predicate moveCandidates filters by.
      const docNow = get().doc;
      if (target.owner.type === 'board' && sharesStorageWith([...selected], (p) => itemKey(docNow, p))(target.owner.id)) return null;

      // The moving set is the selected items (parts or assemblies); the grab's
      // owner must be a world part under one of them (assemblies spec §4.2).
      const paths = itemPaths(get().doc);
      const moving = new Set([...selected].filter((id) => paths.has(id)));
      if (!worldParts(get().doc).some((b) => b.id === grabbed.owner.id) || !isCovered(grabbed.owner.id, moving)) {
        set({ grabbed: null });
        return null;
      }

      const delta = [
        target.at[0] - grabbed.at[0],
        target.at[1] - grabbed.at[1],
        target.at[2] - grabbed.at[2],
      ] as const;

      // Guarded before the edit (invariant 4): a no-op move would leave a
      // no-op undo entry and silently wipe the redo stack.
      if (delta[0] === 0 && delta[1] === 0 && delta[2] === 0) {
        set({ grabbed: null });
        return null;
      }

      // Every selected part by the SAME exact delta, unrounded (invariant 25),
      // as one edit. The selection is unchanged: the moved parts are exactly
      // the selected ones.
      const refused = translateBoards(moving, delta);
      // fu 1126 (spec Q1): a refused commit drops the grab (the user grabs again) and says why, under the tool.
      if (refused !== null) {
        const { doc, selectedIds } = get();
        set({ grabbed: null, moveNotice: { text: refused, doc, selectedIds } });
        return refused;
      }
      set({ grabbed: null });
      return null;
    },

    moveGroupTo: (ids, minCorner, moved = [true, true, true]) => {
      if (readOnly()) return null; // exploded: refuse at entry, before any side effect (spec §4.2)
      const wanted = new Set(ids);
      // Bounds over the WORLD parts under the named items (assemblies spec §4.2).
      const paths = itemPaths(get().doc);
      const moving = worldParts(get().doc).filter((b) => isCovered(b.id, wanted));
      const bounds = partsBounds(moving);
      if (!bounds) return null;
      // Round the GROUP's min corner, once. Rounding each part's corner
      // instead would pull an off-grid part onto the grid and break the
      // layout by up to a sixteenth, invisibly (invariant 25).
      const units = get().doc.units;
      const snap = (v: number) => snapToGrid(v, units);
      // A group holding a LEANING part rounds the DELTA instead (splayed legs spec §6.2): its real-bounds corner moves
      // with the lean and its pre-lean corner is off-grid, so rounding either would lift a levelled foot off the floor
      // or move the seat joint; a grid-multiple delta keeps both exact. A lean-free group is unchanged, byte for byte.
      const rounded = moving.some(leans)
        ? [0, 1, 2].map((i) => snap(minCorner[i]! - bounds.min[i]!)) as [number, number, number]
        : [
          snap(minCorner[0]) - bounds.min[0],
          snap(minCorner[1]) - bounds.min[1],
          snap(minCorner[2]) - bounds.min[2],
        ] as const;
      // Round what the drag produced, nothing else (inv 25, review D5): an axis the drag did not move keeps the group
      // exactly where it is, even off the grid.
      const delta = [0, 1, 2].map((i) => (moved[i] ? rounded[i]! : 0)) as [number, number, number];
      if (delta[0] === 0 && delta[1] === 0 && delta[2] === 0) return null;
      return translateBoards(new Set([...wanted].filter((id) => paths.has(id))), delta);
    },

    alignItems: (axis, edge, to = { kind: 'first' }) => {
      if (readOnly() || get().gesturing) return null; // exploded (inv 47) or mid-gesture: refused at entry
      const items = itemExtents(get().doc, get().selectedIds);
      if (items.length < 2) return null;
      if (to.kind === 'first') return applyDeltas(items, alignDeltas(items, axis, edge));
      // A hidden guide is no target (inv 43: ONE `visibleGuides`); a target with no coordinate on this axis moves nothing.
      const target = targetCoordinate(to, axis, visibleGuides(get().doc.guides, get().hiddenGuideIds));
      if (target === null) return null;
      return applyDeltas(items, alignToDeltas(items, axis, edge, target));
    },

    distributeItems: (axis) => {
      if (readOnly() || get().gesturing) return null;
      const items = itemExtents(get().doc, get().selectedIds);
      if (items.length < 3) return null;
      const deltas = distributeDeltas(items, axis);
      if ('refused' in deltas) return deltas.refused;
      return applyDeltas(items, deltas);
    },

    pitchItems: (axis) => {
      if (readOnly() || get().gesturing) return null; // exploded (inv 47) or mid-gesture: refused at entry
      const items = itemExtents(get().doc, get().selectedIds);
      if (items.length < 3) return null;
      const deltas = pitchDeltas(items, axis);
      if ('refused' in deltas) return deltas.refused;
      return applyDeltas(items, deltas);
    },

    spaceItems: (axis, mode, value) => {
      if (readOnly() || get().gesturing) return null; // exploded (inv 47) or mid-gesture: refused at entry
      // A field the panel cannot send; refused here too: a negative gap, a pitch of 0 or less, a non-finite number.
      if (!Number.isFinite(value) || value < 0 || (mode === 'pitch' && value <= 0)) return null;
      const items = itemExtents(get().doc, get().selectedIds);
      if (items.length < 2) return null;
      const deltas = spacedDeltas(items, axis, mode, value);
      if ('refused' in deltas) return deltas.refused;
      return applyDeltas(items, deltas);
    },

    stretchItems: (axis, size, line) => {
      if (readOnly() || get().gesturing) return null; // exploded (inv 47) or mid-gesture: refused at entry
      if (get().selectedIds.length === 0) return null;
      const plan = stretchPlan(get().doc, get().selectedIds, axis, size, line);
      if (plan === null) return null;
      // fu 1126 residue: a linked leg moved apart from its copies, whose re-fit the follow would refuse, is the plan's own refusal
      // (`stretchPlan` reads `movesRefusal`), so the preview shows it too.
      if ('refused' in plan) return plan.refused;
      // fu 1126 residue: the leg follow (fu 1117, 1119, 1120): a stretched or moved seat re-bores its sockets under the legs that
      // stayed, and a leg moved off its socket is re-bored with its seat, in this one edit.
      edit((doc) => followLegs(doc, plan.doc, worldIdsUnder(doc, get().selectedIds)));
      judgeHeld();
      set({ stretchGuide: null });
      return null;
    },

    addBoard: () => {
      if (readOnly()) return; // exploded: refuse at entry, before any side effect (spec §4.2)
      // Into the open assembly when one is open, else the root (assemblies spec §3).
      const open = get().openPath;
      const c = containerAt(get().doc, open) ?? get().doc;
      // The template is the open level's last part, falling back to the root's last board when the open assembly has none.
      const lastStored = c.boards[c.boards.length - 1] ?? get().doc.boards[get().doc.boards.length - 1];
      const last = lastStored ? resolveBoard(shapeMap(get().doc), lastStored) : null;
      const fresh = createBoard(
        last
          ? { length: last.length, width: last.width, thickness: last.thickness, material: last.material }
          : {},
      );
      // createBoard has no view of the document and cannot dedupe — that is
      // the caller's job. See the note on createBoard. Names are unique among siblings.
      const board = { ...fresh, name: uniqueName(fresh.name, siblingsOf(get().doc, open)) };
      edit(
        (doc) => insertItems(doc, open, { boards: [board] }),
        () => [joinPath(open, board.id)],
      );
      set({ pendingLengthFocus: true });
    },

    updateBoard: (id, patch) => get().updateBoards([id], patch),

    updateBoards: (ids, patch, adopt, bandTypes, hardwareTypes) => {
      if (readOnly()) return undefined; // exploded: refuse at entry, before any side effect (spec §4.2)
      const world = worldParts(get().doc);
      const targets = new Set(ids.filter((id) => world.some((b) => b.id === id)));
      if (targets.size === 0) return undefined;
      // Refused before ANY mutation, the grab clear below included (invariant
      // 4): a d0-moving posture change on a Shape used on both sides of a
      // mirror would write two different cut sets to it; and any posture
      // change on a leaning part (splayed legs spec §3.2), returned so a
      // caller can show it (the Posture field reads the same decider).
      const refused = postureRefusal(get().doc, [...targets], patch.posture) ?? turnRefusal(get().doc, [...targets], patch.rotation)
        // fu 1125: not inside a gesture (a gizmo drag): the follow does not run there, so nothing is left stale (final review F1).
        ?? (get().gesturing ? null : heightRefusal(get().doc, [...targets], patch.position));
      if (refused !== null) return refused;

      // Invariant 24: a grab holds a world position captured at grab time, not
      // a reference to the board. Properties stays fully live in Move mode
      // (App renders it unconditionally, and commitSnapMove leaves the moved
      // parts selected), so a Length or Posture edit reachable from the
      // panel can relocate the grabbed board out from under its own captured
      // point. Clearing here — conditionally, only when the grabbed board is
      // among the targets, the same shape as deleteBoards' guard just below — is what
      // keeps that invariant's enumeration true; committing afterward would
      // otherwise apply a delta derived from a position that no longer
      // describes anything.
      const grabbed = get().grabbed;
      if (grabbed && targets.has(grabbed.owner.id)) set({ grabbed: null });

      // BOTH TAPE FIELDS ARE DELIBERATELY ABSENT HERE, and their absence is the
      // rule rather than an omission: they are governed by the
      // dropHeldIfGone(id) call at the bottom of this action instead.
      //
      // A board-precise clause — the shape `grabbed` uses above — asks "did
      // this board change", and that is too loose for a captured point,
      // because `updateBoard` is also the ONLY rename path (there is no
      // renameBoard) and `{ name }`, `{ material }` and `{ grain }` move no
      // point at all. The anchor had such a clause and it destroyed a whole
      // measurement on a rename: nulling `tapeAnchor` nulls the hover through
      // TapeTool's anchor effect, which unmounts the readout. The hover had
      // one and it desynced the two halves — marker and measuring line still
      // drawn, readout showing no target. One argument, both fields, so one
      // survival test governs both.
      //
      // `grabbed` keeps its board-precise clause on purpose: it is Move-tool
      // state that predates this round by two, and narrowing it is a behaviour
      // change to a shipped tool rather than a fix to this one. Recorded in
      // the round's follow-ups rather than changed in passing.

      // A shaped target's shared fields are written ONCE, into its shape, so
      // every user sees them without propagation (components spec §4.1). The
      // other users are still patched, with only the shared part of the patch,
      // for ONE reason: a posture change must re-pivot each about its own
      // centre (invariant 2), since posture is shared and a min corner is not.
      // Their shape writes agree with the targets', so applyWorldEdits merges
      // them. Name, position and rotation never reach them — but patchBoard may
      // move a leaning mate's corner so a shared resize keeps ITS pivot
      // (splayed legs spec §3.2, per user). The board-precise
      // `grabbed` clause above is for the TARGETS only; the other users' held
      // points go through the point-precise test below.
      // A lean never reaches them (splayed legs spec §3.4): it is in each part's OWN hand, so a mate across a mirror
      // would lower the target's world lean through its flip and write a different one to the same Shape (a
      // disagreeing edit); and a lean moves no min corner, so a mate has nothing to re-pivot. The target's own write
      // into the Shape reaches every user, a removal (`lean: undefined`, sharedPatch) included. `tenons` and `dovetails`
      // are left out for the same reason (fu 505): each is in its part's own hand and moves no min corner. fu 672 made it a
      // POSITIVE list: a mate gets only `MATE_KEYS`, what moves its min corner (`posture` through the reorient pivot, the
      // three sizes through it and a leaning mate's kept pivot). Every feature list (`cuts`, `angleCuts`, `holes`,
      // `curves`, `profiles`, `bands`, and the joinery lists) is in its part's own hand, and so is everything else
      // shared (`material`, `grain`, `cornerRule`, `hardware`) as far as the mate is concerned: the target's write reaches it.
      const shared = mateOnly(sharedPatch(patch));
      const others = Object.keys(shared).length === 0 ? new Set<string>() : shapeMates(world, targets);
      // Through mapWorld (assemblies spec §5.1): patchBoard runs on WORLD parts,
      // and only what it changed is written back, position as a delta.
      const t = oneEditPerTarget(get().doc, targets);
      // Each mate through an occurrence on its target's side of any mirror
      // (postureRefusal guarantees one exists for a d0-moving posture change),
      // so every lowering writes the same cuts to the Shape (spec §4, amended).
      const sideOfShape = new Map(world.filter((b) => targets.has(b.id) && b.shape).map((b) => [b.shape!, sideAt(get().doc, b.id)]));
      const shapeOf = new Map(world.map((b) => [b.id, b.shape]));
      const mates = sameSideFirst(get().doc, others, (id) => { const sh = shapeOf.get(id); return sh === undefined ? undefined : sideOfShape.get(sh); });
      const o = new Set([...oneEditPerTarget(get().doc, [...t, ...mates])].filter((id) => !t.has(id)));
      // fu 1002: ONE target per Shape carries the shared keys (the first in the ids' order). A later target of the same Shape
      // gets its OWN fields and `MATE_KEYS` only, exactly as a mate: across a mirror its own lowering of a feature list would
      // write a different list to the same Shape (a disagreeing edit); the first target's write reaches it.
      const shapeTaken = new Set<string>();
      const secondary = new Set<string>();
      for (const id of t) {
        const sh = shapeOf.get(id);
        if (sh === undefined) continue;
        if (shapeTaken.has(sh)) secondary.add(id);
        else shapeTaken.add(sh);
      }
      const secondPatch = { ...ownPatch(patch), ...shared };
      // fu 436 + 448: a SECTION edit (width or thickness) outside a gesture carries the leg follow in the same edit; fu 1119:
      // a LENGTH edit too, for a seat (the follow ignores a leg's length); fu 1117: a seat's move or turn too; fu 1120 (c): a leg's own move or Turn too.
      const follows = ('width' in patch || 'thickness' in patch || 'length' in patch || 'position' in patch || 'rotation' in patch)
        && !get().gesturing;
      edit((doc) => {
        // fu 1120 (c) D1: a leaning target's Turn keeps its WORLD lean (`turnedLean`, on the world part: its own turn-0 frame,
        // mirror-flipped); a linked one was refused above (`turnRefusal`). The lean edit then carries the leg follow (`changed`).
        const turn = (b: Board, p: Partial<Board>) => (p.rotation !== undefined && tilts(b) ? { ...p, lean: turnedLean(b, p.rotation) } : p);
        const patched = mapWorld(withHardwareTypes(withBandTypes(adopt ? upsertMaterials(doc, adopt) : doc, bandTypes), hardwareTypes), (w) => w.map((b) =>
          secondary.has(b.id) ? patchBoard(b, turn(b, secondPatch)) : t.has(b.id) ? patchBoard(b, turn(b, patch)) : o.has(b.id) ? patchBoard(b, shared) : b));
        return follows ? followLegs(doc, patched, t) : patched;
      });

      // Point-precise, and AFTER the edit for the reason dropHeldIfGone's own
      // comment gives: the question is what the board offers once the edit has
      // landed. A rename leaves every point exactly where it was, so both the
      // anchor and the latched hover survive; a Length, Posture, Rotation or
      // Position change moves them, so they drop. A guide-owned anchor on no
      // part falls through untouched — heldOnBoard requires `heldBoard` to name
      // this part — which is the same behaviour the deleted clause had. `grabbed` was
      // already nulled above if it named this board, so reaching it here is a
      // no-op rather than a second opinion. Every held point is judged: a
      // shape's Length moves every user's points, not only the targets'.
      judgeHeld();
      return undefined;
    },

    applyMaterials: (upserts, assign, bandTypes, hardwareTypes) => {
      if (readOnly()) return; // exploded: refuse at entry (invariant 47)
      if (assign) {
        const before = get().doc;
        // Only copies something uses or the assignment makes used, as the plain path below: an unused upsert is pruned
        // straight back out as a NEW object, so an unchanged assignment would push an empty undo entry (code review S6).
        // fu 1041: judged WITH the planned band types, so a wood only a new or changed edging uses is kept.
        const usedNow = materialUses(withBandTypes(before, bandTypes));
        const carried = upserts.filter((m) => usedNow.has(m.id) || m.id === assign.material);
        get().updateBoards(assign.ids, { material: assign.material }, carried, bandTypes, hardwareTypes);
        // updateBoards edits nothing when no id names a part or a posture refusal bails: the upserts must not be
        // lost with it (App reports the Save as done), so fall through to the plain path below.
        if (get().doc !== before) return;
      }
      // Only copies something uses: an unused upsert would be pruned straight back out, but as a NEW object,
      // so edit()'s same-object test would miss it and push an empty undo entry (invariant 4).
      // fu 1041: judged WITH the planned band types, so a wood only a new or changed edging uses is kept.
      const used = materialUses(withBandTypes(get().doc, bandTypes));
      const kept = upserts.filter((m) => used.has(m.id));
      if (kept.length > 0 || bandTypes !== undefined || hardwareTypes !== undefined) edit((doc) => withHardwareTypes(withBandTypes(kept.length > 0 ? upsertMaterials(doc, kept) : doc, bandTypes), hardwareTypes));
      // fu 783: snap points read the band types (a mortise's, slot's or kerf's clean/faulted reading), so a held point on one of
      // them is judged after a band type edit, as after any edit that could take its feature away (inv 24, point-precise).
      if (bandTypes !== undefined) judgeHeld();
    },

    deleteBoard: (id) => get().deleteBoards([id]),

    deleteBoards: (ids) => {
      if (readOnly()) return; // exploded: refuse at entry, before any side effect (spec §4.2)
      // Refused mid-gesture (fu 209): the drag's lazy snapshot is taken, so the delete would merge into its undo entry.
      if (get().gesturing) return;
      // Ids are item paths: a part or an assembly, at any depth (assemblies spec §4.2).
      const paths = itemPaths(get().doc);
      const doomed = new Set(ids.filter((id) => paths.has(id)));
      // Guarded before edit(): a no-op would push an undo entry (invariant 4).
      if (doomed.size === 0) return;
      // A grab on a board being deleted has nothing left to move, an anchor
      // on one has nothing left to measure from, and a latched hover on one
      // has nothing left to measure TO — invariant 24, all three instances.
      //
      // Board-precise is exactly right HERE, unlike in updateBoard: a deleted
      // board offers no snap points at all, so "is this point still on offer"
      // and "is this a deleted board" are the same question with the same
      // answer for every point on it.
      const { grabbed, tapeAnchor, tapeHover } = get();
      const onDoomed = (p: SnapPoint | null) => { const b = p && heldBoard(p); return !!b && isCovered(b, doomed); };
      if (grabbed && isCovered(grabbed.owner.id, doomed)) set({ grabbed: null });
      if (onDoomed(tapeAnchor)) {
        set({ tapeAnchor: null, tapeAxis: null });
      }
      if (onDoomed(tapeHover)) {
        set({ tapeHover: null });
      }
      edit(
        // Pruning unused definitions and shapes, and dissolving a shape left
        // with one user, ride in removeItems (assemblies spec §4.2, components §3.2).
        (doc) => removeItems(doc, [...doomed]),
        () => get().selectedIds.filter((id) => !isCovered(id, doomed)),
      );
      // A delete that empties an assembly removes it (fu 226), and the open
      // level may be that assembly: close to the deepest level left, as restore does.
      let open = get().openPath;
      while (open !== null && !instanceAt(get().doc, open)) open = parentPath(open);
      if (open !== get().openPath) set({ openPath: open, ...selectionPatch([], get().hiddenIds, open) });
      // A deleted part in a shared definition vanishes from every copy; a missing
      // part offers no points, so judgeHeld drops what was held on the others.
      judgeHeld();
      // The entry edit() pushed already recorded the set as it was. Filtered
      // against the NEW document, not only the doomed paths: a part deleted in
      // a shared definition is gone from every copy (fu 213, components §4.2).
      reconcileHidden();
    },

    duplicateBoard: (id) => get().duplicateBoards([id]),

    duplicateBoards: (ids) => {
      // Walk the ids in the order given — the selection's insertion order —
      // so the copies come out in that order within each kind: parts first, then
      // assemblies (the new selection lists the new parts, then the new assemblies).
      // Ids are item paths; every copy lands in its source's container, and
      // an assembly copies with its own definitions (assemblies spec §4.2).
      const doc = get().doc;
      const sources = [...new Set(ids)].filter((id) => itemPaths(doc).has(id));
      if (sources.length === 0) return;
      const container = parentPath(sources[0]!);
      const sameContainer = sources.filter((id) => parentPath(id) === container);
      const taken: Named[] = [...siblingsOf(doc, container)];
      const boards: StoredBoard[] = [];
      const instances: Instance[] = [];
      for (const id of sameContainer) {
        const part = partAt(doc, id);
        if (part) {
          const c = copyBoard(part, part.position, taken);
          taken.push(c);
          boards.push(c);
          continue;
        }
        const inst = instanceAt(doc, id);
        if (!inst) continue;
        const named = { ...shareInstance(inst), name: uniqueName(inst.name, taken) };
        taken.push(named);
        instances.push(named);
      }
      edit(
        (d) => insertItems(d, container, { boards, instances }),
        () => [...boards.map((b) => joinPath(container, b.id)), ...instances.map((i) => joinPath(container, i.id))],
      );
    },

    copyInRow: (ids, count, axis, sign, step) => {
      // Guarded before edit(): a refusal writes nothing (invariant 4). The
      // caller has run rowLayout; this re-checks only what would make a bad row.
      if (!Number.isInteger(count) || count < 2 || count > MAX_ROW) return;
      if (!Number.isFinite(step) || step <= 0) return;
      if (sign !== 1 && sign !== -1) return;
      const doc = get().doc;
      const all = [...new Set(ids)].filter((id) => itemPaths(doc).has(id));
      if (all.length === 0) return;
      // One container per row: the selection's (selectionPatch keeps it to one level).
      const container = parentPath(all[0]!);
      const sources = all.filter((id) => parentPath(id) === container);
      const taken: Named[] = [...siblingsOf(doc, container)];
      const boards: StoredBoard[] = [];
      const instances: Instance[] = [];
      const lin = containerLinear(doc, container);
      for (let k = 1; k < count; k += 1) {
        // From the ORIGINAL every time, never the previous copy: a running sum
        // drifts by an ulp per copy. Never rounded (invariant 25). The step is
        // a WORLD shift, turned into the container's frame, exactly (spec §4.2).
        const w: [number, number, number] = [0, 0, 0];
        w[axis] = k * step * sign;
        const local = toLocal(lin, w);
        const at = (p: readonly number[]) =>
          p.map((v, a) => (local[a] === 0 ? v : v + local[a]!)) as [number, number, number];
        for (const id of sources) {
          const part = partAt(doc, id);
          if (part) {
            const c = copyBoard(part, at(part.position), taken);
            taken.push(c);
            boards.push(c);
            continue;
          }
          const inst = instanceAt(doc, id);
          if (!inst) continue;
          const named = { ...shareInstance(inst), position: at(inst.position), name: uniqueName(inst.name, taken) };
          taken.push(named);
          instances.push(named);
        }
      }
      edit(
        (d) => insertItems(d, container, { boards, instances }),
        () => [...sources, ...boards.map((b) => joinPath(container, b.id)), ...instances.map((i) => joinPath(container, i.id))],
      );
    },

    // Selection is view state, not document state — deliberately not undoable.
    // Same rule as edit()'s: a held grab's owner must stay selected (selectionPatch). This
    // is the path the parts list takes, which is the only way to change which
    // board the Move tool will move (BoardMesh's `selectable` is false in
    // move mode, deliberately — design §4).
    //
    // `tapeAnchor` is DELIBERATELY NOT dropped by any of these three, the same prohibition
    // edit() carries and for the same reason (design §4.2): the rule above is
    // about the Move tool's selected-board grab set, and the tape has no such
    // restriction. Picking a part out of the parts list mid-measurement must
    // not silently discard the anchor. `tapeHover` is left alone here too,
    // for the same reason. A test pins the ANCHOR half of that here; the
    // hover's is pinned at edit()'s selection callback (two tests latch a
    // hover across addBoard()), not at this action.
    // `null` is the user's "select nothing" (the viewport miss): it clears BOTH kinds, explicitly, rather than through
    // the empty-parts rule, which deliberately keeps the guides (selectable-guides spec §3.3).
    selectBoard: (id) => set(id === null ? { ...selectionPatch([]), selectedGuideIds: [], selectedDimension: null } : selectionPatch([id])),

    // Toggling while PARTS are selected starts a new guide selection: the current guide selection is empty then, since
    // the kinds never mix.
    selectGuide: (id, toggle) => {
      const ids = get().selectedGuideIds;
      set(guideSelectionPatch(!toggle ? [id] : ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    },

    selectGuides: (ids) => set(guideSelectionPatch(ids)),

    toggleSelected: (id) => {
      const ids = get().selectedIds;
      set(selectionPatch(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    },

    // The open level's visible items: selectionPatch drops hidden ids and anything off that level.
    selectAll: () => set(selectionPatch(childrenOf(get().doc, get().openPath))),

    groupSelected: () => {
      const { doc, selectedIds, openPath } = get();
      const r = groupItems(doc, openPath, selectedIds);
      if (!r) return;
      editRekeyed(r.rekey, () => r.doc, () => [r.path]);
    },

    ungroupSelected: () => {
      let doc = get().doc;
      const { dimensions } = doc;
      const children: string[] = [];
      const kept: string[] = [];
      const steps: Array<{ rekey: Rekey; lift: Lift }> = [];
      for (const id of get().selectedIds) {
        const r = ungroupItem(doc, id);
        // A selected plain part stays selected where it was; the ungrouped
        // children follow it.
        if (!r) { kept.push(id); continue; }
        // The next step judges landing paths against the anchors where THIS step put them (ungroupItem's taken rule,
        // inv 65); the entry itself re-keys the original anchors once, through the composed re-key below.
        doc = rekeyDimensions(r.doc, r.rekey);
        children.push(...r.children);
        steps.push(r);
      }
      if (steps.length === 0) return;
      // Each step's paths are the previous step's output: compose in order.
      const through = (p: string) => steps.reduce<string[]>((ps, st) => ps.flatMap((q) => st.lift(q) ?? [st.rekey(q)]), [p]);
      editRekeyed((p) => steps.reduce((q, st) => st.rekey(q), p), () => ({ ...doc, dimensions }), () => [...kept, ...children], through);
    },

    turnAssembly: (path, rotation) => {
      if (readOnly()) return; // exploded: refuse at entry, before any side effect (spec §4.2)
      const inst = instanceAt(get().doc, path);
      if (!inst || inst.rotation === rotation) return;
      // fu 1120 (b): a seat turned in its assembly while its legs stay put carries them (the seat follow), in this one edit.
      edit((doc) => followLegs(doc, turnInstanceOp(doc, path, rotation), worldIdsUnder(doc, [path]), true));
      // A turn inside a shared definition moves parts under the other copies too.
      judgeHeld();
    },

    mirrorAssembly: (path, mirrored) => {
      if (readOnly()) return; // exploded: refuse at entry, before any side effect (spec §4.2)
      const next = setMirrored(get().doc, path, mirrored);
      if (next === get().doc) return; // invariant 4
      // fu 1120 (b): a seat reflected in its assembly while its legs stay put carries them (each pin stays with its leg).
      edit((doc) => followLegs(doc, next, worldIdsUnder(doc, [path]), true));
      // The assembly's parts moved (reflected), in every copy if it is nested in a shared definition.
      judgeHeld();
    },

    mirrorLinkedPart: (path, mirrored) => {
      if (readOnly()) return; // exploded: refuse at entry (invariant 47)
      const p = partAt(get().doc, path);
      if (!p || !isShaped(p) || (p.mirrored === true) === mirrored) return; // invariant 4
      // Written to the STORED part's own fields, never through updateBoard: the flag is an own field, and a world edit
      // would lower through it as a shared change. Stored only as true (spec §3): unticking removes the key.
      const a = containerLinear(get().doc, parentPath(path)).rotation;
      const next = { ...withoutFlag(p), rotation: inverseTurn(addTurns(addTurns(a, a), p.rotation)), ...(mirrored ? { mirrored: true as const } : {}) };
      // fu 1120 (b): a seat's own mirror carries its legs, in this one edit. It needs a Shape (`isShaped`), whose ONE row set
      // serves every user, so the re-bore is judged over every copy and refused unless they agree (both layouts measured were
      // refused: a partner over its own legs, one over none); a refused group writes nothing, pins included: the plain mirror.
      // fu 1120 (c) D2: and a leg's own mirror carries its joint (no `seatsOnly`: its WORLD lean changed, so it follows as a lean edit).
      edit((doc) => followLegs(doc, setStored(doc, path, next), worldIdsUnder(doc, [path])));
      // Its features moved (reflected), in every copy if the part sits in a shared definition.
      judgeHeld();
    },

    copyMirrored: (path) => {
      const r = mirroredCopy(get().doc, path);
      if (!r) return;
      edit(() => r.doc, () => [r.path]);
    },

    makeUnique: (path) => {
      const next = makeUniqueItem(get().doc, path);
      if (!next) return; // invariant 4
      edit(() => next);
    },

    selectCopies: (path) => {
      const doc = get().doc;
      const inst = instanceAt(doc, path);
      if (!inst) return;
      const container = parentPath(path);
      const c = containerAt(doc, container);
      if (!c) return;
      set(selectionPatch(c.instances.filter((i) => i.definition === inst.definition).map((i) => joinPath(container, i.id))));
    },

    renameItem: (path, typed) => {
      const doc = get().doc;
      // Exploded: nothing is written, so report what IS stored (invariant 9).
      if (get().explode > 0) return instanceAt(doc, path)?.name ?? partAt(doc, path)?.name ?? typed;
      const name = uniqueName(cleanName(typed), siblingsOf(doc, parentPath(path)), lastSegment(path));
      const inst = instanceAt(doc, path);
      if (inst) {
        if (name !== inst.name) {
          edit((d) => updateContainer(d, parentPath(path), (c) => ({
            ...c, instances: c.instances.map((i) => (i.id === inst.id ? { ...i, name } : i)),
          })));
        }
        return name;
      }
      const part = partAt(doc, path);
      if (part && name !== part.name) get().updateBoards([path], { name });
      return name;
    },

    openAssembly: (path) => {
      if (!instanceAt(get().doc, path)) return;
      // fu 596 (the user's ruling): entering starts with nothing selected, guides included, as leaving selects only the
      // assembly it leaves. Written only when there is a guide selection to clear (no fresh array on a re-assertion).
      set({ openPath: path, ...selectionPatch([], get().hiddenIds, path), ...(get().selectedGuideIds.length > 0 ? guideSelectionPatch([]) : {}), selectedDimension: null });
    },

    closeAssembly: () => {
      const open = get().openPath;
      if (open === null) return;
      const up = parentPath(open);
      set({ openPath: up, ...selectionPatch([open], get().hiddenIds, up) });
    },

    selectItem: (path, toggle) => {
      const open = parentPath(path);
      if (open !== get().openPath) {
        set({ openPath: open, ...selectionPatch([path], get().hiddenIds, open) });
        return;
      }
      if (toggle) get().toggleSelected(path);
      else get().selectBoard(path);
    },

    clickPart: (occ, toggle) => {
      const { open, target } = clickTarget(occ, get().openPath);
      if (open !== get().openPath) {
        set({ openPath: open, ...selectionPatch([target], get().hiddenIds, open) });
        return;
      }
      if (toggle) get().toggleSelected(target);
      else get().selectBoard(target);
    },

    openPart: (occ) => {
      const { target } = clickTarget(occ, get().openPath);
      if (instanceAt(get().doc, target)) get().openAssembly(target);
    },

    hideSelected: () => {
      const { hiddenIds, selectedIds } = get();
      applyHidden([...hiddenIds, ...selectedIds]);
    },

    // Hides every item at the open level that is not selected. With nothing
    // selected this would hide them all, so it does nothing.
    hideUnselected: () => {
      const { hiddenIds, selectedIds, doc } = get();
      if (selectedIds.length === 0) return;
      applyHidden([...hiddenIds, ...childrenOf(doc, get().openPath).filter((id) => !selectedIds.includes(id))]);
    },

    showAll: () => applyHidden([], []),

    setHidden: (id, hidden) => {
      const { hiddenIds } = get();
      applyHidden(hidden ? [...hiddenIds, id] : hiddenIds.filter((x) => x !== id));
    },

    // Guide hides (selectable-guides spec §3.4): the same gate, the part set passed through unchanged.
    hideSelectedGuides: () => {
      const { hiddenIds, hiddenGuideIds, selectedGuideIds } = get();
      applyHidden(hiddenIds, [...hiddenGuideIds, ...selectedGuideIds]);
    },

    hideOtherGuides: () => {
      const { hiddenIds, hiddenGuideIds, selectedGuideIds, doc } = get();
      if (selectedGuideIds.length === 0) return;
      applyHidden(hiddenIds, [...hiddenGuideIds, ...doc.guides.map((g) => g.id).filter((id) => !selectedGuideIds.includes(id))]);
    },

    setGuideHidden: (id, hidden) => {
      const { hiddenIds, hiddenGuideIds } = get();
      applyHidden(hiddenIds, hidden ? [...hiddenGuideIds, id] : hiddenGuideIds.filter((x) => x !== id));
    },

    setDocumentName: (name) => {
      if (name === get().doc.name) return; // a no-op writes nothing: no empty undo entry
      edit((doc) => ({ ...doc, name }));
    },
    setUnitsDisplay: (display) => {
      if (get().doc.units.display === display) return;
      edit((doc) => ({ ...doc, units: { ...doc.units, display } }));
    },
    setKerf: (kerf) => {
      // The loader DEFAULTS a kerf outside [0, 1) (v4→v5), so one stored there would be silently replaced on the next
      // open: refused here, never clamped.
      if (!Number.isFinite(kerf) || kerf < 0 || kerf >= 1 || get().doc.stock.kerf === kerf) return;
      edit((doc) => ({ ...doc, stock: { ...doc.stock, kerf } }));
    },
    // Fu 557: the loader DEFAULTS an allowance outside [0, limit), so one stored there would be silently replaced on the next open:
    // refused here, never clamped (setKerf's rule).
    setGlueWidth: (inches) => {
      if (!Number.isFinite(inches) || inches < 0 || inches >= GLUE_WIDTH_LIMIT || get().doc.stock.glueWidth === inches) return;
      edit((doc) => ({ ...doc, stock: { ...doc.stock, glueWidth: inches } }));
    },
    setGlueLength: (inches) => {
      if (!Number.isFinite(inches) || inches < 0 || inches >= GLUE_LENGTH_LIMIT || get().doc.stock.glueLength === inches) return;
      edit((doc) => ({ ...doc, stock: { ...doc.stock, glueLength: inches } }));
    },
    // Fu 487/499: refused outside the loader's range, never clamped (setKerf's rule).
    setProud: (inches) => {
      if (!Number.isFinite(inches) || inches < 0 || inches >= PROUD_LIMIT || get().doc.stock.proud === inches) return;
      edit((doc) => ({ ...doc, stock: { ...doc.stock, proud: inches } }));
    },

    setProjectPrice: (material, price, size) => {
      const doc = get().doc;
      if (!priceableMaterial(material, doc.materials)) return PROJECT_PRICE_NO_MATERIAL;
      const sizeRefusal = pieceSizeRefusal(material, size);
      if (sizeRefusal !== null) return sizeRefusal;
      if (price !== null && !validProjectPrice(price)) return PROJECT_PRICE_REFUSED;
      // The entry this edit is about: the unsized one, or the one priced at the same size (P2).
      const same = (p: ProjectPrice) => p.material === material
        && (size === undefined ? p.size === undefined : p.size !== undefined && sameSize(p.size, size));
      const now = doc.prices.find(same);
      if ((price === null ? undefined : price) === now?.price) return null;
      const at = now?.size ?? (size === undefined ? undefined : { thickness: size.thickness, width: size.width, length: size.length });
      const entry: ProjectPrice | null = price === null ? null : at === undefined ? { material, price } : { material, size: at, price };
      edit((d) => ({
        ...d,
        prices: entry === null ? d.prices.filter((p) => !same(p))
          : now === undefined ? [...d.prices, entry] : d.prices.map((p) => (same(p) ? entry : p)),
      }));
      return null;
    },

    // `tapeHover` goes with the anchor in all three wholesale-rewrite actions
    // (here, undo and redo), for the reason invariant 24 states as its own
    // test: a wholesale rewrite of `doc.boards` can invalidate a held point by
    // moving it OR by removing its owner, and every board can move at once, so
    // no per-owner condition would be meaningful. Blanket is defensible for
    // one narrow reason, shared by every site that does it — the anchor is
    // nulled in the SAME statement, so the latch is already over and there is
    // nothing left to preserve. The full enumeration of which writers are
    // survival-tested, which are owner-conditional and which are blanket lives
    // at `tapeHover`'s declaration; do not restate a count here, which is how
    // this comment went stale once already.
    replaceDocument: (doc) =>
      set({
        doc,
        selectedIds: [],
        selectedGuideIds: [],
        hiddenIds: [],
        hiddenGuideIds: [],
        openPath: null,
        past: [],
        future: [],
        grabbed: null,
        tapeAnchor: null,
        tapeHover: null,
        tapeAxis: null,
        capRefused: null,
        tapeNotice: null,
        hoveredDimension: null,
        selectedDimension: null,
        explode: 0,
        section: null,
        xray: false,
        stretchGuide: null,
        // Fu 3: a focus request for the replaced document's new part.
        pendingLengthFocus: false,
        // Follow-up 148. NOT the same reason as the held points above: those
        // clear because the world they name has been replaced, while these
        // clear because a gesture belongs to the component that opened it and
        // that component may be gone without ever having closed it. The reset
        // stops HERE — adding these two beside `grabbed: null` in undo/redo
        // would split one focused field's gesture in half after a Ctrl+Z,
        // which is a behaviour change with no defect behind it.
        gesturing: false,
        gestureSnapshotTaken: false,
      }),

    undo: () => {
      const { past, future, doc, hiddenIds, hiddenGuideIds, selectedIds } = get();
      // Refused mid-gesture (fu 208), as a hide is (invariant 43): popping the drag's own entry left its later edits with
      // none (the snapshot flag still set), and an undone resize slid under the gizmo's proxy.
      if (past.length === 0 || get().explode > 0 || get().gesturing) return;
      const previous = past[past.length - 1]!;
      // Undo ends a run of eye toggles: popping a LATER entry can leave the run's
      // entry on top again, and the identity check would wrongly continue it.
      hideRunEntry = null;
      set({
        past: past.slice(0, -1),
        future: [{ doc, hiddenIds, hiddenGuideIds }, ...future].slice(0, HISTORY_LIMIT),
        ...restore(previous, doc, selectedIds),
      });
    },

    redo: () => {
      const { past, future, doc, hiddenIds, hiddenGuideIds, selectedIds } = get();
      if (future.length === 0 || get().explode > 0 || get().gesturing) return;   // refused mid-gesture, as undo (fu 208)
      const next = future[0]!;
      hideRunEntry = null; // a redo ends a run, like undo
      set({
        past: [...past, { doc, hiddenIds, hiddenGuideIds }].slice(-HISTORY_LIMIT),
        future: future.slice(1),
        ...restore(next, doc, selectedIds),
      });
    },

    canUndo: () => get().past.length > 0,
    canRedo: () => get().future.length > 0,

    beginGesture: () => set({ gesturing: true, gestureSnapshotTaken: false }),
    endGesture: () => set({ gesturing: false, gestureSnapshotTaken: false }),

    /**
     * A quarter-thickness dado in the broad face, a quarter of the way along.
     * Chosen to be visible and legal on any board rather than to be a common
     * joint: it is a starting point to edit, and every number in it is a
     * fraction of the board's own dimensions, so it fits whatever it lands on.
     */
    addCut: (boardId) => {
      if (readOnly()) return null; // exploded: refuse at entry, before any side effect (spec §4.2)
      const world = worldParts(get().doc);
      const board = world.find((b) => b.id === boardId);
      if (!board) return null;
      const cut: Cut = {
        id: nextId(),
        face: 'thickness',
        // fu 215: on-edge's thickness axis is reversed (schema 12), so its 'max' side is the face away from the
        // default camera; 'min' there is the world +Z face (the pre-v12 placement at every turn). Flat and
        // upright keep 'max' (world +Y / the facing side).
        from: board.posture === 'on-edge' ? 'min' : 'max',
        across: 'width',
        offset: board.length / 4,
        width: Math.min(0.75, board.length / 4),
        depth: board.thickness / 2,
        stopMin: 0,
        stopMax: 0,
      };
      // Dovetails spec §3.6: a cut reaching a dovetailed end's zone refuses, before edit().
      const zone = cutZoneRefusal(get().doc, board, cut);
      if (zone) return zone;
      const slot = slotRefusal(get().doc, board, { ...board, cuts: [...board.cuts, cut] }); // splined miters spec §4
      if (slot) return slot;
      // Through mapWorld (assemblies spec §5.1). On a shaped part the cuts are
      // the shape's, so ONE cut with ONE id reaches every user (components
      // spec §4.1); no other part is touched.
      edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId ? { ...b, cuts: [...b.cuts, cut] } : b))));
      judgeHeld();
      return null;
    },

    // Cuts are patched here rather than through updateBoard on purpose:
    // updateBoard reorients when a patch changes rotation or posture, and
    // `cuts` is deliberately absent from that predicate (invariant 2). A cut
    // removes stock from inside the board's AABB — it changes no extent and
    // moves nothing — so a reorient on a cut change would be a no-op pivot.
    //
    // Guarded before edit(), same as updateBoard/deleteBoard/duplicateBoard:
    // an unmatched board or cut id must be a true no-op, not just non-throwing.
    // edit() pushes nothing only when its function returns the SAME document;
    // a fresh object for an unmatched id would leave a no-op undo entry
    // (invariant 4) and wipe redo.
    updateCut: (boardId, cutId, patch) => {
      if (readOnly()) return null; // exploded: refuse at entry, before any side effect (spec §4.2)
      const world = worldParts(get().doc);
      const board = world.find((b) => b.id === boardId);
      const cur = board?.cuts.find((c) => c.id === cutId);
      if (!board || !cur) return null;
      // A patch that changes no field is a no-op: no undo entry, redo kept (invariant 4; code review S4). Every field but
      // `id` is in the inv 40 table, and the id is never patched.
      // Half a sliding dovetail is never edited alone (spec S6).
      if (cur.undercut !== undefined) return SLIDING_HALF_LOCKED;
      const patched: Cut = { ...cur, ...patch, id: cur.id };
      if (CUT_GEOMETRY_KEYS.every((k) => patched[k] === cur[k])) return null;
      // Dovetails spec §3.6: the edited cut reaching a dovetailed end's zone refuses, before edit().
      const zone = cutZoneRefusal(get().doc, board, patched);
      if (zone) return zone;
      const slot = slotRefusal(get().doc, board, { ...board, cuts: board.cuts.map((c) => (c.id === cutId ? patched : c)) });
      if (slot) return slot; // splined miters spec §4
      // Through mapWorld (assemblies spec §5.1); a shaped part's cuts are its
      // shape's, so every user sees the edit (components spec §4.1).
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId
          ? { ...b, cuts: b.cuts.map((c) => (c.id === cutId ? { ...patched } : c)) }
          : b)));
      judgeHeld();
      return null;
    },

    removeCut: (boardId, cutId) => {
      if (readOnly()) return; // exploded: refuse at entry, before any side effect (spec §4.2)
      const world = worldParts(get().doc);
      const board = world.find((b) => b.id === boardId);
      if (!board || !board.cuts.some((c) => c.id === cutId)) return;
      // Through mapWorld (assemblies spec §5.1); see updateCut.
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, cuts: b.cuts.filter((c) => c.id !== cutId) } : b)));
      judgeHeld();
    },

    // Angle cuts (angle-cuts spec §7): through mapWorld like cuts, so a shaped part's angle cuts are its
    // shape's and every user sees the edit (invariant 45); several in one call are one undo entry
    // (Miter's "both ends", chunk 2). Held points are re-judged after, as for cuts (invariant 24).
    addAngleCuts: (boardId, cuts) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || cuts.length === 0) return null;
      const added = cuts.map((c) => ({ ...copyAngleCut(c as AngleCut), id: nextId() }));
      const clear = jointClearRefusal(get().doc, board, { ...board, angleCuts: [...board.angleCuts, ...added] });
      if (clear) return clear;
      const slot = slotRefusal(get().doc, board, { ...board, angleCuts: [...board.angleCuts, ...added] });
      if (slot) return slot; // splined miters spec §4
      edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId ? { ...b, angleCuts: [...b.angleCuts, ...added] } : b))));
      judgeHeld();
      return null;
    },
    updateAngleCut: (boardId, cutId, next) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      const cur = board?.angleCuts.find((c) => c.id === cutId);
      if (!board || !cur) return null;
      const after: AngleCut = { ...copyAngleCut(next as AngleCut), id: cutId };
      if (sameAngleCut(cur, after)) return null; // a no-op edit pushes no undo entry (invariant 4)
      const clear = jointClearRefusal(get().doc, board, { ...board, angleCuts: board.angleCuts.map((c) => (c.id === cutId ? after : c)) });
      if (clear) return clear; // joints on featured parts spec §4.2: judged before edit()
      // No slot guard (splined miters spec §9): an angle edit keeps the slots' numbers, and a fault it causes is KEPT and noted.
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, angleCuts: b.angleCuts.map((c) => (c.id === cutId ? after : c)) } : b)));
      judgeHeld();
      return null;
    },
    removeAngleCut: (boardId, cutId) => {
      if (readOnly()) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !board.angleCuts.some((c) => c.id === cutId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, angleCuts: b.angleCuts.filter((c) => c.id !== cutId) } : b)));
      judgeHeld();
    },

    stopChamfer: (boardId, cutId) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      const cut = board?.angleCuts.find((c) => c.id === cutId);
      if (!board || !cut) return null;
      const made = stoppedChamferOf(board, cut);
      if (!made) return null;
      const profile: ProfileCut = { ...copyProfile(made as ProfileCut), id: nextId() };
      const after: Board = { ...board, angleCuts: board.angleCuts.filter((c) => c.id !== cutId), profiles: [...board.profiles, profile] };
      const clear = jointClearRefusal(get().doc, board, after);
      if (clear) return clear;
      const slot = slotRefusal(get().doc, board, after);
      if (slot) return slot;
      edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId
        ? { ...b, angleCuts: b.angleCuts.filter((c) => c.id !== cutId), profiles: [...b.profiles, profile] } : b))));
      judgeHeld();
      return null;
    },

    // Hole rows (holes spec §7): through mapWorld like angle cuts, so a shaped part's rows are its shape's and every
    // user sees the edit (invariant 45). Held points are re-judged after (invariant 24): a hole can swallow a grabbed
    // lattice point (the mouth is air).
    addHoleRows: (boardId, rows, link, opts) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || rows.length === 0) return null;
      // Fu 665: the link's type is the project's, or a NEW Hinge type minted under an id not taken; else nothing is written.
      const types0 = get().doc.hardwareTypes;
      const taken = link !== undefined && types0.some((t) => t.id === link.type);
      if (link !== undefined && taken === (link.create === true)) return null;
      const hinge = HARDWARE_PRESETS.find((t) => t.name === 'Hinge')!;
      // Fu 1094: the presets' new types are the library's version when it holds one by that name (validated here, as `adoptedType`).
      const library = validateHardwareLibrary(opts?.library ?? []);
      const hingeName = uniqueName(hinge.name, types0);
      const newType: HardwareType | null = link?.create
        ? libraryMatch(library, types0, hingeName) ?? { id: link.type, name: hingeName, packSize: hinge.packSize, pricePerPack: null }
        : null;
      const linkType = newType?.id ?? link?.type;
      // Angled holes §3.1: the loader's ONE bound, decided before edit(). A leaning part takes holes (§7).
      if (!rows.every(tiltWithin)) return HOLE_TILT_PAST_BOUND;
      for (const r of rows) {
        const refused = headRefusal(r);
        if (refused) return refused;
        if (openRefused(r)) return HOLE_OPEN_NOT_PLAIN;
        const tapered = taperRefusal(r);
        if (tapered) return tapered;
        const angled = pointAngled(r, undefined);
        if (typeof angled === 'string') return angled;
        const p = plugged(angled, undefined, catalogOf(get().doc).ids);
        if (typeof p === 'string') return p;
      }
      const added = rows.map((r) => ({ ...storedHead(storedTilt(copyHoleRow(plugged(pointAngled(r, undefined) as typeof r, undefined, catalogOf(get().doc).ids) as HoleRow))), id: nextId() }));
      const zone = holesZoneRefusal(get().doc, board, added); // dovetails spec §3.6
      if (zone) return zone;
      const slot = slotRefusal(get().doc, board, { ...board, holes: [...board.holes, ...added] }); // splined miters spec §4
      if (slot) return slot;
      // Fu 600 (ruling R1): the Cam lock preset adds the marked cam type when none is, only when the rows it adds make a cam pair on
      // the part. Never a link to it (the type counts every fitting itself; a link would count twice).
      const after = { ...board, holes: [...board.holes, ...added] };
      const camType = opts?.cam && camPairRows(after).some((p) => added.some((r) => r.id === p.cam.id)) ? newCamType(get().doc) : null;
      // Fu 1090: the Bolt and nut preset's bolt, nut and washer (spec §5), planned from the row as stored, after every refusal.
      const bolt = opts?.bolt && added.length === 1
        ? boltHardwarePlan(withAdopted(get().doc, newType), added[0]!, board[added[0]!.face], isMetric(get().doc.units), library)
        : null;
      const types = [...(newType ? [newType] : []), ...(camType ? [camType] : []), ...(bolt ? bolt.types : [])];
      // One edit: the new types (if any), the rows, and the first row's links (shared fields: a Shape user's land on its Shape).
      const linked = (hw: Board['hardware']) => {
        let out = linkType !== undefined ? withHardwareLink(hw, linkType, added[0]!.id, 1) : hw;
        for (const l of bolt?.links ?? []) out = withHardwareLink(out, l.type, added[0]!.id, l.count);
        return out;
      };
      // Fu 1093: a reused undeclared bolt type gains its declaration in the same edit.
      const declared = (list: HardwareType[]) => withBoltDeclarations(list, bolt?.declare ?? []);
      edit((doc) => mapWorld(types.length > 0 || (bolt?.declare.length ?? 0) > 0 ? { ...doc, hardwareTypes: [...declared(doc.hardwareTypes), ...types] } : doc, (w) => w.map((b) => (b.id === boardId
        ? { ...b, holes: [...b.holes, ...added], ...(link || bolt ? { hardware: linked(b.hardware) } : {}) }
        : b))));
      judgeHeld();
      return null;
    },
    updateHoleRow: (boardId, rowId, next) => get().updateHoleRows(boardId, [{ rowId, next }]),
    updateHoleRows: (boardId, edits) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board) return null;
      const changed = new Map<string, HoleRow>();
      for (const { rowId, next } of edits) {
        const cur = board.holes.find((r) => r.id === rowId);
        if (!cur) return null; // a stale id: as the hole actions (updateHoleRow)
        if (!tiltWithin(next)) return HOLE_TILT_PAST_BOUND;
        const headRefused = headRefusal(next, cur);
        if (headRefused) return headRefused;
        if (openRefused(next)) return HOLE_OPEN_NOT_PLAIN;
        const tapered = taperRefusal(next);
        if (tapered) return tapered;
        const angled = pointAngled(next, cur);
        if (typeof angled === 'string') return angled;
        const plug = plugged(angled, cur, catalogOf(get().doc).ids);
        if (typeof plug === 'string') return plug;
        // Fu 1108 (final review): the peg's wood goes with the socket pin, as a plug's wood with its plug (no stray key kept).
        const after: HoleRow = { ...storedHead(storedTilt(copyHoleRow(pegWithPin(plug as HoleRow)))), id: rowId };
        if (!sameHoleRow(cur, after)) changed.set(rowId, after); // a no-op edit pushes no undo entry (invariant 4)
      }
      if (changed.size === 0) return null;
      const zone = holesZoneRefusal(get().doc, board, [...changed.values()]); // dovetails spec §3.6
      if (zone) return zone;
      const slot = slotRefusal(get().doc, board, { ...board, holes: board.holes.map((r) => changed.get(r.id) ?? r) });
      if (slot) return slot; // splined miters spec §4
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, holes: b.holes.map((r) => changed.get(r.id) ?? r) } : b)));
      judgeHeld();
      return null;
    },
    removeHoleRow: (boardId, rowId) => {
      if (readOnly()) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !board.holes.some((r) => r.id === rowId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, holes: b.holes.filter((r) => r.id !== rowId) } : b)));
      judgeHeld();
    },

    // Round tenons (round tenons spec §4): as hole rows, through mapWorld, so a shaped part's tenons are its Shape's
    // (written once, inv 45) and a mirrored user's world end is lowered through its mirror (inv 46). Every refusal is
    // judged on the WORLD part after the edit, before edit(). `withTenons` keeps canonical order and drops the key when
    // the list empties. Held points are re-judged after (invariant 24): a tenon cuts away its end's corners.
    addTenon: (boardId, end, diameter, length) => {
      if (readOnly() || get().gesturing) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board) return null; // a stale id: as the hole actions (addHoleRows)
      if (hasDovetails(board)) return dovetailRemoveFirst(nameOf(get().doc, board)); // dovetails spec §3.6
      if (fingerSets(board).length > 0) return boxRemoveFirst(nameOf(get().doc, board)); // as a dovetailed part
      if (tenonAt(board, end)) return TENON_END_TAKEN;
      if (!tenonSize(diameter) || !tenonSize(length)) return TENON_SIZE_POSITIVE;
      const added: RoundTenon = { id: nextId(), end, diameter, length };
      const fault = tenonFaults(withTenons(board, [...tenonsOf(board), added]), added)[0];
      if (fault) return tenonFaultText(fault);
      const rect = rectTenonHit(board, withTenons(board, [...tenonsOf(board), added])); // apron tenons spec §6
      if (rect) return rect;
      const slot = slotRefusal(get().doc, board, withTenons(board, [...tenonsOf(board), added])); // splined miters spec §4
      if (slot) return slot;
      edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId ? withTenons(b, [...tenonsOf(b), added]) : b))));
      judgeHeld();
      return null;
    },
    updateTenon: (boardId, tenonId, next) => {
      if (readOnly() || get().gesturing) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      const cur = board?.tenons?.find((t) => t.id === tenonId);
      if (!board || !cur) return null; // a stale id: as the hole actions (updateHoleRow)
      if (next.end !== cur.end) return TENON_END_FIXED;
      if (!tenonSize(next.diameter) || !tenonSize(next.length)) return TENON_SIZE_POSITIVE;
      // Fu 449: a tenon taper as a row's (0 or absent is straight, no key).
      if (next.taper !== undefined && next.taper !== 0 && !validTaper(next.taper)) return TAPER_BOUND;
      // Fu 1099 (h): a typed kerf turn is bounded (|a| <= 90, finite) BEFORE it is folded to its one stored form.
      if (next.wedgeAngle !== undefined && (!Number.isFinite(next.wedgeAngle) || Math.abs(next.wedgeAngle) > 90)) return WEDGE_TURN_BOUND;
      const kerf = next.wedgeSpread !== undefined ? foldKerf(next.wedgeSpread, next.wedgeAngle ?? 0) : undefined;
      // Every optional key by name, only when PRESENT (never `undefined`): a stretcher's typed `depth` (fu 479) and the wedge group
      // (fu 1099 (b)) ride the edit, so a diameter, length or taper edit never strips them (the depth's loss was found by reading,
      // fu 1099 (b), closed here). A partial or bad wedge group is the `wedges` fault, refused below.
      const after: RoundTenon = {
        id: tenonId, end: cur.end, diameter: next.diameter, length: next.length,
        ...(next.depth !== undefined ? { depth: next.depth } : {}),
        ...(next.taper ? { taper: next.taper } : {}),
        ...(next.wedges !== undefined ? { wedges: next.wedges } : {}),
        ...(next.wedgeDepth !== undefined ? { wedgeDepth: next.wedgeDepth } : {}),
        ...(next.wedgeKerf !== undefined ? { wedgeKerf: next.wedgeKerf } : {}),
        ...(kerf ? { wedgeSpread: kerf.wedgeSpread } : {}),
        ...(kerf?.wedgeAngle !== undefined && next.wedges !== undefined ? { wedgeAngle: kerf.wedgeAngle } : {}),
        ...(next.wedges !== undefined && next.wedgeMaterial !== undefined ? { wedgeMaterial: next.wedgeMaterial } : {}),
        ...(next.wedges !== undefined && next.wedgeFat !== undefined ? { wedgeFat: next.wedgeFat } : {}),
        // Fu 1099 (d): the pin group rides a field edit whole (spec R8); `setRoundPin` is its writer.
        ...tenonPinKeys(next),
        // Fu 478 (F1): a sloped shoulder rides a field edit too; 0 or absent is square, no key.
        ...(next.slopeWidth ? { slopeWidth: next.slopeWidth } : {}),
        ...(next.slopeThickness ? { slopeThickness: next.slopeThickness } : {}),
      };
      if (sameTenon(cur, after)) return null; // a no-op edit pushes no undo entry (invariant 4)
      const replaced = (b: Board) => withTenons(b, tenonsOf(b).map((t) => (t.id === tenonId ? after : t)));
      const fault = addedTenonFaults(board, replaced(board), cur.end)[0];
      if (fault) return tenonFaultText(fault);
      const rect = rectTenonHit(board, replaced(board)); // apron tenons spec §6
      if (rect) return rect;
      const slot = slotRefusal(get().doc, board, replaced(board)); // splined miters spec §4
      if (slot) return slot;
      edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId ? replaced(b) : b))));
      judgeHeld();
      return null;
    },
    removeTenon: (boardId, tenonId) => {
      if (readOnly() || get().gesturing) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !tenonsOf(board).some((t) => t.id === tenonId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? withTenons(b, tenonsOf(b).filter((t) => t.id !== tenonId)) : b)));
      judgeHeld();
    },
    // Dovetails (spec §4, Amended fu 504): Remove takes the JOINT: the end's corner partner's dovetail too, followed to a fixed
    // point (`dovetailPartners`: a Shape's dovetails are SHARED, inv 45, so a linked twin's own partner goes as well); an end
    // with no stored partner takes only itself. Through mapWorld, one edit, one undo entry; `withDovetails` keeps canonical order
    // and drops the key when the list empties. Held points re-judged (inv 24).
    removeDovetail: (boardId, dovetailId) => {
      if (readOnly() || get().gesturing) return;
      const world = worldParts(get().doc);
      const board = world.find((b) => b.id === boardId);
      if (!board || !dovetailsOf(board).some((d) => d.id === dovetailId)) return;
      const gone = dovetailPartners(world, dovetailId);
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        dovetailsOf(b).some((d) => gone.has(d.id)) ? withDovetails(b, dovetailsOf(b).filter((d) => !gone.has(d.id))) : b)));
      judgeHeld();
    },

    // Rectangular tenons and mortises (apron tenons spec §5.4): as removeTenon; `withRectTenons` / `withMortises` drop the key
    // when the list empties. Held points re-judged (inv 24).
    removeRectTenon: (boardId, tenonId) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const board = worldParts(doc0).find((b) => b.id === boardId);
      const cur = board && rectTenonsOf(board).find((t) => t.id === tenonId);
      if (!board || !cur) return null;
      const rest = (b: Board) => rectTenonsOf(b).filter((t) => t.id !== tenonId);
      if (rectTenonFaults(board, cur).length > 0) {
        edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId ? withRectTenons(b, rest(b)) : b))));
      } else {
        const shrunk = growForTenon(doc0, boardId, cur.end, -cur.length, rest);
        if (typeof shrunk === 'string') return shrunk;
        edit(() => shrunk);
      }
      judgeHeld();
      return null;
    },
    // Add tenon and tenon edits (hand-placed tenons spec §3.1, §3.2): the grow is `growForTenon` (writeBackParts, keepWorld),
    // judged on the grown WORLD part before edit(); one edit() with the whole grown document. Held points re-judged (inv 24).
    addRectTenon: (boardId, end, t) => {
      if (readOnly() || get().gesturing) return null;
      // The decision on a trial id first (`/` is never in a stored id, inv 33), so a refusal mints none; then the real id.
      const refused = get().addRectTenonCheck(boardId, end, t);
      if (refused !== null) return refused;
      const grown = planAddRectTenon(get().doc, boardId, end, t, nextId());
      if (grown === null) return null;
      if (typeof grown === 'string') return grown;
      edit(() => grown);
      judgeHeld();
      return null;
    },
    addRectTenonCheck: (boardId, end, t) => {
      const plan = planAddRectTenon(get().doc, boardId, end, t, 'rect-tenon/trial');
      return typeof plan === 'string' ? plan : null;
    },
    updateRectTenon: (boardId, tenonId, t) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const board = worldParts(doc0).find((b) => b.id === boardId);
      const cur = board && rectTenonsOf(board).find((x) => x.id === tenonId);
      if (!board || !cur) return null;
      if (cur.flare !== undefined) return SLIDING_HALF_LOCKED; // sliding dovetails spec S6
      const placed = rectTenonOf(board, tenonId, cur.end, t);
      if (!placed) return rectTenonFaultText('size');
      // The drawbore pin (spec D8) is never an input: a tenon edit keeps the stored one (`setDrawbore` is its one writer). A pin
      // the edit faults is KEPT and noted (spec D4), never refused here.
      const next = keepPin(cur, keepUnchangedPlacement(board, cur, t, placed));
      if (sameRectTenon(cur, next)) return null; // a no-op edit pushes no undo entry (invariant 4)
      const grown = growForTenon(doc0, boardId, cur.end, next.length - cur.length, (b) => rectTenonsOf(b).map((x) => (x.id === tenonId ? next : x)));
      if (typeof grown === 'string') return grown;
      const after = worldParts(grown).find((b) => b.id === boardId)!;
      const added = addedRectTenonFaults(board, after, cur.end)[0];
      if (added) return rectTenonKeyText(added);
      const slot = slotRefusal(doc0, board, after); // splined miters spec §4
      if (slot) return slot;
      edit(() => grown);
      judgeHeld();
      return null;
    },
    removeMortise: (boardId, mortiseId) => {
      if (readOnly() || get().gesturing) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !mortisesOf(board).some((m) => m.id === mortiseId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? withMortises(b, mortisesOf(b).filter((m) => m.id !== mortiseId)) : b)));
      judgeHeld();
    },

    removeMiterSlot: (boardId, slotId) => {
      if (readOnly() || get().gesturing) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !miterSlotsOf(board).some((x) => x.id === slotId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? withMiterSlots(b, miterSlotsOf(b).filter((x) => x.id !== slotId)) : b)));
      judgeHeld();
    },

    removeBiscuitSlot: (boardId, slotId) => {
      if (readOnly() || get().gesturing) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !biscuitSlotsOf(board).some((x) => x.id === slotId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? withBiscuitSlots(b, biscuitSlotsOf(b).filter((x) => x.id !== slotId)) : b)));
      judgeHeld();
    },

    removeMiterKey: (boardId, keyId) => {
      if (readOnly() || get().gesturing) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !miterKeysOf(board).some((x) => x.id === keyId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? withMiterKeys(b, miterKeysOf(b).filter((x) => x.id !== keyId)) : b)));
      judgeHeld();
    },

    // Add mortise / mortise edits (hand-placed tenons spec §4): decided on the WORLD part before edit(), written through mapWorld
    // as removeMortise. Held points re-judged (inv 24).
    addMortise: (boardId, m) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const board = worldParts(doc0).find((b) => b.id === boardId);
      if (!board) return null;
      const added: Mortise = { id: nextId(), face: m.face, from: m.from, along: m.along, alongFrom: m.alongFrom, station: m.station,
        acrossFrom: m.acrossFrom, inset: m.inset, long: m.long, short: m.short,
        // A through mortise stores no depth; a blind one its depth (never `undefined`, never `through: false`).
        ...(m.through ? { through: true as const } : m.depth !== undefined ? { depth: m.depth } : {}),
        ...(m.ends === 'round' ? { ends: 'round' as const } : {}) };
      const trial = withMortises(board, [...mortisesOf(board), added]);
      const fault = mortiseFaults(trial, added, doc0.bandTypes)[0];
      if (fault) return mortiseFaultText(fault, trial, added);
      const rect = rectTenonHit(board, trial, MORTISE_MEETS_RECT);
      if (rect) return rect;
      const zone = holesZoneRefusal(doc0, board, [], [added]);
      if (zone) return zone;
      const slot = slotRefusal(doc0, board, trial); // splined miters spec §4
      if (slot) return slot;
      edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId ? withMortises(b, [...mortisesOf(b), added]) : b))));
      judgeHeld();
      return null;
    },
    mortiseToFitCheck: (boardId, tenonId, flare) => {
      const doc0 = get().doc;
      const plan = mortiseToFitPlan(doc0, boardId, tenonId, flare);
      if (typeof plan === 'string') return plan;
      const receiver = worldParts(doc0).find((b) => b.id === plan.receiverId)!;
      // The trial mortise's id: a `/` is never in a stored id (inv 33); the click mints the real one.
      const added: Mortise = { ...plan.mortise, id: 'mortise-to-fit/trial' };
      const trial = withMortises(receiver, [...mortisesOf(receiver), added]);
      return rectTenonHit(receiver, trial, MORTISE_MEETS_RECT) ?? holesZoneRefusal(doc0, receiver, [], [added])
        ?? slotRefusal(doc0, receiver, trial) ?? plan; // splined miters spec §4
    },
    mortiseToFit: (boardId, tenonId, flare) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world = worldParts(doc0);
      const part = world.find((b) => b.id === boardId);
      if (!part || !rectTenonsOf(part).some((t) => t.id === tenonId)) return null;
      const plan = get().mortiseToFitCheck(boardId, tenonId, flare);
      if (typeof plan === 'string') return plan;
      const added: Mortise = { ...plan.mortise, id: nextId() };
      const receiver = world.find((b) => b.id === plan.receiverId)!;
      // Fu 1062: a pinned (shared) tenon's new joint takes the closure's pin in the same edit (`carryDrawbore`).
      edit((doc) => carryDrawbore(doc, mapWorld(doc, (w) => w.map((b) => (b.id === receiver.id ? withMortises(b, [...mortisesOf(b), added]) : b)))));
      judgeHeld();
      return null;
    },
    mortiseRefitCheck: (boardId, tenonId, flare) => {
      const doc0 = get().doc;
      const plan = mortiseRefitPlan(doc0, boardId, tenonId, flare);
      if (plan === null || typeof plan === 'string') return plan;
      const receiver = worldParts(doc0).find((b) => b.id === plan.receiverId)!;
      const next: Mortise = { ...plan.mortise, id: plan.replaces };
      const trial = withMortises(receiver, mortisesOf(receiver).map((m) => (m.id === next.id ? next : m)));
      return rectTenonHit(receiver, trial, MORTISE_MEETS_RECT)
        ?? holesZoneRefusal(doc0, receiver, [], [next]) ?? slotRefusal(doc0, receiver, trial) ?? plan;
    },
    refitMortise: (boardId, tenonId, flare) => {
      if (readOnly() || get().gesturing) return null;
      const part = worldParts(get().doc).find((b) => b.id === boardId);
      if (!part || !rectTenonsOf(part).some((t) => t.id === tenonId)) return null;
      const plan = get().mortiseRefitCheck(boardId, tenonId, flare);
      if (plan === null || typeof plan === 'string') return plan;
      const next: Mortise = { ...plan.mortise, id: plan.replaces };
      edit((doc) => carryDrawbore(doc, mapWorld(doc, (w) => w.map((b) =>
        (b.id === plan.receiverId ? withMortises(b, mortisesOf(b).map((m) => (m.id === next.id ? next : m))) : b)))));
      judgeHeld();
      return null;
    },
    cutToFitCheck: (boardId, tenonId) => cutToFitOn(get().doc, boardId, tenonId, 'cut-to-fit/trial'),
    cutToFit: (boardId, tenonId) => {
      if (readOnly() || get().gesturing) return null;
      // The decision on a trial id first, so a refusal mints none; then the real id (Add tenon's rule).
      const check = get().cutToFitCheck(boardId, tenonId);
      if (check === null || typeof check === 'string') return check;
      const plan = cutToFitOn(get().doc, boardId, tenonId, nextId());
      if (plan === null || typeof plan === 'string') return plan;
      edit(() => plan.doc);
      judgeHeld();
      return null;
    },
    cutEndToFitCheck: (boardId, end) => cutEndToFitOn(get().doc, boardId, end, 'cut-to-fit/trial'),
    cutEndToFit: (boardId, end) => {
      if (readOnly() || get().gesturing) return null;
      const check = get().cutEndToFitCheck(boardId, end);
      if (check === null || typeof check === 'string') return check;
      const plan = cutEndToFitOn(get().doc, boardId, end, nextId());
      if (plan === null || typeof plan === 'string') return plan;
      edit(() => plan.doc);
      judgeHeld();
      return null;
    },
    updateMortise: (boardId, mortiseId, p) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const board = worldParts(doc0).find((b) => b.id === boardId);
      const cur = board && mortisesOf(board).find((x) => x.id === mortiseId);
      if (!board || !cur) return null;
      // Half of a loose tenon (spec §8): decided before any mutation; the partner's mortise is never edited from here. The write
      // reaches every part sharing this one's storage (inv 45), so a pair on ANY of them locks it (inv 71).
      if (looseLockedMortises(doc0, boardId).has(mortiseId)) return LOOSE_MORTISE_LOCKED;
      // A Domino mortise is read-only even unpaired (Dominos spec §7, C5): its numbers always match its declared size. Paired wins
      // (the sentence above); only an unpaired one reaches here.
      if (cur.domino !== undefined) return DOMINO_MORTISE_LOCKED;
      const { depth: _d, through: _t, ends: _e, flare: _f, ...rest } = cur;
      const flare = p.flare === undefined ? cur.flare : p.flare ?? undefined;
      const ends = p.ends === undefined ? cur.ends : p.ends === 'round' ? 'round' as const : undefined;
      const merged: Mortise = { ...rest, station: p.station, inset: p.inset, long: p.long, short: p.short,
        ...(p.through ? { through: true as const } : p.depth !== undefined ? { depth: p.depth } : {}),
        ...(ends === 'round' ? { ends } : {}), ...(flare !== undefined ? { flare } : {}) };
      // Rebuilt in the canonical key order (`id`, then MORTISE_FIELDS', the loader's), so an edited tilted mortise's JSON
      // matches a freshly loaded one's (final review item 6). Absent keys stay absent.
      const next = Object.fromEntries((['id', ...Object.keys(MORTISE_FIELDS)] as (keyof Mortise)[])
        .filter((k) => merged[k] !== undefined).map((k) => [k, merged[k]])) as unknown as Mortise;
      if (sameMortise(cur, next)) return null; // a no-op edit pushes no undo entry (invariant 4)
      const trial = withMortises(board, mortisesOf(board).map((x) => (x.id === mortiseId ? next : x)));
      const fault = addedMortiseFaults(board, trial, mortiseId, doc0.bandTypes)[0];
      if (fault) return mortiseFaultText(fault, trial, next);
      const rect = rectTenonHit(board, trial, MORTISE_MEETS_RECT);
      if (rect) return rect;
      // Differential (inv 67): a mortise a later dovetail or box-joint edit left in a zone stays editable there; refused only
      // when the edit brings it into a zone kind it did not meet before.
      const zone = mortiseZoneHit(board, [cur]) === mortiseZoneHit(board, [next]) ? null : holesZoneRefusal(doc0, board, [], [next]);
      if (zone) return zone;
      const slot = slotRefusal(doc0, board, trial); // splined miters spec §4
      if (slot) return slot;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? withMortises(b, mortisesOf(b).map((x) => (x.id === mortiseId ? next : x))) : b)));
      judgeHeld();
      return null;
    },
    // Drawbore pins (spec D6): decided whole on the current document (`drawborePlan`), then ONE edit; held points re-judged.
    // The carry onto a NEW joint (fu 1062, `carryDrawbore`) runs inside the ONE edit of every PLANNER that creates a seated rect
    // joint: `addApron`, `fitApron` (a re-planned mortise) and `mortiseToFit`. Deliberately NOT in (surveyed for fu 1062):
    // - the hand-placed forms `addRectTenon`, `updateRectTenon`, `addMortise`, `updateMortise`: the user types the feature, and a
    //   seat it makes is a placement, not a planned joint; the user pins it (the half note says so);
    // - moves, nudges, drags, Stretch, Level ends, link / link by role, paste and duplicate: placements and copies (a copy and a
    //   Shape user already carry their stored pins, spec D8; a joint a move happens to seat is the user's to pin);
    // - stretchers (`addStretcher`, `fitStretcher`, `setStretcherDepth`): round tenons in sockets, never a `mortiseJoints` joint;
    //   loose tenons and Dominos (two mortises, no rect tenon) likewise; Generate and joinery build a new project.
    setDrawbore:(tenonPartId, tenonId, spec) => {
      if (readOnly() || get().gesturing) return null;
      const plan = drawborePlan(get().doc, tenonPartId, tenonId, spec);
      if (plan === null) return null;
      if (typeof plan === 'string') return plan;
      edit(() => plan);
      judgeHeld();
      return null;
    },

    // Round pins (fu 1099 (d), spec R7): as `setDrawbore`. A pin bore is air, so held points are re-judged (inv 24).
    setRoundPin: (tenonPartId, tenonId, spec) => {
      if (readOnly() || get().gesturing) return null;
      const plan = roundPinPlan(get().doc, tenonPartId, tenonId, spec);
      if (plan === null) return null;
      if (typeof plan === 'string') return plan;
      edit(() => plan);
      judgeHeld();
      return null;
    },

    // Curve cuts (curves spec §8): as hole rows, through mapWorld; held points re-judged after (invariant 24): the
    // waste is air, so a curve can swallow a grabbed lattice point.
    addCurves: (boardId, curves) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || curves.length === 0) return null;
      const added = curves.map((c) => ({ ...copyCurve(c as CurveCut), id: nextId() }));
      const clear = jointClearRefusal(get().doc, board, { ...board, curves: [...board.curves, ...added] });
      if (clear) return clear;
      const slot = slotRefusal(get().doc, board, { ...board, curves: [...board.curves, ...added] });
      if (slot) return slot; // splined miters spec §4
      edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId ? { ...b, curves: [...b.curves, ...added] } : b))));
      judgeHeld();
      return null;
    },
    updateCurve: (boardId, curveId, next) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      const cur = board?.curves.find((c) => c.id === curveId);
      if (!board || !cur) return null;
      const after: CurveCut = { ...copyCurve(next as CurveCut), id: curveId };
      if (sameCurve(cur, after)) return null; // a no-op edit pushes no undo entry (invariant 4)
      const clear = jointClearRefusal(get().doc, board, { ...board, curves: board.curves.map((c) => (c.id === curveId ? after : c)) });
      if (clear) return clear; // joints on featured parts spec §4.2: judged before edit()
      const slot = slotRefusal(get().doc, board, { ...board, curves: board.curves.map((c) => (c.id === curveId ? after : c)) });
      if (slot) return slot; // splined miters spec §4
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, curves: b.curves.map((c) => (c.id === curveId ? after : c)) } : b)));
      judgeHeld();
      return null;
    },
    removeCurve: (boardId, curveId) => {
      if (readOnly()) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !board.curves.some((c) => c.id === curveId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, curves: b.curves.filter((c) => c.id !== curveId) } : b)));
      judgeHeld();
    },
    // Edge profiles (profile runs a1): exactly as curves.
    addProfiles: (boardId, profiles) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || profiles.length === 0) return null;
      // fu 893 (ramp stops spec D7): a ramp only where it is legal (`keptRunout`).
      const added = profiles.map((p) => ({ ...keptRunout(copyProfile(p as ProfileCut)), id: nextId() }));
      const clear = jointClearRefusal(get().doc, board, { ...board, profiles: [...board.profiles, ...added] });
      if (clear) return clear;
      const slot = slotRefusal(get().doc, board, { ...board, profiles: [...board.profiles, ...added] });
      if (slot) return slot; // splined miters spec §4
      edit((doc) => mapWorld(doc, (w) => w.map((b) => (b.id === boardId ? { ...b, profiles: [...b.profiles, ...added] } : b))));
      judgeHeld();
      return null;
    },
    updateProfile: (boardId, profileId, next) => {
      if (readOnly()) return null;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      const cur = board?.profiles.find((p) => p.id === profileId);
      if (!board || !cur) return null;
      const after: ProfileCut = { ...keptRunout(copyProfile(next as ProfileCut)), id: profileId };   // fu 893 (D7)
      if (sameProfile(cur, after)) return null; // a no-op edit pushes no undo entry (invariant 4)
      const clear = jointClearRefusal(get().doc, board, { ...board, profiles: board.profiles.map((c) => (c.id === profileId ? after : c)) });
      if (clear) return clear; // joints on featured parts spec §4.2: judged before edit()
      const slot = slotRefusal(get().doc, board, { ...board, profiles: board.profiles.map((c) => (c.id === profileId ? after : c)) });
      if (slot) return slot; // splined miters spec §4
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, profiles: b.profiles.map((p) => (p.id === profileId ? after : p)) } : b)));
      judgeHeld();
      return null;
    },
    removeProfile: (boardId, profileId) => {
      if (readOnly()) return;
      const board = worldParts(get().doc).find((b) => b.id === boardId);
      if (!board || !board.profiles.some((p) => p.id === profileId)) return;
      edit((doc) => mapWorld(doc, (w) => w.map((b) =>
        b.id === boardId ? { ...b, profiles: b.profiles.filter((p) => p.id !== profileId) } : b)));
      judgeHeld();
    },
    setBands: (ids, sides, type, adopt) => {
      if (readOnly()) return null;
      const adopted = adoptedBand(get().doc, type, sides.length === 0 ? undefined : adopt); // no sides, no adoption: nothing would use the type
      if (adopted === 'refused') return null;
      // Fu 399 M4: a type neither in the project nor adopted by this call would be written as a dangling reference; write nothing.
      if (type !== null && adopted === null && !get().doc.bandTypes.some((t) => t.id === type)) return null;
      // Judged against the document WITH the adopted type and wood, so a joint refusal sees the edging it would add.
      const judged = withAdoptedBand(get().doc, adopted);
      const world = worldParts(judged);
      // Joints on featured parts spec §4.2: a band reaching a dovetailed part's joint refuses (a clear never does; first
      // refusal wins), before edit().
      if (type !== null && sides.length > 0) {
        for (const id of ids) {
          const b = world.find((x) => x.id === id);
          if (!b) continue;
          const clear = jointClearRefusal(judged, b, { ...b, bands: withBands(b.bands, sides, type) });
          if (clear) return clear;
          const slot = slotRefusal(judged, b, { ...b, bands: withBands(b.bands, sides, type) });
          if (slot) return slot; // splined miters spec §4
        }
      }
      const t = oneEditPerTarget(get().doc, ids.filter((id) => world.some((b) => b.id === id)));
      if (t.size === 0) return null;
      edit((doc) => mapWorld(withAdoptedBand(doc, adopted), (w) => w.map((b) => {
        if (!t.has(b.id)) return b;
        const next = withBands(b.bands, sides, type);
        return sameBands(next, b.bands) ? b : { ...b, bands: next };
      })));
      judgeHeld();
      return null;
    },

    setLean: (ids, world, opts) => {
      // Refused at entry while exploded (invariant 47) or mid-gesture (a drag's lazy snapshot would swallow it). No
      // sentence: the copy has none, and the Lean section is inside EditLock.
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const byId = new Map(worldParts(doc0).map((b) => [b.id, b]));
      // Dovetails spec §3.6: a lean on a dovetailed part refuses (Clear never does), before every other refusal.
      if (world !== null) {
        const dovetailed = ids.flatMap((id) => byId.get(id) ?? []).find(hasDovetails);
        if (dovetailed) return dovetailRemoveFirst(nameOf(doc0, dovetailed));
        const boxed = ids.flatMap((id) => byId.get(id) ?? []).find((b) => fingerSets(b).length > 0);
        if (boxed) return boxRemoveFirst(nameOf(doc0, boxed));
        // Apron tenons spec §6: likewise a part with a rectangular tenon (its shoulders are square to the stock; a lean would
        // tip the tenon out of its mortise). A mortised leg leans as before: it keeps its mortises.
        const tenoned = ids.flatMap((id) => byId.get(id) ?? []).find(hasRectTenons);
        if (tenoned) return rectTenonRemoveFirst(nameOf(doc0, tenoned));
      }
      // ONE write per Shape, through the first selected user (controller ruling 1): a Shape cannot hold "the same
      // world lean" on both sides of a mirror, and the other users follow through it, each in its own hand.
      const shapes = new Set<string>();
      const firsts = ids.filter((id) => {
        const b = byId.get(id);
        if (!b) return false;
        if (b.shape === undefined) return true;
        if (shapes.has(b.shape)) return false;
        shapes.add(b.shape);
        return true;
      });
      // A −0 from the turn becomes +0, so a stored zero slope is a plain zero (`seamFree` and `Object.is` agree).
      const plus0 = (v: number) => (v === 0 ? 0 : v);
      const next = new Map<string, Lean | undefined>();
      for (const id of oneEditPerTarget(doc0, firsts)) {
        const b = byId.get(id)!;
        if (world === null) {
          if (b.lean) next.set(id, undefined); // Clear is never refused: a loaded holed, leaning part can be cleared
          continue;
        }
        if (b.posture !== 'upright') return LEAN_NOT_UPRIGHT;
        // World slopes, the typed one replaced and the other copied as is (§3.1: no trig round trip), then turned back
        // into the part's turn-0 frame: quarter turns are swaps and negations, so the untouched slope keeps its bits.
        const [wx, wz] = worldSlopes(b);
        const pick = (typed: number | undefined, sign: 1 | -1 | undefined, own: number): number => {
          if (typed !== undefined) return (opts?.keepSign ? (own < 0 ? -1 : 1) : 1) * slopeOf(typed);
          return sign === undefined ? own : sign * Math.abs(own);
        };
        const w = [pick(world.splay, world.splaySign, wx), 0, pick(world.rake, world.rakeSign, wz)];
        const t = rotateVec(inverseTurn(b.rotation), w);
        const x = plus0(t[0]);
        const z = plus0(t[2]);
        if (!withinBound(x, z)) return LEAN_PAST_BOUND;
        if (x === 0 && z === 0) {
          if (b.lean) next.set(id, undefined); // a zero lean is no lean: never stored (Global Constraints)
          continue;
        }
        // The facing dimension is chosen once, when the part had no lean, and kept by later edits (§3.1); the stored
        // form is always seam-free. Square-set legs §3.2: a first lean is square-set unless the Set says otherwise; a
        // leaning part keeps its own setting. `square` is stored only as `true`.
        const wasSquare = b.lean?.square === true;
        const square = world.square ?? (b.lean ? wasSquare : true);
        const lean: Lean = { ...seamFree({ x, z, face: b.lean ? b.lean.face : chooseFace(b, x, z) }), ...(square ? { square: true as const } : {}) };
        if (b.holes.length > 0 && b.lean) {
          if (square !== wasSquare) {
            // A Set change turns the part about its length by the TURNED end's twist τ (the old lean leaving turned, the
            // new one entering it); τ = 0 is the same map either way, so it is allowed.
            if (leanTwist(b, wasSquare ? lean : b.lean) !== 0) return LEAN_SET_TURNS_HOLES;
          } else if (!square && lean.face !== b.lean.face) {
            // Angled holes §7: a RE-choice of the face (seamFree flipping a stored lean) turns a TURNED part's features a
            // quarter turn about its length; refused on a holed part (a first lean, or Clear, is not a re-choice). A
            // square-set lean's face never reaches the map, so its re-choice turns nothing.
            return LEAN_TURNS_HOLES;
          }
        }
        if (b.lean && b.lean.x === lean.x && b.lean.z === lean.z && b.lean.face === lean.face && wasSquare === square) continue; // inv 4
        next.set(id, lean);
      }
      if (next.size === 0) return null;
      // A world-part edit: `mapWorld` lowers the lean through every turn and mirror on the path, and a shaped part's
      // into its Shape once; `lean: undefined` removes it everywhere (treeEdit's ABSENT).
      // fu 436 + 448: a lean (never Clear) carries the leg follow in the same edit: levelled ends re-levelled, sockets re-bored.
      edit((doc) => {
        const leaned = mapWorld(doc, (w) => w.map((b) => (next.has(b.id) ? { ...b, lean: next.get(b.id) } : b)));
        return world === null ? leaned : followLegs(doc, leaned, next.keys());
      });
      // Inv 24: a lean moves the part's snap points (they compose the lean), so held points are re-judged.
      judgeHeld();
      return null;
    },

    levelEnds: (id) => {
      if (readOnly() || get().gesturing) return null;
      const next = levelMany(get().doc, typeof id === 'string' ? [id] : id);
      if (typeof next === 'string' || next === null) return next;
      edit(() => next);
      // Inv 24: the ends and length moved every user's snap points.
      judgeHeld();
      return null;
    },

    boreLegSockets: (seatId, diameter, tenonLegs = false, taper) => {
      if (readOnly() || get().gesturing) return null;
      if (!(Number.isFinite(diameter) && diameter > 0)) return null;
      // Fu 449: 0 is straight; out of bound, the row's own words.
      const reamed = taper === 0 ? undefined : taper;
      if (reamed !== undefined && !validTaper(reamed)) return TAPER_BOUND;
      const before = get().doc;
      const r = socketDoc(before, seatId, diameter, tenonLegs, undefined, reamed);
      if (typeof r === 'string') return r;
      // fu 1120 (a): a re-seated stale joint takes its pin from its LEG (`staleLegPins`), also when the re-bore changed nothing
      // (Q1 (b): a stale half turn leaves every leg seated); then fu 1118: every pinned joint the re-bore touched is re-pinned,
      // kept on the leg (`followSocketPins`). One edit.
      const next = followSocketPins(before, staleLegPins(before, r?.doc ?? before, seatId));
      if (next !== before) {
        edit(() => next);
        // Inv 24: a bore swallows the lattice points in its mouth, and a fitted leg's length and ends move its points.
        judgeHeld();
      }
      // fu 452: the faulted legs left out are an OUTCOME, not a refusal: `{ note }`, which the panel shows as a note. fu 1121:
      // so are the old sockets the press leaves serving no leg (`deadSockets`, read on the document the press wrote; the rows it
      // replaces in place are never counted, so before and after agree by construction), each named by its row's own note.
      const w1 = worldParts(next);
      const seat1 = w1.find((b) => b.id === seatId);
      const dead = seat1 ? deadSockets(next, seat1, w1).size : 0;
      const notes = [r?.note, dead > 0 ? socketsDeadNote(dead) : undefined].filter((x): x is string => x !== undefined && x !== '');
      return notes.length > 0 ? { note: notes.join(' ') } : null;
    },

    setRound: (id, diameter) => {
      if (readOnly() || get().gesturing) return null;
      if (diameter !== null && !(Number.isFinite(diameter) && diameter > 0)) return ROUND_NOT_POSITIVE;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      const board = world0.find((b) => b.id === id);
      if (!board) return null; // a stale id
      const now = roundStock(board);
      if (now === diameter) return null; // inv 4: round at that diameter already, or not round
      const sized = (b: Board) => (diameter === null || (b.width === diameter && b.thickness === diameter) ? b : resizedSection(b, diameter));
      const after = diameter === null ? squaredAgain(board) : turnedRound(sized(board));
      const hit = diameter === null ? null : roundRefusal(board, after, doc0.bandTypes);
      if (hit) return hit === 'profile' ? ROUND_MEETS_PROFILE : hit === 'hole' ? ROUND_MEETS_HOLE : ROUND_MEETS_MORTISE;
      for (const end of ['min', 'max'] as const) {
        const fault = addedTenonFaults(board, after, end)[0];
        if (fault) return tenonFaultText(fault);
      }
      const joint = rectTenonHit(board, after) ?? jointClearRefusal(doc0, board, after) ?? slotRefusal(doc0, board, after);
      if (joint) return joint;
      // As a section edit (`updateBoards`): the profiles go through the ONE target, each mate's section about its OWN centre line
      // (its corner is its own, inv 45), the legs following (fu 436).
      const targets = new Set([id]);
      const side = sideAt(doc0, id);
      const mates = new Set(oneEditPerTarget(doc0, [id, ...sameSideFirst(doc0, shapeMates(world0, targets), () => side)]));
      mates.delete(id);
      const next = mapWorld(doc0, (w) => w.map((b) => (b.id === id ? after : mates.has(b.id) ? sized(b) : b)));
      const drop = () => { if (get().grabbed?.owner.id === id) set({ grabbed: null }); };
      // A seated rung is re-fitted in the same edit, as a typed depth is (fu 479): its shoulder stands where its OLD section cleared the
      // legs, so a larger round, or the square's corners, would stand in the wood. A refused fit writes nothing.
      const turned = worldParts(next).find((b) => b.id === id)!;
      if (stretcherOf(world0, board)?.seated && stretcherOf(worldParts(next), turned)) {
        const refused = writeRefit(next, id);
        if (refused === null) drop();
        return refused;
      }
      drop();
      edit((doc) => (sized(board) === board ? next : followLegs(doc, next, targets)));
      judgeHeld();
      return null;
    },

    addStretcher: (legIds, height, size, diameter, fitted = false, round = false) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!legIds.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      // Every refusal (the legs, the axis, the fit, the tenons, each socket) is decided here, before edit().
      const plan = stretcherPlan(doc0, legIds, { height, size, diameter, fitted, round });
      if (typeof plan === 'string') return plan;
      const { rung, container, legs } = plan;
      // Dovetails spec §3.6, before edit(): a socket in a dovetailed leg's zone.
      for (const l of legs) {
        const leg = world0.find((b) => b.id === l.id)!;
        const zone = holesZoneRefusal(doc0, leg, newRows(leg.holes, l.holes));
        if (zone) return zone;
        const slot = slotRefusal(doc0, leg, { ...leg, holes: l.holes }); // splined miters spec §4
        if (slot) return slot;
      }
      const at = joinPath(container, rung.id);
      // A reused row leaves its leg's list as it is: that leg is not written (a mirrored user's world rows are a fresh
      // lowering each time, so an identical list would otherwise be written back to its Shape).
      const holes = new Map(legs.filter((l) => !sameRows(l.holes, world0.find((b) => b.id === l.id)!.holes)).map((l) => [l.id, l.holes]));
      // The rung is a WORLD part: inserted into the legs' container (a fresh stored id, a sibling-unique name, inv 8), then
      // written to its world placement by the ONE write-back, which lowers it through the container's turns and offsets
      // (inv 46); in the same pass each leg's rows (one entry per storage target: a Shape once, inv 45).
      edit(
        (doc) => mapWorld(insertItems(doc, container, { boards: [rung] }), (w) => w.map((b) => (b.id === at ? { ...rung, id: at }
          : holes.has(b.id) ? { ...b, holes: holes.get(b.id)! } : b))),
        () => [at],
      );
      // Inv 24: a socket swallows the lattice points in its mouth.
      judgeHeld();
      return null;
    },

    addCamJoint: (ids, count, camFrom) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      // Every refusal is decided by the planner, re-run at click time on the live document, before edit(). It throws only
      // on a caller bug (R14): logged, nothing written.
      let plan: ReturnType<typeof camJointPlan>;
      try {
        plan = camJointPlan(doc0, ids, count, camFrom);
      } catch (e) {
        console.error('addCamJoint: camJointPlan threw', e);
        return null;
      }
      if (typeof plan === 'string') return plan;
      // Dovetails spec §3.6, before edit(): a bore in a dovetailed part's zone.
      for (const w of plan.writes) {
        const part = world0.find((b) => b.id === w.id)!;
        const zone = holesZoneRefusal(doc0, part, newRows(part.holes, w.holes));
        if (zone) return zone;
        const slot = slotRefusal(doc0, part, { ...part, holes: w.holes }); // splined miters spec §4
        if (slot) return slot;
      }
      // An unchanged list (a reused pair's A) is not written: a mirrored user's world rows are a fresh lowering each time.
      const holes = new Map(plan.writes.filter((w) => !sameRows(w.holes, world0.find((b) => b.id === w.id)!.holes)).map((w) => [w.id, w.holes]));
      // Fu 600 (ruling R1): the marked cam type, when none is, in the SAME edit (`biscuitPlan`'s precedent). Never a link to it.
      const camType = newCamType(doc0);
      edit((doc) => mapWorld(camType ? { ...doc, hardwareTypes: [...doc.hardwareTypes, camType] } : doc,
        (w) => w.map((b) => (holes.has(b.id) ? { ...b, holes: holes.get(b.id)! } : b))));
      // Inv 24: a bore swallows the lattice points in its mouth.
      judgeHeld();
      return { notes: plan.notes };
    },

    fitStretcher: (rungId) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      const rung = world0.find((b) => b.id === rungId);
      if (!rung) return null; // a stale id
      // refitPlan throws for a part that is not a stretcher: the button shows only for one.
      if (!stretcherOf(world0, rung)) return STRETCHER_NOT_A_STRETCHER;
      return writeRefit(doc0, rungId);
    },

    setStretcherShoulders: (rungId, shoulders) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      const rung = world0.find((b) => b.id === rungId);
      if (!rung) return null; // a stale id
      const found = stretcherOf(world0, rung);
      if (!found) return STRETCHER_NOT_A_STRETCHER;
      if ((found.fitted !== undefined) === (shoulders === 'fitted')) return null;
      return writeRefit(doc0, rungId, shoulders);
    },

    setStretcherDepth: (rungId, end, depth) => {
      if (readOnly() || get().gesturing) return null;
      if (depth !== null && !(Number.isFinite(depth) && depth > 0)) return STRETCHER_SIZE_POSITIVE;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      const rung = world0.find((b) => b.id === rungId);
      if (!rung) return null; // a stale id
      if (!stretcherOf(world0, rung)) return STRETCHER_NOT_A_STRETCHER;
      const typed = withTenonDepth(rung, end, depth);
      if (typed === rung) return null; // inv 4: the same depth writes nothing
      // The depth written through the write-back (a linked rung's tenons are SHARED, inv 45: its mates take it too), then the
      // closure re-fit on that document, in ONE edit; a refusal writes neither.
      return writeRefit(mapWorld(doc0, (ws) => ws.map((b) => (b.id === rungId ? typed : b))), rungId);
    },

    addApron: (legIds, o) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!legIds.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      // Every refusal is decided here, before edit(). Add passes neither `keep` nor `except`.
      const plan = apronPlan(doc0, legIds, o);
      if (typeof plan === 'string') return plan;
      const { apron, container, legs, newTypes } = plan;
      // Dovetails spec §3.6, before edit(): a bore in a dovetailed leg's zone; apron tenons spec §6: a NEW mortise in one (the
      // plan's list carries the leg's own mortises too, by id).
      for (const l of legs) {
        const leg = world0.find((b) => b.id === l.id)!;
        const own = new Set(mortisesOf(leg).map((m) => m.id));
        const zone = holesZoneRefusal(doc0, leg, newRows(leg.holes, l.holes), (l.mortises ?? []).filter((m) => !own.has(m.id)));
        if (zone) return zone;
        const after = { ...leg, holes: l.holes };
        const slot = slotRefusal(doc0, leg, l.mortises ? withMortises(after, l.mortises) : after); // splined miters spec §4
        if (slot) return slot;
      }
      const at = joinPath(container, apron.id);
      // A reused row leaves its leg's list as it is (a mirrored user's world rows are a fresh lowering each time); a leg entry
      // carries `mortises` only when the plan wrote them.
      const holes = new Map(legs.filter((l) => !sameRows(l.holes, world0.find((b) => b.id === l.id)!.holes)).map((l) => [l.id, l.holes]));
      const mortises = new Map(legs.filter((l) => l.mortises !== undefined).map((l) => [l.id, l.mortises!]));
      edit(
        (doc) => {
          const written = mapWorld(insertItems(doc, container, { boards: [apron] }), (w) => w.map((b) => {
            if (b.id === at) return { ...apron, id: at };
            const rows = holes.get(b.id);
            const ms = mortises.get(b.id);
            if (!rows && !ms) return b;
            const next = rows ? { ...b, holes: rows } : b;
            return ms ? withMortises(next, ms) : next;
          }));
          // Apron loose tenon spec §5.3 (inv 55): a loose apron's new Domino type, in the SAME edit. Fu 1062: a new joint sharing a
          // drawbored joint's stored tenon or mortise takes its pin, in the SAME edit (`carryDrawbore`; never a refusal).
          return carryDrawbore(doc, newTypes ? { ...written, hardwareTypes: [...written.hardwareTypes, ...newTypes] } : written);
        },
        () => [at],
      );
      // Inv 24: a bore swallows the lattice points in its mouth.
      judgeHeld();
      return null;
    },

    addFalseFront: (id, o) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      if (!falseFrontFace(doc0, id)) return null; // a stale id, or no longer a face: the section shows only for one
      const plan = falseFrontPlan(doc0, id, o);
      if (typeof plan === 'string') return plan;
      const { part, container, holes, hardware, newType } = plan;
      const at = joinPath(container, part.id);
      edit(
        (doc) => {
          // fu 931: `insertItems` reads a position as LOCAL; the part is set at its WORLD place through `mapWorld`.
          const written = mapWorld(insertItems(doc, container, { boards: [part] }), (w) => w.map((b) => {
            if (b.id === at) return { ...part, id: at };
            if (b.id === id && holes && hardware) return { ...b, holes, hardware };
            return b;
          }));
          return newType ? { ...written, hardwareTypes: [...written.hardwareTypes, newType] } : written;
        },
        () => [at],
      );
      // Inv 24: a bore swallows the lattice points in its mouth.
      judgeHeld();
      return null;
    },

    fitApron: (apronId) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      const apron = world0.find((b) => b.id === apronId);
      if (!apron) return null; // a stale id
      if (!apronOf(world0, apron, doc0.bandTypes, doc0)) return null; // not an apron (the button shows only for one)
      const plan = apronRefitPlan(doc0, apronId);
      if (typeof plan === 'string') return plan;
      // Dovetails spec §3.6, before edit(): a moved bore in a dovetailed leg's zone; apron tenons spec §6: a NEW or MOVED
      // mortise in one (the plan's list carries the leg's unmoved mortises too, the stored objects).
      for (const l of plan.legs) {
        const leg = world0.find((b) => b.id === l.id)!;
        const own = new Map(mortisesOf(leg).map((m) => [m.id, m]));
        const moved = (l.mortises ?? []).filter((m) => { const o = own.get(m.id); return !o || !sameMortise(o, m); });
        const zone = holesZoneRefusal(doc0, leg, newRows(leg.holes, l.holes), moved);
        if (zone) return zone;
        // Differential (`addedMiterSlotFaults`): a fault the re-fit leaves where it was is KEPT, not judged again.
        const after = { ...leg, holes: l.holes };
        const slot = slotRefusal(doc0, leg, l.mortises ? withMortises(after, l.mortises) : after); // splined miters spec §4
        if (slot) return slot;
      }
      const patches = new Map(plan.aprons.map((a) => [a.id, a.patch]));
      const holes = new Map(plan.legs.map((l) => [l.id, l.holes]));
      const mortises = new Map(plan.legs.filter((l) => l.mortises !== undefined).map((l) => [l.id, l.mortises!]));
      // Inv 4: a fitted apron's plan carries its own values (in fresh arrays), so a part whose planned values equal its own is
      // left as the SAME object; when none changes, mapWorld returns the same document and edit() pushes no entry.
      const same = (x: unknown, y: unknown): boolean => {
        if (x === y) return true;
        if (Array.isArray(x) || Array.isArray(y)) return Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((v, i) => same(v, y[i]));
        if (x && y && typeof x === 'object' && typeof y === 'object') {
          const kx = Object.keys(x).filter((k) => (x as Record<string, unknown>)[k] !== undefined);
          const ky = Object.keys(y).filter((k) => (y as Record<string, unknown>)[k] !== undefined);
          return kx.length === ky.length && kx.every((k) => same((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k]));
        }
        return false;
      };
      // Fu 1062: a re-planned mortise that seats a NEW joint on a pinned closure takes its pin in the same edit (`carryDrawbore`).
      edit((doc) => carryDrawbore(doc, mapWorld(doc, (w) => w.map((b) => {
        const patch = patches.get(b.id);
        const rows = holes.get(b.id);
        const ms = mortises.get(b.id);
        if (!patch && !rows && !ms) return b;
        if ((rows === undefined || sameRows(rows, b.holes)) && (ms === undefined || same(ms, mortisesOf(b)))
          && (patch === undefined || Object.entries(patch).every(([k, v]) => same(v, (b as unknown as Record<string, unknown>)[k])))) return b;
        const next = { ...b, ...(patch ?? {}), ...(rows ? { holes: rows } : {}) };
        return ms ? withMortises(next, ms) : next;
      }))));
      // Inv 24: the apron's length and ends moved, and so did the bores.
      judgeHeld();
      return plan.shortened !== undefined ? { shortened: plan.shortened } : null;
    },

    boxJointCorners: (ids, width, swap) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = boxJointPlan(doc0, ids, { width, swap });
      if (typeof plan === 'string') return plan;
      edit((doc) => applyBoxJoints(doc, plan));
      // Inv 24: ends moved and notches were cut; judged on the written document, not on the plan's keys.
      judgeHeld();
      return null;
    },

    pinBoxCorners: (ids, diameter) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = boxPinPlan(doc0, ids, diameter);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyBoxPins(doc, plan));
      // Inv 24: bores were added (a held point on a hole rim may be gone); judged on the written document.
      judgeHeld();
      return null;
    },

    splineMiters: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = splinePlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      edit((doc) => applySplines(doc, plan));
      // Inv 24: slots were cut in miter faces (their mouths are snap points); judged on the written document.
      judgeHeld();
      return { corners: plan.corners, perCorner: plan.perCorner, rows: plan.rows };
    },

    keyMiters: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = keyPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyKeys(doc, plan));
      // Inv 24: kerfs were sawn in the corners (their outside vertices are snap points); judged on the written document.
      judgeHeld();
      return { corners: plan.corners, perCorner: plan.perCorner };
    },

    splineMitersAgain: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = splineAgainPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      edit((doc) => applySplines(doc, plan));
      judgeHeld(); // Inv 24: slots were re-cut in miter faces; judged on the written document.
      return { corners: plan.corners, perCorner: plan.perCorner, rows: plan.rows };
    },

    keyMitersAgain: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = keyAgainPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyKeys(doc, plan));
      judgeHeld(); // Inv 24: kerfs were re-sawn in the corners; judged on the written document.
      return { corners: plan.corners, perCorner: plan.perCorner };
    },

    removeSplines: (ids) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = removeSplinesPlan(doc0, ids);
      if (typeof plan === 'string') return plan;
      edit((doc) => writePlanned(doc, plan.parts));
      judgeHeld(); // Inv 24: slot mouths were snap points; judged on the written document.
      return { slots: plan.slots };
    },

    removeKeys: (ids) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = removeKeysPlan(doc0, ids);
      if (typeof plan === 'string') return plan;
      edit((doc) => writePlanned(doc, plan.parts));
      judgeHeld(); // Inv 24: kerf vertices were snap points; judged on the written document.
      return { slots: plan.slots };
    },

    dowelMiters: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = dowelPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyDowels(doc, plan));
      // Inv 24: bores were drilled in the corners (their rims are snap points); judged on the written document.
      judgeHeld();
      return { corners: plan.corners, perCorner: plan.perCorner, d: plan.d, depth: plan.depth, span: plan.span };
    },

    dowelMitersAgain: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = dowelAgainPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyDowels(doc, plan));
      judgeHeld(); // Inv 24: bores were re-drilled in the corners; judged on the written document.
      return { corners: plan.corners, perCorner: plan.perCorner, d: plan.d, depth: plan.depth, span: plan.span };
    },

    removeDowels: (ids) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = removeDowelsPlan(doc0, ids);
      if (typeof plan === 'string') return plan;
      edit((doc) => writePlanned(doc, plan.parts));
      judgeHeld(); // Inv 24: bore rims were snap points; judged on the written document.
      return { slots: plan.slots };
    },

    biscuitMiters: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = biscuitPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyBiscuits(doc, plan));
      // Inv 24: slots were cut in miter faces (their mouths are snap points); judged on the written document.
      judgeHeld();
      return { corners: plan.corners, perCorner: plan.perCorner, size: plan.size, rows: plan.rows };
    },

    biscuitButts: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = buttBiscuitPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      const note = buttBiscuitedNote(plan.joints, plan.sizes, plan.skipped, plan.doubled, plan.tripled);
      // Every joint skipped: nothing to write, so no undo entry (spec §8.1: the note names them all).
      if (plan.joints === 0) return { joints: 0, skipped: plan.skipped.length, note };
      edit((doc) => applyButtBiscuits(doc, plan));
      // Inv 24: slots were cut in stock faces (their mouths are snap points); judged on the written document.
      judgeHeld();
      return { joints: plan.joints, skipped: plan.skipped.length, note };
    },

    framePanel: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const p = panelFramePlan(doc0, ids, f, nextId);
      if (p === null || typeof p === 'string') return p;
      const world = new Map(worldParts(p.doc).map((b) => [b.id, b]));
      for (const b of worldParts(doc0)) {
        const slot = slotRefusal(doc0, b, world.get(b.id)!);
        if (slot) return slot;
      }
      edit(() => p.doc);
      judgeHeld(); // Inv 24: grooves and mortises were cut and the rails grew; judged on the written document.
      return { panels: p.panels, tenons: p.tenons, length: p.length, muntins: p.muntins, crosses: p.crosses, stops: p.stops, raised: p.raised };
    },
    slidingDovetailButts: (ids, f) => slide(ids, (doc) => slidingDovetailPlan(doc, ids, f, nextId)),
    removeSlidingDovetails: (ids) => slide(ids, (doc) => removeSlidingPlan(doc, ids)),
    removeSlidingHalf: (boardId, featureId) => {
      if (readOnly() || get().gesturing) return null;
      if (removeSlidingHalfPlan(get().doc, boardId, featureId) === null) {
        // Half a joint with nothing in it: its own row's feature alone.
        const b = worldParts(get().doc).find((x) => x.id === boardId);
        if (b?.cuts.some((c) => c.id === featureId)) { get().removeCut(boardId, featureId); return null; }
        return get().removeRectTenon(boardId, featureId);
      }
      const r = slide([boardId], (doc) => removeSlidingHalfPlan(doc, boardId, featureId)!);
      return typeof r === 'string' ? r : null;
    },

    looseTenonButts: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = looseTenonPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      const note = looseTenonedNote(plan.joints, plan.skipped, plan.doubled, plan.extra);
      // Every joint skipped: nothing to write, so no undo entry (the note names them all).
      if (plan.joints === 0) return { joints: 0, skipped: plan.skipped.length, note };
      edit((doc) => applyLooseTenons(doc, plan));
      judgeHeld(); // Inv 24: mortises were cut in faces (their mouths are snap points); judged on the written document.
      return { joints: plan.joints, skipped: plan.skipped.length, note };
    },

    looseTenonAgain: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = looseAgainPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      const note = looseAgainNote(plan.joints, plan.skipped, plan.doubled, plan.extra);
      // Every joint kept: nothing to write (the old mortises all stay), so no undo entry.
      if (plan.joints === 0) return { joints: 0, skipped: plan.skipped.length, note };
      edit((doc) => applyLooseTenons(doc, plan));
      judgeHeld(); // Inv 24: mortises were re-cut in faces (their mouths are snap points); judged on the written document.
      return { joints: plan.joints, skipped: plan.skipped.length, note };
    },

    removeLooseTenons: (ids) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = removeLoosePlan(doc0, ids);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyRemoveLoose(doc, plan));
      judgeHeld(); // Inv 24: mortise mouths were snap points; judged on the written document.
      return { mortises: plan.mortises, joints: plan.joints, note: looseRemovedNote(plan.mortises, plan.joints) };
    },

    biscuitMitersAgain: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = biscuitAgainPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyBiscuits(doc, plan));
      judgeHeld(); // Inv 24: slots were re-cut in miter faces; judged on the written document.
      return { corners: plan.corners, perCorner: plan.perCorner, size: plan.size, rows: plan.rows };
    },

    biscuitButtsAgain: (ids, f) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = buttAgainPlan(doc0, ids, f);
      if (typeof plan === 'string') return plan;
      const note = buttBiscuitedNote(plan.joints, plan.sizes, plan.skipped, plan.doubled, plan.tripled);
      // Every joint skipped: nothing to write (the old slots are all kept), so no undo entry.
      if (plan.joints === 0) return { joints: 0, skipped: plan.skipped.length, note };
      edit((doc) => applyButtBiscuits(doc, plan));
      judgeHeld(); // Inv 24: slots were re-cut in stock faces; judged on the written document.
      return { joints: plan.joints, skipped: plan.skipped.length, note };
    },

    removeBiscuits: (ids, kind) => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = removeBiscuitsPlan(doc0, ids, kind);
      if (typeof plan === 'string') return plan;
      edit((doc) => applyRemoveBiscuits(doc, plan));
      judgeHeld(); // Inv 24: slot mouths were snap points; judged on the written document.
      return { slots: plan.slots };
    },

    dovetailCorners: (ids, slope, count, swap, joint = 'keep', lap = null, lip = null, lipEdges = 'ends-top') => {
      if (readOnly() || get().gesturing) return null;
      const doc0 = get().doc;
      const world0 = worldParts(doc0);
      if (!ids.every((id) => world0.some((b) => b.id === id))) return null; // a stale id: as the hole actions
      const plan = dovetailPlan(doc0, ids, { slope, count, swap, joint, lap, lip, lipEdges });
      if (typeof plan === 'string') return plan;
      edit((doc) => applyDovetails(doc, plan));
      // Inv 24: ends moved and the joint's waste is air; judged on the written document, not on the plan's keys.
      judgeHeld();
      return null;
    },

    setHardware: (target, type, count, adopt) => {
      if (readOnly()) return;
      const doc0 = get().doc;
      const adopted = adoptedType(doc0, type, count, adopt);
      if (adopted === 'refused') return;
      if (count !== null && !adopted && !doc0.hardwareTypes.some((t) => t.id === type)) return; // a stranded entry (type gone) can still be removed
      if (count !== null && !(Number.isInteger(count) && count >= 1 && count <= HARDWARE_COUNT_MAX)) return;
      if (target.kind === 'part') {
        const world = worldParts(doc0);
        if (!world.some((b) => b.id === target.id)) return;
        const t = oneEditPerTarget(doc0, [target.id]);
        edit((doc) => mapWorld(withAdopted(doc, adopted), (w) => w.map((b) => {
          if (!t.has(b.id)) return b;
          const next = withHardwareUse(b.hardware, type, count);
          return sameHardware(next, b.hardware) ? b : { ...b, hardware: next };
        })));
        judgeHeld();
        return;
      }
      const apply = (uses: readonly { type: string; count: number }[]) => { const next = withHardwareUse(uses, type, count); return sameHardware(next, uses) ? null : next; };
      if (target.kind === 'project') {
        const next = apply(doc0.hardware);
        if (next) edit((doc) => ({ ...withAdopted(doc, adopted), hardware: next }));
        return;
      }
      const d = definitionAt(doc0, target.path);
      const next = d ? apply(d.hardware) : null;
      if (next) edit((doc) => updateContainer(withAdopted(doc, adopted), target.path, (c) => ({ ...c, hardware: next })));
    },

    setSelectionHardware: (ids, type, count, mode = 'all', adopt) => {
      if (readOnly()) return;
      const doc0 = get().doc;
      const adopted = adoptedType(doc0, type, count, adopt);
      if (adopted === 'refused') return;
      if (count !== null && !adopted && !doc0.hardwareTypes.some((t) => t.id === type)) return; // a stranded entry (type gone) can still be removed
      if (count !== null && !(Number.isInteger(count) && count >= 1 && count <= HARDWARE_COUNT_MAX)) return;
      const world = worldParts(doc0);
      const partIds = ids.filter((id) => world.some((b) => b.id === id));
      const asmPaths = ids.filter((id) => !partIds.includes(id) && instanceAt(doc0, id) !== null);
      if (ids.length === 0 || partIds.length + asmPaths.length !== ids.length) return;
      // fu 1030: an assembly's entry is its definition's own list; one write per definition (two copies share it — a cost guard,
      // `withHardwareUse` being idempotent). Only a definition whose list changes is written: `updateContainer` always builds a
      // new document, and `edit()` drops a no-op by identity.
      const defPaths = new Map<string, string>();
      for (const p of asmPaths) { const d = definitionAt(doc0, p); if (d && !defPaths.has(d.id)) defPaths.set(d.id, p); }
      const t = oneEditPerTarget(doc0, partIds);
      edit((doc) => {
        let out = withAdopted(doc, adopted);
        if (partIds.length > 0) out = mapWorld(out, (w) => w.map((b) => {
          if (!t.has(b.id)) return b;
          if (mode === 'missing' && b.hardware.some((u) => u.type === type && u.row === undefined)) return b;
          const next = withHardwareUse(b.hardware, type, count);
          return sameHardware(next, b.hardware) ? b : { ...b, hardware: next };
        }));
        for (const path of defPaths.values()) {
          const uses = definitionAt(out, path)?.hardware ?? [];
          if (mode === 'missing' && uses.some((u) => u.type === type)) continue;
          const next = withHardwareUse(uses, type, count);
          if (!sameHardware(next, uses)) out = updateContainer(out, path, (c) => ({ ...c, hardware: next }));
        }
        return out;
      });
      if (partIds.length > 0) judgeHeld();
    },

    relinkBolt: (boardId, rowId, typeId, library) => {
      if (readOnly()) return;
      const doc0 = get().doc;
      const board = worldParts(doc0).find((b) => b.id === boardId);
      if (!board) return;
      const link = board.hardware.find((u) => u.row === rowId && u.type === typeId);
      if (!link) return;
      const plan = boltRelinkPlan(doc0, board, rowId, typeId, validateHardwareLibrary(library ?? []));
      if (!plan) return; // the bolt fits again (or is no bolt): nothing is written, no undo entry (inv 4)
      const t = oneEditPerTarget(doc0, [boardId]);
      edit((doc) => mapWorld({ ...doc, hardwareTypes: [...withBoltDeclarations(doc.hardwareTypes, plan.declare), ...plan.types] }, (w) => w.map((b) => {
        if (!t.has(b.id)) return b;
        const gone = withHardwareLink(b.hardware, typeId, rowId, null);
        // Already linked to the planned bolt: that link is kept as it is; else the new link takes the stale one's count and per.
        const hw = gone.some((u) => u.row === rowId && u.type === plan.to) ? gone : withHardwareLink(gone, plan.to, rowId, link.count, link.per);
        return { ...b, hardware: hw };
      })));
      judgeHeld();
    },
    setHoleHardware: (boardId, rowId, type, count, per) => {
      if (readOnly()) return;
      const doc0 = get().doc;
      if (count !== null && per !== undefined && !(Number.isInteger(per) && per >= 1 && per <= HARDWARE_COUNT_MAX)) return;
      if (count === null) per = undefined;
      if (count !== null && !doc0.hardwareTypes.some((t) => t.id === type)) return; // a stranded link (type gone) can still be removed
      if (count !== null && !(Number.isInteger(count) && count >= 1 && count <= HARDWARE_COUNT_MAX)) return;
      const board = worldParts(doc0).find((b) => b.id === boardId);
      if (!board || !board.holes.some((r) => r.id === rowId)) return;
      const t = oneEditPerTarget(doc0, [boardId]);
      edit((doc) => mapWorld(doc, (w) => w.map((b) => {
        if (!t.has(b.id)) return b;
        const next = withHardwareLink(b.hardware, type, rowId, count, per);
        return sameHardware(next, b.hardware) ? b : { ...b, hardware: next };
      })));
      judgeHeld();
    },

    linkBoards: (ids) => {
      if (readOnly()) return; // exploded: refuse at entry, before any side effect (spec §4.2)
      const doc0 = get().doc;
      const plan = linkPlan(worldParts(doc0), ids, (p) => storageKey(doc0, p), (p) => mirroredAt(doc0, p));
      // Fewer than two, nothing would change, or refused (opposite sides of a
      // mirror): nothing is written, no undo entry (invariant 4).
      if (!plan || 'refused' in plan) return;
      // Every member but the source takes the source's shared fields through
      // patchBoard, so a posture change pivots it about its own centre
      // (invariant 2). One per storage target, the source's FIRST, so another
      // placement of the source's own stored part is never patched; each
      // through an occurrence on the SOURCE's side of any mirror (linkPlan
      // guarantees one), the side whose pivot the user sees.
      // The source's SIDE (fu 432, spec §5.2): its assembly parity XOR its own mirror flag, as sameSideFirst compares.
      const side = sideAt(doc0, plan.source.id);
      // Part-level mirror flags (spec §5.2), all read from doc0: a user of the SOURCE's own Shape keeps its flag (that
      // Shape is written unchanged, so it looks as it did); every other member — a plain part, or a user of another
      // Shape — takes the SOURCE's flag, so it becomes a copy of what the person sees on the source.
      const sourceStored = partAt(doc0, plan.source.id);
      const sourceShape = sourceStored && isShaped(sourceStored) ? sourceStored.shape : undefined;
      const sourceFlag = sourceStored?.mirrored === true && sourceShape !== undefined;
      const flagOf = new Map(plan.members.map((occ) => {
        const p = partAt(doc0, occ);
        const keeps = p !== null && isShaped(p) && p.shape === sourceShape;
        return [occ, keeps ? p.mirrored === true : sourceFlag] as const;
      }));
      const patched = oneEditPerTarget(doc0, [plan.source.id, ...sameSideFirst(doc0, plan.members, () => side)]);
      patched.delete(plan.source.id);
      const shapeId = plan.shape ?? nextId();
      edit((doc) => {
        // Only each member's OWN fields come from its patch: its patched world
        // part is written back ALONE (never merged with another member's) and
        // only position and rotation are read off the result. Shared fields are
        // never written through an occurrence: the Shape is written once, below.
        // Two members of one old Shape lowered through different numbers of
        // mirrors would otherwise write cuts to it that differ in the last bits
        // (a double reflection is not bit-exact) and the write-back would throw.
        let out = doc;
        for (const occ of patched) {
          const one = mapWorld(doc, (w) => w.map((b) => (b.id === occ ? patchBoard(b, sharedOf(plan.source)) : b)));
          const p = partAt(one, occ);
          const q = partAt(out, occ);
          if (p && q) out = setStored(out, occ, { ...q, position: p.position, rotation: p.rotation });
        }
        // The shape takes the source's shared fields, cut ids kept: the
        // source's existing shape (or a selected member's), else a new one.
        // Its STORED fields, never the world part's: under a mirror the world
        // cuts are the stored ones reflected, and storing those would flip the
        // source (and every member, all on its side of the mirror) when placed.
        // A shaped source's fields are its Shape's own, exactly — never its
        // resolved part, which its own mirror flag reflects (fu 432, spec §5.2).
        // (The source read in doc0, and nothing above touches it.)
        const unflagged = sourceStored && isShaped(sourceStored) ? withoutFlag(sourceStored) : null;
        const fields = unflagged ? resolveBoard(shapeMap(doc0), unflagged) : resolvedPartAt(out, plan.source.id);
        const shape = { id: shapeId, ...sharedOf(fields!) };
        out = { ...out, shapes: out.shapes.some((x) => x.id === shapeId)
          ? out.shapes.map((x) => (x.id === shapeId ? shape : x))
          : [...out.shapes, shape] };
        // Every member's STORED part becomes a shaped part: its own fields as
        // stored (never the world ones, which a turned assembly changes),
        // after the pivot above.
        for (const occ of plan.members) {
          const p = partAt(out, occ);
          if (p) out = setStored(out, occ, { id: p.id, name: p.name, position: p.position, rotation: p.rotation, ...swingOf(p), shape: shapeId, ...(flagOf.get(occ) ? { mirrored: true as const } : {}) });
        }
        // A member's old shape, all of whose users are members, is now unused.
        return pruneShapes(out);
      });
      judgeHeld();
    },

    unlinkBoards: (ids) => {
      // THE document function (`unlinkParts`, inv 45): each selected shaped part becomes plain carrying a copy of its shape's
      // fields, cut ids kept; a shape left with one user dissolves; one left with no user is pruned. Nothing moves.
      const doc0 = get().doc;
      if (unlinkParts(doc0, ids) === doc0) return; // invariant 4
      edit((doc) => unlinkParts(doc, ids));
    },

    // Through selectionPatch, which drops hidden ids and carries invariant
    // 24's retargeting rule.
    selectLinked: (id) => {
      const world = worldParts(get().doc);
      const b = world.find((x) => x.id === id);
      if (!b?.shape) return;
      set(selectionPatch(world.filter((x) => x.shape === b.shape).map((x) => x.id)));
    },

    /**
     * Place a guide point. Document data, so it lands on the undo stack like
     * any other edit — a guide the user placed is a fact about the project.
     *
     * Deliberately does NOT change `selectedIds`: a guide is not a board, and
     * the properties panel is a panel for boards. Compare commitSnapMove,
     * which keeps the moved parts selected.
     */
    addGuide: (at) => {
      const guide = createGuide(at);
      edit((doc) => ({ ...doc, guides: [...doc.guides, guide] }));
    },

    // Placed dimensions spec §3, §5. Every refusal sits BEFORE edit() (inv 4). Touches neither the held points nor the selection.
    addDimension: (a, b, axis) => {
      if (readOnly() || get().gesturing) return false;
      const parts = worldParts(get().doc);
      const na = anchorFor(parts, a);
      const nb = anchorFor(parts, b);
      if (!na || !nb) return false;
      const dim = { id: nextId(), a: na, b: nb, axis };
      if (!((dimensionValue(parts, dim) ?? 0) > DIM_EPS)) return false;
      edit((doc) => ({ ...doc, dimensions: [...doc.dimensions, dim] }));
      return true;
    },

    setTapeSide: (point) => {
      const corner = get().tapeAnchor;
      const at = point && corner ? anchorFor(worldParts(get().doc), point) : null;
      set({ tapeSide: corner && at ? { corner, at } : null });
    },

    // Angle dimensions spec §4. Every refusal sits BEFORE edit() (inv 4). Touches neither the held points nor the selection.
    keepAngle: (point) => {
      const { tapeSide, tapeAnchor } = get();
      if (readOnly() || get().gesturing || !tapeSide || tapeAnchor !== tapeSide.corner) return false;
      const parts = worldParts(get().doc);
      const apex = anchorFor(parts, tapeAnchor);
      const b = anchorFor(parts, point);
      if (!apex || !b) return false;
      const dim = { id: nextId(), axis: 'angle' as const, apex, a: tapeSide.at, b };
      if (typeof angleOf(parts, dim) === 'string') return false;
      edit((doc) => ({ ...doc, dimensions: [...doc.dimensions, dim] }));
      set({ tapeSide: null });
      return true;
    },

    setDimensionView: (id, view) => {
      if (readOnly() || get().gesturing) return;
      const d = get().doc.dimensions.find((x) => x.id === id);
      const views = d ? dimensionViews(worldParts(get().doc), d) : [];
      if (!d || !views.includes(view) || printView(d, views) === view) return;
      const { view: _was, ...rest } = d;
      const next = view === views[0] ? rest : { ...rest, view };
      edit((doc) => ({ ...doc, dimensions: doc.dimensions.map((x) => (x.id === id ? next : x)) }));
    },

    // Not refused mid-gesture: the drag is one, and its first write takes the snapshot (inv 4).
    setDimensionOffset: (id, offset) => {
      if (readOnly()) return;
      const d = get().doc.dimensions.find((x) => x.id === id);
      if (!d || d.axis === 'angle') return;
      const parts = worldParts(get().doc);
      const [a, b] = [resolveAnchor(parts, d.a), resolveAnchor(parts, d.b)];
      if (!a || !b) return;
      const next = offset === null ? null : offsetOf({ ...d, offset }, a, b);
      if (next === null ? d.offset === undefined : d.offset !== undefined && next.every((c, i) => c === d.offset![i])) return;
      const { offset: _was, ...rest } = d;
      edit((doc) => ({ ...doc, dimensions: doc.dimensions.map((x) => (x.id === id ? (next === null ? rest : { ...rest, offset: next }) : x)) }));
    },

    setDimensionRow: (id, row) => {
      if (readOnly() || get().gesturing) return;
      const d = get().doc.dimensions.find((x) => x.id === id);
      if (!d || d.axis === 'angle' || (row === null ? d.row === undefined : d.row === row)) return;
      const { row: _was, ...rest } = d;
      edit((doc) => ({ ...doc, dimensions: doc.dimensions.map((x) => (x.id === id ? (row === null ? rest : { ...rest, row }) : x)) }));
    },

    removeDimension: (id) => {
      if (readOnly() || get().gesturing) return; // mid-gesture refused, as addDimension (review S8)
      if (!get().doc.dimensions.some((d) => d.id === id)) return;
      if (get().hoveredDimension === id) set({ hoveredDimension: null });
      edit((doc) => ({ ...doc, dimensions: doc.dimensions.filter((d) => d.id !== id) }));
    },

    // Construction-lines spec §3.3: canonical (at[axis] = 0), so a duplicate is decided on the line itself. The
    // duplicate check sits BEFORE edit(): edit() pushes an undo snapshot and clears redo, so a no-op add
    // would leave a no-op entry (inv 4) and wipe the redo stack. Like addGuide, selection is untouched.
    addGuideLine: (line) => {
      if (readOnly()) return false;
      // The ONE decider: an oblique pair on an axis line is stored as that axis line, equal points are no line.
      const stored: NewLine | null = 'axis' in line ? canonicalLine(line.at, line.axis) : lineThrough(line.at, line.to);
      if (!stored) return false;
      if (get().doc.guides.some((g) => isAnyLine(g) && sameNewLine(newLineOf(g), stored))) return false;
      const guide = { id: nextId(), ...stored } as Guide;
      edit((doc) => ({ ...doc, guides: [...doc.guides, guide] }));
      return true;
    },

    saveView: (camera) => {
      const { section, explode, hiddenIds, selectedIds, xray } = get();
      const id = nextId();
      let saved = false;
      const ok = editViews((views) => {
        saved = true;
        const name = uniqueName(`View ${views.length + 1}`, views);
        return [...views, { id, name, camera, section: section ? { ...section } : null, explode, hidden: [...hiddenIds], selection: [...selectedIds], xray }];
      });
      return ok && saved ? id : null;
    },

    // Inv 43 amendment: going to a view is a fifth user action through applyHidden. It ends any hide run
    // (hideRunEntry = null), so its hide is never merged into a preceding toggle's entry. Saved views are board-only
    // (selectable-guides spec §3.4): `applyHidden`'s guide set defaults to the current one, so the guides are left alone.
    viewSnapshot: () => {
      const g = get();
      if (g.gesturing) return null;
      return {
        doc: g.doc, explode: g.explode, section: g.section, hiddenIds: g.hiddenIds, hiddenGuideIds: g.hiddenGuideIds,
        selectedIds: g.selectedIds, selectedGuideIds: g.selectedGuideIds, selectedDimension: g.selectedDimension, xray: g.xray, tool: g.tool, stretchGuide: g.stretchGuide,
        grabbed: g.grabbed, tapeAnchor: g.tapeAnchor, tapeHover: g.tapeHover, tapeAxis: g.tapeAxis, tapeTyped: g.tapeTyped,
      };
    },
    showViewForCapture: (id) => {
      if (get().gesturing) return null;
      const view = get().doc.views.find((v) => v.id === id);
      if (!view) return null;
      // `goToView`'s writers, in its order, but the hide with no history (spec C1; inv 43's ONE gate, no-history mode).
      get().setExplode(view.explode);
      get().setSection(view.section ? { ...view.section } : null);
      applyHidden(view.hidden, get().hiddenGuideIds, false);
      if (view.selection) {
        const items = itemPaths(get().doc);
        const patch = selectionPatch(view.selection.filter((x) => items.has(x)));
        set({ ...patch, xray: view.xray === true && patch.selectedIds.length > 0 });
      }
      return view;
    },
    restoreViewSnapshot: (snap) => {
      // Through the writers (invs 42, 43, 51), then what they cannot carry: the tool, X-ray, and — only while the document is
      // still the snapshot's, when they are still true of it — the held points and the stretch guide a writer dropped.
      get().setExplode(snap.explode);
      get().setSection(snap.section);
      applyHidden(snap.hiddenIds, snap.hiddenGuideIds, false);
      const items = itemPaths(get().doc);
      const parts = selectionPatch(snap.selectedIds.filter((x) => items.has(x)));
      set({ ...parts, ...(parts.selectedIds.length === 0 ? guideSelectionPatch(snap.selectedGuideIds) : {}),
        ...(snap.selectedDimension !== null ? { selectedDimension: keptDimension(snap.selectedDimension, get().doc, get().hiddenIds) } : {}), xray: snap.xray, tool: snap.tool });
      if (get().doc === snap.doc) {
        set({ grabbed: snap.grabbed, tapeAnchor: snap.tapeAnchor, tapeHover: snap.tapeHover, tapeAxis: snap.tapeAxis, tapeTyped: snap.tapeTyped, stretchGuide: snap.stretchGuide });
      }
    },
    goToView: (id) => {
      if (get().gesturing) return null;
      const view = get().doc.views.find((v) => v.id === id);
      if (!view) return null;
      get().setExplode(view.explode);
      get().setSection(view.section ? { ...view.section } : null);
      hideRunEntry = null;
      applyHidden(view.hidden);
      // Schema 50 (fu 540): the selection through the ONE writer (`selectionPatch` drops hidden ids and other levels; ids that name
      // no item are dropped here), and X-ray only over a selection that survived (X-ray without one means nothing). A view saved
      // before 50 carries neither and leaves both alone.
      if (view.selection) {
        const items = itemPaths(get().doc);
        const patch = selectionPatch(view.selection.filter((s) => items.has(s)));
        set({ ...patch, xray: view.xray === true && patch.selectedIds.length > 0 });
      }
      return view;
    },

    updateView: (id, camera) => {
      const { section, explode, hiddenIds, selectedIds, xray } = get();
      editViews((views) => {
        const i = views.findIndex((v) => v.id === id);
        if (i < 0) return views;
        const v = views[i]!;
        const next = { ...v, camera, section: section ? { ...section } : null, explode, hidden: [...hiddenIds], selection: [...selectedIds], xray };
        if (JSON.stringify(next) === JSON.stringify(v)) return views;
        return views.map((x, j) => (j === i ? next : x));
      });
    },

    renameView: (id, typed) => {
      const current = get().doc.views.find((v) => v.id === id);
      if (!current) return '';
      const cleaned = cleanName(typed.trim());
      if (!cleaned) return current.name;
      let stored = current.name;
      editViews((views) => {
        const name = uniqueName(cleaned, views, id);
        stored = name;
        if (name === current.name) return views;
        return views.map((v) => (v.id === id ? { ...v, name } : v));
      });
      return stored;
    },

    deleteView: (id) => {
      editViews((views) => (views.some((v) => v.id === id) ? views.filter((v) => v.id !== id) : views));
    },

    removeGuide: (id) => get().removeGuides([id]),

    removeGuides: (ids) => {
      if (readOnly() || get().gesturing) return; // exploded (inv 47) or mid-gesture (review S8): refused at entry
      // Guarded before the edit, the same rule updateCut, removeCut and
      // commitSnapMove follow: edit() skips only an unchanged (SAME) document,
      // so a no-op that builds a fresh one would leave a no-op undo entry
      // (invariant 4) and wipe the redo stack.
      const doomed = new Set(ids.filter((id) => get().doc.guides.some((g) => g.id === id)));
      if (doomed.size === 0) return;
      for (const id of doomed) dropHeldOwnedBy(id);
      // ONE edit, so ONE undo entry; edit() drops the removed ids from the guide selection.
      edit((doc) => ({ ...doc, guides: doc.guides.filter((g) => !doomed.has(g.id)) }));
    },

    // Construction-lines-2 spec §5.2. Both refusals sit BEFORE edit() (inv 4): a no-op or a duplicate must leave neither
    // an undo entry nor a wiped redo stack. The typed value is stored exactly (inv 25).
    moveGuideLine: (id, at) => {
      if (readOnly()) return false;
      const g = get().doc.guides.find((x) => x.id === id);
      if (!g || !isGuideLine(g)) return false;
      const next = canonicalLine(at, g.axis);
      if (sameNewLine(newLineOf(g), next)) return false;
      if (get().doc.guides.some((o) => o.id !== id && isAnyLine(o) && sameNewLine(newLineOf(o), next))) return false;
      dropHeldOwnedBy(id);
      edit((doc) => ({ ...doc, guides: doc.guides.map((x) => (x.id === id ? { ...x, at: [...next.at] as [number, number, number] } : x)) }));
      return true;
    },

    clearGuides: () => {
      if (readOnly()) return; // exploded: refuse at entry, before any side effect (spec §4.2)
      if (get().doc.guides.length === 0) return;
      // Unconditional rather than narrowed to guide-owned anchors on purpose:
      // every guide is going, so any guide-owned anchor is invalid, and a
      // board-owned one is cheap to drop. Narrowing would buy one edge case
      // and cost a reader the certainty that no stale anchor survives here.
      //
      // The hover goes with it, and unconditionally is right HERE for a reason
      // that does not generalise: the latch only exists while an anchor does —
      // TapeReadout renders nothing without one and every commit path returns
      // on it — so the anchor going means the latch is already over and there
      // is nothing left to preserve. (TapeTool's own anchor effect would clear
      // the local hover a render later regardless; this keeps the store from
      // holding a stale point in between.) It is one of the blanket sites
      // enumerated at `tapeHover`'s declaration, and defensible for the reason
      // they all share: the field it depends on is cleared blanket in the same
      // statement.
      set({ tapeAnchor: null, tapeHover: null, tapeAxis: null });
      edit((doc) => ({ ...doc, guides: [] }));
    },
  };
});
